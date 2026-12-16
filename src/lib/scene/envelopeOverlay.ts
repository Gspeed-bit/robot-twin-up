/**
 * Reach envelope overlay, drawn as thin lines:
 *  - the cross-section of the workspace in the arm's own vertical plane (a faint
 *    filled area with an outline). It is
 *    parented to the base, so it turns with the arm and always shows "how far
 *    can it reach in the direction it's facing, at every height";
 *  - two circles on the floor: the ring where click to reach works.
 * The shape is computed once from inverse kinematics (lib/robot/envelope.ts).
 */
import type { Scene } from "@babylonjs/core/scene";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3 } from "@babylonjs/core/Maths/math.color";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { LinesMesh } from "@babylonjs/core/Meshes/linesMesh";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { floorRing, reachProfile } from "@/lib/robot/envelope";

export type EnvelopeOverlay = { setVisible: (on: boolean) => void };

const SKY = Color3.FromHexString("#6a9bcc");

/** A circle of radius r on the floor, as a closed line. */
const circle = (r: number, y: number) =>
  Array.from({ length: 97 }, (_, i) => {
    const a = (i / 96) * Math.PI * 2;
    return new Vector3(r * Math.cos(a), y, r * Math.sin(a));
  });

/**
 * @param base  the arm's base node (turns with the base joint); its origin sits `baseHeight`
 *              above the floor, so the outline is shifted down by that much to use floor heights.
 */
export function createEnvelopeOverlay(scene: Scene, base: TransformNode, baseHeight: number): EnvelopeOverlay {
  const rows = reachProfile();
  // Outline: up the far edge, then back down the near edge, closing the loop
  const outline = [
    ...rows.map((r) => new Vector3(r.pMax, r.y - baseHeight, 0)),
    ...[...rows].reverse().map((r) => new Vector3(r.pMin, r.y - baseHeight, 0)),
  ];
  outline.push(outline[0].clone());

  const lines: LinesMesh[] = [];
  const section = MeshBuilder.CreateLines("envelopeSection", { points: outline }, scene);
  section.parent = base;
  lines.push(section);

  // Fill: a ribbon between the near edge and the far edge, row by row
  const fillMat = new StandardMaterial("envelopeFill", scene);
  fillMat.diffuseColor = SKY;
  fillMat.emissiveColor = SKY.scale(0.6);
  fillMat.specularColor = Color3.Black();
  fillMat.alpha = 0.12;
  fillMat.backFaceCulling = false; // visible from both sides of the plane
  const fill: Mesh = MeshBuilder.CreateRibbon(
    "envelopeArea",
    {
      pathArray: [
        rows.map((r) => new Vector3(r.pMin, r.y - baseHeight, 0)),
        rows.map((r) => new Vector3(r.pMax, r.y - baseHeight, 0)),
      ],
    },
    scene,
  );
  fill.material = fillMat;
  fill.parent = base;
  fill.isPickable = false;
  fill.setEnabled(false);

  const ring = floorRing();
  if (ring) {
    for (const [name, r] of [["envelopeInner", ring.inner], ["envelopeOuter", ring.outer]] as const) {
      lines.push(MeshBuilder.CreateLines(name, { points: circle(r, 0.006) }, scene));
    }
  }

  for (const l of lines) {
    l.color = SKY;
    l.alpha = 0.75;
    l.isPickable = false;
    l.setEnabled(false);
  }

  return {
    setVisible: (on) => {
      lines.forEach((l) => l.setEnabled(on));
      fill.setEnabled(on);
    },
  };
}
