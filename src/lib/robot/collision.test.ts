import { describe, expect, it } from "vitest";
import { findCollisions } from "./collision";
import { solveReach } from "./ik";
import { PRESETS } from "./poses";
import { dropPoint, standRest } from "./workcell";

describe("findCollisions", () => {
  it("finds nothing in any built-in pose", () => {
    for (const p of PRESETS) for (const step of p.steps) expect(findCollisions(step), p.name).toEqual([]);
  });

  it("finds nothing along the pick & place waypoints", () => {
    const rest = standRest();
    const waypoints = [
      solveReach({ ...rest, y: rest.y + 0.6 }, 90)!,
      solveReach(rest, 90)!, // fingers around the block on the stand: close, but not touching
      solveReach(dropPoint(), 90)!,
    ];
    for (const w of waypoints) expect(findCollisions(w)).toEqual([]);
  });

  it("flags the gripper going through the floor", () => {
    const hits = findCollisions({ base: 0, shoulder: -60, elbow: -110, wrist: 0 });
    expect(hits).toContainEqual({ part: "gripper", obstacle: "floor" });
  });

  it("flags the arm swinging into the stand", () => {
    // Aim the grasp point at the middle of the stand's side
    const pose = solveReach({ x: 2.3, y: 0.4, z: 1.0 })!;
    expect(findCollisions(pose).some((h) => h.obstacle === "stand")).toBe(true);
  });

  it("flags the gripper inside the box wall", () => {
    const pose = solveReach({ x: 0.5, y: 0.2, z: -2.45 + 0.35 })!; // on the near wall
    expect(findCollisions(pose).some((h) => h.obstacle === "box")).toBe(true);
  });
});

describe("simulated live stream", () => {
  it("never collides over ten minutes of motion", async () => {
    const { motionAt } = await import("../../../server/motion");
    for (let ms = 0; ms < 600_000; ms += 33) expect(findCollisions(motionAt(ms))).toEqual([]);
  });
});
