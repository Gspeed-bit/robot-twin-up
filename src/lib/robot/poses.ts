/**
 * Built-in poses. Multi-step presets (Pick, Place, Twist, Wave) play their steps in order.
 */
import type { Joints } from "./joints";

export type PoseStep = Joints;
export type Preset = { name: string; steps: PoseStep[] };

const READY = { base: 30, shoulder: 25, elbow: -80, wrist: 0 };

/** Built-in poses. A preset with several steps plays them in order. */
export const PRESETS: Preset[] = [
  { name: "Home", steps: [{ base: 0, shoulder: 0, elbow: 0, wrist: 0 }] },
  { name: "Ready", steps: [READY] },
  {
    name: "Pick",
    steps: [
      { base: -60, shoulder: -40, elbow: -60, wrist: 90 },
      { base: -60, shoulder: -65, elbow: -80, wrist: 90 },
    ],
  },
  {
    name: "Place",
    steps: [
      { base: 70, shoulder: -40, elbow: -60, wrist: -45 },
      { base: 70, shoulder: -65, elbow: -80, wrist: -45 },
    ],
  },
  {
    name: "Twist",
    steps: [
      { base: 30, shoulder: 25, elbow: -80, wrist: 180 },
      { base: 30, shoulder: 25, elbow: -80, wrist: -180 },
      READY,
    ],
  },
  {
    name: "Wave",
    steps: [
      { base: 0, shoulder: -10, elbow: -60, wrist: 0 },
      { base: 0, shoulder: -10, elbow: -110, wrist: 60 },
      { base: 0, shoulder: -10, elbow: -60, wrist: -60 },
      { base: 0, shoulder: -10, elbow: -110, wrist: 60 },
      { base: 0, shoulder: -10, elbow: -60, wrist: 0 },
      READY,
    ],
  },
];

export type SavedPose = { id: string; name: string; pose: Joints };
