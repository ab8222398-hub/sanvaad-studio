export interface VoiceClipEntry {
  id: string;
  mode: "tts" | "stt";
  text: string;
  language: string;
  voice?: string;
  rate?: number;
  pitch?: number;
  createdAt: number;
}

const VOICE_HISTORY_KEY = "samvaad_voice_history_v1";
const MAX_CLIPS = 30;

export function loadVoiceHistory(): VoiceClipEntry[] {
  try {
    const raw = localStorage.getItem(VOICE_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveVoiceClip(
  entry: Omit<VoiceClipEntry, "id" | "createdAt">,
): VoiceClipEntry[] {
  const cleanText = entry.text.trim();
  if (!cleanText) return loadVoiceHistory();

  const existing = loadVoiceHistory();
  // Deduplicate exact latest match so repeated clicks don't spam the list
  const deduped = existing.filter(
    (item) =>
      !(
        item.mode === entry.mode &&
        item.text === cleanText &&
        item.language === entry.language &&
        item.voice === entry.voice
      ),
  );

  const nextItem: VoiceClipEntry = {
    ...entry,
    text: cleanText.slice(0, 1200),
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: Date.now(),
  };

  const next = [nextItem, ...deduped].slice(0, MAX_CLIPS);
  try {
    localStorage.setItem(VOICE_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function deleteVoiceClip(id: string): VoiceClipEntry[] {
  const next = loadVoiceHistory().filter((item) => item.id !== id);
  try {
    localStorage.setItem(VOICE_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

export function clearVoiceHistory(): void {
  try {
    localStorage.removeItem(VOICE_HISTORY_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function mergeVoiceHistory(incoming: VoiceClipEntry[]): VoiceClipEntry[] {
  const existing = loadVoiceHistory();
  const byKey = new Map<string, VoiceClipEntry>();

  for (const item of [...existing, ...incoming]) {
    if (!item || typeof item.text !== "string" || !item.text.trim()) continue;
    const key = `${item.mode}|${item.language}|${item.voice || ""}|${item.text.trim()}`;
    const prev = byKey.get(key);
    if (!prev || item.createdAt > prev.createdAt) {
      byKey.set(key, item);
    }
  }

  const next = Array.from(byKey.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_CLIPS);

  try {
    localStorage.setItem(VOICE_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore quota errors
  }
  return next;
}

