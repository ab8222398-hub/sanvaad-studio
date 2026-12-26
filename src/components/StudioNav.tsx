import {
  Activity,
  AppWindow,
  AudioLines,
  FolderClock,
  Globe,
  Home,
  LayoutGrid,
  MessageSquarePlus,
  Moon,
  PanelLeftClose,
  Plus,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import type { Conversation, StudioView, ThemeMode } from "../types";
import { SamvaadMark } from "./SamvaadMark";

interface StudioNavProps {
  activeView: StudioView;
  conversations: Conversation[];
  appCount: number;
  websiteCount: number;
  activeId: string | null;
  open: boolean;
  workspaceOpen: boolean;
  googleConnected: boolean;
  theme: ThemeMode;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
  onSelectView: (view: StudioView) => void;
  onNewPrompt: () => void;
  onSelectChat: (id: string) => void;
  onToggleWorkspace: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

export function StudioNav({
  activeView,
  conversations,
  appCount,
  websiteCount,
  activeId,
  open,
  workspaceOpen,
  googleConnected,
  theme,
  onCloseMobile,
  onToggleCollapse,
  onSelectView,
  onNewPrompt,
  onSelectChat,
  onToggleWorkspace,
  onToggleTheme,
  onOpenSettings,
}: StudioNavProps) {
  const recent = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);

  return (
    <>
      {open && (
        <div
          className="fixed inset-0 bg-slate-900/35 backdrop-blur-[2px] z-30 md:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed md:static inset-y-0 left-0 z-40 flex flex-col w-[244px] shrink-0 bento-sidebar md:rounded-[24px] transition-transform duration-200 ease-out overflow-hidden ${
          open ? "translate-x-0" : "-translate-x-full md:hidden"
        }`}
        aria-label="Studio navigation"
      >
        {/* Brand header */}
        <div className="h-[60px] px-4 flex items-center justify-between border-b border-slate-900/[0.06] dark:border-white/[0.07] shrink-0">
          <button
            type="button"
            onClick={() => {
              onSelectView("playground");
              onNewPrompt();
              onCloseMobile();
            }}
            className="flex items-center gap-2.5 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40"
          >
            <SamvaadMark className="w-7 h-7 shrink-0" />
            <span
              className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Samvaad Studio
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleCollapse();
              onCloseMobile();
            }}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-sky-50 dark:hover:bg-white/[0.06] transition-colors"
            aria-label="Collapse navigation"
          >
            <PanelLeftClose className="w-4 h-4 hidden md:block" />
            <X className="w-4 h-4 md:hidden" />
          </button>
        </div>

        {/* Jet-black signature primary CTA pill */}
        <div className="px-3.5 pt-3.5 pb-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              onSelectView("playground");
              onNewPrompt();
              onCloseMobile();
            }}
            className="w-full h-10 px-4 flex items-center justify-center gap-2 rounded-full bento-cta-dark text-xs font-semibold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Create prompt</span>
          </button>
        </div>

        {/* Primary studio sections */}
        <nav className="px-3 pt-1.5 space-y-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              onSelectView("overview");
              onCloseMobile();
            }}
            className={`w-full h-9.5 px-3 flex items-center gap-2.5 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
              activeView === "overview"
                ? "bento-nav-active"
                : "text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Home className={`w-4 h-4 shrink-0 ${activeView === "overview" ? "text-sky-600 dark:text-sky-300" : "text-slate-400"}`} />
            <span>Overview</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectView("playground");
              onCloseMobile();
            }}
            className={`w-full h-9.5 px-3 flex items-center gap-2.5 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
              activeView === "playground"
                ? "bento-nav-active"
                : "text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <MessageSquarePlus className={`w-4 h-4 shrink-0 ${activeView === "playground" ? "text-sky-600 dark:text-sky-300" : "text-slate-400"}`} />
            <span>Playground</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectView("build");
              onCloseMobile();
            }}
            className={`w-full h-9.5 px-3 flex items-center justify-between gap-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
              activeView === "build"
                ? "bento-nav-active"
                : "text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <AppWindow className={`w-4 h-4 shrink-0 ${activeView === "build" ? "text-sky-600 dark:text-sky-300" : "text-slate-400"}`} />
              <span>Build apps</span>
            </span>
            {appCount > 0 && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                {appCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectView("website");
              onCloseMobile();
            }}
            className={`w-full h-9.5 px-3 flex items-center justify-between gap-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
              activeView === "website"
                ? "bento-nav-active"
                : "text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Globe className={`w-4 h-4 shrink-0 ${activeView === "website" ? "text-sky-600 dark:text-sky-300" : "text-slate-400"}`} />
              <span>Build websites</span>
            </span>
            {websiteCount > 0 && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                {websiteCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectView("library");
              onCloseMobile();
            }}
            className={`w-full h-9.5 px-3 flex items-center justify-between gap-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
              activeView === "library"
                ? "bento-nav-active"
                : "text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <FolderClock className={`w-4 h-4 shrink-0 ${activeView === "library" ? "text-sky-600 dark:text-sky-300" : "text-slate-400"}`} />
              <span>My Library</span>
            </span>
            {conversations.length > 0 && (
              <span className="text-[11px] text-slate-400 tabular-nums">
                {conversations.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectView("voice");
              onCloseMobile();
            }}
            className={`w-full h-9.5 px-3 flex items-center gap-2.5 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
              activeView === "voice"
                ? "bento-nav-active"
                : "text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <AudioLines className={`w-4 h-4 shrink-0 ${activeView === "voice" ? "text-sky-600 dark:text-sky-300" : "text-slate-400"}`} />
            <span>Voice Studio</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectView("usage");
              onCloseMobile();
            }}
            className={`w-full h-9.5 px-3 flex items-center gap-2.5 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
              activeView === "usage"
                ? "bento-nav-active"
                : "text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <Activity className={`w-4 h-4 shrink-0 ${activeView === "usage" ? "text-sky-600 dark:text-sky-300" : "text-slate-400"}`} />
            <span>Usage & Limits</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onToggleWorkspace();
              onCloseMobile();
            }}
            className={`w-full h-9.5 px-3 flex items-center justify-between gap-2 rounded-xl text-[13px] font-medium transition-colors whitespace-nowrap ${
              workspaceOpen
                ? "bento-nav-active"
                : "text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <span className="flex items-center gap-2.5">
              <LayoutGrid className={`w-4 h-4 shrink-0 ${workspaceOpen ? "text-sky-600 dark:text-sky-300" : "text-slate-400"}`} />
              <span>Google Apps</span>
            </span>
            {googleConnected && (
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                On
              </span>
            )}
          </button>
        </nav>

        {/* Recent prompts */}
        <div className="flex-1 overflow-y-auto px-3 pt-5 pb-3">
          {recent.length > 0 && (
            <>
              <div className="px-2.5 pb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                Recent prompts
              </div>
              <div className="space-y-0.5">
                {recent.map((conv) => {
                  const active = activeView === "playground" && conv.id === activeId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        onSelectChat(conv.id);
                        onSelectView("playground");
                        onCloseMobile();
                      }}
                      className={`w-full h-8 px-2.5 rounded-lg text-left text-xs truncate transition-colors ${
                        active
                          ? "bg-white dark:bg-white/[0.08] text-slate-900 dark:text-white font-medium shadow-xs"
                          : "text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-sky-50/70 dark:hover:bg-white/[0.04]"
                      }`}
                    >
                      {conv.title}
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* High-contrast obsidian callout card when Google Workspace is disconnected */}
        {!googleConnected && (
          <div className="px-3 pb-3 shrink-0">
            <div className="p-3.5 rounded-[18px] bento-obsidian space-y-2.5">
              <div className="text-xs font-semibold text-white">
                Google Workspace
              </div>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Bring Gmail, Calendar &amp; Drive right into your daily workflow.
              </p>
              <button
                type="button"
                onClick={() => {
                  onToggleWorkspace();
                  onCloseMobile();
                }}
                className="w-full h-8 px-3 rounded-full bg-sky-500 hover:bg-sky-400 text-slate-950 text-[11px] font-semibold transition-colors"
              >
                Connect now
              </button>
            </div>
          </div>
        )}

        {/* Footer utilities */}
        <div className="p-3 border-t border-slate-900/[0.06] dark:border-white/[0.07] space-y-0.5 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="w-full h-9 px-2.5 flex items-center gap-2.5 rounded-xl text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {theme === "dark" ? (
              <Sun className="w-4 h-4 text-sky-400" />
            ) : (
              <Moon className="w-4 h-4 text-slate-500" />
            )}
            <span>{theme === "dark" ? "Light theme" : "Dark theme"}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full h-9 px-2.5 flex items-center gap-2.5 rounded-xl text-[13px] font-medium text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-white/[0.05] hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4 text-slate-400" />
            <span>Preferences</span>
          </button>
        </div>
      </aside>
    </>
  );
}
