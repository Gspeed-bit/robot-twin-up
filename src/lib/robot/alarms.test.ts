import { describe, expect, it } from "vitest";
import { bucketAlarms, countByKind, topSource, type Alarm } from "./alarms";

const now = 1_000_000;
const alarms: Alarm[] = [
  { t: now - 30_000, kind: "limit", source: "shoulder" }, // this minute
  { t: now - 10_000, kind: "limit", source: "shoulder" },
  { t: now - 90_000, kind: "collision", source: "gripper hits the floor" }, // one minute ago
  { t: now - 9.5 * 60_000, kind: "reach", source: "click to reach" }, // oldest bucket
  { t: now - 20 * 60_000, kind: "stream", source: "stream" }, // too old
];

describe("bucketAlarms", () => {
  const rows = bucketAlarms(alarms, now);
  it("makes 10 one-minute buckets, oldest first", () => {
    expect(rows).toHaveLength(10);
    expect(rows[0].label).toBe("−9m");
    expect(rows[9].label).toBe("now");
  });
  it("puts each alarm in its minute", () => {
    expect(rows[9].limit).toBe(2);
    expect(rows[8].collision).toBe(1);
    expect(rows[0].reach).toBe(1);
  });
  it("drops alarms older than the window", () => {
    expect(rows.reduce((n, r) => n + r.stream, 0)).toBe(0);
  });
});

describe("counts", () => {
  it("totals per kind", () => {
    expect(countByKind(alarms)).toEqual({ limit: 2, collision: 1, reach: 1, stream: 1 });
  });
  it("finds the noisiest source", () => {
    expect(topSource(alarms)).toEqual({ source: "shoulder", count: 2 });
    expect(topSource([])).toBeNull();
  });
});
