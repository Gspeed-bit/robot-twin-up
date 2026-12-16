/**
 * WebSocket server: streams the robot's joint angles to every connected browser,
 * and accepts commands from one browser at a time (two-way control).
 *
 * Why a separate process? Serverless hosts (like Vercel) can't keep a socket open,
 * so the Next.js app is deployed on its own and this small Node server runs
 * elsewhere (Render, Railway, a VM). The browser connects to NEXT_PUBLIC_WS_URL.
 *
 * Server → browser, 30 times a second:
 *   {"t":1734350000000,"base":12.3,"shoulder":40.1,"elbow":-75.2,"wrist":30.0,
 *    "controller":"remote","cmd":{"base":20,"shoulder":40,"elbow":-75,"wrist":30}}
 *   `cmd` (the commanded pose) is only there while a browser is in control.
 * Server → one browser, about control:
 *   {"type":"control","event":"granted" | "denied" | "released","reason":"…"}
 * Browser → server:
 *   {"type":"take","token":"…"}   ask for control (needs CONTROL_TOKEN)
 *   {"type":"command","joints":{"shoulder":40}}   new targets (owner only)
 *   {"type":"release"}            hand control back to the program
 *
 * Security: watching is open, controlling needs the token. Set CONTROL_TOKEN in the
 * host's environment; without it a random token is generated and printed at start-up.
 * Messages are size-capped and rate-limited, and every command is clamped to the joint limits.
 *
 * Run: pnpm stream   (PORT defaults to 8080; hosts usually set it for you)
 */
import { randomBytes, randomUUID } from "node:crypto";
import { WebSocketServer, type WebSocket } from "ws";
import { RobotController, tokenMatches } from "./controller";

const PORT = Number(process.env.PORT ?? 8080);
const HZ = 30; // frames per second: smooth to the eye, light on the network
const TOKEN = process.env.CONTROL_TOKEN || randomBytes(4).toString("hex");
const MAX_MESSAGES_PER_SECOND = 60; // more than enough for a slider drag

const wss = new WebSocketServer({ port: PORT, maxPayload: 4 * 1024 }); // no reason for a big message
const robot = new RobotController(Date.now());
const ids = new Map<WebSocket, string>(); // a random id per connection, so the controller knows who owns it

const reply = (socket: WebSocket, event: "granted" | "denied" | "released", reason?: string) =>
  socket.send(JSON.stringify({ type: "control", event, ...(reason ? { reason } : {}) }));

wss.on("connection", (socket, req) => {
  const id = randomUUID();
  ids.set(socket, id);
  console.log(`client connected (${req.socket.remoteAddress}), ${wss.clients.size} total`);

  // Simple rate limit: count messages in the current second
  let windowStart = Date.now();
  let inWindow = 0;

  socket.on("message", (data) => {
    const now = Date.now();
    if (now - windowStart > 1000) {
      windowStart = now;
      inWindow = 0;
    }
    if (++inWindow > MAX_MESSAGES_PER_SECOND) return;

    let msg: { type?: unknown; token?: unknown; joints?: unknown };
    try {
      msg = JSON.parse(String(data));
    } catch {
      return; // not JSON: ignore
    }
    if (msg.type === "take") {
      if (!tokenMatches(msg.token, TOKEN)) return reply(socket, "denied", "wrong token");
      const result = robot.take(id, now);
      if (!result.ok) return reply(socket, "denied", result.reason);
      console.log("remote control granted");
      return reply(socket, "granted");
    }
    if (msg.type === "command" && msg.joints && typeof msg.joints === "object") {
      robot.command(id, msg.joints as Record<string, number>, now);
      return;
    }
    if (msg.type === "release" && robot.release(id)) {
      console.log("remote control released");
      reply(socket, "released", "you released it");
    }
  });

  socket.on("close", () => {
    if (robot.release(id)) console.log("controller disconnected, program resumes");
    ids.delete(socket);
    console.log(`client left, ${wss.clients.size} total`);
  });
});

// Simulation + broadcast: advance the arm, then send the same frame to every open client
let last = Date.now();
setInterval(() => {
  const now = Date.now();
  const dropped = robot.step(now, (now - last) / 1000);
  last = now;
  if (dropped) {
    for (const [socket, id] of ids) if (id === dropped) reply(socket, "released", "idle for too long");
  }
  const frame = JSON.stringify(robot.frame(now));
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) client.send(frame);
  }
}, 1000 / HZ);

console.log(`WebSocket server on ws://localhost:${PORT} streaming at ${HZ} Hz`);
console.log(
  process.env.CONTROL_TOKEN
    ? "Remote control enabled (token from CONTROL_TOKEN)"
    : `Remote control token: ${TOKEN}  (set CONTROL_TOKEN to choose your own)`,
);
