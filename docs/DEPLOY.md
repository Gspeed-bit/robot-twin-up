# Deploying Robot Twin

Two pieces, two hosts:

| Piece | Host | Why |
| --- | --- | --- |
| Next.js web app | **Vercel** | Made by the Next.js team, zero config, free tier |
| WebSocket stream server (`server/`) | **Render** | Vercel functions can't hold a socket open; Render web services can |

```
browser ──https──► Vercel (Next.js page)
   │
   └──wss──► Render (pnpm stream: 3 simulated robots, 30 Hz)
```

Do the server first, because the web app needs its URL at build time.

## 1. Stream server on Render

1. Sign in at render.com with GitHub and allow it to see the `Robot-Twin-up` repository.
2. **New → Blueprint**, pick the repository. Render reads `render.yaml` and proposes the
   `robot-twin-stream` service.
3. It asks for `ALLOWED_ORIGINS`. If you don't know your Vercel URL yet, leave it empty for now (any
   origin can connect) and come back after step 2 of the Vercel part.
4. **Apply**. The first build takes a few minutes. When it's live, open
   `https://robot-twin-stream.onrender.com/health` (your name may differ). You should see
   `{"ok":true,"robots":3,...}`.
5. Your stream URL is the same address with `wss://` in front:
   `wss://robot-twin-stream.onrender.com`.
6. The control token: **robot-twin-stream → Environment → CONTROL_TOKEN**. Keep it private; it is
   what lets someone drive the robots.

The free plan sleeps after about 15 minutes without traffic. The first visitor after that sees
"Connecting…" for up to a minute while it wakes up; the app's automatic reconnect handles it.

## 2. Web app on Vercel

1. Sign in at vercel.com with GitHub. **Add New → Project**, import `Robot-Twin-up`.
2. Vercel detects Next.js and pnpm by itself. Before deploying, open **Environment Variables** and add
   `NEXT_PUBLIC_WS_URL` = `wss://robot-twin-stream.onrender.com` (your URL from step 1.5).
3. **Deploy**. You get a URL like `https://robot-twin-up.vercel.app`.
4. Back on Render, set `ALLOWED_ORIGINS` to that URL (no trailing slash). Render restarts the server.
5. Open the Vercel URL, switch to **Live**: the badge should say **Connected** and the Fleet card
   should list three cells.

`NEXT_PUBLIC_WS_URL` is baked into the JavaScript at build time. If you change it, redeploy on Vercel
(Deployments → ⋯ → Redeploy).

## 3. Finish the README

Put the live URL at the top of `README.md`, and ideally a short GIF of pick & place.

## Troubleshooting

| Symptom | Likely cause |
| --- | --- |
| Live mode stays on "Connecting…" for minutes | `NEXT_PUBLIC_WS_URL` missing or wrong (check it uses `wss://`), or the Render service failed: check its Logs |
| Browser console: "Mixed Content" | The URL starts with `ws://`. An https page can only open `wss://` |
| Server log shows nothing when you connect, browser gets 401 | `ALLOWED_ORIGINS` doesn't exactly match the Vercel URL (scheme, no trailing slash) |
| "Control refused: wrong token" | Copy `CONTROL_TOKEN` again from Render's Environment tab |

Railway or Fly.io work too: any host that runs `pnpm install` then `pnpm stream`, sets `PORT`, and
allows WebSockets.
