"use client";

/**
 * Which floating panels are open, and which tab each shows. Remembered in
 * localStorage, so the workspace looks the same after a reload.
 * Keyboard: C controls, I insights, G graph, F focus (hide everything / bring it back).
 */
import { useCallback, useEffect, useState } from "react";

export type PanelId = "controls" | "insights" | "graph";
type Layout = { open: Record<PanelId, boolean>; tabs: { controls: string; insights: string } };

const KEY = "robot-twin:layout";
const DEFAULT: Layout = { open: { controls: true, insights: true, graph: true }, tabs: { controls: "joints", insights: "telemetry" } };

export function usePanelLayout() {
  const [layout, setLayout] = useState<Layout>(DEFAULT);
  const [focusSaved, setFocusSaved] = useState<Layout["open"] | null>(null); // what Focus hid, to restore

  // Read the saved layout after mounting (localStorage doesn't exist during prerendering)
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from storage
      if (saved?.open && saved?.tabs) setLayout({ open: { ...DEFAULT.open, ...saved.open }, tabs: { ...DEFAULT.tabs, ...saved.tabs } });
    } catch {
      /* corrupted entry: keep the default */
    }
  }, []);
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(layout));
  }, [layout]);

  const toggle = useCallback((p: PanelId) => setLayout((l) => ({ ...l, open: { ...l.open, [p]: !l.open[p] } })), []);
  const setTab = useCallback(
    (p: "controls" | "insights", tab: string) => setLayout((l) => ({ ...l, tabs: { ...l.tabs, [p]: tab } })),
    [],
  );
  const anyOpen = layout.open.controls || layout.open.insights || layout.open.graph;
  const focus = useCallback(() => {
    if (anyOpen) {
      setFocusSaved(layout.open);
      setLayout((l) => ({ ...l, open: { controls: false, insights: false, graph: false } }));
    } else {
      setLayout((l) => ({ ...l, open: focusSaved ?? DEFAULT.open }));
      setFocusSaved(null);
    }
  }, [anyOpen, layout.open, focusSaved]);

  // Single-letter shortcuts, ignored while typing in a field
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest("input, textarea, select, [contenteditable]")) return;
      const map: Record<string, () => void> = { c: () => toggle("controls"), i: () => toggle("insights"), g: () => toggle("graph"), f: focus };
      const fn = map[e.key.toLowerCase()];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle, focus]);

  return { ...layout, toggle, setTab, focus, focused: !anyOpen };
}
