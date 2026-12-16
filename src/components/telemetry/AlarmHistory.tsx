"use client";

/**
 * Alarm history: how many warnings of each kind in each of the last 10 minutes
 * (stacked bars), totals per kind, and which joint or part raised the most.
 */
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ALARM_COLORS, ALARM_KINDS, ALARM_LABELS, bucketAlarms, countByKind, topSource, type Alarm } from "@/lib/robot/alarms";
import { THEME_COLORS, type Theme } from "@/lib/theme";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";

type Props = { alarms: Alarm[]; onClear: () => void; theme: Theme };

export default function AlarmHistory({ alarms, onClear, theme }: Props) {
  const c = THEME_COLORS[theme];
  // The chart's "now" ticks every few seconds so old alarms slide left even when nothing new happens.
  // (Reading the clock during render isn't allowed, so it lives in state, set from a timer.)
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 5_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);
  // A brand-new alarm must show at once, even between ticks
  const at = Math.max(now, alarms.at(-1)?.t ?? 0);

  const rows = useMemo(() => bucketAlarms(alarms, at), [alarms, at]);
  const totals = useMemo(() => countByKind(alarms), [alarms]);
  const top = useMemo(() => topSource(alarms), [alarms]);

  return (
    <Panel
      title="Alarm history"
      action={
        alarms.length > 0 && (
          <Button onClick={onClear} className="!px-2 !py-0.5 text-xs">
            Reset
          </Button>
        )
      }
    >
      <ul className="grid grid-cols-2 gap-2" aria-label="Alarm totals this session">
        {ALARM_KINDS.map((k) => (
          <li key={k} className="flex items-center justify-between rounded-sm bg-cream px-2.5 py-1.5 text-xs">
            <span className="flex items-center gap-2 text-slate">
              <span className="h-2 w-2 rounded-full" style={{ background: ALARM_COLORS[k] }} />
              {ALARM_LABELS[k]}
            </span>
            <span className="font-mono tabular-nums text-ink">{totals[k]}</span>
          </li>
        ))}
      </ul>

      {/* The bars are decorative for screen readers: the totals above carry the same information */}
      <div className="h-32" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart accessibilityLayer={false} data={rows} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barCategoryGap={3}>
            <XAxis dataKey="label" stroke={c.axis} tick={{ fill: c.text }} fontSize={10} interval={2} tickLine={false} />
            <YAxis allowDecimals={false} stroke={c.axis} tick={{ fill: c.text }} fontSize={10} width={24} />
            <Tooltip
              cursor={{ fill: c.grid, opacity: 0.4 }}
              contentStyle={{ background: c.surface, border: `1px solid ${c.grid}`, borderRadius: 2, fontSize: 12, color: c.ink }}
            />
            {ALARM_KINDS.map((k) => (
              <Bar key={k} dataKey={k} name={ALARM_LABELS[k]} stackId="a" fill={ALARM_COLORS[k]} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      <p className="text-xs text-slate">
        {top ? (
          <>
            Most alarms: <span className="font-medium capitalize text-ink">{top.source}</span> ({top.count}). Last 10 minutes, per
            minute.
          </>
        ) : (
          "No alarms yet. Limits, collisions, unreachable targets and stream drops are counted here."
        )}
      </p>
    </Panel>
  );
}
