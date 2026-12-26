import type { ChatMessage, SourceCitation, ThinkingMode, ToneMode } from "../types";
import { estimateTokensFromText, recordApiUsage } from "./usageTracker";

export interface StreamChatParams {
  messages: ChatMessage[];
  language: string;
  tone: ToneMode;
  thinking: ThinkingMode;
  webSearch: boolean;
  jsonOutput?: boolean;
  regionHint?: string;
  workspaceContext?: string;
  customSystemInstruction?: string;
  signal: AbortSignal;
  onDelta: (chunk: string) => void;
  onSources: (sources: SourceCitation[]) => void;
}

export async function streamChat(params: StreamChatParams): Promise<void> {
  const payload = {
    messages: params.messages.map((m) => ({
      role: m.role,
      text: m.text,
      attachments: m.attachments
        ?.filter((a) => a.data && a.data.length > 0)
        .map((a) => ({
          name: a.name,
          mimeType: a.mimeType,
          data: a.data,
        })),
    })),
    language: params.language,
    tone: params.tone,
    thinking: params.thinking,
    webSearch: params.webSearch,
    jsonOutput: params.jsonOutput,
    regionHint: params.regionHint,
    workspaceContext: params.workspaceContext,
    customSystemInstruction: params.customSystemInstruction,
  };

  const startedAt = Date.now();
  const inputTokens =
    params.messages.reduce((sum, m) => sum + estimateTokensFromText(m.text), 0) +
    estimateTokensFromText(params.customSystemInstruction || "") +
    estimateTokensFromText(params.workspaceContext || "");
  let outputText = "";

  const response = await fetch("/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: params.signal,
  });

  if (!response.ok) {
    let errorMsg = `Request failed (${response.status})`;
    try {
      const json = (await response.json()) as { error?: string };
      if (json?.error) errorMsg = json.error;
    } catch {
      // Fallback to generic message
    }
    recordApiUsage({
      endpoint: "chat",
      inputTokens,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
      status: response.status === 429 ? "rate_limited" : "error",
      httpStatus: response.status,
      detail: errorMsg,
    });
    throw new Error(errorMsg);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    recordApiUsage({
      endpoint: "chat",
      inputTokens,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
      status: "error",
      detail: "Stream unavailable",
    });
    throw new Error("Could not open response stream.");
  }

  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const parts = buffer.split("\n\n");
      buffer = parts.pop() || "";

      for (const part of parts) {
        const lines = part.split("\n");
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const raw = line.slice(5).trim();
          if (!raw) continue;
          try {
            const event = JSON.parse(raw) as {
              type: string;
              text?: string;
              sources?: SourceCitation[];
              message?: string;
            };
            if (event.type === "delta" && event.text) {
              outputText += event.text;
              params.onDelta(event.text);
            } else if (event.type === "sources" && Array.isArray(event.sources)) {
              params.onSources(event.sources);
            } else if (event.type === "error") {
              throw new Error(event.message || "The assistant encountered an error.");
            }
          } catch (err) {
            if (err instanceof SyntaxError) continue;
            throw err;
          }
        }
      }
    }
    recordApiUsage({
      endpoint: "chat",
      inputTokens,
      outputTokens: estimateTokensFromText(outputText),
      durationMs: Date.now() - startedAt,
      status: "ok",
      httpStatus: response.status,
      detail: params.language,
    });
  } catch (err) {
    recordApiUsage({
      endpoint: "chat",
      inputTokens,
      outputTokens: estimateTokensFromText(outputText),
      durationMs: Date.now() - startedAt,
      status: "error",
      httpStatus: response.status,
      detail: err instanceof Error ? err.message : "Stream interrupted",
    });
    throw err;
  }
}

export async function generateChatTitle(message: string, language: string): Promise<string> {
  const startedAt = Date.now();
  const inputTokens = estimateTokensFromText(message);
  try {
    const res = await fetch("/api/title", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, language }),
    });
    if (!res.ok) {
      recordApiUsage({
        endpoint: "title",
        inputTokens,
        outputTokens: 0,
        durationMs: Date.now() - startedAt,
        status: res.status === 429 ? "rate_limited" : "error",
        httpStatus: res.status,
      });
      return message.slice(0, 40);
    }
    const data = (await res.json()) as { title?: string };
    const title = data.title?.trim() || message.slice(0, 40);
    recordApiUsage({
      endpoint: "title",
      inputTokens,
      outputTokens: estimateTokensFromText(title),
      durationMs: Date.now() - startedAt,
      status: "ok",
      httpStatus: res.status,
      detail: language,
    });
    return title;
  } catch {
    recordApiUsage({
      endpoint: "title",
      inputTokens,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
      status: "error",
    });
    return message.slice(0, 40);
  }
}

export type IndianScriptId = "devanagari" | "tamil" | "telugu" | "bengali";

export interface MultiScriptConvertedSection {
  scriptId: IndianScriptId;
  title: string;
  label: string;
  nativeName: string;
  language: string;
  messages: Array<{ role: "user" | "assistant"; text: string }>;
}

export interface MultiScriptExportResponse {
  mode: "translate" | "transliterate";
  scripts: Partial<Record<IndianScriptId, MultiScriptConvertedSection>>;
  errors?: Partial<Record<IndianScriptId, string>>;
}

export async function exportMultiScriptTranscript(params: {
  title: string;
  messages: Array<{ role: "user" | "assistant"; text: string }>;
  scripts: IndianScriptId[];
  mode: "translate" | "transliterate";
}): Promise<MultiScriptExportResponse> {
  const startedAt = Date.now();
  const inputTokens = params.messages.reduce((sum, m) => sum + estimateTokensFromText(m.text), 0) * params.scripts.length;
  const res = await fetch("/api/export-transcript", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  const data = (await res.json()) as MultiScriptExportResponse & { error?: string };
  if (!res.ok || !data.scripts) {
    recordApiUsage({
      endpoint: "export_transcript",
      inputTokens,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
      status: res.status === 429 ? "rate_limited" : "error",
      httpStatus: res.status,
      detail: data.error,
    });
    throw new Error(data.error || "Could not export multi-script transcript.");
  }
  const outputChars = Object.values(data.scripts).reduce(
    (sum, s) => sum + (s?.messages.reduce((ms, m) => ms + m.text.length, 0) || 0),
    0,
  );
  recordApiUsage({
    endpoint: "export_transcript",
    inputTokens,
    outputTokens: Math.max(1, Math.ceil(outputChars / 3.6)),
    durationMs: Date.now() - startedAt,
    status: "ok",
    httpStatus: res.status,
    detail: params.scripts.join(", "),
  });
  return data;
}

export interface TranslateMessageResponse {
  translations: Record<string, string>;
  errors?: Record<string, string>;
}

export async function translateMessageBatch(params: {
  text: string;
  targetLanguages: string[];
  signal?: AbortSignal;
}): Promise<TranslateMessageResponse> {
  const startedAt = Date.now();
  const inputTokens = estimateTokensFromText(params.text) * Math.max(1, params.targetLanguages.length);
  const res = await fetch("/api/translate-message", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: params.text,
      targetLanguages: params.targetLanguages,
    }),
    signal: params.signal,
  });

  const data = (await res.json().catch(() => ({}))) as Partial<TranslateMessageResponse> & {
    error?: string;
  };
  if (!res.ok || !data.translations) {
    recordApiUsage({
      endpoint: "translate",
      inputTokens,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
      status: res.status === 429 ? "rate_limited" : "error",
      httpStatus: res.status,
      detail: data.error,
    });
    throw new Error(data.error || "Could not translate message.");
  }
  const outText = Object.values(data.translations).join(" ");
  recordApiUsage({
    endpoint: "translate",
    inputTokens,
    outputTokens: estimateTokensFromText(outText),
    durationMs: Date.now() - startedAt,
    status: "ok",
    httpStatus: res.status,
    detail: params.targetLanguages.join(", "),
  });
  return {
    translations: data.translations,
    errors: data.errors,
  };
}

export async function transcribeAudio(
  audioBase64: string,
  mimeType: string,
  language: string
): Promise<string> {
  const startedAt = Date.now();
  // Approximate audio input tokens from encoded payload size
  const inputTokens = Math.max(60, Math.round(audioBase64.length / 80));
  const res = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audioBase64, mimeType, language }),
  });

  const data = (await res.json()) as { text?: string; error?: string };
  if (!res.ok) {
    recordApiUsage({
      endpoint: "transcribe",
      inputTokens,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
      status: res.status === 429 ? "rate_limited" : "error",
      httpStatus: res.status,
      detail: data.error,
    });
    throw new Error(data.error || "Voice transcription failed.");
  }
  const text = data.text || "";
  recordApiUsage({
    endpoint: "transcribe",
    inputTokens,
    outputTokens: estimateTokensFromText(text),
    durationMs: Date.now() - startedAt,
    status: "ok",
    httpStatus: res.status,
    detail: language,
  });
  return text;
}

export async function synthesizeSpeech(
  text: string,
  language: string,
  voice: string
): Promise<{ audioBase64: string; mimeType: string }> {
  const startedAt = Date.now();
  const inputTokens = estimateTokensFromText(text);
  const res = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language, voice }),
  });

  const data = (await res.json()) as { audioBase64?: string; mimeType?: string; error?: string };
  if (!res.ok || !data.audioBase64) {
    recordApiUsage({
      endpoint: "tts",
      inputTokens,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
      status: res.status === 429 ? "rate_limited" : "error",
      httpStatus: res.status,
      detail: data.error,
    });
    throw new Error(data.error || "Could not generate voice playback.");
  }
  recordApiUsage({
    endpoint: "tts",
    inputTokens,
    outputTokens: Math.max(80, Math.round(data.audioBase64.length / 240)),
    durationMs: Date.now() - startedAt,
    status: "ok",
    httpStatus: res.status,
    detail: `${language} · ${voice}`,
  });
  return {
    audioBase64: data.audioBase64,
    mimeType: data.mimeType || "audio/wav",
  };
}

export async function draftWorkspaceAction(
  instruction: string,
  kind: "email" | "event",
  language: string
): Promise<Record<string, string>> {
  const startedAt = Date.now();
  const inputTokens = estimateTokensFromText(instruction);
  const res = await fetch("/api/workspace-draft", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ instruction, kind, language }),
  });

  const data = (await res.json()) as { draft?: Record<string, string>; error?: string };
  if (!res.ok || !data.draft) {
    recordApiUsage({
      endpoint: "workspace_draft",
      inputTokens,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
      status: res.status === 429 ? "rate_limited" : "error",
      httpStatus: res.status,
      detail: data.error,
    });
    throw new Error(data.error || "Could not prepare draft.");
  }
  recordApiUsage({
    endpoint: "workspace_draft",
    inputTokens,
    outputTokens: estimateTokensFromText(JSON.stringify(data.draft)),
    durationMs: Date.now() - startedAt,
    status: "ok",
    httpStatus: res.status,
    detail: kind,
  });
  return data.draft;
}

export interface BuildAppResult {
  name: string;
  description: string;
  summary: string;
  category?: string;
  html: string;
}

export async function buildApp(params: {
  prompt: string;
  currentHtml?: string;
  currentName?: string;
  language: string;
  mode?: "app" | "website";
  stylePreset?: string;
}): Promise<BuildAppResult> {
  const startedAt = Date.now();
  const inputTokens =
    estimateTokensFromText(params.prompt) + estimateTokensFromText(params.currentHtml || "");
  const res = await fetch("/api/build-app", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  const data = (await res.json()) as Partial<BuildAppResult> & { error?: string };
  if (!res.ok || !data.html) {
    recordApiUsage({
      endpoint: "build_app",
      inputTokens,
      outputTokens: 0,
      durationMs: Date.now() - startedAt,
      status: res.status === 429 ? "rate_limited" : "error",
      httpStatus: res.status,
      detail: data.error,
    });
    throw new Error(
      data.error || (params.mode === "website" ? "Could not build the website." : "Could not build the app.")
    );
  }
  recordApiUsage({
    endpoint: "build_app",
    inputTokens,
    outputTokens: estimateTokensFromText(data.html) + estimateTokensFromText(data.summary || ""),
    durationMs: Date.now() - startedAt,
    status: "ok",
    httpStatus: res.status,
    detail: data.name || params.mode || "app",
  });
  return {
    name: data.name || (params.mode === "website" ? "Untitled Website" : "Untitled App"),
    description: data.description || "",
    summary:
      data.summary ||
      (params.mode === "website" ? "Your website is ready." : "Your app is ready."),
    category: data.category,
    html: data.html,
  };
}

export async function publishApp(params: {
  name: string;
  html: string;
  slug?: string;
}): Promise<{ slug: string; url: string; publishedAt: number }> {
  const res = await fetch("/api/apps/publish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });

  const data = (await res.json()) as {
    slug?: string;
    url?: string;
    publishedAt?: number;
    error?: string;
  };
  if (!res.ok || !data.url || !data.slug) {
    throw new Error(data.error || "Could not launch app.");
  }
  return {
    slug: data.slug,
    url: data.url,
    publishedAt: data.publishedAt || Date.now(),
  };
}

export interface PublishedAppInfo {
  slug: string;
  url: string;
  sizeBytes: number;
  publishedAt: number;
}

export async function listPublishedApps(): Promise<PublishedAppInfo[]> {
  const res = await fetch("/api/apps/published");
  if (!res.ok) return [];
  const data = (await res.json()) as { items?: PublishedAppInfo[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function unpublishApp(slug: string): Promise<void> {
  const res = await fetch(`/api/apps/published/${encodeURIComponent(slug)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || "Could not unpublish app.");
  }
}

export type CurrencyCode = "INR" | "USD" | "EUR" | "GBP";

export interface ExchangeRatesResponse {
  base: "USD";
  rates: Record<CurrencyCode, number>;
  source: string;
  updatedAt: string;
  cached?: boolean;
  stale?: boolean;
}

export async function fetchExchangeRates(refresh = false): Promise<ExchangeRatesResponse> {
  const url = refresh ? "/api/exchange-rates?refresh=1" : "/api/exchange-rates";
  const res = await fetch(url);
  const data = (await res.json().catch(() => ({}))) as Partial<ExchangeRatesResponse> & {
    error?: string;
  };
  if (!res.ok || !data.rates) {
    throw new Error(data.error || "Could not load live exchange rates.");
  }
  return {
    base: "USD",
    rates: data.rates,
    source: data.source || "Live FX",
    updatedAt: data.updatedAt || new Date().toISOString(),
    cached: Boolean(data.cached),
    stale: Boolean(data.stale),
  };
}
