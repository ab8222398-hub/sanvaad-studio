import { GoogleGenAI } from "@google/genai";

// Shared client for standard text, multimodal, search grounding, and streaming calls.
export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated v1beta client for audio transcription and text-to-speech models.
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

export function extractApiError(err: unknown): { status: number; message: string } {
  const anyErr = err as { status?: number; statusCode?: number; message?: string; error?: { message?: string; code?: number } };
  const status = anyErr?.status || anyErr?.statusCode || anyErr?.error?.code || 500;
  const rawMessage = anyErr?.error?.message || anyErr?.message || "Something went wrong while contacting the assistant.";

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 503,
      message: "The API key is not configured yet. Please check Settings > Secrets to set it up.",
    };
  }

  if (status === 400 || status === 403) {
    if (/API_KEY_INVALID|PERMISSION_DENIED|api key/i.test(rawMessage)) {
      return {
        status,
        message: "The configured API key was rejected or lacks permission. Please verify it in Settings > Secrets.",
      };
    }
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|quota/i.test(rawMessage)) {
    return {
      status: 429,
      message: "Rate limit reached. Please wait a moment and try again, or switch to a billing-enabled key in Settings > Secrets.",
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}
