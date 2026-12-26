import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowUpDown,
  Check,
  ChevronDown,
  Copy,
  Loader2,
  RefreshCw,
  X,
} from "lucide-react";
import {
  fetchExchangeRates,
  type CurrencyCode,
  type ExchangeRatesResponse,
} from "../lib/api";

interface CurrencyMeta {
  code: CurrencyCode;
  name: string;
  symbol: string;
  flag: string;
  locale: string;
}

const CURRENCIES: CurrencyMeta[] = [
  { code: "INR", name: "Indian Rupee", symbol: "₹", flag: "IN", locale: "en-IN" },
  { code: "USD", name: "US Dollar", symbol: "$", flag: "US", locale: "en-US" },
  { code: "EUR", name: "Euro", symbol: "€", flag: "EU", locale: "en-IE" },
  { code: "GBP", name: "British Pound", symbol: "£", flag: "GB", locale: "en-GB" },
];

const QUICK_AMOUNTS = [1, 100, 1000, 10000];
const FX_PREFS_KEY = "samvaad:fx-prefs:v1";

interface FxPrefs {
  base: CurrencyCode;
  secondary: CurrencyCode;
  amount: string;
}

function loadFxPrefs(): FxPrefs {
  try {
    const raw = window.localStorage.getItem(FX_PREFS_KEY);
    if (!raw) return { base: "USD", secondary: "INR", amount: "100" };
    const parsed = JSON.parse(raw) as Partial<FxPrefs>;
    const validCodes: CurrencyCode[] = ["INR", "USD", "EUR", "GBP"];
    const base = parsed.base && validCodes.includes(parsed.base) ? parsed.base : "USD";
    const secondaryRaw =
      parsed.secondary && validCodes.includes(parsed.secondary) ? parsed.secondary : "INR";
    const secondary = secondaryRaw === base ? (base === "INR" ? "USD" : "INR") : secondaryRaw;
    const amount = typeof parsed.amount === "string" && parsed.amount.trim() ? parsed.amount : "100";
    return { base, secondary, amount };
  } catch {
    return { base: "USD", secondary: "INR", amount: "100" };
  }
}

function saveFxPrefs(prefs: FxPrefs) {
  try {
    window.localStorage.setItem(FX_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

function getCurrencyMeta(code: CurrencyCode): CurrencyMeta {
  return CURRENCIES.find((c) => c.code === code) || CURRENCIES[0];
}

function formatMoney(value: number, code: CurrencyCode): string {
  const meta = getCurrencyMeta(code);
  const abs = Math.abs(value);
  const maxDigits = abs === 0 ? 2 : abs < 1 ? 4 : 2;
  return new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: maxDigits,
  }).format(value);
}

function formatUnitRate(value: number): string {
  if (!Number.isFinite(value)) return "—";
  if (value >= 10) return value.toFixed(2);
  if (value >= 1) return value.toFixed(4);
  return value.toFixed(5);
}

function formatUpdatedLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Updated recently";
  const diffMs = Date.now() - date.getTime();
  if (diffMs < 60_000) return "Just now";
  const diffMin = Math.round(diffMs / 60_000);
  if (diffMin < 60) return `${diffMin}m ago`;
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface CurrencyConverterWidgetProps {
  compact?: boolean;
  align?: "left" | "right";
  onNotify?: (text: string, tone?: "info" | "error") => void;
}

export function CurrencyConverterWidget({
  compact = false,
  align = "right",
  onNotify,
}: CurrencyConverterWidgetProps) {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<FxPrefs>(() => loadFxPrefs());
  const [fxData, setFxData] = useState<ExchangeRatesResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<CurrencyCode | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    saveFxPrefs(prefs);
  }, [prefs]);

  const loadRates = useCallback(async (force = false) => {
    if (force) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await fetchExchangeRates(force);
      setFxData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load live exchange rates.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Fetch live rates once on mount so the header chip reflects real data immediately
  useEffect(() => {
    void loadRates(false);
  }, [loadRates]);

  // Refresh if cache is older than 10 min when opening popover
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => inputRef.current?.focus(), 40);
    if (!fxData) {
      void loadRates(false);
    }
    return () => window.clearTimeout(timer);
  }, [open, fxData, loadRates]);

  // Close on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const parsedAmount = useMemo(() => {
    const cleaned = prefs.amount.replace(/,/g, "").trim();
    if (!cleaned) return 0;
    const num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  }, [prefs.amount]);

  const convert = useCallback(
    (amount: number, from: CurrencyCode, to: CurrencyCode): number | null => {
      if (!fxData) return null;
      const fromRate = fxData.rates[from];
      const toRate = fxData.rates[to];
      if (!fromRate || !toRate) return null;
      return (amount / fromRate) * toRate;
    },
    [fxData]
  );

  const headerRatePreview = useMemo(() => {
    if (!fxData) return null;
    const rate = convert(1, prefs.base, prefs.secondary);
    if (rate === null) return null;
    const toMeta = getCurrencyMeta(prefs.secondary);
    return `1 ${prefs.base} = ${toMeta.symbol}${formatUnitRate(rate)}`;
  }, [fxData, convert, prefs.base, prefs.secondary]);

  const handleSetBase = (nextBase: CurrencyCode) => {
    setPrefs((prev) => {
      if (nextBase === prev.base) return prev;
      const nextSecondary = prev.secondary === nextBase ? prev.base : prev.secondary;
      return { ...prev, base: nextBase, secondary: nextSecondary };
    });
  };

  const handleSwap = () => {
    setPrefs((prev) => ({
      ...prev,
      base: prev.secondary,
      secondary: prev.base,
    }));
  };

  const handleCopy = async (code: CurrencyCode, value: number) => {
    const meta = getCurrencyMeta(code);
    const formatted = `${meta.symbol}${formatMoney(value, code)} ${code}`;
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(null), 1600);
      onNotify?.(`Copied ${formatted}`);
    } catch {
      onNotify?.("Clipboard unavailable", "error");
    }
  };

  const baseMeta = getCurrencyMeta(prefs.base);

  return (
    <div className="relative shrink-0" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title="Multi-currency converter (INR, USD, EUR, GBP)"
        className={`${
          compact ? "h-8 px-2.5 text-[11px]" : "h-9.5 px-3.5 text-xs"
        } rounded-full font-medium inline-flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
          open ? "bento-cta-sky shadow-sm" : "bento-control"
        }`}
      >
        <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? "hidden lg:inline tabular-nums font-mono" : "tabular-nums font-mono"}>
          {loading && !fxData
            ? "FX..."
            : headerRatePreview
            ? headerRatePreview
            : "INR · USD · EUR · GBP"}
        </span>
        {!compact && fxData && !fxData.stale && (
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              open ? "bg-white/90" : "bg-emerald-500"
            }`}
            aria-hidden="true"
          />
        )}
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform ${
            open ? "rotate-180 opacity-90" : "text-slate-400"
          }`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Multi-currency converter"
          className={`absolute ${
            align === "left" ? "left-0" : "right-0"
          } mt-2 w-[312px] sm:w-[348px] rounded-[22px] bento-card-pure shadow-2xl border border-slate-200/80 dark:border-white/[0.1] overflow-hidden z-40`}
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-slate-900/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 bg-sky-50/55 dark:bg-white/[0.02]">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Currency Converter
                </span>
                {fxData && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      fxData.stale ? "bg-amber-500" : "bg-emerald-500"
                    }`}
                    title={fxData.stale ? "Cached rate (offline fallback)" : "Live rate"}
                  />
                )}
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                {fxData
                  ? `${fxData.stale ? "Cached" : "Live"} · ${formatUpdatedLabel(fxData.updatedAt)}`
                  : loading
                  ? "Fetching live exchange rates..."
                  : "INR, USD, EUR & GBP"}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void loadRates(true)}
                disabled={refreshing || loading}
                className="w-7 h-7 flex items-center justify-center rounded-full text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-100/70 dark:hover:bg-white/[0.06] disabled:opacity-50"
                title="Refresh live rates"
                aria-label="Refresh live rates"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-sky-500" : ""}`} />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.06]"
                aria-label="Close currency converter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-4 space-y-3.5">
            {/* Base currency selector */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  From
                </span>
                <button
                  type="button"
                  onClick={handleSwap}
                  className="text-[10px] font-medium text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
                  title={`Swap ${prefs.base} and ${prefs.secondary}`}
                >
                  <ArrowUpDown className="w-2.5 h-2.5" />
                  <span>
                    Swap {prefs.base}/{prefs.secondary}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-sky-100/70 dark:bg-[#0d1524]">
                {CURRENCIES.map((cur) => {
                  const active = prefs.base === cur.code;
                  return (
                    <button
                      key={cur.code}
                      type="button"
                      onClick={() => handleSetBase(cur.code)}
                      className={`h-8 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-all ${
                        active
                          ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-white shadow-xs"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      <span className="font-mono">{cur.symbol}</span>
                      <span>{cur.code}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Amount input + presets */}
            <div className="space-y-2">
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-sm font-semibold font-mono text-slate-400 pointer-events-none select-none">
                  {baseMeta.symbol}
                </span>
                <input
                  ref={inputRef}
                  type="text"
                  inputMode="decimal"
                  value={prefs.amount}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (/^[0-9]*\.?[0-9]*$/.test(raw)) {
                      setPrefs((prev) => ({ ...prev, amount: raw }));
                    }
                  }}
                  placeholder="0.00"
                  aria-label={`Amount in ${baseMeta.name}`}
                  className="w-full h-11 pl-8 pr-14 rounded-xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0d1524] text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                />
                <span className="absolute right-3.5 text-[11px] font-semibold text-slate-400 select-none">
                  {prefs.base}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {QUICK_AMOUNTS.map((amt) => {
                  const selected = parsedAmount === amt && prefs.amount === String(amt);
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setPrefs((prev) => ({ ...prev, amount: String(amt) }))}
                      className={`flex-1 h-7 rounded-lg text-[10px] font-mono font-medium tabular-nums transition-colors ${
                        selected
                          ? "bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-400/40"
                          : "bg-slate-100/80 dark:bg-white/[0.04] text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 border border-transparent"
                      }`}
                    >
                      {baseMeta.symbol}
                      {amt.toLocaleString("en-IN")}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Error state */}
            {error && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-900/50 bg-rose-50 dark:bg-rose-950/30 px-3 py-2 flex items-center justify-between gap-2">
                <p className="text-[11px] text-rose-700 dark:text-rose-300 leading-snug">{error}</p>
                <button
                  type="button"
                  onClick={() => void loadRates(true)}
                  className="text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:underline shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Converted list for all 4 currencies */}
            <div className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] overflow-hidden divide-y divide-slate-100 dark:divide-white/[0.06]">
              {loading && !fxData ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
                  <span>Loading live rates...</span>
                </div>
              ) : (
                CURRENCIES.filter((c) => c.code !== prefs.base).map((cur) => {
                  const convertedValue = convert(parsedAmount, prefs.base, cur.code);
                  const unitRate = convert(1, prefs.base, cur.code);
                  const isSecondary = cur.code === prefs.secondary;
                  const copied = copiedCode === cur.code;

                  return (
                    <div
                      key={cur.code}
                      className={`px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                        isSecondary
                          ? "bg-sky-50/70 dark:bg-sky-500/10"
                          : "hover:bg-slate-50/80 dark:hover:bg-white/[0.02]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setPrefs((prev) => ({
                            ...prev,
                            base: cur.code,
                            secondary: prev.base,
                          }))
                        }
                        className="flex items-center gap-2.5 min-w-0 text-left flex-1"
                        title={`Switch base currency to ${cur.name}`}
                      >
                        <span className="w-8 h-8 rounded-lg bg-white dark:bg-[#0d1524] border border-slate-200/80 dark:border-white/[0.08] flex items-center justify-center text-sm font-semibold font-mono text-slate-700 dark:text-slate-200 shrink-0">
                          {cur.symbol}
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {cur.code}
                            </span>
                            <span className="text-[10px] text-slate-400 truncate">
                              {cur.name}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {unitRate !== null
                              ? `1 ${prefs.base} = ${formatUnitRate(unitRate)} ${cur.code}`
                              : "—"}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <div className="text-right">
                          <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                            {convertedValue !== null
                              ? `${cur.symbol}${formatMoney(convertedValue, cur.code)}`
                              : "—"}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={convertedValue === null}
                          onClick={() => convertedValue !== null && void handleCopy(cur.code, convertedValue)}
                          className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-100/70 dark:hover:bg-white/[0.06] disabled:opacity-40"
                          title={`Copy ${cur.code} amount`}
                          aria-label={`Copy ${cur.code} amount`}
                        >
                          {copied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500">
              <span>{fxData ? `Source: ${fxData.source}` : "Mid-market reference rates"}</span>
              <span className="font-mono">INR · USD · EUR · GBP</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
