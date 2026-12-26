import { Braces, Code2, Globe, Volume2, X } from "lucide-react";
import { INDIAN_LANGUAGES, TONE_OPTIONS, VOICE_OPTIONS } from "../data/languages";
import type { ThinkingMode, ToneMode, UserPreferences } from "../types";

interface RunSettingsPanelProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  onUpdate: (patch: Partial<UserPreferences>) => void;
  onOpenGetCode: () => void;
}

const DEPTH_OPTIONS: Array<{ value: ThinkingMode; label: string; hint: string }> = [
  { value: "low", label: "Fast", hint: "Lowest latency" },
  { value: "medium", label: "Balanced", hint: "Everyday nuance" },
  { value: "high", label: "Deep", hint: "Complex reasoning" },
];

export function RunSettingsPanel({
  open,
  onClose,
  preferences,
  onUpdate,
  onOpenGetCode,
}: RunSettingsPanelProps) {
  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/40 z-30 lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className="fixed lg:static inset-y-0 right-0 z-40 w-[292px] shrink-0 flex flex-col bento-sidebar lg:rounded-[24px] overflow-hidden"
        aria-label="Run settings"
      >
        <div className="h-[60px] px-4 flex items-center justify-between border-b border-slate-900/[0.06] dark:border-white/[0.07] shrink-0">
          <h2
            className="text-[14px] font-semibold text-slate-900 dark:text-slate-100"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Run settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-white/[0.06]"
            aria-label="Close run settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          {/* Reasoning depth */}
          <div>
            <div className="text-xs font-medium text-slate-700 dark:text-slate-200 mb-2">
              Thinking depth
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-200/60 dark:bg-[#0d1524] border border-slate-200/60 dark:border-white/[0.06]">
              {DEPTH_OPTIONS.map((opt) => {
                const active = preferences.thinking === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdate({ thinking: opt.value })}
                    className={`h-7.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-50 shadow-xs"
                        : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {DEPTH_OPTIONS.find((d) => d.value === preferences.thinking)?.hint}
            </p>
          </div>

          {/* Language & Script */}
          <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.07]">
            <label
              htmlFor="studio-lang-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-2"
            >
              Language & script
            </label>
            <select
              id="studio-lang-select"
              value={preferences.language}
              onChange={(e) => onUpdate({ language: e.target.value })}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
            >
              {INDIAN_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeLabel} ({l.label})
                </option>
              ))}
            </select>
          </div>

          {/* Tone & Honorifics */}
          <div>
            <label
              htmlFor="studio-tone-select"
              className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-2"
            >
              Tone & honorifics
            </label>
            <select
              id="studio-tone-select"
              value={preferences.tone}
              onChange={(e) => onUpdate({ tone: e.target.value as ToneMode })}
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
            >
              {TONE_OPTIONS.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {/* Region context */}
          <div>
            <label
              htmlFor="studio-region-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-200 mb-1.5"
            >
              Region / city hint
            </label>
            <input
              id="studio-region-input"
              type="text"
              value={preferences.regionHint}
              onChange={(e) => onUpdate({ regionHint: e.target.value })}
              placeholder="e.g., Pune, Chennai, Kolkata"
              className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
            />
          </div>

          {/* Tools */}
          <div className="pt-4 border-t border-slate-200/70 dark:border-white/[0.07] space-y-3">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Tools & output
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={preferences.webSearch}
              onClick={() => onUpdate({ webSearch: !preferences.webSearch })}
              className="w-full flex items-center justify-between gap-3 py-1 text-left"
            >
              <span className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Grounding with Search</span>
              </span>
              <span
                className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                  preferences.webSearch
                    ? "bg-peacock-600"
                    : "bg-slate-300 dark:bg-white/[0.14]"
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.webSearch ? "translate-x-4.5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={preferences.jsonOutput}
              onClick={() => onUpdate({ jsonOutput: !preferences.jsonOutput })}
              className="w-full flex items-center justify-between gap-3 py-1 text-left"
            >
              <span className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                <Braces className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Structured JSON output</span>
              </span>
              <span
                className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                  preferences.jsonOutput
                    ? "bg-peacock-600"
                    : "bg-slate-300 dark:bg-white/[0.14]"
                }`}
              >
                <span
                  className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${
                    preferences.jsonOutput ? "translate-x-4.5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>

            <div className="pt-1">
              <label
                htmlFor="studio-voice-select"
                className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 mb-1.5"
              >
                <Volume2 className="w-3.5 h-3.5 text-slate-400" />
                <span>Read-aloud voice</span>
              </label>
              <select
                id="studio-voice-select"
                value={preferences.voice}
                onChange={(e) => onUpdate({ voice: e.target.value })}
                className="w-full h-9 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
              >
                {VOICE_OPTIONS.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Get Code footer */}
        <div className="p-3 border-t border-slate-200/70 dark:border-white/[0.07] shrink-0">
          <button
            type="button"
            onClick={onOpenGetCode}
            className="w-full h-9 px-3 flex items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-white/[0.06] transition-colors"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>Get code</span>
          </button>
        </div>
      </aside>
    </>
  );
}
