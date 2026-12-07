import { describe, expect, it } from 'vitest';
import {
  MAX_RECENT_ROOMS,
  clearRecentRooms,
  formatRelativeTime,
  loadRecentRooms,
  recordRecentRoom,
  removeRecentRoom,
} from './recentRooms';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => Array.from(map.keys())[index] ?? null,
    removeItem: (key) => {
      map.delete(key);
    },
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

const VALID_KEY = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdef0123456789_';

describe('recentRooms', () => {
  it('records, deduplicates, updates timestamps, and caps at MAX_RECENT_ROOMS', () => {
    const storage = createMemoryStorage();

    for (let i = 0; i < MAX_RECENT_ROOMS + 3; i++) {
      recordRecentRoom(
        {
          roomId: `room_000${i}`,
          keyString: VALID_KEY,
          title: `Sprint ${i}`,
          mode: i % 2 === 0 ? 'retro' : 'radar',
          lastVisitedAt: 1000 + i * 10,
        },
        storage,
      );
    }

    const afterCap = loadRecentRooms(storage);
    expect(afterCap).toHaveLength(MAX_RECENT_ROOMS);
    expect(afterCap[0].roomId).toBe(`room_000${MAX_RECENT_ROOMS + 2}`);

    // Re-visiting an existing room promotes it to the top with its new title without duplicating.
    const updated = recordRecentRoom(
      {
        roomId: `room_000${MAX_RECENT_ROOMS}`,
        keyString: VALID_KEY,
        title: 'Renamed Retro',
        mode: 'retro',
        lastVisitedAt: 99999,
      },
      storage,
    );
    expect(updated).toHaveLength(MAX_RECENT_ROOMS);
    expect(updated[0].roomId).toBe(`room_000${MAX_RECENT_ROOMS}`);
    expect(updated[0].title).toBe('Renamed Retro');
  });

  it('ignores malformed roomIds, keys, or corrupt storage entries', () => {
    const storage = createMemoryStorage();
    storage.setItem('interlude:recent-rooms', '{not valid json');
    expect(loadRecentRooms(storage)).toEqual([]);

    recordRecentRoom(
      { roomId: 'bad', keyString: VALID_KEY, title: 'Too short', mode: 'retro' },
      storage,
    );
    recordRecentRoom(
      { roomId: 'room_valid1', keyString: 'short', title: 'Bad key', mode: 'retro' },
      storage,
    );
    expect(loadRecentRooms(storage)).toEqual([]);
  });

  it('removes a single room and clears all rooms cleanly', () => {
    const storage = createMemoryStorage();
    recordRecentRoom(
      { roomId: 'room_alpha1', keyString: VALID_KEY, title: 'Alpha', mode: 'retro', lastVisitedAt: 10 },
      storage,
    );
    recordRecentRoom(
      { roomId: 'room_beta22', keyString: VALID_KEY, title: 'Beta', mode: 'radar', lastVisitedAt: 20 },
      storage,
    );

    const remaining = removeRecentRoom('room_alpha1', storage);
    expect(remaining.map((r) => r.roomId)).toEqual(['room_beta22']);

    clearRecentRooms(storage);
    expect(loadRecentRooms(storage)).toEqual([]);
    expect(storage.getItem('interlude:recent-rooms')).toBeNull();
  });

  it('formats relative timestamps clearly', () => {
    const now = 1_700_000_000_000;
    expect(formatRelativeTime(now - 20_000, now)).toBe('Just now');
    expect(formatRelativeTime(now - 5 * 60_000, now)).toBe('5m ago');
    expect(formatRelativeTime(now - 3 * 3600_000, now)).toBe('3h ago');
    expect(formatRelativeTime(now - 24 * 3600_000, now)).toBe('Yesterday');
    expect(formatRelativeTime(now - 4 * 24 * 3600_000, now)).toBe('4d ago');
  });
});
