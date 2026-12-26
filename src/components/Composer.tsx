import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Calendar,
  FileText,
  FolderOpen,
  Globe,
  Loader2,
  Mail,
  Mic,
  Paperclip,
  Square,
  X,
} from "lucide-react";
import type { Attachment, ThinkingMode, WorkspaceContextItem } from "../types";
import { transcribeAudio } from "../lib/api";

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  attachments: Attachment[];
  onAddAttachments: (files: FileList | File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onSend: () => void;
  onStop: () => void;
  isStreaming: boolean;
  placeholder: string;
  language: string;
  webSearch: boolean;
  onToggleWebSearch: () => void;
  thinking: ThinkingMode;
  onChangeThinking: (mode: ThinkingMode) => void;
  workspaceContext?: WorkspaceContextItem[];
  onRemoveWorkspaceContext?: (id: string) => void;
  onError: (msg: string) => void;
  autoFocus?: boolean;
}

const THINKING_MODES: Array<{ value: ThinkingMode; label: string }> = [
  { value: "low", label: "Fast" },
  { value: "medium", label: "Balanced" },
  { value: "high", label: "Deep" },
];

interface SlashCommand {
  command: string;
  label: string;
  description: string;
  template: string;
}

const SLASH_COMMANDS: SlashCommand[] = [
  {
    command: "/translate",
    label: "Translate",
    description: "Natural translation across Indian languages",
    template: "Translate the following into natural Hindi (preserving names and numbers):\n\n",
  },
  {
    command: "/summarize",
    label: "Summarize",
    description: "Clear key takeaways & action items",
    template: "Summarize the following in 5 concise bullet points with key action items:\n\n",
  },
  {
    command: "/email",
    label: "Email draft",
    description: "Polite business email ready to send",
    template: "Draft a clear, polite email regarding:\n\n",
  },
  {
    command: "/table",
    label: "Comparison table",
    description: "Structured Markdown table",
    template: "Create a clear comparison table (with ₹ INR pricing where relevant) for:\n\n",
  },
  {
    command: "/hinglish",
    label: "Hinglish reply",
    description: "Friendly Roman Hindi + English mix",
    template: "Explain this in crisp, friendly Hinglish (Roman script):\n\n",
  },
  {
    command: "/gst",
    label: "GST & Invoice check",
    description: "Calculate CGST/SGST/IGST breakdown",
    template: "Calculate the GST breakdown (base amount, CGST/SGST or IGST, total in ₹ INR) for:\n\n",
  },
  {
    command: "/bullet",
    label: "Bullet points",
    description: "Turn notes into scannable bullets",
    template: "Rewrite the following as crisp, scannable bullet points:\n\n",
  },
  {
    command: "/formal",
    label: "Formal tone",
    description: "Polish into respectful official phrasing",
    template: "Rewrite the following in polite, formal tone suitable for official correspondence:\n\n",
  },
];

function extractSlashQuery(text: string): { query: string; startIndex: number } | null {
  const match = text.match(/(?:^|\s)(\/[a-zA-Z]*)$/);
  if (!match) return null;
  const token = match[1];
  const startIndex = text.length - token.length;
  return { query: token.slice(1).toLowerCase(), startIndex };
}

export function Composer({
  value,
  onChange,
  attachments,
  onAddAttachments,
  onRemoveAttachment,
  onSend,
  onStop,
  isStreaming,
  placeholder,
  language,
  webSearch,
  onToggleWebSearch,
  thinking,
  onChangeThinking,
  workspaceContext = [],
  onRemoveWorkspaceContext,
  onError,
  autoFocus = false,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [slashDismissedFor, setSlashDismissedFor] = useState<string | null>(null);
  const [slashActiveIdx, setSlashActiveIdx] = useState(0);

  const slashMatch = extractSlashQuery(value);
  const filteredCommands = slashMatch
    ? SLASH_COMMANDS.filter(
        (cmd) =>
          cmd.command.slice(1).startsWith(slashMatch.query) ||
          cmd.label.toLowerCase().includes(slashMatch.query)
      )
    : [];
  const showSlashMenu =
    Boolean(slashMatch) &&
    filteredCommands.length > 0 &&
    slashDismissedFor !== value &&
    !isStreaming &&
    !isRecording;

  useEffect(() => {
    setSlashActiveIdx(0);
    if (slashDismissedFor !== null && slashDismissedFor !== value) {
      setSlashDismissedFor(null);
    }
  }, [value, slashDismissedFor]);

  const applySlashCommand = (cmd: SlashCommand) => {
    if (!slashMatch) return;
    const prefix = value.slice(0, slashMatch.startIndex);
    const next = `${prefix}${cmd.template}`;
    setSlashDismissedFor(null);
    onChange(next);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(next.length, next.length);
      }
    });
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [value]);

  useEffect(() => {
    if (autoFocus) textareaRef.current?.focus();
  }, [autoFocus]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const canSend = (value.trim().length > 0 || attachments.length > 0) && !isStreaming && !isTranscribing;

  const stopRecording = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    }
    setIsRecording(false);
  };

  const startRecording = async () => {
    if (isRecording) {
      stopRecording();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      onError("Voice recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : "audio/mp4";

      const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
      audioChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: preferredMime.split(";")[0] });
        if (blob.size < 200) return;

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = String(reader.result || "");
              const comma = result.indexOf(",");
              resolve(comma >= 0 ? result.slice(comma + 1) : result);
            };
            reader.onerror = () => reject(new Error("Could not read audio recording."));
            reader.readAsDataURL(blob);
          });

          const transcript = await transcribeAudio(base64, blob.type || "audio/webm", language);
          if (transcript) {
            onChange(value ? `${value.trimEnd()} ${transcript}` : transcript);
            textareaRef.current?.focus();
          }
        } catch (err) {
          onError(err instanceof Error ? err.message : "Could not transcribe voice input.");
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setRecordSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      onError("Microphone access was blocked. Allow microphone permission to dictate.");
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData.items || []);
    const files: File[] = [];
    for (const item of items) {
      if (item.kind === "file") {
        const f = item.getAsFile();
        if (f) files.push(f);
      }
    }
    if (files.length > 0) {
      e.preventDefault();
      onAddAttachments(files);
    }
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files?.length) {
          onAddAttachments(e.dataTransfer.files);
        }
      }}
      className={`relative rounded-[22px] border transition-colors bento-card-pure ${
        isDragging
          ? "border-sky-500 ring-2 ring-sky-500/20"
          : "border-slate-900/[0.08] dark:border-white/[0.1] focus-within:border-sky-500/60 dark:focus-within:border-sky-400/50"
      }`}
    >
      {/* Slash command popover */}
      {showSlashMenu && (
        <div
          role="listbox"
          aria-label="Slash prompt commands"
          className="absolute left-0 right-0 bottom-full mb-2 z-30 rounded-2xl border border-slate-200 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] shadow-xl overflow-hidden"
        >
          <div className="px-3.5 py-2 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span className="font-semibold text-slate-700 dark:text-slate-200">Quick commands</span>
            <span className="hidden sm:inline">↑↓ to pick · Enter to insert · Esc to close</span>
          </div>
          <div className="max-h-60 overflow-y-auto p-1.5 grid grid-cols-1 sm:grid-cols-2 gap-0.5">
            {filteredCommands.map((cmd, idx) => {
              const active = idx === slashActiveIdx;
              return (
                <button
                  key={cmd.command}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setSlashActiveIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    applySlashCommand(cmd);
                  }}
                  className={`w-full px-3 py-2 rounded-xl text-left transition-colors ${
                    active
                      ? "bg-sky-50 dark:bg-sky-500/15 text-slate-900 dark:text-white"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-sky-600 dark:text-sky-400">
                      {cmd.command}
                    </span>
                    <span className="text-xs font-medium truncate">{cmd.label}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {cmd.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {/* Attached Google Workspace items */}
      {workspaceContext.length > 0 && (
        <div className="px-3.5 pt-3 flex flex-wrap gap-2">
          {workspaceContext.map((item) => {
            const Icon =
              item.source === "gmail"
                ? Mail
                : item.source === "calendar"
                ? Calendar
                : FolderOpen;
            return (
              <div
                key={item.id}
                className="flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-lg border border-peacock-200 dark:border-peacock-800 bg-peacock-50/70 dark:bg-peacock-900/35 text-xs text-peacock-900 dark:text-peacock-100"
              >
                <Icon className="w-3.5 h-3.5 text-peacock-700 dark:text-peacock-300 shrink-0" />
                <span className="truncate max-w-[200px] font-medium">{item.title}</span>
                <span className="text-[11px] text-peacock-700/70 dark:text-peacock-300/75 hidden sm:inline">
                  {item.source === "gmail" ? "Gmail" : item.source === "calendar" ? "Calendar" : "Drive"}
                </span>
                {onRemoveWorkspaceContext && (
                  <button
                    type="button"
                    onClick={() => onRemoveWorkspaceContext(item.id)}
                    className="w-4.5 h-4.5 flex items-center justify-center rounded hover:bg-peacock-200/70 dark:hover:bg-peacock-800 text-peacock-700 dark:text-peacock-300"
                    aria-label={`Remove ${item.title}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Attachment previews */}
      {attachments.length > 0 && (
        <div className="px-3.5 pt-3 flex flex-wrap gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="relative group flex items-center gap-2 p-1.5 pr-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0d1219]"
            >
              {att.previewUrl && att.mimeType.startsWith("image/") ? (
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded object-cover"
                />
              ) : (
                <div className="w-9 h-9 rounded bg-peacock-50 dark:bg-peacock-900/40 flex items-center justify-center">
                  <FileText className="w-4 h-4 text-peacock-700 dark:text-peacock-300" />
                </div>
              )}
              <div className="min-w-0 max-w-[140px]">
                <div className="text-xs font-medium text-slate-800 dark:text-slate-100 truncate">
                  {att.name}
                </div>
                <div className="text-[10px] text-slate-500 tabular-nums">
                  {Math.max(1, Math.round(att.size / 1024))} KB
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                className="w-5 h-5 flex items-center justify-center rounded-full bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-200 hover:bg-red-500 hover:text-white transition-colors ml-1"
                aria-label={`Remove ${att.name}`}
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Text input */}
      <div className="px-4 pt-3.5 pb-2">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (showSlashMenu) {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSlashActiveIdx((prev) => (prev + 1) % filteredCommands.length);
                return;
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setSlashActiveIdx((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
                return;
              }
              if (e.key === "Enter" || e.key === "Tab") {
                e.preventDefault();
                applySlashCommand(filteredCommands[slashActiveIdx] || filteredCommands[0]);
                return;
              }
              if (e.key === "Escape") {
                e.preventDefault();
                setSlashDismissedFor(value);
                return;
              }
            }
            if ((e.key === "Enter" && !e.shiftKey) || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) {
              e.preventDefault();
              if (canSend) onSend();
            }
          }}
          placeholder={isRecording ? "Listening — tap mic when done..." : `${placeholder} (type / for commands)`}
          className="w-full max-h-[220px] bg-transparent text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none"
          aria-label="Message input"
        />
      </div>

      {/* Controls toolbar */}
      <div className="px-2.5 pb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 min-w-0 flex-wrap">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.pdf,.txt,.csv,.md,.json"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) onAddAttachments(e.target.files);
              e.target.value = "";
            }}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-8 px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            aria-label="Attach image or document"
            title="Attach image or PDF"
          >
            <Paperclip className="w-4 h-4" />
            <span className="hidden sm:inline">Attach</span>
          </button>

          <button
            type="button"
            onClick={onToggleWebSearch}
            className={`h-8 px-2.5 flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              webSearch
                ? "bg-peacock-50 dark:bg-peacock-900/45 text-peacock-800 dark:text-peacock-200"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
            aria-pressed={webSearch}
            title="Search live web sources"
          >
            <Globe className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Web search</span>
          </button>

          <div
            className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-[#0d1219] border border-slate-200/70 dark:border-slate-800 ml-0.5"
            role="group"
            aria-label="Response depth"
          >
            {THINKING_MODES.map((mode) => {
              const active = thinking === mode.value;
              return (
                <button
                  key={mode.value}
                  type="button"
                  onClick={() => onChangeThinking(mode.value)}
                  className={`h-6.5 px-2 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-white dark:bg-[#1a2840] text-slate-900 dark:text-slate-100 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-none"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  {mode.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isTranscribing ? (
            <div className="h-8 px-2.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-peacock-700 dark:text-peacock-300" />
              <span className="hidden sm:inline">Transcribing</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={startRecording}
              className={`h-8 px-2 flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isRecording
                  ? "bg-red-600 text-white hover:bg-red-700"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
              aria-label={isRecording ? "Stop voice recording" : "Voice input"}
              title={isRecording ? "Stop recording" : "Speak in any Indian language"}
            >
              {isRecording ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span className="tabular-nums">{formatTimer(recordSeconds)}</span>
                </>
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>
          )}

          {isStreaming ? (
            <button
              type="button"
              onClick={onStop}
              className="h-8.5 px-3.5 flex items-center gap-1.5 rounded-full bento-cta-dark text-xs font-semibold whitespace-nowrap shrink-0"
              aria-label="Stop generating"
              title="Stop"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              className={`h-8.5 px-4 flex items-center gap-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                canSend
                  ? "bento-cta-dark shadow-xs"
                  : "bg-slate-200/80 dark:bg-white/[0.08] text-slate-400 dark:text-slate-500 cursor-not-allowed"
              }`}
              aria-label="Run prompt"
              title="Run (Enter or Ctrl/Cmd+Enter)"
            >
              <span>Run</span>
              <ArrowUp className="w-3.5 h-3.5 stroke-[2.25]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
