import { describe, expect, it } from "vitest";
import { Fleet, ROBOTS } from "./fleet";

describe("Fleet", () => {
  it("runs every robot independently and out of step", () => {
    const fleet = new Fleet(0);
    for (let i = 1; i <= 60; i++) fleet.step(i * 33, 0.033);
    const s = fleet.summary(60 * 33);
    expect(s.robots.map((r) => r.id)).toEqual(ROBOTS.map((r) => r.id));
    expect(new Set(s.robots.map((r) => `${r.base.toFixed(0)} ${r.shoulder.toFixed(0)} ${r.elbow.toFixed(0)} ${r.wrist.toFixed(0)}`)).size).toBe(ROBOTS.length); // different poses
    expect(new Set(s.robots.map((r) => r.task)).size).toBe(ROBOTS.length); // at different points of the cycle
  });

  it("keeps control per robot", () => {
    const fleet = new Fleet(0);
    expect(fleet.get("cell-2")!.take("a", 0).ok).toBe(true);
    expect(fleet.get("cell-1")!.take("b", 0).ok).toBe(true); // a different robot is free
    expect(fleet.summary().robots.map((r) => r.controller)).toEqual(["remote", "remote", "program"]);
  });

  it("ignores unknown or malformed robot ids", () => {
    const fleet = new Fleet(0);
    expect(fleet.get("cell-9")).toBeUndefined();
    expect(fleet.get({ id: "cell-1" })).toBeUndefined();
    expect(fleet.defaultId).toBe("cell-1");
  });

  it("reports idle drops with the robot they happened on", () => {
    const fleet = new Fleet(0);
    fleet.get("cell-3")!.take("a", 0);
    expect(fleet.step(60_000, 0.033)).toEqual([["cell-3", "a"]]);
  });
});
