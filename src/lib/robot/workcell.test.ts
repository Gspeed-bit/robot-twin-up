import { describe, expect, it } from "vitest";
import { BLOCK_SIZE, BOX, BOX_CAPACITY, boxSlot, cellBlocks, dropPoint, parseCell, standRest } from "./workcell";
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

describe("live work-cell blocks", () => {
  const cell = { task: "x", grip: 0, held: false, onStand: true, cycle: 5, boxed: 2 };

  it("draws the blocks already in the box plus the one on the stand", () => {
    const blocks = cellBlocks(cell);
    expect(blocks.map((b) => b.where)).toEqual(["box", "box", "stand"]);
    expect(blocks.map((b) => b.slot)).toEqual([0, 1, 0]);
    // Ids follow the cycle number, so the same block keeps the same id from frame to frame
    expect(cellBlocks({ ...cell, onStand: false, held: true })[2].id).toBe(blocks[2].id);
  });

  it("counts the dropped block as the last one in the box", () => {
    const blocks = cellBlocks({ ...cell, onStand: false, boxed: 3 });
    expect(blocks).toHaveLength(3);
    expect(blocks[2].id).toBe(cellBlocks(cell)[2].id); // the block from the stand, now in slot 2
    expect(blocks[2].slot).toBe(2);
  });

  it("rejects malformed cell states", () => {
    expect(parseCell(cell)).toEqual(cell);
    expect(parseCell(null)).toBeNull();
    expect(parseCell({ ...cell, boxed: 99 })).toBeNull();
    expect(parseCell({ ...cell, grip: "1" })).toBeNull();
    expect(parseCell({ ...cell, task: "x".repeat(500) })).toBeNull();
  });
});
