import { generateRandomAvatarSeed } from '../components/ui/UserAvatar';

const AVATAR_COLORS = [
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#f97316',
  '#14b8a6',
  '#6366f1',
];

export interface LocalUser {
  id: string;
  name: string;
  color: string;
  avatarSeed: string;
}

export function loadLocalUser(): LocalUser {
  let id = sessionStorage.getItem('interlude:uid');
  if (!id) {
    id = `u_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem('interlude:uid', id);
  }
  let color = sessionStorage.getItem('interlude:ucolor');
  if (!color) {
    color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    sessionStorage.setItem('interlude:ucolor', color);
  }
  const name = sessionStorage.getItem('interlude:uname') || '';
  let avatarSeed = sessionStorage.getItem('interlude:uavatar') || '';
  if (!avatarSeed) {
    avatarSeed = generateRandomAvatarSeed();
    sessionStorage.setItem('interlude:uavatar', avatarSeed);
  }
  return { id, name, color, avatarSeed };
}

export function saveLocalUserProfile(name: string, avatarSeed: string): void {
  sessionStorage.setItem('interlude:uname', name.trim());
  const cleanSeed = avatarSeed.trim();
  if (cleanSeed) {
    sessionStorage.setItem('interlude:uavatar', cleanSeed);
  } else {
    sessionStorage.removeItem('interlude:uavatar');
  }
}

export interface ParsedRoomHash {
  roomId: string;
  keyString: string;
}

export function parseRoomHash(hash: string): ParsedRoomHash | null {
  // Expected format: #/room/<roomId>#<key>
  const match = hash.match(/^#\/room\/([a-zA-Z0-9_-]{6,64})#([a-zA-Z0-9_-]{32,128})$/);
  if (!match) return null;
  return { roomId: match[1], keyString: match[2] };
}

export function buildRoomHash(roomId: string, keyString: string): string {
  return `#/room/${roomId}#${keyString}`;
}
