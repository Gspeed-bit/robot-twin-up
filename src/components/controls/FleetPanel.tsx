"use client";

/**
 * Fleet overview (Live mode): every robot the server simulates, who is driving
 * each one, and what it's doing right now. Pick one
 * to watch it in the 3D view. Updates twice a second from the server's summary.
 */
import type { FleetRobot } from "@/hooks/useJointStream";
import { Panel } from "@/components/ui/Panel";

type Props = { robots: FleetRobot[]; watching: string; onWatch: (id: string) => void };

export default function FleetPanel({ robots, watching, onWatch }: Props) {
  return (
    <Panel title="Fleet" action={<span className="font-mono text-xs text-slate">{robots.length} robots</span>}>
      {robots.length === 0 ? (
        <p className="text-xs text-slate">Waiting for the server…</p>
      ) : (
        <ul className="grid grid-cols-3 gap-2" aria-label="Robots">
          {robots.map((r) => {
            const active = r.id === watching;
            return (
              <li key={r.id}>
                <button
                  onClick={() => onWatch(r.id)}
                  aria-pressed={active}
                  className={`flex w-full flex-col items-start gap-1 rounded-sm px-2.5 py-2 text-left ring-1 transition ${
                    active ? "bg-clay/10 ring-clay/40" : "ring-sand hover:bg-cream"
                  }`}
                >
                  <span className={`text-sm ${active ? "font-medium text-clay-dark" : "text-ink"}`}>{r.name}</span>
                  <span className="flex items-center gap-1.5 text-[11px] text-slate">
                    <span className={`h-1.5 w-1.5 rounded-full ${r.controller === "remote" ? "bg-clay" : "bg-olive"}`} />
                    {r.controller === "remote" ? "Remote" : "Program"}
                  </span>
                  <span className="line-clamp-2 min-h-[2lh] text-[11px] leading-snug text-stone" title={r.task ?? undefined}>
                    {r.controller === "remote" ? `base ${r.base.toFixed(0)}°` : (r.task ?? "")}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-stone">{r.boxed} in box</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
