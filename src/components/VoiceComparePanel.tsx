import { useEffect, useRef, useState } from "react";
import {
  Bookmark,
  BookmarkCheck,
  Check,
  Copy,
  Download,
  Languages,
  Loader2,
  Play,
  Square,
  Volume2,
} from "lucide-react";
import { INDIAN_LANGUAGES } from "../data/languages";
import { synthesizeSpeech, translateMessageBatch } from "../lib/api";
import {
  clampPitch,
  clampRate,
  decodeAudioFromBase64,
  formatPitchLabel,
  renderTunedWavBlob,
} from "../lib/audioTune";

interface CompareClipSaveInput {
  mode: "tts";
  text: string;
  language: string;
  voice: string;
  rate: number;
  pitch: number;
}

interface VoiceComparePanelProps {
  voice: string;
  speechRate: number;
  speechPitch: number;
  onSaveClip?: (entry: CompareClipSaveInput) => void;
  onSaveAllClips?: (entries: CompareClipSaveInput[]) => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

interface CompareCardState {
  code: string;
  translatedText: string;
  audioUrl: string | null;
  status: "idle" | "translating" | "synthesizing" | "ready" | "error";
  error?: string;
}

const COMPARE_LANGS = INDIAN_LANGUAGES.filter((l) => l.code !== "auto");
const DEFAULT_COMPARE_CODES = ["hi", "ta", "te", "bn"];

export function VoiceComparePanel({
  voice,
  speechRate,
  speechPitch,
  onSaveClip,
  onSaveAllClips,
  onNotify,
}: VoiceComparePanelProps) {
  const [phrase, setPhrase] = useState(
    "Welcome to our store! Your order will be delivered tomorrow morning before 11 AM."
  );
  const [selectedCodes, setSelectedCodes] = useState<string[]>(DEFAULT_COMPARE_CODES);
  const [cards, setCards] = useState<CompareCardState[]>([]);
  const [running, setRunning] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [savedCodes, setSavedCodes] = useState<Record<string, boolean>>({});
  const [playingAll, setPlayingAll] = useState(false);
  const [playingCode, setPlayingCode] = useState<string | null>(null);

  const objectUrlsRef = useRef<string[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopSequenceRef = useRef(false);
  const resolvePlaybackRef = useRef<(() => void) | null>(null);
  const isMountedRef = useRef(true);
  const runIdRef = useRef(0);

  const safeRate = clampRate(speechRate);
  const safePitch = clampPitch(speechPitch);
  const isModified = Math.abs(safeRate - 1) >= 0.01 || Math.abs(safePitch) >= 0.05;

  const revokeAll = () => {
    for (const url of objectUrlsRef.current) {
      URL.revokeObjectURL(url);
    }
    objectUrlsRef.current = [];
  };

  const stopPlayback = () => {
    stopSequenceRef.current = true;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (resolvePlaybackRef.current) {
      const done = resolvePlaybackRef.current;
      resolvePlaybackRef.current = null;
      done();
    }
    if (isMountedRef.current) {
      setPlayingAll(false);
      setPlayingCode(null);
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      runIdRef.current += 1;
      stopPlayback();
      revokeAll();
    };
  }, []);

  const toggleLanguage = (code: string) => {
    setSelectedCodes((prev) => {
      if (prev.includes(code)) {
        if (prev.length <= 2) {
          onNotify("Select at least 2 languages to compare.", "error");
          return prev;
        }
        return prev.filter((c) => c !== code);
      }
      if (prev.length >= 4) {
        onNotify("You can compare up to 4 languages at once.", "error");
        return prev;
      }
      return [...prev, code];
    });
  };

  const getLangMeta = (code: string) =>
    COMPARE_LANGS.find((l) => l.code === code) || {
      code,
      label: code,
      nativeLabel: code,
    };

  const handleCompare = async () => {
    const clean = phrase.trim();
    if (!clean || running || selectedCodes.length < 2) return;

    const currentRunId = ++runIdRef.current;
    stopPlayback();
    revokeAll();
    setRunning(true);
    setSavedCodes({});
    setCards(
      selectedCodes.map((code) => ({
        code,
        translatedText: "",
        audioUrl: null,
        status: "translating",
      }))
    );

    try {
      const { translations, errors } = await translateMessageBatch({
        text: clean,
        targetLanguages: selectedCodes,
      });

      if (!isMountedRef.current || runIdRef.current !== currentRunId) return;

      setCards((prev) =>
        prev.map((card) => {
          const translated = translations[card.code];
          if (!translated) {
            return {
              ...card,
              status: "error",
              error: errors?.[card.code] || "Translation unavailable.",
            };
          }
          return {
            ...card,
            translatedText: translated,
            status: "synthesizing",
          };
        })
      );

      await Promise.all(
        selectedCodes.map(async (code) => {
          const textToSpeak = translations[code];
          if (!textToSpeak) return;
          try {
            const { audioBase64, mimeType } = await synthesizeSpeech(
              textToSpeak,
              code,
              voice
            );
            if (!isMountedRef.current || runIdRef.current !== currentRunId) return;

            let finalUrl = `data:${mimeType};base64,${audioBase64}`;
            if (isModified) {
              try {
                const decoded = await decodeAudioFromBase64(audioBase64);
                const wavBlob = renderTunedWavBlob(decoded, safeRate, safePitch);
                const blobUrl = URL.createObjectURL(wavBlob);
                if (!isMountedRef.current || runIdRef.current !== currentRunId) {
                  URL.revokeObjectURL(blobUrl);
                  return;
                }
                finalUrl = blobUrl;
                objectUrlsRef.current.push(blobUrl);
              } catch {
                // Fall back to unmodified audio
              }
            }
            if (!isMountedRef.current || runIdRef.current !== currentRunId) return;
            setCards((prev) =>
              prev.map((c) =>
                c.code === code ? { ...c, audioUrl: finalUrl, status: "ready" } : c
              )
            );
          } catch (err) {
            if (!isMountedRef.current || runIdRef.current !== currentRunId) return;
            setCards((prev) =>
              prev.map((c) =>
                c.code === code
                  ? {
                      ...c,
                      status: "error",
                      error: err instanceof Error ? err.message : "Voice synthesis failed.",
                    }
                  : c
              )
            );
          }
        })
      );
    } catch (err) {
      if (!isMountedRef.current || runIdRef.current !== currentRunId) return;
      onNotify(
        err instanceof Error ? err.message : "Could not run comparison.",
        "error"
      );
      setCards((prev) =>
        prev.map((c) => ({
          ...c,
          status: "error",
          error: "Could not translate phrase.",
        }))
      );
    } finally {
      if (isMountedRef.current && runIdRef.current === currentRunId) {
        setRunning(false);
      }
    }
  };

  const handlePlayAll = async () => {
    if (playingAll) {
      stopPlayback();
      return;
    }
    const readyCards = cards.filter((c) => c.audioUrl);
    if (readyCards.length === 0) return;

    stopPlayback();
    stopSequenceRef.current = false;
    setPlayingAll(true);

    for (const card of readyCards) {
      if (stopSequenceRef.current || !card.audioUrl || !isMountedRef.current) break;
      setPlayingCode(card.code);
      await new Promise<void>((resolve) => {
        const audio = new Audio(card.audioUrl as string);
        audioRef.current = audio;
        const finish = () => {
          if (resolvePlaybackRef.current === finish) {
            resolvePlaybackRef.current = null;
          }
          resolve();
        };
        resolvePlaybackRef.current = finish;
        audio.onended = finish;
        audio.onerror = finish;
        audio.play().catch(finish);
      });
    }

    audioRef.current = null;
    if (isMountedRef.current) {
      setPlayingAll(false);
      setPlayingCode(null);
    }
  };

  const readyCards = cards.filter((c) => c.status === "ready" && c.translatedText.trim());
  const readyCount = cards.filter((c) => c.status === "ready" && c.audioUrl).length;
  const allReadySaved =
    readyCards.length > 0 && readyCards.every((c) => savedCodes[c.code]);

  const handleSaveCard = (card: CompareCardState) => {
    if (!onSaveClip || !card.translatedText.trim()) return;
    onSaveClip({
      mode: "tts",
      text: card.translatedText,
      language: card.code,
      voice,
      rate: safeRate,
      pitch: safePitch,
    });
    setSavedCodes((prev) => ({ ...prev, [card.code]: true }));
  };

  const handleSaveAll = () => {
    if (!onSaveAllClips || readyCards.length === 0) return;
    onSaveAllClips(
      readyCards.map((card) => ({
        mode: "tts" as const,
        text: card.translatedText,
        language: card.code,
        voice,
        rate: safeRate,
        pitch: safePitch,
      }))
    );
    const nextSaved: Record<string, boolean> = {};
    for (const card of readyCards) nextSaved[card.code] = true;
    setSavedCodes((prev) => ({ ...prev, ...nextSaved }));
  };

  return (
    <div className="space-y-5">
      <div className="rounded-[24px] bento-card p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <Languages className="w-4 h-4 text-sky-500" />
            <span>Compare one phrase across 2–4 Indian languages</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Translates and synthesizes side-by-side using voice{" "}
            <strong className="font-semibold text-slate-700 dark:text-slate-200">{voice}</strong>{" "}
            at <span className="tabular-nums">{safeRate.toFixed(2)}×</span> rate ·{" "}
            <span className="tabular-nums">{formatPitchLabel(safePitch)}</span> pitch.
          </p>
        </div>

        <textarea
          rows={3}
          value={phrase}
          onChange={(e) => setPhrase(e.target.value)}
          placeholder="Type an announcement, greeting, or support message to compare across regional voices..."
          className="w-full p-4 rounded-[18px] bento-card-pure text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 resize-y"
        />

        {/* Language chips */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Select languages ({selectedCodes.length}/4)</span>
            <span>Choose 2 to 4</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {COMPARE_LANGS.map((lang) => {
              const active = selectedCodes.includes(lang.code);
              return (
                <button
                  key={lang.code}
                  type="button"
                  disabled={running}
                  onClick={() => toggleLanguage(lang.code)}
                  className={`h-7.5 px-3 rounded-full text-[11px] font-medium transition-colors disabled:opacity-50 ${
                    active ? "bento-cta-sky shadow-xs" : "bento-control"
                  }`}
                >
                  {lang.nativeLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {readyCount >= 2 ? (
              <button
                type="button"
                onClick={() => void handlePlayAll()}
                className="h-9 px-4 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
              >
                {playingAll ? (
                  <>
                    <Square className="w-3.5 h-3.5 fill-current text-rose-500" />
                    <span>Stop sequence</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Play all ({readyCount})</span>
                  </>
                )}
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">
                Results play side-by-side with save &amp; download options
              </span>
            )}
            {onSaveAllClips && readyCards.length > 0 && (
              <button
                type="button"
                onClick={handleSaveAll}
                className="h-9 px-3.5 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
                title="Save all comparison clips to Saved Clips"
              >
                {allReadySaved ? (
                  <>
                    <BookmarkCheck className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Saved all</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Save all ({readyCards.length})</span>
                  </>
                )}
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={!phrase.trim() || running || selectedCodes.length < 2}
            onClick={() => void handleCompare()}
            className="h-9.5 px-5 rounded-full bento-cta-dark text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 shadow-sm"
          >
            {running ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Comparing voices...</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Translate &amp; compare</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Side-by-side comparison cards */}
      {cards.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {cards.map((card) => {
            const meta = getLangMeta(card.code);
            const isPlayingThis = playingCode === card.code;
            const isRtl = card.code === "ur";
            return (
              <div
                key={card.code}
                className={`rounded-[22px] bento-card p-4 space-y-3 transition-all ${
                  isPlayingThis ? "ring-2 ring-sky-500/60" : ""
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {meta.nativeLabel}
                    </div>
                    <div className="text-[10px] text-slate-400 uppercase tracking-wide">
                      {meta.code} · {voice}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onSaveClip && card.status === "ready" && card.translatedText.trim() && (
                      <button
                        type="button"
                        onClick={() => handleSaveCard(card)}
                        className="w-7.5 h-7.5 rounded-full bento-control flex items-center justify-center"
                        title={savedCodes[card.code] ? "Saved to library" : "Save clip to library"}
                        aria-label={`Save ${meta.label} clip to library`}
                      >
                        {savedCodes[card.code] ? (
                          <BookmarkCheck className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    {card.translatedText && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(card.translatedText);
                            setCopiedCode(card.code);
                            window.setTimeout(() => setCopiedCode(null), 1500);
                          } catch {
                            onNotify("Clipboard unavailable", "error");
                          }
                        }}
                        className="w-7.5 h-7.5 rounded-full bento-control flex items-center justify-center"
                        title="Copy translation"
                        aria-label={`Copy ${meta.label} translation`}
                      >
                        {copiedCode === card.code ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                    {card.audioUrl && (
                      <a
                        href={card.audioUrl}
                        download={`samvaad-${card.code}-${voice}.wav`}
                        className="w-7.5 h-7.5 rounded-full bento-control flex items-center justify-center"
                        title="Download audio"
                        aria-label={`Download ${meta.label} audio`}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>

                <div
                  dir={isRtl ? "rtl" : "ltr"}
                  className="min-h-[58px] p-3 rounded-2xl bento-card-pure text-sm leading-relaxed text-slate-800 dark:text-slate-100"
                >
                  {card.status === "translating" ? (
                    <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
                      Translating...
                    </span>
                  ) : card.error ? (
                    <span className="text-xs text-rose-600 dark:text-rose-400">
                      {card.error}
                    </span>
                  ) : (
                    card.translatedText
                  )}
                </div>

                {card.status === "synthesizing" ? (
                  <div className="h-9 px-3 rounded-full bg-sky-50 dark:bg-sky-500/10 flex items-center gap-2 text-[11px] font-medium text-sky-700 dark:text-sky-300">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Synthesizing regional voice...</span>
                  </div>
                ) : card.audioUrl ? (
                  <audio controls src={card.audioUrl} className="w-full h-9" />
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
