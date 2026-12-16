/**
 * Kinematics and motion helpers: forward kinematics (angles → gripper position),
 * interpolation and easing for smooth moves, recording lookup, and limit checks.
 * Pure functions with no React or Babylon, so they are easy to unit-test.
 */
import { JOINT_NAMES, LIMITS, pickJoints, toRad, type Frame, type JointName, type Joints } from "./joints";

/** Arm geometry in scene units, matching RobotScene. */
export const ARM = {
  shoulderHeight: 1.09, // floor to shoulder axis
  upperLength: 2.0, // shoulder axis to elbow axis
  foreLength: 2.2, // elbow axis to gripper fingertips
};

export type Vec3 = { x: number; y: number; z: number };

/**
 * Forward kinematics: fingertip position for a pose.
 * The wrist rolls about the forearm's own axis, so it turns the gripper without moving the tip.
 * Matches Babylon's left-handed frame: base turns about +Y, shoulder and elbow about +Z,
 * and a positive Z rotation tips the arm toward -X.
 */
export function tipPosition(j: Joints, arm = ARM): Vec3 {
  const s = toRad(j.shoulder);
  const se = toRad(j.shoulder + j.elbow);
  // Position in the arm's vertical plane (before the base turns)
  const px = -arm.upperLength * Math.sin(s) - arm.foreLength * Math.sin(se);
  const py = arm.shoulderHeight + arm.upperLength * Math.cos(s) + arm.foreLength * Math.cos(se);
  const b = toRad(j.base);
  return { x: px * Math.cos(b), y: py, z: -px * Math.sin(b) };
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const lerpPose = (a: Joints, b: Joints, t: number): Joints => ({
  base: lerp(a.base, b.base, t),
  shoulder: lerp(a.shoulder, b.shoulder, t),
  elbow: lerp(a.elbow, b.elbow, t),
  wrist: lerp(a.wrist, b.wrist, t),
});

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Pose at time t (ms) in a recording, interpolating between the two nearest frames. */
export function sampleAt(frames: Frame[], t: number): Joints | null {
  if (frames.length === 0) return null;
  if (t <= frames[0].t) return pickJoints(frames[0]);
  const last = frames[frames.length - 1];
  if (t >= last.t) return pickJoints(last);
  let lo = 0;
  let hi = frames.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (frames[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = frames[lo];
  const b = frames[hi];
  return lerpPose(a, b, (t - a.t) / (b.t - a.t || 1));
}


/** How close (in degrees) a joint is to its nearest limit. */
export function marginToLimit(joint: JointName, deg: number) {
  const [min, max] = LIMITS[joint];
  return Math.min(deg - min, max - deg);
}

export const isNearLimit = (joint: JointName, deg: number, margin = 10) => marginToLimit(joint, deg) <= margin;

export const nearLimitJoints = (j: Joints, margin = 10) => JOINT_NAMES.filter((n) => isNearLimit(n, j[n], margin));
