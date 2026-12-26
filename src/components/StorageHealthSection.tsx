import { useEffect, useState } from "react";
import { HardDrive, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { formatBytes } from "../lib/analytics";
import {
  measureStorageHealth,
  runStorageCleanup,
  type StorageHealthReport,
} from "../lib/storageHealth";

interface StorageHealthSectionProps {
  open: boolean;
  onCleanupComplete?: (message: string) => void;
}

export function StorageHealthSection({
  open,
  onCleanupComplete,
}: StorageHealthSectionProps) {
  const [report, setReport] = useState<StorageHealthReport>(() => measureStorageHealth());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"voice" | "queue" | null>(null);

  const refresh = () => {
    setReport(measureStorageHealth());
  };

  useEffect(() => {
    if (open) {
      refresh();
      setFeedback(null);
      setConfirmAction(null);
    }
  }, [open]);

  const handleCleanup = (action: "analytics" | "checkpoints" | "voice" | "queue") => {
    const msg = runStorageCleanup(action);
    setConfirmAction(null);
    setFeedback(msg);
    refresh();
    onCleanupComplete?.(msg);
  };

  const visibleCategories = report.categories.filter((c) => c.bytes > 0);
  const statusMeta =
    report.status === "critical"
      ? { label: "Nearly full", className: "text-rose-600 dark:text-rose-400" }
      : report.status === "warning"
      ? { label: "Getting full", className: "text-amber-600 dark:text-amber-400" }
      : { label: "Healthy", className: "text-emerald-600 dark:text-emerald-400" };

  return (
    <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <HardDrive className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-tight">
              Browser storage health
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
              {formatBytes(report.totalBytes)} of ~{formatBytes(report.quotaBytes)} used ({report.percentUsed}%) ·{" "}
              <span className={`font-semibold ${statusMeta.className}`}>{statusMeta.label}</span>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="w-7.5 h-7.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          title="Recalculate storage usage"
          aria-label="Recalculate storage usage"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Segmented bar */}
      <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
        {visibleCategories.map((cat) => {
          const pct = (cat.bytes / report.quotaBytes) * 100;
          return (
            <div
              key={cat.id}
              style={{ width: `${Math.max(pct, 0.8)}%` }}
              className={`${cat.colorClass} h-full transition-all`}
              title={`${cat.label}: ${formatBytes(cat.bytes)}`}
            />
          );
        })}
      </div>

      {/* Legend breakdown */}
      {visibleCategories.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1.5 text-[11px]">
          {visibleCategories.map((cat) => (
            <div key={cat.id} className="flex items-center justify-between gap-2 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                <span className={`w-2 h-2 rounded-full shrink-0 ${cat.colorClass}`} />
                <span className="truncate">{cat.label}</span>
              </span>
              <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                {formatBytes(cat.bytes)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* One-click cleanup actions */}
      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        <button
          type="button"
          disabled={report.prunableCheckpointsCount === 0}
          onClick={() => handleCleanup("checkpoints")}
          className="h-7.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-40"
          title="Keep the latest 2 and all pinned checkpoints per app"
        >
          <Sparkles className="w-3 h-3 text-indigo-500" />
          <span>
            Prune checkpoints
            {report.prunableCheckpointsCount > 0 ? ` (${report.prunableCheckpointsCount})` : ""}
          </span>
        </button>

        <button
          type="button"
          disabled={(report.categories.find((c) => c.id === "analytics")?.bytes || 0) === 0}
          onClick={() => handleCleanup("analytics")}
          className="h-7.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-40"
        >
          <Trash2 className="w-3 h-3 text-slate-400" />
          <span>Clear analytics</span>
        </button>

        {confirmAction === "voice" ? (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleCleanup("voice")}
              className="h-7.5 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-medium"
            >
              Confirm voice clear
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="h-7.5 px-2 text-[11px] text-slate-500"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={(report.categories.find((c) => c.id === "voice")?.bytes || 0) === 0}
            onClick={() => setConfirmAction("voice")}
            className="h-7.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Trash2 className="w-3 h-3 text-amber-500" />
            <span>Clear voice clips</span>
          </button>
        )}

        {confirmAction === "queue" ? (
          <div className="inline-flex items-center gap-1">
            <button
              type="button"
              onClick={() => handleCleanup("queue")}
              className="h-7.5 px-2.5 rounded-lg bg-rose-600 text-white text-[11px] font-medium"
            >
              Confirm queue clear
            </button>
            <button
              type="button"
              onClick={() => setConfirmAction(null)}
              className="h-7.5 px-2 text-[11px] text-slate-500"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={(report.categories.find((c) => c.id === "queue")?.bytes || 0) === 0}
            onClick={() => setConfirmAction("queue")}
            className="h-7.5 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Trash2 className="w-3 h-3 text-rose-500" />
            <span>Clear sync queue</span>
          </button>
        )}
      </div>

      {feedback && (
        <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
          {feedback}
        </p>
      )}
    </div>
  );
}
