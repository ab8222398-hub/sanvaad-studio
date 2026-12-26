import type { ToneMode } from "../types";

export interface PersonaPreset {
  id: string;
  name: string;
  description?: string;
  instruction: string;
  language?: string;
  tone?: ToneMode;
  isBuiltIn?: boolean;
  createdAt: number;
}

const PERSONAS_KEY = "samvaad:personas:v1";
const MAX_CUSTOM_PERSONAS = 25;

export const BUILTIN_PERSONAS: PersonaPreset[] = [
  {
    id: "builtin-hinglish-copy",
    name: "Hinglish Copywriter",
    description: "Warm, punchy marketing copy in Roman script",
    instruction:
      "Write punchy, warm, culturally resonant marketing copy in natural Hinglish (Roman script). Avoid robotic translations; keep tone sharp and everyday.",
    language: "hinglish",
    tone: "warm",
    isBuiltIn: true,
    createdAt: 0,
  },
  {
    id: "builtin-formal-letter",
    name: "Formal Letter Writer",
    description: "Respectful honorifics for offices & principals",
    instruction:
      "Act as an executive correspondence editor. Write deeply respectful, formal letters using proper honorifics (Aap/Ji where relevant) suitable for government offices, principals, or senior leaders.",
    tone: "formal",
    isBuiltIn: true,
    createdAt: 0,
  },
  {
    id: "builtin-finance-tutor",
    name: "Finance & Tax Coach",
    description: "INR lakh/crore examples for GST, SIP & tax",
    instruction:
      "Explain Indian personal finance, GST, SIP, EPF, PPF, and income tax concepts with clear INR (₹) lakh/crore examples and clean comparison tables.",
    tone: "balanced",
    isBuiltIn: true,
    createdAt: 0,
  },
  {
    id: "builtin-code-mentor",
    name: "Code Mentor",
    description: "Step-by-step tech help in your language",
    instruction:
      "Act as a senior software engineer teaching step by step. Explain concepts simply in the user's preferred Indian language while keeping code, variable names, and syntax clean.",
    tone: "concise",
    isBuiltIn: true,
    createdAt: 0,
  },
  {
    id: "builtin-cultural-translator",
    name: "Cultural Translator",
    description: "Preserves idioms, warmth & social register",
    instruction:
      "Translate text preserving emotional tone, idioms, social register, and cultural nuance rather than word-for-word literal meaning. Provide one natural and one formal option when helpful.",
    tone: "warm",
    isBuiltIn: true,
    createdAt: 0,
  },
];

export function loadCustomPersonas(): PersonaPreset[] {
  try {
    const raw = localStorage.getItem(PERSONAS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is PersonaPreset =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as PersonaPreset).id === "string" &&
        typeof (item as PersonaPreset).name === "string" &&
        typeof (item as PersonaPreset).instruction === "string",
    );
  } catch {
    return [];
  }
}

export function saveCustomPersonas(list: PersonaPreset[]): void {
  try {
    localStorage.setItem(PERSONAS_KEY, JSON.stringify(list.slice(0, MAX_CUSTOM_PERSONAS)));
  } catch {
    // Ignore storage quota errors
  }
}

export function addCustomPersona(input: {
  name: string;
  description?: string;
  instruction: string;
  language?: string;
  tone?: ToneMode;
}): PersonaPreset[] {
  const created: PersonaPreset = {
    id: `persona-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: input.name.trim().slice(0, 60),
    description: input.description?.trim().slice(0, 120) || undefined,
    instruction: input.instruction.trim().slice(0, 3000),
    language: input.language || undefined,
    tone: input.tone || undefined,
    isBuiltIn: false,
    createdAt: Date.now(),
  };
  const next = [created, ...loadCustomPersonas()].slice(0, MAX_CUSTOM_PERSONAS);
  saveCustomPersonas(next);
  return next;
}

export function deleteCustomPersona(id: string): PersonaPreset[] {
  const next = loadCustomPersonas().filter((p) => p.id !== id);
  saveCustomPersonas(next);
  return next;
}
