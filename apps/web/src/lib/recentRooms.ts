import { MAX_TITLE_LENGTH, type SessionMode } from '../model/types';

export interface RecentRoom {
  roomId: string;
  keyString: string;
  title: string;
  mode: SessionMode;
  lastVisitedAt: number;
}

const STORAGE_KEY = 'interlude:recent-rooms';
export const MAX_RECENT_ROOMS = 8;

const ROOM_ID_RE = /^[a-zA-Z0-9_-]{6,64}$/;
const KEY_RE = /^[a-zA-Z0-9_-]{32,128}$/;

function isValidRecentRoom(value: unknown): value is RecentRoom {
  if (!value || typeof value !== 'object') return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.roomId === 'string' &&
    ROOM_ID_RE.test(r.roomId) &&
    typeof r.keyString === 'string' &&
    KEY_RE.test(r.keyString) &&
    typeof r.title === 'string' &&
    r.title.trim().length > 0 &&
    (r.mode === 'retro' || r.mode === 'radar') &&
    typeof r.lastVisitedAt === 'number' &&
    Number.isFinite(r.lastVisitedAt)
  );
}

function getStorage(storage?: Storage): Storage | null {
  if (storage) return storage;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadRecentRooms(storage?: Storage): RecentRoom[] {
  const store = getStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const valid: RecentRoom[] = [];
    for (const item of parsed) {
      if (!isValidRecentRoom(item) || seen.has(item.roomId)) continue;
      seen.add(item.roomId);
      valid.push({
        roomId: item.roomId,
        keyString: item.keyString,
        title: item.title.trim().slice(0, MAX_TITLE_LENGTH),
        mode: item.mode,
        lastVisitedAt: item.lastVisitedAt,
      });
    }
    return valid
      .sort((a, b) => b.lastVisitedAt - a.lastVisitedAt)
      .slice(0, MAX_RECENT_ROOMS);
  } catch {
    return [];
  }
}

function writeRecentRooms(rooms: RecentRoom[], storage?: Storage): void {
  const store = getStorage(storage);
  if (!store) return;
  try {
    if (rooms.length === 0) {
      store.removeItem(STORAGE_KEY);
    } else {
      store.setItem(STORAGE_KEY, JSON.stringify(rooms));
    }
  } catch {
    // Ignore private-mode / quota errors.
  }
}

export function recordRecentRoom(
  entry: Omit<RecentRoom, 'lastVisitedAt'> & { lastVisitedAt?: number },
  storage?: Storage,
): RecentRoom[] {
  const cleanTitle = entry.title.trim().slice(0, MAX_TITLE_LENGTH);
  if (
    !ROOM_ID_RE.test(entry.roomId) ||
    !KEY_RE.test(entry.keyString) ||
    !cleanTitle ||
    (entry.mode !== 'retro' && entry.mode !== 'radar')
  ) {
    return loadRecentRooms(storage);
  }

  const nextEntry: RecentRoom = {
    roomId: entry.roomId,
    keyString: entry.keyString,
    title: cleanTitle,
    mode: entry.mode,
    lastVisitedAt: entry.lastVisitedAt ?? Date.now(),
  };

  const existing = loadRecentRooms(storage).filter((r) => r.roomId !== entry.roomId);
  const updated = [nextEntry, ...existing]
    .sort((a, b) => b.lastVisitedAt - a.lastVisitedAt)
    .slice(0, MAX_RECENT_ROOMS);

  writeRecentRooms(updated, storage);
  return updated;
}

export function removeRecentRoom(roomId: string, storage?: Storage): RecentRoom[] {
  const updated = loadRecentRooms(storage).filter((r) => r.roomId !== roomId);
  writeRecentRooms(updated, storage);
  return updated;
}

export function clearRecentRooms(storage?: Storage): void {
  writeRecentRooms([], storage);
}

export function formatRelativeTime(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
