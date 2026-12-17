"use client";

/**
 * RobotTwinDashboard: the whole interactive app.
 *
 * This is the one place where state is "owned". Everything below it is either a
 * presentational component (receives props, calls callbacks) or a hook that
 * encapsulates one behaviour. The data flow is one-directional:
 *
 *   pose source ──► joints ──► 3D scene, sliders, chart, telemetry
 *
 * The pose comes from exactly one source at a time, in this priority order:
 *   1. replay      (a recording is playing or being scrubbed)
 *   2. live stream (Live mode, frames arriving over the WebSocket)
 *   3. manual      (sliders, preset poses, pick & place, all write `manual`)
 */

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import TopBar from "@/components/dashboard/TopBar";
import Drawer, { type DrawerTab } from "@/components/layout/Drawer";
import FleetPanel from "@/components/controls/FleetPanel";
import JogPanel from "@/components/controls/JogPanel";
import JointControls, { type Mode } from "@/components/controls/JointControls";
import PickPlacePanel from "@/components/controls/PickPlacePanel";
import PosesPanel from "@/components/controls/PosesPanel";
import RemoteControlPanel from "@/components/controls/RemoteControlPanel";
import RecorderPanel from "@/components/controls/RecorderPanel";
import SceneToolbar from "@/components/scene/SceneToolbar";
import CollisionBadge from "@/components/scene/CollisionBadge";
import SelectedJointBadge from "@/components/scene/SelectedJointBadge";
import TaskBadge from "@/components/scene/TaskBadge";
import AlarmHistory from "@/components/telemetry/AlarmHistory";
import EventLog from "@/components/telemetry/EventLog";
import JointChart from "@/components/telemetry/JointChart";
import TelemetryCards from "@/components/telemetry/TelemetryCards";

import { useAlarms } from "@/hooks/useAlarms";
import { useEventLog } from "@/hooks/useEventLog";
import { useJointHistory } from "@/hooks/useJointHistory";
import { useJointStream } from "@/hooks/useJointStream";
import { usePickAndPlace } from "@/hooks/usePickAndPlace";
import { linear, usePoseAnimator } from "@/hooks/usePoseAnimator";
import { useRecorder } from "@/hooks/useRecorder";
import { useSavedPoses } from "@/hooks/useSavedPoses";
import { useTheme } from "@/hooks/useTheme";
import { usePanelLayout, type PanelId } from "@/hooks/usePanelLayout";

import { LIMITS, READY, pickJoints, type JointName, type Joints } from "@/lib/robot/joints";
import { nearLimitJoints, tipPosition, type Vec3 } from "@/lib/robot/kinematics";
import { REACH_HOVER, solveReach } from "@/lib/robot/ik";
import { fileName, parseRecording, toCSV, toJSON } from "@/lib/robot/recordingFile";
import { downloadText } from "@/lib/download";
import { BOX_CAPACITY, cellBlocks } from "@/lib/robot/workcell";
import { PART_JOINT, describeCollision, findCollisions } from "@/lib/robot/collision";
import { axisDelta, cartesianPath, graspPosition, poseGap, type Axis } from "@/lib/robot/jog";
import type { CameraView } from "@/lib/scene/cameraViews";

/*
 * Babylon.js touches `window` and WebGL, which don't exist on the server.
 * next/dynamic with ssr: false loads the scene in the browser only, in its own
 * JS chunk, and shows the fallback while it downloads.
 */
const RobotScene = dynamic(() => import("@/components/scene/RobotScene"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-stone">Loading 3D scene…</div>,
});

const capitalize = (s: string) => s[0].toUpperCase() + s.slice(1);

export default function RobotTwinDashboard() {
  // ── UI state ────────────────────────────────────────────────────────────────
  const [mode, setMode] = useState<Mode>("manual");
  const [manual, setManual] = useState<Joints>(READY); // the pose sliders and animations write to
  const [selected, setSelected] = useState<JointName | null>(null); // joint highlighted by clicking
  // `n` increments on every click so choosing the same view twice re-applies it
  const [view, setView] = useState<{ name: CameraView; n: number }>({ name: "iso", n: 0 });
  const [autoRotate, setAutoRotate] = useState(false);
  const [showLimits, setShowLimits] = useState(true);
  const [showEnvelope, setShowEnvelope] = useState(false); // reach envelope overlay
  const [reachMode, setReachMode] = useState(false); // "click to reach"
  const [target, setTarget] = useState<{ point: Vec3; reachable: boolean } | null>(null);

  const { entries, log, clear: clearLog } = useEventLog();
  const { alarms, raise, clear: clearAlarms } = useAlarms(); // warnings, counted for the alarm chart
  const { theme, toggle: toggleTheme } = useTheme();

  // ── Where the pose comes from (see the priority list at the top) ────────────
  // The hook only opens a WebSocket while Live mode is on.
  const [robot, setRobot] = useState("cell-1"); // which robot of the fleet Live mode watches
  const stream = useJointStream(mode === "live", robot);
  const { frame, status, rate, latency, connectedAt } = stream;
  const streamed = mode === "live" && frame ? pickJoints(frame) : null;
  const source = streamed ?? manual;

  const rec = useRecorder(source); // records `source`, so replays never record themselves
  const joints = rec.pose ?? source; // the single pose everything renders

  // Derived data
  const history = useJointHistory(joints); // rolling 10 s for the chart
  const tip = useMemo(() => tipPosition(joints), [joints]); // forward kinematics for telemetry
  const grasp = useMemo(() => graspPosition(joints), [joints]); // the point the jog panel moves
  const collisions = useMemo(() => findCollisions(joints), [joints]); // arm vs floor, stand, box
  const colliding = useMemo(() => [...new Set(collisions.map((c) => PART_JOINT[c.part]))], [collisions]);

  // ── Behaviours that drive the manual pose ──────────────────────────────────
  const poses = usePoseAnimator(joints, setManual);
  const saved = useSavedPoses();

  /** Called before any scripted move: leaves Live mode and stops a replay, so the move is visible. */
  const takeControl = useCallback(() => {
    if (mode === "live") {
      setManual(joints); // continue from where the stream left the arm
      setMode("manual");
      log("Switched to Manual mode");
    }
    if (rec.active) rec.exit();
  }, [mode, joints, log, rec]);

  const pick = usePickAndPlace({ animate: poses.animate, takeControl, log });

  // In Live mode the blocks and gripper come from the streamed robot's work cell
  const cell = mode === "live" ? stream.cell : null;
  const liveBlocks = useMemo(() => (cell ? cellBlocks(cell) : null), [cell]);

  // Gripper and blocks as they are now; the recorder saves them alongside the joints.
  // While replaying, the recording's own snapshot is shown instead.
  const cellNow = useMemo(() => ({ grip: cell ? cell.grip : pick.grip, blocks: liveBlocks ?? pick.blocks }), [cell, pick.grip, pick.blocks, liveBlocks]);
  const { setCell } = rec;
  useEffect(() => setCell(cellNow), [cellNow, setCell]);
  const shown = rec.cell ?? cellNow;

  // ── Event handlers ──────────────────────────────────────────────────────────
  const changeMode = (m: Mode) => {
    if (m === mode) return;
    if (m === "manual") setManual(joints); // keep the arm where the stream left it
    poses.cancel();
    setMode(m);
    log(`Switched to ${capitalize(m)} mode`);
  };

  const runPose = useCallback(
    (name: string, steps: Joints[]) => {
      takeControl();
      poses.animate(name, steps);
      log(`Moving to ${name}`);
    },
    [takeControl, poses, log],
  );

  const select = useCallback(
    (j: JointName | null) => {
      if (j && j !== selected) log(`Inspecting ${j}`);
      setSelected(j);
    },
    [selected, log],
  );

  /**
   * Click to reach: aim the gripper a little above the clicked point.
   * Inverse kinematics gives the joint angles; if there is no solution
   * (too far, too close, or past a joint limit) the arm stays put and we say so.
   */
  const reachTo = (point: Vec3) => {
    if (pick.busy) return; // don't fight the pick & place sequence
    const aim = { ...point, y: point.y + REACH_HOVER };
    const pose = solveReach(aim, joints.wrist);
    setTarget({ point, reachable: !!pose });
    const where = `(${point.x.toFixed(2)}, ${point.y.toFixed(2)}, ${point.z.toFixed(2)})`;
    if (!pose) {
      log(`Can't reach ${where}: out of range or past a joint limit`, "warn");
      raise("reach", "click to reach");
      return;
    }
    takeControl();
    poses.animate("Reach target", [pose], 1000);
    log(`Reaching for ${where}`);
  };

  /**
   * Cartesian jog: a straight-line move of the gripper along one world axis.
   * cartesianPath returns one IK pose per small step; playing them at constant
   * speed (linear easing) makes the gripper trace the line instead of an arc.
   * IK always picks the "elbow up" shape. If the arm is in a different shape
   * (e.g. after moving sliders), it first eases into that shape, then jogs.
   */
  const jog = async (axis: Axis, dir: 1 | -1, size: number) => {
    if (pick.busy) return;
    const path = cartesianPath(joints, axisDelta(axis, dir, size));
    if (!path) {
      log(`Can't jog ${axis.toUpperCase()}${dir > 0 ? "+" : "−"} ${size}: out of reach, past a limit or into the floor`, "warn");
      raise("reach", "jog");
      return;
    }
    takeControl();
    if (poseGap(joints, path[0]) > 5 && !(await poses.animate("Jog", [path[0]], 600))) return;
    poses.animate("Jog", path, 50, linear);
  };

  // ── Recording files ─────────────────────────────────────────────────────────
  const exportRecording = (kind: "json" | "csv") => {
    const name = fileName(kind);
    if (kind === "json") downloadText(name, toJSON(rec.frames, rec.cellTrack), "application/json");
    else downloadText(name, toCSV(rec.frames), "text/csv");
    log(`Exported ${rec.frames.length} frames to ${name}`, "success");
  };

  const importRecording = async (file: File) => {
    if (file.size > 20_000_000) return log(`${file.name} is too big to be a recording`, "warn");
    const result = parseRecording(await file.text());
    if (!result.ok) return log(`Couldn't import ${file.name}: ${result.error}`, "warn");
    poses.cancel();
    rec.load(result.frames, result.cells);
    log(`Imported ${file.name} (${(result.frames[result.frames.length - 1].t / 1000).toFixed(1)} s, press Play)`, "success");
  };

  // ── Two-way control: in Live mode with control, sliders send commands ───────
  // Sends are throttled to ~30 per second (the server also rate-limits), and the
  // last value is always sent so the arm ends exactly where the slider stopped.
  const pendingCmd = useRef<Partial<Joints>>({});
  const cmdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sendCommand = (j: JointName, deg: number) => {
    pendingCmd.current[j] = deg;
    if (cmdTimer.current) return;
    cmdTimer.current = setTimeout(() => {
      stream.command(pendingCmd.current);
      pendingCmd.current = {};
      cmdTimer.current = null;
    }, 33);
  };

  const moveSlider = (j: JointName, deg: number) => {
    if (mode === "live") {
      if (stream.inControl) sendCommand(j, deg);
      return;
    }
    poses.cancel(); // touching a slider interrupts any animation (including pick & place)
    setManual((p) => ({ ...p, [j]: deg }));
  };

  // ── Event log: things that happen without a click ───────────────────────────
  // Each effect compares with the previous value (kept in a ref) so it logs
  // transitions only, not every render.

  const prevStatus = useRef(status);
  useEffect(() => {
    const was = prevStatus.current;
    if (was === status) return;
    prevStatus.current = status;
    if (mode !== "live") return;
    if (status === "open") log("Connected to the joint stream", "success");
    else if (status === "connecting" && was === "closed") log("Connecting to the joint stream…");
    else if (status === "closed" && was === "open") {
      log("Stream disconnected, retrying", "warn");
      raise("stream", "stream");
    }
  }, [status, mode, log, raise]);

  const prevNear = useRef<JointName[]>([]);
  useEffect(() => {
    const near = nearLimitJoints(joints); // joints within 10° of a limit
    for (const j of near) {
      if (!prevNear.current.includes(j)) {
        const [min, max] = LIMITS[j];
        const edge = joints[j] > 0 ? max : min;
        log(`${capitalize(j)} near its ${edge}° limit (${joints[j].toFixed(0)}°)`, "warn");
        raise("limit", j);
      }
    }
    prevNear.current = near;
  }, [joints, log, raise]);

  // Log each new collision once, when it starts (not on every frame while it lasts)
  const prevHits = useRef<string[]>([]);
  useEffect(() => {
    const hits = collisions.map(describeCollision);
    for (const h of hits) {
      if (prevHits.current.includes(h)) continue;
      log(`Collision: ${h}`, "warn");
      raise("collision", h.split(" hits")[0]); // count by part: "gripper", "forearm"…
    }
    prevHits.current = hits;
  }, [collisions, log, raise]);

  // Control replies from the server (only ever about this browser)
  useEffect(() => {
    const c = stream.control;
    if (!c) return;
    if (c.event === "granted") log("You took control of the streamed robot", "success");
    else if (c.event === "denied") log(`Control refused: ${c.reason ?? "unknown reason"}`, "warn");
    else log(`Control handed back to the program (${c.reason ?? "released"})`);
  }, [stream.control, log]);

  // Someone else taking or giving back control is worth a line too
  // (our own take/release is already logged above, so only other people's changes count here)
  const othersInControl = useRef(false);
  useEffect(() => {
    const others = stream.controller === "remote" && !stream.inControl;
    if (others && !othersInControl.current) log("Another user took control of the robot");
    if (!others && othersInControl.current && stream.controller === "program") log("The program is driving the robot again");
    othersInControl.current = others;
  }, [stream.controller, stream.inControl, log]);

  // The streamed cell: log each block that lands in the box, and the box being swapped
  const prevBoxed = useRef<number | null>(null);
  useEffect(() => {
    const boxed = cell?.boxed ?? null;
    const was = prevBoxed.current;
    prevBoxed.current = boxed;
    if (boxed === null || was === null || boxed === was) return;
    if (boxed > was) log(`Block placed in the box (${boxed}/${BOX_CAPACITY})`, "success");
    else if (boxed === 0) log("Box full: swapped for an empty one");
  }, [cell?.boxed, log]);

  const prevRecState = useRef(rec.state);
  useEffect(() => {
    if (prevRecState.current !== rec.state && rec.state === "recording") log("Recording started");
    prevRecState.current = rec.state;
  }, [rec.state, log]);

  useEffect(() => {
    // `frames` is replaced once, when a recording finishes
    if (rec.frames.length > 1 && rec.origin === "recorded") log(`Recorded ${(rec.duration / 1000).toFixed(1)} s (${rec.frames.length} frames)`, "success");
  }, [rec.frames, rec.origin, rec.duration, log]);

  const prevPlaying = useRef(rec.playing);
  useEffect(() => {
    if (!prevPlaying.current && rec.playing) log(`Replaying at ${rec.speed}×`);
    prevPlaying.current = rec.playing;
  }, [rec.playing, rec.speed, log]);

  // Badge on the Joints panel when something other than the user drives the arm
  const override = rec.active ? "Replaying" : poses.running ? `Moving to ${poses.running}` : null;

  // ── Layout ─────────────────────────────────────────────────────────────────
  // Desktop: the 3D scene fills the window and everything else floats over it
  // in panels you can show and hide (top bar buttons or C / G / I / F keys).
  // The middle column between the side panels holds the scene buttons, the
  // badges and the graph, so nothing ever covers the arm itself.
  // Mobile: the same pieces stack in one scrolling column.
  const ui = usePanelLayout();
  const watchingName = mode === "live" ? (stream.fleet.find((r) => r.id === robot)?.name ?? robot) : null;
  const middle = `${ui.open.controls ? "lg:left-[368px]" : "lg:left-3"} ${ui.open.insights ? "lg:right-[344px]" : "lg:right-3"}`;
  const close = (p: PanelId) => () => ui.toggle(p);

  const controlTabs: DrawerTab[] = [
    {
      id: "joints",
      label: "Joints",
      content: (
        <>
          <JointControls
            commanded={mode === "live" ? stream.commanded : null}
            controlling={mode === "live" && stream.inControl}
            mode={mode}
            onModeChange={changeMode}
            joints={joints}
            onJointChange={moveSlider}
            status={status}
            selected={selected}
            onSelect={select}
            override={override}
          />
          {mode === "live" && (
            <FleetPanel
              robots={stream.fleet}
              watching={robot}
              onWatch={(id) => {
                if (id === robot) return;
                setRobot(id);
                log(`Watching ${stream.fleet.find((r) => r.id === id)?.name ?? id}`);
              }}
            />
          )}
          {mode === "live" && (
            <RemoteControlPanel
              connected={status === "open"}
              inControl={stream.inControl}
              controller={stream.controller}
              commanded={stream.commanded}
              actual={joints}
              onTake={stream.take}
              onRelease={stream.release}
            />
          )}
        </>
      ),
    },
    { id: "move", label: "Move", content: <JogPanel position={grasp} onJog={jog} disabled={rec.active || pick.busy} /> },
    {
      id: "tasks",
      label: "Tasks",
      content: (
        <>
          <PickPlacePanel busy={pick.busy} inBox={pick.inBox} onRun={pick.run} onEmpty={pick.emptyBox} disabled={rec.active} />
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
        </>
      ),
    },
    {
      id: "record",
      label: "Record",
      badge: rec.state === "recording" ? <span aria-label="recording" className="h-1.5 w-1.5 rounded-full bg-danger" /> : undefined,
      content: <RecorderPanel rec={rec} onExport={exportRecording} onImport={importRecording} />,
    },
  ];

  const insightTabs: DrawerTab[] = [
    {
      id: "telemetry",
      label: "Telemetry",
      content: (
        <TelemetryCards
          live={mode === "live"}
          connected={status === "open"}
          rate={rate}
          latencyMs={latency}
          tip={tip}
          connectedAt={mode === "live" ? connectedAt : null}
        />
      ),
    },
    {
      id: "alarms",
      label: "Alarms",
      badge: alarms.length > 0 ? <span className="rounded-[2px] bg-danger/10 px-1 text-[11px] tabular-nums text-danger">{alarms.length}</span> : undefined,
      content: <AlarmHistory alarms={alarms} onClear={clearAlarms} theme={theme} />,
    },
    { id: "log", label: "Log", content: <EventLog entries={entries} onClear={clearLog} /> },
  ];

  return (
    <main className="relative flex min-h-screen flex-col gap-3 bg-ivory p-3 text-ink lg:block lg:h-screen lg:overflow-hidden lg:p-0">
      {/* The arm, edge to edge. Overlays below use pointer-events-none wrappers so drags reach the canvas. */}
      <div className="relative order-2 h-[60vh] overflow-hidden rounded-md border border-sand lg:absolute lg:inset-0 lg:h-auto lg:rounded-none lg:border-0">
        <RobotScene
          joints={joints}
          selected={selected}
          colliding={colliding}
          onSelect={select}
          view={view}
          autoRotate={autoRotate}
          showLimits={showLimits}
          showEnvelope={showEnvelope}
          theme={theme}
          grip={shown.grip}
          blocks={shown.blocks}
          reachMode={reachMode}
          onReachTarget={reachTo}
          target={reachMode ? target : null}
        />
      </div>

      <div className="order-1 lg:absolute lg:inset-x-3 lg:top-3 lg:z-20">
        <TopBar
          theme={theme}
          onToggleTheme={toggleTheme}
          context={watchingName ? `${watchingName} (live)` : "4-axis arm, manual control"}
          open={ui.open}
          onToggle={ui.toggle}
          focused={ui.focused}
          onFocus={ui.focus}
          sceneTools={null}
        />
      </div>

      {/* Middle column: scene buttons on top, badges, then the graph at the bottom */}
      <div className={`pointer-events-none order-3 flex justify-center lg:absolute lg:top-[76px] lg:z-10 ${middle}`}>
        <SceneToolbar
          onView={(v) => setView((p) => ({ name: v, n: p.n + 1 }))}
          autoRotate={autoRotate}
          onAutoRotate={setAutoRotate}
          showLimits={showLimits}
          onShowLimits={setShowLimits}
          showEnvelope={showEnvelope}
          onShowEnvelope={setShowEnvelope}
          reachMode={reachMode}
          onReachMode={(on) => {
            setReachMode(on);
            setTarget(null);
            if (on) log("Click to reach: click the floor or the stand");
          }}
        />
      </div>
      {collisions.length > 0 && (
        <div className={`order-3 flex justify-center lg:absolute lg:top-[124px] lg:z-10 ${middle}`}>
          <CollisionBadge messages={collisions.map(describeCollision)} />
        </div>
      )}
      {(selected || cell) && (
        <div
          className={`pointer-events-none order-3 flex flex-wrap items-center justify-center gap-2 lg:absolute lg:z-10 ${middle} ${
            ui.open.graph ? "lg:bottom-[228px]" : "lg:bottom-5"
          }`}
        >
          {cell && <TaskBadge robot={watchingName ?? robot} cell={cell} />}
          {selected && <SelectedJointBadge joint={selected} angle={joints[selected]} onClear={() => setSelected(null)} />}
        </div>
      )}

      {ui.open.controls && (
        <Drawer
          label="Controls"
          tabs={controlTabs}
          active={ui.tabs.controls}
          onChange={(t) => ui.setTab("controls", t)}
          onClose={close("controls")}
          className="order-4 max-h-[80vh] lg:absolute lg:bottom-3 lg:left-3 lg:top-[76px] lg:z-10 lg:max-h-none lg:w-[344px]"
        />
      )}

      {ui.open.graph && (
        <div className={`order-5 h-64 lg:absolute lg:bottom-3 lg:z-10 lg:h-[208px] ${middle}`}>
          <JointChart data={history} selected={selected} theme={theme} onClose={close("graph")} />
        </div>
      )}

      {ui.open.insights && (
        <Drawer
          label="Insights"
          tabs={insightTabs}
          active={ui.tabs.insights}
          onChange={(t) => ui.setTab("insights", t)}
          onClose={close("insights")}
          className="order-6 max-h-[80vh] lg:absolute lg:bottom-3 lg:right-3 lg:top-[76px] lg:z-10 lg:max-h-none lg:w-[320px]"
        />
      )}
    </main>
  );
}
