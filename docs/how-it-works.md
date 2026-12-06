# OpenRetro — End-to-End Architecture & Interactive Flow Guide

> **Live App:** [https://siddik7181.github.io/retro/](https://siddik7181.github.io/retro/)  
> **Live Relay (Blind E2EE WSS):** Cloudflare Workers + Durable Objects (`apps/relay`, $0 Free Tier)  
> **Design Philosophy:** 100% open source · 100% human (zero AI) · zero accounts · zero database · end-to-end encrypted · $0 hosting.

This document walks through **everything** that happens inside OpenRetro — from opening the URL and generating an encrypted room link, through the **Cloudflare Workers + Durable Objects** blind WebSocket relay (and $0 Free Tier scaling/hibernation), security guarantees, host/voting rules, to session export and teardown.

*Tip: On GitHub, every Mermaid diagram supports interactive zoom/pan, and every **Deep Dive** section can be clicked to expand.*

---

## Table of Contents

1. [High-Level End-to-End Flow](#1-high-level-end-to-end-flow)
2. [First Visit, Tab-Scoped Identity & Unique Avatars](#2-first-visit-tab-scoped-identity--unique-avatars)
3. [Creating a Room & Zero-Knowledge Encrypted Invite Links](#3-creating-a-room--zero-knowledge-encrypted-invite-links)
4. [Creator vs. Joiner Boot Sequence & `Y.Doc` Schema](#4-creator-vs-joiner-boot-sequence--ydoc-schema)
5. [Real-Time Sync: Cloudflare Workers + Durable Objects (and Zero-Server P2P Fallback)](#5-real-time-sync-cloudflare-workers--durable-objects-and-zero-server-p2p-fallback)
6. [Multi-Team / Multi-Room Isolation, Hibernation & $0 Free-Tier Economics](#6-multi-team--multi-room-isolation-hibernation--0-free-tier-economics)
7. [Wire Frame Format & Double Encryption (AES-256-GCM + TLS 1.3)](#7-wire-frame-format--double-encryption-aes-256-gcm--tls-13)
8. [Peer Join Sync, Reconnect Reconciliation & Anti-Loop Guard](#8-peer-join-sync-reconnect-reconciliation--anti-loop-guard)
9. [Security & Threat Model (Public Relay URL & `ALLOWED_ORIGINS`)](#9-security--threat-model-public-relay-url--allowed_origins)
10. [6-Step Retrospective & Team Radar Interactive State Flow](#10-6-step-retrospective--team-radar-interactive-state-flow)
11. [Host Authority, No Self-Voting & Synced Timer](#11-host-authority-no-self-voting--synced-timer)
12. [Refresh Resilience, Deployment Pipeline & Ephemeral Lifecycle](#12-refresh-resilience-deployment-pipeline--ephemeral-lifecycle)
13. [Source Code Map](#13-source-code-map)

---

## 1. High-Level End-to-End Flow

```mermaid
flowchart TB
    Start(["User opens OpenRetro URL"]) --> HasName{"Display name in<br/>sessionStorage?"}
    HasName -- "No" --> NameModal["Non-dismissible NamePromptModal<br/>(pick name + unique illustrated avatar)"]
    NameModal --> RouteCheck
    HasName -- "Yes" --> RouteCheck{"URL has valid<br/>#/room/&lt;id&gt;#&lt;key&gt;?"}

    RouteCheck -- "No (Landing)" --> Landing["Landing Page<br/>Pick Retro template or Team Radar"]
    Landing --> CreateRoom["Generate roomId (9B) + AES-256 key (32B)<br/>Store template in pendingInit<br/>Navigate to #/room/&lt;id&gt;#&lt;key&gt;"]
    CreateRoom --> RoomMount

    RouteCheck -- "Yes (Shared Link)" --> RoomMount["RoomView mounts<br/>Creates in-memory Y.Doc + EncryptedYjsProvider"]

    RoomMount --> Restore["Restore local snapshot from sessionStorage (if refreshed)"]
    Restore --> InitCheck{"pendingInit<br/>present? (Creator)"}
    InitCheck -- "Yes" --> InitDoc["initRetroDoc() / initRadarDoc()<br/>Sets facilitatorId = user.id<br/>initialized = true"]
    InitCheck -- "No (Joiner)" --> WaitSync["Show 'Syncing encrypted session…'<br/>until peer delivers SyncStep2"]

    InitDoc --> Connect
    WaitSync --> Connect["EncryptedYjsProvider.connect()"]

    Connect --> Transport{"VITE_RELAY_URL set<br/>or localhost?"}
    Transport -- "Yes (Live Production & Dev)" --> WS["Blind WebSocket Relay over :443<br/>Cloudflare Worker → RetroRoom Durable Object<br/>(Origin allowlist + Hibernation keepalive)"]
    Transport -- "No (Fallback Static Mode)" --> P2P["Zero-Server Dual Mode<br/>• BroadcastChannel (same browser)<br/>• Trystero WebRTC Mesh (Nostr signaling)"]

    WS --> Live["Live Collaborative Session<br/>6-Step Retro OR Team Radar<br/>All frames AES-256-GCM encrypted"]
    P2P --> Live

    Live --> Export["Export locally: Markdown / CSV / JSON / SVG / PDF"]
    Export --> Leave["Leave / Close Tab<br/>Clears sessionStorage + Awareness<br/>Zero server persistence"]
```

---

## 2. First Visit, Tab-Scoped Identity & Unique Avatars

OpenRetro deliberately has **no sign-up, no accounts, no cookies, and no anonymous mode**. Identity is scoped to the current browser tab via `sessionStorage`:

| Storage Key | Generated In | Value | Lifetime |
| --- | --- | --- | --- |
| `openretro:uid` | [`useRoom.ts`](../apps/web/src/sync/useRoom.ts) | Random ID (`u_<8 chars>`) | Current tab session |
| `openretro:ucolor` | [`useRoom.ts`](../apps/web/src/sync/useRoom.ts) | Random hex from 8-color accent palette | Current tab session |
| `openretro:uavatar` | [`useRoom.ts`](../apps/web/src/sync/useRoom.ts) | Unique illustrated avatar seed (`UserAvatar.tsx`) | Current tab session |
| `openretro:uname` | [`App.tsx`](../apps/web/src/App.tsx) | User-entered display name (1–40 chars) | Current tab session |
| `openretro:doc:<roomId>` | [`provider.ts`](../apps/web/src/sync/provider.ts) | Base64url-encoded `Y.Doc` binary backup | Cleared on Leave or tab close |

- Opening either the home screen (`Welcome to OpenRetro`) or a teammate’s invite link (`Join live session`) opens `NamePromptModal` immediately with a live illustrated avatar preview + shuffle button (excluding avatars already taken in that room).
- **Room-wide unique avatars**: Each peer publishes `avatar` + `avatarClaimedAt` in Yjs Awareness. If two teammates ever collide simultaneously, `resolveLocalAvatarCollision()` deterministically keeps the earlier claim (tie-broken by `clientId`) and automatically re-rolls the newer peer's avatar without server coordination.

---

## 3. Creating a Room & Zero-Knowledge Encrypted Invite Links

When the creator clicks **Start Session**, **zero network calls** are made to create a room. All cryptographic material is generated locally inside the browser using the Web Crypto API ([`sync/crypto.ts`](../apps/web/src/sync/crypto.ts)):

```mermaid
sequenceDiagram
    autonumber
    actor Host as Host Browser
    participant Crypto as Web Crypto API
    participant CDN as GitHub Pages CDN
    actor Guest as Teammate Browser

    Host->>Crypto: crypto.getRandomValues(9 bytes)
    Crypto-->>Host: roomId (12 base64url chars, ~72-bit entropy)
    Host->>Crypto: crypto.getRandomValues(32 bytes)
    Crypto-->>Host: keyString (43 base64url chars, 256-bit key)

    Host->>Host: Set URL hash: #/room/{roomId}#{keyString}
    Note over Host,Guest: Host shares full URL out-of-band (Slack, Zoom, etc.)

    Guest->>CDN: HTTPS GET /retro/<br/>(URL fragment #/room/...#key STRIPPED by browser!)
    Note right of CDN: GitHub Pages & Cloudflare NEVER see<br/>the #{key} encryption fragment
    CDN-->>Guest: Static index.html + JS + CSS bundle

    Guest->>Guest: parseRoomHash(window.location.hash)
    Guest->>Crypto: importKey('raw', keyBytes, 'AES-GCM', extractable=false)
    Crypto-->>Guest: Non-extractable CryptoKey in RAM
```

<details>
<summary><strong>Deep Dive: Entropy, URL Parsing & Key Security Guarantees</strong></summary>

- **`roomId` (`generateRoomId`)**: `9` CSPRNG bytes → `12` URL-safe base64 characters (`~4.7 × 10²¹` combinations). Validated by `/^[a-zA-Z0-9_-]{6,64}$/` on both client and Worker.
- **`keyString` (`generateRoomKey`)**: `32` CSPRNG bytes → `43` URL-safe base64 characters (`256`-bit key). Validated to decode to exactly `32` raw bytes before importing.
- **Non-extractable key**: `crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])` sets `extractable: false`, preventing script code from re-exporting the key object once imported.
- **RFC 3986 Fragment Guarantee**: Everything starting at `#` in `https://siddik7181.github.io/retro/#/room/<roomId>#<key>` is a client-side fragment. Browsers never include fragments in HTTP `GET` requests, WebSocket upgrade URLs, CDN logs, or `Referer` headers. The Cloudflare relay only ever sees `/ws/<roomId>` — never `<key>`.

</details>

---

## 4. Creator vs. Joiner Boot Sequence & `Y.Doc` Schema

Both creator and joiner mount the same `RoomView` component, but follow two clean bootstrap paths:

```mermaid
flowchart LR
    subgraph Creator["Host (Room Creator)"]
        direction TB
        C1["Landing → handleCreateRoom()"] --> C2["Saves template config<br/>in pendingInit ref"]
        C2 --> C3["Updates window.location.hash"]
        C3 --> C4["RoomView mounts → new Y.Doc()"]
        C4 --> C5["handleDocReady() runs:<br/>initRetroDoc() / initRadarDoc()"]
        C5 --> C6["Writes facilitatorId = user.id<br/>initialized = true"]
        C6 --> C7["Board renders immediately"]
    end

    subgraph Joiner["Participant (Shared Link)"]
        direction TB
        J1["Opens #/room/id#key"] --> J2["Enters display name"]
        J2 --> J3["RoomView mounts → new Y.Doc()"]
        J3 --> J4["pendingInit === null<br/>initialized === false"]
        J4 --> J5["Shows 'Syncing encrypted session…'"]
        J5 --> J6["Receives decrypted SyncStep2<br/>via Cloudflare Worker relay"]
        J6 --> J7["initialized flips to true<br/>Live board renders"]
    end

    C7 -. "Encrypted SyncStep2 (wss:// :443)" .-> J6
```

<details>
<summary><strong>Deep Dive: Shared Yjs Document Schema (<code>Y.Doc</code>)</strong></summary>

Every live room is stored as a single in-memory **Yjs CRDT document** ([`model/store.ts`](../apps/web/src/model/store.ts), [`model/types.ts`](../apps/web/src/model/types.ts)):

| Yjs Shared Type | Key / Structure | Contents |
| --- | --- | --- |
| `Y.Map("meta")` | Scalar & JSON keys | `initialized`, `title`, `mode` (`retro` \| `radar`), `step`, `facilitatorId`, `config` (`maxVotes`, `blurOthers`, `timerEndsAt`, `timerPausedMs`, `spotlightId`), `icebreaker` (`speakerId`, `speakerName`, `speakerColor`, `speakerAvatar`, `question`, `askedIds`) |
| `Y.Array("columns")` | Ordered array | `{ id, title, prompt, color }` |
| `Y.Map("cards")` | `cardId` → object | `{ id, columnId, groupId, authorId, authorName, authorAvatar, content, createdAt }` |
| `Y.Map("groups")` | `groupId` → object | `{ id, columnId, title, topic }` |
| `Y.Map("votes")` | `"${voterId}:${targetId}"` → `number` | Dot-vote count cast by a participant on a card or group |
| `Y.Map("actions")` | `actionId` → object | `{ id, title, assigneeName, done, createdAt }` |
| `Y.Map("roti")` | `userId` → `1..5` | Return on Time Invested rating |
| `Y.Array("radarAxes")` | Ordered array | `{ id, label, description }` |
| `Y.Map("radarScores")` | `userId` → `{ [axisId]: 1..5 }` | Per-user Team Radar scores |

**Presence (who is online right now)** is **not** stored inside `Y.Doc` — it lives in **Yjs Awareness** (`{ id, name, color, avatar, avatarClaimedAt }` keyed by ephemeral `doc.clientID`), so disconnected users vanish cleanly without leaving clutter in document history.

</details>

---

## 5. Real-Time Sync: Cloudflare Workers + Durable Objects (and Zero-Server P2P Fallback)

`EncryptedYjsProvider` ([`sync/provider.ts`](../apps/web/src/sync/provider.ts)) picks the transport automatically via `resolveWsUrl()` (which also normalizes `https://` → `wss://` and `http://` → `ws://`):

```mermaid
flowchart TD
    Boot["EncryptedYjsProvider.connect()"] --> CheckEnv{"VITE_RELAY_URL set?"}
    CheckEnv -- "Yes (Live Production)" --> CustomWS["Cloudflare Workers Blind Relay<br/>wss://openretro-relay.&lt;subdomain&gt;.workers.dev/ws/&lt;roomId&gt;<br/>(Works across CGNAT, office Wi-Fi & VPN over port 443)"]
    CheckEnv -- "No" --> CheckLocal{"hostname is<br/>localhost or 127.0.0.1?"}
    CheckLocal -- "Yes (Local Dev)" --> LocalWS["Local Dev WebSocket Proxy<br/>ws://localhost:5173/ws/&lt;roomId&gt;<br/>→ wrangler dev (:8787)"]
    CheckLocal -- "No (Pure Static Fallback)" --> ZeroServer["Zero-Server Dual Transport<br/>• BroadcastChannel (same browser, &lt;1ms)<br/>• Trystero WebRTC Mesh (Nostr signaling)"]
```

### Why Cloudflare Workers + Durable Objects Solves Cross-Network Joins

Pure STUN-only WebRTC P2P works well on the same device or open home networks, but often fails when teammates are behind ISP **CGNAT**, **Symmetric NAT**, mobile hotspots, or corporate firewalls that block direct UDP hole-punching.

With `apps/relay` deployed on Cloudflare Workers:
- Every browser opens one standard **`wss://` (TLS over TCP port 443)** WebSocket — the exact same port as normal HTTPS web traffic, so it passes through ~99.9% of office Wi-Fi, VPNs, and mobile carriers.
- The relay is **100% blind and stateless**: it validates the request, forwards opaque AES-256-GCM binary frames to other sockets in the same room, and stores **zero bytes** on disk.

### Inside the Cloudflare Worker & `RetroRoom` Durable Object

```mermaid
flowchart TB
    Client["Browser on https://siddik7181.github.io/retro/<br/>GET wss://openretro-relay.&lt;sub&gt;.workers.dev/ws/&lt;roomId&gt;"] --> Worker["Cloudflare Worker fetch()<br/>(runs at nearest global edge PoP)"]

    Worker --> Health{"Path === /health?"}
    Health -- "Yes" --> Ok200["200 'ok'<br/>Access-Control-Allow-Origin: *"]

    Health -- "No" --> Route{"Matches /ws/:roomId?"}
    Route -- "No" --> R404["404 Not found"]

    Route -- "Yes" --> OriginCheck{"Origin allowed by<br/>env.ALLOWED_ORIGINS?"}
    OriginCheck -- "No" --> R403["403 Forbidden origin<br/>(DO never wakes up!)"]

    OriginCheck -- "Yes" --> Valid{"Valid roomId regex &<br/>Upgrade: websocket?"}
    Valid -- "No" --> R400["400 / 426 Rejected"]

    Valid -- "Yes" --> RouteDO["env.ROOMS.get(env.ROOMS.idFromName(roomId))"]
    RouteDO --> DO["RetroRoom Durable Object<br/>(1 isolated instance per roomId)"]

    DO --> Cap{"Active sockets &lt; 100?"}
    Cap -- "No" --> R429["429 Room is full"]
    Cap -- "Yes" --> Accept["this.ctx.acceptWebSocket(server)<br/>101 Switching Protocols"]

    Accept --> Loop{"Incoming frame"}
    Loop -- "Text 'ping' (every 25s)" --> AutoPong["Cloudflare Edge Auto-Response → 'pong'<br/>(DO stays HIBERNATED = $0 CPU!)"]
    Loop -- "Binary ArrayBuffer<br/>(1B .. 256KB)" --> FanOut["Broadcast opaque ciphertext to<br/>all other sockets in this.ctx.getWebSockets()"]
    Loop -- "Non-binary / &gt;256KB" --> Ignore["Ignored"]
```

<details>
<summary><strong>Deep Dive: Zero-Server P2P Fallback Mode (When <code>VITE_RELAY_URL</code> Is Unset)</strong></summary>

If someone deploys OpenRetro purely as a static site without a relay (`VITE_RELAY_URL` unset), `EncryptedYjsProvider` automatically falls back to `connectP2P()`:

```mermaid
sequenceDiagram
    autonumber
    participant A as Alice's Browser
    participant Nostr as Public Nostr WSS Relays<br/>(Signaling ONLY)
    participant STUN as STUN Server
    participant B as Bob's Browser

    A->>STUN: Discover public IP:port (ICE candidates)
    A->>Nostr: joinRoom({ appId: 'openretro-v1', password: keyString }, roomId)
    B->>Nostr: Subscribe to room topic & exchange encrypted SDP Offer/Answer
    Note over A,B: Direct WebRTC DataChannel opens (when NAT allows UDP hole-punching)
    A->>B: AES-256-GCM encrypted Yjs frames over DTLS DataChannel
    Note over A,B: BroadcastChannel also mirrors frames across same-browser tabs in &lt;1ms
```

</details>

---

## 6. Multi-Team / Multi-Room Isolation, Hibernation & $0 Free-Tier Economics

### How Multiple Teams Run Concurrent Retros on One Worker

Cloudflare **Durable Objects** automatically create one isolated stateful router per unique `roomId` via `env.ROOMS.idFromName(roomId)`:

```mermaid
flowchart TB
    Edge["Cloudflare Global Edge · openretro-relay Worker"]
    Edge -- "/ws/room_TeamA_9xK2" --> DO_A
    Edge -- "/ws/room_TeamB_4mQ8" --> DO_B
    Edge -- "/ws/room_TeamC_7pL1" --> DO_C

    subgraph DO_A["RetroRoom DO · Team A (up to 100 peers)"]
        A1["Alice"] --- A2["Bob"] --- A3["Carol"]
    end

    subgraph DO_B["RetroRoom DO · Team B (up to 100 peers)"]
        B1["Dave"] --- B2["Eve"]
    end

    subgraph DO_C["RetroRoom DO · Team C (Hibernated / Idle)"]
        C1["Frank (25s ping ↔ edge pong, $0 wake)"]
    end
```

- **Strict Isolation:** Team A's `RetroRoom` only holds sockets connected to Team A's `roomId`. Frames can never leak between rooms — and even if two rooms somehow touched, each room has its own independent 256-bit AES-GCM `#<key>`.
- **Independent Scaling:** Each room runs in its own Durable Object across Cloudflare's network. Fifty teams running retros simultaneously never block or slow down one another.
- **Zero-Wake Keepalive (`ping` → `pong`):** `EncryptedYjsProvider` sends a 4-byte `'ping'` text frame every `25s` (`WS_KEEPALIVE_MS`) so aggressive office NATs/proxies don't kill idle TCP sockets. `RetroRoom` registers `ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))`, so Cloudflare's edge answers `'pong'` directly **without waking the Durable Object JS isolate**.
- **Automatic Cleanup:** When the last participant closes their tab, zero sockets remain and Cloudflare evicts the Durable Object from memory — nothing is ever written to SQLite, KV, or disk.

### Why It Runs for $0/Month on Cloudflare's Free Tier

| Feature / Limit | Cloudflare Workers Free Plan | How OpenRetro Uses It |
| --- | --- | --- |
| **Durable Objects storage class** | Free with SQLite-backed DOs (`new_sqlite_classes`) | Configured in [`apps/relay/wrangler.jsonc`](../apps/relay/wrangler.jsonc) (`"new_sqlite_classes": ["RetroRoom"]`), zero DB rows written |
| **Daily request allowance** | **100,000 requests / day** | Opening 1 socket = 1 request; Durable Object WebSocket Hibernation bills incoming messages at a **20:1 ratio** (20 incoming WS frames = 1 request) and **outgoing broadcasts are free** |
| **Idle room duration** | **13,000 GB-s / day** | Hibernation puts rooms to sleep between edits; keepalive `ping/pong` wakes zero JS |
| **Typical team retro usage** | ~1,000–3,000 encrypted frames for a 10-person, 1-hour retro | Comfortably supports **dozens of concurrent team retros every day** for **$0** |
| **Billing safety** | Hard daily caps (no credit card required) | If quota is ever hit, Cloudflare rejects excess traffic until the next UTC day — **zero surprise bills** |

---

## 7. Wire Frame Format & Double Encryption (AES-256-GCM + TLS 1.3)

Every Yjs sync and awareness frame is encrypted in the browser **before** touching the network, giving **two layers of encryption** (`AES-256-GCM` end-to-end + `TLS 1.3` over `wss://` or `DTLS` over WebRTC):

```mermaid
flowchart LR
    Payload["Plaintext Yjs Message<br/>[varUint msgType (0|1|2)] + [Yjs bytes]"] --> IV["Generate fresh<br/>12-byte random IV"]
    IV --> AES["Web Crypto<br/>AES-256-GCM Encrypt<br/>(key from URL #fragment)"]
    AES --> Frame["Binary Wire Frame<br/>[12B IV] + [Ciphertext] + [16B GCM Tag]"]
    Frame --> Wire["Sent over wss:// :443<br/>(Cloudflare Relay only sees opaque bytes)"]
    Wire --> Decrypt["Recipient: AES-256-GCM Decrypt<br/>(verifies 16B auth tag)"]
    Decrypt -- "Valid key & untampered" --> Apply["Decode msgType & apply to Y.Doc / Awareness"]
    Decrypt -- "Wrong key or tampered" --> Drop["Silently dropped"]
```

<details>
<summary><strong>Deep Dive: Exact Byte Layout & Message Opcodes</strong></summary>

```text
Plaintext Payload (inside AES-256-GCM):
┌──────────────────────┬───────────────────────────────────────────────────────┐
│ Byte 0 (varUint)     │ Remaining Bytes                                       │
├──────────────────────┼───────────────────────────────────────────────────────┤
│ 0 = MSG_SYNC         │ y-protocols/sync message:                             │
│                      │   • SyncStep1 (sender's Yjs state vector)             │
│                      │   • SyncStep2 (exact missing CRDT updates)            │
│                      │   • Update    (incremental delta from a live edit)    │
├──────────────────────┼───────────────────────────────────────────────────────┤
│ 1 = MSG_AWARENESS    │ y-protocols/awareness update (clientID, name, avatar) │
├──────────────────────┼───────────────────────────────────────────────────────┤
│ 2 = QUERY_AWARENESS  │ Empty body — prompts peer(s) to reply with awareness  │
└──────────────────────┴───────────────────────────────────────────────────────┘

Encrypted Wire Frame (sent on the network):
┌───────────────────────────┬──────────────────────────────────┬───────────────────┐
│ Bytes [0 .. 11]           │ Bytes [12 .. N-17]               │ Bytes [N-16..N-1] │
│ 12-byte Random IV (Nonce) │ AES-256-GCM Ciphertext           │ 16-byte Auth Tag  │
└───────────────────────────┴──────────────────────────────────┴───────────────────┘
```

- **Why a random 12-byte IV per frame?** AES-GCM requires unique nonces per encryption under the same key; generating a fresh 96-bit CSPRNG IV on every `encryptFrame()` guarantees identical edits produce different ciphertexts.
- **Tamper detection (AEAD):** The trailing 16-byte authentication tag fails `crypto.subtle.decrypt()` if a single bit is altered or if someone guesses a `roomId` without the `#<key>`. Failed frames are silently discarded.

</details>

---

## 8. Peer Join Sync, Reconnect Reconciliation & Anti-Loop Guard

### A. Initial Sync Handshake Over Cloudflare Relay (New Joiner or Reconnecting Peer)

```mermaid
sequenceDiagram
    autonumber
    participant Host as Alice (Host · Full Y.Doc)
    participant Relay as Cloudflare RetroRoom DO<br/>(Blind Binary Fan-Out)
    participant Joiner as Bob (New Joiner · Empty Y.Doc)

    Joiner->>Relay: WSS Upgrade /ws/{roomId} (Origin: https://siddik7181.github.io)
    Relay-->>Joiner: 101 Switching Protocols

    Note over Joiner: ws.onopen → sendInitialSync()
    Joiner->>Relay: [AES-GCM] MSG_SYNC · SyncStep1 (empty state vector)
    Relay->>Host: Forward opaque binary frame
    Joiner->>Relay: [AES-GCM] MSG_AWARENESS (Bob's name & avatar)
    Relay->>Host: Forward opaque binary frame
    Joiner->>Relay: [AES-GCM] MSG_QUERY_AWARENESS
    Relay->>Host: Forward opaque binary frame

    Note over Host: Decrypts SyncStep1 → computes minimal delta (SyncStep2)
    Host->>Relay: [AES-GCM] MSG_SYNC · SyncStep2 (full room state)
    Relay->>Joiner: Forward opaque binary frame
    Host->>Relay: [AES-GCM] MSG_AWARENESS (Alice's name & avatar)
    Relay->>Joiner: Forward opaque binary frame

    Note over Joiner: Decrypts & applies SyncStep2 → initialized = true → Live board renders!
```

*Reconnect reconciliation:* If a peer briefly drops offline and reconnects (or refreshes from `sessionStorage`) while `doc.store.clients.size > 0`, `sendInitialSync()` also pushes `Y.encodeStateAsUpdate(this.doc)` so any offline edits reconcile bidirectionally in a single round-trip.

### B. Live Edit Propagation & Preventing Broadcast Loops

```mermaid
sequenceDiagram
    participant UI_A as Alice UI
    participant Doc_A as Alice Y.Doc + Provider
    participant Relay as Cloudflare RetroRoom DO
    participant Doc_B as Bob Y.Doc + Provider
    participant UI_B as Bob UI

    UI_A->>Doc_A: addCard() (origin = null)
    Note over Doc_A: handleDocUpdate fires:<br/>1) scheduleLocalSave() (400ms debounce)<br/>2) origin !== this → encrypt & send to relay
    Doc_A->>Relay: [AES-GCM] MSG_SYNC · Update (card delta)
    Relay->>Doc_B: Fan-out to all peers except sender
    Note over Doc_B: handleIncomingFrame:<br/>1) decryptFrame()<br/>2) readSyncMessage(..., doc, origin=this)
    Note over Doc_B: handleDocUpdate fires:<br/>1) scheduleLocalSave()<br/>2) origin === this → STOP (no re-broadcast!)
    Doc_B->>UI_B: readSnapshot(doc) → React re-renders with Alice's card
```

<details>
<summary><strong>Deep Dive: Why Simultaneous Edits Never Conflict (CRDT)</strong></summary>

- Every peer’s `Y.Doc` has a unique numeric `clientID` and an incrementing logical clock.
- Concurrent mutations (two people posting cards, moving cards, casting votes, or toggling action items at the exact same millisecond) are encoded as commutative, idempotent CRDT operations keyed by `(clientID, clock)`.
- Even if packets arrive out of order or after a brief network drop (with exponential backoff reconnect `500ms → 5s`), every browser deterministically converges to the exact same state without locks or a central database.

</details>

---

## 9. Security & Threat Model (Public Relay URL & `ALLOWED_ORIGINS`)

Because browsers must know the WebSocket endpoint to connect, `VITE_RELAY_URL` (`wss://openretro-relay.<subdomain>.workers.dev`) is compiled into the public frontend bundle at build time. Here is the exact threat model:

| Threat | Protected? | How It's Handled |
| --- | :---: | --- |
| **Reading or tampering with room contents** | **Blocked** | End-to-end AES-256-GCM encryption; the `#<key>` URL fragment never leaves browsers. The relay sees only ciphertext and stores nothing. |
| **Cloudflare account takeover / leaked tokens** | **Blocked** | No Cloudflare credentials or tokens exist in the repo or frontend JS. Relay deploys via local `wrangler` OAuth or private CI secrets. |
| **Surprise cloud bill from spam/traffic spikes** | **Blocked** | Cloudflare Workers Free Tier enforces hard daily caps with no billing card attached. |
| **Third-party websites piggybacking on your relay** | **Blocked** | `ALLOWED_ORIGINS` Worker secret (e.g. `https://siddik7181.github.io`) checked in `fetch()` before waking any Durable Object. Browsers lock `Origin` so page JS cannot forge it; mismatches get `403 Forbidden`. |
| **Oversized payload / room flooding** | **Capped** | `MAX_FRAME_BYTES = 256 KB`, `MAX_PEERS_PER_ROOM = 100`, strict `ROOM_ID_RE`, and Cloudflare L3/L4/L7 DDoS protection. |
| **Targeted non-browser script spoofing `Origin`** | *Mitigable* | Optional next layers if ever needed: per-socket frame rate limiting inside `RetroRoom`, free invisible **Cloudflare Turnstile** (`siteverify`) before WS upgrade, or a custom domain with Cloudflare Bot Fight Mode / WAF rules. |

---

## 10. 6-Step Retrospective & Team Radar Interactive State Flow

```mermaid
stateDiagram-v2
    [*] --> Landing : Open app & enter display name
    Landing --> Retro : Start Retrospective (6 steps)
    Landing --> TeamRadar : Start Team Radar

    state "Guided Retrospective (Host controls step transitions)" as Retro {
        [*] --> Icebreaker
        Icebreaker : 1. Icebreaker
        Icebreaker : Pick or spin teammate + 2,500+ questions
        Icebreaker : or type any custom question

        Comments : 2. Comments
        Comments : Post cards in columns
        Comments : Host can toggle Blur Others' Cards

        Group : 3. Group
        Group : Drag & drop cards into themes (@dnd-kit)
        Group : Rename groups & add #topic tags

        Vote : 4. Vote
        Vote : Configurable vote budget per person
        Vote : No self-voting on own comments or self-only groups

        Discuss : 5. Action Plan
        Discuss : Auto-ranked by votes + Host Spotlight
        Discuss : Shared checklist with @assignee

        Close : 6. Close & Export
        Close : Live ROTI (1-5) + distribution bars
        Close : Export MD / CSV / JSON / Print PDF

        Icebreaker --> Comments
        Comments --> Group
        Group --> Vote
        Vote --> Discuss
        Discuss --> Close
        Close --> [*]
    }

    state "Team Radar Mode" as TeamRadar {
        [*] --> Score
        Score : Score each axis 1-5
        Score : Live SVG spider chart (team avg + max spread)
        Score : Host can add/remove axes live

        RadarExport : Export CSV / JSON / SVG

        Score --> RadarExport
        RadarExport --> [*]
    }

    Retro --> [*] : Leave / Close Tab (ephemeral wipe)
    TeamRadar --> [*] : Leave / Close Tab (ephemeral wipe)
```

---

## 11. Host Authority, No Self-Voting & Synced Timer

```mermaid
flowchart TD
    subgraph HostRule["Host Transfer Guard (store.ts + TopBar.tsx)"]
        H1["setFacilitator(doc, nextId, actorId)"] --> H2{"current facilitatorId<br/>=== actorId?"}
        H2 -- "Yes (Active Host)" --> H3["Transfer host to nextId<br/>Returns true"]
        H2 -- "No (Non-Host)" --> H4["Rejected (no takeover allowed)<br/>Returns false"]
    end

    subgraph VoteRule["Self-Vote Guard (store.ts + RetroBoard.tsx)"]
        V1["castVote(doc, voterId, targetId)"] --> V2{"isOwnVoteTarget()?<br/>Own card OR group where<br/>ALL cards are voter's"}
        V2 -- "Yes" --> V3["Blocked (returns false)<br/>UI shows quiet 'Yours' count badge"]
        V2 -- "No (Teammate card /<br/>shared multi-author group)" --> V4{"usedVotes < maxVotes?"}
        V4 -- "Yes" --> V5["Increment vote count<br/>Returns true"]
        V4 -- "No" --> V6["Budget exhausted<br/>Returns false"]
    end
```

### Role Capabilities & Timer Summary

| Capability | Host (Facilitator) | Participant |
| --- | :---: | :---: |
| Change retro step (`1` → `6`) | Yes | Follows host automatically |
| Start / Pause / `+1m` / Reset synced countdown timer | Yes | Sees live synced countdown (turns red at `00:00`) |
| Toggle **Blur Others' Cards** & **Votes / person** | Yes | Sees effect in real time |
| Spotlight discussion topic / add or remove Radar axes | Yes | Follows live |
| Transfer host (**Make host** in room roster) | Yes | Cannot steal or reassign host |
| Add/edit/delete own cards, group cards, add actions, ROTI, export | Yes | Yes |
| Vote on teammates' cards & shared multi-author groups | Yes | Yes |
| Vote on own standalone card or self-only group | No | No |

---

## 12. Refresh Resilience, Deployment Pipeline & Ephemeral Lifecycle

```mermaid
flowchart LR
    Code["Push to main"] --> GHActions["GitHub Actions<br/>.github/workflows/pages.yml"]
    GHVars["GitHub Repo Variable<br/>vars.VITE_RELAY_URL"] --> GHActions
    GHActions --> Build["npm run build -w apps/web<br/>(bakes wss:// relay URL)"]
    Build --> GHPages["GitHub Pages ($0)<br/>https://siddik7181.github.io/retro/"]

    RelayCode["apps/relay"] --> Wrangler["npx wrangler deploy"]
    CFSecret["Cloudflare Worker Secret<br/>ALLOWED_ORIGINS"] --> CFEdge
    Wrangler --> CFEdge["Cloudflare Workers Free Tier ($0)<br/>RetroRoom SQLite Durable Object"]

    GHPages -. "wss:// :443 (AES-256-GCM)" .-> CFEdge
```

<details>
<summary><strong>Deep Dive: Refresh Recovery (<code>sessionStorage</code>) & Teardown</strong></summary>

1. Every `Y.Doc` update schedules a **400ms debounced** `Y.encodeStateAsUpdate(doc)` save into `sessionStorage['openretro:doc:<roomId>']`.
2. If you press **Refresh (`F5`)**, the `EncryptedYjsProvider` constructor calls `restoreFromSessionStorage()` *before* connecting to the relay — so even a solo host never loses their board on reload, and on reconnect `sendInitialSync()` reconciles bidirectionally with teammates.
3. Clicking **Leave** calls `clearLocalSnapshot()` and `destroy()`, which clears the keepalive timer and broadcasts an Awareness removal (`removeAwarenessStates`) so your avatar disappears for teammates right away.
4. Closing the tab automatically destroys `sessionStorage`. Once the last participant leaves, Cloudflare evicts the idle `RetroRoom` Durable Object and **zero copies of the room exist anywhere**.

</details>

<details>
<summary><strong>Deep Dive: Cloudflare Relay vs. Zero-Server P2P Comparison</strong></summary>

| Dimension | Cloudflare Workers Relay (Live Production) | Zero-Server P2P Fallback (No `VITE_RELAY_URL`) |
| --- | --- | --- |
| Backend required | ~100-line Cloudflare Worker + SQLite Durable Object (**$0 Free Tier**) | None ($0 static site only) |
| Data path | Fan-out over `wss://` port 443 (`RetroRoom` DO) with edge `ping/pong` hibernation | Direct WebRTC DataChannels (`trystero` Nostr signaling) + `BroadcastChannel` |
| Encryption | AES-256-GCM (app layer) + TLS 1.3 (`wss://`) | AES-256-GCM (app layer) + DTLS (WebRTC) + password-protected Nostr signaling |
| Server visibility | Blind relay: opaque ciphertext only (max 256 KB/frame, max 100 peers/room), zero storage | No OpenRetro server exists |
| Strict office Wi-Fi / CGNAT / VPN | **~99.9% reliable** over standard HTTPS/WSS `:443` | May stall if UDP hole-punching is blocked without TURN |

</details>

---

## 13. Source Code Map

| File | Responsibility |
| --- | --- |
| [`apps/web/src/App.tsx`](../apps/web/src/App.tsx) | Root shell, mandatory entry `NamePromptModal`, hash routing, room creation & bootstrap |
| [`apps/web/src/sync/crypto.ts`](../apps/web/src/sync/crypto.ts) | `roomId` / `AES-256-GCM` key generation, base64url helpers, `encryptFrame` / `decryptFrame` |
| [`apps/web/src/sync/provider.ts`](../apps/web/src/sync/provider.ts) | `EncryptedYjsProvider` (`resolveWsUrl` normalization, 25s WSS keepalive, reconnect sync, P2P fallback, anti-loop guard, `sessionStorage` backup) |
| [`apps/web/src/sync/useRoom.ts`](../apps/web/src/sync/useRoom.ts) | React hook binding `Y.Doc`, Awareness participant roster, unique avatar collision resolution, and tab-scoped identity |
| [`apps/web/src/components/ui/UserAvatar.tsx`](../apps/web/src/components/ui/UserAvatar.tsx) | Illustrated avatar generator, room-wide uniqueness & deterministic collision helpers |
| [`apps/web/src/model/store.ts`](../apps/web/src/model/store.ts) | All CRDT mutations (`initRetroDoc`, `initRadarDoc`, `setFacilitator`, `isOwnVoteTarget`, `castVote`, grouping, timer, icebreaker, radar) |
| [`apps/web/src/model/types.ts`](../apps/web/src/model/types.ts) | TypeScript contracts for `RoomSnapshot`, `RetroCard`, `CardGroup`, `IcebreakerState`, and Radar models |
| [`apps/web/src/model/icebreakers.ts`](../apps/web/src/model/icebreakers.ts) | 2,500+ unique personal warm-up questions |
| [`apps/web/src/model/export.ts`](../apps/web/src/model/export.ts) | Client-side Markdown, CSV, JSON, and SVG exporters |
| [`apps/web/src/components/TopBar.tsx`](../apps/web/src/components/TopBar.tsx) | Connection dot, synced countdown timer, presence popover, host-only transfer, 6-step stepper |
| [`apps/web/src/components/RetroBoard.tsx`](../apps/web/src/components/RetroBoard.tsx) | All 6 interactive retrospective stages (Icebreaker, Comments, Drag-and-drop Group, Vote, Action Plan, Close/ROTI) |
| [`apps/web/src/components/RadarBoard.tsx`](../apps/web/src/components/RadarBoard.tsx) | Live Team Radar scoring controls and inline SVG spider chart |
| [`apps/relay/src/index.ts`](../apps/relay/src/index.ts) | Stateless Cloudflare Worker + `RetroRoom` Hibernatable WebSocket Durable Object with `ALLOWED_ORIGINS` & zero-wake `ping/pong` |
| [`apps/relay/wrangler.jsonc`](../apps/relay/wrangler.jsonc) | Cloudflare Workers Free Tier config (`new_sqlite_classes: ["RetroRoom"]`) |
| [`.github/workflows/pages.yml`](../.github/workflows/pages.yml) | GitHub Pages build & deploy pipeline injecting `vars.VITE_RELAY_URL` |
