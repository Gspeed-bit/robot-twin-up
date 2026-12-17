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

/**
 * What the streamed robot's work cell is doing, sent with every Live frame by the
 * server's program (server/motion.ts). `cycle` counts blocks since the program started,
 * so each block keeps the same id from frame to frame.
 */
export type CellState = {
  task: string; // e.g. "Picking up a block", shown in the dashboard and logged when it changes
  grip: number; // 0 open … 1 closed
  held: boolean; // the gripper is carrying this cycle's block
  onStand: boolean; // this cycle's block is waiting on the stand
  cycle: number; // 0, 1, 2… one block per cycle
  boxed: number; // blocks in the box right now (0…BOX_CAPACITY)
};

/** Live block ids start here, so they never clash with the manual-mode blocks. */
const LIVE_ID = 1_000_000;

/** Validates a cell state from the network. Anything malformed gives null (the block view stays as it was). */
export function parseCell(x: unknown): CellState | null {
  if (!x || typeof x !== "object") return null;
  const c = x as Record<string, unknown>;
  const num = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
  if (typeof c.task !== "string" || c.task.length > 60) return null;
  if (!num(c.grip, 0, 1) || !num(c.cycle, 0, Number.MAX_SAFE_INTEGER) || !num(c.boxed, 0, BOX_CAPACITY)) return null;
  if (typeof c.held !== "boolean" || typeof c.onStand !== "boolean") return null;
  return { task: c.task, grip: c.grip as number, held: c.held, onStand: c.onStand, cycle: Math.floor(c.cycle as number), boxed: Math.floor(c.boxed as number) };
}

/**
 * The blocks to draw for a cell state: what's in the box (one per earlier cycle since the
 * box was last emptied), plus this cycle's block on the stand, in the gripper or just dropped.
 * Ids come from the cycle number, so the 3D scene keeps the same mesh as a block moves.
 */
export function cellBlocks(cell: CellState): BlockState[] {
  const block = (cycle: number, where: BlockState["where"], slot: number): BlockState => ({
    id: LIVE_ID + cycle,
    where,
    slot,
    color: BLOCK_COLORS[cycle % BLOCK_COLORS.length],
  });
  const out: BlockState[] = [];
  const current = cell.held ? "held" : cell.onStand ? "stand" : null;
  // Blocks from earlier cycles in the box; if this cycle's block was dropped already it's the last one
  const earlier = current ? cell.boxed : cell.boxed - 1;
  for (let i = 0; i < cell.boxed; i++) {
    const cycle = cell.cycle - earlier + i;
    if (cycle >= 0) out.push(block(cycle, "box", i));
  }
  if (current) out.push(block(cell.cycle, current, 0));
  return out;
}

/**
 * What the work cell looked like at one moment of a recording: the gripper and every block.
 * Recordings store one of these each time something changes (not 30 times a second),
 * so replays show blocks being picked and dropped, not just the arm moving.
 */
export type CellSnapshot = { t: number; grip: number; blocks: BlockState[] };

/** The snapshot in force at time `t`: the last one at or before it (binary search). */
export function snapshotAt(track: CellSnapshot[], t: number): CellSnapshot | null {
  if (track.length === 0) return null;
  let lo = 0;
  let hi = track.length - 1;
  if (t < track[0].t) return track[0];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track[mid].t <= t) lo = mid;
    else hi = mid - 1;
  }
  return track[lo];
}

const WHERE = new Set(["stand", "held", "box"]);
const COLOR = /^#[0-9a-f]{6}$/i;

/** Validates one snapshot from a file. Anything malformed gives null. */
export function parseSnapshot(x: unknown): CellSnapshot | null {
  if (!x || typeof x !== "object") return null;
  const s = x as Record<string, unknown>;
  if (typeof s.t !== "number" || !Number.isFinite(s.t)) return null;
  if (typeof s.grip !== "number" || !(s.grip >= 0 && s.grip <= 1)) return null;
  if (!Array.isArray(s.blocks) || s.blocks.length > BOX_CAPACITY + 2) return null;
  const blocks: BlockState[] = [];
  for (const b of s.blocks as Record<string, unknown>[]) {
    if (!b || typeof b !== "object") return null;
    if (!Number.isSafeInteger(b.id) || !WHERE.has(b.where as string) || typeof b.color !== "string" || !COLOR.test(b.color)) return null;
    if (!Number.isInteger(b.slot) || (b.slot as number) < 0 || (b.slot as number) >= BOX_CAPACITY) return null;
    blocks.push({ id: b.id as number, where: b.where as BlockState["where"], slot: b.slot as number, color: b.color });
  }
  return { t: s.t, grip: s.grip, blocks };
}
