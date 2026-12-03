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
}

function resolveWsUrl(roomId: string, relayUrl?: string): string {
  const base = relayUrl || (import.meta.env?.VITE_RELAY_URL as string | undefined);
  if (base) {
    const trimmed = base.replace(/\/$/, '');
    return `${trimmed}/ws/${encodeURIComponent(roomId)}`;
  }
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/${encodeURIComponent(roomId)}`;
}

export class EncryptedYjsProvider {
  readonly doc: Y.Doc;
  readonly awareness: Awareness;
  private readonly roomId: string;
  private readonly keyString: string;
  private readonly wsUrl: string;
  private readonly onStatus?: (status: ConnectionStatus) => void;

  private cryptoKey: CryptoKey | null = null;
  private ws: WebSocket | null = null;
  private destroyed = false;
  private reconnectDelay = 500;
  private reconnectTimer: number | null = null;
  private saveTimer: number | null = null;

  constructor(opts: EncryptedProviderOptions) {
    this.doc = opts.doc;
    this.awareness = new Awareness(opts.doc);
    this.roomId = opts.roomId;
    this.keyString = opts.keyString;
    this.wsUrl = resolveWsUrl(opts.roomId, opts.relayUrl);
    this.onStatus = opts.onStatus;

    this.restoreFromSessionStorage();
    this.doc.on('update', this.handleDocUpdate);
    this.awareness.on('update', this.handleAwarenessUpdate);
    window.addEventListener('beforeunload', this.handleBeforeUnload);

    void this.init();
  }

  private get storageKey(): string {
    return `openretro:doc:${this.roomId}`;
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
    if (this.saveTimer !== null) return;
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

  private async init(): Promise<void> {
    try {
      this.cryptoKey = await importRoomKey(this.keyString);
      if (!this.destroyed) {
        this.connect();
      }
    } catch {
      this.onStatus?.('error');
    }
  }

  private connect(): void {
    if (this.destroyed || !this.cryptoKey) return;
    this.onStatus?.('connecting');

    const ws = new WebSocket(this.wsUrl);
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = () => {
      if (this.destroyed || this.ws !== ws) return;
      this.reconnectDelay = 500;
      this.onStatus?.('connected');

      // Request missing updates from peers in the room.
      const syncEncoder = encoding.createEncoder();
      encoding.writeVarUint(syncEncoder, MSG_SYNC);
      syncProtocol.writeSyncStep1(syncEncoder, this.doc);
      void this.sendEncrypted(encoding.toUint8Array(syncEncoder));

      // Broadcast our own awareness and ask peers for theirs.
      const awarenessEncoder = encoding.createEncoder();
      encoding.writeVarUint(awarenessEncoder, MSG_AWARENESS);
      encoding.writeVarUint8Array(
        awarenessEncoder,
        encodeAwarenessUpdate(this.awareness, [this.doc.clientID]),
      );
      void this.sendEncrypted(encoding.toUint8Array(awarenessEncoder));

      const queryEncoder = encoding.createEncoder();
      encoding.writeVarUint(queryEncoder, MSG_QUERY_AWARENESS);
      void this.sendEncrypted(encoding.toUint8Array(queryEncoder));
    };

    ws.onmessage = (event) => {
      if (!(event.data instanceof ArrayBuffer)) return;
      void this.handleIncomingFrame(new Uint8Array(event.data));
    };

    ws.onclose = () => {
      if (this.ws === ws) {
        this.ws = null;
      }
      if (this.destroyed) return;
      this.onStatus?.('disconnected');
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  private scheduleReconnect(): void {
    if (this.destroyed || this.reconnectTimer !== null) return;
    const delay = this.reconnectDelay;
    this.reconnectDelay = Math.min(this.reconnectDelay * 2, 5000);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  private async sendEncrypted(payload: Uint8Array): Promise<void> {
    if (!this.cryptoKey || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      const frame = await encryptFrame(this.cryptoKey, payload);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(frame);
      }
    } catch {
      // Drop failed frame; next sync step reconciles state.
    }
  }

  private async handleIncomingFrame(frame: Uint8Array): Promise<void> {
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
        void this.sendEncrypted(encoding.toUint8Array(replyEncoder));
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
      void this.sendEncrypted(encoding.toUint8Array(encoder));
    }
  }

  private handleDocUpdate = (update: Uint8Array, origin: unknown): void => {
    this.scheduleLocalSave();
    if (origin === this) return;
    const encoder = encoding.createEncoder();
    encoding.writeVarUint(encoder, MSG_SYNC);
    syncProtocol.writeUpdate(encoder, update);
    void this.sendEncrypted(encoding.toUint8Array(encoder));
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

  private handleBeforeUnload = (): void => {
    removeAwarenessStates(this.awareness, [this.doc.clientID], 'window-unload');
  };

  destroy(): void {
    this.destroyed = true;
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
    this.doc.off('update', this.handleDocUpdate);
    this.awareness.off('update', this.handleAwarenessUpdate);
    removeAwarenessStates(this.awareness, [this.doc.clientID], 'destroy');
    if (this.reconnectTimer !== null) clearTimeout(this.reconnectTimer);
    if (this.saveTimer !== null) clearTimeout(this.saveTimer);
    this.ws?.close();
    this.ws = null;
    this.awareness.destroy();
  }
}
