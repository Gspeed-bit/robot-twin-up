import { BOX_CAPACITY, type CellState } from "@/lib/robot/workcell";

/**
 * Live mode: what the streamed robot is doing right now ("Picking up a block")
 * and how full its box is. role="status" lets screen readers follow along politely.
 */
export default function TaskBadge({ robot, cell }: { robot: string; cell: CellState }) {
  return (
    <div
      role="status"
      aria-label="Robot task"
      className="pointer-events-auto flex items-center gap-3 rounded-md border border-sand bg-ivory/95 px-3.5 py-2.5 text-sm shadow-sm backdrop-blur"
    >
      <span className="relative flex h-2.5 w-2.5" aria-hidden>
        <span className="absolute inline-flex h-full w-full rounded-full bg-olive/50 motion-safe:animate-ping" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-olive" />
      </span>
      <span className="text-slate">{robot}</span>
      <span className="font-medium text-ink">{cell.task}</span>
      <span className="font-mono text-xs tabular-nums text-stone">
        {cell.boxed}/{BOX_CAPACITY} in box
      </span>
    </div>
  );
}
