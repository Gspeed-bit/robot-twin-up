"use client";

/**
 * Record & replay panel: record button, play/pause, scrubber, speed and loop,
 * plus export (JSON / CSV) and import. All the logic lives in useRecorder and
 * lib/robot/recordingFile; this component only renders it.
 */
import { useRef } from "react";
import { MAX_RECORD_MS, type Recorder } from "@/hooks/useRecorder";
import { Button } from "@/components/ui/Button";
import { Panel } from "@/components/ui/Panel";
import { fmtTime } from "@/lib/format";

const SPEEDS = [0.5, 1, 2];

type Props = {
  rec: Recorder;
  onExport: (kind: "json" | "csv") => void;
  /** Receives the chosen file; the dashboard reads, validates and loads it. */
  onImport: (file: File) => void;
};

export default function RecorderPanel({ rec, onExport, onImport }: Props) {
  const recording = rec.state === "recording";
  const fileInput = useRef<HTMLInputElement>(null);
  return (
    <Panel
      title="Record & replay"
      action={
        recording ? (
          <span className="inline-flex items-center gap-2 font-mono text-xs text-clay-dark">
            <span className="h-2 w-2 animate-pulse rounded-full bg-clay" />
            REC {fmtTime(rec.elapsed)}
          </span>
        ) : rec.state === "ready" ? (
          <span className="flex items-center gap-3">
            <span className="font-mono text-xs text-slate">{rec.frames.length} frames</span>
            <Button onClick={rec.clear} className="!px-2 !py-0.5 text-xs">
              Clear
            </Button>
          </span>
        ) : null
      }
    >
      <div className="flex flex-wrap gap-2">
        {recording ? (
          <Button variant="primary" onClick={rec.stopRecording}>
            <span className="h-2.5 w-2.5 rounded-[2px] bg-white" /> Stop
          </Button>
        ) : (
          <Button onClick={rec.startRecording}>
            <span className="h-2.5 w-2.5 rounded-full bg-clay" /> {rec.state === "ready" ? "Record again" : "Record"}
          </Button>
        )}
        {rec.state === "ready" && (
          <>
            {rec.playing ? (
              <Button variant="soft" onClick={rec.pause}>
                ❚❚ Pause
              </Button>
            ) : (
              <Button variant="soft" onClick={rec.play}>
                ▶ Play
              </Button>
            )}
            {rec.active && <Button onClick={rec.exit}>Exit replay</Button>}
          </>
        )}
      </div>

      {/* Files: a hidden <input type="file"> opened by a normal-looking button */}
      <div className="flex flex-wrap items-center gap-2 border-t border-sand pt-3">
        <Button onClick={() => fileInput.current?.click()} disabled={recording} className="!px-2.5 !py-1 text-xs">
          Import…
        </Button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,.csv,application/json,text/csv"
          aria-label="Import a recording"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImport(file);
            e.target.value = ""; // so choosing the same file again still fires onChange
          }}
        />
        {rec.state === "ready" && (
          <>
            <Button onClick={() => onExport("json")} className="!px-2.5 !py-1 text-xs">
              Export JSON
            </Button>
            <Button onClick={() => onExport("csv")} className="!px-2.5 !py-1 text-xs">
              Export CSV
            </Button>
          </>
        )}
      </div>

      {rec.state === "ready" ? (
        <>
          <div className="flex flex-col gap-1">
            <input
              type="range"
              aria-label="Replay position"
              min={0}
              max={rec.duration}
              step={1}
              value={rec.position}
              onChange={(e) => rec.seek(Number(e.target.value))}
              className="w-full"
              style={{ "--pct": `${rec.duration ? (rec.position / rec.duration) * 100 : 0}%` } as React.CSSProperties}
            />
            <div className="flex justify-between font-mono text-[11px] text-slate">
              <span>{fmtTime(rec.position)}</span>
              <span>{fmtTime(rec.duration)}</span>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 text-sm">
            <div className="inline-flex rounded-sm bg-cream p-0.5">
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  onClick={() => rec.setSpeed(s)}
                  className={`rounded-sm px-2.5 py-1 font-mono text-xs ${rec.speed === s ? "bg-surface text-ink shadow-sm" : "text-slate"}`}
                >
                  {s}×
                </button>
              ))}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate">
              <input type="checkbox" checked={rec.loop} onChange={(e) => rec.setLoop(e.target.checked)} />
              Loop
            </label>
          </div>
        </>
      ) : (
        !recording && (
          <p className="text-xs leading-relaxed text-slate">
            Captures whatever the arm does, live or manual, at 30 Hz for up to {MAX_RECORD_MS / 1000} s.
          </p>
        )
      )}
    </Panel>
  );
}
