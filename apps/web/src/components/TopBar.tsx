import { useEffect, useState } from 'react';
import type * as Y from 'yjs';
import { motion } from 'motion/react';
import { toast } from 'sonner';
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
  Users,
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
import { Button, PopoverMenu, Tip } from './ui/primitives';
import { cn } from '../lib/cn';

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
      toast.success('Encrypted invite link copied');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error('Could not copy link');
    }
  };

  const statusColor =
    status === 'connected'
      ? 'bg-[#2E8B57]'
      : status === 'connecting'
        ? 'bg-[#C4821D]'
        : 'bg-[#C94A3F]';

  return (
    <header className="no-print sticky top-0 z-20 border-b border-[#E9E7E2] bg-[#FBFBFA]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Session Title & Connection Indicator */}
        <div className="flex items-center gap-3">
          <Tip label={`Relay: ${status} · E2E Encrypted`}>
            <span className="flex h-6 w-6 items-center justify-center rounded-lg border border-[#E9E7E2] bg-white">
              <span className={cn('h-2 w-2 rounded-full', statusColor)} />
            </span>
          </Tip>
          <div>
            <h1 className="text-[14px] font-semibold tracking-[-0.015em] text-[#1C1B18]">
              {snapshot.title}
            </h1>
            <div className="text-[11px] text-[#9A9891]">
              {snapshot.mode === 'retro' ? 'Live Retrospective' : 'Team Health Radar'}
            </div>
          </div>
        </div>

        {/* Synced Timer Pill */}
        <div
          className={cn(
            'flex items-center gap-1 rounded-xl border px-2.5 py-1 transition-colors',
            isExpired
              ? 'border-[#F4D0CB] bg-[#FDF0EE]'
              : 'border-[#E9E7E2] bg-white shadow-[0_1px_1px_rgba(28,27,24,0.03)]',
          )}
        >
          <Timer className={cn('h-3.5 w-3.5', isExpired ? 'text-[#9F2D24]' : 'text-[#9A9891]')} />
          <span
            className={cn(
              'px-1 font-mono text-[13px] font-medium tabular-nums',
              isExpired ? 'text-[#9F2D24]' : 'text-[#1C1B18]',
            )}
          >
            {remainingMs !== null ? formatMs(remainingMs) : '05:00'}
          </span>
          {isFacilitator && (
            <div className="ml-0.5 flex items-center gap-0.5 border-l border-[#EFECE6] pl-1">
              <Tip label={isRunning ? 'Pause timer' : 'Start 5m timer'}>
                <button
                  type="button"
                  onClick={() =>
                    isRunning
                      ? pauseTimer(doc)
                      : snapshot.config.timerPausedMs
                        ? resumeTimer(doc)
                        : startTimer(doc, 5 * 60_000)
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#1C1B18] transition hover:bg-[#F3F2EE]"
                >
                  {isRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                </button>
              </Tip>
              <Tip label="Add 1 minute">
                <button
                  type="button"
                  onClick={() => addTimerMinute(doc)}
                  className="flex h-6 items-center rounded-md px-1.5 text-[11px] font-medium text-[#6B6964] transition hover:bg-[#F3F2EE] hover:text-[#1C1B18]"
                >
                  <Plus className="h-2.5 w-2.5" />1m
                </button>
              </Tip>
              <Tip label="Reset timer">
                <button
                  type="button"
                  onClick={() => resetTimer(doc)}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-[#9A9891] transition hover:bg-[#F3F2EE] hover:text-[#1C1B18]"
                >
                  <RotateCcw className="h-3 w-3" />
                </button>
              </Tip>
            </div>
          )}
        </div>

        {/* Presence Popover & Actions */}
        <div className="flex items-center gap-2">
          <PopoverMenu
            trigger={
              <button
                type="button"
                className="flex items-center gap-2 rounded-xl border border-[#E9E7E2] bg-white px-2 py-1 transition hover:bg-[#F5F4F1]"
              >
                <div className="flex -space-x-1.5">
                  {participants.slice(0, 5).map((p) => (
                    <span
                      key={p.clientId}
                      style={{ backgroundColor: p.color }}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white"
                    >
                      {p.name.slice(0, 2).toUpperCase()}
                    </span>
                  ))}
                </div>
                <span className="pr-1 text-xs font-medium tabular-nums text-[#6B6964]">
                  {participants.length}
                </span>
              </button>
            }
          >
            <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
              <Users className="mr-1 inline h-3 w-3" />
              In this room ({participants.length})
            </div>
            <div className="space-y-0.5">
              {participants.map((p) => {
                const isFac = p.id === snapshot.facilitatorId;
                return (
                  <div
                    key={p.clientId}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[#F5F4F1]"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: p.color }}
                        className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white"
                      >
                        {p.name.slice(0, 2).toUpperCase()}
                      </span>
                      <span className="font-medium text-[#1C1B18]">
                        {p.name}
                        {p.id === currentUserId && (
                          <span className="ml-1 text-[#9A9891]">(you)</span>
                        )}
                      </span>
                    </div>
                    {isFac ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-[#FDF6E7] px-1.5 py-0.5 text-[10px] font-medium text-[#8E5511]">
                        <Crown className="h-2.5 w-2.5" />
                        Host
                      </span>
                    ) : (
                      isFacilitator && (
                        <button
                          type="button"
                          onClick={() => {
                            setFacilitator(doc, p.id);
                            toast.success(`${p.name} is now facilitator`);
                          }}
                          className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[#6B6964] hover:bg-[#E9E7E2] hover:text-[#1C1B18]"
                        >
                          Make host
                        </button>
                      )
                    )}
                  </div>
                );
              })}
            </div>
            {!isFacilitator && (
              <div className="mt-1.5 border-t border-[#EFECE6] pt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setFacilitator(doc, currentUserId);
                    toast.success('You are now the facilitator');
                  }}
                  className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-[#1C1B18] hover:bg-[#F5F4F1]"
                >
                  Take over facilitator
                </button>
              </div>
            )}
          </PopoverMenu>

          <Button variant="secondary" size="sm" onClick={handleCopyLink}>
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#2E8B57]" />
                Copied
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 text-[#6B6964]" />
                Share
              </>
            )}
          </Button>

          <Tip label="Leave session">
            <Button variant="ghost" size="sm" onClick={onLeave} className="w-8 px-0">
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </Tip>
        </div>
      </div>

      {/* Animated Apple-style Segmented Stepper */}
      {snapshot.mode === 'retro' && (
        <div className="border-t border-[#EFECE6] bg-[#F5F4F1]/70">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 overflow-x-auto px-4 py-1.5 sm:px-6">
            <div className="inline-flex items-center gap-0.5 rounded-xl bg-[#EAE8E3]/70 p-0.5">
              {RETRO_STEPS.map((s, idx) => {
                const active = snapshot.step === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={!isFacilitator && !active}
                    onClick={() => isFacilitator && setStep(doc, s.id as RetroStep)}
                    className={cn(
                      'relative inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-medium transition-colors',
                      active
                        ? 'text-[#1C1B18]'
                        : isFacilitator
                          ? 'text-[#6B6964] hover:text-[#1C1B18]'
                          : 'cursor-default text-[#9A9891]',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="retro-step-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                        className="shadow-pill absolute inset-0 rounded-lg bg-white"
                      />
                    )}
                    <span
                      className={cn(
                        'relative z-10 flex h-4 w-4 items-center justify-center rounded-full text-[10px] tabular-nums',
                        active
                          ? 'bg-[#1C1B18] text-white'
                          : 'bg-[#DFDDD6] text-[#6B6964]',
                      )}
                    >
                      {idx + 1}
                    </span>
                    <span className="relative z-10">{s.label}</span>
                  </button>
                );
              })}
            </div>

            {!isFacilitator && (
              <button
                type="button"
                onClick={() => {
                  setFacilitator(doc, currentUserId);
                  toast.success('You are now the facilitator');
                }}
                className="shrink-0 text-[11px] font-medium text-[#6B6964] underline decoration-[#D4D1C9] underline-offset-4 hover:text-[#1C1B18]"
              >
                Take over host
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
