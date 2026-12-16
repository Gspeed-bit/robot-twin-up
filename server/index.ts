/**
 * WebSocket server: simulates a small fleet of robots, streams the one each browser
 * is watching, and accepts commands from one browser per robot (two-way control).
 *
 * Why a separate process? Serverless hosts (like Vercel) can't keep a socket open,
 * so the Next.js app is deployed on its own and this small Node server runs
 * elsewhere (Render, Railway, a VM). The browser connects to NEXT_PUBLIC_WS_URL.
 *
 * Server → browser, 30 times a second, for the robot it watches:
 *   {"t":1734350000000,"base":12.3,"shoulder":40.1,"elbow":-75.2,"wrist":30.0,
 *    "controller":"remote","cmd":{"base":20,"shoulder":40,"elbow":-75,"wrist":30}}
 *   `cmd` (the commanded pose) is only there while a browser is in control.
 * Server → browser, twice a second, an overview of every robot:
 *   {"type":"fleet","robots":[{"id":"cell-1","name":"Cell 1","controller":"program","base":12.3,…},…]}
 * Server → one browser, about control:
 *   {"type":"control","event":"granted" | "denied" | "released","reason":"…"}
 * Browser → server:
 *   {"type":"subscribe","robot":"cell-2"}   watch another robot (default: the first one)
 *   {"type":"take","token":"…"}   ask for control of the watched robot (needs CONTROL_TOKEN)
 *   {"type":"command","joints":{"shoulder":40}}   new targets (owner only)
 *   {"type":"release"}            hand control back to the program
 *
 * Security: watching is open, controlling needs the token. Set CONTROL_TOKEN in the
 * host's environment; without it a random token is generated and printed at start-up.
 * Messages are size-capped and rate-limited, and every command is clamped to the joint limits.
 *
 * Hosting: it is a plain HTTP server too, so the host's health check has something to hit
 * (GET /health → 200), and the WebSocket upgrade happens on the same port.
 * Environment:
 *   PORT             set by the host (default 8080)
 *   CONTROL_TOKEN    token for remote control (random if unset)
 *   ALLOWED_ORIGINS  comma-separated web app origins allowed to connect, e.g.
 *                    https://robot-twin.vercel.app (unset = any origin, fine locally)
 *
 * Run: pnpm stream
 */
import { randomBytes, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { WebSocketServer, type WebSocket } from "ws";
import { tokenMatches } from "./controller";
import { Fleet } from "./fleet";

const PORT = Number(process.env.PORT ?? 8080);
const HZ = 30; // frames per second: smooth to the eye, light on the network
const TOKEN = process.env.CONTROL_TOKEN || randomBytes(4).toString("hex");
const MAX_MESSAGES_PER_SECOND = 60; // more than enough for a slider drag
const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

// Plain HTTP: a health check for the host, and a friendly answer for anyone opening the URL
const http = createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true, robots: fleet.robots.size, clients: clients.size }));
    return;
  }
  res.writeHead(200, { "content-type": "text/plain" });
  res.end("Robot Twin stream server. Connect with a WebSocket client.\n");
});

const wss = new WebSocketServer({
  server: http,
  maxPayload: 4 * 1024, // no reason for a big message
  // Browsers always send Origin. With an allow-list set, other websites can't open a socket
  // from their visitors' browsers (the token still guards control either way).
  verifyClient: ({ origin }: { origin?: string }) => ALLOWED_ORIGINS.length === 0 || ALLOWED_ORIGINS.includes(origin ?? ""),
});
const fleet = new Fleet(Date.now());
/** Per connection: a random id (so a controller knows who owns it) and the robot it watches. */
const clients = new Map<WebSocket, { id: string; robot: string }>();
/** Heartbeat: answered our last ping? Dead connections (laptop closed, Wi-Fi gone) are dropped. */
const alive = new Map<WebSocket, boolean>();

const reply = (socket: WebSocket, event: "granted" | "denied" | "released", reason?: string) =>
  socket.send(JSON.stringify({ type: "control", event, ...(reason ? { reason } : {}) }));

wss.on("connection", (socket, req) => {
  const id = randomUUID();
  const client = { id, robot: fleet.defaultId };
  clients.set(socket, client);
  alive.set(socket, true);
  socket.on("pong", () => alive.set(socket, true));
  socket.send(JSON.stringify(fleet.summary())); // the overview straight away, not in up to 500 ms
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

    let msg: { type?: unknown; token?: unknown; joints?: unknown; robot?: unknown };
    try {
      msg = JSON.parse(String(data));
    } catch {
      return; // not JSON: ignore
    }
    const robot = fleet.get(client.robot)!;
    if (msg.type === "subscribe") {
      const next = fleet.get(msg.robot);
      if (!next || msg.robot === client.robot) return;
      // Watching another robot hands back control of this one
      if (robot.release(id)) reply(socket, "released", "you switched robots");
      client.robot = msg.robot as string;
      return;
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
    if (fleet.get(client.robot)!.release(id)) console.log("controller disconnected, program resumes");
    clients.delete(socket);
    alive.delete(socket);
    console.log(`client left, ${wss.clients.size} total`);
  });
});

// Simulation + streaming: advance every robot, then send each client its robot's frame.
// A frame is serialised once per robot, not once per client.
let last = Date.now();
setInterval(() => {
  const now = Date.now();
  for (const [, who] of fleet.step(now, (now - last) / 1000)) {
    for (const [socket, c] of clients) if (c.id === who) reply(socket, "released", "idle for too long");
  }
  last = now;
  const frames = new Map([...fleet.robots].map(([id, r]) => [id, JSON.stringify({ ...r.frame(now), robot: id })]));
  for (const [socket, c] of clients) {
    if (socket.readyState === socket.OPEN) socket.send(frames.get(c.robot)!);
  }
}, 1000 / HZ);

// Fleet overview, twice a second to everyone
setInterval(() => {
  const summary = JSON.stringify(fleet.summary());
  for (const socket of clients.keys()) if (socket.readyState === socket.OPEN) socket.send(summary);
}, 500);

// Heartbeat every 30 s. Also keeps hosting proxies from closing a quiet connection.
setInterval(() => {
  for (const socket of clients.keys()) {
    if (!alive.get(socket)) {
      socket.terminate(); // fires "close", which releases control and cleans up
      continue;
    }
    alive.set(socket, false);
    socket.ping();
  }
}, 30_000);

http.listen(PORT);
console.log(`WebSocket server on ws://localhost:${PORT} streaming ${fleet.robots.size} robots at ${HZ} Hz`);
console.log(
  process.env.CONTROL_TOKEN
    ? "Remote control enabled (token from CONTROL_TOKEN)"
    : `Remote control token: ${TOKEN}  (set CONTROL_TOKEN to choose your own)`,
);
