import { useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ChevronsUp,
  Columns2,
  Download,
  GripVertical,
  MessageSquare,
  RefreshCw,
  Rocket,
  RotateCcw,
  Search,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { INDIAN_LANGUAGES } from "../data/languages";
import { formatBytes, getUtf8Bytes } from "../lib/analytics";
import type {
  BilingualMessagePayload,
  ChatMessagePayload,
  PublishAppPayload,
  SyncItemStatus,
  SyncQueueItem,
  SyncQueueItemType,
} from "../lib/offlineQueue";

interface OfflineQueuePanelProps {
  queue: SyncQueueItem[];
  searchQuery: string;
  onSearchChange?: (value: string) => void;
  isOnline: boolean;
  syncing: boolean;
  onSyncNow: () => void;
  onRetryItem: (id: string) => void;
  onRetryAllFailed: () => void;
  onRemoveItem: (id: string) => void;
  onClearFailed: () => void;
  onClearQueue: () => void;
  onReorderQueue: (orderedIds: string[]) => void;
  onMoveItem: (id: string, direction: "up" | "down" | "top" | "bottom") => void;
}

type StatusFilter = "all" | SyncItemStatus;
type TypeFilter = "all" | SyncQueueItemType;
type QueueSortMode = "priority" | "newest" | "oldest" | "retries" | "failed_first";

function langLabel(code: string): string {
  return INDIAN_LANGUAGES.find((l) => l.code === code)?.nativeLabel || code || "Auto";
}

function formatTimestamp(ts: number): string {
  return new Date(ts).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatRelative(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 15) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function itemTypeLabel(type: SyncQueueItemType): string {
  if (type === "publish_app") return "App launch";
  if (type === "bilingual_message") return "Bilingual";
  return "Prompt";
}

function getLangSearchText(code?: string): string {
  if (!code) return "";
  const match = INDIAN_LANGUAGES.find((l) => l.code === code);
  return match ? `${match.code} ${match.label} ${match.nativeLabel}` : code;
}

function getPayloadSearchText(item: SyncQueueItem): string {
  if (item.type === "publish_app") {
    const p = item.payload as PublishAppPayload;
    return `${p.name || ""} ${p.slug || ""} app launch website publish`;
  }
  if (item.type === "bilingual_message") {
    const p = item.payload as BilingualMessagePayload;
    return `${p.text || ""} ${getLangSearchText(p.langA)} ${getLangSearchText(p.langB)} bilingual`;
  }
  const p = item.payload as ChatMessagePayload;
  return `${p.text || ""} ${getLangSearchText(p.language)} prompt chat`;
}

export function OfflineQueuePanel({
  queue,
  searchQuery,
  onSearchChange,
  isOnline,
  syncing,
  onSyncNow,
  onRetryItem,
  onRetryAllFailed,
  onRemoveItem,
  onClearFailed,
  onClearQueue,
  onReorderQueue,
  onMoveItem,
}: OfflineQueuePanelProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [sortMode, setSortMode] = useState<QueueSortMode>("priority");
  const [localSearch, setLocalSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  const activeSearch = onSearchChange ? searchQuery : localSearch || searchQuery;
  const handleSearchUpdate = (next: string) => {
    if (onSearchChange) {
      onSearchChange(next);
    } else {
      setLocalSearch(next);
    }
  };

  const pendingCount = useMemo(
    () => queue.filter((i) => i.status === "pending").length,
    [queue],
  );
  const failedCount = useMemo(
    () => queue.filter((i) => i.status === "failed").length,
    [queue],
  );
  const syncingCount = useMemo(
    () => queue.filter((i) => i.status === "syncing").length,
    [queue],
  );

  const typeCounts = useMemo(() => {
    const counts: Record<SyncQueueItemType, number> = {
      chat_message: 0,
      bilingual_message: 0,
      publish_app: 0,
    };
    for (const item of queue) {
      counts[item.type] = (counts[item.type] || 0) + 1;
    }
    return counts;
  }, [queue]);

  const positionById = useMemo(() => {
    const map = new Map<string, number>();
    queue.forEach((item, idx) => map.set(item.id, idx + 1));
    return map;
  }, [queue]);

  const q = activeSearch.trim().toLowerCase();
  const isFiltered = statusFilter !== "all" || typeFilter !== "all" || q.length > 0;
  const dragDisabled = isFiltered || sortMode !== "priority";

  const filteredQueue = useMemo(() => {
    const matches = queue.filter((item) => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (typeFilter !== "all" && item.type !== typeFilter) return false;
      if (!q) return true;
      const hay = `${item.label} ${item.detail} ${item.status} ${itemTypeLabel(item.type)} ${item.lastError || ""} ${item.id} ${getPayloadSearchText(item)}`.toLowerCase();
      return hay.includes(q);
    });
    if (sortMode === "newest") return [...matches].sort((a, b) => b.createdAt - a.createdAt);
    if (sortMode === "oldest") return [...matches].sort((a, b) => a.createdAt - b.createdAt);
    if (sortMode === "retries") return [...matches].sort((a, b) => b.attempts - a.attempts);
    if (sortMode === "failed_first") {
      const rank = (s: SyncItemStatus) => (s === "failed" ? 0 : s === "syncing" ? 1 : 2);
      return [...matches].sort((a, b) => rank(a.status) - rank(b.status));
    }
    return matches;
  }, [queue, statusFilter, typeFilter, q, sortMode]);

  const activeSelectedIds = useMemo(() => {
    const valid = new Set(queue.map((item) => item.id));
    return Array.from(selectedIds).filter((id) => valid.has(id));
  }, [queue, selectedIds]);

  const toggleSelect = (id: string) => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allVisibleSelected =
    filteredQueue.length > 0 && filteredQueue.every((item) => selectedIds.has(item.id));

  const toggleSelectAllVisible = () => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        for (const item of filteredQueue) next.delete(item.id);
      } else {
        for (const item of filteredQueue) next.add(item.id);
      }
      return next;
    });
  };

  const exportQueueJson = (items: SyncQueueItem[], filename: string) => {
    const payload = {
      exportedAt: new Date().toISOString(),
      count: items.length,
      items,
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
    URL.revokeObjectURL(url);
  };

  const handleDropOn = (targetId: string) => {
    if (!draggingId || draggingId === targetId || dragDisabled || syncing) {
      setDraggingId(null);
      setDropTargetId(null);
      return;
    }
    const ids = queue.map((item) => item.id);
    const fromIdx = ids.indexOf(draggingId);
    const toIdx = ids.indexOf(targetId);
    if (fromIdx === -1 || toIdx === -1) {
      setDraggingId(null);
      setDropTargetId(null);
      return;
    }
    const [moved] = ids.splice(fromIdx, 1);
    ids.splice(toIdx, 0, moved);
    onReorderQueue(ids);
    setDraggingId(null);
    setDropTargetId(null);
  };

  const resetFilters = () => {
    setStatusFilter("all");
    setTypeFilter("all");
    setSortMode("priority");
    handleSearchUpdate("");
  };

  return (
    <div className="space-y-4">
      {/* Status Summary & Primary Actions */}
      <div className="rounded-[22px] bento-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                syncing
                  ? "bg-sky-500 animate-pulse"
                  : !isOnline
                  ? "bg-rose-500"
                  : failedCount > 0
                  ? "bg-amber-500"
                  : "bg-emerald-500"
              }`}
              aria-hidden="true"
            />
            <span>
              {syncing
                ? "Syncing local queue..."
                : !isOnline
                ? "Offline — changes stay queued locally"
                : failedCount > 0
                ? `${failedCount} failed ${failedCount === 1 ? "item needs" : "items need"} review`
                : pendingCount > 0
                ? "Online — ready to sync in order below"
                : "Online — all changes synced"}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {queue.length} total · {pendingCount} pending · {failedCount} failed · Item{" "}
            <strong className="font-semibold text-slate-700 dark:text-slate-200">#1</strong>{" "}
            syncs first
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {failedCount > 0 && (
            <>
              <button
                type="button"
                disabled={!isOnline || syncing}
                onClick={onRetryAllFailed}
                className="h-8.5 px-3 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Retry failed ({failedCount})</span>
              </button>
              <button
                type="button"
                disabled={syncing}
                onClick={onClearFailed}
                className="h-8.5 px-3 rounded-full bento-control text-xs font-medium text-rose-600 dark:text-rose-400 disabled:opacity-45"
              >
                Clear failed
              </button>
            </>
          )}

          {queue.length > 0 && (
            <button
              type="button"
              onClick={() => exportQueueJson(filteredQueue, "samvaad-sync-queue.json")}
              className="h-8.5 px-3 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
              title="Export visible queue items as JSON"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
          )}

          {queue.length > 0 && (
            confirmClearAll ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={syncing}
                  onClick={() => {
                    onClearQueue();
                    setConfirmClearAll(false);
                  }}
                  className="h-8.5 px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-45"
                >
                  Confirm clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="h-8.5 px-2.5 rounded-full text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={syncing}
                onClick={() => setConfirmClearAll(true)}
                className="h-8.5 px-3 rounded-full bento-control text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-45"
              >
                Clear all
              </button>
            )
          )}

          <button
            type="button"
            disabled={!isOnline || syncing || pendingCount === 0}
            onClick={onSyncNow}
            className="h-8.5 px-4 rounded-full bento-cta-sky text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? "animate-spin" : ""}`} />
            <span>{syncing ? "Syncing..." : "Sync now"}</span>
          </button>
        </div>
      </div>

      {/* Keyword Search & Category Filter Bar */}
      {(queue.length > 0 || isFiltered) && (
        <div className="rounded-[20px] bento-card-pure p-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={activeSearch}
                onChange={(e) => handleSearchUpdate(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape" && activeSearch) {
                    e.preventDefault();
                    handleSearchUpdate("");
                  }
                }}
                placeholder="Search by keyword, label, error, language, or ID..."
                aria-label="Search queued items by keyword"
                className="w-full h-9 pl-9.5 pr-9 rounded-full bg-slate-50 dark:bg-[#0d1524] border border-slate-200/80 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
              {activeSearch && (
                <button
                  type="button"
                  onClick={() => handleSearchUpdate("")}
                  aria-label="Clear keyword search"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-white/[0.08] absolute right-2 top-1/2 -translate-y-1/2"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <label htmlFor="sync-queue-category" className="sr-only">
                Filter by category
              </label>
              <select
                id="sync-queue-category"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as TypeFilter)}
                className="h-9 px-3 rounded-full bg-slate-50 dark:bg-[#0d1524] border border-slate-200/80 dark:border-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                <option value="all">All categories ({queue.length})</option>
                <option value="chat_message">Prompts ({typeCounts.chat_message})</option>
                <option value="bilingual_message">Bilingual ({typeCounts.bilingual_message})</option>
                <option value="publish_app">App launches ({typeCounts.publish_app})</option>
              </select>

              <label htmlFor="sync-queue-sort" className="sr-only">
                Sort queued items
              </label>
              <select
                id="sync-queue-sort"
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as QueueSortMode)}
                className="h-9 px-3 rounded-full bg-slate-50 dark:bg-[#0d1524] border border-slate-200/80 dark:border-white/[0.1] text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              >
                <option value="priority">Sync order (#1 first)</option>
                <option value="newest">Newest first</option>
                <option value="oldest">Oldest first</option>
                <option value="retries">Most retries</option>
                <option value="failed_first">Failed first</option>
              </select>

              {(isFiltered || sortMode !== "priority") && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-9 px-3 rounded-full bento-control text-xs font-medium text-sky-700 dark:text-sky-300 whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by status">
              {(
                [
                  { id: "all" as const, label: `All (${queue.length})` },
                  { id: "pending" as const, label: `Pending (${pendingCount})` },
                  { id: "failed" as const, label: `Failed (${failedCount})` },
                  ...(syncingCount > 0
                    ? [{ id: "syncing" as const, label: `Syncing (${syncingCount})` }]
                    : []),
                ]
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setStatusFilter(btn.id)}
                  className={`h-7 px-3 rounded-full text-[11px] font-medium transition-colors ${
                    statusFilter === btn.id ? "bento-cta-dark shadow-xs" : "bento-control"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {filteredQueue.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllVisible}
                  className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1.5"
                >
                  {allVisibleSelected ? (
                    <CheckSquare className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  <span>{allVisibleSelected ? "Deselect visible" : "Select visible"}</span>
                </button>
              )}
              {(isFiltered || sortMode !== "priority") && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {filteredQueue.length} of {queue.length} shown
                </span>
              )}
            </div>
          </div>

          {/* Bulk action strip */}
          {activeSelectedIds.length > 0 && (
            <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                {activeSelectedIds.length} selected
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={!isOnline || syncing}
                  onClick={() => {
                    const selectedItems = queue.filter((i) => selectedIds.has(i.id) && i.status === "failed");
                    for (const item of selectedItems) onRetryItem(item.id);
                    setSelectedIds(new Set());
                  }}
                  className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-40"
                >
                  <RotateCcw className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  <span>Retry failed</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const selectedItems = queue.filter((i) => selectedIds.has(i.id));
                    exportQueueJson(selectedItems, "samvaad-sync-selected.json");
                  }}
                  className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" />
                  <span>Export JSON</span>
                </button>
                {confirmBulkDelete ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={syncing}
                      onClick={() => {
                        for (const id of activeSelectedIds) onRemoveItem(id);
                        setSelectedIds(new Set());
                        setConfirmBulkDelete(false);
                      }}
                      className="h-7 px-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold disabled:opacity-40"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmBulkDelete(false)}
                      className="h-7 px-2 rounded-full text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => setConfirmBulkDelete(true)}
                    className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIds(new Set());
                    setConfirmBulkDelete(false);
                  }}
                  className="h-7 px-2 rounded-full text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {dragDisabled && queue.length > 0 && (
        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2 px-1">
          <span className="tabular-nums">
            Showing {filteredQueue.length} of {queue.length} queued {queue.length === 1 ? "item" : "items"}. Drag reordering is paused while filtered or custom sorted.
          </span>
          <button
            type="button"
            onClick={resetFilters}
            className="text-sky-700 dark:text-sky-300 font-medium hover:underline"
          >
            Reset search &amp; filters
          </button>
        </div>
      )}

      {/* Queue list */}
      <div className="rounded-[22px] bento-card overflow-hidden">
        {queue.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-2">
            <CheckCircle2 className="w-7 h-7 text-emerald-500 mx-auto" />
            <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
              Your offline sync queue is empty
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Prompts, bilingual messages, and app launches submitted when coverage drops will appear here so you can inspect, filter, and prioritize their sync order.
            </p>
          </div>
        ) : filteredQueue.length === 0 ? (
          <div className="py-14 px-4 text-center space-y-2.5">
            <AlertCircle className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No queued items match your current keyword or filters.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="h-8 px-3.5 rounded-full bento-control text-xs font-medium"
            >
              Reset search &amp; filters
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
            {filteredQueue.map((item) => {
              const globalPos = positionById.get(item.id) || 1;
              const isFirst = globalPos === 1;
              const isLast = globalPos === queue.length;
              const expanded = expandedId === item.id;
              const isSelected = selectedIds.has(item.id);
              const canDrag = !dragDisabled && !syncing && item.status !== "syncing";
              const isDropTarget = dropTargetId === item.id && draggingId !== item.id;

              return (
                <div
                  key={item.id}
                  draggable={canDrag}
                  onDragStart={(e) => {
                    if (!canDrag) {
                      e.preventDefault();
                      return;
                    }
                    setDraggingId(item.id);
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", item.id);
                  }}
                  onDragOver={(e) => {
                    if (!canDrag || !draggingId || draggingId === item.id) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                    if (dropTargetId !== item.id) setDropTargetId(item.id);
                  }}
                  onDragLeave={() => {
                    if (dropTargetId === item.id) setDropTargetId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropOn(item.id);
                  }}
                  onDragEnd={() => {
                    setDraggingId(null);
                    setDropTargetId(null);
                  }}
                  className={`transition-colors ${
                    draggingId === item.id ? "opacity-50" : ""
                  } ${
                    isDropTarget
                      ? "ring-2 ring-inset ring-sky-500 bg-sky-50/70 dark:bg-sky-500/10"
                      : "hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  }`}
                >
                  <div className="px-3.5 sm:px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
                    {/* Left: checkbox, drag handle, priority, icon, summary */}
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleSelect(item.id)}
                        aria-label={isSelected ? `Deselect ${item.label}` : `Select ${item.label}`}
                        className="shrink-0 w-5 h-5 rounded flex items-center justify-center text-slate-400 hover:text-sky-600 dark:hover:text-sky-400"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <span
                        title={
                          canDrag
                            ? "Drag to reorder sync priority"
                            : dragDisabled
                            ? "Reset filters & sort to drag-reorder"
                            : "Syncing in progress"
                        }
                        className={`shrink-0 flex items-center justify-center w-5 h-7 ${
                          canDrag
                            ? "cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                            : "text-slate-300 dark:text-slate-700 cursor-not-allowed"
                        }`}
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>

                      <span
                        className="w-7 h-7 rounded-full bg-slate-100 dark:bg-white/[0.07] text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0 tabular-nums"
                        title={`Sync position #${globalPos}`}
                      >
                        #{globalPos}
                      </span>

                      <span className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
                        {item.type === "publish_app" ? (
                          <Rocket className="w-4 h-4" />
                        ) : item.type === "bilingual_message" ? (
                          <Columns2 className="w-4 h-4" />
                        ) : (
                          <MessageSquare className="w-4 h-4" />
                        )}
                      </span>

                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : item.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate max-w-[260px] sm:max-w-none">
                            {item.label}
                          </span>
                          <span className="text-[10px] text-slate-400 shrink-0">
                            {itemTypeLabel(item.type)}
                          </span>
                          {item.status === "syncing" ? (
                            <span className="text-[10px] font-medium text-sky-600 dark:text-sky-400 inline-flex items-center gap-1 shrink-0">
                              <RefreshCw className="w-2.5 h-2.5 animate-spin" />
                              Syncing
                            </span>
                          ) : item.status === "failed" ? (
                            <span className="text-[10px] font-medium text-rose-600 dark:text-rose-400 shrink-0">
                              · Failed
                            </span>
                          ) : (
                            <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400 shrink-0">
                              · Pending
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5 tabular-nums">
                          {item.detail} · {formatRelative(item.createdAt)} · {item.attempts}{" "}
                          {item.attempts === 1 ? "attempt" : "attempts"}
                        </div>
                      </button>
                    </div>

                    {/* Right: reorder + inspect + actions */}
                    <div className="flex items-center gap-0.5 shrink-0 ml-auto">
                      <button
                        type="button"
                        disabled={isFirst || syncing || item.status === "syncing"}
                        onClick={() => onMoveItem(item.id, "top")}
                        className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none"
                        title="Move to #1 (sync first)"
                        aria-label={`Move ${item.label} to top`}
                      >
                        <ChevronsUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isFirst || isFiltered || syncing || item.status === "syncing"}
                        onClick={() => onMoveItem(item.id, "up")}
                        className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none"
                        title={isFiltered ? "Clear filters to move step-by-step" : "Move up"}
                        aria-label={`Move ${item.label} up`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isLast || isFiltered || syncing || item.status === "syncing"}
                        onClick={() => onMoveItem(item.id, "down")}
                        className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-white/[0.06] disabled:opacity-30 disabled:pointer-events-none"
                        title={isFiltered ? "Clear filters to move step-by-step" : "Move down"}
                        aria-label={`Move ${item.label} down`}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>

                      {item.status === "failed" && isOnline && !syncing && (
                        <button
                          type="button"
                          onClick={() => onRetryItem(item.id)}
                          className="w-7 h-7 flex items-center justify-center rounded-full text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                          title="Retry item now"
                          aria-label={`Retry ${item.label}`}
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setExpandedId(expanded ? null : item.id)}
                        className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-white/[0.06]"
                        title={expanded ? "Collapse details" : "Inspect payload"}
                        aria-label={expanded ? "Collapse details" : "Inspect payload"}
                        aria-expanded={expanded}
                      >
                        {expanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {item.status !== "syncing" && (
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Remove from queue"
                          aria-label={`Remove ${item.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded Inspector */}
                  {expanded && (
                    <div className="px-4 pb-4 pt-1 bg-sky-50/40 dark:bg-white/[0.02] border-t border-slate-100/80 dark:border-white/[0.05] space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                        <div className="rounded-xl bento-card-pure px-3 py-2">
                          <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                            Queue ID
                          </div>
                          <div className="font-mono text-slate-700 dark:text-slate-200 truncate mt-0.5">
                            {item.id}
                          </div>
                        </div>
                        <div className="rounded-xl bento-card-pure px-3 py-2">
                          <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                            Queued at
                          </div>
                          <div className="text-slate-700 dark:text-slate-200 tabular-nums mt-0.5">
                            {formatTimestamp(item.createdAt)}
                          </div>
                        </div>
                        <div className="rounded-xl bento-card-pure px-3 py-2">
                          <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                            Sync order &amp; retries
                          </div>
                          <div className="text-slate-700 dark:text-slate-200 tabular-nums mt-0.5">
                            Position #{globalPos} of {queue.length} · {item.attempts} tries
                          </div>
                        </div>
                      </div>

                      {item.lastError && (
                        <div className="rounded-xl bg-rose-50 dark:bg-rose-950/45 border border-rose-200/80 dark:border-rose-800/60 px-3 py-2 text-[11px] text-rose-800 dark:text-rose-200">
                          <span className="font-semibold">Last error: </span>
                          {item.lastError}
                        </div>
                      )}

                      {item.type === "publish_app" ? (
                        (() => {
                          const p = item.payload as PublishAppPayload;
                          return (
                            <div className="rounded-xl bento-card-pure p-3 space-y-1.5 text-[11px]">
                              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                App launch payload
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-700 dark:text-slate-200">
                                <div>
                                  <span className="text-slate-400">App: </span>
                                  {p.name}
                                </div>
                                <div>
                                  <span className="text-slate-400">Slug: </span>
                                  <span className="font-mono">{p.slug || "auto"}</span>
                                </div>
                                <div>
                                  <span className="text-slate-400">Bundle size: </span>
                                  <span className="font-mono tabular-nums">
                                    {formatBytes(getUtf8Bytes(p.html || ""))}
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })()
                      ) : item.type === "bilingual_message" ? (
                        (() => {
                          const p = item.payload as BilingualMessagePayload;
                          return (
                            <div className="rounded-xl bento-card-pure p-3 space-y-2 text-[11px]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                  Bilingual prompt payload
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  {langLabel(p.langA)} ⇄ {langLabel(p.langB)} ·{" "}
                                  {p.translatePrompts ? "Auto-translate prompt" : "Original prompt"}
                                </span>
                              </div>
                              <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
                                {p.text}
                              </p>
                            </div>
                          );
                        })()
                      ) : (
                        (() => {
                          const p = item.payload as ChatMessagePayload;
                          return (
                            <div className="rounded-xl bento-card-pure p-3 space-y-2 text-[11px]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                  Prompt payload
                                </span>
                                <span className="text-slate-500 dark:text-slate-400">
                                  Language: {langLabel(p.language)}
                                </span>
                              </div>
                              <p className="text-xs text-slate-800 dark:text-slate-100 whitespace-pre-wrap break-words leading-relaxed">
                                {p.text}
                              </p>
                            </div>
                          );
                        })()
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
