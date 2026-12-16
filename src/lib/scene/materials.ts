/**
 * Materials for the 3D scene.
 *
 * StandardMaterial (Blinn-Phong) is used rather than PBR: it's cheaper, needs no
 * environment texture, and gives the soft "painted" look we want.
 */
import type { Scene } from "@babylonjs/core/scene";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Color3 } from "@babylonjs/core/Maths/math.color";

/** Colours of the robot and props. They stay the same in light and dark mode. */
export const ARM_COLORS = {
  shell: "#fbfaf6", // painted casing
  clay: "#d97757", // joint caps, accents, selection outline
  graphite: "#3d3d3a", // plinth, wrist, gripper body
  steel: "#8f8c84", // fingers, bolts
  stand: "#cfcabb",
  cardboard: "#c8a77a",
};

export const CLAY = Color3.FromHexString(ARM_COLORS.clay);
/** Outline for parts that are colliding: a warm red, distinct from the clay selection outline. */
export const DANGER = Color3.FromHexString("#d4473b");

/**
 * @param shine  specular strength, 0 = matte
 * @param power  specular sharpness, higher = smaller, crisper highlight
 */
export function createMaterial(scene: Scene, name: string, hex: string, shine = 0.25, power = 48) {
  const m = new StandardMaterial(name, scene);
  m.diffuseColor = Color3.FromHexString(hex);
  m.specularColor = new Color3(shine, shine, shine);
  m.specularPower = power;
  return m;
}

export type ArmMaterials = ReturnType<typeof createArmMaterials>;

export function createArmMaterials(scene: Scene) {
  return {
    shell: createMaterial(scene, "shell", ARM_COLORS.shell, 0.35, 64),
    clay: createMaterial(scene, "clay", ARM_COLORS.clay, 0.2),
    graphite: createMaterial(scene, "graphite", ARM_COLORS.graphite, 0.3),
    steel: createMaterial(scene, "steel", ARM_COLORS.steel, 0.6, 96),
    stand: createMaterial(scene, "stand", ARM_COLORS.stand, 0.15),
    cardboard: createMaterial(scene, "cardboard", ARM_COLORS.cardboard, 0.1),
  };
}
