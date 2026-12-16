import { describe, expect, it } from "vitest";
import { axisDelta, cartesianPath, graspPosition } from "./jog";
import { solveReach } from "./ik";

// Start from an IK pose so the arm is already in the "elbow up" shape the jog uses
const start = solveReach({ x: 2.0, y: 1.2, z: 0.5 })!;

describe("cartesianPath", () => {
  it("ends exactly at start + delta", () => {
    const path = cartesianPath(start, axisDelta("x", 1, 0.3))!;
    expect(path).not.toBeNull();
    const end = graspPosition(path[path.length - 1]);
    expect(end.x).toBeCloseTo(2.3, 6);
    expect(end.y).toBeCloseTo(1.2, 6);
    expect(end.z).toBeCloseTo(0.5, 6);
  });

  it("keeps every step on the straight line", () => {
    const path = cartesianPath(start, axisDelta("y", -1, 0.5))!;
    for (const pose of path) {
      const p = graspPosition(pose);
      expect(p.x).toBeCloseTo(2.0, 6); // only Y changes
      expect(p.z).toBeCloseTo(0.5, 6);
    }
    expect(graspPosition(path[path.length - 1]).y).toBeCloseTo(0.7, 6);
  });

  it("keeps the wrist angle", () => {
    const path = cartesianPath({ ...start, wrist: 45 }, axisDelta("z", 1, 0.2))!;
    expect(path.every((p) => p.wrist === 45)).toBe(true);
  });

  it("refuses moves that leave the workspace", () => {
    expect(cartesianPath(start, axisDelta("x", 1, 5))).toBeNull();
  });

  it("refuses moves through the floor", () => {
    expect(cartesianPath(start, axisDelta("y", -1, 1.5))).toBeNull();
  });
});

describe("cartesianPath from straight up", () => {
  it("doesn't spin the base when moving along the base axis", () => {
    const up = { base: 40, shoulder: 0, elbow: 0, wrist: 0 };
    const path = cartesianPath(up, axisDelta("y", -1, 0.5))!;
    expect(path).not.toBeNull();
    expect(path.every((p) => p.base === 40)).toBe(true);
  });
});
