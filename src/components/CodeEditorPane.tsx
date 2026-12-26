import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Columns2,
  Copy,
  FileArchive,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  WrapText,
} from "lucide-react";
import { formatBytes } from "../lib/analytics";
import { countLines, utf8ByteLength } from "../lib/versionHistory";

interface CodeEditorPaneProps {
  appId: string;
  appName: string;
  savedHtml: string;
  exportingZip: boolean;
  onSaveHtml: (nextHtml: string) => void;
  onDownloadZip: () => void;
  onCopyHtml: (html: string) => void;
  copiedCode: boolean;
}

export function CodeEditorPane({
  appId,
  appName,
  savedHtml,
  exportingZip,
  onSaveHtml,
  onDownloadZip,
  onCopyHtml,
  copiedCode,
}: CodeEditorPaneProps) {
  const [draft, setDraft] = useState(savedHtml);
  const [splitPreview, setSplitPreview] = useState(true);
  const [wordWrap, setWordWrap] = useState(false);
  const [previewHtml, setPreviewHtml] = useState(savedHtml);
  const [previewKey, setPreviewKey] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);

  const isDirty = draft !== savedHtml;

  // Reset draft whenever switching apps or when savedHtml updates externally (e.g. AI refine / revert)
  useEffect(() => {
    setDraft(savedHtml);
    setPreviewHtml(savedHtml);
  }, [appId, savedHtml]);

  // Debounce split live preview so typing stays smooth
  useEffect(() => {
    if (!splitPreview) return;
    const timer = window.setTimeout(() => {
      setPreviewHtml(draft);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [draft, splitPreview]);

  const lineCount = useMemo(() => countLines(draft), [draft]);
  const byteSize = useMemo(() => utf8ByteLength(draft), [draft]);
  const lineNumbers = useMemo(
    () => Array.from({ length: lineCount }, (_, idx) => idx + 1),
    [lineCount],
  );

  const handleSave = () => {
    if (!isDirty) return;
    onSaveHtml(draft);
  };

  const handleDiscard = () => {
    setDraft(savedHtml);
    setPreviewHtml(savedHtml);
  };

  const handleScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      handleSave();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const target = e.currentTarget;
      const start = target.selectionStart;
      const end = target.selectionEnd;
      const updated = `${draft.slice(0, start)}  ${draft.slice(end)}`;
      setDraft(updated);
      window.requestAnimationFrame(() => {
        if (textareaRef.current) {
          textareaRef.current.selectionStart = start + 2;
          textareaRef.current.selectionEnd = start + 2;
        }
      });
    }
  };

  return (
    <div className="w-full h-full flex flex-col sm:rounded-xl border border-slate-200 dark:border-white/[0.1] bg-[#0e1116] overflow-hidden">
      {/* Code toolbar */}
      <div className="px-3 py-2 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-[#151921] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[11px] font-mono text-slate-200">index.html</span>
          {isDirty ? (
            <span className="text-[10px] font-medium text-amber-300 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
              Unsaved
            </span>
          ) : (
            <span className="text-[10px] font-mono text-slate-500 tabular-nums hidden sm:inline">
              {lineCount} lines · {formatBytes(byteSize)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {isDirty && (
            <>
              <button
                type="button"
                onClick={handleDiscard}
                className="h-6.5 px-2 rounded-md text-[11px] text-slate-300 hover:text-white hover:bg-white/[0.08] inline-flex items-center gap-1"
                title="Discard unsaved edits"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden sm:inline">Discard</span>
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="h-6.5 px-2.5 rounded-md bg-peacock-600 hover:bg-peacock-500 text-white text-[11px] font-medium inline-flex items-center gap-1"
                title="Save edits & create checkpoint (Ctrl/Cmd+S)"
              >
                <Save className="w-3 h-3" />
                <span>Save</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setWordWrap((w) => !w)}
            className={`h-6.5 px-2 rounded-md text-[11px] inline-flex items-center gap-1 transition-colors ${
              wordWrap
                ? "bg-white/[0.12] text-white"
                : "text-slate-400 hover:text-white hover:bg-white/[0.06]"
            }`}
            title="Toggle word wrap"
            aria-label="Toggle word wrap"
          >
            <WrapText className="w-3 h-3" />
            <span className="hidden md:inline">Wrap</span>
          </button>

          <button
            type="button"
            onClick={() => setSplitPreview((s) => !s)}
            className={`h-6.5 px-2 rounded-md text-[11px] inline-flex items-center gap-1 transition-colors ${
              splitPreview
                ? "bg-white/[0.12] text-white"
                : "text-slate-400 hover:text-white hover:bg-white/[0.06]"
            }`}
            title="Toggle side-by-side live preview"
          >
            <Columns2 className="w-3 h-3" />
            <span className="hidden sm:inline">Split</span>
          </button>

          <div className="w-px h-3.5 bg-white/[0.12] mx-0.5 hidden sm:block" />

          <button
            type="button"
            onClick={onDownloadZip}
            disabled={exportingZip}
            className="h-6.5 px-2 rounded-md text-[11px] text-slate-300 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1 disabled:opacity-50"
            title="Download ZIP package"
          >
            {exportingZip ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <FileArchive className="w-3 h-3" />
            )}
            <span className="hidden lg:inline">ZIP</span>
          </button>

          <button
            type="button"
            onClick={() => onCopyHtml(draft)}
            className="h-6.5 px-2 rounded-md text-[11px] text-slate-300 hover:text-white hover:bg-white/[0.06] inline-flex items-center gap-1"
            title="Copy HTML"
          >
            {copiedCode ? (
              <>
                <Check className="w-3 h-3 text-peacock-400" />
                <span className="hidden sm:inline">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                <span className="hidden sm:inline">Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Editor + optional split live preview */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        <div
          className={`flex min-h-0 min-w-0 bg-[#0e1116] ${
            splitPreview ? "flex-1 border-b lg:border-b-0 lg:border-r border-white/[0.08]" : "flex-1"
          }`}
        >
          {/* Line numbers gutter */}
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-11 shrink-0 py-3 pr-2 text-right font-mono text-[11px] leading-[1.6] text-slate-600 select-none overflow-hidden bg-[#0b0e13] border-r border-white/[0.05] tabular-nums"
          >
            {lineNumbers.map((num) => (
              <div key={num}>{num}</div>
            ))}
          </div>

          {/* Editable code textarea */}
          <textarea
            ref={textareaRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label={`Edit HTML source for ${appName}`}
            className={`flex-1 min-w-0 h-full py-3 px-3 bg-transparent text-slate-100 font-mono text-xs leading-[1.6] focus:outline-none resize-none ${
              wordWrap ? "whitespace-pre-wrap break-words" : "whitespace-pre overflow-x-auto"
            }`}
          />
        </div>

        {splitPreview && (
          <div className="flex-1 min-w-0 min-h-[200px] lg:min-h-0 flex flex-col bg-white">
            <div className="px-3 py-1.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[10px] font-medium text-slate-500">
                Live preview{isDirty ? " (draft)" : ""}
              </span>
              <button
                type="button"
                onClick={() => setPreviewKey((k) => k + 1)}
                className="w-5.5 h-5.5 flex items-center justify-center rounded text-slate-500 hover:text-slate-800 hover:bg-slate-200/70"
                title="Reload split preview"
                aria-label="Reload split preview"
              >
                <RefreshCw className="w-3 h-3" />
              </button>
            </div>
            <iframe
              key={previewKey}
              title={`Split preview: ${appName}`}
              srcDoc={previewHtml}
              sandbox="allow-scripts allow-forms allow-downloads"
              className="flex-1 w-full border-0 bg-white"
            />
          </div>
        )}
      </div>
    </div>
  );
}
