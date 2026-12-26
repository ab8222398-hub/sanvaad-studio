import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckSquare,
  Code2,
  Columns2,
  Download,
  Globe,
  Languages,
  Link2,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  QrCode,
  Rocket,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { INDIAN_LANGUAGES } from "../data/languages";
import { formatBytes } from "../lib/analytics";
import { listPublishedApps, unpublishApp, type PublishedAppInfo } from "../lib/api";
import { exportStudioBackupJson, restoreStudioBackupJson } from "../lib/backup";
import type { SyncQueueItem } from "../lib/offlineQueue";
import { deleteAllCheckpointsForApp } from "../lib/versionHistory";
import type { BilingualSession, Conversation, GeneratedApp } from "../types";
import { OfflineQueuePanel } from "./OfflineQueuePanel";
import { QrShareModal } from "./QrShareModal";

interface LibraryViewProps {
  conversations: Conversation[];
  bilingualSessions?: BilingualSession[];
  apps: GeneratedApp[];
  onOpenPrompt: (id: string) => void;
  onOpenBilingual?: (sessionId: string) => void;
  onDeleteBilingual?: (sessionId: string) => void;
  onExportBilingualMd?: (sessionId: string) => void;
  onNewPrompt: () => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string) => void;
  onExport: (id: string) => void;
  onExportMultiScript?: (conversation: Conversation) => void;
  onOpenApp: (app: GeneratedApp) => void;
  onSaveApp: (app: GeneratedApp) => void;
  onDeleteApp: (id: string) => void;
  onBackupRestored: (
    conversations: Conversation[],
    apps: GeneratedApp[],
    bilingualSessions?: BilingualSession[],
  ) => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
  activeTabSignal?: { tab: LibraryTab; nonce: number } | null;
  syncQueue?: SyncQueueItem[];
  isOnline?: boolean;
  syncingQueue?: boolean;
  onSyncNow?: () => void;
  onRetryQueueItem?: (id: string) => void;
  onRetryAllFailed?: () => void;
  onRemoveQueueItem?: (id: string) => void;
  onClearFailedQueue?: () => void;
  onClearQueue?: () => void;
  onReorderQueue?: (orderedIds: string[]) => void;
  onMoveQueueItem?: (id: string, direction: "up" | "down" | "top" | "bottom") => void;
  onTogglePinPrompt?: (id: string) => void;
  onTogglePinBilingual?: (id: string) => void;
}

type LibrarySortMode = "pinned_recent" | "newest" | "alpha" | "activity";

export type LibraryTab = "all" | "prompts" | "bilingual" | "apps" | "websites" | "live" | "queue";

function langLabel(code: string): string {
  return INDIAN_LANGUAGES.find((l) => l.code === code)?.nativeLabel || "Auto";
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function LibraryView({
  conversations,
  bilingualSessions = [],
  apps,
  onOpenPrompt,
  onOpenBilingual,
  onDeleteBilingual,
  onExportBilingualMd,
  onNewPrompt,
  onRename,
  onDelete,
  onExport,
  onExportMultiScript,
  onOpenApp,
  onSaveApp,
  onDeleteApp,
  onBackupRestored,
  onNotify,
  activeTabSignal = null,
  syncQueue = [],
  isOnline = true,
  syncingQueue = false,
  onSyncNow,
  onRetryQueueItem,
  onRetryAllFailed,
  onRemoveQueueItem,
  onClearFailedQueue,
  onClearQueue,
  onReorderQueue,
  onMoveQueueItem,
  onTogglePinPrompt,
  onTogglePinBilingual,
}: LibraryViewProps) {
  const [tab, setTab] = useState<LibraryTab>(() => activeTabSignal?.tab || "all");
  const [query, setQuery] = useState("");
  const [sortMode, setSortMode] = useState<LibrarySortMode>("pinned_recent");
  const [selectMode, setSelectMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  useEffect(() => {
    if (activeTabSignal?.tab) {
      setTab(activeTabSignal.tab);
    }
  }, [activeTabSignal?.tab, activeTabSignal?.nonce]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const [published, setPublished] = useState<PublishedAppInfo[]>([]);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [confirmUnpublishSlug, setConfirmUnpublishSlug] = useState<string | null>(null);
  const [qrTarget, setQrTarget] = useState<{ title: string; url: string } | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    listPublishedApps()
      .then((items) => {
        if (active) setPublished(items);
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      active = false;
    };
  }, [apps]);

  const onlyApps = useMemo(() => apps.filter((a) => (a.kind || "app") === "app"), [apps]);
  const onlyWebsites = useMemo(() => apps.filter((a) => a.kind === "website"), [apps]);

  const q = query.trim().toLowerCase();

  const filteredConvs = useMemo(() => {
    const matched = q
      ? conversations.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.messages.some((m) => m.text.toLowerCase().includes(q)),
        )
      : [...conversations];
    return matched.sort((a, b) => {
      if (sortMode === "pinned_recent") {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
      }
      if (sortMode === "alpha") return a.title.localeCompare(b.title);
      if (sortMode === "activity") return b.messages.length - a.messages.length;
      return b.updatedAt - a.updatedAt;
    });
  }, [conversations, q, sortMode]);

  const filteredBilingual = useMemo(() => {
    const matched = q
      ? bilingualSessions.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            s.turns.some(
              (t) =>
                t.originalText.toLowerCase().includes(q) ||
                t.laneA.assistantText.toLowerCase().includes(q) ||
                t.laneB.assistantText.toLowerCase().includes(q),
            ),
        )
      : [...bilingualSessions];
    return matched.sort((a, b) => {
      if (sortMode === "pinned_recent") {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
      }
      if (sortMode === "alpha") return a.title.localeCompare(b.title);
      if (sortMode === "activity") return b.turns.length - a.turns.length;
      return b.updatedAt - a.updatedAt;
    });
  }, [bilingualSessions, q, sortMode]);

  const filteredApps = useMemo(() => {
    const list = tab === "apps" ? onlyApps : tab === "websites" ? onlyWebsites : apps;
    const matched = q
      ? list.filter(
          (a) =>
            a.name.toLowerCase().includes(q) ||
            a.description.toLowerCase().includes(q) ||
            (a.tags || []).some((t) => t.toLowerCase().includes(q)) ||
            (a.launchedUrl || "").toLowerCase().includes(q),
        )
      : [...list];
    return matched.sort((a, b) => {
      if (sortMode === "pinned_recent") {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
      }
      if (sortMode === "alpha") return a.name.localeCompare(b.name);
      if (sortMode === "activity") return (b.revisions?.length || 0) - (a.revisions?.length || 0);
      return b.updatedAt - a.updatedAt;
    });
  }, [apps, onlyApps, onlyWebsites, tab, q, sortMode]);

  const filteredPublished = useMemo(() => {
    if (!q) return published;
    return published.filter((item) => {
      const linked = apps.find((a) => a.launchedSlug === item.slug);
      return (
        item.slug.toLowerCase().includes(q) ||
        (linked?.name || "").toLowerCase().includes(q)
      );
    });
  }, [published, apps, q]);

  const commitRename = (id: string) => {
    const next = editingValue.trim();
    if (next) onRename(id, next);
    setEditingId(null);
  };

  const handleBackupDownload = () => {
    try {
      const { filename, counts } = exportStudioBackupJson();
      onNotify(
        `Exported ${filename} (${counts.apps} apps, ${counts.conversations} prompts, ${counts.bilingualSessions} bilingual, ${counts.checkpoints} checkpoints)`,
      );
    } catch {
      onNotify("Could not export backup.", "error");
    }
  };

  const handleRestoreFile = async (file: File) => {
    try {
      const raw = await file.text();
      const restored = restoreStudioBackupJson(raw);
      onBackupRestored(restored.conversations, restored.apps, restored.bilingualSessions);
      onNotify(
        `Restored backup (${restored.apps.length} apps, ${restored.conversations.length} prompts, ${restored.bilingualSessions.length} bilingual, ${restored.restoredCheckpoints} checkpoints)`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not restore backup file.", "error");
    }
  };

  const handleCopyLiveUrl = async (slug: string, urlPath: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${urlPath}`);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 1800);
      onNotify("Copied live URL");
    } catch {
      onNotify("Clipboard unavailable", "error");
    }
  };

  const handleUnpublishSlug = async (slug: string) => {
    try {
      await unpublishApp(slug);
      setPublished((prev) => prev.filter((item) => item.slug !== slug));
      const linked = apps.find((a) => a.launchedSlug === slug);
      if (linked) {
        onSaveApp({
          ...linked,
          launchedSlug: undefined,
          launchedUrl: undefined,
          updatedAt: Date.now(),
        });
      }
      setConfirmUnpublishSlug(null);
      onNotify(`Unpublished /launched/${slug}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not unpublish app.", "error");
    }
  };

  const showPrompts = tab === "all" || tab === "prompts";
  const showBilingual = tab === "all" || tab === "bilingual";
  const showProjects = tab === "all" || tab === "apps" || tab === "websites";
  const showLive = tab === "live";
  const showQueue = tab === "queue";
  const supportsBulk = showPrompts || showBilingual || showProjects;

  const visibleBulkKeys = useMemo(() => {
    const keys: string[] = [];
    if (showProjects) filteredApps.forEach((a) => keys.push(`app:${a.id}`));
    if (showPrompts) filteredConvs.forEach((c) => keys.push(`prompt:${c.id}`));
    if (showBilingual) filteredBilingual.forEach((b) => keys.push(`bilingual:${b.id}`));
    return keys;
  }, [showProjects, showPrompts, showBilingual, filteredApps, filteredConvs, filteredBilingual]);

  const toggleSelectKey = (key: string) => {
    setConfirmBulkDelete(false);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allVisibleKeysSelected =
    visibleBulkKeys.length > 0 && visibleBulkKeys.every((k) => selectedKeys.has(k));

  const toggleSelectAllVisible = () => {
    setConfirmBulkDelete(false);
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (allVisibleKeysSelected) {
        visibleBulkKeys.forEach((k) => next.delete(k));
      } else {
        visibleBulkKeys.forEach((k) => next.add(k));
      }
      return next;
    });
  };

  const selectedCount = selectedKeys.size;

  const handleBulkPin = () => {
    let count = 0;
    for (const key of selectedKeys) {
      const [kind, id] = key.split(":");
      if (kind === "app") {
        const app = apps.find((a) => a.id === id);
        if (app && !app.pinned) {
          onSaveApp({ ...app, pinned: true });
          count += 1;
        }
      } else if (kind === "prompt" && onTogglePinPrompt) {
        const conv = conversations.find((c) => c.id === id);
        if (conv && !conv.pinned) {
          onTogglePinPrompt(id);
          count += 1;
        }
      } else if (kind === "bilingual" && onTogglePinBilingual) {
        const session = bilingualSessions.find((s) => s.id === id);
        if (session && !session.pinned) {
          onTogglePinBilingual(id);
          count += 1;
        }
      }
    }
    onNotify(count > 0 ? `Pinned ${count} selected items` : "Selected items are already pinned");
    setSelectedKeys(new Set());
  };

  const handleBulkExportJson = () => {
    const selApps = apps.filter((a) => selectedKeys.has(`app:${a.id}`));
    const selPrompts = conversations.filter((c) => selectedKeys.has(`prompt:${c.id}`));
    const selBilingual = bilingualSessions.filter((s) => selectedKeys.has(`bilingual:${s.id}`));
    const payload = {
      exportedAt: new Date().toISOString(),
      apps: selApps,
      conversations: selPrompts,
      bilingualSessions: selBilingual,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "samvaad-library-selected.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(`Exported ${selApps.length + selPrompts.length + selBilingual.length} selected items as JSON`);
  };

  const handleBulkDelete = () => {
    let removed = 0;
    for (const key of selectedKeys) {
      const [kind, id] = key.split(":");
      if (kind === "app") {
        deleteAllCheckpointsForApp(id);
        onDeleteApp(id);
        removed += 1;
      } else if (kind === "prompt") {
        onDelete(id);
        removed += 1;
      } else if (kind === "bilingual" && onDeleteBilingual) {
        onDeleteBilingual(id);
        removed += 1;
      }
    }
    setSelectedKeys(new Set());
    setConfirmBulkDelete(false);
    setSelectMode(false);
    onNotify(`Deleted ${removed} selected items`);
  };

  const tabs: { id: LibraryTab; label: string; count: number }[] = [
    { id: "all", label: "All", count: conversations.length + bilingualSessions.length + apps.length },
    { id: "prompts", label: "Prompts", count: conversations.length },
    { id: "bilingual", label: "Bilingual", count: bilingualSessions.length },
    { id: "apps", label: "Apps", count: onlyApps.length },
    { id: "websites", label: "Websites", count: onlyWebsites.length },
    { id: "live", label: "Live URLs", count: published.length },
    { id: "queue", label: "Sync Queue", count: syncQueue.length },
  ];

  return (
    <div className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
            style={{ fontFamily: "var(--font-display)" }}
          >
            My Library
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {conversations.length} prompts · {onlyApps.length} apps · {onlyWebsites.length} websites ·{" "}
            {published.length} live
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={restoreInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void handleRestoreFile(file);
            }}
          />
          <button
            type="button"
            onClick={() => restoreInputRef.current?.click()}
            className="h-9 px-3.5 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
            title="Restore a Samvaad Studio JSON backup"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Restore</span>
          </button>
          <button
            type="button"
            onClick={handleBackupDownload}
            className="h-9 px-3.5 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
            title="Export complete JSON backup of prompts, apps, checkpoints, and tests"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Backup</span>
          </button>
          <button
            type="button"
            onClick={onNewPrompt}
            className="h-9 px-4 rounded-full bento-cta-dark text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create prompt</span>
          </button>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center p-1 rounded-full bento-card-pure">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`h-8 px-3.5 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                tab === t.id
                  ? "bento-cta-dark shadow-xs"
                  : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <span>{t.label}</span>
              <span className={`text-[10px] font-mono tabular-nums ${tab === t.id ? "opacity-75" : "text-slate-400"}`}>{t.count}</span>
            </button>
          ))}
        </div>

        {!showQueue && (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search library..."
                className="w-full h-9.5 pl-10 pr-8 rounded-full bento-card-pure text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear library search"
                  className="w-5.5 h-5.5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {supportsBulk && (
              <>
                <label htmlFor="library-sort" className="sr-only">
                  Sort library
                </label>
                <select
                  id="library-sort"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as LibrarySortMode)}
                  className="h-9.5 px-3 rounded-full bento-card-pure text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                >
                  <option value="pinned_recent">Pinned &amp; recent</option>
                  <option value="newest">Newest first</option>
                  <option value="alpha">A → Z</option>
                  <option value="activity">Most activity</option>
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setSelectMode((v) => !v);
                    setSelectedKeys(new Set());
                    setConfirmBulkDelete(false);
                  }}
                  className={`h-9.5 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    selectMode ? "bento-cta-sky shadow-xs" : "bento-control"
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>{selectMode ? "Done" : "Select"}</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Bulk actions bar */}
      {selectMode && supportsBulk && (
        <div className="rounded-[18px] bento-card-pure px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={toggleSelectAllVisible}
              className="h-7.5 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1.5"
            >
              {allVisibleKeysSelected ? (
                <CheckSquare className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              ) : (
                <Square className="w-3.5 h-3.5 text-slate-400" />
              )}
              <span>{allVisibleKeysSelected ? "Deselect all" : "Select all"}</span>
            </button>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {selectedCount} selected
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleBulkPin}
              className="h-7.5 px-3 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Pin className="w-3 h-3" />
              <span>Pin</span>
            </button>
            <button
              type="button"
              disabled={selectedCount === 0}
              onClick={handleBulkExportJson}
              className="h-7.5 px-3 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-40"
            >
              <Download className="w-3 h-3" />
              <span>Export JSON</span>
            </button>
            {confirmBulkDelete ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="h-7.5 px-3 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold"
                >
                  Confirm delete ({selectedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmBulkDelete(false)}
                  className="h-7.5 px-2 rounded-full text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={selectedCount === 0}
                onClick={() => setConfirmBulkDelete(true)}
                className="h-7.5 px-3 rounded-full bento-control text-[11px] font-medium text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Trash2 className="w-3 h-3" />
                <span>Delete</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Offline Sync Queue view */}
      {showQueue && (
        <OfflineQueuePanel
          queue={syncQueue}
          searchQuery={query}
          onSearchChange={setQuery}
          isOnline={isOnline}
          syncing={syncingQueue}
          onSyncNow={() => onSyncNow?.()}
          onRetryItem={(id) => onRetryQueueItem?.(id)}
          onRetryAllFailed={() => onRetryAllFailed?.()}
          onRemoveItem={(id) => onRemoveQueueItem?.(id)}
          onClearFailed={() => onClearFailedQueue?.()}
          onClearQueue={() => onClearQueue?.()}
          onReorderQueue={(orderedIds) => onReorderQueue?.(orderedIds)}
          onMoveItem={(id, dir) => onMoveQueueItem?.(id, dir)}
        />
      )}

      {/* Live URLs view */}
      {showLive && (
        <div className="rounded-[22px] bento-card overflow-hidden">
          {filteredPublished.length === 0 ? (
            <div className="py-14 px-4 text-center space-y-2">
              <Rocket className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {q ? "No published URLs match your search." : "No live launched apps right now."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {filteredPublished.map((item) => {
                const linked = apps.find((a) => a.launchedSlug === item.slug);
                const confirming = confirmUnpublishSlug === item.slug;
                return (
                  <div
                    key={item.slug}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0 flex items-center gap-3">
                      <Rocket className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {linked?.name || item.slug}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {item.url} · {formatBytes(item.sizeBytes)} · {formatDate(item.publishedAt)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setQrTarget({
                            title: linked?.name || item.slug,
                            url: `${window.location.origin}${item.url}`,
                          })
                        }
                        className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1"
                        title="Share QR code"
                      >
                        <QrCode className="w-3 h-3" />
                        <span>QR</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyLiveUrl(item.slug, item.url)}
                        className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1"
                      >
                        {copiedSlug === item.slug ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3 h-3" />
                            <span>Copy URL</span>
                          </>
                        )}
                      </button>

                      {linked && (
                        <button
                          type="button"
                          onClick={() => onOpenApp(linked)}
                          className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium"
                        >
                          Edit
                        </button>
                      )}

                      {confirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void handleUnpublishSlug(item.slug)}
                            className="h-7 px-2 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-medium"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmUnpublishSlug(null)}
                            className="h-7 px-2 rounded-md text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmUnpublishSlug(item.slug)}
                          className="h-7 px-2.5 rounded-md text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          Unpublish
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Apps & Websites section */}
      {showProjects && (
        <div className="space-y-2">
          {tab === "all" && filteredApps.length > 0 && (
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Apps &amp; websites
            </div>
          )}
          {(filteredApps.length > 0 || tab !== "all") && (
            <div className="rounded-[22px] bento-card overflow-hidden">
              {filteredApps.length === 0 ? (
                <div className="py-14 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
                  {q ? "No saved apps or websites match your search." : "No saved projects yet."}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {filteredApps.map((app) => {
                    const isSite = app.kind === "website";
                    const selKey = `app:${app.id}`;
                    const isSelected = selectedKeys.has(selKey);
                    return (
                      <div
                        key={app.id}
                        className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                      >
                        <div className="min-w-0 flex-1 flex items-center gap-2.5">
                          {selectMode && (
                            <button
                              type="button"
                              onClick={() => toggleSelectKey(selKey)}
                              aria-label={isSelected ? `Deselect ${app.name}` : `Select ${app.name}`}
                              className="shrink-0 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-sky-600"
                            >
                              {isSelected ? (
                                <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                              ) : (
                                <Square className="w-4 h-4" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => (selectMode ? toggleSelectKey(selKey) : onOpenApp(app))}
                            className="min-w-0 flex-1 text-left flex items-center gap-3"
                          >
                            {isSite ? (
                              <Globe className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                            ) : (
                              <Code2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {app.name}
                                </span>
                                {app.pinned && (
                                  <Pin className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                                )}
                                <span className="text-[10px] text-slate-400 shrink-0">
                                  {isSite ? "Website" : "App"}
                                </span>
                                {app.launchedUrl && (
                                  <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                                    · Live
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                {app.description || "Standalone HTML project"} · Updated{" "}
                                {formatDate(app.updatedAt)}
                              </p>
                            </div>
                          </button>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onSaveApp({ ...app, pinned: !app.pinned })}
                            className={`w-7 h-7 flex items-center justify-center rounded-full transition-colors ${
                              app.pinned
                                ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/35"
                                : "text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                            }`}
                            title={app.pinned ? "Unpin project" : "Pin project"}
                            aria-label={app.pinned ? "Unpin project" : "Pin project"}
                          >
                            <Pin className={`w-3.5 h-3.5 ${app.pinned ? "fill-current" : ""}`} />
                          </button>
                          {app.launchedUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                setQrTarget({
                                  title: app.name,
                                  url: `${window.location.origin}${app.launchedUrl}`,
                                })
                              }
                              className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-white/[0.06]"
                              title="Share QR code"
                              aria-label="Share QR code"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {app.launchedSlug && app.launchedUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyLiveUrl(app.launchedSlug!, app.launchedUrl!)
                              }
                              className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-white/[0.06]"
                              title="Copy live URL"
                              aria-label="Copy live URL"
                            >
                              {copiedSlug === app.launchedSlug ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Link2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              deleteAllCheckpointsForApp(app.id);
                              onDeleteApp(app.id);
                            }}
                            className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                            title="Delete project"
                            aria-label="Delete project"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Prompts section */}
      {showPrompts && (
        <div className="space-y-2">
          {tab === "all" && filteredConvs.length > 0 && (
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Prompts
            </div>
          )}
          <div className="rounded-[22px] bento-card overflow-hidden">
            {filteredConvs.length === 0 ? (
              <div className="py-14 px-4 text-center space-y-3">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {q
                    ? "No saved prompts match your search."
                    : "No saved prompts yet. Start in the Playground to save your first session."}
                </p>
                {!q && (
                  <button
                    type="button"
                    onClick={onNewPrompt}
                    className="h-8 px-3 rounded-lg border border-slate-200 dark:border-white/[0.12] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.05]"
                  >
                    Open Playground
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {filteredConvs.map((conv) => {
                  const selKey = `prompt:${conv.id}`;
                  const isSelected = selectedKeys.has(selKey);
                  return (
                  <div
                    key={conv.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0 flex-1 flex items-center gap-2.5">
                      {selectMode && (
                        <button
                          type="button"
                          onClick={() => toggleSelectKey(selKey)}
                          aria-label={isSelected ? `Deselect ${conv.title}` : `Select ${conv.title}`}
                          className="shrink-0 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-sky-600"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      )}
                      <MessageSquare className="w-4 h-4 text-slate-400 shrink-0" />
                      <div className="min-w-0 flex-1">
                        {editingId === conv.id ? (
                          <input
                            autoFocus
                            type="text"
                            value={editingValue}
                            onChange={(e) => setEditingValue(e.target.value)}
                            onBlur={() => commitRename(conv.id)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") commitRename(conv.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                            className="w-full max-w-sm h-7 px-2 rounded border border-sky-500 bg-white dark:bg-[#0d1524] text-xs text-slate-900 dark:text-slate-100 focus:outline-none"
                          />
                        ) : (
                          <button
                            type="button"
                            onClick={() => (selectMode ? toggleSelectKey(selKey) : onOpenPrompt(conv.id))}
                            className="w-full text-left"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {conv.title}
                              </span>
                              {conv.pinned && (
                                <Pin className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                              {conv.messages.length} msgs · {langLabel(conv.language)} ·{" "}
                              {formatDate(conv.updatedAt)}
                            </div>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {onTogglePinPrompt && (
                        <button
                          type="button"
                          onClick={() => onTogglePinPrompt(conv.id)}
                          className={`w-7 h-7 flex items-center justify-center rounded-full transition-colors ${
                            conv.pinned
                              ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/35"
                              : "text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          }`}
                          title={conv.pinned ? "Unpin prompt" : "Pin prompt"}
                          aria-label={conv.pinned ? "Unpin prompt" : "Pin prompt"}
                        >
                          <Pin className={`w-3.5 h-3.5 ${conv.pinned ? "fill-current" : ""}`} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(conv.id);
                          setEditingValue(conv.title);
                        }}
                        className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                        title="Rename"
                        aria-label="Rename prompt"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onExport(conv.id)}
                        className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                        title="Export Markdown"
                        aria-label="Export prompt"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {onExportMultiScript && (
                        <button
                          type="button"
                          onClick={() => onExportMultiScript(conv)}
                          disabled={conv.messages.length === 0}
                          className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-white/[0.06] disabled:opacity-40 disabled:cursor-not-allowed"
                          title="Export multi-script (Devanagari, Tamil, Telugu, Bengali)"
                          aria-label="Export multi-script transcript"
                        >
                          <Languages className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDelete(conv.id)}
                        className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="Delete"
                        aria-label="Delete prompt"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bilingual chats section */}
      {showBilingual && (filteredBilingual.length > 0 || tab === "bilingual") && (
        <div className="space-y-2">
          {tab === "all" && filteredBilingual.length > 0 && (
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Bilingual chats
            </div>
          )}
          <div className="rounded-[22px] bento-card overflow-hidden">
            {filteredBilingual.length === 0 ? (
              <div className="py-14 px-4 text-center space-y-2">
                <Columns2 className="w-6 h-6 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {q
                    ? "No bilingual chats match your search."
                    : "No saved bilingual chats yet. Open Bilingual mode in Playground to start one."}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {filteredBilingual.map((session) => {
                  const selKey = `bilingual:${session.id}`;
                  const isSelected = selectedKeys.has(selKey);
                  return (
                  <div
                    key={session.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.02]"
                  >
                    <div className="min-w-0 flex-1 flex items-center gap-2.5">
                      {selectMode && (
                        <button
                          type="button"
                          onClick={() => toggleSelectKey(selKey)}
                          aria-label={isSelected ? `Deselect ${session.title}` : `Select ${session.title}`}
                          className="shrink-0 w-5 h-5 flex items-center justify-center text-slate-400 hover:text-sky-600"
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => (selectMode ? toggleSelectKey(selKey) : onOpenBilingual?.(session.id))}
                        className="min-w-0 flex-1 text-left flex items-center gap-3"
                      >
                        <Columns2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {session.title}
                            </span>
                            {session.pinned && (
                              <Pin className="w-3 h-3 text-amber-500 fill-amber-500 shrink-0" />
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                            {langLabel(session.langA)} ⇄ {langLabel(session.langB)} ·{" "}
                            {session.turns.length} turn{session.turns.length === 1 ? "" : "s"} ·{" "}
                            {formatDate(session.updatedAt)}
                          </div>
                        </div>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {onTogglePinBilingual && (
                        <button
                          type="button"
                          onClick={() => onTogglePinBilingual(session.id)}
                          className={`w-7 h-7 flex items-center justify-center rounded-full transition-colors ${
                            session.pinned
                              ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/35"
                              : "text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          }`}
                          title={session.pinned ? "Unpin bilingual chat" : "Pin bilingual chat"}
                          aria-label={session.pinned ? "Unpin bilingual chat" : "Pin bilingual chat"}
                        >
                          <Pin className={`w-3.5 h-3.5 ${session.pinned ? "fill-current" : ""}`} />
                        </button>
                      )}
                      {onExportBilingualMd && (
                        <button
                          type="button"
                          onClick={() => onExportBilingualMd(session.id)}
                          className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/[0.06]"
                          title="Export bilingual Markdown"
                          aria-label="Export bilingual Markdown"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDeleteBilingual && (
                        <button
                          type="button"
                          onClick={() => onDeleteBilingual(session.id)}
                          className="w-7 h-7 flex items-center justify-center rounded text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                          title="Delete bilingual chat"
                          aria-label="Delete bilingual chat"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      <QrShareModal
        open={Boolean(qrTarget)}
        title={qrTarget?.title || ""}
        url={qrTarget?.url || ""}
        onClose={() => setQrTarget(null)}
        onNotify={onNotify}
      />
    </div>
  );
}
