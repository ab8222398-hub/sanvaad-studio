import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type {
  BilingualSession,
  Conversation,
  GeneratedApp,
  UserPreferences,
} from "../types";
import type { VoiceClipEntry } from "./voiceHistory";
import { auth, db, handleFirestoreError, OperationType } from "./firebase";

const ID_RE = /^[a-zA-Z0-9_\-]+$/;
const MAX_PUSH_CONVERSATIONS = 20;
const MAX_PUSH_BILINGUAL = 15;
const MAX_PUSH_APPS = 15;
const MAX_PUSH_CLIPS = 25;
const MAX_HTML_LEN = 400_000;

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, "-").slice(0, 120);
  if (cleaned && ID_RE.test(cleaned)) return cleaned;
  return `doc-${Date.now().toString(36)}`;
}

function clipStr(val: unknown, max: number): string {
  return typeof val === "string" ? val.slice(0, max) : "";
}

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === "number" && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

export interface CloudWorkspaceSnapshot {
  preferences?: Partial<UserPreferences>;
  conversations: Conversation[];
  bilingualSessions: BilingualSession[];
  apps: GeneratedApp[];
  voiceClips: VoiceClipEntry[];
}

export interface CloudSyncSummary {
  pushed: number;
  pulled: number;
  syncedAt: number;
}

function ensureVerifiedUid(): string {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in with Google to use cloud sync.");
  }
  if (!user.emailVerified) {
    throw new Error("Please verify your Google email address before syncing.");
  }
  return user.uid;
}

export async function pushWorkspaceToCloud(input: {
  preferences: UserPreferences;
  conversations: Conversation[];
  bilingualSessions: BilingualSession[];
  apps: GeneratedApp[];
  voiceClips: VoiceClipEntry[];
}): Promise<CloudSyncSummary> {
  const uid = ensureVerifiedUid();
  let pushed = 0;

  // 1. Preferences
  const prefPath = `users/${uid}/preferences`;
  const prefRef = doc(db, prefPath, "settings");
  try {
    const existing = await getDoc(prefRef);
    const fields = {
      language: clipStr(input.preferences.language || "auto", 16),
      tone: clipStr(input.preferences.tone || "warm", 32),
      voice: clipStr(input.preferences.voice || "Kore", 40),
      regionHint: clipStr(input.preferences.regionHint || "", 120),
      speechRate: clampNum(input.preferences.speechRate, 0.5, 2.0, 1),
      speechPitch: clampNum(input.preferences.speechPitch, -12, 12, 0),
      updatedAt: serverTimestamp(),
    };
    if (existing.exists()) {
      await updateDoc(prefRef, fields);
    } else {
      await setDoc(prefRef, {
        ownerId: uid,
        ...fields,
        createdAt: serverTimestamp(),
      });
    }
    pushed += 1;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${prefPath}/settings`);
  }

  // Helper to list existing IDs once per collection (quota-efficient)
  const loadExistingIds = async (sub: string): Promise<Set<string>> => {
    const path = `users/${uid}/${sub}`;
    try {
      const snap = await getDocs(
        query(collection(db, path), where("ownerId", "==", uid), limit(50))
      );
      return new Set(snap.docs.map((d) => d.id));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  };

  // 2. Conversations (strip base64 attachments to keep docs compact & safe)
  const existingConvIds = await loadExistingIds("conversations");
  for (const conv of input.conversations.slice(0, MAX_PUSH_CONVERSATIONS)) {
    const docId = sanitizeDocId(conv.id);
    const path = `users/${uid}/conversations`;
    const ref = doc(db, path, docId);
    const messages = conv.messages.slice(-60).map((m) => ({
      id: clipStr(m.id, 120),
      role: m.role === "user" ? "user" : "assistant",
      text: clipStr(m.text, 8000),
      createdAt: typeof m.createdAt === "number" ? m.createdAt : Date.now(),
      language: clipStr(m.language || conv.language || "auto", 16),
    }));
    const fields = {
      title: clipStr(conv.title || "Untitled", 200),
      language: clipStr(conv.language || "auto", 16),
      messageCount: Math.min(500, Math.max(0, conv.messages.length)),
      messages,
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingConvIds.has(docId)) {
        await updateDoc(ref, fields);
      } else {
        await setDoc(ref, {
          ownerId: uid,
          id: docId,
          ...fields,
          createdAt: serverTimestamp(),
        });
      }
      pushed += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${path}/${docId}`);
    }
  }

  // 3. Bilingual Sessions
  const existingBilIds = await loadExistingIds("bilingualSessions");
  for (const session of input.bilingualSessions.slice(0, MAX_PUSH_BILINGUAL)) {
    const docId = sanitizeDocId(session.id);
    const path = `users/${uid}/bilingualSessions`;
    const ref = doc(db, path, docId);
    const turns = session.turns.slice(-40).map((t) => ({
      id: clipStr(t.id, 120),
      originalText: clipStr(t.originalText, 3000),
      createdAt: typeof t.createdAt === "number" ? t.createdAt : Date.now(),
      laneA: {
        language: clipStr(t.laneA.language, 16),
        userTranslated: clipStr(t.laneA.userTranslated || "", 3000),
        assistantText: clipStr(t.laneA.assistantText || "", 6000),
      },
      laneB: {
        language: clipStr(t.laneB.language, 16),
        userTranslated: clipStr(t.laneB.userTranslated || "", 3000),
        assistantText: clipStr(t.laneB.assistantText || "", 6000),
      },
    }));
    const fields = {
      title: clipStr(session.title || "Bilingual chat", 200),
      langA: clipStr(session.langA, 16),
      langB: clipStr(session.langB, 16),
      translatePrompts: Boolean(session.translatePrompts),
      turns,
      updatedAt: serverTimestamp(),
    };
    try {
      if (existingBilIds.has(docId)) {
        await updateDoc(ref, fields);
      } else {
        await setDoc(ref, {
          ownerId: uid,
          id: docId,
          ...fields,
          createdAt: serverTimestamp(),
        });
      }
      pushed += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${path}/${docId}`);
    }
  }

  // 4. Generated Apps & Websites
  const existingAppIds = await loadExistingIds("apps");
  for (const app of input.apps.slice(0, MAX_PUSH_APPS)) {
    if (!app.html || app.html.length > MAX_HTML_LEN) continue;
    const docId = sanitizeDocId(app.id);
    const path = `users/${uid}/apps`;
    const ref = doc(db, path, docId);
    const tags = Array.isArray(app.tags)
      ? app.tags.filter((t): t is string => typeof t === "string").slice(0, 10)
      : [];
    const fields: Record<string, unknown> = {
      name: clipStr(app.name || "Untitled App", 140),
      description: clipStr(app.description || "", 500),
      kind: app.kind === "website" ? "website" : "app",
      html: app.html,
      tags,
      updatedAt: serverTimestamp(),
    };
    if (app.launchedSlug) fields.launchedSlug = clipStr(app.launchedSlug, 80);
    if (app.launchedUrl) fields.launchedUrl = clipStr(app.launchedUrl, 200);
    try {
      if (existingAppIds.has(docId)) {
        await updateDoc(ref, fields);
      } else {
        await setDoc(ref, {
          ownerId: uid,
          id: docId,
          ...fields,
          createdAt: serverTimestamp(),
        });
      }
      pushed += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${path}/${docId}`);
    }
  }

  // 5. Voice Clips
  const existingClipIds = await loadExistingIds("voiceClips");
  for (const clip of input.voiceClips.slice(0, MAX_PUSH_CLIPS)) {
    const docId = sanitizeDocId(clip.id);
    const path = `users/${uid}/voiceClips`;
    const ref = doc(db, path, docId);
    const fields: Record<string, unknown> = {
      mode: clip.mode === "stt" ? "stt" : "tts",
      text: clipStr(clip.text, 1200),
      language: clipStr(clip.language || "auto", 16),
      updatedAt: serverTimestamp(),
    };
    if (clip.voice) fields.voice = clipStr(clip.voice, 40);
    if (typeof clip.rate === "number") fields.rate = clampNum(clip.rate, 0.5, 2.0, 1);
    if (typeof clip.pitch === "number") fields.pitch = clampNum(clip.pitch, -12, 12, 0);
    try {
      if (existingClipIds.has(docId)) {
        await updateDoc(ref, fields);
      } else {
        await setDoc(ref, {
          ownerId: uid,
          id: docId,
          ...fields,
          createdAt: serverTimestamp(),
        });
      }
      pushed += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `${path}/${docId}`);
    }
  }

  return { pushed, pulled: 0, syncedAt: Date.now() };
}

export async function pullWorkspaceFromCloud(): Promise<CloudWorkspaceSnapshot> {
  const uid = ensureVerifiedUid();

  // Preferences
  let preferences: Partial<UserPreferences> | undefined;
  const prefPath = `users/${uid}/preferences`;
  try {
    const prefSnap = await getDoc(doc(db, prefPath, "settings"));
    if (prefSnap.exists()) {
      const d = prefSnap.data();
      preferences = {
        language: typeof d.language === "string" ? d.language : undefined,
        tone: typeof d.tone === "string" ? (d.tone as UserPreferences["tone"]) : undefined,
        voice: typeof d.voice === "string" ? d.voice : undefined,
        regionHint: typeof d.regionHint === "string" ? d.regionHint : undefined,
        speechRate: typeof d.speechRate === "number" ? d.speechRate : undefined,
        speechPitch: typeof d.speechPitch === "number" ? d.speechPitch : undefined,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `${prefPath}/settings`);
  }

  const getMillis = (val: unknown): number => {
    if (typeof val === "number") return val;
    if (val && typeof val === "object" && "toMillis" in val && typeof (val as { toMillis: () => number }).toMillis === "function") {
      return (val as { toMillis: () => number }).toMillis();
    }
    return Date.now();
  };

  // Conversations
  const convPath = `users/${uid}/conversations`;
  let conversations: Conversation[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, convPath), where("ownerId", "==", uid), limit(50))
    );
    conversations = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || "Untitled"),
        language: String(data.language || "auto"),
        messages: Array.isArray(data.messages) ? data.messages : [],
        createdAt: getMillis(data.createdAt),
        updatedAt: getMillis(data.updatedAt),
      } as Conversation;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, convPath);
  }

  // Bilingual sessions
  const bilPath = `users/${uid}/bilingualSessions`;
  let bilingualSessions: BilingualSession[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, bilPath), where("ownerId", "==", uid), limit(40))
    );
    bilingualSessions = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        title: String(data.title || "Bilingual chat"),
        langA: String(data.langA || "hi"),
        langB: String(data.langB || "ta"),
        translatePrompts: Boolean(data.translatePrompts),
        turns: Array.isArray(data.turns) ? data.turns : [],
        createdAt: getMillis(data.createdAt),
        updatedAt: getMillis(data.updatedAt),
      } as BilingualSession;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, bilPath);
  }

  // Apps
  const appPath = `users/${uid}/apps`;
  let apps: GeneratedApp[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, appPath), where("ownerId", "==", uid), limit(40))
    );
    apps = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        name: String(data.name || "Untitled App"),
        description: String(data.description || ""),
        kind: data.kind === "website" ? "website" : "app",
        language: typeof data.language === "string" ? data.language : "auto",
        html: String(data.html || ""),
        launchedSlug: typeof data.launchedSlug === "string" ? data.launchedSlug : undefined,
        launchedUrl: typeof data.launchedUrl === "string" ? data.launchedUrl : undefined,
        tags: Array.isArray(data.tags) ? data.tags : undefined,
        revisions: [],
        createdAt: getMillis(data.createdAt),
        updatedAt: getMillis(data.updatedAt),
      } as GeneratedApp;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, appPath);
  }

  // Voice clips
  const clipPath = `users/${uid}/voiceClips`;
  let voiceClips: VoiceClipEntry[] = [];
  try {
    const snap = await getDocs(
      query(collection(db, clipPath), where("ownerId", "==", uid), limit(40))
    );
    voiceClips = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: String(data.id || d.id),
        mode: data.mode === "stt" ? "stt" : "tts",
        text: String(data.text || ""),
        language: String(data.language || "auto"),
        voice: typeof data.voice === "string" ? data.voice : undefined,
        rate: typeof data.rate === "number" ? data.rate : undefined,
        pitch: typeof data.pitch === "number" ? data.pitch : undefined,
        createdAt: getMillis(data.createdAt),
      } as VoiceClipEntry;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, clipPath);
  }

  return { preferences, conversations, bilingualSessions, apps, voiceClips };
}

export type CloudConflictEntity =
  | "preferences"
  | "conversation"
  | "bilingual"
  | "app"
  | "voiceClip";

export interface CloudConflictItem {
  key: string;
  entity: CloudConflictEntity;
  id: string;
  title: string;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
  localSummary: string;
  remoteSummary: string;
  localData: unknown;
  remoteData: unknown;
}

export interface ConflictDetectionResult {
  conflicts: CloudConflictItem[];
  autoMerged: CloudWorkspaceSnapshot;
}

function approxKb(text: string): string {
  const bytes = text.length;
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function detectCloudConflicts(
  local: CloudWorkspaceSnapshot,
  remote: CloudWorkspaceSnapshot,
): ConflictDetectionResult {
  const conflicts: CloudConflictItem[] = [];

  // 1. Preferences
  let mergedPrefs: Partial<UserPreferences> | undefined = local.preferences;
  if (remote.preferences) {
    const lp = local.preferences || {};
    const rp = remote.preferences;
    const keys: Array<keyof UserPreferences> = [
      "language",
      "tone",
      "voice",
      "regionHint",
      "speechRate",
      "speechPitch",
    ];
    const differs = keys.some(
      (k) => rp[k] !== undefined && lp[k] !== undefined && String(lp[k]) !== String(rp[k]),
    );
    if (differs) {
      conflicts.push({
        key: "preferences:settings",
        entity: "preferences",
        id: "settings",
        title: "Workspace preferences",
        localUpdatedAt: Date.now(),
        remoteUpdatedAt: Date.now(),
        localSummary: `${lp.language || "auto"} · ${lp.tone || "warm"} · ${lp.voice || "Kore"}`,
        remoteSummary: `${rp.language || "auto"} · ${rp.tone || "warm"} · ${rp.voice || "Kore"}`,
        localData: lp,
        remoteData: rp,
      });
    } else {
      mergedPrefs = { ...lp, ...rp };
    }
  }

  // 2. Conversations
  const convMap = new Map<string, Conversation>();
  for (const c of local.conversations) convMap.set(c.id, c);
  for (const r of remote.conversations) {
    const l = convMap.get(r.id);
    if (!l) {
      convMap.set(r.id, r);
      continue;
    }
    const sigL = JSON.stringify({
      t: l.title,
      lang: l.language,
      m: l.messages.map((m) => [m.role, m.text]),
    });
    const sigR = JSON.stringify({
      t: r.title,
      lang: r.language,
      m: r.messages.map((m) => [m.role, m.text]),
    });
    if (sigL !== sigR) {
      conflicts.push({
        key: `conversation:${r.id}`,
        entity: "conversation",
        id: r.id,
        title: l.title || r.title || "Untitled prompt",
        localUpdatedAt: l.updatedAt || 0,
        remoteUpdatedAt: r.updatedAt || 0,
        localSummary: `${l.messages.length} msgs · ${l.language || "auto"}`,
        remoteSummary: `${r.messages.length} msgs · ${r.language || "auto"}`,
        localData: l,
        remoteData: r,
      });
    }
  }

  // 3. Bilingual sessions
  const bilMap = new Map<string, BilingualSession>();
  for (const s of local.bilingualSessions) bilMap.set(s.id, s);
  for (const r of remote.bilingualSessions) {
    const l = bilMap.get(r.id);
    if (!l) {
      bilMap.set(r.id, r);
      continue;
    }
    const sigL = JSON.stringify({
      t: l.title,
      a: l.langA,
      b: l.langB,
      turns: l.turns.map((t) => [t.originalText, t.laneA.assistantText, t.laneB.assistantText]),
    });
    const sigR = JSON.stringify({
      t: r.title,
      a: r.langA,
      b: r.langB,
      turns: r.turns.map((t) => [t.originalText, t.laneA.assistantText, t.laneB.assistantText]),
    });
    if (sigL !== sigR) {
      conflicts.push({
        key: `bilingual:${r.id}`,
        entity: "bilingual",
        id: r.id,
        title: l.title || r.title || "Bilingual chat",
        localUpdatedAt: l.updatedAt || 0,
        remoteUpdatedAt: r.updatedAt || 0,
        localSummary: `${l.turns.length} turns · ${l.langA} ⇄ ${l.langB}`,
        remoteSummary: `${r.turns.length} turns · ${r.langA} ⇄ ${r.langB}`,
        localData: l,
        remoteData: r,
      });
    }
  }

  // 4. Generated Apps & Websites
  const appMap = new Map<string, GeneratedApp>();
  for (const a of local.apps) appMap.set(a.id, a);
  for (const r of remote.apps) {
    const l = appMap.get(r.id);
    if (!l) {
      appMap.set(r.id, r);
      continue;
    }
    const sigL = `${l.name}|${l.description}|${l.html}`;
    const sigR = `${r.name}|${r.description}|${r.html}`;
    if (sigL !== sigR) {
      conflicts.push({
        key: `app:${r.id}`,
        entity: "app",
        id: r.id,
        title: l.name || r.name || "Untitled app",
        localUpdatedAt: l.updatedAt || 0,
        remoteUpdatedAt: r.updatedAt || 0,
        localSummary: `${l.kind === "website" ? "Website" : "App"} · ${approxKb(l.html || "")}`,
        remoteSummary: `${r.kind === "website" ? "Website" : "App"} · ${approxKb(r.html || "")}`,
        localData: l,
        remoteData: {
          ...r,
          language: l.language || r.language || "auto",
          revisions: l.revisions || r.revisions || [],
        },
      });
    }
  }

  // 5. Voice clips (auto-merge cleanly — additive only)
  const clipByKey = new Map<string, VoiceClipEntry>();
  for (const c of [...local.voiceClips, ...remote.voiceClips]) {
    if (!c.text?.trim()) continue;
    const k = `${c.mode}|${c.language}|${c.voice || ""}|${c.text.trim()}`;
    const prev = clipByKey.get(k);
    if (!prev || c.createdAt > prev.createdAt) {
      clipByKey.set(k, c);
    }
  }

  return {
    conflicts,
    autoMerged: {
      preferences: mergedPrefs,
      conversations: Array.from(convMap.values()).sort((a, b) => b.updatedAt - a.updatedAt),
      bilingualSessions: Array.from(bilMap.values()).sort((a, b) => b.updatedAt - a.updatedAt),
      apps: Array.from(appMap.values()).sort((a, b) => b.updatedAt - a.updatedAt),
      voiceClips: Array.from(clipByKey.values()).sort((a, b) => b.createdAt - a.createdAt),
    },
  };
}

