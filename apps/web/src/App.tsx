import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { Toaster, toast } from 'sonner';
import { Shuffle } from 'lucide-react';
import { generateRoomId, generateRoomKey } from './sync/crypto';
import {
  buildRoomHash,
  loadLocalUser,
  parseRoomHash,
  saveLocalUserProfile,
  useRoom,
  type LocalUser,
  type ParsedRoomHash,
} from './sync/useRoom';
import { initRadarDoc, initRetroDoc } from './model/store';
import { Landing, type CreateRoomPayload } from './components/Landing';
import { TopBar } from './components/TopBar';
import { RetroBoard } from './components/RetroBoard';
import { RadarBoard } from './components/RadarBoard';
import { BaseTooltip, Button, Input, ModalDialog } from './components/ui/primitives';
import {
  UserAvatar,
  generateRandomAvatarSeed,
  getAvatarSignature,
  getEffectiveAvatarSeed,
  pickUniqueAvatarSeed,
} from './components/ui/UserAvatar';
import { useTheme } from './lib/theme';

const EMPTY_TAKEN_AVATARS: ReadonlySet<string> = new Set();

function NamePromptModal({
  open,
  isJoiningRoom,
  canDismiss,
  userId,
  initialName,
  initialAvatarSeed,
  takenAvatarSignatures,
  onClose,
  onSubmit,
}: {
  open: boolean;
  isJoiningRoom: boolean;
  canDismiss: boolean;
  userId: string;
  initialName: string;
  initialAvatarSeed: string;
  takenAvatarSignatures: ReadonlySet<string>;
  onClose?: () => void;
  onSubmit: (name: string, avatarSeed: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const [avatarSeed, setAvatarSeed] = useState(initialAvatarSeed);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setName(initialName);
      setAvatarSeed(initialAvatarSeed);
    }
    wasOpenRef.current = open;
  }, [open, initialName, initialAvatarSeed]);

  const resolvedSeed = useMemo(
    () =>
      pickUniqueAvatarSeed(
        getEffectiveAvatarSeed(name, avatarSeed),
        takenAvatarSignatures,
        userId,
      ),
    [name, avatarSeed, takenAvatarSignatures, userId],
  );

  const handleShuffle = () => {
    const exclude = new Set(takenAvatarSignatures);
    exclude.add(getAvatarSignature(name, resolvedSeed));
    setAvatarSeed(generateRandomAvatarSeed(exclude));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim(), resolvedSeed);
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={canDismiss ? (next) => !next && onClose?.() : undefined}
      title={
        canDismiss
          ? 'Your profile'
          : isJoiningRoom
            ? 'Join live session'
            : 'Welcome to Interlude'
      }
      description="Pick your display name and avatar so your team recognizes you. No account or sign-in required."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex flex-col items-center gap-2.5 pt-1">
          <UserAvatar
            name={name || 'Interlude'}
            seed={resolvedSeed}
            size={76}
            className="ring-2 ring-[var(--border-hairline)] shadow-card"
          />
          <Button type="button" variant="ghost" size="xs" onClick={handleShuffle}>
            <Shuffle className="h-3 w-3" />
            Shuffle avatar
          </Button>
        </div>
        <Input
          type="text"
          autoFocus
          required
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
        />
        <Button type="submit" variant="primary" size="md" className="w-full">
          {canDismiss ? 'Save profile' : isJoiningRoom ? 'Continue to Room' : 'Continue'}
        </Button>
      </form>
    </ModalDialog>
  );
}

function RoomView({
  route,
  user,
  pendingInit,
  onClearPendingInit,
  onAvatarResolved,
  onTakenAvatarsChange,
  onEditProfile,
  onLeave,
}: {
  route: ParsedRoomHash;
  user: LocalUser;
  pendingInit: CreateRoomPayload | null;
  onClearPendingInit: () => void;
  onAvatarResolved: (nextSeed: string) => void;
  onTakenAvatarsChange: (taken: ReadonlySet<string>) => void;
  onEditProfile: () => void;
  onLeave: () => void;
}) {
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
  } = useRoom(
    route.roomId,
    route.keyString,
    user,
    handleDocReady,
    onAvatarResolved,
  );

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
        <RadarBoard
          doc={doc}
          snapshot={snapshot}
          participants={participants}
          currentUserId={user.id}
          currentUserName={user.name || 'Guest'}
          currentUserAvatarSeed={resolvedAvatarSeed}
        />
      ) : (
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
      )}
    </div>
  );
}

export function App() {
  const { isDark } = useTheme();
  const [user, setUser] = useState<LocalUser>(() => loadLocalUser());
  const [editingName, setEditingName] = useState(false);
  const [takenAvatarSignatures, setTakenAvatarSignatures] =
    useState<ReadonlySet<string>>(EMPTY_TAKEN_AVATARS);
  const [route, setRoute] = useState<ParsedRoomHash | null>(() =>
    parseRoomHash(window.location.hash),
  );
  const [pendingInit, setPendingInit] = useState<CreateRoomPayload | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseRoomHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleCreateRoom = (payload: CreateRoomPayload) => {
    const roomId = generateRoomId();
    const keyString = generateRoomKey();
    setPendingInit(payload);
    window.location.hash = buildRoomHash(roomId, keyString);
  };

  const handleSetProfile = (name: string, avatarSeed: string) => {
    saveLocalUserProfile(name, avatarSeed);
    setUser((prev) => ({ ...prev, name, avatarSeed }));
    setEditingName(false);
  };

  const handleAvatarResolved = useCallback((nextSeed: string) => {
    setUser((prev) => {
      if (prev.avatarSeed === nextSeed) return prev;
      saveLocalUserProfile(prev.name, nextSeed);
      return { ...prev, avatarSeed: nextSeed };
    });
  }, []);

  const handleLeave = () => {
    setPendingInit(null);
    setTakenAvatarSignatures(EMPTY_TAKEN_AVATARS);
    window.location.hash = '';
    setRoute(null);
  };

  const showNameModal = !user.name || editingName;

  return (
    <BaseTooltip.Provider delay={250}>
      <Toaster
        theme={isDark ? 'dark' : 'light'}
        position="bottom-center"
        toastOptions={{
          style: {
            background: 'var(--accent-solid)',
            color: 'var(--accent-solid-fg)',
            border: '1px solid var(--border-hairline)',
            borderRadius: '12px',
            fontSize: '13px',
          },
        }}
      />
      <NamePromptModal
        open={showNameModal}
        isJoiningRoom={Boolean(route)}
        canDismiss={Boolean(user.name)}
        userId={user.id}
        initialName={user.name}
        initialAvatarSeed={user.avatarSeed}
        takenAvatarSignatures={takenAvatarSignatures}
        onClose={() => setEditingName(false)}
        onSubmit={handleSetProfile}
      />
      {!route ? (
        <Landing
          userName={user.name}
          userAvatarSeed={user.avatarSeed}
          onEditName={() => setEditingName(true)}
          onCreateRoom={handleCreateRoom}
        />
      ) : (
        <RoomView
          key={route.roomId}
          route={route}
          user={user}
          pendingInit={pendingInit}
          onClearPendingInit={() => setPendingInit(null)}
          onAvatarResolved={handleAvatarResolved}
          onTakenAvatarsChange={setTakenAvatarSignatures}
          onEditProfile={() => setEditingName(true)}
          onLeave={handleLeave}
        />
      )}
    </BaseTooltip.Provider>
  );
}
