import { describe, expect, it } from "vitest";
import { fileName, parseRecording, toCSV, toJSON } from "./recordingFile";
import type { Frame } from "./joints";
import { snapshotAt, type CellSnapshot } from "./workcell";

const frames: Frame[] = [
  { t: 0, base: 10, shoulder: 20, elbow: -30, wrist: 0 },
  { t: 33.3333, base: 11.256789, shoulder: 21, elbow: -31, wrist: 5 },
  { t: 66.7, base: 12, shoulder: 22, elbow: -32, wrist: 10 },
];

describe("recording files", () => {
  it("round-trips through JSON", () => {
    const r = parseRecording(toJSON(frames));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.frames).toHaveLength(3);
      expect(r.frames[1].base).toBeCloseTo(11.26, 2); // rounded to 0.01°
      expect(r.frames[1].t).toBeCloseTo(33.3, 1);
    }
  });

  it("round-trips through CSV", () => {
    const csv = toCSV(frames);
    expect(csv.split("\n")[0]).toBe("t,base,shoulder,elbow,wrist");
    const r = parseRecording(csv);
    expect(r.ok && r.frames.map((f) => f.elbow)).toEqual([-30, -31, -32]);
  });

  it("starts imported times at zero", () => {
    const r = parseRecording("t,base,shoulder,elbow\n1700000000000,0,0,0\n1700000000500,1,1,1\n");
    expect(r.ok && r.frames.map((f) => f.t)).toEqual([0, 500]);
    expect(r.ok && r.frames[0].wrist).toBe(0); // optional wrist column
  });

  it("clamps angles past the joint limits", () => {
    const r = parseRecording("t,base,shoulder,elbow,wrist\n0,0,500,0,0\n10,0,0,0,0\n");
    expect(r.ok && r.frames[0].shoulder).toBe(90);
  });

  it("rejects bad files with a reason", () => {
    expect(parseRecording("")).toMatchObject({ ok: false });
    expect(parseRecording("{nope")).toMatchObject({ ok: false, error: "The file isn't valid JSON" });
    expect(parseRecording('{"format":"other"}')).toMatchObject({ ok: false });
    expect(parseRecording("t,base\n0,1\n")).toMatchObject({ ok: false, error: 'The CSV needs a "shoulder" column' });
    expect(parseRecording("t,base,shoulder,elbow\n0,1,2,abc\n5,1,2,3\n")).toMatchObject({ ok: false });
    expect(parseRecording("t,base,shoulder,elbow\n10,0,0,0\n5,0,0,0\n")).toMatchObject({ ok: false });
    expect(parseRecording("t,base,shoulder,elbow\n0,0,0,0\n")).toMatchObject({ ok: false });
  });

  it("names files by date", () => {
    expect(fileName("csv", new Date(2026, 11, 16, 14, 5))).toBe("robot-twin-2026-12-16-1405.csv");
  });
});

describe("gripper and blocks in recordings", () => {
  const frames: Frame[] = [
    { t: 0, base: 0, shoulder: 0, elbow: 0, wrist: 0 },
    { t: 1000, base: 10, shoulder: 0, elbow: 0, wrist: 0 },
  ];
  const cells: CellSnapshot[] = [
    { t: 0, grip: 0, blocks: [{ id: 1, where: "stand", slot: 0, color: "#d97757" }] },
    { t: 500, grip: 1, blocks: [{ id: 1, where: "held", slot: 0, color: "#d97757" }] },
  ];

  it("round-trips through JSON", () => {
    const r = parseRecording(toJSON(frames, cells));
    expect(r.ok && r.cells).toEqual(cells);
  });

  it("still loads version 1 files, which have none", () => {
    const v1 = JSON.stringify({ format: "robot-twin-recording", version: 1, frames });
    const r = parseRecording(v1);
    expect(r.ok && r.cells).toEqual([]);
  });

  it("drops a malformed block track but keeps the arm motion", () => {
    const bad = JSON.parse(toJSON(frames, cells));
    bad.cells[1].blocks[0].where = "on the moon";
    const r = parseRecording(JSON.stringify(bad));
    expect(r.ok).toBe(true);
    expect(r.ok && r.cells).toEqual([]);
    expect(r.ok && r.frames).toHaveLength(2);
  });

  it("finds the snapshot in force at any time", () => {
    expect(snapshotAt(cells, 0)?.grip).toBe(0);
    expect(snapshotAt(cells, 499)?.grip).toBe(0);
    expect(snapshotAt(cells, 500)?.grip).toBe(1);
    expect(snapshotAt(cells, 9999)?.grip).toBe(1);
    expect(snapshotAt([], 10)).toBeNull();
  });
});
