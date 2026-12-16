"use client";

/**
 * WebSocket client for the live joint stream.
 *
 * - Opens a socket only while `enabled` (Live mode), and closes it on cleanup.
 * - Reconnects automatically with exponential back-off: 1 s, 2 s, 4 s … capped at 10 s,
 *   so a server restart heals itself without hammering the server.
 * - Every message goes through parseFrame, so bad data can never move the arm.
 * - Also measures messages per second and mean latency (receive time − server timestamp)
 *   once per second for the telemetry cards.
 * - Fleet: the server simulates several robots. `robot` picks which one to watch (a
 *   "subscribe" message, sent on connect and on every change); a twice-a-second
 *   `fleet` summary lists them all for the overview.
 * - Two-way control: `take(token)`, `command(joints)` and `release()` send messages back
 *   to the server. Frames say who drives the arm and, while a browser does, the commanded
 *   pose (`cmd`), so the UI can show commanded vs actual.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { parseFrame, type Frame, type Joints } from "@/lib/robot/joints";
import { parseCell, type CellState } from "@/lib/robot/workcell";

/** What the server says about control, sent only to the browser it concerns. */
export type ControlEvent = { event: "granted" | "denied" | "released"; reason?: string; at: number };

/** One robot in the fleet overview. */
export type FleetRobot = Joints & { id: string; name: string; controller: "program" | "remote"; task: string | null; boxed: number };

/** Validates the fleet summary: anything malformed is dropped, angles go through parseFrame. */
function parseFleet(raw: unknown): FleetRobot[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((r) => {
    if (!r || typeof r !== "object") return [];
    const { id, name, controller, task, boxed } = r as Record<string, unknown>;
    const pose = parseFrame({ ...(r as object), t: 0 });
    if (typeof id !== "string" || typeof name !== "string" || !pose) return [];
    const { base, shoulder, elbow, wrist } = pose;
    return [
      {
        id,
        name,
        controller: controller === "remote" ? "remote" : "program",
        task: typeof task === "string" ? task.slice(0, 60) : null,
        boxed: typeof boxed === "number" && Number.isFinite(boxed) ? boxed : 0,
        base,
        shoulder,
        elbow,
        wrist,
      },
    ];
  });
}

const sameCell = (a: CellState | null, b: CellState | null) =>
  a === b ||
  (!!a && !!b && a.task === b.task && a.grip === b.grip && a.held === b.held && a.onStand === b.onStand && a.cycle === b.cycle && a.boxed === b.boxed);

export type Status = "connecting" | "open" | "closed";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8080";

export function useJointStream(enabled: boolean, robot: string | null = null, url: string = WS_URL) {
  const [fleet, setFleet] = useState<FleetRobot[]>([]);
  const robotRef = useRef(robot); // read inside socket handlers without reconnecting on change
  useEffect(() => {
    robotRef.current = robot;
  }, [robot]);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [status, setStatus] = useState<Status>("closed");
  const [rate, setRate] = useState(0); // messages per second
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [latency, setLatency] = useState<number | null>(null); // mean ms over the last second
  const [controller, setController] = useState<"program" | "remote">("program");
  const [commanded, setCommanded] = useState<Joints | null>(null); // the target while someone controls the arm
  const [control, setControl] = useState<ControlEvent | null>(null); // last control reply to us
  // The work cell (blocks, gripper, task) while the program drives; null while someone has control
  const [cell, setCell] = useState<CellState | null>(null);
  const socket = useRef<WebSocket | null>(null);
  const count = useRef(0);
  const latencySum = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let ws: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    let attempt = 0;

    const connect = () => {
      setStatus("connecting");
      ws = new WebSocket(url);
      socket.current = ws;
      ws.onopen = () => {
        attempt = 0;
        if (robotRef.current) ws?.send(JSON.stringify({ type: "subscribe", robot: robotRef.current }));
        setStatus("open");
        setConnectedAt(Date.now());
      };
      ws.onmessage = (e) => {
        let data: unknown;
        try {
          data = JSON.parse(e.data);
        } catch {
          return;
        }
        const msg = data as {
          type?: unknown;
          event?: unknown;
          reason?: unknown;
          controller?: unknown;
          cmd?: unknown;
          cell?: unknown;
          robot?: unknown;
          robots?: unknown;
        };
        if (msg.type === "fleet") {
          setFleet(parseFleet(msg.robots));
          return;
        }
        // Just after switching robots, a frame or two of the old one can still arrive: skip them
        if (robotRef.current && typeof msg.robot === "string" && msg.robot !== robotRef.current) return;
        if (msg.type === "control") {
          if (msg.event === "granted" || msg.event === "denied" || msg.event === "released") {
            setControl({ event: msg.event, reason: typeof msg.reason === "string" ? msg.reason : undefined, at: Date.now() });
            // Update "who drives" now rather than on the next frame, so the UI never briefly
            // shows our own release as "another user" still in control
            if (msg.event === "granted") setController("remote");
            if (msg.event === "released") {
              setController("program");
              setCommanded(null);
            }
          }
          return;
        }
        const f = parseFrame(data);
        if (!f) return;
        count.current++;
        latencySum.current += Date.now() - f.t;
        setFrame(f);
        setController(msg.controller === "remote" ? "remote" : "program");
        // The commanded pose goes through the same validation as the frame itself
        const cmd = msg.cmd ? parseFrame({ ...(msg.cmd as object), t: f.t }) : null;
        setCommanded(cmd ? { base: cmd.base, shoulder: cmd.shoulder, elbow: cmd.elbow, wrist: cmd.wrist } : null);
        // Only re-render when the cell actually changed (most frames it doesn't)
        const c = parseCell(msg.cell);
        setCell((prev) => (sameCell(prev, c) ? prev : c));
      };
      ws.onclose = () => {
        socket.current = null;
        if (stopped) return;
        // A dropped connection also drops control on the server
        setControl((c) => (c?.event === "granted" ? { event: "released", reason: "connection lost", at: Date.now() } : c));
        setStatus("closed");
        setConnectedAt(null);
        // Back off: 1s, 2s, 4s ... capped at 10s
        const delay = Math.min(10_000, 1000 * 2 ** attempt++);
        retry = setTimeout(connect, delay);
      };
    };
    connect();

    const meter = setInterval(() => {
      setRate(count.current);
      setLatency(count.current ? latencySum.current / count.current : null);
      count.current = 0;
      latencySum.current = 0;
    }, 1000);

    return () => {
      stopped = true;
      clearTimeout(retry);
      clearInterval(meter);
      ws?.close();
      setStatus("closed");
      setConnectedAt(null);
      setRate(0);
      setLatency(null);
      setCommanded(null);
      setController("program");
      setControl(null); // leaving Live mode closes the socket, which releases control
      setCell(null);
      setFleet([]);
    };
  }, [enabled, url]);

  const send = useCallback((msg: object) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }, []);

  // Switching robots on an open connection: tell the server (connecting sends it in onopen)
  useEffect(() => {
    if (robot) send({ type: "subscribe", robot });
  }, [robot, send]);
  const take = useCallback((token: string) => send({ type: "take", token }), [send]);
  const command = useCallback((joints: Partial<Joints>) => send({ type: "command", joints }), [send]);
  const release = useCallback(() => send({ type: "release" }), [send]);

  /** True while this browser holds control. */
  const inControl = control?.event === "granted";

  return { frame, status, rate, latency, connectedAt, controller, commanded, control, inControl, take, command, release, fleet, cell };
}
