import type { GeneratedApp } from "../types";

export type CheckpointSource =
  | "build"
  | "refine"
  | "template"
  | "manual"
  | "restore"
  | "snapshot";

export interface AppCheckpoint {
  id: string;
  appId: string;
  version: number;
  label: string;
  prompt?: string;
  summary?: string;
  name: string;
  description: string;
  tags?: string[];
  html: string;
  htmlBytes: number;
  lineCount: number;
  source: CheckpointSource;
  pinned?: boolean;
  createdAt: number;
}

export interface DiffLine {
  type: "same" | "add" | "del";
  text: string;
  oldLine?: number;
  newLine?: number;
}

export interface DiffResult {
  added: number;
  removed: number;
  truncated: boolean;
  lines: DiffLine[];
}

const CHECKPOINTS_KEY = "samvaad_app_checkpoints_v1";
const MAX_CHECKPOINTS_PER_APP = 25;
const MAX_TOTAL_CHECKPOINTS = 120;
const MAX_DIFF_LINES_FOR_LCS = 600;

function makeCheckpointId(): string {
  return `cp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function utf8ByteLength(str: string): number {
  try {
    return new TextEncoder().encode(str).length;
  } catch {
    return str.length;
  }
}

export function countLines(text: string): number {
  if (!text) return 0;
  return text.split(/\r?\n/).length;
}

export function getCheckpointSourceLabel(source: CheckpointSource): string {
  switch (source) {
    case "build":
      return "Build";
    case "refine":
      return "Refine";
    case "template":
      return "Template";
    case "manual":
      return "Checkpoint";
    case "restore":
      return "Restored";
    case "snapshot":
      return "Backup";
  }
}

export function loadAllCheckpoints(): Record<string, AppCheckpoint[]> {
  try {
    const raw = localStorage.getItem(CHECKPOINTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AppCheckpoint[]>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function pruneMap(
  map: Record<string, AppCheckpoint[]>,
  targetTotal: number,
): Record<string, AppCheckpoint[]> {
  const next: Record<string, AppCheckpoint[]> = {};
  const allEntries: { appId: string; cp: AppCheckpoint }[] = [];

  for (const [appId, list] of Object.entries(map)) {
    if (!Array.isArray(list) || list.length === 0) continue;
    next[appId] = [...list].sort((a, b) => b.createdAt - a.createdAt);
    for (const cp of next[appId]) {
      allEntries.push({ appId, cp });
    }
  }

  // First enforce per-app limit (prefer keeping pinned checkpoints)
  for (const [appId, list] of Object.entries(next)) {
    if (list.length <= MAX_CHECKPOINTS_PER_APP) continue;
    const pinned = list.filter((c) => c.pinned);
    const unpinned = list.filter((c) => !c.pinned);
    const keepUnpinned = Math.max(0, MAX_CHECKPOINTS_PER_APP - pinned.length);
    next[appId] = [...pinned, ...unpinned.slice(0, keepUnpinned)].sort(
      (a, b) => b.createdAt - a.createdAt,
    );
  }

  // Then enforce global cap by dropping oldest unpinned checkpoints
  let count = Object.values(next).reduce((sum, arr) => sum + arr.length, 0);
  if (count > targetTotal) {
    const removable = Object.entries(next)
      .flatMap(([appId, list]) =>
        list
          .filter((cp) => !cp.pinned)
          .map((cp) => ({ appId, id: cp.id, createdAt: cp.createdAt })),
      )
      .sort((a, b) => a.createdAt - b.createdAt);

    const dropIds = new Set<string>();
    for (const item of removable) {
      if (count <= targetTotal) break;
      dropIds.add(`${item.appId}::${item.id}`);
      count -= 1;
    }

    for (const appId of Object.keys(next)) {
      next[appId] = next[appId].filter((cp) => !dropIds.has(`${appId}::${cp.id}`));
      if (next[appId].length === 0) delete next[appId];
    }
  }

  return next;
}

function persistAllCheckpoints(map: Record<string, AppCheckpoint[]>): boolean {
  let working = pruneMap(map, MAX_TOTAL_CHECKPOINTS);
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      localStorage.setItem(CHECKPOINTS_KEY, JSON.stringify(working));
      return true;
    } catch {
      const currentTotal = Object.values(working).reduce((sum, arr) => sum + arr.length, 0);
      if (currentTotal <= 2) return false;
      working = pruneMap(working, Math.max(1, Math.floor(currentTotal * 0.7)));
    }
  }
  return false;
}

export function loadAppCheckpoints(appId: string): AppCheckpoint[] {
  const all = loadAllCheckpoints();
  const list = all[appId];
  if (!Array.isArray(list)) return [];
  return [...list].sort((a, b) => b.createdAt - a.createdAt || b.version - a.version);
}

function summarizeLabel(raw: string | undefined, fallback: string): string {
  const cleaned = (raw || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return fallback;
  return cleaned.length > 52 ? `${cleaned.slice(0, 49)}...` : cleaned;
}

export interface SaveCheckpointOptions {
  label?: string;
  prompt?: string;
  summary?: string;
  source: CheckpointSource;
  force?: boolean;
  pinned?: boolean;
}

export function saveAppCheckpoint(
  app: GeneratedApp,
  opts: SaveCheckpointOptions,
): { checkpoints: AppCheckpoint[]; saved: AppCheckpoint | null; persisted: boolean } {
  const all = loadAllCheckpoints();
  const existing = Array.isArray(all[app.id])
    ? [...all[app.id]].sort((a, b) => b.createdAt - a.createdAt || b.version - a.version)
    : [];

  const latest = existing[0];
  if (
    !opts.force &&
    latest &&
    latest.html === app.html &&
    latest.name === app.name &&
    latest.description === app.description
  ) {
    return { checkpoints: existing, saved: null, persisted: true };
  }

  const maxVersion = existing.reduce((m, c) => Math.max(m, c.version || 0), 0);
  const nextVersion = maxVersion + 1;
  const fallbackLabel =
    opts.source === "build"
      ? "Initial build"
      : opts.source === "template"
      ? "Template baseline"
      : opts.source === "manual"
      ? `Checkpoint v${nextVersion}`
      : opts.source === "snapshot"
      ? "Pre-revert backup"
      : opts.source === "restore"
      ? "Restored version"
      : `Update v${nextVersion}`;

  const checkpoint: AppCheckpoint = {
    id: makeCheckpointId(),
    appId: app.id,
    version: nextVersion,
    label: summarizeLabel(opts.label || opts.prompt, fallbackLabel),
    prompt: opts.prompt,
    summary: opts.summary,
    name: app.name,
    description: app.description,
    tags: app.tags ? [...app.tags] : undefined,
    html: app.html,
    htmlBytes: utf8ByteLength(app.html),
    lineCount: countLines(app.html),
    source: opts.source,
    pinned: Boolean(opts.pinned),
    createdAt: Date.now(),
  };

  all[app.id] = [checkpoint, ...existing];
  const persisted = persistAllCheckpoints(all);
  return {
    checkpoints: loadAppCheckpoints(app.id),
    saved: checkpoint,
    persisted,
  };
}

/**
 * Ensures older apps saved before version history existed get a baseline checkpoint
 * before subsequent refinements overwrite their HTML.
 */
export function ensureBaselineCheckpoint(app: GeneratedApp): AppCheckpoint[] {
  const existing = loadAppCheckpoints(app.id);
  if (existing.length > 0) return existing;
  const lastRev = app.revisions[app.revisions.length - 1];
  const { checkpoints } = saveAppCheckpoint(app, {
    label: lastRev?.prompt ? summarizeLabel(lastRev.prompt, "Saved baseline") : "Saved baseline",
    prompt: lastRev?.prompt,
    summary: lastRev?.summary || "Captured current saved version",
    source: "build",
    force: true,
  });
  return checkpoints;
}

export function renameCheckpoint(
  appId: string,
  checkpointId: string,
  label: string,
): AppCheckpoint[] {
  const trimmed = label.trim();
  if (!trimmed) return loadAppCheckpoints(appId);
  const all = loadAllCheckpoints();
  const list = all[appId];
  if (!Array.isArray(list)) return [];
  all[appId] = list.map((cp) =>
    cp.id === checkpointId ? { ...cp, label: summarizeLabel(trimmed, cp.label) } : cp,
  );
  persistAllCheckpoints(all);
  return loadAppCheckpoints(appId);
}

export function togglePinCheckpoint(appId: string, checkpointId: string): AppCheckpoint[] {
  const all = loadAllCheckpoints();
  const list = all[appId];
  if (!Array.isArray(list)) return [];
  all[appId] = list.map((cp) =>
    cp.id === checkpointId ? { ...cp, pinned: !cp.pinned } : cp,
  );
  persistAllCheckpoints(all);
  return loadAppCheckpoints(appId);
}

export function deleteCheckpoint(appId: string, checkpointId: string): AppCheckpoint[] {
  const all = loadAllCheckpoints();
  const list = all[appId];
  if (!Array.isArray(list)) return [];
  const next = list.filter((cp) => cp.id !== checkpointId);
  if (next.length === 0) {
    delete all[appId];
  } else {
    all[appId] = next;
  }
  persistAllCheckpoints(all);
  return next.sort((a, b) => b.createdAt - a.createdAt || b.version - a.version);
}

export function deleteAllCheckpointsForApp(appId: string): void {
  const all = loadAllCheckpoints();
  if (!(appId in all)) return;
  delete all[appId];
  persistAllCheckpoints(all);
}

/**
 * Computes a readable unified line diff between two HTML snapshots.
 * Uses prefix/suffix trimming + bounded LCS so even large single-file apps diff instantaneously.
 */
export function computeHtmlDiff(oldHtml: string, newHtml: string): DiffResult {
  if (oldHtml === newHtml) {
    return { added: 0, removed: 0, truncated: false, lines: [] };
  }

  const a = oldHtml.split(/\r?\n/);
  const b = newHtml.split(/\r?\n/);

  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start += 1;
  }

  let endA = a.length - 1;
  let endB = b.length - 1;
  while (endA >= start && endB >= start && a[endA] === b[endB]) {
    endA -= 1;
    endB -= 1;
  }

  const midA = a.slice(start, endA + 1);
  const midB = b.slice(start, endB + 1);

  const lines: DiffLine[] = [];
  let added = 0;
  let removed = 0;
  let truncated = false;

  // Include small leading context
  const leadStart = Math.max(0, start - 2);
  for (let i = leadStart; i < start; i += 1) {
    lines.push({ type: "same", text: a[i], oldLine: i + 1, newLine: i + 1 });
  }

  if (midA.length <= MAX_DIFF_LINES_FOR_LCS && midB.length <= MAX_DIFF_LINES_FOR_LCS) {
    const m = midA.length;
    const n = midB.length;
    const width = n + 1;
    const dp = new Uint16Array((m + 1) * width);

    for (let i = m - 1; i >= 0; i -= 1) {
      for (let j = n - 1; j >= 0; j -= 1) {
        if (midA[i] === midB[j]) {
          dp[i * width + j] = dp[(i + 1) * width + (j + 1)] + 1;
        } else {
          const down = dp[(i + 1) * width + j];
          const right = dp[i * width + (j + 1)];
          dp[i * width + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midA[i] === midB[j]) {
        lines.push({
          type: "same",
          text: midA[i],
          oldLine: start + i + 1,
          newLine: start + j + 1,
        });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * width + j] >= dp[i * width + (j + 1)]) {
        lines.push({ type: "del", text: midA[i], oldLine: start + i + 1 });
        removed += 1;
        i += 1;
      } else {
        lines.push({ type: "add", text: midB[j], newLine: start + j + 1 });
        added += 1;
        j += 1;
      }
    }
    while (i < m) {
      lines.push({ type: "del", text: midA[i], oldLine: start + i + 1 });
      removed += 1;
      i += 1;
    }
    while (j < n) {
      lines.push({ type: "add", text: midB[j], newLine: start + j + 1 });
      added += 1;
      j += 1;
    }
  } else {
    truncated = true;
    const cap = 200;
    for (let i = 0; i < Math.min(midA.length, cap); i += 1) {
      lines.push({ type: "del", text: midA[i], oldLine: start + i + 1 });
    }
    removed = midA.length;
    for (let j = 0; j < Math.min(midB.length, cap); j += 1) {
      lines.push({ type: "add", text: midB[j], newLine: start + j + 1 });
    }
    added = midB.length;
  }

  // Include small trailing context
  const trailEnd = Math.min(a.length, endA + 3);
  for (let i = endA + 1; i < trailEnd; i += 1) {
    const offset = i - (endA + 1);
    lines.push({
      type: "same",
      text: a[i],
      oldLine: i + 1,
      newLine: endB + 2 + offset,
    });
  }

  // Collapse long unchanged interior runs so diff stays concise and readable
  const compact: DiffLine[] = [];
  let sameStreak = 0;
  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx];
    if (line.type === "same") {
      const nextChangeSoon = lines
        .slice(idx + 1, idx + 3)
        .some((l) => l.type !== "same");
      const prevChangeRecent = sameStreak < 2;
      if (prevChangeRecent || nextChangeSoon) {
        compact.push(line);
      }
      sameStreak += 1;
    } else {
      sameStreak = 0;
      compact.push(line);
    }
  }

  return { added, removed, truncated, lines: compact };
}

export function exportCheckpointsJson(
  appName: string,
  checkpoints: AppCheckpoint[],
): string {
  const filename = `${
    appName.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 36) || "app"
  }-version-history.json`;
  const payload = {
    appName,
    exportedAt: new Date().toISOString(),
    totalCheckpoints: checkpoints.length,
    checkpoints: checkpoints.map((cp) => ({
      version: cp.version,
      label: cp.label,
      source: cp.source,
      pinned: Boolean(cp.pinned),
      prompt: cp.prompt,
      summary: cp.summary,
      name: cp.name,
      htmlBytes: cp.htmlBytes,
      lineCount: cp.lineCount,
      createdAt: new Date(cp.createdAt).toISOString(),
      html: cp.html,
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
