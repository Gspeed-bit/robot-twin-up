import { WebSocketServer } from "ws";

const PORT = Number(process.env.PORT ?? 8080);
const HZ = 30;
const wss = new WebSocketServer({ port: PORT });

wss.on("connection", (socket, req) => {
  console.log(`client connected (${req.socket.remoteAddress}), ${wss.clients.size} total`);
  socket.on("close", () => console.log(`client left, ${wss.clients.size} total`));
});

// Smooth "pick and place" motion at 30 Hz
setInterval(() => {
  const now = Date.now();
  const t = now / 1000;
  const frame = JSON.stringify({
    t: now,
    base: 90 * Math.sin(t * 0.5),
    shoulder: 30 + 25 * Math.sin(t),
    elbow: -60 + 40 * Math.sin(t * 1.3),
    wrist: 120 * Math.sin(t * 0.7), // gripper roll
  });
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) client.send(frame);
  }
}, 1000 / HZ);

console.log(`WebSocket server on ws://localhost:${PORT} streaming at ${HZ} Hz`);
