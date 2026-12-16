/**
 * Alarm history: every warning the twin raises, kept with a timestamp so it can be
 * counted and charted. In a real plant this is what maintenance looks at first:
 * "the shoulder hit its limit 40 times this shift" points at a bad program or a
 * badly placed part long before anything breaks.
 *
 * Pure functions only (bucketing and counting), so they're easy to test.
 */
export type AlarmKind = "limit" | "collision" | "reach" | "stream";
/** `source` says what raised it: a joint name, "gripper hits the floor", etc. */
export type Alarm = { t: number; kind: AlarmKind; source: string };

export const ALARM_KINDS: AlarmKind[] = ["limit", "collision", "reach", "stream"];

export const ALARM_LABELS: Record<AlarmKind, string> = {
  limit: "Joint limit",
  collision: "Collision",
  reach: "Out of reach",
  stream: "Stream drop",
};

export const ALARM_COLORS: Record<AlarmKind, string> = {
  limit: "#d97757", // clay, like the limit arcs
  collision: "#c2392e", // the collision red
  reach: "#6a9bcc", // sky, like the reach envelope
  stream: "#b0aea5", // stone
};

export type AlarmBucket = { start: number; label: string } & Record<AlarmKind, number>;

/**
 * Counts alarms per kind in fixed time buckets ending at `now`, oldest first.
 * The default is the last 10 minutes in 1-minute buckets. Older alarms are left out.
 */
export function bucketAlarms(alarms: Alarm[], now: number, bucketMs = 60_000, buckets = 10): AlarmBucket[] {
  const first = now - bucketMs * buckets;
  const rows: AlarmBucket[] = Array.from({ length: buckets }, (_, i) => ({
    start: first + i * bucketMs,
    label: i === buckets - 1 ? "now" : `−${((buckets - 1 - i) * bucketMs) / 60_000}m`,
    limit: 0,
    collision: 0,
    reach: 0,
    stream: 0,
  }));
  for (const a of alarms) {
    const i = Math.floor((a.t - first) / bucketMs);
    if (i >= 0 && i < buckets) rows[i][a.kind]++;
    else if (i === buckets && a.t <= now) rows[buckets - 1][a.kind]++; // exactly at `now`
  }
  return rows;
}

/** Total per kind, for the summary chips. */
export function countByKind(alarms: Alarm[]): Record<AlarmKind, number> {
  const out: Record<AlarmKind, number> = { limit: 0, collision: 0, reach: 0, stream: 0 };
  for (const a of alarms) out[a.kind]++;
  return out;
}

/** The source that raised the most alarms ("shoulder", 12), or null if there are none. */
export function topSource(alarms: Alarm[]): { source: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const a of alarms) counts.set(a.source, (counts.get(a.source) ?? 0) + 1);
  let best: { source: string; count: number } | null = null;
  for (const [source, count] of counts) if (!best || count > best.count) best = { source, count };
  return best;
}
