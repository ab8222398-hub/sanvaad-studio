import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Info,
  Search,
  Sparkles,
  Terminal,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import type { ConsoleLevel, PreviewConsoleEntry } from "../lib/consoleInspector";

interface PreviewConsolePanelProps {
  entries: PreviewConsoleEntry[];
  onClear: () => void;
  onClose: () => void;
  onSendErrorToBuilder: (prompt: string) => void;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function PreviewConsolePanel({
  entries,
  onClear,
  onClose,
  onSendErrorToBuilder,
}: PreviewConsolePanelProps) {
  const [filter, setFilter] = useState<"all" | ConsoleLevel>("all");
  const [queryText, setQueryText] = useState("");

  const errorCount = entries.filter((e) => e.level === "error").length;
  const warnCount = entries.filter((e) => e.level === "warn").length;

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return entries.filter((entry) => {
      if (filter !== "all" && entry.level !== filter) return false;
      if (q && !entry.message.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, filter, queryText]);

  const handleFixErrors = () => {
    const recentErrors = entries
      .filter((e) => e.level === "error")
      .slice(-5)
      .map((e, i) => `${i + 1}. ${e.message}`);
    if (recentErrors.length === 0) return;
    onSendErrorToBuilder(
      [
        "Please fix these runtime console errors observed in the live preview without removing existing features or changing the visual design:",
        ...recentErrors,
      ].join("\n")
    );
  };

  return (
    <div className="h-48 sm:h-52 w-full sm:rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-[#0f1727] text-slate-100 flex flex-col overflow-hidden shrink-0 shadow-lg">
      {/* Toolbar */}
      <div className="h-9 px-3 border-b border-white/[0.08] flex items-center justify-between gap-2 bg-[#141e2f] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Terminal className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-[11px] font-semibold whitespace-nowrap">Console</span>
          <div className="flex items-center gap-1">
            {(
              [
                { id: "all", label: `All (${entries.length})` },
                { id: "error", label: `Errors (${errorCount})` },
                { id: "warn", label: `Warn (${warnCount})` },
                { id: "log", label: "Logs" },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`h-5.5 px-2 rounded-full text-[10px] font-medium transition-colors ${
                  filter === btn.id
                    ? btn.id === "error" && errorCount > 0
                      ? "bg-rose-500/25 text-rose-200"
                      : "bg-sky-500/25 text-sky-200"
                    : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.06]"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden md:flex items-center gap-1 px-2 h-6 rounded-full bg-white/[0.05] border border-white/[0.08]">
            <Search className="w-3 h-3 text-slate-400" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Filter..."
              className="w-24 bg-transparent text-[10px] text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>
          {errorCount > 0 && (
            <button
              type="button"
              onClick={handleFixErrors}
              className="h-6 px-2.5 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 text-[10px] font-semibold inline-flex items-center gap-1"
              title="Send runtime errors to builder"
            >
              <Sparkles className="w-3 h-3" />
              <span className="hidden sm:inline">Fix errors</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            disabled={entries.length === 0}
            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08] disabled:opacity-40"
            title="Clear console"
            aria-label="Clear console"
          >
            <Trash2 className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/[0.08]"
            title="Hide console"
            aria-label="Hide console"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Log entries */}
      <div className="flex-1 overflow-y-auto divide-y divide-white/[0.05] font-mono text-[11px]">
        {filtered.length === 0 ? (
          <div className="h-full flex items-center justify-center text-slate-500 text-xs">
            {entries.length === 0
              ? "Listening for console logs and runtime errors from the live preview..."
              : "No matching log entries."}
          </div>
        ) : (
          filtered.map((entry) => {
            const tone =
              entry.level === "error"
                ? "bg-rose-950/35 text-rose-200"
                : entry.level === "warn"
                ? "bg-amber-950/25 text-amber-200"
                : entry.level === "info"
                ? "text-sky-200"
                : "text-slate-200";
            return (
              <div
                key={entry.id}
                className={`px-3 py-1.5 flex items-start gap-2 ${tone}`}
              >
                <span className="mt-0.5 shrink-0">
                  {entry.level === "error" ? (
                    <XCircle className="w-3.5 h-3.5 text-rose-400" />
                  ) : entry.level === "warn" ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Info className="w-3.5 h-3.5 text-sky-400/80" />
                  )}
                </span>
                <span className="flex-1 break-words whitespace-pre-wrap leading-relaxed">
                  {entry.message}
                </span>
                <span className="text-[9px] text-slate-500 shrink-0 tabular-nums mt-0.5">
                  {formatTime(entry.timestamp)}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
