export type AppAnalyticsEventType =
  | "build"
  | "refine"
  | "template_load"
  | "launch"
  | "preview_reload"
  | "batch_test"
  | "multiturn_test"
  | "restore"
  | "code_edit"
  | "export_zip"
  | "export_html"
  | "copy_code";

export interface AppAnalyticsEvent {
  id: string;
  appId: string;
  appName: string;
  kind: "app" | "website";
  type: AppAnalyticsEventType;
  timestamp: number;
  durationMs?: number;
  htmlBytes?: number;
  exportBytes?: number;
  success: boolean;
}

const ANALYTICS_KEY = "samvaad_builder_analytics_v1";
const MAX_EVENTS = 500;

export function loadAnalyticsEvents(): AppAnalyticsEvent[] {
  try {
    const raw = localStorage.getItem(ANALYTICS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AppAnalyticsEvent[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAnalyticsEvents(events: AppAnalyticsEvent[]): void {
  try {
    localStorage.setItem(ANALYTICS_KEY, JSON.stringify(events.slice(0, MAX_EVENTS)));
  } catch {
    // Ignore storage quota failures gracefully
  }
}

export function createAnalyticsEvent(
  input: Omit<AppAnalyticsEvent, "id" | "timestamp"> & { timestamp?: number },
): AppAnalyticsEvent {
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: input.timestamp ?? Date.now(),
    ...input,
  };
}

export function recordAnalyticsEvent(
  input: Omit<AppAnalyticsEvent, "id" | "timestamp">,
): AppAnalyticsEvent[] {
  const next = [createAnalyticsEvent(input), ...loadAnalyticsEvents()].slice(0, MAX_EVENTS);
  saveAnalyticsEvents(next);
  return next;
}

export function clearAnalyticsEvents(): void {
  try {
    localStorage.removeItem(ANALYTICS_KEY);
  } catch {
    // Ignore
  }
}

export function isExportEvent(type: AppAnalyticsEventType): boolean {
  return type === "export_zip" || type === "export_html" || type === "copy_code";
}

export function isExecutionEvent(type: AppAnalyticsEventType): boolean {
  return (
    type === "build" ||
    type === "refine" ||
    type === "template_load" ||
    type === "launch" ||
    type === "preview_reload" ||
    type === "batch_test" ||
    type === "multiturn_test" ||
    type === "restore" ||
    type === "code_edit"
  );
}

export function formatDuration(ms?: number): string {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return "—";
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function getEventLabel(type: AppAnalyticsEventType): string {
  switch (type) {
    case "build":
      return "AI build";
    case "refine":
      return "AI refine";
    case "template_load":
      return "Template load";
    case "launch":
      return "Live launch";
    case "preview_reload":
      return "Preview run";
    case "batch_test":
      return "Batch test";
    case "multiturn_test":
      return "Multi-turn test";
    case "restore":
      return "Version revert";
    case "code_edit":
      return "Code edit";
    case "export_zip":
      return "Export ZIP";
    case "export_html":
      return "Export HTML";
    case "copy_code":
      return "Copy code";
  }
}

function escapeCsvCell(value: string | number | boolean | undefined): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportAnalyticsCsv(events: AppAnalyticsEvent[]): string {
  const header = [
    "timestamp_iso",
    "event_type",
    "kind",
    "app_id",
    "app_name",
    "success",
    "duration_ms",
    "html_bytes",
    "export_bytes",
  ].join(",");

  const rows = events.map((ev) =>
    [
      new Date(ev.timestamp).toISOString(),
      ev.type,
      ev.kind,
      ev.appId,
      ev.appName,
      ev.success,
      ev.durationMs ?? "",
      ev.htmlBytes ?? "",
      ev.exportBytes ?? "",
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  const csv = [header, ...rows].join("\n");
  const filename = `samvaad-builder-analytics-${new Date().toISOString().split("T")[0]}.csv`;
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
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

export function exportAnalyticsJson(events: AppAnalyticsEvent[]): string {
  const filename = `samvaad-builder-analytics-${new Date().toISOString().split("T")[0]}.json`;
  const payload = {
    exportedAt: new Date().toISOString(),
    totalEvents: events.length,
    events,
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

export function getUtf8Bytes(text: string): number {
  return new Blob([text]).size;
}
