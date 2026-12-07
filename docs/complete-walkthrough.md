# Interlude — Complete Technical & Product Walkthrough

> **Live App:** [https://interludehq.pages.dev/](https://interludehq.pages.dev/)  
> **Relay Endpoint:** `wss://interlude-relay.<your-subdomain>.workers.dev`

This document is a complete, end-to-end guide to **Interlude** — structured so you can walk anyone (an engineer, architect, or teammate) step by step through **what Interlude does, how every layer works under the hood, how it works both with a Cloudflare Worker and with literally zero server (pure P2P), why each design decision was made, and how it runs globally at $0/month**.

---

## Table of Contents

1. [What Interlude Is (The Big Picture)](#1-what-interlude-is-the-big-picture)
2. [High-Level System Architecture](#2-high-level-system-architecture)
3. [Repository Structure & Tech Stack](#3-repository-structure--tech-stack)
4. [Step 1: Room Creation & Zero-Knowledge URL Cryptography](#4-step-1-room-creation--zero-knowledge-url-cryptography)
5. [Step 2: Identity, Presence & Room-Wide Unique Avatars](#5-step-2-identity-presence--room-wide-unique-avatars)
6. [Step 3: Shared State via Yjs CRDT (Why No Database Is Needed)](#6-step-3-shared-state-via-yjs-crdt-why-no-database-is-needed)
7. [Step 4: Wire Protocol & Dual-Transport Sync Engine](#7-step-4-wire-protocol--dual-transport-sync-engine)
8. [Step 5: Multiple Users Across Multiple Rooms on Cloudflare Workers](#8-step-5-multiple-users-across-multiple-rooms-on-cloudflare-workers)
9. [Step 6: Late Joiners, Reconnects & Refresh (F5) Resilience](#9-step-6-late-joiners-reconnects--refresh-f5-resilience)
10. [Step 7: Product Features & Complete User Workflow](#10-step-7-product-features--complete-user-workflow)
11. [Step 8: "No Server" Explained — Cloudflare Worker vs. Pure Zero-Server P2P](#11-step-8-no-server-explained--cloudflare-worker-vs-pure-zero-server-p2p)
12. [Step 9: Security Model & $0/Month Economics](#12-step-9-security-model--0month-economics)
13. [Step 10: Verbal Pitch & Live Q&A Cheat Sheet](#13-step-10-verbal-pitch--live-qa-cheat-sheet)

---

## 1. What Interlude Is (The Big Picture)

**Interlude** is a live collaborative **Agile Retrospective** and **Team Health Radar** web app built around five strict principles:

1. **100% Human (Zero AI)** — No AI summaries, no bots, no auto-generated action items. Every thought, vote, and conversation is genuinely human.
2. **Zero Accounts & Zero Database** — No login, no signup, no Postgres/Redis/MongoDB. Rooms live only in participants' browser memory while the meeting is running, then vanish when everyone leaves.
3. **End-to-End Encrypted (Zero-Knowledge Relay)** — Every keystroke, card, vote, and presence update is encrypted in the browser with **AES-256-GCM** using a secret key embedded in the URL `#fragment`. The server never receives the key and cannot decrypt a single byte.
4. **Conflict-Free Real-Time Collaboration** — Powered by **Yjs (CRDT)** so teammates can type, drag-and-drop group cards, vote, and edit simultaneously with zero merge conflicts and no authoritative server needed to adjudicate state.
5. **$0/Month Global Infrastructure** — Static frontend on **Cloudflare Pages** + a ~100-line stateless WebSocket fan-out relay on **Cloudflare Workers & Hibernatable Durable Objects** (Free Tier), with a built-in **zero-server WebRTC P2P fallback**.

---

## 2. High-Level System Architecture

```text
+-------------------------------------------------------------------------+
|                    BROWSER A (Alice — Facilitator)                      |
|  React 19 UI  <-->  Yjs CRDT (Y.Doc + Awareness)                        |
|                            |                                            |
|                   EncryptedYjsProvider                                  |
|             Web Crypto API (AES-256-GCM, 96-bit IV)                     |
|         Key lives ONLY in URL #fragment (never leaves browser)          |
+----------------------------+--------------------------------------------+
                             |  wss:// :443  (ciphertext binary frames)
                             v
+-------------------------------------------------------------------------+
|                  CLOUDFLARE GLOBAL EDGE ($0 Free Tier)                  |
|                                                                         |
|  [Cloudflare Pages CDN]          [Cloudflare Worker: interlude-relay]   |
|  interludehq.pages.dev           1. /health -> 200 OK                   |
|  Serves static HTML/JS/CSS       2. Check Origin == ALLOWED_ORIGINS     |
|  (Unlimited free bandwidth)      3. Validate roomId & Upgrade header    |
|                                  4. Route via idFromName(roomId)        |
|                                              |                          |
|                                              v                          |
|                              +-------------------------------+          |
|                              | Durable Object: RetroRoom     |          |
|                              | (1 isolated instance / room)  |          |
|                              | - Stateless RAM fan-out only  |          |
|                              | - Max 100 peers, 256 KB/frame |          |
|                              | - Edge ping->pong hibernation |          |
|                              | - Zero disk/DB writes         |          |
|                              +---------------+---------------+          |
+----------------------------------------------|--------------------------+
                                               |  wss:// :443 (same ciphertext)
                                               v
+-------------------------------------------------------------------------+
|                     BROWSER B (Bob — Teammate)                          |
|  Web Crypto API (AES-256-GCM decrypt)  -->  Yjs CRDT  -->  React 19 UI  |
+-------------------------------------------------------------------------+
```

```mermaid
flowchart LR
    subgraph ClientA["Browser A (Host)"]
        UI_A["React 19 UI"] <--> YJS_A["Yjs Y.Doc + Awareness"]
        YJS_A <--> CRYPTO_A["Web Crypto AES-256-GCM"]
        YJS_A -. "400ms debounce" .-> SS_A["sessionStorage backup"]
    end

    subgraph CF["Cloudflare Global Edge ($0/month)"]
        Pages["Cloudflare Pages<br/>interludehq.pages.dev<br/>(Static SPA)"]
        Worker["Cloudflare Worker<br/>interlude-relay<br/>(Origin & Room Gatekeeper)"]
        DO["Durable Object: RetroRoom<br/>(Stateless Fan-Out + Hibernation)"]
        Worker -->|"idFromName(roomId)"| DO
    end

    subgraph ClientB["Browser B (Teammate)"]
        CRYPTO_B["Web Crypto AES-256-GCM"] <--> YJS_B["Yjs Y.Doc + Awareness"]
        YJS_B <--> UI_B["React 19 UI"]
    end

    Pages -. "HTTPS static bundle" .-> UI_A
    Pages -. "HTTPS static bundle" .-> UI_B
    CRYPTO_A <== "WSS :443<br/>Opaque Ciphertext" ==> Worker
    DO <== "WSS :443<br/>Opaque Ciphertext" ==> CRYPTO_B
```

---

## 3. Repository Structure & Tech Stack

Interlude is a clean two-workspace npm monorepo:

```text
interlude/
├── apps/
│   ├── web/                          # Frontend SPA (React 19 + TypeScript + Vite + Tailwind v4)
│   │   └── src/
│   │       ├── App.tsx               # Hash router, room creation, mandatory NamePromptModal
│   │       ├── sync/
│   │       │   ├── crypto.ts         # Room ID, 256-bit key gen, AES-256-GCM encrypt/decrypt
│   │       │   ├── provider.ts       # EncryptedYjsProvider (WSS relay + WebRTC P2P fallback)
│   │       │   └── useRoom.ts        # React hook wiring Y.Doc, Awareness & unique avatars
│   │       ├── model/
│   │       │   ├── types.ts          # TypeScript contracts (RoomSnapshot, RetroCard, etc.)
│   │       │   ├── store.ts          # All CRDT mutations (cards, groups, votes, timer, radar)
│   │       │   ├── templates.ts      # 6 Retro templates + 2 Team Radar templates
│   │       │   ├── icebreakers.ts    # 2,500+ unique human warm-up questions
│   │       │   └── export.ts         # Client-side Markdown, CSV, JSON, and SVG exporters
│   │       └── components/
│   │           ├── Landing.tsx       # Home screen & template picker
│   │           ├── TopBar.tsx        # Connection dot, synced timer, presence, host transfer
│   │           ├── RetroBoard.tsx    # All 6 interactive retrospective stages
│   │           ├── RadarBoard.tsx    # Live Team Health Radar + inline SVG spider chart
│   │           └── ui/UserAvatar.tsx # Deterministic illustrated avatar + collision deduper
│   └── relay/                        # Stateless Edge Relay (~100 lines TypeScript)
│       ├── src/index.ts              # Cloudflare Worker gatekeeper + RetroRoom Durable Object
│       └── wrangler.jsonc            # Cloudflare Workers Free Tier config (SQLite DO class)
└── docs/                             # Architecture, deep-dive & walkthrough documentation
```

| Layer | Technology | Why It Was Chosen |
| --- | --- | --- |
| UI & Styling | React 19, TypeScript, Vite, Tailwind CSS v4 | Fast static SPA (`base: './'`), zero runtime server needed |
| State Sync | `yjs` + `y-protocols` + `lib0` | Battle-tested CRDT for conflict-free offline/concurrent edits + ephemeral presence |
| Encryption | Native browser **Web Crypto API** (`crypto.subtle`) | Hardware-accelerated AES-256-GCM with zero third-party crypto dependencies |
| Production Transport | Cloudflare Workers + Hibernatable Durable Objects | ~99.9% reliable through corporate VPNs/firewalls over `:443`, $0 Free Tier |
| Zero-Server Fallback | `trystero` (WebRTC over Nostr signaling) + `BroadcastChannel` | Works with **no backend at all** when `VITE_RELAY_URL` is omitted |
| Testing | Vitest (`crypto.test.ts`, `provider.test.ts`, `store.test.ts`) | Verifies encryption round-trips, tampering rejection, URL normalization, voting/host rules |

---

## 4. Step 1: Room Creation & Zero-Knowledge URL Cryptography

When Alice creates a room on `https://interludehq.pages.dev/`, **no API call is made to any server**. Everything is generated locally in `apps/web/src/sync/crypto.ts`:

1. **Room ID (`roomId`)**: `crypto.getRandomValues(new Uint8Array(9))` → Base64URL → **12-character random ID** (72 bits of entropy, unguessable).
2. **Encryption Key (`key`)**: `crypto.getRandomValues(new Uint8Array(32))` → Base64URL → **43-character random secret** (256-bit AES key).
3. **Shareable URL**:

```text
https://interludehq.pages.dev/#/room/<12-char-roomId>#<43-char-aes256-key>
|___________________________|  |____________________| |__________________|
      Static CDN host           Public routing ID      SECRET KEY (Fragment)
                                sent to relay /ws/     NEVER leaves browser!
```

### Why the `#` Fragment Matters (RFC 3986 Guarantee)

- Browsers **never** transmit URL fragments (`#...`) in HTTP `GET` requests, WebSocket upgrade URLs, CDN access logs, proxies, or `Referer` headers.
- Cloudflare Pages only sees `GET /`.
- The Cloudflare Worker relay only sees `GET /ws/<roomId>`.
- Only people who receive the full link from Alice (via Slack, Teams, Meet, etc.) possess the 256-bit key needed to decrypt the room.

### Wire Packet Layout

Every binary packet sent across the network is encrypted via `encryptFrame(key, plaintext)`:

```text
+--------------------+---------------------------------------------+--------------------+
| 12-byte Random IV  |         AES-256-GCM Encrypted Payload       | 16-byte GCM Auth   |
| (fresh per frame)  |  (Yjs CRDT delta OR Awareness presence msg) | Tag (integrity)    |
+--------------------+---------------------------------------------+--------------------+
  bytes 0..11                    bytes 12..(N-17)                     last 16 bytes
```

- **Fresh 96-bit IV on every single message** prevents replay/nonce reuse attacks.
- **GCM Authentication Tag** guarantees both confidentiality *and* tamper-evidence: if anyone (even a compromised relay) flips 1 bit or sends data encrypted with a different key, `crypto.subtle.decrypt()` throws and the client silently drops the frame.

### Why `roomId` & `key` Are Unguessable, Safe & Won't Conflict With Others

1. **OS Hardware Entropy & CSPRNG (`crypto.getRandomValues()` vs. `Math.random()`)**:

   Computers are **deterministic machines** — if you run a normal math formula with the same starting number (seed), you always get the exact same output. That's why JavaScript has **two completely different** ways to make random numbers:

   | Property | `Math.random()` (PRNG — Unsafe for Secrets) | `crypto.getRandomValues()` (OS CSPRNG — Safe) |
   | --- | --- | --- |
   | **How it works** | Fast math formula in JS engine (e.g., XorShift128+) | Pulls real physical randomness from your OS kernel |
   | **Speed / Purpose** | Very fast — good for games, animations, shuffling UI | Cryptographically secure — built for keys, tokens, passwords |
   | **Predictable?** | **Yes** — observing a handful of outputs can expose its internal math state so an attacker can predict past/future values | **No** — mathematically impossible to predict future bytes or work backward from past outputs |

   **How OS Hardware Entropy + CSPRNG actually works step by step:**

   ```text
   1. REAL PHYSICAL NOISE ("Hardware Entropy")
      • CPU thermal / quantum silicon noise (Intel/AMD RDRAND/RDSEED, Apple Silicon TRNG)
      • Nanosecond hardware timing jitter (interrupts, SSD I/O, network packets, keystrokes)
             │
             ▼  continuously mixed into
   2. OS KERNEL ENTROPY POOL
      • macOS/iOS: SecRandomCopyBytes   • Linux: getrandom() / /dev/urandom
      • Windows: BCryptGenRandom
             │
             ▼  fed into a cryptographic blender
   3. CSPRNG (Cryptographically Secure Pseudo-Random Number Generator)
      • Runs a hardened cryptographic cipher (like ChaCha20 or AES-CTR-DRBG)
        seeded by the physical entropy pool and continuously re-seeded.
      • Guarantees every bit is indistinguishable from a fair 50/50 coin flip
        and resists both forward prediction and backward reconstruction.
             │
             ▼  exposed to the browser via Web Crypto API
   4. BROWSER: crypto.getRandomValues(new Uint8Array(N))
      • Generates Interlude's roomId (9 bytes = 72 bits) & AES key (32 bytes = 256 bits)
   ```

   **Plain-English analogy:**
   - **Entropy** = rolling real dice made of physical silicon noise (atomic heat & hardware timing jitter that nobody in the universe can replicate).
   - **CSPRNG** = a one-way cryptographic blender that turns that physical noise into an unlimited stream of perfectly uniform, unguessable random bytes. Even if an attacker saw 1,000,000 Room IDs you generated earlier, they have **0% advantage** guessing the next one.

2. **Why `roomId` (72 bits) Cannot Be Guessed & Won't Collide**:
   - `9 bytes = 72 bits` → **$2^{72} \approx 4.7\text{ sextillion}$** (`4,722,366,482,869,645,213,696`) possible Room IDs.
   - **Guessing resistance**: Even if an attacker hammered the relay at **1,000,000 guesses/second** (far beyond rate limits), hitting one active room takes **~75 million years** on average — while a retro lasts ~1 hour.
   - **No collisions (Birthday Paradox)**: Because there is **no database**, old room IDs vanish once meetings end; collisions only matter among rooms **open at the exact same moment**. A 50% collision probability requires **~68.7 billion simultaneous live rooms** ($\sqrt{2^{72}} = 2^{36}$) — more than 8 rooms per human alive on Earth at the same time. Even with **100,000 teams** running meetings simultaneously, the collision chance is roughly **1 in 1 trillion**:
     $$\text{Collision chance} \approx \frac{100{,}000^2}{2 \times 2^{72}} \approx 10^{-12}$$

3. **Why `key` (256 bits) Is Mathematically Unbreakable**:
   - `32 bytes = 256 bits` → **$2^{256} \approx 1.15 \times 10^{77}$** possible AES-256 keys (nearly the $\sim 10^{80}$ atoms in the entire observable universe).
   - Even checking **1 quintillion ($10^{18}$) keys/second** for the entire **13.8-billion-year age of the universe** searches an unimaginably tiny fraction of the keyspace.

4. **Defense in Depth (Even If a 1-in-a-Trillion `roomId` Collision Ever Happened)**:

```text
Team A sends frame encrypted with Key_A ──► Relay forwards ──► Team B tries decrypt(Key_B)
                                                                       │
                                                              GCM Auth Tag FAILS!
                                                              Frame silently dropped.
```

   - Even if two teams somehow generated the exact same `roomId`, they still have independent 256-bit AES-GCM keys. Each team's browser fails GCM tag verification on the other team's frames and drops them silently (`catch { return; }` in `provider.ts`) — **zero data leak and zero board corruption**.

---

## 5. Step 2: Identity, Presence & Room-Wide Unique Avatars

1. **Tab-Scoped Identity (`apps/web/src/sync/useRoom.ts`)**:
   - Each browser tab stores `{ id, name, color, avatarSeed }` in **`sessionStorage`** (not `localStorage`).
   - This lets you open two tabs on the same laptop as two distinct participants cleanly, and closing the tab clears session identity automatically.
2. **Mandatory Entry Modal (`apps/web/src/App.tsx`)**:
   - Anyone joining a room without a name in `sessionStorage` sees `NamePromptModal` where they enter their display name and customize/randomize their illustrated avatar.
3. **Ephemeral Presence via Yjs Awareness**:
   - Online participants broadcast `{ id, name, color, avatarSeed, avatarClaimedAt }` through `provider.awareness`.
   - When a tab closes (`beforeunload`) or the user clicks **Leave**, `removeAwarenessStates` removes their avatar immediately.
4. **Deterministic Avatar Collision Resolution (`UserAvatar.tsx` + `useRoom.ts`)**:
   - If two teammates happen to pick or roll the exact same illustrated avatar, the room compares `avatarClaimedAt` timestamps (and client IDs as tie-breaker). The earlier claimer keeps the avatar and the newer client automatically rolls a collision-free visual signature and syncs it across cards/icebreaker state.

---

## 6. Step 3: Shared State via Yjs CRDT (Why No Database Is Needed)

Instead of sending REST calls like `POST /cards` to a central database, **every browser holds a complete in-memory `Y.Doc`** (`apps/web/src/model/store.ts`):

```text
Y.Doc (in-memory CRDT inside every browser)
├── meta (Y.Map)
│   ├── initialized: boolean
│   ├── title: string
│   ├── mode: 'retro' | 'radar'
│   ├── step: 'icebreaker' | 'comments' | 'group' | 'vote' | 'discuss' | 'close'
│   ├── facilitatorId: string
│   ├── icebreaker: { speakerId, speakerName, speakerColor, speakerAvatarSeed, question, askedIds[] }
│   └── config: { maxVotes, blurOthers, timerEndsAt, timerPausedMs, spotlightId }
├── columns (Y.Array<ColumnDef>)        # Board columns (Start / Stop / Continue, etc.)
├── cards (Y.Map<RetroCard>)            # Card ID -> { columnId, groupId, authorId, content, createdAt }
├── groups (Y.Map<CardGroup>)           # Group ID -> { columnId, title, topic }
├── votes (Y.Map<number>)               # `${voterId}:${targetId}` -> vote count
├── actions (Y.Map<ActionItem>)         # Action ID -> { title, assigneeName, done, createdAt }
├── roti (Y.Map<number>)                # participantId -> 1..5 rating
├── radarAxes (Y.Array<RadarAxis>)      # Team Radar dimensions
└── radarScores (Y.Map<Record>)         # participantId -> { axisId -> 1..5 }
```

**Why Yjs CRDT removes the need for a central server:**
- Every mutation is wrapped in `doc.transact(...)` and emits a tiny binary **delta update** (typically tens of bytes).
- Because CRDT operations are mathematically **commutative, associative, and idempotent**, if Alice and Bob edit different cards or vote at the exact same millisecond — or Bob drops off Wi-Fi for 10 seconds and reconnects — every browser converges to the **exact same state** with zero conflicts and zero server logic.

---

## 7. Step 4: Wire Protocol & Dual-Transport Sync Engine

`EncryptedYjsProvider` (`apps/web/src/sync/provider.ts`) sits between `Y.Doc` and the network. Before encryption, every message starts with a 1-byte `lib0` varuint message type:

| Byte | Constant | Purpose |
| --- | --- | --- |
| `0` | `MSG_SYNC` | Yjs SyncStep1 (state vector), SyncStep2 (missing diff), or live incremental Update |
| `1` | `MSG_AWARENESS` | Online participant roster (names, colors, avatars, join/leave) |
| `2` | `MSG_QUERY_AWARENESS` | Asks peers in the room to rebroadcast their current awareness state |

### Anti-Echo Loop Guard

- When a frame arrives from the network and is decrypted, `provider` passes `this` as the transaction `origin` into `syncProtocol.readSyncMessage(..., this)` and `applyAwarenessUpdate(..., this)`.
- The outbound listeners (`handleDocUpdate`, `handleAwarenessUpdate`) check `if (origin === this) return;` — so remote updates update the local React UI but are **never re-broadcast back** to the network.

### Dual Transport Mode (`resolveWsUrl`)

1. **Production Mode (Cloudflare Relay)** — When `VITE_RELAY_URL` is set (`wss://interlude-relay.<your-subdomain>.workers.dev`), connects via `wss://<relay>/ws/<roomId>` over standard port `443` (works behind strict corporate proxies/VPNs/CGNAT).
2. **Zero-Server P2P Fallback** — When `VITE_RELAY_URL` is unset (pure static hosting with no backend), connects directly browser-to-browser via **WebRTC DataChannels** (`trystero` using public Nostr WSS relays for SDP/ICE handshake) plus browser-native **`BroadcastChannel`** for instant multi-tab sync.

---

## 8. Step 5: Multiple Users Across Multiple Rooms on Cloudflare Workers

`apps/relay/src/index.ts` routes unlimited concurrent rooms cleanly on Cloudflare's global edge:

```mermaid
flowchart TB
    subgraph Clients["Many Users Across Many Rooms"]
        R1A["Team A: Alice<br/>/ws/room_alpha"]
        R1B["Team A: Bob<br/>/ws/room_alpha"]
        R2A["Team B: Carol<br/>/ws/room_beta"]
        R2B["Team B: Dave<br/>/ws/room_beta"]
        Evil["Random Website<br/>Origin: evil.com"]
    end

    Worker["Stateless Cloudflare Worker (interlude-relay)<br/>Runs at nearest edge PoP worldwide<br/>1. Check Origin == https://interludehq.pages.dev<br/>2. Validate roomId regex (6-64 chars)<br/>3. Require Upgrade: websocket"]

    DO1["Durable Object: RetroRoom('room_alpha')<br/>Sockets: [Alice, Bob]<br/>Fan-out isolated to Team A only"]
    DO2["Durable Object: RetroRoom('room_beta')<br/>Sockets: [Carol, Dave]<br/>Fan-out isolated to Team B only"]
    Reject["403 Forbidden<br/>(Never wakes any Durable Object!)"]

    R1A & R1B --> Worker
    R2A & R2B --> Worker
    Evil --> Worker

    Worker -->|"idFromName('room_alpha')"| DO1
    Worker -->|"idFromName('room_beta')"| DO2
    Worker -->|"Origin mismatch"| Reject
```

### Beginner's Guide: Where WebSockets Come From, Workers vs. Durable Objects & Two-Layer Hibernation

If you've never built with WebSockets or Cloudflare Workers before, here is how every piece fits together from first principles:

#### 1. Where Do WebSockets Come From?
- **Normal HTTP** is like **sending letters**: Browser asks → Server replies → connection hangs up immediately.
- **WebSocket (`wss://`)** upgrades that letter into an **open phone call** so both sides can push messages instantly at any millisecond.
- **Browser end**: Built natively into Chrome, Safari, and Firefox via `new WebSocket(wsUrl)` (`apps/web/src/sync/provider.ts`) — **no Socket.io library needed**.
- **Cloudflare end**: Browser sends an HTTPS request with header `Upgrade: websocket`; `RetroRoom` creates a linked pair with `new WebSocketPair()` (`[client, server]` — like two wired walkie-talkies), returns `client` to the browser with `HTTP 101 Switching Protocols`, and keeps `server` attached to the room via `this.ctx.acceptWebSocket(server)`.

#### 2. Cloudflare Worker (Receptionist) vs. Durable Object (Shared Conference Room)
- **Cloudflare Worker (`default export fetch`) = Stateless Global Receptionist / Bouncer**:
  - Runs at whichever of Cloudflare's **300+ global edge offices** is closest to each user.
  - **Why a Worker alone isn't enough**: Workers are stateless and cloned worldwide — Alice hits the London Worker while Bob hits the Dhaka Worker, so neither Worker knows about the other's socket.
  - Therefore our Worker only validates `Origin`, `roomId`, and `Upgrade: websocket`, then forwards the call to the right **Durable Object**.
- **Durable Object (`export class RetroRoom extends DurableObject`) = ONE Globally Unique Conference Room**:
  - `RetroRoom` **is** the Durable Object class.
  - Calling `env.ROOMS.idFromName(roomId)` maps a room name to **one single `RetroRoom` instance in the entire world**. Whether Alice connects from London and Bob from Dhaka, both land inside the **exact same `RetroRoom("abc123")`**, while Carol & Dave in `"xyz999"` get a completely separate `RetroRoom("xyz999")`.

#### 3. How Sockets Live in Memory Without Costing Money (Two-Layer WebSocket Hibernation)

A common question is: *"Does `RetroRoom` hold sockets in RAM — and if it hibernates (sleeps), how does it still remember who is connected?"*

Cloudflare splits this into **two separate layers**:

```text
┌──────────────────────────────────────────────────────────┐
│  LAYER 1: Your JS Durable Object (RetroRoom in V8 RAM)   │
│  • Holds your JS code (constructor, webSocketMessage)    │
│  • EVICTED from V8 RAM when idle (hibernates = 0 CPU/$0) │
│  • Any normal JS field like `this.peers = []` gets WIPED │
└─────────────────────────▲────────────────────────────────┘
                          │  this.ctx.getWebSockets()
                          │  ("Give me live handles to all room sockets")
┌─────────────────────────┴────────────────────────────────┐
│  LAYER 2: Cloudflare's Native Runtime (C++ Edge Layer)   │
│  • Holds the REAL open TCP/WebSocket connections in its  │
│    own lightweight runtime memory (NOT on disk/DB)       │
│  • Stays awake holding Alice & Bob's lines open          │
│  • Auto-replies 'ping' → 'pong' without waking Layer 1   │
│  • Wakes Layer 1 for ~1ms only when real bytes arrive    │
└──────────────────────────────────────────────────────────┘
         ▲                                    ▲
     Alice's WSS                           Bob's WSS
```

1. **On connect**: `RetroRoom` calls `this.ctx.acceptWebSocket(server)`, handing ownership of the open socket **down to Layer 2 (Cloudflare's native C++ runtime)**.
2. **During silence**: Cloudflare **evicts Layer 1 (`RetroRoom` JS instance) from V8 memory** (0 CPU billed!), while **Layer 2 keeps Alice's and Bob's connections alive in runtime memory** (zero database/disk storage).
3. **When Alice adds a card**: Encrypted bytes arrive at Layer 2 → Cloudflare reconstructs a fresh `new RetroRoom(ctx, env)` in `<1ms` → calls `webSocketMessage(aliceWs, bytes)` → `this.ctx.getWebSockets()` returns `[aliceWs, bobWs]` from Layer 2 → the 4-line loop sends the raw encrypted bytes to every peer except `aliceWs` → Layer 1 goes right back to sleep.
4. **When everyone leaves**: 0 sockets remain in Layer 2 and nothing exists anywhere.

> **Why `RetroRoom` has zero instance fields** (no `this.peers = new Set()`): any JS property on `this` disappears when Layer 1 hibernates. Calling `this.ctx.getWebSockets()` delegates connection tracking cleanly to Layer 2 so the room survives unlimited sleep/wake cycles for free.

| Piece | Everyday Analogy | Role in Interlude |
| --- | --- | --- |
| **WebSocket (`wss://`)** | Open 2-way phone call | Keeps a live pipe open between each browser and Cloudflare |
| **Cloudflare Worker** | Global receptionist / bouncer | Runs at nearest edge city, checks `Origin` & `roomId`, routes to the room |
| **Durable Object (`RetroRoom`)** | One shared conference room | Receives encrypted bytes, fans out via `this.ctx.getWebSockets()`, sleeps when idle |

### How Cloudflare Handles Concurrency & Cost Cleanly

1. **4-Layer Edge Gatekeeper (before waking any Durable Object):**
   - `GET /health` → `200 ok` (no DO woken).
   - Non-`/ws/:roomId` path → `404`.
   - `Origin` header checked against Worker secret `ALLOWED_ORIGINS` (`https://interludehq.pages.dev`) → `403 Forbidden` if missing or mismatched. Browsers forbid page JS from spoofing `Origin`, blocking third-party sites from piggybacking on the relay.
   - `ROOM_ID_RE` (`/^[a-zA-Z0-9_-]{6,64}$/`) → `400`; missing `Upgrade: websocket` → `426`.
2. **Global Room Isolation via `idFromName(roomId)`:**
   - Cloudflare hashes `roomId` into a globally unique Durable Object ID. No matter where in the world Alice (London) and Bob (Dhaka) connect from, Cloudflare routes both WebSockets to the **exact same `RetroRoom` instance** for that room.
   - Meanwhile, Team B in `room_beta` gets a completely separate `RetroRoom` instance — zero cross-room crosstalk and effortless horizontal scaling across thousands of rooms.
3. **Stateless Fan-Out Guardrails:**
   - `MAX_PEERS_PER_ROOM = 100` (returns `429 Room is full` above 100 sockets).
   - `MAX_FRAME_BYTES = 256 KB` (silently ignores non-binary or oversized frames).
   - `webSocketMessage` loops over `this.ctx.getWebSockets()` and forwards the raw `ArrayBuffer` ciphertext to every peer except the sender. **Nothing is ever written to SQLite/disk.**
4. **WebSocket Hibernation + Zero-Wake Keepalive (`ping` → `pong`):**
   - Browsers send text `'ping'` every **25 seconds** (`WS_KEEPALIVE_MS = 25_000`) to prevent NAT/corporate firewalls from dropping idle WebSockets.
   - In `RetroRoom`'s constructor:
     ```ts
     this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
     ```
   - Cloudflare's edge intercepts `'ping'` and replies `'pong'` **without waking the Durable Object from hibernation** — so a 60-minute meeting where people are mostly talking instead of typing incurs virtually **zero compute duration**.
   - When the last peer disconnects, Cloudflare automatically evicts the idle Durable Object from memory.

---

## 9. Step 6: Late Joiners, Reconnects & Refresh (F5) Resilience

Because the relay stores **nothing**, a late joiner (or someone who presses `F5` refresh) gets the full board directly from peers via Yjs state-vector reconciliation:

```mermaid
sequenceDiagram
    participant Alice as Alice (Already in Room)
    participant Relay as RetroRoom DO (Blind Relay)
    participant Bob as Bob (Late Joiner / Refreshed)

    Note over Bob: 1. Restores sessionStorage snapshot<br/>(if Bob just refreshed F5)
    Bob->>Relay: WSS Upgrade /ws/{roomId}<br/>(Origin: https://interludehq.pages.dev)
    Relay-->>Bob: 101 Switching Protocols

    Note over Bob: 2. sendInitialSync()
    Bob->>Relay: [AES-GCM] MSG_SYNC SyncStep1 (Bob's state vector)
    Bob->>Relay: [AES-GCM] MSG_SYNC Full Local State (if any offline edits)
    Bob->>Relay: [AES-GCM] MSG_AWARENESS (Bob's profile) + QUERY_AWARENESS

    Relay->>Alice: Forwards opaque ciphertext frames
    Note over Alice: Decrypts with #key, compares<br/>Bob's state vector vs Alice's Y.Doc
    Alice->>Relay: [AES-GCM] MSG_SYNC SyncStep2 (all missing cards/votes/timer)
    Alice->>Relay: [AES-GCM] MSG_AWARENESS (Alice's profile)
    Relay->>Bob: Forwards opaque ciphertext frames

    Note over Bob: Decrypts & merges into Y.Doc.<br/>Bob now has 100% of the live board!
```

- **Refresh Protection (`sessionStorage`)**: Every `Y.Doc` update schedules a **400ms debounced** `Y.encodeStateAsUpdate(doc)` snapshot saved under `sessionStorage['interlude:doc:<roomId>']`. Even if a **solo host** presses `F5`, the board restores instantly before reconnecting. Closing the tab or clicking **Leave** destroys it cleanly.
- **Auto-Reconnect**: If Wi-Fi blips, `EncryptedYjsProvider` reconnects with exponential backoff (`500ms → 1s → 2s → 4s → 5s cap`) and runs `sendInitialSync()` to merge any offline edits automatically.

---

## 10. Step 7: Product Features & Complete User Workflow

Interlude supports **two live session modes** selectable from the Landing screen:

### Mode A: Guided 6-Stage Agile Retrospective (`RetroBoard.tsx`)

6 built-in templates (**Start/Stop/Continue**, **Mad/Sad/Glad**, **4Ls**, **Sailboat**, **KALM**, **Starfish**):

```text
[1. Icebreaker] -> [2. Comments] -> [3. Group] -> [4. Vote] -> [5. Action Plan] -> [6. Close]
```

1. **Icebreaker**: Random warm-up prompt drawn from **2,500+ unique human questions** (`icebreakers.ts`) + random speaker picker tracking `askedIds` so nobody gets picked twice.
2. **Comments**: Add/edit/delete cards in columns. Host can toggle **Blur Others' Cards** (`blurOthers`) during silent brainstorming to avoid anchoring bias.
3. **Group**: Drag-and-drop cards onto each other to form themed `CardGroup` clusters with custom titles and topic tags (supports ungrouping too).
4. **Vote**: Everyone gets a shared vote budget (`maxVotes`, default 5). Enforces a **fairness rule**: you can vote on teammates' cards and multi-author groups, but **cannot vote on your own standalone card or a group containing only your own cards**.
5. **Action Plan (Discuss)**: Topics automatically sort by vote count (highest first). Facilitator can **Spotlight** a topic so everyone focuses on the same item while capturing concrete Action Items with assignees and done checkboxes.
6. **Close**: Team submits **ROTI (Return on Time Invested, 1–5)** scores with live average breakdown + 1-click client-side export to **Markdown (`.md`)**, **CSV (`.csv`)**, or **JSON (`.json`)**.

### Mode B: Team Health Radar (`RadarBoard.tsx`)

2 built-in templates:
- **Agile Team Health**: Speed, Quality, Clarity, Teamwork, Fun, Learning
- **Engineering & Delivery**: Codebase Health, CI/CD & Tooling, Architecture, Observability, On-Call & Stability, Autonomy

Every teammate rates each dimension `1–5` in real time, rendering a live **inline SVG Spider/Radar Chart** comparing team averages vs. individual spread, plus action items and client-side **CSV / JSON / SVG** exports.

### Host-Only Facilitation Controls (`TopBar.tsx`)

Only the current **Facilitator** (`facilitatorId`) can advance steps, toggle privacy blur, start/pause/reset the **synced countdown timer** (stored as an absolute `timerEndsAt` timestamp so all clients stay in lockstep), spotlight a discussion item, or **transfer host control** to any teammate in the Presence popover.

---

## 11. Step 8: "No Server" Explained — Cloudflare Worker vs. Pure Zero-Server P2P

A common question from senior engineers is: *"Wait — how can it work without a server if it uses a Cloudflare Worker?"*

There are **two parts** to the answer:

### A. Why the Cloudflare Worker Isn't a Traditional Backend Server

In a normal web app, the server is the **brain and memory** of the app:

```text
TRADITIONAL APP (Heavy Backend)
Browser  --JSON-->  [ Auth Server + API Server + Business Logic + Postgres/Redis DB ]
                    ^ Owns state, runs rules, stores data, runs 24/7, costs $$$
```

In **Interlude**, **the browsers themselves are the brain and memory** (React + Yjs CRDT + Web Crypto). The Cloudflare Worker (`apps/relay/src/index.ts`, ~100 lines) is just a **stateless, blind switchboard** running at Cloudflare's edge:

```text
INTERLUDE WITH CLOUDFLARE WORKER (Zero Database, Zero App Logic, $0)
Alice's Browser (Brain + RAM + AES Key)
        |
        |  Encrypted binary bytes over WSS :443
        v
[ Cloudflare Edge Worker + Hibernatable Durable Object ]
  • No Linux VM / no server to rent, patch, or keep running 24/7
  • No database, no disk writes, no user accounts
  • Cannot decrypt or understand a single card, vote, or name
  • Just copies raw bytes from Socket A -> Socket B, C, D
  • Sleeps (hibernates at 0 CPU) between messages; vanishes when room empties
        |
        v
Bob's Browser (Brain + RAM + AES Key)
```

> **Analogy:** *"Think of a walkie-talkie repeater tower on a hill. The tower doesn't know who you are, doesn't speak your secret code, and doesn't record your conversation — it just bounces your encrypted radio signal around buildings so your teammate's walkie-talkie can hear you."*

### B. How It Works With Literally ZERO Worker / ZERO Server (Built-In P2P Mode)

Look at `resolveWsUrl()` in `apps/web/src/sync/provider.ts`:

```text
Is VITE_RELAY_URL configured at build time?
  ├── YES (live interludehq.pages.dev) ──► Cloudflare Worker WSS Relay
  └── NO  (pure static files only)     ──► 100% Serverless WebRTC P2P + BroadcastChannel
```

When `VITE_RELAY_URL` is **not set**, Interlude needs **zero servers of yours at all**:

```text
1. SAME BROWSER (2 tabs on one laptop)
   Tab A <======== Browser BroadcastChannel (local memory) ========> Tab B

2. DIFFERENT DEVICES / CITIES (Alice in London, Bob in Dhaka)
   Step A (1-second handshake only):
   Alice ──(encrypted WebRTC offer via public Nostr relays)──► Bob
   Bob   ──(encrypted WebRTC answer via public Nostr relays)─► Alice
   (Both browsers exchange network addresses using free STUN + public Nostr relays via `trystero`)

   Step B (live session — direct browser-to-browser!):
   Alice <======= Direct Encrypted WebRTC DataChannel =======> Bob
   (Yjs CRDT frames flow straight between browsers — no relay in the middle!)
```

### C. Why We Added the 100-Line Cloudflare Worker for Production

Pure P2P is awesome in theory, but hits **3 real-world enterprise networking walls**:

| Problem | Pure Zero-Server P2P (WebRTC) | Cloudflare Worker Relay (Production) |
| --- | --- | --- |
| **Office Wi-Fi / Corporate VPNs** | Often block UDP / symmetric NAT hole-punching → peers fail to connect without a paid TURN server | Uses standard **HTTPS/WSS port 443** → works through **~99.9%** of corporate firewalls |
| **Big teams (20–50 people)** | Full mesh = `N × (N-1) / 2` connections (50 people = **1,225** P2P links) | Star topology = `N` connections (50 people = **50** sockets, max 100/room) |
| **Join speed & reliability** | Depends on third-party public Nostr relays being online | Sub-100ms global Cloudflare edge PoPs, 99.99% uptime |
| **Privacy & Cost** | E2E encrypted, $0 | **Still E2E encrypted (blind relay), zero DB, still $0/month** |

---

## 12. Step 9: Security Model & $0/Month Economics

### Security Summary

| Threat | Result | Why |
| --- | --- | --- |
| Cloudflare / Relay operator reading cards or votes | **Impossible** | AES-256-GCM key stays in `#fragment`; relay sees random bytes only |
| Network eavesdropper (coffee-shop Wi-Fi / ISP) | **Blocked** | Double encryption: TLS 1.3 (`wss://`) + AES-256-GCM app layer |
| Tampered / injected relay packets | **Dropped** | 16-byte GCM authentication tag verification fails on client |
| Data breach of historical team retros | **Impossible** | Zero database; nothing stored on disk; rooms vanish when tabs close |
| Random third-party websites abusing the relay | **Blocked** | `ALLOWED_ORIGINS` secret enforces `https://interludehq.pages.dev` (`403` otherwise) |
| Oversized payload / room flooding | **Capped** | `MAX_FRAME_BYTES = 256 KB`, `MAX_PEERS_PER_ROOM = 100`, regex `roomId` validation |
| Honest caveat | **Link = access** | Anyone shared the full URL (including `#key`) can join; non-browser scripts can forge `Origin` headers (mitigated by Cloudflare DDoS + Free Tier daily cap = $0 bill risk). |

### Why Infrastructure Costs $0/Month

- **Cloudflare Pages Free Tier**: Unlimited static sites & **unlimited bandwidth** (`https://interludehq.pages.dev/`).
- **Cloudflare Workers + Durable Objects Free Tier**: **100,000 Worker requests/day** + **100,000 DO requests/day** with SQLite-backed DO class (`new_sqlite_classes: ["RetroRoom"]`), **zero storage used**, and **hibernation** so idle rooms consume zero active duration.

---

## 13. Step 10: Verbal Pitch & Live Q&A Cheat Sheet

### 60-Second Elevator Pitch

> *"We built **Interlude**, a 100% human, zero-account live agile retrospective and team health radar app that runs globally for **$0/month** with **no database**.*
>
> *When you start a room, your browser generates a random room ID and a 256-bit AES-GCM key and puts the key in the URL `#fragment` — which browsers never send to any server. All board state (cards, drag-and-drop groups, votes, synced timer, icebreaker, ROTI, team radar) lives inside a **Yjs CRDT** in each participant's browser, so everyone edits concurrently with zero merge conflicts.*
>
> *Every update is encrypted client-side with AES-256-GCM and sent over WebSockets to a 100-line **Cloudflare Worker + Hibernatable Durable Object** that simply fans out opaque ciphertext to peers in the same room. It checks `Origin` before waking any room, answers 25-second `ping/pong` keepalives at the edge without waking the object, and stores literally nothing — so when the meeting ends, the room disappears completely and costs $0."*

### 2-Sentence Answer to *"Wait — isn't a Worker still a server?"*

> *"Interlude actually has two transports built in: if you deploy just the static frontend with no relay URL, it runs 100% serverless over browser-to-browser WebRTC P2P. For production we put a tiny 100-line Cloudflare Worker in front as a blind encrypted WebSocket switchboard — it has no database, no app logic, can't read anything, hibernates when idle, and runs on Cloudflare's $0 free tier so teams behind strict office VPNs connect reliably every time."*

### 1-Sentence Answer to *"How are random Room IDs & keys safe from guessing or collisions?"*

> *"We use OS hardware randomness (`crypto.getRandomValues`): `roomId` has 4.7 sextillion combinations (even 100,000 simultaneous teams have a 1-in-a-trillion collision chance), the AES-256 key has nearly as many combinations as atoms in the universe, and even if two rooms ever collided, different AES-GCM keys mean neither team could read or corrupt the other's board."*
