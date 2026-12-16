"use client";

/**
 * Line chart of every joint over the last 10 seconds (Recharts).
 * The x-axis is "seconds ago" (−10 … 0), so the newest data is always on the right.
 * Animation is turned off: with data arriving 10×/s, tweening would only add lag.
 * When a joint is selected, the other lines fade so it stands out.
 */
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { JOINT_COLORS, JOINT_NAMES, type Frame, type JointName } from "@/lib/robot/joints";
import { THEME_COLORS } from "@/lib/theme";
import type { Theme } from "@/lib/theme";

export default function JointChart({
  data,
  windowMs = 10_000,
  selected = null,
  theme = "light",
  onClose,
}: {
  data: Frame[];
  windowMs?: number;
  selected?: JointName | null;
  theme?: Theme;
  /** When given, the chart is a floating panel over the scene with a hide button. */
  onClose?: () => void;
}) {
  const c = THEME_COLORS[theme];
  const now = data.at(-1)?.t ?? 0;
  // x = seconds relative to now (−10 … 0)
  const rows = data.map((f) => ({ ...f, x: (f.t - now) / 1000 }));

  return (
    <section
      aria-label="Joint angle graph"
      className={`flex h-full min-h-0 flex-col rounded-md border border-sand ${
        onClose
          ? "pointer-events-auto bg-surface/95 px-4 pb-2 pt-3 shadow-[0_12px_40px_-12px_rgba(20,20,19,0.25)] backdrop-blur-md"
          : "bg-surface/70 p-5"
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className={onClose ? "text-[13px] font-semibold" : "font-serif text-lg"}>
          Joint angles <span className="font-normal text-slate">over the last {windowMs / 1000} s</span>
        </h2>
        {onClose && (
          <button
            onClick={onClose}
            aria-label="Hide graph"
            title="Hide graph"
            className="grid h-7 w-7 place-items-center rounded-sm text-stone hover:bg-cream hover:text-ink"
          >
            <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <path d="M4 4l8 8M12 4l-8 8" />
            </svg>
          </button>
        )}
      </div>
      {/* Screen readers get the latest values as text instead of an SVG they can't read */}
      <p className="sr-only" aria-live="off">
        Latest angles: {JOINT_NAMES.map((j) => `${j} ${(data.at(-1)?.[j] ?? 0).toFixed(0)} degrees`).join(", ")}.
      </p>
      <div className="min-h-0 flex-1" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart accessibilityLayer={false} data={rows} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid stroke={c.grid} vertical={false} />
            <XAxis
              dataKey="x"
              type="number"
              domain={[-windowMs / 1000, 0]}
              ticks={[-10, -8, -6, -4, -2, 0]}
              tickFormatter={(v: number) => `${v}s`}
              stroke={c.axis} tick={{ fill: c.text }}
              fontSize={11}
            />
            <YAxis domain={[-180, 180]} ticks={[-180, -90, 0, 90, 180]} stroke={c.axis} tick={{ fill: c.text }} fontSize={11} unit="°" />
            <Tooltip
              contentStyle={{ background: c.surface, border: `1px solid ${c.grid}`, borderRadius: 2, fontSize: 12, color: c.ink }}
              labelFormatter={(v) => `${Number(v).toFixed(1)} s`}
              formatter={(v) => `${Number(v).toFixed(1)}°`}
            />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: c.text }} />
            {JOINT_NAMES.map((j) => (
              <Line
                key={j}
                dataKey={j}
                stroke={JOINT_COLORS[j]}
                dot={false}
                strokeWidth={selected === j ? 3 : 2}
                strokeOpacity={selected && selected !== j ? 0.2 : 1}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
