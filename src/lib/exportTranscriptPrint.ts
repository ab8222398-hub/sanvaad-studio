import { INDIAN_LANGUAGES } from "../data/languages";
import type { BilingualSession, Conversation } from "../types";

/**
 * Converts Markdown-formatted assistant text into clean WhatsApp-ready syntax:
 * - **bold** -> *bold*
 * - Headings (# Heading) -> *HEADING*
 * - Markdown links [text](url) -> text (url)
 * - Unwraps horizontal rules and collapses excessive blank lines
 */
export function formatForWhatsApp(raw: string): string {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];

  let inCodeBlock = false;
  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      inCodeBlock = !inCodeBlock;
      out.push("```");
      continue;
    }
    if (inCodeBlock) {
      out.push(line);
      continue;
    }

    if (/^(\*{3,}|-{3,}|_{3,})$/.test(line.trim())) {
      out.push("──────────");
      continue;
    }

    const headingMatch = line.match(/^#{1,6}\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const heading = headingMatch[1]
        .replace(/\*\*(.+?)\*\*/g, "$1")
        .replace(/__(.+?)__/g, "$1")
        .trim();
      out.push(`*${heading.toUpperCase()}*`);
      continue;
    }

    let formatted = line
      // Preserve inline code safely via temporary tokens
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1 ($2)")
      .replace(/\*\*(.+?)\*\*/g, "*$1*")
      .replace(/__(.+?)__/g, "*$1*")
      .replace(/~~(.+?)~~/g, "~$1~")
      .replace(/^(\s*)[*-]\s+/, "$1• ");

    // Collapse duplicate spaces left after stripping markdown markers
    formatted = formatted.replace(/[ \t]+$/g, "");
    out.push(formatted);
  }

  return out
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Renders a printable / Save-as-PDF transcript using safe DOM node APIs
 * inside a temporary hidden print iframe (no scripts, no raw HTML strings, no popups).
 */
export function printConversationTranscript(conversation: Conversation): boolean {
  if (!conversation || conversation.messages.length === 0) return false;

  const existing = document.getElementById("samvaad-print-frame");
  if (existing) existing.remove();

  const frame = document.createElement("iframe");
  frame.id = "samvaad-print-frame";
  frame.setAttribute("aria-hidden", "true");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.style.opacity = "0";
  frame.style.pointerEvents = "none";
  document.body.appendChild(frame);

  const doc = frame.contentDocument || frame.contentWindow?.document;
  if (!doc) {
    frame.remove();
    return false;
  }

  // Clear and build strictly with DOM APIs + textContent (safe for all Indic scripts & user text)
  const head = doc.head || doc.documentElement.appendChild(doc.createElement("head"));
  const body = doc.body || doc.documentElement.appendChild(doc.createElement("body"));
  head.textContent = "";
  body.textContent = "";

  const metaCharset = doc.createElement("meta");
  metaCharset.setAttribute("charset", "utf-8");
  head.appendChild(metaCharset);

  const titleEl = doc.createElement("title");
  titleEl.textContent = `${conversation.title || "Samvaad Transcript"} — Samvaad Studio`;
  head.appendChild(titleEl);

  const style = doc.createElement("style");
  style.textContent = `
    @page { size: A4; margin: 16mm 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Inter", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Bengali", "Noto Sans Kannada", "Noto Sans Malayalam", "Noto Sans Gujarati", "Noto Sans Gurmukhi", "Noto Sans Oriya", "Noto Nastaliq Urdu", system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.55;
      font-size: 11pt;
    }
    .doc-header {
      border-bottom: 1.5px solid #cbd5e1;
      padding-bottom: 10px;
      margin-bottom: 18px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    .doc-title {
      font-size: 15pt;
      font-weight: 700;
      margin: 0;
      color: #0f172a;
    }
    .doc-meta {
      font-size: 8.5pt;
      color: #475569;
      white-space: nowrap;
    }
    .turn {
      margin-bottom: 14px;
      padding: 10px 12px;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .turn-user {
      background: #f8fafc;
      border-left: 3px solid #0284c7;
    }
    .turn-assistant {
      background: #ffffff;
      border-left: 3px solid #0f766e;
    }
    .role {
      font-size: 8pt;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #475569;
      margin-bottom: 5px;
      display: flex;
      justify-content: space-between;
    }
    .text {
      white-space: pre-wrap;
      word-break: break-word;
      margin: 0;
      font-size: 10.5pt;
    }
    .sources {
      margin-top: 8px;
      padding-top: 6px;
      border-top: 1px dashed #cbd5e1;
      font-size: 8.5pt;
      color: #334155;
    }
    .sources div {
      margin-top: 2px;
      word-break: break-all;
    }
    .footer {
      margin-top: 20px;
      padding-top: 8px;
      border-top: 1px solid #e2e8f0;
      font-size: 8pt;
      color: #64748b;
      text-align: center;
    }
  `;
  head.appendChild(style);

  const header = doc.createElement("header");
  header.className = "doc-header";

  const h1 = doc.createElement("h1");
  h1.className = "doc-title";
  h1.textContent = conversation.title || "Untitled conversation";
  header.appendChild(h1);

  const meta = doc.createElement("div");
  meta.className = "doc-meta";
  const dateLabel = new Date(conversation.updatedAt || Date.now()).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  meta.textContent = `${dateLabel} · ${conversation.messages.length} messages`;
  header.appendChild(meta);
  body.appendChild(header);

  for (const msg of conversation.messages) {
    const section = doc.createElement("article");
    section.className = `turn ${msg.role === "user" ? "turn-user" : "turn-assistant"}`;
    if (msg.language === "ur") {
      section.setAttribute("dir", "rtl");
    } else {
      section.setAttribute("dir", "auto");
    }

    const roleRow = doc.createElement("div");
    roleRow.className = "role";
    const roleLabel = doc.createElement("span");
    roleLabel.textContent = msg.role === "user" ? "You" : "Samvaad Studio";
    roleRow.appendChild(roleLabel);

    const timeLabel = doc.createElement("span");
    timeLabel.textContent = new Date(msg.createdAt).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });
    roleRow.appendChild(timeLabel);
    section.appendChild(roleRow);

    const textEl = doc.createElement("p");
    textEl.className = "text";
    textEl.textContent = msg.text;
    section.appendChild(textEl);

    if (msg.sources && msg.sources.length > 0) {
      const srcWrap = doc.createElement("div");
      srcWrap.className = "sources";
      const srcHead = doc.createElement("strong");
      srcHead.textContent = "Sources:";
      srcWrap.appendChild(srcHead);
      for (const s of msg.sources.slice(0, 6)) {
        const line = doc.createElement("div");
        line.textContent = s.title ? `${s.title} — ${s.url}` : s.url;
        srcWrap.appendChild(line);
      }
      section.appendChild(srcWrap);
    }

    body.appendChild(section);
  }

  const footer = doc.createElement("footer");
  footer.className = "footer";
  footer.textContent = "Exported from Samvaad Studio · Use browser Print dialog to Save as PDF.";
  body.appendChild(footer);

  const win = frame.contentWindow;
  if (!win) {
    frame.remove();
    return false;
  }

  const cleanup = () => {
    window.setTimeout(() => {
      if (frame.parentNode) frame.remove();
    }, 1000);
  };

  win.addEventListener("afterprint", cleanup, { once: true });
  window.setTimeout(() => {
    try {
      win.focus();
      win.print();
    } catch {
      frame.remove();
    }
    // Fallback cleanup in case afterprint does not fire in all browsers
    window.setTimeout(() => {
      if (frame.parentNode) frame.remove();
    }, 15000);
  }, 80);

  return true;
}

function getBilingualLangLabel(code: string): string {
  const match = INDIAN_LANGUAGES.find((l) => l.code === code);
  return match ? `${match.nativeLabel} (${match.label})` : code.toUpperCase();
}

export function formatBilingualForWhatsApp(session: BilingualSession): string {
  const labelA = getBilingualLangLabel(session.langA);
  const labelB = getBilingualLangLabel(session.langB);
  const lines: string[] = [
    `*${(session.title || "Bilingual Chat").toUpperCase()}*`,
    `_${labelA}  ⇄  ${labelB}_`,
    "──────────",
  ];

  session.turns.forEach((turn, idx) => {
    lines.push("");
    lines.push(`*${idx + 1}. Prompt:* ${turn.originalText}`);
    if (turn.laneA.assistantText) {
      lines.push("");
      lines.push(`*[${labelA}]*`);
      lines.push(formatForWhatsApp(turn.laneA.assistantText));
    }
    if (turn.laneB.assistantText) {
      lines.push("");
      lines.push(`*[${labelB}]*`);
      lines.push(formatForWhatsApp(turn.laneB.assistantText));
    }
    lines.push("──────────");
  });

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function printBilingualTranscript(session: BilingualSession): boolean {
  if (!session || session.turns.length === 0) return false;

  const existing = document.getElementById("samvaad-print-frame");
  if (existing) existing.remove();

  const frame = document.createElement("iframe");
  frame.id = "samvaad-print-frame";
  frame.setAttribute("aria-hidden", "true");
  frame.style.position = "fixed";
  frame.style.right = "0";
  frame.style.bottom = "0";
  frame.style.width = "0";
  frame.style.height = "0";
  frame.style.border = "0";
  frame.style.opacity = "0";
  frame.style.pointerEvents = "none";
  document.body.appendChild(frame);

  const doc = frame.contentDocument || frame.contentWindow?.document;
  if (!doc) {
    frame.remove();
    return false;
  }

  const labelA = getBilingualLangLabel(session.langA);
  const labelB = getBilingualLangLabel(session.langB);

  const head = doc.head || doc.documentElement.appendChild(doc.createElement("head"));
  const body = doc.body || doc.documentElement.appendChild(doc.createElement("body"));
  head.textContent = "";
  body.textContent = "";

  const metaCharset = doc.createElement("meta");
  metaCharset.setAttribute("charset", "utf-8");
  head.appendChild(metaCharset);

  const titleEl = doc.createElement("title");
  titleEl.textContent = `${session.title || "Bilingual Transcript"} — Samvaad Studio`;
  head.appendChild(titleEl);

  const style = doc.createElement("style");
  style.textContent = `
    @page { size: A4 landscape; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: "Inter", "Noto Sans Devanagari", "Noto Sans Tamil", "Noto Sans Telugu", "Noto Sans Bengali", "Noto Sans Kannada", "Noto Sans Malayalam", "Noto Sans Gujarati", "Noto Sans Gurmukhi", "Noto Sans Oriya", "Noto Nastaliq Urdu", system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.5;
      font-size: 9.5pt;
    }
    .doc-header {
      border-bottom: 1.5px solid #cbd5e1;
      padding-bottom: 8px;
      margin-bottom: 14px;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
    }
    .doc-title { font-size: 14pt; font-weight: 700; margin: 0; }
    .doc-meta { font-size: 8.5pt; color: #475569; white-space: nowrap; }
    .turn-block {
      margin-bottom: 12px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      overflow: hidden;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .prompt-bar {
      background: #f1f5f9;
      padding: 6px 10px;
      font-weight: 600;
      font-size: 9pt;
      border-bottom: 1px solid #cbd5e1;
    }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    th {
      text-align: left;
      font-size: 8pt;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #475569;
      background: #f8fafc;
      padding: 5px 10px;
      border-bottom: 1px solid #e2e8f0;
      width: 50%;
    }
    td {
      vertical-align: top;
      padding: 8px 10px;
      white-space: pre-wrap;
      word-break: break-word;
      width: 50%;
    }
    th + th, td + td { border-left: 1px solid #e2e8f0; }
    .footer {
      margin-top: 14px;
      text-align: center;
      font-size: 8pt;
      color: #64748b;
    }
  `;
  head.appendChild(style);

  const header = doc.createElement("header");
  header.className = "doc-header";
  const h1 = doc.createElement("h1");
  h1.className = "doc-title";
  h1.textContent = session.title || "Bilingual Comparison";
  header.appendChild(h1);

  const meta = doc.createElement("div");
  meta.className = "doc-meta";
  meta.textContent = `${labelA} ⇄ ${labelB} · ${session.turns.length} ${session.turns.length === 1 ? "turn" : "turns"}`;
  header.appendChild(meta);
  body.appendChild(header);

  session.turns.forEach((turn, idx) => {
    const block = doc.createElement("section");
    block.className = "turn-block";

    const promptBar = doc.createElement("div");
    promptBar.className = "prompt-bar";
    promptBar.textContent = `${idx + 1}. ${turn.originalText}`;
    block.appendChild(promptBar);

    const table = doc.createElement("table");
    const thead = doc.createElement("thead");
    const headRow = doc.createElement("tr");
    const thA = doc.createElement("th");
    thA.textContent = labelA;
    const thB = doc.createElement("th");
    thB.textContent = labelB;
    headRow.appendChild(thA);
    headRow.appendChild(thB);
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = doc.createElement("tbody");
    const tr = doc.createElement("tr");
    const tdA = doc.createElement("td");
    tdA.setAttribute("dir", session.langA === "ur" ? "rtl" : "auto");
    tdA.textContent = turn.laneA.assistantText || "—";
    const tdB = doc.createElement("td");
    tdB.setAttribute("dir", session.langB === "ur" ? "rtl" : "auto");
    tdB.textContent = turn.laneB.assistantText || "—";
    tr.appendChild(tdA);
    tr.appendChild(tdB);
    tbody.appendChild(tr);
    table.appendChild(tbody);

    block.appendChild(table);
    body.appendChild(block);
  });

  const footer = doc.createElement("footer");
  footer.className = "footer";
  footer.textContent = "Exported from Samvaad Studio · Use browser Print dialog to Save as PDF.";
  body.appendChild(footer);

  const win = frame.contentWindow;
  if (!win) {
    frame.remove();
    return false;
  }

  const cleanup = () => {
    window.setTimeout(() => {
      if (frame.parentNode) frame.remove();
    }, 1000);
  };

  win.addEventListener("afterprint", cleanup, { once: true });
  window.setTimeout(() => {
    try {
      win.focus();
      win.print();
    } catch {
      frame.remove();
    }
    window.setTimeout(() => {
      if (frame.parentNode) frame.remove();
    }, 15000);
  }, 80);

  return true;
}
