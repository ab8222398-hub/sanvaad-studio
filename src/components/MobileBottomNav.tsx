import {
  AppWindow,
  AudioLines,
  FolderClock,
  Home,
  MessageSquare,
} from "lucide-react";
import type { StudioView } from "../types";

interface MobileBottomNavProps {
  activeView: StudioView;
  syncQueueCount?: number;
  onSelectView: (view: StudioView) => void;
}

const NAV_ITEMS: Array<{
  id: StudioView;
  label: string;
  icon: typeof Home;
  matches: StudioView[];
}> = [
  { id: "overview", label: "Overview", icon: Home, matches: ["overview"] },
  { id: "playground", label: "Chat", icon: MessageSquare, matches: ["playground"] },
  { id: "build", label: "Build", icon: AppWindow, matches: ["build", "website"] },
  { id: "library", label: "Library", icon: FolderClock, matches: ["library"] },
  { id: "voice", label: "Voice", icon: AudioLines, matches: ["voice"] },
];

export function MobileBottomNav({
  activeView,
  syncQueueCount = 0,
  onSelectView,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Primary mobile navigation"
      className="md:hidden shrink-0 border-t border-slate-900/[0.07] dark:border-white/[0.08] bg-white/95 dark:bg-[#0f1724]/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] z-20"
    >
      <div className="grid grid-cols-5 h-14">
        {NAV_ITEMS.map(({ id, label, icon: Icon, matches }) => {
          const active = matches.includes(activeView);
          const showBadge = id === "library" && syncQueueCount > 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectView(id)}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active
                  ? "text-sky-600 dark:text-sky-400"
                  : "text-slate-500 dark:text-slate-400 active:text-slate-900 dark:active:text-white"
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-sky-500 dark:bg-sky-400"
                />
              )}
              <span className="relative">
                <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.2 : 1.9} />
                {showBadge && (
                  <span
                    className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-white text-[9px] font-bold flex items-center justify-center tabular-nums shadow-xs"
                    aria-label={`${syncQueueCount} pending sync`}
                  >
                    {syncQueueCount > 9 ? "9+" : syncQueueCount}
                  </span>
                )}
              </span>
              <span className="leading-none">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
