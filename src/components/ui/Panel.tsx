import type { ReactNode } from "react";

/**
 * A titled card. Every block in the right-hand column (and the chart) uses it,
 * so spacing, borders and the serif heading stay consistent in both themes.
 * It's a plain server-safe component: no state, no "use client" needed.
 */
export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: ReactNode;
  /** Optional element on the right of the heading, e.g. a badge or a small button. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`flex flex-col gap-4 rounded-sm border border-sand bg-surface/70 p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)] ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-lg leading-none">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
