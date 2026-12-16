"use client";

/**
 * Joints panel: Manual/Live toggle, one slider per joint, and a status badge.
 * Sliders are locked (read-only) whenever something else drives the arm:
 * the live stream, a replay or an animation. In Live mode with remote control,
 * the sliders set the commanded angle and a small marker shows the actual one.
 */
import { JOINT_COLORS, JOINT_NAMES, LIMITS, clamp, type JointName, type Joints } from "@/lib/robot/joints";
import { isNearLimit } from "@/lib/robot/kinematics";
import type { Status } from "@/hooks/useJointStream";
import { Panel } from "@/components/ui/Panel";

export type Mode = "manual" | "live";

type Props = {
  mode: Mode;
  onModeChange: (m: Mode) => void;
  joints: Joints;
  onJointChange: (joint: JointName, deg: number) => void;
  status: Status;
  selected: JointName | null;
  onSelect: (j: JointName | null) => void;
  /** Shown instead of the connection badge when something else drives the arm. */
  override?: string | null;
  /** Live mode: the commanded pose, when someone controls the streamed robot. */
  commanded?: Joints | null;
  /** This browser holds remote control: sliders command the real (streamed) arm. */
  controlling?: boolean;
};

const STATUS_STYLE: Record<Status, string> = {
  open: "bg-olive/10 text-olive-ink ring-olive/30",
  connecting: "bg-clay/10 text-clay-dark ring-clay/30",
  closed: "bg-sand text-slate ring-stone/40",
};
const STATUS_DOT: Record<Status, string> = {
  open: "bg-olive",
  connecting: "bg-clay animate-pulse",
  closed: "bg-stone",
};
const STATUS_LABEL: Record<Status, string> = { open: "Connected", connecting: "Connecting…", closed: "Disconnected" };

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span role="status" className={`inline-flex items-center gap-2 rounded-sm px-2.5 py-1 text-xs font-medium ring-1 ${STATUS_STYLE[status]}`}>
      <span className={`h-2 w-2 rounded-full ${STATUS_DOT[status]}`} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export default function JointControls({
  mode,
  onModeChange,
  joints,
  onJointChange,
  status,
  selected,
  onSelect,
  override,
  commanded = null,
  controlling = false,
}: Props) {
  const locked = (mode === "live" && !controlling) || !!override;
  return (
    <Panel
      title="Joints"
      action={
        override ? (
          <span className="inline-flex items-center gap-2 rounded-sm bg-clay/10 px-2.5 py-1 text-xs font-medium text-clay-dark ring-1 ring-clay/30">
            <span className="h-2 w-2 animate-pulse rounded-full bg-clay" />
            {override}
          </span>
        ) : mode === "live" ? (
          <StatusBadge status={status} />
        ) : null
      }
    >
      <div role="radiogroup" aria-label="Control mode" className="grid grid-cols-2 rounded-sm bg-cream p-1 text-sm">
        {(["manual", "live"] as const).map((m) => (
          <button
            key={m}
            role="radio"
            aria-checked={mode === m}
            tabIndex={mode === m ? 0 : -1} // one tab stop for the group; arrows move inside it
            onClick={() => onModeChange(m)}
            onKeyDown={(e) => {
              if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
              e.preventDefault();
              const next = mode === "manual" ? "live" : "manual";
              onModeChange(next);
              (e.currentTarget.parentElement?.querySelector(`[data-mode="${next}"]`) as HTMLElement | null)?.focus();
            }}
            data-mode={m}
            className={`rounded-sm px-3 py-1.5 capitalize transition ${
              mode === m ? "bg-surface text-ink shadow-sm ring-1 ring-sand" : "text-slate hover:text-ink"
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        {JOINT_NAMES.map((j) => {
          const [min, max] = LIMITS[j];
          const near = isNearLimit(j, joints[j]);
          // While controlling, the slider is the command; otherwise it shows the actual angle
          const value = controlling && commanded ? commanded[j] : joints[j];
          const pct = (v: number) => `${((v - min) / (max - min)) * 100}%`;
          const isSel = selected === j;
          return (
            <div
              key={j}
              className={`-mx-2 flex flex-col gap-1.5 rounded-sm px-2 py-2 transition ${isSel ? "bg-clay/[0.07] ring-1 ring-clay/30" : ""}`}
            >
              <div className="flex items-center justify-between text-sm">
                <button
                  onClick={() => onSelect(isSel ? null : j)}
                  className="flex items-center gap-2 capitalize hover:text-clay-dark"
                  title="Highlight this joint"
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: JOINT_COLORS[j] }} />
                  {j}
                  {near && <span className="rounded-sm bg-clay/15 px-1.5 text-[10px] font-medium text-clay-dark normal-case">near limit</span>}
                </button>
                <span className={`font-mono text-[13px] tabular-nums ${near ? "text-clay-dark" : "text-ink"}`}>
                  {commanded && (
                    <span className="mr-2 text-[11px] text-slate" title="Commanded angle">
                      cmd {commanded[j].toFixed(1)}°
                    </span>
                  )}
                  {joints[j].toFixed(1)}°
                </span>
              </div>
              <div className="relative">
              <input
                type="range"
                aria-label={`${j} angle`}
                min={min}
                max={max}
                step={1}
                value={value}
                disabled={locked}
                onChange={(e) => onJointChange(j, clamp(j, Number(e.target.value)))}
                onFocus={() => onSelect(j)}
                className="w-full disabled:opacity-60"
                style={
                {
                  "--c": JOINT_COLORS[j],
                  "--pct": pct(value),
                } as React.CSSProperties
              }
              />
              {/* Actual angle marker: only when the slider shows the command instead */}
              {controlling && commanded && (
                <span
                  aria-hidden
                  title="Actual angle"
                  className="pointer-events-none absolute top-1/2 h-3 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-ink/70"
                  style={{ left: pct(joints[j]) }}
                />
              )}
              </div>
              <span className="flex justify-between font-mono text-[10px] text-stone">
                <span>{min}°</span>
                <span>{max}°</span>
              </span>
            </div>
          );
        })}
      </div>

      {mode === "live" && !override && !controlling && (
        <p className="text-xs leading-relaxed text-slate">
          Sliders follow the stream. Take control below to drive the streamed arm, or switch to Manual.
        </p>
      )}
    </Panel>
  );
}
