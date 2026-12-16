/**
 * The joint model: names, limits, colours and the helpers every part of the app shares.
 * All angles are in degrees in the app; they are converted to radians only for Babylon.
 */
export type Joints = { base: number; shoulder: number; elbow: number; wrist: number }; // degrees
export type JointName = keyof Joints;
export type Frame = Joints & { t: number }; // t = epoch milliseconds

export const JOINT_NAMES: JointName[] = ["base", "shoulder", "elbow", "wrist"];

/** [min, max] for each joint, in degrees. Sliders, IK, incoming frames and the limit arcs all respect these. */
export const LIMITS: Record<JointName, [number, number]> = {
  base: [-180, 180],
  shoulder: [-90, 90],
  elbow: [-135, 135],
  wrist: [-180, 180], // gripper roll about the forearm axis
};

/** One colour per joint, used for its slider, chart line and badge. */
export const JOINT_COLORS: Record<JointName, string> = {
  base: "#d97757", // clay / terracotta
  shoulder: "#6a9bcc", // slate blue
  elbow: "#788c5d", // olive
  wrist: "#a37bb5", // muted plum
};

export const HOME: Joints = { base: 0, shoulder: 0, elbow: 0, wrist: 0 };
/** A natural "ready" pose used when the app opens. */
export const READY: Joints = { base: 30, shoulder: 25, elbow: -80, wrist: 0 };

/** Degrees → radians (Babylon rotations are in radians). */
export const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Keeps an angle inside its joint's limits. */
export const clamp = (joint: JointName, deg: number) => {
  const [min, max] = LIMITS[joint];
  return Math.min(max, Math.max(min, deg));
};

export const clampJoints = (j: Joints): Joints => ({
  base: clamp("base", j.base),
  shoulder: clamp("shoulder", j.shoulder),
  elbow: clamp("elbow", j.elbow),
  wrist: clamp("wrist", j.wrist),
});

/** Just the joint angles of an object that may carry more fields (such as a frame's `t`). */
export const pickJoints = (f: Joints): Joints => ({ base: f.base, shoulder: f.shoulder, elbow: f.elbow, wrist: f.wrist });

/** Parse one WebSocket message into a clamped frame, or null if it is not valid. */
export function parseFrame(raw: unknown): Frame | null {
  let data: unknown = raw;
  if (typeof raw === "string") {
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== "object") return null;
  const d = { ...(data as Record<string, unknown>) };
  // The wrist is optional so older streams with three joints still work
  if (d.wrist === undefined) d.wrist = 0;
  for (const k of JOINT_NAMES) {
    if (typeof d[k] !== "number" || !Number.isFinite(d[k])) return null;
  }
  const t = typeof d.t === "number" && Number.isFinite(d.t) ? d.t : Date.now();
  return { t, ...clampJoints(d as unknown as Joints) };
}

/** Append a frame and drop frames older than windowMs (relative to the newest). Returns a new array. */
export function pushFrame(buffer: Frame[], frame: Frame, windowMs = 10_000): Frame[] {
  const cutoff = frame.t - windowMs;
  const next = buffer.filter((f) => f.t >= cutoff);
  next.push(frame);
  return next;
}
