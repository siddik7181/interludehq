# Architecture & Design Decisions

> Looking for the full interactive end-to-end flow with Mermaid diagrams, crypto wire format, and sync walkthroughs? See **[`docs/how-it-works.md`](how-it-works.md)**.

An open-source, clean-room, **100% free** and **100% human-driven** live agile retrospective and team health radar tool.

## Core Principles

- **100% Free Forever**: No paid tiers, no seat caps, no artificial limits, MIT-licensed.
- **100% Human (Zero AI)**: Manual facilitation, manual drag-and-drop grouping, human-written insights and action items. Zero LLM calls or external AI keys.
- **Live & Synchronous Only**: Designed for real-time team sessions—no accounts, no login, no persistent database, no async mode, no third-party integrations, no anonymous mode.
- **Zero-Knowledge Privacy**: Session state is end-to-end encrypted in the browser; the relay never sees plaintext data and stores nothing after a room closes.

## Transport Research: Solving Corporate Firewalls & VPNs

A pure static WebRTC P2P app (`trystero` / `y-webrtc`) can fail on ~10–15% of enterprise networks due to strict firewalls and symmetric NATs.

### Options Evaluated

| Option | Firewall Reliability | Infra & Cost | Verdict |
| --- | --- | --- | --- |
| **1. Stateless WSS Relay on Cloudflare Durable Objects + E2E Encryption** | ~99.9% (`wss://` port 443) | $0/mo (Workers Free tier: 100k req/day, 20:1 WS incoming ratio ≈ 2M msgs/day, free outgoing, Hibernation API) | **Chosen** — simplest, most reliable, zero DB |
| **2. Hybrid WebRTC P2P + WSS Fallback** | ~99.9% | $0/mo | Good future optimization if traffic outgrows free tier; unnecessary complexity for v1 |
| **3. Pure WebRTC + Free TURN (`turns:` port 443)** | High | Free tier quotas (e.g., Metered 50GB/mo) | Slower handshakes, credential rotation/endpoint still needed |
| **4. Public WSS Relays (Nostr / MQTT)** | High | $0/mo | Unreliable for work meetings (third-party rate limits, payload caps, downtime) |

### Current Runtime Architecture

- **Blind WSS Relay on Cloudflare Workers Free Tier (`apps/relay`, Production Default via `VITE_RELAY_URL`)**: Routes AES-256-GCM encrypted binary frames over `wss://` port 443 through a stateless Cloudflare Worker + SQLite-backed Durable Object (`RetroRoom`, `new_sqlite_classes`) using WebSocket Hibernation, edge `ping → pong` auto-response ($0 idle wake), optional `ALLOWED_ORIGINS` enforcement, and 100 peers/room isolation.
- **Zero-Server P2P Fallback**: When `VITE_RELAY_URL` is not set and the app is not on `localhost`, `EncryptedYjsProvider` falls back to direct encrypted **WebRTC DataChannels** (`trystero` signaling over public Nostr WSS relays with `password: keyString`) plus `BroadcastChannel` for instant same-browser multi-tab sync.
- **Room URL**: `/#/room/<roomId>#<base64url-aes256-key>` — the `#<key>` URL fragment is never sent to GitHub Pages or the Cloudflare relay.
- **Refresh Resilience**: 400ms debounced `Y.Doc` binary backup in `sessionStorage` while the tab is open, plus bidirectional state push on reconnect/reload, cleared on Leave or tab close.

## Shared Yjs Document Schema (`Y.Doc`)

Single conflict-free CRDT document synced across all connected browsers:

- `meta` (`Y.Map`)
  - `initialized`: boolean
  - `title`: string
  - `mode`: `"retro" | "radar"`
  - `step`: `"icebreaker" | "comments" | "group" | "vote" | "discuss" | "close"`
  - `facilitatorId`: string (only the current host can transfer host via `setFacilitator`)
  - `icebreaker`: `{ speakerId, speakerName, speakerColor, question, askedIds }`
  - `config`: `{ maxVotes, blurOthers, timerEndsAt, timerPausedMs, spotlightId }`
- `columns` (`Y.Array`) — `{ id, title, prompt, color }`
- `cards` (`Y.Map`) — `{ id, columnId, groupId: string | null, authorId, authorName, content, createdAt }`
- `groups` (`Y.Map`) — `{ id, columnId, title, topic }`
- `votes` (`Y.Map`) — Key: `${voterId}:${targetId}` → `count: number` (self-voting on own cards and self-only groups blocked)
- `actions` (`Y.Map`) — `{ id, title, assigneeName, done, createdAt }`
- `roti` (`Y.Map`) — `participantId` → `1 | 2 | 3 | 4 | 5`
- `radarAxes` (`Y.Array`) — `{ id, label, description }`
- `radarScores` (`Y.Map`) — `participantId` → `Record<axisId, 1 | 2 | 3 | 4 | 5>`

Presence (connected participant names, avatars, and colors) is synced via **Yjs Awareness** over the same encrypted channel.

## Feature Scope

### Live Retrospective (6 Steps)
1. **Icebreaker**: Non-repeating teammate wheel + 2,500+ personal warm-up questions (or any custom question).
2. **Comments**: Multi-column board, built-in templates (Start/Stop/Continue, Mad/Sad/Glad, 4Ls, Sailboat, DAKI, Starfish) + custom columns, optional "blur others' cards" focus toggle, shared host-controlled countdown timer.
3. **Group**: Manual drag-and-drop clustering (`@dnd-kit`) with human-named group titles and `#topic` tags.
4. **Vote**: Configurable dot-votes per participant, no self-voting on own comments or self-only groups, remaining-votes badge, live totals.
5. **Action Plan**: Items sorted by votes descending, facilitator spotlight for active discussion, live action item panel assigned to room participants.
6. **Close & Export**: Live 1–5 ROTI score + distribution bar, full summary, one-click export to **Markdown, CSV, JSON, and Print-to-PDF** (`@media print` CSS).

### Live Team Radar
- Pick preset or custom axes (e.g., Speed, Code Quality, Clarity, Fun, Teamwork).
- Live 1–5 scoring by participants → real-time averaged **inline SVG spider chart** + min/max spread + CSV/JSON/SVG export.
