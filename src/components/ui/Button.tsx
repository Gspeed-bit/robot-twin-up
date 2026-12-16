import type { ButtonHTMLAttributes } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** ghost = outlined (default), soft = filled neutral, primary = clay accent. */
  variant?: "ghost" | "primary" | "soft";
  /** Highlights the button, e.g. the preset pose that is currently running. */
  active?: boolean;
};

const VARIANTS = {
  ghost: "text-slate ring-1 ring-sand hover:bg-cream hover:text-ink",
  soft: "bg-cream text-ink hover:bg-sand",
  // clay-dark rather than clay: white on #d97757 is only 3.1:1, below the 4.5:1 WCAG AA needs
  primary: "bg-[#ad4e2b] text-white hover:bg-[#9a4425]",
};

/** The one button style used across the app. Passes every native button prop through. */
export function Button({ variant = "ghost", active, className = "", ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center gap-1.5 rounded-sm px-3 py-1.5 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
        VARIANTS[variant]
      } ${active ? "!bg-clay/10 !text-clay-dark !ring-clay/40" : ""} ${className}`}
    />
  );
}
