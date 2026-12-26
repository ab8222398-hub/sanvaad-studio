import "dotenv/config";
import express, { type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { ai, audioAi, extractApiError } from "./server/gemini.js";
import { buildSystemInstruction, getTtsLocale, type ToneMode } from "./server/prompts.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

interface ClientAttachment {
  name: string;
  mimeType: string;
  data: string;
}

interface ClientMessage {
  role: "user" | "assistant";
  text: string;
  attachments?: ClientAttachment[];
}

interface SourceCitation {
  url: string;
  title?: string;
}

function buildContentBlocks(text: string, attachments?: ClientAttachment[]) {
  const blocks: Array<Record<string, unknown>> = [];

  if (Array.isArray(attachments)) {
    for (const att of attachments) {
      if (!att?.data || !att?.mimeType) continue;
      const mime = att.mimeType.toLowerCase();
      if (mime.startsWith("image/")) {
        blocks.push({
          type: "image",
          mime_type: att.mimeType,
          data: att.data,
        });
      } else if (mime.startsWith("audio/")) {
        blocks.push({
          type: "audio",
          mime_type: att.mimeType,
          data: att.data,
        });
      } else if (mime.startsWith("video/")) {
        blocks.push({
          type: "video",
          mime_type: att.mimeType,
          data: att.data,
        });
      } else {
        blocks.push({
          type: "document",
          mime_type: att.mimeType,
          data: att.data,
        });
      }
    }
  }

  if (text && text.trim().length > 0) {
    blocks.push({
      type: "text",
      text: text.trim(),
    });
  } else if (blocks.length > 0) {
    blocks.push({
      type: "text",
      text: "Please analyze the attached file and explain it clearly.",
    });
  }

  return blocks;
}

function extractCitationsFromSteps(steps: unknown): SourceCitation[] {
  const map = new Map<string, SourceCitation>();
  if (!Array.isArray(steps)) return [];

  for (const step of steps as Array<Record<string, unknown>>) {
    if (step?.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block?.type === "text" && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<Record<string, unknown>>) {
            if (ann?.type === "url_citation" && typeof ann.url === "string" && ann.url.startsWith("http")) {
              if (!map.has(ann.url)) {
                map.set(ann.url, {
                  url: ann.url,
                  title: typeof ann.title === "string" ? ann.title : undefined,
                });
              }
            }
          }
        }
      }
    }
  }

  return Array.from(map.values());
}

function trimForSpeech(raw: string, maxChars = 1400): string {
  // Strip Markdown formatting so TTS sounds crisp and natural.
  const cleaned = raw
    .replace(/```[\s\S]*?```/g, " (code block omitted) ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>-]{1,3}\s?/g, " ")
    .replace(/\|/g, ", ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxChars) return cleaned;
  const slice = cleaned.slice(0, maxChars);
  const lastStop = Math.max(slice.lastIndexOf("."), slice.lastIndexOf("।"), slice.lastIndexOf("?"), slice.lastIndexOf("!"));
  return lastStop > maxChars * 0.5 ? slice.slice(0, lastStop + 1) : slice;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Server-side sliding-window API rate limiter (60 req/min per client)
  const RATE_LIMIT_WINDOW_MS = 60_000;
  const RATE_LIMIT_MAX_PER_MIN = 60;
  const rateLimitBuckets = new Map<string, number[]>();
  let totalServerRequestsToday = 0;
  let totalServerRateLimitedToday = 0;
  let serverDayKey = new Date().toISOString().slice(0, 10);

  function ensureServerDay() {
    const today = new Date().toISOString().slice(0, 10);
    if (today !== serverDayKey) {
      serverDayKey = today;
      totalServerRequestsToday = 0;
      totalServerRateLimitedToday = 0;
    }
  }

  function clientRateKey(req: Request): string {
    const forwarded = req.headers["x-forwarded-for"];
    const ip =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(",")[0]?.trim() ||
      req.ip ||
      "local";
    return ip;
  }

  function applyRateLimit(req: Request, res: Response, next: () => void) {
    ensureServerDay();
    const key = clientRateKey(req);
    const now = Date.now();
    const cutoff = now - RATE_LIMIT_WINDOW_MS;
    const recent = (rateLimitBuckets.get(key) || []).filter((ts) => ts > cutoff);
    const resetAtSec = Math.ceil((recent[0] ? recent[0] + RATE_LIMIT_WINDOW_MS : now + RATE_LIMIT_WINDOW_MS) / 1000);

    if (recent.length >= RATE_LIMIT_MAX_PER_MIN) {
      totalServerRateLimitedToday += 1;
      const retryAfter = Math.max(1, resetAtSec - Math.floor(now / 1000));
      res.setHeader("X-RateLimit-Limit", String(RATE_LIMIT_MAX_PER_MIN));
      res.setHeader("X-RateLimit-Remaining", "0");
      res.setHeader("X-RateLimit-Reset", String(resetAtSec));
      res.setHeader("Retry-After", String(retryAfter));
      res.status(429).json({
        error: `Rate limit reached (${RATE_LIMIT_MAX_PER_MIN} requests/min). Retry in ${retryAfter}s.`,
        retryAfterSeconds: retryAfter,
      });
      return;
    }

    recent.push(now);
    rateLimitBuckets.set(key, recent);
    totalServerRequestsToday += 1;
    res.setHeader("X-RateLimit-Limit", String(RATE_LIMIT_MAX_PER_MIN));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, RATE_LIMIT_MAX_PER_MIN - recent.length)));
    res.setHeader("X-RateLimit-Reset", String(resetAtSec));
    next();
  }

  const GEMINI_RATE_LIMITED_PATHS = [
    "/api/chat",
    "/api/title",
    "/api/translate-message",
    "/api/export-transcript",
    "/api/transcribe",
    "/api/tts",
    "/api/workspace-draft",
    "/api/build-app",
  ];
  for (const routePath of GEMINI_RATE_LIMITED_PATHS) {
    app.use(routePath, applyRateLimit);
  }

  app.get("/api/usage/status", (req: Request, res: Response) => {
    ensureServerDay();
    const key = clientRateKey(req);
    const now = Date.now();
    const cutoff = now - RATE_LIMIT_WINDOW_MS;
    const recent = (rateLimitBuckets.get(key) || []).filter((ts) => ts > cutoff);
    res.json({
      limitPerMinute: RATE_LIMIT_MAX_PER_MIN,
      usedThisMinute: recent.length,
      remainingThisMinute: Math.max(0, RATE_LIMIT_MAX_PER_MIN - recent.length),
      windowSeconds: RATE_LIMIT_WINDOW_MS / 1000,
      serverRequestsToday: totalServerRequestsToday,
      serverRateLimitedToday: totalServerRateLimitedToday,
      serverDate: serverDayKey,
    });
  });

  // Live multi-currency exchange rates proxy (INR, USD, EUR, GBP)
  type FxRatesMap = { USD: number; INR: number; EUR: number; GBP: number };
  interface FxCacheEntry {
    base: "USD";
    rates: FxRatesMap;
    source: string;
    updatedAt: string;
    fetchedAt: number;
  }

  let fxCache: FxCacheEntry | null = null;
  const FX_CACHE_TTL_MS = 10 * 60 * 1000;
  const FX_MIN_REFRESH_GAP_MS = 15 * 1000;

  async function fetchJsonWithTimeout(url: string, timeoutMs = 6000): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function extractValidRates(raw: unknown): FxRatesMap | null {
    if (!raw || typeof raw !== "object") return null;
    const rates = (raw as { rates?: Record<string, unknown> }).rates;
    if (!rates || typeof rates !== "object") return null;
    const inr = Number(rates.INR);
    const eur = Number(rates.EUR);
    const gbp = Number(rates.GBP);
    const usd = rates.USD === undefined ? 1 : Number(rates.USD);
    if (
      !Number.isFinite(inr) || inr <= 0 ||
      !Number.isFinite(eur) || eur <= 0 ||
      !Number.isFinite(gbp) || gbp <= 0 ||
      !Number.isFinite(usd) || usd <= 0
    ) {
      return null;
    }
    return {
      USD: 1,
      INR: inr / usd,
      EUR: eur / usd,
      GBP: gbp / usd,
    };
  }

  async function fetchLiveExchangeRates(): Promise<FxCacheEntry> {
    // Primary: open.er-api.com (no API key, live rates updated regularly)
    try {
      const data = await fetchJsonWithTimeout("https://open.er-api.com/v6/latest/USD");
      const rates = extractValidRates(data);
      if (rates) {
        const meta = data as { time_last_update_utc?: string };
        const parsedDate = meta.time_last_update_utc
          ? new Date(meta.time_last_update_utc)
          : new Date();
        return {
          base: "USD",
          rates,
          source: "ExchangeRate-API",
          updatedAt: Number.isNaN(parsedDate.getTime())
            ? new Date().toISOString()
            : parsedDate.toISOString(),
          fetchedAt: Date.now(),
        };
      }
    } catch (err) {
      console.warn("[/api/exchange-rates] Primary provider failed:", err instanceof Error ? err.message : err);
    }

    // Fallback: Frankfurter (European Central Bank reference rates)
    const data = await fetchJsonWithTimeout(
      "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR,EUR,GBP"
    );
    const rates = extractValidRates(data);
    if (!rates) {
      throw new Error("Invalid exchange rate payload from providers.");
    }
    const meta = data as { date?: string };
    const updatedAt =
      typeof meta.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(meta.date)
        ? `${meta.date}T16:00:00.000Z`
        : new Date().toISOString();
    return {
      base: "USD",
      rates,
      source: "ECB (Frankfurter)",
      updatedAt,
      fetchedAt: Date.now(),
    };
  }

  app.get("/api/exchange-rates", async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const now = Date.now();

    if (fxCache) {
      const age = now - fxCache.fetchedAt;
      if ((!forceRefresh && age < FX_CACHE_TTL_MS) || (forceRefresh && age < FX_MIN_REFRESH_GAP_MS)) {
        res.json({
          base: fxCache.base,
          rates: fxCache.rates,
          source: fxCache.source,
          updatedAt: fxCache.updatedAt,
          cached: true,
        });
        return;
      }
    }

    try {
      const fresh = await fetchLiveExchangeRates();
      fxCache = fresh;
      res.json({
        base: fresh.base,
        rates: fresh.rates,
        source: fresh.source,
        updatedAt: fresh.updatedAt,
        cached: false,
      });
    } catch (err) {
      console.error("[/api/exchange-rates] All providers failed:", err);
      if (fxCache) {
        res.json({
          base: fxCache.base,
          rates: fxCache.rates,
          source: fxCache.source,
          updatedAt: fxCache.updatedAt,
          cached: true,
          stale: true,
        });
        return;
      }
      res.status(502).json({
        error: "Unable to fetch live exchange rates right now. Please try again shortly.",
      });
    }
  });

  app.post("/api/chat", async (req: Request, res: Response) => {
    const body = req.body as {
      messages?: ClientMessage[];
      language?: string;
      tone?: ToneMode;
      thinking?: "low" | "medium" | "high";
      webSearch?: boolean;
      jsonOutput?: boolean;
      regionHint?: string;
      workspaceContext?: string;
      customSystemInstruction?: string;
    };

    const messages = Array.isArray(body?.messages) ? body.messages : [];
    if (messages.length === 0) {
      res.status(400).json({ error: "Please provide a message to start the conversation." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "The API key is not configured yet. Please check Settings > Secrets to set it up.",
      });
      return;
    }

    const systemInstruction = buildSystemInstruction({
      language: body.language,
      tone: body.tone,
      regionHint: body.regionHint,
      workspaceContext: body.workspaceContext,
      customSystemInstruction: body.customSystemInstruction,
    });

    const thinkingLevel: "low" | "medium" | "high" =
      body.thinking === "low" || body.thinking === "high" ? body.thinking : "medium";

    // Configure SSE headers
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    let clientDisconnected = false;
    req.on("close", () => {
      clientDisconnected = true;
    });

    try {
      const validMessages = messages.filter(
        (m) => (m.role === "user" || m.role === "assistant") && (m.text?.trim() || (m.attachments && m.attachments.length > 0))
      );

      let inputPayload: unknown;
      if (validMessages.length === 1 && validMessages[0].role === "user") {
        const blocks = buildContentBlocks(validMessages[0].text, validMessages[0].attachments);
        inputPayload = blocks.length === 1 && blocks[0].type === "text" ? blocks[0].text : blocks;
      } else {
        inputPayload = validMessages.map((msg) => {
          if (msg.role === "user") {
            return {
              type: "user_input",
              content: buildContentBlocks(msg.text, msg.attachments),
            };
          }
          return {
            type: "model_output",
            content: [{ type: "text", text: msg.text || "" }],
          };
        });
      }

      const tools = body.webSearch ? [{ type: "google_search" as const }] : undefined;
      const responseFormat = body.jsonOutput
        ? { type: "text" as const, mime_type: "application/json" as const }
        : undefined;

      const stream = await ai.interactions.create({
        model: "gemini-helium",
        input: inputPayload as Parameters<typeof ai.interactions.create>[0]["input"],
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: thinkingLevel,
        },
        ...(tools ? { tools } : {}),
        ...(responseFormat ? { response_format: responseFormat } : {}),
        stream: true,
        store: false,
      });

      const collectedCitations = new Map<string, SourceCitation>();

      for await (const event of stream) {
        if (clientDisconnected) break;

        if (event.event_type === "step.delta") {
          const delta = event.delta as Record<string, unknown> | undefined;
          if (delta?.type === "text" && typeof delta.text === "string" && delta.text.length > 0) {
            sendEvent({ type: "delta", text: delta.text });
          } else if (delta?.type === "text" && Array.isArray(delta.annotations)) {
            for (const ann of delta.annotations as Array<Record<string, unknown>>) {
              if (ann?.type === "url_citation" && typeof ann.url === "string") {
                collectedCitations.set(ann.url, {
                  url: ann.url,
                  title: typeof ann.title === "string" ? ann.title : undefined,
                });
              }
            }
          }
        } else if (event.event_type === "interaction.completed") {
          const interaction = (event as { interaction?: { steps?: unknown } }).interaction;
          const citations = extractCitationsFromSteps(interaction?.steps);
          for (const c of citations) {
            collectedCitations.set(c.url, c);
          }
        }
      }

      if (!clientDisconnected && collectedCitations.size > 0) {
        sendEvent({ type: "sources", sources: Array.from(collectedCitations.values()) });
      }

      if (!clientDisconnected) {
        sendEvent({ type: "done" });
        res.end();
      }
    } catch (err) {
      const apiError = extractApiError(err);
      console.error("[/api/chat] Error:", apiError.status, apiError.message);
      if (!clientDisconnected) {
        sendEvent({ type: "error", message: apiError.message, status: apiError.status });
        res.end();
      }
    }
  });

  app.post("/api/title", async (req: Request, res: Response) => {
    const { message, language } = req.body as { message?: string; language?: string };
    if (!message || !message.trim()) {
      res.status(400).json({ title: "New Conversation" });
      return;
    }

    try {
      const langLabel = language && language !== "auto" ? ` (in the same language/script as the user message)` : "";
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `Write a concise, natural 3 to 5 word title summarizing this user prompt${langLabel}. Return ONLY the title text, no quotes, no punctuation at the end.\n\nPrompt: ${message.trim().slice(0, 400)}`,
        generation_config: { thinking_level: "low" },
        store: false,
      });

      const title = (interaction.output_text || "")
        .replace(/["'“”‘’]/g, "")
        .replace(/[.!?।]+$/, "")
        .trim()
        .slice(0, 60);

      res.json({ title: title || message.trim().slice(0, 40) });
    } catch (err) {
      console.error("[/api/title] Error:", err);
      res.json({ title: message.trim().slice(0, 40) });
    }
  });

  app.post("/api/translate-message", async (req: Request, res: Response) => {
    const body = req.body as {
      text?: string;
      targetLanguages?: string[];
    };

    const text = typeof body.text === "string" ? body.text.trim().slice(0, 4000) : "";
    if (!text) {
      res.status(400).json({ error: "Message text is required." });
      return;
    }

    const langNames: Record<string, string> = {
      en: "Indian English (Latin script)",
      hinglish: "natural conversational Hinglish (Roman script mixing Hindi and English)",
      hi: "Hindi (Devanagari script)",
      ta: "Tamil (Tamil script)",
      te: "Telugu (Telugu script)",
      bn: "Bengali (Bengali script)",
      mr: "Marathi (Devanagari script)",
      gu: "Gujarati (Gujarati script)",
      kn: "Kannada (Kannada script)",
      ml: "Malayalam (Malayalam script)",
      pa: "Punjabi (Gurmukhi script)",
      or: "Odia (Odia script)",
      as: "Assamese (Assamese script)",
      ur: "Urdu (Nastaliq / Perso-Arabic script)",
    };

    const targets = Array.from(
      new Set(
        (Array.isArray(body.targetLanguages) ? body.targetLanguages : [])
          .filter((code): code is string => typeof code === "string" && code in langNames)
      )
    ).slice(0, 4);

    if (targets.length === 0) {
      res.status(400).json({ error: "Please select at least one supported Indian language." });
      return;
    }

    const settled = await Promise.allSettled(
      targets.map(async (code) => {
        const langDesc = langNames[code];
        const interaction = await ai.interactions.create({
          model: "gemini-helium",
          input: `Translate the following user message into natural ${langDesc}. If it is already written in ${langDesc}, keep it natural and accurate in that exact script/language. Preserve names, numbers, URLs, currency symbols, and tone. Return ONLY the translated message text with no quotes, labels, or explanations.\n\nMessage:\n${text}`,
          generation_config: { thinking_level: "low" },
          store: false,
        });
        return {
          code,
          translated: (interaction.output_text || "").trim(),
        };
      })
    );

    const translations: Record<string, string> = {};
    const errors: Record<string, string> = {};

    settled.forEach((result, idx) => {
      const code = targets[idx];
      if (result.status === "fulfilled" && result.value.translated) {
        translations[code] = result.value.translated;
      } else {
        const msg =
          result.status === "rejected"
            ? extractApiError(result.reason).message
            : "Translation returned empty text.";
        errors[code] = msg;
      }
    });

    if (Object.keys(translations).length === 0) {
      res.status(502).json({ error: "Could not translate message right now.", errors });
      return;
    }

    res.json({
      translations,
      errors: Object.keys(errors).length > 0 ? errors : undefined,
    });
  });

  app.post("/api/export-transcript", async (req: Request, res: Response) => {
    const body = req.body as {
      title?: string;
      messages?: Array<{ role?: string; text?: string }>;
      scripts?: string[];
      mode?: "translate" | "transliterate";
    };

    const allowedMeta: Record<
      string,
      { label: string; nativeName: string; language: string; scriptName: string }
    > = {
      devanagari: {
        label: "Devanagari",
        nativeName: "देवनागरी (हिन्दी)",
        language: "Hindi",
        scriptName: "Devanagari (देवनागरी)",
      },
      tamil: {
        label: "Tamil",
        nativeName: "தமிழ்",
        language: "Tamil",
        scriptName: "Tamil (தமிழ்)",
      },
      telugu: {
        label: "Telugu",
        nativeName: "తెలుగు",
        language: "Telugu",
        scriptName: "Telugu (తెలుగు)",
      },
      bengali: {
        label: "Bengali",
        nativeName: "বাংলা",
        language: "Bengali",
        scriptName: "Bengali (বাংলা)",
      },
    };

    const rawMessages = Array.isArray(body?.messages) ? body.messages : [];
    const messages = rawMessages
      .filter(
        (m): m is { role: "user" | "assistant"; text: string } =>
          (m?.role === "user" || m?.role === "assistant") &&
          typeof m?.text === "string" &&
          m.text.trim().length > 0
      )
      .slice(0, 60)
      .map((m) => ({ role: m.role, text: m.text.trim().slice(0, 4000) }));

    if (messages.length === 0) {
      res.status(400).json({ error: "This conversation has no text messages to export." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "The API key is not configured yet. Please check Settings > Secrets to set it up.",
      });
      return;
    }

    const requestedScripts = Array.isArray(body?.scripts) ? body.scripts : Object.keys(allowedMeta);
    const validScripts = Array.from(
      new Set(requestedScripts.filter((s) => typeof s === "string" && s in allowedMeta))
    );
    if (validScripts.length === 0) {
      res.status(400).json({ error: "Please select at least one Indian script to export." });
      return;
    }

    const mode: "translate" | "transliterate" =
      body?.mode === "transliterate" ? "transliterate" : "translate";
    const safeTitle = (body?.title || "Samvaad Conversation").trim().slice(0, 120);

    const serializedTurns = messages.map((m, idx) => ({
      index: idx,
      role: m.role,
      text: m.text,
    }));

    const convertSingleScript = async (scriptId: string) => {
      const meta = allowedMeta[scriptId];
      const instruction =
        mode === "transliterate"
          ? `Phonetic transliteration task: Rewrite the exact words of the conversation below into ${meta.scriptName} script so a reader of ${meta.scriptName} can pronounce the original words faithfully. Do NOT translate meanings — transliterate phonetically. Preserve Markdown formatting, numbers, URLs, and code blocks cleanly. Keep the exact message count (${messages.length}) and roles.`
          : `Natural translation task: Translate both the conversation title and every message accurately into natural, culturally polite ${meta.language} written strictly in ${meta.scriptName} script. Preserve Markdown formatting (headings, lists, bold, tables), numbers, URLs, and code blocks cleanly. Keep the exact message count (${messages.length}) and roles.`;

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `${instruction}\n\nTitle: ${safeTitle}\n\nMessages JSON:\n${JSON.stringify(serializedTurns)}`,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              title: { type: "string", description: `Converted title in ${meta.scriptName}.` },
              messages: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    role: { type: "string", enum: ["user", "assistant"] },
                    text: { type: "string", description: `Converted message text in ${meta.scriptName}.` },
                  },
                  required: ["role", "text"],
                },
              },
            },
            required: ["title", "messages"],
          },
        },
        store: false,
      });

      const raw = interaction.output_text?.trim() || "{}";
      const parsed = JSON.parse(raw) as {
        title?: string;
        messages?: Array<{ role?: string; text?: string }>;
      };

      const normalizedMessages = messages.map((orig, idx) => {
        const candidate = parsed.messages?.[idx];
        return {
          role: orig.role,
          text:
            candidate && typeof candidate.text === "string" && candidate.text.trim().length > 0
              ? candidate.text.trim()
              : orig.text,
        };
      });

      return {
        scriptId,
        title: (parsed.title || safeTitle).trim(),
        label: meta.label,
        nativeName: meta.nativeName,
        language: meta.language,
        messages: normalizedMessages,
      };
    };

    try {
      const settled = await Promise.allSettled(validScripts.map((s) => convertSingleScript(s)));
      const outputs: Record<
        string,
        {
          scriptId: string;
          title: string;
          label: string;
          nativeName: string;
          language: string;
          messages: Array<{ role: "user" | "assistant"; text: string }>;
        }
      > = {};
      const errors: Record<string, string> = {};

      settled.forEach((result, idx) => {
        const scriptId = validScripts[idx];
        if (result.status === "fulfilled") {
          outputs[scriptId] = result.value;
        } else {
          const apiErr = extractApiError(result.reason);
          errors[scriptId] = apiErr.message || "Could not convert this script.";
        }
      });

      if (Object.keys(outputs).length === 0) {
        res.status(502).json({
          error: "Could not convert the transcript into any selected script. Please try again.",
          errors,
        });
        return;
      }

      res.json({
        mode,
        scripts: outputs,
        errors: Object.keys(errors).length > 0 ? errors : undefined,
      });
    } catch (err) {
      const apiError = extractApiError(err);
      console.error("[/api/export-transcript] Error:", apiError.status, apiError.message);
      res.status(apiError.status).json({ error: apiError.message });
    }
  });

  app.post("/api/transcribe", async (req: Request, res: Response) => {
    const { audioBase64, mimeType, language } = req.body as {
      audioBase64?: string;
      mimeType?: string;
      language?: string;
    };

    if (!audioBase64 || !mimeType) {
      res.status(400).json({ error: "Missing audio data for transcription." });
      return;
    }

    try {
      const hint =
        language && language !== "auto"
          ? `Transcribe this speech accurately in the speaker's language and script (expected language hint: ${language}). Preserve code-mixed English words naturally. Output only the transcript.`
          : "Transcribe this speech accurately in the speaker's exact spoken language and script (supports English, Hindi, Hinglish, Tamil, Telugu, Bengali, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Assamese, Urdu, and code-mixing). Output only the transcript.";

      const interaction = await audioAi.interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          {
            type: "audio",
            data: audioBase64,
            mime_type: mimeType,
          },
          {
            type: "text",
            text: hint,
          },
        ],
        store: false,
      });

      res.json({ text: (interaction.output_text || "").trim() });
    } catch (err) {
      const apiError = extractApiError(err);
      console.error("[/api/transcribe] Error:", apiError.status, apiError.message);
      res.status(apiError.status).json({ error: apiError.message });
    }
  });

  app.post("/api/tts", async (req: Request, res: Response) => {
    const { text, language, voice } = req.body as {
      text?: string;
      language?: string;
      voice?: string;
    };

    if (!text || !text.trim()) {
      res.status(400).json({ error: "No text provided to read aloud." });
      return;
    }

    const spokenText = trimForSpeech(text);
    const locale = getTtsLocale(language);
    const selectedVoice = voice || "Kore";

    try {
      const interaction = await audioAi.interactions.create({
        model: "gemini-3.8-flash-lite-tts",
        input: [
          {
            type: "text",
            text: spokenText,
            annotations: [
              {
                type: "speech_metadata",
                style: "Warm, natural, clear, conversational Indian assistant voice with authentic pronunciation",
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [
            {
              language: locale,
              voice: selectedVoice,
            },
          ],
        },
        store: false,
      });

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: "Audio generation did not return any sound data." });
        return;
      }

      res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || "audio/wav",
      });
    } catch (err) {
      const apiError = extractApiError(err);
      console.error("[/api/tts] Error:", apiError.status, apiError.message);
      res.status(apiError.status).json({ error: apiError.message });
    }
  });

  app.post("/api/workspace-draft", async (req: Request, res: Response) => {
    const { instruction, kind, language } = req.body as {
      instruction?: string;
      kind?: "email" | "event";
      language?: string;
    };

    if (!instruction?.trim() || (kind !== "email" && kind !== "event")) {
      res.status(400).json({ error: "Please provide a valid instruction and draft type." });
      return;
    }

    const nowIst = new Date().toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "full",
      timeStyle: "short",
    });

    try {
      if (kind === "email") {
        const interaction = await ai.interactions.create({
          model: "gemini-helium",
          input: `Draft a polite, natural email based on the user's request. Language preference: ${language || "auto (mirror user's language/script)"}. Preserve Indian cultural etiquette and respect.\n\nUser request:\n${instruction.trim()}`,
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: {
              type: "object",
              properties: {
                to: { type: "string", description: "Recipient email address if mentioned, otherwise empty string." },
                subject: { type: "string", description: "Clear, concise email subject." },
                body: { type: "string", description: "Well-written email body ready to send." },
              },
              required: ["to", "subject", "body"],
            },
          },
          store: false,
        });

        const draft = JSON.parse(interaction.output_text?.trim() || "{}");
        res.json({ draft });
        return;
      }

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: `Extract a Google Calendar event from the user's request. Current local time in India (IST, UTC+05:30) is: ${nowIst}. Return ISO-8601 date-time strings with +05:30 offset (e.g., 2026-12-25T16:00:00+05:30). If duration is unspecified, default to 1 hour.\n\nUser request:\n${instruction.trim()}`,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: { type: "string", description: "Event title." },
              startIso: { type: "string", description: "Start time as ISO-8601 string with +05:30 offset." },
              endIso: { type: "string", description: "End time as ISO-8601 string with +05:30 offset." },
              location: { type: "string", description: "Location or meeting link if mentioned, else empty string." },
              description: { type: "string", description: "Short agenda or description." },
            },
            required: ["summary", "startIso", "endIso", "location", "description"],
          },
        },
        store: false,
      });

      const draft = JSON.parse(interaction.output_text?.trim() || "{}");
      res.json({ draft });
    } catch (err) {
      const apiError = extractApiError(err);
      console.error("[/api/workspace-draft] Error:", apiError.status, apiError.message);
      res.status(apiError.status).json({ error: apiError.message });
    }
  });

  // --- APP BUILDER & LAUNCHER ---
  const LAUNCHED_DIR = path.resolve(__dirname, ".launched-apps");
  if (!fs.existsSync(LAUNCHED_DIR)) {
    fs.mkdirSync(LAUNCHED_DIR, { recursive: true });
  }

  app.post("/api/build-app", async (req: Request, res: Response) => {
    const { prompt, currentHtml, currentName, language, mode, stylePreset } = req.body as {
      prompt?: string;
      currentHtml?: string;
      currentName?: string;
      language?: string;
      mode?: "app" | "website";
      stylePreset?: string;
    };

    const isWebsite = mode === "website";

    if (!prompt?.trim()) {
      res.status(400).json({
        error: isWebsite
          ? "Please describe the website you want to build or change."
          : "Please describe the app you want to build or change.",
      });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: "The API key is not configured yet. Please check Settings > Secrets to set it up.",
      });
      return;
    }

    const styleGuidanceMap: Record<string, string> = {
      modern:
        "Clean modern aesthetic: crisp neutral surfaces, subtle hairline borders, confident sans-serif display headings (Plus Jakarta Sans / Inter), restrained accent color, balanced card rhythm.",
      editorial:
        "Refined editorial magazine aesthetic: warm off-white paper canvas, expressive serif display typography (Playfair Display or Fraunces) paired with crisp body sans, generous whitespace, thin divider rules.",
      heritage:
        "Warm Indian heritage & craft aesthetic: ivory/sand canvas, deep terracotta, forest green, or muted marigold/gold accents (tasteful, never garish), subtle inline SVG geometric border motifs, welcoming typography.",
      minimal:
        "Quiet minimal aesthetic: monochrome high-contrast palette, oversized crisp typography, open grid spacing, zero visual clutter, subtle hover underlines.",
      dark:
        "Dark studio aesthetic: deep charcoal canvas (#0f1115 / #161920), crisp off-white typography, subtle translucent borders, refined single accent highlight, high legibility.",
    };

    const chosenStyle = stylePreset && styleGuidanceMap[stylePreset]
      ? styleGuidanceMap[stylePreset]
      : styleGuidanceMap.modern;

    const isRefine = Boolean(currentHtml && currentHtml.trim().length > 40);
    const systemInstruction = isWebsite
      ? `You are **Samvaad Studio Website Builder**, a senior web designer and frontend engineer crafting complete, publication-grade, responsive single-file websites tailored for India.

RULES:
- Output valid JSON matching the schema with:
  - "name": concise 2-5 word website/brand name.
  - "description": crisp 1-sentence summary of the website.
  - "summary": brief 1-sentence note explaining what you designed or changed.
  - "html": a complete, self-contained HTML5 document (<!doctype html> ... </html>).
- VISUAL STYLE: ${chosenStyle}
- Build a REAL, complete multi-section website (NOT a tiny widget or single calculator):
  1. Sticky <header> with clean brand wordmark, section links, primary CTA, and working mobile hamburger menu drawer.
  2. Full-bleed or framed Hero section with strong typographic headline, concise subhead, primary + secondary CTA buttons, and crafted inline SVG / CSS geometric visual composition (never broken external image URLs).
  3. Rich domain-appropriate sections (e.g., Menu/Services/Products with interactive category filter tabs, About/Story, Highlights/Gallery grid using crisp inline SVG or typographic art cards, Testimonials, Pricing/Packages if relevant, FAQ accordion).
  4. Working Contact / Booking / RSVP / Inquiry form section with client-side validation and inline confirmation feedback.
  5. Complete <footer> with brand summary, quick links, IST hours or realistic Indian city details where appropriate, and copyright notice.
- Include ALL CSS inside <style> and ALL JavaScript inside <script>. Use Google Fonts (pairing display + body + Noto Sans Devanagari/Indic fonts when regional scripts appear).
- Avoid external unverified images (no random stock URLs or broken links). Use tasteful CSS gradients, crisp inline SVG artwork/patterns/icons, and clean typographic cards.
- Handle Indian languages, scripts, and conventions (₹ INR, lakhs/crores, IST, local etiquette) naturally when relevant to the prompt or selected language (${language || "auto"}).
- Ensure mobile-first responsiveness (looks polished at 390px phone, 768px tablet, and 1440px desktop), WCAG AA contrast, smooth scroll, and keyboard-accessible controls.
- Wrap any localStorage/sessionStorage calls in try/catch with an in-memory fallback because the website runs inside a sandboxed preview iframe.
- Do NOT use window.alert(), window.confirm(), or window.prompt(); use inline feedback or custom modals.
- Never leave placeholders or "TODO" stubs; every nav link, filter tab, accordion, drawer, modal, and form must work smoothly.`
      : `You are **Samvaad Studio App Builder**, a senior frontend engineer building polished, complete, working single-file web apps tailored for India.

RULES:
- Output valid JSON matching the schema with:
  - "name": concise 2-5 word app name.
  - "description": crisp 1-sentence summary of what the app does.
  - "summary": brief 1-sentence note explaining what you built or changed.
  - "html": a complete, self-contained HTML5 document (<!doctype html> ... </html>).
- Include ALL CSS inside <style> and ALL JavaScript inside <script>. Avoid external unverified images (use clean inline SVG, CSS gradients, or crisp typographic icons).
- Use Google Fonts optionally for crisp typography (e.g., Plus Jakarta Sans + Noto Sans Devanagari if Hindi/Indic text is used).
- Make the UI refined, spacious, mobile-responsive, WCAG-accessible, with balanced neutral surfaces and tasteful contrast. Avoid neon purple clutter.
- Handle Indian languages, scripts, and conventions (₹ INR, lakhs/crores, IST) naturally when relevant to the prompt or selected language (${language || "auto"}).
- Wrap any localStorage/sessionStorage calls in try/catch with an in-memory fallback because the app runs inside a sandboxed preview iframe.
- Do NOT use window.alert(), window.confirm(), or window.prompt(); build inline feedback or custom modals instead.
- Never include placeholders or "TODO" stubs; every button, filter, tab, form, and calculation must work completely.`;

    const subjectLabel = isWebsite ? "website" : "web app";
    const inputText = isRefine
      ? `Update this existing ${subjectLabel} "${currentName || (isWebsite ? "Website" : "App")}" according to the user's request. Preserve all existing working sections and features unless asked to remove them.\n\nChange request:\n${prompt.trim()}\n\nCurrent HTML:\n${currentHtml!.slice(0, 60000)}`
      : `Build a complete, polished, fully responsive single-file ${subjectLabel} based on this request:\n\n${prompt.trim()}`;

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        input: inputText,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "medium",
        },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              name: { type: "string", description: `Short 2-5 word ${subjectLabel} title.` },
              description: { type: "string", description: `One-sentence ${subjectLabel} description.` },
              category: {
                type: "string",
                description: isWebsite
                  ? "Single category tag: Business, Portfolio, Dining, Event, Hospitality, Education, Retail, or Media."
                  : "Single category tag: Finance, Utility, Productivity, Business, Media, Learning, or Everyday.",
              },
              summary: { type: "string", description: "Short summary of what was created or updated." },
              html: { type: "string", description: "Complete self-contained <!doctype html> document." },
            },
            required: ["name", "description", "category", "summary", "html"],
          },
        },
        store: false,
      });

      const raw = interaction.output_text?.trim() || "";
      const parsed = JSON.parse(raw) as {
        name?: string;
        description?: string;
        category?: string;
        summary?: string;
        html?: string;
      };

      if (!parsed?.html || !parsed.html.includes("<")) {
        res.status(502).json({ error: "The builder did not return valid HTML. Please try again." });
        return;
      }

      res.json({
        name: (parsed.name || currentName || (isWebsite ? "Untitled Website" : "Untitled App"))
          .trim()
          .slice(0, 60),
        description: (parsed.description || "").trim().slice(0, 200),
        category: (parsed.category || "").trim().slice(0, 24) || undefined,
        summary: (
          parsed.summary ||
          (isRefine ? `Updated your ${subjectLabel}.` : `Created your ${subjectLabel}.`)
        ).trim(),
        html: parsed.html,
      });
    } catch (err) {
      const apiError = extractApiError(err);
      console.error("[/api/build-app] Error:", apiError.status, apiError.message);
      res.status(apiError.status).json({ error: apiError.message });
    }
  });

  app.post("/api/apps/publish", (req: Request, res: Response) => {
    const { name, html, slug: existingSlug } = req.body as {
      name?: string;
      html?: string;
      slug?: string;
    };

    if (!html || typeof html !== "string" || html.length > 2_000_000) {
      res.status(400).json({ error: "Invalid or oversized app HTML." });
      return;
    }

    const cleanBase = (name || "samvaad-app")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "samvaad-app";

    const slug =
      existingSlug && /^[a-z0-9-]{4,64}$/.test(existingSlug)
        ? existingSlug
        : `${cleanBase}-${Date.now().toString(36).slice(-5)}`;

    const targetPath = path.resolve(LAUNCHED_DIR, `${slug}.html`);
    if (!targetPath.startsWith(LAUNCHED_DIR + path.sep)) {
      res.status(400).json({ error: "Invalid app identifier." });
      return;
    }

    try {
      fs.writeFileSync(targetPath, html, "utf-8");
      res.json({
        slug,
        url: `/launched/${slug}`,
        publishedAt: Date.now(),
      });
    } catch (err) {
      console.error("[/api/apps/publish] Error:", err);
      res.status(500).json({ error: "Could not publish app." });
    }
  });

  app.get("/api/apps/published", (_req: Request, res: Response) => {
    try {
      const files = fs.readdirSync(LAUNCHED_DIR).filter((f) => f.endsWith(".html"));
      const items = files
        .map((file) => {
          const slug = file.slice(0, -5);
          if (!/^[a-z0-9-]{4,64}$/.test(slug)) return null;
          const full = path.resolve(LAUNCHED_DIR, file);
          if (!full.startsWith(LAUNCHED_DIR + path.sep)) return null;
          const stat = fs.statSync(full);
          return {
            slug,
            url: `/launched/${slug}`,
            sizeBytes: stat.size,
            publishedAt: stat.mtimeMs,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .sort((a, b) => b.publishedAt - a.publishedAt);
      res.json({ items });
    } catch (err) {
      console.error("[/api/apps/published] Error:", err);
      res.status(500).json({ error: "Could not list published apps." });
    }
  });

  app.delete("/api/apps/published/:slug", (req: Request, res: Response) => {
    const slug = String(req.params.slug || "");
    if (!/^[a-z0-9-]{4,64}$/.test(slug)) {
      res.status(400).json({ error: "Invalid app identifier." });
      return;
    }
    const targetPath = path.resolve(LAUNCHED_DIR, `${slug}.html`);
    if (!targetPath.startsWith(LAUNCHED_DIR + path.sep)) {
      res.status(400).json({ error: "Invalid app identifier." });
      return;
    }
    try {
      if (fs.existsSync(targetPath)) {
        fs.unlinkSync(targetPath);
      }
      res.json({ ok: true, slug });
    } catch (err) {
      console.error("[DELETE /api/apps/published/:slug] Error:", err);
      res.status(500).json({ error: "Could not unpublish app." });
    }
  });

  app.get("/launched/:slug", (req: Request, res: Response) => {
    const slug = String(req.params.slug || "");
    if (!/^[a-z0-9-]{4,64}$/.test(slug)) {
      res.status(404).send("App not found.");
      return;
    }

    const targetPath = path.resolve(LAUNCHED_DIR, `${slug}.html`);
    if (!targetPath.startsWith(LAUNCHED_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).send("This launched app is no longer available.");
      return;
    }

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    // Strict sandbox isolation so launched user HTML cannot read Samvaad's origin or tokens.
    res.setHeader(
      "Content-Security-Policy",
      "sandbox allow-scripts allow-forms allow-downloads; default-src 'self' https: data: blob: 'unsafe-inline' 'unsafe-eval';"
    );
    res.send(fs.readFileSync(targetPath, "utf-8"));
  });

  // Serve Vite middleware in development, static dist in production
  if (!isProduction) {
    process.env.DISABLE_HMR = process.env.DISABLE_HMR ?? "true";
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });
    // Vite 8's @vite/client still invokes transport.connect() in middlewareMode
    // even with hmr: false / ws: false, throwing "WebSocket closed without opened."
    // Strip just the auto-connect call while preserving updateStyle/removeStyle/createHotContext.
    app.get("/@vite/client", async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            "transport.connect(createHMRHandler(handleMessage));",
            "/* HMR disabled in preview */"
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            "else return;"
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            "else return undefined;"
          );
        res.setHeader("Content-Type", "application/javascript; charset=utf-8");
        res.setHeader("Cache-Control", "no-store");
        res.send(patched);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    const indexHtmlPath = path.join(distPath, "index.html");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      if (fs.existsSync(indexHtmlPath)) {
        res.sendFile(indexHtmlPath);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Samvaad server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start Samvaad server:", err);
  process.exit(1);
});
