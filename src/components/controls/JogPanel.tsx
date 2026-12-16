"use client";

/**
 * Jog panel: move the gripper in straight lines along the world axes,
 * like the X/Y/Z keys on an industrial teach pendant.
 * The maths lives in lib/robot/jog.ts; this component is only buttons.
 */
import { useState } from "react";
import type { Axis } from "@/lib/robot/jog";
import type { Vec3 } from "@/lib/robot/kinematics";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";

type Props = {
  /** Current grasp point, shown so the user sees the numbers change. */
  position: Vec3;
  onJog: (axis: Axis, dir: 1 | -1, size: number) => void;
  disabled?: boolean;
};

/** Step sizes in scene units (the arm's upper link is 2 units long). */
const STEPS = [0.1, 0.25, 0.5];

const AXES: { axis: Axis; label: string; hint: string }[] = [
  { axis: "x", label: "X", hint: "sideways" },
  { axis: "y", label: "Y", hint: "height" },
  { axis: "z", label: "Z", hint: "depth" },
];

export default function JogPanel({ position, onJog, disabled }: Props) {
  const [size, setSize] = useState(0.25);

  return (
    <Panel
      title="Cartesian jog"
      action={
        <div className="flex rounded-sm ring-1 ring-sand" role="group" aria-label="Step size">
          {STEPS.map((s) => (
            <button
              key={s}
              onClick={() => setSize(s)}
              aria-pressed={size === s}
              className={`px-2 py-1 font-mono text-[11px] transition first:rounded-l-sm last:rounded-r-sm ${
                size === s ? "bg-clay/10 text-clay-dark" : "text-slate hover:bg-cream"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      }
    >
      <div className="flex flex-col gap-2">
        {AXES.map(({ axis, label, hint }) => (
          <div key={axis} className="flex items-center gap-2">
            <Button disabled={disabled} onClick={() => onJog(axis, -1, size)} aria-label={`${label} minus`} className="w-12">
              {label}−
            </Button>
            <div className="flex-1 text-center">
              <div className="font-mono text-sm tabular-nums">{position[axis].toFixed(2)}</div>
              <div className="text-[11px] text-stone">{hint}</div>
            </div>
            <Button disabled={disabled} onClick={() => onJog(axis, 1, size)} aria-label={`${label} plus`} className="w-12">
              {label}+
            </Button>
          </div>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-slate">
        Moves the gripper in a straight line. All three joints move together, solved with inverse kinematics at each small
        step. Moves that would leave the reach or hit the floor are refused.
      </p>
    </Panel>
  );
}
