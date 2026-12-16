"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { easeInOut, lerpPose } from "@/lib/kinematics";
import type { Joints } from "@/lib/joints";

/** Smoothly animates a pose through a list of steps, writing each frame with `apply`. */
export function usePoseAnimator(current: Joints, apply: (j: Joints) => void, stepMs = 900) {
  const latest = useRef(current);
  useEffect(() => {
    latest.current = current;
  }, [current]);
  const raf = useRef(0);
  const [running, setRunning] = useState<string | null>(null);

  const cancel = useCallback(() => {
    cancelAnimationFrame(raf.current);
    setRunning(null);
  }, []);

  const animate = useCallback(
    (name: string, steps: Joints[]) => {
      cancelAnimationFrame(raf.current);
      if (steps.length === 0) return;
      setRunning(name);
      let from = latest.current;
      let i = 0;
      let start = performance.now();
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / stepMs);
        apply(lerpPose(from, steps[i], easeInOut(t)));
        if (t < 1) {
          raf.current = requestAnimationFrame(tick);
        } else if (++i < steps.length) {
          from = steps[i - 1];
          start = now;
          raf.current = requestAnimationFrame(tick);
        } else {
          setRunning(null);
        }
      };
      raf.current = requestAnimationFrame(tick);
    },
    [apply, stepMs],
  );

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return { animate, cancel, running };
}
