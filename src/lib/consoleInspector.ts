export type ConsoleLevel = "log" | "info" | "warn" | "error";

export interface PreviewConsoleEntry {
  id: string;
  level: ConsoleLevel;
  message: string;
  timestamp: number;
  source?: string;
}

export const PREVIEW_CONSOLE_SOURCE = "samvaad-preview-console";

const BRIDGE_SCRIPT = `<script>(function(){
  if (window.__samvaadConsolePatched) return;
  window.__samvaadConsolePatched = true;
  function fmt(v){
    try {
      if (v instanceof Error) return v.stack || (v.name + ": " + v.message);
      if (typeof v === "object" && v !== null) return JSON.stringify(v, null, 0).slice(0, 800);
      return String(v).slice(0, 800);
    } catch (_) {
      return String(v);
    }
  }
  function send(level, args, src){
    try {
      var msg = Array.prototype.map.call(args, fmt).join(" ").slice(0, 1200);
      parent.postMessage({
        source: "${PREVIEW_CONSOLE_SOURCE}",
        level: level,
        message: msg,
        timestamp: Date.now(),
        originSource: src || ""
      }, "*");
    } catch (_) {}
  }
  ["log","info","warn","error"].forEach(function(level){
    var orig = console[level];
    console[level] = function(){
      send(level, arguments, "console." + level);
      if (typeof orig === "function") return orig.apply(console, arguments);
    };
  });
  window.addEventListener("error", function(e){
    var detail = e.message || "Runtime error";
    if (e.lineno) detail += " (line " + e.lineno + (e.colno ? ":" + e.colno : "") + ")";
    send("error", [detail], "window.onerror");
  });
  window.addEventListener("unhandledrejection", function(e){
    var r = e.reason;
    send("error", ["Unhandled promise rejection: " + fmt(r)], "unhandledrejection");
  });
})();</script>`;

/**
 * Injects the lightweight console bridge strictly into a preview-only copy
 * of generated HTML so saved and published HTML remain completely clean.
 */
export function injectConsoleBridge(html: string): string {
  const raw = html || "";
  if (/<head[^>]*>/i.test(raw)) {
    return raw.replace(/<head[^>]*>/i, (match) => `${match}${BRIDGE_SCRIPT}`);
  }
  if (/<html[^>]*>/i.test(raw)) {
    return raw.replace(/<html[^>]*>/i, (match) => `${match}<head>${BRIDGE_SCRIPT}</head>`);
  }
  return `${BRIDGE_SCRIPT}${raw}`;
}
