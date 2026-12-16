/** Formats milliseconds as m:ss.s, e.g. 65_400 → "1:05.4". Used by the recorder and uptime card. */
export function fmtTime(ms: number) {
  const s = Math.max(0, ms) / 1000;
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toFixed(1).padStart(4, "0")}`;
}
