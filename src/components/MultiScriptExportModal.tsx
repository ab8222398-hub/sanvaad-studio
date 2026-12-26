import { useEffect, useMemo, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileText,
  Languages,
  Loader2,
  Sparkles,
  X,
} from "lucide-react";
import {
  exportMultiScriptTranscript,
  type IndianScriptId,
  type MultiScriptConvertedSection,
} from "../lib/api";
import {
  buildConsolidatedHtml,
  buildConsolidatedJson,
  buildConsolidatedMarkdown,
  downloadConsolidatedTranscript,
  INDIAN_SCRIPT_OPTIONS,
  type ExportFileFormat,
  type ExportLayoutMode,
} from "../lib/multiScriptExport";
import type { Conversation } from "../types";

interface MultiScriptExportModalProps {
  conversation: Conversation | null;
  onClose: () => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

export function MultiScriptExportModal({
  conversation,
  onClose,
  onNotify,
}: MultiScriptExportModalProps) {
  const [selectedScripts, setSelectedScripts] = useState<IndianScriptId[]>([
    "devanagari",
    "tamil",
    "telugu",
    "bengali",
  ]);
  const [mode, setMode] = useState<"translate" | "transliterate">("translate");
  const [layout, setLayout] = useState<ExportLayoutMode>("parallel");
  const [format, setFormat] = useState<ExportFileFormat>("html");
  const [includeOriginal, setIncludeOriginal] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [partialErrors, setPartialErrors] = useState<Partial<Record<IndianScriptId, string>>>({});
  const [converted, setConverted] = useState<
    Partial<Record<IndianScriptId, MultiScriptConvertedSection>>
  >({});
  const [previewTab, setPreviewTab] = useState<"original" | IndianScriptId>("devanagari");
  const [copied, setCopied] = useState(false);

  // Reset generated cache whenever switching conversations
  useEffect(() => {
    setConverted({});
    setError(null);
    setPartialErrors({});
    setCopied(false);
  }, [conversation?.id]);

  // Close on Escape
  useEffect(() => {
    if (!conversation) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [conversation, onClose]);

  const orderedSelected = useMemo(
    () => INDIAN_SCRIPT_OPTIONS.map((o) => o.id).filter((id) => selectedScripts.includes(id)),
    [selectedScripts]
  );

  const generatedIds = useMemo(
    () => orderedSelected.filter((id) => Boolean(converted[id])),
    [orderedSelected, converted]
  );

  if (!conversation) return null;

  const toggleScript = (id: IndianScriptId) => {
    setSelectedScripts((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleGenerate = async () => {
    if (orderedSelected.length === 0) {
      setError("Select at least one Indian script to generate.");
      return;
    }
    const textMessages = conversation.messages
      .filter((m) => m.text && m.text.trim().length > 0)
      .map((m) => ({ role: m.role, text: m.text }));
    if (textMessages.length === 0) {
      setError("This conversation has no text messages to export.");
      return;
    }

    setLoading(true);
    setError(null);
    setPartialErrors({});

    try {
      const res = await exportMultiScriptTranscript({
        title: conversation.title,
        messages: textMessages,
        scripts: orderedSelected,
        mode,
      });
      setConverted(res.scripts || {});
      setPartialErrors(res.errors || {});
      const firstReady = orderedSelected.find((id) => Boolean(res.scripts?.[id]));
      if (firstReady) setPreviewTab(firstReady);
      const okCount = Object.keys(res.scripts || {}).length;
      onNotify(`Converted transcript into ${okCount} Indian script${okCount === 1 ? "" : "s"}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate multi-script export.");
    } finally {
      setLoading(false);
    }
  };

  const buildOutputString = (targetFormat: ExportFileFormat): string => {
    if (targetFormat === "md") {
      return buildConsolidatedMarkdown({
        conversation,
        scriptOrder: orderedSelected,
        scripts: converted,
        mode,
        layout,
        includeOriginal,
      });
    }
    if (targetFormat === "json") {
      return buildConsolidatedJson({
        conversation,
        scriptOrder: orderedSelected,
        scripts: converted,
        mode,
        includeOriginal,
      });
    }
    return buildConsolidatedHtml({
      conversation,
      scriptOrder: orderedSelected,
      scripts: converted,
      mode,
      layout,
      includeOriginal,
    });
  };

  const handleDownload = () => {
    if (generatedIds.length === 0) return;
    const content = buildOutputString(format);
    const filename = downloadConsolidatedTranscript({
      title: conversation.title,
      format,
      content,
    });
    onNotify(`Downloaded ${filename}`);
  };

  const handleCopyMarkdown = async () => {
    if (generatedIds.length === 0) return;
    try {
      await navigator.clipboard.writeText(buildOutputString("md"));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      onNotify("Copied consolidated multi-script Markdown");
    } catch {
      onNotify("Clipboard unavailable", "error");
    }
  };

  const activePreviewSection =
    previewTab === "original" ? null : converted[previewTab] || null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Export multi-script transcript"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] rounded-[24px] bento-card-pure shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-900/[0.06] dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center shrink-0">
              <Languages className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
            </div>
            <div className="min-w-0">
              <h2
                className="text-sm font-semibold text-slate-900 dark:text-white truncate"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Multi-script transcript export
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {conversation.title} · {conversation.messages.length} messages
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bento-control flex items-center justify-center shrink-0"
            aria-label="Close export modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Script selection grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                Target Indian scripts
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                {orderedSelected.length} selected
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {INDIAN_SCRIPT_OPTIONS.map((opt) => {
                const selected = selectedScripts.includes(opt.id);
                const ready = Boolean(converted[opt.id]);
                const failed = Boolean(partialErrors[opt.id]);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => toggleScript(opt.id)}
                    className={`p-3 rounded-2xl text-left border transition-all flex flex-col gap-1.5 ${
                      selected
                        ? "border-sky-400 bg-sky-50/75 dark:bg-sky-500/15 dark:border-sky-500/50"
                        : "border-slate-200/80 dark:border-white/[0.1] bg-white dark:bg-[#172235] opacity-70 hover:opacity-100"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="text-lg font-bold leading-none"
                        style={{ color: opt.accent }}
                      >
                        {opt.glyph}
                      </span>
                      {ready ? (
                        <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      ) : failed ? (
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500" title={partialErrors[opt.id]} />
                      ) : (
                        <span
                          className={`w-4 h-4 rounded-full border ${
                            selected
                              ? "border-sky-500 bg-sky-500"
                              : "border-slate-300 dark:border-slate-600"
                          }`}
                        />
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {opt.label}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {opt.nativeName}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Options row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Conversion mode */}
            <div className="p-3 rounded-2xl bg-sky-50/50 dark:bg-[#0d1524] border border-slate-200/70 dark:border-white/[0.08] space-y-2">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Conversion mode
              </div>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMode("translate");
                    setConverted({});
                  }}
                  className={`h-8 px-3 rounded-full text-[11px] font-medium text-left transition-colors ${
                    mode === "translate" ? "bento-cta-dark" : "bento-control"
                  }`}
                >
                  Natural translation
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("transliterate");
                    setConverted({});
                  }}
                  className={`h-8 px-3 rounded-full text-[11px] font-medium text-left transition-colors ${
                    mode === "transliterate" ? "bento-cta-dark" : "bento-control"
                  }`}
                >
                  Phonetic transliteration
                </button>
              </div>
            </div>

            {/* Document layout */}
            <div className="p-3 rounded-2xl bg-sky-50/50 dark:bg-[#0d1524] border border-slate-200/70 dark:border-white/[0.08] space-y-2">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                Document layout
              </div>
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => setLayout("parallel")}
                  className={`h-8 px-3 rounded-full text-[11px] font-medium text-left transition-colors ${
                    layout === "parallel" ? "bento-cta-sky" : "bento-control"
                  }`}
                >
                  Parallel turn-by-turn
                </button>
                <button
                  type="button"
                  onClick={() => setLayout("sectioned")}
                  className={`h-8 px-3 rounded-full text-[11px] font-medium text-left transition-colors ${
                    layout === "sectioned" ? "bento-cta-sky" : "bento-control"
                  }`}
                >
                  Sectioned by script
                </button>
              </div>
            </div>

            {/* File format */}
            <div className="p-3 rounded-2xl bg-sky-50/50 dark:bg-[#0d1524] border border-slate-200/70 dark:border-white/[0.08] space-y-2">
              <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                File format
              </div>
              <div className="flex flex-col gap-1.5">
                {(
                  [
                    { id: "html", label: "HTML (Print / PDF)", icon: FileCode2 },
                    { id: "md", label: "Markdown (.md)", icon: FileText },
                    { id: "json", label: "JSON archive (.json)", icon: FileJson },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setFormat(item.id)}
                      className={`h-7.5 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors ${
                        format === item.id ? "bento-cta-dark" : "bento-control"
                      }`}
                    >
                      <Icon className="w-3 h-3 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeOriginal}
              onChange={(e) => setIncludeOriginal(e.target.checked)}
              className="rounded border-slate-300 text-sky-600 focus:ring-sky-500/30"
            />
            <span>Include original transcript alongside the converted scripts</span>
          </label>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}

          {Object.keys(partialErrors).length > 0 && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
              <div className="font-semibold">Some scripts could not be converted:</div>
              {Object.entries(partialErrors).map(([sid, msg]) => (
                <div key={sid}>
                  {sid}: {msg}
                </div>
              ))}
            </div>
          )}

          {/* Live preview once converted */}
          {generatedIds.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.1] overflow-hidden">
              <div className="px-3 py-2 bg-sky-50/70 dark:bg-[#0d1524] border-b border-slate-200/70 dark:border-white/[0.08] flex flex-wrap items-center gap-1.5">
                {includeOriginal && (
                  <button
                    type="button"
                    onClick={() => setPreviewTab("original")}
                    className={`h-7 px-3 rounded-full text-[11px] font-medium transition-colors ${
                      previewTab === "original" ? "bento-cta-dark" : "bento-control"
                    }`}
                  >
                    Original
                  </button>
                )}
                {generatedIds.map((id) => {
                  const sec = converted[id]!;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPreviewTab(id)}
                      className={`h-7 px-3 rounded-full text-[11px] font-medium transition-colors ${
                        previewTab === id ? "bento-cta-sky" : "bento-control"
                      }`}
                    >
                      {sec.label}
                    </button>
                  );
                })}
              </div>

              <div className="p-4 max-h-56 overflow-y-auto space-y-2.5 bg-white dark:bg-[#141e2f]">
                {(previewTab === "original"
                  ? conversation.messages
                  : activePreviewSection?.messages || []
                ).map((msg, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl text-xs whitespace-pre-wrap leading-relaxed ${
                      msg.role === "user"
                        ? "bg-sky-50/80 dark:bg-sky-500/10 text-slate-900 dark:text-slate-100"
                        : "bg-slate-50 dark:bg-[#0d1524] text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1">
                      {msg.role === "user" ? "You" : "Samvaad"}
                    </div>
                    {msg.text}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3.5 border-t border-slate-900/[0.06] dark:border-white/[0.08] bg-sky-50/40 dark:bg-[#0d1524] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || orderedSelected.length === 0}
            className="h-9 px-4 rounded-full bento-cta-sky text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Converting {orderedSelected.length} scripts...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {generatedIds.length > 0 ? "Regenerate scripts" : "Generate all scripts"}
                </span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={generatedIds.length === 0}
              onClick={() => void handleCopyMarkdown()}
              className="h-9 px-3.5 rounded-full bento-control text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy MD</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={generatedIds.length === 0}
              onClick={handleDownload}
              className="h-9 px-4 rounded-full bento-cta-dark text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export consolidated .{format}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
