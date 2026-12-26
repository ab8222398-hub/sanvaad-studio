import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Search,
  Accessibility,
  XCircle,
} from "lucide-react";
import { auditGeneratedHtml, type AuditCategory } from "../lib/appAudit";

interface PreLaunchAuditPanelProps {
  html: string;
  building: boolean;
  onApplyFixes: (prompt: string) => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

const CATEGORY_META: Record<
  AuditCategory,
  { label: string; icon: typeof Smartphone }
> = {
  mobile: { label: "Mobile", icon: Smartphone },
  seo: { label: "SEO", icon: Search },
  accessibility: { label: "Accessibility", icon: Accessibility },
  safety: { label: "Safety", icon: ShieldCheck },
};

export function PreLaunchAuditPanel({
  html,
  building,
  onApplyFixes,
  onNotify,
}: PreLaunchAuditPanelProps) {
  const [filter, setFilter] = useState<"all" | AuditCategory>("all");
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const report = useMemo(() => auditGeneratedHtml(html), [html]);

  const visibleChecks =
    filter === "all"
      ? report.checks
      : report.checks.filter((c) => c.category === filter);

  const scoreTone =
    report.score >= 85
      ? "text-emerald-600 dark:text-emerald-400"
      : report.score >= 65
      ? "text-amber-600 dark:text-amber-400"
      : "text-rose-600 dark:text-rose-400";

  const barTone =
    report.score >= 85
      ? "bg-emerald-500"
      : report.score >= 65
      ? "bg-amber-500"
      : "bg-rose-500";

  const handleCopyPrompt = async () => {
    if (!report.fixPrompt) return;
    try {
      await navigator.clipboard.writeText(report.fixPrompt);
      setCopiedPrompt(true);
      window.setTimeout(() => setCopiedPrompt(false), 1800);
      onNotify("Copied fix prompt");
    } catch {
      onNotify("Clipboard unavailable", "error");
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-white dark:bg-[#141e2f]">
      {/* Summary header */}
      <div className="p-4 sm:p-5 border-b border-slate-900/[0.06] dark:border-white/[0.08] space-y-4 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-16 h-16 rounded-2xl bento-obsidian flex flex-col items-center justify-center shrink-0">
              <span
                className="text-2xl font-bold text-white tabular-nums leading-none"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {report.score}
              </span>
              <span className="text-[9px] font-medium text-slate-400 uppercase tracking-wider mt-1">
                / 100
              </span>
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Pre-launch Quality Audit
                </h2>
                <span className={`text-xs font-semibold tabular-nums ${scoreTone}`}>
                  {report.score >= 85
                    ? "Launch ready"
                    : report.score >= 65
                    ? "Good — minor polish"
                    : "Needs attention"}
                </span>
              </div>
              <div className="h-2 w-48 sm:w-64 max-w-full rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${barTone}`}
                  style={{ width: `${Math.max(4, report.score)}%` }}
                />
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  {report.passed} passed
                </span>
                <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-3 h-3" />
                  {report.warnings} warnings
                </span>
                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                  <XCircle className="w-3 h-3" />
                  {report.failed} failed
                </span>
              </div>
            </div>
          </div>

          {report.fixPrompt ? (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopyPrompt()}
                className="h-8.5 px-3.5 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
              >
                {copiedPrompt ? (
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>Copy fixes</span>
              </button>
              <button
                type="button"
                disabled={building}
                onClick={() => onApplyFixes(report.fixPrompt)}
                className="h-8.5 px-4 rounded-full bento-cta-sky text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Send fixes to builder</span>
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>All checks passed</span>
            </div>
          )}
        </div>

        {/* Category filter tabs */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`h-7 px-3 rounded-full text-[11px] font-medium transition-colors ${
              filter === "all" ? "bento-cta-dark" : "bento-control"
            }`}
          >
            All ({report.checks.length})
          </button>
          {(Object.keys(CATEGORY_META) as AuditCategory[]).map((cat) => {
            const Icon = CATEGORY_META[cat].icon;
            const catChecks = report.checks.filter((c) => c.category === cat);
            const catIssues = catChecks.filter((c) => c.status !== "pass").length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setFilter(cat)}
                className={`h-7 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                  filter === cat ? "bento-cta-dark" : "bento-control"
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{CATEGORY_META[cat].label}</span>
                {catIssues > 0 && (
                  <span
                    className={`tabular-nums text-[10px] font-semibold ${
                      filter === cat ? "text-amber-300" : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    {catIssues}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Checks list */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-2.5">
        {visibleChecks.map((check) => {
          const CatIcon = CATEGORY_META[check.category].icon;
          const statusStyle =
            check.status === "pass"
              ? "border-emerald-200/70 dark:border-emerald-800/40 bg-emerald-50/40 dark:bg-emerald-950/15"
              : check.status === "warn"
              ? "border-amber-200/80 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/20"
              : "border-rose-200/80 dark:border-rose-800/50 bg-rose-50/50 dark:bg-rose-950/20";

          return (
            <div
              key={check.id}
              className={`p-3.5 rounded-2xl border flex items-start gap-3 ${statusStyle}`}
            >
              <div className="mt-0.5 shrink-0">
                {check.status === "pass" ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : check.status === "warn" ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                ) : (
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    {check.title}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    <CatIcon className="w-2.5 h-2.5" />
                    {CATEGORY_META[check.category].label}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  {check.detail}
                </p>
                {check.recommendation && (
                  <p className="text-[11px] font-medium text-slate-800 dark:text-slate-200">
                    Fix: {check.recommendation}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
