import { DurableObject } from 'cloudflare:workers';

export interface Env {
  ROOMS: DurableObjectNamespace<RetroRoom>;
  /** Optional comma-separated Origin allowlist for /ws connections (unset = allow all). */
  ALLOWED_ORIGINS?: string;
}

const ROOM_ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;
const MAX_FRAME_BYTES = 256 * 1024;
const MAX_PEERS_PER_ROOM = 100;

function normalizeOrigin(value: string): string {
  return value.trim().replace(/\/+$/, '').toLowerCase();
}

export function isOriginAllowed(origin: string | null, allowedOrigins?: string): boolean {
  if (!allowedOrigins) return true;
  const allowed = allowedOrigins
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
  if (allowed.length === 0) return true;
  if (!origin) return false;
  return allowed.includes(normalizeOrigin(origin));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return new Response('ok', {
        status: 200,
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    }

    const match = url.pathname.match(/^\/ws\/([^/]+)$/);
    if (!match) {
      return new Response('Not found', { status: 404 });
    }

    if (!isOriginAllowed(request.headers.get('Origin'), env.ALLOWED_ORIGINS)) {
      return new Response('Forbidden origin', { status: 403 });
    }

    const roomId = match[1];
    if (!ROOM_ID_RE.test(roomId)) {
      return new Response('Invalid room id', { status: 400 });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 });
    }

    const stub = env.ROOMS.get(env.ROOMS.idFromName(roomId));
    return stub.fetch(request);
  },
};

/**
 * Stateless fan-out relay for E2E-encrypted Yjs binary frames.
 * Stores nothing; relies on Cloudflare WebSocket Hibernation so idle rooms cost $0.
 */
export class RetroRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Reply to client keepalive pings at Cloudflare's edge without waking the Durable Object.
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(_request: Request): Promise<Response> {
    if (this.ctx.getWebSockets().length >= MAX_PEERS_PER_ROOM) {
      return new Response('Room is full', { status: 429 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): void {
    // Only relay opaque binary frames (encrypted Yjs updates & awareness).
    if (!(message instanceof ArrayBuffer)) return;
    if (message.byteLength === 0 || message.byteLength > MAX_FRAME_BYTES) return;

    for (const peer of this.ctx.getWebSockets()) {
      if (peer === ws) continue;
      try {
        peer.send(message);
      } catch {
        try {
          peer.close(1011, 'Send failed');
        } catch {
          // Ignore already-closed sockets.
        }
      }
    }
  }

  webSocketClose(ws: WebSocket, code: number, reason: string): void {
    try {
      ws.close(code, reason);
    } catch {
      // Ignore already-closed sockets.
    }
  }

  webSocketError(ws: WebSocket): void {
    try {
      ws.close(1011, 'WebSocket error');
    } catch {
      // Ignore already-closed sockets.
    }
  }
}
