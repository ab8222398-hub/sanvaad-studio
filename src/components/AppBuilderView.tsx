import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Check,
  ChevronDown,
  Code2,
  Columns2,
  Copy,
  CopyPlus,
  Download,
  Eye,
  FileArchive,
  FileCode2,
  FlaskConical,
  GitBranch,
  History,
  Link2,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Rocket,
  Search,
  ShieldCheck,
  Smartphone,
  Tablet,
  Terminal,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  APP_TEMPLATES,
  TEMPLATE_CATEGORIES,
  type AppTemplate,
  type TemplateCategory,
} from "../data/appTemplates";
import {
  WEBSITE_TEMPLATES,
  WEBSITE_TEMPLATE_CATEGORIES,
  type WebsiteTemplate,
  type WebsiteTemplateCategory,
} from "../data/websiteTemplates";
import {
  clearAnalyticsEvents,
  getUtf8Bytes,
  loadAnalyticsEvents,
  recordAnalyticsEvent,
  type AppAnalyticsEvent,
} from "../lib/analytics";
import { buildApp, publishApp, unpublishApp } from "../lib/api";
import {
  injectConsoleBridge,
  PREVIEW_CONSOLE_SOURCE,
  type ConsoleLevel,
  type PreviewConsoleEntry,
} from "../lib/consoleInspector";
import { downloadAppZip, downloadStandaloneHtml } from "../lib/exportApp";
import { enqueueSyncItem, isNetworkFailureError } from "../lib/offlineQueue";
import {
  deleteAllCheckpointsForApp,
  deleteCheckpoint,
  ensureBaselineCheckpoint,
  loadAppCheckpoints,
  renameCheckpoint,
  saveAppCheckpoint,
  togglePinCheckpoint,
  type AppCheckpoint,
} from "../lib/versionHistory";
import type { GeneratedApp } from "../types";
import { BatchTestRunner } from "./BatchTestRunner";
import { BuilderAnalyticsPanel } from "./BuilderAnalyticsPanel";
import { CodeEditorPane } from "./CodeEditorPane";
import { CurrencyConverterWidget } from "./CurrencyConverterWidget";
import { MultiTurnTestSuite } from "./MultiTurnTestSuite";
import { PreLaunchAuditPanel } from "./PreLaunchAuditPanel";
import { PreviewConsolePanel } from "./PreviewConsolePanel";
import { QrShareModal } from "./QrShareModal";
import { inferAppCategory, normalizeTag, TagEditor } from "./TagEditor";
import { VersionHistoryPanel } from "./VersionHistoryPanel";

interface AppBuilderViewProps {
  mode?: "app" | "website";
  apps: GeneratedApp[];
  activeAppId: string | null;
  language: string;
  onSelectApp: (id: string | null) => void;
  onSaveApp: (app: GeneratedApp) => void;
  onDeleteApp: (id: string) => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

// Both app and website builders now offer instant, live-previewable template libraries.

const WEBSITE_STYLES = [
  { id: "modern", label: "Modern" },
  { id: "editorial", label: "Editorial" },
  { id: "heritage", label: "Heritage" },
  { id: "minimal", label: "Minimal" },
  { id: "dark", label: "Dark studio" },
] as const;

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function AppBuilderView({
  mode = "app",
  apps,
  activeAppId,
  language,
  onSelectApp,
  onSaveApp,
  onDeleteApp,
  onNotify,
}: AppBuilderViewProps) {
  const isWebsite = mode === "website";
  const noun = isWebsite ? "website" : "app";

  const [prompt, setPrompt] = useState("");
  const [refinePrompt, setRefinePrompt] = useState("");
  const [stylePreset, setStylePreset] = useState<string>("editorial");
  const [templateCategory, setTemplateCategory] = useState<"All" | TemplateCategory>("All");
  const [websiteCategory, setWebsiteCategory] = useState<"All" | WebsiteTemplateCategory>("All");
  const [templateSearch, setTemplateSearch] = useState("");
  const [savedTagFilter, setSavedTagFilter] = useState<string>("All");
  const [savedSearch, setSavedSearch] = useState("");
  const [previewTemplate, setPreviewTemplate] = useState<AppTemplate | WebsiteTemplate | null>(null);
  const [qrTarget, setQrTarget] = useState<{ title: string; url: string } | null>(null);
  const [landingTab, setLandingTab] = useState<"create" | "analytics">("create");
  const [analyticsEvents, setAnalyticsEvents] = useState<AppAnalyticsEvent[]>(() =>
    loadAnalyticsEvents()
  );
  const [building, setBuilding] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [paneMode, setPaneMode] = useState<"preview" | "code" | "tests" | "history" | "audit">("preview");
  const [testMode, setTestMode] = useState<"batch" | "multiturn">("multiturn");
  const [checkpoints, setCheckpoints] = useState<AppCheckpoint[]>([]);
  const [viewport, setViewport] = useState<"desktop" | "tablet" | "mobile" | "dual">("desktop");
  const [iframeKey, setIframeKey] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [launchedApp, setLaunchedApp] = useState<{
    app: GeneratedApp;
    url: string;
  } | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [exportingZipId, setExportingZipId] = useState<string | null>(null);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleEntries, setConsoleEntries] = useState<PreviewConsoleEntry[]>([]);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const importFileRef = useRef<HTMLInputElement | null>(null);
  const desktopIframeRef = useRef<HTMLIFrameElement | null>(null);
  const mobileIframeRef = useRef<HTMLIFrameElement | null>(null);
  const singleIframeRef = useRef<HTMLIFrameElement | null>(null);

  const activeApp = apps.find((a) => a.id === activeAppId) || null;

  const previewSrcDoc = useMemo(
    () => (activeApp ? injectConsoleBridge(activeApp.html) : ""),
    [activeApp?.html]
  );

  const consoleErrorCount = useMemo(
    () => consoleEntries.filter((e) => e.level === "error").length,
    [consoleEntries]
  );

  useEffect(() => {
    setConsoleEntries([]);
  }, [activeApp?.id, iframeKey]);

  useEffect(() => {
    const handlePreviewMessage = (event: MessageEvent) => {
      const data = event.data;
      if (!data || typeof data !== "object" || data.source !== PREVIEW_CONSOLE_SOURCE) {
        return;
      }
      const allowedWindows = [
        desktopIframeRef.current?.contentWindow,
        mobileIframeRef.current?.contentWindow,
        singleIframeRef.current?.contentWindow,
      ].filter((w): w is Window => Boolean(w));
      if (!event.source || !allowedWindows.includes(event.source as Window)) {
        return;
      }
      const rawLevel = String(data.level || "log");
      const level: ConsoleLevel =
        rawLevel === "error" || rawLevel === "warn" || rawLevel === "info"
          ? rawLevel
          : "log";
      const message = typeof data.message === "string" ? data.message.slice(0, 1200) : String(data.message ?? "");
      const timestamp = typeof data.timestamp === "number" ? data.timestamp : Date.now();
      const entry: PreviewConsoleEntry = {
        id: `${timestamp.toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        level,
        message,
        timestamp,
        source: typeof data.originSource === "string" ? data.originSource : undefined,
      };
      setConsoleEntries((prev) => [...prev.slice(-149), entry]);
    };
    window.addEventListener("message", handlePreviewMessage);
    return () => window.removeEventListener("message", handlePreviewMessage);
  }, []);

  useEffect(() => {
    if (!activeApp) {
      setCheckpoints([]);
      return;
    }
    setCheckpoints(ensureBaselineCheckpoint(activeApp));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeApp?.id]);

  const getAppTags = (app: GeneratedApp): string[] => {
    if (app.tags && app.tags.length > 0) return app.tags;
    return [inferAppCategory(app.name, app.description, app.kind || mode)];
  };

  const handleUpdateTags = (app: GeneratedApp, nextTags: string[]) => {
    onSaveApp({
      ...app,
      tags: nextTags,
      updatedAt: Date.now(),
    });
  };

  // Compute unique category tags across saved items with live counts
  const savedTagCounts = new Map<string, number>();
  for (const app of apps) {
    for (const tag of getAppTags(app)) {
      savedTagCounts.set(tag, (savedTagCounts.get(tag) || 0) + 1);
    }
  }
  const availableSavedTags = Array.from(savedTagCounts.entries()).sort((a, b) => b[1] - a[1]);

  const filteredSavedApps = [...apps]
    .filter((app) => {
      const tags = getAppTags(app);
      if (savedTagFilter !== "All" && !tags.some((t) => t.toLowerCase() === savedTagFilter.toLowerCase())) {
        return false;
      }
      const q = savedSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.description.toLowerCase().includes(q) ||
        tags.some((t) => t.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const filteredTemplates = APP_TEMPLATES.filter((tpl) => {
    if (templateCategory !== "All" && tpl.category !== templateCategory) return false;
    const q = templateSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      tpl.name.toLowerCase().includes(q) ||
      tpl.description.toLowerCase().includes(q) ||
      tpl.category.toLowerCase().includes(q) ||
      tpl.badge.toLowerCase().includes(q)
    );
  });

  const filteredWebsiteTemplates = WEBSITE_TEMPLATES.filter((tpl) => {
    if (websiteCategory !== "All" && tpl.category !== websiteCategory) return false;
    const q = templateSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      tpl.name.toLowerCase().includes(q) ||
      tpl.description.toLowerCase().includes(q) ||
      tpl.category.toLowerCase().includes(q) ||
      tpl.badge.toLowerCase().includes(q)
    );
  });

  const handleUseTemplate = (tpl: AppTemplate) => {
    const now = Date.now();
    const created: GeneratedApp = {
      id: makeId(),
      kind: "app",
      tags: [tpl.category],
      name: tpl.name,
      description: tpl.description,
      html: tpl.html,
      createdAt: now,
      updatedAt: now,
      language,
      revisions: [
        {
          id: makeId(),
          prompt: tpl.initialPrompt,
          summary: tpl.summary,
          createdAt: now,
        },
      ],
    };
    onSaveApp(created);
    const cpResult = saveAppCheckpoint(created, {
      label: "Template baseline",
      prompt: tpl.initialPrompt,
      summary: tpl.summary,
      source: "template",
      force: true,
    });
    setCheckpoints(cpResult.checkpoints);
    onSelectApp(created.id);
    setAnalyticsEvents(
      recordAnalyticsEvent({
        appId: created.id,
        appName: created.name,
        kind: "app",
        type: "template_load",
        durationMs: 0,
        htmlBytes: getUtf8Bytes(created.html),
        success: true,
      })
    );
    setPreviewTemplate(null);
    setPaneMode("preview");
    setIframeKey((k) => k + 1);
    onNotify(`Loaded template "${tpl.name}"`);
  };

  const handleUseWebsiteTemplate = (tpl: WebsiteTemplate) => {
    const now = Date.now();
    const created: GeneratedApp = {
      id: makeId(),
      kind: "website",
      stylePreset: tpl.stylePreset,
      tags: [tpl.category],
      name: tpl.name,
      description: tpl.description,
      html: tpl.html,
      createdAt: now,
      updatedAt: now,
      language,
      revisions: [
        {
          id: makeId(),
          prompt: tpl.initialPrompt,
          summary: tpl.summary,
          createdAt: now,
        },
      ],
    };
    onSaveApp(created);
    const cpResult = saveAppCheckpoint(created, {
      label: "Website template baseline",
      prompt: tpl.initialPrompt,
      summary: tpl.summary,
      source: "template",
      force: true,
    });
    setCheckpoints(cpResult.checkpoints);
    onSelectApp(created.id);
    setAnalyticsEvents(
      recordAnalyticsEvent({
        appId: created.id,
        appName: created.name,
        kind: "website",
        type: "template_load",
        durationMs: 0,
        htmlBytes: getUtf8Bytes(created.html),
        success: true,
      })
    );
    setPreviewTemplate(null);
    setPaneMode("preview");
    setIframeKey((k) => k + 1);
    onNotify(`Loaded website template "${tpl.name}"`);
  };

  const isWebsiteTemplate = (tpl: AppTemplate | WebsiteTemplate): tpl is WebsiteTemplate =>
    "stylePreset" in tpl;

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        exportMenuRef.current &&
        !exportMenuRef.current.contains(event.target as Node)
      ) {
        setExportMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [exportMenuOpen]);

  const handleCreate = async (overridePrompt?: string) => {
    const text = (overridePrompt !== undefined ? overridePrompt : prompt).trim();
    if (!text || building) return;
    setBuilding(true);
    const startedAt = performance.now();
    try {
      const result = await buildApp({
        prompt: text,
        language,
        mode,
        ...(isWebsite ? { stylePreset } : {}),
      });
      const durationMs = Math.round(performance.now() - startedAt);
      const now = Date.now();
      const autoTag =
        normalizeTag(result.category || "") ||
        inferAppCategory(result.name, result.description || text, mode);
      const created: GeneratedApp = {
        id: makeId(),
        kind: mode,
        ...(isWebsite ? { stylePreset } : {}),
        tags: [autoTag],
        name: result.name,
        description: result.description,
        html: result.html,
        createdAt: now,
        updatedAt: now,
        language,
        revisions: [
          {
            id: makeId(),
            prompt: text,
            summary: result.summary,
            createdAt: now,
          },
        ],
      };
      onSaveApp(created);
      const cpResult = saveAppCheckpoint(created, {
        label: "Initial build",
        prompt: text,
        summary: result.summary,
        source: "build",
        force: true,
      });
      setCheckpoints(cpResult.checkpoints);
      onSelectApp(created.id);
      setAnalyticsEvents(
        recordAnalyticsEvent({
          appId: created.id,
          appName: created.name,
          kind: mode,
          type: "build",
          durationMs,
          htmlBytes: getUtf8Bytes(created.html),
          success: true,
        })
      );
      setPrompt("");
      setPaneMode("preview");
      setIframeKey((k) => k + 1);
      onNotify(`Built "${created.name}"`);
    } catch (err) {
      setAnalyticsEvents(
        recordAnalyticsEvent({
          appId: "failed-build",
          appName: text.slice(0, 36),
          kind: mode,
          type: "build",
          durationMs: Math.round(performance.now() - startedAt),
          success: false,
        })
      );
      onNotify(err instanceof Error ? err.message : `Could not build ${noun}.`, "error");
    } finally {
      setBuilding(false);
    }
  };

  const handleRefine = async (overridePrompt?: string) => {
    const text = (overridePrompt ?? refinePrompt).trim();
    if (!activeApp || !text || building) return;
    setBuilding(true);
    const startedAt = performance.now();
    try {
      const result = await buildApp({
        prompt: text,
        currentHtml: activeApp.html,
        currentName: activeApp.name,
        language,
        mode: activeApp.kind || mode,
        stylePreset: activeApp.stylePreset || (isWebsite ? stylePreset : undefined),
      });
      const durationMs = Math.round(performance.now() - startedAt);
      const now = Date.now();
      const updated: GeneratedApp = {
        ...activeApp,
        name: result.name || activeApp.name,
        description: result.description || activeApp.description,
        html: result.html,
        updatedAt: now,
        revisions: [
          ...activeApp.revisions,
          {
            id: makeId(),
            prompt: text,
            summary: result.summary,
            createdAt: now,
          },
        ],
      };
      ensureBaselineCheckpoint(activeApp);
      onSaveApp(updated);
      const cpResult = saveAppCheckpoint(updated, {
        prompt: text,
        summary: result.summary,
        source: "refine",
      });
      setCheckpoints(cpResult.checkpoints);
      if (!cpResult.persisted) {
        onNotify("Updated app, though browser storage is nearly full for checkpoints.", "error");
      }
      setAnalyticsEvents(
        recordAnalyticsEvent({
          appId: updated.id,
          appName: updated.name,
          kind: updated.kind || mode,
          type: "refine",
          durationMs,
          htmlBytes: getUtf8Bytes(updated.html),
          success: true,
        })
      );
      setRefinePrompt("");
      setIframeKey((k) => k + 1);
      onNotify(`Updated "${updated.name}"`);
    } catch (err) {
      setAnalyticsEvents(
        recordAnalyticsEvent({
          appId: activeApp.id,
          appName: activeApp.name,
          kind: activeApp.kind || mode,
          type: "refine",
          durationMs: Math.round(performance.now() - startedAt),
          success: false,
        })
      );
      onNotify(err instanceof Error ? err.message : `Could not update ${noun}.`, "error");
    } finally {
      setBuilding(false);
    }
  };

  const handleSaveManualCheckpoint = (label: string) => {
    if (!activeApp) return;
    const { checkpoints: next, saved, persisted } = saveAppCheckpoint(activeApp, {
      label: label || undefined,
      summary: label ? "Manual checkpoint" : "Saved snapshot",
      source: "manual",
      force: true,
    });
    setCheckpoints(next);
    if (!persisted) {
      onNotify("Could not save checkpoint — browser storage is full.", "error");
      return;
    }
    if (saved) {
      onNotify(`Saved checkpoint v${saved.version}: ${saved.label}`);
    }
  };

  const handleRevertCheckpoint = (checkpoint: AppCheckpoint) => {
    if (!activeApp) return;
    // Safely capture unsaved current HTML before reverting so the revert itself is reversible.
    const existing = loadAppCheckpoints(activeApp.id);
    const matchesAny = existing.some(
      (c) => c.html === activeApp.html && c.name === activeApp.name,
    );
    if (!matchesAny) {
      saveAppCheckpoint(activeApp, {
        label: "Pre-revert backup",
        summary: `Auto-saved before reverting to v${checkpoint.version}`,
        source: "snapshot",
        force: true,
      });
    }

    const now = Date.now();
    const reverted: GeneratedApp = {
      ...activeApp,
      name: checkpoint.name || activeApp.name,
      description: checkpoint.description || activeApp.description,
      tags: checkpoint.tags && checkpoint.tags.length > 0 ? checkpoint.tags : activeApp.tags,
      html: checkpoint.html,
      updatedAt: now,
      revisions: [
        ...activeApp.revisions,
        {
          id: makeId(),
          prompt: `Reverted to v${checkpoint.version}: ${checkpoint.label}`,
          summary: matchesAny
            ? "Restored previously saved checkpoint"
            : "Restored checkpoint (previous state saved as backup)",
          createdAt: now,
        },
      ],
    };

    onSaveApp(reverted);
    setCheckpoints(loadAppCheckpoints(activeApp.id));
    setAnalyticsEvents(
      recordAnalyticsEvent({
        appId: reverted.id,
        appName: reverted.name,
        kind: reverted.kind || mode,
        type: "restore",
        htmlBytes: getUtf8Bytes(reverted.html),
        success: true,
      })
    );
    setIframeKey((k) => k + 1);
    onNotify(`Reverted to v${checkpoint.version}: ${checkpoint.label}`);
  };

  const handleRenameCheckpoint = (checkpointId: string, label: string) => {
    if (!activeApp) return;
    setCheckpoints(renameCheckpoint(activeApp.id, checkpointId, label));
  };

  const handleTogglePinCheckpoint = (checkpointId: string) => {
    if (!activeApp) return;
    setCheckpoints(togglePinCheckpoint(activeApp.id, checkpointId));
  };

  const handleDeleteCheckpoint = (checkpointId: string) => {
    if (!activeApp) return;
    setCheckpoints(deleteCheckpoint(activeApp.id, checkpointId));
    onNotify("Checkpoint removed");
  };

  const handleSaveCodeEdit = (nextHtml: string) => {
    if (!activeApp || nextHtml === activeApp.html) return;
    ensureBaselineCheckpoint(activeApp);
    const now = Date.now();
    const updated: GeneratedApp = {
      ...activeApp,
      html: nextHtml,
      updatedAt: now,
      revisions: [
        ...activeApp.revisions,
        {
          id: makeId(),
          prompt: "Manual code edit",
          summary: "Edited index.html directly in Code editor",
          createdAt: now,
        },
      ],
    };
    onSaveApp(updated);
    const cpResult = saveAppCheckpoint(updated, {
      label: "Manual code edit",
      prompt: "Manual code edit",
      summary: "Edited index.html directly",
      source: "manual",
      force: true,
    });
    setCheckpoints(cpResult.checkpoints);
    setAnalyticsEvents(
      recordAnalyticsEvent({
        appId: updated.id,
        appName: updated.name,
        kind: updated.kind || mode,
        type: "code_edit",
        htmlBytes: getUtf8Bytes(updated.html),
        success: true,
      }),
    );
    setIframeKey((k) => k + 1);
    onNotify(
      cpResult.saved
        ? `Saved changes as checkpoint v${cpResult.saved.version}`
        : "Saved code changes",
    );
  };

  const handleDuplicateApp = (target: GeneratedApp) => {
    const now = Date.now();
    const copyName = target.name.endsWith("(Copy)") ? target.name : `${target.name} (Copy)`;
    const cloned: GeneratedApp = {
      id: makeId(),
      kind: target.kind || mode,
      stylePreset: target.stylePreset,
      tags: target.tags ? [...target.tags] : undefined,
      name: copyName,
      description: target.description,
      html: target.html,
      createdAt: now,
      updatedAt: now,
      language: target.language || language,
      revisions: [
        {
          id: makeId(),
          prompt: `Duplicated from "${target.name}"`,
          summary: "Independent copy ready to customize",
          createdAt: now,
        },
      ],
    };
    onSaveApp(cloned);
    const cpResult = saveAppCheckpoint(cloned, {
      label: `Copy of ${target.name}`,
      summary: "Initial snapshot from duplicate",
      source: "manual",
      force: true,
    });
    setCheckpoints(cpResult.checkpoints);
    setExportMenuOpen(false);
    onSelectApp(cloned.id);
    setPaneMode("preview");
    setIframeKey((k) => k + 1);
    onNotify(`Duplicated "${target.name}"`);
  };

  const handleImportHtmlFile = async (file: File) => {
    if (file.size > 2_000_000) {
      onNotify("HTML file is too large (max 2 MB).", "error");
      return;
    }
    try {
      const html = await file.text();
      if (!html.trim()) {
        onNotify("Selected file is empty.", "error");
        return;
      }
      const titleMatch = html.match(/<title[^>]*>([^<]{1,80})<\/title>/i);
      const fallbackName = file.name.replace(/\.html?$/i, "").replace(/[-_]+/g, " ").trim();
      const name = (titleMatch?.[1] || fallbackName || "Imported App").trim();
      const now = Date.now();
      const autoTag = inferAppCategory(name, file.name, mode);
      const created: GeneratedApp = {
        id: makeId(),
        kind: mode,
        tags: [autoTag],
        name,
        description: `Imported from ${file.name}`,
        html,
        createdAt: now,
        updatedAt: now,
        language,
        revisions: [
          {
            id: makeId(),
            prompt: `Imported ${file.name}`,
            summary: "Loaded local HTML file into App Builder",
            createdAt: now,
          },
        ],
      };
      onSaveApp(created);
      const cpResult = saveAppCheckpoint(created, {
        label: "Imported baseline",
        summary: `Imported from ${file.name}`,
        source: "manual",
        force: true,
      });
      setCheckpoints(cpResult.checkpoints);
      onSelectApp(created.id);
      setPaneMode("code");
      setIframeKey((k) => k + 1);
      onNotify(`Imported "${created.name}"`);
    } catch {
      onNotify("Could not read HTML file.", "error");
    }
  };

  const handleUnpublish = async (target: GeneratedApp) => {
    if (!target.launchedSlug) return;
    try {
      await unpublishApp(target.launchedSlug);
      onSaveApp({
        ...target,
        launchedSlug: undefined,
        launchedUrl: undefined,
        updatedAt: Date.now(),
      });
      setConfirmUnpublish(false);
      onNotify(`Unpublished "${target.name}"`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not unpublish app.", "error");
    }
  };

  const handleLaunch = async (target: GeneratedApp) => {
    if (launching) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      enqueueSyncItem({
        type: "publish_app",
        label: `Launch ${target.name}`,
        detail: isWebsite ? "Website publish queued offline" : "App publish queued offline",
        payload: {
          appId: target.id,
          name: target.name,
          html: target.html,
          slug: target.launchedSlug,
        },
      });
      onNotify(`Offline — queued "${target.name}" launch for automatic sync`);
      return;
    }
    setLaunching(true);
    const startedAt = performance.now();
    try {
      const published = await publishApp({
        name: target.name,
        html: target.html,
        slug: target.launchedSlug,
      });
      const fullUrl = `${window.location.origin}${published.url}`;
      const updated: GeneratedApp = {
        ...target,
        launchedSlug: published.slug,
        launchedUrl: published.url,
        updatedAt: Date.now(),
      };
      onSaveApp(updated);
      setAnalyticsEvents(
        recordAnalyticsEvent({
          appId: updated.id,
          appName: updated.name,
          kind: updated.kind || mode,
          type: "launch",
          durationMs: Math.round(performance.now() - startedAt),
          htmlBytes: getUtf8Bytes(updated.html),
          success: true,
        })
      );
      setLaunchedApp({
        app: updated,
        url: fullUrl,
      });
      onNotify(`Launched "${target.name}"`);
    } catch (err) {
      if (isNetworkFailureError(err)) {
        enqueueSyncItem({
          type: "publish_app",
          label: `Launch ${target.name}`,
          detail: "Queued after connection drop",
          payload: {
            appId: target.id,
            name: target.name,
            html: target.html,
            slug: target.launchedSlug,
          },
        });
        onNotify(`Connection lost — queued "${target.name}" launch for sync`, "error");
        return;
      }
      setAnalyticsEvents(
        recordAnalyticsEvent({
          appId: target.id,
          appName: target.name,
          kind: target.kind || mode,
          type: "launch",
          durationMs: Math.round(performance.now() - startedAt),
          success: false,
        })
      );
      onNotify(err instanceof Error ? err.message : "Could not launch app.", "error");
    } finally {
      setLaunching(false);
    }
  };

  const handleDownloadHtml = (app: GeneratedApp) => {
    const { filename, bytes } = downloadStandaloneHtml(app);
    setAnalyticsEvents(
      recordAnalyticsEvent({
        appId: app.id,
        appName: app.name,
        kind: app.kind || mode,
        type: "export_html",
        htmlBytes: bytes,
        exportBytes: bytes,
        success: true,
      })
    );
    setExportMenuOpen(false);
    onNotify(`Downloaded ${filename}`);
  };

  const handleDownloadZip = async (app: GeneratedApp) => {
    if (exportingZipId) return;
    setExportingZipId(app.id);
    setExportMenuOpen(false);
    try {
      const { filename, bytes } = await downloadAppZip(app);
      setAnalyticsEvents(
        recordAnalyticsEvent({
          appId: app.id,
          appName: app.name,
          kind: app.kind || mode,
          type: "export_zip",
          htmlBytes: getUtf8Bytes(app.html),
          exportBytes: bytes,
          success: true,
        })
      );
      onNotify(`Exported ${filename}`);
    } catch (err) {
      setAnalyticsEvents(
        recordAnalyticsEvent({
          appId: app.id,
          appName: app.name,
          kind: app.kind || mode,
          type: "export_zip",
          success: false,
        })
      );
      onNotify(
        err instanceof Error ? err.message : "Could not create ZIP archive.",
        "error",
      );
    } finally {
      setExportingZipId(null);
    }
  };

  const handleCopyCode = async (app: GeneratedApp, overrideHtml?: string) => {
    const content = overrideHtml ?? app.html;
    try {
      await navigator.clipboard.writeText(content);
      setAnalyticsEvents(
        recordAnalyticsEvent({
          appId: app.id,
          appName: app.name,
          kind: app.kind || mode,
          type: "copy_code",
          exportBytes: getUtf8Bytes(content),
          success: true,
        })
      );
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
      onNotify("Copied HTML code");
    } catch {
      onNotify("Clipboard unavailable", "error");
    }
  };

  const handleCopyLaunchUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
      onNotify("Copied live app URL");
    } catch {
      onNotify("Clipboard unavailable", "error");
    }
  };

  const commitName = () => {
    if (activeApp && nameDraft.trim()) {
      onSaveApp({ ...activeApp, name: nameDraft.trim(), updatedAt: Date.now() });
    }
    setEditingName(false);
  };

  // Fullscreen live launched app overlay
  if (launchedApp) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-[#0d1524]">
        <div className="h-12 px-4 flex items-center justify-between gap-3 bg-[#141e2f] border-b border-white/[0.1] text-slate-100 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Rocket className="w-4 h-4 text-sky-400 shrink-0" />
            <span
              className="text-sm font-semibold truncate"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {launchedApp.app.name}
            </span>
            <span className="hidden sm:inline text-xs text-slate-400 truncate max-w-[260px] font-mono">
              {launchedApp.url}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDownloadZip(launchedApp.app)}
              disabled={exportingZipId === launchedApp.app.id}
              className="h-8 px-3 rounded-full border border-white/[0.14] text-xs font-medium text-slate-200 hover:bg-white/[0.08] inline-flex items-center gap-1.5 disabled:opacity-50"
              title="Export app as ZIP package"
            >
              {exportingZipId === launchedApp.app.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileArchive className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Export ZIP</span>
            </button>
            <button
              type="button"
              onClick={() => setQrTarget({ title: launchedApp.app.name, url: launchedApp.url })}
              className="h-8 px-3 rounded-full border border-white/[0.14] text-xs font-medium text-slate-200 hover:bg-white/[0.08] inline-flex items-center gap-1.5"
              title="Share QR code"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">QR</span>
            </button>
            <button
              type="button"
              onClick={() => handleCopyLaunchUrl(launchedApp.url)}
              className="h-8 px-3 rounded-full border border-white/[0.14] text-xs font-medium text-slate-200 hover:bg-white/[0.08] inline-flex items-center gap-1.5"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-sky-400" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{copiedLink ? "Copied URL" : "Copy link"}</span>
            </button>
            <button
              type="button"
              onClick={() => setLaunchedApp(null)}
              className="h-8 px-3 rounded-full bento-cta-sky text-xs font-medium inline-flex items-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" />
              <span>Exit launch</span>
            </button>
          </div>
        </div>

        <iframe
          title={`Launched: ${launchedApp.app.name}`}
          srcDoc={launchedApp.app.html}
          sandbox="allow-scripts allow-forms allow-downloads"
          className="flex-1 w-full bg-white border-0"
        />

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

  // Landing / Create view when no app is open
  if (!activeApp) {
    return (
      <div className="flex-1 overflow-y-auto">
        <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-7">
          {/* Segmented Builder / Analytics switch + Import HTML */}
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <div className="inline-flex items-center p-1 rounded-full bento-card-pure">
              <button
                type="button"
                onClick={() => setLandingTab("create")}
                className={`h-8.5 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  landingTab === "create"
                    ? "bento-cta-dark shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isWebsite ? "Website builder" : "App builder"}</span>
              </button>
              <button
                type="button"
                onClick={() => setLandingTab("analytics")}
                className={`h-8.5 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  landingTab === "analytics"
                    ? "bento-cta-dark shadow-xs"
                    : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Analytics</span>
                {analyticsEvents.length > 0 && (
                  <span className={`text-[10px] tabular-nums ${landingTab === "analytics" ? "opacity-80" : "text-slate-400"}`}>
                    {analyticsEvents.length}
                  </span>
                )}
              </button>
            </div>

            <input
              ref={importFileRef}
              type="file"
              accept=".html,.htm,text/html"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void handleImportHtmlFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => importFileRef.current?.click()}
              className="h-9.5 px-4 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
              title="Import an existing standalone HTML file"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import HTML</span>
            </button>

            <CurrencyConverterWidget align="right" onNotify={onNotify} />
          </div>

          {landingTab === "analytics" ? (
            <BuilderAnalyticsPanel
              events={analyticsEvents}
              apps={apps}
              onSelectApp={(id) => {
                setLandingTab("create");
                onSelectApp(id);
                setPaneMode("preview");
              }}
              onClearAnalytics={() => {
                clearAnalyticsEvents();
                setAnalyticsEvents([]);
                onNotify("Cleared analytics history");
              }}
              onNotify={onNotify}
            />
          ) : (
          <>
          <div className="text-center max-w-xl mx-auto space-y-2.5">
            <h1
              className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
              style={{ fontFamily: "var(--font-display)", textWrap: "balance" }}
            >
              {isWebsite ? "Build and launch websites" : "Build and launch web apps"}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {isWebsite
                ? "Describe your business, portfolio, cafe, or event in English, Hinglish, or any Indian language. Samvaad Studio designs a responsive website you can preview, export as ZIP, or launch live."
                : "Describe an idea in English, Hinglish, or any Indian language. Samvaad Studio writes a working app, previews it live, and launches it with a shareable URL."}
            </p>
          </div>

          {/* Primary prompt box */}
          <div className="rounded-[24px] bento-card p-5 space-y-3">
            <textarea
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                  e.preventDefault();
                  handleCreate();
                }
              }}
              placeholder={
                isWebsite
                  ? "e.g., Build a warm website for an organic spice & chai brand in Jaipur with story section, product catalog in ₹ INR, FAQ, and wholesale inquiry form..."
                  : "e.g., Build a GST invoice generator for Indian freelancers with CGST/SGST calculation, ₹ INR formatting, and printable preview..."
              }
              className="w-full bg-transparent text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none"
            />

            {isWebsite && (
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.06]">
                <span className="text-[11px] text-slate-500 dark:text-slate-400 mr-1">
                  Visual style:
                </span>
                {WEBSITE_STYLES.map((style) => {
                  const selected = stylePreset === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => setStylePreset(style.id)}
                      className={`h-7 px-3 rounded-full text-[11px] font-medium transition-colors ${
                        selected
                          ? "bento-cta-sky"
                          : "bento-control"
                      }`}
                    >
                      {style.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[11px] text-slate-400">
                {isWebsite
                  ? "Responsive multi-section site · ZIP export · Ready to launch"
                  : "Single-file HTML app · Safe sandbox preview · Ready to launch"}
              </span>
              <button
                type="button"
                disabled={!prompt.trim() || building}
                onClick={() => handleCreate()}
                className="h-9.5 px-5 rounded-full bento-cta-dark text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 shrink-0 shadow-sm"
              >
                {building ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{isWebsite ? "Building website..." : "Building app..."}</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>{isWebsite ? "Build website" : "Build app"}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Instant Template Library (Websites OR Apps) */}
          {isWebsite ? (
            <div className="space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Website template library
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Preview and launch complete responsive Indian business websites in one click.
                  </p>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={templateSearch}
                    onChange={(e) => setTemplateSearch(e.target.value)}
                    placeholder="Search website templates..."
                    aria-label="Search website templates"
                    className="w-full h-8.5 pl-8.5 pr-3 rounded-full border border-slate-200/80 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {WEBSITE_TEMPLATE_CATEGORIES.map((cat) => {
                  const active = websiteCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setWebsiteCategory(cat)}
                      className={`h-7 px-3 rounded-full text-[11px] font-medium transition-colors ${
                        active ? "bento-cta-sky" : "bento-control"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {filteredWebsiteTemplates.length === 0 ? (
                <div className="p-8 text-center rounded-[20px] border border-dashed border-slate-300/70 dark:border-white/[0.12] text-xs text-slate-500 dark:text-slate-400">
                  No website templates match your search.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredWebsiteTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="p-4 rounded-[20px] bento-card bento-card-hover flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {tpl.badge}
                          </span>
                          <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                            Live preview
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {tpl.name}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {tpl.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => handleUseWebsiteTemplate(tpl)}
                          className="h-7.5 px-3 rounded-full bento-cta-dark text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Use template</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(tpl)}
                          className="h-7.5 px-3 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Template library
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Load popular Indian apps instantly, then customize or launch them.
                  </p>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={templateSearch}
                    onChange={(e) => setTemplateSearch(e.target.value)}
                    placeholder="Search templates..."
                    aria-label="Search templates"
                    className="w-full h-8.5 pl-8.5 pr-3 rounded-full border border-slate-200/80 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {TEMPLATE_CATEGORIES.map((cat) => {
                  const active = templateCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTemplateCategory(cat)}
                      className={`h-7 px-3 rounded-full text-[11px] font-medium transition-colors ${
                        active ? "bento-cta-sky" : "bento-control"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {filteredTemplates.length === 0 ? (
                <div className="p-8 text-center rounded-[20px] border border-dashed border-slate-300/70 dark:border-white/[0.12] text-xs text-slate-500 dark:text-slate-400">
                  No templates match your search.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredTemplates.map((tpl) => (
                    <div
                      key={tpl.id}
                      className="p-4 rounded-[20px] bento-card bento-card-hover flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            {tpl.badge}
                          </span>
                          <span className="text-[10px] font-semibold text-sky-600 dark:text-sky-400">
                            Instant load
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {tpl.name}
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2">
                          {tpl.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.06]">
                        <button
                          type="button"
                          onClick={() => handleUseTemplate(tpl)}
                          className="h-7.5 px-3 rounded-full bento-cta-dark text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Use template</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTemplate(tpl)}
                          className="h-7.5 px-3 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Preview</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Saved apps / websites */}
          {apps.length > 0 && (
            <div className="space-y-3 pt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {isWebsite ? `Your websites (${apps.length})` : `Your apps (${apps.length})`}
                </div>
                {apps.length >= 2 && (
                  <div className="relative w-full sm:w-52">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={savedSearch}
                      onChange={(e) => setSavedSearch(e.target.value)}
                      placeholder={`Filter saved ${isWebsite ? "sites" : "apps"}...`}
                      aria-label={`Filter saved ${isWebsite ? "websites" : "apps"}`}
                      className="w-full h-8 pl-8.5 pr-3 rounded-full border border-slate-200/80 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                )}
              </div>

              {availableSavedTags.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSavedTagFilter("All")}
                    className={`h-6.5 px-2.5 rounded-full text-[11px] font-medium transition-colors tabular-nums ${
                      savedTagFilter === "All" ? "bento-cta-sky" : "bento-control"
                    }`}
                  >
                    All ({apps.length})
                  </button>
                  {availableSavedTags.map(([tag, count]) => {
                    const active = savedTagFilter.toLowerCase() === tag.toLowerCase();
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSavedTagFilter(active ? "All" : tag)}
                        className={`h-6.5 px-2.5 rounded-full text-[11px] font-medium transition-colors tabular-nums ${
                          active ? "bento-cta-sky" : "bento-control"
                        }`}
                      >
                        {tag} ({count})
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredSavedApps.length === 0 ? (
                <div className="p-6 text-center rounded-[20px] border border-dashed border-slate-300/70 dark:border-white/[0.12] text-xs text-slate-500 dark:text-slate-400">
                  No saved {isWebsite ? "websites" : "apps"} match this filter.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredSavedApps.map((app) => (
                    <div
                      key={app.id}
                      className="p-4 rounded-[20px] bento-card bento-card-hover flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectApp(app.id);
                              setPaneMode("preview");
                            }}
                            className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400 text-left truncate"
                          >
                            {app.name}
                          </button>
                          {app.launchedUrl && (
                            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                              Live
                            </span>
                          )}
                        </div>
                        {app.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {app.description}
                          </p>
                        )}
                        <TagEditor
                          tags={getAppTags(app)}
                          mode={app.kind || mode}
                          onChange={(nextTags) => handleUpdateTags(app, nextTags)}
                          compact
                        />
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-900/[0.06] dark:border-white/[0.06]">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSelectApp(app.id)}
                            className="h-7 px-3 rounded-full bento-control text-xs font-medium"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleLaunch(app)}
                            disabled={launching}
                            className="h-7 px-3 rounded-full bento-cta-dark text-xs font-medium inline-flex items-center gap-1"
                          >
                            <Rocket className="w-3 h-3" />
                            <span>Launch</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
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
                          <button
                            type="button"
                            onClick={() => handleDuplicateApp(app)}
                            className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-white/[0.06]"
                            title={`Duplicate ${noun}`}
                            aria-label={`Duplicate ${noun}`}
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadZip(app)}
                            disabled={exportingZipId === app.id}
                            className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 hover:bg-sky-50 dark:hover:bg-white/[0.06] disabled:opacity-50"
                            title="Export ZIP package"
                            aria-label="Export ZIP package"
                          >
                            {exportingZipId === app.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <FileArchive className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadHtml(app)}
                            className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-sky-50 dark:hover:bg-white/[0.06]"
                            title="Download standalone HTML"
                            aria-label="Download HTML"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteAllCheckpointsForApp(app.id);
                              onDeleteApp(app.id);
                            }}
                            className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title={`Delete ${noun}`}
                            aria-label={`Delete ${noun}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
          </>
          )}
        </div>

        {/* Sandboxed live template preview modal */}
        {previewTemplate && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={`Preview template: ${previewTemplate.name}`}
            onClick={() => setPreviewTemplate(null)}
          >
            <div
              className="w-full max-w-5xl h-[86vh] rounded-[24px] bento-card-pure shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="h-14 px-5 border-b border-slate-900/[0.07] dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {previewTemplate.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {previewTemplate.badge} · Interactive sandbox preview
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      isWebsiteTemplate(previewTemplate)
                        ? handleUseWebsiteTemplate(previewTemplate)
                        : handleUseTemplate(previewTemplate)
                    }
                    className="h-8.5 px-4 rounded-full bento-cta-dark text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Use template</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTemplate(null)}
                    className="w-8.5 h-8.5 flex items-center justify-center rounded-full bento-control"
                    aria-label="Close template preview"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <iframe
                title={`Template preview: ${previewTemplate.name}`}
                srcDoc={previewTemplate.html}
                sandbox="allow-scripts allow-forms allow-downloads"
                className="flex-1 w-full border-0 bg-white"
              />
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

  // Active split-pane App Studio editor & live preview
  return (
    <div className="flex-1 min-h-0 flex flex-col bento-card md:rounded-[24px] overflow-hidden">
      {/* Builder toolbar */}
      <div className="h-12 px-3 sm:px-4 border-b border-slate-900/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-[#131c2c] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => onSelectApp(null)}
            className="h-7.5 px-2 rounded-md text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.06] inline-flex items-center gap-1 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{isWebsite ? "Websites" : "Apps"}</span>
          </button>

          <span className="text-slate-300 dark:text-white/[0.15]">/</span>

          {editingName ? (
            <input
              autoFocus
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitName();
                if (e.key === "Escape") setEditingName(false);
              }}
              className="h-7 px-2 rounded-lg border border-sky-500 bg-white dark:bg-[#0d1524] text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setNameDraft(activeApp.name);
                setEditingName(true);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400 truncate max-w-[200px]"
              title={`Rename ${noun}`}
            >
              <span className="truncate">{activeApp.name}</span>
              <Pencil className="w-3 h-3 text-slate-400 shrink-0" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Preview / Code toggle */}
          <div className="flex items-center p-0.5 rounded-full bg-sky-100/80 dark:bg-[#0d1524]">
            <button
              type="button"
              onClick={() => setPaneMode("preview")}
              className={`h-6.5 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                paneMode === "preview"
                  ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Eye className="w-3 h-3" />
              <span className="hidden sm:inline">Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setPaneMode("code")}
              className={`h-6.5 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                paneMode === "code"
                  ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <Code2 className="w-3 h-3" />
              <span className="hidden sm:inline">Code</span>
            </button>
            <button
              type="button"
              onClick={() => setPaneMode("tests")}
              className={`h-6.5 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                paneMode === "tests"
                  ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
            >
              <FlaskConical className="w-3 h-3" />
              <span className="hidden sm:inline">Tests</span>
            </button>
            <button
              type="button"
              onClick={() => setPaneMode("history")}
              className={`h-6.5 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                paneMode === "history"
                  ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
              title="Version history & checkpoints"
            >
              <History className="w-3 h-3" />
              <span className="hidden sm:inline">History</span>
              {checkpoints.length > 0 && (
                <span className="hidden md:inline text-[10px] font-mono text-slate-400 tabular-nums">
                  {checkpoints.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setPaneMode("audit")}
              className={`h-6.5 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                paneMode === "audit"
                  ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-xs"
                  : "text-slate-500 dark:text-slate-400"
              }`}
              title="Pre-launch mobile, SEO & accessibility audit"
            >
              <ShieldCheck className="w-3 h-3" />
              <span className="hidden sm:inline">Audit</span>
            </button>
          </div>

          {paneMode === "preview" && (
            <>
              <div className="hidden sm:flex items-center p-0.5 rounded-full border border-slate-200/80 dark:border-white/[0.1] bg-white dark:bg-[#0d1524]">
                <button
                  type="button"
                  onClick={() => setViewport("desktop")}
                  className={`w-6.5 h-6.5 flex items-center justify-center rounded-full transition-colors ${
                    viewport === "desktop"
                      ? "bg-sky-100 dark:bg-[#1a2840] text-slate-900 dark:text-slate-100"
                      : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                  title="Desktop preview"
                  aria-label="Desktop preview"
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport("tablet")}
                  className={`w-6.5 h-6.5 flex items-center justify-center rounded-full transition-colors ${
                    viewport === "tablet"
                      ? "bg-sky-100 dark:bg-[#1a2840] text-slate-900 dark:text-slate-100"
                      : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                  title="Tablet preview (768px)"
                  aria-label="Tablet preview"
                >
                  <Tablet className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport("mobile")}
                  className={`w-6.5 h-6.5 flex items-center justify-center rounded-full transition-colors ${
                    viewport === "mobile"
                      ? "bg-sky-100 dark:bg-[#1a2840] text-slate-900 dark:text-slate-100"
                      : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                  title="Mobile preview (390px)"
                  aria-label="Mobile preview"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport("dual")}
                  className={`w-6.5 h-6.5 flex items-center justify-center rounded-full transition-colors ${
                    viewport === "dual"
                      ? "bg-sky-100 dark:bg-[#1a2840] text-slate-900 dark:text-slate-100"
                      : "text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  }`}
                  title="Side-by-side desktop & mobile preview"
                  aria-label="Dual desktop and mobile preview"
                >
                  <Columns2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIframeKey((k) => k + 1);
                  setAnalyticsEvents(
                    recordAnalyticsEvent({
                      appId: activeApp.id,
                      appName: activeApp.name,
                      kind: activeApp.kind || mode,
                      type: "preview_reload",
                      htmlBytes: getUtf8Bytes(activeApp.html),
                      success: true,
                    })
                  );
                }}
                className="w-7.5 h-7.5 flex items-center justify-center rounded-full bento-control"
                title="Reload preview"
                aria-label="Reload preview"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setConsoleOpen((v) => !v)}
                className={`h-7.5 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 transition-colors ${
                  consoleOpen
                    ? "bento-cta-dark shadow-xs"
                    : consoleErrorCount > 0
                    ? "bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-700/70 text-rose-700 dark:text-rose-200"
                    : "bento-control"
                }`}
                title="Toggle live console & error inspector"
                aria-label="Toggle live console"
                aria-pressed={consoleOpen}
              >
                <Terminal className="w-3.5 h-3.5" />
                <span className="hidden lg:inline">Console</span>
                {consoleErrorCount > 0 && (
                  <span className="px-1.5 py-0 rounded-full bg-rose-500 text-white text-[9px] font-semibold tabular-nums leading-4">
                    {consoleErrorCount}
                  </span>
                )}
              </button>
            </>
          )}

          <CurrencyConverterWidget compact align="right" onNotify={onNotify} />

          <div className="relative" ref={exportMenuRef}>
            <button
              type="button"
              onClick={() => setExportMenuOpen((open) => !open)}
              disabled={exportingZipId === activeApp.id}
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              className="h-8 px-3 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50"
              title="Export app package"
            >
              {exportingZipId === activeApp.id ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Export</span>
              <ChevronDown className="w-3 h-3 text-slate-400" />
            </button>

            {exportMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-1.5 w-64 rounded-2xl bento-card-pure shadow-xl p-1.5 z-30"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleDownloadZip(activeApp)}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/[0.06] flex items-start gap-2.5 transition-colors"
                >
                  <FileArchive className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      ZIP package (.zip)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      index.html, manifest, README &amp; metadata
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleDownloadHtml(activeApp)}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/[0.06] flex items-start gap-2.5 transition-colors"
                >
                  <FileCode2 className="w-4 h-4 text-slate-600 dark:text-slate-300 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100">
                      Standalone HTML (.html)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      Single self-contained offline file
                    </div>
                  </div>
                </button>
                <div className="my-1 border-t border-slate-100 dark:border-white/[0.08]" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setExportMenuOpen(false);
                    handleCopyCode(activeApp);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/[0.06] flex items-center gap-2.5 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Copy full HTML
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleDuplicateApp(activeApp)}
                  className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-white/[0.06] flex items-center gap-2.5 transition-colors"
                >
                  <CopyPlus className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Duplicate {noun}
                  </span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={launching}
            onClick={() => handleLaunch(activeApp)}
            className="h-8 px-3.5 rounded-full bento-cta-dark text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
          >
            {launching ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Rocket className="w-3.5 h-3.5" />
            )}
            <span>{isWebsite ? "Launch site" : "Launch app"}</span>
          </button>
        </div>
      </div>

      {/* Split body: revisions/refine on left + live preview/code on right */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Revisions & refine sidebar */}
        <div className="w-full lg:w-[292px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-900/[0.06] dark:border-white/[0.08] bg-white/75 dark:bg-[#111927] flex flex-col max-h-[220px] lg:max-h-none">
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            <div className="pb-2.5 border-b border-slate-100 dark:border-white/[0.06] space-y-1.5">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Categories
              </div>
              <TagEditor
                tags={getAppTags(activeApp)}
                mode={activeApp.kind || mode}
                onChange={(nextTags) => handleUpdateTags(activeApp, nextTags)}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Build history
              </div>
              <button
                type="button"
                onClick={() => setPaneMode("history")}
                className="text-[10px] font-medium text-sky-600 dark:text-sky-400 hover:underline inline-flex items-center gap-1"
              >
                <History className="w-3 h-3" />
                <span>
                  {checkpoints.length > 0 ? `${checkpoints.length} checkpoints` : "History"}
                </span>
              </button>
            </div>
            {activeApp.revisions.map((rev, idx) => (
              <button
                key={rev.id}
                type="button"
                onClick={() => setPaneMode("history")}
                className="w-full text-left p-2.5 rounded-xl border border-slate-200/70 dark:border-white/[0.07] bg-sky-50/40 dark:bg-[#172235] hover:border-sky-400/60 dark:hover:border-sky-500/40 transition-colors space-y-1"
              >
                <div className="text-[10px] font-medium text-slate-400 tabular-nums">
                  Version {idx + 1}
                </div>
                <p className="text-xs text-slate-800 dark:text-slate-200 leading-snug">
                  {rev.prompt}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {rev.summary}
                </p>
              </button>
            ))}

            {activeApp.launchedUrl && (
              <div className="p-3 rounded-xl border border-sky-200 dark:border-sky-500/30 bg-sky-50/70 dark:bg-sky-500/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                    Live URL ready
                  </div>
                  {confirmUnpublish ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleUnpublish(activeApp)}
                        className="text-[10px] font-semibold text-rose-600 dark:text-rose-400 hover:underline"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmUnpublish(false)}
                        className="text-[10px] text-slate-500 hover:text-slate-700 dark:hover:text-slate-200"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmUnpublish(true)}
                      className="text-[10px] font-medium text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      Unpublish
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyLaunchUrl(`${window.location.origin}${activeApp.launchedUrl}`)
                  }
                  className="w-full text-left text-[11px] font-mono text-sky-700 dark:text-sky-300 truncate hover:underline"
                >
                  {activeApp.launchedUrl}
                </button>
                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyLaunchUrl(`${window.location.origin}${activeApp.launchedUrl}`)
                    }
                    className="flex-1 h-7 rounded-full bento-control text-[11px] font-medium inline-flex items-center justify-center gap-1"
                  >
                    <Link2 className="w-3 h-3" />
                    <span>Copy link</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setQrTarget({
                        title: activeApp.name,
                        url: `${window.location.origin}${activeApp.launchedUrl}`,
                      })
                    }
                    className="h-7 px-3 rounded-full bento-cta-dark text-[11px] font-medium inline-flex items-center gap-1"
                  >
                    <QrCode className="w-3 h-3" />
                    <span>QR</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Refine prompt input */}
          <div className="p-3 border-t border-slate-200/70 dark:border-white/[0.07] shrink-0 space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {[
                { label: "₹ INR & GST", text: "Add ₹ INR currency formatting and an automatic GST breakdown (CGST/SGST)." },
                { label: "Hindi toggle", text: "Add a clean English / हिन्दी language toggle switching all key headings, labels, and buttons." },
                { label: "UPI QR section", text: "Add a UPI payment section with an editable UPI ID, amount summary, and clean QR placeholder card." },
                { label: "Mobile polish", text: "Tighten spacing, touch targets (min 44px), and typography for comfortable phone usage." },
                { label: "Dark mode", text: "Add a working Light / Dark mode toggle using crisp accessible contrast." },
                { label: "Print / Receipt", text: "Add a print-friendly receipt / summary view with a Print button." },
              ].map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={building}
                  onClick={() =>
                    setRefinePrompt((prev) =>
                      prev.trim() ? `${prev.trim()} ${chip.text}` : chip.text
                    )
                  }
                  className="shrink-0 h-6.5 px-2.5 rounded-full border border-slate-200/90 dark:border-white/[0.12] bg-white dark:bg-[#111a2c] hover:border-sky-400/70 dark:hover:border-sky-400/50 hover:bg-sky-50/70 dark:hover:bg-sky-500/15 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  + {chip.label}
                </button>
              ))}
            </div>
            <div className="flex items-end gap-1.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.1] bg-slate-50 dark:bg-[#0d1524] p-2">
              <textarea
                rows={2}
                value={refinePrompt}
                onChange={(e) => setRefinePrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void handleRefine();
                  }
                }}
                placeholder={
                  isWebsite
                    ? "Ask to adjust sections, typography, colors, Hindi text..."
                    : "Ask to change colors, add Hindi labels, new features..."
                }
                className="flex-1 bg-transparent text-xs leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none focus:outline-none"
              />
              <button
                type="button"
                disabled={!refinePrompt.trim() || building}
                onClick={() => void handleRefine()}
                className="w-8 h-8 flex items-center justify-center rounded-full bento-cta-dark disabled:opacity-45 shrink-0"
                aria-label={`Update ${noun}`}
                title={`Update ${noun}`}
              >
                {building ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ArrowUp className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Live preview or code pane */}
        <div className="flex-1 min-w-0 min-h-0 bg-slate-100/70 dark:bg-transparent flex flex-col items-center justify-center p-0 sm:p-4 relative">
          {building && (
            <div className="absolute inset-0 bg-slate-900/35 backdrop-blur-[1px] z-10 flex items-center justify-center">
              <div className="px-4 py-2.5 rounded-2xl bento-card-pure shadow-lg flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                <Loader2 className="w-4 h-4 animate-spin text-sky-500" />
                <span>{isWebsite ? "Updating your website..." : "Updating your app..."}</span>
              </div>
            </div>
          )}

          {paneMode === "preview" ? (
            <div className="w-full h-full flex flex-col items-center gap-2.5 min-h-0">
              <div className="flex-1 w-full min-h-0 flex items-center justify-center">
                {viewport === "dual" ? (
                  <div className="w-full h-full flex flex-col lg:flex-row gap-3 overflow-hidden">
                    <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-white sm:rounded-2xl sm:border border-slate-200 dark:border-white/[0.1] shadow-sm overflow-hidden">
                      <div className="h-7 px-3 border-b border-slate-200/70 bg-slate-50 text-[10px] font-medium text-slate-500 flex items-center justify-between shrink-0">
                        <span className="inline-flex items-center gap-1.5">
                          <Monitor className="w-3 h-3" /> Desktop
                        </span>
                        <span className="font-mono text-slate-400">Fluid</span>
                      </div>
                      <iframe
                        ref={desktopIframeRef}
                        key={`${iframeKey}-desktop`}
                        title={`Desktop preview: ${activeApp.name}`}
                        srcDoc={previewSrcDoc}
                        sandbox="allow-scripts allow-forms allow-downloads"
                        className="flex-1 w-full border-0 bg-white"
                      />
                    </div>
                    <div className="w-full lg:w-[390px] lg:shrink-0 h-[340px] lg:h-full flex flex-col bg-white sm:rounded-2xl sm:border border-slate-300 dark:border-white/[0.14] shadow-lg overflow-hidden">
                      <div className="h-7 px-3 border-b border-slate-200/70 bg-slate-50 text-[10px] font-medium text-slate-500 flex items-center justify-between shrink-0">
                        <span className="inline-flex items-center gap-1.5">
                          <Smartphone className="w-3 h-3" /> Mobile
                        </span>
                        <span className="font-mono text-slate-400">390px</span>
                      </div>
                      <iframe
                        ref={mobileIframeRef}
                        key={`${iframeKey}-mobile`}
                        title={`Mobile preview: ${activeApp.name}`}
                        srcDoc={previewSrcDoc}
                        sandbox="allow-scripts allow-forms allow-downloads"
                        className="flex-1 w-full border-0 bg-white"
                      />
                    </div>
                  </div>
                ) : (
                  <div
                    className={`h-full bg-white transition-all overflow-hidden ${
                      viewport === "mobile"
                        ? "w-full max-w-[390px] sm:rounded-2xl sm:border border-slate-300 dark:border-white/[0.14] shadow-lg"
                        : viewport === "tablet"
                        ? "w-full max-w-[768px] sm:rounded-2xl sm:border border-slate-300 dark:border-white/[0.14] shadow-lg"
                        : "w-full sm:rounded-2xl sm:border border-slate-200 dark:border-white/[0.1] shadow-sm"
                    }`}
                  >
                    <iframe
                      ref={singleIframeRef}
                      key={iframeKey}
                      title={`Preview: ${activeApp.name}`}
                      srcDoc={previewSrcDoc}
                      sandbox="allow-scripts allow-forms allow-downloads"
                      className="w-full h-full border-0 bg-white"
                    />
                  </div>
                )}
              </div>
              {consoleOpen && (
                <PreviewConsolePanel
                  entries={consoleEntries}
                  onClear={() => setConsoleEntries([])}
                  onClose={() => setConsoleOpen(false)}
                  onSendErrorToBuilder={(fixPrompt) => {
                    setRefinePrompt(fixPrompt);
                    void handleRefine(fixPrompt);
                  }}
                />
              )}
            </div>
          ) : paneMode === "tests" ? (
            <div className="w-full h-full flex flex-col sm:rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] overflow-hidden">
              {/* Test mode switcher */}
              <div className="px-3.5 py-2 border-b border-slate-200/70 dark:border-white/[0.08] bg-sky-50/60 dark:bg-[#0d1524] flex items-center justify-between gap-2 shrink-0">
                <div className="inline-flex items-center p-0.5 rounded-full bg-white dark:bg-[#141e2f] border border-slate-200/80 dark:border-white/[0.1]">
                  <button
                    type="button"
                    onClick={() => setTestMode("batch")}
                    className={`h-7 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                      testMode === "batch"
                        ? "bento-cta-dark shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <FlaskConical className="w-3 h-3" />
                    <span>Single-turn batch</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTestMode("multiturn")}
                    className={`h-7 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                      testMode === "multiturn"
                        ? "bento-cta-dark shadow-xs"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <GitBranch className="w-3 h-3" />
                    <span>Multi-turn flows</span>
                  </button>
                </div>
                <span className="hidden sm:inline text-[11px] text-slate-500 dark:text-slate-400">
                  {testMode === "multiturn"
                    ? "Evaluates sequential state transitions & recovery"
                    : "Runs independent input assertions in parallel"}
                </span>
              </div>

              <div className="flex-1 min-h-0">
                {testMode === "batch" ? (
                  <BatchTestRunner
                    app={activeApp}
                    onRunComplete={(summary) => {
                      const nextEvents = recordAnalyticsEvent({
                        appId: activeApp.id,
                        appName: activeApp.name,
                        kind: activeApp.kind || mode,
                        type: "batch_test",
                        durationMs: summary.durationMs,
                        htmlBytes: getUtf8Bytes(activeApp.html),
                        success: summary.passed === summary.total,
                      });
                      setAnalyticsEvents(nextEvents);
                    }}
                    onNotify={onNotify}
                  />
                ) : (
                  <MultiTurnTestSuite
                    app={activeApp}
                    onRunComplete={(summary) => {
                      const nextEvents = recordAnalyticsEvent({
                        appId: activeApp.id,
                        appName: activeApp.name,
                        kind: activeApp.kind || mode,
                        type: "multiturn_test",
                        durationMs: summary.durationMs,
                        htmlBytes: getUtf8Bytes(activeApp.html),
                        success: summary.passedScenarios === summary.totalScenarios,
                      });
                      setAnalyticsEvents(nextEvents);
                    }}
                    onNotify={onNotify}
                  />
                )}
              </div>
            </div>
          ) : paneMode === "history" ? (
            <div className="w-full h-full flex flex-col sm:rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] overflow-hidden">
              <VersionHistoryPanel
                app={activeApp}
                checkpoints={checkpoints}
                onSaveCheckpoint={handleSaveManualCheckpoint}
                onRevertCheckpoint={handleRevertCheckpoint}
                onRenameCheckpoint={handleRenameCheckpoint}
                onTogglePinCheckpoint={handleTogglePinCheckpoint}
                onDeleteCheckpoint={handleDeleteCheckpoint}
                onNotify={onNotify}
              />
            </div>
          ) : paneMode === "audit" ? (
            <div className="w-full h-full flex flex-col sm:rounded-2xl border border-slate-200 dark:border-white/[0.1] bg-white dark:bg-[#141e2f] overflow-hidden">
              <PreLaunchAuditPanel
                html={activeApp.html}
                building={building}
                onApplyFixes={(prompt) => {
                  setRefinePrompt(prompt);
                  void handleRefine(prompt);
                }}
                onNotify={onNotify}
              />
            </div>
          ) : (
            <CodeEditorPane
              appId={activeApp.id}
              appName={activeApp.name}
              savedHtml={activeApp.html}
              exportingZip={exportingZipId === activeApp.id}
              onSaveHtml={handleSaveCodeEdit}
              onDownloadZip={() => void handleDownloadZip(activeApp)}
              onCopyHtml={(html) => void handleCopyCode(activeApp, html)}
              copiedCode={copiedCode}
            />
          )}
        </div>
      </div>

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
