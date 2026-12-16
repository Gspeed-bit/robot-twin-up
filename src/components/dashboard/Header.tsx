import ThemeToggle from "@/components/ui/ThemeToggle";
import type { Theme } from "@/lib/theme";

/** Top bar: logo, title, interaction hints and the light/dark toggle. */
export default function Header({
  theme,
  onToggleTheme,
  watching = null,
}: {
  theme: Theme;
  onToggleTheme: () => void;
  /** Live mode: the name of the robot being watched. */
  watching?: string | null;
}) {
  return (
    <header className="flex items-center justify-between border-b border-sand px-6 py-4">
      <div className="flex items-center gap-3">
        {/* Logo: a simple robot-arm glyph drawn as an inline SVG */}
        <span aria-hidden className="grid h-8 w-8 place-items-center rounded-sm bg-clay text-white">
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 21h10M9 21v-4L13 8l6 3" />
            <path d="M19 11l1.5-2.5M19 11l2 1.5" />
          </svg>
        </span>
        <h1 className="font-serif text-xl tracking-tight">
          Robot Twin <span className="font-sans text-sm text-slate">· 4-axis arm{watching ? ` · ${watching} (live)` : ""}</span>
        </h1>
      </div>
      <div className="flex items-center gap-4">
        <span className="hidden text-xs text-slate md:inline">Drag or arrow keys to orbit · scroll to zoom · click a joint to inspect it</span>
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />
      </div>
    </header>
  );
}
