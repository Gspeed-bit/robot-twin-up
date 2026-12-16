/**
 * The fleet: several simulated robots served by one WebSocket server.
 *
 * Each robot is its own RobotController (its own pose, its own remote controller),
 * running the same program out of step. A browser watches one robot at a time
 * ("subscribe"), and gets a small summary of every robot twice a second, which
 * is enough for an overview without multiplying the 30 Hz stream.
 */
import { RobotController } from "./controller";

export type RobotInfo = { id: string; name: string; phase: number };

/** The robots this server simulates. The first one is the default for new connections. */
export const ROBOTS: RobotInfo[] = [
  { id: "cell-1", name: "Cell 1", phase: 0 },
  { id: "cell-2", name: "Cell 2", phase: 9.4 },
  { id: "cell-3", name: "Cell 3", phase: 18.8 },
];

export type FleetSummary = {
  type: "fleet";
  robots: { id: string; name: string; controller: "program" | "remote"; task: string | null; boxed: number; base: number; shoulder: number; elbow: number; wrist: number }[];
};

export class Fleet {
  readonly robots = new Map<string, RobotController>();

  constructor(
    now: number,
    private readonly infos: RobotInfo[] = ROBOTS,
  ) {
    for (const r of infos) this.robots.set(r.id, new RobotController(now, r.phase));
  }

  get defaultId() {
    return this.infos[0].id;
  }

  /** The robot with this id, or undefined for an unknown id (never trust ids from the network). */
  get = (id: unknown) => (typeof id === "string" ? this.robots.get(id) : undefined);

  /** Steps every robot. Returns [robotId, clientId] for each controller dropped for being idle. */
  step(now: number, dt: number): [string, string][] {
    const dropped: [string, string][] = [];
    for (const [id, robot] of this.robots) {
      const who = robot.step(now, dt);
      if (who) dropped.push([id, who]);
    }
    return dropped;
  }

  summary(now = Date.now()): FleetSummary {
    return {
      type: "fleet",
      robots: this.infos.map(({ id, name }) => {
        const r = this.robots.get(id)!;
        const round = (n: number) => Math.round(n * 10) / 10;
        return {
          id,
          name,
          controller: r.controller,
          task: r.cell(now).task,
          boxed: r.cell(now).boxed,
          base: round(r.actual.base),
          shoulder: round(r.actual.shoulder),
          elbow: round(r.actual.elbow),
          wrist: round(r.actual.wrist),
        };
      }),
    };
  }
}
