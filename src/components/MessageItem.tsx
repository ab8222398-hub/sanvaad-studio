import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Languages,
  Loader2,
  MessageCircle,
  Pencil,
  RotateCcw,
  Square,
  Volume2,
} from "lucide-react";
import type { ChatMessage } from "../types";
import { QUICK_TRANSLATE_TARGETS } from "../data/languages";
import { formatForWhatsApp } from "../lib/exportTranscriptPrint";
import { SamvaadMark } from "./SamvaadMark";

interface MessageItemProps {
  message: ChatMessage;
  isStreaming: boolean;
  isLatestAssistant: boolean;
  playingMessageId: string | null;
  loadingAudioId: string | null;
  onCopy: (text: string) => void;
  onToggleAudio: (message: ChatMessage) => void;
  onRegenerate: () => void;
  onQuickTranslate: (message: ChatMessage, targetCode: string, targetLabel: string) => void;
  onEditUserMessage: (messageId: string, newText: string) => void;
  onTogglePin?: (messageId: string) => void;
  onFollowUp?: (prompt: string) => void;
}

const FOLLOW_UP_CHIPS = [
  { label: "Shorter", prompt: "Summarize your last reply in 3 short, crisp bullet points." },
  { label: "Simpler", prompt: "Explain your last reply in simpler, everyday language with a relatable Indian example." },
  { label: "As table", prompt: "Convert your last reply into a clear Markdown comparison table." },
  { label: "Draft email", prompt: "Turn your last reply into a polite, ready-to-send email." },
  { label: "Checklist", prompt: "Turn your last reply into a step-by-step action checklist." },
  { label: "In Hinglish", prompt: "Rewrite your last reply in friendly, natural Hinglish (Roman script)." },
];

function CodeBlock({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const [copied, setCopied] = useState(false);
  const match = /language-(\w+)/.exec(className || "");
  const lang = match?.[1] || "code";
  const text = String(children).replace(/\n$/, "");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-4 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700/80 bg-[#0f1724] text-slate-100">
      <div className="flex items-center justify-between px-4 py-2 bg-[#162031] border-b border-slate-700/60">
        <span className="text-[11px] font-mono text-slate-300">{lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="flex items-center gap-1.5 text-[11px] text-slate-300 hover:text-white transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-peacock-300" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto text-[13px] leading-relaxed font-mono">
        <code>{text}</code>
      </pre>
    </div>
  );
}

function hostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function MessageItem({
  message,
  isStreaming,
  isLatestAssistant,
  playingMessageId,
  loadingAudioId,
  onCopy,
  onToggleAudio,
  onRegenerate,
  onQuickTranslate,
  onEditUserMessage,
  onTogglePin,
  onFollowUp,
}: MessageItemProps) {
  const [copied, setCopied] = useState(false);
  const [waCopied, setWaCopied] = useState(false);
  const [translateOpen, setTranslateOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draftEdit, setDraftEdit] = useState(message.text);
  const translateRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!translateOpen) return;
    const close = (e: MouseEvent) => {
      if (translateRef.current && !translateRef.current.contains(e.target as Node)) {
        setTranslateOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [translateOpen]);

  const handleCopyClick = () => {
    onCopy(message.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleWhatsAppCopyClick = () => {
    onCopy(formatForWhatsApp(message.text));
    setWaCopied(true);
    setTimeout(() => setWaCopied(false), 1800);
  };

  if (message.role === "user") {
    return (
      <div className="group flex justify-end">
        <div className="max-w-[85%] sm:max-w-[76%] flex flex-col items-end gap-2">
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              {message.attachments.map((att) =>
                att.previewUrl && att.mimeType.startsWith("image/") ? (
                  <img
                    key={att.id}
                    src={att.previewUrl}
                    alt={att.name}
                    referrerPolicy="no-referrer"
                    className="max-h-48 rounded-xl border border-slate-200 dark:border-slate-700 object-cover"
                  />
                ) : (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161d27] text-xs text-slate-700 dark:text-slate-200"
                  >
                    <FileText className="w-3.5 h-3.5 text-peacock-700 dark:text-peacock-300 shrink-0" />
                    <span className="truncate max-w-[180px]">{att.name}</span>
                  </div>
                )
              )}
            </div>
          )}

          {isEditing ? (
            <div className="w-full min-w-[260px] sm:min-w-[380px] rounded-xl border border-peacock-600/60 bg-white dark:bg-[#141e2f] p-3 space-y-2.5">
              <textarea
                value={draftEdit}
                onChange={(e) => setDraftEdit(e.target.value)}
                rows={3}
                autoFocus
                className="w-full bg-transparent text-[15px] leading-relaxed text-slate-900 dark:text-slate-100 resize-none focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setDraftEdit(message.text);
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = draftEdit.trim();
                    if (next) onEditUserMessage(message.id, next);
                    setIsEditing(false);
                  }}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium bg-peacock-700 hover:bg-peacock-800 text-white transition-colors"
                >
                  Save & resend
                </button>
              </div>
            </div>
          ) : (
            <div className="px-4 py-2.5 rounded-2xl rounded-tr-md bg-[#eef1f5] dark:bg-[#1c2432] text-slate-900 dark:text-slate-100 text-[15px] leading-relaxed whitespace-pre-wrap break-words">
              {message.text}
            </div>
          )}

          {!isEditing && (
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity">
              <button
                type="button"
                onClick={handleCopyClick}
                className="h-7 px-2 flex items-center gap-1 rounded-md text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Copy message"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftEdit(message.text);
                  setIsEditing(true);
                }}
                className="h-7 px-2 flex items-center gap-1 rounded-md text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Edit message"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  const isPlaying = playingMessageId === message.id;
  const isLoadingAudio = loadingAudioId === message.id;

  return (
    <div id={`msg-${message.id}`} className="flex items-start gap-3.5 sm:gap-4 scroll-mt-6">
      <div className="mt-0.5 shrink-0">
        <SamvaadMark className="w-6 h-6" />
      </div>

      <div className="min-w-0 flex-1 space-y-3">
        {message.error ? (
          <div className="px-4 py-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 text-sm text-red-800 dark:text-red-200 leading-relaxed">
            {message.text}
          </div>
        ) : (
          <div
            className="samvaad-prose text-slate-800 dark:text-slate-100"
            dir={message.language === "ur" ? "rtl" : "auto"}
          >
            {message.text ? (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={{
                  pre({ children }) {
                    return <>{children}</>;
                  },
                  code({ className, children, ...props }) {
                    const isBlock = Boolean(className) || String(children).includes("\n");
                    if (isBlock) {
                      return <CodeBlock className={className}>{children}</CodeBlock>;
                    }
                    return (
                      <code className={className} {...props}>
                        {children}
                      </code>
                    );
                  },
                  table({ children }) {
                    return (
                      <div className="overflow-x-auto my-3">
                        <table>{children}</table>
                      </div>
                    );
                  },
                  a({ href, children }) {
                    return (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {children}
                      </a>
                    );
                  },
                }}
              >
                {message.text}
              </ReactMarkdown>
            ) : isStreaming ? (
              <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 py-1">
                <Loader2 className="w-4 h-4 animate-spin text-peacock-700 dark:text-peacock-300" />
                <span>Thinking...</span>
              </div>
            ) : null}
            {isStreaming && message.text && <span className="samvaad-cursor" aria-hidden="true" />}
          </div>
        )}

        {/* Grounded web sources */}
        {!isStreaming && message.sources && message.sources.length > 0 && (
          <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Sources
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {message.sources.slice(0, 6).map((source) => (
                <a
                  key={source.url}
                  href={source.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-peacock-700 dark:text-peacock-300 hover:underline underline-offset-2 max-w-[260px]"
                >
                  <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
                  <span className="truncate">{source.title || hostnameLabel(source.url)}</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Quiet action row */}
        {!isStreaming && message.text && !message.error && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5 text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={handleCopyClick}
              className="h-7 px-2 flex items-center gap-1.5 rounded-md text-xs hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
              aria-label="Copy response"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-peacock-700 dark:text-peacock-300" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleWhatsAppCopyClick}
              className="h-7 px-2 flex items-center gap-1.5 rounded-md text-xs hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition-colors"
              aria-label="Copy formatted for WhatsApp"
              title="Copy formatted for WhatsApp (*bold*, clean bullets)"
            >
              {waCopied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>WhatsApp copied</span>
                </>
              ) : (
                <>
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => onToggleAudio(message)}
              disabled={isLoadingAudio}
              className={`h-7 px-2 flex items-center gap-1.5 rounded-md text-xs transition-colors ${
                isPlaying
                  ? "text-peacock-700 dark:text-peacock-300 bg-peacock-50 dark:bg-peacock-900/40"
                  : "hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80"
              }`}
              aria-label={isPlaying ? "Stop reading aloud" : "Listen aloud"}
            >
              {isLoadingAudio ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Loading voice</span>
                </>
              ) : isPlaying ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>Listen</span>
                </>
              )}
            </button>

            <div ref={translateRef} className="relative">
              <button
                type="button"
                onClick={() => setTranslateOpen((v) => !v)}
                className="h-7 px-2 flex items-center gap-1.5 rounded-md text-xs hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                aria-haspopup="menu"
                aria-expanded={translateOpen}
              >
                <Languages className="w-3.5 h-3.5" />
                <span>Translate</span>
              </button>

              {translateOpen && (
                <div
                  className="absolute left-0 bottom-full mb-1.5 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141e2f] shadow-lg p-1.5 z-30"
                  role="menu"
                >
                  <div className="px-2.5 py-1 text-[11px] font-medium text-slate-400">
                    Explain reply in
                  </div>
                  {QUICK_TRANSLATE_TARGETS.map((target) => (
                    <button
                      key={target.code}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setTranslateOpen(false);
                        onQuickTranslate(message, target.code, target.label);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      {target.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {onTogglePin && (
              <button
                type="button"
                onClick={() => onTogglePin(message.id)}
                className={`h-7 px-2 flex items-center gap-1.5 rounded-md text-xs transition-colors ${
                  message.pinned
                    ? "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 font-medium"
                    : "hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80"
                }`}
                aria-label={message.pinned ? "Remove bookmark" : "Bookmark reply"}
                title={message.pinned ? "Bookmarked (click to remove)" : "Bookmark this reply"}
              >
                <Bookmark className={`w-3.5 h-3.5 ${message.pinned ? "fill-current" : ""}`} />
                <span>{message.pinned ? "Saved" : "Save"}</span>
              </button>
            )}

            {isLatestAssistant && (
              <button
                type="button"
                onClick={onRegenerate}
                className="h-7 px-2 flex items-center gap-1.5 rounded-md text-xs hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors"
                aria-label="Regenerate response"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {/* One-click follow-up prompt chips */}
        {!isStreaming && isLatestAssistant && message.text && !message.error && onFollowUp && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {FOLLOW_UP_CHIPS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => onFollowUp(chip.prompt)}
                className="h-6.5 px-2.5 rounded-full border border-slate-200/90 dark:border-white/[0.12] bg-white dark:bg-[#141e2f] hover:border-sky-400/70 dark:hover:border-sky-400/50 hover:bg-sky-50/70 dark:hover:bg-sky-500/15 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition-colors"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
