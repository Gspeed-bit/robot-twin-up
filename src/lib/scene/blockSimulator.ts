/**
 * Keeps the block meshes in step with the React state (BlockState[]) and
 * animates them every frame.
 *
 * React decides *where* a block is ("stand", "held" or "box"); this class decides
 * *how it looks getting there*:
 *  - held:  the mesh is re-parented to the gripper, so it moves with the arm
 *  - stand: it eases onto the stand
 *  - box:   it falls under gravity into its slot and rights itself
 *
 * A tiny hand-written "physics" is enough here; a physics engine would be overkill.
 */
import type { Scene } from "@babylonjs/core/scene";
import { MeshBuilder } from "@babylonjs/core/Meshes/meshBuilder";
import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { TransformNode } from "@babylonjs/core/Meshes/transformNode";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import { Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { createMaterial } from "./materials";
import { BLOCK_SIZE, boxSlot, standRest, type BlockState } from "@/lib/robot/workcell";

/** A newly held block closer than this to the wrist (scene units) was really picked up. */
const GRASP_SNAP = 1.2;
const GRAVITY = 9.8; // scene units per second², close enough to look right

type SimBlock = { mesh: Mesh; vy: number; where: BlockState["where"]; slot: number };

export class BlockSimulator {
  private blocks = new Map<number, SimBlock>();
  private materials = new Map<string, StandardMaterial>();
  /** Where a gripped block sits relative to the wrist, learnt from the last real pick. */
  private graspLocal: Vector3 | null = null;

  constructor(
    private scene: Scene,
    private shadows: ShadowGenerator,
    /** The node blocks attach to when gripped. */
    private gripper: TransformNode,
  ) {}

  /** Creates, re-parents and removes meshes to match `state`. Called whenever React's block list changes. */
  sync(state: BlockState[]) {
    const ids = new Set(state.map((b) => b.id));
    for (const [id, sim] of this.blocks) {
      if (!ids.has(id)) {
        sim.mesh.dispose();
        this.blocks.delete(id);
      }
    }

    for (const b of state) {
      let sim = this.blocks.get(b.id);
      if (!sim) sim = this.create(b);

      if (b.where === "held" && sim.where !== "held") {
        // setParent (unlike `.parent =`) keeps the world position, so there's no jump
        sim.mesh.setParent(this.gripper);
        // A real pick happens with the block between the fingers: remember that offset.
        // A block that "becomes" held far from the gripper (scrubbing a replay backwards,
        // or joining a live stream mid-carry) is snapped to that offset instead.
        if (sim.mesh.position.length() < GRASP_SNAP) this.graspLocal = sim.mesh.position.clone();
        else if (this.graspLocal) sim.mesh.position.copyFrom(this.graspLocal);
      } else if (b.where !== "held" && sim.where === "held") {
        sim.mesh.setParent(null); // released: back in world space, starts falling
        sim.vy = 0;
      }
      sim.where = b.where;
      sim.slot = b.slot;
    }
  }

  /**
   * Advances every free block by `dt` seconds. Called once per rendered frame.
   * Returns true while any block is still moving, so the scene keeps rendering until they settle.
   */
  step(dt: number): boolean {
    let moving = false;
    const k = 1 - Math.exp(-dt * 10); // smoothing factor for sideways motion and rotation
    for (const sim of this.blocks.values()) {
      if (sim.where === "held") continue; // the gripper carries it
      const target = sim.where === "stand" ? standRest() : boxSlot(sim.slot);
      const m = sim.mesh;
      m.position.x += (target.x - m.position.x) * k;
      m.position.z += (target.z - m.position.z) * k;
      if (m.position.y > target.y) {
        sim.vy -= GRAVITY * dt; // accelerate downward
        m.position.y = Math.max(target.y, m.position.y + sim.vy * dt);
      } else {
        m.position.y = target.y; // landed
        sim.vy = 0;
      }
      // Turn back upright (blocks are tilted when released from an angled gripper)
      if (m.rotationQuaternion) Quaternion.SlerpToRef(m.rotationQuaternion, Quaternion.Identity(), k, m.rotationQuaternion);
      const off = Math.abs(target.x - m.position.x) + Math.abs(target.z - m.position.z) + (m.position.y - target.y);
      const tilt = m.rotationQuaternion ? 1 - Math.abs(m.rotationQuaternion.w) : 0;
      if (off > 1e-3 || tilt > 1e-5) moving = true;
    }
    return moving;
  }

  dispose() {
    for (const sim of this.blocks.values()) sim.mesh.dispose();
    this.blocks.clear();
  }

  private create(b: BlockState): SimBlock {
    const mesh = MeshBuilder.CreateBox(`block-${b.id}`, { size: BLOCK_SIZE }, this.scene);
    mesh.material = this.material(b.color);
    mesh.isPickable = false;
    mesh.receiveShadows = true;
    this.shadows.addShadowCaster(mesh);
    const rest = standRest();
    mesh.position.set(rest.x, rest.y + 0.5, rest.z); // appears just above the stand and drops onto it
    mesh.rotationQuaternion = Quaternion.Identity();
    const sim: SimBlock = { mesh, vy: 0, where: b.where, slot: b.slot };
    this.blocks.set(b.id, sim);
    return sim;
  }

  /** One material per colour, shared by all blocks of that colour. */
  private material(hex: string) {
    let m = this.materials.get(hex);
    if (!m) this.materials.set(hex, (m = createMaterial(this.scene, `block${hex}`, hex, 0.2)));
    return m;
  }
}
