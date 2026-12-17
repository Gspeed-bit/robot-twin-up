# Robot Twin: how it works

A guide to the codebase, written to help explain and defend the design.

## 1. The big picture

```
┌──────────────────────┐   WebSocket, JSON @ 30 Hz   ┌──────────────────────────────────────┐
│ server/index.ts      │ ──────────────────────────► │ Browser (Next.js app)                │
│ Node + ws            │  {t, base, shoulder,        │                                      │
│ motionAt(now)        │   elbow, wrist}             │ useJointStream ─► joints ─► 3D scene │
└──────────────────────┘                             │                        ├─► sliders   │
                                                     │                        ├─► chart     │
                                                     │                        └─► telemetry │
                                                     └──────────────────────────────────────┘
```

* **Digital twin**: the 3D arm mirrors joint data from a source. Here the source is a simulated
  robot (`server/motion.ts`); in a real deployment you'd swap in readings from hardware and nothing
  else changes.
* **Two processes**: Vercel's serverless functions can't hold a socket open, so the WebSocket server
  runs separately (Render, Railway or any VM). The browser finds it through `NEXT_PUBLIC_WS_URL`.

## 2. Folder structure

```
src/
├─ app/                      Next.js App Router
│  ├─ layout.tsx             fonts, global CSS, no-flash theme script
│  ├─ page.tsx               Server Component: metadata + <RobotTwinDashboard/>
│  └─ globals.css            Tailwind + light/dark colour tokens
├─ components/               React UI, grouped by feature
│  ├─ dashboard/             the page shell: state owner + top bar
│  ├─ scene/                 3D view wrapper and its overlays
│  ├─ controls/              joints, pick & place, poses, recorder
│  ├─ telemetry/             cards, chart, event log
│  ├─ layout/                Drawer: a floating panel with WAI-ARIA tabs
│  └─ ui/                    Panel, Button, ThemeToggle (shared building blocks)
├─ hooks/                    one hook per behaviour (stream, recorder, animator, …)
└─ lib/                      pure TypeScript, no React
   ├─ robot/                 joint model, kinematics, IK, poses, work cell (+ tests)
   ├─ scene/                 Babylon builders: environment, arm, arcs, work cell, blocks
   ├─ theme.ts               theme type, colours for chart/scene, init script
   └─ format.ts
server/                      WebSocket server + work-cycle program (+ tests)
```

**Why this split?**
* `app/` holds only routing concerns, as Next.js intends. `page.tsx` stays a Server Component; the
  interactive part opts into the client with `"use client"` one level down.
* `lib/` has no React, so the maths is easy to unit-test and the 3D builders are reusable.
* `hooks/` hold behaviour, `components/` hold presentation. Components mostly receive props
  and call callbacks.

## 3. State and data flow

`RobotTwinDashboard` owns the state. The arm's pose comes from **one source at a time**:

1. **Replay**, when a recording is playing or being scrubbed
2. **Live**, frames from the WebSocket in Live mode
3. **Manual**, which sliders, presets and pick & place all write to

```ts
const source = streamed ?? manual;
const joints = rec.pose ?? source;   // the single pose everything renders
```

There's one source of truth, so the 3D view, sliders, chart and telemetry can never disagree.

## 3b. Layout: a full-screen scene with floating panels

The 3D view is the product, so it fills the window (`absolute inset-0`) and everything else floats
over it: the top bar, a Controls panel on the left (Joints, Move, Tasks, Record tabs), an Insights
panel on the right (Telemetry, Alarms, Log) and the joint graph along the bottom. The space between
the two side panels is the "middle column": the camera buttons, the collision warning and the
selected-joint chip are centred in it, so they never sit on top of a panel. Its left and right edges
move when a panel is hidden.

* `hooks/usePanelLayout.ts` owns which panels are open and which tab each shows, saves it in
  localStorage, and handles the keys C, I, G and F (ignored while typing in a field). Focus remembers
  what it hid, so pressing F again brings back exactly that.
* `components/layout/Drawer.tsx` is the floating panel. Its tabs follow the WAI-ARIA tabs pattern
  (one Tab stop, arrow keys move between tabs). Only the active tab is mounted, so a hidden chart
  costs nothing.
* Panels inside a drawer render "flat" (a section with a divider instead of a card). They read this
  from a small React context, `PanelStyle`, so the same components work in both layouts.
* The camera's `targetScreenOffset` nudges the arm up the screen, because the graph covers the
  bottom of the view.
* Below the `lg` breakpoint the same pieces stack in one scrolling column (CSS `order`), so phones
  get a normal page.

## 4. React + Babylon.js

* The Babylon scene is **built once** in a mount effect and **disposed** on unmount. Disposal matters
  under React Strict Mode, which mounts twice in development; otherwise a WebGL context would leak.
* `next/dynamic` with `ssr: false` loads the scene in the browser only, because Babylon needs
  `window` and WebGL.
* Props are pushed in by small effects (`applyPose` sets four rotations). Meshes are never rebuilt.
* Per-frame work (camera moves, gripper fingers, falling blocks) runs in Babylon's render loop and
  reads the latest props from a ref, so React isn't re-rendering at 60 fps.

**Scene graph.** Each joint is a `TransformNode` at its pivot; meshes are children offset from it.
Rotating a joint moves everything after it:

```
plinth ─ base (Y) ─ shoulder (Z) ─ elbow (Z) ─ wristMount ─ wrist (Y, roll)
```

## 5. The maths

| Function | Answers | Where |
| --- | --- | --- |
| `tipPosition` | Where's the gripper for these angles? (forward kinematics) | `lib/robot/kinematics.ts` |
| `solveReach` | What angles reach this point? (inverse kinematics) | `lib/robot/ik.ts` |
| `cartesianPath` | Which poses move the gripper in a straight line? (IK at each small step) | `lib/robot/jog.ts` |
| `findCollisions` | Is any part of the arm inside the floor, stand or box? | `lib/robot/collision.ts` |
| `reachProfile` | How far can the gripper reach at each height? (the workspace shape) | `lib/robot/envelope.ts` |
| `sampleAt` | What was the pose at time t in a recording? (binary search + lerp) | `lib/robot/kinematics.ts` |
| `easeInOut` | How do we make moves start and stop gently? | `lib/robot/kinematics.ts` |

**IK in one paragraph.** Turn the base to face the target (`atan2`). The shoulder and elbow then form
a two-link arm in a vertical plane. The law of cosines gives the elbow bend from the distance to the
target. The shoulder aims the first link so the second one lands on the target. We take the
"elbow-up" solution so the gripper reaches down onto the block.

**How do we know it's right?** Forward kinematics was checked against Babylon's own world matrices
(200 random poses, error < 1e-6). The IK tests feed the answer back into forward kinematics and check
it lands on the target.

**Cartesian jog in one paragraph.** Moving one joint traces an arc. To move the gripper in a straight
line, every joint has to change together. `cartesianPath` cuts the line into 12 small steps and solves
IK at each one. The animator then plays those poses at a constant speed (linear easing, not ease-in-out,
or the arm would stutter at every step). If any step has no solution, the whole move is refused, so the
arm never stops halfway. Directly above the base any base angle works, so the base keeps its old angle
instead of spinning.

**Click to reach** is the same IK, aimed a little above the clicked point (`REACH_HOVER`) so the gripper
hovers instead of hitting the surface. The floor and the stand carry `metadata.surface`, so the click
handler knows a surface was hit and not the arm.

**Collision warning in one paragraph.** Each link is modelled as a few spheres along its centre line,
and each obstacle as a simple shape: the floor is a plane, the stand an upright cylinder, the box an
axis-aligned box. A part collides when a sphere's centre is closer to a shape than its radius. That is
a handful of `hypot` calls, cheap enough for every frame. The gripper uses tiny spheres because it is
meant to get close to things (it grasps a block sitting on the stand). It only warns and never blocks:
in Live mode the pose is the real robot's, so the twin's job is to show the danger. Tests check that
no preset, no pick-and-place waypoint and ten minutes of the simulated stream ever trigger it.

**Reach envelope in one paragraph.** The base turns all the way round, so the workspace is one 2D shape
(reach vs height) swept around the base axis. `reachProfile` finds that shape with the same IK solver
the arm uses: for every height, scan outward for the nearest and farthest reachable distance, then
sharpen each edge by bisection. Using IK (not a formula) means the picture can never disagree with
click to reach or jog. It takes ~10 ms, once. The scene draws it as a ribbon parented to the base node,
so it turns with the arm for free, plus two rings on the floor for where click to reach works.

## 6. Realtime and performance

**Multiple robots.** `server/fleet.ts` holds one `RobotController` per robot, each running the program
with a different `phase` so they move out of step. A browser watches one robot at a time: it sends
`subscribe` on connect and whenever you pick another, and only that robot's 30 Hz frames are sent to
it (each frame is serialised once per robot, not once per client). Everyone also gets a small `fleet`
summary twice a second for the overview, which costs far less than streaming every robot at 30 Hz.
Control is per robot, and switching robots releases the one you held. Robot ids from the network are
looked up in a fixed map, so an unknown id is simply ignored. Frames carry `robot`, so the client can
drop the one or two stale frames of the previous robot that arrive just after a switch.

**Two-way control.** The server owns a `RobotController` (`server/controller.ts`), a plain class with no
sockets, so it is unit-tested directly. Every tick it moves the arm toward a target at a capped
speed: the built-in program's pose, or the pose a remote browser commanded. Only one browser can
hold control (`take` with the token), only the owner's `command`s count, and control goes back to
the program on `release`, disconnect, or 20 s without a command. Frames carry `controller` and, while
someone drives, `cmd`, so every viewer sees who is driving and the commanded pose. In the browser,
`useJointStream` exposes `take`, `command` and `release`; slider drags are throttled to ~30 commands
per second with the last value always sent.

* **Validation**: `parseFrame` rejects malformed messages and clamps angles, so bad data can't
  break the arm.
* **Reconnect**: exponential back-off (1 s, 2 s, 4 s, up to 10 s). A server restart heals itself
  without flooding the server.
* **Fewer re-renders**: the chart samples at 30 Hz into a ref but re-renders at 10 Hz. Recharts
  animation is off.
* **Latency**: the server stamps each frame. The client averages `receive time − t` each second.
  This assumes both clocks agree, which holds locally and is roughly true in production.

**Recording files.** `lib/robot/recordingFile.ts` writes JSON (with a `format` and `version` header, so
a later version can recognise and migrate old files) or CSV (opens in Excel or pandas). Angles are
rounded to 0.01°, which keeps files about three times smaller. An imported file is untrusted input:
every row goes through `parseFrame`, the same validation as the live stream, so bad values are
clamped or rejected with a clear reason. Times are shifted to start at 0. The download is a `Blob` plus
a temporary `<a download>` link (`lib/download.ts`), so no server is involved.

**Alarm history.** Every place that logs a warning also calls `raise(kind, source)` (`hooks/useAlarms.ts`).
The alarms are a plain timestamped list. `bucketAlarms` in `lib/robot/alarms.ts` counts them per kind in
one-minute buckets for a stacked Recharts bar chart, and `topSource` names the noisiest joint or part.
Keeping raw events and computing the chart from them means a new view (per hour, per joint) is a
new pure function, not a new data store. Reading the clock during render isn't allowed in React 19,
so the chart's "now" lives in state and a 5 s timer moves it forward.

## 6b. Rendering on demand

Babylon's render loop runs on every animation frame, but `RobotScene` only calls `scene.render()`
when it has to: while the camera glides or has inertia, while auto-rotate is on, while the fingers
or a falling block are still moving, and for two frames after anything else changes (new props,
pointer, wheel or keys). An idle page draws nothing, and Live mode draws once per streamed pose.
Without a GPU (CI runners render WebGL in software) this was the difference between flaky and
passing end-to-end tests.

## 7. Pick & place

`usePickAndPlace` is written as `async`/`await` over `usePoseAnimator`, so it reads like a robot program:

```
approach above stand → descend → close gripper → attach → lift → over the box → open → back to Ready
```

* Every waypoint comes from IK, using the positions in `lib/robot/workcell.ts`. Moving the box or
  stand needs no other change.
* "Attach" re-parents the block mesh to the gripper with `setParent`, which keeps its world position,
  so there's no jump.
* On release, a tiny gravity step drops it into its slot. A physics engine would be overkill here.
* Interrupting (touching a slider) resolves the running move with `false`. The sequence then stops
  and puts the block back.

### 7b. The Live work cycle (server side)

The stream server runs the same job on its own: `server/motion.ts` builds one cycle as a list of
steps, each a target pose, a duration, the gripper position and where the block is:

```
wait for a block → move above the stand → descend → close → lift → [check the block] →
carry over the box → open (block drops) → [inspect the box] → back to Ready
```

The bracketed jobs alternate, so two cycles make the repeating pattern.

* **A pure function of time.** `motionAt(ms, phase)` finds the step for that moment and eases between
  waypoints (smootherstep). There's no state to save, so each robot of the fleet runs it with a
  different `phase`, and a browser that reconnects mid-cycle sees exactly where the cell is.
* **Speeds the controller can follow.** Each step's length comes from its largest joint change, so no
  joint goes faster than 90°/s. The controller caps joints at 120°/s, so the actual arm tracks the
  program closely, and the gripper closes when the block is really between the fingers. A test checks
  the grasp point is within 2 cm of the block at that moment.
* **Cell state in every frame.** Frames carry `cell: {task, grip, held, onStand, cycle, boxed}`. The
  browser validates it (`parseCell`) and turns it into blocks (`cellBlocks`). Block ids come from the
  cycle number, so the same mesh is re-parented to the gripper and then falls into the box, exactly
  like manual pick & place. The box holds 12; at the 13th block it's swapped for an empty one.
* **When a browser takes control** the cell pauses from its point of view: the gripper opens and a
  carried block goes back on the stand.

### 7c. Recording the blocks too

A recording has two tracks. The joints are sampled 30 times a second and interpolated on replay.
The work cell (gripper and every block, a `CellSnapshot`) is stored only when it changes, and replay
shows the last snapshot at or before the current time (`snapshotAt`, a binary search). A pick & place
of a minute adds a few dozen snapshots, not thousands. JSON files are version 2 with a `cells` array;
version 1 files still load, and a malformed `cells` track is dropped while the arm motion still loads.
Scrubbing backwards can make a block "held" while it's far from the gripper. The block simulator
then snaps it to the grasp offset it learnt from the last real pick.

## 8. Theming

Colours are CSS variables, switched by `data-theme` on `<html>`. Tailwind colour classes point at the
variables, so one class works in both themes. The chart and the 3D scene can't read CSS variables, so
they take colours from `THEME_COLORS`. A tiny inline script sets the theme before first paint, so
there's no flash.

## 8b. Accessibility

Audited with axe-core against WCAG 2.1 AA in both themes: **0 violations**. What changed and why:

* **Contrast**: white on the brand clay is only 3.1:1, so primary buttons use a darker clay (#ad4e2b,
  5.4:1). The quiet grey text and the clay/sky text colours were darkened (light) or lightened (dark)
  until they pass 4.5:1 on every surface they sit on.
* **Focus**: one `:focus-visible` ring for every control, so keyboard users always see where they are
  and mouse users don't get rings on click.
* **3D view**: Babylon puts the canvas at `tabIndex=1`, which jumps it ahead of the whole page. We set
  it to 0 and give it an `aria-label`. Once focused, Babylon's arrow-key camera control works.
* **Mode switch**: a real radio group: one Tab stop, arrow keys move between Manual and Live.
* **Charts**: SVG charts mean nothing to a screen reader, so the joint chart has a text alternative and
  the alarm chart is hidden (its totals list carries the same numbers).
* **Announcements**: the event log is `aria-live="polite"`, the connection badge is `role="status"`, the
  collision warning is `role="alert"`.
* **Reduced motion**: CSS animations stop, and camera presets jump instead of gliding.

## 9. Testing

`pnpm test` runs Vitest:

* joint helpers (`clamp`, `toRad`, `parseFrame`, `pushFrame`)
* forward kinematics, interpolation and limit checks
* IK round-trips
* the work-cell layout: everything is reachable and blocks fit in the box
* the work-cycle program: inside the joint limits, never faster than the controller allows, the
  gripper closes on the block, one block per cycle, alternating extra jobs, the box swap
* straight-line jog paths, collision checks, the reach envelope, recording files and alarm bucketing

`pnpm e2e` runs Playwright: a real Chromium against the production build and the real WebSocket
server (the config starts both). The tests cover what a user does: move a slider and see the tip
change, connect Live mode, run pick & place, force a collision, export a recording and import it
back, keep dark mode across a reload, and an axe-core accessibility scan in both themes.

* **Why both?** Unit tests prove the maths is right, fast (under a second). Browser tests prove the
  pieces are wired together: a unit test can't notice that a button lost its click handler.
* **No GPU in CI**: Chromium renders WebGL in software (SwiftShader), so Babylon.js runs headless.
* **Debugging**: a failing test keeps a trace (DOM snapshots, network, console, step by step), and CI
  uploads the HTML report as an artifact.
* **Deploy** (see `docs/DEPLOY.md`): the web app on Vercel and the stream server on Render
  (`render.yaml`). The server is also a tiny HTTP server: `GET /health` for the host's health check,
  WebSocket upgrades on the same port. `ALLOWED_ORIGINS` limits which sites can open a socket, a
  30 s ping drops dead connections (and keeps proxies from closing quiet ones), and `ws`/`tsx` are
  normal dependencies because the server needs them at runtime.
* **CI** (`.github/workflows/ci.yml`): one job runs lint, type check, unit tests and the build; a second
  runs the browser tests. A newer push cancels the older run.
* Found while wiring this up: `pnpm server` is a built-in pnpm command that silently does nothing,
  so the stream script is called `stream`.

## 10. Likely questions

* **Why Babylon.js and not Three.js?** Babylon is a full engine with picking, outlines, shadows and
  a camera controller built in, and it's tree-shakeable with ES module imports.
* **How is control secured?** Watching is open, driving needs `CONTROL_TOKEN`. The token is compared
  with `timingSafeEqual` on SHA-256 hashes (no timing leak, equal-length buffers), sent once per
  session (not with every command), kept in `sessionStorage`, and only travels over `wss://` in
  production. Messages are capped at 4 KB and 60 per second, and commands are clamped to the joint
  limits on the server, because the server must never trust the browser. A real cell would add
  user accounts, an e-stop and safety-rated interlocks; the token is the honest minimum for a demo.
* **Why does the arm lag my slider?** On purpose. `RobotController.step` moves each joint at most
  120°/s toward its target, like a servo with a speed limit. That gap is what "commanded vs actual"
  shows, and it's the number engineers watch on real robots (tracking error).
* **What happens if the server sends garbage?** `parseFrame` returns `null` and the frame is
  ignored. Angles outside the limits are clamped.
* **How would you connect a real robot?** Replace `motionAt` in `server/motion.ts` with readings from
  the robot (serial, ROS, OPC UA). The protocol and the client stay the same.
