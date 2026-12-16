import { describe, expect, it } from "vitest";
import { BLOCK_SIZE, BOX, BOX_CAPACITY, boxSlot, dropPoint, standRest } from "./workcell";
import { solveReach } from "./ik";

describe("pick and place layout", () => {
  it("can reach the stand, above it, and the drop point", () => {
    const rest = standRest();
    expect(solveReach(rest)).not.toBeNull();
    expect(solveReach({ ...rest, y: rest.y + 0.6 })).not.toBeNull();
    expect(solveReach(dropPoint())).not.toBeNull();
  });
  it("keeps every slot inside the box walls", () => {
    const half = BLOCK_SIZE / 2;
    for (let n = 0; n < BOX_CAPACITY; n++) {
      const s = boxSlot(n);
      expect(Math.abs(s.x - BOX.x) + half).toBeLessThanOrEqual(BOX.width / 2 - BOX.wall);
      expect(Math.abs(s.z - BOX.z) + half).toBeLessThanOrEqual(BOX.depth / 2 - BOX.wall);
      expect(s.y - half).toBeGreaterThanOrEqual(BOX.wall - 1e-9);
    }
  });
  it("gives each block its own slot", () => {
    const keys = new Set(Array.from({ length: BOX_CAPACITY }, (_, n) => JSON.stringify(boxSlot(n))));
    expect(keys.size).toBe(BOX_CAPACITY);
  });
});
