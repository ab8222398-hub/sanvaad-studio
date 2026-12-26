import { useEffect, useRef, useState } from "react";
import {
  Cloud,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Loader2,
  LogOut,
  X,
} from "lucide-react";

interface CloudSyncControlProps {
  userEmail: string | null;
  authReady: boolean;
  isOnline: boolean;
  lastSyncedAt: number | null;
  busy: boolean;
  autoSyncEnabled?: boolean;
  pendingAutoSync?: boolean;
  onToggleAutoSync?: () => void;
  onSignIn: () => void;
  onPush: () => void;
  onPull: () => void;
  onSignOut: () => void;
}

function formatSyncTime(ts: number | null): string {
  if (!ts) return "Not synced yet";
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 15) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  return new Date(ts).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CloudSyncControl({
  userEmail,
  authReady,
  isOnline,
  lastSyncedAt,
  busy,
  autoSyncEnabled = false,
  pendingAutoSync = false,
  onToggleAutoSync,
  onSignIn,
  onPush,
  onPull,
  onSignOut,
}: CloudSyncControlProps) {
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

  const signedIn = Boolean(userEmail);

  return (
    <div className="relative shrink-0" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={signedIn ? `Cloud sync (${userEmail})` : "Optional cloud sync"}
        className={`h-9 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
          signedIn
            ? "bg-sky-50 dark:bg-sky-500/15 border border-sky-200 dark:border-sky-400/30 text-sky-700 dark:text-sky-300"
            : "bento-control"
        }`}
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        ) : !isOnline ? (
          <CloudOff className="w-3.5 h-3.5 shrink-0 text-slate-400" />
        ) : (
          <Cloud className="w-3.5 h-3.5 shrink-0" />
        )}
        <span className="hidden xl:inline">
          {signedIn ? (pendingAutoSync ? "Pending" : "Synced") : "Cloud"}
        </span>
        {signedIn && pendingAutoSync && !busy && (
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Cloud sync settings"
          className="absolute right-0 mt-2 w-[290px] sm:w-[320px] rounded-[22px] bento-card-pure shadow-2xl border border-slate-200/80 dark:border-white/[0.1] overflow-hidden z-50"
        >
          <div className="px-4 py-3 border-b border-slate-900/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 bg-sky-50/55 dark:bg-white/[0.02]">
            <div className="flex items-center gap-2 min-w-0">
              <Cloud className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                  Cloud Sync
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {signedIn ? userEmail : "Optional cross-device sync"}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close cloud sync panel"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3.5 space-y-3">
            {!authReady ? (
              <div className="py-4 text-center text-xs text-slate-400 inline-flex items-center justify-center gap-2 w-full">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Checking account...</span>
              </div>
            ) : !signedIn ? (
              <div className="space-y-3">
                <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                  Sign in with Google to sync your prompts, bilingual chats, built apps, voice clips, and preferences privately across devices.
                </p>
                <button
                  type="button"
                  disabled={!isOnline || busy}
                  onClick={onSignIn}
                  className="w-full h-9 rounded-full bento-cta-dark text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Cloud className="w-3.5 h-3.5" />
                  <span>Sign in with Google</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                  <span>Last cloud sync</span>
                  <span className="font-medium text-slate-700 dark:text-slate-200 tabular-nums">
                    {busy
                      ? "Syncing..."
                      : pendingAutoSync && autoSyncEnabled
                      ? "Saving shortly..."
                      : formatSyncTime(lastSyncedAt)}
                  </span>
                </div>

                {onToggleAutoSync && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoSyncEnabled}
                    onClick={onToggleAutoSync}
                    className="w-full px-3 py-2 rounded-2xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2 text-left"
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium text-slate-800 dark:text-slate-100">
                        Auto-sync when online
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Saves edits to cloud automatically
                      </div>
                    </div>
                    <span
                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                        autoSyncEnabled
                          ? "bg-sky-500 justify-end"
                          : "bg-slate-300 dark:bg-slate-700 justify-start"
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!isOnline || busy}
                    onClick={onPush}
                    className="h-9 px-3 rounded-full bento-cta-sky text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
                  >
                    {busy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CloudUpload className="w-3.5 h-3.5" />
                    )}
                    <span>Save to cloud</span>
                  </button>
                  <button
                    type="button"
                    disabled={!isOnline || busy}
                    onClick={onPull}
                    className="h-9 px-3 rounded-full bento-control text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    <span>Load cloud</span>
                  </button>
                </div>

                <div className="pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.08] flex items-center justify-between">
                  <span className="text-[10px] text-slate-400 truncate max-w-[180px]">
                    Private to your account
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onSignOut();
                      setOpen(false);
                    }}
                    className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center gap-1"
                  >
                    <LogOut className="w-3 h-3" />
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
