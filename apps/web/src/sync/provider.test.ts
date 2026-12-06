import { describe, it, expect } from 'vitest';
import { resolveWsUrl } from './provider';

describe('resolveWsUrl', () => {
  it('normalizes https/http relay URLs and trailing slashes to WebSocket URLs', () => {
    expect(resolveWsUrl('room_123456', 'https://openretro-relay.example.workers.dev/')).toBe(
      'wss://openretro-relay.example.workers.dev/ws/room_123456',
    );
    expect(resolveWsUrl('room_123456', 'http://localhost:8787///')).toBe(
      'ws://localhost:8787/ws/room_123456',
    );
    expect(resolveWsUrl('room_123456', '  wss://relay.openretro.dev  ')).toBe(
      'wss://relay.openretro.dev/ws/room_123456',
    );
  });

  it('returns null outside localhost when relay URL is empty', () => {
    expect(resolveWsUrl('room_123456', '   ')).toBeNull();
  });
});
