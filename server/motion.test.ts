import { describe, expect, it } from "vitest";
import { CYCLE_MS, PROGRAM_SPEED, motionAt } from "./motion";
import { MAX_SPEED } from "./controller";
import { JOINT_NAMES, LIMITS } from "../src/lib/robot/joints";
import { graspPosition } from "../src/lib/robot/jog";
import { BOX_CAPACITY, standRest } from "../src/lib/robot/workcell";

const inLimits = (ms: number, phase = 0) => {
  const f = motionAt(ms, phase);
  for (const j of JOINT_NAMES) {
    expect(f[j]).toBeGreaterThanOrEqual(LIMITS[j][0]);
    expect(f[j]).toBeLessThanOrEqual(LIMITS[j][1]);
  }
};

describe("work-cycle program", () => {
  it("always stays inside the joint limits", () => {
    for (let ms = 0; ms < 120_000; ms += 37) inLimits(ms);
  });

  it("stamps each frame with its time", () => {
    expect(motionAt(1234).t).toBe(1234);
  });

  it("never asks a joint to move faster than the controller can follow", () => {
    expect(PROGRAM_SPEED).toBeLessThan(MAX_SPEED);
    const dt = 10;
    for (let ms = 0; ms < 2 * CYCLE_MS + 5000; ms += dt) {
      const a = motionAt(ms);
      const b = motionAt(ms + dt);
      for (const j of JOINT_NAMES) expect((Math.abs(b[j] - a[j]) / dt) * 1000).toBeLessThan(PROGRAM_SPEED + 1);
    }
  });

  it("closes the gripper with the block between the fingers", () => {
    let closing = 0;
    for (let ms = 0; ms < CYCLE_MS; ms += 20) {
      const f = motionAt(ms);
      const prev = motionAt(ms - 20);
      if (f.cell.grip > 0 && prev.cell.grip === 0) {
        closing++;
        const g = graspPosition(f);
        const rest = standRest();
        expect(Math.hypot(g.x - rest.x, g.y - rest.y, g.z - rest.z)).toBeLessThan(0.02);
      }
    }
    expect(closing).toBe(1);
  });

  it("picks, carries and drops one block per cycle", () => {
    const seen = new Set<string>();
    let held = false;
    for (let ms = 0; ms < CYCLE_MS; ms += 20) {
      const c = motionAt(ms).cell;
      seen.add(c.task);
      expect(c.cycle).toBe(0);
      if (c.held) held = true;
      if (held && !c.held) expect(c.boxed).toBe(1); // let go: it's in the box
    }
    expect(held).toBe(true);
    expect(seen).toContain("Picking up a block");
    expect(seen).toContain("Carrying it to the box");
    expect(seen).toContain("Checking the block"); // the first cycle's extra job
    expect(motionAt(CYCLE_MS + 10).cell.cycle).toBe(1);
  });

  it("does a different extra job on alternate cycles", () => {
    const tasks = (from: number, to: number) => {
      const s = new Set<string>();
      for (let ms = from; ms < to; ms += 50) if (motionAt(ms).cell.cycle === 1) s.add(motionAt(ms).cell.task);
      return s;
    };
    const second = tasks(CYCLE_MS, CYCLE_MS * 2.5);
    expect(second).toContain("Inspecting the box");
    expect(second).not.toContain("Checking the block");
  });

  it("swaps the box when it's full", () => {
    // Find the start of cycle 12 (the 13th block): the box starts empty again
    let ms = 0;
    while (motionAt(ms).cell.cycle < BOX_CAPACITY) ms += 200;
    expect(motionAt(ms).cell.boxed).toBe(0);
    expect(motionAt(ms - 200).cell.boxed).toBe(BOX_CAPACITY);
  });

  it("phase shifts the program in time", () => {
    expect(motionAt(0, 2).base).toBeCloseTo(motionAt(2000).base, 9);
    for (let ms = 0; ms < 60_000; ms += 101) inLimits(ms, 15.1);
  });
});
