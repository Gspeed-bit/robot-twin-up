import { describe, expect, it } from "vitest";
import { ARM, tipPosition } from "./kinematics";
import { GRASP_LENGTH, solveReach } from "./ik";

const arm = { ...ARM, foreLength: GRASP_LENGTH };

describe("solveReach", () => {
  const targets = [
    { x: 2.3, y: 0.9, z: 1.0 },
    { x: 0.5, y: 0.9, z: -2.45 },
    { x: -1.8, y: 1.5, z: 0.4 },
    { x: 1.2, y: 2.5, z: 1.2 },
  ];
  for (const t of targets) {
    it(`reaches (${t.x}, ${t.y}, ${t.z}) exactly`, () => {
      const pose = solveReach(t);
      expect(pose).not.toBeNull();
      const p = tipPosition(pose!, arm);
      expect(p.x).toBeCloseTo(t.x, 6);
      expect(p.y).toBeCloseTo(t.y, 6);
      expect(p.z).toBeCloseTo(t.z, 6);
    });
  }
  it("keeps the forearm pointing down onto the target", () => {
    const pose = solveReach({ x: 2.3, y: 0.9, z: 1.0 })!;
    expect(pose.elbow).toBeLessThan(0);
    expect(Math.abs(pose.shoulder + pose.elbow)).toBeGreaterThan(90); // forearm below horizontal
  });
  it("can reach down to the floor in front of the robot", () => {
    expect(solveReach({ x: 2.5, y: 0.15, z: 0 })).not.toBeNull();
    expect(solveReach({ x: -1.5, y: 0.15, z: 2.0 })).not.toBeNull();
  });
  it("returns null out of reach", () => {
    expect(solveReach({ x: 10, y: 1, z: 0 })).toBeNull();
  });
  it("passes the wrist through", () => {
    expect(solveReach({ x: 2.3, y: 0.9, z: 1.0 }, 90)!.wrist).toBe(90);
  });
});
