import * as Y from 'yjs';
import * as encoding from 'lib0/encoding';
import * as decoding from 'lib0/decoding';
import * as syncProtocol from 'y-protocols/sync';
import {
  Awareness,
  encodeAwarenessUpdate,
  applyAwarenessUpdate,
  removeAwarenessStates,
} from 'y-protocols/awareness';
import type { MessageAction, Room } from 'trystero';
import { decryptFrame, encryptFrame, fromBase64Url, importRoomKey, toBase64Url } from './crypto';

const MSG_SYNC = 0;
const MSG_AWARENESS = 1;
const MSG_QUERY_AWARENESS = 2;

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

export interface EncryptedProviderOptions {
  roomId: string;
  keyString: string;
  doc: Y.Doc;
  relayUrl?: string;
  onStatus?: (status: ConnectionStatus) => void;
  onPendingEdits?: (count: number) => void;
  onBrowserOffline?: (offline: boolean) => void;
}

export function resolveWsUrl(roomId: string, relayUrl?: string): string | null {
  const base = (relayUrl ?? (import.meta.env?.VITE_RELAY_URL as string | undefined))?.trim();
  if (base) {
    const normalized = base
      .replace(/^https:\/\//i, 'wss://')
      .replace(/^http:\/\//i, 'ws://')
      .replace(/\/+$/, '');
    return `${normalized}/ws/${encodeURIComponent(roomId)}`;
  }
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (host === 'localhost' || host === '127.0.0.1') {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws/${encodeURIComponent(roomId)}`;
  }
  return null;
}

const WS_KEEPALIVE_MS = 25_000;

export class EncryptedYjsProvider {
  readonly doc: Y.Doc;
  readonly awareness: Awareness;
  private readonly roomId: string;
  private readonly keyString: string;
  private readonly wsUrl: string | null;
  private readonly onStatus?: (status: ConnectionStatus) => void;
  private readonly onPendingEdits?: (count: number) => void;
  private readonly onBrowserOffline?: (offline: boolean) => void;

  private cryptoKey: CryptoKey | null = null;
  private ws: WebSocket | null = null;
  private p2pRoom: Room | null = null;
  private p2pAction: MessageAction<Uint8Array> | null = null;
  private bc: BroadcastChannel | null = null;
  private destroyed = false;
  private currentStatus: ConnectionStatus = 'connecting';
  private pendingEdits = 0;
  private reconnectDelay = 500;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private saveTimer: number | null = null;

  constructor(opts: EncryptedProviderOptions) {
    this.doc = opts.doc;
    this.awareness = new Awareness(opts.doc);
    this.roomId = opts.roomId;
    this.keyString = opts.keyString;
    this.wsUrl = resolveWsUrl(opts.roomId, opts.relayUrl);
    this.onStatus = opts.onStatus;
    this.onPendingEdits = opts.onPendingEdits;
    this.onBrowserOffline = opts.onBrowserOffline;

    this.restoreFromSessionStorage();
    this.doc.on('update', this.handleDocUpdate);
    this.awareness.on('update', this.handleAwarenessUpdate);
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', this.handleBeforeUnload);
      window.addEventListener('online', this.handleBrowserOnline);
      window.addEventListener('offline', this.handleBrowserOffline);
    }

    if (this.isBrowserOffline()) {
      this.onBrowserOffline?.(true);
      this.emitStatus('disconnected');
    }

    void this.init();
  }

  private isBrowserOffline(): boolean {
    return typeof navigator !== 'undefined' && navigator.onLine === false;
  }

  private isTransportOpen(): boolean {
    if (this.isBrowserOffline()) return false;
    if (this.wsUrl) {
      return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
    }
    return this.currentStatus === 'connected';
  }

  private emitStatus(status: ConnectionStatus): void {
    this.currentStatus = status;
    this.onStatus?.(status);
  }

  private setPendingEdits(count: number): void {
    if (this.pendingEdits === count) return;
    this.pendingEdits = count;
    this.onPendingEdits?.(count);
  }

  private get storageKey(): string {
    return `interlude:doc:${this.roomId}`;
  }

  private restoreFromSessionStorage(): void {
    try {
      const saved = sessionStorage.getItem(this.storageKey);
      if (saved) {
        Y.applyUpdate(this.doc, fromBase64Url(saved), 'local-restore');
      }
    } catch {
      // Ignore corrupt local snapshot.
    }
  }

  private scheduleLocalSave(): void {
    if (this.saveTimer !== null || typeof window === 'undefined') return;
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      try {
        const snapshot = Y.encodeStateAsUpdate(this.doc);
        sessionStorage.setItem(this.storageKey, toBase64Url(snapshot));
      } catch {
        // Ignore quota errors.
      }
    }, 400);
  }

  clearLocalSnapshot(): void {
    try {
      sessionStorage.removeItem(this.storageKey);
    } catch {
      // Ignore storage errors.
    }
  }

  reconnectNow(): void {
    if (this.destroyed || !this.cryptoKey || this.isBrowserOffline()) return;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectDelay = 500;
    if (this.wsUrl) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) return;
      if (this.ws) {
        const stale = this.ws;
        this.ws = null;
        stale.close();
      }
      this.connectWebSocket(this.wsUrl);
    } else if (this.currentStatus !== 'connected') {
      void this.connectP2P();
    }
  }

  private async init(): Promise<void> {
    try {
      this.cryptoKey = await importRoomKey(this.keyString);
      if (!this.destroyed) {
        this.connect();
      }
    } catch {
      this.emitStatus('error');
    }
  }

  private connect(): void {
    if (this.destroyed || !this.cryptoKey) return;
    if (this.isBrowserOffline()) {
      this.emitStatus('disconnected');
      return;
    }
    if (this.wsUrl) {
      this.connectWebSocket(this.wsUrl);
    } else {
      void this.connectP2P();
    }
  }

  private sendInitialSync(targetPeerId?: string): void {
    // Request missing updates from peers in the room.
    const syncEncoder = encoding.createEncoder();
    encoding.writeVarUint(syncEncoder, MSG_SYNC);
    syncProtocol.writeSyncStep1(syncEncoder, this.doc);
    void this.sendEncrypted(encoding.toUint8Array(syncEncoder), targetPeerId);

    // Push local state on reconnect/reload so peers receive any offline edits immediately.
    if (this.doc.store.clients.size > 0) {
      const pendingBeforePush = this.pendingEdits;
      const updateEncoder = encoding.createEncoder();
      encoding.writeVarUint(updateEncoder, MSG_SYNC);
      syncProtocol.writeUpdate(updateEncoder, Y.encodeStateAsUpdate(this.doc));
      void this.sendEncrypted(encoding.toUint8Array(updateEncoder), targetPeerId).then((sent) => {
        if (sent && !this.destroyed && this.pendingEdits <= pendingBeforePush) {
          this.setPendingEdits(0);
        }
      });
    } else if (this.isTransportOpen()) {
      this.setPendingEdits(0);
    }

    // Broadcast our own awareness and ask peers for theirs.
    const awarenessEncoder = encoding.createEncoder();
    encoding.writeVarUint(awarenessEncoder, MSG_AWARENESS);
    encoding.writeVarUint8Array(
      awarenessEncoder,
      encodeAwarenessUpdate(this.awareness, [this.doc.clientID]),
    );
    void this.sendEncrypted(encoding.toUint8Array(awarenessEncoder), targetPeerId);

    const queryEncoder = encoding.createEncoder();
    encoding.writeVarUint(queryEncoder, MSG_QUERY_AWARENESS);
    void this.sendEncrypted(encoding.toUint8Array(queryEncoder), targetPeerId);
  }

  private clearPingTimer(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private connectWebSocket(wsUrl: string): void {
    if (this.destroyed || !this.cryptoKey) return;
    this.emitStatus('connecting');

    const ws = new WebSocket(wsUrl);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = () => {
      if (this.destroyed || this.ws !== ws) return;
      this.reconnectDelay = 500;
      this.emitStatus('connected');
      this.sendInitialSync();
      this.clearPingTimer();
      this.pingTimer = window.setInterval(() => {
        if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
          ws.send('ping');
        }
      }, WS_KEEPALIVE_MS);
    };

    ws.onmessage = (event) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      void this.handleIncomingFrame(new Uint8Array(event.data));
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
        this.clearPingTimer();
      }
      if (this.destroyed) return;
      this.emitStatus('disconnected');
      if (!this.isBrowserOffline()) {
        this.scheduleReconnect();
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  private async connectP2P(): Promise<void> {
    if (this.destroyed || !this.cryptoKey) return;
    this.emitStatus('connecting');

    // Instant same-browser multi-tab sync without waiting for ICE.
    if (!this.bc && typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`interlude:p2p:${this.roomId}`);
      bc.onmessage = (event: MessageEvent) => {
        if (event.data instanceof Uint8Array) {
          void this.handleIncomingFrame(event.data);
        } else if (event.data instanceof ArrayBuffer) {
          void this.handleIncomingFrame(new Uint8Array(event.data));
        }
      };
      this.bc = bc;
      this.sendInitialSync();
    }

    // Lazy-load WebRTC/Nostr signaling only when no relay URL is configured.
    let joinRoom: typeof import('trystero').joinRoom;
    try {
      ({ joinRoom } = await import('trystero'));
    } catch {
      if (!this.destroyed) this.emitStatus('error');
      return;
    }
    if (this.destroyed || !this.cryptoKey || this.isBrowserOffline()) return;

    void this.p2pRoom?.leave();
    const room = joinRoom(
      {
        appId: 'interlude-v1',
        password: this.keyString,
        relayConfig: { warnOnRelayFailure: false },
      },
      this.roomId,
    );
    this.p2pRoom = room;

    const action = room.makeAction<Uint8Array>('y');
    this.p2pAction = action;

    action.onMessage((data, ctx) => {
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data as ArrayBuffer);
      void this.handleIncomingFrame(bytes, ctx.peerId);
    });

    room.onPeerJoin(({ peerId }) => {
      if (this.destroyed) return;
      this.sendInitialSync(peerId);
    });

    room.ready
      .then(() => {
        if (this.destroyed || this.p2pRoom !== room) return;
        this.emitStatus('connected');
        this.sendInitialSync();
      })
      .catch(() => {
        if (this.destroyed || this.p2pRoom !== room) return;
        this.emitStatus('error');
      });
  }

  private scheduleReconnect(): void {
    if (this.destroyed || this.reconnectTimer !== null || this.isBrowserOffline()) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, 5000);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private async sendEncrypted(payload: Uint8Array, targetPeerId?: string): Promise<boolean> {
    if (!this.cryptoKey || this.destroyed) return false;
    if (this.wsUrl) {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
      try {
        const frame = await encryptFrame(this.cryptoKey, payload);
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(frame);
          return true;
        }
      } catch {
        // Drop failed frame; next sync step reconciles state.
      }
      return false;
    }

    try {
      const frame = await encryptFrame(this.cryptoKey, payload);
      if (this.destroyed) return false;
      if (!targetPeerId && this.bc) {
        this.bc.postMessage(frame);
      }
      if (this.p2pAction) {
        void this.p2pAction
          .send(frame, targetPeerId ? { target: targetPeerId } : undefined)
          .catch(() => {
            // Peer may have disconnected mid-send.
          });
      }
      return this.currentStatus === 'connected';
    } catch {
      // Drop failed frame; next sync step reconciles state.
      return false;
    }
  }

  private async handleIncomingFrame(frame: Uint8Array, fromPeerId?: string): Promise<void> {
    if (!this.cryptoKey || this.destroyed) return;
    let plaintext: Uint8Array;
    try {
      plaintext = await decryptFrame(this.cryptoKey, frame);
    } catch {
      // Ignore frames encrypted with a wrong/tampered key.
      return;
    }

    const decoder = decoding.createDecoder(plaintext);
    const msgType = decoding.readVarUint(decoder);

    if (msgType === MSG_SYNC) {
      const replyEncoder = encoding.createEncoder();
      encoding.writeVarUint(replyEncoder, MSG_SYNC);
      syncProtocol.readSyncMessage(decoder, replyEncoder, this.doc, this);
      if (encoding.length(replyEncoder) > 1) {
        void this.sendEncrypted(encoding.toUint8Array(replyEncoder), fromPeerId);
      }
    } else if (msgType === MSG_AWARENESS) {
      const update = decoding.readVarUint8Array(decoder);
      applyAwarenessUpdate(this.awareness, update, this);
    } else if (msgType === MSG_QUERY_AWARENESS) {
      const encoder = encoding.createEncoder();
      encoding.writeVarUint(encoder, MSG_AWARENESS);
      encoding.writeVarUint8Array(
        encoder,
        encodeAwarenessUpdate(this.awareness, [this.doc.clientID]),
      );
      void this.sendEncrypted(encoding.toUint8Array(encoder), fromPeerId);
    }
  }

  private handleDocUpdate = (update: Uint8Array, origin: unknown): void => {
    this.scheduleLocalSave();
    if (origin === this) return;
    if (origin === 'local-restore') return;
    if (!this.isTransportOpen()) {
      this.setPendingEdits(this.pendingEdits + 1);
      return;
    }
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    void this.sendEncrypted(encoding.toUint8Array(encoder)).then((sent) => {
      if (!sent && !this.destroyed) {
        this.setPendingEdits(this.pendingEdits + 1);
      }
    });
  };

  private handleAwarenessUpdate = (
    { added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
    origin: unknown,
  ): void => {
    if (origin === this) return;
    const changed = added.concat(updated, removed);
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_AWARENESS);
    encoding.writeVarUint8Array(encoder, encodeAwarenessUpdate(this.awareness, changed));
    void this.sendEncrypted(encoding.toUint8Array(encoder));
  };

  private handleBrowserOffline = (): void => {
    if (this.destroyed) return;
    this.onBrowserOffline?.(true);
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.clearPingTimer();
    if (this.ws) {
      const stale = this.ws;
      this.ws = null;
      stale.close();
    }
    this.emitStatus('disconnected');
  };

  private handleBrowserOnline = (): void => {
    if (this.destroyed) return;
    this.onBrowserOffline?.(false);
    this.reconnectNow();
  };

  private handleBeforeUnload = (): void => {
    removeAwarenessStates(this.awareness, [this.doc.clientID], 'window-unload');
  };

  destroy(): void {
    this.destroyed = true;
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
      window.removeEventListener('online', this.handleBrowserOnline);
      window.removeEventListener('offline', this.handleBrowserOffline);
    }
    this.doc.off('update', this.handleDocUpdate);
    this.awareness.off('update', this.handleAwarenessUpdate);
    removeAwarenessStates(this.awareness, [this.doc.clientID], 'destroy');
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    this.clearPingTimer();
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.ws?.close();
    this.ws = null;
    this.bc?.close();
    this.bc = null;
    void this.p2pRoom?.leave();
    this.p2pRoom = null;
    this.p2pAction = null;
    this.awareness.destroy();
  }
}
