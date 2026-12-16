"use client";

import { useEffect, useRef } from "react";
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Culling/ray"; // picking
import "@babylonjs/core/Rendering/outlineRenderer"; // mesh.renderOutline
import { PointerEventTypes } from "@babylonjs/core/Events/pointerEvents";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { LinesMesh } from "@babylonjs/core/Meshes/linesMesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { type JointName, type Joints, JOINT_NAMES, LIMITS, toRad } from "@/lib/joints";
import { isNearLimit } from "@/lib/kinematics";
import { CAMERA_VIEWS, type CameraView } from "@/lib/camera";
import { THEME_COLORS } from "@/lib/theme";
import type { Theme } from "@/hooks/useTheme";

type Props = {
  joints: Joints;
  selected: JointName | null;
  onSelect: (joint: JointName | null) => void;
  /** Change `n` to re-apply the same view. */
  view: { name: CameraView; n: number };
  autoRotate: boolean;
  showLimits: boolean;
  theme: Theme;
};

type Nodes = { base?: TransformNode; shoulder?: TransformNode; elbow?: TransformNode; wrist?: TransformNode };
type Arc = { lines: LinesMesh; pointer: Mesh };

const PALETTE = {
  background: "#faf9f5",
  floor: "#e8e6dc",
  grid: "#d3cfc1",
  shell: "#fbfaf6",
  clay: "#d97757",
  graphite: "#3d3d3a",
  steel: "#8f8c84",
  arc: "#b0aea5",
};
const CLAY = Color3.FromHexString(PALETTE.clay);
let ARC = Color3.FromHexString(PALETTE.arc);

function material(scene: Scene, name: string, hex: string, shine = 0.25, power = 48) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(shine, shine, shine);
  m.specularPower = power;
  return m;
}

function buildGrid(scene: Scene, size = 12, step = 0.5): LinesMesh {
  const lines: Vector3[][] = [];
  const h = size / 2;
  for (let x = -h; x <= h + 1e-6; x += step) {
    lines.push([new Vector3(x, 0.002, -h), new Vector3(x, 0.002, h)]);
    lines.push([new Vector3(-h, 0.002, x), new Vector3(h, 0.002, x)]);
  }
  const grid = MeshBuilder.CreateLineSystem("grid", { lines }, scene);
  grid.color = Color3.FromHexString(PALETTE.grid);
  grid.isPickable = false;
  return grid;
}

export default function RobotScene({ joints, selected, onSelect, view, autoRotate, showLimits, theme }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nodes = useRef<Nodes>({});
  const meshesByJoint = useRef<Record<JointName, Mesh[]>>({ base: [], shoulder: [], elbow: [], wrist: [] });
  const arcs = useRef<Partial<Record<JointName, Arc>>>({});
  const camRef = useRef<ArcRotateCamera | null>(null);
  const tween = useRef<{ alpha: number; beta: number; radius: number } | null>(null);
  const latest = useRef({ joints, selected, autoRotate, showLimits, onSelect, theme });
  const themed = useRef<{ scene?: Scene; floor?: StandardMaterial; grid?: LinesMesh; hemi?: HemisphericLight }>({});

  // Build the scene once
  useEffect(() => {
    const canvas = canvasRef.current!;
    const engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: true, antialias: true });
    const scene = new Scene(engine);
    scene.clearColor = Color4.FromHexString(PALETTE.background + "ff");

    const iso = CAMERA_VIEWS.iso;
    const camera = new ArcRotateCamera("cam", iso.alpha, iso.beta, iso.radius, new Vector3(0, 1.8, 0), scene);
    camera.lowerRadiusLimit = 4;
    camera.upperRadiusLimit = 22;
    camera.upperBetaLimit = Math.PI / 2 - 0.05; // stay above the floor
    camera.wheelPrecision = 40;
    camera.attachControl(canvas, true);
    camRef.current = camera;

    const hemi = new HemisphericLight("hemi", new Vector3(0.2, 1, 0.1), scene);
    hemi.intensity = 0.75;
    hemi.groundColor = Color3.FromHexString("#c9c3b3");
    const sun = new DirectionalLight("sun", new Vector3(-0.6, -1.4, -0.8), scene);
    sun.position = new Vector3(6, 12, 8);
    sun.intensity = 0.55;

    const shadows = new ShadowGenerator(2048, sun);
    shadows.useBlurExponentialShadowMap = true;
    shadows.blurKernel = 24;
    shadows.darkness = 0.4;

    const floor = MeshBuilder.CreateGround("floor", { width: 12, height: 12 }, scene);
    const floorMat = material(scene, "floorMat", PALETTE.floor, 0);
    floor.material = floorMat;
    floor.receiveShadows = true;
    const grid = buildGrid(scene);
    themed.current = { scene, floor: floorMat, grid, hemi };
    applyTheme(themed.current, latest.current.theme);

    const shell = material(scene, "shell", PALETTE.shell, 0.35, 64);
    const clay = material(scene, "clay", PALETTE.clay, 0.2);
    const graphite = material(scene, "graphite", PALETTE.graphite, 0.3);
    const steel = material(scene, "steel", PALETTE.steel, 0.6, 96);

    const byJoint: Record<JointName, Mesh[]> = { base: [], shoulder: [], elbow: [], wrist: [] };
    let tag: JointName | null = null; // the joint the next parts belong to
    const part = (mesh: Mesh, parent: TransformNode, mat: StandardMaterial, y = 0) => {
      mesh.parent = parent;
      mesh.position.y = y;
      mesh.material = mat;
      shadows.addShadowCaster(mesh);
      if (tag) {
        mesh.metadata = { joint: tag };
        mesh.outlineColor = CLAY;
        mesh.outlineWidth = 0.025;
        byJoint[tag].push(mesh);
      } else {
        mesh.isPickable = false;
      }
      return mesh;
    };
    const axleCylinder = (name: string, height: number, diameter: number) => {
      const c = MeshBuilder.CreateCylinder(name, { height, diameter, tessellation: 48 }, scene);
      c.rotation.x = Math.PI / 2;
      return c;
    };

    // ── Fixed plinth
    const plinthRoot = new TransformNode("plinth", scene);
    part(MeshBuilder.CreateCylinder("plinth", { height: 0.14, diameter: 1.7, tessellation: 64 }, scene), plinthRoot, graphite, 0.07);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bolt = MeshBuilder.CreateCylinder(`bolt${i}`, { height: 0.04, diameter: 0.09 }, scene);
      part(bolt, plinthRoot, steel, 0.16);
      bolt.position.x = Math.cos(a) * 0.7;
      bolt.position.z = Math.sin(a) * 0.7;
    }

    // ── Base turret (joint 1, about Y)
    tag = "base";
    const base = new TransformNode("base", scene);
    base.position.y = 0.14;
    part(MeshBuilder.CreateCylinder("turretRing", { height: 0.08, diameter: 1.3, tessellation: 64 }, scene), base, clay, 0.04);
    part(
      MeshBuilder.CreateCylinder("turret", { height: 0.55, diameterBottom: 1.2, diameterTop: 0.9, tessellation: 64 }, scene),
      base,
      shell,
      0.355,
    );
    for (const side of [-1, 1]) {
      const cheek = MeshBuilder.CreateBox(`cheek${side}`, { width: 0.6, height: 0.55, depth: 0.1 }, scene);
      part(cheek, base, shell, 0.85);
      cheek.position.z = side * 0.42;
    }

    // ── Shoulder (joint 2, about Z)
    tag = "shoulder";
    const shoulder = new TransformNode("shoulder", scene);
    shoulder.parent = base;
    shoulder.position.y = 0.95;
    part(axleCylinder("shoulderHousing", 0.74, 0.66), shoulder, shell);
    part(axleCylinder("shoulderCap", 0.96, 0.44), shoulder, clay);
    const upper = MeshBuilder.CreateCylinder("upperArm", { height: 1.75, diameterBottom: 0.56, diameterTop: 0.4, tessellation: 48 }, scene);
    part(upper, shoulder, shell, 1.0);
    upper.scaling.z = 0.8;
    const stripe = MeshBuilder.CreateBox("upperStripe", { width: 0.04, height: 1.2, depth: 0.3 }, scene);
    part(stripe, shoulder, clay, 1.0);
    stripe.position.x = -0.24;
    stripe.rotation.z = -0.045;

    // ── Elbow (joint 3, about Z) with wrist and gripper
    tag = "elbow";
    const elbow = new TransformNode("elbow", scene);
    elbow.parent = shoulder;
    elbow.position.y = 2;
    part(axleCylinder("elbowHousing", 0.56, 0.5), elbow, shell);
    part(axleCylinder("elbowCap", 0.72, 0.32), elbow, clay);
    const fore = MeshBuilder.CreateCylinder("foreArm", { height: 1.3, diameterBottom: 0.4, diameterTop: 0.26, tessellation: 48 }, scene);
    part(fore, elbow, shell, 0.8);
    fore.scaling.z = 0.85;
    const wristMount = new TransformNode("wristMount", scene);
    wristMount.parent = elbow;
    wristMount.position.y = 1.5;
    part(MeshBuilder.CreateCylinder("wristHousing", { height: 0.2, diameter: 0.3, tessellation: 48 }, scene), wristMount, graphite, 0);

    // ── Wrist roll (joint 4, about the forearm axis): flange and gripper spin together
    tag = "wrist";
    const wrist = new TransformNode("wrist", scene);
    wrist.parent = wristMount;
    part(MeshBuilder.CreateCylinder("flange", { height: 0.05, diameter: 0.36, tessellation: 48 }, scene), wrist, clay, 0.12);
    // Index mark so the roll is visible even when the gripper is edge-on
    const mark = MeshBuilder.CreateBox("flangeMark", { width: 0.06, height: 0.055, depth: 0.04 }, scene);
    part(mark, wrist, steel, 0.12);
    mark.position.x = 0.17;
    part(MeshBuilder.CreateBox("gripperBody", { width: 0.56, height: 0.16, depth: 0.24 }, scene), wrist, graphite, 0.23);
    part(MeshBuilder.CreateBox("gripperRail", { width: 0.5, height: 0.04, depth: 0.12 }, scene), wrist, steel, 0.33);
    for (const side of [-1, 1]) {
      const finger = MeshBuilder.CreateBox(`finger${side}`, { width: 0.07, height: 0.36, depth: 0.14 }, scene);
      part(finger, wrist, steel, 0.52);
      finger.position.x = side * 0.17;
      const pad = MeshBuilder.CreateBox(`pad${side}`, { width: 0.035, height: 0.14, depth: 0.12 }, scene);
      part(pad, wrist, graphite, 0.62);
      pad.position.x = side * 0.12;
    }
    tag = null;

    // ── Joint limit arcs: drawn in each joint's parent frame, pointer rides on the joint
    const pointerMat = material(scene, "pointer", PALETTE.clay, 0.1);
    const makeArc = (
      joint: JointName,
      parent: TransformNode,
      jointNode: TransformNode,
      center: Vector3,
      at: (deg: number) => Vector3,
    ) => {
      const [min, max] = LIMITS[joint];
      const pts: Vector3[] = [];
      for (let d = min; d <= max; d += 3) pts.push(center.add(at(d)));
      pts.push(center.add(at(max)));
      const lines = MeshBuilder.CreateLines(`${joint}Arc`, { points: pts }, scene);
      lines.parent = parent;
      lines.color = ARC;
      lines.isPickable = false;
      // End ticks
      for (const d of [min, max]) {
        const p = at(d);
        const tick = MeshBuilder.CreateLines(`${joint}Tick${d}`, { points: [center.add(p.scale(0.88)), center.add(p.scale(1.12))] }, scene);
        tick.parent = lines;
        tick.color = ARC;
        tick.isPickable = false;
      }
      const pointer = MeshBuilder.CreateSphere(`${joint}Pointer`, { diameter: 0.09 }, scene);
      pointer.parent = jointNode;
      pointer.position = at(0);
      pointer.material = pointerMat;
      pointer.isPickable = false;
      arcs.current[joint] = { lines, pointer };
    };
    const yAxis = (r: number) => (d: number) => new Vector3(r * Math.cos(toRad(d)), 0, -r * Math.sin(toRad(d)));
    const zAxis = (r: number, z: number) => (d: number) => new Vector3(-r * Math.sin(toRad(d)), r * Math.cos(toRad(d)), z);
    makeArc("base", plinthRoot, base, new Vector3(0, 0.16, 0), yAxis(1.0));
    makeArc("shoulder", base, shoulder, new Vector3(0, 0.95, 0), zAxis(0.8, 0.62));
    makeArc("elbow", shoulder, elbow, new Vector3(0, 2, 0), zAxis(0.62, 0.48));
    makeArc("wrist", wristMount, wrist, new Vector3(0, 0.12, 0), yAxis(0.34));
    arcs.current.wrist!.pointer.position.y = 0.12;
    // The base pointer sits on the arc, not inside the turret
    arcs.current.base!.pointer.position.y = 0.02;

    nodes.current = { base, shoulder, elbow, wrist };
    meshesByJoint.current = byJoint;
    applyPose(nodes.current, latest.current.joints);
    applyHighlight(byJoint, arcs.current, latest.current.joints, latest.current.selected, latest.current.showLimits);

    // ── Click a joint to select it, click empty space to clear
    scene.onPointerObservable.add((info) => {
      if (info.type === PointerEventTypes.POINTERTAP) {
        const joint = (info.pickInfo?.pickedMesh?.metadata?.joint ?? null) as JointName | null;
        latest.current.onSelect(joint);
      } else if (info.type === PointerEventTypes.POINTERMOVE) {
        const hit = scene.pick(scene.pointerX, scene.pointerY, (m) => !!m.metadata?.joint);
        canvas.style.cursor = hit?.hit ? "pointer" : "grab";
      }
    });

    // ── Camera tween and auto-rotate
    scene.onBeforeRenderObservable.add(() => {
      const dt = engine.getDeltaTime() / 1000;
      const target = tween.current;
      if (target) {
        const k = 1 - Math.exp(-dt * 6);
        let da = target.alpha - camera.alpha;
        da = Math.atan2(Math.sin(da), Math.cos(da)); // shortest way round
        camera.alpha += da * k;
        camera.beta += (target.beta - camera.beta) * k;
        camera.radius += (target.radius - camera.radius) * k;
        if (Math.abs(da) < 1e-3 && Math.abs(target.beta - camera.beta) < 1e-3) tween.current = null;
      } else if (latest.current.autoRotate) {
        camera.alpha += dt * 0.25;
      }
    });

    engine.runRenderLoop(() => scene.render());
    const ro = new ResizeObserver(() => engine.resize());
    ro.observe(canvas);
    // Dragging the camera cancels a running view tween
    const cancelTween = () => (tween.current = null);
    canvas.addEventListener("pointerdown", cancelTween);
    canvas.addEventListener("wheel", cancelTween, { passive: true });

    return () => {
      ro.disconnect();
      canvas.removeEventListener("pointerdown", cancelTween);
      canvas.removeEventListener("wheel", cancelTween);
      nodes.current = {};
      arcs.current = {};
      themed.current = {};
      camRef.current = null;
      engine.dispose(); // important with React Strict Mode
    };
  }, []);

  // Keep the latest props for the render-loop callbacks
  useEffect(() => {
    latest.current = { joints, selected, autoRotate, showLimits, onSelect, theme };
  });

  // Theme: background, floor, grid and limit arcs
  useEffect(() => {
    applyTheme(themed.current, theme);
    applyHighlight(meshesByJoint.current, arcs.current, latest.current.joints, latest.current.selected, latest.current.showLimits);
  }, [theme]);

  // Pose, highlight and limit arcs
  useEffect(() => {
    applyPose(nodes.current, joints);
    applyHighlight(meshesByJoint.current, arcs.current, joints, selected, showLimits);
  }, [joints, selected, showLimits]);

  // Camera presets
  useEffect(() => {
    if (view.n === 0) return; // initial view is set when the camera is built
    const v = CAMERA_VIEWS[view.name];
    tween.current = { alpha: v.alpha, beta: v.beta, radius: v.radius };
  }, [view]);

  return <canvas ref={canvasRef} className="block h-full w-full cursor-grab outline-none touch-none" />;
}

function applyTheme(
  t: { scene?: Scene; floor?: StandardMaterial; grid?: LinesMesh; hemi?: HemisphericLight },
  theme: Theme,
) {
  const c = THEME_COLORS[theme];
  if (t.scene) t.scene.clearColor = Color4.FromHexString(c.page + "ff");
  if (t.floor) t.floor.diffuseColor = Color3.FromHexString(c.floor);
  if (t.grid) t.grid.color = Color3.FromHexString(c.floorGrid);
  if (t.hemi) {
    t.hemi.groundColor = Color3.FromHexString(c.groundLight);
    t.hemi.intensity = c.hemi;
  }
  ARC = Color3.FromHexString(c.arc);
}

function applyPose({ base, shoulder, elbow, wrist }: Nodes, j: Joints) {
  if (base) base.rotation.y = toRad(j.base);
  if (shoulder) shoulder.rotation.z = toRad(j.shoulder);
  if (elbow) elbow.rotation.z = toRad(j.elbow);
  if (wrist) wrist.rotation.y = toRad(j.wrist);
}

function applyHighlight(
  byJoint: Record<JointName, Mesh[]>,
  arcs: Partial<Record<JointName, Arc>>,
  j: Joints,
  selected: JointName | null,
  showLimits: boolean,
) {
  for (const name of JOINT_NAMES) {
    for (const m of byJoint[name]) m.renderOutline = name === selected;
    const arc = arcs[name];
    if (!arc) continue;
    const hot = isNearLimit(name, j[name]) || name === selected;
    const visible = showLimits || name === selected;
    arc.lines.setEnabled(visible);
    arc.pointer.setEnabled(visible);
    const color = hot ? CLAY : ARC;
    arc.lines.color = color;
    arc.lines.alpha = hot ? 1 : 0.8;
    for (const child of arc.lines.getChildMeshes()) (child as LinesMesh).color = color;
  }
}
