/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  ArrowDown,
  BellRing,
  Bookmark,
  Code2,
  Columns2,
  Download,
  Languages,
  LayoutGrid,
  Loader2,
  Menu,
  Moon,
  PanelLeft,
  Printer,
  Search,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { CloudSyncControl } from "./components/CloudSyncControl";
import { Composer } from "./components/Composer";
import { ConfirmWorkspaceModal } from "./components/ConfirmWorkspaceModal";
import { ConnectivityStatusBar } from "./components/ConnectivityStatusBar";
import { GetCodeModal } from "./components/GetCodeModal";
import { LanguageSelector } from "./components/LanguageSelector";
import { MessageItem } from "./components/MessageItem";
import { MobileBottomNav } from "./components/MobileBottomNav";
import { PWAInstallButton } from "./components/PWAInstallButton";
import { RunSettingsPanel } from "./components/RunSettingsPanel";
import { SamvaadMark } from "./components/SamvaadMark";
import { StudioNav } from "./components/StudioNav";
import { SystemInstructionsCard } from "./components/SystemInstructionsCard";
import { WelcomeCanvas } from "./components/WelcomeCanvas";
import { WorkspacePanel } from "./components/WorkspacePanel";

const AppBuilderView = lazy(() =>
  import("./components/AppBuilderView").then((m) => ({ default: m.AppBuilderView }))
);
const BilingualChatView = lazy(() =>
  import("./components/BilingualChatView").then((m) => ({ default: m.BilingualChatView }))
);
const CloudConflictModal = lazy(() =>
  import("./components/CloudConflictModal").then((m) => ({ default: m.CloudConflictModal }))
);
const CommandPalette = lazy(() =>
  import("./components/CommandPalette").then((m) => ({ default: m.CommandPalette }))
);
const LibraryView = lazy(() =>
  import("./components/LibraryView").then((m) => ({ default: m.LibraryView }))
);
const MultiScriptExportModal = lazy(() =>
  import("./components/MultiScriptExportModal").then((m) => ({ default: m.MultiScriptExportModal }))
);
const OverviewView = lazy(() =>
  import("./components/OverviewView").then((m) => ({ default: m.OverviewView }))
);
const SettingsModal = lazy(() =>
  import("./components/SettingsModal").then((m) => ({ default: m.SettingsModal }))
);
const VoiceStudioView = lazy(() =>
  import("./components/VoiceStudioView").then((m) => ({ default: m.VoiceStudioView }))
);
const UsageLimitsView = lazy(() =>
  import("./components/UsageLimitsView").then((m) => ({ default: m.UsageLimitsView }))
);
import { APP_TEMPLATES } from "./data/appTemplates";
import { INDIAN_LANGUAGES } from "./data/languages";
import { WEBSITE_TEMPLATES } from "./data/websiteTemplates";
import { getUtf8Bytes, recordAnalyticsEvent } from "./lib/analytics";
import {
  generateChatTitle,
  publishApp,
  streamChat,
  synthesizeSpeech,
  translateMessageBatch,
} from "./lib/api";
import { exportStudioBackupJson } from "./lib/backup";
import { printConversationTranscript } from "./lib/exportTranscriptPrint";
import {
  buildLaneMessages,
  formatBilingualMarkdown,
  loadBilingualSessions,
  saveBilingualSessions,
} from "./lib/bilingualChat";
import {
  clearFailedSyncItems,
  clearSyncQueue,
  checkServerReachability,
  enqueueSyncItem,
  getNetworkInfo,
  loadSyncQueue,
  moveSyncItem,
  removeSyncItem,
  reorderSyncQueue,
  retryAllFailedSyncItems,
  subscribeNetworkChange,
  subscribeSyncQueue,
  updateSyncItem,
  type BilingualMessagePayload,
  type ChatMessagePayload,
  type PublishAppPayload,
  type SyncQueueItem,
} from "./lib/offlineQueue";
import {
  clearAccessToken,
  googleSignIn,
  googleSignOut,
  initGoogleAuth,
} from "./lib/googleAuth";
import {
  computeUsageSnapshot,
  dismissMonthlyBudgetAlert,
  evaluateMonthlyBudgetAlert,
  formatInr,
  subscribeStudioPlan,
  subscribeUsageUpdates,
} from "./lib/usageTracker";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  sendGmailMessage,
  WorkspaceAuthError,
} from "./lib/googleWorkspace";
import {
  formatConversationMarkdown,
  loadBuiltApps,
  loadConversations,
  loadPreferences,
  saveBuiltApps,
  saveConversations,
  savePreferences,
} from "./lib/storage";
import { saveAppCheckpoint } from "./lib/versionHistory";
import {
  detectCloudConflicts,
  pullWorkspaceFromCloud,
  pushWorkspaceToCloud,
  type CloudConflictItem,
  type CloudWorkspaceSnapshot,
} from "./lib/cloudSync";
import type { ConflictChoice } from "./components/CloudConflictModal";
import { subscribeAuthReady, testFirestoreConnection } from "./lib/firebase";
import { loadVoiceHistory, mergeVoiceHistory } from "./lib/voiceHistory";
import type {
  Attachment,
  BilingualSession,
  BilingualTurn,
  ChatMessage,
  Conversation,
  GeneratedApp,
  PendingWorkspaceAction,
  SourceCitation,
  StudioView,
  UserPreferences,
  WorkspaceContextItem,
} from "./types";

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB per file

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const LAST_CLOUD_SYNC_KEY = "samvaad:last-cloud-sync:v1";
const AUTO_CLOUD_SYNC_KEY = "samvaad:auto-cloud-sync:v1";

function ViewLoadingFallback({ label }: { label: string }) {
  return (
    <div className="flex-1 w-full min-h-[240px] flex items-center justify-center p-6">
      <div className="px-4 py-2.5 rounded-2xl bento-card-pure shadow-sm inline-flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
        <span>Loading {label}...</span>
      </div>
    </div>
  );
}

type RightPanelMode = "settings" | "workspace" | null;

export default function App() {
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [conversations, setConversations] = useState<Conversation[]>(() => loadConversations());
  const [builtApps, setBuiltApps] = useState<GeneratedApp[]>(() => loadBuiltApps());
  const [activeAppId, setActiveAppId] = useState<string | null>(null);
  const [activeWebsiteId, setActiveWebsiteId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<StudioView>("overview");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [draftSystemInstruction, setDraftSystemInstruction] = useState(
    () => loadPreferences().defaultSystemInstruction || ""
  );
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [navOpenDesktop, setNavOpenDesktop] = useState(true);
  const [navOpenMobile, setNavOpenMobile] = useState(false);
  const [rightPanel, setRightPanel] = useState<RightPanelMode>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [bilingualSessions, setBilingualSessions] = useState<BilingualSession[]>(() =>
    loadBilingualSessions(),
  );
  const [activeBilingualId, setActiveBilingualId] = useState<string | null>(null);
  const [multiScriptTarget, setMultiScriptTarget] = useState<Conversation | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: "info" | "error" } | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  // Offline connectivity & local sync queue state
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );
  const [networkMeta, setNetworkMeta] = useState<{ effectiveType: string | null; isSlow: boolean }>(
    () => getNetworkInfo()
  );
  const [checkingConn, setCheckingConn] = useState(false);
  const [lastCheckedAt, setLastCheckedAt] = useState<number | null>(null);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>(() => loadSyncQueue());
  const [syncingQueue, setSyncingQueue] = useState(false);
  const syncingQueueRef = useRef(false);
  const [libraryTabSignal, setLibraryTabSignal] = useState<{
    tab: "all" | "prompts" | "bilingual" | "apps" | "websites" | "live" | "queue";
    nonce: number;
  } | null>(null);
  const [usageAlertTick, setUsageAlertTick] = useState(0);

  useEffect(() => {
    const bump = () => setUsageAlertTick((v) => v + 1);
    const unsubUsage = subscribeUsageUpdates(bump);
    const unsubPlan = subscribeStudioPlan(bump);
    return () => {
      unsubUsage();
      unsubPlan();
    };
  }, []);

  const monthlyBudgetAlert = useMemo(
    () => evaluateMonthlyBudgetAlert(computeUsageSnapshot()),
    [usageAlertTick],
  );

  // Google Workspace Auth state
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [workspaceContext, setWorkspaceContext] = useState<WorkspaceContextItem[]>([]);
  const [pendingAction, setPendingAction] = useState<PendingWorkspaceAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [workspaceRefreshSignal, setWorkspaceRefreshSignal] = useState(0);

  // Optional Firebase Cloud Sync state
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudAuthReady, setCloudAuthReady] = useState(false);
  const [cloudSyncBusy, setCloudSyncBusy] = useState(false);
  const [lastCloudSyncedAt, setLastCloudSyncedAt] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(LAST_CLOUD_SYNC_KEY);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  });
  const [autoCloudSync, setAutoCloudSync] = useState<boolean>(() => {
    try {
      return localStorage.getItem(AUTO_CLOUD_SYNC_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [pendingAutoSync, setPendingAutoSync] = useState(false);
  const [conflictState, setConflictState] = useState<{
    conflicts: CloudConflictItem[];
    autoMerged: CloudWorkspaceSnapshot;
  } | null>(null);
  const autoSyncMountedRef = useRef(false);
  const skipNextAutoSyncRef = useRef(false);

  // Audio playback state (TTS)
  const [playingMessageId, setPlayingMessageId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());

  const abortRef = useRef<AbortController | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef(false);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((text: string, tone: "info" | "error" = "info") => {
    setToast({ text, tone });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveConversations(conversations);
  }, [conversations]);

  useEffect(() => {
    saveBilingualSessions(bilingualSessions);
  }, [bilingualSessions]);

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (signedInUser, accessToken) => {
        setGoogleUser(signedInUser);
        setGoogleToken(accessToken);
        setIsCheckingAuth(false);
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    void testFirestoreConnection();
    const unsubscribe = subscribeAuthReady(({ authReady, user }) => {
      setCloudAuthReady(authReady);
      setCloudUser(user);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((curr) => !curr);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setActiveView("playground");
        setCompareOpen((curr) => !curr);
        return;
      }
      if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        const viewByDigit: Record<string, StudioView> = {
          "1": "overview",
          "2": "playground",
          "3": "build",
          "4": "website",
          "5": "library",
          "6": "voice",
        };
        const target = viewByDigit[e.key];
        if (target) {
          e.preventDefault();
          setActiveView(target);
          if (target !== "playground") setCompareOpen(false);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) || null,
    [conversations, activeId]
  );

  const currentSystemInstruction = activeConversation
    ? activeConversation.systemInstruction ?? draftSystemInstruction
    : draftSystemInstruction;

  const activeLanguage = useMemo(
    () => INDIAN_LANGUAGES.find((l) => l.code === preferences.language) || INDIAN_LANGUAGES[0],
    [preferences.language]
  );

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSystemInstructionChange = useCallback(
    (value: string) => {
      setDraftSystemInstruction(value);
      updatePreferences({ defaultSystemInstruction: value });
      if (activeId) {
        setConversations((prev) =>
          prev.map((c) => (c.id === activeId ? { ...c, systemInstruction: value } : c))
        );
      }
    },
    [activeId, updatePreferences]
  );

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingMessageId(null);
  }, []);

  const stopStreaming = useCallback(() => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    setStreamingMessageId(null);
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
      stopStreaming();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [stopAudio, stopStreaming]);

  const scrollToBottom = useCallback((force = false) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    if (force || !userScrolledUpRef.current) {
      el.scrollTop = el.scrollHeight;
      if (force) {
        userScrolledUpRef.current = false;
        setShowScrollBottom(false);
      }
    }
  }, []);

  const handleScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const away = distanceFromBottom > 120;
    userScrolledUpRef.current = away;
    setShowScrollBottom(away);
  };

  const handleGoogleSignIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setGoogleToken(result.accessToken);
      setRightPanel("workspace");
      showToast(`Connected as ${result.user.displayName || result.user.email}`);
    } catch {
      const msg = "Sign-in was cancelled or blocked. Please allow pop-ups and try again.";
      setAuthNotice(msg);
      showToast(msg, "error");
    } finally {
      setIsSigningIn(false);
    }
  }, [showToast]);

  const handleGoogleSignOut = useCallback(async () => {
    await googleSignOut();
    setGoogleUser(null);
    setGoogleToken(null);
    setWorkspaceContext([]);
    showToast("Disconnected from Google Workspace");
  }, [showToast]);

  const handleAuthExpired = useCallback(() => {
    clearAccessToken();
    setGoogleUser(null);
    setGoogleToken(null);
    setAuthNotice("Your Google session expired. Please sign in again.");
    showToast("Google session expired. Please sign in again.", "error");
  }, [showToast]);

  const handleCloudSignIn = useCallback(async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setGoogleUser(result.user);
      setGoogleToken(result.accessToken);
      setCloudUser(result.user);
      showToast(`Signed in as ${result.user.displayName || result.user.email}`);
    } catch {
      const msg = "Sign-in was cancelled or blocked. Please allow pop-ups and try again.";
      setAuthNotice(msg);
      showToast(msg, "error");
    } finally {
      setIsSigningIn(false);
    }
  }, [showToast]);

  const handleCloudPush = useCallback(async () => {
    if (cloudSyncBusy) return;
    setCloudSyncBusy(true);
    try {
      const summary = await pushWorkspaceToCloud({
        preferences,
        conversations,
        bilingualSessions,
        apps: builtApps,
        voiceClips: loadVoiceHistory(),
      });
      setLastCloudSyncedAt(summary.syncedAt);
      setPendingAutoSync(false);
      try {
        localStorage.setItem(LAST_CLOUD_SYNC_KEY, String(summary.syncedAt));
      } catch {
        // Ignore storage quota errors
      }
      showToast(`Saved ${summary.pushed} items to cloud`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Cloud save failed.";
      showToast(msg.startsWith("{") ? "Could not save to cloud. Please check permissions and retry." : msg, "error");
    } finally {
      setCloudSyncBusy(false);
    }
  }, [bilingualSessions, builtApps, cloudSyncBusy, conversations, preferences, showToast]);

  const applyMergedSnapshot = useCallback(
    (merged: CloudWorkspaceSnapshot, message: string) => {
      skipNextAutoSyncRef.current = true;
      setPendingAutoSync(false);

      if (merged.preferences) {
        const cleanPrefs: Partial<UserPreferences> = {};
        if (merged.preferences.language) cleanPrefs.language = merged.preferences.language;
        if (merged.preferences.tone) cleanPrefs.tone = merged.preferences.tone;
        if (merged.preferences.voice) cleanPrefs.voice = merged.preferences.voice;
        if (merged.preferences.regionHint !== undefined) {
          cleanPrefs.regionHint = merged.preferences.regionHint;
        }
        if (typeof merged.preferences.speechRate === "number") {
          cleanPrefs.speechRate = merged.preferences.speechRate;
        }
        if (typeof merged.preferences.speechPitch === "number") {
          cleanPrefs.speechPitch = merged.preferences.speechPitch;
        }
        if (Object.keys(cleanPrefs).length > 0) {
          setPreferences((prev) => ({ ...prev, ...cleanPrefs }));
        }
      }

      setConversations(merged.conversations);
      setBilingualSessions(merged.bilingualSessions);
      setBuiltApps(merged.apps);
      saveBuiltApps(merged.apps);
      if (merged.voiceClips.length > 0) {
        mergeVoiceHistory(merged.voiceClips);
      }

      const now = Date.now();
      setLastCloudSyncedAt(now);
      try {
        localStorage.setItem(LAST_CLOUD_SYNC_KEY, String(now));
      } catch {
        // Ignore storage quota errors
      }
      showToast(message);
    },
    [showToast]
  );

  const handleCloudPull = useCallback(async () => {
    if (cloudSyncBusy) return;
    setCloudSyncBusy(true);
    try {
      const remote = await pullWorkspaceFromCloud();
      const local: CloudWorkspaceSnapshot = {
        preferences,
        conversations,
        bilingualSessions,
        apps: builtApps,
        voiceClips: loadVoiceHistory(),
      };
      const { conflicts, autoMerged } = detectCloudConflicts(local, remote);
      if (conflicts.length > 0) {
        setConflictState({ conflicts, autoMerged });
        return;
      }
      const totalRemote =
        (remote.preferences ? 1 : 0) +
        remote.conversations.length +
        remote.bilingualSessions.length +
        remote.apps.length +
        remote.voiceClips.length;
      applyMergedSnapshot(
        autoMerged,
        totalRemote > 0 ? `Loaded ${totalRemote} items from cloud` : "Cloud workspace is empty"
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not load from cloud.";
      showToast(
        msg.startsWith("{")
          ? "Could not load from cloud. Please check permissions and retry."
          : msg,
        "error"
      );
    } finally {
      setCloudSyncBusy(false);
    }
  }, [applyMergedSnapshot, bilingualSessions, builtApps, cloudSyncBusy, conversations, preferences, showToast]);

  const handleApplyCloudConflicts = useCallback(
    (choices: Record<string, ConflictChoice>) => {
      if (!conflictState) return;
      const { conflicts, autoMerged } = conflictState;
      const nextPrefs: Partial<UserPreferences> = { ...(autoMerged.preferences || {}) };
      const convMap = new Map(autoMerged.conversations.map((c) => [c.id, c]));
      const bilMap = new Map(autoMerged.bilingualSessions.map((s) => [s.id, s]));
      const appMap = new Map(autoMerged.apps.map((a) => [a.id, a]));

      for (const item of conflicts) {
        const chosen = choices[item.key] === "cloud" ? item.remoteData : item.localData;
        if (item.entity === "preferences") {
          Object.assign(nextPrefs, chosen as Partial<UserPreferences>);
        } else if (item.entity === "conversation") {
          const conv = chosen as Conversation;
          convMap.set(conv.id, conv);
        } else if (item.entity === "bilingual") {
          const session = chosen as BilingualSession;
          bilMap.set(session.id, session);
        } else if (item.entity === "app") {
          const app = chosen as GeneratedApp;
          appMap.set(app.id, app);
        }
      }

      setConflictState(null);
      applyMergedSnapshot(
        {
          preferences: nextPrefs,
          conversations: Array.from(convMap.values()).sort((a, b) => b.updatedAt - a.updatedAt),
          bilingualSessions: Array.from(bilMap.values()).sort((a, b) => b.updatedAt - a.updatedAt),
          apps: Array.from(appMap.values()).sort((a, b) => b.updatedAt - a.updatedAt),
          voiceClips: autoMerged.voiceClips,
        },
        `Resolved ${conflicts.length} sync ${conflicts.length === 1 ? "conflict" : "conflicts"}`
      );
    },
    [applyMergedSnapshot, conflictState]
  );

  const handleToggleAutoCloudSync = useCallback(() => {
    setAutoCloudSync((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(AUTO_CLOUD_SYNC_KEY, String(next));
      } catch {
        // Ignore storage quota errors
      }
      showToast(next ? "Auto-sync enabled when online" : "Auto-sync paused");
      return next;
    });
  }, [showToast]);

  // Debounced background auto-sync when signed in + online + auto-sync enabled
  useEffect(() => {
    if (!autoSyncMountedRef.current) {
      autoSyncMountedRef.current = true;
      return;
    }
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }
    if (!cloudUser?.emailVerified || !autoCloudSync || !isOnline || isStreaming || conflictState) {
      return;
    }
    setPendingAutoSync(true);
    const timer = window.setTimeout(async () => {
      if (cloudSyncBusy) return;
      setCloudSyncBusy(true);
      try {
        const summary = await pushWorkspaceToCloud({
          preferences,
          conversations,
          bilingualSessions,
          apps: builtApps,
          voiceClips: loadVoiceHistory(),
        });
        setLastCloudSyncedAt(summary.syncedAt);
        setPendingAutoSync(false);
        try {
          localStorage.setItem(LAST_CLOUD_SYNC_KEY, String(summary.syncedAt));
        } catch {
          // Ignore storage quota errors
        }
      } catch {
        // Keep pending dot visible; silent retry on next edit or manual push
      } finally {
        setCloudSyncBusy(false);
      }
    }, 6000);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preferences, conversations, bilingualSessions, builtApps, cloudUser, autoCloudSync, isOnline, isStreaming, conflictState]);

  const handleCloudSignOut = useCallback(async () => {
    await googleSignOut();
    setGoogleUser(null);
    setGoogleToken(null);
    setCloudUser(null);
    setPendingAutoSync(false);
    setConflictState(null);
    setWorkspaceContext([]);
    showToast("Signed out from cloud sync");
  }, [showToast]);

  const handleAttachWorkspaceItem = useCallback((item: WorkspaceContextItem) => {
    setWorkspaceContext((prev) => {
      if (prev.some((p) => p.id === item.id)) return prev;
      return [...prev, item].slice(0, 5);
    });
    setActiveView("playground");
  }, []);

  const handleConfirmWorkspaceAction = useCallback(
    async (finalAction: PendingWorkspaceAction) => {
      if (!googleToken) {
        handleAuthExpired();
        setPendingAction(null);
        return;
      }
      setActionBusy(true);
      try {
        if (finalAction.kind === "send_email") {
          await sendGmailMessage(googleToken, {
            to: finalAction.to,
            subject: finalAction.subject,
            body: finalAction.body,
          });
          showToast(`Email sent to ${finalAction.to}`);
        } else if (finalAction.kind === "create_event") {
          await createCalendarEvent(googleToken, {
            summary: finalAction.summary,
            startIso: finalAction.startIso,
            endIso: finalAction.endIso,
            location: finalAction.location,
            description: finalAction.description,
          });
          showToast(`Added "${finalAction.summary}" to Calendar`);
        } else if (finalAction.kind === "delete_event") {
          await deleteCalendarEvent(googleToken, finalAction.eventId);
          showToast(`Deleted "${finalAction.summary}" from Calendar`);
        }
        setPendingAction(null);
        setWorkspaceRefreshSignal((n) => n + 1);
      } catch (err) {
        if (err instanceof WorkspaceAuthError) {
          handleAuthExpired();
          setPendingAction(null);
        } else {
          showToast(
            err instanceof Error ? err.message : "Could not complete Google Workspace action.",
            "error"
          );
        }
      } finally {
        setActionBusy(false);
      }
    },
    [googleToken, handleAuthExpired, showToast]
  );

  const handleNewPrompt = useCallback(() => {
    stopStreaming();
    stopAudio();
    setActiveId(null);
    setActiveView("playground");
    setDraft("");
    setAttachments([]);
    userScrolledUpRef.current = false;
    setShowScrollBottom(false);
  }, [stopAudio, stopStreaming]);

  const handleSelectChat = useCallback(
    (id: string) => {
      stopStreaming();
      stopAudio();
      setActiveId(id);
      setActiveView("playground");
      const conv = conversations.find((c) => c.id === id);
      if (conv?.systemInstruction !== undefined) {
        setDraftSystemInstruction(conv.systemInstruction);
      }
      userScrolledUpRef.current = false;
      setTimeout(() => scrollToBottom(true), 20);
    },
    [conversations, scrollToBottom, stopAudio, stopStreaming]
  );

  const handleAddAttachments = useCallback(
    async (files: FileList | File[]) => {
      const incoming = Array.from(files);
      const nextAttachments: Attachment[] = [];

      for (const file of incoming) {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          showToast(`${file.name} is larger than 10 MB.`, "error");
          continue;
        }
        try {
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || ""));
            reader.onerror = () => reject(new Error("Could not read file."));
            reader.readAsDataURL(file);
          });
          const commaIndex = dataUrl.indexOf(",");
          const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
          nextAttachments.push({
            id: makeId(),
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            data: base64,
            size: file.size,
            previewUrl: file.type.startsWith("image/") ? dataUrl : undefined,
          });
        } catch {
          showToast(`Could not load ${file.name}.`, "error");
        }
      }

      if (nextAttachments.length > 0) {
        setAttachments((prev) => [...prev, ...nextAttachments].slice(0, 6));
      }
    },
    [showToast]
  );

  const runAssistantTurn = useCallback(
    async (
      convId: string,
      historyForApi: ChatMessage[],
      languageOverride?: string,
      systemInstructionOverride?: string
    ) => {
      stopStreaming();
      stopAudio();

      const assistantMsgId = makeId();
      const targetLang = languageOverride || preferences.language;
      const placeholderAssistant: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        text: "",
        createdAt: Date.now(),
        language: targetLang,
      };

      setConversations((prev) =>
        prev.map((c) =>
          c.id === convId
            ? {
                ...c,
                messages: [...historyForApi, placeholderAssistant],
                updatedAt: Date.now(),
              }
            : c
        )
      );

      setIsStreaming(true);
      setStreamingMessageId(assistantMsgId);
      userScrolledUpRef.current = false;
      setTimeout(() => scrollToBottom(true), 20);

      const controller = new AbortController();
      abortRef.current = controller;
      let accumulatedText = "";
      let collectedSources: SourceCitation[] = [];

      const serializedWorkspace =
        workspaceContext.length > 0
          ? workspaceContext
              .map(
                (item, idx) =>
                  `[${idx + 1}] (${item.source.toUpperCase()}) ${item.title}\n${item.content}`
              )
              .join("\n\n---\n\n")
          : undefined;

      try {
        await streamChat({
          messages: historyForApi,
          language: targetLang,
          tone: preferences.tone,
          thinking: preferences.thinking,
          webSearch: preferences.webSearch,
          jsonOutput: preferences.jsonOutput,
          regionHint: preferences.regionHint,
          workspaceContext: serializedWorkspace,
          customSystemInstruction: systemInstructionOverride ?? currentSystemInstruction,
          signal: controller.signal,
          onDelta(chunk) {
            accumulatedText += chunk;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      updatedAt: Date.now(),
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, text: accumulatedText } : m
                      ),
                    }
                  : c
              )
            );
            scrollToBottom(false);
          },
          onSources(sources) {
            collectedSources = sources;
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      messages: c.messages.map((m) =>
                        m.id === assistantMsgId ? { ...m, sources: collectedSources } : m
                      ),
                    }
                  : c
              )
            );
          },
        });
      } catch (err) {
        if (controller.signal.aborted) {
          if (!accumulatedText.trim()) {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === convId
                  ? {
                      ...c,
                      messages: c.messages.filter((m) => m.id !== assistantMsgId),
                    }
                  : c
              )
            );
          }
          return;
        }
        const message = err instanceof Error ? err.message : "Could not reach the assistant.";
        setConversations((prev) =>
          prev.map((c) =>
            c.id === convId
              ? {
                  ...c,
                  updatedAt: Date.now(),
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, text: message, error: true }
                      : m
                  ),
                }
              : c
          )
        );
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        setIsStreaming(false);
        setStreamingMessageId(null);
      }
    },
    [currentSystemInstruction, preferences, scrollToBottom, stopAudio, stopStreaming, workspaceContext]
  );

  const sendMessage = useCallback(
    async (
      overrideText?: string,
      languageOverride?: string,
      options?: { skipQueue?: boolean }
    ) => {
      const text = (overrideText !== undefined ? overrideText : draft).trim();
      const pendingAttachments = overrideText !== undefined ? [] : attachments;

      if ((!text && pendingAttachments.length === 0) || isStreaming) return;

      if (!options?.skipQueue && !isOnline && text && pendingAttachments.length === 0) {
        enqueueSyncItem({
          type: "chat_message",
          label: text.slice(0, 46) + (text.length > 46 ? "…" : ""),
          detail: "Prompt queued while offline",
          payload: {
            text,
            language: languageOverride || preferences.language,
          },
        });
        if (overrideText === undefined) {
          setDraft("");
        }
        showToast("Offline — prompt queued for automatic sync");
        return;
      }

      setActiveView("playground");

      const userMsg: ChatMessage = {
        id: makeId(),
        role: "user",
        text: text || "Please analyze the attached file.",
        createdAt: Date.now(),
        attachments: pendingAttachments.length > 0 ? pendingAttachments : undefined,
        language: languageOverride || preferences.language,
      };

      if (overrideText === undefined) {
        setDraft("");
        setAttachments([]);
      }

      if (!activeConversation) {
        const newConvId = makeId();
        const initialTitle = userMsg.text.slice(0, 44) + (userMsg.text.length > 44 ? "…" : "");
        const newConv: Conversation = {
          id: newConvId,
          title: initialTitle,
          messages: [userMsg],
          createdAt: Date.now(),
          updatedAt: Date.now(),
          language: preferences.language,
          systemInstruction: draftSystemInstruction,
        };
        setConversations((prev) => [newConv, ...prev]);
        setActiveId(newConvId);

        generateChatTitle(userMsg.text, preferences.language).then((smartTitle) => {
          setConversations((prev) =>
            prev.map((c) => (c.id === newConvId ? { ...c, title: smartTitle } : c))
          );
        });

        await runAssistantTurn(newConvId, [userMsg], languageOverride, draftSystemInstruction);
      } else {
        const nextHistory = [...activeConversation.messages, userMsg];
        await runAssistantTurn(activeConversation.id, nextHistory, languageOverride);
      }
    },
    [
      activeConversation,
      attachments,
      draft,
      draftSystemInstruction,
      isOnline,
      isStreaming,
      preferences.language,
      runAssistantTurn,
      showToast,
    ]
  );

  const handleRegenerate = useCallback(async () => {
    if (!activeConversation || isStreaming) return;
    const msgs = activeConversation.messages;
    const lastUserIndex = [...msgs].map((m) => m.role).lastIndexOf("user");
    if (lastUserIndex < 0) return;
    await runAssistantTurn(activeConversation.id, msgs.slice(0, lastUserIndex + 1));
  }, [activeConversation, isStreaming, runAssistantTurn]);

  const handleEditUserMessage = useCallback(
    async (messageId: string, newText: string) => {
      if (!activeConversation || isStreaming) return;
      const idx = activeConversation.messages.findIndex((m) => m.id === messageId);
      if (idx < 0) return;
      const prior = activeConversation.messages.slice(0, idx);
      const updatedUserMsg: ChatMessage = {
        ...activeConversation.messages[idx],
        text: newText,
        createdAt: Date.now(),
      };
      await runAssistantTurn(activeConversation.id, [...prior, updatedUserMsg]);
    },
    [activeConversation, isStreaming, runAssistantTurn]
  );

  const handleQuickTranslate = useCallback(
    async (message: ChatMessage, targetCode: string, targetLabel: string) => {
      if (isStreaming) return;
      const prompt = `Please translate and adapt your previous response above into natural ${targetLabel}, preserving the full meaning, cultural nuance, and formatting:\n\n> ${message.text.slice(0, 600)}${message.text.length > 600 ? "..." : ""}`;
      await sendMessage(prompt, targetCode);
    },
    [isStreaming, sendMessage]
  );

  const handleCopy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast("Copied to clipboard");
      } catch {
        showToast("Could not access clipboard", "error");
      }
    },
    [showToast]
  );

  const handleToggleAudio = useCallback(
    async (message: ChatMessage) => {
      if (playingMessageId === message.id) {
        stopAudio();
        return;
      }
      stopAudio();

      const langKey = message.language || preferences.language;
      const cacheKey = `${message.id}|${langKey}|${preferences.voice}`;
      const cachedUrl = audioCacheRef.current.get(cacheKey);

      const playDataUrl = (url: string) => {
        const audio = new Audio(url);
        audioRef.current = audio;
        setPlayingMessageId(message.id);
        audio.onended = () => {
          setPlayingMessageId(null);
          audioRef.current = null;
        };
        audio.onerror = () => {
          setPlayingMessageId(null);
          audioRef.current = null;
          showToast("Audio playback failed.", "error");
        };
        audio.play().catch(() => {
          setPlayingMessageId(null);
          showToast("Browser blocked audio playback.", "error");
        });
      };

      if (cachedUrl) {
        playDataUrl(cachedUrl);
        return;
      }

      setLoadingAudioId(message.id);
      try {
        const { audioBase64, mimeType } = await synthesizeSpeech(
          message.text,
          langKey,
          preferences.voice
        );
        const url = `data:${mimeType};base64,${audioBase64}`;
        audioCacheRef.current.set(cacheKey, url);
        playDataUrl(url);
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : "Could not generate speech.",
          "error"
        );
      } finally {
        setLoadingAudioId(null);
      }
    },
    [playingMessageId, preferences.language, preferences.voice, showToast, stopAudio]
  );

  const handleRenameChat = useCallback((id: string, title: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
  }, []);

  const handleDeleteChat = useCallback(
    (id: string) => {
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeId === id) {
        stopStreaming();
        stopAudio();
        setActiveId(null);
      }
    },
    [activeId, stopAudio, stopStreaming]
  );

  const handleExportChat = useCallback(
    (id: string) => {
      const conv = conversations.find((c) => c.id === id);
      if (!conv) return;
      const md = formatConversationMarkdown(conv);
      const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${conv.title.toLowerCase().replace(/[^a-z0-9\u0900-\u0d7f]+/g, "-").slice(0, 40) || "samvaad-prompt"}.md`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast("Exported prompt as Markdown");
    },
    [conversations, showToast]
  );

  const handleClearAllChats = useCallback(() => {
    stopStreaming();
    stopAudio();
    setConversations([]);
    setActiveId(null);
    audioCacheRef.current.clear();
    showToast("Cleared all saved prompts");
  }, [showToast, stopAudio, stopStreaming]);

  const lastAssistantId = useMemo(() => {
    if (!activeConversation) return null;
    for (let i = activeConversation.messages.length - 1; i >= 0; i--) {
      if (activeConversation.messages[i].role === "assistant") {
        return activeConversation.messages[i].id;
      }
    }
    return null;
  }, [activeConversation]);

  useEffect(() => {
    saveBuiltApps(builtApps);
  }, [builtApps]);

  const handleSaveApp = useCallback((nextApp: GeneratedApp) => {
    setBuiltApps((prev) => {
      const exists = prev.some((a) => a.id === nextApp.id);
      return exists ? prev.map((a) => (a.id === nextApp.id ? nextApp : a)) : [nextApp, ...prev];
    });
  }, []);

  const syncPendingQueue = useCallback(
    async (onlyItemId?: string) => {
      if (syncingQueueRef.current) return;
      const snapshot = loadSyncQueue();
      const candidates = snapshot.filter((item) =>
        onlyItemId ? item.id === onlyItemId : item.status === "pending"
      );
      if (candidates.length === 0) return;

      syncingQueueRef.current = true;
      setSyncingQueue(true);
      let syncedCount = 0;

      try {
        for (const item of candidates) {
          updateSyncItem(item.id, { status: "syncing", attempts: item.attempts + 1 });
          try {
            if (item.type === "publish_app") {
              const payload = item.payload as PublishAppPayload;
              const published = await publishApp({
                name: payload.name,
                html: payload.html,
                slug: payload.slug,
              });
              setBuiltApps((prev) =>
                prev.map((a) =>
                  a.id === payload.appId
                    ? {
                        ...a,
                        launchedSlug: published.slug,
                        launchedUrl: published.url,
                        updatedAt: Date.now(),
                      }
                    : a
                )
              );
              removeSyncItem(item.id);
              syncedCount += 1;
            } else if (item.type === "chat_message") {
              const payload = item.payload as ChatMessagePayload;
              await sendMessage(payload.text, payload.language, { skipQueue: true });
              removeSyncItem(item.id);
              syncedCount += 1;
            } else if (item.type === "bilingual_message") {
              const payload = item.payload as BilingualMessagePayload;
              const now = Date.now();
              const turnId = makeId();
              let userA = payload.text;
              let userB = payload.text;
              if (payload.translatePrompts) {
                try {
                  const { translations } = await translateMessageBatch({
                    text: payload.text,
                    targetLanguages: [payload.langA, payload.langB],
                  });
                  if (translations[payload.langA]) userA = translations[payload.langA];
                  if (translations[payload.langB]) userB = translations[payload.langB];
                } catch {
                  // Continue with original prompt text
                }
              }

              const existingSessions = loadBilingualSessions();
              const existing = payload.sessionId
                ? existingSessions.find((s) => s.id === payload.sessionId) || null
                : null;

              const turn: BilingualTurn = {
                id: turnId,
                originalText: payload.text,
                createdAt: now,
                laneA: {
                  language: payload.langA,
                  userTranslated: payload.translatePrompts ? userA : undefined,
                  assistantText: "",
                },
                laneB: {
                  language: payload.langB,
                  userTranslated: payload.translatePrompts ? userB : undefined,
                  assistantText: "",
                },
              };

              const baseSession: BilingualSession = existing
                ? {
                    ...existing,
                    turns: [...existing.turns, turn],
                    updatedAt: now,
                  }
                : {
                    id: makeId(),
                    title: payload.text.slice(0, 44) + (payload.text.length > 44 ? "…" : ""),
                    langA: payload.langA,
                    langB: payload.langB,
                    translatePrompts: payload.translatePrompts,
                    turns: [turn],
                    createdAt: now,
                    updatedAt: now,
                  };

              const runLane = async (lane: "A" | "B", lang: string) => {
                let textOut = "";
                let sources: SourceCitation[] = [];
                const ctrl = new AbortController();
                await streamChat({
                  messages: buildLaneMessages(baseSession, lane),
                  language: lang,
                  tone: preferences.tone,
                  thinking: preferences.thinking,
                  webSearch: preferences.webSearch,
                  regionHint: preferences.regionHint,
                  customSystemInstruction: currentSystemInstruction,
                  signal: ctrl.signal,
                  onDelta(chunk) {
                    textOut += chunk;
                  },
                  onSources(next) {
                    sources = next;
                  },
                });
                return { textOut, sources };
              };

              const [settledA, settledB] = await Promise.allSettled([
                runLane("A", payload.langA),
                runLane("B", payload.langB),
              ]);

              if (settledA.status === "rejected" && settledB.status === "rejected") {
                throw settledA.reason instanceof Error
                  ? settledA.reason
                  : new Error("Both bilingual lanes failed to sync.");
              }

              const completedTurn: BilingualTurn = {
                ...turn,
                laneA:
                  settledA.status === "fulfilled"
                    ? {
                        ...turn.laneA,
                        assistantText: settledA.value.textOut,
                        sources: settledA.value.sources.length ? settledA.value.sources : undefined,
                      }
                    : {
                        ...turn.laneA,
                        assistantText:
                          settledA.reason instanceof Error
                            ? settledA.reason.message
                            : "Could not generate response.",
                        error: true,
                      },
                laneB:
                  settledB.status === "fulfilled"
                    ? {
                        ...turn.laneB,
                        assistantText: settledB.value.textOut,
                        sources: settledB.value.sources.length ? settledB.value.sources : undefined,
                      }
                    : {
                        ...turn.laneB,
                        assistantText:
                          settledB.reason instanceof Error
                            ? settledB.reason.message
                            : "Could not generate response.",
                        error: true,
                      },
              };

              setBilingualSessions((prev) => {
                const latestExisting = payload.sessionId
                  ? prev.find((s) => s.id === payload.sessionId) || null
                  : null;
                if (latestExisting) {
                  return prev.map((s) =>
                    s.id === latestExisting.id
                      ? {
                          ...latestExisting,
                          turns: [...latestExisting.turns, completedTurn],
                          updatedAt: Date.now(),
                        }
                      : s
                  );
                }
                return [
                  {
                    ...baseSession,
                    turns: [completedTurn],
                    updatedAt: Date.now(),
                  },
                  ...prev,
                ];
              });
              removeSyncItem(item.id);
              syncedCount += 1;
            }
          } catch (err) {
            updateSyncItem(item.id, {
              status: "failed",
              lastError: err instanceof Error ? err.message : "Sync failed",
            });
          }
        }
        if (syncedCount > 0) {
          showToast(
            `Synced ${syncedCount} queued ${syncedCount === 1 ? "item" : "items"}`
          );
        }
      } finally {
        syncingQueueRef.current = false;
        setSyncingQueue(false);
      }
    },
    [
      currentSystemInstruction,
      preferences.regionHint,
      preferences.thinking,
      preferences.tone,
      preferences.webSearch,
      sendMessage,
      showToast,
    ]
  );

  const runConnectionCheck = useCallback(
    async (autoSync = true) => {
      setCheckingConn(true);
      setNetworkMeta(getNetworkInfo());
      const reachable = await checkServerReachability();
      setIsOnline(reachable);
      setLastCheckedAt(Date.now());
      setCheckingConn(false);
      if (reachable && autoSync) {
        const pending = loadSyncQueue().some((i) => i.status === "pending");
        if (pending) void syncPendingQueue();
      }
    },
    [syncPendingQueue]
  );

  useEffect(() => {
    const unsubQueue = subscribeSyncQueue(setSyncQueue);
    const unsubNet = subscribeNetworkChange(() => {
      void runConnectionCheck(true);
    });
    void runConnectionCheck(false);
    return () => {
      unsubQueue();
      unsubNet();
    };
  }, [runConnectionCheck]);

  const onlyApps = useMemo(
    () => builtApps.filter((a) => (a.kind || "app") === "app"),
    [builtApps]
  );

  const onlyWebsites = useMemo(
    () => builtApps.filter((a) => a.kind === "website"),
    [builtApps]
  );

  const handleDeleteApp = useCallback(
    (id: string) => {
      const target = builtApps.find((a) => a.id === id);
      setBuiltApps((prev) => prev.filter((a) => a.id !== id));
      if (activeAppId === id) setActiveAppId(null);
      if (activeWebsiteId === id) setActiveWebsiteId(null);
      showToast(target?.kind === "website" ? "Deleted website" : "Deleted app");
    },
    [activeAppId, activeWebsiteId, builtApps, showToast]
  );

  const handleSelectView = useCallback((view: StudioView) => {
    setActiveView(view);
    if (view === "build" || view === "website" || view === "overview") {
      setRightPanel((curr) => (curr === "settings" ? null : curr));
    }
    if (view !== "playground") {
      setCompareOpen(false);
    }
  }, []);

  const handleBackupNow = useCallback(() => {
    try {
      const { filename, counts } = exportStudioBackupJson();
      showToast(
        `Exported ${filename} (${counts.apps} apps, ${counts.conversations} prompts, ${counts.bilingualSessions} bilingual, ${counts.checkpoints} checkpoints)`
      );
    } catch {
      showToast("Could not export backup.", "error");
    }
  }, [showToast]);

  const handleOpenApp = useCallback((app: GeneratedApp) => {
    if (app.kind === "website") {
      setActiveWebsiteId(app.id);
      setActiveView("website");
    } else {
      setActiveAppId(app.id);
      setActiveView("build");
    }
  }, []);

  const handleLoadAppTemplate = useCallback(
    (templateId: string) => {
      const tpl = APP_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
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
        language: preferences.language,
        revisions: [
          {
            id: makeId(),
            prompt: tpl.initialPrompt,
            summary: tpl.summary,
            createdAt: now,
          },
        ],
      };
      setBuiltApps((prev) => [created, ...prev]);
      saveAppCheckpoint(created, {
        label: "Template baseline",
        prompt: tpl.initialPrompt,
        summary: tpl.summary,
        source: "template",
        force: true,
      });
      recordAnalyticsEvent({
        appId: created.id,
        appName: created.name,
        kind: "app",
        type: "template_load",
        durationMs: 0,
        htmlBytes: getUtf8Bytes(created.html),
        success: true,
      });
      setActiveAppId(created.id);
      setActiveView("build");
      showToast(`Loaded template "${tpl.name}"`);
    },
    [preferences.language, showToast]
  );

  const handleLoadWebsiteTemplate = useCallback(
    (templateId: string) => {
      const tpl = WEBSITE_TEMPLATES.find((t) => t.id === templateId);
      if (!tpl) return;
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
        language: preferences.language,
        revisions: [
          {
            id: makeId(),
            prompt: tpl.initialPrompt,
            summary: tpl.summary,
            createdAt: now,
          },
        ],
      };
      setBuiltApps((prev) => [created, ...prev]);
      saveAppCheckpoint(created, {
        label: "Website template baseline",
        prompt: tpl.initialPrompt,
        summary: tpl.summary,
        source: "template",
        force: true,
      });
      recordAnalyticsEvent({
        appId: created.id,
        appName: created.name,
        kind: "website",
        type: "template_load",
        durationMs: 0,
        htmlBytes: getUtf8Bytes(created.html),
        success: true,
      });
      setActiveWebsiteId(created.id);
      setActiveView("website");
      showToast(`Loaded website template "${tpl.name}"`);
    },
    [preferences.language, showToast]
  );

  const navVisible = navOpenDesktop || navOpenMobile;

  const headerTitle =
    activeView === "overview"
      ? activeLanguage.greeting
      : activeView === "build"
      ? "Build apps"
      : activeView === "website"
      ? "Build websites"
      : activeView === "library"
      ? "My Library"
      : activeView === "voice"
      ? "Voice Studio"
      : activeView === "usage"
      ? "Usage & Limits"
      : activeConversation
      ? activeConversation.title
      : activeLanguage.greeting;

  const headerSubtitle =
    activeView === "overview"
      ? "Your Samvaad Studio overview"
      : activeView === "build"
      ? "Create, test, and launch Indian web apps"
      : activeView === "website"
      ? "Design and launch responsive websites"
      : activeView === "library"
      ? "Prompts, saved apps, websites, and live URLs"
      : activeView === "voice"
      ? "Regional speech synthesis and transcription"
      : activeView === "usage"
      ? "Daily token tracking, estimated costs, and rate limits"
      : activeConversation
      ? "Multilingual studio session"
      : "Let's make today productive";

  return (
    <div className="h-screen w-screen overflow-hidden flex bento-canvas md:p-3 md:gap-3 text-slate-900 dark:text-slate-100">
      {/* Left Studio Navigation Rail */}
      <StudioNav
        activeView={activeView}
        conversations={conversations}
        appCount={onlyApps.length}
        websiteCount={onlyWebsites.length}
        activeId={activeId}
        open={navVisible}
        workspaceOpen={rightPanel === "workspace"}
        googleConnected={Boolean(googleToken)}
        theme={preferences.theme}
        onCloseMobile={() => setNavOpenMobile(false)}
        onToggleCollapse={() => setNavOpenDesktop(false)}
        onSelectView={handleSelectView}
        onNewPrompt={handleNewPrompt}
        onSelectChat={handleSelectChat}
        onToggleWorkspace={() =>
          setRightPanel((curr) => (curr === "workspace" ? null : "workspace"))
        }
        onToggleTheme={() =>
          updatePreferences({ theme: preferences.theme === "dark" ? "light" : "dark" })
        }
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Center Studio Pane */}
      <div className="flex-1 min-w-0 flex flex-col h-full md:gap-3 relative">
        {/* Floating Rounded Top Bar */}
        <header className="h-[60px] px-3 sm:px-4 flex items-center justify-between gap-3 bento-topbar md:rounded-[22px] shrink-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setNavOpenMobile(true)}
              className="w-9 h-9 md:hidden flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-white/[0.06] shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>

            {!navOpenDesktop && (
              <button
                type="button"
                onClick={() => setNavOpenDesktop(true)}
                className="w-9 h-9 hidden md:flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-white/[0.06] shrink-0"
                aria-label="Expand navigation"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            )}

            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center shrink-0">
              <SamvaadMark className="w-5.5 h-5.5" />
            </div>

            <div className="min-w-0">
              <div
                className="text-[14px] font-semibold tracking-tight text-slate-900 dark:text-white truncate max-w-[180px] sm:max-w-[320px] leading-tight"
                style={{ fontFamily: "var(--font-display)" }}
              >
                {headerTitle}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px] sm:max-w-[340px] leading-tight hidden sm:block">
                {headerSubtitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="h-9 px-2.5 hidden sm:inline-flex items-center gap-1.5 rounded-full bento-control text-xs font-medium whitespace-nowrap shrink-0"
              title="Quick search (Ctrl/Cmd + K)"
            >
              <Search className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden lg:inline text-slate-500">Search</span>
              <kbd className="hidden xl:inline text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-sky-100/80 dark:bg-white/[0.08] text-slate-500 dark:text-slate-300">
                ⌘K
              </kbd>
            </button>

            <LanguageSelector
              value={preferences.language}
              onChange={(code) => updatePreferences({ language: code })}
            />

            {activeView === "playground" && (
              <>
                <button
                  type="button"
                  onClick={() => setCompareOpen((v) => !v)}
                  className={`h-9 px-2.5 inline-flex items-center gap-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                    compareOpen ? "bento-cta-sky shadow-sm" : "bento-control"
                  }`}
                  title="Side-by-side bilingual chat in two Indian languages"
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Bilingual</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCodeModalOpen(true)}
                  className="h-9 px-2.5 hidden sm:inline-flex items-center gap-1.5 rounded-full bento-control text-xs font-medium whitespace-nowrap shrink-0"
                  title="Get code"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span className="hidden xl:inline">Get code</span>
                </button>
              </>
            )}

            {activeConversation && activeView === "playground" && (
              <>
                <button
                  type="button"
                  onClick={() => handleExportChat(activeConversation.id)}
                  className="w-9 h-9 hidden sm:flex items-center justify-center rounded-full bento-control shrink-0"
                  aria-label="Export prompt"
                  title="Export Markdown"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ok = printConversationTranscript(activeConversation);
                    if (!ok) showToast("Add a message before printing.", "error");
                  }}
                  disabled={activeConversation.messages.length === 0}
                  className="w-9 h-9 hidden sm:flex items-center justify-center rounded-full bento-control shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Print or save PDF transcript"
                  title="Print / Save as PDF"
                >
                  <Printer className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMultiScriptTarget(activeConversation)}
                  disabled={activeConversation.messages.length === 0}
                  className="w-9 h-9 hidden sm:flex items-center justify-center rounded-full bento-control shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Export multi-script transcript"
                  title="Export in Devanagari, Tamil, Telugu & Bengali"
                >
                  <Languages className="w-3.5 h-3.5" />
                </button>
              </>
            )}

            <PWAInstallButton compact />

            <CloudSyncControl
              userEmail={cloudUser?.email || null}
              authReady={cloudAuthReady}
              isOnline={isOnline}
              lastSyncedAt={lastCloudSyncedAt}
              busy={cloudSyncBusy || isSigningIn}
              autoSyncEnabled={autoCloudSync}
              pendingAutoSync={pendingAutoSync}
              onToggleAutoSync={handleToggleAutoCloudSync}
              onSignIn={() => void handleCloudSignIn()}
              onPush={() => void handleCloudPush()}
              onPull={() => void handleCloudPull()}
              onSignOut={() => void handleCloudSignOut()}
            />

            <ConnectivityStatusBar
              isOnline={isOnline}
              isSlow={networkMeta.isSlow}
              effectiveType={networkMeta.effectiveType}
              checking={checkingConn}
              syncing={syncingQueue}
              lastCheckedAt={lastCheckedAt}
              queue={syncQueue}
              onCheckConnection={() => void runConnectionCheck(true)}
              onSyncNow={() => void syncPendingQueue()}
              onRetryItem={(id) => {
                updateSyncItem(id, { status: "pending", lastError: undefined });
                void syncPendingQueue(id);
              }}
              onRemoveItem={(id) => removeSyncItem(id)}
              onClearQueue={() => {
                clearSyncQueue();
                showToast("Cleared local sync queue");
              }}
              onOpenQueueManager={() => {
                setLibraryTabSignal((prev) => ({ tab: "queue", nonce: (prev?.nonce || 0) + 1 }));
                setActiveView("library");
              }}
            />

            <button
              type="button"
              onClick={() =>
                updatePreferences({ theme: preferences.theme === "dark" ? "light" : "dark" })
              }
              className="w-9 h-9 flex items-center justify-center rounded-full bento-control shrink-0"
              aria-label="Toggle theme"
              title={preferences.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {preferences.theme === "dark" ? (
                <Sun className="w-4 h-4 text-sky-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                setRightPanel((curr) => (curr === "workspace" ? null : "workspace"))
              }
              className={`h-9 px-3 flex items-center gap-1.5 rounded-full text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                rightPanel === "workspace"
                  ? "bento-cta-sky shadow-sm"
                  : "bento-control"
              }`}
              title="Google Workspace (Gmail, Calendar, Drive)"
            >
              <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">
                {googleToken ? "Google" : "Workspace"}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setRightPanel((curr) => (curr === "settings" ? null : "settings"))
              }
              className={`w-9 h-9 flex items-center justify-center rounded-full transition-all shrink-0 ${
                rightPanel === "settings"
                  ? "bento-cta-dark shadow-sm"
                  : "bento-control"
              }`}
              aria-label="Toggle run settings"
              title="Run settings"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Contextual offline / queue status strip — shown only when offline, syncing, or items queued */}
        {(!isOnline || syncingQueue || syncQueue.length > 0) && (
          <div
            role="status"
            aria-live="polite"
            className={`px-4 py-1.5 md:rounded-2xl text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 shrink-0 ${
              !isOnline
                ? "bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/60 text-rose-800 dark:text-rose-200"
                : syncQueue.some((i) => i.status === "failed")
                ? "bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200"
                : "bg-sky-50 dark:bg-sky-500/15 border border-sky-200/80 dark:border-sky-400/30 text-sky-900 dark:text-sky-200"
            }`}
          >
            <span className="tabular-nums">
              {!isOnline
                ? `You are offline. New prompts and app launches are saved locally${
                    syncQueue.length > 0 ? ` (${syncQueue.length} pending sync)` : ""
                  }.`
                : syncingQueue
                ? `Syncing local queue (${syncQueue.length} remaining)...`
                : `${syncQueue.length} queued ${
                    syncQueue.length === 1 ? "change" : "changes"
                  } waiting to sync${
                    syncQueue.some((i) => i.status === "failed") ? " — retry needed" : ""
                  }.`}
            </span>
            {isOnline && syncQueue.length > 0 && !syncingQueue && (
              <button
                type="button"
                onClick={() => void syncPendingQueue()}
                className="underline underline-offset-2 font-semibold hover:opacity-80"
              >
                Sync now
              </button>
            )}
            {!isOnline && (
              <button
                type="button"
                onClick={() => void runConnectionCheck(true)}
                className="underline underline-offset-2 font-semibold hover:opacity-80"
              >
                Retry connection
              </button>
            )}
          </div>
        )}

        {activeView !== "usage" &&
          monthlyBudgetAlert.level !== "ok" &&
          !monthlyBudgetAlert.dismissed && (
            <div
              role="alert"
              aria-live="polite"
              className={`px-4 py-1.5 md:rounded-2xl text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 shrink-0 border ${
                monthlyBudgetAlert.level === "critical"
                  ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60 text-rose-800 dark:text-rose-200"
                  : "bg-amber-50 dark:bg-amber-950/45 border-amber-200/80 dark:border-amber-800/60 text-amber-900 dark:text-amber-200"
              }`}
            >
              <span className="flex items-center gap-1.5 tabular-nums min-w-0">
                <BellRing className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {monthlyBudgetAlert.level === "critical"
                    ? `Monthly budget reached: ${formatInr(monthlyBudgetAlert.spentInr)} of ${formatInr(monthlyBudgetAlert.budgetInr)} (${monthlyBudgetAlert.spentPct}%).`
                    : `Monthly Gemini token cost is at ${monthlyBudgetAlert.spentPct}% (${formatInr(monthlyBudgetAlert.spentInr)} / ${formatInr(monthlyBudgetAlert.budgetInr)}) — alert threshold ${monthlyBudgetAlert.thresholdPct}%.`}
                </span>
              </span>
              <span className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleSelectView("usage")}
                  className="underline underline-offset-2 font-semibold hover:opacity-80"
                >
                  Review usage
                </button>
                <button
                  type="button"
                  onClick={() => dismissMonthlyBudgetAlert(monthlyBudgetAlert.alertKey)}
                  className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10"
                  aria-label="Dismiss monthly budget alert"
                  title="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            </div>
          )}

        {/* Center Body View Switcher */}
        {activeView === "overview" ? (
          <div className="flex-1 overflow-y-auto">
            <Suspense fallback={<ViewLoadingFallback label="Overview" />}>
              <OverviewView
                conversations={conversations}
                bilingualSessions={bilingualSessions}
                apps={builtApps}
                googleToken={googleToken}
                isSigningIn={isSigningIn}
                isOnline={isOnline}
                syncQueueCount={syncQueue.length}
                onSignInGoogle={handleGoogleSignIn}
                onOpenWorkspace={() => setRightPanel("workspace")}
                onNavigate={handleSelectView}
                onNewPrompt={handleNewPrompt}
                onOpenBilingualChat={(sessionId) => {
                  if (sessionId) setActiveBilingualId(sessionId);
                  setActiveView("playground");
                  setCompareOpen(true);
                }}
                onOpenPrompt={handleSelectChat}
                onOpenApp={handleOpenApp}
                onBackupNow={handleBackupNow}
                onOpenSettings={() => setSettingsOpen(true)}
              />
            </Suspense>
          </div>
        ) : activeView === "build" ? (
          <Suspense fallback={<ViewLoadingFallback label="App Builder" />}>
            <AppBuilderView
              key="builder-app"
              mode="app"
              apps={onlyApps}
              activeAppId={activeAppId}
              language={preferences.language}
              onSelectApp={setActiveAppId}
              onSaveApp={handleSaveApp}
              onDeleteApp={handleDeleteApp}
              onNotify={showToast}
            />
          </Suspense>
        ) : activeView === "website" ? (
          <Suspense fallback={<ViewLoadingFallback label="Website Builder" />}>
            <AppBuilderView
              key="builder-website"
              mode="website"
              apps={onlyWebsites}
              activeAppId={activeWebsiteId}
              language={preferences.language}
              onSelectApp={setActiveWebsiteId}
              onSaveApp={handleSaveApp}
              onDeleteApp={handleDeleteApp}
              onNotify={showToast}
            />
          </Suspense>
        ) : activeView === "library" ? (
          <div className="flex-1 overflow-y-auto">
            <Suspense fallback={<ViewLoadingFallback label="Library" />}>
              <LibraryView
                conversations={conversations}
                bilingualSessions={bilingualSessions}
                apps={builtApps}
                onOpenPrompt={handleSelectChat}
                onOpenBilingual={(sessionId) => {
                  setActiveBilingualId(sessionId);
                  setActiveView("playground");
                  setCompareOpen(true);
                }}
                onDeleteBilingual={(sessionId) => {
                  setBilingualSessions((prev) => {
                    const next = prev.filter((s) => s.id !== sessionId);
                    saveBilingualSessions(next);
                    return next;
                  });
                  if (activeBilingualId === sessionId) setActiveBilingualId(null);
                  showToast("Deleted bilingual chat");
                }}
                onExportBilingualMd={(sessionId) => {
                  const session = bilingualSessions.find((s) => s.id === sessionId);
                  if (!session) return;
                  const md = formatBilingualMarkdown(session);
                  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement("a");
                  a.href = url;
                  a.download = `${session.title
                    .toLowerCase()
                    .replace(/[^a-z0-9\u0900-\u0d7f]+/g, "-")
                    .slice(0, 40) || "samvaad-bilingual"}.md`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                  showToast("Exported bilingual chat as Markdown");
                }}
                onNewPrompt={handleNewPrompt}
                onRename={handleRenameChat}
                onDelete={handleDeleteChat}
                onExport={handleExportChat}
                onExportMultiScript={(conv) => setMultiScriptTarget(conv)}
                onOpenApp={handleOpenApp}
                onSaveApp={handleSaveApp}
                onDeleteApp={handleDeleteApp}
                onBackupRestored={(nextConvs, nextApps, nextBilingual) => {
                  setConversations(nextConvs);
                  setBuiltApps(nextApps);
                  if (nextBilingual) setBilingualSessions(nextBilingual);
                }}
                onNotify={showToast}
                activeTabSignal={libraryTabSignal}
                syncQueue={syncQueue}
                isOnline={isOnline}
                syncingQueue={syncingQueue}
                onSyncNow={() => void syncPendingQueue()}
                onRetryQueueItem={(id) => {
                  updateSyncItem(id, { status: "pending", lastError: undefined });
                  void syncPendingQueue(id);
                }}
                onRetryAllFailed={() => {
                  retryAllFailedSyncItems();
                  void syncPendingQueue();
                }}
                onRemoveQueueItem={(id) => {
                  removeSyncItem(id);
                  showToast("Removed item from sync queue");
                }}
                onClearFailedQueue={() => {
                  clearFailedSyncItems();
                  showToast("Cleared failed sync items");
                }}
                onClearQueue={() => {
                  clearSyncQueue();
                  showToast("Cleared local sync queue");
                }}
                onReorderQueue={(orderedIds) => {
                  reorderSyncQueue(orderedIds);
                }}
                onMoveQueueItem={(id, direction) => {
                  moveSyncItem(id, direction);
                }}
                onTogglePinPrompt={(id) => {
                  setConversations((prev) =>
                    prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)),
                  );
                }}
                onTogglePinBilingual={(id) => {
                  setBilingualSessions((prev) => {
                    const next = prev.map((s) => (s.id === id ? { ...s, pinned: !s.pinned } : s));
                    saveBilingualSessions(next);
                    return next;
                  });
                }}
              />
            </Suspense>
          </div>
        ) : activeView === "voice" ? (
          <div className="flex-1 overflow-y-auto">
            <Suspense fallback={<ViewLoadingFallback label="Voice Studio" />}>
              <VoiceStudioView
                language={preferences.language}
                voice={preferences.voice}
                speechRate={preferences.speechRate ?? 1}
                speechPitch={preferences.speechPitch ?? 0}
                onChangeLanguage={(code) => updatePreferences({ language: code })}
                onChangeVoice={(voice) => updatePreferences({ voice })}
                onChangeSpeechRate={(speechRate) => updatePreferences({ speechRate })}
                onChangeSpeechPitch={(speechPitch) => updatePreferences({ speechPitch })}
                onSendToPlayground={(text) => {
                  setDraft(text);
                  setActiveView("playground");
                }}
                onNotify={showToast}
              />
            </Suspense>
          </div>
        ) : activeView === "usage" ? (
          <div className="flex-1 overflow-y-auto">
            <Suspense fallback={<ViewLoadingFallback label="Usage & Limits" />}>
              <UsageLimitsView
                onOpenOverview={() => handleSelectView("overview")}
                onNotify={showToast}
              />
            </Suspense>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col bento-card md:rounded-[24px] overflow-hidden relative">
            {compareOpen ? (
              <Suspense fallback={<ViewLoadingFallback label="Bilingual Chat" />}>
                <BilingualChatView
                  sessions={bilingualSessions}
                  initialPrompt={draft}
                  initialSessionId={activeBilingualId}
                  isOnline={isOnline}
                  preferences={preferences}
                  systemInstruction={currentSystemInstruction}
                  onClose={() => setCompareOpen(false)}
                  onSessionsChange={setBilingualSessions}
                  onExportMultiScript={(conv) => setMultiScriptTarget(conv)}
                  onContinueSolo={(laneMessages, laneLanguage, title) => {
                    const newConvId = makeId();
                    const now = Date.now();
                    const newConv: Conversation = {
                      id: newConvId,
                      title,
                      messages: laneMessages,
                      createdAt: now,
                      updatedAt: now,
                      language: laneLanguage,
                      systemInstruction: currentSystemInstruction,
                    };
                    setConversations((prev) => [newConv, ...prev]);
                    setActiveId(newConvId);
                    updatePreferences({ language: laneLanguage });
                    setCompareOpen(false);
                    showToast("Continued bilingual lane in Playground");
                    setTimeout(() => scrollToBottom(true), 30);
                  }}
                  onNotify={showToast}
                />
              </Suspense>
            ) : (
            <>
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto"
            >
              <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 pt-4 pb-8 space-y-5">
                <SystemInstructionsCard
                  value={currentSystemInstruction}
                  language={preferences.language}
                  tone={preferences.tone}
                  onChange={handleSystemInstructionChange}
                  onApplyPersona={(preset) => {
                    const patch: Partial<UserPreferences> = {};
                    if (preset.language) patch.language = preset.language;
                    if (preset.tone) patch.tone = preset.tone;
                    if (Object.keys(patch).length > 0) updatePreferences(patch);
                    showToast(`Applied persona "${preset.name}"`);
                  }}
                  onNotify={showToast}
                />

                {!activeConversation || activeConversation.messages.length === 0 ? (
                  <WelcomeCanvas
                    language={preferences.language}
                    onSelectPrompt={(prompt) => sendMessage(prompt)}
                    googleConnected={Boolean(googleToken)}
                    isSigningIn={isSigningIn}
                    onSignInGoogle={handleGoogleSignIn}
                    onOpenWorkspace={() => setRightPanel("workspace")}
                  />
                ) : (
                  <div className="pt-2 space-y-7">
                    {activeConversation.messages.some((m) => m.role === "assistant" && m.pinned) && (
                      <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-slate-200/70 dark:border-white/[0.07]">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-400 mr-1">
                          <Bookmark className="w-3 h-3 fill-current" />
                          <span>Saved replies</span>
                        </span>
                        {activeConversation.messages
                          .filter((m) => m.role === "assistant" && m.pinned)
                          .map((pinnedMsg, idx) => (
                            <button
                              key={pinnedMsg.id}
                              type="button"
                              onClick={() =>
                                document
                                  .getElementById(`msg-${pinnedMsg.id}`)
                                  ?.scrollIntoView({ behavior: "smooth", block: "center" })
                              }
                              className="h-6 px-2.5 rounded-full bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 truncate max-w-[180px]"
                              title={pinnedMsg.text.slice(0, 120)}
                            >
                              #{idx + 1} {pinnedMsg.text.replace(/[#*_`]/g, "").slice(0, 24)}...
                            </button>
                          ))}
                      </div>
                    )}
                    {activeConversation.messages.map((msg) => (
                      <MessageItem
                        key={msg.id}
                        message={msg}
                        isStreaming={isStreaming && streamingMessageId === msg.id}
                        isLatestAssistant={msg.id === lastAssistantId}
                        playingMessageId={playingMessageId}
                        loadingAudioId={loadingAudioId}
                        onCopy={handleCopy}
                        onToggleAudio={handleToggleAudio}
                        onRegenerate={handleRegenerate}
                        onQuickTranslate={handleQuickTranslate}
                        onEditUserMessage={handleEditUserMessage}
                        onTogglePin={(messageId) => {
                          setConversations((prev) =>
                            prev.map((c) =>
                              c.id === activeConversation.id
                                ? {
                                    ...c,
                                    messages: c.messages.map((m) =>
                                      m.id === messageId ? { ...m, pinned: !m.pinned } : m,
                                    ),
                                  }
                                : c,
                            ),
                          );
                        }}
                        onFollowUp={(prompt) => sendMessage(prompt)}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {showScrollBottom && activeConversation && activeConversation.messages.length > 0 && (
              <button
                type="button"
                onClick={() => scrollToBottom(true)}
                className="absolute bottom-36 left-1/2 -translate-x-1/2 w-8 h-8 flex items-center justify-center rounded-full bento-control shadow-md z-10"
                aria-label="Scroll to latest message"
              >
                <ArrowDown className="w-4 h-4" />
              </button>
            )}

            {/* Composer Dock */}
            <div className="shrink-0 px-3 sm:px-6 pb-4 pt-2 border-t border-slate-900/[0.05] dark:border-white/[0.06] bg-white/70 dark:bg-[#111927]/70">
              <div className="w-full max-w-3xl mx-auto">
                <Composer
                  value={draft}
                  onChange={setDraft}
                  attachments={attachments}
                  onAddAttachments={handleAddAttachments}
                  onRemoveAttachment={(id) =>
                    setAttachments((prev) => prev.filter((a) => a.id !== id))
                  }
                  onSend={() => sendMessage()}
                  onStop={stopStreaming}
                  isStreaming={isStreaming}
                  placeholder={activeLanguage.placeholder}
                  language={preferences.language}
                  webSearch={preferences.webSearch}
                  onToggleWebSearch={() => updatePreferences({ webSearch: !preferences.webSearch })}
                  thinking={preferences.thinking}
                  onChangeThinking={(mode) => updatePreferences({ thinking: mode })}
                  workspaceContext={workspaceContext}
                  onRemoveWorkspaceContext={(id) =>
                    setWorkspaceContext((prev) => prev.filter((item) => item.id !== id))
                  }
                  onError={(msg) => showToast(msg, "error")}
                  autoFocus
                />
                <p className="mt-1.5 text-center text-[11px] text-slate-400 dark:text-slate-500">
                  {preferences.jsonOutput ? "JSON output mode active · " : ""}
                  Samvaad Studio can make mistakes. Verify important medical, legal, or tax details.
                </p>
              </div>
            </div>
            </>
            )}
          </div>
        )}

        <MobileBottomNav
          activeView={activeView}
          syncQueueCount={syncQueue.length}
          onSelectView={handleSelectView}
        />
      </div>

      {/* Right Inspector Pane: Run Settings OR Google Workspace */}
      <RunSettingsPanel
        open={rightPanel === "settings"}
        onClose={() => setRightPanel(null)}
        preferences={preferences}
        onUpdate={updatePreferences}
        onOpenGetCode={() => setCodeModalOpen(true)}
      />

      <WorkspacePanel
        open={rightPanel === "workspace"}
        onClose={() => setRightPanel(null)}
        user={googleUser}
        accessToken={googleToken}
        isCheckingAuth={isCheckingAuth}
        isSigningIn={isSigningIn}
        authNotice={authNotice}
        language={preferences.language}
        onSignIn={handleGoogleSignIn}
        onSignOut={handleGoogleSignOut}
        onAuthExpired={handleAuthExpired}
        onAttachContext={handleAttachWorkspaceItem}
        onRequestAction={(action) => setPendingAction(action)}
        refreshSignal={workspaceRefreshSignal}
        onNotify={showToast}
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-20 right-5 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-xs font-medium shadow-lg ${
            toast.tone === "error"
              ? "bg-rose-50 dark:bg-rose-950 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200"
              : "bento-obsidian text-white"
          }`}
          role="status"
          aria-live="polite"
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            open={settingsOpen}
            preferences={preferences}
            conversationCount={conversations.length}
            onClose={() => setSettingsOpen(false)}
            onUpdate={updatePreferences}
            onClearAllChats={handleClearAllChats}
          />
        </Suspense>
      )}

      <GetCodeModal
        open={codeModalOpen}
        onClose={() => setCodeModalOpen(false)}
        preferences={preferences}
        systemInstruction={currentSystemInstruction}
        samplePrompt={
          draft.trim() ||
          activeConversation?.messages.find((m) => m.role === "user")?.text ||
          ""
        }
      />

      <ConfirmWorkspaceModal
        action={pendingAction}
        busy={actionBusy}
        onCancel={() => !actionBusy && setPendingAction(null)}
        onConfirm={handleConfirmWorkspaceAction}
      />

      {paletteOpen && (
        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            conversations={conversations}
            bilingualSessions={bilingualSessions}
            apps={builtApps}
            theme={preferences.theme}
            onNavigate={handleSelectView}
            onNewPrompt={handleNewPrompt}
            onOpenPrompt={handleSelectChat}
            onOpenBilingualChat={(sessionId) => {
              if (sessionId) setActiveBilingualId(sessionId);
              setActiveView("playground");
              setCompareOpen(true);
            }}
            onOpenApp={handleOpenApp}
            onToggleTheme={() =>
              updatePreferences({ theme: preferences.theme === "dark" ? "light" : "dark" })
            }
            onToggleWorkspace={() =>
              setRightPanel((curr) => (curr === "workspace" ? null : "workspace"))
            }
            onBackupNow={handleBackupNow}
            onLoadAppTemplate={handleLoadAppTemplate}
            onLoadWebsiteTemplate={handleLoadWebsiteTemplate}
          />
        </Suspense>
      )}

      {multiScriptTarget && (
        <Suspense fallback={null}>
          <MultiScriptExportModal
            conversation={multiScriptTarget}
            onClose={() => setMultiScriptTarget(null)}
            onNotify={showToast}
          />
        </Suspense>
      )}

      {conflictState && (
        <Suspense fallback={null}>
          <CloudConflictModal
            open={Boolean(conflictState)}
            conflicts={conflictState.conflicts}
            onCancel={() => setConflictState(null)}
            onApply={handleApplyCloudConflicts}
          />
        </Suspense>
      )}
    </div>
  );
}
