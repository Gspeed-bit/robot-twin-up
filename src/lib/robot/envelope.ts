/**
 * Reach envelope: the region the gripper can reach, for drawing in the scene.
 *
 * The base can turn all the way round, so the workspace is the same in every
 * direction: a shape in the arm's vertical plane (horizontal reach p, height y)
 * swept around the base axis. We find that shape numerically with the same IK
 * solver the arm uses, so the picture can't disagree with click to reach or jog:
 * for each height, scan outward and record the nearest and farthest reachable p.
 */
import { REACH_HOVER, solveReach } from "./ik";

/** One horizontal slice of the envelope: reachable from pMin to pMax at height y. */
export type EnvelopeRow = { y: number; pMin: number; pMax: number };

const reachable = (p: number, y: number) => solveReach({ x: p, y, z: 0 }) !== null;

/**
 * The envelope's cross-section, one row per height step (rows with no reachable point are left out).
 * `dp` is the scan resolution; the edges are then refined by bisection, so they are accurate to ~1e-4.
 */
export function reachProfile(dy = 0.1, dp = 0.05, yMax = 5.5, pMax = 5): EnvelopeRow[] {
  const rows: EnvelopeRow[] = [];
  for (let i = 0; i * dy <= yMax + 1e-9; i++) {
    const row = rowAt(i * dy, dp, pMax);
    if (row) rows.push(row);
  }
  return rows;
}

/** Nearest and farthest reachable horizontal distance at one height, or null if none. */
function rowAt(y: number, dp: number, pMax: number): EnvelopeRow | null {
  let lo: number | null = null;
  let hi: number | null = null;
  for (let p = 0; p <= pMax; p += dp) {
    if (reachable(p, y)) {
      if (lo === null) lo = p;
      hi = p;
    }
  }
  if (lo === null || hi === null) return null;
  return { y, pMin: lo === 0 ? 0 : edge(lo - dp, lo, y), pMax: edge(hi + dp, hi, y) };
}

/** Bisection between an unreachable p (`out`) and a reachable p (`inside`): the boundary. */
function edge(out: number, inside: number, y: number) {
  for (let i = 0; i < 20; i++) {
    const mid = (out + inside) / 2;
    if (reachable(mid, y)) inside = mid;
    else out = mid;
  }
  return inside;
}

/** The ring on the floor the gripper can reach at hover height: where click to reach works. */
export function floorRing(): { inner: number; outer: number } | null {
  const row = rowAt(REACH_HOVER, 0.05, 5);
  if (!row) return null;
  return { inner: row.pMin, outer: row.pMax };
}
