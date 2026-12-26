import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Gauge,
  History,
  Languages,
  Loader2,
  Mic,
  Music2,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { INDIAN_LANGUAGES, VOICE_OPTIONS } from "../data/languages";
import { synthesizeSpeech, transcribeAudio } from "../lib/api";
import {
  clampPitch,
  clampRate,
  decodeAudioFromBase64,
  formatPitchLabel,
  renderTunedWavBlob,
  VOICE_TUNING_PRESETS,
} from "../lib/audioTune";
import {
  clearVoiceHistory,
  deleteVoiceClip,
  loadVoiceHistory,
  saveVoiceClip,
  type VoiceClipEntry,
} from "../lib/voiceHistory";
import { VoiceComparePanel } from "./VoiceComparePanel";

interface VoiceStudioViewProps {
  language: string;
  voice: string;
  speechRate: number;
  speechPitch: number;
  onChangeLanguage: (code: string) => void;
  onChangeVoice: (voice: string) => void;
  onChangeSpeechRate: (rate: number) => void;
  onChangeSpeechPitch: (pitch: number) => void;
  onSendToPlayground: (text: string) => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

const WAVE_BARS = 24;

export function VoiceStudioView({
  language,
  voice,
  speechRate,
  speechPitch,
  onChangeLanguage,
  onChangeVoice,
  onChangeSpeechRate,
  onChangeSpeechPitch,
  onSendToPlayground,
  onNotify,
}: VoiceStudioViewProps) {
  const [tab, setTab] = useState<"tts" | "compare" | "stt">("tts");

  // TTS state
  const [ttsText, setTtsText] = useState(
    "नमस्ते! संवाद स्टूडियो में आपका स्वागत है। आप किसी भी भारतीय भाषा में लिखकर सुन सकते हैं।"
  );
  const [ttsLoading, setTtsLoading] = useState(false);
  const [rawAudioUrl, setRawAudioUrl] = useState<string | null>(null);
  const [tunedAudioUrl, setTunedAudioUrl] = useState<string | null>(null);
  const [tuningBusy, setTuningBusy] = useState(false);
  const decodedBufferRef = useRef<AudioBuffer | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  // STT state + real Web Audio live waveform meter
  const [isRecording, setIsRecording] = useState(false);
  const [sttLoading, setSttLoading] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [copied, setCopied] = useState(false);
  const [waveLevels, setWaveLevels] = useState<number[]>(() => Array(WAVE_BARS).fill(0.08));
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  // Saved clip library
  const [clips, setClips] = useState<VoiceClipEntry[]>(() => loadVoiceHistory());
  const [clipSearch, setClipSearch] = useState("");
  const [clipModeFilter, setClipModeFilter] = useState<"all" | "tts" | "stt">("all");

  const safeRate = clampRate(speechRate);
  const safePitch = clampPitch(speechPitch);
  const isModified = Math.abs(safeRate - 1) >= 0.01 || Math.abs(safePitch) >= 0.05;

  const revokeObjectUrl = () => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  };

  const stopMeter = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setWaveLevels(Array(WAVE_BARS).fill(0.08));
  };

  useEffect(() => {
    return () => {
      revokeObjectUrl();
      stopMeter();
    };
  }, []);

  useEffect(() => {
    if (!rawAudioUrl) return;
    if (!isModified || !decodedBufferRef.current) {
      revokeObjectUrl();
      setTunedAudioUrl(rawAudioUrl);
      setTuningBusy(false);
      return;
    }

    setTuningBusy(true);
    const timer = window.setTimeout(() => {
      const decoded = decodedBufferRef.current;
      if (!decoded) {
        setTuningBusy(false);
        return;
      }
      try {
        const wavBlob = renderTunedWavBlob(decoded, safeRate, safePitch);
        const nextUrl = URL.createObjectURL(wavBlob);
        revokeObjectUrl();
        objectUrlRef.current = nextUrl;
        setTunedAudioUrl(nextUrl);
      } catch {
        setTunedAudioUrl(rawAudioUrl);
      } finally {
        setTuningBusy(false);
      }
    }, 140);

    return () => window.clearTimeout(timer);
  }, [rawAudioUrl, safeRate, safePitch, isModified]);

  const handleGenerateSpeech = async () => {
    if (!ttsText.trim() || ttsLoading) return;
    setTtsLoading(true);
    try {
      const { audioBase64, mimeType } = await synthesizeSpeech(ttsText, language, voice);
      const dataUrl = `data:${mimeType};base64,${audioBase64}`;
      try {
        decodedBufferRef.current = await decodeAudioFromBase64(audioBase64);
      } catch {
        decodedBufferRef.current = null;
      }
      setRawAudioUrl(dataUrl);
      setClips(
        saveVoiceClip({
          mode: "tts",
          text: ttsText,
          language,
          voice,
          rate: safeRate,
          pitch: safePitch,
        }),
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not generate speech.", "error");
    } finally {
      setTtsLoading(false);
    }
  };

  const transcribeBlob = async (blob: Blob) => {
    setSttLoading(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const res = String(reader.result || "");
          const idx = res.indexOf(",");
          resolve(idx >= 0 ? res.slice(idx + 1) : res);
        };
        reader.onerror = () => reject(new Error("Could not read audio."));
        reader.readAsDataURL(blob);
      });
      const text = await transcribeAudio(base64, blob.type || "audio/webm", language);
      setTranscript(text);
      if (text.trim()) {
        setClips(
          saveVoiceClip({
            mode: "stt",
            text,
            language,
          }),
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : "Could not transcribe audio.", "error");
    } finally {
      setSttLoading(false);
    }
  };

  const toggleRecording = async () => {
    if (isRecording) {
      recorderRef.current?.stop();
      stopMeter();
      setIsRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const rec = new MediaRecorder(stream, { mimeType: mime });
      chunksRef.current = [];
      recorderRef.current = rec;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        stopMeter();
        const blob = new Blob(chunksRef.current, { type: mime.split(";")[0] });
        if (blob.size > 200) void transcribeBlob(blob);
      };

      // Live Web Audio waveform analyser
      try {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new Ctx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteFrequencyData(data);
          const next = Array.from({ length: WAVE_BARS }, (_, i) => {
            const idx = Math.floor((i / WAVE_BARS) * Math.min(data.length, 24));
            return Math.max(0.08, Math.min(1, data[idx] / 210));
          });
          setWaveLevels(next);
          rafRef.current = requestAnimationFrame(tick);
        };
        rafRef.current = requestAnimationFrame(tick);
      } catch {
        // Fallback without meter
      }

      rec.start();
      setIsRecording(true);
    } catch {
      onNotify("Microphone permission denied.", "error");
    }
  };

  const handleLoadClip = (clip: VoiceClipEntry) => {
    onChangeLanguage(clip.language);
    if (clip.mode === "tts") {
      setTab("tts");
      setTtsText(clip.text);
      if (clip.voice) onChangeVoice(clip.voice);
      if (clip.rate !== undefined) onChangeSpeechRate(clampRate(clip.rate));
      if (clip.pitch !== undefined) onChangeSpeechPitch(clampPitch(clip.pitch));
    } else {
      setTab("stt");
      setTranscript(clip.text);
    }
  };

  const activePresetId = VOICE_TUNING_PRESETS.find(
    (p) => Math.abs(p.rate - safeRate) < 0.01 && Math.abs(p.pitch - safePitch) < 0.05,
  )?.id;

  const downloadFilename = isModified
    ? `samvaad-voice-${safeRate.toFixed(2)}x-${safePitch >= 0 ? "p" : "m"}${Math.abs(safePitch)}.wav`
    : "samvaad-voice.wav";

  const langLabel = (code: string) =>
    INDIAN_LANGUAGES.find((l) => l.code === code)?.nativeLabel || code;

  return (
    <div className="w-full max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1
          className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Voice Studio
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Generate natural read-aloud speech, tune pace and pitch for regional clarity, record with a live waveform, and reuse saved clips.
        </p>
      </div>

      {/* Mode switch + language/voice selectors */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 rounded-full bento-card-pure">
          <button
            type="button"
            onClick={() => setTab("tts")}
            className={`h-8.5 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              tab === "tts"
                ? "bento-cta-dark shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Volume2 className="w-3.5 h-3.5" />
            <span>Text to speech</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("compare")}
            className={`h-8.5 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              tab === "compare"
                ? "bento-cta-dark shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Languages className="w-3.5 h-3.5" />
            <span>Compare</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("stt")}
            className={`h-8.5 px-4 rounded-full text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              tab === "stt"
                ? "bento-cta-dark shadow-xs"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Transcribe audio</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {tab !== "compare" && (
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value)}
              className="h-9 px-3 rounded-full bento-control text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            >
              {INDIAN_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-white dark:bg-[#141e2f]">
                  {l.nativeLabel}
                </option>
              ))}
            </select>
          )}

          {(tab === "tts" || tab === "compare") && (
            <select
              value={voice}
              onChange={(e) => onChangeVoice(e.target.value)}
              className="h-9 px-3 rounded-full bento-control text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/30"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.value} value={v.value} className="bg-white dark:bg-[#141e2f]">
                  {v.label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {tab === "compare" ? (
        <VoiceComparePanel
          voice={voice}
          speechRate={speechRate}
          speechPitch={speechPitch}
          onSaveClip={(entry) => {
            setClips(saveVoiceClip(entry));
            onNotify(`Saved ${langLabel(entry.language)} clip to library`);
          }}
          onSaveAllClips={(entries) => {
            let next = clips;
            for (const entry of entries) {
              next = saveVoiceClip(entry);
            }
            setClips(next);
            onNotify(`Saved ${entries.length} clips to library`);
          }}
          onNotify={onNotify}
        />
      ) : tab === "tts" ? (
        <div className="rounded-[24px] bento-card p-5 space-y-5">
          <textarea
            rows={5}
            value={ttsText}
            onChange={(e) => setTtsText(e.target.value)}
            placeholder="Paste or type text in Hindi, Hinglish, Tamil, Telugu, Bengali, Marathi, Gujarati, or English..."
            className="w-full p-4 rounded-[18px] bento-card-pure text-sm leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30 resize-y"
          />

          {/* Speech Rate & Pitch Tuning Controls */}
          <div className="p-4 rounded-[18px] bento-tip space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Accent &amp; prosody tuning
              </div>
              {isModified && (
                <button
                  type="button"
                  onClick={() => {
                    onChangeSpeechRate(1);
                    onChangeSpeechPitch(0);
                  }}
                  className="text-[11px] font-medium text-sky-700 dark:text-sky-300 hover:underline inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {VOICE_TUNING_PRESETS.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.hint}
                    onClick={() => {
                      onChangeSpeechRate(preset.rate);
                      onChangeSpeechPitch(preset.pitch);
                    }}
                    className={`h-7 px-3 rounded-full text-[11px] font-medium transition-colors ${
                      active ? "bento-cta-sky" : "bento-control"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-1">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="voice-rate-slider"
                    className="font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <Gauge className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                    <span>Speech rate</span>
                  </label>
                  <span className="font-mono text-[11px] font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
                    {safeRate.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="voice-rate-slider"
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.02}
                  value={safeRate}
                  onChange={(e) => onChangeSpeechRate(clampRate(Number(e.target.value)))}
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-sky-200/80 dark:bg-white/[0.14] accent-sky-500"
                />
                <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono tabular-nums">
                  <span>0.5× Slower</span>
                  <span>1.0×</span>
                  <span>2.0× Faster</span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="voice-pitch-slider"
                    className="font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                  >
                    <Music2 className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                    <span>Pitch</span>
                  </label>
                  <span className="font-mono text-[11px] font-semibold text-violet-700 dark:text-violet-300 tabular-nums">
                    {formatPitchLabel(safePitch)}
                  </span>
                </div>
                <input
                  id="voice-pitch-slider"
                  type="range"
                  min={-6}
                  max={6}
                  step={0.5}
                  value={safePitch}
                  onChange={(e) => onChangeSpeechPitch(clampPitch(Number(e.target.value)))}
                  className="w-full h-1.5 rounded-full appearance-none cursor-pointer bg-violet-200/70 dark:bg-white/[0.14] accent-violet-500"
                />
                <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono tabular-nums">
                  <span>-6 Deeper</span>
                  <span>0</span>
                  <span>+6 Brighter</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {ttsText.length} characters
              {tuningBusy ? " · Applying tuning..." : ""}
            </span>
            <button
              type="button"
              disabled={!ttsText.trim() || ttsLoading}
              onClick={handleGenerateSpeech}
              className="h-9.5 px-5 rounded-full bento-cta-dark text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 shadow-sm"
            >
              {ttsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{ttsLoading ? "Generating audio..." : "Generate speech"}</span>
            </button>
          </div>

          {tunedAudioUrl && (
            <div className="pt-4 border-t border-slate-900/[0.06] dark:border-white/[0.08] space-y-2">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <audio controls src={tunedAudioUrl} className="flex-1 h-10" />
                <a
                  href={tunedAudioUrl}
                  download={downloadFilename}
                  className="h-9 px-4 rounded-full bento-control text-xs font-medium inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download WAV</span>
                </a>
              </div>
              {isModified && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  Applied {safeRate.toFixed(2)}× rate · {formatPitchLabel(safePitch)} pitch to playback and download.
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-[24px] bento-card p-5 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={toggleRecording}
              disabled={sttLoading}
              className={`h-10 px-5 rounded-full text-xs font-semibold inline-flex items-center gap-2 transition-all shadow-sm ${
                isRecording ? "bg-rose-600 hover:bg-rose-700 text-white" : "bento-cta-dark"
              }`}
            >
              {isRecording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4" />}
              <span>{isRecording ? "Stop recording" : "Record voice"}</span>
            </button>

            <input
              ref={fileRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void transcribeBlob(file);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={sttLoading || isRecording}
              className="h-10 px-4 rounded-full bento-control text-xs font-medium inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              <span>Upload audio</span>
            </button>

            {sttLoading && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-500" />
                <span>Transcribing...</span>
              </span>
            )}
          </div>

          {/* Live Web Audio Waveform Meter */}
          <div className="h-14 px-4 rounded-[18px] bento-obsidian flex items-center justify-between gap-1">
            {waveLevels.map((lvl, idx) => (
              <span
                key={idx}
                className={`flex-1 rounded-full transition-[height] duration-75 ${
                  isRecording ? "bg-sky-400" : "bg-slate-600/60"
                }`}
                style={{ height: `${Math.round(lvl * 38)}px` }}
              />
            ))}
          </div>

          <div className="space-y-2.5">
            <textarea
              rows={6}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Your transcript will appear here..."
              className="w-full p-4 rounded-[18px] bento-card-pure text-sm leading-relaxed text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/30 resize-y"
            />

            {transcript.trim() && (
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(transcript);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1800);
                    } catch {
                      // ignore
                    }
                  }}
                  className="h-8.5 px-3.5 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-sky-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSendToPlayground(transcript)}
                  className="h-8.5 px-4 rounded-full bento-cta-dark text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Open in Playground</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Saved Voice Clip Library */}
      {clips.length > 0 && (() => {
        const q = clipSearch.trim().toLowerCase();
        const filteredClips = clips.filter((c) => {
          if (clipModeFilter !== "all" && c.mode !== clipModeFilter) return false;
          if (!q) return true;
          return `${c.text} ${langLabel(c.language)} ${c.language} ${c.voice || ""} ${c.mode}`
            .toLowerCase()
            .includes(q);
        });
        const ttsCount = clips.filter((c) => c.mode === "tts").length;
        const sttCount = clips.filter((c) => c.mode === "stt").length;

        const csvEscape = (raw: string) => {
          const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
          return `"${safe.replace(/"/g, '""')}"`;
        };

        const downloadBlob = (content: string, mime: string, filename: string) => {
          const blob = new Blob([content], { type: mime });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = filename;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        };

        const handleExportCsv = () => {
          const rows = [
            ["Date", "Mode", "Language", "Voice", "Rate", "Pitch", "Text"].join(","),
            ...filteredClips.map((c) =>
              [
                csvEscape(new Date(c.createdAt).toISOString()),
                csvEscape(c.mode === "tts" ? "Speech" : "Transcript"),
                csvEscape(langLabel(c.language)),
                csvEscape(c.voice || ""),
                csvEscape(c.rate !== undefined ? c.rate.toFixed(2) : "1.00"),
                csvEscape(c.pitch !== undefined ? String(c.pitch) : "0"),
                csvEscape(c.text),
              ].join(","),
            ),
          ];
          downloadBlob(rows.join("\n"), "text/csv;charset=utf-8", "samvaad-voice-clips.csv");
          onNotify(`Exported ${filteredClips.length} voice clips as CSV`);
        };

        const handleExportMd = () => {
          const lines = [
            "# Samvaad Studio — Saved Voice Clips",
            "",
            ...filteredClips.flatMap((c) => [
              `### ${c.mode === "tts" ? "Speech (TTS)" : "Transcript (STT)"} · ${langLabel(c.language)}${c.voice ? ` · ${c.voice}` : ""}`,
              `_${new Date(c.createdAt).toLocaleString("en-IN")}${c.rate && c.rate !== 1 ? ` · ${c.rate.toFixed(2)}×` : ""}_`,
              "",
              c.text,
              "",
              "---",
              "",
            ]),
          ];
          downloadBlob(lines.join("\n"), "text/markdown;charset=utf-8", "samvaad-voice-clips.md");
          onNotify(`Exported ${filteredClips.length} voice clips as Markdown`);
        };

        return (
          <div className="rounded-[24px] bento-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-900/[0.06] dark:border-white/[0.07] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                  <History className="w-4 h-4 text-sky-500" />
                  <span>Saved clips ({clips.length})</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={filteredClips.length === 0}
                    onClick={handleExportCsv}
                    className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-40"
                    title="Export visible clips as CSV"
                  >
                    <Download className="w-3 h-3" />
                    <span>CSV</span>
                  </button>
                  <button
                    type="button"
                    disabled={filteredClips.length === 0}
                    onClick={handleExportMd}
                    className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium inline-flex items-center gap-1 disabled:opacity-40"
                    title="Export visible clips as Markdown"
                  >
                    <Download className="w-3 h-3" />
                    <span>MD</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearVoiceHistory();
                      setClips([]);
                      setClipSearch("");
                      setClipModeFilter("all");
                      onNotify("Cleared voice clip history");
                    }}
                    className="text-xs font-medium text-slate-500 hover:text-rose-500 ml-1"
                  >
                    Clear all
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={clipSearch}
                    onChange={(e) => setClipSearch(e.target.value)}
                    placeholder="Search saved clips by text, language, or voice..."
                    aria-label="Search saved voice clips"
                    className="w-full h-8 pl-8.5 pr-8 rounded-full bg-slate-50 dark:bg-[#0d1524] border border-slate-200/80 dark:border-white/[0.1] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
                  />
                  {clipSearch && (
                    <button
                      type="button"
                      onClick={() => setClipSearch("")}
                      aria-label="Clear clip search"
                      className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {(
                    [
                      { id: "all" as const, label: `All (${clips.length})` },
                      { id: "tts" as const, label: `Speech (${ttsCount})` },
                      { id: "stt" as const, label: `Transcript (${sttCount})` },
                    ]
                  ).map((btn) => (
                    <button
                      key={btn.id}
                      type="button"
                      onClick={() => setClipModeFilter(btn.id)}
                      className={`h-7 px-2.5 rounded-full text-[11px] font-medium transition-colors tabular-nums ${
                        clipModeFilter === btn.id ? "bento-cta-dark shadow-xs" : "bento-control"
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredClips.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>No saved clips match your search or filter.</p>
                <button
                  type="button"
                  onClick={() => {
                    setClipSearch("");
                    setClipModeFilter("all");
                  }}
                  className="h-7 px-3 rounded-full bento-control text-[11px] font-medium"
                >
                  Reset filter
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-900/[0.05] dark:divide-white/[0.05]">
                {filteredClips.slice(0, 20).map((clip) => (
                  <div
                    key={clip.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-sky-50/40 dark:hover:bg-white/[0.025]"
                  >
                    <button
                      type="button"
                      onClick={() => handleLoadClip(clip)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {clip.text}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {clip.mode === "tts" ? "Speech" : "Transcript"} · {langLabel(clip.language)}
                        {clip.voice ? ` · ${clip.voice}` : ""}
                        {clip.rate !== undefined && clip.rate !== 1 ? ` · ${clip.rate.toFixed(2)}×` : ""}
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSendToPlayground(clip.text)}
                        className="h-7 px-2.5 rounded-full bento-control text-[11px] font-medium"
                      >
                        Use
                      </button>
                      <button
                        type="button"
                        onClick={() => setClips(deleteVoiceClip(clip.id))}
                        className="w-7 h-7 flex items-center justify-center rounded-full text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        aria-label="Delete clip"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}
    </div>
  );
}
