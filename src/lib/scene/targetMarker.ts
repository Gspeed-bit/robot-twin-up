/**
 * The marker shown where the user clicked in "click to reach" mode:
 * a flat ring on the surface plus a short post to the point the gripper aims at.
 * Olive when the arm can reach it, clay (red-orange) when it can't.
 */
import type { Scene } from "@babylonjs/core/scene";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { createMaterial } from "./materials";
import { REACH_HOVER } from "@/lib/robot/ik";
import type { Vec3 } from "@/lib/robot/kinematics";

export type TargetMarker = { show: (point: Vec3 | null, reachable: boolean) => void };

const OK = Color3.FromHexString("#788c5d");
const BAD = Color3.FromHexString("#d97757");

export function createTargetMarker(scene: Scene): TargetMarker {
  const root = new TransformNode("target", scene);
  const mat = createMaterial(scene, "targetMat", "#788c5d", 0.1);
  mat.emissiveColor = OK.scale(0.4); // a little self-lit so it reads on both themes

  const ring = MeshBuilder.CreateTorus("targetRing", { diameter: 0.34, thickness: 0.03, tessellation: 40 }, scene);
  ring.parent = root;
  ring.position.y = 0.01; // just above the surface
  const post = MeshBuilder.CreateCylinder("targetPost", { height: REACH_HOVER, diameter: 0.02 }, scene);
  post.parent = root;
  post.position.y = REACH_HOVER / 2;
  const tip = MeshBuilder.CreateSphere("targetTip", { diameter: 0.06 }, scene);
  tip.parent = root;
  tip.position.y = REACH_HOVER; // where the middle of the gripper pads will be
  for (const m of [ring, post, tip]) {
    m.material = mat;
    m.isPickable = false;
  }
  root.setEnabled(false);

  return {
    show(point, reachable) {
      if (!point) return root.setEnabled(false);
      root.position.set(point.x, point.y, point.z);
      mat.diffuseColor = reachable ? OK : BAD;
      mat.emissiveColor = (reachable ? OK : BAD).scale(0.4);
      root.setEnabled(true);
    },
  };
}
