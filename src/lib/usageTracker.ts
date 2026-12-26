export type BillingCycle = "weekly" | "monthly";
export type PlanId = "starter" | "plus" | "pro";

export interface StudioPlanSelection {
  planId: PlanId;
  cycle: BillingCycle;
}

export interface StudioPlanLimits {
  id: PlanId;
  name: string;
  tagline: string;
  weeklyPriceInr: number;
  monthlyPriceInr: number;
  dailyTokenLimit: number;
  dailyRequestLimit: number;
  rpmLimit: number;
  monthlyBudgetInr: number;
  highlight?: boolean;
  features: string[];
}

export const PLAN_STORAGE_KEY = "samvaad:studio-plan:v1";
const USAGE_LOG_KEY = "samvaad:api-usage-log:v1";
const USAGE_SETTINGS_KEY = "samvaad:api-usage-settings:v1";
const MAX_LOG_ENTRIES = 600;

export const USD_TO_INR_ESTIMATE = 84;

export const PLAN_LIMITS: Record<PlanId, StudioPlanLimits> = {
  starter: {
    id: "starter",
    name: "Starter",
    tagline: "Everyday multilingual chat & offline notes",
    weeklyPriceInr: 0,
    monthlyPriceInr: 0,
    dailyTokenLimit: 50_000,
    dailyRequestLimit: 60,
    rpmLimit: 10,
    monthlyBudgetInr: 150,
    features: [
      "10+ Indian languages & Hinglish",
      "Local offline sync queue & PWA install",
      "App & Website live preview",
    ],
  },
  plus: {
    id: "plus",
    name: "Plus",
    tagline: "For creators & bilingual teams",
    weeklyPriceInr: 149,
    monthlyPriceInr: 499,
    dailyTokenLimit: 250_000,
    dailyRequestLimit: 300,
    rpmLimit: 30,
    monthlyBudgetInr: 500,
    highlight: true,
    features: [
      "Unlimited side-by-side bilingual chats",
      "Cloud sync with conflict resolution",
      "Voice Studio CSV/MD exports & PDF print",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro Studio",
    tagline: "Ship apps faster across India",
    weeklyPriceInr: 349,
    monthlyPriceInr: 1199,
    dailyTokenLimit: 1_000_000,
    dailyRequestLimit: 1200,
    rpmLimit: 60,
    monthlyBudgetInr: 1200,
    features: [
      "Batch & multi-turn QA test suites",
      "Multi-script export packs & live URLs",
      "Priority workspace automation & backups",
    ],
  },
};

export type ApiEndpointId =
  | "chat"
  | "title"
  | "translate"
  | "export_transcript"
  | "transcribe"
  | "tts"
  | "workspace_draft"
  | "build_app";

export interface ApiEndpointMeta {
  label: string;
  color: string;
  /** Estimated USD per 1M input tokens */
  inputUsdPer1M: number;
  /** Estimated USD per 1M output tokens */
  outputUsdPer1M: number;
}

export const API_ENDPOINT_META: Record<ApiEndpointId, ApiEndpointMeta> = {
  chat: {
    label: "Playground Chat",
    color: "#0ea5e9",
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 1.2,
  },
  build_app: {
    label: "App Builder",
    color: "#8b5cf6",
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
  },
  translate: {
    label: "Quick Translate",
    color: "#22c55e",
    inputUsdPer1M: 0.1,
    outputUsdPer1M: 0.4,
  },
  export_transcript: {
    label: "Multi-Script Export",
    color: "#14b8a6",
    inputUsdPer1M: 0.15,
    outputUsdPer1M: 0.6,
  },
  tts: {
    label: "Voice TTS",
    color: "#f59e0b",
    inputUsdPer1M: 0.5,
    outputUsdPer1M: 10.0,
  },
  transcribe: {
    label: "Voice STT",
    color: "#f97316",
    inputUsdPer1M: 0.7,
    outputUsdPer1M: 1.2,
  },
  workspace_draft: {
    label: "Workspace Draft",
    color: "#6366f1",
    inputUsdPer1M: 0.15,
    outputUsdPer1M: 0.6,
  },
  title: {
    label: "Chat Titles",
    color: "#64748b",
    inputUsdPer1M: 0.1,
    outputUsdPer1M: 0.4,
  },
};

export interface ApiUsageEntry {
  id: string;
  endpoint: ApiEndpointId;
  timestamp: number;
  inputTokens: number;
  outputTokens: number;
  estimatedCostInr: number;
  durationMs: number;
  status: "ok" | "rate_limited" | "error";
  httpStatus?: number;
  detail?: string;
}

export interface UsageBudgetSettings {
  customDailyTokenCap?: number;
  customMonthlyBudgetInr?: number;
  alertThresholdPct: number;
  monthlyBudgetAlertThresholdPct: number;
  monthlyAlertDismissedKey?: string;
  enforceSoftLimit: boolean;
}

const DEFAULT_SETTINGS: UsageBudgetSettings = {
  alertThresholdPct: 80,
  monthlyBudgetAlertThresholdPct: 80,
  enforceSoftLimit: false,
};

type Listener = () => void;
const usageListeners = new Set<Listener>();
const planListeners = new Set<Listener>();

function notifyUsageListeners() {
  for (const fn of usageListeners) fn();
}

function notifyPlanListeners() {
  for (const fn of planListeners) fn();
}

export function subscribeUsageUpdates(fn: Listener): () => void {
  usageListeners.add(fn);
  return () => usageListeners.delete(fn);
}

export function subscribeStudioPlan(fn: Listener): () => void {
  planListeners.add(fn);
  return () => planListeners.delete(fn);
}

export function loadSavedPlanSelection(): StudioPlanSelection {
  try {
    const raw = localStorage.getItem(PLAN_STORAGE_KEY);
    if (!raw) return { planId: "starter", cycle: "monthly" };
    const parsed = JSON.parse(raw) as Partial<StudioPlanSelection>;
    const validPlan: PlanId =
      parsed.planId === "plus" || parsed.planId === "pro" || parsed.planId === "starter"
        ? parsed.planId
        : "starter";
    const validCycle: BillingCycle = parsed.cycle === "weekly" ? "weekly" : "monthly";
    return { planId: validPlan, cycle: validCycle };
  } catch {
    return { planId: "starter", cycle: "monthly" };
  }
}

export function savePlanSelection(selection: StudioPlanSelection): void {
  try {
    localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(selection));
  } catch {
    // Ignore quota errors
  }
  notifyPlanListeners();
}

export function estimateTokensFromText(text: string): number {
  const clean = text || "";
  if (!clean) return 0;
  // Slightly conservative factor for multilingual Indic UTF-16 scripts + English
  return Math.max(1, Math.ceil(clean.length / 3.6));
}

export function estimateCostInr(
  endpoint: ApiEndpointId,
  inputTokens: number,
  outputTokens: number,
): number {
  const meta = API_ENDPOINT_META[endpoint];
  const usd =
    (Math.max(0, inputTokens) / 1_000_000) * meta.inputUsdPer1M +
    (Math.max(0, outputTokens) / 1_000_000) * meta.outputUsdPer1M;
  return Number((usd * USD_TO_INR_ESTIMATE).toFixed(5));
}

export function formatInr(amount: number): string {
  if (amount <= 0) return "₹0.00";
  if (amount < 0.01) return `<₹0.01`;
  if (amount < 10) return `₹${amount.toFixed(2)}`;
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(2)}M`;
  if (count >= 10_000) return `${(count / 1_000).toFixed(1)}k`;
  return count.toLocaleString("en-IN");
}

export function loadUsageLog(): ApiUsageEntry[] {
  try {
    const raw = localStorage.getItem(USAGE_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ApiUsageEntry[]) : [];
  } catch {
    return [];
  }
}

export function clearUsageLog(): void {
  try {
    localStorage.removeItem(USAGE_LOG_KEY);
  } catch {
    // Ignore storage errors
  }
  notifyUsageListeners();
}

export function loadUsageSettings(): UsageBudgetSettings {
  try {
    const raw = localStorage.getItem(USAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<UsageBudgetSettings>;
    const alertThresholdPct =
      typeof parsed.alertThresholdPct === "number" &&
      parsed.alertThresholdPct >= 25 &&
      parsed.alertThresholdPct <= 100
        ? Math.round(parsed.alertThresholdPct)
        : DEFAULT_SETTINGS.alertThresholdPct;
    const monthlyBudgetAlertThresholdPct =
      typeof parsed.monthlyBudgetAlertThresholdPct === "number" &&
      parsed.monthlyBudgetAlertThresholdPct >= 25 &&
      parsed.monthlyBudgetAlertThresholdPct <= 100
        ? Math.round(parsed.monthlyBudgetAlertThresholdPct)
        : alertThresholdPct;
    return {
      customDailyTokenCap:
        typeof parsed.customDailyTokenCap === "number" && parsed.customDailyTokenCap > 0
          ? Math.round(parsed.customDailyTokenCap)
          : undefined,
      customMonthlyBudgetInr:
        typeof parsed.customMonthlyBudgetInr === "number" && parsed.customMonthlyBudgetInr > 0
          ? Number(parsed.customMonthlyBudgetInr)
          : undefined,
      alertThresholdPct,
      monthlyBudgetAlertThresholdPct,
      monthlyAlertDismissedKey:
        typeof parsed.monthlyAlertDismissedKey === "string"
          ? parsed.monthlyAlertDismissedKey
          : undefined,
      enforceSoftLimit: Boolean(parsed.enforceSoftLimit),
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveUsageSettings(settings: UsageBudgetSettings): void {
  try {
    localStorage.setItem(USAGE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors
  }
  notifyUsageListeners();
}

export function dismissMonthlyBudgetAlert(alertKey: string): void {
  const current = loadUsageSettings();
  saveUsageSettings({ ...current, monthlyAlertDismissedKey: alertKey });
}

export function clearMonthlyBudgetAlertDismissal(): void {
  const current = loadUsageSettings();
  if (!current.monthlyAlertDismissedKey) return;
  saveUsageSettings({ ...current, monthlyAlertDismissedKey: undefined });
}

export function recordApiUsage(input: {
  endpoint: ApiEndpointId;
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
  status: ApiUsageEntry["status"];
  httpStatus?: number;
  detail?: string;
}): ApiUsageEntry {
  const safeIn = Math.max(0, Math.round(input.inputTokens));
  const safeOut = Math.max(0, Math.round(input.outputTokens));
  const entry: ApiUsageEntry = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    endpoint: input.endpoint,
    timestamp: Date.now(),
    inputTokens: safeIn,
    outputTokens: safeOut,
    estimatedCostInr: input.status === "ok" ? estimateCostInr(input.endpoint, safeIn, safeOut) : 0,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    status: input.status,
    httpStatus: input.httpStatus,
    detail: input.detail?.slice(0, 120),
  };

  const prev = loadUsageLog();
  const next = [entry, ...prev].slice(0, MAX_LOG_ENTRIES);
  try {
    localStorage.setItem(USAGE_LOG_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  notifyUsageListeners();
  return entry;
}

export interface UsageSnapshot {
  plan: StudioPlanLimits;
  cycle: BillingCycle;
  settings: UsageBudgetSettings;
  dailyTokenCap: number;
  dailyRequestLimit: number;
  rpmLimit: number;
  monthlyBudgetInr: number;
  todayTokens: number;
  todayInputTokens: number;
  todayOutputTokens: number;
  todayRequests: number;
  todayCostInr: number;
  todayRateLimited: number;
  monthTokens: number;
  monthCostInr: number;
  rpmUsed: number;
  tokenPct: number;
  requestPct: number;
  budgetPct: number;
}

export function computeUsageSnapshot(log: ApiUsageEntry[] = loadUsageLog()): UsageSnapshot {
  const sel = loadSavedPlanSelection();
  const plan = PLAN_LIMITS[sel.planId];
  const settings = loadUsageSettings();

  const now = new Date();
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const startOfDayMs = startOfDay.getTime();

  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const oneMinAgoMs = Date.now() - 60_000;

  let todayInputTokens = 0;
  let todayOutputTokens = 0;
  let todayRequests = 0;
  let todayCostInr = 0;
  let todayRateLimited = 0;
  let monthTokens = 0;
  let monthCostInr = 0;
  let rpmUsed = 0;

  for (const item of log) {
    if (item.timestamp >= oneMinAgoMs) {
      rpmUsed += 1;
    }
    if (item.timestamp >= startOfDayMs) {
      todayRequests += 1;
      todayInputTokens += item.inputTokens;
      todayOutputTokens += item.outputTokens;
      todayCostInr += item.estimatedCostInr;
      if (item.status === "rate_limited") todayRateLimited += 1;
    }
    if (item.timestamp >= startOfMonth) {
      monthTokens += item.inputTokens + item.outputTokens;
      monthCostInr += item.estimatedCostInr;
    }
  }

  const todayTokens = todayInputTokens + todayOutputTokens;
  const dailyTokenCap = settings.customDailyTokenCap || plan.dailyTokenLimit;
  const monthlyBudgetInr = settings.customMonthlyBudgetInr || plan.monthlyBudgetInr;

  return {
    plan,
    cycle: sel.cycle,
    settings,
    dailyTokenCap,
    dailyRequestLimit: plan.dailyRequestLimit,
    rpmLimit: plan.rpmLimit,
    monthlyBudgetInr,
    todayTokens,
    todayInputTokens,
    todayOutputTokens,
    todayRequests,
    todayCostInr,
    todayRateLimited,
    monthTokens,
    monthCostInr,
    rpmUsed,
    tokenPct: Math.min(100, Math.round((todayTokens / Math.max(1, dailyTokenCap)) * 100)),
    requestPct: Math.min(100, Math.round((todayRequests / Math.max(1, plan.dailyRequestLimit)) * 100)),
    budgetPct: Math.min(100, Math.round((monthCostInr / Math.max(1, monthlyBudgetInr)) * 100)),
  };
}

export interface MonthlyBudgetAlertState {
  level: "ok" | "warning" | "critical";
  thresholdPct: number;
  budgetInr: number;
  spentInr: number;
  remainingInr: number;
  spentPct: number;
  barPct: number;
  projectedMonthInr: number;
  alertKey: string;
  dismissed: boolean;
}

export function evaluateMonthlyBudgetAlert(snapshot: UsageSnapshot): MonthlyBudgetAlertState {
  const now = new Date();
  const thresholdPct = snapshot.settings.monthlyBudgetAlertThresholdPct ?? 80;
  const budgetInr = Math.max(1, snapshot.monthlyBudgetInr);
  const spentInr = Math.max(0, snapshot.monthCostInr);
  const rawPct = (spentInr / budgetInr) * 100;
  const spentPct = Math.round(rawPct);
  const barPct = Math.min(100, rawPct);
  const remainingInr = Math.max(0, budgetInr - spentInr);

  const dayOfMonth = Math.max(1, now.getDate());
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const projectedMonthInr = (spentInr / dayOfMonth) * daysInMonth;

  const level: MonthlyBudgetAlertState["level"] =
    rawPct >= 100 || spentPct >= 100
      ? "critical"
      : rawPct >= thresholdPct || spentPct >= thresholdPct
      ? "warning"
      : "ok";

  const alertKey = `${now.getFullYear()}-${now.getMonth()}:${level}:${thresholdPct}:${Math.round(
    budgetInr * 100,
  )}`;
  const dismissed =
    level !== "ok" && snapshot.settings.monthlyAlertDismissedKey === alertKey;

  return {
    level,
    thresholdPct,
    budgetInr,
    spentInr,
    remainingInr,
    spentPct,
    barPct,
    projectedMonthInr,
    alertKey,
    dismissed,
  };
}

export type ProjectionPaceMode = "7d_avg" | "active_days";

export interface CostProjectionPoint {
  day: number;
  label: string;
  fullDate: string;
  actualCost: number | null;
  projectedCost: number | null;
  budgetLimit: number;
  alertThreshold: number;
}

export interface MonthlyCostProjection {
  monthLabel: string;
  currentDay: number;
  daysInMonth: number;
  remainingDays: number;
  paceMode: ProjectionPaceMode;
  activeDaysInLast7: number;
  last7DaysCostInr: number;
  last7DaysTokens: number;
  dailyBurnRateInr: number;
  dailyTokenBurn: number;
  monthToDateCostInr: number;
  projectedMonthEndInr: number;
  monthlyBudgetInr: number;
  alertThresholdPct: number;
  alertThresholdInr: number;
  projectedBudgetDeltaInr: number;
  projectedAlertDay: number | null;
  projectedCapDay: number | null;
  status: "safe" | "warning" | "over";
  hasData: boolean;
  series: CostProjectionPoint[];
}

export function buildMonthlyCostProjection(
  log: ApiUsageEntry[],
  snapshot: UsageSnapshot,
  paceMode: ProjectionPaceMode = "7d_avg",
): MonthlyCostProjection {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const currentDay = now.getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const remainingDays = Math.max(0, daysInMonth - currentDay);
  const monthLabel = now.toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  // Daily buckets for the current month (1..daysInMonth)
  const monthDailyCost = new Map<number, number>();
  for (let d = 1; d <= currentDay; d++) {
    monthDailyCost.set(d, 0);
  }

  // Last 7 calendar days window (including today)
  const sevenDayStart = new Date(year, month, currentDay - 6);
  sevenDayStart.setHours(0, 0, 0, 0);
  const sevenDayStartMs = sevenDayStart.getTime();
  const todayEnd = new Date(year, month, currentDay, 23, 59, 59, 999).getTime();

  const activeDayKeys = new Set<string>();
  let last7DaysCostInr = 0;
  let last7DaysTokens = 0;

  for (const entry of log) {
    const dt = new Date(entry.timestamp);
    if (dt.getFullYear() === year && dt.getMonth() === month) {
      const day = dt.getDate();
      if (day <= currentDay) {
        monthDailyCost.set(day, (monthDailyCost.get(day) || 0) + entry.estimatedCostInr);
      }
    }
    if (entry.timestamp >= sevenDayStartMs && entry.timestamp <= todayEnd) {
      last7DaysCostInr += entry.estimatedCostInr;
      last7DaysTokens += entry.inputTokens + entry.outputTokens;
      activeDayKeys.add(`${dt.getFullYear()}-${dt.getMonth()}-${dt.getDate()}`);
    }
  }

  const activeDaysInLast7 = activeDayKeys.size;
  const divisor = paceMode === "active_days" && activeDaysInLast7 > 0 ? activeDaysInLast7 : 7;
  const dailyBurnRateInr = last7DaysCostInr / divisor;
  const dailyTokenBurn = Math.round(last7DaysTokens / divisor);

  const monthlyBudgetInr = Math.max(1, snapshot.monthlyBudgetInr);
  const alertThresholdPct = snapshot.settings.monthlyBudgetAlertThresholdPct ?? 80;
  const alertThresholdInr = (monthlyBudgetInr * alertThresholdPct) / 100;

  const series: CostProjectionPoint[] = [];
  let cumulativeActual = 0;
  let projectedAlertDay: number | null = null;
  let projectedCapDay: number | null = null;

  for (let day = 1; day <= daysInMonth; day++) {
    const dateObj = new Date(year, month, day);
    const label = `${day} ${dateObj.toLocaleDateString("en-IN", { month: "short" })}`;
    const fullDate = dateObj.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });

    if (day < currentDay) {
      cumulativeActual += monthDailyCost.get(day) || 0;
      const rounded = Number(cumulativeActual.toFixed(4));
      if (projectedAlertDay === null && rounded >= alertThresholdInr) {
        projectedAlertDay = day;
      }
      if (projectedCapDay === null && rounded >= monthlyBudgetInr) {
        projectedCapDay = day;
      }
      series.push({
        day,
        label,
        fullDate,
        actualCost: rounded,
        projectedCost: null,
        budgetLimit: monthlyBudgetInr,
        alertThreshold: Number(alertThresholdInr.toFixed(2)),
      });
    } else if (day === currentDay) {
      cumulativeActual += monthDailyCost.get(day) || 0;
      const rounded = Number(cumulativeActual.toFixed(4));
      if (projectedAlertDay === null && rounded >= alertThresholdInr) {
        projectedAlertDay = day;
      }
      if (projectedCapDay === null && rounded >= monthlyBudgetInr) {
        projectedCapDay = day;
      }
      // Anchor projected line on today's actual point so the two lines connect seamlessly
      series.push({
        day,
        label,
        fullDate,
        actualCost: rounded,
        projectedCost: rounded,
        budgetLimit: monthlyBudgetInr,
        alertThreshold: Number(alertThresholdInr.toFixed(2)),
      });
    } else {
      const daysAhead = day - currentDay;
      const projectedVal = Number((cumulativeActual + dailyBurnRateInr * daysAhead).toFixed(4));
      if (projectedAlertDay === null && projectedVal >= alertThresholdInr) {
        projectedAlertDay = day;
      }
      if (projectedCapDay === null && projectedVal >= monthlyBudgetInr) {
        projectedCapDay = day;
      }
      series.push({
        day,
        label,
        fullDate,
        actualCost: null,
        projectedCost: projectedVal,
        budgetLimit: monthlyBudgetInr,
        alertThreshold: Number(alertThresholdInr.toFixed(2)),
      });
    }
  }

  const monthToDateCostInr = cumulativeActual;
  const projectedMonthEndInr = monthToDateCostInr + dailyBurnRateInr * remainingDays;
  const projectedBudgetDeltaInr = projectedMonthEndInr - monthlyBudgetInr;
  const status: MonthlyCostProjection["status"] =
    projectedMonthEndInr > monthlyBudgetInr
      ? "over"
      : projectedMonthEndInr >= alertThresholdInr
      ? "warning"
      : "safe";

  return {
    monthLabel,
    currentDay,
    daysInMonth,
    remainingDays,
    paceMode,
    activeDaysInLast7,
    last7DaysCostInr,
    last7DaysTokens,
    dailyBurnRateInr,
    dailyTokenBurn,
    monthToDateCostInr,
    projectedMonthEndInr,
    monthlyBudgetInr,
    alertThresholdPct,
    alertThresholdInr,
    projectedBudgetDeltaInr,
    projectedAlertDay,
    projectedCapDay,
    status,
    hasData: last7DaysCostInr > 0 || monthToDateCostInr > 0,
    series,
  };
}

export function exportUsageCsv(entries: ApiUsageEntry[]): string {
  const csvEscape = (raw: string) => {
    const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const header = [
    "Timestamp",
    "Endpoint",
    "Status",
    "HTTP Status",
    "Input Tokens",
    "Output Tokens",
    "Total Tokens",
    "Est. Cost (INR)",
    "Latency (ms)",
    "Detail",
  ].join(",");
  const rows = entries.map((e) =>
    [
      csvEscape(new Date(e.timestamp).toISOString()),
      csvEscape(API_ENDPOINT_META[e.endpoint].label),
      csvEscape(e.status),
      csvEscape(e.httpStatus ? String(e.httpStatus) : ""),
      String(e.inputTokens),
      String(e.outputTokens),
      String(e.inputTokens + e.outputTokens),
      e.estimatedCostInr.toFixed(5),
      String(e.durationMs),
      csvEscape(e.detail || ""),
    ].join(","),
  );
  return [header, ...rows].join("\n");
}
