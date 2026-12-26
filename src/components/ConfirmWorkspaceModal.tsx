import { useEffect, useState } from "react";
import { CalendarPlus, Loader2, Mail, Trash2, X } from "lucide-react";
import type { PendingWorkspaceAction } from "../types";

interface ConfirmWorkspaceModalProps {
  action: PendingWorkspaceAction | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (finalAction: PendingWorkspaceAction) => void;
}

export function ConfirmWorkspaceModal({
  action,
  busy,
  onCancel,
  onConfirm,
}: ConfirmWorkspaceModalProps) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");

  const [summary, setSummary] = useState("");
  const [startIso, setStartIso] = useState("");
  const [endIso, setEndIso] = useState("");
  const [location, setLocation] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (!action) return;
    if (action.kind === "send_email") {
      setTo(action.to);
      setSubject(action.subject);
      setBody(action.body);
    } else if (action.kind === "create_event") {
      setSummary(action.summary);
      setStartIso(action.startIso);
      setEndIso(action.endIso);
      setLocation(action.location || "");
      setDescription(action.description || "");
    }
  }, [action]);

  useEffect(() => {
    if (!action) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [action, busy, onCancel]);

  if (!action) return null;

  const canConfirm =
    action.kind === "delete_event" ||
    (action.kind === "send_email" && Boolean(to.trim() && subject.trim() && body.trim())) ||
    (action.kind === "create_event" && Boolean(summary.trim() && startIso.trim() && endIso.trim()));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm || busy) return;
    if (action.kind === "send_email") {
      onConfirm({ kind: "send_email", to: to.trim(), subject: subject.trim(), body });
    } else if (action.kind === "create_event") {
      onConfirm({
        kind: "create_event",
        summary: summary.trim(),
        startIso: startIso.trim(),
        endIso: endIso.trim(),
        location: location.trim(),
        description: description.trim(),
      });
    } else {
      onConfirm(action);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]"
      onClick={() => !busy && onCancel()}
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141e2f] shadow-xl overflow-hidden"
      >
        <div className="px-5 py-4 flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            {action.kind === "send_email" && <Mail className="w-4.5 h-4.5 text-peacock-700 dark:text-peacock-300" />}
            {action.kind === "create_event" && <CalendarPlus className="w-4.5 h-4.5 text-peacock-700 dark:text-peacock-300" />}
            {action.kind === "delete_event" && <Trash2 className="w-4.5 h-4.5 text-red-600 dark:text-red-400" />}
            <h3
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {action.kind === "send_email" && "Confirm sending email"}
              {action.kind === "create_event" && "Confirm new calendar event"}
              {action.kind === "delete_event" && "Delete calendar event?"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close confirmation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto">
          {action.kind === "send_email" && (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                This will send the email below directly from your connected Gmail account. Review before sending.
              </p>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">To</label>
                  <input
                    type="email"
                    required
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    placeholder="recipient@example.com"
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Subject</label>
                  <input
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Message</label>
                  <textarea
                    rows={6}
                    required
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-sm text-slate-900 dark:text-slate-100 leading-relaxed focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
                  />
                </div>
              </div>
            </>
          )}

          {action.kind === "create_event" && (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                This event will be added to your primary Google Calendar (IST).
              </p>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Title</label>
                  <input
                    type="text"
                    required
                    value={summary}
                    onChange={(e) => setSummary(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Start (ISO / IST)</label>
                    <input
                      type="text"
                      required
                      value={startIso}
                      onChange={(e) => setStartIso(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">End (ISO / IST)</label>
                    <input
                      type="text"
                      required
                      value={endIso}
                      onChange={(e) => setEndIso(e.target.value)}
                      className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Location (optional)</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="w-full h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Description (optional)</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0d1219] text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
                  />
                </div>
              </div>
            </>
          )}

          {action.kind === "delete_event" && (
            <div className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
              <p>
                Remove <span className="font-semibold">{action.summary}</span> from your Google Calendar? This cannot be undone.
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                Scheduled: {action.start}
              </p>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/70 dark:bg-[#0d1524]">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="h-9 px-4 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canConfirm || busy}
            className={`h-9 px-4 rounded-lg text-xs font-medium text-white inline-flex items-center gap-2 transition-colors disabled:opacity-50 ${
              action.kind === "delete_event"
                ? "bg-red-600 hover:bg-red-700"
                : "bg-peacock-700 hover:bg-peacock-800 dark:bg-peacock-600 dark:hover:bg-peacock-500"
            }`}
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {action.kind === "send_email" && "Confirm & send"}
              {action.kind === "create_event" && "Confirm & add"}
              {action.kind === "delete_event" && "Delete event"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}
