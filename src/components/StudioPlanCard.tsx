import { useEffect, useState } from "react";
import { ArrowRight, Check, Sparkles } from "lucide-react";
import {
  loadSavedPlanSelection,
  PLAN_LIMITS,
  savePlanSelection,
  subscribeStudioPlan,
  type BillingCycle,
  type PlanId,
  type StudioPlanSelection,
} from "../lib/usageTracker";

interface StudioPlanCardProps {
  onOpenUsageLimits?: () => void;
}

const PLAN_LIST = [PLAN_LIMITS.starter, PLAN_LIMITS.plus, PLAN_LIMITS.pro];

export function StudioPlanCard({ onOpenUsageLimits }: StudioPlanCardProps = {}) {
  const [saved, setSaved] = useState<StudioPlanSelection>(() => loadSavedPlanSelection());
  const [cycle, setCycle] = useState<BillingCycle>(() => loadSavedPlanSelection().cycle);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    return subscribeStudioPlan(() => {
      const latest = loadSavedPlanSelection();
      setSaved(latest);
    });
  }, []);

  const selectPlan = (planId: PlanId) => {
    const next: StudioPlanSelection = { planId, cycle };
    savePlanSelection(next);
    setSaved(next);
    const label = PLAN_LIMITS[planId].name;
    setNotice(
      `Saved ${label} (${cycle === "weekly" ? "Weekly" : "Monthly"}) — daily token & RPM limits updated.`,
    );
    window.setTimeout(() => setNotice(null), 2800);
  };

  return (
    <div className="p-5 rounded-[22px] bento-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2"
            style={{ fontFamily: "var(--font-display)" }}
          >
            <Sparkles className="w-4 h-4 text-sky-500 shrink-0" />
            <span>Studio Plan</span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Compare weekly and monthly workspace tiers in ₹ INR (saved locally &amp; synced with Usage &amp; Limits).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center p-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/[0.08]"
            role="group"
            aria-label="Billing cycle"
          >
            {(["weekly", "monthly"] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setCycle(opt)}
                className={`h-7 px-3 rounded-full text-[11px] font-medium capitalize transition-colors ${
                  cycle === opt
                    ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
          {cycle === "monthly" && (
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
              Save up to 22%
            </span>
          )}
          {onOpenUsageLimits && (
            <button
              type="button"
              onClick={onOpenUsageLimits}
              className="h-7 px-3 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap"
            >
              <span>Usage &amp; Limits</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {PLAN_LIST.map((plan) => {
          const isCurrent = saved.planId === plan.id && saved.cycle === cycle;
          const price = cycle === "weekly" ? plan.weeklyPriceInr : plan.monthlyPriceInr;
          const suffix = price === 0 ? "forever" : cycle === "weekly" ? "/ week" : "/ month";

          return (
            <div
              key={plan.id}
              className={`rounded-[18px] p-4 flex flex-col justify-between gap-3.5 transition-colors border ${
                plan.highlight
                  ? "bg-sky-50/55 dark:bg-sky-500/[0.07] border-sky-300/70 dark:border-sky-400/35"
                  : "bento-card-pure border-slate-200/70 dark:border-white/[0.08]"
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {plan.name}
                  </span>
                  {plan.highlight && (
                    <span className="text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                      Popular
                    </span>
                  )}
                </div>

                <div className="flex items-baseline gap-1">
                  <span
                    className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {price === 0 ? "Free" : `₹${price.toLocaleString("en-IN")}`}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">{suffix}</span>
                </div>

                <div className="text-[10px] font-medium text-sky-700 dark:text-sky-300 tabular-nums">
                  {(plan.dailyTokenLimit / 1000).toLocaleString("en-IN")}k tokens/day · {plan.rpmLimit} RPM
                </div>

                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {plan.tagline}
                </p>

                <ul className="space-y-1.5 pt-1">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-1.5 text-[11px] text-slate-700 dark:text-slate-200"
                    >
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => selectPlan(plan.id)}
                className={`w-full h-8.5 rounded-full text-xs font-semibold transition-colors ${
                  isCurrent
                    ? "bg-emerald-600 text-white"
                    : plan.highlight
                    ? "bento-cta-sky"
                    : "bento-control"
                }`}
              >
                {isCurrent ? "Current plan" : `Choose ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {notice && (
        <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}
    </div>
  );
}
