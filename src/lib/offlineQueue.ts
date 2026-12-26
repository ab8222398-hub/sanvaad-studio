export type SyncQueueItemType = "publish_app" | "chat_message" | "bilingual_message";
export type SyncItemStatus = "pending" | "syncing" | "failed";

export interface PublishAppPayload {
  appId: string;
  name: string;
  html: string;
  slug?: string;
}

export interface ChatMessagePayload {
  text: string;
  language: string;
}

export interface BilingualMessagePayload {
  sessionId?: string;
  text: string;
  langA: string;
  langB: string;
  translatePrompts: boolean;
}

export interface SyncQueueItem {
  id: string;
  type: SyncQueueItemType;
  label: string;
  detail: string;
  status: SyncItemStatus;
  attempts: number;
  lastError?: string;
  createdAt: number;
  payload: PublishAppPayload | ChatMessagePayload | BilingualMessagePayload;
}

const SYNC_QUEUE_KEY = "samvaad:sync-queue:v1";
const SYNC_QUEUE_EVENT = "samvaad-sync-queue-updated";
const MAX_QUEUE_ITEMS = 40;

function makeQueueId(): string {
  return `sq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function notifyListeners(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(SYNC_QUEUE_EVENT));
  }
}

export function loadSyncQueue(): SyncQueueItem[] {
  try {
    const raw = window.localStorage.getItem(SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SyncQueueItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as SyncQueueItem).id === "string" &&
          ((item as SyncQueueItem).type === "publish_app" ||
            (item as SyncQueueItem).type === "chat_message" ||
            (item as SyncQueueItem).type === "bilingual_message") &&
          typeof (item as SyncQueueItem).createdAt === "number",
      )
      .map((item) =>
        item.status === "syncing" ? { ...item, status: "pending" as const } : item,
      );
  } catch {
    return [];
  }
}

export function saveSyncQueue(items: SyncQueueItem[]): void {
  try {
    window.localStorage.setItem(
      SYNC_QUEUE_KEY,
      JSON.stringify(items.slice(0, MAX_QUEUE_ITEMS)),
    );
  } catch {
    // Ignore storage quota errors
  }
  notifyListeners();
}

export function subscribeSyncQueue(listener: (items: SyncQueueItem[]) => void): () => void {
  const handleCustom = () => listener(loadSyncQueue());
  const handleStorage = (e: StorageEvent) => {
    if (e.key === SYNC_QUEUE_KEY) listener(loadSyncQueue());
  };
  window.addEventListener(SYNC_QUEUE_EVENT, handleCustom);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(SYNC_QUEUE_EVENT, handleCustom);
    window.removeEventListener("storage", handleStorage);
  };
}

export function enqueueSyncItem(
  item: Omit<SyncQueueItem, "id" | "status" | "attempts" | "createdAt">,
): SyncQueueItem {
  const current = loadSyncQueue();
  // Deduplicate identical pending publish requests for the same appId
  const filtered =
    item.type === "publish_app"
      ? current.filter(
          (existing) =>
            !(
              existing.type === "publish_app" &&
              (existing.payload as PublishAppPayload).appId ===
                (item.payload as PublishAppPayload).appId &&
              existing.status !== "syncing"
            ),
        )
      : current;

  const created: SyncQueueItem = {
    ...item,
    id: makeQueueId(),
    status: "pending",
    attempts: 0,
    createdAt: Date.now(),
  };

  saveSyncQueue([...filtered, created]);
  return created;
}

export function updateSyncItem(
  id: string,
  patch: Partial<Pick<SyncQueueItem, "status" | "attempts" | "lastError">>,
): SyncQueueItem[] {
  const next = loadSyncQueue().map((item) =>
    item.id === id ? { ...item, ...patch } : item,
  );
  saveSyncQueue(next);
  return next;
}

export function removeSyncItem(id: string): SyncQueueItem[] {
  const next = loadSyncQueue().filter((item) => item.id !== id);
  saveSyncQueue(next);
  return next;
}

export function reorderSyncQueue(orderedIds: string[]): SyncQueueItem[] {
  const current = loadSyncQueue();
  const byId = new Map(current.map((item) => [item.id, item]));
  const next: SyncQueueItem[] = [];
  const seen = new Set<string>();

  for (const id of orderedIds) {
    if (seen.has(id)) continue;
    const item = byId.get(id);
    if (item) {
      next.push(item);
      seen.add(id);
    }
  }
  for (const item of current) {
    if (!seen.has(item.id)) next.push(item);
  }

  saveSyncQueue(next);
  return next;
}

export function moveSyncItem(
  id: string,
  direction: "up" | "down" | "top" | "bottom",
): SyncQueueItem[] {
  const current = loadSyncQueue();
  const idx = current.findIndex((item) => item.id === id);
  if (idx === -1) return current;

  const next = [...current];
  const [moved] = next.splice(idx, 1);

  if (direction === "top") {
    next.unshift(moved);
  } else if (direction === "bottom") {
    next.push(moved);
  } else if (direction === "up") {
    next.splice(Math.max(0, idx - 1), 0, moved);
  } else {
    next.splice(Math.min(next.length, idx + 1), 0, moved);
  }

  saveSyncQueue(next);
  return next;
}

export function retryAllFailedSyncItems(): SyncQueueItem[] {
  const next = loadSyncQueue().map((item) =>
    item.status === "failed"
      ? { ...item, status: "pending" as const, lastError: undefined }
      : item,
  );
  saveSyncQueue(next);
  return next;
}

export function clearFailedSyncItems(): SyncQueueItem[] {
  const next = loadSyncQueue().filter((item) => item.status !== "failed");
  saveSyncQueue(next);
  return next;
}

export function clearSyncQueue(): void {
  saveSyncQueue([]);
}

export function isNetworkFailureError(err: unknown): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  if (err instanceof TypeError) return true;
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes("failed to fetch") ||
      msg.includes("network") ||
      msg.includes("offline") ||
      msg.includes("load failed") ||
      msg.includes("timeout") ||
      msg.includes("abort")
    );
  }
  return false;
}

interface NavigatorConnection {
  effectiveType?: string;
  downlink?: number;
  addEventListener?: (type: string, listener: () => void) => void;
  removeEventListener?: (type: string, listener: () => void) => void;
}

export function getNetworkInfo(): {
  effectiveType: string | null;
  isSlow: boolean;
} {
  if (typeof navigator === "undefined") {
    return { effectiveType: null, isSlow: false };
  }
  const conn = (navigator as Navigator & { connection?: NavigatorConnection }).connection;
  const effectiveType = typeof conn?.effectiveType === "string" ? conn.effectiveType : null;
  const isSlow =
    effectiveType === "slow-2g" ||
    effectiveType === "2g" ||
    (typeof conn?.downlink === "number" && conn.downlink > 0 && conn.downlink < 0.7);
  return { effectiveType, isSlow };
}

export function subscribeNetworkChange(listener: () => void): () => void {
  const conn = (navigator as Navigator & { connection?: NavigatorConnection }).connection;
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  conn?.addEventListener?.("change", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
    conn?.removeEventListener?.("change", listener);
  };
}

export async function checkServerReachability(timeoutMs = 4500): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return false;
  }
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch("/api/health", {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}
