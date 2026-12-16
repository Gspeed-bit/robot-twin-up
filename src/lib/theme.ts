/**
 * Theme definitions shared by CSS-free code.
 *
 * Most colours live as CSS variables in globals.css, so Tailwind classes switch
 * automatically. Two things can't read CSS variables: the Recharts SVG and the
 * Babylon.js scene. They take their colours from THEME_COLORS instead.
 */

export type Theme = "light" | "dark";

/** localStorage key that remembers the user's choice. */
export const THEME_KEY = "robot-twin:theme";

/**
 * Tiny script inlined in <head> (see app/layout.tsx). It runs before the first paint,
 * so the page never flashes light before switching to dark. Order of preference:
 * saved choice → operating-system setting → light.
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.dataset.theme=t}catch(e){}})()`;

/** Colours for the chart and the 3D scene, per theme. */
export const THEME_COLORS = {
  light: {
    page: "#faf9f5",
    surface: "#ffffff",
    grid: "#e8e6dc",
    axis: "#b0aea5",
    text: "#5e5d59",
    ink: "#141413",
    floor: "#e8e6dc",
    floorGrid: "#d3cfc1",
    groundLight: "#c9c3b3",
    hemi: 0.75,
    arc: "#b0aea5",
  },
  dark: {
    page: "#1f1e1d",
    surface: "#2a2927",
    grid: "#42413d",
    axis: "#85837c",
    text: "#b0aea5",
    ink: "#f5f4ee",
    floor: "#262523",
    floorGrid: "#3a3935",
    groundLight: "#2f2d2a",
    hemi: 0.6,
    arc: "#85837c",
  },
} satisfies Record<Theme, Record<string, string | number>>;
