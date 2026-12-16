/**
 * Inverse kinematics (IK): from a target point, work out the joint angles.
 *
 * Forward kinematics answers "where is the gripper for these angles?";
 * IK answers the reverse, which is what a robot needs to reach an object.
 * For this arm it has a closed-form solution (no iteration):
 *  1. Base angle: turn to face the target, atan2 in the floor plane.
 *  2. Shoulder + elbow: a two-link planar arm. The law of cosines gives
 *     the elbow bend from the distance to the target; the shoulder then
 *     aims the first link so the second one lands on the target.
 * Tests check that tipPosition(solveReach(p)) lands on p.
 */
import { ARM, type Vec3 } from "./kinematics";
import { LIMITS, type Joints } from "./joints";

/** How far above a clicked surface the gripper aims, so it hovers instead of hitting it. */
export const REACH_HOVER = 0.15;

/** Distance from the elbow axis to the middle of the gripper pads (where an object is held). */
export const GRASP_LENGTH = 1.5 + 0.62;

const deg = (rad: number) => (rad * 180) / Math.PI;

/**
 * Inverse kinematics for the base, shoulder and elbow: the pose that puts the grasp point
 * (the middle of the gripper pads) at `target`. Picks the "elbow up" solution, so the
 * forearm reaches down onto the object. Returns null when the point is out of reach or
 * would need a joint past its limit. The wrist angle is passed through unchanged.
 */
export function solveReach(target: Vec3, wrist = 0, arm = { ...ARM, foreLength: GRASP_LENGTH }): Joints | null {
  const L1 = arm.upperLength;
  const L2 = arm.foreLength;
  // Base turns so the arm's plane contains the target (FK: x = p·cos b, z = −p·sin b)
  const base = deg(Math.atan2(-target.z, target.x));
  const p = Math.hypot(target.x, target.z); // horizontal reach
  const h = target.y - arm.shoulderHeight; // height above the shoulder axis
  const d2 = p * p + h * h;
  const cosBeta = (d2 - L1 * L1 - L2 * L2) / (2 * L1 * L2);
  if (cosBeta < -1 || cosBeta > 1) return null; // too far or too close

  // Angles measured from vertical, leaning toward the target
  const beta = Math.acos(cosBeta); // forearm bend, positive = further down
  const gamma = Math.atan2(p, h);
  const alpha = gamma - Math.atan2(L2 * Math.sin(beta), L1 + L2 * Math.cos(beta));

  // A positive shoulder/elbow rotation tips toward −X, so lean toward the target is negative
  const pose: Joints = { base, shoulder: -deg(alpha), elbow: -deg(beta), wrist };
  for (const k of ["shoulder", "elbow"] as const) {
    const [min, max] = LIMITS[k];
    if (pose[k] < min - 1e-6 || pose[k] > max + 1e-6) return null;
  }
  return pose;
}
