/**
 * The simulated robot's program: a looping pick & place work cycle.
 *
 * Each cycle the arm waits for a block on the stand, picks it up, carries it to the
 * box and drops it in. Every other cycle it does one extra job, so the work looks
 * like a real cell rather than one move on repeat:
 *   odd cycles   "Checking the block": turns it in the gripper before carrying it
 *   even cycles  "Inspecting the box": looks over the box after the drop
 * When the box holds BOX_CAPACITY blocks it is swapped for an empty one.
 *
 * The program is a pure function of time (no state), so every robot of the fleet can
 * run it out of step with a `phase`, and a reconnecting browser sees exactly where
 * the cell is. Waypoints come from inverse kinematics on the shared work-cell layout,
 * the same numbers the browser's own pick & place uses.
 *
 * In a real deployment this file is the piece you would replace with readings from
 * the actual robot (a serial port, ROS topic or PLC); nothing else would need to change.
 */
import { solveReach } from "../src/lib/robot/ik";
import { READY, type JointName, type Joints } from "../src/lib/robot/joints";
import { BOX, BOX_CAPACITY, dropPoint, standRest, type CellState } from "../src/lib/robot/workcell";

export type JointFrame = Joints & { t: number };
export type ProgramFrame = JointFrame & { cell: CellState };

const WRIST = 90; // fingers spread sideways, so they close on the block's side faces
/** The program's own top joint speed (°/s), kept under the controller's MAX_SPEED so the arm keeps up. */
export const PROGRAM_SPEED = 90;

/** One step of the cycle: move (or hold) to `to` over `ms`, while doing `task`. */
type Step = {
  task: string;
  to: Joints;
  ms: number;
  grip: number; // gripper position at the end of the step
  /** Where this cycle's block is during the step. */
  block: "stand" | "held" | "box" | "none";
};

// Waypoints, from inverse kinematics on the work-cell layout
const rest = standRest();
const ABOVE = solveReach({ ...rest, y: rest.y + 0.6 }, WRIST)!;
const AT = solveReach(rest, WRIST)!;
const OVER_BOX = solveReach(dropPoint(), WRIST)!;
const LOOK = solveReach({ x: BOX.x, y: 1.0, z: BOX.z }, WRIST)!; // a little lower, looking into the box
const READY_OPEN: Joints = { ...READY, wrist: WRIST };

const SMOOTH_PEAK = 1.875; // peak speed of smootherstep / its average speed
/** How long a move must take so no joint goes faster than PROGRAM_SPEED (at least `min` ms). */
function moveMs(from: Joints, to: Joints, min = 600) {
  const most = Math.max(...(Object.keys(from) as JointName[]).map((j) => Math.abs(to[j] - from[j])));
  return Math.max(min, Math.ceil(((most * SMOOTH_PEAK) / PROGRAM_SPEED) * 1000));
}

/** Builds one cycle's steps. `extra` picks the cycle's extra job. */
function cycleSteps(extra: "check" | "inspect"): Step[] {
  const steps: Step[] = [];
  let at = READY_OPEN;
  const move = (task: string, to: Joints, block: Step["block"], grip: number, min?: number) => {
    steps.push({ task, to, ms: moveMs(at, to, min), grip, block });
    at = to;
  };
  const hold = (task: string, ms: number, block: Step["block"], grip: number) => steps.push({ task, to: at, ms, grip, block });

  hold("Waiting for a block", 900, "stand", 0);
  move("Moving to the stand", ABOVE, "stand", 0);
  move("Picking up a block", AT, "stand", 0, 700);
  hold("Picking up a block", 450, "stand", 1); // close the gripper
  move("Lifting the block", ABOVE, "held", 1, 700);
  if (extra === "check") {
    move("Checking the block", { ...ABOVE, wrist: -60 }, "held", 1);
    move("Checking the block", ABOVE, "held", 1);
  }
  move("Carrying it to the box", OVER_BOX, "held", 1, 1200);
  hold("Placing it in the box", 400, "held", 0); // open: the block falls in at the end of this step
  if (extra === "inspect") {
    move("Inspecting the box", { ...LOOK, base: LOOK.base - 14 }, "box", 0);
    move("Inspecting the box", { ...LOOK, base: LOOK.base + 14 }, "box", 0);
    move("Inspecting the box", OVER_BOX, "box", 0);
  }
  move("Returning to Ready", READY_OPEN, "box", 0, 900);
  return steps;
}

// Two cycles make the repeating pattern: one with each extra job
const PAIR = [cycleSteps("check"), cycleSteps("inspect")];
const cycleMs = (steps: Step[]) => steps.reduce((sum, s) => sum + s.ms, 0);
const PAIR_MS = cycleMs(PAIR[0]) + cycleMs(PAIR[1]);

/** Smootherstep easing: zero speed and zero acceleration at both ends of a move. */
const ease = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

/**
 * The program's pose and cell state at time `ms` (epoch milliseconds).
 * `phase` (seconds) shifts the program, so several robots running it are out of step,
 * like real cells that started at different times.
 */
export function motionAt(ms: number, phase = 0): ProgramFrame {
  const t = Math.max(0, ms + phase * 1000);
  const pair = Math.floor(t / PAIR_MS);
  let local = t - pair * PAIR_MS;

  for (let half = 0; half < 2; half++) {
    const steps = PAIR[half];
    const cycle = pair * 2 + half;
    let from = READY_OPEN;
    let grip = 0;
    for (const s of steps) {
      if (local < s.ms) {
        const k = ease(local / s.ms);
        const j = (n: JointName) => from[n] + (s.to[n] - from[n]) * k;
        const before = cycle % BOX_CAPACITY; // blocks already in the box (it's swapped when full)
        return {
          t: ms, // timestamp, so the client can measure latency
          base: j("base"),
          shoulder: j("shoulder"),
          elbow: j("elbow"),
          wrist: j("wrist"),
          cell: {
            task: s.task,
            grip: Math.round((grip + (s.grip - grip) * k) * 100) / 100,
            held: s.block === "held",
            onStand: s.block === "stand",
            cycle,
            boxed: before + (s.block === "box" ? 1 : 0),
          },
        };
      }
      local -= s.ms;
      from = s.to;
      grip = s.grip;
    }
  }
  throw new Error("unreachable: local time is always inside the pair"); // PAIR_MS is the sum of all steps
}

/** One cycle's length in ms (the check cycle), for tests and docs. */
export const CYCLE_MS = cycleMs(PAIR[0]);
