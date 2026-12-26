import { useEffect, useRef, useState } from "react";
import { Plus, Tag, X } from "lucide-react";

export const APP_CATEGORY_PRESETS = [
  "Finance",
  "Utility",
  "Productivity",
  "Business",
  "Media",
  "Learning",
  "Everyday",
] as const;

export const WEBSITE_CATEGORY_PRESETS = [
  "Business",
  "Portfolio",
  "Dining",
  "Event",
  "Hospitality",
  "Education",
  "Retail",
  "Media",
] as const;

export function inferAppCategory(
  name: string,
  description: string,
  mode: "app" | "website" = "app",
): string {
  const hay = `${name} ${description}`.toLowerCase();
  if (mode === "website") {
    if (/(cafe|coffee|dosa|restaurant|food|bakery|kitchen|dining)/.test(hay)) return "Dining";
    if (/(wedding|sangeet|rsvp|festival|event|invite|party)/.test(hay)) return "Event";
    if (/(portfolio|designer|developer|studio|agency|creative)/.test(hay)) return "Portfolio";
    if (/(retreat|hotel|resort|ayurveda|stay|travel|wellness)/.test(hay)) return "Hospitality";
    if (/(coaching|jee|neet|school|academy|course|education|tutor)/.test(hay)) return "Education";
    if (/(saree|boutique|store|shop|handloom|retail|d2c)/.test(hay)) return "Retail";
    if (/(news|blog|magazine|digest|media)/.test(hay)) return "Media";
    return "Business";
  }
  if (/(upi|emi|loan|gst|invoice|tax|finance|budget|split|expense|rupee|inr|₹)/.test(hay)) {
    return /(split|trip|diwali|party)/.test(hay) && !/(upi|emi|loan|gst|invoice|tax)/.test(hay)
      ? "Everyday"
      : "Finance";
  }
  if (/(news|headline|feed|article|digest|reader|media)/.test(hay)) return "Media";
  if (/(flashcard|learn|quiz|hindi|phrase|study|language|exam)/.test(hay)) return "Learning";
  if (/(todo|task|note|planner|calendar|habit|timer|pomodoro|kanban|tracker)/.test(hay)) {
    return "Productivity";
  }
  if (/(invoice|billing|crm|inventory|client|proposal|business|quote)/.test(hay)) return "Business";
  if (/(meal|grocery|kitchen|festival|wedding|family|trip|recipe)/.test(hay)) return "Everyday";
  return "Utility";
}

export function normalizeTag(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, " ").slice(0, 20);
  if (!cleaned) return "";
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

interface TagEditorProps {
  tags: string[];
  mode: "app" | "website";
  onChange: (nextTags: string[]) => void;
  compact?: boolean;
}

export function TagEditor({ tags, mode, onChange, compact = false }: TagEditorProps) {
  const [open, setOpen] = useState(false);
  const [customDraft, setCustomDraft] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const presets = mode === "website" ? WEBSITE_CATEGORY_PRESETS : APP_CATEGORY_PRESETS;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const toggleTag = (tag: string) => {
    const normalized = normalizeTag(tag);
    if (!normalized) return;
    const exists = tags.some((t) => t.toLowerCase() === normalized.toLowerCase());
    if (exists) {
      onChange(tags.filter((t) => t.toLowerCase() !== normalized.toLowerCase()));
    } else if (tags.length < 5) {
      onChange([...tags, normalized]);
    }
  };

  const handleAddCustom = () => {
    const normalized = normalizeTag(customDraft);
    if (!normalized) return;
    if (!tags.some((t) => t.toLowerCase() === normalized.toLowerCase()) && tags.length < 5) {
      onChange([...tags, normalized]);
    }
    setCustomDraft("");
  };

  return (
    <div className="relative flex flex-wrap items-center gap-1.5" ref={containerRef}>
      {tags.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-white/[0.1] bg-slate-50 dark:bg-white/[0.04] text-[10px] font-medium text-slate-600 dark:text-slate-300"
        >
          <span>{tag}</span>
          {!compact && (
            <button
              type="button"
              onClick={() => onChange(tags.filter((t) => t !== tag))}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-100"
              aria-label={`Remove tag ${tag}`}
            >
              <X className="w-2.5 h-2.5" />
            </button>
          )}
        </span>
      ))}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-dashed border-slate-300 dark:border-white/[0.14] text-[10px] font-medium text-slate-500 dark:text-slate-400 hover:text-peacock-700 dark:hover:text-peacock-300 hover:border-peacock-600/50 transition-colors"
        aria-expanded={open}
        title="Manage category tags"
      >
        <Tag className="w-2.5 h-2.5" />
        <span>{tags.length === 0 ? "Add tag" : "Tag"}</span>
      </button>

      {open && (
        <div
          className="absolute left-0 top-full mt-1.5 w-60 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] shadow-xl p-2.5 z-30 space-y-2.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
            <span>Category tags</span>
            <span className="text-[10px] text-slate-400 tabular-nums">{tags.length}/5</span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => {
              const active = tags.some((t) => t.toLowerCase() === preset.toLowerCase());
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => toggleTag(preset)}
                  className={`h-6 px-2 rounded-md text-[11px] font-medium border transition-colors ${
                    active
                      ? "border-peacock-600/60 bg-peacock-50 dark:bg-peacock-900/40 text-peacock-800 dark:text-peacock-200"
                      : "border-slate-200 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/[0.06]"
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07]">
            <input
              type="text"
              value={customDraft}
              onChange={(e) => setCustomDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddCustom();
                }
              }}
              placeholder="Custom tag..."
              maxLength={20}
              className="flex-1 min-w-0 h-7 px-2 rounded-md border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0d1524] text-[11px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-peacock-600"
            />
            <button
              type="button"
              onClick={handleAddCustom}
              disabled={!customDraft.trim() || tags.length >= 5}
              className="w-7 h-7 flex items-center justify-center rounded-md bg-peacock-700 hover:bg-peacock-800 dark:bg-peacock-600 text-white disabled:opacity-45 shrink-0"
              aria-label="Add custom tag"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
