export type ToneMode = "balanced" | "warm" | "formal" | "concise";
export type ThinkingMode = "low" | "medium" | "high";
export type ThemeMode = "light" | "dark";

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  data: string; // base64 without data URL prefix
  size: number;
  previewUrl?: string; // transient object/data URL for rendering images
}

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  attachments?: Attachment[];
  sources?: SourceCitation[];
  error?: boolean;
  language?: string;
  pinned?: boolean;
}

export type StudioView =
  | "overview"
  | "playground"
  | "build"
  | "website"
  | "library"
  | "voice"
  | "usage";

export interface AppRevision {
  id: string;
  prompt: string;
  summary: string;
  createdAt: number;
}

export interface GeneratedApp {
  id: string;
  kind?: "app" | "website";
  stylePreset?: string;
  tags?: string[];
  name: string;
  description: string;
  html: string;
  createdAt: number;
  updatedAt: number;
  language: string;
  launchedSlug?: string;
  launchedUrl?: string;
  pinned?: boolean;
  revisions: AppRevision[];
}

export interface Conversation {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  language: string;
  systemInstruction?: string;
  pinned?: boolean;
}

export interface BilingualLaneState {
  language: string;
  userTranslated?: string;
  assistantText: string;
  sources?: SourceCitation[];
  error?: boolean;
}

export interface BilingualTurn {
  id: string;
  originalText: string;
  createdAt: number;
  laneA: BilingualLaneState;
  laneB: BilingualLaneState;
}

export interface BilingualSession {
  id: string;
  title: string;
  langA: string;
  langB: string;
  translatePrompts: boolean;
  turns: BilingualTurn[];
  createdAt: number;
  updatedAt: number;
  pinned?: boolean;
}

export interface UserPreferences {
  language: string;
  tone: ToneMode;
  thinking: ThinkingMode;
  webSearch: boolean;
  jsonOutput: boolean;
  voice: string;
  speechRate?: number;
  speechPitch?: number;
  regionHint: string;
  theme: ThemeMode;
  defaultSystemInstruction: string;
}

export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  scriptHint: string;
  greeting: string;
  placeholder: string;
  rtl?: boolean;
}

export type WorkspaceSourceType = "gmail" | "calendar" | "drive";

export interface WorkspaceContextItem {
  id: string;
  source: WorkspaceSourceType;
  title: string;
  subtitle: string;
  content: string;
}

export type PendingWorkspaceAction =
  | {
      kind: "send_email";
      to: string;
      subject: string;
      body: string;
    }
  | {
      kind: "create_event";
      summary: string;
      startIso: string;
      endIso: string;
      location?: string;
      description?: string;
    }
  | {
      kind: "delete_event";
      eventId: string;
      summary: string;
      start: string;
    };

