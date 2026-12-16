/**
 * The simulated robot controller: who is driving the arm, and how it moves.
 *
 * Two sources can drive it:
 *   program  the built-in looping motion (motion.ts), the default
 *   remote   one browser that took control with the token and sends joint targets
 *
 * Either way the arm doesn't teleport: every tick, each joint moves toward its
 * target at most MAX_SPEED degrees per second, like a real servo. That is why the
 * dashboard can show "commanded" (where you asked it to go) and "actual" (where it
 * is right now) as two different numbers.
 *
 * Only one remote controller at a time. Control is released when the owner sends
 * "release", disconnects, or goes quiet for IDLE_MS, and the program takes over again.
 * Plain class, no sockets: index.ts wires it to the network, and the tests drive it directly.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { motionAt } from "./motion";
import { JOINT_NAMES, clampJoints, type Joints } from "../src/lib/robot/joints";
import type { CellState } from "../src/lib/robot/workcell";

/** Fastest a joint can turn, in degrees per second (the program's motion peaks at ~84°/s). */
export const MAX_SPEED = 120;
/** Remote control is handed back to the program after this long without a command. */
export const IDLE_MS = 20_000;

export type Controller = "program" | "remote";
export type ControlFrame = Joints & { t: number; controller: Controller; cmd?: Joints; cell: CellState };

export class RobotController {
  /** Where the arm actually is. */
  actual: Joints;
  /** What the remote owner asked for (null while the program drives). */
  private target: Joints | null = null;
  private owner: string | null = null;
  private lastCommand = 0;

  /**
   * @param phase  offset (seconds) into the built-in program, so each robot of a fleet moves differently
   */
  constructor(
    now: number,
    private readonly phase = 0,
  ) {
    const m = motionAt(now, phase);
    this.actual = { base: m.base, shoulder: m.shoulder, elbow: m.elbow, wrist: m.wrist };
  }

  get controller(): Controller {
    return this.owner ? "remote" : "program";
  }

  isOwner = (client: string) => this.owner === client;

  /** Try to take control. The token is checked by the caller (see tokenMatches). */
  take(client: string, now: number): { ok: true } | { ok: false; reason: string } {
    if (this.owner && this.owner !== client) return { ok: false, reason: "someone else is in control" };
    this.owner = client;
    this.target = { ...this.actual }; // hold still until the first command
    this.lastCommand = now;
    return { ok: true };
  }

  /** New joint targets from the owner. Unknown keys are ignored, angles are clamped to the limits. */
  command(client: string, joints: Partial<Joints>, now: number): boolean {
    if (!this.isOwner(client) || !this.target) return false;
    const next = { ...this.target };
    for (const j of JOINT_NAMES) {
      const v = joints[j];
      if (typeof v === "number" && Number.isFinite(v)) next[j] = v;
    }
    this.target = clampJoints(next);
    this.lastCommand = now;
    return true;
  }

  release(client: string) {
    if (!this.isOwner(client)) return false;
    this.owner = null;
    this.target = null;
    return true;
  }

  /**
   * Advances the arm by `dt` seconds. Returns the owner's id if control was just
   * dropped for being idle, so the server can tell that client.
   */
  step(now: number, dt: number): string | null {
    let dropped: string | null = null;
    if (this.owner && now - this.lastCommand > IDLE_MS) {
      dropped = this.owner;
      this.owner = null;
      this.target = null;
    }
    const goal = this.target ?? motionAt(now, this.phase);
    const maxStep = MAX_SPEED * dt;
    for (const j of JOINT_NAMES) {
      const d = goal[j] - this.actual[j];
      this.actual[j] += Math.max(-maxStep, Math.min(maxStep, d));
    }
    return dropped;
  }

  /**
   * What the work cell is doing right now (blocks, gripper, task). While a browser
   * drives the arm the program is paused from the cell's point of view: the gripper
   * is open and the block waits on the stand.
   */
  cell(now: number): CellState {
    const c = motionAt(now, this.phase).cell;
    if (!this.owner) return c;
    return { ...c, task: "Remote control", grip: 0, held: false, onStand: c.onStand || c.held }; // a carried block goes back on the stand
  }

  frame(now: number): ControlFrame {
    return {
      t: now,
      ...this.actual,
      controller: this.controller,
      cell: this.cell(now),
      ...(this.target ? { cmd: { ...this.target } } : {}),
    };
  }
}

/**
 * Compares a token without leaking how many characters matched through timing.
 * Both sides are hashed first so timingSafeEqual always gets equal-length buffers.
 */
export function tokenMatches(given: unknown, expected: string) {
  if (typeof given !== "string" || given.length === 0 || given.length > 200) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
