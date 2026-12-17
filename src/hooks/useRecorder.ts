"use client";

/**
 * Record & replay.
 *
 * Recording samples the pose at 30 Hz with timestamps relative to the start.
 * Playback runs its own clock with requestAnimationFrame (× speed) and asks
 * sampleAt() for the pose at that time, which interpolates between the two
 * nearest frames. So replay is smooth at 0.5×, 1× or 2×, and scrubbing works
 * at any position, not just on recorded frames.
 *
 * Alongside the joints it keeps a second, much smaller track: the gripper and
 * the blocks (CellSnapshot), saved only when they change. Replay shows the
 * snapshot in force at the current time, so a pick & place plays back with
 * its blocks being picked up and dropped into the box.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { sampleAt } from "@/lib/robot/kinematics";
import type { Frame, Joints } from "@/lib/robot/joints";
import { snapshotAt, type CellSnapshot } from "@/lib/robot/workcell";

export const MAX_RECORD_MS = 60_000;
export type RecorderState = "idle" | "recording" | "ready";

/**
 * Records the pose at 30 Hz and plays it back.
 * While `active` is true, `pose` is the replayed pose and should drive the arm.
 */
export function useRecorder(current: Joints) {
  const latest = useRef(current);
  useEffect(() => {
    latest.current = current;
  }, [current]);

  const [state, setState] = useState<RecorderState>("idle");
  const [frames, setFrames] = useState<Frame[]>([]);
  const [cellTrack, setCellTrack] = useState<CellSnapshot[]>([]);
  // The live gripper and blocks, set by the dashboard (see `setCell`), read by the 30 Hz sampler
  const cellNow = useRef<Omit<CellSnapshot, "t"> | null>(null);
  const setCell = useCallback((c: Omit<CellSnapshot, "t">) => {
    cellNow.current = c;
  }, []);
  const [origin, setOrigin] = useState<"recorded" | "file">("recorded"); // where `frames` came from
  const [elapsed, setElapsed] = useState(0); // recording length so far
  const [active, setActive] = useState(false); // replay drives the arm
  const [playing, setPlaying] = useState(false);
  const [position, setPositionState] = useState(0); // ms into the recording
  const pos = useRef(0);
  const setPosition = useCallback((ms: number) => {
    pos.current = ms;
    setPositionState(ms);
  }, []);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(false);

  const duration = frames.length > 1 ? frames[frames.length - 1].t : 0;

  // Recording: sample at 30 Hz, relative timestamps
  useEffect(() => {
    if (state !== "recording") return;
    const start = performance.now();
    const buf: Frame[] = [];
    const track: CellSnapshot[] = [];
    let last: Omit<CellSnapshot, "t"> | null = null;
    const id = setInterval(() => {
      const t = performance.now() - start;
      buf.push({ t, ...latest.current });
      // A new snapshot only when the blocks list or the gripper changed
      const c = cellNow.current;
      if (c && (!last || c.blocks !== last.blocks || c.grip !== last.grip)) {
        track.push({ t, ...c });
        last = c;
      }
      setElapsed(t);
      if (t >= MAX_RECORD_MS) {
        setFrames(buf.slice());
        setCellTrack(track.slice());
        setState("ready");
      }
    }, 1000 / 30);
    return () => {
      clearInterval(id);
      if (buf.length > 1) {
        setFrames(buf.slice());
        setCellTrack(track.slice());
      }
    };
  }, [state]);

  // Playback clock
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = (now - prev) * speed;
      prev = now;
      let next = pos.current + dt;
      if (next >= duration) {
        if (loop && duration > 0) next %= duration;
        else {
          setPosition(duration);
          setPlaying(false);
          return;
        }
      }
      setPosition(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, loop, duration, setPosition]);

  const startRecording = useCallback(() => {
    setActive(false);
    setPlaying(false);
    setElapsed(0);
    setFrames([]); // the old take (recorded or imported) is replaced
    setCellTrack([]);
    setOrigin("recorded");
    setState("recording");
  }, []);
  const stopRecording = useCallback(() => setState("ready"), []);
  const play = useCallback(() => {
    setActive(true);
    if (pos.current >= duration) setPosition(0);
    setPlaying(true);
  }, [duration, setPosition]);
  const pause = useCallback(() => setPlaying(false), []);
  const exit = useCallback(() => {
    setPlaying(false);
    setActive(false);
    setPosition(0);
  }, [setPosition]);
  const seek = useCallback((ms: number) => {
    setActive(true);
    setPosition(ms);
  }, [setPosition]);
  const clear = useCallback(() => {
    exit();
    setFrames([]);
    setCellTrack([]);
    setState("idle");
  }, [exit]);

  /** Replaces the recording with one loaded from a file, ready to play. */
  const load = useCallback(
    (loaded: Frame[], cells: CellSnapshot[] = []) => {
      exit();
      setOrigin("file");
      setFrames(loaded);
      setCellTrack(cells);
      setState("ready");
    },
    [exit],
  );

  const pose = active ? sampleAt(frames, position) : null;
  /** While replaying: the gripper and blocks at this point of the recording (null if it has none). */
  const cell = active ? snapshotAt(cellTrack, position) : null;

  return {
    state, frames, cellTrack, cell, setCell, origin, elapsed, duration, active, playing, position, speed, loop, pose,
    startRecording, stopRecording, play, pause, exit, seek, clear, load, setSpeed, setLoop,
  };
}

export type Recorder = ReturnType<typeof useRecorder>;
