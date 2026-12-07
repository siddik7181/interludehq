# Interlude

**100% human, live synchronous retrospectives & Team Radars.**  
No accounts. No AI. No paywalls. No database. Runs at **$0/month** on Cloudflare's Free Tier and works through strict corporate VPNs and firewalls.

**Live App:** [https://interludehq.pages.dev/](https://interludehq.pages.dev/)

## Features

- **6-Step Guided Retrospective**:
  1. **Icebreaker** — optional Team Weather Check-in (`☀️ ⛅ 🌧️ ⛈️`) mood bar, plus pick a teammate (randomly or by clicking) for one of 2,500+ personal warm-up questions.
  2. **Comments** — add cards under customizable columns, quick emoji reactions (`👍 ❤️ 🔥 👏`), optional blur-others privacy toggle while writing, quick search & filter (by keyword, author, or column — blur-safe), and `"I'm Done"` ready checkmarks.
  3. **Group** — drag-and-drop cards onto each other to merge into themes (`@dnd-kit`), quick search & filter across cards and group titles, rename themes, or ungroup.
  4. **Vote** — configurable vote limit per participant, live remaining-vote counter, `"I'm Done"` ready indicator, no self-voting on your own comments, auto-ranked by votes.
  5. **Action Plan** — Spotlight mode to discuss top-voted items one by one, emoji reactions, live Action Items linked directly to Spotlight items with owners, optional target due dates, and 1-click Markdown/Linear or Jira checklist copy.
  6. **Close** — live ROTI (Return on Time Invested, 1–5) voting with real-time average and distribution, 1-click checklist copy, and full exports.
- **Light, Dark & System Theme** — defaults to your OS appearance with instant theme switching.
- **Team Radar (Health Check)** — live 1–5 spider/radar chart across customizable axes (e.g. Squad Health Check or Scrum Team Radar), showing team averages, min/max alignment spread, and clickable per-axis teammate notes explaining ratings.
- **Built-in Templates** — Mad/Sad/Glad, Start/Stop/Continue, 4Ls, Sailboat, DAKI, Starfish, plus custom columns.
- **Live Human Facilitation** — synced countdown timer with muteable Web Audio chime, `"I'm Done"` ready checkmarks, Raise Hand / Speaking Queue (`✋ #1, #2`), step progression, host-only transfer with automatic disconnect recovery (claim host if the current host goes offline for 20s), participant presence avatars (real display names, no anonymous mode), and local **Undo/Redo** (`Cmd/Ctrl+Z`, `Cmd/Ctrl+Shift+Z`) powered by `Y.UndoManager`.
- **Resilient & Fast UX** — device-only **Recent Rooms** list on the landing page (stored solely in local `localStorage` with 1-click remove or clear), clear **Offline Queue Indicator** surfacing Yjs's local persistence and automatic resync when Wi-Fi blips, and route/mode code-splitting (landing loads without room sync, board, drag-and-drop, or export bundles).
- **Exports** — Markdown, CSV, JSON, SVG (radar), and clean Print-to-PDF (`window.print()`).
- **End-to-End Encrypted & Ephemeral** — every Yjs CRDT update is encrypted in the browser with Web Crypto **AES-GCM** using a 256-bit key stored only in the URL `#fragment` (never sent to the relay). State lives in participants' browsers and disappears when everyone leaves.

## Architecture

- **[Complete Technical & Product Walkthrough (`docs/complete-walkthrough.md`)](docs/complete-walkthrough.md)** — presentation-ready step-by-step guide with ASCII & Mermaid diagrams covering architecture, cryptography, Yjs CRDT, Cloudflare Workers vs. pure zero-server WebRTC P2P, security, and $0 economics.
- **[End-to-End Interactive Flow & Deep Dive (`docs/how-it-works.md`)](docs/how-it-works.md)** — full Mermaid architecture & sequence diagrams, encryption wire format, WebRTC P2P sync, host/voting rules, and source map.
- [`docs/architecture.md`](docs/architecture.md) · [`docs/implementation-plan.md`](docs/implementation-plan.md)

- **Zero-server P2P fallback (Static hosting)**: When `VITE_RELAY_URL` is not set, browsers connect directly via encrypted **WebRTC DataChannels** (signaling over public Nostr WSS relays via `trystero`) plus `BroadcastChannel` for instant same-browser multi-tab sync. No backend required.
- **Optional Cloudflare Relay** (for strict corporate VPNs/firewalls that block UDP): Set `VITE_RELAY_URL` to route the same AES-GCM binary frames over WSS `:443` through `apps/relay` (~70 lines, Cloudflare Workers Free Tier).

- `apps/web` — React 19 + TypeScript + Vite + Tailwind CSS v4 + Yjs CRDT + Web Crypto AES-GCM + Trystero WebRTC P2P.
- `apps/relay` — Optional stateless Cloudflare Worker with a Hibernatable WebSocket Durable Object (`RetroRoom`).

## Local Development

Requires Node.js 20+.

```bash
npm install
npm run dev
```

This starts:
- Web app at `http://localhost:5173`
- Local Cloudflare Durable Object relay at `http://127.0.0.1:8787` (proxied automatically via `/ws`)

Open the same `#/room/...` link in two browser tabs to test real-time encrypted sync.

### Scripts

```bash
npm run dev      # Run web + local relay concurrently
npm run build    # Typecheck and build apps/web and apps/relay
npm test         # Run unit tests (crypto, Yjs store, exporters)
```

## Deploy for $0 (Cloudflare Free Tier)

1. **Deploy the relay** (Cloudflare Workers Free Plan — includes SQLite-backed Durable Objects & WebSocket Hibernation):
   ```bash
   cd apps/relay
   npx wrangler login
   npx wrangler deploy
   ```
   Copy your deployed worker URL (e.g. `https://interlude-relay.<your-subdomain>.workers.dev`).
   Optionally restrict WebSocket connections to your frontend origin(s) (comma-separated):
   ```bash
   printf '%s' 'https://your-site.example.com' | npx wrangler secret put ALLOWED_ORIGINS
   ```

2. **Build & deploy the frontend** (Cloudflare Pages, GitHub Pages, Netlify, or any static host):
   ```bash
   VITE_RELAY_URL=wss://interlude-relay.<your-subdomain>.workers.dev npm run build -w apps/web
   npx wrangler pages deploy apps/web/dist --project-name interludehq
   ```

## Capacity, Limits & Scaling (Cloudflare)

### Hard Concurrency & Safety Limits

- **Concurrent rooms:** **Unlimited** on Cloudflare (each room runs in its own isolated `RetroRoom` Durable Object; there is no fixed cap on simultaneous DO instances).
- **Concurrent users per room:** **100 users/room** (enforced by `MAX_PEERS_PER_ROOM = 100` in `apps/relay/src/index.ts`; Cloudflare itself supports up to **32,768 WebSockets** and ~1,000 req/s per Durable Object).
- **Payload & text limits:** Relay rejects frames over `MAX_FRAME_BYTES = 256 KB`; client inputs and Yjs store mutators cap card text (2,000 chars), action items (500 chars), titles (120 chars), descriptions (200 chars), and tags/names (40 chars) so full-board sync frames stay well within 256 KB.
- **Frontend (Cloudflare Pages):** **Unlimited** requests and bandwidth on the Free plan.

### Cloudflare Free Tier ($0/month) Daily Quotas

Quotas reset daily at `00:00 UTC`:

| Resource | Free Tier Quota | How Interlude Uses It |
|---|---|---|
| **Workers requests** | 100,000 / day | Only 1 per user WebSocket connect/reconnect |
| **Durable Object requests** *(first bottleneck)* | 100,000 / day | 1 per connect + **20 incoming WebSocket messages = 1 billable request** (**2,000,000 msgs/day**); auto-answered `ping` → `pong` keepalives and outgoing fan-out broadcasts are **free** |
| **Durable Object duration** | 13,000 GB-s / day | WebSocket Hibernation **does not bill idle time**—only the ~1–5 ms of active JS per message (<10% used even at max daily messages) |

### Real-World Capacity

Including connects, live edits/votes, and Yjs `Awareness` presence heartbeats (1 every 15s per open tab):

- **10-person, 45-min retro:** ~2,200 incoming messages → **~120 billable DO requests** → **~800 retros/day** (~8,000 user-sessions/day).
- **100-person, 45-min retro (app max):** ~1,100 billable DO requests → **~90 max-size retros/day**.
- **Simultaneous load:** **Hundreds of concurrent rooms (thousands of live users)** can run at the same moment until the 100k/day DO request quota is reached (Cloudflare returns Error 1027 until `00:00 UTC`).
- **Idle-tab note:** Browser tabs left open idle still send Yjs presence heartbeats (~12 billable DO requests per user-hour).
- **Upgrading ($5/mo Workers Paid):** Removes daily caps; includes 1M DO requests/month (~8,300 10-person retros/mo) plus **$0.15 per additional million DO requests**.

### Why `new_sqlite_classes` in `apps/relay/wrangler.jsonc`?

Cloudflare Durable Objects come in two storage-backend types:
- `new_classes` (legacy KV-backed) — **Workers Paid plan only ($5/mo)**.
- `new_sqlite_classes` (SQLite-backed) — **Available on the Free plan ($0/mo)** and Cloudflare's default for all new Durable Objects.

`RetroRoom` never calls `this.ctx.storage` — **0 rows and 0 bytes** are ever written to SQLite. Declaring `new_sqlite_classes` is strictly a Cloudflare Free Tier deployment requirement so the WebSocket relay runs at $0/month.

## License

MIT — see [`LICENSE`](LICENSE).
