import type { IndianScriptId, MultiScriptConvertedSection } from "./api";
import type { Conversation } from "../types";

export type ExportLayoutMode = "sectioned" | "parallel";
export type ExportFileFormat = "html" | "md" | "json";

export interface ScriptOption {
  id: IndianScriptId;
  label: string;
  nativeName: string;
  glyph: string;
  languageLabel: string;
  fontFamily: string;
  accent: string;
}

export const INDIAN_SCRIPT_OPTIONS: ScriptOption[] = [
  {
    id: "devanagari",
    label: "Devanagari",
    nativeName: "देवनागरी (हिन्दी)",
    glyph: "अ",
    languageLabel: "Hindi",
    fontFamily: "'Noto Sans Devanagari', sans-serif",
    accent: "#0284c7",
  },
  {
    id: "tamil",
    label: "Tamil",
    nativeName: "தமிழ்",
    glyph: "அ",
    languageLabel: "Tamil",
    fontFamily: "'Noto Sans Tamil', sans-serif",
    accent: "#059669",
  },
  {
    id: "telugu",
    label: "Telugu",
    nativeName: "తెలుగు",
    glyph: "అ",
    languageLabel: "Telugu",
    fontFamily: "'Noto Sans Telugu', sans-serif",
    accent: "#7c3aed",
  },
  {
    id: "bengali",
    label: "Bengali",
    nativeName: "বাংলা",
    glyph: "অ",
    languageLabel: "Bengali",
    fontFamily: "'Noto Sans Bengali', sans-serif",
    accent: "#d97706",
  },
];

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function makeBaseSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36) || "samvaad-transcript"
  );
}

export function buildConsolidatedMarkdown(params: {
  conversation: Conversation;
  scriptOrder: IndianScriptId[];
  scripts: Partial<Record<IndianScriptId, MultiScriptConvertedSection>>;
  mode: "translate" | "transliterate";
  layout: ExportLayoutMode;
  includeOriginal: boolean;
}): string {
  const { conversation, scriptOrder, scripts, mode, layout, includeOriginal } = params;
  const presentIds = scriptOrder.filter((id) => Boolean(scripts[id]));
  const dateStr = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });

  const lines: string[] = [
    `# ${conversation.title}`,
    "",
    `> **Samvaad Studio — Consolidated Multi-Script Transcript**  `,
    `> Mode: ${mode === "translate" ? "Natural Translation" : "Phonetic Transliteration"} · Layout: ${layout === "parallel" ? "Parallel Turn-by-Turn" : "Sectioned by Script"} · Generated: ${dateStr} IST`,
    `> Included scripts: ${[
      ...(includeOriginal ? ["Original"] : []),
      ...presentIds.map((id) => scripts[id]!.nativeName),
    ].join(" · ")}`,
    "",
    "---",
    "",
  ];

  if (layout === "sectioned") {
    lines.push("## Contents", "");
    if (includeOriginal) {
      lines.push(`- [Original Transcript](#original-transcript)`);
    }
    presentIds.forEach((id) => {
      const sec = scripts[id]!;
      lines.push(`- [${sec.label} — ${sec.nativeName}](#${id})`);
    });
    lines.push("", "---", "");

    if (includeOriginal) {
      lines.push(`<a id="original-transcript"></a>`, "## Original Transcript", "");
      conversation.messages.forEach((msg, idx) => {
        lines.push(`### ${idx + 1}. ${msg.role === "user" ? "You" : "Samvaad"}`, "", msg.text.trim(), "");
      });
      lines.push("---", "");
    }

    presentIds.forEach((id) => {
      const sec = scripts[id]!;
      lines.push(
        `<a id="${id}"></a>`,
        `## ${sec.label} — ${sec.nativeName}`,
        "",
        `**Title:** ${sec.title}`,
        ""
      );
      sec.messages.forEach((msg, idx) => {
        lines.push(`### ${idx + 1}. ${msg.role === "user" ? "You" : "Samvaad"}`, "", msg.text.trim(), "");
      });
      lines.push("---", "");
    });
  } else {
    conversation.messages.forEach((origMsg, idx) => {
      const speaker = origMsg.role === "user" ? "You" : "Samvaad";
      lines.push(`## Turn ${idx + 1} · ${speaker}`, "");
      if (includeOriginal) {
        lines.push(`### Original`, "", origMsg.text.trim(), "");
      }
      presentIds.forEach((id) => {
        const sec = scripts[id]!;
        const msg = sec.messages[idx];
        if (!msg) return;
        lines.push(`### ${sec.label} (${sec.nativeName})`, "", msg.text.trim(), "");
      });
      lines.push("---", "");
    });
  }

  return lines.join("\n").trimEnd() + "\n";
}

export function buildConsolidatedHtml(params: {
  conversation: Conversation;
  scriptOrder: IndianScriptId[];
  scripts: Partial<Record<IndianScriptId, MultiScriptConvertedSection>>;
  mode: "translate" | "transliterate";
  layout: ExportLayoutMode;
  includeOriginal: boolean;
}): string {
  const { conversation, scriptOrder, scripts, mode, layout, includeOriginal } = params;
  const presentIds = scriptOrder.filter((id) => Boolean(scripts[id]));
  const dateStr = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });

  const optMap = new Map(INDIAN_SCRIPT_OPTIONS.map((o) => [o.id, o]));

  const renderMessageBlock = (role: "user" | "assistant", text: string, font?: string) => {
    const safeRole = role === "user" ? "You" : "Samvaad";
    const styleAttr = font ? ` style="font-family:${escapeHtml(font)}"` : "";
    return `<div class="msg msg-${role}"><div class="role">${safeRole}</div><div class="body"${styleAttr}>${escapeHtml(text.trim())}</div></div>`;
  };

  let bodyContent = "";
  if (layout === "sectioned") {
    const navLinks = [
      ...(includeOriginal ? [`<a class="chip" href="#sec-original">Original</a>`] : []),
      ...presentIds.map((id) => {
        const sec = scripts[id]!;
        const opt = optMap.get(id);
        return `<a class="chip" href="#sec-${id}" style="border-color:${opt?.accent || "#0284c7"}33"><span class="dot" style="background:${opt?.accent || "#0284c7"}"></span>${escapeHtml(sec.label)}</a>`;
      }),
    ].join("");

    bodyContent += `<nav class="jump-nav no-print">${navLinks}</nav>`;

    if (includeOriginal) {
      bodyContent += `<section class="sheet" id="sec-original"><div class="sheet-head"><span class="badge">Original</span><h2>${escapeHtml(conversation.title)}</h2></div>${conversation.messages
        .map((m) => renderMessageBlock(m.role, m.text))
        .join("")}</section>`;
    }

    for (const id of presentIds) {
      const sec = scripts[id]!;
      const opt = optMap.get(id);
      bodyContent += `<section class="sheet" id="sec-${id}"><div class="sheet-head"><span class="badge" style="color:${opt?.accent || "#0284c7"};background:${opt?.accent || "#0284c7"}14">${escapeHtml(sec.label)} · ${escapeHtml(sec.nativeName)}</span><h2 style="font-family:${escapeHtml(opt?.fontFamily || "inherit")}">${escapeHtml(sec.title)}</h2></div>${sec.messages
        .map((m) => renderMessageBlock(m.role, m.text, opt?.fontFamily))
        .join("")}</section>`;
    }
  } else {
    bodyContent += conversation.messages
      .map((origMsg, idx) => {
        const speaker = origMsg.role === "user" ? "You" : "Samvaad";
        const cols: string[] = [];
        if (includeOriginal) {
          cols.push(
            `<div class="col"><div class="col-head">Original</div><div class="col-body">${escapeHtml(origMsg.text.trim())}</div></div>`
          );
        }
        for (const id of presentIds) {
          const sec = scripts[id]!;
          const opt = optMap.get(id);
          const msg = sec.messages[idx];
          if (!msg) continue;
          cols.push(
            `<div class="col"><div class="col-head" style="color:${opt?.accent || "#0284c7"}">${escapeHtml(sec.label)} · ${escapeHtml(sec.nativeName)}</div><div class="col-body" style="font-family:${escapeHtml(opt?.fontFamily || "inherit")}">${escapeHtml(msg.text.trim())}</div></div>`
          );
        }
        return `<section class="sheet turn-card"><div class="turn-head"><span class="badge">Turn ${idx + 1}</span><span class="speaker speaker-${origMsg.role}">${speaker}</span></div><div class="grid">${cols.join("")}</div></section>`;
      })
      .join("");
  }

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(conversation.title)} — Multi-Script Transcript</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Bengali:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;500;600&family=Noto+Sans+Tamil:wght@400;500;600&family=Noto+Sans+Telugu:wght@400;500;600&display=swap" rel="stylesheet" />
<style>
  :root{--bg:#edf6fc;--card:#ffffff;--ink:#0f172a;--muted:#475569;--border:rgba(15,23,42,.08);--sky:#0284c7;}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:'Inter',system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--ink);line-height:1.65;padding:32px 16px 64px;}
  .wrap{max-width:1100px;margin:0 auto;}
  .hero{background:var(--card);border:1px solid var(--border);border-radius:24px;padding:24px 28px;margin-bottom:20px;display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:16px;box-shadow:0 10px 30px rgba(15,23,42,.05);}
  .eyebrow{font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--sky);margin-bottom:6px;}
  h1{font-size:24px;font-weight:700;letter-spacing:-.02em;line-height:1.25;}
  .meta{font-size:12px;color:var(--muted);margin-top:6px;}
  .print-btn{background:#0f172a;color:#fff;border:0;border-radius:999px;padding:9px 18px;font-size:12px;font-weight:600;cursor:pointer;}
  .print-btn:hover{opacity:.9;}
  .jump-nav{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:18px;}
  .chip{display:inline-flex;align-items:center;gap:6px;text-decoration:none;background:#fff;border:1px solid var(--border);color:var(--ink);padding:7px 14px;border-radius:999px;font-size:12px;font-weight:600;}
  .dot{width:8px;height:8px;border-radius:99px;}
  .sheet{background:var(--card);border:1px solid var(--border);border-radius:22px;padding:22px 24px;margin-bottom:18px;box-shadow:0 8px 24px rgba(15,23,42,.04);page-break-inside:avoid;}
  .sheet-head{display:flex;flex-direction:column;gap:6px;padding-bottom:14px;margin-bottom:14px;border-bottom:1px solid var(--border);}
  .sheet-head h2{font-size:18px;font-weight:700;}
  .badge{display:inline-flex;width:fit-content;font-size:11px;font-weight:700;padding:3px 10px;border-radius:999px;background:#e0f2fe;color:#0369a1;}
  .msg{padding:12px 14px;border-radius:14px;margin-bottom:10px;border:1px solid var(--border);}
  .msg-user{background:#f0f9ff;}
  .msg-assistant{background:#f8fafc;}
  .role{font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:.07em;color:var(--muted);margin-bottom:4px;}
  .body{white-space:pre-wrap;font-size:14px;color:var(--ink);}
  .turn-head{display:flex;align-items:center;gap:10px;margin-bottom:14px;}
  .speaker{font-size:13px;font-weight:700;}
  .speaker-user{color:var(--sky);}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;}
  .col{background:#f8fafc;border:1px solid var(--border);border-radius:14px;padding:12px 14px;}
  .col-head{font-size:11px;font-weight:700;margin-bottom:6px;}
  .col-body{white-space:pre-wrap;font-size:13.5px;}
  @media print{body{background:#fff;padding:0;}.no-print{display:none!important;}.sheet{box-shadow:none;border-color:#cbd5e1;}}
</style>
</head>
<body>
<div class="wrap">
  <header class="hero">
    <div>
      <div class="eyebrow">Samvaad Studio · Consolidated Multi-Script Transcript</div>
      <h1>${escapeHtml(conversation.title)}</h1>
      <div class="meta">${mode === "translate" ? "Natural translation" : "Phonetic transliteration"} · ${layout === "parallel" ? "Parallel turn-by-turn" : "Sectioned by script"} · ${escapeHtml(dateStr)} IST</div>
    </div>
    <button class="print-btn no-print" onclick="window.print()">Print / Save PDF</button>
  </header>
  ${bodyContent}
</div>
</body>
</html>`;
}

export function buildConsolidatedJson(params: {
  conversation: Conversation;
  scriptOrder: IndianScriptId[];
  scripts: Partial<Record<IndianScriptId, MultiScriptConvertedSection>>;
  mode: "translate" | "transliterate";
  includeOriginal: boolean;
}): string {
  const { conversation, scriptOrder, scripts, mode, includeOriginal } = params;
  const present = scriptOrder.filter((id) => Boolean(scripts[id])).map((id) => scripts[id]!);

  return JSON.stringify(
    {
      schema: "samvaad-multilingual-transcript-v1",
      exportedAt: new Date().toISOString(),
      mode,
      title: conversation.title,
      sourceLanguage: conversation.language,
      original: includeOriginal
        ? conversation.messages.map((m) => ({ role: m.role, text: m.text }))
        : undefined,
      scripts: present,
    },
    null,
    2
  );
}

export function downloadConsolidatedTranscript(params: {
  title: string;
  format: ExportFileFormat;
  content: string;
}): string {
  const ext = params.format;
  const mime =
    ext === "html"
      ? "text/html;charset=utf-8"
      : ext === "json"
      ? "application/json;charset=utf-8"
      : "text/markdown;charset=utf-8";
  const filename = `${makeBaseSlug(params.title)}-multi-script.${ext}`;
  const blob = new Blob([params.content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
