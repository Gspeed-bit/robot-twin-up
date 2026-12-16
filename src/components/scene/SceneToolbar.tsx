"use client";

/**
 * Buttons over the 3D view: camera presets, auto-rotate, and toggles for the
 * limit arcs, the reach envelope and click-to-reach mode.
 */
import { CAMERA_VIEWS, type CameraView } from "@/lib/scene/cameraViews";

type Props = {
  onView: (v: CameraView) => void;
  autoRotate: boolean;
  onAutoRotate: (on: boolean) => void;
  showLimits: boolean;
  onShowLimits: (on: boolean) => void;
  showEnvelope: boolean;
  onShowEnvelope: (on: boolean) => void;
  reachMode: boolean;
  onReachMode: (on: boolean) => void;
};

const pill = "rounded-sm px-2.5 py-1 text-xs transition";

export default function SceneToolbar({
  onView,
  autoRotate,
  onAutoRotate,
  showLimits,
  onShowLimits,
  showEnvelope,
  onShowEnvelope,
  reachMode,
  onReachMode,
}: Props) {
  return (
    <div className="pointer-events-auto flex flex-wrap items-center gap-2">
      <div className="inline-flex rounded-md border border-sand bg-ivory/90 p-0.5 shadow-sm backdrop-blur">
        {(Object.keys(CAMERA_VIEWS) as CameraView[]).map((v) => (
          <button key={v} onClick={() => onView(v)} className={`${pill} text-slate hover:bg-cream hover:text-ink`}>
            {CAMERA_VIEWS[v].label}
          </button>
        ))}
      </div>
      <div className="inline-flex rounded-md border border-sand bg-ivory/90 p-0.5 shadow-sm backdrop-blur">
        <button
          aria-pressed={autoRotate}
          onClick={() => onAutoRotate(!autoRotate)}
          className={`${pill} ${autoRotate ? "bg-clay/10 text-clay-dark" : "text-slate hover:bg-cream hover:text-ink"}`}
        >
          ⟳ Auto-rotate
        </button>
        <button
          aria-pressed={showLimits}
          onClick={() => onShowLimits(!showLimits)}
          className={`${pill} ${showLimits ? "bg-clay/10 text-clay-dark" : "text-slate hover:bg-cream hover:text-ink"}`}
        >
          ◠ Limits
        </button>
        <button
          aria-pressed={showEnvelope}
          onClick={() => onShowEnvelope(!showEnvelope)}
          title="Show how far the gripper can reach"
          className={`${pill} ${showEnvelope ? "bg-sky/15 text-sky-ink" : "text-slate hover:bg-cream hover:text-ink"}`}
        >
          ◌ Envelope
        </button>
        <button
          aria-pressed={reachMode}
          onClick={() => onReachMode(!reachMode)}
          title="Click the floor or the stand to send the gripper there"
          className={`${pill} ${reachMode ? "bg-clay/10 text-clay-dark" : "text-slate hover:bg-cream hover:text-ink"}`}
        >
          ⌖ Click to reach
        </button>
      </div>
    </div>
  );
}
