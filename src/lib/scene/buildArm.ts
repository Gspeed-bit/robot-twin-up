/**
 * Builds the robot arm from Babylon primitives and returns handles to drive it.
 *
 * The key idea is the scene graph (parent → child transforms):
 *
 *   plinth (fixed)
 *   base ──────────────── rotates about Y   (joint 1)
 *    └ shoulder ───────── rotates about Z   (joint 2)
 *       └ elbow ───────── rotates about Z   (joint 3)
 *          └ wristMount  (fixed on the forearm)
 *             └ wrist ─── rotates about Y   (joint 4, roll about the forearm axis)
 *
 * Each joint is an empty TransformNode placed at the pivot. Meshes are parented
 * to their joint and offset from it, so rotating a joint swings everything after
 * it. Setting four rotation values is all it takes to pose the arm.
 *
 * Dimensions (scene units) match ARM in lib/robot/kinematics.ts so the maths and
 * the model agree: shoulder axis 1.09 above the floor, upper arm 2.0, forearm to
 * wrist 1.5, wrist to gripper pads 0.62.
 */
import type { Scene } from "@babylonjs/core/scene";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Rendering/outlineRenderer"; // side-effect import: enables mesh.renderOutline
import { CLAY, DANGER, type ArmMaterials } from "./materials";
import { type JointName, type Joints, toRad } from "@/lib/robot/joints";
import { BLOCK_SIZE } from "@/lib/robot/workcell";

export type ArmRig = {
  plinth: TransformNode;
  base: TransformNode;
  shoulder: TransformNode;
  elbow: TransformNode;
  wristMount: TransformNode;
  wrist: TransformNode;
  /** Meshes that belong to each joint, for click-picking and the selection outline. */
  meshesByJoint: Record<JointName, Mesh[]>;
  /** Positions the gripper fingers: 0 = fully open, 1 = closed on a block. */
  setGrip: (g: number) => void;
};

export function buildArm(scene: Scene, mats: ArmMaterials, shadows: ShadowGenerator): ArmRig {
  const meshesByJoint: Record<JointName, Mesh[]> = { base: [], shoulder: [], elbow: [], wrist: [] };
  let currentJoint: JointName | null = null; // which joint the next parts belong to

  /** Attaches a mesh to a node, gives it a material and shadow, and tags it with its joint. */
  const part = (mesh: Mesh, parent: TransformNode, mat: StandardMaterial, y = 0) => {
    mesh.parent = parent;
    mesh.position.y = y;
    mesh.material = mat;
    shadows.addShadowCaster(mesh);
    if (currentJoint) {
      mesh.metadata = { joint: currentJoint }; // read back when the user clicks the mesh
      mesh.outlineColor = CLAY;
      mesh.outlineWidth = 0.025;
      meshesByJoint[currentJoint].push(mesh);
    } else {
      mesh.isPickable = false;
    }
    return mesh;
  };

  /** A cylinder lying along Z, the axis the shoulder and elbow turn around. */
  const axle = (name: string, height: number, diameter: number) => {
    const c = MeshBuilder.CreateCylinder(name, { height, diameter, tessellation: 48 }, scene);
    c.rotation.x = Math.PI / 2;
    return c;
  };

  // ── Plinth: bolted to the floor, never moves
  const plinth = new TransformNode("plinth", scene);
  part(MeshBuilder.CreateCylinder("plinthDisc", { height: 0.14, diameter: 1.7, tessellation: 64 }, scene), plinth, mats.graphite, 0.07);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const bolt = part(MeshBuilder.CreateCylinder(`bolt${i}`, { height: 0.04, diameter: 0.09 }, scene), plinth, mats.steel, 0.16);
    bolt.position.x = Math.cos(a) * 0.7;
    bolt.position.z = Math.sin(a) * 0.7;
  }

  // ── Joint 1, base: a turret that turns on the plinth
  currentJoint = "base";
  const base = new TransformNode("base", scene);
  base.position.y = 0.14;
  part(MeshBuilder.CreateCylinder("turretRing", { height: 0.08, diameter: 1.3, tessellation: 64 }, scene), base, mats.clay, 0.04);
  part(MeshBuilder.CreateCylinder("turret", { height: 0.55, diameterBottom: 1.2, diameterTop: 0.9, tessellation: 64 }, scene), base, mats.shell, 0.355);
  // Yoke: two cheek plates either side of the shoulder axle
  for (const side of [-1, 1]) {
    const cheek = part(MeshBuilder.CreateBox(`cheek${side}`, { width: 0.6, height: 0.55, depth: 0.1 }, scene), base, mats.shell, 0.85);
    cheek.position.z = side * 0.42;
  }

  // ── Joint 2, shoulder: housing + tapered upper arm (2.0 long)
  currentJoint = "shoulder";
  const shoulder = new TransformNode("shoulder", scene);
  shoulder.parent = base;
  shoulder.position.y = 0.95;
  part(axle("shoulderHousing", 0.74, 0.66), shoulder, mats.shell);
  part(axle("shoulderCap", 0.96, 0.44), shoulder, mats.clay); // longer than the housing, so its ends show as caps
  const upper = part(
    MeshBuilder.CreateCylinder("upperArm", { height: 1.75, diameterBottom: 0.56, diameterTop: 0.4, tessellation: 48 }, scene),
    shoulder,
    mats.shell,
    1.0,
  );
  upper.scaling.z = 0.8; // slightly oval cross-section, like a cast arm
  const stripe = part(MeshBuilder.CreateBox("upperStripe", { width: 0.04, height: 1.2, depth: 0.3 }, scene), shoulder, mats.clay, 1.0);
  stripe.position.x = -0.24;
  stripe.rotation.z = -0.045; // follows the taper

  // ── Joint 3, elbow: housing + tapered forearm (1.5 to the wrist)
  currentJoint = "elbow";
  const elbow = new TransformNode("elbow", scene);
  elbow.parent = shoulder;
  elbow.position.y = 2;
  part(axle("elbowHousing", 0.56, 0.5), elbow, mats.shell);
  part(axle("elbowCap", 0.72, 0.32), elbow, mats.clay);
  const fore = part(
    MeshBuilder.CreateCylinder("foreArm", { height: 1.3, diameterBottom: 0.4, diameterTop: 0.26, tessellation: 48 }, scene),
    elbow,
    mats.shell,
    0.8,
  );
  fore.scaling.z = 0.85;
  const wristMount = new TransformNode("wristMount", scene);
  wristMount.parent = elbow;
  wristMount.position.y = 1.5;
  part(MeshBuilder.CreateCylinder("wristHousing", { height: 0.2, diameter: 0.3, tessellation: 48 }, scene), wristMount, mats.graphite);

  // ── Joint 4, wrist roll: flange and gripper spin together about the forearm axis
  currentJoint = "wrist";
  const wrist = new TransformNode("wrist", scene);
  wrist.parent = wristMount;
  part(MeshBuilder.CreateCylinder("flange", { height: 0.05, diameter: 0.36, tessellation: 48 }, scene), wrist, mats.clay, 0.12);
  const mark = part(MeshBuilder.CreateBox("flangeMark", { width: 0.06, height: 0.055, depth: 0.04 }, scene), wrist, mats.steel, 0.12);
  mark.position.x = 0.17; // index mark, so the roll is visible even when the gripper is edge-on
  part(MeshBuilder.CreateBox("gripperBody", { width: 0.56, height: 0.16, depth: 0.24 }, scene), wrist, mats.graphite, 0.23);
  part(MeshBuilder.CreateBox("gripperRail", { width: 0.5, height: 0.04, depth: 0.12 }, scene), wrist, mats.steel, 0.33);

  // Two parallel fingers that slide along the rail (local X)
  const fingers: { side: number; finger: Mesh; pad: Mesh }[] = [];
  for (const side of [-1, 1]) {
    const finger = part(MeshBuilder.CreateBox(`finger${side}`, { width: 0.07, height: 0.36, depth: 0.14 }, scene), wrist, mats.steel, 0.52);
    const pad = part(MeshBuilder.CreateBox(`pad${side}`, { width: 0.035, height: 0.14, depth: 0.12 }, scene), wrist, mats.graphite, 0.62);
    fingers.push({ side, finger, pad });
  }
  const OPEN_PAD_X = 0.17;
  const CLOSED_PAD_X = BLOCK_SIZE / 2 + 0.0175; // pad's inner face touches the block's side
  const setGrip = (g: number) => {
    const padX = OPEN_PAD_X + (CLOSED_PAD_X - OPEN_PAD_X) * g;
    for (const { side, finger, pad } of fingers) {
      pad.position.x = side * padX;
      finger.position.x = side * (padX + 0.05);
    }
  };
  setGrip(0);

  return { plinth, base, shoulder, elbow, wristMount, wrist, meshesByJoint, setGrip };
}

/** Poses the arm: four rotations, everything else follows through the scene graph. */
export function applyPose(rig: ArmRig, j: Joints) {
  rig.base.rotation.y = toRad(j.base);
  rig.shoulder.rotation.z = toRad(j.shoulder);
  rig.elbow.rotation.z = toRad(j.elbow);
  rig.wrist.rotation.y = toRad(j.wrist);
}

/**
 * Outlines the meshes of the selected joint in clay, and any colliding parts in red
 * (Babylon's built-in outline renderer). A collision wins over the selection.
 */
export function highlightJoint(rig: ArmRig, selected: JointName | null, colliding: JointName[] = []) {
  for (const [joint, meshes] of Object.entries(rig.meshesByJoint) as [JointName, Mesh[]][]) {
    const hit = colliding.includes(joint);
    for (const m of meshes) {
      m.renderOutline = hit || joint === selected;
      m.outlineColor = hit ? DANGER : CLAY;
      m.outlineWidth = hit ? 0.04 : 0.025;
    }
  }
}
