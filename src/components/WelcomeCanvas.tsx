import { Calendar, FolderOpen, Mail, Plus } from "lucide-react";
import { INDIAN_LANGUAGES, getStarterPrompts } from "../data/languages";
import { SamvaadMark } from "./SamvaadMark";

interface WelcomeCanvasProps {
  language: string;
  onSelectPrompt: (prompt: string) => void;
  googleConnected: boolean;
  isSigningIn: boolean;
  onSignInGoogle: () => void;
  onOpenWorkspace: () => void;
}

export function WelcomeCanvas({
  language,
  onSelectPrompt,
  googleConnected,
  isSigningIn,
  onSignInGoogle,
  onOpenWorkspace,
}: WelcomeCanvasProps) {
  const activeLang = INDIAN_LANGUAGES.find((l) => l.code === language) || INDIAN_LANGUAGES[0];
  const starters = getStarterPrompts(language);

  return (
    <div className="w-full max-w-3xl mx-auto px-2 sm:px-4 flex flex-col items-center justify-center pt-6 sm:pt-10 pb-6 space-y-6">
      <div className="text-center space-y-2.5 max-w-lg">
        <div className="w-12 h-12 rounded-2xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center mx-auto mb-3 shadow-xs">
          <SamvaadMark className="w-7 h-7" />
        </div>
        <h1
          className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
          style={{ fontFamily: "var(--font-display)", textWrap: "balance" }}
        >
          {activeLang.greeting}. How can I help?
        </h1>
        <p className="text-sm sm:text-[15px] text-slate-500 dark:text-slate-400 leading-relaxed">
          Fluent across Indian languages, Hinglish, and regional scripts with live Google Workspace.
        </p>
      </div>

      {/* Integrations Hub Bento Strip (matching reference Integrations Hub tiles) */}
      <div className="w-full p-4 rounded-[22px] bento-card-pure space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-semibold text-slate-900 dark:text-white">
            Integrations Hub
          </span>
          <button
            type="button"
            onClick={googleConnected ? onOpenWorkspace : onSignInGoogle}
            disabled={isSigningIn}
            className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline disabled:opacity-50"
          >
            {googleConnected ? "Manage" : isSigningIn ? "Connecting..." : "Connect"}
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: "Gmail", icon: Mail, tone: "text-rose-500 bg-rose-50 dark:bg-rose-500/15" },
            { label: "Calendar", icon: Calendar, tone: "text-sky-500 bg-sky-50 dark:bg-sky-500/15" },
            { label: "Drive", icon: FolderOpen, tone: "text-emerald-500 bg-emerald-50 dark:bg-emerald-500/15" },
          ].map(({ label, icon: Icon, tone }) => (
            <button
              key={label}
              type="button"
              onClick={googleConnected ? onOpenWorkspace : onSignInGoogle}
              className="h-12 px-3 rounded-2xl bento-control flex items-center gap-2.5 text-left"
            >
              <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${tone}`}>
                <Icon className="w-3.5 h-3.5" />
              </span>
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                {label}
              </span>
            </button>
          ))}
          <button
            type="button"
            onClick={googleConnected ? onOpenWorkspace : onSignInGoogle}
            disabled={isSigningIn}
            className="h-12 px-3 rounded-2xl border border-dashed border-sky-300/90 dark:border-sky-500/35 bg-sky-50/40 dark:bg-sky-500/5 hover:bg-sky-50 dark:hover:bg-sky-500/10 flex items-center justify-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-300 transition-colors disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{googleConnected ? "Open Hub" : "Connect"}</span>
          </button>
        </div>
      </div>

      {/* Starter prompt bento tiles */}
      <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
        {starters.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelectPrompt(item.prompt)}
            className="group text-left p-4 rounded-[20px] bento-card-pure bento-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            <div className="text-[11px] font-medium text-sky-600 dark:text-sky-400 mb-1">
              {item.category}
            </div>
            <div className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug">
              {item.title}
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
