/**
 * WebSocket server that streams the robot's joint angles to every connected browser.
 *
 * Why a separate process? Serverless hosts (like Vercel) can't keep a socket open,
 * so the Next.js app is deployed on its own and this small Node server runs
 * elsewhere (Render, Railway, a VM). The browser connects to NEXT_PUBLIC_WS_URL.
 *
 * Protocol: one JSON message per frame, e.g.
 *   {"t":1734350000000,"base":12.3,"shoulder":40.1,"elbow":-75.2,"wrist":30.0}
 * The client validates and clamps every frame (see parseFrame in src/lib/robot/joints.ts).
 *
 * Run: pnpm server   (PORT defaults to 8080; hosts usually set it for you)
 */
import { WebSocketServer } from "ws";
import { motionAt } from "./motion";

const PORT = Number(process.env.PORT ?? 8080);
const HZ = 30; // frames per second: smooth to the eye, light on the network

const wss = new WebSocketServer({ port: PORT });

wss.on("connection", (socket, req) => {
  console.log(`client connected (${req.socket.remoteAddress}), ${wss.clients.size} total`);
  socket.on("close", () => console.log(`client left, ${wss.clients.size} total`));
});

// Broadcast: one frame is computed and sent to all open clients, so they all see the same robot
setInterval(() => {
  const frame = JSON.stringify(motionAt(Date.now()));
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) client.send(frame);
  }
}, 1000 / HZ);

console.log(`WebSocket server on ws://localhost:${PORT} streaming at ${HZ} Hz`);
