import { useCallback, useEffect, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { generateRoomId, generateRoomKey } from './sync/crypto';
import {
  buildRoomHash,
  loadLocalUser,
  parseRoomHash,
  saveLocalUserName,
  useRoom,
  type LocalUser,
  type ParsedRoomHash,
} from './sync/useRoom';
import { initRadarDoc, initRetroDoc } from './model/store';
import { Landing, type CreateRoomPayload } from './components/Landing';
import { TopBar } from './components/TopBar';
import { RetroBoard } from './components/RetroBoard';
import { RadarBoard } from './components/RadarBoard';

function NamePromptModal({
  initialName,
  onSubmit,
}: {
  initialName: string;
  onSubmit: (name: string) => void;
}) {
  const [name, setName] = useState(initialName);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit(name.trim());
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4 backdrop-blur-xs">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200"
      >
        <h2 className="text-lg font-bold text-slate-900">Join Live Session</h2>
        <p className="mt-1 text-xs text-slate-500">
          Enter your name so your team knows who you are. No account required.
        </p>
        <input
          type="text"
          autoFocus
          required
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your display name"
          className="mt-4 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
        />
        <button
          type="submit"
          className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Join Room
        </button>
      </form>
    </div>
  );
}

function RoomView({
  route,
  user,
  pendingInit,
  onClearPendingInit,
  onSetName,
  onLeave,
}: {
  route: ParsedRoomHash;
  user: LocalUser;
  pendingInit: CreateRoomPayload | null;
  onClearPendingInit: () => void;
  onSetName: (name: string) => void;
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

  const { doc, snapshot, participants, status, leaveRoom } = useRoom(
    route.roomId,
    route.keyString,
    user,
    handleDocReady,
  );

  const handleLeave = () => {
    leaveRoom();
    onLeave();
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {!user.name && <NamePromptModal initialName="" onSubmit={onSetName} />}

      <TopBar
        doc={doc}
        snapshot={snapshot}
        participants={participants}
        currentUserId={user.id}
        status={status}
        onLeave={handleLeave}
      />

      {!snapshot.initialized ? (
        <div className="mx-auto max-w-md px-4 py-20 text-center">
          <div className="text-sm font-semibold text-slate-700">
            Syncing encrypted room state from peers...
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Make sure at least one teammate has this session open. If you opened a brand-new link,
            return home to create a session.
          </p>
        </div>
      ) : snapshot.mode === 'radar' ? (
        <RadarBoard doc={doc} snapshot={snapshot} currentUserId={user.id} />
      ) : (
        <RetroBoard
          doc={doc}
          snapshot={snapshot}
          participants={participants}
          currentUserId={user.id}
          currentUserName={user.name || 'Guest'}
        />
      )}
    </div>
  );
}

export function App() {
  const [user, setUser] = useState<LocalUser>(() => loadLocalUser());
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

  const handleSetName = (name: string) => {
    saveLocalUserName(name);
    setUser((prev) => ({ ...prev, name }));
  };

  const handleLeave = () => {
    setPendingInit(null);
    window.location.hash = '';
    setRoute(null);
  };

  if (!route) {
    return <Landing onCreateRoom={handleCreateRoom} />;
  }

  return (
    <RoomView
      key={route.roomId}
      route={route}
      user={user}
      pendingInit={pendingInit}
      onClearPendingInit={() => setPendingInit(null)}
      onSetName={handleSetName}
      onLeave={handleLeave}
    />
  );
}
