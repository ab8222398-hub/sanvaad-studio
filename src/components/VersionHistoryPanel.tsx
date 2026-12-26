import { useEffect, useMemo, useState } from "react";
import {
  BookmarkPlus,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  GitCompareArrows,
  History,
  Pin,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { formatBytes } from "../lib/analytics";
import {
  computeHtmlDiff,
  exportCheckpointsJson,
  getCheckpointSourceLabel,
  type AppCheckpoint,
} from "../lib/versionHistory";
import type { GeneratedApp } from "../types";

interface VersionHistoryPanelProps {
  app: GeneratedApp;
  checkpoints: AppCheckpoint[];
  onSaveCheckpoint: (label: string) => void;
  onRevertCheckpoint: (checkpoint: AppCheckpoint) => void;
  onRenameCheckpoint: (checkpointId: string, label: string) => void;
  onTogglePinCheckpoint: (checkpointId: string) => void;
  onDeleteCheckpoint: (checkpointId: string) => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

type InspectTab = "preview" | "diff" | "code";

function formatRelativeTime(ts: number): string {
  const diff = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function formatExactTime(ts: number): string {
  return new Date(ts).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function VersionHistoryPanel({
  app,
  checkpoints,
  onSaveCheckpoint,
  onRevertCheckpoint,
  onRenameCheckpoint,
  onTogglePinCheckpoint,
  onDeleteCheckpoint,
  onNotify,
}: VersionHistoryPanelProps) {
  const [selectedId, setSelectedId] = useState<string | null>(
    () => checkpoints[0]?.id ?? null,
  );
  const [inspectTab, setInspectTab] = useState<InspectTab>("preview");
  const [savingOpen, setSavingOpen] = useState(false);
  const [labelDraft, setLabelDraft] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [compareTargetId, setCompareTargetId] = useState<string>("current");
  const [diffLayout, setDiffLayout] = useState<"side" | "unified">("side");
  const [changesOnly, setChangesOnly] = useState<boolean>(true);

  // Keep selectedId valid when switching apps or deleting checkpoints
  useEffect(() => {
    if (checkpoints.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !checkpoints.some((c) => c.id === selectedId)) {
      setSelectedId(checkpoints[0].id);
    }
  }, [checkpoints, selectedId]);

  // Reset inline states when active app changes
  useEffect(() => {
    setSavingOpen(false);
    setLabelDraft("");
    setRenamingId(null);
    setConfirmDeleteId(null);
    setInspectTab("preview");
    setSelectedId(checkpoints[0]?.id ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.id]);

  const selected = useMemo(
    () => checkpoints.find((c) => c.id === selectedId) || checkpoints[0] || null,
    [checkpoints, selectedId],
  );

  const isSelectedCurrent = useMemo(() => {
    if (!selected) return false;
    return selected.html === app.html && selected.name === app.name;
  }, [selected, app.html, app.name]);

  const compareTarget = useMemo(() => {
    if (compareTargetId === "current") {
      return { id: "current", label: "Current live", html: app.html };
    }
    const found = checkpoints.find((c) => c.id === compareTargetId);
    if (found) {
      return { id: found.id, label: `v${found.version} · ${found.label}`, html: found.html };
    }
    return { id: "current", label: "Current live", html: app.html };
  }, [compareTargetId, checkpoints, app.html]);

  const diffVsCurrent = useMemo(() => {
    if (!selected) return null;
    return computeHtmlDiff(compareTarget.html, selected.html);
  }, [selected, compareTarget.html]);

  // Pair deleted and added lines into aligned left/right rows for side-by-side diff
  const sideBySideRows = useMemo(() => {
    if (!diffVsCurrent) return [];
    const lines = diffVsCurrent.lines;
    const rows: Array<{
      kind: "pair" | "gap";
      hiddenCount?: number;
      left?: { num?: number; text: string; type: "same" | "del" };
      right?: { num?: number; text: string; type: "same" | "add" };
    }> = [];
    let i = 0;
    while (i < lines.length) {
      const curr = lines[i];
      if (curr.type === "same") {
        rows.push({
          kind: "pair",
          left: { num: curr.oldLine, text: curr.text, type: "same" },
          right: { num: curr.newLine, text: curr.text, type: "same" },
        });
        i += 1;
      } else if (curr.type === "del") {
        const dels: typeof lines = [];
        const adds: typeof lines = [];
        while (i < lines.length && lines[i].type === "del") {
          dels.push(lines[i]);
          i += 1;
        }
        while (i < lines.length && lines[i].type === "add") {
          adds.push(lines[i]);
          i += 1;
        }
        const count = Math.max(dels.length, adds.length);
        for (let k = 0; k < count; k += 1) {
          rows.push({
            kind: "pair",
            left: dels[k]
              ? { num: dels[k].oldLine, text: dels[k].text, type: "del" }
              : undefined,
            right: adds[k]
              ? { num: adds[k].newLine, text: adds[k].text, type: "add" }
              : undefined,
          });
        }
      } else {
        rows.push({
          kind: "pair",
          left: undefined,
          right: { num: curr.newLine, text: curr.text, type: "add" },
        });
        i += 1;
      }
    }

    if (!changesOnly) return rows;
    const context = 2;
    const changed = new Set<number>();
    rows.forEach((r, idx) => {
      if (r.left?.type === "del" || r.right?.type === "add") {
        for (let k = Math.max(0, idx - context); k <= Math.min(rows.length - 1, idx + context); k += 1) {
          changed.add(k);
        }
      }
    });
    if (changed.size === 0) return rows;

    const compact: typeof rows = [];
    let hiddenRun = 0;
    rows.forEach((r, idx) => {
      if (changed.has(idx)) {
        if (hiddenRun > 0) {
          compact.push({ kind: "gap", hiddenCount: hiddenRun });
          hiddenRun = 0;
        }
        compact.push(r);
      } else {
        hiddenRun += 1;
      }
    });
    if (hiddenRun > 0) {
      compact.push({ kind: "gap", hiddenCount: hiddenRun });
    }
    return compact;
  }, [diffVsCurrent, changesOnly]);

  const unifiedDisplayLines = useMemo(() => {
    if (!diffVsCurrent) return [];
    const lines = diffVsCurrent.lines;
    if (!changesOnly) {
      return lines.map((line) => ({ kind: "line" as const, line }));
    }
    const context = 2;
    const keep = new Set<number>();
    lines.forEach((l, idx) => {
      if (l.type !== "same") {
        for (let k = Math.max(0, idx - context); k <= Math.min(lines.length - 1, idx + context); k += 1) {
          keep.add(k);
        }
      }
    });
    if (keep.size === 0) {
      return lines.map((line) => ({ kind: "line" as const, line }));
    }
    const out: Array<
      | { kind: "line"; line: (typeof lines)[number] }
      | { kind: "gap"; hiddenCount: number }
    > = [];
    let hiddenRun = 0;
    lines.forEach((line, idx) => {
      if (keep.has(idx)) {
        if (hiddenRun > 0) {
          out.push({ kind: "gap", hiddenCount: hiddenRun });
          hiddenRun = 0;
        }
        out.push({ kind: "line", line });
      } else {
        hiddenRun += 1;
      }
    });
    if (hiddenRun > 0) {
      out.push({ kind: "gap", hiddenCount: hiddenRun });
    }
    return out;
  }, [diffVsCurrent, changesOnly]);

  // Precompute line delta vs the previous older checkpoint in timeline
  const lineDeltas = useMemo(() => {
    const map = new Map<string, { added: number; removed: number }>();
    for (let i = 0; i < checkpoints.length; i += 1) {
      const curr = checkpoints[i];
      const prev = checkpoints[i + 1];
      if (!prev) continue;
      if (curr.html === prev.html) {
        map.set(curr.id, { added: 0, removed: 0 });
      } else {
        const d = computeHtmlDiff(prev.html, curr.html);
        map.set(curr.id, { added: d.added, removed: d.removed });
      }
    }
    return map;
  }, [checkpoints]);

  const handleCreateCheckpoint = () => {
    onSaveCheckpoint(labelDraft.trim());
    setLabelDraft("");
    setSavingOpen(false);
  };

  const handleCommitRename = () => {
    if (renamingId && renameDraft.trim()) {
      onRenameCheckpoint(renamingId, renameDraft.trim());
    }
    setRenamingId(null);
    setRenameDraft("");
  };

  const handleCopySnapshot = async (html: string) => {
    try {
      await navigator.clipboard.writeText(html);
      setCopiedCode(true);
      onNotify("Copied checkpoint HTML");
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      onNotify("Clipboard permission blocked.", "error");
    }
  };

  const handleExportHistory = () => {
    if (checkpoints.length === 0) return;
    const filename = exportCheckpointsJson(app.name, checkpoints);
    onNotify(`Exported ${filename}`);
  };

  const hasUnsavedLiveState = useMemo(() => {
    return !checkpoints.some((c) => c.html === app.html && c.name === app.name);
  }, [checkpoints, app.html, app.name]);

  return (
    <div className="w-full h-full flex flex-col min-h-0 bg-white dark:bg-[#141e2f]">
      {/* Panel header */}
      <div className="px-4 py-2.5 border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-[#141e2f] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <History className="w-4 h-4 text-peacock-700 dark:text-peacock-400 shrink-0" />
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-tight">
              Version history
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
              {checkpoints.length} saved {checkpoints.length === 1 ? "checkpoint" : "checkpoints"}
              {hasUnsavedLiveState ? " · current edits not yet checkpointed" : ""}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleExportHistory}
            disabled={checkpoints.length === 0}
            className="h-7.5 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] text-[11px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45"
            title="Export version history JSON"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSavingOpen((open) => !open);
              setLabelDraft("");
            }}
            className="h-7.5 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-medium inline-flex items-center gap-1.5"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span>Save checkpoint</span>
          </button>
        </div>
      </div>

      {/* Inline save-checkpoint bar */}
      {savingOpen && (
        <div className="px-4 py-2.5 border-b border-peacock-200/70 dark:border-peacock-800/60 bg-peacock-50/50 dark:bg-sky-900/25 flex flex-wrap items-center gap-2 shrink-0">
          <input
            autoFocus
            type="text"
            value={labelDraft}
            onChange={(e) => setLabelDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreateCheckpoint();
              if (e.key === "Escape") setSavingOpen(false);
            }}
            placeholder="Checkpoint label (e.g. Before layout redesign)"
            className="flex-1 min-w-[180px] h-8 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-peacock-600"
          />
          <button
            type="button"
            onClick={handleCreateCheckpoint}
            className="h-8 px-3 rounded-lg bg-peacock-700 hover:bg-peacock-800 text-white text-xs font-medium"
          >
            Save
          </button>
          <button
            type="button"
            onClick={() => setSavingOpen(false)}
            className="h-8 w-8 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]"
            aria-label="Cancel checkpoint"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Body split: timeline + snapshot inspector */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row">
        {/* Timeline column */}
        <div className="w-full md:w-[290px] lg:w-[316px] shrink-0 border-b md:border-b-0 md:border-r border-slate-200/80 dark:border-white/[0.08] overflow-y-auto max-h-[220px] md:max-h-none divide-y divide-slate-100 dark:divide-white/[0.05]">
          {checkpoints.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <History className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                No checkpoints yet
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Save a checkpoint now, or refine your app to record versions automatically.
              </p>
            </div>
          ) : (
            checkpoints.map((cp) => {
              const active = selected?.id === cp.id;
              const matchesLive = cp.html === app.html && cp.name === app.name;
              const delta = lineDeltas.get(cp.id);
              const isConfirmingDelete = confirmDeleteId === cp.id;
              const isRenaming = renamingId === cp.id;

              return (
                <div
                  key={cp.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (!isRenaming) setSelectedId(cp.id);
                  }}
                  onKeyDown={(e) => {
                    if ((e.key === "Enter" || e.key === " ") && !isRenaming) {
                      e.preventDefault();
                      setSelectedId(cp.id);
                    }
                  }}
                  className={`group p-3 transition-colors cursor-pointer ${
                    active
                      ? "bg-peacock-50/70 dark:bg-sky-900/30"
                      : "hover:bg-slate-50 dark:hover:bg-white/[0.03]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`text-[11px] font-mono font-semibold tabular-nums ${
                          active
                            ? "text-peacock-800 dark:text-peacock-300"
                            : "text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        v{cp.version}
                      </span>
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        {getCheckpointSourceLabel(cp.source)}
                      </span>
                      {cp.pinned && (
                        <Pin className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                      )}
                      {matchesLive && (
                        <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                          · Live
                        </span>
                      )}
                    </div>

                    <span
                      className="text-[10px] text-slate-400 shrink-0 tabular-nums"
                      title={formatExactTime(cp.createdAt)}
                    >
                      {formatRelativeTime(cp.createdAt)}
                    </span>
                  </div>

                  {isRenaming ? (
                    <div
                      className="mt-1.5 flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        autoFocus
                        type="text"
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={handleCommitRename}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleCommitRename();
                          if (e.key === "Escape") setRenamingId(null);
                        }}
                        className="flex-1 h-7 px-2 rounded border border-peacock-600 bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <p className="mt-1 text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                      {cp.label}
                    </p>
                  )}

                  {cp.summary && !isRenaming && (
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug line-clamp-1">
                      {cp.summary}
                    </p>
                  )}

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400 tabular-nums">
                      <span>{formatBytes(cp.htmlBytes)}</span>
                      {delta && (delta.added > 0 || delta.removed > 0) && (
                        <span>
                          <span className="text-emerald-600 dark:text-emerald-400">
                            +{delta.added}
                          </span>{" "}
                          <span className="text-rose-600 dark:text-rose-400">
                            -{delta.removed}
                          </span>
                        </span>
                      )}
                    </div>

                    <div
                      className={`flex items-center gap-0.5 transition-opacity ${
                        active || isConfirmingDelete
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                      }`}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedId(cp.id);
                          setCompareTargetId("current");
                          setInspectTab("diff");
                        }}
                        className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]"
                        title="Compare side-by-side diff vs live code"
                        aria-label={`Compare v${cp.version} diff`}
                      >
                        <GitCompareArrows className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onTogglePinCheckpoint(cp.id)}
                        className={`w-6 h-6 flex items-center justify-center rounded hover:bg-slate-200/70 dark:hover:bg-white/[0.08] ${
                          cp.pinned
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                        }`}
                        title={cp.pinned ? "Unpin checkpoint" : "Pin checkpoint"}
                        aria-label={cp.pinned ? "Unpin checkpoint" : "Pin checkpoint"}
                      >
                        <Pin className="w-3 h-3" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(cp.id);
                          setRenameDraft(cp.label);
                        }}
                        className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-white/[0.08] text-[10px] font-medium"
                        title="Rename checkpoint"
                        aria-label="Rename checkpoint"
                      >
                        Aa
                      </button>

                      {isConfirmingDelete ? (
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteCheckpoint(cp.id);
                            setConfirmDeleteId(null);
                          }}
                          className="h-6 px-1.5 rounded bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-medium"
                        >
                          Remove
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(cp.id);
                            window.setTimeout(() => {
                              setConfirmDeleteId((cur) => (cur === cp.id ? null : cur));
                            }, 3500);
                          }}
                          className="w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]"
                          title="Delete checkpoint"
                          aria-label="Delete checkpoint"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Right inspector pane */}
        <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-slate-50/50 dark:bg-[#0e1116]">
          {!selected ? (
            <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Select a checkpoint to inspect, compare, or restore it.
            </div>
          ) : (
            <>
              {/* Inspector toolbar */}
              <div className="px-3.5 py-2 border-b border-slate-200/80 dark:border-white/[0.08] bg-white dark:bg-[#131c2c] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#0d1524]">
                    <button
                      type="button"
                      onClick={() => setInspectTab("preview")}
                      className={`h-6.5 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                        inspectTab === "preview"
                          ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-xs"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <Eye className="w-3 h-3" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectTab("diff")}
                      className={`h-6.5 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                        inspectTab === "diff"
                          ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-xs"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <GitCompareArrows className="w-3 h-3" />
                      <span>Diff</span>
                      {diffVsCurrent && (diffVsCurrent.added > 0 || diffVsCurrent.removed > 0) && (
                        <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                          {diffVsCurrent.added + diffVsCurrent.removed}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectTab("code")}
                      className={`h-6.5 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                        inspectTab === "code"
                          ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-xs"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      <Code2 className="w-3 h-3" />
                      <span>Code</span>
                    </button>
                  </div>

                  <span className="hidden lg:inline text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">
                    v{selected.version} · {formatExactTime(selected.createdAt)}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {inspectTab === "code" && (
                    <button
                      type="button"
                      onClick={() => handleCopySnapshot(selected.html)}
                      className="h-7 px-2.5 rounded-lg border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.06] inline-flex items-center gap-1"
                    >
                      {copiedCode ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isSelectedCurrent}
                    onClick={() => onRevertCheckpoint(selected)}
                    className="h-7 px-2.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-medium inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed"
                    title={
                      isSelectedCurrent
                        ? "This checkpoint matches the current live version"
                        : `Revert app to v${selected.version}`
                    }
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>
                      {isSelectedCurrent ? "Current live" : `Revert to v${selected.version}`}
                    </span>
                  </button>
                </div>
              </div>

              {/* Inspector metadata line when viewing diff/code or non-live checkpoint */}
              {selected.prompt && (
                <div className="px-3.5 py-2 border-b border-slate-200/70 dark:border-white/[0.06] bg-white/70 dark:bg-[#14171c]/60 text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between gap-2 shrink-0">
                  <span className="truncate" title={selected.prompt}>
                    <span className="text-slate-400 mr-1">Prompt:</span>
                    {selected.prompt}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400 shrink-0 tabular-nums">
                    {selected.lineCount} lines
                  </span>
                </div>
              )}

              {/* Inspector body */}
              <div className="flex-1 min-h-0 overflow-hidden">
                {inspectTab === "preview" && (
                  <iframe
                    key={selected.id}
                    title={`Checkpoint preview v${selected.version}`}
                    srcDoc={selected.html}
                    sandbox="allow-scripts allow-forms"
                    className="w-full h-full border-0 bg-white"
                  />
                )}

                {inspectTab === "diff" && (
                  <div className="h-full flex flex-col bg-[#0d1421] text-slate-100 font-mono text-[11px] leading-relaxed">
                    {/* Diff compare toolbar */}
                    <div className="shrink-0 px-3.5 py-2 bg-[#131c2c] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 font-sans text-[11px]">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-slate-400">Compare</span>
                        <select
                          value={compareTargetId}
                          onChange={(e) => setCompareTargetId(e.target.value)}
                          aria-label="Select base version to compare against"
                          className="h-7 px-2 rounded-lg bg-[#0d1421] border border-white/[0.14] text-slate-100 text-[11px] max-w-[180px] focus:outline-none focus:border-sky-400"
                        >
                          <option value="current">Current live code</option>
                          {checkpoints
                            .filter((c) => c.id !== selected.id)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                v{c.version} · {c.label}
                              </option>
                            ))}
                        </select>
                        <span className="text-slate-400">→</span>
                        <span className="font-semibold text-white truncate max-w-[140px]">
                          v{selected.version}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {diffVsCurrent && (
                          <span className="font-mono tabular-nums flex items-center gap-2">
                            <span className="text-emerald-400">+{diffVsCurrent.added}</span>
                            <span className="text-rose-400">-{diffVsCurrent.removed}</span>
                            {diffVsCurrent.truncated && (
                              <span className="text-amber-300 font-sans text-[10px]">
                                (capped)
                              </span>
                            )}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setChangesOnly((v) => !v)}
                          className={`h-7 px-2.5 rounded-lg border text-[10px] font-medium transition-colors ${
                            changesOnly
                              ? "border-sky-500/60 bg-sky-500/20 text-sky-200"
                              : "border-white/[0.12] bg-[#0d1421] text-slate-400 hover:text-white"
                          }`}
                          title="Fold unchanged lines to focus on edits"
                        >
                          {changesOnly ? "Changes only" : "All lines"}
                        </button>
                        <div className="inline-flex items-center p-0.5 rounded-lg bg-[#0d1421] border border-white/[0.1]">
                          <button
                            type="button"
                            onClick={() => setDiffLayout("side")}
                            className={`h-6 px-2 rounded-md text-[10px] font-medium transition-colors ${
                              diffLayout === "side"
                                ? "bg-sky-600 text-white"
                                : "text-slate-400 hover:text-white"
                            }`}
                          >
                            Side-by-side
                          </button>
                          <button
                            type="button"
                            onClick={() => setDiffLayout("unified")}
                            className={`h-6 px-2 rounded-md text-[10px] font-medium transition-colors ${
                              diffLayout === "unified"
                                ? "bg-sky-600 text-white"
                                : "text-slate-400 hover:text-white"
                            }`}
                          >
                            Unified
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-auto">
                      {!diffVsCurrent ||
                      (diffVsCurrent.added === 0 && diffVsCurrent.removed === 0) ? (
                        <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-400 font-sans gap-1.5">
                          <Check className="w-5 h-5 text-emerald-400" />
                          <p className="text-xs font-medium text-slate-200">
                            Identical to {compareTarget.label}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            No HTML differences between these two versions.
                          </p>
                        </div>
                      ) : diffLayout === "side" ? (
                        <div className="min-w-[680px]">
                          <div className="sticky top-0 z-10 grid grid-cols-2 bg-[#131c2c]/95 border-b border-white/[0.08] font-sans text-[10px] text-slate-400">
                            <div className="px-3 py-1.5 border-r border-white/[0.08] truncate">
                              Base: <span className="text-slate-200 font-medium">{compareTarget.label}</span>
                            </div>
                            <div className="px-3 py-1.5 truncate">
                              Selected: <span className="text-slate-200 font-medium">v{selected.version} · {selected.label}</span>
                            </div>
                          </div>
                          {sideBySideRows.map((row, idx) =>
                            row.kind === "gap" ? (
                              <div
                                key={`gap-${idx}`}
                                className="px-3 py-1 bg-[#131c2c]/70 border-b border-white/[0.06] text-center font-sans text-[10px] text-slate-400"
                              >
                                ⋯ {row.hiddenCount} unchanged {row.hiddenCount === 1 ? "line" : "lines"} hidden
                              </div>
                            ) : (
                              <div key={idx} className="grid grid-cols-2 border-b border-white/[0.03]">
                                <div
                                  className={`flex px-2 py-0.5 border-r border-white/[0.08] whitespace-pre-wrap break-all ${
                                    row.left?.type === "del"
                                      ? "bg-rose-500/15 text-rose-200"
                                      : !row.left
                                      ? "bg-white/[0.02]"
                                      : "text-slate-400"
                                  }`}
                                >
                                  <span className="w-8 shrink-0 select-none text-right pr-2 text-slate-500 tabular-nums">
                                    {row.left?.num ?? ""}
                                  </span>
                                  <span className="flex-1 min-w-0">
                                    {row.left ? row.left.text || " " : " "}
                                  </span>
                                </div>
                                <div
                                  className={`flex px-2 py-0.5 whitespace-pre-wrap break-all ${
                                    row.right?.type === "add"
                                      ? "bg-emerald-500/15 text-emerald-200"
                                      : !row.right
                                      ? "bg-white/[0.02]"
                                      : "text-slate-400"
                                  }`}
                                >
                                  <span className="w-8 shrink-0 select-none text-right pr-2 text-slate-500 tabular-nums">
                                    {row.right?.num ?? ""}
                                  </span>
                                  <span className="flex-1 min-w-0">
                                    {row.right ? row.right.text || " " : " "}
                                  </span>
                                </div>
                              </div>
                            )
                          )}
                        </div>
                      ) : (
                        <div className="py-1">
                          {unifiedDisplayLines.map((entry, idx) =>
                            entry.kind === "gap" ? (
                              <div
                                key={`ugap-${idx}`}
                                className="px-3 py-1 my-0.5 bg-[#131c2c]/70 border-y border-white/[0.06] text-center font-sans text-[10px] text-slate-400"
                              >
                                ⋯ {entry.hiddenCount} unchanged {entry.hiddenCount === 1 ? "line" : "lines"} hidden
                              </div>
                            ) : (
                              <div
                                key={idx}
                                className={`flex px-3 whitespace-pre-wrap break-all ${
                                  entry.line.type === "add"
                                    ? "bg-emerald-500/15 text-emerald-200"
                                    : entry.line.type === "del"
                                    ? "bg-rose-500/15 text-rose-200"
                                    : "text-slate-400"
                                }`}
                              >
                                <span className="w-9 shrink-0 select-none text-right pr-2 text-slate-500 tabular-nums">
                                  {entry.line.oldLine ?? ""}
                                </span>
                                <span className="w-9 shrink-0 select-none text-right pr-2 text-slate-500 tabular-nums">
                                  {entry.line.newLine ?? ""}
                                </span>
                                <span className="w-4 shrink-0 select-none font-bold">
                                  {entry.line.type === "add" ? "+" : entry.line.type === "del" ? "-" : " "}
                                </span>
                                <span className="flex-1 min-w-0">{entry.line.text || " "}</span>
                              </div>
                            )
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {inspectTab === "code" && (
                  <pre className="h-full overflow-auto p-4 bg-[#0e1116] text-xs font-mono leading-relaxed text-slate-100">
                    <code>{selected.html}</code>
                  </pre>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
