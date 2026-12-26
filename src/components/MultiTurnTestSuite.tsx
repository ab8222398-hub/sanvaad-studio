import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  GitBranch,
  Loader2,
  Play,
  Plus,
  SkipForward,
  Sparkles,
  Trash2,
  XCircle,
} from "lucide-react";
import { discoverInteractiveElements } from "../lib/batchTester";
import {
  buildInstrumentedMultiTurnHtml,
  exportMultiTurnReportJson,
  generateStarterMultiTurnScenarios,
  loadMultiTurnSuite,
  makeScenarioId,
  makeTurnId,
  MULTITURN_CHANNEL,
  saveMultiTurnSuite,
  type DialogueTurn,
  type DialogueTurnResult,
  type MultiTurnScenario,
  type ScenarioRunResult,
} from "../lib/multiTurnTester";
import type { GeneratedApp } from "../types";

interface MultiTurnTestSuiteProps {
  app: GeneratedApp;
  onRunComplete?: (summary: {
    passedScenarios: number;
    totalScenarios: number;
    passedTurns: number;
    totalTurns: number;
    durationMs: number;
  }) => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

interface ActiveScenarioTask {
  runId: string;
  scenarioId: string;
  srcDoc: string;
}

export function MultiTurnTestSuite({
  app,
  onRunComplete,
  onNotify,
}: MultiTurnTestSuiteProps) {
  const [scenarios, setScenarios] = useState<MultiTurnScenario[]>(() => {
    const saved = loadMultiTurnSuite(app.id);
    return saved || generateStarterMultiTurnScenarios(app.name, app.html);
  });
  const [results, setResults] = useState<Record<string, ScenarioRunResult>>({});
  const [running, setRunning] = useState(false);
  const [stopOnFailure, setStopOnFailure] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [activeTasks, setActiveTasks] = useState<ActiveScenarioTask[]>([]);

  const runIdRef = useRef<string | null>(null);
  const pendingIdsRef = useRef<Set<string>>(new Set());
  const resultsRef = useRef<Record<string, ScenarioRunResult>>({});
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
    saveMultiTurnSuite(app.id, scenarios);
  }, [app.id, scenarios]);

  // Reload suite when switching apps
  useEffect(() => {
    const saved = loadMultiTurnSuite(app.id);
    setScenarios(saved || generateStarterMultiTurnScenarios(app.name, app.html));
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

    const timedOut = Array.from(pendingIdsRef.current);
    if (timedOut.length > 0) {
      setResults((prev) => {
        const next = { ...prev };
        for (const sid of timedOut) {
          if (next[sid]?.status === "running") {
            next[sid] = {
              scenarioId: sid,
              status: "error",
              turnResults: next[sid].turnResults || [],
              error: "Timed out waiting for multi-turn sandbox completion (12s).",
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
    const executed = scenarios.filter((s) => resultsRef.current[s.id]);
    const passedScenarios = executed.filter((s) => resultsRef.current[s.id]?.status === "pass").length;
    const allTurns = executed.flatMap((s) => resultsRef.current[s.id]?.turnResults || []);
    const passedTurns = allTurns.filter((t) => t.status === "pass").length;

    onRunComplete?.({
      passedScenarios,
      totalScenarios: executed.length,
      passedTurns,
      totalTurns: allTurns.filter((t) => t.status !== "skipped").length,
      durationMs: totalDuration,
    });
  };

  // Listen for live turn-by-turn and scenario-done postMessage events
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | null;
      if (!data || data.channel !== MULTITURN_CHANNEL) return;
      if (!runIdRef.current || data.runId !== runIdRef.current) return;
      const scenarioId = typeof data.scenarioId === "string" ? data.scenarioId : "";
      if (!scenarioId || !pendingIdsRef.current.has(scenarioId)) return;

      if (data.type === "turn_done" && data.turnResult && typeof data.turnResult === "object") {
        const tr = data.turnResult as DialogueTurnResult;
        setResults((prev) => {
          const curr = prev[scenarioId] || {
            scenarioId,
            status: "running",
            turnResults: [],
          };
          const filtered = curr.turnResults.filter((x) => x.turnId !== tr.turnId);
          const nextScenario: ScenarioRunResult = {
            ...curr,
            turnResults: [...filtered, tr].sort((a, b) => a.turnIndex - b.turnIndex),
          };
          const next = { ...prev, [scenarioId]: nextScenario };
          resultsRef.current = next;
          return next;
        });
        return;
      }

      if (data.type === "scenario_done") {
        pendingIdsRef.current.delete(scenarioId);
        const status: ScenarioRunResult["status"] = data.status === "pass" ? "pass" : "fail";
        const durationMs = typeof data.durationMs === "number" ? data.durationMs : undefined;
        setResults((prev) => {
          const curr = prev[scenarioId] || {
            scenarioId,
            status,
            turnResults: [],
          };
          const next = {
            ...prev,
            [scenarioId]: {
              ...curr,
              status,
              durationMs,
            },
          };
          resultsRef.current = next;
          return next;
        });

        if (pendingIdsRef.current.size === 0) {
          finishRun();
        }
      }
    };

    window.addEventListener("message", handleMessage);
    return () => {
      window.removeEventListener("message", handleMessage);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, [scenarios]); // eslint-disable-line react-hooks/exhaustive-deps

  const runScenarios = (targets: MultiTurnScenario[]) => {
    const active = targets.filter((s) => (s.enabled || targets.length === 1) && s.turns.length > 0);
    if (active.length === 0) {
      onNotify("Enable at least one scenario with 1+ turns.", "error");
      return;
    }

    if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    const runId = `mt-run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    runIdRef.current = runId;
    runStartedRef.current = performance.now();
    pendingIdsRef.current = new Set(active.map((s) => s.id));
    setRunning(true);

    setResults((prev) => {
      const next = { ...prev };
      for (const sc of active) {
        next[sc.id] = {
          scenarioId: sc.id,
          status: "running",
          turnResults: [],
        };
      }
      resultsRef.current = next;
      return next;
    });

    // Each scenario runs sequentially inside its own persistent sandboxed iframe
    setActiveTasks(
      active.map((sc) => ({
        runId,
        scenarioId: sc.id,
        srcDoc: buildInstrumentedMultiTurnHtml(app.html, runId, sc, stopOnFailure),
      })),
    );

    const maxDelayMs = active.reduce((max, sc) => {
      const total = sc.turns.reduce((sum, t) => sum + Math.max(100, Number(t.delayMs) || 180), 0);
      return Math.max(max, total);
    }, 1000);

    timeoutRef.current = window.setTimeout(() => {
      finishRun();
    }, Math.max(10000, maxDelayMs + 5000));
  };

  const handleAutoGenerate = () => {
    const generated = generateStarterMultiTurnScenarios(app.name, app.html);
    setScenarios(generated);
    setResults({});
    setExpandedId(generated[0]?.id || null);
    onNotify(`Generated ${generated.length} multi-turn scenario${generated.length === 1 ? "" : "s"}`);
  };

  const handleAddScenario = () => {
    const first = inputSelectors[0];
    const next: MultiTurnScenario = {
      id: makeScenarioId(),
      name: `Dialogue flow ${scenarios.length + 1}`,
      description: "Sequential state test",
      enabled: true,
      turns: [
        {
          id: makeTurnId(),
          label: "Turn 1: Initial state",
          inputs: first ? [{ selector: first.selector, value: first.defaultValue || "" }] : [],
          delayMs: 180,
          expectNotContains: "NaN | undefined",
        },
        {
          id: makeTurnId(),
          label: "Turn 2: Follow-up update",
          inputs: first ? [{ selector: first.selector, value: "" }] : [],
          delayMs: 180,
          expectNotContains: "NaN | undefined",
          mustChangeFromPrevious: true,
        },
      ],
    };
    setScenarios((prev) => [...prev, next]);
    setExpandedId(next.id);
  };

  const updateScenario = (id: string, patch: Partial<MultiTurnScenario>) => {
    setScenarios((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const updateTurn = (scenarioId: string, turnId: string, patch: Partial<DialogueTurn>) => {
    setScenarios((prev) =>
      prev.map((s) =>
        s.id === scenarioId
          ? { ...s, turns: s.turns.map((t) => (t.id === turnId ? { ...t, ...patch } : t)) }
          : s,
      ),
    );
  };

  const addTurn = (scenarioId: string) => {
    const first = inputSelectors[0];
    setScenarios((prev) =>
      prev.map((s) => {
        if (s.id !== scenarioId) return s;
        const idx = s.turns.length + 1;
        return {
          ...s,
          turns: [
            ...s.turns,
            {
              id: makeTurnId(),
              label: `Turn ${idx}: Follow-up`,
              inputs: first ? [{ selector: first.selector, value: "" }] : [],
              delayMs: 180,
              expectNotContains: "NaN | undefined",
            },
          ],
        };
      }),
    );
  };

  const moveTurn = (scenarioId: string, index: number, delta: -1 | 1) => {
    setScenarios((prev) =>
      prev.map((s) => {
        if (s.id !== scenarioId) return s;
        const target = index + delta;
        if (target < 0 || target >= s.turns.length) return s;
        const nextTurns = [...s.turns];
        const [item] = nextTurns.splice(index, 1);
        nextTurns.splice(target, 0, item);
        return { ...s, turns: nextTurns };
      }),
    );
  };

  const summary = useMemo(() => {
    const list = scenarios.map((s) => results[s.id]).filter(Boolean) as ScenarioRunResult[];
    const pass = list.filter((r) => r.status === "pass").length;
    const fail = list.filter((r) => r.status === "fail").length;
    const allTurns = list.flatMap((r) => r.turnResults);
    const passedTurns = allTurns.filter((t) => t.status === "pass").length;
    const executedTurns = allTurns.filter((t) => t.status === "pass" || t.status === "fail").length;
    const skippedTurns = allTurns.filter((t) => t.status === "skipped").length;
    const score = executedTurns > 0 ? Math.round((passedTurns / executedTurns) * 100) : null;
    const runtimeErrors = allTurns.reduce((sum, t) => sum + t.consoleErrors.length, 0);
    return {
      totalScenarios: scenarios.length,
      pass,
      fail,
      passedTurns,
      executedTurns,
      skippedTurns,
      score,
      runtimeErrors,
    };
  }, [scenarios, results]);

  const turnById = (scenarioId: string, turnId: string): DialogueTurnResult | undefined =>
    results[scenarioId]?.turnResults.find((t) => t.turnId === turnId);

  return (
    <div className="w-full h-full flex flex-col bg-white dark:bg-[#141e2f] overflow-hidden">
      {/* Header toolbar */}
      <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/80 dark:bg-[#141e2f] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <GitBranch className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Multi-turn conversation test suite
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              Runs sequential dialogue turns on a persistent sandboxed DOM to test state continuity
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <label className="h-8 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={stopOnFailure}
              onChange={(e) => setStopOnFailure(e.target.checked)}
              className="rounded border-slate-300 text-sky-600 focus:ring-sky-500/30"
            />
            <span className="hidden md:inline">Stop on fail</span>
            <span className="md:hidden">Fail-fast</span>
          </label>

          <button
            type="button"
            onClick={handleAutoGenerate}
            disabled={running}
            className="h-8 px-3 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            title="Auto-generate multi-turn flows from HTML controls"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-500" />
            <span className="hidden sm:inline">Auto-generate</span>
          </button>

          <button
            type="button"
            onClick={handleAddScenario}
            disabled={running}
            className="h-8 px-3 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add flow</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const filename = exportMultiTurnReportJson(app.name, scenarios, results);
              onNotify(`Exported ${filename}`);
            }}
            disabled={scenarios.length === 0}
            className="h-8 px-3 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
            title="Export JSON multi-turn robustness report"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Report</span>
          </button>

          <button
            type="button"
            onClick={() => runScenarios(scenarios)}
            disabled={running || scenarios.length === 0}
            className="h-8 px-4 rounded-full bento-cta-dark text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {running ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Running...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Run flows ({scenarios.filter((s) => s.enabled).length})</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Robustness summary strip */}
      <div className="px-4 py-2 border-b border-slate-100 dark:border-white/[0.06] bg-white dark:bg-[#141e2f] flex flex-wrap items-center gap-4 text-[11px] tabular-nums shrink-0">
        <span className="text-slate-500 dark:text-slate-400">
          Flows: <strong className="text-slate-900 dark:text-slate-100">{summary.totalScenarios}</strong>
        </span>
        <span className="text-emerald-700 dark:text-emerald-400">
          Turns passed: <strong>{summary.passedTurns}/{summary.executedTurns}</strong>
        </span>
        {summary.skippedTurns > 0 && (
          <span className="text-slate-500 dark:text-slate-400">
            Skipped: <strong>{summary.skippedTurns}</strong>
          </span>
        )}
        <span
          className={
            summary.runtimeErrors > 0
              ? "text-rose-600 dark:text-rose-400"
              : "text-slate-500 dark:text-slate-400"
          }
        >
          Runtime errors: <strong>{summary.runtimeErrors}</strong>
        </span>
        {summary.score !== null && (
          <span
            className={`ml-auto px-2.5 py-0.5 rounded-full font-semibold ${
              summary.score === 100
                ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                : summary.score >= 70
                ? "bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300"
                : "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300"
            }`}
          >
            Robustness: {summary.score}%
          </span>
        )}
      </div>

      {/* Selector datalists */}
      <datalist id="samvaad-mt-input-selectors">
        {inputSelectors.map((el) => (
          <option key={el.selector} value={el.selector}>
            {el.label}
          </option>
        ))}
      </datalist>
      <datalist id="samvaad-mt-button-selectors">
        {buttonSelectors.map((el) => (
          <option key={el.selector} value={el.selector}>
            {el.label}
          </option>
        ))}
      </datalist>

      {/* Scenarios list */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-3">
        {scenarios.length === 0 ? (
          <div className="p-8 text-center rounded-2xl border border-dashed border-slate-300/70 dark:border-white/[0.12] text-xs text-slate-500 dark:text-slate-400 space-y-2.5">
            <div>No multi-turn dialogue flows configured yet.</div>
            <button
              type="button"
              onClick={handleAutoGenerate}
              className="h-8.5 px-4 rounded-full bento-cta-dark text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Auto-generate flows</span>
            </button>
          </div>
        ) : (
          scenarios.map((sc) => {
            const sr = results[sc.id];
            const isExpanded = expandedId === sc.id;
            const passedCount = sr?.turnResults.filter((t) => t.status === "pass").length || 0;

            return (
              <div
                key={sc.id}
                className="rounded-2xl border border-slate-200/80 dark:border-white/[0.09] bg-sky-50/35 dark:bg-[#172235] overflow-hidden"
              >
                {/* Scenario header */}
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      checked={sc.enabled}
                      onChange={(e) => updateScenario(sc.id, { enabled: e.target.checked })}
                      className="rounded border-slate-300 text-sky-600 focus:ring-sky-500/30"
                      aria-label={`Include ${sc.name}`}
                    />

                    {sr?.status === "running" ? (
                      <Loader2 className="w-4 h-4 animate-spin text-sky-500 shrink-0" />
                    ) : sr?.status === "pass" ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : sr?.status === "fail" ? (
                      <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    ) : sr?.status === "error" ? (
                      <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-600 shrink-0 mx-1" />
                    )}

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : sc.id)}
                      className="text-left min-w-0"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {sc.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {sc.turns.length} sequential turn{sc.turns.length === 1 ? "" : "s"}
                        {sr ? ` · ${passedCount}/${sc.turns.length} passed` : ""}
                        {sr?.durationMs !== undefined ? ` · ${sr.durationMs} ms` : ""}
                      </div>
                    </button>
                  </div>

                  {/* Mini progress dots across turns */}
                  <div className="hidden sm:flex items-center gap-1 mx-2">
                    {sc.turns.map((t) => {
                      const tr = turnById(sc.id, t.id);
                      return (
                        <span
                          key={t.id}
                          title={`${t.label}: ${tr?.status || "idle"}`}
                          className={`w-2.5 h-2.5 rounded-full transition-colors ${
                            tr?.status === "pass"
                              ? "bg-emerald-500"
                              : tr?.status === "fail"
                              ? "bg-rose-500"
                              : tr?.status === "skipped"
                              ? "bg-slate-300 dark:bg-slate-600"
                              : sr?.status === "running"
                              ? "bg-sky-300 dark:bg-sky-600 animate-pulse"
                              : "bg-slate-200 dark:bg-slate-700"
                          }`}
                        />
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={running}
                      onClick={() => runScenarios([sc])}
                      className="w-7 h-7 flex items-center justify-center rounded-full text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-white dark:hover:bg-white/[0.06] disabled:opacity-40"
                      title="Run this scenario"
                      aria-label={`Run ${sc.name}`}
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : sc.id)}
                      className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-white dark:hover:bg-white/[0.06]"
                      aria-label="Toggle scenario details"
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
                      onClick={() => setScenarios((prev) => prev.filter((x) => x.id !== sc.id))}
                      className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-40"
                      title="Delete scenario"
                      aria-label={`Delete ${sc.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Expanded sequential turn timeline */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-3 border-t border-slate-200/70 dark:border-white/[0.07] bg-white dark:bg-[#141e2f] space-y-3">
                    {sr?.error && (
                      <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                        {sr.error}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Scenario name
                        </label>
                        <input
                          type="text"
                          value={sc.name}
                          onChange={(e) => updateScenario(sc.id, { name: e.target.value })}
                          className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0d1524] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          Objective / notes
                        </label>
                        <input
                          type="text"
                          value={sc.description || ""}
                          onChange={(e) => updateScenario(sc.id, { description: e.target.value })}
                          placeholder="What state transition should survive?"
                          className="w-full h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-slate-50 dark:bg-[#0d1524] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                        />
                      </div>
                    </div>

                    {/* Turns */}
                    <div className="space-y-2.5 relative">
                      {sc.turns.map((turn, tIdx) => {
                        const tr = turnById(sc.id, turn.id);
                        return (
                          <div
                            key={turn.id}
                            className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/60 dark:bg-[#0d1524]/70 p-3 space-y-2.5"
                          >
                            {/* Turn header */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0 flex-1">
                                <span className="h-5 px-2 rounded-full bg-sky-100 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-[10px] font-semibold tabular-nums shrink-0 inline-flex items-center">
                                  T{tIdx + 1}
                                </span>
                                {tr?.status === "pass" ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                                ) : tr?.status === "fail" ? (
                                  <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                                ) : tr?.status === "skipped" ? (
                                  <SkipForward className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                ) : null}
                                <input
                                  type="text"
                                  value={turn.label}
                                  onChange={(e) =>
                                    updateTurn(sc.id, turn.id, { label: e.target.value })
                                  }
                                  className="flex-1 min-w-[140px] bg-transparent text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
                                />
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                {tr?.changedFromPrevious !== undefined && (
                                  <span
                                    className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                                      tr.changedFromPrevious
                                        ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                        : "bg-slate-200/70 dark:bg-white/[0.08] text-slate-600 dark:text-slate-300"
                                    }`}
                                  >
                                    {tr.changedFromPrevious ? "State changed" : "Unchanged"}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  disabled={tIdx === 0}
                                  onClick={() => moveTurn(sc.id, tIdx, -1)}
                                  className="w-6 h-6 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30"
                                  title="Move turn up"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={tIdx === sc.turns.length - 1}
                                  onClick={() => moveTurn(sc.id, tIdx, 1)}
                                  className="w-6 h-6 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 disabled:opacity-30"
                                  title="Move turn down"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={sc.turns.length <= 1}
                                  onClick={() =>
                                    updateScenario(sc.id, {
                                      turns: sc.turns.filter((x) => x.id !== turn.id),
                                    })
                                  }
                                  className="w-6 h-6 flex items-center justify-center rounded-full text-slate-400 hover:text-rose-500 disabled:opacity-30"
                                  title="Remove turn"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>

                            {/* Inputs */}
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                                  Inputs applied this turn
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateTurn(sc.id, turn.id, {
                                      inputs: [...turn.inputs, { selector: "", value: "" }],
                                    })
                                  }
                                  className="text-[11px] font-medium text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-0.5"
                                >
                                  <Plus className="w-3 h-3" />
                                  <span>Add input</span>
                                </button>
                              </div>
                              {turn.inputs.map((inp, iIdx) => (
                                <div key={iIdx} className="flex items-center gap-1.5">
                                  <input
                                    type="text"
                                    list="samvaad-mt-input-selectors"
                                    value={inp.selector}
                                    onChange={(e) => {
                                      const next = [...turn.inputs];
                                      next[iIdx] = { ...inp, selector: e.target.value };
                                      updateTurn(sc.id, turn.id, { inputs: next });
                                    }}
                                    placeholder="#amount"
                                    className="w-2/5 h-7.5 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                                  />
                                  <input
                                    type="text"
                                    value={inp.value}
                                    onChange={(e) => {
                                      const next = [...turn.inputs];
                                      next[iIdx] = { ...inp, value: e.target.value };
                                      updateTurn(sc.id, turn.id, { inputs: next });
                                    }}
                                    placeholder="Value"
                                    className="flex-1 h-7.5 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateTurn(sc.id, turn.id, {
                                        inputs: turn.inputs.filter((_, k) => k !== iIdx),
                                      })
                                    }
                                    className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-rose-500"
                                    aria-label="Remove input"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              ))}
                            </div>

                            {/* Action & Assertions */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                              <input
                                type="text"
                                list="samvaad-mt-button-selectors"
                                value={turn.clickSelector || ""}
                                onChange={(e) =>
                                  updateTurn(sc.id, turn.id, { clickSelector: e.target.value })
                                }
                                placeholder="Click button (optional)"
                                className="h-7.5 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                              />
                              <input
                                type="text"
                                value={turn.expectContains || ""}
                                onChange={(e) =>
                                  updateTurn(sc.id, turn.id, { expectContains: e.target.value })
                                }
                                placeholder="Must contain (a | b)"
                                className="h-7.5 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                              />
                              <input
                                type="text"
                                value={turn.expectNotContains || ""}
                                onChange={(e) =>
                                  updateTurn(sc.id, turn.id, { expectNotContains: e.target.value })
                                }
                                placeholder="Must NOT contain"
                                className="h-7.5 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                              />
                              <input
                                type="text"
                                value={turn.expectRetains || ""}
                                onChange={(e) =>
                                  updateTurn(sc.id, turn.id, { expectRetains: e.target.value })
                                }
                                placeholder="Retain from prior turn"
                                className="h-7.5 px-2 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-[11px] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-sky-500"
                              />
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <label className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(turn.mustChangeFromPrevious)}
                                  disabled={tIdx === 0}
                                  onChange={(e) =>
                                    updateTurn(sc.id, turn.id, {
                                      mustChangeFromPrevious: e.target.checked,
                                    })
                                  }
                                  className="rounded border-slate-300 text-sky-600 disabled:opacity-40"
                                />
                                <span>Assert DOM updates vs previous turn</span>
                              </label>
                              <div className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                                <span>Wait (ms):</span>
                                <input
                                  type="number"
                                  min={60}
                                  max={2000}
                                  step={20}
                                  value={turn.delayMs ?? 180}
                                  onChange={(e) =>
                                    updateTurn(sc.id, turn.id, {
                                      delayMs: Math.max(60, Math.min(2000, Number(e.target.value) || 180)),
                                    })
                                  }
                                  className="w-16 h-6.5 px-1.5 rounded border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-[11px] text-slate-900 dark:text-slate-100 tabular-nums"
                                />
                              </div>
                            </div>

                            {/* Per-turn result diagnostics */}
                            {tr && tr.status !== "skipped" && (
                              <div className="p-2 rounded-lg border border-slate-200/70 dark:border-white/[0.08] bg-white dark:bg-[#141e2f] space-y-1.5 text-[11px]">
                                {tr.appliedInputs.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {tr.appliedInputs.map((ai, k) => (
                                      <span
                                        key={k}
                                        className={`px-1.5 py-0.5 rounded font-mono text-[10px] ${
                                          ai.found
                                            ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                                            : "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300"
                                        }`}
                                      >
                                        {ai.selector} = {ai.value || '""'} {ai.found ? "✓" : "missing"}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {tr.clickedFound === false && (
                                  <div className="text-rose-600 dark:text-rose-400">
                                    Button not found: <span className="font-mono">{turn.clickSelector}</span>
                                  </div>
                                )}
                                {turn.mustChangeFromPrevious && tIdx > 0 && tr.changedFromPrevious === false && (
                                  <div className="text-rose-600 dark:text-rose-400">
                                    Output did not change compared to Turn {tIdx}.
                                  </div>
                                )}
                                {tr.missingTerms.length > 0 && (
                                  <div className="text-rose-600 dark:text-rose-400">
                                    Missing expected: <strong>{tr.missingTerms.join(", ")}</strong>
                                  </div>
                                )}
                                {tr.missingRetained.length > 0 && (
                                  <div className="text-rose-600 dark:text-rose-400">
                                    Lost retained state: <strong>{tr.missingRetained.join(", ")}</strong>
                                  </div>
                                )}
                                {tr.forbiddenHits.length > 0 && (
                                  <div className="text-rose-600 dark:text-rose-400">
                                    Forbidden output hit: <strong>{tr.forbiddenHits.join(", ")}</strong>
                                  </div>
                                )}
                                {tr.consoleErrors.length > 0 && (
                                  <div className="text-rose-600 dark:text-rose-400 font-mono text-[10px] space-y-0.5">
                                    {tr.consoleErrors.map((err, eIdx) => (
                                      <div key={eIdx} className="truncate">{err}</div>
                                    ))}
                                  </div>
                                )}
                                {tr.outputSnippet && (
                                  <p className="text-slate-600 dark:text-slate-300 font-mono text-[10px] line-clamp-2">
                                    {tr.outputSnippet}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => addTurn(sc.id)}
                      className="h-7.5 px-3 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add follow-up turn</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Offscreen persistent sandboxed iframes — one per scenario (strictly NO allow-same-origin) */}
      <div className="sr-only" aria-hidden="true">
        {activeTasks.map((task) => (
          <iframe
            key={`${task.runId}-${task.scenarioId}`}
            title={`Multi-turn sandbox ${task.scenarioId}`}
            srcDoc={task.srcDoc}
            sandbox="allow-scripts allow-forms"
          />
        ))}
      </div>
    </div>
  );
}
