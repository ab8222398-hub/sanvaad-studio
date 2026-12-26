import type { Conversation, GeneratedApp, UserPreferences } from "../types";

const CONVERSATIONS_KEY = "samvaad_conversations_v1";
const PREFS_KEY = "samvaad_preferences_v1";
const APPS_KEY = "samvaad_built_apps_v1";

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: "auto",
  tone: "balanced",
  thinking: "medium",
  webSearch: false,
  jsonOutput: false,
  voice: "Kore",
  speechRate: 1,
  speechPitch: 0,
  regionHint: "",
  theme: "light",
  defaultSystemInstruction: "",
};

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota failures
  }
}

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Conversation[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): void {
  try {
    // Strip heavy base64 attachment payloads from persistence so localStorage stays fast and spacious.
    const slim = conversations.slice(0, 60).map((conv) => ({
      ...conv,
      messages: conv.messages.map((msg) => ({
        ...msg,
        attachments: msg.attachments?.map((att) => ({
          id: att.id,
          name: att.name,
          mimeType: att.mimeType,
          size: att.size,
          data: "",
        })),
      })),
    }));
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(slim));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function formatConversationMarkdown(conv: Conversation): string {
  const lines: string[] = [
    `# ${conv.title}`,
    `Exported from Samvaad on ${new Date().toLocaleDateString("en-IN")}`,
    "",
  ];
  for (const msg of conv.messages) {
    lines.push(msg.role === "user" ? "### You" : "### Samvaad");
    if (msg.attachments?.length) {
      lines.push(`*Attachments: ${msg.attachments.map((a) => a.name).join(", ")}*`);
    }
    lines.push(msg.text);
    if (msg.sources?.length) {
      lines.push("");
      lines.push("**Sources:**");
      for (const s of msg.sources) {
        lines.push(`- [${s.title || s.url}](${s.url})`);
      }
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function loadBuiltApps(): GeneratedApp[] {
  try {
    const raw = localStorage.getItem(APPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as GeneratedApp[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveBuiltApps(apps: GeneratedApp[]): void {
  try {
    localStorage.setItem(APPS_KEY, JSON.stringify(apps.slice(0, 30)));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

