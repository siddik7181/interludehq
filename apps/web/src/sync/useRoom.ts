import { useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { EncryptedYjsProvider, type ConnectionStatus } from './provider';
import { readSnapshot } from '../model/store';
import type { Participant, RoomSnapshot } from '../model/types';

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
  let id = sessionStorage.getItem('openretro:uid');
  if (!id) {
    id = `u_${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem('openretro:uid', id);
  }
  let color = sessionStorage.getItem('openretro:ucolor');
  if (!color) {
    color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    sessionStorage.setItem('openretro:ucolor', color);
  }
  const name = sessionStorage.getItem('openretro:uname') || '';
  const avatarSeed = sessionStorage.getItem('openretro:uavatar') || '';
  return { id, name, color, avatarSeed };
}

export function saveLocalUserProfile(name: string, avatarSeed: string): void {
  sessionStorage.setItem('openretro:uname', name.trim());
  const cleanSeed = avatarSeed.trim();
  if (cleanSeed) {
    sessionStorage.setItem('openretro:uavatar', cleanSeed);
  } else {
    sessionStorage.removeItem('openretro:uavatar');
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

export function useRoom(
  roomId: string,
  keyString: string,
  user: LocalUser,
  onDocReady?: (doc: Y.Doc) => void,
) {
  const doc = useMemo(() => new Y.Doc(), [roomId]);
  const [snapshot, setSnapshot] = useState<RoomSnapshot>(() => readSnapshot(doc));
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const providerRef = useRef<EncryptedYjsProvider | null>(null);
  const onDocReadyRef = useRef(onDocReady);
  onDocReadyRef.current = onDocReady;

  useEffect(() => {
    const provider = new EncryptedYjsProvider({
      roomId,
      keyString,
      doc,
      onStatus: setStatus,
    });
    providerRef.current = provider;

    onDocReadyRef.current?.(doc);
    setSnapshot(readSnapshot(doc));

    const handleDocUpdate = () => {
      setSnapshot(readSnapshot(doc));
    };

    const syncParticipants = () => {
      const list: Participant[] = [];
      provider.awareness.getStates().forEach((state, clientId) => {
        const u = state?.user as
          | { id?: string; name?: string; color?: string; avatarSeed?: string }
          | undefined;
        if (u?.id && u?.name) {
          list.push({
            clientId,
            id: u.id,
            name: u.name,
            color: u.color || '#64748b',
            avatarSeed: u.avatarSeed,
          });
        }
      });
      setParticipants(list);
    };

    doc.on('update', handleDocUpdate);
    provider.awareness.on('change', syncParticipants);
    syncParticipants();

    return () => {
      doc.off('update', handleDocUpdate);
      provider.awareness.off('change', syncParticipants);
      provider.destroy();
      providerRef.current = null;
    };
  }, [doc, roomId, keyString]);

  useEffect(() => {
    const provider = providerRef.current;
    if (!provider || !user.name) return;
    provider.awareness.setLocalStateField('user', {
      id: user.id,
      name: user.name,
      color: user.color,
      avatarSeed: user.avatarSeed || user.name,
    });
  }, [user.id, user.name, user.color, user.avatarSeed, roomId]);

  const leaveRoom = () => {
    providerRef.current?.clearLocalSnapshot();
  };

  return { doc, snapshot, participants, status, leaveRoom };
}
