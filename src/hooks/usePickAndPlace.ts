"use client";

/**
 * Pick & place: the arm picks a block off the stand and drops it into the box.
 *
 * The sequence is written as plain async/await on top of usePoseAnimator, which
 * reads like the robot program it is:
 *   approach above → descend → close gripper → attach block → lift →
 *   carry over the box → open gripper (block falls in) → return to Ready.
 *
 * Joint angles for each waypoint come from inverse kinematics (solveReach), so
 * moving the stand or box in lib/robot/workcell.ts needs no other change.
 * If any move is interrupted (slider touched, another pose started), the block is
 * put back and the sequence stops cleanly.
 */
import { useCallback, useRef, useState } from "react";
import { solveReach } from "@/lib/robot/ik";
import { READY, type Joints } from "@/lib/robot/joints";
import { BLOCK_COLORS, BOX_CAPACITY, dropPoint, standRest, type BlockState } from "@/lib/robot/workcell";
import type { LogKind } from "./useEventLog";

const NAME = "Pick & place";
const WRIST = 90; // fingers spread sideways, so they close on the block's side faces
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Options = {
  animate: (name: string, steps: Joints[], ms?: number) => Promise<boolean>;
  /** Switch to manual mode if needed, so the moves drive the arm. */
  takeControl: () => void;
  log: (text: string, kind?: LogKind) => void;
};

/**
 * Picks a block off the stand and drops it into the box:
 * approach → descend → close gripper → lift → carry over the box → open → return.
 */
export function usePickAndPlace({ animate, takeControl, log }: Options) {
  const [blocks, setBlocks] = useState<BlockState[]>([{ id: 1, where: "stand", slot: 0, color: BLOCK_COLORS[0] }]);
  const [grip, setGrip] = useState(0);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(2);
  const blocksRef = useRef(blocks);
  const update = (fn: (b: BlockState[]) => BlockState[]) => {
    blocksRef.current = fn(blocksRef.current);
    setBlocks(blocksRef.current);
  };

  const inBox = blocks.filter((b) => b.where === "box").length;

  const run = useCallback(async () => {
    if (busy) return;
    const boxed = blocksRef.current.filter((b) => b.where === "box").length;
    if (boxed >= BOX_CAPACITY) {
      log("The box is full. Empty it to keep going.", "warn");
      return;
    }
    setBusy(true);
    takeControl();

    // Put a fresh block on the stand if it's empty
    let block = blocksRef.current.find((b) => b.where === "stand");
    if (!block) {
      const id = nextId.current++;
      block = { id, where: "stand", slot: 0, color: BLOCK_COLORS[(id - 1) % BLOCK_COLORS.length] };
      const fresh = block;
      update((bs) => [...bs, fresh]);
      log("New block placed on the stand");
      await sleep(500);
    }
    const id = block.id;

    const rest = standRest();
    const above = solveReach({ ...rest, y: rest.y + 0.6 }, WRIST)!;
    const at = solveReach(rest, WRIST)!;
    const overBox = solveReach(dropPoint(), WRIST)!;

    const abort = () => {
      update((bs) => bs.map((b) => (b.id === id && b.where === "held" ? { ...b, where: "stand" } : b)));
      setGrip(0);
      setBusy(false);
      log("Pick & place stopped", "warn");
    };

    log("Pick & place: reaching for the block");
    setGrip(0);
    if (!(await animate(NAME, [above], 1100))) return abort();
    if (!(await animate(NAME, [at], 700))) return abort();

    setGrip(1);
    await sleep(450);
    update((bs) => bs.map((b) => (b.id === id ? { ...b, where: "held" } : b)));
    log("Gripper closed: block picked up", "success");

    if (!(await animate(NAME, [above], 700))) return abort();
    if (!(await animate(NAME, [overBox], 1400))) return abort();

    const slot = blocksRef.current.filter((b) => b.where === "box").length;
    setGrip(0);
    update((bs) => bs.map((b) => (b.id === id ? { ...b, where: "box", slot } : b)));
    log(`Dropped the block into the box (${slot + 1} in the box)`, "success");
    await sleep(500);

    await animate(NAME, [READY], 1000);
    setBusy(false);
  }, [animate, busy, log, takeControl]);

  const emptyBox = useCallback(() => {
    update((bs) => bs.filter((b) => b.where !== "box"));
    log("Emptied the box");
  }, [log]);

  return { blocks, grip, busy, inBox, run, emptyBox };
}
