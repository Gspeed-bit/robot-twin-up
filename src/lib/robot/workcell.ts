/**
 * Layout of the work cell: where the stand and the box are, and where blocks rest.
 * Shared by the 3D scene (to draw them) and inverse kinematics (to reach them),
 * so the arm and the objects can never drift apart.
 */
import type { Vec3 } from "./kinematics";

/** The stand the arm picks blocks from, and the open box it drops them into. */
export const STAND = { x: 2.3, z: 1.0, height: 0.8 };
export const BOX = { x: 0.5, z: -2.45, width: 0.9, depth: 0.7, height: 0.45, wall: 0.05 };
export const BLOCK_SIZE = 0.2;
export const BOX_CAPACITY = 12;

/** Where a block's centre sits on the stand. */
export const standRest = (): Vec3 => ({ x: STAND.x, y: STAND.height + BLOCK_SIZE / 2, z: STAND.z });

/** Where the arm lets go of a block: above the middle of the box. */
export const dropPoint = (): Vec3 => ({ x: BOX.x, y: 1.25, z: BOX.z });

/** Where the n-th block lands inside the box: a 3 × 2 grid per layer, layers stacking up. */
export function boxSlot(n: number): Vec3 {
  const col = n % 3;
  const row = Math.floor(n / 3) % 2;
  const layer = Math.floor(n / 6);
  return {
    x: BOX.x + (col - 1) * 0.26,
    y: BOX.wall + BLOCK_SIZE / 2 + layer * BLOCK_SIZE,
    z: BOX.z + (row - 0.5) * 0.26,
  };
}

export type BlockState = { id: number; where: "stand" | "held" | "box"; slot: number; color: string };
export const BLOCK_COLORS = ["#d97757", "#6a9bcc", "#788c5d", "#a37bb5"];
