import { clearAnalyticsEvents } from "./analytics";
import { clearSyncQueue } from "./offlineQueue";
import { loadAllCheckpoints, type AppCheckpoint } from "./versionHistory";
import { clearVoiceHistory } from "./voiceHistory";

export type StorageCategoryId =
  | "apps"
  | "checkpoints"
  | "conversations"
  | "bilingual"
  | "voice"
  | "tests"
  | "analytics"
  | "queue"
  | "other";

export interface StorageCategoryUsage {
  id: StorageCategoryId;
  label: string;
  bytes: number;
  colorClass: string;
  itemCount?: number;
}

export interface StorageHealthReport {
  totalBytes: number;
  quotaBytes: number;
  percentUsed: number;
  status: "healthy" | "warning" | "critical";
  categories: StorageCategoryUsage[];
  prunableCheckpointsCount: number;
}

// Conservative browser localStorage budget (~5 MB UTF-16)
export const ESTIMATED_STORAGE_QUOTA_BYTES = 5 * 1024 * 1024;
const CHECKPOINTS_KEY = "samvaad_app_checkpoints_v1";

function estimateUtf16Bytes(str: string): number {
  return str.length * 2;
}

export function getPrunableCheckpointsCount(keepLatest = 2): number {
  const map = loadAllCheckpoints();
  let prunable = 0;
  for (const list of Object.values(map)) {
    if (!Array.isArray(list)) continue;
    const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
    sorted.forEach((cp, idx) => {
      if (!cp.pinned && idx >= keepLatest) {
        prunable += 1;
      }
    });
  }
  return prunable;
}

export function pruneOldCheckpoints(keepLatest = 2): { removed: number; remaining: number } {
  const map = loadAllCheckpoints();
  const next: Record<string, AppCheckpoint[]> = {};
  let removed = 0;
  let remaining = 0;

  for (const [appId, list] of Object.entries(map)) {
    if (!Array.isArray(list)) continue;
    const sorted = [...list].sort((a, b) => b.createdAt - a.createdAt);
    const kept: AppCheckpoint[] = [];
    sorted.forEach((cp, idx) => {
      if (cp.pinned || idx < keepLatest) {
        kept.push(cp);
      } else {
        removed += 1;
      }
    });
    if (kept.length > 0) {
      next[appId] = kept;
      remaining += kept.length;
    }
  }

  try {
    localStorage.setItem(CHECKPOINTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage write errors
  }
  return { removed, remaining };
}

export function measureStorageHealth(): StorageHealthReport {
  const buckets: Record<StorageCategoryId, number> = {
    apps: 0,
    checkpoints: 0,
    conversations: 0,
    bilingual: 0,
    voice: 0,
    tests: 0,
    analytics: 0,
    queue: 0,
    other: 0,
  };

  if (typeof window !== "undefined") {
    try {
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (!key) continue;
        const val = window.localStorage.getItem(key) || "";
        const bytes = estimateUtf16Bytes(key) + estimateUtf16Bytes(val);

        if (key === "samvaad_built_apps_v1") {
          buckets.apps += bytes;
        } else if (key === "samvaad_app_checkpoints_v1") {
          buckets.checkpoints += bytes;
        } else if (key === "samvaad_conversations_v1") {
          buckets.conversations += bytes;
        } else if (key === "samvaad:bilingual-sessions:v1") {
          buckets.bilingual += bytes;
        } else if (key === "samvaad_voice_history_v1") {
          buckets.voice += bytes;
        } else if (
          key === "samvaad_app_tests_v1" ||
          key === "samvaad_app_multiturn_tests_v1"
        ) {
          buckets.tests += bytes;
        } else if (key === "samvaad_builder_analytics_v1") {
          buckets.analytics += bytes;
        } else if (key === "samvaad:sync-queue:v1") {
          buckets.queue += bytes;
        } else {
          buckets.other += bytes;
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }

  const totalBytes = Object.values(buckets).reduce((sum, v) => sum + v, 0);
  const percentUsed = Math.min(100, Math.round((totalBytes / ESTIMATED_STORAGE_QUOTA_BYTES) * 100));
  const status: StorageHealthReport["status"] =
    percentUsed >= 85 ? "critical" : percentUsed >= 60 ? "warning" : "healthy";

  const categories: StorageCategoryUsage[] = [
    { id: "apps", label: "Apps & websites", bytes: buckets.apps, colorClass: "bg-sky-500" },
    { id: "checkpoints", label: "Version history", bytes: buckets.checkpoints, colorClass: "bg-indigo-500" },
    { id: "conversations", label: "Conversations", bytes: buckets.conversations, colorClass: "bg-emerald-500" },
    { id: "bilingual", label: "Bilingual chats", bytes: buckets.bilingual, colorClass: "bg-teal-500" },
    { id: "tests", label: "Saved tests", bytes: buckets.tests, colorClass: "bg-violet-500" },
    { id: "voice", label: "Voice clips", bytes: buckets.voice, colorClass: "bg-amber-500" },
    { id: "analytics", label: "Builder analytics", bytes: buckets.analytics, colorClass: "bg-cyan-500" },
    { id: "queue", label: "Offline queue", bytes: buckets.queue, colorClass: "bg-rose-500" },
    { id: "other", label: "Settings & presets", bytes: buckets.other, colorClass: "bg-slate-400" },
  ];

  return {
    totalBytes,
    quotaBytes: ESTIMATED_STORAGE_QUOTA_BYTES,
    percentUsed,
    status,
    categories,
    prunableCheckpointsCount: getPrunableCheckpointsCount(2),
  };
}

export function runStorageCleanup(
  action: "analytics" | "checkpoints" | "voice" | "queue",
): string {
  switch (action) {
    case "analytics":
      clearAnalyticsEvents();
      return "Cleared builder analytics logs";
    case "checkpoints": {
      const { removed } = pruneOldCheckpoints(2);
      return removed > 0
        ? `Pruned ${removed} old ${removed === 1 ? "checkpoint" : "checkpoints"} (kept latest 2 & pinned)`
        : "No old checkpoints to prune";
    }
    case "voice":
      clearVoiceHistory();
      return "Cleared saved voice clip history";
    case "queue":
      clearSyncQueue();
      return "Cleared offline sync queue";
  }
}
