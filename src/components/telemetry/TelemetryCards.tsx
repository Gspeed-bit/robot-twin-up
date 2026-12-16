"use client";

/**
 * Four small read-outs under the scene: message rate, latency, gripper tip position, uptime.
 */
import { useContext, useEffect, useRef, useState } from "react";
import { PanelStyle } from "@/components/ui/Panel";
import type { Vec3 } from "@/lib/robot/kinematics";
import { fmtTime } from "@/lib/format";

type Props = {
  live: boolean;
  connected: boolean;
  rate: number;
  latencyMs: number | null;
  tip: Vec3;
  connectedAt: number | null; // epoch ms the stream connected, if it is
};

function Card({ label, value, unit, hint }: { label: string; value: string; unit?: string; hint?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 rounded-sm border border-sand bg-surface/70 px-4 py-3" title={hint}>
      <span className="text-xs text-slate">{label}</span>
      <span className="truncate font-mono text-lg leading-none tabular-nums text-ink">
        {value}
        {unit && <span className="ml-1 text-xs text-stone">{unit}</span>}
      </span>
    </div>
  );
}

export default function TelemetryCards({ live, connected, rate, latencyMs, tip, connectedAt }: Props) {
  // Clock values are only read in the browser, never during prerendering
  const sessionStart = useRef<number | null>(null);
  const since = useRef<number | null>(connectedAt);
  const [uptime, setUptime] = useState<number | null>(null);
  useEffect(() => {
    since.current = connectedAt;
  }, [connectedAt]);
  useEffect(() => {
    const tick = () => {
      const now = Date.now();
      sessionStart.current ??= now;
      setUptime(now - (since.current ?? sessionStart.current));
    };
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, []);

  const inDrawer = useContext(PanelStyle) === "flat";
  const f = (n: number) => (Math.abs(n) < 0.05 ? "0.0" : n.toFixed(1));
  const rateValue = live && connected ? String(rate) : "—";
  const latencyValue = live && connected && latencyMs !== null ? `${Math.max(0, Math.round(latencyMs))} ms` : "—";
  const uptimeLabel = live && connected ? "Connected for" : "Session";
  const uptimeValue = uptime === null ? "—" : fmtTime(uptime).replace(/\.\d$/, "");

  // In the side panel: a narrow column, so a list of rows (label left, value right)
  if (inDrawer) {
    return (
      <div className="px-5 py-4">
        <div className="mb-5 grid grid-cols-3 gap-2" title="Gripper fingertip position from forward kinematics, scene units">
          {(["x", "y", "z"] as const).map((axis) => (
            <div key={axis} className="rounded-sm border border-sand px-3 py-2.5">
              <div className="text-xs text-slate">Tip {axis}</div>
              <div className="mt-1 font-mono text-lg leading-none tabular-nums">{f(tip[axis])}</div>
            </div>
          ))}
        </div>
        <dl className="text-[13px]">
          {[
            ["Messages per second", rateValue, "WebSocket frames received in the last second"],
            ["Latency", latencyValue, "Time between the server stamping a frame and the browser receiving it (assumes synced clocks)"],
            [uptimeLabel, uptimeValue, undefined],
          ].map(([label, value, hint]) => (
            <div key={label} title={hint} className="flex items-baseline justify-between border-b border-sand/70 py-2.5 last:border-b-0">
              <dt className="text-slate">{label}</dt>
              <dd className="font-mono tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        {!live && <p className="mt-4 text-xs leading-relaxed text-stone">Switch to Live in the Joints tab to see stream rate and latency.</p>}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Card label="Messages per second" value={rateValue} hint="WebSocket frames received in the last second" />
      <Card label="Latency" value={latencyValue} hint="Time between the server stamping a frame and the browser receiving it (assumes synced clocks)" />
      <Card label="Gripper tip (x, y, z)" value={`${f(tip.x)}, ${f(tip.y)}, ${f(tip.z)}`} hint="Gripper fingertip position from forward kinematics, scene units" />
      <Card label={uptimeLabel} value={uptimeValue} />
    </div>
  );
}
