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
  primary: "bg-clay text-white hover:bg-[#c6613f]",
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
