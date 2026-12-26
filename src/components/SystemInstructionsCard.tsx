import { useState } from "react";
import { BookmarkPlus, ChevronDown, ChevronRight, Trash2, X } from "lucide-react";
import { INDIAN_LANGUAGES, TONE_OPTIONS } from "../data/languages";
import {
  addCustomPersona,
  BUILTIN_PERSONAS,
  deleteCustomPersona,
  loadCustomPersonas,
  type PersonaPreset,
} from "../lib/personaPresets";
import type { ToneMode } from "../types";

interface SystemInstructionsCardProps {
  value: string;
  language?: string;
  tone?: ToneMode;
  onChange: (value: string) => void;
  onApplyPersona?: (preset: PersonaPreset) => void;
  onNotify?: (text: string, tone?: "info" | "error") => void;
}

export function SystemInstructionsCard({
  value,
  language,
  tone,
  onChange,
  onApplyPersona,
  onNotify,
}: SystemInstructionsCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [customPersonas, setCustomPersonas] = useState<PersonaPreset[]>(() =>
    loadCustomPersonas(),
  );
  const [saveOpen, setSaveOpen] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [bindLanguage, setBindLanguage] = useState(true);
  const [bindTone, setBindTone] = useState(true);

  const allPersonas = [...customPersonas, ...BUILTIN_PERSONAS];

  const handleSelectPersona = (preset: PersonaPreset) => {
    onChange(preset.instruction);
    onApplyPersona?.(preset);
  };

  const handleSaveCurrent = () => {
    const cleanName = nameDraft.trim();
    const cleanInstruction = value.trim();
    if (!cleanName || !cleanInstruction) return;
    const next = addCustomPersona({
      name: cleanName,
      instruction: cleanInstruction,
      language: bindLanguage ? language : undefined,
      tone: bindTone ? tone : undefined,
    });
    setCustomPersonas(next);
    setNameDraft("");
    setSaveOpen(false);
    onNotify?.(`Saved persona "${cleanName}"`);
  };

  const handleDeletePersona = (id: string, name: string) => {
    setCustomPersonas(deleteCustomPersona(id));
    onNotify?.(`Removed persona "${name}"`);
  };

  const langLabel = (code?: string) =>
    code ? INDIAN_LANGUAGES.find((l) => l.code === code)?.nativeLabel || code : null;
  const toneLabel = (t?: ToneMode) =>
    t ? TONE_OPTIONS.find((opt) => opt.value === t)?.label.split(" ")[0] || t : null;

  return (
    <div className="rounded-[18px] bento-tip overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-sky-100/45 dark:hover:bg-white/[0.04] transition-colors"
        aria-expanded={expanded}
      >
        <div className="flex items-center gap-2 min-w-0">
          {expanded ? (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
          )}
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap">
            System instructions &amp; personas
          </span>
          {!expanded && value.trim() && (
            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
              — {value.trim()}
            </span>
          )}
          {!expanded && !value.trim() && (
            <span className="text-xs text-slate-400 dark:text-slate-500 truncate">
              Saved presets for tone, language &amp; rules
            </span>
          )}
        </div>
        {customPersonas.length > 0 && (
          <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
            {customPersonas.length} saved
          </span>
        )}
      </button>

      {expanded && (
        <div className="px-4 pb-3.5 pt-2 border-t border-slate-200/60 dark:border-white/[0.06] space-y-2.5">
          {/* Persona Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChange("")}
              className={`h-6.5 px-2.5 rounded-full text-[11px] font-medium border transition-colors whitespace-nowrap ${
                !value.trim()
                  ? "border-sky-500/60 bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-200"
                  : "border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.06]"
              }`}
            >
              Clear
            </button>

            {allPersonas.map((preset) => {
              const active = value.trim() === preset.instruction.trim();
              const badges = [langLabel(preset.language), toneLabel(preset.tone)].filter(Boolean);
              const titleText = [
                preset.description || preset.name,
                badges.length > 0 ? `Applies: ${badges.join(" · ")}` : "",
              ]
                .filter(Boolean)
                .join(" — ");

              return (
                <div key={preset.id} className="inline-flex items-center group">
                  <button
                    type="button"
                    onClick={() => handleSelectPersona(preset)}
                    title={titleText}
                    className={`h-6.5 px-2.5 text-[11px] font-medium border transition-colors whitespace-nowrap inline-flex items-center gap-1.5 ${
                      preset.isBuiltIn ? "rounded-full" : "rounded-l-full border-r-0"
                    } ${
                      active
                        ? "border-sky-500/60 bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-200"
                        : "border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.06]"
                    }`}
                  >
                    <span>{preset.name}</span>
                  </button>
                  {!preset.isBuiltIn && (
                    <button
                      type="button"
                      onClick={() => handleDeletePersona(preset.id, preset.name)}
                      title={`Delete ${preset.name}`}
                      aria-label={`Delete persona ${preset.name}`}
                      className={`h-6.5 px-1.5 rounded-r-full border border-l-0 transition-colors ${
                        active
                          ? "border-sky-500/60 bg-sky-50 dark:bg-sky-500/15 text-slate-400 hover:text-rose-500"
                          : "border-slate-200 dark:border-white/[0.1] text-slate-400 hover:text-rose-500 hover:bg-white dark:hover:bg-white/[0.06]"
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}

            {value.trim() && !saveOpen && (
              <button
                type="button"
                onClick={() => setSaveOpen(true)}
                className="h-6.5 px-2.5 rounded-full text-[11px] font-medium border border-dashed border-sky-400/70 text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-sky-500/10 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <BookmarkPlus className="w-3 h-3" />
                <span>Save persona</span>
              </button>
            )}
          </div>

          {/* Inline save persona form */}
          {saveOpen && (
            <div className="p-2.5 rounded-xl bg-white/90 dark:bg-[#141e2f] border border-sky-200/80 dark:border-sky-500/30 space-y-2">
              <div className="flex items-center gap-2">
                <input
                  autoFocus
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSaveCurrent();
                    if (e.key === "Escape") setSaveOpen(false);
                  }}
                  placeholder="Persona name (e.g. Pune Support Lead)"
                  className="flex-1 h-7.5 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0d1524] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                />
                <button
                  type="button"
                  disabled={!nameDraft.trim()}
                  onClick={handleSaveCurrent}
                  className="h-7.5 px-3 rounded-lg bento-cta-sky text-[11px] font-semibold disabled:opacity-45"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={() => setSaveOpen(false)}
                  className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Cancel saving persona"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bindLanguage}
                    onChange={(e) => setBindLanguage(e.target.checked)}
                    className="rounded border-slate-300 accent-sky-500"
                  />
                  <span>Include language ({langLabel(language) || "Auto"})</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bindTone}
                    onChange={(e) => setBindTone(e.target.checked)}
                    className="rounded border-slate-300 accent-sky-500"
                  />
                  <span>Include tone ({toneLabel(tone) || "Balanced"})</span>
                </label>
              </div>
            </div>
          )}

          <textarea
            rows={3}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Describe how Samvaad should respond (role, dialect, honorifics, output style)..."
            className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] text-xs leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-sky-500/30 resize-y"
          />
        </div>
      )}
    </div>
  );
}
