import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CloudOff,
  Columns2,
  MessageSquare,
  RefreshCw,
  Rocket,
  RotateCcw,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import type { SyncQueueItem } from "../lib/offlineQueue";

interface ConnectivityStatusBarProps {
  isOnline: boolean;
  isSlow: boolean;
  effectiveType: string | null;
  checking: boolean;
  syncing: boolean;
  lastCheckedAt: number | null;
  queue: SyncQueueItem[];
  onCheckConnection: () => void;
  onSyncNow: () => void;
  onRetryItem: (id: string) => void;
  onRemoveItem: (id: string) => void;
  onClearQueue: () => void;
  onOpenQueueManager?: () => void;
}

function formatAgo(ts: number | null): string {
  if (!ts) return "Not checked yet";
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 10) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return new Date(ts).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ConnectivityStatusBar({
  isOnline,
  isSlow,
  effectiveType,
  checking,
  syncing,
  lastCheckedAt,
  queue,
  onCheckConnection,
  onSyncNow,
  onRetryItem,
  onRemoveItem,
  onClearQueue,
  onOpenQueueManager,
}: ConnectivityStatusBarProps) {
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const pendingCount = queue.filter((i) => i.status === "pending").length;
  const failedCount = queue.filter((i) => i.status === "failed").length;
  const totalCount = queue.length;

  const pillToneClass = !isOnline
    ? "bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-rose-700 dark:text-rose-300"
    : syncing
    ? "bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-400/30 text-sky-700 dark:text-sky-300"
    : failedCount > 0 || isSlow
    ? "bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300"
    : totalCount > 0
    ? "bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-400/30 text-sky-700 dark:text-sky-300"
    : "bento-control";

  const pillLabel = !isOnline
    ? totalCount > 0
      ? `Offline · ${totalCount}`
      : "Offline"
    : syncing
    ? "Syncing..."
    : failedCount > 0
    ? `${failedCount} failed`
    : pendingCount > 0
    ? `${pendingCount} queued`
    : isSlow
    ? `Weak${effectiveType ? ` (${effectiveType.toUpperCase()})` : ""}`
    : "Online";

  return (
    <div className="relative shrink-0" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Connection status & local sync queue"
        className={`h-9 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${pillToneClass}`}
      >
        {syncing ? (
          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : !isOnline ? (
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
        ) : failedCount > 0 ? (
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        ) : isSlow ? (
          <Wifi className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              totalCount > 0 ? "bg-sky-500 animate-pulse" : "bg-emerald-500"
            }`}
            aria-hidden="true"
          />
        )}
        <span className="hidden lg:inline tabular-nums">{pillLabel}</span>
        {totalCount > 0 && (
          <span className="lg:hidden text-[10px] font-mono tabular-nums font-semibold">
            {totalCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Connectivity and local sync queue"
          className="absolute right-0 mt-2 w-[310px] sm:w-[348px] rounded-[22px] bento-card-pure shadow-2xl border border-slate-200/80 dark:border-white/[0.1] overflow-hidden z-50"
        >
          {/* Header status block */}
          <div className="px-4 py-3 border-b border-slate-900/[0.06] dark:border-white/[0.08] flex items-start justify-between gap-2 bg-sky-50/55 dark:bg-white/[0.02]">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  !isOnline
                    ? "bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300"
                    : isSlow || failedCount > 0
                    ? "bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300"
                    : "bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300"
                }`}
              >
                {!isOnline ? (
                  <CloudOff className="w-4 h-4" />
                ) : (
                  <Wifi className="w-4 h-4" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                  {!isOnline
                    ? "Offline mode"
                    : isSlow
                    ? "Low bandwidth detected"
                    : "Connected"}
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums truncate">
                  {effectiveType ? `${effectiveType.toUpperCase()} · ` : ""}
                  Checked {formatAgo(lastCheckedAt)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={onCheckConnection}
                disabled={checking}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-100/70 dark:hover:bg-white/[0.06] disabled:opacity-50"
                title="Check connectivity now"
                aria-label="Check connectivity"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? "animate-spin text-sky-500" : ""}`} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
                aria-label="Close connectivity panel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Queue body */}
          <div className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Local sync queue
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono tabular-nums text-slate-400">
                  {totalCount} {totalCount === 1 ? "item" : "items"}
                </span>
                {onOpenQueueManager && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenQueueManager();
                    }}
                    className="text-[10px] font-semibold text-sky-600 dark:text-sky-400 hover:underline"
                  >
                    Manage
                  </button>
                )}
              </div>
            </div>

            {queue.length === 0 ? (
              <div className="rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] px-3 py-5 text-center space-y-1">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-500 mx-auto" />
                <p className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  All changes synced
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Prompts and app launches submitted while offline will queue here automatically.
                </p>
              </div>
            ) : (
              <div className="max-h-56 overflow-y-auto rounded-2xl border border-slate-200/70 dark:border-white/[0.08] divide-y divide-slate-100 dark:divide-white/[0.06]">
                {queue.map((item) => (
                  <div
                    key={item.id}
                    className="px-3 py-2.5 flex items-start justify-between gap-2 bg-white dark:bg-[#111927]"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0 mt-0.5">
                        {item.type === "publish_app" ? (
                          <Rocket className="w-3.5 h-3.5" />
                        ) : item.type === "bilingual_message" ? (
                          <Columns2 className="w-3.5 h-3.5" />
                        ) : (
                          <MessageSquare className="w-3.5 h-3.5" />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {item.detail}
                        </div>
                        <div className="flex items-center gap-1.5 mt-1 text-[10px]">
                          {item.status === "syncing" ? (
                            <span className="text-sky-600 dark:text-sky-400 font-medium inline-flex items-center gap-1">
                              <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                              Syncing...
                            </span>
                          ) : item.status === "failed" ? (
                            <span
                              className="text-rose-600 dark:text-rose-400 font-medium truncate max-w-[160px]"
                              title={item.lastError}
                            >
                              Failed{item.lastError ? ` · ${item.lastError}` : ""}
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400 font-medium">
                              Pending · {formatAgo(item.createdAt)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0">
                      {item.status === "failed" && isOnline && !syncing && (
                        <button
                          type="button"
                          onClick={() => onRetryItem(item.id)}
                          className="w-6.5 h-6.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-white/[0.06]"
                          title="Retry item"
                          aria-label="Retry queued item"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                      {item.status !== "syncing" && (
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          className="w-6.5 h-6.5 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Remove from queue"
                          aria-label="Remove queued item"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Footer actions */}
            {queue.length > 0 && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClearQueue}
                  disabled={syncing}
                  className="h-8 px-2.5 rounded-full text-[11px] font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 disabled:opacity-40"
                >
                  Clear queue
                </button>
                <button
                  type="button"
                  onClick={onSyncNow}
                  disabled={!isOnline || syncing}
                  className="h-8 px-3.5 rounded-full bento-cta-sky text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                >
                  <RefreshCw className={`w-3 h-3 ${syncing ? "animate-spin" : ""}`} />
                  <span>{syncing ? "Syncing..." : "Sync now"}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
