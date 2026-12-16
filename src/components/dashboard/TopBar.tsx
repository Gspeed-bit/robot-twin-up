"use client";

/**
 * The bar floating along the top of the 3D view: name and what you're looking at,
 * the panel switches (with their keyboard shortcuts), and the theme toggle.
 */
import type { ReactNode } from "react";
import ThemeToggle from "@/components/ui/ThemeToggle";
import type { PanelId } from "@/hooks/usePanelLayout";
import type { Theme } from "@/lib/theme";

type Props = {
  theme: Theme;
  onToggleTheme: () => void;
  /** e.g. "Manual control" or "Cell 2, live" */
  context: string;
  open: Record<PanelId, boolean>;
  onToggle: (p: PanelId) => void;
  focused: boolean;
  onFocus: () => void;
  /** Camera and overlay buttons, rendered on the right. */
  sceneTools: ReactNode;
};

const SWITCHES: { id: PanelId; label: string; key: string }[] = [
  { id: "controls", label: "Controls", key: "C" },
  { id: "graph", label: "Graph", key: "G" },
  { id: "insights", label: "Insights", key: "I" },
];

export default function TopBar({ theme, onToggleTheme, context, open, onToggle, focused, onFocus, sceneTools }: Props) {
  return (
    <header className="pointer-events-auto flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md border border-sand bg-surface/95 px-3 py-2 shadow-[0_12px_40px_-12px_rgba(20,20,19,0.25)] backdrop-blur-md">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-sm bg-clay text-white">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 21h10M9 21v-4L13 8l6 3" />
            <path d="M19 11l1.5-2.5M19 11l2 1.5" />
          </svg>
        </span>
        <h1 className="flex min-w-0 items-baseline gap-2 whitespace-nowrap">
          <span className="font-serif text-[19px] tracking-tight">Robot Twin</span>
          <span className="truncate text-[13px] text-slate">{context}</span>
        </h1>
      </div>

      {/* Panel switches: a toolbar of toggle buttons, each with its shortcut key */}
      <div role="toolbar" aria-label="Panels" className="flex items-center gap-1 lg:mx-auto">
        {SWITCHES.map((s) => (
          <button
            key={s.id}
            onClick={() => onToggle(s.id)}
            aria-pressed={open[s.id]}
            aria-keyshortcuts={s.key}
            title={`${open[s.id] ? "Hide" : "Show"} ${s.label.toLowerCase()} (${s.key})`}
            className={`flex items-center gap-2 rounded-sm px-2.5 py-1.5 text-[13px] transition-colors ${
              open[s.id] ? "bg-cream text-ink" : "text-slate hover:text-ink"
            }`}
          >
            {s.label}
            <kbd className="hidden lg:inline rounded-[2px] border border-sand px-1 font-sans text-[10px] leading-4 text-stone">{s.key}</kbd>
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-sand" aria-hidden />
        <button
          onClick={onFocus}
          aria-pressed={focused}
          aria-keyshortcuts="F"
          title={focused ? "Bring the panels back (F)" : "Hide every panel and look at the arm (F)"}
          className={`flex items-center gap-2 rounded-sm px-2.5 py-1.5 text-[13px] transition-colors ${
            focused ? "bg-clay/10 text-clay-dark" : "text-slate hover:text-ink"
          }`}
        >
          Focus
          <kbd className="hidden lg:inline rounded-[2px] border border-sand px-1 font-sans text-[10px] leading-4 text-stone">F</kbd>
        </button>
      </div>

      <div className="flex items-center gap-2">
        {sceneTools}
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
    </header>
  );
}
