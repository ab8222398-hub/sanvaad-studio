import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  History,
  Languages,
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  ScrollText,
  Send,
  Square,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { INDIAN_LANGUAGES } from "../data/languages";
import { streamChat, synthesizeSpeech, translateMessageBatch } from "../lib/api";
import {
  buildLaneMessages,
  formatBilingualMarkdown,
} from "../lib/bilingualChat";
import {
  formatBilingualForWhatsApp,
  printBilingualTranscript,
} from "../lib/exportTranscriptPrint";
import { enqueueSyncItem } from "../lib/offlineQueue";
import type {
  BilingualSession,
  BilingualTurn,
  ChatMessage,
  Conversation,
  SourceCitation,
  UserPreferences,
} from "../types";

interface BilingualChatViewProps {
  sessions: BilingualSession[];
  initialPrompt?: string;
  initialSessionId?: string | null;
  isOnline?: boolean;
  preferences: UserPreferences;
  systemInstruction: string;
  onClose: () => void;
  onContinueSolo: (messages: ChatMessage[], language: string, title: string) => void;
  onSessionsChange: React.Dispatch<React.SetStateAction<BilingualSession[]>>;
  onExportMultiScript?: (conversation: Conversation) => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

const BILINGUAL_LANGS = INDIAN_LANGUAGES.filter((l) => l.code !== "auto");

const BILINGUAL_STARTERS = [
  {
    title: "Polite family invite",
    prompt:
      "Write a warm, respectful message for my family WhatsApp group inviting everyone to a Sunday Griha Pravesh lunch at 1 PM.",
  },
  {
    title: "SIP vs FD explained",
    prompt:
      "Explain the practical difference between a Fixed Deposit and a monthly Index Fund SIP for ₹10,000/month over 5 years.",
  },
  {
    title: "Customer apology note",
    prompt:
      "Draft a polite customer message explaining a 2-day delivery delay due to monsoon rains and offering priority shipping.",
  },
];

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function getLangMeta(code: string) {
  return BILINGUAL_LANGS.find((l) => l.code === code) || BILINGUAL_LANGS[0];
}

function hostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function BilingualChatView({
  sessions,
  initialPrompt = "",
  initialSessionId = null,
  isOnline = true,
  preferences,
  systemInstruction,
  onClose,
  onContinueSolo,
  onSessionsChange,
  onExportMultiScript,
  onNotify,
}: BilingualChatViewProps) {
  const defaultLangA = preferences.language !== "auto" ? preferences.language : "hi";
  const defaultLangB = defaultLangA === "ta" ? "hi" : defaultLangA === "en" ? "hi" : "ta";

  const setSessions = onSessionsChange;
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    if (initialSessionId && sessions.some((s) => s.id === initialSessionId)) {
      return initialSessionId;
    }
    return sessions[0]?.id || null;
  });
  const [langA, setLangA] = useState<string>(() => {
    const target = initialSessionId ? sessions.find((s) => s.id === initialSessionId) : sessions[0];
    return target?.langA || defaultLangA;
  });
  const [langB, setLangB] = useState<string>(() => {
    const target = initialSessionId ? sessions.find((s) => s.id === initialSessionId) : sessions[0];
    return target?.langB || defaultLangB;
  });
  const [translatePrompts, setTranslatePrompts] = useState<boolean>(() => {
    const target = initialSessionId ? sessions.find((s) => s.id === initialSessionId) : sessions[0];
    return target?.translatePrompts ?? true;
  });
  const [syncScroll, setSyncScroll] = useState(true);
  const [mobileLane, setMobileLane] = useState<"A" | "B">("A");
  const [historyOpen, setHistoryOpen] = useState(false);

  const [draft, setDraft] = useState(initialPrompt);
  const [busyA, setBusyA] = useState(false);
  const [busyB, setBusyB] = useState(false);
  const [translatingTurnIds, setTranslatingTurnIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [playingAudioKey, setPlayingAudioKey] = useState<string | null>(null);
  const [loadingAudioKey, setLoadingAudioKey] = useState<string | null>(null);

  const abortARef = useRef<AbortController | null>(null);
  const abortBRef = useRef<AbortController | null>(null);
  const translateAbortRef = useRef<Map<string, AbortController>>(new Map());
  const scrollARef = useRef<HTMLDivElement | null>(null);
  const scrollBRef = useRef<HTMLDivElement | null>(null);
  const syncingRef = useRef(false);
  const historyMenuRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;

  useEffect(() => {
    if (!initialSessionId) return;
    const found = sessionsRef.current.find((s) => s.id === initialSessionId);
    if (found) {
      setActiveSessionId(found.id);
      setLangA(found.langA);
      setLangB(found.langB);
      setTranslatePrompts(found.translatePrompts);
    }
  }, [initialSessionId]);

  useEffect(() => {
    if (!historyOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (historyMenuRef.current && !historyMenuRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, [historyOpen]);

  const stopAudio = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingAudioKey(null);
  }, []);

  const stopLane = useCallback((lane: "A" | "B") => {
    if (lane === "A") {
      abortARef.current?.abort();
      abortARef.current = null;
      setBusyA(false);
    } else {
      abortBRef.current?.abort();
      abortBRef.current = null;
      setBusyB(false);
    }
  }, []);

  const stopAll = useCallback(() => {
    stopLane("A");
    stopLane("B");
    translateAbortRef.current.forEach((ctrl) => ctrl.abort());
    translateAbortRef.current.clear();
    setTranslatingTurnIds({});
  }, [stopLane]);

  useEffect(() => {
    return () => {
      stopAll();
      stopAudio();
    };
  }, [stopAll, stopAudio]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) || null,
    [sessions, activeSessionId]
  );

  const metaA = getLangMeta(langA);
  const metaB = getLangMeta(langB);
  const isRunning = busyA || busyB;

  const scrollBothToBottom = useCallback(() => {
    const a = scrollARef.current;
    const b = scrollBRef.current;
    if (a) a.scrollTop = a.scrollHeight;
    if (b) b.scrollTop = b.scrollHeight;
  }, []);

  const handleLaneScroll = useCallback(
    (source: "A" | "B") => {
      if (!syncScroll || syncingRef.current) return;
      const fromEl = source === "A" ? scrollARef.current : scrollBRef.current;
      const toEl = source === "A" ? scrollBRef.current : scrollARef.current;
      if (!fromEl || !toEl) return;
      const fromMax = fromEl.scrollHeight - fromEl.clientHeight;
      const toMax = toEl.scrollHeight - toEl.clientHeight;
      if (fromMax <= 0 || toMax <= 0) return;
      syncingRef.current = true;
      const ratio = fromEl.scrollTop / fromMax;
      toEl.scrollTop = ratio * toMax;
      window.requestAnimationFrame(() => {
        syncingRef.current = false;
      });
    },
    [syncScroll]
  );

  const streamLaneTurn = useCallback(
    async (params: {
      sessionId: string;
      turnId: string;
      lane: "A" | "B";
      targetLang: string;
      history: ChatMessage[];
    }) => {
      const { sessionId, turnId, lane, targetLang, history } = params;
      stopLane(lane);

      const controller = new AbortController();
      if (lane === "A") {
        abortARef.current = controller;
        setBusyA(true);
      } else {
        abortBRef.current = controller;
        setBusyB(true);
      }

      let acc = "";
      let sources: SourceCitation[] = [];

      const updateLane = (patch: Partial<BilingualTurn["laneA"]>) => {
        setSessions((prev) =>
          prev.map((s) => {
            if (s.id !== sessionId) return s;
            return {
              ...s,
              updatedAt: Date.now(),
              turns: s.turns.map((t) => {
                if (t.id !== turnId) return t;
                return lane === "A"
                  ? { ...t, laneA: { ...t.laneA, ...patch } }
                  : { ...t, laneB: { ...t.laneB, ...patch } };
              }),
            };
          })
        );
      };

      updateLane({ assistantText: "", sources: undefined, error: false, language: targetLang });

      try {
        await streamChat({
          messages: history,
          language: targetLang,
          tone: preferences.tone,
          thinking: preferences.thinking,
          webSearch: preferences.webSearch,
          jsonOutput: false,
          regionHint: preferences.regionHint,
          customSystemInstruction: systemInstruction,
          signal: controller.signal,
          onDelta(chunk) {
            acc += chunk;
            updateLane({ assistantText: acc });
            const el = lane === "A" ? scrollARef.current : scrollBRef.current;
            if (el) {
              const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
              if (dist < 140) el.scrollTop = el.scrollHeight;
            }
          },
          onSources(nextSources) {
            sources = nextSources;
            updateLane({ sources });
          },
        });
      } catch (err) {
        if (!controller.signal.aborted) {
          const msg = err instanceof Error ? err.message : "Could not generate response.";
          updateLane({ assistantText: msg, error: true });
        }
      } finally {
        if (lane === "A") {
          setBusyA(false);
          if (abortARef.current === controller) abortARef.current = null;
        } else {
          setBusyB(false);
          if (abortBRef.current === controller) abortBRef.current = null;
        }
      }
    },
    [preferences.regionHint, preferences.thinking, preferences.tone, preferences.webSearch, stopLane, systemInstruction]
  );

  const handleSend = useCallback(
    async (overrideText?: string) => {
      const text = (overrideText !== undefined ? overrideText : draft).trim();
      if (!text || isRunning) return;

      if (overrideText === undefined) setDraft("");

      if (!isOnline || (typeof navigator !== "undefined" && !navigator.onLine)) {
        enqueueSyncItem({
          type: "bilingual_message",
          label: `Bilingual · ${langA.toUpperCase()} ↔ ${langB.toUpperCase()}`,
          detail: text.slice(0, 72) + (text.length > 72 ? "…" : ""),
          payload: {
            sessionId: activeSessionId || undefined,
            text,
            langA,
            langB,
            translatePrompts,
          },
        });
        onNotify("Offline — bilingual prompt queued for auto-sync when back online.");
        return;
      }

      const now = Date.now();
      const turnId = makeId();
      const newTurn: BilingualTurn = {
        id: turnId,
        originalText: text,
        createdAt: now,
        laneA: { language: langA, assistantText: "" },
        laneB: { language: langB, assistantText: "" },
      };

      let targetSession: BilingualSession;
      const existing = activeSessionId
        ? sessionsRef.current.find((s) => s.id === activeSessionId) || null
        : null;

      if (!existing) {
        targetSession = {
          id: makeId(),
          title: text.slice(0, 44) + (text.length > 44 ? "…" : ""),
          langA,
          langB,
          translatePrompts,
          turns: [newTurn],
          createdAt: now,
          updatedAt: now,
        };
        setSessions((prev) => [targetSession, ...prev]);
        setActiveSessionId(targetSession.id);
      } else {
        targetSession = {
          ...existing,
          langA,
          langB,
          translatePrompts,
          turns: [...existing.turns, newTurn],
          updatedAt: now,
        };
        setSessions((prev) =>
          prev.map((s) => (s.id === targetSession.id ? targetSession : s))
        );
      }

      window.setTimeout(scrollBothToBottom, 30);

      // Build independent multi-turn histories per language lane
      const historyA = buildLaneMessages(targetSession, "A");
      const historyB = buildLaneMessages(targetSession, "B");

      // Fire simultaneous translation + parallel streaming responses immediately
      if (translatePrompts) {
        const transController = new AbortController();
        translateAbortRef.current.set(turnId, transController);
        setTranslatingTurnIds((prev) => ({ ...prev, [turnId]: true }));

        translateMessageBatch({
          text,
          targetLanguages: [langA, langB],
          signal: transController.signal,
        })
          .then(({ translations }) => {
            setSessions((prev) =>
              prev.map((s) => {
                if (s.id !== targetSession.id) return s;
                return {
                  ...s,
                  turns: s.turns.map((t) => {
                    if (t.id !== turnId) return t;
                    return {
                      ...t,
                      laneA: {
                        ...t.laneA,
                        userTranslated: translations[langA] || t.laneA.userTranslated,
                      },
                      laneB: {
                        ...t.laneB,
                        userTranslated: translations[langB] || t.laneB.userTranslated,
                      },
                    };
                  }),
                };
              })
            );
          })
          .catch(() => {
            // Keep original prompt cleanly if translation request fails
          })
          .finally(() => {
            translateAbortRef.current.delete(turnId);
            setTranslatingTurnIds((prev) => {
              const next = { ...prev };
              delete next[turnId];
              return next;
            });
          });
      }

      void streamLaneTurn({
        sessionId: targetSession.id,
        turnId,
        lane: "A",
        targetLang: langA,
        history: historyA,
      });
      void streamLaneTurn({
        sessionId: targetSession.id,
        turnId,
        lane: "B",
        targetLang: langB,
        history: historyB,
      });
    },
    [
      activeSessionId,
      draft,
      isOnline,
      isRunning,
      langA,
      langB,
      onNotify,
      scrollBothToBottom,
      setSessions,
      streamLaneTurn,
      translatePrompts,
    ]
  );

  const handleRegenerateLane = useCallback(
    (lane: "A" | "B") => {
      if (!activeSession || activeSession.turns.length === 0) return;
      if ((lane === "A" && busyA) || (lane === "B" && busyB)) return;
      const lastTurnIndex = activeSession.turns.length - 1;
      const lastTurn = activeSession.turns[lastTurnIndex];
      const priorHistory = buildLaneMessages(activeSession, lane, lastTurnIndex);
      const laneState = lane === "A" ? lastTurn.laneA : lastTurn.laneB;
      const targetLang = lane === "A" ? langA : langB;
      const userText =
        translatePrompts && laneState.userTranslated?.trim()
          ? laneState.userTranslated
          : lastTurn.originalText;

      const history: ChatMessage[] = [
        ...priorHistory,
        {
          id: `${lastTurn.id}-${lane}-u`,
          role: "user",
          text: userText,
          createdAt: lastTurn.createdAt,
          language: targetLang,
        },
      ];

      void streamLaneTurn({
        sessionId: activeSession.id,
        turnId: lastTurn.id,
        lane,
        targetLang,
        history,
      });
    },
    [activeSession, busyA, busyB, langA, langB, streamLaneTurn, translatePrompts]
  );

  const handleSwapLanguages = () => {
    if (isRunning) return;
    const nextA = langB;
    const nextB = langA;
    setLangA(nextA);
    setLangB(nextB);

    if (activeSession) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id !== activeSession.id
            ? s
            : {
                ...s,
                langA: nextA,
                langB: nextB,
                turns: s.turns.map((t) => ({
                  ...t,
                  laneA: t.laneB,
                  laneB: t.laneA,
                })),
              }
        )
      );
    }
  };

  const handleChangeLang = (lane: "A" | "B", code: string) => {
    if (lane === "A") setLangA(code);
    else setLangB(code);
    if (activeSession) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id !== activeSession.id
            ? s
            : lane === "A"
            ? { ...s, langA: code }
            : { ...s, langB: code }
        )
      );
    }
  };

  const handleToggleTranslatePrompts = () => {
    const next = !translatePrompts;
    setTranslatePrompts(next);
    if (activeSession) {
      setSessions((prev) =>
        prev.map((s) => (s.id === activeSession.id ? { ...s, translatePrompts: next } : s))
      );
    }
  };

  const handleNewSession = () => {
    stopAll();
    stopAudio();
    setActiveSessionId(null);
    setDraft("");
    setHistoryOpen(false);
  };

  const handleSelectSession = (session: BilingualSession) => {
    stopAll();
    stopAudio();
    setActiveSessionId(session.id);
    setLangA(session.langA);
    setLangB(session.langB);
    setTranslatePrompts(session.translatePrompts);
    setHistoryOpen(false);
    window.setTimeout(scrollBothToBottom, 40);
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      stopAll();
      stopAudio();
      setActiveSessionId(null);
    }
  };

  const handleExportMd = () => {
    if (!activeSession || activeSession.turns.length === 0) return;
    const md = formatBilingualMarkdown(activeSession);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${activeSession.title
      .toLowerCase()
      .replace(/[^a-z0-9\u0900-\u0d7f]+/g, "-")
      .slice(0, 40) || "samvaad-bilingual"}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify("Exported bilingual transcript as Markdown");
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1600);
      onNotify("Copied response");
    } catch {
      onNotify("Clipboard unavailable", "error");
    }
  };

  const handleToggleAudio = async (key: string, text: string, language: string) => {
    if (playingAudioKey === key) {
      stopAudio();
      return;
    }
    stopAudio();

    const cacheKey = `${key}|${language}|${preferences.voice}`;
    const cachedUrl = audioCacheRef.current.get(cacheKey);

    const playUrl = (url: string) => {
      const audio = new Audio(url);
      audioRef.current = audio;
      setPlayingAudioKey(key);
      audio.onended = () => {
        setPlayingAudioKey(null);
        audioRef.current = null;
      };
      audio.onerror = () => {
        setPlayingAudioKey(null);
        audioRef.current = null;
        onNotify("Audio playback failed.", "error");
      };
      audio.play().catch(() => {
        setPlayingAudioKey(null);
        onNotify("Browser blocked audio playback.", "error");
      });
    };

    if (cachedUrl) {
      playUrl(cachedUrl);
      return;
    }

    setLoadingAudioKey(key);
    try {
      const { audioBase64, mimeType } = await synthesizeSpeech(text, language, preferences.voice);
      const url = `data:${mimeType};base64,${audioBase64}`;
      audioCacheRef.current.set(cacheKey, url);
      playUrl(url);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not generate speech.", "error");
    } finally {
      setLoadingAudioKey(null);
    }
  };

  const renderLane = (lane: "A" | "B") => {
    const langCode = lane === "A" ? langA : langB;
    const meta = lane === "A" ? metaA : metaB;
    const busy = lane === "A" ? busyA : busyB;
    const refObj = lane === "A" ? scrollARef : scrollBRef;
    const turns = activeSession?.turns || [];

    return (
      <div
        className={`flex-1 min-h-0 flex flex-col overflow-hidden rounded-[20px] border border-slate-900/[0.06] dark:border-white/[0.08] bg-white/80 dark:bg-[#0f1727]/80 ${
          mobileLane === lane ? "flex" : "hidden md:flex"
        }`}
        dir={meta.rtl ? "rtl" : "ltr"}
      >
        {/* Sticky lane header */}
        <div
          className="px-3.5 py-2.5 border-b border-slate-900/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-2 bg-sky-50/55 dark:bg-white/[0.02] shrink-0"
          dir="ltr"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                busy
                  ? "bg-sky-500 animate-pulse"
                  : lane === "A"
                  ? "bg-sky-400"
                  : "bg-indigo-400"
              }`}
            />
            <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {meta.nativeLabel}
            </span>
            <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
              {meta.scriptHint}
            </span>
            {busy && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-sky-600 dark:text-sky-400">
                <Loader2 className="w-3 h-3 animate-spin" />
                <span>Streaming</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {busy && (
              <button
                type="button"
                onClick={() => stopLane(lane)}
                className="h-6.5 px-2 rounded-full bento-control text-[10px] font-medium inline-flex items-center gap-1"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>Stop</span>
              </button>
            )}
            {activeSession && turns.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const laneMessages = buildLaneMessages(activeSession, lane);
                  onContinueSolo(laneMessages, langCode, activeSession.title);
                }}
                className="h-6.5 px-2.5 rounded-full bento-control text-[10px] font-medium inline-flex items-center gap-1"
                title={`Continue this ${meta.label} chat in the main Playground`}
              >
                <span>Solo</span>
                <ArrowRight className="w-2.5 h-2.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable lane messages */}
        <div
          ref={refObj}
          onScroll={() => handleLaneScroll(lane)}
          className="flex-1 min-h-0 overflow-y-auto px-3.5 sm:px-4 py-4 space-y-4"
        >
          {turns.length === 0 ? (
            <div className="h-full min-h-[180px] flex flex-col items-center justify-center text-center px-4 gap-2" dir="ltr">
              <div className="text-lg font-semibold text-slate-300 dark:text-slate-600">
                {meta.greeting}
              </div>
              <p className="text-xs text-slate-400 max-w-[240px]">
                Responses in {meta.nativeLabel} will stream here simultaneously.
              </p>
            </div>
          ) : (
            turns.map((turn, idx) => {
              const laneState = lane === "A" ? turn.laneA : turn.laneB;
              const isLatest = idx === turns.length - 1;
              const isTranslating = Boolean(translatingTurnIds[turn.id]);
              const translated =
                translatePrompts && laneState.userTranslated?.trim()
                  ? laneState.userTranslated
                  : null;
              const showOriginalHint =
                Boolean(translated) &&
                translated!.trim().toLowerCase() !== turn.originalText.trim().toLowerCase();
              const audioKey = `${turn.id}-${lane}`;
              const copyKey = `${turn.id}-${lane}-copy`;

              return (
                <div key={turn.id} className="space-y-2.5">
                  {/* User turn bubble */}
                  <div className="rounded-2xl bg-sky-100/70 dark:bg-sky-500/15 border border-sky-200/70 dark:border-sky-400/20 px-3.5 py-2.5 space-y-1">
                    <div className="text-[13px] font-medium text-slate-900 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                      {translated || turn.originalText}
                    </div>
                    {isTranslating && !translated && (
                      <div className="flex items-center gap-1.5 text-[10px] text-sky-600 dark:text-sky-300" dir="ltr">
                        <Loader2 className="w-2.5 h-2.5 animate-spin" />
                        <span>Translating into {meta.label}...</span>
                      </div>
                    )}
                    {showOriginalHint && (
                      <div
                        className="text-[10px] text-slate-500 dark:text-slate-400 pt-0.5 border-t border-sky-200/60 dark:border-sky-400/15 truncate"
                        dir="ltr"
                        title={turn.originalText}
                      >
                        Original: {turn.originalText}
                      </div>
                    )}
                  </div>

                  {/* Assistant turn card */}
                  <div className="rounded-2xl border border-slate-200/70 dark:border-white/[0.08] bg-white dark:bg-[#131d2e] px-3.5 py-3 space-y-2.5">
                    {laneState.assistantText ? (
                      <div
                        className={`samvaad-prose text-[13.5px] leading-relaxed ${
                          laneState.error
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-slate-800 dark:text-slate-100"
                        }`}
                      >
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {laneState.assistantText}
                        </ReactMarkdown>
                        {isLatest && busy && (
                          <span className="samvaad-cursor" aria-hidden="true" />
                        )}
                      </div>
                    ) : isLatest && busy ? (
                      <div className="flex items-center gap-2 text-xs text-slate-400 py-1" dir="ltr">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
                        <span>Generating in {meta.nativeLabel}...</span>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 italic py-1" dir="ltr">
                        Stopped before completion.
                      </div>
                    )}

                    {/* Sources if available */}
                    {laneState.sources && laneState.sources.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1" dir="ltr">
                        {laneState.sources.slice(0, 4).map((src) => (
                          <a
                            key={src.url}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/[0.06] text-[10px] text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 max-w-[180px]"
                          >
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            <span className="truncate">{src.title || hostnameLabel(src.url)}</span>
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Actions */}
                    {laneState.assistantText && !(isLatest && busy) && (
                      <div
                        className="flex items-center gap-1 pt-1 border-t border-slate-100 dark:border-white/[0.06]"
                        dir="ltr"
                      >
                        <button
                          type="button"
                          onClick={() => void handleCopy(copyKey, laneState.assistantText)}
                          className="h-6.5 px-2 rounded-lg text-[10px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1"
                        >
                          {copiedKey === copyKey ? (
                            <Check className="w-3 h-3 text-emerald-500" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedKey === copyKey ? "Copied" : "Copy"}</span>
                        </button>

                        {!laneState.error && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleToggleAudio(audioKey, laneState.assistantText, laneState.language)
                            }
                            disabled={loadingAudioKey === audioKey}
                            className="h-6.5 px-2 rounded-lg text-[10px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            {loadingAudioKey === audioKey ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : playingAudioKey === audioKey ? (
                              <Square className="w-2.5 h-2.5 fill-current text-sky-500" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                            <span>{playingAudioKey === audioKey ? "Stop" : "Listen"}</span>
                          </button>
                        )}

                        {isLatest && (
                          <button
                            type="button"
                            onClick={() => handleRegenerateLane(lane)}
                            className="h-6.5 px-2 rounded-lg text-[10px] font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Retry</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Top bilingual toolbar */}
      <div className="px-3 sm:px-4 py-2.5 border-b border-slate-900/[0.06] dark:border-white/[0.08] bg-white/75 dark:bg-[#111927]/75 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <select
            value={langA}
            onChange={(e) => handleChangeLang("A", e.target.value)}
            disabled={isRunning}
            aria-label="First Indian language"
            className="h-8 px-2.5 rounded-full bento-control text-xs font-medium disabled:opacity-60"
          >
            {BILINGUAL_LANGS.map((l) => (
              <option key={l.code} value={l.code} className="bg-white dark:bg-[#141e2f]">
                {l.nativeLabel}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleSwapLanguages}
            disabled={isRunning}
            className="w-8 h-8 rounded-full bento-control flex items-center justify-center shrink-0 disabled:opacity-50"
            title="Swap languages and lanes"
            aria-label="Swap languages"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
          </button>

          <select
            value={langB}
            onChange={(e) => handleChangeLang("B", e.target.value)}
            disabled={isRunning}
            aria-label="Second Indian language"
            className="h-8 px-2.5 rounded-full bento-control text-xs font-medium disabled:opacity-60"
          >
            {BILINGUAL_LANGS.map((l) => (
              <option key={l.code} value={l.code} className="bg-white dark:bg-[#141e2f]">
                {l.nativeLabel}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleToggleTranslatePrompts}
            className={`h-8 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition-all ${
              translatePrompts ? "bento-cta-sky shadow-xs" : "bento-control"
            }`}
            title="Automatically translate each prompt into both selected languages"
          >
            <Languages className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Translate prompt</span>
          </button>

          <button
            type="button"
            onClick={() => setSyncScroll((v) => !v)}
            className={`h-8 px-2.5 hidden md:inline-flex rounded-full text-[11px] font-medium items-center gap-1.5 transition-all ${
              syncScroll ? "bg-sky-500/12 text-sky-700 dark:text-sky-300 border border-sky-400/30" : "bento-control"
            }`}
            title="Synchronize scrolling between both language panes"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Sync scroll</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {sessions.length > 0 && (
            <div className="relative" ref={historyMenuRef}>
              <button
                type="button"
                onClick={() => setHistoryOpen((v) => !v)}
                className="h-8 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1"
                title="Saved bilingual sessions"
              >
                <History className="w-3.5 h-3.5" />
                <span className="hidden sm:inline tabular-nums">{sessions.length}</span>
              </button>
              {historyOpen && (
                <div className="absolute right-0 mt-1.5 w-64 rounded-2xl bento-card-pure shadow-xl border border-slate-200/80 dark:border-white/[0.1] p-1.5 z-40 max-h-72 overflow-y-auto">
                  <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Bilingual sessions
                  </div>
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className={`flex items-center gap-1 rounded-xl px-2 py-1.5 ${
                        s.id === activeSessionId
                          ? "bg-sky-50 dark:bg-sky-500/15"
                          : "hover:bg-slate-100/80 dark:hover:bg-white/[0.04]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSelectSession(s)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {s.title}
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          {getLangMeta(s.langA).nativeLabel} ⇄ {getLangMeta(s.langB).nativeLabel} ·{" "}
                          {s.turns.length} turn{s.turns.length === 1 ? "" : "s"}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(s.id)}
                        className="w-6 h-6 flex items-center justify-center rounded-md text-slate-400 hover:text-rose-500 shrink-0"
                        aria-label="Delete bilingual session"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={handleNewSession}
            className="h-8 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1"
            title="Start a new bilingual conversation"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New</span>
          </button>

          {activeSession && activeSession.turns.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportMd}
                className="w-8 h-8 rounded-full bento-control flex items-center justify-center"
                title="Export bilingual transcript as Markdown"
                aria-label="Export bilingual Markdown"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(formatBilingualForWhatsApp(activeSession));
                    onNotify("Copied bilingual chat formatted for WhatsApp");
                  } catch {
                    onNotify("Clipboard unavailable", "error");
                  }
                }}
                className="w-8 h-8 rounded-full bento-control flex items-center justify-center hover:text-emerald-600 dark:hover:text-emerald-400"
                title="Copy bilingual comparison formatted for WhatsApp"
                aria-label="Copy bilingual chat for WhatsApp"
              >
                <MessageCircle className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const ok = printBilingualTranscript(activeSession);
                  if (!ok) onNotify("Could not open print preview.", "error");
                }}
                className="w-8 h-8 rounded-full bento-control flex items-center justify-center"
                title="Print / Save side-by-side PDF"
                aria-label="Print or save bilingual PDF"
              >
                <Printer className="w-3.5 h-3.5" />
              </button>
              {onExportMultiScript && (
                <button
                  type="button"
                  onClick={() => {
                    const messages: ChatMessage[] = [];
                    for (const turn of activeSession.turns) {
                      messages.push({
                        id: `${turn.id}-u`,
                        role: "user",
                        text: turn.originalText,
                        createdAt: turn.createdAt,
                        language: activeSession.langA,
                      });
                      const combinedReply = [
                        turn.laneA.assistantText
                          ? `[${metaA.nativeLabel}]\n${turn.laneA.assistantText}`
                          : "",
                        turn.laneB.assistantText
                          ? `[${metaB.nativeLabel}]\n${turn.laneB.assistantText}`
                          : "",
                      ]
                        .filter(Boolean)
                        .join("\n\n---\n\n");
                      if (combinedReply) {
                        messages.push({
                          id: `${turn.id}-a`,
                          role: "assistant",
                          text: combinedReply,
                          createdAt: turn.createdAt + 1,
                          language: activeSession.langA,
                        });
                      }
                    }
                    onExportMultiScript({
                      id: activeSession.id,
                      title: activeSession.title,
                      messages,
                      createdAt: activeSession.createdAt,
                      updatedAt: activeSession.updatedAt,
                      language: activeSession.langA,
                    });
                  }}
                  className="w-8 h-8 rounded-full bento-control flex items-center justify-center"
                  title="Export consolidated multi-script doc (Devanagari, Tamil, Telugu, Bengali)"
                  aria-label="Export multi-script transcript"
                >
                  <ScrollText className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => {
              stopAll();
              stopAudio();
              onClose();
            }}
            className="w-8 h-8 rounded-full bento-control flex items-center justify-center"
            title="Exit bilingual mode"
            aria-label="Exit bilingual chat mode"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Mobile lane switcher */}
      <div className="md:hidden px-3 pt-2.5 shrink-0">
        <div className="grid grid-cols-2 p-1 rounded-full bg-sky-100/75 dark:bg-[#0d1524]">
          <button
            type="button"
            onClick={() => setMobileLane("A")}
            className={`h-8 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              mobileLane === "A"
                ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <span>{metaA.nativeLabel}</span>
            {busyA && <Loader2 className="w-3 h-3 animate-spin text-sky-500" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileLane("B")}
            className={`h-8 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all ${
              mobileLane === "B"
                ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-white shadow-xs"
                : "text-slate-500 dark:text-slate-400"
            }`}
          >
            <span>{metaB.nativeLabel}</span>
            {busyB && <Loader2 className="w-3 h-3 animate-spin text-sky-500" />}
          </button>
        </div>
      </div>

      {/* Empty starter strip when no turns */}
      {(!activeSession || activeSession.turns.length === 0) && (
        <div className="px-3 sm:px-4 pt-3 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {BILINGUAL_STARTERS.map((starter) => (
              <button
                key={starter.title}
                type="button"
                onClick={() => void handleSend(starter.prompt)}
                className="text-left px-3.5 py-2.5 rounded-2xl bento-card-pure hover:border-sky-300 dark:hover:border-sky-500/40 transition-colors"
              >
                <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100">
                  {starter.title}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                  {starter.prompt}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Side-by-side dual chat panes */}
      <div className="flex-1 min-h-0 p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 overflow-hidden">
        {renderLane("A")}
        {renderLane("B")}
      </div>

      {/* Shared bottom composer */}
      <div className="shrink-0 px-3 sm:px-5 pb-3.5 pt-2.5 border-t border-slate-900/[0.06] dark:border-white/[0.08] bg-white/75 dark:bg-[#111927]/75">
        <div className="w-full max-w-4xl mx-auto">
          <div className="flex items-end gap-2 rounded-[20px] border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#0d1524] p-2 shadow-xs focus-within:ring-2 focus-within:ring-sky-500/30">
            <textarea
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              placeholder={`Message both ${metaA.nativeLabel} & ${metaB.nativeLabel} simultaneously...`}
              className="flex-1 min-h-[38px] max-h-32 px-2.5 py-2 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none resize-none"
            />
            {isRunning ? (
              <button
                type="button"
                onClick={stopAll}
                className="h-9 px-3.5 rounded-full bento-cta-dark text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!draft.trim()}
                onClick={() => void handleSend()}
                className="h-9 px-4 rounded-full bento-cta-sky text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Send both</span>
              </button>
            )}
          </div>
          <p className="mt-1.5 text-center text-[10px] text-slate-400 dark:text-slate-500">
            {translatePrompts
              ? `Auto-translating prompts & streaming replies in ${metaA.nativeLabel} and ${metaB.nativeLabel}`
              : `Sending original prompt & streaming replies in ${metaA.nativeLabel} and ${metaB.nativeLabel}`}
          </p>
        </div>
      </div>
    </div>
  );
}
