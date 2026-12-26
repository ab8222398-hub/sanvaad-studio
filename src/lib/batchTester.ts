export interface TestInputEntry {
  selector: string;
  value: string;
}

export interface AppTestCase {
  id: string;
  name: string;
  enabled: boolean;
  inputs: TestInputEntry[];
  clickSelector?: string;
  expectContains?: string; // Multiple assertions separated by "|"
  expectNotContains?: string; // Multiple forbidden terms separated by "|"
}

export type TestRunStatus = "idle" | "running" | "pass" | "fail" | "error";

export interface AppTestResult {
  caseId: string;
  status: TestRunStatus;
  durationMs?: number;
  appliedInputs: Array<{ selector: string; found: boolean; value: string }>;
  clickedFound?: boolean;
  matchedTerms: string[];
  missingTerms: string[];
  forbiddenHits: string[];
  consoleErrors: string[];
  outputSnippet: string;
  error?: string;
}

export interface DiscoveredElement {
  selector: string;
  label: string;
  tag: "input" | "select" | "textarea" | "button";
  inputType?: string;
  defaultValue?: string;
}

const TESTS_STORAGE_KEY = "samvaad_app_tests_v1";
export const TEST_CHANNEL = "samvaad-batch-test-result";

function makeCaseId(): string {
  return `tc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function loadAllTestSuites(): Record<string, AppTestCase[]> {
  try {
    const raw = localStorage.getItem(TESTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AppTestCase[]>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function loadTestSuite(appId: string): AppTestCase[] | null {
  const all = loadAllTestSuites();
  const suite = all[appId];
  return Array.isArray(suite) && suite.length > 0 ? suite : null;
}

export function saveTestSuite(appId: string, cases: AppTestCase[]): void {
  try {
    const all = loadAllTestSuites();
    all[appId] = cases.slice(0, 30);
    localStorage.setItem(TESTS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function discoverInteractiveElements(html: string): DiscoveredElement[] {
  if (typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const seen = new Set<string>();
  const out: DiscoveredElement[] = [];

  const getLabelFor = (el: Element): string => {
    const id = el.getAttribute("id");
    if (id) {
      const label = doc.querySelector(`label[for="${CSS.escape(id)}"]`);
      if (label?.textContent?.trim()) return label.textContent.trim().slice(0, 36);
    }
    const aria = el.getAttribute("aria-label");
    if (aria?.trim()) return aria.trim().slice(0, 36);
    const placeholder = el.getAttribute("placeholder");
    if (placeholder?.trim()) return placeholder.trim().slice(0, 36);
    if (el.tagName.toLowerCase() === "button" && el.textContent?.trim()) {
      return el.textContent.trim().slice(0, 36);
    }
    if (id) return id;
    const name = el.getAttribute("name");
    if (name) return name;
    return el.tagName.toLowerCase();
  };

  const makeSelector = (el: Element): string | null => {
    const id = el.getAttribute("id");
    if (id && /^[a-zA-Z0-9_-]+$/.test(id)) return `#${id}`;
    const name = el.getAttribute("name");
    const tag = el.tagName.toLowerCase();
    if (name && /^[a-zA-Z0-9_-]+$/.test(name)) return `${tag}[name="${name}"]`;
    return null;
  };

  doc.querySelectorAll("input, select, textarea, button").forEach((el) => {
    const selector = makeSelector(el);
    if (!selector || seen.has(selector)) return;
    const tag = el.tagName.toLowerCase() as DiscoveredElement["tag"];
    const type = el.getAttribute("type")?.toLowerCase() || undefined;
    if (tag === "input" && (type === "hidden" || type === "file" || type === "submit")) return;
    seen.add(selector);

    let defaultValue = "";
    if (tag === "select") {
      const selected = el.querySelector("option[selected]") || el.querySelector("option");
      defaultValue = selected?.getAttribute("value") || selected?.textContent?.trim() || "";
    } else if (tag === "input" && (type === "checkbox" || type === "radio")) {
      defaultValue = el.hasAttribute("checked") ? "true" : "false";
    } else if (tag !== "button") {
      defaultValue = el.getAttribute("value") || el.textContent?.trim() || "";
    }

    out.push({
      selector,
      label: getLabelFor(el),
      tag,
      inputType: type,
      defaultValue,
    });
  });

  return out.slice(0, 24);
}

export function generateStarterTestCases(appName: string, html: string): AppTestCase[] {
  const lower = appName.toLowerCase();

  // Tailored ready-to-run suites for built-in Indian templates
  if (lower.includes("upi") && html.includes('id="amount"')) {
    return [
      {
        id: makeCaseId(),
        name: "₹2,450 · 5% GST · 4 friends",
        enabled: true,
        inputs: [
          { selector: "#amount", value: "2450" },
          { selector: "#gst", value: "5" },
          { selector: "#tip", value: "5" },
          { selector: "#people", value: "4" },
          { selector: "#roundUp", value: "true" },
        ],
        expectContains: "₹680 | upi://pay",
        expectNotContains: "NaN | undefined",
      },
      {
        id: makeCaseId(),
        name: "High-value ₹1,20,000 limit warning",
        enabled: true,
        inputs: [
          { selector: "#amount", value: "120000" },
          { selector: "#gst", value: "18" },
          { selector: "#tip", value: "0" },
          { selector: "#people", value: "1" },
        ],
        expectContains: "UPI limit | ₹1,41,600",
        expectNotContains: "NaN | undefined",
      },
      {
        id: makeCaseId(),
        name: "Zero amount edge case",
        enabled: true,
        inputs: [
          { selector: "#amount", value: "0" },
          { selector: "#people", value: "2" },
        ],
        expectContains: "₹0",
        expectNotContains: "NaN | Infinity | undefined",
      },
    ];
  }

  if (lower.includes("home loan") && html.includes('id="amt"')) {
    return [
      {
        id: makeCaseId(),
        name: "₹50L @ 8.5% for 20 yrs",
        enabled: true,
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
        id: makeCaseId(),
        name: "₹1Cr with ₹2L yearly prepayment",
        enabled: true,
        inputs: [
          { selector: "#amt", value: "10000000" },
          { selector: "#rate", value: "9" },
          { selector: "#ten", value: "25" },
          { selector: "#pre", value: "200000" },
        ],
        expectContains: "Prepayment impact | save",
        expectNotContains: "NaN | undefined",
      },
    ];
  }

  if (lower.includes("news") && html.includes('id="search"')) {
    return [
      {
        id: makeCaseId(),
        name: "Search 'Bengaluru' story",
        enabled: true,
        inputs: [{ selector: "#search", value: "Bengaluru" }],
        expectContains: "Digital Public Infrastructure",
        expectNotContains: "No matching stories",
      },
      {
        id: makeCaseId(),
        name: "Search unmatched keyword",
        enabled: true,
        inputs: [{ selector: "#search", value: "zzznomatch999" }],
        expectContains: "No matching stories",
        expectNotContains: "undefined",
      },
    ];
  }

  if (lower.includes("gst invoice") && html.includes('id="taxMode"')) {
    return [
      {
        id: makeCaseId(),
        name: "Intra-state CGST + SGST mode",
        enabled: true,
        inputs: [{ selector: "#taxMode", value: "intra" }],
        expectContains: "CGST | SGST | Eighty Two Thousand Six Hundred",
        expectNotContains: "NaN | undefined",
      },
      {
        id: makeCaseId(),
        name: "Inter-state IGST mode",
        enabled: true,
        inputs: [{ selector: "#taxMode", value: "inter" }],
        expectContains: "IGST | ₹12,600.00",
        expectNotContains: "NaN | undefined",
      },
    ];
  }

  // Generic smart auto-generation from parsed DOM elements
  const discovered = discoverInteractiveElements(html);
  const editable = discovered.filter((d) => d.tag !== "button").slice(0, 4);
  const primaryButton = discovered.find((d) => d.tag === "button");

  const baselineInputs: TestInputEntry[] = editable.map((d) => ({
    selector: d.selector,
    value: d.defaultValue || (d.inputType === "number" ? "100" : "Sample"),
  }));

  const stressInputs: TestInputEntry[] = editable.map((d) => ({
    selector: d.selector,
    value:
      d.inputType === "number" || d.inputType === "range"
        ? "5000"
        : d.inputType === "checkbox"
        ? "true"
        : d.defaultValue || "Test input",
  }));

  const zeroInputs: TestInputEntry[] = editable.map((d) => ({
    selector: d.selector,
    value:
      d.inputType === "number" || d.inputType === "range"
        ? "0"
        : d.inputType === "checkbox"
        ? "false"
        : "",
  }));

  if (editable.length === 0) {
    return [
      {
        id: makeCaseId(),
        name: "Initial render health check",
        enabled: true,
        inputs: [],
        expectContains: "",
        expectNotContains: "NaN | undefined",
      },
    ];
  }

  return [
    {
      id: makeCaseId(),
      name: "Default / baseline input",
      enabled: true,
      inputs: baselineInputs,
      clickSelector: primaryButton?.selector,
      expectContains: "",
      expectNotContains: "NaN | undefined",
    },
    {
      id: makeCaseId(),
      name: "High / alternate value test",
      enabled: true,
      inputs: stressInputs,
      clickSelector: primaryButton?.selector,
      expectContains: "",
      expectNotContains: "NaN | undefined",
    },
    {
      id: makeCaseId(),
      name: "Zero / empty boundary check",
      enabled: true,
      inputs: zeroInputs,
      clickSelector: primaryButton?.selector,
      expectContains: "",
      expectNotContains: "NaN | Infinity | undefined",
    },
  ];
}

export function splitTerms(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Safely instruments generated HTML with an isolated postMessage test harness
 * without granting allow-same-origin access.
 */
export function buildInstrumentedTestHtml(
  appHtml: string,
  runId: string,
  testCase: AppTestCase,
): string {
  // Escape closing script tags inside JSON payload to prevent breaking out of <script>.
  const payloadJson = JSON.stringify({
    channel: TEST_CHANNEL,
    runId,
    caseId: testCase.id,
    inputs: testCase.inputs,
    clickSelector: testCase.clickSelector || "",
    expectTerms: splitTerms(testCase.expectContains),
    forbiddenTerms: splitTerms(testCase.expectNotContains),
  }).replace(/<\/script/gi, "<\\/script");

  const harness = `<script>
(function(){
  var CFG = ${payloadJson};
  var started = (window.performance && performance.now) ? performance.now() : Date.now();
  var errs = [];
  window.addEventListener("error", function(ev){
    errs.push(String(ev.message || "Runtime error"));
  });
  window.addEventListener("unhandledrejection", function(ev){
    errs.push(String((ev.reason && ev.reason.message) || ev.reason || "Unhandled promise rejection"));
  });
  var origErr = console.error;
  console.error = function(){
    try {
      var parts = [];
      for (var i = 0; i < arguments.length; i++) parts.push(String(arguments[i]));
      errs.push(parts.join(" ").slice(0, 220));
    } catch (_) {}
    if (origErr) origErr.apply(console, arguments);
  };

  function post(result){
    try { window.parent.postMessage(result, "*"); } catch (_) {}
  }

  function applyInput(item){
    var el = null;
    try { el = document.querySelector(item.selector); } catch (_) { el = null; }
    if (!el) return { selector: item.selector, found: false, value: item.value };
    var tag = (el.tagName || "").toLowerCase();
    var type = (el.getAttribute && el.getAttribute("type") || "").toLowerCase();
    if (tag === "input" && (type === "checkbox" || type === "radio")) {
      var want = String(item.value).toLowerCase() === "true" || item.value === "1" || item.value === "on";
      el.checked = want;
    } else {
      el.value = item.value;
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return { selector: item.selector, found: true, value: item.value };
  }

  function run(){
    setTimeout(function(){
      var applied = [];
      for (var i = 0; i < CFG.inputs.length; i++) {
        var entry = CFG.inputs[i];
        if (!entry || !entry.selector) continue;
        applied.push(applyInput(entry));
      }
      var clickedFound = undefined;
      if (CFG.clickSelector) {
        var btn = null;
        try { btn = document.querySelector(CFG.clickSelector); } catch (_) {}
        clickedFound = !!btn;
        if (btn && typeof btn.click === "function") btn.click();
      }
      setTimeout(function(){
        var rawText = (document.body && document.body.innerText) ? document.body.innerText : "";
        var normalized = rawText.replace(/\\s+/g, " ").trim();
        var lower = normalized.toLowerCase();
        var matched = [];
        var missing = [];
        for (var a = 0; a < CFG.expectTerms.length; a++) {
          var term = CFG.expectTerms[a];
          if (lower.indexOf(term.toLowerCase()) !== -1) matched.push(term);
          else missing.push(term);
        }
        var forbiddenHits = [];
        for (var f = 0; f < CFG.forbiddenTerms.length; f++) {
          var fTerm = CFG.forbiddenTerms[f];
          // Whole-word check for NaN/undefined so words like "banana" or "financial" don't false-positive.
          var escaped = fTerm.replace(/[.*+?^$\{}()|[\\]\\\\]/g, "\\\\$&");
          var re = /^[a-z0-9]+$/i.test(fTerm) ? new RegExp("\\\\b" + escaped + "\\\\b", "i") : new RegExp(escaped, "i");
          if (re.test(normalized)) forbiddenHits.push(fTerm);
        }
        var ended = (window.performance && performance.now) ? performance.now() : Date.now();
        var inputFailed = applied.some(function(x){ return !x.found; });
        var passed = !inputFailed && clickedFound !== false && missing.length === 0 && forbiddenHits.length === 0 && errs.length === 0;
        post({
          channel: CFG.channel,
          runId: CFG.runId,
          caseId: CFG.caseId,
          status: passed ? "pass" : "fail",
          durationMs: Math.max(1, Math.round(ended - started)),
          appliedInputs: applied,
          clickedFound: clickedFound,
          matchedTerms: matched,
          missingTerms: missing,
          forbiddenHits: forbiddenHits,
          consoleErrors: errs.slice(0, 6),
          outputSnippet: normalized.slice(0, 500)
        });
      }, 160);
    }, 80);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", run);
  } else {
    run();
  }
})();
</script>`;

  if (/<\/body>/i.test(appHtml)) {
    return appHtml.replace(/<\/body>/i, () => `${harness}</body>`);
  }
  return `${appHtml}\n${harness}`;
}

export function exportTestReportJson(
  appName: string,
  cases: AppTestCase[],
  results: Record<string, AppTestResult>,
): string {
  const filename = `${appName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 36) || "app"}-test-report.json`;
  const payload = {
    appName,
    exportedAt: new Date().toISOString(),
    summary: {
      total: cases.length,
      passed: cases.filter((c) => results[c.id]?.status === "pass").length,
      failed: cases.filter((c) => results[c.id]?.status === "fail").length,
      errors: cases.filter((c) => results[c.id]?.status === "error").length,
    },
    cases: cases.map((c) => ({
      ...c,
      result: results[c.id] || null,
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
