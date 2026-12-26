import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  Coins,
  Download,
  Gauge,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import {
  API_ENDPOINT_META,
  PLAN_LIMITS,
  USD_TO_INR_ESTIMATE,
  buildMonthlyCostProjection,
  clearMonthlyBudgetAlertDismissal,
  clearUsageLog,
  computeUsageSnapshot,
  dismissMonthlyBudgetAlert,
  evaluateMonthlyBudgetAlert,
  exportUsageCsv,
  formatInr,
  formatTokens,
  loadUsageLog,
  loadUsageSettings,
  savePlanSelection,
  saveUsageSettings,
  subscribeStudioPlan,
  subscribeUsageUpdates,
  type ApiEndpointId,
  type ApiUsageEntry,
  type PlanId,
  type ProjectionPaceMode,
  type UsageBudgetSettings,
} from "../lib/usageTracker";

interface ServerRateLimitStatus {
  limitPerMinute: number;
  usedThisMinute: number;
  remainingThisMinute: number;
  windowSeconds: number;
  serverRequestsToday: number;
  serverRateLimitedToday: number;
  serverDate: string;
}

interface UsageLimitsViewProps {
  onOpenOverview: () => void;
  onNotify?: (message: string) => void;
}

type RangeMode = "7d" | "30d";
type StatusFilter = "all" | "ok" | "rate_limited" | "error";

const ALL_ENDPOINTS = Object.keys(API_ENDPOINT_META) as ApiEndpointId[];
const PLAN_ORDER: PlanId[] = ["starter", "plus", "pro"];
const MONTHLY_THRESHOLD_PRESETS = [50, 70, 80, 90, 95];

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function formatLogTime(ts: number): string {
  return new Date(ts).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function barTone(pct: number, threshold: number): string {
  if (pct >= 100) return "bg-rose-500";
  if (pct >= threshold) return "bg-amber-500";
  return "bg-[#0ea5e9]";
}

export function UsageLimitsView({ onOpenOverview, onNotify }: UsageLimitsViewProps) {
  const [log, setLog] = useState<ApiUsageEntry[]>(() => loadUsageLog());
  const [settings, setSettings] = useState<UsageBudgetSettings>(() => loadUsageSettings());
  const [version, setVersion] = useState(0);
  const [range, setRange] = useState<RangeMode>("7d");
  const [paceMode, setPaceMode] = useState<ProjectionPaceMode>("7d_avg");

  const [serverStatus, setServerStatus] = useState<ServerRateLimitStatus | null>(null);
  const [serverLoading, setServerLoading] = useState(false);

  const [search, setSearch] = useState("");
  const [endpointFilter, setEndpointFilter] = useState<"all" | ApiEndpointId>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [confirmClear, setConfirmClear] = useState(false);

  const [dailyCapInput, setDailyCapInput] = useState<string>(() =>
    settings.customDailyTokenCap ? String(settings.customDailyTokenCap) : "",
  );
  const [budgetInput, setBudgetInput] = useState<string>(() =>
    settings.customMonthlyBudgetInr ? String(settings.customMonthlyBudgetInr) : "",
  );
  const [thresholdInput, setThresholdInput] = useState<number>(settings.alertThresholdPct);
  const [monthlyThresholdInput, setMonthlyThresholdInput] = useState<number>(
    settings.monthlyBudgetAlertThresholdPct,
  );
  const [softLimitEnabled, setSoftLimitEnabled] = useState<boolean>(settings.enforceSoftLimit);
  const [previewBudgetAlert, setPreviewBudgetAlert] = useState(false);

  const fetchServerStatus = useCallback(async () => {
    setServerLoading(true);
    try {
      const res = await fetch("/api/usage/status");
      if (!res.ok) return;
      const data = (await res.json()) as ServerRateLimitStatus;
      if (typeof data.limitPerMinute === "number") {
        setServerStatus(data);
      }
    } catch {
      // Offline or unreachable — fail quietly
    } finally {
      setServerLoading(false);
    }
  }, []);

  useEffect(() => {
    const syncAll = () => {
      setLog(loadUsageLog());
      setSettings(loadUsageSettings());
      setVersion((v) => v + 1);
    };
    const unsubUsage = subscribeUsageUpdates(syncAll);
    const unsubPlan = subscribeStudioPlan(syncAll);
    const interval = window.setInterval(() => {
      setVersion((v) => v + 1);
    }, 10_000);
    return () => {
      unsubUsage();
      unsubPlan();
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    void fetchServerStatus();
    const poll = window.setInterval(() => {
      void fetchServerStatus();
    }, 20_000);
    return () => window.clearInterval(poll);
  }, [fetchServerStatus]);

  useEffect(() => {
    if (!confirmClear) return;
    const t = window.setTimeout(() => setConfirmClear(false), 4000);
    return () => window.clearTimeout(t);
  }, [confirmClear]);

  const snapshot = useMemo(() => computeUsageSnapshot(log), [log, version, settings]);
  const budgetAlert = useMemo(() => evaluateMonthlyBudgetAlert(snapshot), [snapshot]);
  const projection = useMemo(
    () => buildMonthlyCostProjection(log, snapshot, paceMode),
    [log, snapshot, paceMode],
  );
  const projectionLineColor =
    projection.status === "over"
      ? "#f43f5e"
      : projection.status === "warning"
      ? "#f59e0b"
      : "#10b981";
  const projectionYMax = Math.max(
    projection.monthlyBudgetInr * 1.12,
    projection.projectedMonthEndInr * 1.12,
    projection.monthToDateCostInr * 1.12,
    10,
  );
  const todayLabel = projection.series.find((p) => p.day === projection.currentDay)?.label;

  const showLiveBudgetBanner = budgetAlert.level !== "ok" && !budgetAlert.dismissed;
  const showBudgetBanner = showLiveBudgetBanner || previewBudgetAlert;
  const isPreviewMode = previewBudgetAlert && !showLiveBudgetBanner;
  const displayThresholdPct = isPreviewMode ? monthlyThresholdInput : budgetAlert.thresholdPct;
  const displaySpentPct = isPreviewMode
    ? Math.max(monthlyThresholdInput, 82)
    : budgetAlert.spentPct;
  const displaySpentInr = isPreviewMode
    ? Number(((budgetAlert.budgetInr * displaySpentPct) / 100).toFixed(2))
    : budgetAlert.spentInr;
  const displayRemainingInr = Math.max(0, budgetAlert.budgetInr - displaySpentInr);
  const displayCritical = isPreviewMode
    ? displaySpentPct >= 100
    : budgetAlert.level === "critical";

  const alertItems = useMemo(() => {
    const alerts: Array<{ tone: "warn" | "critical"; text: string }> = [];
    if (snapshot.tokenPct >= 100) {
      alerts.push({
        tone: "critical",
        text: `Daily token cap reached (${formatTokens(snapshot.todayTokens)} / ${formatTokens(snapshot.dailyTokenCap)}).`,
      });
    } else if (snapshot.tokenPct >= snapshot.settings.alertThresholdPct) {
      alerts.push({
        tone: "warn",
        text: `Daily token usage is at ${snapshot.tokenPct}% of your ${formatTokens(snapshot.dailyTokenCap)} limit.`,
      });
    }
    if (snapshot.rpmUsed >= snapshot.rpmLimit) {
      alerts.push({
        tone: "critical",
        text: `Plan rate limit reached (${snapshot.rpmUsed} / ${snapshot.rpmLimit} req/min). Wait a moment before sending more requests.`,
      });
    }
    if (snapshot.todayRateLimited > 0) {
      alerts.push({
        tone: "warn",
        text: `${snapshot.todayRateLimited} request${snapshot.todayRateLimited === 1 ? " was" : "s were"} rate-limited (HTTP 429) today.`,
      });
    }
    return alerts;
  }, [snapshot]);

  const dailyTokenChart = useMemo(() => {
    const dayCount = range === "7d" ? 7 : 30;
    const now = new Date();
    const buckets: Array<{
      key: string;
      label: string;
      fullDate: string;
      inputTokens: number;
      outputTokens: number;
      costInr: number;
      requests: number;
    }> = [];

    for (let i = dayCount - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      buckets.push({
        key: dayKey(d.getTime()),
        label:
          range === "7d"
            ? d.toLocaleDateString("en-IN", { weekday: "short" })
            : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        fullDate: d.toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        }),
        inputTokens: 0,
        outputTokens: 0,
        costInr: 0,
        requests: 0,
      });
    }

    const byKey = new Map(buckets.map((b) => [b.key, b]));
    for (const entry of log) {
      const b = byKey.get(dayKey(entry.timestamp));
      if (!b) continue;
      b.inputTokens += entry.inputTokens;
      b.outputTokens += entry.outputTokens;
      b.costInr += entry.estimatedCostInr;
      b.requests += 1;
    }

    const totalTokens = buckets.reduce((acc, b) => acc + b.inputTokens + b.outputTokens, 0);
    const totalCost = buckets.reduce((acc, b) => acc + b.costInr, 0);
    return { buckets, totalTokens, totalCost };
  }, [log, range]);

  const endpointBreakdown = useMemo(() => {
    const map = new Map<
      ApiEndpointId,
      { id: ApiEndpointId; requests: number; tokens: number; costInr: number }
    >();
    let grandTokens = 0;
    for (const entry of log) {
      const prev = map.get(entry.endpoint) || {
        id: entry.endpoint,
        requests: 0,
        tokens: 0,
        costInr: 0,
      };
      const entryTokens = entry.inputTokens + entry.outputTokens;
      prev.requests += 1;
      prev.tokens += entryTokens;
      prev.costInr += entry.estimatedCostInr;
      grandTokens += entryTokens;
      map.set(entry.endpoint, prev);
    }
    return {
      grandTokens,
      rows: [...map.values()].sort((a, b) => b.tokens - a.tokens),
    };
  }, [log]);

  const filteredLog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return log.filter((entry) => {
      if (endpointFilter !== "all" && entry.endpoint !== endpointFilter) return false;
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
      if (!q) return true;
      const metaLabel = API_ENDPOINT_META[entry.endpoint].label.toLowerCase();
      return (
        metaLabel.includes(q) ||
        entry.endpoint.toLowerCase().includes(q) ||
        entry.status.toLowerCase().includes(q) ||
        (entry.detail || "").toLowerCase().includes(q) ||
        String(entry.httpStatus || "").includes(q)
      );
    });
  }, [log, search, endpointFilter, statusFilter]);

  const handleSaveSettings = () => {
    const parsedDaily = dailyCapInput.trim() ? Number(dailyCapInput.trim()) : undefined;
    const parsedBudget = budgetInput.trim() ? Number(budgetInput.trim()) : undefined;
    const nextMonthlyThreshold = Math.min(100, Math.max(25, Math.round(monthlyThresholdInput)));
    const next: UsageBudgetSettings = {
      customDailyTokenCap:
        parsedDaily && Number.isFinite(parsedDaily) && parsedDaily > 0
          ? Math.round(parsedDaily)
          : undefined,
      customMonthlyBudgetInr:
        parsedBudget && Number.isFinite(parsedBudget) && parsedBudget > 0
          ? Number(parsedBudget.toFixed(2))
          : undefined,
      alertThresholdPct: Math.min(100, Math.max(25, Math.round(thresholdInput))),
      monthlyBudgetAlertThresholdPct: nextMonthlyThreshold,
      monthlyAlertDismissedKey: undefined,
      enforceSoftLimit: softLimitEnabled,
    };
    saveUsageSettings(next);
    setSettings(next);
    onNotify?.(`Limits saved — monthly budget alert set to ${nextMonthlyThreshold}%`);
  };

  const handleApplyMonthlyThresholdPreset = (pct: number) => {
    setMonthlyThresholdInput(pct);
    const next: UsageBudgetSettings = {
      ...settings,
      monthlyBudgetAlertThresholdPct: pct,
      monthlyAlertDismissedKey: undefined,
    };
    saveUsageSettings(next);
    setSettings(next);
    onNotify?.(`Monthly budget alert threshold set to ${pct}%`);
  };

  const handleResetOverrides = () => {
    setDailyCapInput("");
    setBudgetInput("");
    setThresholdInput(80);
    setMonthlyThresholdInput(80);
    setSoftLimitEnabled(false);
    setPreviewBudgetAlert(false);
    const defaults: UsageBudgetSettings = {
      alertThresholdPct: 80,
      monthlyBudgetAlertThresholdPct: 80,
      enforceSoftLimit: false,
    };
    saveUsageSettings(defaults);
    setSettings(defaults);
    onNotify?.("Reset to active plan defaults (80% alert)");
  };

  const handleSwitchTier = (planId: PlanId) => {
    savePlanSelection({ planId, cycle: snapshot.cycle });
    onNotify?.(`Switched plan to ${PLAN_LIMITS[planId].name}`);
  };

  const handleExportCsv = () => {
    if (!filteredLog.length) {
      onNotify?.("No usage entries to export");
      return;
    }
    const csv = exportUsageCsv(filteredLog);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `samvaad-usage-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.(`Exported ${filteredLog.length} usage rows to CSV`);
  };

  const handleClearLog = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearUsageLog();
    setConfirmClear(false);
    onNotify?.("Usage log cleared");
  };

  const rpmPct = Math.min(100, Math.round((snapshot.rpmUsed / Math.max(1, snapshot.rpmLimit)) * 100));
  const serverRpmPct = serverStatus
    ? Math.min(
        100,
        Math.round((serverStatus.usedThisMinute / Math.max(1, serverStatus.limitPerMinute)) * 100),
      )
    : 0;

  return (
    <div className="w-full max-w-6xl mx-auto px-3 sm:px-5 py-4 sm:py-6 space-y-4">
      {/* Dedicated Monthly Budget Threshold Alert Banner */}
      {showBudgetBanner && (
        <div
          role="alert"
          aria-live="polite"
          className={`p-4 rounded-[20px] border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            displayCritical
              ? "bg-rose-50/95 dark:bg-rose-950/40 border-rose-300/80 dark:border-rose-500/40 text-rose-900 dark:text-rose-100"
              : "bg-amber-50/95 dark:bg-amber-950/40 border-amber-300/80 dark:border-amber-500/40 text-amber-950 dark:text-amber-100"
          }`}
        >
          <div className="flex items-start gap-3 min-w-0">
            <span
              className={`w-8.5 h-8.5 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                displayCritical
                  ? "bg-rose-500/15 text-rose-600 dark:text-rose-300"
                  : "bg-amber-500/15 text-amber-600 dark:text-amber-300"
              }`}
            >
              {displayCritical ? (
                <ShieldAlert className="w-4.5 h-4.5" />
              ) : (
                <BellRing className="w-4.5 h-4.5" />
              )}
            </span>
            <div className="space-y-0.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                <span>
                  {displayCritical
                    ? `Monthly budget limit reached (${displaySpentPct}%)`
                    : `Monthly budget approaching threshold (${displaySpentPct}% of ${displayThresholdPct}% alert)`}
                </span>
                {isPreviewMode && (
                  <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded-md bg-black/10 dark:bg-white/15">
                    Preview
                  </span>
                )}
              </div>
              <p className="text-xs opacity-90 tabular-nums">
                {isPreviewMode ? "Simulated spend" : "Estimated Gemini token cost"}:{" "}
                <strong>{formatInr(displaySpentInr)}</strong> of{" "}
                <strong>{formatInr(budgetAlert.budgetInr)}</strong> monthly budget
                {displayRemainingInr > 0
                  ? ` · ${formatInr(displayRemainingInr)} remaining`
                  : ` · Over limit by ${formatInr(displaySpentInr - budgetAlert.budgetInr)}`}
                {!isPreviewMode && budgetAlert.projectedMonthInr > 0
                  ? ` · Projected month-end: ${formatInr(budgetAlert.projectedMonthInr)}`
                  : ""}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 pl-11 sm:pl-0">
            <button
              type="button"
              onClick={() => {
                document
                  .getElementById("budget-controls")
                  ?.scrollIntoView({ behavior: "smooth", block: "center" });
              }}
              className={`h-8 px-3 rounded-full text-[11px] font-semibold transition-colors ${
                displayCritical
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : "bg-amber-600 text-white hover:bg-amber-700"
              }`}
            >
              Adjust budget
            </button>
            <button
              type="button"
              onClick={() => {
                if (isPreviewMode) {
                  setPreviewBudgetAlert(false);
                } else {
                  dismissMonthlyBudgetAlert(budgetAlert.alertKey);
                }
              }}
              className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
              aria-label={isPreviewMode ? "Close preview alert" : "Dismiss monthly budget alert"}
              title={isPreviewMode ? "Close preview" : "Dismiss alert"}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {!showBudgetBanner && budgetAlert.level !== "ok" && budgetAlert.dismissed && (
        <div className="px-4 py-2 rounded-[16px] bento-card-pure flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
          <span>
            Monthly budget alert ({budgetAlert.spentPct}% used / {budgetAlert.thresholdPct}% threshold) is dismissed.
          </span>
          <button
            type="button"
            onClick={() => clearMonthlyBudgetAlertDismissal()}
            className="font-semibold text-sky-600 dark:text-sky-400 hover:underline"
          >
            Show banner
          </button>
        </div>
      )}

      {/* Daily Token & Rate-Limit Notice Banner */}
      {alertItems.length > 0 && (
        <div
          className={`p-4 rounded-[20px] border space-y-1.5 ${
            alertItems.some((a) => a.tone === "critical")
              ? "bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200"
              : "bg-amber-50/90 dark:bg-amber-950/35 border-amber-200 dark:border-amber-500/30 text-amber-900 dark:text-amber-200"
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            {alertItems.some((a) => a.tone === "critical") ? (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            )}
            <span>Usage & rate-limit notice</span>
          </div>
          {alertItems.map((item, idx) => (
            <p key={idx} className="text-xs opacity-90 pl-6">
              {item.text}
            </p>
          ))}
        </div>
      )}

      {/* 4 Bento KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Daily Token Usage */}
        <div className="p-4 sm:p-5 rounded-[22px] bento-card flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Daily tokens
            </span>
            <Activity className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          </div>
          <div>
            <div
              className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums leading-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {formatTokens(snapshot.todayTokens)}
              <span className="text-xs font-medium text-slate-400 ml-1.5">
                / {formatTokens(snapshot.dailyTokenCap)}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-1">
              In {formatTokens(snapshot.todayInputTokens)} · Out{" "}
              {formatTokens(snapshot.todayOutputTokens)}
            </div>
          </div>
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barTone(
                  snapshot.tokenPct,
                  snapshot.settings.alertThresholdPct,
                )}`}
                style={{ width: `${Math.max(snapshot.todayTokens > 0 ? 3 : 0, snapshot.tokenPct)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-medium text-slate-400 tabular-nums">
              <span>{snapshot.tokenPct}% of daily cap</span>
              <span>Alert {snapshot.settings.alertThresholdPct}%</span>
            </div>
          </div>
        </div>

        {/* Daily Requests & Live RPM */}
        <div className="p-4 sm:p-5 rounded-[22px] bento-card flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Requests & RPM
            </span>
            <Gauge className="w-4 h-4 text-violet-600 dark:text-violet-400 shrink-0" />
          </div>
          <div>
            <div
              className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums leading-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {snapshot.todayRequests}
              <span className="text-xs font-medium text-slate-400 ml-1.5">
                / {snapshot.dailyRequestLimit} today
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-1">
              Client RPM: {snapshot.rpmUsed} / {snapshot.rpmLimit}
              {serverStatus
                ? ` · Server: ${serverStatus.usedThisMinute}/${serverStatus.limitPerMinute}`
                : ""}
            </div>
          </div>
          <div className="space-y-1">
            <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barTone(
                  Math.max(rpmPct, snapshot.requestPct),
                  snapshot.settings.alertThresholdPct,
                )}`}
                style={{ width: `${Math.max(snapshot.rpmUsed > 0 ? 4 : 0, rpmPct)}%` }}
              />
            </div>
            <div className="flex justify-between text-[10px] font-medium text-slate-400 tabular-nums">
              <span>{rpmPct}% RPM window</span>
              <span>{snapshot.todayRateLimited} × 429 today</span>
            </div>
          </div>
        </div>

        {/* Estimated Cost */}
        <div className="p-4 sm:p-5 rounded-[22px] bento-card flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Estimated cost
            </span>
            <Coins className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div>
            <div
              className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums leading-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {formatInr(snapshot.todayCostInr)}
              <span className="text-xs font-medium text-slate-400 ml-1.5">today</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-1">
              Month: {formatInr(snapshot.monthCostInr)} / {formatInr(snapshot.monthlyBudgetInr)}
            </div>
          </div>
          <div className="space-y-1">
            <div className="relative h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-visible">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barTone(
                  budgetAlert.spentPct,
                  budgetAlert.thresholdPct,
                )}`}
                style={{
                  width: `${Math.max(snapshot.monthCostInr > 0 ? 3 : 0, budgetAlert.barPct)}%`,
                }}
              />
              <span
                className="absolute -top-0.5 -bottom-0.5 w-0.5 rounded-full bg-slate-700/70 dark:bg-white/75 pointer-events-none"
                style={{ left: `${Math.min(100, budgetAlert.thresholdPct)}%` }}
                title={`Monthly budget alert threshold: ${budgetAlert.thresholdPct}%`}
              />
            </div>
            <div className="flex justify-between text-[10px] font-medium text-slate-400 tabular-nums">
              <span>{budgetAlert.spentPct}% of monthly budget</span>
              <span>Alert {budgetAlert.thresholdPct}% · ~₹{USD_TO_INR_ESTIMATE}/$</span>
            </div>
          </div>
        </div>

        {/* Active Subscription Tier */}
        <div className="p-4 sm:p-5 rounded-[22px] bento-obsidian flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-300">Active plan</span>
            <span className="text-[10px] font-semibold uppercase tracking-wide text-sky-300">
              {snapshot.cycle}
            </span>
          </div>
          <div>
            <div
              className="text-2xl font-bold text-white leading-tight"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {snapshot.plan.name}
            </div>
            <div className="text-[11px] text-slate-300/90 tabular-nums mt-1">
              {formatTokens(snapshot.plan.dailyTokenLimit)} tok/day · {snapshot.plan.rpmLimit} RPM
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenOverview}
            className="w-full h-8 rounded-full bg-white text-slate-900 hover:bg-sky-50 text-xs font-semibold transition-colors"
          >
            View plans
          </button>
        </div>
      </div>

      {/* Charts & Server Rate Limiter Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Daily Token Usage BarChart */}
        <div className="lg:col-span-8 p-5 rounded-[22px] bento-card flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                className="text-base font-semibold text-slate-900 dark:text-white"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Daily Token Usage
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                {formatTokens(dailyTokenChart.totalTokens)} estimated tokens ·{" "}
                {formatInr(dailyTokenChart.totalCost)} over {range === "7d" ? "7 days" : "30 days"}
              </p>
            </div>
            <div className="inline-flex items-center p-0.5 rounded-full bg-slate-200/70 dark:bg-white/[0.08]">
              {(["7d", "30d"] as RangeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setRange(mode)}
                  className={`h-7 px-3 rounded-full text-[11px] font-semibold transition-colors ${
                    range === mode
                      ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
                  }`}
                >
                  {mode.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="w-full h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={dailyTokenChart.buckets}
                margin={{ top: 6, right: 6, left: -14, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(148,163,184,0.22)"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={range === "30d" ? 18 : 6}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val: number) => formatTokens(val)}
                />
                <Tooltip
                  cursor={{ fill: "rgba(14,165,233,0.08)" }}
                  contentStyle={{
                    borderRadius: "14px",
                    border: "1px solid rgba(148,163,184,0.25)",
                    backgroundColor: "rgba(15,23,42,0.94)",
                    color: "#f8fafc",
                    fontSize: "12px",
                  }}
                  labelFormatter={(_, payload) =>
                    payload?.[0]?.payload?.fullDate
                      ? String(payload[0].payload.fullDate)
                      : ""
                  }
                  formatter={(value: unknown, name: unknown) => [
                    formatTokens(Number(value) || 0),
                    name === "inputTokens" ? "Input tokens" : "Output tokens",
                  ]}
                />
                <Bar
                  dataKey="inputTokens"
                  stackId="tokens"
                  fill="#0ea5e9"
                  radius={[0, 0, 4, 4]}
                />
                <Bar
                  dataKey="outputTokens"
                  stackId="tokens"
                  fill="#8b5cf6"
                  radius={[5, 5, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#0ea5e9]" />
                Input tokens
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-[#8b5cf6]" />
                Output tokens
              </span>
            </div>
            <span>Estimates computed locally per request</span>
          </div>
        </div>

        {/* Live Server Rate Limiter + Per-Endpoint Breakdown */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <div className="p-5 rounded-[22px] bento-card space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2"
                style={{ fontFamily: "var(--font-display)" }}
              >
                <Server className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>Server Rate Limiter</span>
              </h2>
              <button
                type="button"
                onClick={() => void fetchServerStatus()}
                disabled={serverLoading}
                className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium flex items-center gap-1 disabled:opacity-50"
                title="Refresh server rate-limit status"
              >
                <RefreshCw className={`w-3 h-3 ${serverLoading ? "animate-spin" : ""}`} />
                <span>Refresh</span>
              </button>
            </div>
            {serverStatus ? (
              <div className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                    {serverStatus.remainingThisMinute}
                    <span className="text-xs font-medium text-slate-400 ml-1">
                      / {serverStatus.limitPerMinute} left
                    </span>
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                    {serverStatus.windowSeconds}s window
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${barTone(
                      serverRpmPct,
                      snapshot.settings.alertThresholdPct,
                    )}`}
                    style={{
                      width: `${Math.max(serverStatus.usedThisMinute > 0 ? 4 : 0, serverRpmPct)}%`,
                    }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{serverStatus.serverRequestsToday} reqs today</span>
                  <span>{serverStatus.serverRateLimitedToday} blocked (429)</span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Server limiter status unavailable while offline. Client-side tracking stays active.
              </p>
            )}
          </div>

          <div className="p-5 rounded-[22px] bento-card flex-1 space-y-3">
            <h2
              className="text-sm font-semibold text-slate-900 dark:text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Cost by Endpoint
            </h2>
            {endpointBreakdown.rows.length > 0 ? (
              <div className="space-y-2.5">
                {endpointBreakdown.rows.slice(0, 6).map((row) => {
                  const meta = API_ENDPOINT_META[row.id];
                  const sharePct =
                    endpointBreakdown.grandTokens > 0
                      ? Math.round((row.tokens / endpointBreakdown.grandTokens) * 100)
                      : 0;
                  return (
                    <div key={row.id} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] gap-2">
                        <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                          {meta.label}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white tabular-nums shrink-0">
                          {formatInr(row.costInr)} · {row.requests} req
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.max(row.tokens > 0 ? 4 : 0, sharePct)}%`,
                            backgroundColor: meta.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Run a chat, translation, voice clip, or app build to see per-endpoint token and cost breakdown.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Predictive Monthly Cost Projection Line Chart */}
      <div className="p-5 rounded-[22px] bento-card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2
              className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2"
              style={{ fontFamily: "var(--font-display)" }}
            >
              <TrendingUp className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
              <span>Monthly Bill Projection</span>
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              Estimated cumulative {projection.monthLabel} cost from your last 7 days of token consumption
            </p>
          </div>
          <div className="inline-flex items-center p-0.5 rounded-full bg-slate-200/70 dark:bg-white/[0.08]">
            {(
              [
                { id: "7d_avg", label: "7-day avg" },
                { id: "active_days", label: "Active days" },
              ] as Array<{ id: ProjectionPaceMode; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaceMode(opt.id)}
                className={`h-7 px-3 rounded-full text-[11px] font-semibold transition-colors ${
                  paceMode === opt.id
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* 4 Compact Projection Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-[14px] bento-card-pure">
            <div className="text-[10px] font-medium text-slate-400">
              {paceMode === "active_days" ? "Active-day burn" : "7-day daily burn"}
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {formatInr(projection.dailyBurnRateInr)}
              <span className="text-[11px] font-medium text-slate-400">/day</span>
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              {formatTokens(projection.dailyTokenBurn)} tok/day
            </div>
          </div>

          <div className="p-3 rounded-[14px] bento-card-pure">
            <div className="text-[10px] font-medium text-slate-400">Spent month-to-date</div>
            <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {formatInr(projection.monthToDateCostInr)}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              Day {projection.currentDay} of {projection.daysInMonth} ({projection.remainingDays} left)
            </div>
          </div>

          <div className="p-3 rounded-[14px] bento-card-pure">
            <div className="text-[10px] font-medium text-slate-400">Projected month-end</div>
            <div
              className={`text-base font-bold tabular-nums mt-0.5 ${
                projection.status === "over"
                  ? "text-rose-600 dark:text-rose-400"
                  : projection.status === "warning"
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {formatInr(projection.projectedMonthEndInr)}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              vs {formatInr(projection.monthlyBudgetInr)} budget
            </div>
          </div>

          <div className="p-3 rounded-[14px] bento-card-pure">
            <div className="text-[10px] font-medium text-slate-400">Budget outlook</div>
            <div
              className={`text-base font-bold tabular-nums mt-0.5 ${
                projection.status === "over"
                  ? "text-rose-600 dark:text-rose-400"
                  : projection.status === "warning"
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-900 dark:text-white"
              }`}
            >
              {projection.projectedBudgetDeltaInr > 0
                ? `+${formatInr(projection.projectedBudgetDeltaInr)} over`
                : `${formatInr(Math.abs(projection.projectedBudgetDeltaInr))} left`}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
              {projection.projectedCapDay !== null
                ? `Est. 100% cap: Day ${projection.projectedCapDay}`
                : projection.projectedAlertDay !== null
                ? `Est. ${projection.alertThresholdPct}% alert: Day ${projection.projectedAlertDay}`
                : `Under ${projection.alertThresholdPct}% alert all month`}
            </div>
          </div>
        </div>

        <div className="w-full h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={projection.series}
              margin={{ top: 10, right: 14, left: -6, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                vertical={false}
                stroke="rgba(148,163,184,0.22)"
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                minTickGap={24}
                interval="preserveStartEnd"
              />
              <YAxis
                domain={[0, projectionYMax]}
                tick={{ fontSize: 11, fill: "#94a3b8" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val: number) =>
                  val >= 100 ? `₹${Math.round(val)}` : `₹${val.toFixed(0)}`
                }
              />
              <Tooltip
                contentStyle={{
                  borderRadius: "14px",
                  border: "1px solid rgba(148,163,184,0.25)",
                  backgroundColor: "rgba(15,23,42,0.94)",
                  color: "#f8fafc",
                  fontSize: "12px",
                }}
                labelFormatter={(_, payload) =>
                  payload?.[0]?.payload?.fullDate
                    ? String(payload[0].payload.fullDate)
                    : ""
                }
                formatter={(value: unknown, name: unknown) => {
                  if (value === null || value === undefined) return ["—", ""];
                  const label =
                    name === "actualCost"
                      ? "Actual cumulative"
                      : name === "projectedCost"
                      ? "Projected cumulative"
                      : String(name);
                  return [formatInr(Number(value) || 0), label];
                }}
              />
              <ReferenceLine
                y={projection.monthlyBudgetInr}
                stroke="#f43f5e"
                strokeDasharray="4 4"
                strokeOpacity={0.75}
                label={{
                  value: `Budget ${formatInr(projection.monthlyBudgetInr)}`,
                  position: "insideTopRight",
                  fill: "#f43f5e",
                  fontSize: 10,
                }}
              />
              <ReferenceLine
                y={projection.alertThresholdInr}
                stroke="#f59e0b"
                strokeDasharray="3 4"
                strokeOpacity={0.75}
                label={{
                  value: `${projection.alertThresholdPct}% alert`,
                  position: "insideBottomRight",
                  fill: "#f59e0b",
                  fontSize: 10,
                }}
              />
              {todayLabel && (
                <ReferenceLine
                  x={todayLabel}
                  stroke="#94a3b8"
                  strokeDasharray="2 3"
                  strokeOpacity={0.6}
                  label={{
                    value: "Today",
                    position: "top",
                    fill: "#94a3b8",
                    fontSize: 10,
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey="actualCost"
                stroke="#0ea5e9"
                strokeWidth={2.5}
                dot={false}
                activeDot={{ r: 4, fill: "#0ea5e9" }}
                connectNulls={false}
              />
              <Line
                type="monotone"
                dataKey="projectedCost"
                stroke={projectionLineColor}
                strokeWidth={2.5}
                strokeDasharray="6 4"
                dot={false}
                activeDot={{ r: 4, fill: projectionLineColor }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1.5">
              <span className="w-4 h-0.5 rounded-full bg-[#0ea5e9]" />
              Actual cumulative spend
            </span>
            <span className="flex items-center gap-1.5">
              <span
                className="w-4 border-t-2 border-dashed"
                style={{ borderColor: projectionLineColor }}
              />
              Projected month-end bill
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 border-t-2 border-dashed border-amber-500" />
              {projection.alertThresholdPct}% alert line
            </span>
          </div>
          <span className="tabular-nums">
            {projection.hasData
              ? `Based on ${projection.activeDaysInLast7} active ${
                  projection.activeDaysInLast7 === 1 ? "day" : "days"
                } in the last 7 (${formatInr(projection.last7DaysCostInr)})`
              : "No recent token spend yet — projection updates automatically as you use Gemini"}
          </span>
        </div>
      </div>

      {/* Subscription Limits & Budget Controls */}
      <div id="budget-controls" className="p-5 rounded-[22px] bento-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <h2
              className="text-base font-semibold text-slate-900 dark:text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Subscription Limits & Budget Controls
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {PLAN_ORDER.map((id) => {
              const tier = PLAN_LIMITS[id];
              const active = snapshot.plan.id === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSwitchTier(id)}
                  className={`h-7.5 px-3 rounded-full text-[11px] font-semibold transition-colors ${
                    active ? "bento-cta-dark" : "bento-control"
                  }`}
                >
                  {tier.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Daily token cap override
            </span>
            <input
              type="number"
              min={1000}
              step={1000}
              value={dailyCapInput}
              onChange={(e) => setDailyCapInput(e.target.value)}
              placeholder={`${snapshot.plan.dailyTokenLimit} (plan default)`}
              className="w-full h-9 px-3 rounded-xl bento-card-pure text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Monthly budget (₹ INR)
            </span>
            <input
              type="number"
              min={10}
              step={10}
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              placeholder={`₹${snapshot.plan.monthlyBudgetInr} (plan default)`}
              className="w-full h-9 px-3 rounded-xl bento-card-pure text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40 tabular-nums"
            />
          </label>
          <label className="space-y-1">
            <span className="flex items-center justify-between text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <span>Daily token alert</span>
              <span className="tabular-nums font-semibold text-sky-600 dark:text-sky-400">
                {thresholdInput}%
              </span>
            </span>
            <input
              type="range"
              min={25}
              max={100}
              step={5}
              value={thresholdInput}
              onChange={(e) => setThresholdInput(Number(e.target.value))}
              className="w-full h-9 accent-sky-500 cursor-pointer"
            />
          </label>
          <div className="flex flex-col justify-end">
            <label className="h-9 px-3 rounded-xl bento-card-pure flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                Soft limit guard
              </span>
              <input
                type="checkbox"
                checked={softLimitEnabled}
                onChange={(e) => setSoftLimitEnabled(e.target.checked)}
                className="w-4 h-4 accent-sky-500 rounded"
              />
            </label>
          </div>
        </div>

        {/* Dedicated Monthly Budget Alert Threshold Control */}
        <div className="p-3.5 rounded-[16px] bento-card-pure space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BellRing className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                Monthly budget alert threshold
              </span>
              <span className="text-xs font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {monthlyThresholdInput}%
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                ({formatInr((budgetAlert.budgetInr * monthlyThresholdInput) / 100)} of{" "}
                {formatInr(budgetAlert.budgetInr)})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPreviewBudgetAlert((v) => !v)}
              className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium"
            >
              {previewBudgetAlert ? "Hide preview" : "Preview alert"}
            </button>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <input
              type="range"
              min={25}
              max={100}
              step={5}
              value={monthlyThresholdInput}
              onChange={(e) => setMonthlyThresholdInput(Number(e.target.value))}
              aria-label="Monthly budget alert threshold percentage"
              className="flex-1 accent-amber-500 cursor-pointer"
            />
            <div className="flex flex-wrap items-center gap-1 shrink-0">
              {MONTHLY_THRESHOLD_PRESETS.map((pct) => {
                const active = monthlyThresholdInput === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => handleApplyMonthlyThresholdPreset(pct)}
                    className={`h-7 px-2.5 rounded-full text-[11px] font-semibold tabular-nums transition-colors ${
                      active
                        ? "bg-amber-500 text-white"
                        : "bg-slate-200/70 dark:bg-white/[0.08] text-slate-700 dark:text-slate-200 hover:bg-slate-300/70 dark:hover:bg-white/[0.14]"
                    }`}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Triggers an in-app warning banner across Samvaad Studio whenever estimated monthly Gemini token costs reach this percentage of your budget (defaults to 80%).
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Plan tiers, token caps, and ₹ INR costs are local tracking estimates. The server enforces a hard 60 req/min sliding window per client.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetOverrides}
              className="h-8 px-3.5 rounded-full bento-control text-xs font-medium"
            >
              Reset defaults
            </button>
            <button
              type="button"
              onClick={handleSaveSettings}
              className="h-8 px-4 rounded-full bento-cta-dark text-xs font-semibold flex items-center gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Save limits</span>
            </button>
          </div>
        </div>
      </div>

      {/* Recent Request Log */}
      <div className="p-5 rounded-[22px] bento-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2
              className="text-base font-semibold text-slate-900 dark:text-white"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Recent Request Log
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Showing {filteredLog.length} of {log.length} logged requests
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-8 px-3.5 rounded-full bento-control text-xs font-medium flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleClearLog}
              disabled={!log.length}
              className={`h-8 px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors disabled:opacity-40 ${
                confirmClear
                  ? "bg-rose-600 text-white hover:bg-rose-700"
                  : "bento-control text-rose-600 dark:text-rose-400"
              }`}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{confirmClear ? "Confirm clear" : "Reset log"}</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search endpoint, status, or detail..."
              className="w-full h-8.5 pl-8 pr-8 rounded-full bento-card-pure text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="w-6 h-6 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white absolute right-1.5 top-1/2 -translate-y-1/2"
                aria-label="Clear search"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          <select
            value={endpointFilter}
            onChange={(e) => setEndpointFilter(e.target.value as "all" | ApiEndpointId)}
            className="h-8.5 px-3 rounded-full bento-card-pure text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/40"
          >
            <option value="all">All endpoints</option>
            {ALL_ENDPOINTS.map((id) => (
              <option key={id} value={id}>
                {API_ENDPOINT_META[id].label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1 flex-wrap">
            {(
              [
                { id: "all", label: "All" },
                { id: "ok", label: "OK" },
                { id: "rate_limited", label: "429" },
                { id: "error", label: "Error" },
              ] as Array<{ id: StatusFilter; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`h-8 px-3 rounded-full text-[11px] font-semibold transition-colors ${
                  statusFilter === opt.id ? "bento-cta-dark" : "bento-control"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-[16px] bento-card-pure">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200/70 dark:border-white/[0.07] text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-3 whitespace-nowrap">Time</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Endpoint</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Tokens (in/out)</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Est. cost</th>
                <th className="py-2.5 px-3 whitespace-nowrap text-right">Latency</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredLog.slice(0, 60).map((entry) => {
                const meta = API_ENDPOINT_META[entry.endpoint];
                return (
                  <tr
                    key={entry.id}
                    className="border-b last:border-b-0 border-slate-100 dark:border-white/[0.05] hover:bg-sky-50/40 dark:hover:bg-white/[0.03]"
                  >
                    <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {formatLogTime(entry.timestamp)}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: meta.color }}
                        />
                        <span className="font-medium text-slate-900 dark:text-white whitespace-nowrap">
                          {meta.label}
                        </span>
                      </div>
                      {entry.detail && (
                        <div className="text-[10px] text-slate-400 truncate max-w-[260px] pl-4">
                          {entry.detail}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      {formatTokens(entry.inputTokens)} / {formatTokens(entry.outputTokens)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-medium text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                      {formatInr(entry.estimatedCostInr)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                      {entry.durationMs.toLocaleString("en-IN")} ms
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold ${
                          entry.status === "ok"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : entry.status === "rate_limited"
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        {entry.status === "ok"
                          ? "OK"
                          : entry.status === "rate_limited"
                          ? "429 Limited"
                          : entry.httpStatus
                          ? `Error ${entry.httpStatus}`
                          : "Error"}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {filteredLog.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 px-4 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    {log.length === 0
                      ? "No API requests recorded yet. Start a chat, voice task, or app build to track live tokens and costs."
                      : "No logged requests match your current search or filters."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
