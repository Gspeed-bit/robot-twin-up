"use client";

/**
 * Rolling 10-second history of joint angles for the chart.
 *
 * Performance note: samples are pushed into a ref at 30 Hz (no re-render), and the
 * ref is copied into React state only every 100 ms. The chart therefore re-renders
 * 10 times a second instead of 30, which keeps Recharts smooth.
 */
import { useEffect, useRef, useState } from "react";
import { pushFrame, type Frame, type Joints } from "@/lib/robot/joints";

/**
 * Samples the current pose at 30 Hz into a rolling 10 s buffer kept in a ref,
 * and publishes a copy to React only every `renderMs`, so the chart re-renders
 * at ~10 fps instead of on every frame.
 */
export function useJointHistory(joints: Joints, windowMs = 10_000, renderMs = 100) {
  const latest = useRef(joints);
  const buffer = useRef<Frame[]>([]);
  const [history, setHistory] = useState<Frame[]>([]);

  useEffect(() => {
    latest.current = joints;
  }, [joints]);

  useEffect(() => {
    const sample = setInterval(() => {
      buffer.current = pushFrame(buffer.current, { t: Date.now(), ...latest.current }, windowMs);
    }, 1000 / 30);
    const publish = setInterval(() => setHistory(buffer.current), renderMs);
    return () => {
      clearInterval(sample);
      clearInterval(publish);
    };
  }, [windowMs, renderMs]);

  return history;
}
