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
  Pencil,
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
import { Button, PopoverMenu, ThemeToggle, Tip } from './ui/primitives';
import { UserAvatar } from './ui/UserAvatar';
import { cn } from '../lib/cn';

interface TopBarProps {
  doc: Y.Doc;
  snapshot: RoomSnapshot;
  participants: Participant[];
  currentUserId: string;
  status: ConnectionStatus;
  onEditProfile: () => void;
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
  onEditProfile,
  onLeave,
}: TopBarProps) {
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const isFacilitator =
    Boolean(snapshot.facilitatorId) && snapshot.facilitatorId === currentUserId;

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
    <header className="no-print sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-glass)] backdrop-blur-xl">
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2.5 sm:px-6">
        {/* Session Title & Connection Indicator */}
        <div className="flex min-w-0 items-center gap-2.5">
          <Tip label={`Relay: ${status} · E2E Encrypted`}>
            <span className="flex h-2.5 w-2.5 shrink-0 items-center justify-center">
              <span className={cn('h-2 w-2 rounded-full', statusColor)} />
            </span>
          </Tip>
          <h1 className="truncate text-[14px] font-semibold tracking-[-0.015em] text-[var(--fg-primary)]">
            {snapshot.title}
          </h1>
        </div>

        {/* Synced Timer Pill */}
        <div
          className={cn(
            'flex items-center gap-1 rounded-full border px-3 py-1 transition-colors',
            isExpired
              ? 'border-[var(--danger-border)] bg-[var(--danger-bg)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]',
          )}
        >
          <Timer
            className={cn(
              'h-3.5 w-3.5',
              isExpired ? 'text-[var(--danger-fg)]' : 'text-[var(--fg-muted)]',
            )}
          />
          <span
            className={cn(
              'px-1 font-mono text-[12px] font-medium tabular-nums',
              isExpired ? 'text-[var(--danger-fg)]' : 'text-[var(--fg-primary)]',
            )}
          >
            {remainingMs !== null ? formatMs(remainingMs) : '05:00'}
          </span>
          {isFacilitator && (
            <div className="ml-0.5 flex items-center gap-0.5 border-l border-[var(--border-hairline)] pl-1">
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
                  className="flex h-5 w-5 items-center justify-center rounded-full text-[var(--fg-primary)] transition hover:bg-[var(--bg-hover)]"
                >
                  {isRunning ? <Pause className="h-2.5 w-2.5" /> : <Play className="h-2.5 w-2.5" />}
                </button>
              </Tip>
              <Tip label="Add 1 minute">
                <button
                  type="button"
                  onClick={() => addTimerMinute(doc)}
                  className="flex h-5 items-center rounded-full px-1.5 text-[11px] font-medium text-[var(--fg-secondary)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
                >
                  <Plus className="h-2.5 w-2.5" />1m
                </button>
              </Tip>
              <Tip label="Reset timer">
                <button
                  type="button"
                  onClick={() => resetTimer(doc)}
                  className="flex h-5 w-5 items-center justify-center rounded-full text-[var(--fg-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                </button>
              </Tip>
            </div>
          )}
        </div>

        {/* Presence Popover & Actions */}
        <div className="flex items-center justify-end gap-1.5">
          <PopoverMenu
            trigger={
              <button
                type="button"
                className="flex items-center gap-1.5 rounded-lg px-2 py-1 transition hover:bg-[var(--bg-hover)]"
              >
                <div className="flex -space-x-2">
                  {participants.slice(0, 4).map((p) => (
                    <UserAvatar
                      key={p.clientId}
                      name={p.name}
                      seed={p.avatarSeed}
                      size={26}
                      className="ring-2 ring-[var(--bg-canvas)]"
                    />
                  ))}
                </div>
                <span className="text-xs font-medium tabular-nums text-[var(--fg-secondary)]">
                  {participants.length}
                </span>
              </button>
            }
          >
            <div className="px-2.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
              <Users className="mr-1 inline h-3 w-3" />
              In this room ({participants.length})
            </div>
            <div className="space-y-0.5">
              {participants.map((p) => {
                const isFac = p.id === snapshot.facilitatorId;
                const isMe = p.id === currentUserId;
                return (
                  <div
                    key={p.clientId}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
                  >
                    <div className="flex items-center gap-2">
                      <UserAvatar name={p.name} seed={p.avatarSeed} size={26} />
                      <span className="font-medium text-[var(--fg-primary)]">
                        {p.name}
                        {isMe && (
                          <span className="ml-1 text-[var(--fg-muted)]">(you)</span>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {isMe && (
                        <button
                          type="button"
                          onClick={onEditProfile}
                          title="Edit name & avatar"
                          className="rounded-md p-1 text-[var(--fg-muted)] transition hover:bg-[var(--bg-muted)] hover:text-[var(--fg-primary)]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                      {isFac ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--tag-amber-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--tag-amber-fg)]">
                          <Crown className="h-2.5 w-2.5" />
                          Host
                        </span>
                      ) : (
                        isFacilitator && (
                          <button
                            type="button"
                            onClick={() => {
                              if (setFacilitator(doc, p.id, currentUserId)) {
                                toast.success(`${p.name} is now host`);
                              }
                            }}
                            className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-[var(--fg-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--fg-primary)]"
                          >
                            Make host
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </PopoverMenu>

          <Button variant="secondary" size="sm" onClick={handleCopyLink}>
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#2E8B57]" />
                <span className="hidden sm:inline">Copied</span>
              </>
            ) : (
              <>
                <Link2 className="h-3.5 w-3.5 text-[var(--fg-secondary)]" />
                <span className="hidden sm:inline">Share</span>
              </>
            )}
          </Button>

          <ThemeToggle />

          <Tip label="Leave session">
            <Button variant="ghost" size="sm" onClick={onLeave} className="w-8 px-0">
              <LogOut className="h-3.5 w-3.5" />
            </Button>
          </Tip>
        </div>
      </div>

      {/* Centered Segmented Stepper */}
      {snapshot.mode === 'retro' && (
        <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/65">
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-3 overflow-x-auto px-4 py-1.5 sm:px-6">
            <div className="inline-flex items-center gap-0.5 rounded-xl bg-[var(--bg-muted)]/75 p-0.5">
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
                        ? 'text-[var(--fg-primary)]'
                        : isFacilitator
                          ? 'text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]'
                          : 'cursor-default text-[var(--fg-muted)]',
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="retro-step-pill"
                        transition={{ type: 'spring', stiffness: 450, damping: 36 }}
                        className="shadow-pill absolute inset-0 rounded-lg bg-[var(--bg-elevated)]"
                      />
                    )}
                    <span
                      className={cn(
                        'relative z-10 flex h-4 w-4 items-center justify-center rounded-full text-[10px] tabular-nums',
                        active
                          ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-fg)]'
                          : 'bg-[var(--border-hairline)] text-[var(--fg-secondary)]',
                      )}
                    >
                      {idx + 1}
                    </span>
                    <span className="relative z-10">{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
