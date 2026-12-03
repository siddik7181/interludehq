# Step-by-Step Implementation Plan

## Repository Layout

```text
/
├── apps/
│   ├── web/       # Vite + React + TypeScript + Tailwind CSS (static SPA)
│   └── relay/     # ~60-line Cloudflare Worker + Durable Object WSS relay
├── docs/
│   ├── architecture.md
│   └── implementation-plan.md
└── LICENSE        # MIT
```

---

## Step 1: Workspace & Local Dev Setup
- Initialize workspace (`pnpm` or `npm`) with:
  - `apps/web`: Vite + React + TypeScript + Tailwind CSS.
  - `apps/relay`: Cloudflare Workers + TypeScript + Wrangler config (SQLite-backed Durable Objects for Free plan compatibility).
- Add MIT `LICENSE`, `.gitignore`, and a root `dev` script running Vite (`:5173`) and `wrangler dev` (`:8787`) together.
- **Verification**: Single `dev` command boots both frontend and local WebSocket relay cleanly.

## Step 2: E2E-Encrypted Yjs Sync Layer (`apps/relay` + `apps/web/src/sync/`)
- **Relay (`apps/relay/src/index.ts`)**:
  - Durable Object using Cloudflare's **WebSocket Hibernation API** (`acceptWebSocket`, `webSocketMessage`, `webSocketClose`).
  - Route `/ws/:roomId` to the Durable Object for `roomId`.
  - On binary message, broadcast to all other open WebSockets in that room. Zero storage, zero Yjs parsing.
- **Client Transport (`apps/web/src/sync/`)**:
  - Generate room URLs in the form `/#/room/<roomId>#<base64url-aes256-key>`.
  - Wrap Yjs updates and Awareness payloads with native Web Crypto `AES-GCM` (random 12-byte IV per message).
  - Implement peer sync handshake (on connect, send state vector → existing peers reply with missing updates) + exponential backoff reconnect.
- **Verification**: Two browser tabs on the same URL sync live; DevTools Network WS frames contain only opaque encrypted binary blobs.

## Step 3: Shared Yjs Document Schema & Built-In Templates (`apps/web/src/model/`)
- Implement typed helpers over the shared `Y.Doc` (`meta`, `columns`, `cards`, `groups`, `votes`, `actions`, `roti`, `radar`).
- Add built-in JSON templates:
  - Retro: *Start / Stop / Continue*, *Mad / Sad / Glad*, *4Ls*, *Sailboat*, *KALM*, *Starfish*, plus custom column builder.
  - Radar: *Agile Team Health*, *Engineering & Delivery*.
- Implement pure export formatters (Markdown, CSV, JSON) and vote-cap / ROTI / radar aggregation helpers.
- **Verification**: Unit tests covering vote-cap enforcement, card grouping, ROTI average, radar aggregation, and Markdown/CSV/JSON exports.

## Step 4: Lobby, Presence & Facilitation Bar
- **Landing page**: Choose **Create Retro** (pick template or customize columns) or **Create Team Radar** → creates room URL with one-click Copy Link.
- **Join prompt**: Enter display name only (saved in `sessionStorage`, no login/accounts).
- **Top Facilitation Bar**:
  - Step stepper (`Comments → Group → Vote → Action Plan → Close`).
  - Connected participant avatars via Yjs Awareness.
  - Shared countdown timer (`start / pause / +1m / reset` synced via `timerEndsAt`).
  - Facilitator handoff control + connection status indicator.
- **Verification**: Multiple tabs show live presence, synced timer countdown, and synchronized step transitions.

## Step 5: The 5 Live Retro Steps
1. **Comments**: Multi-column board, fast `Enter`-to-submit card input, edit/delete own cards, optional "blur others' cards" UI focus toggle.
2. **Group**: Drag-and-drop (`@dnd-kit`) to merge cards into clusters, ungroup, and set group titles/topics.
3. **Vote**: Configurable votes per person, `+`/`-` voting on cards or groups, remaining-votes counter, live totals.
4. **Action Plan**: Cards/groups sorted by votes descending, facilitator spotlight highlighting the active topic for all participants, live action item panel with participant assignee and done toggle.
5. **Close & Export**: Live 1–5 ROTI voting with average & distribution bar, full summary view, and one-click export to **Markdown**, **CSV**, **JSON**, and **Print-to-PDF** (`@media print` stylesheet).
- **Verification**: End-to-end walkthrough across two browser tabs through all 5 steps and all export formats.

## Step 6: Live Team Radar Mode
- Facilitator picks a preset or edits 5–8 custom axes.
- Participants score each axis 1–5 live.
- Render real-time averaged **inline SVG spider chart** (zero heavy chart library) with per-axis min/max spread and CSV/Markdown/SVG export.
- **Verification**: Scores from multiple tabs update the SVG spider chart live and export cleanly.

## Step 7: Open-Source Packaging & $0 Deployment
- Add GitHub Actions workflows:
  - Deploy `apps/web` to Cloudflare Pages or GitHub Pages.
  - Deploy `apps/relay` to Cloudflare Workers Free Tier via `wrangler deploy`.
- Add `README.md` with architecture summary, 1-command self-host instructions (Cloudflare Free Tier or local Node/Docker WS relay), and contribution guidelines.
- **Verification**: Production build (`npm run build`) and relay dry-run (`wrangler deploy --dry-run`) succeed with zero errors.
