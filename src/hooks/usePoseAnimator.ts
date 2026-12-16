"use client";

/**
 * Smooth, eased moves between poses (used by presets, saved poses and pick & place).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { easeInOut, lerpPose } from "@/lib/robot/kinematics";
import type { Joints } from "@/lib/robot/joints";

/**
 * Smoothly animates a pose through a list of steps, writing each frame with `apply`.
 * Each step is eased by default (slow-fast-slow). Pass `ease = linear` for a path of many
 * small steps, such as a Cartesian jog, so the arm moves at a steady speed instead of
 * stuttering at every step. `animate` returns a promise that resolves true when the move finishes, or false if it was
 * cancelled or replaced by another move, so moves can be chained with `await`.
 */
/** No easing: constant speed. */
export const linear = (t: number) => t;

export function usePoseAnimator(current: Joints, apply: (j: Joints) => void, stepMs = 900) {
  const latest = useRef(current);
  useEffect(() => {
    latest.current = current;
  }, [current]);
  const raf = useRef(0);
  const settle = useRef<((done: boolean) => void) | null>(null);
  const [running, setRunning] = useState<string | null>(null);

  const stop = useCallback((done: boolean) => {
    cancelAnimationFrame(raf.current);
    settle.current?.(done);
    settle.current = null;
  }, []);

  const cancel = useCallback(() => {
    stop(false);
    setRunning(null);
  }, [stop]);

  const animate = useCallback(
    (name: string, steps: Joints[], ms = stepMs, ease: (t: number) => number = easeInOut) =>
      new Promise<boolean>((resolve) => {
        stop(false); // a new move replaces the running one
        if (steps.length === 0) return resolve(true);
        settle.current = resolve;
        setRunning(name);
        let from = latest.current;
        let i = 0;
        let start = performance.now();
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / ms);
          apply(lerpPose(from, steps[i], ease(t)));
          if (t < 1) {
            raf.current = requestAnimationFrame(tick);
          } else if (++i < steps.length) {
            from = steps[i - 1];
            start = now;
            raf.current = requestAnimationFrame(tick);
          } else {
            setRunning(null);
            stop(true);
          }
        };
        raf.current = requestAnimationFrame(tick);
      }),
    [apply, stepMs, stop],
  );

  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return { animate, cancel, running };
}
