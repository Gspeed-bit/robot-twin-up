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
 * - Two-way control: `take(token)`, `command(joints)` and `release()` send messages back
 *   to the server. Frames say who drives the arm and, while a browser does, the commanded
 *   pose (`cmd`), so the UI can show commanded vs actual.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { parseFrame, type Frame, type Joints } from "@/lib/robot/joints";

/** What the server says about control, sent only to the browser it concerns. */
export type ControlEvent = { event: "granted" | "denied" | "released"; reason?: string; at: number };

export type Status = "connecting" | "open" | "closed";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8080";

export function useJointStream(enabled: boolean, url: string = WS_URL) {
  const [frame, setFrame] = useState<Frame | null>(null);
  const [status, setStatus] = useState<Status>("closed");
  const [rate, setRate] = useState(0); // messages per second
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [latency, setLatency] = useState<number | null>(null); // mean ms over the last second
  const [controller, setController] = useState<"program" | "remote">("program");
  const [commanded, setCommanded] = useState<Joints | null>(null); // the target while someone controls the arm
  const [control, setControl] = useState<ControlEvent | null>(null); // last control reply to us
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
        const msg = data as { type?: unknown; event?: unknown; reason?: unknown; controller?: unknown; cmd?: unknown };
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
    };
  }, [enabled, url]);

  const send = useCallback((msg: object) => {
    const ws = socket.current;
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
  }, []);
  const take = useCallback((token: string) => send({ type: "take", token }), [send]);
  const command = useCallback((joints: Partial<Joints>) => send({ type: "command", joints }), [send]);
  const release = useCallback(() => send({ type: "release" }), [send]);

  /** True while this browser holds control. */
  const inControl = control?.event === "granted";

  return { frame, status, rate, latency, connectedAt, controller, commanded, control, inControl, take, command, release };
}
