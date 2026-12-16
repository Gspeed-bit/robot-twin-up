"use client";

/**
 * Scrolling, newest-first list of what happened (aria-live so screen readers announce new entries).
 */
import type { LogEntry } from "@/hooks/useEventLog";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";

const DOT = { info: "bg-sky", success: "bg-olive", warn: "bg-clay" } as const;

export default function EventLog({ entries, onClear }: { entries: LogEntry[]; onClear: () => void }) {
  return (
    <Panel
      title="Event log"
      action={
        entries.length > 0 && (
          <Button onClick={onClear} className="!px-2 !py-0.5 text-xs">
            Clear
          </Button>
        )
      }
    >
      {entries.length === 0 ? (
        <p className="text-xs text-slate">Connections, mode changes, limits and recordings will show up here.</p>
      ) : (
        <ol className="-mx-1 flex max-h-56 flex-col overflow-y-auto pr-1 text-sm" aria-live="polite">
          {entries.map((e) => (
            <li key={e.id} className="flex items-start gap-2.5 rounded-sm px-1 py-1 hover:bg-cream">
              <span className="pt-0.5 font-mono text-[11px] tabular-nums text-stone">
                {new Date(e.t).toLocaleTimeString([], { hour12: false })}
              </span>
              <span className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${DOT[e.kind]}`} />
              <span className="text-ink/90">{e.text}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
