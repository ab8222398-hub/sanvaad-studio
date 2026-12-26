import { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Languages } from "lucide-react";
import { INDIAN_LANGUAGES } from "../data/languages";
import { isExecutionEvent, type AppAnalyticsEvent } from "../lib/analytics";
import type { BilingualSession, Conversation } from "../types";

interface OverviewAnalyticsCardProps {
  conversations: Conversation[];
  bilingualSessions: BilingualSession[];
  analytics: AppAnalyticsEvent[];
}

type RangeMode = "7d" | "30d";

const LANG_COLORS = [
  "#0ea5e9", // sky
  "#22c55e", // emerald
  "#8b5cf6", // violet
  "#f59e0b", // amber
  "#f43f5e", // rose
  "#64748b", // slate (Other)
];

function resolveLangName(code: string): string {
  const normalized = (code || "auto").toLowerCase();
  if (normalized === "auto") return "Auto-detect";
  const found = INDIAN_LANGUAGES.find((l) => l.code === normalized);
  return found ? `${found.label} (${found.nativeLabel})` : normalized.toUpperCase();
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

export function OverviewAnalyticsCard({
  conversations,
  bilingualSessions,
  analytics,
}: OverviewAnalyticsCardProps) {
  const [range, setRange] = useState<RangeMode>("7d");
  const dayCount = range === "7d" ? 7 : 30;

  const { dailyData, totalPromptsInRange, totalRunsInRange, peakDay } = useMemo(() => {
    const now = new Date();
    const startCutoff = new Date(now);
    startCutoff.setHours(0, 0, 0, 0);
    startCutoff.setDate(startCutoff.getDate() - (dayCount - 1));

    const buckets: Array<{
      key: string;
      label: string;
      fullDate: string;
      prompts: number;
      runs: number;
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
        prompts: 0,
        runs: 0,
      });
    }

    const byKey = new Map(buckets.map((b) => [b.key, b]));

    for (const conv of conversations) {
      for (const msg of conv.messages) {
        if (msg.role !== "user") continue;
        const b = byKey.get(dayKey(msg.createdAt));
        if (b) b.prompts += 1;
      }
    }

    for (const session of bilingualSessions) {
      for (const turn of session.turns) {
        const b = byKey.get(dayKey(turn.createdAt));
        if (b) b.prompts += 1;
      }
    }

    for (const ev of analytics) {
      if (!isExecutionEvent(ev.type)) continue;
      const b = byKey.get(dayKey(ev.timestamp));
      if (b) b.runs += 1;
    }

    let totalPrompts = 0;
    let totalRuns = 0;
    let best = buckets[0];
    for (const b of buckets) {
      totalPrompts += b.prompts;
      totalRuns += b.runs;
      if (b.prompts >= best.prompts) best = b;
    }

    return {
      dailyData: buckets,
      totalPromptsInRange: totalPrompts,
      totalRunsInRange: totalRuns,
      peakDay: best && best.prompts > 0 ? best : null,
    };
  }, [conversations, bilingualSessions, analytics, dayCount, range]);

  const { langData, totalLangCount } = useMemo(() => {
    const cutoff = new Date();
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - (dayCount - 1));
    const cutoffMs = cutoff.getTime();

    const counts = new Map<string, number>();

    for (const conv of conversations) {
      if (conv.updatedAt < cutoffMs) continue;
      const code = (conv.language || "auto").toLowerCase();
      counts.set(code, (counts.get(code) || 0) + 1);
    }

    for (const session of bilingualSessions) {
      if (session.updatedAt < cutoffMs) continue;
      const codeA = (session.langA || "auto").toLowerCase();
      const codeB = (session.langB || "auto").toLowerCase();
      counts.set(codeA, (counts.get(codeA) || 0) + 1);
      counts.set(codeB, (counts.get(codeB) || 0) + 1);
    }

    const sorted = Array.from(counts.entries())
      .map(([code, value]) => ({
        code,
        name: resolveLangName(code),
        value,
      }))
      .sort((a, b) => b.value - a.value);

    const topFive = sorted.slice(0, 5);
    const rest = sorted.slice(5);
    const restTotal = rest.reduce((sum, item) => sum + item.value, 0);
    const combined =
      restTotal > 0
        ? [...topFive, { code: "other", name: "Other", value: restTotal }]
        : topFive;

    const total = combined.reduce((sum, item) => sum + item.value, 0);
    return {
      langData: combined.map((item, idx) => ({
        ...item,
        color: LANG_COLORS[idx % LANG_COLORS.length],
        pct: total > 0 ? Math.round((item.value / total) * 100) : 0,
      })),
      totalLangCount: total,
    };
  }, [conversations, bilingualSessions, dayCount]);

  return (
    <div className="p-5 rounded-[22px] bento-card space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2"
            style={{ fontFamily: "var(--font-display)" }}
          >
            <BarChart3 className="w-4 h-4 text-sky-500 shrink-0" />
            <span>Studio Analytics</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {totalPromptsInRange} prompts · {totalRunsInRange} builder runs
            {peakDay ? ` · Peak ${peakDay.label} (${peakDay.prompts})` : ""}
          </p>
        </div>

        <div
          className="inline-flex items-center p-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/[0.08]"
          role="group"
          aria-label="Analytics date range"
        >
          {(
            [
              { id: "7d" as const, label: "Weekly" },
              { id: "30d" as const, label: "Monthly" },
            ]
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`h-7 px-3 rounded-full text-[11px] font-medium transition-colors ${
                range === opt.id
                  ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-white shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
        {/* Daily Prompt Counts AreaChart */}
        <div className="xl:col-span-7 space-y-2 min-w-0">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Daily prompt activity ({range === "7d" ? "Last 7 days" : "Last 30 days"})
            </span>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-sky-500" />
                Prompts
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-violet-500" />
                Runs
              </span>
            </div>
          </div>

          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailyData} margin={{ top: 8, right: 8, left: -24, bottom: 0 }}>
                <defs>
                  <linearGradient id="samvaadPromptFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="samvaadRunFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 4"
                  vertical={false}
                  stroke="rgba(148, 163, 184, 0.22)"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 10, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                  interval={range === "30d" ? 4 : 0}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 10, fill: "#94a3b8" }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: "1px solid rgba(148, 163, 184, 0.25)",
                    backgroundColor: "rgba(15, 23, 42, 0.94)",
                    color: "#f8fafc",
                    fontSize: 11,
                    padding: "8px 10px",
                  }}
                  labelStyle={{ color: "#93c5fd", fontWeight: 600, marginBottom: 4 }}
                  labelFormatter={(_, payload) =>
                    (payload?.[0]?.payload as { fullDate?: string } | undefined)?.fullDate || ""
                  }
                />
                <Area
                  type="monotone"
                  dataKey="prompts"
                  name="Prompts"
                  stroke="#0ea5e9"
                  strokeWidth={2.4}
                  fill="url(#samvaadPromptFill)"
                  activeDot={{ r: 4, fill: "#0ea5e9", stroke: "#ffffff", strokeWidth: 2 }}
                />
                <Area
                  type="monotone"
                  dataKey="runs"
                  name="Builder runs"
                  stroke="#8b5cf6"
                  strokeWidth={1.8}
                  fill="url(#samvaadRunFill)"
                  activeDot={{ r: 3.5, fill: "#8b5cf6", stroke: "#ffffff", strokeWidth: 1.5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Language Distribution Donut */}
        <div className="xl:col-span-5 space-y-2 min-w-0 xl:pl-4 xl:border-l border-slate-200/70 dark:border-white/[0.07]">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200">
            <Languages className="w-3.5 h-3.5 text-sky-500 shrink-0" />
            <span>Language distribution</span>
          </div>

          {langData.length === 0 ? (
            <div className="h-48 rounded-[16px] bento-card-pure flex items-center justify-center px-4 text-center text-xs text-slate-400">
              Start a conversation in Playground or Bilingual mode to chart language usage here.
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-3">
              <div className="relative w-36 h-36 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={langData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={38}
                      outerRadius={58}
                      paddingAngle={2.5}
                      stroke="none"
                    >
                      {langData.map((entry) => (
                        <Cell key={entry.code} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        border: "1px solid rgba(148, 163, 184, 0.25)",
                        backgroundColor: "rgba(15, 23, 42, 0.94)",
                        color: "#f8fafc",
                        fontSize: 11,
                        padding: "6px 10px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-none">
                    {totalLangCount}
                  </span>
                  <span className="text-[10px] text-slate-400 mt-0.5">
                    {totalLangCount === 1 ? "session" : "sessions"}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-w-0 w-full space-y-1.5">
                {langData.map((item) => (
                  <div
                    key={item.code}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0 text-slate-700 dark:text-slate-200">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0 font-medium">
                      {item.value} ({item.pct}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
