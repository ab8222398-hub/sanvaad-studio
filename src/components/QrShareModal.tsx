import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, Download, QrCode, X } from "lucide-react";

interface QrShareModalProps {
  open: boolean;
  title: string;
  url: string;
  onClose: () => void;
  onNotify: (text: string, tone?: "info" | "error") => void;
}

export function QrShareModal({
  open,
  title,
  url,
  onClose,
  onNotify,
}: QrShareModalProps) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !url) return;
    let active = true;
    QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [open, url]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
      onNotify("Copied live URL");
    } catch {
      onNotify("Clipboard unavailable", "error");
    }
  };

  const handleDownload = () => {
    if (!dataUrl) return;
    const safeName =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "samvaad-qr";
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${safeName}-qr.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    onNotify("Downloaded QR code PNG");
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[3px] flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share QR code"
    >
      <div
        className="w-full max-w-sm rounded-[24px] bento-card-pure shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center shrink-0">
              <QrCode className="w-4.5 h-4.5 text-sky-600 dark:text-sky-400" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                Share with QR
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {title}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bento-control flex items-center justify-center shrink-0"
            aria-label="Close QR dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 rounded-[20px] bg-white border border-slate-200/70 flex items-center justify-center">
          {dataUrl ? (
            <img
              src={dataUrl}
              alt={`QR code for ${title}`}
              className="w-56 h-56 rounded-lg"
            />
          ) : (
            <div className="w-56 h-56 flex items-center justify-center text-xs text-slate-400">
              Generating QR code...
            </div>
          )}
        </div>

        <div className="px-3 py-2 rounded-xl bento-tip text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
          {url}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="h-9.5 px-3 rounded-full bento-control text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? "Copied" : "Copy URL"}</span>
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={!dataUrl}
            className="h-9.5 px-3 rounded-full bento-cta-dark text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Save PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
