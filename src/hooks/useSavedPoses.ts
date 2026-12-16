"use client";
import { useCallback, useSyncExternalStore } from "react";
import type { Joints } from "@/lib/joints";
import type { SavedPose } from "@/lib/poses";

const KEY = "robot-twin:poses";
const EMPTY: SavedPose[] = [];
let cache: { raw: string | null; value: SavedPose[] } = { raw: null, value: EMPTY };
const listeners = new Set<() => void>();

function read(): SavedPose[] {
  const raw = localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    try {
      const list = raw ? (JSON.parse(raw) as SavedPose[]) : EMPTY;
      // Poses saved before the wrist joint existed get a neutral wrist
      cache = { raw, value: list.map((p) => ({ ...p, pose: { ...p.pose, wrist: p.pose.wrist ?? 0 } })) };
    } catch {
      cache = { raw, value: EMPTY };
    }
  }
  return cache.value;
}

function write(list: SavedPose[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** Poses the user saved, kept in localStorage. */
export function useSavedPoses() {
  const poses = useSyncExternalStore(subscribe, read, () => EMPTY);
  const save = useCallback((name: string, pose: Joints) => {
    const rounded = {
      base: Math.round(pose.base),
      shoulder: Math.round(pose.shoulder),
      elbow: Math.round(pose.elbow),
      wrist: Math.round(pose.wrist),
    };
    write([...read(), { id: crypto.randomUUID(), name, pose: rounded }]);
  }, []);
  const remove = useCallback((id: string) => write(read().filter((p) => p.id !== id)), []);
  return { poses, save, remove };
}
