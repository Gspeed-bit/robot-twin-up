/**
 * Cartesian jog: move the gripper in a straight line along X, Y or Z.
 *
 * Industrial teach pendants have two jog modes. "Joint jog" turns one motor
 * (that's what the sliders do). "Cartesian jog" moves the tool along a world
 * axis, so every joint has to move together. We do it the way a real
 * controller does: split the straight line into small steps, solve inverse
 * kinematics at each step, and play the resulting joint poses back to back.
 * If any step has no solution (out of reach or past a joint limit), the whole
 * move is refused, so the arm never stops halfway.
 */
import { ARM, tipPosition, type Vec3 } from "./kinematics";
import { GRASP_LENGTH, solveReach } from "./ik";
import type { Joints } from "./joints";

export type Axis = "x" | "y" | "z";

/** Same geometry as the IK solver, so FK and IK agree on where "the gripper" is. */
const GRASP_ARM = { ...ARM, foreLength: GRASP_LENGTH };

/** The grasp point (middle of the gripper pads) for a pose. */
export const graspPosition = (j: Joints): Vec3 => tipPosition(j, GRASP_ARM);

/** Biggest base swing allowed between two neighbouring steps (degrees). A bigger jump
 *  means the line passes right over the base axis, where the arm would have to spin. */
const MAX_BASE_STEP = 45;

/**
 * Joint poses that move the grasp point from where it is now by `delta`, in a straight line.
 * Returns the poses for each step (the last one lands exactly on the target), or null if any
 * point on the line can't be reached.
 */
export function cartesianPath(from: Joints, delta: Vec3, steps = 12): Joints[] | null {
  const start = graspPosition(from);
  const path: Joints[] = [];
  let prevBase = from.base;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const p = { x: start.x + delta.x * t, y: start.y + delta.y * t, z: start.z + delta.z * t };
    if (p.y < 0.05) return null; // the gripper would go through the floor
    const pose = solveReach(p, from.wrist);
    if (!pose) return null;
    // Right above the base axis every base angle reaches the point, and atan2 picks one
    // at random. Keep the previous angle so the base doesn't spin for nothing.
    if (Math.hypot(p.x, p.z) < 1e-3) pose.base = prevBase;
    if (Math.abs(pose.base - prevBase) > MAX_BASE_STEP && i > 1) return null;
    prevBase = pose.base;
    path.push(pose);
  }
  return path;
}

/** Biggest joint difference (degrees) between two poses. */
export const poseGap = (a: Joints, b: Joints) =>
  Math.max(Math.abs(a.base - b.base), Math.abs(a.shoulder - b.shoulder), Math.abs(a.elbow - b.elbow));

/** A unit move along one axis: axisDelta("y", -1, 0.25) = 0.25 down. */
export const axisDelta = (axis: Axis, dir: 1 | -1, size: number): Vec3 => ({
  x: axis === "x" ? dir * size : 0,
  y: axis === "y" ? dir * size : 0,
  z: axis === "z" ? dir * size : 0,
});
