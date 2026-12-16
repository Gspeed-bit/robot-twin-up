import { describe, expect, it } from "vitest";
import { motionAt } from "./motion";
import { LIMITS } from "../src/lib/robot/joints";

describe("simulated motion", () => {
  it("always stays inside the joint limits", () => {
    for (let ms = 0; ms < 120_000; ms += 37) {
      const f = motionAt(ms);
      for (const [joint, [min, max]] of Object.entries(LIMITS)) {
        const v = f[joint as keyof typeof LIMITS];
        expect(v).toBeGreaterThanOrEqual(min);
        expect(v).toBeLessThanOrEqual(max);
      }
    }
  });
  it("stamps each frame with its time", () => {
    expect(motionAt(1234).t).toBe(1234);
  });
});

describe("phase", () => {
  it("shifts the pattern in time and stays inside the limits", () => {
    expect(motionAt(0, 2).base).toBeCloseTo(motionAt(2000).base, 9);
    for (let ms = 0; ms < 60_000; ms += 101) {
      const f = motionAt(ms, 15.1);
      for (const [joint, [min, max]] of Object.entries(LIMITS)) {
        const v = f[joint as keyof typeof LIMITS];
        expect(v).toBeGreaterThanOrEqual(min);
        expect(v).toBeLessThanOrEqual(max);
      }
    }
  });
});
