import { describe, expect, it } from "vitest";
import { IDLE_MS, MAX_SPEED, RobotController, tokenMatches } from "./controller";
import { motionAt } from "./motion";

const DT = 1 / 30;

/** Runs the controller for `seconds` of simulated time from `start`. Returns the end time. */
function run(c: RobotController, start: number, seconds: number) {
  let now = start;
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    now += DT * 1000;
    c.step(now, DT);
  }
  return now;
}

describe("RobotController", () => {
  it("follows the program when nobody has control", () => {
    const c = new RobotController(0);
    const end = run(c, 0, 5);
    const expected = motionAt(end);
    expect(c.actual.base).toBeCloseTo(expected.base, 1);
    expect(c.frame(end).controller).toBe("program");
    expect(c.frame(end).cmd).toBeUndefined();
  });

  it("moves toward a command no faster than MAX_SPEED", () => {
    const c = new RobotController(0);
    expect(c.take("a", 0).ok).toBe(true);
    const from = c.actual.shoulder;
    c.command("a", { shoulder: from - 80 }, 0);
    run(c, 0, 0.3); // 9 ticks
    expect(from - c.actual.shoulder).toBeCloseTo(MAX_SPEED * 0.3, 6);
    const end = run(c, 300, 2);
    expect(c.actual.shoulder).toBeCloseTo(from - 80, 6); // and then it arrives
    expect(c.frame(end).cmd?.shoulder).toBeCloseTo(from - 80, 6);
  });

  it("clamps commands to the joint limits and ignores junk", () => {
    const c = new RobotController(0);
    c.take("a", 0);
    c.command("a", { elbow: 999, base: Number.NaN } as never, 0);
    expect(c.frame(0).cmd?.elbow).toBe(135);
    expect(Number.isFinite(c.frame(0).cmd!.base)).toBe(true);
  });

  it("lets only one client control at a time", () => {
    const c = new RobotController(0);
    c.take("a", 0);
    expect(c.take("b", 0)).toEqual({ ok: false, reason: "someone else is in control" });
    expect(c.command("b", { base: 10 }, 0)).toBe(false);
    c.release("a");
    expect(c.take("b", 0).ok).toBe(true);
  });

  it("hands control back to the program when the owner goes quiet", () => {
    const c = new RobotController(0);
    c.take("a", 0);
    expect(c.step(IDLE_MS - 1, DT)).toBeNull();
    expect(c.step(IDLE_MS + 1, DT)).toBe("a");
    expect(c.controller).toBe("program");
  });
});

describe("tokenMatches", () => {
  it("accepts only the exact token", () => {
    expect(tokenMatches("s3cret", "s3cret")).toBe(true);
    expect(tokenMatches("s3cre", "s3cret")).toBe(false);
    expect(tokenMatches("", "s3cret")).toBe(false);
    expect(tokenMatches(42, "s3cret")).toBe(false);
  });
});
