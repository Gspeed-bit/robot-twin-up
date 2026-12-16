/**
 * Everything around the robot: camera, lights, shadows, floor and grid,
 * plus the per-frame camera animation and the theme switch.
 */
import type { Scene } from "@babylonjs/core/scene";
import { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent"; // side-effect import: registers shadows with the scene
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { LinesMesh } from "@babylonjs/core/Meshes/linesMesh";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CAMERA_VIEWS } from "./cameraViews";
import { createMaterial } from "./materials";
import { THEME_COLORS, type Theme } from "@/lib/theme";

export type Environment = {
  camera: ArcRotateCamera;
  hemi: HemisphericLight;
  shadows: ShadowGenerator;
  floorMat: StandardMaterial;
  grid: LinesMesh;
};

export function createEnvironment(scene: Scene, canvas: HTMLCanvasElement): Environment {
  // Orbit camera: alpha = angle around the Y axis, beta = angle down from vertical, radius = distance
  const iso = CAMERA_VIEWS.iso;
  const camera = new ArcRotateCamera("cam", iso.alpha, iso.beta, iso.radius, new Vector3(0, 1.8, 0), scene);
  // Nudge the arm up the screen: the graph panel covers the bottom of the view on desktop
  camera.targetScreenOffset.y = 0.45;
  camera.lowerRadiusLimit = 4;
  camera.upperRadiusLimit = 22;
  camera.upperBetaLimit = Math.PI / 2 - 0.05; // never go below the floor
  camera.wheelPrecision = 40; // gentler scroll zoom
  camera.attachControl(canvas, true);

  // Soft sky/ground fill light + a directional "sun" that casts shadows
  const hemi = new HemisphericLight("hemi", new Vector3(0.2, 1, 0.1), scene);
  const sun = new DirectionalLight("sun", new Vector3(-0.6, -1.4, -0.8), scene);
  sun.position = new Vector3(6, 12, 8);
  sun.intensity = 0.55;

  const shadows = new ShadowGenerator(2048, sun);
  shadows.useBlurExponentialShadowMap = true; // soft-edged shadows
  shadows.blurKernel = 24;
  shadows.darkness = 0.4;

  const floor = MeshBuilder.CreateGround("floor", { width: 12, height: 12 }, scene);
  const floorMat = createMaterial(scene, "floorMat", "#e8e6dc", 0);
  floor.material = floorMat;
  floor.receiveShadows = true;
  floor.metadata = { surface: "floor" }; // clickable target for "click to reach"

  const grid = buildGrid(scene);
  return { camera, hemi, shadows, floorMat, grid };
}

/** A 12 × 12 floor grid with 0.5-unit spacing, drawn as one line-system mesh (one draw call). */
function buildGrid(scene: Scene, size = 12, step = 0.5): LinesMesh {
  const lines: Vector3[][] = [];
  const h = size / 2;
  for (let x = -h; x <= h + 1e-6; x += step) {
    lines.push([new Vector3(x, 0.002, -h), new Vector3(x, 0.002, h)]); // 0.002 above the floor avoids z-fighting
    lines.push([new Vector3(-h, 0.002, x), new Vector3(h, 0.002, x)]);
  }
  const grid = MeshBuilder.CreateLineSystem("grid", { lines }, scene);
  grid.isPickable = false;
  return grid;
}

/** Recolours the background, floor, grid and fill light for light or dark mode. */
export function applyEnvironmentTheme(scene: Scene, env: Environment, theme: Theme) {
  const c = THEME_COLORS[theme];
  scene.clearColor = Color4.FromHexString(c.page + "ff");
  env.floorMat.diffuseColor = Color3.FromHexString(c.floor);
  env.grid.color = Color3.FromHexString(c.floorGrid);
  env.hemi.groundColor = Color3.FromHexString(c.groundLight);
  env.hemi.intensity = c.hemi;
}

export type CameraTarget = { alpha: number; beta: number; radius: number };

/**
 * Moves the camera one frame toward `target` (a preset view) using exponential
 * smoothing, which looks natural and is frame-rate independent.
 * Returns the target to keep chasing, or null once it has arrived.
 * With no target and auto-rotate on, the camera slowly orbits instead.
 */
export function stepCamera(camera: ArcRotateCamera, target: CameraTarget | null, autoRotate: boolean, dt: number, instant = false) {
  if (target) {
    const k = instant ? 1 : 1 - Math.exp(-dt * 6); // instant = jump straight there (reduced motion)
    // Shortest way round: wrap the angle difference into −π…π
    let da = target.alpha - camera.alpha;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    camera.alpha += da * k;
    camera.beta += (target.beta - camera.beta) * k;
    camera.radius += (target.radius - camera.radius) * k;
    const arrived = Math.abs(da) < 1e-3 && Math.abs(target.beta - camera.beta) < 1e-3;
    return arrived ? null : target;
  }
  if (autoRotate) camera.alpha += dt * 0.25; // radians per second
  return null;
}
