import { useEffect, useMemo, useState } from "react";
import {
  AppWindow,
  AudioLines,
  Calendar,
  CloudOff,
  Columns2,
  Download,
  FolderOpen,
  Globe,
  HardDrive,
  Mail,
  MessageSquarePlus,
  Plus,
  Rocket,
  X,
} from "lucide-react";
import { loadAnalyticsEvents, formatBytes, formatDuration } from "../lib/analytics";
import { shouldRemindBackup, snoozeBackupReminder } from "../lib/backup";
import { listCalendarEvents, type CalendarEventItem } from "../lib/googleWorkspace";
import { measureStorageHealth } from "../lib/storageHealth";
import { loadVoiceHistory } from "../lib/voiceHistory";
import type { BilingualSession, Conversation, GeneratedApp, StudioView } from "../types";
import { OverviewAnalyticsCard } from "./OverviewAnalyticsCard";
import { StudioPlanCard } from "./StudioPlanCard";

interface OverviewViewProps {
  conversations: Conversation[];
  bilingualSessions?: BilingualSession[];
  apps: GeneratedApp[];
  googleToken: string | null;
  isSigningIn: boolean;
  isOnline?: boolean;
  syncQueueCount?: number;
  onSignInGoogle: () => void;
  onOpenWorkspace: () => void;
  onNavigate: (view: StudioView) => void;
  onNewPrompt: () => void;
  onOpenBilingualChat?: (sessionId?: string) => void;
  onOpenPrompt: (id: string) => void;
  onOpenApp: (app: GeneratedApp) => void;
  onBackupNow: () => void;
  onOpenSettings?: () => void;
}

function formatTimeOnly(ev: CalendarEventItem): string {
  if (!ev.start) return "TBD";
  if (ev.isAllDay) return "All day";
  return new Date(ev.start).toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function OverviewView({
  conversations,
  bilingualSessions = [],
  apps,
  googleToken,
  isSigningIn,
  isOnline = true,
  syncQueueCount = 0,
  onSignInGoogle,
  onOpenWorkspace,
  onNavigate,
  onNewPrompt,
  onOpenBilingualChat,
  onOpenPrompt,
  onOpenApp,
  onBackupNow,
  onOpenSettings,
}: OverviewViewProps) {
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [reminderDismissed, setReminderDismissed] = useState(false);

  const analytics = useMemo(() => loadAnalyticsEvents(), [apps, conversations, bilingualSessions]);
  const voiceClips = useMemo(() => loadVoiceHistory(), [apps, conversations, bilingualSessions]);
  const recentVoiceClips = useMemo(() => voiceClips.slice(0, 3), [voiceClips]);
  const storageReport = useMemo(
    () => measureStorageHealth(),
    [apps, conversations, bilingualSessions, syncQueueCount]
  );
  const visibleStorageSegments = useMemo(
    () => storageReport.categories.filter((c) => c.bytes > 0),
    [storageReport]
  );
  const storageStatusMeta =
    storageReport.status === "critical"
      ? { label: "Nearly full", className: "text-rose-600 dark:text-rose-400" }
      : storageReport.status === "warning"
      ? { label: "Getting full", className: "text-amber-600 dark:text-amber-400" }
      : { label: "Healthy", className: "text-emerald-600 dark:text-emerald-400" };

  useEffect(() => {
    if (!googleToken) {
      setEvents([]);
      return;
    }
    let active = true;
    listCalendarEvents(googleToken, 4)
      .then((items) => {
        if (active) setEvents(items);
      })
      .catch(() => {
        // Non-blocking overview widget
      });
    return () => {
      active = false;
    };
  }, [googleToken]);

  const onlyApps = useMemo(() => apps.filter((a) => (a.kind || "app") === "app"), [apps]);
  const onlyWebsites = useMemo(() => apps.filter((a) => a.kind === "website"), [apps]);
  const liveCount = useMemo(() => apps.filter((a) => Boolean(a.launchedUrl)).length, [apps]);
  const totalItems = conversations.length + bilingualSessions.length + apps.length;
  const showBackupBanner = !reminderDismissed && shouldRemindBackup(totalItems);

  const successRate = useMemo(() => {
    if (!analytics.length) return apps.length > 0 ? 100 : 0;
    const ok = analytics.filter((e) => e.success).length;
    return Math.round((ok / analytics.length) * 100);
  }, [analytics, apps.length]);

  const avgBuildMs = useMemo(() => {
    const durations = analytics
      .filter((e) => (e.type === "build" || e.type === "refine") && e.success && e.durationMs !== undefined)
      .map((e) => e.durationMs as number);
    if (!durations.length) return undefined;
    return durations.reduce((a, b) => a + b, 0) / durations.length;
  }, [analytics]);

  const recentProjects = useMemo(
    () => [...apps].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3),
    [apps],
  );
  const recentPrompts = useMemo(
    () => [...conversations].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 3),
    [conversations],
  );

  const recentBilingual = useMemo(
    () => [...bilingualSessions].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 2),
    [bilingualSessions],
  );

  const nextEvent = events[0];
  const latestApp = recentProjects[0];

  const totalBase = Math.max(
    1,
    conversations.length + bilingualSessions.length + onlyApps.length + onlyWebsites.length,
  );
  const promptPct = Math.round((conversations.length / totalBase) * 100);
  const bilingualPct = Math.round((bilingualSessions.length / totalBase) * 100);
  const appPct = Math.round((onlyApps.length / totalBase) * 100);
  const sitePct = Math.round((onlyWebsites.length / totalBase) * 100);

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-5 py-4 sm:py-6 space-y-4">
      {/* Gentle Auto-Backup Reminder Strip */}
      {showBackupBanner && (
        <div className="px-4 py-3 rounded-[18px] bento-tip flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-200">
            <Download className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span>
              You have <strong className="tabular-nums">{totalItems}</strong> saved items in browser storage. Download a quick JSON backup to keep them safe.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onBackupNow();
                setReminderDismissed(true);
              }}
              className="h-7.5 px-3.5 rounded-full bento-cta-dark text-[11px] font-semibold"
            >
              Backup JSON
            </button>
            <button
              type="button"
              onClick={() => {
                snoozeBackupReminder(3);
                setReminderDismissed(true);
              }}
              className="w-7 h-7 flex items-center justify-center rounded-full text-slate-500 hover:bg-white/70 dark:hover:bg-white/[0.08]"
              aria-label="Remind me later"
              title="Remind in 3 days"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Top Horizontal Studio Summary Strip */}
      <div className="px-5 py-4 rounded-[22px] bento-card flex flex-col lg:flex-row lg:items-center gap-5">
        <div className="flex items-center gap-3.5 shrink-0">
          <div className="relative w-12 h-12 flex items-center justify-center shrink-0">
            <svg viewBox="0 0 48 48" className="w-full h-full -rotate-90" aria-hidden="true">
              <circle
                cx="24"
                cy="24"
                r="20"
                fill="none"
                stroke="#0ea5e9"
                strokeWidth="2.5"
                strokeDasharray="6 4"
                strokeLinecap="round"
              />
            </svg>
            <span className="absolute text-xs font-bold text-slate-900 dark:text-white tabular-nums">
              {totalItems}
            </span>
          </div>
          <div>
            <div className="text-[11px] font-medium text-slate-400">
              Current workspace
            </div>
            <div
              className="text-base font-semibold text-slate-900 dark:text-white leading-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Samvaad Studio
            </div>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between text-xs gap-2">
            <span className="font-medium text-slate-600 dark:text-slate-300">
              Studio reliability
            </span>
            <span className="font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
              {analytics.length > 0 ? `${successRate}% healthy` : "Ready to build"}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-sky-100 dark:bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full bg-[#1ea7fd] transition-all duration-300"
              style={{ width: `${Math.max(8, analytics.length > 0 ? successRate : 18)}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 shrink-0 pt-2 lg:pt-0 lg:pl-5 lg:border-l border-slate-900/[0.06] dark:border-white/[0.08]">
          <button type="button" onClick={() => onNavigate("library")} className="text-center group">
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums leading-none group-hover:text-sky-600">
              {conversations.length}
            </div>
            <div className="text-[10px] font-medium text-slate-400 mt-1">Prompts</div>
          </button>
          <button
            type="button"
            onClick={() => (onOpenBilingualChat ? onOpenBilingualChat() : onNavigate("library"))}
            className="text-center group"
          >
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums leading-none group-hover:text-sky-600">
              {bilingualSessions.length}
            </div>
            <div className="text-[10px] font-medium text-slate-400 mt-1">Bilingual</div>
          </button>
          <button type="button" onClick={() => onNavigate("build")} className="text-center group">
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums leading-none group-hover:text-sky-600">
              {onlyApps.length + onlyWebsites.length}
            </div>
            <div className="text-[10px] font-medium text-slate-400 mt-1">Projects</div>
          </button>
          <button type="button" onClick={() => onNavigate("library")} className="text-center group">
            <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums leading-none group-hover:text-sky-600">
              {liveCount}
            </div>
            <div className="text-[10px] font-medium text-slate-400 mt-1">Live</div>
          </button>
          {(!isOnline || syncQueueCount > 0) && (
            <div
              className={`px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-[11px] font-semibold ${
                !isOnline
                  ? "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300"
                  : "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300"
              }`}
            >
              <CloudOff className="w-3.5 h-3.5 shrink-0" />
              <span className="tabular-nums">
                {!isOnline ? "Offline" : `${syncQueueCount} queued`}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Main 12-Col Bento Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Main Area (8 cols) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Integrations Hub + Obsidian Callout Card */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-stretch">
            <div className="sm:col-span-7 p-5 rounded-[22px] bento-card flex flex-col justify-between gap-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900 dark:text-white">
                  Integrations Hub
                </span>
                <button
                  type="button"
                  onClick={googleToken ? onOpenWorkspace : onSignInGoogle}
                  disabled={isSigningIn}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline disabled:opacity-50"
                >
                  {googleToken ? "Manage" : isSigningIn ? "Connecting..." : "Connect"}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: "Gmail", icon: Mail, cls: "text-rose-500 bg-rose-50 dark:bg-rose-500/15" },
                  { label: "Calendar", icon: Calendar, cls: "text-sky-500 bg-sky-50 dark:bg-sky-500/15" },
                  { label: "Drive", icon: FolderOpen, cls: "text-emerald-500 bg-emerald-50 dark:bg-emerald-500/15" },
                ].map(({ label, icon: Icon, cls }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={googleToken ? onOpenWorkspace : onSignInGoogle}
                    className="h-14 px-2.5 rounded-[14px] bento-control flex flex-col items-center justify-center gap-1"
                  >
                    <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${cls}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                      {label}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={googleToken ? onOpenWorkspace : onSignInGoogle}
                  disabled={isSigningIn}
                  className="h-14 px-2 rounded-[14px] border border-dashed border-sky-300 dark:border-sky-500/35 bg-sky-50/40 dark:bg-sky-500/5 hover:bg-sky-50 dark:hover:bg-sky-500/10 flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-sky-700 dark:text-sky-300 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{googleToken ? "Open" : "Connect"}</span>
                </button>
              </div>
            </div>

            {/* Strategic Dark Obsidian Card */}
            <div className="sm:col-span-5 p-5 rounded-[22px] bento-obsidian flex flex-col justify-between gap-3">
              <div className="text-xs font-medium text-slate-300">
                {nextEvent ? "Upcoming Event" : "Studio Snapshot"}
              </div>
              <div className="flex items-end justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] text-slate-400">
                    {nextEvent
                      ? "Next on Calendar"
                      : avgBuildMs !== undefined
                      ? "Avg. build time"
                      : "Latest project"}
                  </div>
                  <div className="text-sm font-semibold text-white truncate">
                    {nextEvent
                      ? nextEvent.summary
                      : latestApp
                      ? latestApp.name
                      : "Ready to launch"}
                  </div>
                </div>
                <div
                  className="text-2xl sm:text-3xl font-bold tracking-tight text-white tabular-nums leading-none shrink-0"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {nextEvent
                    ? formatTimeOnly(nextEvent)
                    : avgBuildMs !== undefined
                    ? formatDuration(avgBuildMs)
                    : `${liveCount} live`}
                </div>
              </div>
            </div>
          </div>

          {/* Recharts Daily Prompts & Language Distribution Analytics */}
          <OverviewAnalyticsCard
            conversations={conversations}
            bilingualSessions={bilingualSessions}
            analytics={analytics}
          />

          {/* Quick Studio Launchpad */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "New prompt", icon: MessageSquarePlus, action: onNewPrompt },
              {
                label: "Bilingual chat",
                icon: Columns2,
                action: () => (onOpenBilingualChat ? onOpenBilingualChat() : onNavigate("playground")),
              },
              { label: "Build app", icon: AppWindow, action: () => onNavigate("build") },
              { label: "Build website", icon: Globe, action: () => onNavigate("website") },
              { label: "Voice Studio", icon: AudioLines, action: () => onNavigate("voice") },
              { label: "Backup JSON", icon: Download, action: onBackupNow },
            ].map(({ label, icon: Icon, action }) => (
              <button
                key={label}
                type="button"
                onClick={action}
                className="p-3.5 rounded-[18px] bento-card bento-card-hover flex flex-col items-start gap-2 text-left"
              >
                <span className="w-8.5 h-8.5 rounded-xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center text-sky-600 dark:text-sky-400">
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                  {label}
                </span>
              </button>
            ))}
          </div>

          {/* Weekly / Monthly Studio Plans */}
          <StudioPlanCard onOpenUsageLimits={() => onNavigate("usage")} />
        </div>

        {/* Right Side Column (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Workspace Mix Bars + Tip Box */}
          <div className="p-5 rounded-[22px] bento-card space-y-4">
            <h2
              className="text-base font-semibold text-slate-900 dark:text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Studio Mix
            </h2>
            <div className="space-y-3">
              {[
                { label: "Prompts", pct: promptPct, bar: "bg-[#22c55e]" },
                { label: "Bilingual", pct: bilingualPct, bar: "bg-[#0ea5e9]" },
                { label: "Web apps", pct: appPct, bar: "bg-[#8b5cf6]" },
                { label: "Websites", pct: sitePct, bar: "bg-[#f87171]" },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200">
                      {row.label}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                      {row.pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${row.bar}`}
                      style={{ width: `${Math.max(row.pct > 0 ? 6 : 0, row.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-[16px] bento-tip space-y-1">
              <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                Quick tip
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                Press <strong className="font-semibold">Ctrl/Cmd + K</strong> anywhere to jump straight to prompts, templates, live URLs, or actions.
              </p>
            </div>
          </div>

          {/* Active Projects / Upcoming Events Card */}
          <div className="p-5 rounded-[22px] bento-card space-y-3">
            <div className="flex items-center justify-between">
              <h2
                className="text-base font-semibold text-slate-900 dark:text-white"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {recentProjects.length > 0 ? "Recent Builds" : "Recent Prompts"}
              </h2>
              <button
                type="button"
                onClick={() => onNavigate("library")}
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
              >
                View all
              </button>
            </div>

            {recentProjects.length > 0 ? (
              <div className="space-y-2.5">
                {recentProjects.map((app, i) => (
                  <div
                    key={app.id}
                    className="p-3.5 rounded-[16px] bento-card-pure space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[10px] font-medium text-slate-400 flex items-center gap-1.5">
                          <span>{app.kind === "website" ? "Website" : "App"}</span>
                          <span>·</span>
                          <span>{formatShortDate(app.updatedAt)}</span>
                        </div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate mt-0.5">
                          {app.name}
                        </div>
                      </div>
                      {app.launchedUrl && (
                        <Rocket className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenApp(app)}
                      className={`w-full h-8 rounded-full text-xs font-semibold transition-colors ${
                        i === 0 ? "bento-cta-dark" : "bento-control"
                      }`}
                    >
                      Open project
                    </button>
                  </div>
                ))}
              </div>
            ) : recentPrompts.length > 0 ? (
              <div className="space-y-2.5">
                {recentPrompts.map((conv, i) => (
                  <div
                    key={conv.id}
                    className="p-3.5 rounded-[16px] bento-card-pure space-y-2"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {conv.title}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPrompt(conv.id)}
                      className={`w-full h-8 rounded-full text-xs font-semibold ${
                        i === 0 ? "bento-cta-dark" : "bento-control"
                      }`}
                    >
                      Continue chat
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 rounded-[16px] bento-card-pure text-center space-y-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Start your first prompt, app, or website to see it here.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate("build")}
                  className="w-full h-8 rounded-full bento-cta-dark text-xs font-semibold"
                >
                  Open App Builder
                </button>
              </div>
            )}
          </div>
          {recentBilingual.length > 0 && (
            <div className="p-5 rounded-[22px] bento-card space-y-3">
              <div className="flex items-center justify-between">
                <h2
                  className="text-base font-semibold text-slate-900 dark:text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Recent Bilingual
                </h2>
                <button
                  type="button"
                  onClick={() => (onOpenBilingualChat ? onOpenBilingualChat() : onNavigate("library"))}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
                >
                  Open mode
                </button>
              </div>
              <div className="space-y-2">
                {recentBilingual.map((session) => (
                  <button
                    key={session.id}
                    type="button"
                    onClick={() => onOpenBilingualChat?.(session.id)}
                    className="w-full p-3 rounded-[14px] bento-card-pure hover:bg-sky-50/60 dark:hover:bg-white/[0.04] text-left transition-colors"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {session.title}
                    </div>
                    <div className="text-[10px] font-medium text-slate-400 mt-0.5 tabular-nums">
                      {session.langA.toUpperCase()} ↔ {session.langB.toUpperCase()} · {session.turns.length} {session.turns.length === 1 ? "turn" : "turns"}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
          {/* Recent Voice Clips & Browser Storage Health */}
          <div className="p-5 rounded-[22px] bento-card space-y-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  <AudioLines className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span>Voice Clips</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate("voice")}
                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                >
                  {voiceClips.length > 0 ? `${voiceClips.length} saved` : "Open Studio"}
                </button>
              </div>
              {recentVoiceClips.length > 0 ? (
                <div className="space-y-1.5">
                  {recentVoiceClips.map((clip) => (
                    <button
                      key={clip.id}
                      type="button"
                      onClick={() => onNavigate("voice")}
                      className="w-full p-2.5 rounded-[14px] bento-card-pure hover:bg-sky-50/60 dark:hover:bg-white/[0.04] text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-slate-900 dark:text-white truncate">
                          {clip.text}
                        </span>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 shrink-0">
                          {clip.mode === "tts" ? "TTS" : "STT"}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                        {clip.language.toUpperCase()}
                        {clip.voice ? ` · ${clip.voice}` : ""} · {formatShortDate(clip.createdAt)}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-[14px] bento-card-pure text-[11px] text-slate-500 dark:text-slate-400">
                  No saved clips yet. Generate speech or transcribe audio in Voice Studio.
                </div>
              )}
            </div>

            <div className="pt-3.5 border-t border-slate-200/70 dark:border-white/[0.07] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <HardDrive className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <span>Browser Storage</span>
                </div>
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap"
                  >
                    Manage
                  </button>
                )}
              </div>
              <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden flex">
                {visibleStorageSegments.map((seg) => {
                  const pct = (seg.bytes / storageReport.quotaBytes) * 100;
                  return (
                    <div
                      key={seg.id}
                      className={`h-full ${seg.colorClass}`}
                      style={{ width: `${Math.max(1.5, pct)}%` }}
                      title={`${seg.label}: ${formatBytes(seg.bytes)}`}
                    />
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>
                  {formatBytes(storageReport.totalBytes)} / ~{formatBytes(storageReport.quotaBytes)} ({storageReport.percentUsed}%)
                </span>
                <span className={`font-semibold ${storageStatusMeta.className}`}>
                  {storageStatusMeta.label}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
