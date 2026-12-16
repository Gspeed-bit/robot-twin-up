/**
 * Collision warning: does any part of the arm overlap the floor, the stand or the box?
 *
 * A full mesh-against-mesh test would be overkill. Instead, like many real
 * robot controllers, each link is modelled as a chain of spheres along its
 * centre line ("sphere-swept" links), and each obstacle as a simple shape:
 *   floor = plane y = 0, stand = upright cylinder, box = axis-aligned box.
 * A sphere touches an obstacle when the distance from its centre to the shape
 * is less than its radius. Cheap enough to run on every frame.
 *
 * This only warns; it doesn't stop the arm. The live stream is the real robot's
 * pose, so the twin's job is to show the danger, not to argue with reality.
 */
import { ARM, type Vec3 } from "./kinematics";
import { toRad, type Joints, type JointName } from "./joints";
import { BOX, STAND } from "./workcell";

export type ArmPart = "upper arm" | "forearm" | "gripper";
export type Obstacle = "floor" | "stand" | "box";
export type Collision = { part: ArmPart; obstacle: Obstacle };

/** Which joint's meshes make up each part, so the scene can outline them. */
export const PART_JOINT: Record<ArmPart, JointName> = { "upper arm": "shoulder", forearm: "elbow", gripper: "wrist" };

/** Stand radius, matching the cylinder drawn in buildWorkcell (top diameter 0.5, bottom 0.6). */
const STAND_RADIUS = 0.3;

/**
 * The spheres along the arm, from the shoulder out. Each link is measured as a distance
 * along its centre line, with a radius a little under the drawn mesh, so a near miss isn't flagged.
 * The gripper uses tiny spheres: its fingers are meant to come close to things (it grasps
 * blocks sitting on the stand), so only an actual overlap counts.
 */
const SPHERES: { part: ArmPart; link: "upper" | "fore"; at: number; r: number }[] = [
  ...[0.4, 0.8, 1.2, 1.6, 2.0].map((at) => ({ part: "upper arm" as const, link: "upper" as const, at, r: 0.22 })),
  ...[0.3, 0.7, 1.1].map((at) => ({ part: "forearm" as const, link: "fore" as const, at, r: 0.16 })),
  ...[1.5, 1.8, 2.05, 2.2].map((at) => ({ part: "gripper" as const, link: "fore" as const, at, r: 0.02 })),
];

/** World position of a point `along` the upper arm or forearm (same maths as tipPosition). */
function pointOnArm(j: Joints, link: "upper" | "fore", along: number): Vec3 {
  const s = toRad(j.shoulder);
  const se = toRad(j.shoulder + j.elbow);
  const u = link === "upper" ? along : ARM.upperLength;
  const f = link === "upper" ? 0 : along;
  const px = -u * Math.sin(s) - f * Math.sin(se);
  const py = ARM.shoulderHeight + u * Math.cos(s) + f * Math.cos(se);
  const b = toRad(j.base);
  return { x: px * Math.cos(b), y: py, z: -px * Math.sin(b) };
}

/** Distance from a point to each obstacle (0 when inside it). */
function distances(p: Vec3): Record<Obstacle, number> {
  // Upright cylinder: horizontal distance outside the radius, vertical distance above the top
  const dxz = Math.max(0, Math.hypot(p.x - STAND.x, p.z - STAND.z) - STAND_RADIUS);
  const dy = Math.max(0, p.y - STAND.height);
  // Axis-aligned box: per-axis distance outside the box, combined
  const bx = Math.max(0, Math.abs(p.x - BOX.x) - BOX.width / 2);
  const by = Math.max(0, p.y - BOX.height);
  const bz = Math.max(0, Math.abs(p.z - BOX.z) - BOX.depth / 2);
  return { floor: Math.max(0, p.y), stand: Math.hypot(dxz, dy), box: Math.hypot(bx, by, bz) };
}

/** Every (part, obstacle) pair that overlaps in this pose, without duplicates. */
export function findCollisions(j: Joints): Collision[] {
  const hits: Collision[] = [];
  for (const s of SPHERES) {
    const d = distances(pointOnArm(j, s.link, s.at));
    for (const obstacle of ["floor", "stand", "box"] as const) {
      if (d[obstacle] < s.r && !hits.some((h) => h.part === s.part && h.obstacle === obstacle)) {
        hits.push({ part: s.part, obstacle });
      }
    }
  }
  return hits;
}

/** "gripper hits the stand", for the badge and the event log. */
export const describeCollision = (c: Collision) => `${c.part} hits the ${c.obstacle}`;
