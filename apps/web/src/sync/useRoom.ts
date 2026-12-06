import { useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { EncryptedYjsProvider, type ConnectionStatus } from './provider';
import { readSnapshot, syncUserAvatarInDoc } from '../model/store';
import type { Participant, RoomSnapshot } from '../model/types';
import {
  collectTakenAvatarSignatures,
  dedupeParticipantAvatars,
  generateRandomAvatarSeed,
  getEffectiveAvatarSeed,
  resolveLocalAvatarCollision,
  type HistoricalAvatar,
} from '../components/ui/UserAvatar';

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

export function useRoom(
  roomId: string,
  keyString: string,
  user: LocalUser,
  onDocReady?: (doc: Y.Doc) => void,
  onAvatarResolved?: (nextSeed: string) => void,
) {
  const doc = useMemo(() => new Y.Doc(), [roomId]);
  const [snapshot, setSnapshot] = useState<RoomSnapshot>(() => readSnapshot(doc));
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const providerRef = useRef<EncryptedYjsProvider | null>(null);
  const onDocReadyRef = useRef(onDocReady);
  onDocReadyRef.current = onDocReady;
  const onAvatarResolvedRef = useRef(onAvatarResolved);
  onAvatarResolvedRef.current = onAvatarResolved;
  const avatarClaimRef = useRef<{ roomId: string; seed: string; claimedAt: number }>({
    roomId,
    seed: getEffectiveAvatarSeed(user.name, user.avatarSeed),
    claimedAt: Date.now(),
  });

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
          | {
              id?: string;
              name?: string;
              color?: string;
              avatarSeed?: string;
              avatarClaimedAt?: number;
            }
          | undefined;
        if (u?.id && u?.name) {
          list.push({
            clientId,
            id: u.id,
            name: u.name,
            color: u.color || '#64748b',
            avatarSeed: u.avatarSeed,
            avatarClaimedAt:
              typeof u.avatarClaimedAt === 'number' ? u.avatarClaimedAt : undefined,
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
    const effectiveSeed = getEffectiveAvatarSeed(user.name, user.avatarSeed);
    if (
      avatarClaimRef.current.roomId !== roomId ||
      avatarClaimRef.current.seed !== effectiveSeed
    ) {
      avatarClaimRef.current = {
        roomId,
        seed: effectiveSeed,
        claimedAt: Date.now(),
      };
    }
    provider.awareness.setLocalStateField('user', {
      id: user.id,
      name: user.name,
      color: user.color,
      avatarSeed: effectiveSeed,
      avatarClaimedAt: avatarClaimRef.current.claimedAt,
    });
  }, [user.id, user.name, user.color, user.avatarSeed, roomId]);

  const historicalAvatars = useMemo<HistoricalAvatar[]>(() => {
    const list: HistoricalAvatar[] = snapshot.cards.map((card) => ({
      userId: card.authorId,
      name: card.authorName,
      avatarSeed: card.authorAvatarSeed,
    }));
    if (snapshot.icebreaker.speakerId && snapshot.icebreaker.speakerName) {
      list.push({
        userId: snapshot.icebreaker.speakerId,
        name: snapshot.icebreaker.speakerName,
        avatarSeed: snapshot.icebreaker.speakerAvatarSeed,
      });
    }
    return list;
  }, [
    snapshot.cards,
    snapshot.icebreaker.speakerId,
    snapshot.icebreaker.speakerName,
    snapshot.icebreaker.speakerAvatarSeed,
  ]);

  const uniqueParticipants = useMemo(
    () => dedupeParticipantAvatars(participants, historicalAvatars),
    [participants, historicalAvatars],
  );

  const takenAvatarSignatures = useMemo(
    () =>
      collectTakenAvatarSignatures({
        participants: uniqueParticipants,
        localClientId: doc.clientID,
        localUserId: user.id,
        historicalAvatars,
      }),
    [uniqueParticipants, doc.clientID, user.id, historicalAvatars],
  );

  useEffect(() => {
    if (!user.name) return;
    const effectiveSeed = getEffectiveAvatarSeed(user.name, user.avatarSeed);
    const claimedAt =
      avatarClaimRef.current.roomId === roomId && avatarClaimRef.current.seed === effectiveSeed
        ? avatarClaimRef.current.claimedAt
        : Date.now();
    const resolved = resolveLocalAvatarCollision({
      participants,
      localClientId: doc.clientID,
      localUserId: user.id,
      localName: user.name,
      localAvatarSeed: effectiveSeed,
      localClaimedAt: claimedAt,
      historicalAvatars,
    });
    if (resolved && resolved !== effectiveSeed) {
      onAvatarResolvedRef.current?.(resolved);
    }
  }, [participants, historicalAvatars, doc.clientID, roomId, user.id, user.name, user.avatarSeed]);

  useEffect(() => {
    if (!snapshot.initialized || !user.name) return;
    const effectiveSeed = getEffectiveAvatarSeed(user.name, user.avatarSeed);
    syncUserAvatarInDoc(doc, user.id, effectiveSeed);
  }, [doc, snapshot.initialized, user.id, user.name, user.avatarSeed]);

  const leaveRoom = () => {
    providerRef.current?.clearLocalSnapshot();
  };

  return {
    doc,
    snapshot,
    participants: uniqueParticipants,
    status,
    takenAvatarSignatures,
    leaveRoom,
  };
}
