"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JointControls, { type Mode } from "@/components/JointControls";
import JointChart from "@/components/JointChart";
import PosesPanel from "@/components/PosesPanel";
import RecorderPanel from "@/components/RecorderPanel";
import Telemetry from "@/components/Telemetry";
import EventLog from "@/components/EventLog";
import SceneToolbar from "@/components/SceneToolbar";
import { useJointStream } from "@/hooks/useJointStream";
import { useTheme } from "@/hooks/useTheme";
import ThemeToggle from "@/components/ThemeToggle";
import { useJointHistory } from "@/hooks/useJointHistory";
import { useRecorder } from "@/hooks/useRecorder";
import { usePoseAnimator } from "@/hooks/usePoseAnimator";
import { useSavedPoses } from "@/hooks/useSavedPoses";
import { useEventLog } from "@/hooks/useEventLog";
import { JOINT_COLORS, LIMITS, READY, pickJoints, type JointName, type Joints } from "@/lib/joints";
import { nearLimitJoints, tipPosition } from "@/lib/kinematics";
import type { CameraView } from "@/lib/camera";

const RobotScene = dynamic(() => import("@/components/RobotScene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-stone">Loading 3D scene…</div>,
});

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export default function Page() {
  const [mode, setMode] = useState<Mode>("manual");
  const [manual, setManual] = useState<Joints>(READY);
  const [selected, setSelected] = useState<JointName | null>(null);
  const [view, setView] = useState<{ name: CameraView; n: number }>({ name: "iso", n: 0 });
  const [autoRotate, setAutoRotate] = useState(false);
  const [showLimits, setShowLimits] = useState(true);

  const { entries, log, clear: clearLog } = useEventLog();
  const { theme, toggle: toggleTheme } = useTheme();
  const { frame, status, rate, latency, connectedAt } = useJointStream(mode === "live");

  const streamed: Joints | null =
    mode === "live" && frame ? pickJoints(frame) : null;
  const source = streamed ?? manual;

  const rec = useRecorder(source);
  const joints = rec.pose ?? source; // replay wins while active
  const history = useJointHistory(joints);
  const tip = useMemo(() => tipPosition(joints), [joints]);

  const poses = usePoseAnimator(joints, setManual);
  const saved = useSavedPoses();

  // ── Event log: connection changes
  const prevStatus = useRef(status);
  useEffect(() => {
    if (prevStatus.current === status) return;
    const was = prevStatus.current;
    prevStatus.current = status;
    if (mode !== "live") return;
    if (status === "open") log("Connected to the joint stream", "success");
    else if (status === "connecting" && was === "closed") log("Connecting to the joint stream…");
    else if (status === "closed" && was === "open") log("Stream disconnected, retrying", "warn");
  }, [status, mode, log]);

  // ── Event log: joints entering the last 10° of their range
  const prevNear = useRef<JointName[]>([]);
  useEffect(() => {
    const near = nearLimitJoints(joints);
    for (const j of near) {
      if (!prevNear.current.includes(j)) {
        const [min, max] = LIMITS[j];
        const edge = joints[j] > 0 ? max : min;
        log(`${cap(j)} near its ${edge}° limit (${joints[j].toFixed(0)}°)`, "warn");
      }
    }
    prevNear.current = near;
  }, [joints, log]);

  const changeMode = (m: Mode) => {
    if (m === mode) return;
    if (m === "manual") setManual(joints); // keep the arm where the stream left it
    poses.cancel();
    setMode(m);
    log(`Switched to ${cap(m)} mode`);
  };

  const runPose = useCallback(
    (name: string, steps: Joints[]) => {
      if (mode === "live") {
        setManual(joints);
        setMode("manual");
        log("Switched to Manual mode");
      }
      poses.animate(name, steps);
      log(`Moving to ${name}`);
    },
    [mode, joints, poses, log],
  );

  const select = useCallback(
    (j: JointName | null) => {
      setSelected((cur) => {
        if (cur !== j && j) log(`Inspecting ${j}`);
        return j;
      });
    },
    [log],
  );

  // Recorder events
  const prevRec = useRef(rec.state);
  useEffect(() => {
    if (prevRec.current !== rec.state && rec.state === "recording") log("Recording started");
    prevRec.current = rec.state;
  }, [rec.state, log]);
  useEffect(() => {
    if (rec.frames.length > 1)
      log(`Recorded ${(rec.duration / 1000).toFixed(1)} s (${rec.frames.length} frames)`, "success");
  }, [rec.frames, rec.duration, log]);
  const prevPlaying = useRef(rec.playing);
  useEffect(() => {
    if (prevPlaying.current !== rec.playing && rec.playing) log(`Replaying at ${rec.speed}×`);
    prevPlaying.current = rec.playing;
  }, [rec.playing, rec.speed, log]);

  const override = rec.active ? "Replaying" : poses.running ? `Moving to ${poses.running}` : null;

  return (
    <main className="flex min-h-screen flex-col bg-ivory text-ink lg:h-screen">
      <header className="flex items-center justify-between border-b border-sand px-6 py-4">
        <div className="flex items-center gap-3">
          <span aria-hidden className="grid h-8 w-8 place-items-center rounded-lg bg-clay text-white">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 21h10M9 21v-4L13 8l6 3" />
              <path d="M19 11l1.5-2.5M19 11l2 1.5" />
            </svg>
          </span>
          <h1 className="font-serif text-xl tracking-tight">
            Robot Twin <span className="font-sans text-sm text-slate">· 4-axis arm</span>
          </h1>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden text-xs text-slate md:inline">Drag to orbit · scroll to zoom · click a joint to inspect it</span>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      <div className="grid flex-1 gap-5 p-5 lg:min-h-0 lg:grid-cols-[1fr_380px]">
        {/* Left: scene, telemetry, chart */}
        <div className="flex min-w-0 flex-col gap-4 lg:min-h-0">
          <div className="relative h-[55vh] overflow-hidden rounded-2xl border border-sand bg-ivory lg:h-auto lg:min-h-0 lg:flex-1">
            <RobotScene
              joints={joints}
              selected={selected}
              onSelect={select}
              view={view}
              autoRotate={autoRotate}
              showLimits={showLimits}
              theme={theme}
            />
            <div className="pointer-events-none absolute inset-x-3 top-3 flex justify-end">
              <SceneToolbar
                onView={(v) => setView((p) => ({ name: v, n: p.n + 1 }))}
                autoRotate={autoRotate}
                onAutoRotate={setAutoRotate}
                showLimits={showLimits}
                onShowLimits={setShowLimits}
              />
            </div>
            {selected && (
              <div className="absolute bottom-3 left-3 flex items-center gap-3 rounded-xl border border-sand bg-ivory/95 px-3.5 py-2.5 text-sm shadow-sm backdrop-blur">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: JOINT_COLORS[selected] }} />
                <span className="font-serif capitalize">{selected}</span>
                <span className="font-mono tabular-nums">{joints[selected].toFixed(1)}°</span>
                <span className="font-mono text-xs text-stone">
                  range {LIMITS[selected][0]}° to {LIMITS[selected][1]}°
                </span>
                <button onClick={() => setSelected(null)} className="text-stone hover:text-clay-dark" aria-label="Clear selection">
                  ×
                </button>
              </div>
            )}
          </div>

          <Telemetry
            live={mode === "live"}
            connected={status === "open"}
            rate={rate}
            latencyMs={latency}
            tip={tip}
            connectedAt={mode === "live" ? connectedAt : null}
          />

          <div className="h-64 shrink-0 lg:h-60">
            <JointChart data={history} selected={selected} theme={theme} />
          </div>
        </div>

        {/* Right: controls */}
        <aside className="flex flex-col gap-4 lg:min-h-0 lg:overflow-y-auto lg:pr-1">
          <JointControls
            mode={mode}
            onModeChange={changeMode}
            joints={joints}
            onJointChange={(j, deg) => {
              poses.cancel();
              setManual((p) => ({ ...p, [j]: deg }));
            }}
            status={status}
            selected={selected}
            onSelect={select}
            override={override}
          />
          <PosesPanel
            running={poses.running}
            onRun={runPose}
            saved={saved.poses}
            onSave={(name) => {
              saved.save(name, joints);
              log(`Saved pose “${name}”`, "success");
            }}
            onDelete={saved.remove}
            disabled={rec.active}
          />
          <RecorderPanel rec={rec} />
          <EventLog entries={entries} onClear={clearLog} />
        </aside>
      </div>
    </main>
  );
}
