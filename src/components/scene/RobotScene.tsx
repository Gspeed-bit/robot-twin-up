"use client";

/**
 * RobotScene: the React wrapper around the Babylon.js 3D scene.
 *
 * Pattern: React and Babylon each do what they are good at.
 *  - The scene is built ONCE, in a mount effect, and disposed on unmount.
 *    (React never re-creates meshes; that would be slow and flicker.)
 *  - Props flow in through small effects that only change what changed:
 *    joint angles → 4 rotations, theme → colours, blocks → block meshes.
 *  - Things that animate every frame (camera moves, gripper fingers, falling blocks)
 *    run in Babylon's render loop and read the latest props from a ref, so React
 *    doesn't need to re-render 60 times a second.
 *
 * All the actual 3D construction lives in src/lib/scene/*, plain functions with no React.
 */

import { useEffect, useRef } from "react";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { PointerEventTypes } from "@babylonjs/core/Events/pointerEvents";
import "@babylonjs/core/Culling/ray"; // side-effect import: enables click picking

import { applyEnvironmentTheme, createEnvironment, stepCamera, type CameraTarget, type Environment } from "@/lib/scene/environment";
import { applyPose, buildArm, highlightJoint, type ArmRig } from "@/lib/scene/buildArm";
import { buildLimitArcs, updateLimitArcs, type LimitArcs } from "@/lib/scene/limitArcs";
import { buildWorkcell } from "@/lib/scene/buildWorkcell";
import { BlockSimulator } from "@/lib/scene/blockSimulator";
import { createArmMaterials } from "@/lib/scene/materials";
import { CAMERA_VIEWS, type CameraView } from "@/lib/scene/cameraViews";
import { THEME_COLORS, type Theme } from "@/lib/theme";
import type { JointName, Joints } from "@/lib/robot/joints";
import type { BlockState } from "@/lib/robot/workcell";
import type { Vec3 } from "@/lib/robot/kinematics";
import { createTargetMarker, type TargetMarker } from "@/lib/scene/targetMarker";
import { createEnvelopeOverlay, type EnvelopeOverlay } from "@/lib/scene/envelopeOverlay";

type Props = {
  joints: Joints;
  selected: JointName | null;
  /** Joints whose parts are colliding with something; outlined in red. */
  colliding: JointName[];
  onSelect: (joint: JointName | null) => void;
  /** Camera preset; `n` changes on every click so the same view can be re-applied. */
  view: { name: CameraView; n: number };
  autoRotate: boolean;
  showLimits: boolean;
  /** Draw the reach envelope (workspace outline). */
  showEnvelope: boolean;
  theme: Theme;
  /** Gripper target: 0 open, 1 closed. */
  grip: number;
  blocks: BlockState[];
  /** "Click to reach" mode: clicks on the floor or stand set a target instead of selecting. */
  reachMode: boolean;
  onReachTarget: (point: Vec3) => void;
  /** Where to draw the target marker, and whether the arm can reach it. */
  target: { point: Vec3; reachable: boolean } | null;
};

/** Handles to the parts of the scene the update effects need. */
type SceneHandles = {
  scene: Scene;
  env: Environment;
  rig: ArmRig;
  arcs: LimitArcs;
  blocks: BlockSimulator;
  marker: TargetMarker;
  envelope: EnvelopeOverlay;
};

export default function RobotScene(props: Props) {
  const { joints, selected, colliding, view, showLimits, showEnvelope, theme, blocks, target } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handles = useRef<SceneHandles | null>(null);
  const cameraTarget = useRef<CameraTarget | null>(null);
  /** Asks for a few more frames to be drawn (see the render loop). */
  const wake = useRef(() => {});

  // The render loop and pointer handlers are created once, so they read props from here
  const latest = useRef(props);
  useEffect(() => {
    latest.current = props;
  });

  // ── Build the scene once ──────────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current!;
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    const scene = new Scene(engine);

    const env = createEnvironment(scene, canvas);
    const mats = createArmMaterials(scene);
    const rig = buildArm(scene, mats, env.shadows);
    const arcs = buildLimitArcs(scene, rig);
    buildWorkcell(scene, mats, env.shadows);
    const blockSim = new BlockSimulator(scene, env.shadows, rig.wrist);
    const marker = createTargetMarker(scene);
    const envelope = createEnvelopeOverlay(scene, rig.base, rig.base.position.y);
    handles.current = { scene, env, rig, arcs, blocks: blockSim, marker, envelope };

    // Apply the initial props
    const p = latest.current;
    applyEnvironmentTheme(scene, env, p.theme);
    applyPose(rig, p.joints);
    highlightJoint(rig, p.selected, p.colliding);
    updateLimitArcs(arcs, p.joints, p.selected, p.showLimits, THEME_COLORS[p.theme].arc);
    blockSim.sync(p.blocks);
    marker.show(p.target?.point ?? null, p.target?.reachable ?? false);
    envelope.setVisible(p.showEnvelope);

    // Clicks: in reach mode, a click on the floor or the stand sets a target for the arm.
    // Otherwise, click a joint to select it, or empty space to clear the selection.
    // Babylon tells us which mesh was hit; the mesh's metadata says what it is.
    scene.onPointerObservable.add((info) => {
      if (info.type === PointerEventTypes.POINTERTAP) {
        // A "tap" is a click without a drag, so orbiting the camera doesn't count as a click
        const mesh = info.pickInfo?.pickedMesh;
        const point = info.pickInfo?.pickedPoint;
        if (latest.current.reachMode && mesh?.metadata?.surface && point) {
          latest.current.onReachTarget({ x: point.x, y: point.y, z: point.z });
          return;
        }
        latest.current.onSelect((mesh?.metadata?.joint ?? null) as JointName | null);
      } else if (info.type === PointerEventTypes.POINTERMOVE) {
        const hit = scene.pick(scene.pointerX, scene.pointerY, (m) => !!m.metadata?.joint || !!m.metadata?.surface);
        const meta = hit?.pickedMesh?.metadata;
        canvas.style.cursor = meta?.joint ? "pointer" : latest.current.reachMode && meta?.surface ? "crosshair" : "grab";
      }
    });

    // Babylon gives the canvas tabIndex=1, which jumps it ahead of everything in the Tab order.
    // 0 keeps it in reading order; once focused, the arrow keys orbit the camera.
    canvas.tabIndex = 0;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    // Per-frame animation. getDeltaTime() makes speeds independent of the frame rate.
    let gripNow = p.grip;
    let animating = false; // fingers or blocks still moving
    scene.onBeforeRenderObservable.add(() => {
      const dt = engine.getDeltaTime() / 1000;
      // With "reduce motion" on, camera presets jump instead of gliding
      cameraTarget.current = stepCamera(env.camera, cameraTarget.current, latest.current.autoRotate, dt, reduceMotion);

      // Fingers ease toward open/closed instead of snapping
      const g = latest.current.grip;
      const fingers = Math.abs(g - gripNow) > 1e-3;
      if (fingers) {
        gripNow += (g - gripNow) * (1 - Math.exp(-dt * 12));
        rig.setGrip(gripNow);
      }

      animating = blockSim.step(dt) || fingers;
    });

    // Render on demand: drawing a frame costs real GPU (or, without a GPU, CPU) time, and most
    // of the time nothing on screen changes. A frame is drawn only while something moves
    // (camera glide or inertia, auto-rotate, fingers, falling blocks) or for a couple of
    // frames after a change (`wake`: new props, pointer, wheel or keys). An idle Manual-mode
    // page then draws nothing, and Live mode draws one frame per streamed pose.
    let pending = 2;
    wake.current = () => {
      pending = 2;
    };
    const cam = env.camera;
    engine.runRenderLoop(() => {
      const inertia =
        Math.abs(cam.inertialAlphaOffset) +
        Math.abs(cam.inertialBetaOffset) +
        Math.abs(cam.inertialRadiusOffset) +
        Math.abs(cam.inertialPanningX) +
        Math.abs(cam.inertialPanningY);
      const busy = cameraTarget.current !== null || latest.current.autoRotate || inertia > 1e-6 || animating;
      if (!busy && pending === 0) return;
      scene.render();
      if (pending > 0) pending--;
    });

    // Keep the canvas sharp when its container resizes (window resize or layout change)
    const ro = new ResizeObserver(() => {
      engine.resize();
      wake.current();
    });
    ro.observe(canvas);

    // Grabbing the camera cancels a preset-view animation in progress
    const cancelCameraMove = () => (cameraTarget.current = null);
    canvas.addEventListener("pointerdown", cancelCameraMove);
    canvas.addEventListener("wheel", cancelCameraMove, { passive: true });
    // Any input on the canvas may move the camera: draw
    const onInput = () => wake.current();
    const inputs = ["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "keyup"] as const;
    for (const e of inputs) canvas.addEventListener(e, onInput, { passive: true });

    return () => {
      ro.disconnect();
      canvas.removeEventListener("pointerdown", cancelCameraMove);
      canvas.removeEventListener("wheel", cancelCameraMove);
      for (const e of inputs) canvas.removeEventListener(e, onInput);
      blockSim.dispose();
      handles.current = null;
      // Disposing the engine frees the WebGL context. Important under React Strict Mode,
      // which mounts effects twice in development.
      engine.dispose();
    };
  }, []);

  // ── Small effects: push prop changes into the scene ───────────────────────

  // Any new props (pose, theme, blocks, selection…) may change the picture: draw it
  useEffect(() => {
    wake.current();
  });

  useEffect(() => {
    const h = handles.current;
    if (!h) return;
    applyPose(h.rig, joints);
    highlightJoint(h.rig, selected, colliding);
    updateLimitArcs(h.arcs, joints, selected, showLimits, THEME_COLORS[theme].arc);
  }, [joints, selected, colliding, showLimits, theme]);

  useEffect(() => {
    const h = handles.current;
    if (h) applyEnvironmentTheme(h.scene, h.env, theme);
  }, [theme]);

  useEffect(() => {
    handles.current?.envelope.setVisible(showEnvelope);
  }, [showEnvelope]);

  useEffect(() => {
    handles.current?.blocks.sync(blocks);
  }, [blocks]);

  useEffect(() => {
    handles.current?.marker.show(target?.point ?? null, target?.reachable ?? false);
  }, [target]);

  useEffect(() => {
    if (view.n === 0) return; // the initial view is set when the camera is created
    const v = CAMERA_VIEWS[view.name];
    cameraTarget.current = { alpha: v.alpha, beta: v.beta, radius: v.radius };
  }, [view]);

  // touch-none stops the browser scrolling the page while you orbit on a touch screen
  return (
    <canvas
      ref={canvasRef}
      aria-label="3D view of the robot arm. When focused, arrow keys orbit the camera. Use the joint sliders to move the arm."
      className="block h-full w-full cursor-grab touch-none"
    />
  );
}
