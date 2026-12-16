import { JOINT_COLORS, LIMITS, type JointName } from "@/lib/robot/joints";

/** Floating chip in the scene's corner showing the inspected joint, its angle and its range. */
export default function SelectedJointBadge({ joint, angle, onClear }: { joint: JointName; angle: number; onClear: () => void }) {
  const [min, max] = LIMITS[joint];
  return (
    <div className="absolute bottom-3 left-3 flex items-center gap-3 rounded-sm border border-sand bg-ivory/95 px-3.5 py-2.5 text-sm shadow-sm backdrop-blur">
      <span className="h-2.5 w-2.5 rounded-full" style={{ background: JOINT_COLORS[joint] }} />
      <span className="font-serif capitalize">{joint}</span>
      <span className="font-mono tabular-nums">{angle.toFixed(1)}°</span>
      <span className="font-mono text-xs text-stone">
        range {min}° to {max}°
      </span>
      <button onClick={onClear} className="text-stone hover:text-clay-dark" aria-label="Clear selection">
        ×
      </button>
    </div>
  );
}
