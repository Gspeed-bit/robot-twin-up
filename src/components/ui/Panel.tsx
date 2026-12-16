import { createContext, useContext, type ReactNode } from "react";

/**
 * A titled block of controls. Most of the time it sits inside a Drawer (a floating
 * panel over the 3D view) that already draws the frame, so it renders "flat": just a
 * heading and its content, separated from its neighbours by a hairline. Rendered on
 * its own it draws its own card. The Drawer switches it with PanelStyle.Provider, so
 * the dozen components that use Panel didn't need to change.
 */
export const PanelStyle = createContext<"card" | "flat">("card");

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
  const style = useContext(PanelStyle);
  const frame =
    style === "flat"
      ? "border-b border-sand/80 px-5 py-5 last:border-b-0"
      : "rounded-sm border border-sand bg-surface/70 p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]";
  return (
    <section className={`flex flex-col gap-4 ${frame} ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className={style === "flat" ? "text-[13px] font-semibold text-ink" : "font-serif text-lg leading-none"}>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
