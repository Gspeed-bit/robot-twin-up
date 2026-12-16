"use client";

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { JOINT_COLORS, JOINT_NAMES, type Frame, type JointName } from "@/lib/joints";
import { THEME_COLORS } from "@/lib/theme";
import type { Theme } from "@/hooks/useTheme";

export default function JointChart({
  data,
  windowMs = 10_000,
  selected = null,
  theme = "light",
}: {
  data: Frame[];
  windowMs?: number;
  selected?: JointName | null;
  theme?: Theme;
}) {
  const c = THEME_COLORS[theme];
  const now = data.at(-1)?.t ?? 0;
  // x = seconds relative to now (−10 … 0)
  const rows = data.map((f) => ({ ...f, x: (f.t - now) / 1000 }));

  return (
    <section className="flex h-full min-h-0 flex-col rounded-2xl border border-sand bg-surface/70 p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)]">
      <h2 className="mb-3 font-serif text-lg">
        Joint angles <span className="font-sans text-sm text-slate">· last {windowMs / 1000} s</span>
      </h2>
      <div className="min-h-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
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
              contentStyle={{ background: c.surface, border: `1px solid ${c.grid}`, borderRadius: 10, fontSize: 12, color: c.ink }}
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
