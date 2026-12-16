"use client";
import { useCallback, useSyncExternalStore } from "react";
import { THEME_KEY, type Theme } from "@/lib/theme";

/*
 * The source of truth for the theme is the `data-theme` attribute on <html>,
 * which the inline script in layout.tsx sets before React loads.
 * useSyncExternalStore subscribes to that attribute (via a MutationObserver), so
 * every component re-renders when it changes, and the server render safely
 * assumes "light" without a hydration mismatch.
 */

const read = (): Theme => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

function subscribe(onChange: () => void) {
  const mo = new MutationObserver(onChange);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  return () => mo.disconnect();
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => "light" as Theme);

  const setTheme = useCallback((t: Theme) => {
    document.documentElement.dataset.theme = t; // CSS variables switch instantly
    try {
      localStorage.setItem(THEME_KEY, t); // remembered for the next visit
    } catch {
      // Private mode or storage disabled: the theme still works for this visit
    }
  }, []);

  const toggle = useCallback(() => setTheme(read() === "dark" ? "light" : "dark"), [setTheme]);
  return { theme, setTheme, toggle };
}
