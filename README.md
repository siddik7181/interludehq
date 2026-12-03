# OpenRetro

**Open-source, 100% human, live synchronous retrospectives & Team Radars.**  
No accounts. No AI. No paywalls. No database. Runs at **$0/month** on Cloudflare's Free Tier and works through strict corporate VPNs and firewalls.

## Features

- **5-Step Guided Retrospective**:
  1. **Comments** — add cards under customizable columns, optional blur-others privacy toggle while writing.
  2. **Group** — drag-and-drop cards onto each other to merge into themes (`@dnd-kit`), rename themes, or ungroup.
  3. **Vote** — configurable vote limit per participant, live remaining-vote counter, auto-ranked by votes.
  4. **Action Plan** — Spotlight mode to discuss top-voted items one by one, plus live Action Items with owners.
  5. **Close** — live ROTI (Return on Time Invested, 1–5) voting with real-time average and distribution, plus one-click exports.
- **Team Radar (Health Check)** — live 1–5 spider/radar chart across customizable axes (e.g. Spotify Squad Health Check or Scrum Team Radar), showing team averages and min/max alignment spread.
- **Built-in Templates** — Mad/Sad/Glad, Start/Stop/Continue, 4Ls, Sailboat, DAKI, Starfish, plus custom columns.
- **Facilitator Controls** — synced countdown timer, step progression, facilitator handoff, participant presence avatars (real display names, no anonymous mode).
- **Exports** — Markdown, CSV, JSON, SVG (radar), and clean Print-to-PDF (`window.print()`).
- **End-to-End Encrypted & Ephemeral** — every Yjs CRDT update is encrypted in the browser with Web Crypto **AES-GCM** using a 256-bit key stored only in the URL `#fragment` (never sent to the relay). State lives in participants' browsers and disappears when everyone leaves.

## Architecture

See [`docs/architecture.md`](docs/architecture.md) and [`docs/implementation-plan.md`](docs/implementation-plan.md).

```text
Browser A ──(AES-GCM binary frames over WSS :443)──▶ Cloudflare Durable Object Relay
Browser B ◀─(AES-GCM binary frames over WSS :443)──▶ (stateless fan-out, ~70 lines)
```

- `apps/web` — React 19 + TypeScript + Vite + Tailwind CSS v4 + Yjs CRDT + Web Crypto AES-GCM.
- `apps/relay` — Stateless Cloudflare Worker with a Hibernatable WebSocket Durable Object (`RetroRoom`).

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
   Copy your deployed worker URL (e.g. `https://openretro-relay.<your-subdomain>.workers.dev`).

2. **Build & deploy the frontend** (Cloudflare Pages, GitHub Pages, Netlify, or any static host):
   ```bash
   VITE_RELAY_URL=wss://openretro-relay.<your-subdomain>.workers.dev npm run build -w apps/web
   npx wrangler pages deploy apps/web/dist --project-name openretro
   ```

## License

MIT — see [`LICENSE`](LICENSE).
