import { useCallback, useEffect, useState } from "react";
import type { User } from "firebase/auth";
import {
  Calendar,
  CalendarPlus,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  LogOut,
  Mail,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import {
  driveMimeLabel,
  getGmailMessageFull,
  listCalendarEvents,
  listDriveFiles,
  listGmailMessages,
  readDriveFileText,
  WorkspaceAuthError,
  type CalendarEventItem,
  type DriveFileItem,
  type GmailMessageSummary,
} from "../lib/googleWorkspace";
import { draftWorkspaceAction } from "../lib/api";
import type { PendingWorkspaceAction, WorkspaceContextItem } from "../types";
import { GoogleSignInButton } from "./GoogleSignInButton";

interface WorkspacePanelProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  accessToken: string | null;
  isCheckingAuth: boolean;
  isSigningIn: boolean;
  authNotice: string | null;
  language: string;
  onSignIn: () => void;
  onSignOut: () => void;
  onAuthExpired: () => void;
  onAttachContext: (item: WorkspaceContextItem) => void;
  onRequestAction: (action: PendingWorkspaceAction) => void;
  refreshSignal: number;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

type WorkspaceTab = "gmail" | "calendar" | "drive";

function formatEventTime(ev: CalendarEventItem): string {
  if (!ev.start) return "Time TBD";
  if (ev.isAllDay) {
    return new Date(`${ev.start}T00:00:00`).toLocaleDateString("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });
  }
  const startDate = new Date(ev.start);
  return startDate.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function cleanSenderName(from: string): string {
  const match = from.match(/^"?([^"<]+)"?\s*</);
  return (match?.[1] || from).trim();
}

export function WorkspacePanel({
  open,
  onClose,
  user,
  accessToken,
  isCheckingAuth,
  isSigningIn,
  authNotice,
  language,
  onSignIn,
  onSignOut,
  onAuthExpired,
  onAttachContext,
  onRequestAction,
  refreshSignal,
  onNotify,
}: WorkspacePanelProps) {
  const [tab, setTab] = useState<WorkspaceTab>("gmail");
  const [searchQuery, setSearchQuery] = useState("");

  const [emails, setEmails] = useState<GmailMessageSummary[]>([]);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [files, setFiles] = useState<DriveFileItem[]>([]);

  const [loading, setLoading] = useState(false);
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Quick AI draft box for email / event
  const [draftPrompt, setDraftPrompt] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [showDraftBox, setShowDraftBox] = useState(false);

  const loadActiveTab = useCallback(
    async (targetTab: WorkspaceTab, queryText: string) => {
      if (!accessToken) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        if (targetTab === "gmail") {
          const items = await listGmailMessages(accessToken, queryText, 15);
          setEmails(items);
        } else if (targetTab === "calendar") {
          const items = await listCalendarEvents(accessToken, 14);
          setEvents(items);
        } else {
          const items = await listDriveFiles(accessToken, queryText, 20);
          setFiles(items);
        }
      } catch (err) {
        if (err instanceof WorkspaceAuthError) {
          onAuthExpired();
        } else {
          setErrorMsg(err instanceof Error ? err.message : "Could not load Google Workspace data.");
        }
      } finally {
        setLoading(false);
      }
    },
    [accessToken, onAuthExpired]
  );

  useEffect(() => {
    if (!open || !accessToken) return;
    loadActiveTab(tab, searchQuery);
    // Intentionally omit searchQuery from automatic effect; search runs on submit/clear.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, accessToken, tab, refreshSignal]);

  const handleAttachEmail = async (mail: GmailMessageSummary) => {
    if (!accessToken) return;
    setAttachingId(mail.id);
    try {
      const full = await getGmailMessageFull(accessToken, mail.id);
      onAttachContext({
        id: `gmail-${mail.id}`,
        source: "gmail",
        title: full.subject,
        subtitle: cleanSenderName(full.from),
        content: `From: ${full.from}\nDate: ${full.date}\nSubject: ${full.subject}\n\n${full.body}`,
      });
      onNotify("Email attached to chat");
    } catch (err) {
      if (err instanceof WorkspaceAuthError) onAuthExpired();
      else onNotify(err instanceof Error ? err.message : "Could not read email.", "error");
    } finally {
      setAttachingId(null);
    }
  };

  const handleAttachEvent = (ev: CalendarEventItem) => {
    const timeLabel = formatEventTime(ev);
    onAttachContext({
      id: `cal-${ev.id}`,
      source: "calendar",
      title: ev.summary,
      subtitle: timeLabel,
      content: `Event: ${ev.summary}\nWhen: ${timeLabel}\n${ev.location ? `Location: ${ev.location}\n` : ""}${ev.description ? `Details: ${ev.description}` : ""}`,
    });
    onNotify("Event attached to chat");
  };

  const handleAttachFile = async (file: DriveFileItem) => {
    if (!accessToken) return;
    setAttachingId(file.id);
    try {
      const content = await readDriveFileText(accessToken, file);
      onAttachContext({
        id: `drive-${file.id}`,
        source: "drive",
        title: file.name,
        subtitle: driveMimeLabel(file.mimeType),
        content: `Drive File: ${file.name} (${driveMimeLabel(file.mimeType)})\n\n${content}`,
      });
      onNotify("Drive file attached to chat");
    } catch (err) {
      if (err instanceof WorkspaceAuthError) onAuthExpired();
      else onNotify(err instanceof Error ? err.message : "Could not read Drive file.", "error");
    } finally {
      setAttachingId(null);
    }
  };

  const handleSmartDraft = async (kind: "email" | "event") => {
    const instruction = draftPrompt.trim();
    if (!instruction || drafting) return;
    setDrafting(true);
    try {
      const draft = await draftWorkspaceAction(instruction, kind, language);
      setDraftPrompt("");
      setShowDraftBox(false);
      if (kind === "email") {
        onRequestAction({
          kind: "send_email",
          to: draft.to || "",
          subject: draft.subject || "",
          body: draft.body || "",
        });
      } else {
        onRequestAction({
          kind: "create_event",
          summary: draft.summary || "",
          startIso: draft.startIso || "",
          endIso: draft.endIso || "",
          location: draft.location || "",
          description: draft.description || "",
        });
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not generate draft.", "error");
    } finally {
      setDrafting(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <div
        className="fixed inset-0 bg-slate-900/35 z-30 lg:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside
        className="fixed lg:static inset-y-0 right-0 z-40 w-[340px] sm:w-[368px] shrink-0 flex flex-col bento-sidebar lg:rounded-[24px] overflow-hidden"
        aria-label="Google Workspace"
      >
        {/* Header */}
        <div className="h-[60px] px-4 flex items-center justify-between border-b border-slate-900/[0.06] dark:border-white/[0.07] shrink-0">
          <h2
            className="text-[15px] font-semibold text-slate-900 dark:text-slate-50"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Google Workspace
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close Google Workspace panel"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Auth states */}
        {isCheckingAuth ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 p-6 text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-peacock-700 dark:text-peacock-300" />
            <p className="text-xs">Checking Google connection...</p>
          </div>
        ) : !accessToken || !user ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
            <div className="w-11 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161d27] flex items-center justify-center mb-4">
              <Mail className="w-5 h-5 text-peacock-700 dark:text-peacock-300" />
            </div>
            <h3
              className="text-base font-semibold text-slate-900 dark:text-slate-50"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Connect your Google account
            </h3>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-[260px]">
              Access your live Gmail, Google Calendar, and Google Drive right inside Samvaad to summarize, translate, draft replies, and schedule events in any Indian language.
            </p>

            <div className="w-full mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800 text-left space-y-2 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center gap-2.5">
                <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Read inbox & send drafted replies with confirmation</span>
              </div>
              <div className="flex items-center gap-2.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>View schedule, add or delete events with confirmation</span>
              </div>
              <div className="flex items-center gap-2.5">
                <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>Browse and read Docs, Sheets, and Drive files</span>
              </div>
            </div>

            <div className="mt-6">
              <GoogleSignInButton onClick={onSignIn} loading={isSigningIn} />
            </div>

            {authNotice && (
              <p className="mt-3 text-xs text-red-600 dark:text-red-400 leading-snug">
                {authNotice}
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Signed-in user bar */}
            <div className="px-4 py-2.5 border-b border-slate-200/60 dark:border-slate-800/80 flex items-center justify-between gap-2.5 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || "Google account"}
                    referrerPolicy="no-referrer"
                    className="w-7 h-7 rounded-full object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                  />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-peacock-700 text-white text-xs font-medium flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || "G").charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                    {user.displayName || "Connected"}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user.email}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="h-7 px-2 rounded-md text-[11px] font-medium text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 inline-flex items-center gap-1 shrink-0"
                title="Disconnect Google account"
              >
                <LogOut className="w-3 h-3" />
                <span>Sign out</span>
              </button>
            </div>

            {/* Tabs */}
            <div className="px-3 pt-3 pb-2 shrink-0">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-200/60 dark:bg-[#0d1219]">
                {(
                  [
                    { id: "gmail", label: "Gmail", icon: Mail },
                    { id: "calendar", label: "Calendar", icon: Calendar },
                    { id: "drive", label: "Drive", icon: FolderOpen },
                  ] as const
                ).map(({ id, label, icon: Icon }) => {
                  const active = tab === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setTab(id);
                        setSearchQuery("");
                        setShowDraftBox(false);
                      }}
                      className={`h-8 rounded-md text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                        active
                          ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-50 shadow-xs"
                          : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Search / actions row */}
            <div className="px-3 pb-2.5 flex items-center gap-1.5 shrink-0">
              {tab !== "calendar" ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadActiveTab(tab, searchQuery);
                  }}
                  className="flex-1 relative"
                >
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={tab === "gmail" ? "Search Gmail..." : "Search Drive files..."}
                    className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-white dark:bg-[#0d1219] border border-slate-200/80 dark:border-slate-800 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-peacock-600/30"
                  />
                </form>
              ) : (
                <div className="flex-1 text-xs font-medium text-slate-500 dark:text-slate-400 pl-1">
                  Next 14 days (IST)
                </div>
              )}

              <button
                type="button"
                onClick={() => loadActiveTab(tab, searchQuery)}
                className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0d1219] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
                aria-label="Refresh"
                title="Refresh"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              </button>

              {tab === "gmail" && (
                <button
                  type="button"
                  onClick={() => setShowDraftBox((v) => !v)}
                  className="h-8 px-2.5 flex items-center gap-1.5 rounded-lg bg-peacock-700 hover:bg-peacock-800 dark:bg-peacock-600 dark:hover:bg-peacock-500 text-white text-xs font-medium shrink-0"
                >
                  <Send className="w-3 h-3" />
                  <span>Compose</span>
                </button>
              )}

              {tab === "calendar" && (
                <button
                  type="button"
                  onClick={() => setShowDraftBox((v) => !v)}
                  className="h-8 px-2.5 flex items-center gap-1.5 rounded-lg bg-peacock-700 hover:bg-peacock-800 dark:bg-peacock-600 dark:hover:bg-peacock-500 text-white text-xs font-medium shrink-0"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>New</span>
                </button>
              )}
            </div>

            {/* Smart draft drawer for Gmail or Calendar */}
            {showDraftBox && (tab === "gmail" || tab === "calendar") && (
              <div className="mx-3 mb-2.5 p-3 rounded-xl border border-peacock-600/35 bg-white dark:bg-[#141e2f] space-y-2 shrink-0">
                <div className="text-xs font-medium text-slate-800 dark:text-slate-100">
                  {tab === "gmail"
                    ? "Describe the email to draft (any language)"
                    : "Describe the event to schedule"}
                </div>
                <textarea
                  rows={2}
                  value={draftPrompt}
                  onChange={(e) => setDraftPrompt(e.target.value)}
                  placeholder={
                    tab === "gmail"
                      ? "e.g., Write a polite leave email to manager@company.com for Friday in Hinglish"
                      : "e.g., Family dinner tomorrow at 8pm for 2 hours at Indiranagar"
                  }
                  className="w-full p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0d1219] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-peacock-600/30 resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowDraftBox(false);
                      if (tab === "gmail") {
                        onRequestAction({ kind: "send_email", to: "", subject: "", body: "" });
                      } else {
                        const start = new Date(Date.now() + 3600000);
                        const end = new Date(start.getTime() + 3600000);
                        onRequestAction({
                          kind: "create_event",
                          summary: "",
                          startIso: start.toISOString(),
                          endIso: end.toISOString(),
                        });
                      }
                    }}
                    className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline underline-offset-2"
                  >
                    Blank form
                  </button>
                  <button
                    type="button"
                    disabled={!draftPrompt.trim() || drafting}
                    onClick={() => handleSmartDraft(tab === "gmail" ? "email" : "event")}
                    className="h-7 px-3 rounded-lg bg-peacock-700 hover:bg-peacock-800 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {drafting && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Review draft</span>
                  </button>
                </div>
              </div>
            )}

            {/* List content */}
            <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-2">
              {errorMsg && (
                <div className="p-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 space-y-2">
                  <p>{errorMsg}</p>
                  <button
                    type="button"
                    onClick={() => loadActiveTab(tab, searchQuery)}
                    className="underline underline-offset-2 font-medium"
                  >
                    Retry
                  </button>
                </div>
              )}

              {loading ? (
                <div className="space-y-2 pt-1">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-20 rounded-xl bg-slate-200/60 dark:bg-slate-800/50 animate-pulse"
                    />
                  ))}
                </div>
              ) : tab === "gmail" ? (
                emails.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    No matching emails found.
                  </div>
                ) : (
                  emails.map((mail) => (
                    <div
                      key={mail.id}
                      className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#141e2f] space-y-1.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {mail.subject}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {cleanSenderName(mail.from)}
                            {mail.unread ? " · Unread" : ""}
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                        {mail.snippet}
                      </p>
                      <div className="pt-1 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={attachingId === mail.id}
                          onClick={() => handleAttachEmail(mail)}
                          className="h-7 px-2.5 rounded-md text-[11px] font-medium bg-peacock-50 dark:bg-peacock-900/40 text-peacock-800 dark:text-peacock-200 hover:bg-peacock-100 dark:hover:bg-peacock-900/60 inline-flex items-center gap-1.5 transition-colors"
                        >
                          {attachingId === mail.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <MessageSquarePlus className="w-3 h-3" />
                          )}
                          <span>Attach to chat</span>
                        </button>
                      </div>
                    </div>
                  ))
                )
              ) : tab === "calendar" ? (
                events.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    No upcoming events in the next 14 days.
                  </div>
                ) : (
                  events.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#141e2f] space-y-1.5"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {ev.summary}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatEventTime(ev)}
                        {ev.location ? ` · ${ev.location}` : ""}
                      </div>
                      <div className="pt-1 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleAttachEvent(ev)}
                          className="h-7 px-2.5 rounded-md text-[11px] font-medium bg-peacock-50 dark:bg-peacock-900/40 text-peacock-800 dark:text-peacock-200 hover:bg-peacock-100 dark:hover:bg-peacock-900/60 inline-flex items-center gap-1.5 transition-colors"
                        >
                          <MessageSquarePlus className="w-3 h-3" />
                          <span>Attach to chat</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onRequestAction({
                              kind: "delete_event",
                              eventId: ev.id,
                              summary: ev.summary,
                              start: formatEventTime(ev),
                            })
                          }
                          className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                          aria-label={`Delete ${ev.summary}`}
                          title="Delete event"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )
              ) : files.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  No matching files found in Drive.
                </div>
              ) : (
                files.map((file) => (
                  <div
                    key={file.id}
                    className="p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#141e2f] space-y-1.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <FileText className="w-4 h-4 text-peacock-700 dark:text-peacock-300 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {file.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                          {driveMimeLabel(file.mimeType)}
                          {file.modifiedTime
                            ? ` · ${new Date(file.modifiedTime).toLocaleDateString("en-IN", {
                                day: "numeric",
                                month: "short",
                              })}`
                            : ""}
                        </div>
                      </div>
                    </div>
                    <div className="pt-1 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={attachingId === file.id || file.mimeType === "application/vnd.google-apps.folder"}
                        onClick={() => handleAttachFile(file)}
                        className="h-7 px-2.5 rounded-md text-[11px] font-medium bg-peacock-50 dark:bg-peacock-900/40 text-peacock-800 dark:text-peacock-200 hover:bg-peacock-100 dark:hover:bg-peacock-900/60 inline-flex items-center gap-1.5 transition-colors disabled:opacity-45"
                      >
                        {attachingId === file.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <MessageSquarePlus className="w-3 h-3" />
                        )}
                        <span>Attach to chat</span>
                      </button>

                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-peacock-700 dark:hover:text-peacock-300"
                        >
                          <span>Open</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </aside>
    </>
  );
}
