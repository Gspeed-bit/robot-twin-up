# Robot Twin

A browser-based digital twin of a 4-axis robot arm. The arm is rendered in 3D with Babylon.js and moves live from joint data streamed over WebSockets. In Live mode you watch a simulated work cell: the robot picks blocks off a stand, checks them, drops them into a box and inspects it, while a chart shows every joint angle over the last 10 seconds. In Manual mode you drive the joints yourself.

**Live demo:** [robot.danieljscript.online](https://robot.danieljscript.online) (switch to **Live**; the free stream server can take up to a minute to wake up)

![Robot Twin in live mode](public/screenshot.png)
![Robot Twin in dark mode](public/screenshot-dark.png)

## Features

- Industrial-style 3D robot arm built from Babylon.js primitives: bolted plinth, rotating turret with yoke, joint housings with caps, tapered links, tool flange and two-finger gripper, all in a parent/child joint hierarchy
- Warm, light design: ivory and cream surfaces, a clay (terracotta) accent, serif headings (Source Serif 4) with Inter for UI, soft rounded panels and soft shadows in the scene
- Orbit camera (clamped above the floor), floor grid and lighting
- Manual mode: one slider per joint, clamped to the joint limits, plus a Home button
- Live mode: joint angles streamed at 30 Hz from a Node.js WebSocket server
- **Live work cycle**: the streamed robot runs a pick & place program: it waits for a block, picks it off the stand, carries it to the box and drops it in, with an extra job every other cycle (turning the block in the gripper to check it, or looking over the box). The gripper, the carried block and the filling box are streamed with every frame, a chip over the scene shows the current task and box count, and the box is swapped for an empty one when it holds 12
- Connection status badge with automatic reconnect (exponential back-off, capped at 10 s)
- Switching from Live to Manual keeps the arm where the stream left it
- Live line chart of joint angles (last 10 seconds, sampled at 30 Hz, redrawn at 10 fps)
- Incoming frames are validated and clamped before they reach the scene
- **Record and replay**: capture up to 60 s of motion (live or manual), then play it back with a scrubber, 0.5× / 1× / 2× speed and loop; export a take as JSON or CSV and import it again later (imports are validated and clamped like live frames). Replays also show the gripper and the blocks, so a recorded pick & place (manual or live) plays back with the block being picked up and dropped in the box; JSON files keep them, CSV keeps the joints only
- **Click to inspect**: click a joint in the 3D view (or its name) to outline it in clay, highlight its slider and chart line, and show its angle and range
- **Joint limit arcs**: each joint's allowed range drawn around it, turning clay within 10° of a limit
- **Rotating gripper**: a fourth joint rolls the gripper about the forearm axis (±180°), streamed live like the others; three-joint streams still work (wrist defaults to 0)
- **Pick & place**: the arm uses inverse kinematics to reach a block on a stand, closes the gripper, carries it and drops it into a box (blocks stack up, up to 12)
- **Click to reach**: turn it on in the 3D toolbar and click the floor or stand; the arm solves inverse kinematics for that point and moves there (a green marker if it can, a clay one if it's out of reach)
- **Cartesian jog**: X, Y and Z buttons move the gripper in a straight line by 0.1, 0.25 or 0.5, like the jog keys on a real teach pendant; moves that leave the reach or hit the floor are refused
- **Collision warning**: if the upper arm, forearm or gripper overlaps the floor, the stand or the box, that part is outlined in red, a warning appears in the 3D view and the event log records it
- **Reach envelope**: an "Envelope" toggle draws the arm's workspace: a shaded cross-section that turns with the base, and two rings on the floor marking where the gripper can reach
- **Alarm history**: every limit hit, collision, unreachable target and stream drop is counted; a stacked bar chart shows the last 10 minutes per minute, with totals and the joint or part that raised the most
- **Two-way control**: in Live mode, take control of the streamed robot with a token; the sliders then send commands to the server, which moves the arm like a real servo (max 120°/s per joint). Each slider shows the commanded angle with a marker for the actual one, plus the tracking error. One controller at a time, other viewers see who is driving, and control returns to the program after 20 s idle
- **Multiple robots**: the stream server simulates a fleet of three cells running the same program out of step; a Fleet card in Live mode shows each one's status and lets you pick which to watch, and remote control is per robot
- **Poses**: Home, Ready, Pick, Place, Twist and Wave presets with eased motion, plus your own saved poses (kept in localStorage)
- **Telemetry**: messages per second, mean latency, fingertip x/y/z from forward kinematics, and connection uptime
- **Camera presets**: Iso, Front, Side and Top with smooth transitions, plus auto-rotate
- **Full-screen workspace**: the 3D arm fills the window; controls, insights (telemetry, alarms, log) and the joint graph float over it in panels you show or hide from the top bar or with the C, I and G keys. Focus (F) hides them all and brings them back, and the layout is remembered after a reload
- **Dark mode**: top bar toggle; follows the system setting until you choose, remembers your choice, and the chart and 3D scene switch too (no flash on load)
- **Event log**: connections, mode switches, limit warnings, poses and recordings, with timestamps
- **Accessible**: zero axe-core (WCAG 2.1 AA) violations in light and dark mode; text and buttons meet 4.5:1 contrast, a visible focus ring everywhere, the 3D view is in the Tab order (arrow keys orbit the camera), the mode switch works with arrow keys, the chart has a text alternative, collisions and status changes are announced, and reduced-motion settings are respected
- **End-to-end tests and CI**: Playwright drives a real Chromium through the main journeys (sliders, live stream, pick & place, collisions, recording files, dark mode, an axe accessibility scan); GitHub Actions runs everything on every push
- Unit tests with Vitest for the joint maths, kinematics, inverse kinematics, straight-line jog paths, collision checks, the reach envelope, recording files, alarm bucketing, the work-cell layout and the simulated motion (forward kinematics cross-checked against Babylon's own scene graph)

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
pnpm stream   # WebSocket server on :8080 (not "pnpm server": that is a built-in pnpm command)
pnpm dev      # Next.js on :3000
```

Open http://localhost:3000, move the sliders, then switch to **Live**. To drive the streamed arm, paste the control token that `pnpm stream` prints into **Remote control** (or start it with `CONTROL_TOKEN=yourtoken pnpm stream`).

| Script | What it does |
| --- | --- |
| `pnpm dev` | Next.js dev server |
| `pnpm stream` | WebSocket joint stream (`tsx server/index.ts`) |
| `pnpm test` | Vitest, once |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm lint` | ESLint |
| `pnpm typecheck` | TypeScript, no output files |
| `pnpm e2e` | Playwright browser tests (builds and starts the app and the stream itself) |

The first time you run `pnpm e2e`, download the browser with `pnpm exec playwright install chromium`.
GitHub Actions (`.github/workflows/ci.yml`) runs lint, type check, unit tests, build and the browser tests on every push and pull request.

## Project structure

```
robot-twin/
├─ server/
│  ├─ index.ts               # WebSocket server, broadcasts at 30 Hz
│  └─ motion.ts              # The robot's work-cycle program (swap for real hardware)
├─ src/
│  ├─ app/                   # Next.js App Router: layout, page, global CSS
│  ├─ components/
│  │  ├─ dashboard/          # RobotTwinDashboard (owns state), TopBar
│  │  ├─ scene/              # RobotScene (Babylon wrapper), toolbar, selected-joint badge
│  │  ├─ controls/           # Joints, Pick & place, Poses, Record & replay panels
│  │  ├─ telemetry/          # Telemetry cards, joint chart, event log
│  │  ├─ layout/             # Drawer: floating panel with tabs
│  │  └─ ui/                 # Panel, Button, ThemeToggle
│  ├─ hooks/                 # useJointStream, useRecorder, usePickAndPlace, …
│  └─ lib/
│     ├─ robot/              # joints, kinematics, IK, poses, work cell (+ tests)
│     ├─ scene/              # Babylon builders: environment, arm, limit arcs, work cell, blocks
│     ├─ theme.ts
│     └─ format.ts
└─ docs/ARCHITECTURE.md      # How it works, design decisions, likely questions
```

## How it works

- **Scene graph.** `base → shoulder → elbow → wrist` are `TransformNode`s. Each mesh is parented to its joint and offset so the pivot sits at the joint, so rotating a joint moves everything below it. The base turns on Y; the shoulder and elbow turn on Z.
- **Scene lifetime.** The engine is built once in a `useEffect` and disposed in its cleanup, which keeps React Strict Mode's double mount from leaking a second WebGL context. A `ResizeObserver` keeps the canvas sharp when the layout changes.
- **Pose updates.** A second effect applies new joint angles to the existing nodes; nothing in the scene is rebuilt.
- **Picking.** Every mesh is tagged with the joint it belongs to (`mesh.metadata.joint`). A tap on the canvas picks the mesh under the pointer and selects its joint; the selected joint's meshes get Babylon's outline renderer.
- **Forward kinematics.** `tipPosition` computes the fingertip from the three angles and link lengths. A script checked it against Babylon's world matrices for 200 random poses (max error under 1e-6).
- **Replay.** Recordings store relative timestamps; playback advances a clock with `requestAnimationFrame` × speed and interpolates between the two nearest frames (`sampleAt`, binary search), so replay is smooth at any speed.
- **Work cycle.** The server's program (`server/motion.ts`) is a list of steps (move, close gripper, carry, drop) with waypoints from the same inverse kinematics the browser uses. It is a pure function of time, so three robots can run it out of step and a browser that reconnects sees exactly where the cell is. Each step's length is worked out so no joint goes faster than 90°/s, under the controller's 120°/s limit, so the arm never lags the program. Every frame carries the cell state (task, gripper, block, box count), and the browser turns it into the same block meshes manual pick & place uses.
- **Render on demand.** The 3D view only draws a frame when something changed (new pose, camera moving, fingers or blocks still moving). An idle page draws nothing, which saves battery and keeps the browser tests fast on CI machines without a GPU.
- **Chart.** Frames are pushed into a ref at 30 Hz (about 300 frames over 10 s). React state is updated only every 100 ms, so the chart re-renders at 10 fps rather than on every frame.

## Build plan

- [x] **Scene**: arm hierarchy, camera, floor, lighting
- [x] **Manual controls**: sliders per joint, clamped to `LIMITS`
- [x] **Live mode**: WebSocket server, `useJointStream`, Live/Manual toggle, status badge
- [x] **Chart**: rolling 10 second buffer in Recharts
- [x] **Tests**: Vitest for `clamp`, `toRad`, `parseFrame`, `pushFrame`, kinematics and interpolation
- [x] **UI features**: record/replay, click to inspect, limit arcs, poses, telemetry, camera presets, event log, click to reach, Cartesian jog, collision warning, reach envelope, recording export/import, alarm history, accessibility pass, end-to-end tests + CI, two-way control, multiple robots
- [x] **Deploy setup**: `render.yaml` for the stream server, step-by-step guide in [docs/DEPLOY.md](docs/DEPLOY.md)
- [x] **Deploy**: web app on Vercel, stream server on Render ([live demo](https://robot.danieljscript.online))
- [x] **Live work cycle**: the streamed robot picks, checks and places blocks
- [ ] **README polish**: GIF of Live mode

## Stretch ideas

- Swap the primitives for a free glTF robot model

## Deployment notes

Step-by-step guide: **[docs/DEPLOY.md](docs/DEPLOY.md)** (web app on Vercel, stream server on Render via `render.yaml`).

- Vercel serverless functions cannot keep a WebSocket open, so the server runs separately.
- On Render or Railway, start the server with `pnpm stream`; the host provides `PORT`. `GET /health` answers 200 for the host's health check.
- Set `ALLOWED_ORIGINS` on the server to your web app's URL so other sites can't open sockets to it.
- In production use `wss://` (secure WebSocket), or browsers on an https page will block the connection.
- Set `CONTROL_TOKEN` on the server host to allow remote control. Without it, `pnpm stream` prints a random token at start-up (fine locally, but it changes on every restart). Anyone can watch; only token holders can drive.
- `NEXT_PUBLIC_WS_URL` is inlined at build time, so redeploy the web app after changing it.

## What I learned

- **A scene graph does the kinematics for you.** Parenting each link to the joint above it means rotating one node moves everything below it. Forward kinematics in code then only has to agree with the scene, and a test checks that it does.
- **Realtime data and React need a buffer in between.** Frames arrive 30 times a second, but the chart only needs to redraw 10 times a second. Keeping the raw frames in a ref and updating state on a timer kept the UI smooth.
- **Never trust the network.** Every frame, command and imported file goes through the same validation and clamping, so bad data can't move the arm past its limits. The server also checks origins, message size and rate, and compares the control token in constant time.
- **Write the robot program like a robot program.** Pick & place reads as a list of steps (approach, grip, lift, carry, drop) built on inverse kinematics. Moving the stand or the box is a one-line change, and the browser and the server share the same numbers.
- **Tests at two levels.** Unit tests cover the maths, and Playwright drives a real browser against the real server. That caught bugs the unit tests couldn't see, such as a script name that pnpm silently ignored.
