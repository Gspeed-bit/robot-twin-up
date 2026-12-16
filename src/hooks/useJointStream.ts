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
 */
import { useEffect, useRef, useState } from "react";
import { parseFrame, type Frame } from "@/lib/robot/joints";

export type Status = "connecting" | "open" | "closed";

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? "ws://localhost:8080";

export function useJointStream(enabled: boolean, url: string = WS_URL) {
  const [frame, setFrame] = useState<Frame | null>(null);
  const [status, setStatus] = useState<Status>("closed");
  const [rate, setRate] = useState(0); // messages per second
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [latency, setLatency] = useState<number | null>(null); // mean ms over the last second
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
      ws.onopen = () => {
        attempt = 0;
        setStatus("open");
        setConnectedAt(Date.now());
      };
      ws.onmessage = (e) => {
        const f = parseFrame(e.data);
        if (!f) return;
        count.current++;
        latencySum.current += Date.now() - f.t;
        setFrame(f);
      };
      ws.onclose = () => {
        if (stopped) return;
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
    };
  }, [enabled, url]);

  return { frame, status, rate, latency, connectedAt };
}
