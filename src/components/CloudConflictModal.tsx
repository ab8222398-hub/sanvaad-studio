import { useEffect, useState } from "react";
import {
  Cloud,
  Code2,
  Columns2,
  GitMerge,
  Laptop,
  MessageSquare,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { CloudConflictEntity, CloudConflictItem } from "../lib/cloudSync";

export type ConflictChoice = "local" | "cloud";

interface CloudConflictModalProps {
  open: boolean;
  conflicts: CloudConflictItem[];
  onCancel: () => void;
  onApply: (choices: Record<string, ConflictChoice>) => void;
}

function formatTime(ts: number): string {
  if (!ts) return "Unknown";
  return new Date(ts).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function EntityIcon({ entity }: { entity: CloudConflictEntity }) {
  switch (entity) {
    case "app":
      return <Code2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
    case "bilingual":
      return <Columns2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />;
    case "preferences":
      return <SlidersHorizontal className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
    default:
      return <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
  }
}

export function CloudConflictModal({
  open,
  conflicts,
  onCancel,
  onApply,
}: CloudConflictModalProps) {
  const [choices, setChoices] = useState<Record<string, ConflictChoice>>({});

  useEffect(() => {
    if (!open) return;
    const defaults: Record<string, ConflictChoice> = {};
    for (const item of conflicts) {
      defaults[item.key] = item.remoteUpdatedAt > item.localUpdatedAt ? "cloud" : "local";
    }
    setChoices(defaults);
  }, [open, conflicts]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onCancel]);

  if (!open || conflicts.length === 0) return null;

  const setAll = (choice: ConflictChoice) => {
    const next: Record<string, ConflictChoice> = {};
    for (const item of conflicts) next[item.key] = choice;
    setChoices(next);
  };

  const cloudCount = conflicts.filter((c) => choices[c.key] === "cloud").length;
  const localCount = conflicts.length - cloudCount;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]"
      onClick={onCancel}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-conflict-title"
    >
      <div
        className="w-full max-w-xl rounded-[24px] border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/[0.08] flex items-start justify-between gap-3 bg-sky-50/55 dark:bg-white/[0.02]">
          <div className="flex items-start gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
              <GitMerge className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <h2
                id="cloud-conflict-title"
                className="text-sm font-semibold text-slate-900 dark:text-slate-50"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Resolve {conflicts.length} sync {conflicts.length === 1 ? "conflict" : "conflicts"}
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                These items differ between this device and your cloud workspace. Pick which version to keep.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            aria-label="Cancel conflict resolution"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-2.5 border-b border-slate-100 dark:border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            Selected: {localCount} local · {cloudCount} cloud
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAll("local")}
              className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium"
            >
              Keep all local
            </button>
            <button
              type="button"
              onClick={() => setAll("cloud")}
              className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium"
            >
              Use all cloud
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {conflicts.map((item) => {
            const pick = choices[item.key] || "local";
            return (
              <div
                key={item.key}
                className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/50 dark:bg-white/[0.02] p-3 space-y-2.5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <EntityIcon entity={item.entity} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {item.title}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setChoices((prev) => ({ ...prev, [item.key]: "local" }))}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      pick === "local"
                        ? "border-sky-500 bg-sky-50 dark:bg-sky-500/15 ring-1 ring-sky-500/40"
                        : "border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0d1524] hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-900 dark:text-white">
                        <Laptop className="w-3.5 h-3.5 text-slate-500" />
                        Keep local
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {formatTime(item.localUpdatedAt)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                      {item.localSummary}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setChoices((prev) => ({ ...prev, [item.key]: "cloud" }))}
                    className={`p-2.5 rounded-xl border text-left transition-all ${
                      pick === "cloud"
                        ? "border-sky-500 bg-sky-50 dark:bg-sky-500/15 ring-1 ring-sky-500/40"
                        : "border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#0d1524] hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-900 dark:text-white">
                        <Cloud className="w-3.5 h-3.5 text-sky-500" />
                        Use cloud
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {formatTime(item.remoteUpdatedAt)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                      {item.remoteSummary}
                    </div>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-slate-200/80 dark:border-white/[0.08] flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-white/[0.02]">
          <button
            type="button"
            onClick={onCancel}
            className="h-9 px-4 rounded-full bento-control text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onApply(choices)}
            className="h-9 px-5 rounded-full bento-cta-dark text-xs font-semibold"
          >
            Apply choices
          </button>
        </div>
      </div>
    </div>
  );
}
