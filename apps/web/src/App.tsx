import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { Shuffle } from 'lucide-react';
import { generateRoomId, generateRoomKey } from './sync/crypto';
import {
  buildRoomHash,
  loadLocalUser,
  parseRoomHash,
  saveLocalUserProfile,
  type LocalUser,
  type ParsedRoomHash,
} from './sync/session';
import {
  clearRecentRooms,
  loadRecentRooms,
  recordRecentRoom,
  removeRecentRoom,
  type RecentRoom,
} from './lib/recentRooms';
import type { SessionMode } from './model/types';
import { Landing, type CreateRoomPayload } from './components/Landing';
import { BaseTooltip, Button, Input, ModalDialog } from './components/ui/primitives';
import {
  UserAvatar,
  generateRandomAvatarSeed,
  getAvatarSignature,
  getEffectiveAvatarSeed,
  pickUniqueAvatarSeed,
} from './components/ui/UserAvatar';
import { useTheme } from './lib/theme';

const RoomView = lazy(() => import('./components/RoomView'));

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

function RoomLoadingFallback() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-canvas)] px-4 text-center text-[var(--fg-primary)]">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border-hairline)] border-t-[var(--fg-primary)]" />
      <div className="mt-4 text-sm font-medium text-[var(--fg-primary)]">
        Opening encrypted room…
      </div>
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
  const [recentRooms, setRecentRooms] = useState<RecentRoom[]>(() => loadRecentRooms());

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

  const handleRoomVisited = useCallback(
    (entry: { roomId: string; keyString: string; title: string; mode: SessionMode }) => {
      setRecentRooms(recordRecentRoom(entry));
    },
    [],
  );

  const handleOpenRecentRoom = (room: RecentRoom) => {
    setPendingInit(null);
    window.location.hash = buildRoomHash(room.roomId, room.keyString);
  };

  const handleRemoveRecentRoom = (roomId: string) => {
    setRecentRooms(removeRecentRoom(roomId));
  };

  const handleClearRecentRooms = () => {
    clearRecentRooms();
    setRecentRooms([]);
    toast('Cleared recent rooms from this device');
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
          recentRooms={recentRooms}
          onEditName={() => setEditingName(true)}
          onCreateRoom={handleCreateRoom}
          onOpenRecentRoom={handleOpenRecentRoom}
          onRemoveRecentRoom={handleRemoveRecentRoom}
          onClearRecentRooms={handleClearRecentRooms}
        />
      ) : (
        <Suspense fallback={<RoomLoadingFallback />}>
          <RoomView
            key={route.roomId}
            route={route}
            user={user}
            pendingInit={pendingInit}
            onClearPendingInit={() => setPendingInit(null)}
            onAvatarResolved={handleAvatarResolved}
            onTakenAvatarsChange={setTakenAvatarSignatures}
            onRoomVisited={handleRoomVisited}
            onEditProfile={() => setEditingName(true)}
            onLeave={handleLeave}
          />
        </Suspense>
      )}
    </BaseTooltip.Provider>
  );
}
