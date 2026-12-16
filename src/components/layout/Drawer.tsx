"use client";

/**
 * A floating panel over the 3D view, with tabs along its top edge.
 * Tabs follow the WAI-ARIA pattern: one Tab stop for the list, arrow keys move
 * between tabs, and each tab controls the panel below it.
 * Only the active tab's content is mounted, which keeps hidden charts from rendering.
 */
import { useId, useRef, type ReactNode } from "react";
import { PanelStyle } from "@/components/ui/Panel";

export type DrawerTab = { id: string; label: string; badge?: ReactNode; content: ReactNode };

type Props = {
  label: string; // accessible name, e.g. "Controls"
  tabs: DrawerTab[];
  active: string;
  onChange: (id: string) => void;
  onClose: () => void;
  className?: string;
};

export default function Drawer({ label, tabs, active, onChange, onClose, className = "" }: Props) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const current = tabs.find((t) => t.id === active) ?? tabs[0];

  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === current.id);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = tabs[(i + step + tabs.length) % tabs.length];
    onChange(next.id);
    list.current?.querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  };

  return (
    <aside
      aria-label={label}
      className={`pointer-events-auto flex min-h-0 flex-col overflow-hidden rounded-md border border-sand bg-surface/95 shadow-[0_12px_40px_-12px_rgba(20,20,19,0.25)] backdrop-blur-md ${className}`}
    >
      <div className="flex items-center gap-1 border-b border-sand px-2">
        {/* Tabs scroll sideways if the panel is ever too narrow, without showing a scrollbar */}
        <div ref={list} role="tablist" aria-label={label} onKeyDown={onKey} className="flex min-w-0 flex-1 gap-0.5 overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
          {tabs.map((t) => {
            const on = t.id === current.id;
            return (
              <button
                key={t.id}
                data-tab={t.id}
                role="tab"
                id={`${id}-${t.id}`}
                aria-selected={on}
                aria-controls={`${id}-panel`}
                tabIndex={on ? 0 : -1}
                onClick={() => onChange(t.id)}
                className={`relative flex shrink-0 items-center gap-1.5 px-2.5 py-3 text-[13px] transition-colors ${
                  on ? "text-ink" : "text-slate hover:text-ink"
                }`}
              >
                {t.label}
                {t.badge}
                {/* active indicator: a short clay bar on the drawer's edge */}
                <span className={`absolute inset-x-2.5 bottom-0 h-0.5 ${on ? "bg-clay" : "bg-transparent"}`} />
              </button>
            );
          })}
        </div>
        <button
          onClick={onClose}
          aria-label={`Hide ${label.toLowerCase()}`}
          title={`Hide ${label.toLowerCase()}`}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-sm text-stone hover:bg-cream hover:text-ink"
        >
          <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>
      <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-${current.id}`} className="min-h-0 flex-1 overflow-y-auto">
        <PanelStyle.Provider value="flat">{current.content}</PanelStyle.Provider>
      </div>
    </aside>
  );
}
