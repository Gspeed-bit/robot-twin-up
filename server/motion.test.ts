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
