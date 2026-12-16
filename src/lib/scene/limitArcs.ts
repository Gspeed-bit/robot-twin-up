/**
 * Joint-limit arcs: a thin line around each joint showing its allowed range,
 * with end ticks and a small sphere that rides on the joint to show where it is now.
 *
 * Trick: the arc is drawn in the joint's *parent* frame (so it stays still), while
 * the pointer is a child of the joint itself (so it moves with it). The point on
 * the arc for angle θ is exactly where the pointer would be at angle θ.
 */
import type { Scene } from "@babylonjs/core/scene";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { LinesMesh } from "@babylonjs/core/Meshes/linesMesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { CLAY, createMaterial, ARM_COLORS } from "./materials";
import type { ArmRig } from "./buildArm";
import { JOINT_NAMES, LIMITS, toRad, type JointName, type Joints } from "@/lib/robot/joints";
import { isNearLimit } from "@/lib/robot/kinematics";

type Arc = { lines: LinesMesh; pointer: Mesh };
export type LimitArcs = Record<JointName, Arc>;

/** Point at angle `deg` on a circle of radius r around Y (for base and wrist). Matches Babylon's rotation.y direction. */
const aroundY = (r: number) => (deg: number) => new Vector3(r * Math.cos(toRad(deg)), 0, -r * Math.sin(toRad(deg)));
/** Point at angle `deg` on a circle of radius r around Z, offset by z (for shoulder and elbow). 0° points straight up. */
const aroundZ = (r: number, z: number) => (deg: number) => new Vector3(-r * Math.sin(toRad(deg)), r * Math.cos(toRad(deg)), z);

export function buildLimitArcs(scene: Scene, rig: ArmRig): LimitArcs {
  const pointerMat = createMaterial(scene, "pointer", ARM_COLORS.clay, 0.1);

  const makeArc = (joint: JointName, frame: TransformNode, jointNode: TransformNode, center: Vector3, at: (deg: number) => Vector3): Arc => {
    const [min, max] = LIMITS[joint];
    const points: Vector3[] = [];
    for (let d = min; d <= max; d += 3) points.push(center.add(at(d)));
    points.push(center.add(at(max)));
    const lines = MeshBuilder.CreateLines(`${joint}Arc`, { points }, scene);
    lines.parent = frame;
    lines.isPickable = false;

    // Short radial ticks at both limits
    for (const d of [min, max]) {
      const p = at(d);
      const tick = MeshBuilder.CreateLines(`${joint}Tick${d}`, { points: [center.add(p.scale(0.88)), center.add(p.scale(1.12))] }, scene);
      tick.parent = lines;
      tick.isPickable = false;
    }

    const pointer = MeshBuilder.CreateSphere(`${joint}Pointer`, { diameter: 0.09 }, scene);
    pointer.parent = jointNode;
    pointer.position = at(0); // the joint's rotation moves it round the arc
    pointer.material = pointerMat;
    pointer.isPickable = false;
    return { lines, pointer };
  };

  const arcs: LimitArcs = {
    base: makeArc("base", rig.plinth, rig.base, new Vector3(0, 0.16, 0), aroundY(1.0)),
    shoulder: makeArc("shoulder", rig.base, rig.shoulder, new Vector3(0, 0.95, 0), aroundZ(0.8, 0.62)),
    elbow: makeArc("elbow", rig.shoulder, rig.elbow, new Vector3(0, 2, 0), aroundZ(0.62, 0.48)),
    wrist: makeArc("wrist", rig.wristMount, rig.wrist, new Vector3(0, 0.12, 0), aroundY(0.34)),
  };
  // These two arcs are not centred on their joint's origin, so lift the pointers to match
  arcs.base.pointer.position.y = 0.02;
  arcs.wrist.pointer.position.y = 0.12;
  return arcs;
}

/**
 * Shows or hides the arcs and colours them: neutral normally, clay when the
 * joint is selected or within 10° of a limit (a visual warning).
 */
export function updateLimitArcs(arcs: LimitArcs, j: Joints, selected: JointName | null, showLimits: boolean, neutralHex: string) {
  const neutral = Color3.FromHexString(neutralHex);
  for (const name of JOINT_NAMES) {
    const arc = arcs[name];
    const hot = isNearLimit(name, j[name]) || name === selected;
    const visible = showLimits || name === selected; // the selected joint always shows its arc
    arc.lines.setEnabled(visible);
    arc.pointer.setEnabled(visible);
    const color = hot ? CLAY : neutral;
    arc.lines.color = color;
    arc.lines.alpha = hot ? 1 : 0.8;
    for (const tick of arc.lines.getChildMeshes()) (tick as LinesMesh).color = color;
  }
}
