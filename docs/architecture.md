# Architecture & Design Decisions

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

### Chosen Architecture

```text
Browser A (Yjs + Web Crypto AES-GCM) ──┐
                                       ├── wss://:443 (encrypted binary frames) ──▶ Cloudflare Durable Object
Browser B (Yjs + Web Crypto AES-GCM) ──┘                                            (~60-line stateless fan-out relay)
```

- **Room URL**: `/#/room/<roomId>#<base64url-aes256-key>`
  - The `#<key>` URL fragment is never sent to the server.
  - Every outgoing Yjs update and Awareness frame is encrypted client-side using native Web Crypto `AES-GCM` with a random 12-byte IV.
- **Relay**: A ~60-line Cloudflare Durable Object using the WebSocket Hibernation API. It multiplexes sockets by `roomId`, broadcasts opaque binary frames to peers in the room, and discards everything when the last participant disconnects.
- **Refresh Resilience**: Local session recovery via `IndexedDB`/`localStorage` while the session is active, cleared when leaving.

## Shared Yjs Document Schema (`Y.Doc`)

Single conflict-free CRDT document synced across all connected browsers:

- `meta` (`Y.Map`)
  - `title`: string
  - `mode`: `"retro" | "radar"`
  - `step`: `"setup" | "comments" | "group" | "vote" | "discuss" | "close"`
  - `facilitatorId`: string
  - `config`: `{ maxVotes: number, blurOthers: boolean, timerEndsAt: number | null, timerPausedMs: number | null }`
- `columns` (`Y.Array`)
  - `{ id, title, prompt, color }`
- `cards` (`Y.Map`)
  - `{ id, columnId, groupId: string | null, authorId, authorName, content, createdAt }`
- `groups` (`Y.Map`)
  - `{ id, columnId, title, topic }`
- `votes` (`Y.Map`)
  - Key: `${voterId}:${targetId}` → `count: number`
- `actions` (`Y.Map`)
  - `{ id, title, assigneeName, done, createdAt }`
- `roti` (`Y.Map`)
  - `participantId` → `1 | 2 | 3 | 4 | 5`
- `radar` (`Y.Map`)
  - `axes`: `{ id, label, description }[]`
  - `scores`: `participantId` → `Record<axisId, 1 | 2 | 3 | 4 | 5>`

Presence (connected participant names, avatars, active spotlight/status) is synced via **Yjs Awareness** over the same encrypted channel.

## Feature Scope

### Live Retrospective (5 Steps)
1. **Comments**: Multi-column board, built-in JSON templates (Start/Stop/Continue, Mad/Sad/Glad, 4Ls, Sailboat, KALM, Starfish) + custom columns, optional "blur others' cards" focus toggle, shared countdown timer.
2. **Group**: Manual drag-and-drop clustering (`@dnd-kit`) with human-named group titles and topics.
3. **Vote**: Configurable dot-votes per participant, `+`/`-` voting on cards or groups, remaining-votes badge, live totals.
4. **Action Plan**: Items sorted by votes descending, facilitator spotlight for active discussion, live action item panel assigned to room participants.
5. **Close & Export**: Live 1–5 ROTI score + distribution bar, full summary, one-click export to **Markdown, CSV, JSON, and Print-to-PDF** (`@media print` CSS).

### Live Team Radar
- Pick preset or custom 5–8 axes (e.g., Speed, Code Quality, Clarity, Fun, Teamwork).
- Live 1–5 scoring by participants → real-time averaged **inline SVG spider chart** + min/max spread + CSV/Markdown/SVG export.
