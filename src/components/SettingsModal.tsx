import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { TONE_OPTIONS, VOICE_OPTIONS } from "../data/languages";
import type { ToneMode, UserPreferences } from "../types";
import { StorageHealthSection } from "./StorageHealthSection";

interface SettingsModalProps {
  open: boolean;
  preferences: UserPreferences;
  conversationCount: number;
  onClose: () => void;
  onUpdate: (next: Partial<UserPreferences>) => void;
  onClearAllChats: () => void;
}

export function SettingsModal({
  open,
  preferences,
  conversationCount,
  onClose,
  onUpdate,
  onClearAllChats,
}: SettingsModalProps) {
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#141e2f] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800">
          <h2
            id="settings-title"
            className="text-lg font-semibold text-slate-900 dark:text-slate-50"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Preferences
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close preferences"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          {/* Tone & Respect Register */}
          <div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 mb-2">
              Tone & honorific style
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TONE_OPTIONS.map((opt) => {
                const active = preferences.tone === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdate({ tone: opt.value as ToneMode })}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      active
                        ? "border-peacock-600 bg-peacock-50/70 dark:bg-peacock-900/35 text-peacock-900 dark:text-peacock-100"
                        : "border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    <div className="text-sm font-medium">{opt.label}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                      {opt.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Read aloud voice */}
          <div>
            <label
              htmlFor="voice-select"
              className="block text-sm font-medium text-slate-900 dark:text-slate-100 mb-2"
            >
              Read-aloud voice
            </label>
            <select
              id="voice-select"
              value={preferences.voice}
              onChange={(e) => onUpdate({ voice: e.target.value })}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label} — {v.description}
                </option>
              ))}
            </select>
          </div>

          {/* Optional City / Region Context */}
          <div>
            <label
              htmlFor="region-input"
              className="block text-sm font-medium text-slate-900 dark:text-slate-100 mb-1"
            >
              City or region context
            </label>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Optional. Helps tailor local food, travel, rules, and phrasing (e.g., Pune, Chennai, Lucknow, Kolkata).
            </p>
            <input
              id="region-input"
              type="text"
              value={preferences.regionHint}
              onChange={(e) => onUpdate({ regionHint: e.target.value })}
              placeholder="e.g., Bengaluru, Karnataka"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
            />
          </div>

          {/* Local history control */}
          <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Conversation history
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {conversationCount} saved {conversationCount === 1 ? "chat" : "chats"} stored in this browser
              </div>
            </div>

            {confirmClear ? (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClearAllChats();
                    setConfirmClear(false);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-600 hover:bg-red-700 text-white"
                >
                  Clear all
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={conversationCount === 0}
                onClick={() => setConfirmClear(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                Clear history
              </button>
            )}
          </div>

          <StorageHealthSection open={open} />

          {/* Keyboard shortcuts */}
          <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Keyboard shortcuts
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              {[
                { label: "Quick search palette", keys: "⌘ / Ctrl + K" },
                { label: "Toggle bilingual chat", keys: "⌘ / Ctrl + Shift + B" },
                { label: "Overview / Playground", keys: "Alt + 1 / 2" },
                { label: "Apps / Websites", keys: "Alt + 3 / 4" },
                { label: "Library / Voice Studio", keys: "Alt + 5 / 6" },
                { label: "Close modal / popover", keys: "Esc" },
              ].map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.03]"
                >
                  <span className="truncate">{item.label}</span>
                  <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-white dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/[0.1] text-slate-600 dark:text-slate-300 shrink-0">
                    {item.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
