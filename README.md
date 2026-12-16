# Robot Twin

A browser-based digital twin of a 4-axis robot arm. The arm is rendered in 3D with Babylon.js and moves live from joint data streamed over WebSockets. A control panel lets you drive the joints by hand, and a live chart shows each joint angle over the last 10 seconds.

**Live demo:** _add link_ · **Video:** _add GIF_

![Robot Twin in live mode](public/screenshot.png)
![Robot Twin in dark mode](public/screenshot-dark.png)

## Features

- Industrial-style 3D robot arm built from Babylon.js primitives: bolted plinth, rotating turret with yoke, joint housings with caps, tapered links, tool flange and two-finger gripper, all in a parent/child joint hierarchy
- Warm, light design: ivory and cream surfaces, a clay (terracotta) accent, serif headings (Source Serif 4) with Inter for UI, soft rounded panels and soft shadows in the scene
- Orbit camera (clamped above the floor), floor grid and lighting
- Manual mode: one slider per joint, clamped to the joint limits, plus a Home button
- Live mode: joint angles streamed at 30 Hz from a Node.js WebSocket server
- Connection status badge with automatic reconnect (exponential back-off, capped at 10 s)
- Switching from Live to Manual keeps the arm where the stream left it
- Live line chart of joint angles (last 10 seconds, sampled at 30 Hz, redrawn at 10 fps)
- Incoming frames are validated and clamped before they reach the scene
- **Record and replay**: capture up to 60 s of motion (live or manual), then play it back with a scrubber, 0.5× / 1× / 2× speed and loop
- **Click to inspect**: click a joint in the 3D view (or its name) to outline it in clay, highlight its slider and chart line, and show its angle and range
- **Joint limit arcs**: each joint's allowed range drawn around it, turning clay within 10° of a limit
- **Rotating gripper**: a fourth joint rolls the gripper about the forearm axis (±180°), streamed live like the others; three-joint streams still work (wrist defaults to 0)
- **Poses**: Home, Ready, Pick, Place, Twist and Wave presets with eased motion, plus your own saved poses (kept in localStorage)
- **Telemetry**: messages per second, mean latency, fingertip x/y/z from forward kinematics, and connection uptime
- **Camera presets**: Iso, Front, Side and Top with smooth transitions, plus auto-rotate
- **Dark mode**: header toggle; follows the system setting until you choose, remembers your choice, and the chart and 3D scene switch too (no flash on load)
- **Event log**: connections, mode switches, limit warnings, poses and recordings, with timestamps
- Unit tests for the joint maths, kinematics and interpolation with Vitest (forward kinematics cross-checked against Babylon's own scene graph)

## Tech stack

| Area | Tools |
| --- | --- |
| App | Next.js 16 (App Router), React 19, TypeScript |
| 3D | Babylon.js (`@babylonjs/core`) |
| Styling | Tailwind CSS 4 |
| Charts | Recharts |
| Realtime | WebSockets (`ws` on Node.js) |
| Tests | Vitest |
| Hosting | Vercel (web), Render or Railway (WebSocket server) |

## Quick start

```bash
pnpm install
cp .env.example .env.local      # NEXT_PUBLIC_WS_URL=ws://localhost:8080

# Two terminals
pnpm server   # WebSocket server on :8080
pnpm dev      # Next.js on :3000
```

Open http://localhost:3000, move the sliders, then switch to **Live**.

| Script | What it does |
| --- | --- |
| `pnpm dev` | Next.js dev server |
| `pnpm server` | WebSocket joint stream (`tsx server/index.ts`) |
| `pnpm test` | Vitest, once |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm lint` | ESLint |

## Project structure

```
robot-twin/
├─ server/
│  └─ index.ts               # WebSocket server streaming joint angles at 30 Hz
├─ src/
│  ├─ app/
│  │  └─ page.tsx            # Layout: scene + controls + chart, Live/Manual state
│  ├─ components/
│  │  ├─ RobotScene.tsx      # Babylon.js canvas: arm, picking, outlines, limit arcs, camera
│  │  ├─ SceneToolbar.tsx    # Camera presets, auto-rotate, limits toggle
│  │  ├─ JointControls.tsx   # Sliders, Live/Manual toggle, status badge
│  │  ├─ PosesPanel.tsx      # Preset and saved poses
│  │  ├─ RecorderPanel.tsx   # Record, play, scrub, speed, loop
│  │  ├─ Telemetry.tsx       # Rate, latency, tip position, uptime
│  │  ├─ EventLog.tsx        # Timestamped events
│  │  ├─ JointChart.tsx      # Recharts line chart
│  │  └─ ui.tsx              # Panel, Button, time formatting
│  ├─ hooks/
│  │  ├─ useJointStream.ts   # WebSocket client with reconnect, rate and latency
│  │  ├─ useJointHistory.ts  # Rolling 10 s buffer, throttled re-renders
│  │  ├─ useRecorder.ts      # 30 Hz recording and requestAnimationFrame playback
│  │  ├─ usePoseAnimator.ts  # Eased multi-step pose moves
│  │  ├─ useSavedPoses.ts    # localStorage via useSyncExternalStore
│  │  └─ useEventLog.ts
│  └─ lib/
│     ├─ joints.ts           # Types, limits, clamp, toRad, parseFrame, pushFrame
│     ├─ kinematics.ts       # Forward kinematics, lerp/easing, sampleAt, limit checks
│     ├─ poses.ts            # Preset poses
│     ├─ camera.ts           # Camera view presets
│     └─ *.test.ts           # Vitest tests
└─ README.md
```

## How it works

- **Scene graph.** `base → shoulder → elbow → wrist` are `TransformNode`s. Each mesh is parented to its joint and offset so the pivot sits at the joint, so rotating a joint moves everything below it. The base turns on Y; the shoulder and elbow turn on Z.
- **Scene lifetime.** The engine is built once in a `useEffect` and disposed in its cleanup, which keeps React Strict Mode's double mount from leaking a second WebGL context. A `ResizeObserver` keeps the canvas sharp when the layout changes.
- **Pose updates.** A second effect applies new joint angles to the existing nodes; nothing in the scene is rebuilt.
- **Picking.** Every mesh is tagged with the joint it belongs to (`mesh.metadata.joint`). A tap on the canvas picks the mesh under the pointer and selects its joint; the selected joint's meshes get Babylon's outline renderer.
- **Forward kinematics.** `tipPosition` computes the fingertip from the three angles and link lengths. A script checked it against Babylon's world matrices for 200 random poses (max error under 1e-6).
- **Replay.** Recordings store relative timestamps; playback advances a clock with `requestAnimationFrame` × speed and interpolates between the two nearest frames (`sampleAt`, binary search), so replay is smooth at any speed.
- **Chart.** Frames are pushed into a ref at 30 Hz (about 300 frames over 10 s). React state is updated only every 100 ms, so the chart re-renders at 10 fps rather than on every frame.

## Build plan

- [x] **Scene**: arm hierarchy, camera, floor, lighting
- [x] **Manual controls**: sliders per joint, clamped to `LIMITS`
- [x] **Live mode**: WebSocket server, `useJointStream`, Live/Manual toggle, status badge
- [x] **Chart**: rolling 10 second buffer in Recharts
- [x] **Tests**: Vitest for `clamp`, `toRad`, `parseFrame`, `pushFrame`, kinematics and interpolation
- [x] **UI features**: record/replay, click to inspect, limit arcs, poses, telemetry, camera presets, event log
- [ ] **Deploy**: web on Vercel, server on Render or Railway, set `NEXT_PUBLIC_WS_URL` to the `wss://` URL
- [ ] **README polish**: demo link, GIF, short "what I learned" section

## Stretch ideas

- Export and import recordings as JSON
- Inverse kinematics: drag a target and let the arm reach it
- Swap the primitives for a free glTF robot model

## Deployment notes

- Vercel serverless functions cannot keep a WebSocket open, so the server runs separately.
- On Render or Railway, start the server with `pnpm server`; the host provides `PORT`.
- In production use `wss://` (secure WebSocket), or browsers on an https page will block the connection.
- `NEXT_PUBLIC_WS_URL` is inlined at build time, so redeploy the web app after changing it.

## What I learned

_Write 3 to 5 short points here after building it: Babylon.js scene graph and transforms, streaming realtime data into React without extra re-renders, and so on. Interviewers like reading this._
