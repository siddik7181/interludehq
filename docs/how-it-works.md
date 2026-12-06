# OpenRetro — End-to-End Architecture & Interactive Flow Guide

> **Live App:** [https://siddik7181.github.io/retro/](https://siddik7181.github.io/retro/)  
> **Design Philosophy:** 100% open source · 100% human (zero AI) · zero accounts · zero database · end-to-end encrypted · $0 hosting.

This document walks through **everything** that happens inside OpenRetro from the moment someone opens the URL to real-time peer-to-peer encrypted sync, host/voting rules, session export, and teardown.

*Tip: On GitHub, every diagram below supports interactive zoom/pan, and every **Deep Dive** section can be clicked to expand.*

---

## Table of Contents

1. [High-Level End-to-End Flow](#1-high-level-end-to-end-flow)
2. [First Visit & Tab-Scoped Identity](#2-first-visit--tab-scoped-identity)
3. [Creating a Room & Zero-Knowledge Encrypted Invite Links](#3-creating-a-room--zero-knowledge-encrypted-invite-links)
4. [Creator vs. Joiner Boot Sequence & `Y.Doc` Schema](#4-creator-vs-joiner-boot-sequence--ydoc-schema)
5. [Real-Time Sync Without a Backend Server](#5-real-time-sync-without-a-backend-server)
6. [Wire Frame Format & Double Encryption (AES-256-GCM + DTLS)](#6-wire-frame-format--double-encryption-aes-256-gcm--dtls)
7. [Peer Join Sync, Live Edits & Anti-Loop Guard](#7-peer-join-sync-live-edits--anti-loop-guard)
8. [6-Step Retrospective & Team Radar Interactive State Flow](#8-6-step-retrospective--team-radar-interactive-state-flow)
9. [Host Authority, No Self-Voting & Synced Timer](#9-host-authority-no-self-voting--synced-timer)
10. [Refresh Resilience, Optional Relay & Ephemeral Lifecycle](#10-refresh-resilience-optional-relay--ephemeral-lifecycle)
11. [Source Code Map](#11-source-code-map)

---

## 1. High-Level End-to-End Flow

```mermaid
flowchart TB
    Start(["User opens OpenRetro URL"]) --> HasName{"Display name in<br/>sessionStorage?"}
    HasName -- "No" --> NameModal["Non-dismissible NamePromptModal<br/>(saves openretro:uname)"]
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
    Transport -- "No (GitHub Pages)" --> P2P["Zero-Server Dual Mode<br/>• BroadcastChannel (same browser)<br/>• Trystero WebRTC Mesh (internet)"]
    Transport -- "Yes (Dev / Custom)" --> WS["Blind WebSocket Relay<br/>(apps/relay Durable Object)"]

    P2P --> Live["Live Collaborative Session<br/>6-Step Retro OR Team Radar<br/>All frames AES-256-GCM encrypted"]
    WS --> Live

    Live --> Export["Export locally: Markdown / CSV / JSON / SVG / PDF"]
    Export --> Leave["Leave / Close Tab<br/>Clears sessionStorage + Awareness<br/>Zero server persistence"]
```

---

## 2. First Visit & Tab-Scoped Identity

OpenRetro deliberately has **no sign-up, no accounts, no cookies, and no anonymous mode**. Identity is scoped to the current browser tab via `sessionStorage`:

| Storage Key | Generated In | Value | Lifetime |
| --- | --- | --- | --- |
| `openretro:uid` | [`useRoom.ts`](../apps/web/src/sync/useRoom.ts) | Random ID (`u_<8 chars>`) | Current tab session |
| `openretro:ucolor` | [`useRoom.ts`](../apps/web/src/sync/useRoom.ts) | Random hex from 8-color avatar palette | Current tab session |
| `openretro:uname` | [`App.tsx`](../apps/web/src/App.tsx) | User-entered display name (1–40 chars) | Current tab session |
| `openretro:doc:<roomId>` | [`provider.ts`](../apps/web/src/sync/provider.ts) | Base64url-encoded `Y.Doc` binary backup | Cleared on Leave or tab close |

- Opening either the home screen (`Welcome to OpenRetro`) or a teammate’s invite link (`Join live session`) opens `NamePromptModal` immediately without a dismiss button until a name is submitted.
- On the landing page, clicking the display-name pill in the top navigation opens the same modal in dismissible edit mode (`Change your name`).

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
    Note right of CDN: CDN & HTTP logs NEVER see<br/>roomId or encryption key
    CDN-->>Guest: Static index.html + JS + CSS bundle

    Guest->>Guest: parseRoomHash(window.location.hash)
    Guest->>Crypto: importKey('raw', keyBytes, 'AES-GCM', extractable=false)
    Crypto-->>Guest: Non-extractable CryptoKey in RAM
```

<details>
<summary><strong>Deep Dive: Entropy, URL Parsing & Key Security Guarantees</strong></summary>

- **`roomId` (`generateRoomId`)**: `9` CSPRNG bytes → `12` URL-safe base64 characters (`~4.7 × 10²¹` combinations). Validated by `/^[a-zA-Z0-9_-]{6,64}$/`.
- **`keyString` (`generateRoomKey`)**: `32` CSPRNG bytes → `43` URL-safe base64 characters (`256`-bit key). Validated to decode to exactly `32` raw bytes before importing.
- **Non-extractable key**: `crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])` sets `extractable: false`, preventing script code from re-exporting the key object once imported.
- **RFC 3986 Fragment Guarantee**: Everything starting at `#` in `https://siddik7181.github.io/retro/#/room/<roomId>#<key>` is a client-side fragment. Browsers never include fragments in HTTP `GET` paths, CDN access logs, or `Referer` headers.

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
        J5 --> J6["Receives decrypted SyncStep2<br/>from Host or any online peer"]
        J6 --> J7["initialized flips to true<br/>Live board renders"]
    end

    C7 -. "Encrypted SyncStep2" .-> J6
```

<details>
<summary><strong>Deep Dive: Shared Yjs Document Schema (<code>Y.Doc</code>)</strong></summary>

Every live room is stored as a single in-memory **Yjs CRDT document** ([`model/store.ts`](../apps/web/src/model/store.ts), [`model/types.ts`](../apps/web/src/model/types.ts)):

| Yjs Shared Type | Key / Structure | Contents |
| --- | --- | --- |
| `Y.Map("meta")` | Scalar & JSON keys | `initialized`, `title`, `mode` (`retro` \| `radar`), `step`, `facilitatorId`, `config` (`maxVotes`, `blurOthers`, `timerEndsAt`, `timerPausedMs`, `spotlightId`), `icebreaker` (`speakerId`, `speakerName`, `speakerColor`, `question`, `askedIds`) |
| `Y.Array("columns")` | Ordered array | `{ id, title, prompt, color }` |
| `Y.Map("cards")` | `cardId` → object | `{ id, columnId, groupId, authorId, authorName, content, createdAt }` |
| `Y.Map("groups")` | `groupId` → object | `{ id, columnId, title, topic }` |
| `Y.Map("votes")` | `"${voterId}:${targetId}"` → `number` | Dot-vote count cast by a participant on a card or group |
| `Y.Map("actions")` | `actionId` → object | `{ id, title, assigneeName, done, createdAt }` |
| `Y.Map("roti")` | `userId` → `1..5` | Return on Time Invested rating |
| `Y.Array("radarAxes")` | Ordered array | `{ id, label, description }` |
| `Y.Map("radarScores")` | `userId` → `{ [axisId]: 1..5 }` | Per-user Team Radar scores |

**Presence (who is online right now)** is **not** stored inside `Y.Doc` — it lives in **Yjs Awareness** (`{ id, name, color }` keyed by ephemeral `doc.clientID`), so disconnected users vanish cleanly without leaving clutter in document history.

</details>

---

## 5. Real-Time Sync Without a Backend Server

`EncryptedYjsProvider` ([`sync/provider.ts`](../apps/web/src/sync/provider.ts)) inspects the runtime environment via `resolveWsUrl()` and picks the right transport automatically:

```mermaid
flowchart TD
    Boot["EncryptedYjsProvider.connect()"] --> CheckEnv{"VITE_RELAY_URL set?"}
    CheckEnv -- "Yes" --> CustomWS["WebSocket Relay<br/>wss://&lt;VITE_RELAY_URL&gt;/ws/&lt;roomId&gt;"]
    CheckEnv -- "No" --> CheckLocal{"hostname is<br/>localhost or 127.0.0.1?"}
    CheckLocal -- "Yes" --> LocalWS["Local Dev WebSocket Proxy<br/>ws://localhost:5173/ws/&lt;roomId&gt;<br/>→ apps/relay (:8787)"]
    CheckLocal -- "No (GitHub Pages / Static)" --> ZeroServer["Zero-Server Dual Transport"]

    ZeroServer --> BC["BroadcastChannel<br/>openretro:p2p:&lt;roomId&gt;<br/>(&lt;1ms same-browser multi-tab sync)"]
    ZeroServer --> Trystero["Trystero WebRTC Mesh<br/>appId='openretro-v1', password=keyString<br/>(direct internet P2P DataChannels)"]
```

### How Two Browsers Discover & Connect Over the Internet With Zero Backend

WebRTC allows browsers to stream encrypted bytes **directly to each other**, but they need a lightweight discovery step (**signaling**) to exchange SDP session descriptions and ICE network candidates. OpenRetro uses **`trystero` over public Nostr WebSocket relays** strictly for that initial handshake:

```mermaid
sequenceDiagram
    autonumber
    participant A as Alice's Browser
    participant Nostr as Public Nostr WSS Relays<br/>(Signaling ONLY)
    participant STUN as STUN Server<br/>(NAT Discovery)
    participant B as Bob's Browser

    A->>STUN: What is my public IP:port?
    STUN-->>A: ICE candidate(s)
    A->>Nostr: joinRoom({ appId: 'openretro-v1', password: keyString }, roomId)<br/>Publish encrypted SDP Offer + ICE candidates

    B->>STUN: What is my public IP:port?
    STUN-->>B: ICE candidate(s)
    B->>Nostr: Subscribe to room topic (hashed appId + roomId)
    Nostr-->>B: Forward encrypted SDP Offer
    B->>Nostr: Publish encrypted SDP Answer + ICE candidates
    Nostr-->>A: Forward encrypted SDP Answer

    Note over A,B: ICE Hole-Punching establishes direct UDP/DTLS tunnel through NATs
    A->>B: Direct WebRTC DataChannel (DTLS 1.2/1.3 + SCTP) — AES-256-GCM frames
    B->>A: Direct WebRTC DataChannel (DTLS 1.2/1.3 + SCTP) — AES-256-GCM frames
    Note over A,B: Public Nostr relays are NO LONGER in the data path! Action channel 'y' carries Yjs frames
```

In a room with multiple teammates, `trystero` maintains a **full peer-to-peer mesh** (every browser connects directly to every other browser, ideal for typical 2–25 person retro teams) while `BroadcastChannel` mirrors frames locally across tabs in the same browser in under 1ms.

---

## 6. Wire Frame Format & Double Encryption (AES-256-GCM + DTLS)

Even though WebRTC DataChannels encrypt packets with DTLS in transit, OpenRetro encrypts **every single Yjs sync and awareness frame at the application layer** before sending it over WebRTC, `BroadcastChannel`, or a WebSocket relay:

```mermaid
flowchart LR
    Payload["Plaintext Yjs Message<br/>[varUint msgType (0|1|2)] + [Yjs bytes]"] --> IV["Generate fresh<br/>12-byte random IV"]
    IV --> AES["Web Crypto<br/>AES-256-GCM Encrypt<br/>(key from URL #fragment)"]
    AES --> Frame["Binary Wire Frame<br/>[12B IV] + [Ciphertext] + [16B GCM Tag]"]
    Frame --> Wire["Sent over WebRTC DataChannel<br/>/ BroadcastChannel / WSS Relay"]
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
│ 1 = MSG_AWARENESS    │ y-protocols/awareness update (clientID, name, color)  │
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

## 7. Peer Join Sync, Live Edits & Anti-Loop Guard

### A. Initial Sync Handshake When a New Teammate Joins

```mermaid
sequenceDiagram
    autonumber
    participant Host as Alice (Host · Has Full Room)
    participant Joiner as Bob (New Peer · Empty Y.Doc)

    Note over Host,Joiner: WebRTC DataChannel opens → room.onPeerJoin(bobPeerId) fires
    Host->>Joiner: [AES-GCM] MSG_SYNC · SyncStep1 (Alice's state vector)
    Host->>Joiner: [AES-GCM] MSG_AWARENESS (Alice's avatar & name)
    Host->>Joiner: [AES-GCM] MSG_QUERY_AWARENESS

    Joiner->>Host: [AES-GCM] MSG_AWARENESS (Bob's avatar & name)
    Joiner->>Host: [AES-GCM] MSG_SYNC · SyncStep1 (Bob's empty state vector)

    Note over Host: syncProtocol.readSyncMessage() computes minimal delta
    Host->>Joiner: [AES-GCM] MSG_SYNC · SyncStep2 (unicast to Bob: full room state)

    Note over Joiner: Applies update → initialized = true → Live board renders!
```

### B. Live Edit Propagation & Preventing Broadcast Loops

```mermaid
sequenceDiagram
    participant UI_A as Alice UI
    participant Doc_A as Alice Y.Doc + Provider
    participant Doc_B as Bob Y.Doc + Provider
    participant UI_B as Bob UI

    UI_A->>Doc_A: addCard() (origin = null)
    Note over Doc_A: handleDocUpdate fires:<br/>1) scheduleLocalSave() (400ms debounce)<br/>2) origin !== this → encrypt & broadcast
    Doc_A->>Doc_B: [AES-GCM] MSG_SYNC · Update (card delta)
    Note over Doc_B: handleIncomingFrame:<br/>1) decryptFrame()<br/>2) readSyncMessage(..., doc, origin=this)
    Note over Doc_B: handleDocUpdate fires:<br/>1) scheduleLocalSave()<br/>2) origin === this → STOP (no re-broadcast!)
    Doc_B->>UI_B: readSnapshot(doc) → React re-renders with Alice's card
```

<details>
<summary><strong>Deep Dive: Why Simultaneous Edits Never Conflict (CRDT)</strong></summary>

- Every peer’s `Y.Doc` has a unique numeric `clientID` and an incrementing logical clock.
- Concurrent mutations (two people posting cards, moving cards, casting votes, or toggling action items at the exact same millisecond) are encoded as commutative, idempotent CRDT operations keyed by `(clientID, clock)`.
- Even if WebRTC packets arrive out of order or after a brief disconnect, every browser deterministically converges to the exact same state without locks or a central server.

</details>

---

## 8. 6-Step Retrospective & Team Radar Interactive State Flow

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

## 9. Host Authority, No Self-Voting & Synced Timer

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

## 10. Refresh Resilience, Optional Relay & Ephemeral Lifecycle

<details>
<summary><strong>Deep Dive: Refresh Recovery (<code>sessionStorage</code>) & Teardown</strong></summary>

1. Every `Y.Doc` update schedules a **400ms debounced** `Y.encodeStateAsUpdate(doc)` save into `sessionStorage['openretro:doc:<roomId>']`.
2. If you press **Refresh (`F5`)**, the `EncryptedYjsProvider` constructor calls `restoreFromSessionStorage()` *before* connecting to peers — so even a solo host never loses their board on reload.
3. Clicking **Leave** calls `clearLocalSnapshot()` and `destroy()`, which broadcasts an Awareness removal (`removeAwarenessStates`) so your avatar disappears for teammates right away.
4. Closing the tab automatically destroys `sessionStorage`. Once the last participant leaves, **zero copies of the room exist anywhere**.

</details>

<details>
<summary><strong>Deep Dive: Zero-Server P2P vs. Optional Cloudflare Relay (<code>apps/relay</code>)</strong></summary>

| Dimension | Zero-Server P2P (GitHub Pages Default) | Optional Relay (`VITE_RELAY_URL` + `apps/relay`) |
| --- | --- | --- |
| Backend required | None ($0 GitHub Pages static site) | ~80-line Cloudflare Worker + Durable Object (Free Tier) |
| Data path | Direct browser-to-browser WebRTC DataChannels + `BroadcastChannel` | Fan-out over `wss://` port 443 (`RetroRoom` DO) |
| Encryption | AES-256-GCM (app layer) + DTLS (WebRTC) + password-protected Nostr signaling | AES-256-GCM (app layer) + TLS 1.3 (`wss://`) |
| Server visibility | No OpenRetro server exists | Blind relay: only sees opaque binary frames (max 256 KB, max 100 peers/room), stores nothing |
| Strict corporate VPN / symmetric NAT | May be blocked if UDP P2P is denied without TURN | ~99.9% reliable over standard HTTPS/WSS `:443` |

</details>

---

## 11. Source Code Map

| File | Responsibility |
| --- | --- |
| [`apps/web/src/App.tsx`](../apps/web/src/App.tsx) | Root shell, mandatory entry `NamePromptModal`, hash routing, room creation & bootstrap |
| [`apps/web/src/sync/crypto.ts`](../apps/web/src/sync/crypto.ts) | `roomId` / `AES-256-GCM` key generation, base64url helpers, `encryptFrame` / `decryptFrame` |
| [`apps/web/src/sync/provider.ts`](../apps/web/src/sync/provider.ts) | `EncryptedYjsProvider` (WebRTC `trystero` + `BroadcastChannel` + optional WS relay, anti-loop guard, `sessionStorage` backup) |
| [`apps/web/src/sync/useRoom.ts`](../apps/web/src/sync/useRoom.ts) | React hook binding `Y.Doc`, Awareness participant roster, and tab-scoped identity |
| [`apps/web/src/model/store.ts`](../apps/web/src/model/store.ts) | All CRDT mutations (`initRetroDoc`, `initRadarDoc`, `setFacilitator`, `isOwnVoteTarget`, `castVote`, grouping, timer, icebreaker, radar) |
| [`apps/web/src/model/types.ts`](../apps/web/src/model/types.ts) | TypeScript contracts for `RoomSnapshot`, `RetroCard`, `CardGroup`, `IcebreakerState`, and Radar models |
| [`apps/web/src/model/icebreakers.ts`](../apps/web/src/model/icebreakers.ts) | 2,500+ unique personal warm-up questions |
| [`apps/web/src/model/export.ts`](../apps/web/src/model/export.ts) | Client-side Markdown, CSV, JSON, and SVG exporters |
| [`apps/web/src/components/TopBar.tsx`](../apps/web/src/components/TopBar.tsx) | Connection dot, synced countdown timer, presence popover, host-only transfer, 6-step stepper |
| [`apps/web/src/components/RetroBoard.tsx`](../apps/web/src/components/RetroBoard.tsx) | All 6 interactive retrospective stages (Icebreaker, Comments, Drag-and-drop Group, Vote, Action Plan, Close/ROTI) |
| [`apps/web/src/components/RadarBoard.tsx`](../apps/web/src/components/RadarBoard.tsx) | Live Team Radar scoring controls and inline SVG spider chart |
| [`apps/relay/src/index.ts`](../apps/relay/src/index.ts) | Optional stateless Cloudflare Durable Object WebSocket relay |
