/**
 * The work cell around the robot: a stand the blocks are picked from, and an
 * open cardboard box they are dropped into. Positions come from lib/robot/workcell.ts,
 * the same constants the inverse kinematics uses, so the arm always lines up.
 */
import type { Scene } from "@babylonjs/core/scene";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import type { ArmMaterials } from "./materials";
import { BOX, STAND } from "@/lib/robot/workcell";

export function buildWorkcell(scene: Scene, mats: ArmMaterials, shadows: ShadowGenerator) {
  // Stand: a slightly tapered pedestal with a dark top plate
  const stand = MeshBuilder.CreateCylinder("stand", { height: STAND.height, diameterBottom: 0.6, diameterTop: 0.5, tessellation: 48 }, scene);
  stand.position.set(STAND.x, STAND.height / 2, STAND.z);
  stand.material = mats.stand;
  stand.isPickable = false;
  shadows.addShadowCaster(stand);

  const standTop = MeshBuilder.CreateCylinder("standTop", { height: 0.03, diameter: 0.56, tessellation: 48 }, scene);
  standTop.position.set(STAND.x, STAND.height + 0.015, STAND.z);
  standTop.material = mats.graphite;
  standTop.metadata = { surface: "stand" }; // clickable target for "click to reach"

  // Box: a floor and four walls, open at the top
  const box = new TransformNode("box", scene);
  box.position.set(BOX.x, 0, BOX.z);
  const panel = (name: string, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const m = MeshBuilder.CreateBox(name, { width: w, height: h, depth: d }, scene);
    m.parent = box;
    m.position.set(x, y, z);
    m.material = mats.cardboard;
    m.isPickable = false;
    m.receiveShadows = true;
    shadows.addShadowCaster(m);
  };
  const { width: w, depth: d, height: h, wall: t } = BOX;
  panel("boxFloor", w, t, d, 0, t / 2, 0);
  panel("boxNorth", w, h, t, 0, h / 2, d / 2 - t / 2);
  panel("boxSouth", w, h, t, 0, h / 2, -d / 2 + t / 2);
  panel("boxEast", t, h, d - 2 * t, w / 2 - t / 2, h / 2, 0);
  panel("boxWest", t, h, d - 2 * t, -w / 2 + t / 2, h / 2, 0);
}
