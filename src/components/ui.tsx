import type { ReactNode } from "react";

export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`flex flex-col gap-4 rounded-2xl border border-sand bg-surface/70 p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)] ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-serif text-lg leading-none">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "ghost" | "primary" | "soft"; active?: boolean };

export function Button({ variant = "ghost", active, className = "", ...rest }: ButtonProps) {
  const styles = {
    ghost: "text-slate ring-1 ring-sand hover:bg-cream hover:text-ink",
    soft: "bg-cream text-ink hover:bg-sand",
    primary: "bg-clay text-white hover:bg-clay-dark",
  }[variant];
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${styles} ${
        active ? "!bg-clay/10 !text-clay-dark !ring-clay/40" : ""
      } ${className}`}
    />
  );
}

export function fmtTime(ms: number) {
  const s = Math.max(0, ms) / 1000;
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}
