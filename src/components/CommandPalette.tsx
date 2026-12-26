import { useEffect, useMemo, useRef, useState } from "react";
import {
  AppWindow,
  AudioLines,
  Columns2,
  Download,
  FolderClock,
  Globe,
  Home,
  LayoutGrid,
  MessageSquare,
  MessageSquarePlus,
  Moon,
  Rocket,
  Search,
  Sun,
} from "lucide-react";
import { APP_TEMPLATES } from "../data/appTemplates";
import { WEBSITE_TEMPLATES } from "../data/websiteTemplates";
import type { BilingualSession, Conversation, GeneratedApp, StudioView, ThemeMode } from "../types";

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: typeof Search;
  keywords?: string;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  conversations: Conversation[];
  bilingualSessions?: BilingualSession[];
  apps: GeneratedApp[];
  theme: ThemeMode;
  onNavigate: (view: StudioView) => void;
  onNewPrompt: () => void;
  onOpenPrompt: (id: string) => void;
  onOpenBilingualChat?: (sessionId?: string) => void;
  onOpenApp: (app: GeneratedApp) => void;
  onToggleTheme: () => void;
  onToggleWorkspace: () => void;
  onBackupNow: () => void;
  onLoadAppTemplate: (templateId: string) => void;
  onLoadWebsiteTemplate: (templateId: string) => void;
}

export function CommandPalette({
  open,
  onClose,
  conversations,
  bilingualSessions = [],
  apps,
  theme,
  onNavigate,
  onNewPrompt,
  onOpenPrompt,
  onOpenBilingualChat,
  onOpenApp,
  onToggleTheme,
  onToggleWorkspace,
  onBackupNow,
  onLoadAppTemplate,
  onLoadWebsiteTemplate,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const list: CommandItem[] = [
      { id: "act-new", group: "Actions", label: "New prompt", subtitle: "Open blank Playground session", icon: MessageSquarePlus, action: onNewPrompt },
      ...(onOpenBilingualChat
        ? [
            {
              id: "act-bilingual",
              group: "Actions",
              label: "Side-by-side bilingual chat",
              subtitle: "Translate & stream in two Indian languages (⌘⇧B)",
              icon: Columns2,
              keywords: "compare dual hindi tamil telugu bengali",
              action: () => onOpenBilingualChat(),
            },
          ]
        : []),
      { id: "act-backup", group: "Actions", label: "Download JSON backup", subtitle: "Save prompts, bilingual chats, voice clips, apps & tests", icon: Download, action: onBackupNow },
      { id: "act-theme", group: "Actions", label: theme === "dark" ? "Switch to light theme" : "Switch to dark theme", icon: theme === "dark" ? Sun : Moon, action: onToggleTheme },
      { id: "act-ws", group: "Actions", label: "Open Google Workspace", subtitle: "Gmail, Calendar & Drive", icon: LayoutGrid, action: onToggleWorkspace },

      { id: "nav-ov", group: "Views", label: "Overview", subtitle: "Live studio bento dashboard", icon: Home, action: () => onNavigate("overview") },
      { id: "nav-pg", group: "Views", label: "Playground", subtitle: "Multilingual chat & compare", icon: MessageSquare, action: () => onNavigate("playground") },
      { id: "nav-app", group: "Views", label: "Build apps", subtitle: "App Builder & instant templates", icon: AppWindow, action: () => onNavigate("build") },
      { id: "nav-web", group: "Views", label: "Build websites", subtitle: "Website Builder & templates", icon: Globe, action: () => onNavigate("website") },
      { id: "nav-lib", group: "Views", label: "My Library", subtitle: "Saved prompts, projects & live URLs", icon: FolderClock, action: () => onNavigate("library") },
      { id: "nav-voice", group: "Views", label: "Voice Studio", subtitle: "TTS tuning, waveform & clip library", icon: AudioLines, action: () => onNavigate("voice") },
    ];

    for (const app of apps.slice(0, 12)) {
      list.push({
        id: `app-${app.id}`,
        group: app.launchedUrl ? "Live & Saved Projects" : "Saved Projects",
        label: app.name,
        subtitle: app.launchedUrl ? `Live · ${app.launchedUrl}` : app.kind === "website" ? "Website" : "Web app",
        icon: app.launchedUrl ? Rocket : app.kind === "website" ? Globe : AppWindow,
        keywords: (app.tags || []).join(" "),
        action: () => onOpenApp(app),
      });
    }

    for (const tpl of APP_TEMPLATES) {
      list.push({
        id: `atpl-${tpl.id}`,
        group: "App Templates",
        label: tpl.name,
        subtitle: tpl.badge,
        icon: AppWindow,
        keywords: tpl.description,
        action: () => onLoadAppTemplate(tpl.id),
      });
    }

    for (const tpl of WEBSITE_TEMPLATES) {
      list.push({
        id: `wtpl-${tpl.id}`,
        group: "Website Templates",
        label: tpl.name,
        subtitle: tpl.badge,
        icon: Globe,
        keywords: tpl.description,
        action: () => onLoadWebsiteTemplate(tpl.id),
      });
    }

    for (const conv of conversations.slice(0, 10)) {
      list.push({
        id: `conv-${conv.id}`,
        group: "Recent Prompts",
        label: conv.title,
        subtitle: `${conv.messages.length} messages`,
        icon: MessageSquare,
        action: () => onOpenPrompt(conv.id),
      });
    }

    if (onOpenBilingualChat) {
      for (const session of bilingualSessions.slice(0, 8)) {
        list.push({
          id: `bi-${session.id}`,
          group: "Bilingual Chats",
          label: session.title,
          subtitle: `${session.langA.toUpperCase()} ⇄ ${session.langB.toUpperCase()} · ${session.turns.length} turns`,
          icon: Columns2,
          action: () => onOpenBilingualChat(session.id),
        });
      }
    }

    return list;
  }, [
    apps,
    bilingualSessions,
    conversations,
    theme,
    onBackupNow,
    onLoadAppTemplate,
    onLoadWebsiteTemplate,
    onNavigate,
    onNewPrompt,
    onOpenApp,
    onOpenBilingualChat,
    onOpenPrompt,
    onToggleTheme,
    onToggleWorkspace,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 16);
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.subtitle || "").toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.keywords || "").toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const runItem = (item?: CommandItem) => {
    if (!item) return;
    onClose();
    item.action();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[3px] flex items-start justify-center pt-[10vh] px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
    >
      <div
        className="w-full max-w-xl rounded-[24px] bento-card-pure shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 h-13 border-b border-slate-900/[0.06] dark:border-white/[0.08]">
          <Search className="w-4 h-4 text-sky-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
              }
              if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(0, i - 1));
              }
              if (e.key === "Enter") {
                e.preventDefault();
                runItem(filtered[activeIndex]);
              }
            }}
            placeholder="Jump to views, prompts, apps, templates, or actions..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <kbd className="text-[10px] font-mono text-slate-400 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.08]">
            Esc
          </kbd>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              No matches for "{query}"
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => runItem(item)}
                  className={`w-full px-3 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors ${
                    selected
                      ? "bento-nav-active"
                      : "hover:bg-sky-50/70 dark:hover:bg-white/[0.04]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-500/15 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {item.label}
                      </div>
                      {item.subtitle && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0 hidden sm:inline">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
