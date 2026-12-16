import { describe, expect, it } from "vitest";
import { floorRing, reachProfile } from "./envelope";
import { solveReach } from "./ik";
import { STAND, dropPoint, standRest } from "./workcell";

const profile = reachProfile();

describe("reachProfile", () => {
  it("covers a sensible range of heights", () => {
    expect(profile.length).toBeGreaterThan(20);
    expect(profile[0].y).toBe(0);
  });

  it("agrees with IK at the edges", () => {
    for (const row of profile) {
      expect(solveReach({ x: row.pMax, y: row.y, z: 0 })).not.toBeNull();
      expect(solveReach({ x: row.pMax + 0.01, y: row.y, z: 0 })).toBeNull();
    }
  });

  it("contains the stand and the box drop point", () => {
    const inside = (p: { x: number; y: number; z: number }) => {
      const r = Math.hypot(p.x, p.z);
      const row = profile.reduce((a, b) => (Math.abs(b.y - p.y) < Math.abs(a.y - p.y) ? b : a));
      return r >= row.pMin && r <= row.pMax;
    };
    expect(inside(standRest())).toBe(true);
    expect(inside(dropPoint())).toBe(true);
  });
});

describe("floorRing", () => {
  it("reaches past the stand", () => {
    const ring = floorRing()!;
    expect(ring.outer).toBeGreaterThan(Math.hypot(STAND.x, STAND.z));
    expect(ring.inner).toBeLessThan(ring.outer);
  });
});
