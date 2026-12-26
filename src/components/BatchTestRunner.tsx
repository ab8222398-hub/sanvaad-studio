import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FlaskConical,
  Loader2,
  Play,
  Plus,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import {
  buildInstrumentedTestHtml,
  discoverInteractiveElements,
  exportTestReportJson,
  generateStarterTestCases,
  loadTestSuite,
  saveTestSuite,
  TEST_CHANNEL,
  type AppTestCase,
  type AppTestResult,
} from "../lib/batchTester";
import type { GeneratedApp } from "../types";

interface BatchTestRunnerProps {
  app: GeneratedApp;
  onRunComplete?: (summary: { passed: number; total: number; durationMs: number }) => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

interface ActiveIframeTask {
  runId: string;
  caseId: string;
  srcDoc: string;
}

function makeCaseId(): string {
  return `tc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function BatchTestRunner({ app, onRunComplete, onNotify }: BatchTestRunnerProps) {
  const [cases, setCases] = useState<AppTestCase[]>(() => {
    const saved = loadTestSuite(app.id);
    return saved || generateStarterTestCases(app.name, app.html);
  });
  const [results, setResults] = useState<Record<string, AppTestResult>>({});
  const [running, setRunning] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeTasks, setActiveTasks] = useState<ActiveIframeTask[]>([]);

  const runIdRef = useRef<string | null>(null);
  const pendingIdsRef = useRef<Set<string>>(new Set());
  const resultsRef = useRef<Record<string, AppTestResult>>({});
  const runStartedRef = useRef<number>(0);
  const timeoutRef = useRef<number | null>(null);

  const discovered = useMemo(() => discoverInteractiveElements(app.html), [app.html]);
  const inputSelectors = useMemo(
    () => discovered.filter((d) => d.tag !== "button"),
    [discovered],
  );
  const buttonSelectors = useMemo(
    () => discovered.filter((d) => d.tag === "button"),
    [discovered],
  );

  // Persist suite whenever edited
  useEffect(() => {
    saveTestSuite(app.id, cases);
  }, [app.id, cases]);

  // Reload suite when switching apps
  useEffect(() => {
    const saved = loadTestSuite(app.id);
    setCases(saved || generateStarterTestCases(app.name, app.html));
    setResults({});
    setActiveTasks([]);
    setRunning(false);
    setExpandedId(null);
    pendingIdsRef.current.clear();
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, [app.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const finishRun = () => {
    if (timeoutRef.current) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    const runIds = Array.from(pendingIdsRef.current);
    if (runIds.length > 0) {
      setResults((prev) => {
        const next = { ...prev };
        for (const cid of runIds) {
          if (next[cid]?.status === "running") {
            next[cid] = {
              caseId: cid,
              status: "error",
              appliedInputs: [],
              matchedTerms: [],
              missingTerms: [],
              forbiddenHits: [],
              consoleErrors: [],
              outputSnippet: "",
              error: "Timed out waiting for sandbox response (5s).",
            };
          }
        }
        resultsRef.current = next;
        return next;
      });
      pendingIdsRef.current.clear();
    }

    setActiveTasks([]);
    setRunning(false);
    const totalDuration = Math.max(1, Math.round(performance.now() - runStartedRef.current));
    const currentCases = cases.filter((c) => c.enabled);
    const passed = currentCases.filter((c) => resultsRef.current[c.id]?.status === "pass").length;
    onRunComplete?.({ passed, total: currentCases.length, durationMs: totalDuration });
  };

  // Listen for sandboxed postMessage results from parallel test iframes
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | null;
      if (!data || data.channel !== TEST_CHANNEL) return;
      if (!runIdRef.current || data.runId !== runIdRef.current) return;
      const caseId = typeof data.caseId === "string" ? data.caseId : "";
      if (!caseId || !pendingIdsRef.current.has(caseId)) return;

      const status = data.status === "pass" ? "pass" : "fail";
      const parsed: AppTestResult = {
        caseId,
        status,
        durationMs: typeof data.durationMs === "number" ? data.durationMs : undefined,
        appliedInputs: Array.isArray(data.appliedInputs)
          ? (data.appliedInputs as AppTestResult["appliedInputs"])
          : [],
        clickedFound:
          typeof data.clickedFound === "boolean" ? data.clickedFound : undefined,
        matchedTerms: Array.isArray(data.matchedTerms)
          ? (data.matchedTerms as string[])
          : [],
        missingTerms: Array.isArray(data.missingTerms)
          ? (data.missingTerms as string[])
          : [],
        forbiddenHits: Array.isArray(data.forbiddenHits)
          ? (data.forbiddenHits as string[])
          : [],
        consoleErrors: Array.isArray(data.consoleErrors)
          ? (data.consoleErrors as string[])
          : [],
        outputSnippet: typeof data.outputSnippet === "string" ? data.outputSnippet : "",
      };

      pendingIdsRef.current.delete(caseId);
      setResults((prev) => {
        const next = { ...prev, [caseId]: parsed };
        resultsRef.current = next;
        return next;
      });

      if (pendingIdsRef.current.size === 0) {
        finishRun();
      }
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, [cases]); // eslint-disable-line react-hooks/exhaustive-deps

  const runBatch = (targetCases: AppTestCase[]) => {
    const active = targetCases.filter((c) => c.enabled || targetCases.length === 1);
    if (active.length === 0) {
      onNotify("Enable at least one test case to run.", "error");
      return;
    }

    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    const runId = `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    runIdRef.current = runId;
    runStartedRef.current = performance.now();
    pendingIdsRef.current = new Set(active.map((c) => c.id));
    setRunning(true);

    setResults((prev) => {
      const next = { ...prev };
      for (const tc of active) {
        next[tc.id] = {
          caseId: tc.id,
          status: "running",
          appliedInputs: [],
          matchedTerms: [],
          missingTerms: [],
          forbiddenHits: [],
          consoleErrors: [],
          outputSnippet: "",
        };
      }
      resultsRef.current = next;
      return next;
    });

    // Launch all test case iframes simultaneously in isolated sandboxes
    setActiveTasks(
      active.map((tc) => ({
        runId,
        caseId: tc.id,
        srcDoc: buildInstrumentedTestHtml(app.html, runId, tc),
      })),
    );

    timeoutRef.current = window.setTimeout(() => {
      finishRun();
    }, 5200);
  };

  const handleAddCase = () => {
    const first = inputSelectors[0];
    const nextCase: AppTestCase = {
      id: makeCaseId(),
      name: `Sample case ${cases.length + 1}`,
      enabled: true,
      inputs: first ? [{ selector: first.selector, value: first.defaultValue || "" }] : [],
      expectContains: "",
      expectNotContains: "NaN | undefined",
    };
    setCases((prev) => [...prev, nextCase]);
    setExpandedId(nextCase.id);
  };

  const handleAutoGenerate = () => {
    const generated = generateStarterTestCases(app.name, app.html);
    setCases(generated);
    setResults({});
    setExpandedId(generated[0]?.id || null);
    onNotify(`Generated ${generated.length} test cases`);
  };

  const updateCase = (id: string, patch: Partial<AppTestCase>) => {
    setCases((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const summary = useMemo(() => {
    const list = cases.map((c) => results[c.id]).filter(Boolean) as AppTestResult[];
    const pass = list.filter((r) => r.status === "pass").length;
    const fail = list.filter((r) => r.status === "fail").length;
    const error = list.filter((r) => r.status === "error").length;
    const durations = list
      .map((r) => r.durationMs)
      .filter((n): n is number => typeof n === "number");
    const avgMs =
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : undefined;
    return { total: cases.length, pass, fail, error, avgMs };
  }, [cases, results]);

  return (
    <div className="w-full h-full flex flex-col bg-white dark:bg-[#141e2f] overflow-hidden">
      {/* Runner header bar */}
      <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#141e2f] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <FlaskConical className="w-4 h-4 text-peacock-700 dark:text-peacock-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Batch test runner
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {discovered.length} interactive controls detected · Runs in parallel sandboxes
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleAutoGenerate}
            disabled={running}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 disabled:opacity-50"
            title="Auto-generate sample cases from HTML inputs"
          >
            <Sparkles className="w-3.5 h-3.5 text-peacock-600 dark:text-peacock-400" />
            <span className="hidden sm:inline">Auto-generate</span>
          </button>

          <button
            type="button"
            onClick={handleAddCase}
            disabled={running}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add case</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const filename = exportTestReportJson(app.name, cases, results);
              onNotify(`Exported ${filename}`);
            }}
            disabled={cases.length === 0}
            className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] inline-flex items-center gap-1.5 disabled:opacity-50"
            title="Export JSON test report"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Report</span>
          </button>

          <button
            type="button"
            onClick={() => runBatch(cases)}
            disabled={running || cases.length === 0}
            className="h-8 px-3.5 rounded-lg bg-peacock-700 hover:bg-peacock-800 dark:bg-peacock-600 dark:hover:bg-peacock-500 text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {running ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Running...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Run all ({cases.filter((c) => c.enabled).length})</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live summary strip */}
      <div className="px-4 py-2 border-b border-slate-100 dark:border-white/[0.06] bg-white dark:bg-[#141e2f] flex flex-wrap items-center gap-4 text-[11px] tabular-nums shrink-0">
        <span className="text-slate-500 dark:text-slate-400">
          Total: <strong className="text-slate-900 dark:text-slate-100">{summary.total}</strong>
        </span>
        <span className="text-emerald-700 dark:text-emerald-400">
          Passed: <strong>{summary.pass}</strong>
        </span>
        <span className="text-red-700 dark:text-red-400">
          Failed: <strong>{summary.fail}</strong>
        </span>
        {summary.error > 0 && (
          <span className="text-amber-700 dark:text-amber-400">
            Errors: <strong>{summary.error}</strong>
          </span>
        )}
        {summary.avgMs !== undefined && (
          <span className="text-slate-500 dark:text-slate-400 ml-auto">
            Avg execution: <strong className="text-slate-800 dark:text-slate-200">{summary.avgMs} ms</strong>
          </span>
        )}
      </div>

      {/* Selector autocomplete datalist */}
      <datalist id="samvaad-input-selectors">
        {inputSelectors.map((el) => (
          <option key={el.selector} value={el.selector}>
            {el.label}
          </option>
        ))}
      </datalist>
      <datalist id="samvaad-button-selectors">
        {buttonSelectors.map((el) => (
          <option key={el.selector} value={el.selector}>
            {el.label}
          </option>
        ))}
      </datalist>

      {/* Cases list */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2.5">
        {cases.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-white/[0.1] text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <div>No test cases configured yet.</div>
            <button
              type="button"
              onClick={handleAutoGenerate}
              className="h-8 px-3 rounded-lg bg-peacock-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-generate cases</span>
            </button>
          </div>
        ) : (
          cases.map((tc) => {
            const res = results[tc.id];
            const isExpanded = expandedId === tc.id;

            return (
              <div
                key={tc.id}
                className="rounded-xl border border-slate-200 dark:border-white/[0.09] bg-slate-50/50 dark:bg-[#172235] overflow-hidden"
              >
                {/* Summary row */}
                <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={tc.enabled}
                      onChange={(e) => updateCase(tc.id, { enabled: e.target.checked })}
                      className="rounded border-slate-300 text-peacock-600 focus:ring-peacock-600/40"
                      aria-label={`Include ${tc.name} in batch run`}
                    />

                    {res?.status === "running" ? (
                      <Loader2 className="w-4 h-4 animate-spin text-peacock-600 shrink-0" />
                    ) : res?.status === "pass" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : res?.status === "fail" ? (
                      <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                    ) : res?.status === "error" ? (
                      <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0 mx-1" />
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : tc.id)}
                      className="text-left min-w-0"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {tc.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {tc.inputs.length} input{tc.inputs.length === 1 ? "" : "s"}
                        {tc.expectContains ? ` · expects "${tc.expectContains}"` : ""}
                        {res?.durationMs !== undefined ? ` · ${res.durationMs} ms` : ""}
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => runBatch([tc])}
                      className="w-7 h-7 flex items-center justify-center rounded-md text-slate-500 hover:text-peacock-700 dark:hover:text-peacock-300 hover:bg-white dark:hover:bg-white/[0.06] disabled:opacity-40"
                      title="Run this test case"
                      aria-label={`Run ${tc.name}`}
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : tc.id)}
                      className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-white/[0.06]"
                      aria-label="Toggle test details"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => setCases((prev) => prev.filter((c) => c.id !== tc.id))}
                      className="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
                      title="Delete case"
                      aria-label={`Delete ${tc.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded editor + detailed result */}
                {isExpanded && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.07] bg-white dark:bg-[#141e2f] space-y-3">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Case name
                      </label>
                      <input
                        type="text"
                        value={tc.name}
                        onChange={(e) => updateCase(tc.id, { name: e.target.value })}
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0d1524] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-peacock-600"
                      />
                    </div>

                    {/* Inputs list */}
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Sample inputs (selector &rarr; value)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateCase(tc.id, {
                              inputs: [...tc.inputs, { selector: "", value: "" }],
                            })
                          }
                          className="text-[11px] font-medium text-peacock-700 dark:text-peacock-300 hover:underline inline-flex items-center gap-0.5"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add input</span>
                        </button>
                      </div>

                      {tc.inputs.map((inp, idx) => (
                        <div key={idx} className="flex items-center gap-1.5">
                          <input
                            type="text"
                            list="samvaad-input-selectors"
                            value={inp.selector}
                            onChange={(e) => {
                              const next = [...tc.inputs];
                              next[idx] = { ...inp, selector: e.target.value };
                              updateCase(tc.id, { inputs: next });
                            }}
                            placeholder="#amount"
                            className="w-2/5 h-8 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0d1524] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-peacock-600"
                          />
                          <input
                            type="text"
                            value={inp.value}
                            onChange={(e) => {
                              const next = [...tc.inputs];
                              next[idx] = { ...inp, value: e.target.value };
                              updateCase(tc.id, { inputs: next });
                            }}
                            placeholder="Value (e.g., 5000)"
                            className="flex-1 h-8 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0d1524] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-peacock-600"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateCase(tc.id, {
                                inputs: tc.inputs.filter((_, i) => i !== idx),
                              })
                            }
                            className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-red-500"
                            aria-label="Remove input row"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    {/* Optional click + Assertions */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Click button (optional)
                        </label>
                        <input
                          type="text"
                          list="samvaad-button-selectors"
                          value={tc.clickSelector || ""}
                          onChange={(e) => updateCase(tc.id, { clickSelector: e.target.value })}
                          placeholder="#submitBtn"
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0d1524] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-peacock-600"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Must contain (use | for multiple)
                        </label>
                        <input
                          type="text"
                          value={tc.expectContains || ""}
                          onChange={(e) => updateCase(tc.id, { expectContains: e.target.value })}
                          placeholder="₹680 | upi://pay"
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0d1524] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-peacock-600"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Must NOT contain
                        </label>
                        <input
                          type="text"
                          value={tc.expectNotContains || ""}
                          onChange={(e) => updateCase(tc.id, { expectNotContains: e.target.value })}
                          placeholder="NaN | undefined"
                          className="w-full h-8 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0d1524] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-peacock-600"
                        />
                      </div>
                    </div>

                    {/* Detailed execution output */}
                    {res && res.status !== "running" && (
                      <div className="p-2.5 rounded-lg border border-slate-200 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#0d1524] space-y-2 text-[11px]">
                        {res.error && (
                          <div className="text-amber-700 dark:text-amber-400 font-medium">
                            {res.error}
                          </div>
                        )}

                        {res.appliedInputs.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {res.appliedInputs.map((ai, i) => (
                              <span
                                key={i}
                                className={`px-1.5 py-0.5 rounded font-mono ${
                                  ai.found
                                    ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                                    : "bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300"
                                }`}
                              >
                                {ai.selector} {ai.found ? "✓" : "missing"}
                              </span>
                            ))}
                          </div>
                        )}

                        {res.clickedFound === false && (
                          <div className="text-red-700 dark:text-red-400">
                            Button selector not found: <span className="font-mono">{tc.clickSelector}</span>
                          </div>
                        )}

                        {res.missingTerms.length > 0 && (
                          <div className="text-red-700 dark:text-red-400">
                            Missing expected text:{" "}
                            <span className="font-semibold">{res.missingTerms.join(", ")}</span>
                          </div>
                        )}

                        {res.forbiddenHits.length > 0 && (
                          <div className="text-red-700 dark:text-red-400">
                            Found forbidden output:{" "}
                            <span className="font-semibold">{res.forbiddenHits.join(", ")}</span>
                          </div>
                        )}

                        {res.consoleErrors.length > 0 && (
                          <div className="text-red-700 dark:text-red-400 font-mono space-y-0.5">
                            <div className="font-sans font-semibold">Runtime / console errors:</div>
                            {res.consoleErrors.map((err, idx) => (
                              <div key={idx} className="truncate">
                                {err}
                              </div>
                            ))}
                          </div>
                        )}

                        {res.outputSnippet && (
                          <div className="space-y-0.5">
                            <div className="text-slate-500 dark:text-slate-400 font-medium">
                              Rendered output snapshot:
                            </div>
                            <p className="text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-3 font-mono text-[10px]">
                              {res.outputSnippet}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Offscreen parallel isolated test iframes (no allow-same-origin) */}
      <div className="sr-only" aria-hidden="true">
        {activeTasks.map((task) => (
          <iframe
            key={`${task.runId}-${task.caseId}`}
            title={`Test sandbox ${task.caseId}`}
            srcDoc={task.srcDoc}
            sandbox="allow-scripts allow-forms"
          />
        ))}
      </div>
    </div>
  );
}
