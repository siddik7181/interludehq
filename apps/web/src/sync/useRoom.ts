import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as Y from 'yjs';
import { EncryptedYjsProvider, type ConnectionStatus } from './provider';
import {
  buildRoomHash,
  loadLocalUser,
  parseRoomHash,
  saveLocalUserProfile,
  type LocalUser,
  type ParsedRoomHash,
} from './session';
import { createRoomUndoManager, readSnapshot, syncUserAvatarInDoc } from '../model/store';
import type { Participant, RetroStep, RoomSnapshot } from '../model/types';
import {
  collectTakenAvatarSignatures,
  dedupeParticipantAvatars,
  getEffectiveAvatarSeed,
  resolveLocalAvatarCollision,
  type HistoricalAvatar,
} from '../components/ui/UserAvatar';

export {
  buildRoomHash,
  loadLocalUser,
  parseRoomHash,
  saveLocalUserProfile,
  type LocalUser,
  type ParsedRoomHash,
};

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
  const [pendingEdits, setPendingEdits] = useState(0);
  const [isBrowserOffline, setIsBrowserOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false,
  );
  const [localReadyStep, setLocalReadyStep] = useState<RetroStep | null>(null);
  const [localHandRaisedAt, setLocalHandRaisedAt] = useState<number | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const providerRef = useRef<EncryptedYjsProvider | null>(null);
  const undoManagerRef = useRef<Y.UndoManager | null>(null);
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
    setLocalReadyStep(null);
    setLocalHandRaisedAt(null);
    setPendingEdits(0);
    setIsBrowserOffline(typeof navigator !== 'undefined' && navigator.onLine === false);
  }, [roomId]);

  useEffect(() => {
    const provider = new EncryptedYjsProvider({
      roomId,
      keyString,
      doc,
      onStatus: setStatus,
      onPendingEdits: setPendingEdits,
      onBrowserOffline: setIsBrowserOffline,
    });
    providerRef.current = provider;

    const undoManager = createRoomUndoManager(doc);
    undoManagerRef.current = undoManager;
    const syncUndoState = () => {
      setCanUndo(undoManager.undoStack.length > 0);
      setCanRedo(undoManager.redoStack.length > 0);
    };
    undoManager.on('stack-item-added', syncUndoState);
    undoManager.on('stack-item-popped', syncUndoState);
    undoManager.on('stack-cleared', syncUndoState);
    syncUndoState();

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
          const readyStep =
            typeof state?.readyStep === 'string' ? (state.readyStep as RetroStep) : null;
          const handRaisedAt =
            typeof state?.handRaisedAt === 'number' ? state.handRaisedAt : null;
          list.push({
            clientId,
            id: u.id,
            name: u.name,
            color: u.color || '#64748b',
            avatarSeed: u.avatarSeed,
            avatarClaimedAt:
              typeof u.avatarClaimedAt === 'number' ? u.avatarClaimedAt : undefined,
            readyStep,
            handRaisedAt,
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
      undoManager.off('stack-item-added', syncUndoState);
      undoManager.off('stack-item-popped', syncUndoState);
      undoManager.off('stack-cleared', syncUndoState);
      undoManager.destroy();
      undoManagerRef.current = null;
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

  // Reset local ready state automatically when the step changes
  useEffect(() => {
    if (localReadyStep && localReadyStep !== snapshot.step) {
      setLocalReadyStep(null);
    }
  }, [localReadyStep, snapshot.step]);

  // Auto-lower local hand when the host clears the speaking queue
  useEffect(() => {
    if (
      localHandRaisedAt !== null &&
      snapshot.config.handsClearedAt > 0 &&
      localHandRaisedAt <= snapshot.config.handsClearedAt
    ) {
      setLocalHandRaisedAt(null);
    }
  }, [localHandRaisedAt, snapshot.config.handsClearedAt]);

  useEffect(() => {
    const provider = providerRef.current;
    if (!provider) return;
    provider.awareness.setLocalStateField('readyStep', localReadyStep);
  }, [localReadyStep, roomId]);

  useEffect(() => {
    const provider = providerRef.current;
    if (!provider) return;
    provider.awareness.setLocalStateField('handRaisedAt', localHandRaisedAt);
  }, [localHandRaisedAt, roomId]);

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

  const reconnectNow = useCallback(() => {
    providerRef.current?.reconnectNow();
  }, []);

  const isReady = localReadyStep === snapshot.step;
  const toggleReady = useCallback(() => {
    setLocalReadyStep((prev) => (prev === snapshot.step ? null : snapshot.step));
  }, [snapshot.step]);

  const isHandRaised =
    localHandRaisedAt !== null && localHandRaisedAt > snapshot.config.handsClearedAt;
  const toggleHand = useCallback(() => {
    setLocalHandRaisedAt((prev) => {
      if (prev !== null && prev > snapshot.config.handsClearedAt) return null;
      return Math.max(Date.now(), snapshot.config.handsClearedAt + 1);
    });
  }, [snapshot.config.handsClearedAt]);

  const undo = useCallback(() => {
    const um = undoManagerRef.current;
    if (!um || um.undoStack.length === 0) return false;
    um.undo();
    return true;
  }, []);

  const redo = useCallback(() => {
    const um = undoManagerRef.current;
    if (!um || um.redoStack.length === 0) return false;
    um.redo();
    return true;
  }, []);

  return {
    doc,
    snapshot,
    participants: uniqueParticipants,
    status,
    pendingEdits,
    isBrowserOffline,
    reconnectNow,
    takenAvatarSignatures,
    isReady,
    toggleReady,
    isHandRaised,
    toggleHand,
    canUndo,
    canRedo,
    undo,
    redo,
    leaveRoom,
  };
}
