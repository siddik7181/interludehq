import { Suspense, lazy, useCallback, useEffect, useRef } from 'react';
import type * as Y from 'yjs';
import { toast } from 'sonner';
import { initRadarDoc, initRetroDoc } from '../model/store';
import type { SessionMode } from '../model/types';
import { useRoom } from '../sync/useRoom';
import type { LocalUser, ParsedRoomHash } from '../sync/session';
import type { CreateRoomPayload } from './Landing';
import { TopBar } from './TopBar';

const RetroBoard = lazy(() =>
  import('./RetroBoard').then((mod) => ({ default: mod.RetroBoard })),
);

const RadarBoard = lazy(() =>
  import('./RadarBoard').then((mod) => ({ default: mod.RadarBoard })),
);

const EMPTY_TAKEN_AVATARS: ReadonlySet<string> = new Set();

export interface RoomViewProps {
  route: ParsedRoomHash;
  user: LocalUser;
  pendingInit: CreateRoomPayload | null;
  onClearPendingInit: () => void;
  onAvatarResolved: (nextSeed: string) => void;
  onTakenAvatarsChange: (taken: ReadonlySet<string>) => void;
  onRoomVisited: (entry: {
    roomId: string;
    keyString: string;
    title: string;
    mode: SessionMode;
  }) => void;
  onEditProfile: () => void;
  onLeave: () => void;
}

function BoardFallback({ label }: { label: string }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-28 text-center">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border-hairline)] border-t-[var(--fg-primary)]" />
      <div className="mt-4 text-sm font-medium text-[var(--fg-primary)]">{label}</div>
    </div>
  );
}

export default function RoomView({
  route,
  user,
  pendingInit,
  onClearPendingInit,
  onAvatarResolved,
  onTakenAvatarsChange,
  onRoomVisited,
  onEditProfile,
  onLeave,
}: RoomViewProps) {
  const pendingRef = useRef(pendingInit);
  pendingRef.current = pendingInit;

  const handleDocReady = useCallback(
    (doc: Y.Doc) => {
      const payload = pendingRef.current;
      if (!payload) return;
      if (payload.mode === 'retro' && payload.columns) {
        initRetroDoc(doc, {
          title: payload.title,
          columns: payload.columns,
          facilitatorId: user.id,
          maxVotes: payload.maxVotes,
        });
      } else if (payload.mode === 'radar' && payload.axes) {
        initRadarDoc(doc, {
          title: payload.title,
          axes: payload.axes,
          facilitatorId: user.id,
        });
      }
      onClearPendingInit();
    },
    [user.id, onClearPendingInit],
  );

  const {
    doc,
    snapshot,
    participants,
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
  } = useRoom(route.roomId, route.keyString, user, handleDocReady, onAvatarResolved);

  // Persist to device-only Recent Rooms once the room state is initialized
  useEffect(() => {
    if (!snapshot.initialized) return;
    onRoomVisited({
      roomId: route.roomId,
      keyString: route.keyString,
      title: snapshot.title,
      mode: snapshot.mode,
    });
  }, [
    snapshot.initialized,
    snapshot.title,
    snapshot.mode,
    route.roomId,
    route.keyString,
    onRoomVisited,
  ]);

  const handleUndo = useCallback(() => {
    if (undo()) toast('Undone');
  }, [undo]);

  const handleRedo = useCallback(() => {
    if (redo()) toast('Redone');
  }, [redo]);

  // Global Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z (or Ctrl+Y) outside text inputs
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (undo()) {
          e.preventDefault();
          toast('Undone');
        }
      } else if ((key === 'z' && e.shiftKey) || (key === 'y' && e.ctrlKey)) {
        if (redo()) {
          e.preventDefault();
          toast('Redone');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  useEffect(() => {
    onTakenAvatarsChange(takenAvatarSignatures);
  }, [takenAvatarSignatures, onTakenAvatarsChange]);

  useEffect(
    () => () => {
      onTakenAvatarsChange(EMPTY_TAKEN_AVATARS);
    },
    [onTakenAvatarsChange],
  );

  const handleLeave = () => {
    leaveRoom();
    onLeave();
  };

  const resolvedAvatarSeed =
    participants.find((p) => p.clientId === doc.clientID)?.avatarSeed ||
    user.avatarSeed ||
    user.name;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--fg-primary)] transition-colors duration-200">
      <TopBar
        doc={doc}
        snapshot={snapshot}
        participants={participants}
        currentUserId={user.id}
        status={status}
        pendingEdits={pendingEdits}
        isBrowserOffline={isBrowserOffline}
        onReconnectNow={reconnectNow}
        isHandRaised={isHandRaised}
        onToggleHand={toggleHand}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onEditProfile={onEditProfile}
        onLeave={handleLeave}
      />

      {!snapshot.initialized ? (
        <div className="mx-auto flex max-w-md flex-col items-center px-4 py-28 text-center">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border-hairline)] border-t-[var(--fg-primary)]" />
          <div className="mt-4 text-sm font-medium text-[var(--fg-primary)]">
            Syncing encrypted session…
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--fg-secondary)]">
            Waiting for a teammate in this room to share the live state. If this is an old link,
            return home to start a fresh session.
          </p>
        </div>
      ) : snapshot.mode === 'radar' ? (
        <Suspense fallback={<BoardFallback label="Loading Team Radar…" />}>
          <RadarBoard
            doc={doc}
            snapshot={snapshot}
            participants={participants}
            currentUserId={user.id}
            currentUserName={user.name || 'Guest'}
            currentUserAvatarSeed={resolvedAvatarSeed}
          />
        </Suspense>
      ) : (
        <Suspense fallback={<BoardFallback label="Loading Retrospective Board…" />}>
          <RetroBoard
            doc={doc}
            snapshot={snapshot}
            participants={participants}
            currentUserId={user.id}
            currentUserName={user.name || 'Guest'}
            currentUserAvatarSeed={resolvedAvatarSeed}
            isReady={isReady}
            onToggleReady={toggleReady}
          />
        </Suspense>
      )}
    </div>
  );
}
