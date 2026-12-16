import type { Theme } from "@/hooks/useTheme";

/** Colours that live outside CSS: the Recharts chart and the Babylon scene. */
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
