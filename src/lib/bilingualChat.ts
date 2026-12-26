import { INDIAN_LANGUAGES } from "../data/languages";
import type { BilingualSession, ChatMessage } from "../types";

const BILINGUAL_STORAGE_KEY = "samvaad:bilingual-sessions:v1";
const MAX_SESSIONS = 25;

export function loadBilingualSessions(): BilingualSession[] {
  try {
    const raw = window.localStorage.getItem(BILINGUAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BilingualSession =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as BilingualSession).id === "string" &&
        typeof (item as BilingualSession).langA === "string" &&
        typeof (item as BilingualSession).langB === "string" &&
        Array.isArray((item as BilingualSession).turns)
    );
  } catch {
    return [];
  }
}

export function saveBilingualSessions(sessions: BilingualSession[]) {
  try {
    window.localStorage.setItem(
      BILINGUAL_STORAGE_KEY,
      JSON.stringify(sessions.slice(0, MAX_SESSIONS))
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function buildLaneMessages(
  session: BilingualSession,
  lane: "A" | "B",
  upToTurnCount?: number
): ChatMessage[] {
  const turns =
    upToTurnCount !== undefined ? session.turns.slice(0, upToTurnCount) : session.turns;
  const messages: ChatMessage[] = [];

  for (const turn of turns) {
    const laneState = lane === "A" ? turn.laneA : turn.laneB;
    const userText =
      session.translatePrompts && laneState.userTranslated?.trim()
        ? laneState.userTranslated
        : turn.originalText;

    messages.push({
      id: `${turn.id}-${lane}-u`,
      role: "user",
      text: userText,
      createdAt: turn.createdAt,
      language: laneState.language,
    });

    if (laneState.assistantText.trim() && !laneState.error) {
      messages.push({
        id: `${turn.id}-${lane}-a`,
        role: "assistant",
        text: laneState.assistantText,
        createdAt: turn.createdAt + 1,
        language: laneState.language,
        sources: laneState.sources,
      });
    }
  }

  return messages;
}

export function formatBilingualMarkdown(session: BilingualSession): string {
  const labelA = INDIAN_LANGUAGES.find((l) => l.code === session.langA)?.nativeLabel || session.langA;
  const labelB = INDIAN_LANGUAGES.find((l) => l.code === session.langB)?.nativeLabel || session.langB;

  const lines: string[] = [
    `# ${session.title}`,
    "",
    `**Languages:** ${labelA}  ⇄  ${labelB}  `,
    `**Updated:** ${new Date(session.updatedAt).toLocaleString("en-IN")}`,
    "",
    "---",
    "",
  ];

  session.turns.forEach((turn, idx) => {
    lines.push(`## Turn ${idx + 1}`);
    lines.push("");
    lines.push(`**Prompt:** ${turn.originalText}`);
    lines.push("");

    lines.push(`### ${labelA}`);
    if (turn.laneA.userTranslated && turn.laneA.userTranslated !== turn.originalText) {
      lines.push(`> *${turn.laneA.userTranslated}*`);
      lines.push("");
    }
    lines.push(turn.laneA.assistantText || "_No response_");
    lines.push("");

    lines.push(`### ${labelB}`);
    if (turn.laneB.userTranslated && turn.laneB.userTranslated !== turn.originalText) {
      lines.push(`> *${turn.laneB.userTranslated}*`);
      lines.push("");
    }
    lines.push(turn.laneB.assistantText || "_No response_");
    lines.push("");
    lines.push("---");
    lines.push("");
  });

  return lines.join("\n");
}
