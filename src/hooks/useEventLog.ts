"use client";

/**
 * Event log state: a capped, newest-first list of timestamped entries.
 * `log` is memoised with useCallback so components and effects can depend on it
 * without re-running every render.
 */
import { useCallback, useState } from "react";

export type LogKind = "info" | "success" | "warn";
export type LogEntry = { id: number; t: number; kind: LogKind; text: string };

let nextId = 1;

export function useEventLog(max = 100) {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const log = useCallback(
    (text: string, kind: LogKind = "info") =>
      setEntries((e) => [{ id: nextId++, t: Date.now(), kind, text }, ...e].slice(0, max)),
    [max],
  );
  const clear = useCallback(() => setEntries([]), []);
  return { entries, log, clear };
}
