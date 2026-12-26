import type { BilingualSession, Conversation, GeneratedApp } from "../types";
import { loadAnalyticsEvents, saveAnalyticsEvents, type AppAnalyticsEvent } from "./analytics";
import { loadAllTestSuites, type AppTestCase } from "./batchTester";
import { loadBilingualSessions, saveBilingualSessions } from "./bilingualChat";
import {
  loadAllMultiTurnSuites,
  MULTITURN_STORAGE_KEY,
  type MultiTurnScenario,
} from "./multiTurnTester";
import { loadBuiltApps, loadConversations, saveBuiltApps, saveConversations } from "./storage";
import { loadAllCheckpoints, type AppCheckpoint } from "./versionHistory";
import { loadVoiceHistory, type VoiceClipEntry } from "./voiceHistory";

const LAST_BACKUP_KEY = "samvaad_last_backup_at_v1";
const BACKUP_SNOOZE_KEY = "samvaad_backup_snooze_until_v1";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function getLastBackupAt(): number | null {
  try {
    const raw = localStorage.getItem(LAST_BACKUP_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function markBackupCompleted(ts = Date.now()): void {
  try {
    localStorage.setItem(LAST_BACKUP_KEY, String(ts));
    localStorage.removeItem(BACKUP_SNOOZE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function snoozeBackupReminder(days = 3): void {
  try {
    localStorage.setItem(BACKUP_SNOOZE_KEY, String(Date.now() + days * 24 * 60 * 60 * 1000));
  } catch {
    // Ignore storage errors
  }
}

export function shouldRemindBackup(totalItems: number): boolean {
  if (totalItems < 3) return false;
  try {
    const snoozeUntil = Number(localStorage.getItem(BACKUP_SNOOZE_KEY) || "0");
    if (snoozeUntil > Date.now()) return false;
  } catch {
    // ignore
  }
  const last = getLastBackupAt();
  if (!last) return true;
  return Date.now() - last >= SEVEN_DAYS_MS;
}

export interface StudioBackupPayload {
  schema: "samvaad-studio-backup-v1";
  exportedAt: string;
  conversations: Conversation[];
  bilingualSessions?: BilingualSession[];
  voiceHistory?: VoiceClipEntry[];
  apps: GeneratedApp[];
  checkpoints: Record<string, AppCheckpoint[]>;
  testSuites: Record<string, AppTestCase[]>;
  multiTurnSuites?: Record<string, MultiTurnScenario[]>;
  analytics: AppAnalyticsEvent[];
  fxPrefs?: { base: string; secondary: string; amount: string };
}

export function exportStudioBackupJson(): {
  filename: string;
  counts: {
    conversations: number;
    bilingualSessions: number;
    voiceClips: number;
    apps: number;
    checkpoints: number;
  };
} {
  const conversations = loadConversations();
  const bilingualSessions = loadBilingualSessions();
  const voiceHistory = loadVoiceHistory();
  const apps = loadBuiltApps();
  const checkpoints = loadAllCheckpoints();
  const testSuites = loadAllTestSuites();
  const multiTurnSuites = loadAllMultiTurnSuites();
  const analytics = loadAnalyticsEvents();

  let fxPrefs: StudioBackupPayload["fxPrefs"];
  try {
    const rawFx = localStorage.getItem("samvaad:fx-prefs:v1");
    if (rawFx) fxPrefs = JSON.parse(rawFx) as StudioBackupPayload["fxPrefs"];
  } catch {
    // Ignore parse errors
  }

  const payload: StudioBackupPayload = {
    schema: "samvaad-studio-backup-v1",
    exportedAt: new Date().toISOString(),
    conversations,
    bilingualSessions,
    voiceHistory,
    apps,
    checkpoints,
    testSuites,
    multiTurnSuites,
    analytics,
    fxPrefs,
  };

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `samvaad-studio-backup-${stamp}.json`;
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

  markBackupCompleted();

  const totalCheckpoints = Object.values(checkpoints).reduce((sum, list) => sum + list.length, 0);
  return {
    filename,
    counts: {
      conversations: conversations.length,
      bilingualSessions: bilingualSessions.length,
      voiceClips: voiceHistory.length,
      apps: apps.length,
      checkpoints: totalCheckpoints,
    },
  };
}

export function restoreStudioBackupJson(rawJson: string): {
  conversations: Conversation[];
  bilingualSessions: BilingualSession[];
  apps: GeneratedApp[];
  restoredCheckpoints: number;
  restoredVoiceClips: number;
} {
  const parsed = JSON.parse(rawJson) as Partial<StudioBackupPayload>;
  if (!parsed || typeof parsed !== "object" || parsed.schema !== "samvaad-studio-backup-v1") {
    throw new Error("Invalid backup file format.");
  }

  const existingConvs = loadConversations();
  const incomingConvs = Array.isArray(parsed.conversations) ? parsed.conversations : [];
  const convMap = new Map<string, Conversation>();
  for (const c of existingConvs) convMap.set(c.id, c);
  for (const c of incomingConvs) {
    if (c && typeof c.id === "string" && Array.isArray(c.messages)) {
      convMap.set(c.id, c);
    }
  }
  const mergedConvs = Array.from(convMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  saveConversations(mergedConvs);

  const existingApps = loadBuiltApps();
  const incomingApps = Array.isArray(parsed.apps) ? parsed.apps : [];
  const appMap = new Map<string, GeneratedApp>();
  for (const a of existingApps) appMap.set(a.id, a);
  for (const a of incomingApps) {
    if (a && typeof a.id === "string" && typeof a.html === "string") {
      appMap.set(a.id, a);
    }
  }
  const mergedApps = Array.from(appMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  saveBuiltApps(mergedApps);

  let restoredCheckpoints = 0;
  if (parsed.checkpoints && typeof parsed.checkpoints === "object") {
    const current = loadAllCheckpoints();
    const merged: Record<string, AppCheckpoint[]> = { ...current };
    for (const [appId, list] of Object.entries(parsed.checkpoints)) {
      if (!Array.isArray(list)) continue;
      const byId = new Map<string, AppCheckpoint>();
      for (const cp of merged[appId] || []) byId.set(cp.id, cp);
      for (const cp of list) {
        if (cp && typeof cp.id === "string" && typeof cp.html === "string") {
          byId.set(cp.id, cp);
          restoredCheckpoints += 1;
        }
      }
      merged[appId] = Array.from(byId.values()).sort(
        (a, b) => b.createdAt - a.createdAt || b.version - a.version,
      );
    }
    try {
      localStorage.setItem("samvaad_app_checkpoints_v1", JSON.stringify(merged));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  if (parsed.testSuites && typeof parsed.testSuites === "object") {
    const currentSuites = loadAllTestSuites();
    const mergedSuites = { ...currentSuites, ...parsed.testSuites };
    try {
      localStorage.setItem("samvaad_app_tests_v1", JSON.stringify(mergedSuites));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  if (parsed.multiTurnSuites && typeof parsed.multiTurnSuites === "object") {
    const currentMulti = loadAllMultiTurnSuites();
    const mergedMulti = { ...currentMulti, ...parsed.multiTurnSuites };
    try {
      localStorage.setItem(MULTITURN_STORAGE_KEY, JSON.stringify(mergedMulti));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  if (Array.isArray(parsed.analytics) && parsed.analytics.length > 0) {
    const existingAnalytics = loadAnalyticsEvents();
    const seen = new Set(existingAnalytics.map((e) => e.id));
    const mergedAnalytics = [
      ...existingAnalytics,
      ...parsed.analytics.filter((e) => e && typeof e.id === "string" && !seen.has(e.id)),
    ].sort((a, b) => b.timestamp - a.timestamp);
    saveAnalyticsEvents(mergedAnalytics);
  }

  const existingBilingual = loadBilingualSessions();
  const incomingBilingual = Array.isArray(parsed.bilingualSessions) ? parsed.bilingualSessions : [];
  const bilingualMap = new Map<string, BilingualSession>();
  for (const s of existingBilingual) bilingualMap.set(s.id, s);
  for (const s of incomingBilingual) {
    if (
      s &&
      typeof s.id === "string" &&
      typeof s.langA === "string" &&
      typeof s.langB === "string" &&
      Array.isArray(s.turns)
    ) {
      bilingualMap.set(s.id, s);
    }
  }
  const mergedBilingual = Array.from(bilingualMap.values()).sort(
    (a, b) => b.updatedAt - a.updatedAt,
  );
  saveBilingualSessions(mergedBilingual);

  let restoredVoiceClips = 0;
  if (Array.isArray(parsed.voiceHistory) && parsed.voiceHistory.length > 0) {
    const existingVoice = loadVoiceHistory();
    const seenVoice = new Set(existingVoice.map((v) => v.id));
    const additions = parsed.voiceHistory.filter(
      (v) => v && typeof v.id === "string" && typeof v.text === "string" && !seenVoice.has(v.id),
    );
    restoredVoiceClips = additions.length;
    const mergedVoice = [...existingVoice, ...additions]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 30);
    try {
      localStorage.setItem("samvaad_voice_history_v1", JSON.stringify(mergedVoice));
    } catch {
      // Ignore quota errors
    }
  }

  if (parsed.fxPrefs && typeof parsed.fxPrefs === "object") {
    try {
      localStorage.setItem("samvaad:fx-prefs:v1", JSON.stringify(parsed.fxPrefs));
    } catch {
      // Ignore quota errors
    }
  }

  return {
    conversations: mergedConvs,
    bilingualSessions: mergedBilingual,
    apps: mergedApps,
    restoredCheckpoints,
    restoredVoiceClips,
  };
}
