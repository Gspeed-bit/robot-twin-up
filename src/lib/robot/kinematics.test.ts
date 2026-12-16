import { describe, expect, it } from "vitest";
import { ARM, easeInOut, isNearLimit, lerpPose, marginToLimit, nearLimitJoints, sampleAt, tipPosition } from "./kinematics";

const reach = ARM.upperLength + ARM.foreLength;

describe("tipPosition", () => {
  it("points straight up at the zero pose", () => {
    const p = tipPosition({ base: 0, shoulder: 0, elbow: 0, wrist: 0 });
    expect(p.x).toBeCloseTo(0);
    expect(p.y).toBeCloseTo(ARM.shoulderHeight + reach);
    expect(p.z).toBeCloseTo(0);
  });
  it("tips toward -X for a positive shoulder angle", () => {
    const p = tipPosition({ base: 0, shoulder: 90, elbow: 0, wrist: 0 });
    expect(p.x).toBeCloseTo(-reach);
    expect(p.y).toBeCloseTo(ARM.shoulderHeight);
  });
  it("turns the reach with the base", () => {
    const p = tipPosition({ base: 90, shoulder: 90, elbow: 0, wrist: 0 });
    expect(p.x).toBeCloseTo(0);
    expect(p.z).toBeCloseTo(reach);
  });
  it("leaves the tip in place when only the wrist rolls", () => {
    const a = tipPosition({ base: 20, shoulder: 30, elbow: -40, wrist: 0 });
    const b = tipPosition({ base: 20, shoulder: 30, elbow: -40, wrist: 150 });
    expect(b.x).toBeCloseTo(a.x);
    expect(b.y).toBeCloseTo(a.y);
    expect(b.z).toBeCloseTo(a.z);
  });
  it("folds the forearm back with the elbow", () => {
    const p = tipPosition({ base: 0, shoulder: 0, elbow: 90, wrist: 0 });
    expect(p.x).toBeCloseTo(-ARM.foreLength);
    expect(p.y).toBeCloseTo(ARM.shoulderHeight + ARM.upperLength);
  });
});

describe("blending", () => {
  it("lerps a pose", () => {
    expect(lerpPose({ base: 0, shoulder: 10, elbow: -10, wrist: -90 }, { base: 100, shoulder: 30, elbow: 10, wrist: 90 }, 0.5)).toEqual({
      base: 50,
      shoulder: 20,
      elbow: 0,
      wrist: 0,
    });
  });
  it("eases from 0 to 1 symmetrically", () => {
    expect(easeInOut(0)).toBe(0);
    expect(easeInOut(1)).toBe(1);
    expect(easeInOut(0.5)).toBeCloseTo(0.5);
    expect(easeInOut(0.25) + easeInOut(0.75)).toBeCloseTo(1);
  });
});

describe("sampleAt", () => {
  const frames = [
    { t: 0, base: 0, shoulder: 0, elbow: 0, wrist: 0 },
    { t: 100, base: 10, shoulder: 20, elbow: -20, wrist: 0 },
    { t: 200, base: 30, shoulder: 20, elbow: -40, wrist: 0 },
  ];
  it("interpolates between frames", () => {
    expect(sampleAt(frames, 50)).toEqual({ base: 5, shoulder: 10, elbow: -10, wrist: 0 });
    expect(sampleAt(frames, 150)).toEqual({ base: 20, shoulder: 20, elbow: -30, wrist: 0 });
  });
  it("clamps outside the recording", () => {
    expect(sampleAt(frames, -10)).toEqual({ base: 0, shoulder: 0, elbow: 0, wrist: 0 });
    expect(sampleAt(frames, 999)).toEqual({ base: 30, shoulder: 20, elbow: -40, wrist: 0 });
    expect(sampleAt([], 0)).toBeNull();
  });
});

describe("limits", () => {
  it("measures distance to the nearest limit", () => {
    expect(marginToLimit("shoulder", 85)).toBe(5);
    expect(marginToLimit("elbow", -130)).toBe(5);
    expect(marginToLimit("base", 0)).toBe(180);
  });
  it("flags joints within the margin", () => {
    expect(isNearLimit("shoulder", 80)).toBe(true);
    expect(isNearLimit("shoulder", 79)).toBe(false);
    expect(nearLimitJoints({ base: 175, shoulder: 0, elbow: -128, wrist: 0 })).toEqual(["base", "elbow"]);
    expect(nearLimitJoints({ base: 0, shoulder: 0, elbow: 0, wrist: -175 })).toEqual(["wrist"]);
  });
});
