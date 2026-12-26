import { useEffect, useState } from "react";
import { Check, Copy, X } from "lucide-react";
import type { UserPreferences } from "../types";

interface GetCodeModalProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  systemInstruction: string;
  samplePrompt: string;
}

type CodeLang = "curl" | "typescript" | "python";

export function GetCodeModal({
  open,
  onClose,
  preferences,
  systemInstruction,
  samplePrompt,
}: GetCodeModalProps) {
  const [lang, setLang] = useState<CodeLang>("typescript");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const payload = {
    messages: [{ role: "user", text: samplePrompt || "Namaste! Explain SIP vs FD in simple Hinglish." }],
    language: preferences.language,
    tone: preferences.tone,
    thinking: preferences.thinking,
    webSearch: preferences.webSearch,
    jsonOutput: preferences.jsonOutput,
    ...(preferences.regionHint ? { regionHint: preferences.regionHint } : {}),
    ...(systemInstruction.trim() ? { customSystemInstruction: systemInstruction.trim() } : {}),
  };

  const jsonPretty = JSON.stringify(payload, null, 2);

  const snippets: Record<CodeLang, string> = {
    curl: `curl -N -X POST "${window.location.origin}/api/chat" \\
  -H "Content-Type: application/json" \\
  -d '${JSON.stringify(payload, null, 2).replace(/'/g, "'\\''")}'`,
    typescript: `const response = await fetch("${window.location.origin}/api/chat", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(${jsonPretty}),
});

const reader = response.body?.getReader();
const decoder = new TextDecoder();

while (reader) {
  const { value, done } = await reader.read();
  if (done) break;
  const chunk = decoder.decode(value, { stream: true });
  for (const line of chunk.split("\\n")) {
    if (!line.startsWith("data:")) continue;
    const event = JSON.parse(line.slice(5).trim());
    if (event.type === "delta") process.stdout.write(event.text);
  }
}`,
    python: `import json
import requests

payload = ${JSON.stringify(payload, null, 2).replace(/true/g, "True").replace(/false/g, "False")}

with requests.post("${window.location.origin}/api/chat", json=payload, stream=True) as res:
    for line in res.iter_lines(decode_unicode=True):
        if not line or not line.startswith("data:"):
            continue
        event = json.loads(line[5:].strip())
        if event.get("type") == "delta":
            print(event.get("text", ""), end="", flush=True)`,
  };

  const code = snippets[lang];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="get-code-title"
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 flex items-center justify-between border-b border-slate-200/70 dark:border-white/[0.08]">
          <h3
            id="get-code-title"
            className="text-base font-semibold text-slate-900 dark:text-slate-100"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Get code
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
            aria-label="Close code dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3.5 pb-2 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-[#0d1524]">
            {(
              [
                { id: "typescript", label: "TypeScript" },
                { id: "python", label: "Python" },
                { id: "curl", label: "cURL" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setLang(tab.id)}
                className={`h-7 px-3 rounded-md text-xs font-medium transition-colors ${
                  lang === tab.id
                    ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="h-8 px-3 rounded-lg border border-slate-200 dark:border-white/[0.12] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-peacock-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>

        <div className="px-5 pb-5">
          <pre className="p-4 rounded-xl bg-[#0e1116] text-slate-100 text-xs font-mono leading-relaxed overflow-auto max-h-[55vh] border border-slate-800">
            <code>{code}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
