import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import {
  Check,
  Crown,
  Link2,
  LogOut,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Timer,
} from 'lucide-react';
import {
  addTimerMinute,
  pauseTimer,
  resetTimer,
  resumeTimer,
  setFacilitator,
  setStep,
  startTimer,
} from '../model/store';
import { RETRO_STEPS, type Participant, type RetroStep, type RoomSnapshot } from '../model/types';
import type { ConnectionStatus } from '../sync/provider';

interface TopBarProps {
  doc: Y.Doc;
  snapshot: RoomSnapshot;
  participants: Participant[];
  currentUserId: string;
  status: ConnectionStatus;
  onLeave: () => void;
}

function formatMs(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TopBar({
  doc,
  snapshot,
  participants,
  currentUserId,
  status,
  onLeave,
}: TopBarProps) {
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const isFacilitator =
    !snapshot.facilitatorId || snapshot.facilitatorId === currentUserId;

  useEffect(() => {
    if (!snapshot.config.timerEndsAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [snapshot.config.timerEndsAt]);

  const remainingMs = snapshot.config.timerEndsAt
    ? Math.max(0, snapshot.config.timerEndsAt - now)
    : snapshot.config.timerPausedMs;

  const isRunning = Boolean(snapshot.config.timerEndsAt && remainingMs && remainingMs > 0);
  const isExpired = Boolean(snapshot.config.timerEndsAt && remainingMs === 0);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked.
    }
  };

  const statusColor =
    status === 'connected'
      ? 'bg-emerald-500'
      : status === 'connecting'
        ? 'bg-amber-400'
        : 'bg-rose-500';

  return (
    <header className="no-print sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <span
            className={`h-2.5 w-2.5 rounded-full ${statusColor}`}
            title={`Relay status: ${status}`}
          />
          <div>
            <h1 className="text-base font-bold text-slate-900">{snapshot.title}</h1>
            <div className="text-[11px] text-slate-500">
              {snapshot.mode === 'retro' ? 'Live Retrospective' : 'Live Team Radar'} · E2E Encrypted
            </div>
          </div>
        </div>

        {/* Synced Timer */}
        <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5">
          <Timer className={`h-4 w-4 ${isExpired ? 'text-rose-600' : 'text-slate-500'}`} />
          <span
            className={`font-mono text-sm font-semibold tabular-nums ${
              isExpired ? 'text-rose-600' : 'text-slate-800'
            }`}
          >
            {remainingMs !== null ? formatMs(remainingMs) : '05:00'}
          </span>
          {isFacilitator && (
            <div className="ml-1 flex items-center gap-0.5">
              {isRunning ? (
                <button
                  type="button"
                  onClick={() => pauseTimer(doc)}
                  className="rounded p-1 text-slate-600 hover:bg-slate-200"
                  title="Pause timer"
                >
                  <Pause className="h-3.5 w-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    snapshot.config.timerPausedMs
                      ? resumeTimer(doc)
                      : startTimer(doc, 5 * 60_000)
                  }
                  className="rounded p-1 text-indigo-600 hover:bg-indigo-100"
                  title="Start 5m timer"
                >
                  <Play className="h-3.5 w-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => addTimerMinute(doc)}
                className="rounded px-1.5 py-0.5 text-xs font-medium text-slate-600 hover:bg-slate-200"
                title="Add 1 minute"
              >
                <Plus className="inline h-3 w-3" />1m
              </button>
              <button
                type="button"
                onClick={() => resetTimer(doc)}
                className="rounded p-1 text-slate-500 hover:bg-slate-200"
                title="Reset timer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Participants & Actions */}
        <div className="flex items-center gap-2">
          <div className="flex -space-x-1.5" title="Connected participants">
            {participants.map((p) => {
              const isFac = p.id === snapshot.facilitatorId;
              return (
                <button
                  key={p.clientId}
                  type="button"
                  onClick={() => {
                    if (isFacilitator && p.id !== snapshot.facilitatorId) {
                      setFacilitator(doc, p.id);
                    }
                  }}
                  title={
                    isFac
                      ? `${p.name} (Facilitator)`
                      : isFacilitator
                        ? `${p.name} — click to make Facilitator`
                        : p.name
                  }
                  style={{ backgroundColor: p.color }}
                  className="relative flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-white transition hover:z-10 hover:scale-105"
                >
                  {p.name.slice(0, 2).toUpperCase()}
                  {isFac && (
                    <Crown className="absolute -right-1 -top-1.5 h-3.5 w-3.5 fill-amber-400 text-amber-600" />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" />
                Copied!
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5" />
                Invite Link
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onLeave}
            className="inline-flex items-center gap-1 rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
            title="Leave room"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Retro Stepper */}
      {snapshot.mode === 'retro' && (
        <div className="border-t border-slate-100 bg-slate-50/70">
          <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 py-2">
            {RETRO_STEPS.map((s, idx) => {
              const active = snapshot.step === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={!isFacilitator && !active}
                  onClick={() => isFacilitator && setStep(doc, s.id as RetroStep)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm'
                      : isFacilitator
                        ? 'text-slate-600 hover:bg-slate-200/70'
                        : 'cursor-default text-slate-400'
                  }`}
                >
                  <span
                    className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${
                      active ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  {s.label}
                </button>
              );
            })}
            {!isFacilitator && (
              <button
                type="button"
                onClick={() => setFacilitator(doc, currentUserId)}
                className="ml-auto shrink-0 rounded-md px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-200 hover:text-slate-800"
              >
                Take over facilitator
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
