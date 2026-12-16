"use client";

/**
 * Four small read-outs under the scene: message rate, latency, gripper tip position, uptime.
 */
import { useEffect, useRef, useState } from "react";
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
    <div className="flex min-w-0 flex-col gap-1 rounded-sm border border-sand bg-surface/70 px-4 py-3" title={hint}>
      <span className="text-[11px] uppercase tracking-wide text-slate">{label}</span>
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

  const f = (n: number) => (Math.abs(n) < 0.05 ? "0.0" : n.toFixed(1));
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Card label="Messages / s" value={live && connected ? String(rate) : "—"} hint="WebSocket frames received in the last second" />
      <Card
        label="Latency"
        value={live && connected && latencyMs !== null ? String(Math.max(0, Math.round(latencyMs))) : "—"}
        unit={live && connected ? "ms" : undefined}
        hint="Time between the server stamping a frame and the browser receiving it (assumes synced clocks)"
      />
      <Card label="Tip x · y · z" value={`${f(tip.x)} · ${f(tip.y)} · ${f(tip.z)}`} hint="Gripper fingertip position from forward kinematics, scene units" />
      <Card label={live && connected ? "Connected for" : "Session"} value={uptime === null ? "—" : fmtTime(uptime).replace(/\.\d$/, "")} />
    </div>
  );
}
