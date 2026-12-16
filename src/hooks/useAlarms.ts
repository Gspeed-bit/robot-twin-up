"use client";

/**
 * Alarm history state: a list of timestamped alarms for the session.
 * Capped so a long session in a bad pose can't grow memory without limit.
 */
import { useCallback, useState } from "react";
import type { Alarm, AlarmKind } from "@/lib/robot/alarms";

export function useAlarms(max = 2000) {
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const raise = useCallback(
    (kind: AlarmKind, source: string) => setAlarms((a) => [...a, { t: Date.now(), kind, source }].slice(-max)),
    [max],
  );
  const clear = useCallback(() => setAlarms([]), []);
  return { alarms, raise, clear };
}
