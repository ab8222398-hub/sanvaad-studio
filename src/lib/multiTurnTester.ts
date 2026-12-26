import { discoverInteractiveElements, splitTerms, type TestInputEntry } from "./batchTester";

export interface DialogueTurn {
  id: string;
  label: string;
  inputs: TestInputEntry[];
  clickSelector?: string;
  delayMs?: number;
  expectContains?: string; // Multiple assertions separated by "|"
  expectNotContains?: string; // Multiple forbidden terms separated by "|"
  expectRetains?: string; // Terms from prior state that must stay visible ("|")
  mustChangeFromPrevious?: boolean;
}

export interface MultiTurnScenario {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  turns: DialogueTurn[];
}

export type TurnStatus = "idle" | "running" | "pass" | "fail" | "skipped" | "error";

export interface DialogueTurnResult {
  turnId: string;
  turnIndex: number;
  status: TurnStatus;
  durationMs?: number;
  appliedInputs: Array<{ selector: string; found: boolean; value: string }>;
  clickedFound?: boolean;
  matchedTerms: string[];
  missingTerms: string[];
  forbiddenHits: string[];
  missingRetained: string[];
  changedFromPrevious?: boolean;
  consoleErrors: string[];
  outputSnippet: string;
  error?: string;
}

export interface ScenarioRunResult {
  scenarioId: string;
  status: "idle" | "running" | "pass" | "fail" | "error";
  durationMs?: number;
  turnResults: DialogueTurnResult[];
  error?: string;
}

export const MULTITURN_CHANNEL = "samvaad-multiturn-test-event";
export const MULTITURN_STORAGE_KEY = "samvaad_app_multiturn_tests_v1";

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function makeScenarioId(): string {
  return makeId("mt");
}

export function makeTurnId(): string {
  return makeId("turn");
}

export function loadAllMultiTurnSuites(): Record<string, MultiTurnScenario[]> {
  try {
    const raw = localStorage.getItem(MULTITURN_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, MultiTurnScenario[]>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function loadMultiTurnSuite(appId: string): MultiTurnScenario[] | null {
  const all = loadAllMultiTurnSuites();
  const suite = all[appId];
  return Array.isArray(suite) && suite.length > 0 ? suite : null;
}

export function saveMultiTurnSuite(appId: string, scenarios: MultiTurnScenario[]): void {
  try {
    const all = loadAllMultiTurnSuites();
    all[appId] = scenarios.slice(0, 20);
    localStorage.setItem(MULTITURN_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function generateStarterMultiTurnScenarios(
  appName: string,
  html: string,
): MultiTurnScenario[] {
  const lower = appName.toLowerCase();

  if (lower.includes("upi") && html.includes('id="amount"')) {
    return [
      {
        id: makeScenarioId(),
        name: "Dinner split escalation & reset",
        description: "Tests sequential bill edits, limit alert trigger, and clean recovery.",
        enabled: true,
        turns: [
          {
            id: makeTurnId(),
            label: "Turn 1: Base ₹1,600 split among 2",
            inputs: [
              { selector: "#amount", value: "1600" },
              { selector: "#gst", value: "5" },
              { selector: "#tip", value: "0" },
              { selector: "#people", value: "2" },
              { selector: "#roundUp", value: "true" },
            ],
            expectContains: "₹840 | upi://pay",
            expectNotContains: "NaN | undefined | UPI limit",
          },
          {
            id: makeTurnId(),
            label: "Turn 2: Group grows to 4 with 10% tip",
            inputs: [
              { selector: "#people", value: "4" },
              { selector: "#tip", value: "10" },
            ],
            expectContains: "upi://pay",
            expectNotContains: "NaN | undefined",
            mustChangeFromPrevious: true,
          },
          {
            id: makeTurnId(),
            label: "Turn 3: Spike over ₹1L limit",
            inputs: [
              { selector: "#amount", value: "120000" },
              { selector: "#gst", value: "18" },
              { selector: "#tip", value: "0" },
              { selector: "#people", value: "1" },
            ],
            expectContains: "UPI limit | ₹1,41,600",
            expectNotContains: "NaN | undefined",
            mustChangeFromPrevious: true,
          },
          {
            id: makeTurnId(),
            label: "Turn 4: Recover to zero & back to ₹500",
            inputs: [
              { selector: "#amount", value: "500" },
              { selector: "#gst", value: "0" },
              { selector: "#people", value: "2" },
            ],
            expectContains: "₹250",
            expectNotContains: "NaN | Infinity | UPI limit",
            mustChangeFromPrevious: true,
          },
        ],
      },
      {
        id: makeScenarioId(),
        name: "Zero boundary & recovery",
        description: "Ensures entering zero mid-session doesn't poison subsequent math.",
        enabled: true,
        turns: [
          {
            id: makeTurnId(),
            label: "Turn 1: Clear amount to 0",
            inputs: [
              { selector: "#amount", value: "0" },
              { selector: "#people", value: "3" },
            ],
            expectContains: "₹0",
            expectNotContains: "NaN | Infinity | undefined",
          },
          {
            id: makeTurnId(),
            label: "Turn 2: Re-enter ₹900 cleanly",
            inputs: [
              { selector: "#amount", value: "900" },
              { selector: "#gst", value: "0" },
              { selector: "#tip", value: "0" },
            ],
            expectContains: "₹300",
            expectNotContains: "NaN | Infinity | undefined",
            mustChangeFromPrevious: true,
          },
        ],
      },
    ];
  }

  if (lower.includes("home loan") && html.includes('id="amt"')) {
    return [
      {
        id: makeScenarioId(),
        name: "EMI negotiation & prepayment flow",
        description: "Walks through principal change, rate hike, and yearly prepayment savings.",
        enabled: true,
        turns: [
          {
            id: makeTurnId(),
            label: "Turn 1: Baseline ₹50L @ 8.5%",
            inputs: [
              { selector: "#amt", value: "5000000" },
              { selector: "#rate", value: "8.5" },
              { selector: "#ten", value: "20" },
              { selector: "#pre", value: "0" },
            ],
            expectContains: "₹43,391 | Year 1",
            expectNotContains: "NaN | undefined",
          },
          {
            id: makeTurnId(),
            label: "Turn 2: Upgrade to ₹80L",
            inputs: [{ selector: "#amt", value: "8000000" }],
            expectContains: "Year 1",
            expectNotContains: "NaN | undefined",
            mustChangeFromPrevious: true,
          },
          {
            id: makeTurnId(),
            label: "Turn 3: Add ₹2L yearly prepayment",
            inputs: [{ selector: "#pre", value: "200000" }],
            expectContains: "Prepayment impact | save",
            expectNotContains: "NaN | undefined",
            mustChangeFromPrevious: true,
          },
        ],
      },
    ];
  }

  if (lower.includes("news") && html.includes('id="search"')) {
    return [
      {
        id: makeScenarioId(),
        name: "Search, empty state & recovery",
        description: "Verifies filtering never permanently hides stories after an empty search.",
        enabled: true,
        turns: [
          {
            id: makeTurnId(),
            label: "Turn 1: Filter 'Bengaluru'",
            inputs: [{ selector: "#search", value: "Bengaluru" }],
            expectContains: "Digital Public Infrastructure",
            expectNotContains: "No matching stories",
          },
          {
            id: makeTurnId(),
            label: "Turn 2: Enter unmatched query",
            inputs: [{ selector: "#search", value: "zzznomatch999" }],
            expectContains: "No matching stories",
            expectNotContains: "undefined",
            mustChangeFromPrevious: true,
          },
          {
            id: makeTurnId(),
            label: "Turn 3: Clear search to restore feed",
            inputs: [{ selector: "#search", value: "" }],
            expectContains: "Digital Public Infrastructure",
            expectNotContains: "No matching stories | undefined",
            mustChangeFromPrevious: true,
          },
        ],
      },
    ];
  }

  if (lower.includes("gst invoice") && html.includes('id="taxMode"')) {
    return [
      {
        id: makeScenarioId(),
        name: "Tax mode toggle consistency",
        description: "Switches intra-state and inter-state repeatedly and checks total integrity.",
        enabled: true,
        turns: [
          {
            id: makeTurnId(),
            label: "Turn 1: Intra-state CGST + SGST",
            inputs: [{ selector: "#taxMode", value: "intra" }],
            expectContains: "CGST | SGST",
            expectNotContains: "NaN | undefined",
          },
          {
            id: makeTurnId(),
            label: "Turn 2: Switch to Inter-state IGST",
            inputs: [{ selector: "#taxMode", value: "inter" }],
            expectContains: "IGST | ₹12,600.00",
            expectNotContains: "NaN | undefined",
            mustChangeFromPrevious: true,
          },
          {
            id: makeTurnId(),
            label: "Turn 3: Switch back to Intra-state",
            inputs: [{ selector: "#taxMode", value: "intra" }],
            expectContains: "CGST | SGST | Eighty Two Thousand Six Hundred",
            expectNotContains: "NaN | undefined",
            mustChangeFromPrevious: true,
          },
        ],
      },
    ];
  }

  // Generic smart multi-turn sequence generator from discovered HTML controls
  const discovered = discoverInteractiveElements(html);
  const editable = discovered.filter((d) => d.tag !== "button").slice(0, 3);
  const primaryButton = discovered.find((d) => d.tag === "button");

  if (editable.length === 0) {
    return [
      {
        id: makeScenarioId(),
        name: "Render stability check",
        description: "Confirms the app renders cleanly with zero runtime errors across ticks.",
        enabled: true,
        turns: [
          {
            id: makeTurnId(),
            label: "Turn 1: Initial load",
            inputs: [],
            delayMs: 160,
            expectNotContains: "NaN | undefined",
          },
          {
            id: makeTurnId(),
            label: "Turn 2: Post-idle stability",
            inputs: [],
            delayMs: 220,
            expectNotContains: "NaN | undefined",
          },
        ],
      },
    ];
  }

  const baseVal = (d: (typeof editable)[number]) =>
    d.defaultValue || (d.inputType === "number" || d.inputType === "range" ? "100" : "Initial");
  const modVal = (d: (typeof editable)[number]) =>
    d.inputType === "number" || d.inputType === "range"
      ? "2500"
      : d.inputType === "checkbox" || d.inputType === "radio"
      ? "true"
      : "Follow-up query";
  const edgeVal = (d: (typeof editable)[number]) =>
    d.inputType === "number" || d.inputType === "range"
      ? "0"
      : d.inputType === "checkbox" || d.inputType === "radio"
      ? "false"
      : "";

  return [
    {
      id: makeScenarioId(),
      name: "State evolution & recovery flow",
      description: "Applies baseline input, updates state, hits zero/empty boundary, then recovers.",
      enabled: true,
      turns: [
        {
          id: makeTurnId(),
          label: "Turn 1: Baseline input",
          inputs: editable.map((d) => ({ selector: d.selector, value: baseVal(d) })),
          clickSelector: primaryButton?.selector,
          delayMs: 180,
          expectNotContains: "NaN | undefined",
        },
        {
          id: makeTurnId(),
          label: "Turn 2: Modify value mid-session",
          inputs: [{ selector: editable[0].selector, value: modVal(editable[0]) }],
          clickSelector: primaryButton?.selector,
          delayMs: 180,
          expectNotContains: "NaN | undefined",
          mustChangeFromPrevious: false,
        },
        {
          id: makeTurnId(),
          label: "Turn 3: Clear / zero boundary",
          inputs: [{ selector: editable[0].selector, value: edgeVal(editable[0]) }],
          clickSelector: primaryButton?.selector,
          delayMs: 180,
          expectNotContains: "NaN | Infinity | undefined",
        },
        {
          id: makeTurnId(),
          label: "Turn 4: Recover to baseline",
          inputs: [{ selector: editable[0].selector, value: baseVal(editable[0]) }],
          clickSelector: primaryButton?.selector,
          delayMs: 180,
          expectNotContains: "NaN | Infinity | undefined",
        },
      ],
    },
  ];
}

/**
 * Safely instruments generated HTML to execute an entire multi-turn dialogue
 * sequentially inside a single persistent sandboxed iframe (NO allow-same-origin).
 */
export function buildInstrumentedMultiTurnHtml(
  appHtml: string,
  runId: string,
  scenario: MultiTurnScenario,
  stopOnFailure: boolean,
): string {
  const payloadJson = JSON.stringify({
    channel: MULTITURN_CHANNEL,
    runId,
    scenarioId: scenario.id,
    stopOnFailure,
    turns: scenario.turns.map((t, idx) => ({
      id: t.id,
      index: idx,
      inputs: t.inputs,
      clickSelector: t.clickSelector || "",
      delayMs: Math.max(60, Math.min(2000, Number(t.delayMs) || 180)),
      expectTerms: splitTerms(t.expectContains),
      forbiddenTerms: splitTerms(t.expectNotContains),
      retainTerms: splitTerms(t.expectRetains),
      mustChangeFromPrevious: Boolean(t.mustChangeFromPrevious),
    })),
  }).replace(/<\/script/gi, "<\\/script");

  const harness = `<script>
(function(){
  var CFG = ${payloadJson};
  var turnErrs = [];
  var scenarioStart = (window.performance && performance.now) ? performance.now() : Date.now();

  window.addEventListener("error", function(ev){
    turnErrs.push(String(ev.message || "Runtime error"));
  });
  window.addEventListener("unhandledrejection", function(ev){
    turnErrs.push(String((ev.reason && ev.reason.message) || ev.reason || "Unhandled promise rejection"));
  });
  var origErr = console.error;
  console.error = function(){
    try {
      var parts = [];
      for (var i = 0; i < arguments.length; i++) parts.push(String(arguments[i]));
      turnErrs.push(parts.join(" ").slice(0, 220));
    } catch (_) {}
    if (origErr) origErr.apply(console, arguments);
  };

  function post(msg){
    try { window.parent.postMessage(msg, "*"); } catch (_) {}
  }

  function applyInput(item){
    var el = null;
    try { el = document.querySelector(item.selector); } catch (_) { el = null; }
    if (!el) return { selector: item.selector, found: false, value: item.value };
    var tag = (el.tagName || "").toLowerCase();
    var type = (el.getAttribute && el.getAttribute("type") || "").toLowerCase();
    if (tag === "input" && (type === "checkbox" || type === "radio")) {
      el.checked = String(item.value).toLowerCase() === "true" || item.value === "1" || item.value === "on";
    } else {
      el.value = item.value;
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return { selector: item.selector, found: true, value: item.value };
  }

  function getNormalizedText(){
    var rawText = (document.body && document.body.innerText) ? document.body.innerText : "";
    return rawText.replace(/\\s+/g, " ").trim();
  }

  function checkForbidden(normalized, list){
    var hits = [];
    for (var f = 0; f < list.length; f++) {
      var fTerm = list[f];
      var escaped = fTerm.replace(/[.*+?^$\{}()|[\\]\\\\]/g, "\\\\$&");
      var re = /^[a-z0-9]+$/i.test(fTerm) ? new RegExp("\\\\b" + escaped + "\\\\b", "i") : new RegExp(escaped, "i");
      if (re.test(normalized)) hits.push(fTerm);
    }
    return hits;
  }

  function executeTurn(index, prevNormalized, anyFailed){
    if (index >= CFG.turns.length) {
      var endedAll = (window.performance && performance.now) ? performance.now() : Date.now();
      post({
        channel: CFG.channel,
        type: "scenario_done",
        runId: CFG.runId,
        scenarioId: CFG.scenarioId,
        status: anyFailed ? "fail" : "pass",
        durationMs: Math.max(1, Math.round(endedAll - scenarioStart))
      });
      return;
    }

    var turn = CFG.turns[index];
    turnErrs = [];
    var tStart = (window.performance && performance.now) ? performance.now() : Date.now();

    var applied = [];
    for (var i = 0; i < turn.inputs.length; i++) {
      var entry = turn.inputs[i];
      if (!entry || !entry.selector) continue;
      applied.push(applyInput(entry));
    }

    var clickedFound = undefined;
    if (turn.clickSelector) {
      var btn = null;
      try { btn = document.querySelector(turn.clickSelector); } catch (_) {}
      clickedFound = !!btn;
      if (btn && typeof btn.click === "function") btn.click();
    }

    setTimeout(function(){
      var normalized = getNormalizedText();
      var lower = normalized.toLowerCase();
      var matched = [];
      var missing = [];
      for (var a = 0; a < turn.expectTerms.length; a++) {
        var term = turn.expectTerms[a];
        if (lower.indexOf(term.toLowerCase()) !== -1) matched.push(term);
        else missing.push(term);
      }

      var missingRetained = [];
      for (var r = 0; r < turn.retainTerms.length; r++) {
        var rTerm = turn.retainTerms[r];
        if (lower.indexOf(rTerm.toLowerCase()) === -1) missingRetained.push(rTerm);
      }

      var forbiddenHits = checkForbidden(normalized, turn.forbiddenTerms);
      var changed = index === 0 ? undefined : normalized !== prevNormalized;
      var changeFailed = Boolean(turn.mustChangeFromPrevious && index > 0 && !changed);
      var inputFailed = applied.some(function(x){ return !x.found; });
      var errsCopy = turnErrs.slice(0, 6);
      var passed = !inputFailed && clickedFound !== false && missing.length === 0 && missingRetained.length === 0 && forbiddenHits.length === 0 && !changeFailed && errsCopy.length === 0;
      var tEnd = (window.performance && performance.now) ? performance.now() : Date.now();

      post({
        channel: CFG.channel,
        type: "turn_done",
        runId: CFG.runId,
        scenarioId: CFG.scenarioId,
        turnResult: {
          turnId: turn.id,
          turnIndex: index,
          status: passed ? "pass" : "fail",
          durationMs: Math.max(1, Math.round(tEnd - tStart)),
          appliedInputs: applied,
          clickedFound: clickedFound,
          matchedTerms: matched,
          missingTerms: missing,
          forbiddenHits: forbiddenHits,
          missingRetained: missingRetained,
          changedFromPrevious: changed,
          consoleErrors: errsCopy,
          outputSnippet: normalized.slice(0, 420)
        }
      });

      var nextFailed = anyFailed || !passed;
      if (!passed && CFG.stopOnFailure) {
        for (var s = index + 1; s < CFG.turns.length; s++) {
          post({
            channel: CFG.channel,
            type: "turn_done",
            runId: CFG.runId,
            scenarioId: CFG.scenarioId,
            turnResult: {
              turnId: CFG.turns[s].id,
              turnIndex: s,
              status: "skipped",
              appliedInputs: [],
              matchedTerms: [],
              missingTerms: [],
              forbiddenHits: [],
              missingRetained: [],
              consoleErrors: [],
              outputSnippet: ""
            }
          });
        }
        var stopEnd = (window.performance && performance.now) ? performance.now() : Date.now();
        post({
          channel: CFG.channel,
          type: "scenario_done",
          runId: CFG.runId,
          scenarioId: CFG.scenarioId,
          status: "fail",
          durationMs: Math.max(1, Math.round(stopEnd - scenarioStart))
        });
        return;
      }

      executeTurn(index + 1, normalized, nextFailed);
    }, turn.delayMs);
  }

  function start(){
    setTimeout(function(){
      executeTurn(0, getNormalizedText(), false);
    }, 90);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
</script>`;

  if (/<\/body>/i.test(appHtml)) {
    return appHtml.replace(/<\/body>/i, () => `${harness}</body>`);
  }
  return `${appHtml}\n${harness}`;
}

export function exportMultiTurnReportJson(
  appName: string,
  scenarios: MultiTurnScenario[],
  results: Record<string, ScenarioRunResult>,
): string {
  const filename = `${appName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 36) || "app"}-multiturn-report.json`;
  const allTurns = scenarios.flatMap((s) => {
    const r = results[s.id];
    return r ? r.turnResults : [];
  });
  const passedTurns = allTurns.filter((t) => t.status === "pass").length;
  const executedTurns = allTurns.filter((t) => t.status === "pass" || t.status === "fail").length;

  const payload = {
    appName,
    suiteType: "multi-turn-dialogue",
    exportedAt: new Date().toISOString(),
    summary: {
      totalScenarios: scenarios.length,
      passedScenarios: scenarios.filter((s) => results[s.id]?.status === "pass").length,
      failedScenarios: scenarios.filter((s) => results[s.id]?.status === "fail").length,
      executedTurns,
      passedTurns,
      robustnessScore: executedTurns > 0 ? Math.round((passedTurns / executedTurns) * 100) : null,
    },
    scenarios: scenarios.map((s) => ({
      ...s,
      result: results[s.id] || null,
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}
