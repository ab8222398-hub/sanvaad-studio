import { useState } from "react";
import { Download, Share, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`${
          compact ? "h-8 px-2.5 text-[11px]" : "h-9 px-3 text-xs"
        } rounded-full bento-control font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0`}
        title="Install Samvaad Studio as an app"
      >
        <Download className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
        <span className={compact ? "hidden sm:inline" : ""}>Install</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${
            compact ? "h-8 px-2.5 text-[11px]" : "h-9 px-3 text-xs"
          } rounded-full bento-control font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0`}
          title="Add Samvaad Studio to Home Screen"
        >
          <Share className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
          <span className={compact ? "hidden sm:inline" : ""}>Install</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[2px] flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
            role="dialog"
            aria-modal="true"
            aria-label="Install Samvaad on iPhone or iPad"
          >
            <div
              className="w-full max-w-sm rounded-[24px] bento-card-pure p-5 shadow-2xl space-y-3"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Install on iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong>Add to Home Screen</strong>.
                <br />
                3. Open Samvaad Studio offline anytime from your home screen.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full h-9 rounded-full bento-cta-dark text-xs font-semibold"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
