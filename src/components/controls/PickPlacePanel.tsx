"use client";

/**
 * Pick & place panel: start the demo, empty the box, and see how many blocks are in it.
 */
import { BOX_CAPACITY } from "@/lib/robot/workcell";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";

type Props = { busy: boolean; inBox: number; onRun: () => void; onEmpty: () => void; disabled?: boolean };

export default function PickPlacePanel({ busy, inBox, onRun, onEmpty, disabled }: Props) {
  return (
    <Panel
      title="Pick & place"
      action={
        <span className="font-mono text-xs text-slate">
          {inBox}/{BOX_CAPACITY} in box
        </span>
      }
    >
      <div className="flex gap-2">
        <Button variant="primary" onClick={onRun} disabled={busy || disabled || inBox >= BOX_CAPACITY} className="flex-1">
          {busy ? "Working…" : "Pick block → box"}
        </Button>
        <Button onClick={onEmpty} disabled={busy || inBox === 0}>
          Empty box
        </Button>
      </div>
      <p className="text-xs leading-relaxed text-slate">
        The arm works out the joint angles to reach the block (inverse kinematics), closes the gripper, lifts it and drops it
        into the box. Move a slider to interrupt.
      </p>
    </Panel>
  );
}
