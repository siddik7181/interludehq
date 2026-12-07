# Interlude

**100% human, live synchronous retrospectives & Team Radars.**  
No accounts. No AI. No paywalls. No database. Runs at **$0/month** on Cloudflare's Free Tier and works through strict corporate VPNs and firewalls.

**Live App:** [https://interludehq.pages.dev/](https://interludehq.pages.dev/)

## Features

- **6-Step Guided Retrospective**:
  1. **Icebreaker** — pick a teammate (randomly or by clicking) and ask them one of 2,500+ personal warm-up questions to kick things off.
  2. **Comments** — add cards under customizable columns, optional blur-others privacy toggle while writing.
  3. **Group** — drag-and-drop cards onto each other to merge into themes (`@dnd-kit`), rename themes, or ungroup.
  4. **Vote** — configurable vote limit per participant, live remaining-vote counter, no self-voting on your own comments, auto-ranked by votes.
  5. **Action Plan** — Spotlight mode to discuss top-voted items one by one, plus live Action Items with owners.
  6. **Close** — live ROTI (Return on Time Invested, 1–5) voting with real-time average and distribution, plus one-click exports.
- **Light, Dark & System Theme** — defaults to your OS appearance with instant theme switching.
- **Team Radar (Health Check)** — live 1–5 spider/radar chart across customizable axes (e.g. Squad Health Check or Scrum Team Radar), showing team averages and min/max alignment spread.
- **Built-in Templates** — Mad/Sad/Glad, Start/Stop/Continue, 4Ls, Sailboat, DAKI, Starfish, plus custom columns.
- **Facilitator Controls** — synced countdown timer, step progression, host-only transfer (only the current host can assign host to someone else), participant presence avatars (real display names, no anonymous mode).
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

## License

MIT — see [`LICENSE`](LICENSE).
