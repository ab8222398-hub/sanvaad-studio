import { useMemo, useState } from "react";
import {
  Activity,
  BarChart3,
  Clock,
  Download,
  FileArchive,
  FileJson,
  Rocket,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  exportAnalyticsCsv,
  exportAnalyticsJson,
  formatBytes,
  formatDuration,
  getEventLabel,
  isExecutionEvent,
  isExportEvent,
  type AppAnalyticsEvent,
  type AppAnalyticsEventType,
} from "../lib/analytics";
import type { GeneratedApp } from "../types";

interface BuilderAnalyticsPanelProps {
  events: AppAnalyticsEvent[];
  apps: GeneratedApp[];
  onSelectApp: (id: string) => void;
  onClearAnalytics: () => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

type RangeKey = "all" | "7d" | "24h";

const RANGE_MS: Record<RangeKey, number> = {
  all: Infinity,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "24h": 24 * 60 * 60 * 1000,
};

function formatRelativeTime(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Build a smooth Catmull-Rom cubic Bezier SVG path through data points */
function buildSmoothCurve(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(1)},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

export function BuilderAnalyticsPanel({
  events,
  apps,
  onSelectApp,
  onClearAnalytics,
  onNotify,
}: BuilderAnalyticsPanelProps) {
  const [range, setRange] = useState<RangeKey>("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    if (range === "all") return events;
    const cutoff = Date.now() - RANGE_MS[range];
    return events.filter((ev) => ev.timestamp >= cutoff);
  }, [events, range]);

  const metrics = useMemo(() => {
    const executions = filtered.filter((e) => isExecutionEvent(e.type));
    const exports = filtered.filter((e) => isExportEvent(e.type));
    const aiBuildDurations = filtered
      .filter((e) => (e.type === "build" || e.type === "refine") && e.success && e.durationMs !== undefined)
      .map((e) => e.durationMs as number);

    const avgBuildMs =
      aiBuildDurations.length > 0
        ? aiBuildDurations.reduce((sum, n) => sum + n, 0) / aiBuildDurations.length
        : undefined;

    const successCount = filtered.filter((e) => e.success).length;
    const successRate =
      filtered.length > 0 ? Math.round((successCount / filtered.length) * 100) : 0;

    const zipCount = exports.filter((e) => e.type === "export_zip").length;
    const htmlCount = exports.filter((e) => e.type === "export_html").length;
    const totalExportBytes = exports.reduce((sum, e) => sum + (e.exportBytes || 0), 0);

    const byType: Record<AppAnalyticsEventType, number> = {
      build: 0,
      refine: 0,
      template_load: 0,
      launch: 0,
      preview_reload: 0,
      batch_test: 0,
      multiturn_test: 0,
      restore: 0,
      code_edit: 0,
      export_zip: 0,
      export_html: 0,
      copy_code: 0,
    };
    for (const ev of filtered) {
      byType[ev.type] += 1;
    }

    const liveCount = apps.filter((a) => Boolean(a.launchedUrl)).length;

    return {
      executions: executions.length,
      exports: exports.length,
      avgBuildMs,
      successRate,
      successCount,
      zipCount,
      htmlCount,
      totalExportBytes,
      byType,
      aiBuildCount: aiBuildDurations.length,
      failedCount: filtered.length - successCount,
      liveCount,
    };
  }, [filtered, apps]);

  // Real 7-day smooth activity curve series
  const dailySeries = useMemo(() => {
    const days: Array<{ key: string; label: string; executions: number; exports: number }> = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const label = d.toLocaleDateString("en-IN", { weekday: "short" });
      days.push({ key, label, executions: 0, exports: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));
    for (const ev of events) {
      const d = new Date(ev.timestamp);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const bucket = dayMap.get(key);
      if (!bucket) continue;
      if (isExportEvent(ev.type)) bucket.exports += 1;
      else if (isExecutionEvent(ev.type)) bucket.executions += 1;
    }
    return days;
  }, [events]);

  // Per-app performance rollup
  const appRollup = useMemo(() => {
    const map = new Map<
      string,
      {
        appId: string;
        appName: string;
        kind: "app" | "website";
        runs: number;
        exports: number;
        buildDurations: number[];
        htmlBytes?: number;
        lastActive: number;
        exists: boolean;
      }
    >();

    const liveIds = new Set(apps.map((a) => a.id));

    for (const ev of filtered) {
      const existing = map.get(ev.appId) || {
        appId: ev.appId,
        appName: ev.appName,
        kind: ev.kind,
        runs: 0,
        exports: 0,
        buildDurations: [],
        htmlBytes: ev.htmlBytes,
        lastActive: ev.timestamp,
        exists: liveIds.has(ev.appId),
      };
      if (isExecutionEvent(ev.type)) existing.runs += 1;
      if (isExportEvent(ev.type)) existing.exports += 1;
      if ((ev.type === "build" || ev.type === "refine") && ev.durationMs !== undefined) {
        existing.buildDurations.push(ev.durationMs);
      }
      if (ev.htmlBytes && !existing.htmlBytes) existing.htmlBytes = ev.htmlBytes;
      if (ev.timestamp > existing.lastActive) {
        existing.lastActive = ev.timestamp;
        existing.appName = ev.appName;
      }
      existing.exists = liveIds.has(ev.appId);
      map.set(ev.appId, existing);
    }

    return Array.from(map.values())
      .map((row) => ({
        ...row,
        avgBuildMs:
          row.buildDurations.length > 0
            ? row.buildDurations.reduce((a, b) => a + b, 0) / row.buildDurations.length
            : undefined,
      }))
      .sort((a, b) => b.lastActive - a.lastActive)
      .slice(0, 12);
  }, [filtered, apps]);

  // Smooth chart geometry matching the reference card aesthetic
  const chartW = 540;
  const chartH = 185;
  const padX = 28;
  const padTop = 36;
  const padBottom = 30;
  const usableW = chartW - padX * 2;
  const usableH = chartH - padTop - padBottom;

  const execVals = dailySeries.map((d) => d.executions);
  const expVals = dailySeries.map((d) => d.exports);
  const maxVal = Math.max(1, ...execVals, ...expVals);

  const execPts = execVals.map((v, i) => ({
    x: padX + (i / 6) * usableW,
    y: chartH - padBottom - (v / maxVal) * usableH,
  }));
  const expPts = expVals.map((v, i) => ({
    x: padX + (i / 6) * usableW,
    y: chartH - padBottom - (v / maxVal) * usableH,
  }));

  const execLine = buildSmoothCurve(execPts);
  const expLine = buildSmoothCurve(expPts);

  let peakIdx = 0;
  for (let i = 1; i < dailySeries.length; i++) {
    if (dailySeries[i].executions >= dailySeries[peakIdx].executions) peakIdx = i;
  }
  const peakDay = dailySeries[peakIdx];
  const peakPt = execPts[peakIdx];

  const totalActionBase = Math.max(1, filtered.length);
  const buildShare = Math.round(
    ((metrics.byType.build + metrics.byType.refine + metrics.byType.template_load) /
      totalActionBase) *
      100
  );
  const testEditShare = Math.round(
    ((metrics.byType.batch_test +
      metrics.byType.restore +
      metrics.byType.code_edit +
      metrics.byType.preview_reload) /
      totalActionBase) *
      100
  );
  const shipShare = Math.round(
    ((metrics.byType.launch +
      metrics.byType.export_zip +
      metrics.byType.export_html +
      metrics.byType.copy_code) /
      totalActionBase) *
      100
  );

  const topApp = appRollup[0];
  const tipText =
    topApp && peakDay
      ? `${peakDay.label} was your busiest day with ${peakDay.executions} runs. "${topApp.appName}" leads your recent studio activity.`
      : "Run batch tests or save checkpoints before launching to keep your success rate near 100%.";

  const handleExportCsv = () => {
    if (!filtered.length) return;
    const filename = exportAnalyticsCsv(filtered);
    onNotify(`Exported ${filename}`);
  };

  const handleExportJson = () => {
    if (!filtered.length) return;
    const filename = exportAnalyticsJson(filtered);
    onNotify(`Exported ${filename}`);
  };

  return (
    <div className="space-y-4">
      {/* Range switcher + export controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center p-1 rounded-full bento-card-pure">
          {([
            { id: "24h", label: "24h" },
            { id: "7d", label: "7 days" },
            { id: "all", label: "All time" },
          ] as const).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setRange(item.id)}
              className={`h-7.5 px-3.5 rounded-full text-xs font-medium transition-colors ${
                range === item.id
                  ? "bento-cta-dark shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="h-8.5 px-3.5 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportJson}
            className="h-8.5 px-3.5 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>

          {events.length > 0 &&
            (confirmClear ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClearAnalytics();
                    setConfirmClear(false);
                  }}
                  className="h-8.5 px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="h-8.5 px-3 rounded-full bento-control text-xs"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="h-8.5 px-3 rounded-full bento-control text-xs font-medium hover:text-rose-500 inline-flex items-center gap-1.5"
                title="Clear analytics history"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-12 rounded-[24px] bento-card text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center mx-auto">
            <BarChart3 className="w-6 h-6 text-sky-500" />
          </div>
          <div className="text-base font-semibold text-slate-900 dark:text-white">
            No activity recorded yet
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Build an app, load a template, launch a site, run tests, or export a ZIP package to see real execution counts, build times, and export volume appear here.
          </p>
        </div>
      ) : (
        <>
          {/* Wide Horizontal Summary Strip (dashed circle ring + sky progress bar + KPIs) */}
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
                  {metrics.successRate}%
                </span>
              </div>
              <div>
                <div className="text-[11px] font-medium text-slate-400">
                  Studio health
                </div>
                <div
                  className="text-base font-semibold text-slate-900 dark:text-white leading-tight"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {metrics.failedCount === 0 ? "All runs healthy" : `${metrics.failedCount} need review`}
                </div>
              </div>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  Success rate
                </span>
                <span className="font-semibold text-sky-600 dark:text-sky-400 tabular-nums">
                  {metrics.successCount} / {filtered.length} events
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-sky-100 dark:bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#1ea7fd] transition-all duration-300"
                  style={{ width: `${Math.max(4, metrics.successRate)}%` }}
                />
              </div>
            </div>

            <div className="flex items-center gap-6 shrink-0 pt-2 lg:pt-0 lg:pl-4 lg:border-l border-slate-900/[0.06] dark:border-white/[0.08]">
              <div className="text-center">
                <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                  {metrics.executions}
                </div>
                <div className="text-[10px] font-medium text-slate-400 mt-1">
                  Executions
                </div>
              </div>
              <div className="text-center">
                <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                  {metrics.exports}
                </div>
                <div className="text-[10px] font-medium text-slate-400 mt-1">
                  Exports
                </div>
              </div>
            </div>
          </div>

          {/* Hub Row: Square Stat Tiles + Signature Obsidian Notice Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7 p-5 rounded-[22px] bento-card space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  Output Hub
                </div>
                <span className="text-xs font-medium text-sky-600 dark:text-sky-400 tabular-nums">
                  {formatBytes(metrics.totalExportBytes)} exported
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-[16px] bento-card-pure flex flex-col items-start gap-2">
                  <span className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center">
                    <Activity className="w-4 h-4 text-sky-500" />
                  </span>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                    {metrics.aiBuildCount}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    AI builds
                  </div>
                </div>
                <div className="p-3.5 rounded-[16px] bento-card-pure flex flex-col items-start gap-2">
                  <span className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center">
                    <Rocket className="w-4 h-4 text-emerald-500" />
                  </span>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                    {metrics.liveCount}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Live URLs
                  </div>
                </div>
                <div className="p-3.5 rounded-[16px] bento-card-pure flex flex-col items-start gap-2">
                  <span className="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-500/15 flex items-center justify-center">
                    <FileArchive className="w-4 h-4 text-violet-500" />
                  </span>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                    {metrics.zipCount}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    ZIP packs
                  </div>
                </div>
                <div className="p-3.5 rounded-[16px] bento-card-pure flex flex-col items-start gap-2">
                  <span className="w-8 h-8 rounded-xl bg-rose-50 dark:bg-rose-500/15 flex items-center justify-center">
                    <Clock className="w-4 h-4 text-rose-400" />
                  </span>
                  <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                    {metrics.htmlCount}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    HTML files
                  </div>
                </div>
              </div>
            </div>

            {/* Strategic Dark Obsidian Callout Card */}
            <div className="lg:col-span-5 p-5 rounded-[22px] bento-obsidian flex flex-col justify-between gap-4">
              <div className="text-xs font-medium text-slate-300">
                Average Build Speed
              </div>
              <div className="flex items-end justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-[11px] text-slate-400">
                    Latest workspace
                  </div>
                  <div className="text-sm font-semibold text-white truncate">
                    {topApp ? topApp.appName : `${apps.length} saved`}
                  </div>
                </div>
                <div
                  className="text-3xl sm:text-4xl font-bold tracking-tight text-white tabular-nums leading-none shrink-0"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {formatDuration(metrics.avgBuildMs)}
                </div>
              </div>
            </div>
          </div>

          {/* Main Charts Row: Smooth Dual-Line Chart + Colored Progress Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 p-5 rounded-[22px] bento-card space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div
                    className="text-base font-semibold text-slate-900 dark:text-white"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    Activity Analytics
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    7-day executions vs. exports trend
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-300">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#1ea7fd]" />
                    Runs
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#f87171]" />
                    Exports
                  </span>
                </div>
              </div>

              <div className="relative pt-1">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-48 overflow-visible"
                  role="img"
                  aria-label="7-day executions and exports trend chart"
                >
                  {[0, 0.33, 0.66, 1].map((t) => {
                    const y = padTop + usableH * t;
                    return (
                      <line
                        key={t}
                        x1={padX}
                        y1={y}
                        x2={chartW - padX}
                        y2={y}
                        stroke="currentColor"
                        strokeDasharray="3 4"
                        className="text-slate-200 dark:text-white/[0.08]"
                        strokeWidth="1"
                      />
                    );
                  })}

                  <path
                    d={expLine}
                    fill="none"
                    stroke="#f87171"
                    strokeWidth="2.2"
                    strokeOpacity="0.65"
                    strokeLinecap="round"
                  />
                  <path
                    d={execLine}
                    fill="none"
                    stroke="#1ea7fd"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />

                  {dailySeries.map((day, idx) => {
                    const isPeak = idx === peakIdx;
                    return (
                      <g key={day.key}>
                        <circle
                          cx={expPts[idx].x}
                          cy={expPts[idx].y}
                          r={isPeak ? 4 : 3}
                          fill="#f87171"
                        >
                          <title>{`${day.label}: ${day.exports} exports`}</title>
                        </circle>
                        <circle
                          cx={execPts[idx].x}
                          cy={execPts[idx].y}
                          r={isPeak ? 5 : 3.5}
                          className="fill-white dark:fill-[#141e2f]"
                          stroke="#1ea7fd"
                          strokeWidth="2.5"
                        >
                          <title>{`${day.label}: ${day.executions} runs, ${day.exports} exports`}</title>
                        </circle>
                        <text
                          x={execPts[idx].x}
                          y={chartH - 8}
                          textAnchor="middle"
                          fontSize="11"
                          className="fill-slate-400 dark:fill-slate-500"
                        >
                          {day.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>

                {/* Crisp dark obsidian floating peak callout */}
                {peakDay && peakPt && (
                  <div
                    className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-2xl bento-obsidian text-[11px] absolute top-0 right-2 pointer-events-none"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <div className="leading-snug">
                      <div className="text-[10px] text-amber-300 font-medium">
                        Peak Day · {peakDay.label}
                      </div>
                      <div className="text-white font-semibold tabular-nums">
                        {peakDay.executions} runs · {peakDay.exports} exports
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Developed Areas style colored progress bars + sky tip box */}
            <div className="lg:col-span-4 p-5 rounded-[22px] bento-card flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div
                  className="text-base font-semibold text-slate-900 dark:text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Action Mix
                </div>

                <div className="space-y-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Builds &amp; templates
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {buildShare}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#22c55e]"
                        style={{ width: `${Math.max(buildShare > 0 ? 4 : 0, buildShare)}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Tests, edits &amp; restores
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {testEditShare}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#8b5cf6]"
                        style={{ width: `${Math.max(testEditShare > 0 ? 4 : 0, testEditShare)}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200">
                        Launches &amp; exports
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                        {shipShare}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#f87171]"
                        style={{ width: `${Math.max(shipShare > 0 ? 4 : 0, shipShare)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-[16px] bento-tip space-y-1">
                <div className="text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                  Studio insight
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {tipText}
                </p>
              </div>
            </div>
          </div>

          {/* Per-app performance table */}
          {appRollup.length > 0 && (
            <div className="rounded-[22px] bento-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-900/[0.06] dark:border-white/[0.07] text-sm font-semibold text-slate-900 dark:text-white">
                App &amp; website performance
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-sky-50/50 dark:bg-white/[0.03] text-left text-[11px] text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-5 font-medium">Name</th>
                      <th className="py-2.5 px-3 font-medium">Type</th>
                      <th className="py-2.5 px-3 font-medium text-right">Runs</th>
                      <th className="py-2.5 px-3 font-medium text-right">Exports</th>
                      <th className="py-2.5 px-3 font-medium text-right">Avg build</th>
                      <th className="py-2.5 px-3 font-medium text-right">Size</th>
                      <th className="py-2.5 px-5 font-medium text-right">Last active</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-900/[0.05] dark:divide-white/[0.05] tabular-nums">
                    {appRollup.map((row) => (
                      <tr key={row.appId} className="hover:bg-sky-50/40 dark:hover:bg-white/[0.03] transition-colors">
                        <td className="py-3 px-5 font-semibold text-slate-900 dark:text-slate-100 max-w-[210px] truncate">
                          {row.exists ? (
                            <button
                              type="button"
                              onClick={() => onSelectApp(row.appId)}
                              className="hover:text-sky-600 dark:hover:text-sky-400 hover:underline text-left truncate"
                            >
                              {row.appName}
                            </button>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">{row.appName}</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-500 dark:text-slate-400 capitalize">
                          {row.kind}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-800 dark:text-slate-200">
                          {row.runs}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-800 dark:text-slate-200">
                          {row.exports}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300">
                          {formatDuration(row.avgBuildMs)}
                        </td>
                        <td className="py-3 px-3 text-right text-slate-600 dark:text-slate-300">
                          {formatBytes(row.htmlBytes)}
                        </td>
                        <td className="py-3 px-5 text-right text-slate-400 whitespace-nowrap">
                          {formatRelativeTime(row.lastActive)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Recent activity log */}
          <div className="rounded-[22px] bento-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-900/[0.06] dark:border-white/[0.07] text-sm font-semibold text-slate-900 dark:text-white">
              Recent events
            </div>
            <div className="divide-y divide-slate-900/[0.05] dark:divide-white/[0.05]">
              {filtered.slice(0, 12).map((ev) => (
                <div
                  key={ev.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-sky-50/40 dark:hover:bg-white/[0.025] transition-colors"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        ev.success ? "bg-[#22c55e]" : "bg-[#f87171]"
                      }`}
                    />
                    <span className="font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                      {getEventLabel(ev.type)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 truncate">
                      {ev.appName}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400 shrink-0 tabular-nums">
                    {ev.durationMs !== undefined && <span>{formatDuration(ev.durationMs)}</span>}
                    {ev.exportBytes !== undefined && <span>{formatBytes(ev.exportBytes)}</span>}
                    {ev.exportBytes === undefined && ev.htmlBytes !== undefined && ev.type !== "preview_reload" && (
                      <span>{formatBytes(ev.htmlBytes)}</span>
                    )}
                    <span>{formatRelativeTime(ev.timestamp)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
