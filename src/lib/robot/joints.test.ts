import { describe, expect, it } from "vitest";
import { clamp, clampJoints, LIMITS, parseFrame, pushFrame, toRad, type Frame } from "./joints";

describe("toRad", () => {
  it("converts common angles", () => {
    expect(toRad(0)).toBe(0);
    expect(toRad(180)).toBeCloseTo(Math.PI);
    expect(toRad(90)).toBeCloseTo(Math.PI / 2);
    expect(toRad(-45)).toBeCloseTo(-Math.PI / 4);
  });
});

describe("clamp", () => {
  it("keeps values inside the limits unchanged", () => {
    expect(clamp("shoulder", 30)).toBe(30);
  });
  it("clamps to the min and max of each joint", () => {
    for (const [joint, [min, max]] of Object.entries(LIMITS)) {
      expect(clamp(joint as keyof typeof LIMITS, min - 50)).toBe(min);
      expect(clamp(joint as keyof typeof LIMITS, max + 50)).toBe(max);
    }
  });
  it("clamps a whole pose", () => {
    expect(clampJoints({ base: 999, shoulder: -999, elbow: 10, wrist: -400 })).toEqual({ base: 180, shoulder: -90, elbow: 10, wrist: -180 });
  });
});

describe("parseFrame", () => {
  it("parses and clamps a JSON frame", () => {
    expect(parseFrame('{"t":1,"base":10,"shoulder":200,"elbow":-5,"wrist":45}')).toEqual({ t: 1, base: 10, shoulder: 90, elbow: -5, wrist: 45 });
  });
  it("defaults a missing wrist to 0 for three-joint streams", () => {
    expect(parseFrame('{"t":1,"base":10,"shoulder":20,"elbow":-5}')).toEqual({ t: 1, base: 10, shoulder: 20, elbow: -5, wrist: 0 });
  });
  it("rejects a wrist that is not a number", () => {
    expect(parseFrame('{"base":1,"shoulder":2,"elbow":3,"wrist":"x"}')).toBeNull();
  });
  it("rejects bad input", () => {
    expect(parseFrame("not json")).toBeNull();
    expect(parseFrame('{"base":1,"shoulder":2}')).toBeNull();
    expect(parseFrame({ base: "1", shoulder: 2, elbow: 3, wrist: 0 })).toBeNull();
    expect(parseFrame(null)).toBeNull();
  });
});

describe("pushFrame", () => {
  const f = (t: number): Frame => ({ t, base: 0, shoulder: 0, elbow: 0, wrist: 0 });
  it("drops frames older than the window", () => {
    let buf: Frame[] = [];
    for (let t = 0; t <= 20_000; t += 1000) buf = pushFrame(buf, f(t));
    expect(buf[0].t).toBe(10_000);
    expect(buf.at(-1)!.t).toBe(20_000);
    expect(buf).toHaveLength(11);
  });
  it("does not mutate the input", () => {
    const buf = [f(0)];
    pushFrame(buf, f(1));
    expect(buf).toHaveLength(1);
  });
});
