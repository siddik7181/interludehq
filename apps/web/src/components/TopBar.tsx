import { useEffect, useMemo, useRef, useState } from 'react';
import type * as Y from 'yjs';
import { AnimatePresence, motion } from 'motion/react';
import { toast } from 'sonner';
import {
  Check,
  Crown,
  Hand,
  Link2,
  LogOut,
  Pause,
  Pencil,
  Play,
  Plus,
  Redo2,
  RefreshCw,
  RotateCcw,
  Timer,
  Undo2,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  addTimerMinute,
  claimFacilitator,
  clearRaisedHands,
  pauseTimer,
  resetTimer,
  resumeTimer,
  setFacilitator,
  setStep,
  startTimer,
} from '../model/store';
import { RETRO_STEPS, type Participant, type RetroStep, type RoomSnapshot } from '../model/types';
import type { ConnectionStatus } from '../sync/provider';
import {
  TIMER_CHIME_INTERVAL_MS,
  TIMER_CHIME_REPEAT_COUNT,
  isTimerSoundMuted,
  playTimerChime,
  setTimerSoundMuted,
  stopTimerChime,
} from '../lib/sound';
import { Button, PopoverMenu, ThemeToggle, Tip } from './ui/primitives';
import { UserAvatar } from './ui/UserAvatar';
import { cn } from '../lib/cn';

const HOST_RECOVERY_GRACE_MS = 20_000;

interface TopBarProps {
  doc: Y.Doc;
  snapshot: RoomSnapshot;
  participants: Participant[];
  currentUserId: string;
  status: ConnectionStatus;
  pendingEdits: number;
  isBrowserOffline: boolean;
  onReconnectNow: () => void;
  isHandRaised: boolean;
  onToggleHand: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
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
  pendingEdits,
  isBrowserOffline,
  onReconnectNow,
  isHandRaised,
  onToggleHand,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onEditProfile,
  onLeave,
}: TopBarProps) {
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [timerMuted, setTimerMuted] = useState(() => isTimerSoundMuted());
  const [blinkEndAt, setBlinkEndAt] = useState<number | null>(null);
  const [hostOfflineSince, setHostOfflineSince] = useState<number | null>(null);
  const [hasConnectedOnce, setHasConnectedOnce] = useState(false);
  const wasOfflineBannerRef = useRef(false);
  const hadPendingEditsRef = useRef(false);
  const wasRunningEndRef = useRef<number | null>(null);
  const chimedEndRef = useRef<number | null>(null);

  const isFacilitator =
    Boolean(snapshot.facilitatorId) && snapshot.facilitatorId === currentUserId;

  const showOfflineBanner =
    isBrowserOffline ||
    status === 'disconnected' ||
    status === 'error' ||
    (status === 'connecting' && hasConnectedOnce);

  useEffect(() => {
    if (pendingEdits > 0) {
      hadPendingEditsRef.current = true;
    }
  }, [pendingEdits]);

  useEffect(() => {
    if (showOfflineBanner) {
      wasOfflineBannerRef.current = true;
    }
  }, [showOfflineBanner]);

  useEffect(() => {
    if (status === 'connected' && !isBrowserOffline) {
      setHasConnectedOnce(true);
      if (wasOfflineBannerRef.current) {
        wasOfflineBannerRef.current = false;
        const hadPending = hadPendingEditsRef.current;
        hadPendingEditsRef.current = false;
        toast.success(
          hadPending ? 'Back online — queued edits synced' : 'Back online — live sync restored',
        );
      }
    }
  }, [status, isBrowserOffline]);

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

  // Synthesized 3x chime + synced 3x red blink when an actively running timer reaches 00:00
  useEffect(() => {
    const endsAt = snapshot.config.timerEndsAt;
    if (!endsAt) {
      wasRunningEndRef.current = null;
      setBlinkEndAt(null);
      stopTimerChime();
      return;
    }
    if (isRunning) {
      wasRunningEndRef.current = endsAt;
      setBlinkEndAt(null);
      stopTimerChime();
    } else if (
      isExpired &&
      wasRunningEndRef.current === endsAt &&
      chimedEndRef.current !== endsAt
    ) {
      chimedEndRef.current = endsAt;
      setBlinkEndAt(endsAt);
      playTimerChime(TIMER_CHIME_REPEAT_COUNT);
      toast('Timer finished');
    }
  }, [snapshot.config.timerEndsAt, isRunning, isExpired]);

  // Clear blink state safely (also handles prefers-reduced-motion where animationend won't fire)
  useEffect(() => {
    if (blinkEndAt === null) return;
    const id = window.setTimeout(
      () => setBlinkEndAt(null),
      TIMER_CHIME_REPEAT_COUNT * TIMER_CHIME_INTERVAL_MS + 150,
    );
    return () => window.clearTimeout(id);
  }, [blinkEndAt]);

  useEffect(() => () => stopTimerChime(), []);

  // Host disconnect recovery: detect if host is absent from connected peers for 20s
  const hostPresent =
    !snapshot.facilitatorId || participants.some((p) => p.id === snapshot.facilitatorId);
  const shouldTrackHostOffline =
    snapshot.initialized &&
    status === 'connected' &&
    Boolean(snapshot.facilitatorId) &&
    !isFacilitator &&
    !hostPresent;

  useEffect(() => {
    if (!shouldTrackHostOffline) {
      setHostOfflineSince(null);
      return;
    }
    setHostOfflineSince((prev) => prev ?? Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [shouldTrackHostOffline]);

  const hostOfflineElapsedMs = hostOfflineSince ? Math.max(0, now - hostOfflineSince) : 0;
  const canClaimHost =
    shouldTrackHostOffline &&
    hostOfflineSince !== null &&
    hostOfflineElapsedMs >= HOST_RECOVERY_GRACE_MS;
  const claimCountdownSec =
    shouldTrackHostOffline && hostOfflineSince !== null && !canClaimHost
      ? Math.ceil((HOST_RECOVERY_GRACE_MS - hostOfflineElapsedMs) / 1000)
      : 0;

  // Speaking queue (sorted by oldest raised hand first, deduped by user id)
  const speakingQueue = useMemo(() => {
    const byUser = new Map<string, Participant>();
    for (const p of participants) {
      if (
        typeof p.handRaisedAt === 'number' &&
        p.handRaisedAt > snapshot.config.handsClearedAt
      ) {
        const existing = byUser.get(p.id);
        if (!existing || (existing.handRaisedAt ?? Infinity) > p.handRaisedAt) {
          byUser.set(p.id, p);
        }
      }
    }
    return Array.from(byUser.values()).sort((a, b) => {
      const diff = (a.handRaisedAt ?? 0) - (b.handRaisedAt ?? 0);
      return diff !== 0 ? diff : a.clientId - b.clientId;
    });
  }, [participants, snapshot.config.handsClearedAt]);

  const handRankByUserId = useMemo(() => {
    const map = new Map<string, number>();
    speakingQueue.forEach((p, idx) => map.set(p.id, idx + 1));
    return map;
  }, [speakingQueue]);

  const myHandRank = handRankByUserId.get(currentUserId) ?? null;

  // Ready checkmarks apply on Comments and Vote steps
  const showReadyBadges =
    snapshot.mode === 'retro' && (snapshot.step === 'comments' || snapshot.step === 'vote');
  const readyUserIds = useMemo(() => {
    const set = new Set<string>();
    if (!showReadyBadges) return set;
    for (const p of participants) {
      if (p.readyStep === snapshot.step) set.add(p.id);
    }
    return set;
  }, [participants, showReadyBadges, snapshot.step]);

  const handleToggleMute = () => {
    const next = !timerMuted;
    setTimerMuted(next);
    setTimerSoundMuted(next);
    toast(next ? 'Timer chime muted' : 'Timer chime enabled');
  };

  const handleClaimHost = () => {
    const activeIds = participants.map((p) => p.id);
    if (claimFacilitator(doc, currentUserId, activeIds)) {
      toast.success('You are now the host');
    } else {
      toast.error('Host is back online');
    }
  };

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
    !isBrowserOffline && status === 'connected'
      ? 'bg-[#2E8B57]'
      : !isBrowserOffline && status === 'connecting'
        ? 'bg-[#C4821D] animate-pulse'
        : 'bg-[#C94A3F]';

  const statusTooltip = isBrowserOffline
    ? 'Offline — edits saved locally · E2E Encrypted'
    : status === 'connected'
      ? 'Live · E2E Encrypted'
      : status === 'connecting'
        ? 'Connecting… · E2E Encrypted'
        : 'Offline — syncing when back · E2E Encrypted';

  const offlineMessage =
    status === 'error'
      ? 'Connection error — edits saved locally, retry to reconnect'
      : pendingEdits > 0
        ? `Offline — ${pendingEdits} ${pendingEdits === 1 ? 'edit' : 'edits'} saved locally, syncing when back`
        : 'Offline — edits saved locally, syncing when back';

  return (
    <header className="no-print sticky top-0 z-20 border-b border-[var(--border-hairline)] bg-[var(--bg-glass)] backdrop-blur-xl">
      <div className="mx-auto grid max-w-7xl grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2.5 sm:px-6">
        {/* Session Title & Connection Indicator */}
        <div className="flex min-w-0 items-center gap-2.5">
          <Tip label={statusTooltip}>
            <span className="flex h-2.5 w-2.5 shrink-0 items-center justify-center">
              <span className={cn('h-2 w-2 rounded-full', statusColor)} />
            </span>
          </Tip>
          <h1 className="truncate text-[14px] font-semibold tracking-[-0.015em] text-[var(--fg-primary)]">
            {snapshot.title}
          </h1>
          {canClaimHost && (
            <Tip label="Original host disconnected — take over facilitation">
              <button
                type="button"
                onClick={handleClaimHost}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--tag-amber-bg)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--tag-amber-fg)] transition hover:opacity-85"
              >
                <Crown className="h-3 w-3" />
                Claim host
              </button>
            </Tip>
          )}
          {!canClaimHost && claimCountdownSec > 0 && hostOfflineElapsedMs >= 3000 && (
            <span className="hidden shrink-0 rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] tabular-nums text-[var(--fg-muted)] md:inline-flex">
              Host offline ({claimCountdownSec}s)
            </span>
          )}
        </div>

        {/* Synced Timer Pill */}
        <div
          onAnimationEnd={(e) => {
            if (e.animationName === 'timer-expired-blink') setBlinkEndAt(null);
          }}
          className={cn(
            'flex items-center gap-1 rounded-full border px-3 py-1 transition-colors',
            isExpired
              ? 'border-[var(--danger-border)] bg-[var(--danger-bg)]'
              : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)]',
            isExpired && blinkEndAt !== null && 'animate-timer-expired-blink',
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
          <Tip label={timerMuted ? 'Unmute timer chime' : 'Mute timer chime'}>
            <button
              type="button"
              onClick={handleToggleMute}
              className="flex h-5 w-5 items-center justify-center rounded-full text-[var(--fg-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
              aria-label={timerMuted ? 'Unmute timer chime' : 'Mute timer chime'}
            >
              {timerMuted ? (
                <VolumeX className="h-3 w-3" />
              ) : (
                <Volume2 className="h-3 w-3" />
              )}
            </button>
          </Tip>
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
          {/* Undo / Redo */}
          {snapshot.initialized && (
            <div className="hidden items-center gap-0.5 sm:flex">
              <Tip label="Undo (⌘Z / Ctrl+Z)">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!canUndo}
                  onClick={onUndo}
                  className="w-7 px-0"
                  aria-label="Undo"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                </Button>
              </Tip>
              <Tip label="Redo (⇧⌘Z / Ctrl+Y)">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={!canRedo}
                  onClick={onRedo}
                  className="w-7 px-0"
                  aria-label="Redo"
                >
                  <Redo2 className="h-3.5 w-3.5" />
                </Button>
              </Tip>
            </div>
          )}

          {/* Raise Hand Toggle */}
          {snapshot.initialized && (
            <Tip label={isHandRaised ? 'Lower hand' : 'Raise hand to speak'}>
              <button
                type="button"
                onClick={onToggleHand}
                className={cn(
                  'inline-flex h-7 items-center gap-1 rounded-lg px-2 text-xs font-medium transition',
                  isHandRaised
                    ? 'bg-[var(--tag-amber-bg)] text-[var(--tag-amber-fg)]'
                    : 'text-[var(--fg-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]',
                )}
              >
                <Hand className="h-3.5 w-3.5" />
                {myHandRank !== null && (
                  <span className="tabular-nums font-semibold">#{myHandRank}</span>
                )}
              </button>
            </Tip>
          )}

          <PopoverMenu
            trigger={
              <button
                type="button"
                className="flex items-center gap-1.5 rounded-lg px-2 py-1 transition hover:bg-[var(--bg-hover)]"
              >
                <div className="flex -space-x-1.5">
                  {participants.slice(0, 4).map((p) => {
                    const isUserReady = readyUserIds.has(p.id);
                    const rank = handRankByUserId.get(p.id);
                    return (
                      <span key={p.clientId} className="relative inline-flex">
                        <UserAvatar
                          name={p.name}
                          seed={p.avatarSeed}
                          size={26}
                          className="ring-2 ring-[var(--bg-canvas)]"
                        />
                        {rank !== undefined && (
                          <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#C4821D] px-0.5 text-[9px] font-bold leading-none text-white ring-1 ring-[var(--bg-canvas)]">
                            {rank}
                          </span>
                        )}
                        {isUserReady && (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#2E8B57] text-white ring-1 ring-[var(--bg-canvas)]">
                            <Check className="h-2 w-2 stroke-[3]" />
                          </span>
                        )}
                      </span>
                    );
                  })}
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
                const isUserReady = readyUserIds.has(p.id);
                const rank = handRankByUserId.get(p.id);
                return (
                  <div
                    key={p.clientId}
                    className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-[var(--bg-hover)]"
                  >
                    <div className="flex items-center gap-2">
                      <span className="relative inline-flex shrink-0">
                        <UserAvatar name={p.name} seed={p.avatarSeed} size={26} />
                        {isUserReady && (
                          <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#2E8B57] text-white ring-1 ring-[var(--bg-elevated)]">
                            <Check className="h-2 w-2 stroke-[3]" />
                          </span>
                        )}
                      </span>
                      <span className="font-medium text-[var(--fg-primary)]">
                        {p.name}
                        {isMe && (
                          <span className="ml-1 text-[var(--fg-muted)]">(you)</span>
                        )}
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      {rank !== undefined && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[var(--tag-amber-bg)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--tag-amber-fg)]">
                          ✋ #{rank}
                        </span>
                      )}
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
            {canClaimHost && (
              <div className="mt-1.5 border-t border-[var(--border-hairline)] pt-1.5">
                <button
                  type="button"
                  onClick={handleClaimHost}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--tag-amber-bg)] px-2.5 py-1.5 text-xs font-medium text-[var(--tag-amber-fg)] transition hover:opacity-85"
                >
                  <Crown className="h-3.5 w-3.5" />
                  Host offline — Claim host
                </button>
              </div>
            )}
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

      {/* Live Speaking Queue Strip (only visible when at least one hand is raised) */}
      {speakingQueue.length > 0 && (
        <div className="border-t border-[var(--border-hairline)] bg-[var(--tag-amber-bg)]/55">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="inline-flex items-center gap-1 font-medium text-[var(--tag-amber-fg)]">
                <Hand className="h-3.5 w-3.5" />
                Speaking queue
              </span>
              {speakingQueue.map((p, idx) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] py-0.5 pl-1 pr-2 text-xs text-[var(--fg-primary)]"
                >
                  <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[var(--tag-amber-bg)] text-[10px] font-semibold tabular-nums text-[var(--tag-amber-fg)]">
                    #{idx + 1}
                  </span>
                  <UserAvatar name={p.name} seed={p.avatarSeed} size={16} />
                  <span className="font-medium">{p.name}</span>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              {isHandRaised && (
                <button
                  type="button"
                  onClick={onToggleHand}
                  className="rounded-md px-2 py-0.5 text-[11px] font-medium text-[var(--fg-secondary)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--fg-primary)]"
                >
                  Lower hand
                </button>
              )}
              {isFacilitator && (
                <button
                  type="button"
                  onClick={() => {
                    clearRaisedHands(doc);
                    toast('Speaking queue cleared');
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-secondary)] transition hover:text-[var(--fg-primary)]"
                >
                  <X className="h-3 w-3" />
                  Clear queue
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Calm Offline Queue Strip (only shown on actual offline / disconnect / error) */}
      <AnimatePresence initial={false}>
        {showOfflineBanner && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            role="status"
            aria-live="polite"
            className={cn(
              'overflow-hidden border-t border-[var(--border-hairline)]',
              status === 'error'
                ? 'bg-[var(--danger-bg)] text-[var(--danger-fg)]'
                : 'bg-[var(--tag-amber-bg)] text-[var(--tag-amber-fg)]',
            )}
          >
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs sm:px-6">
              <div className="flex items-center gap-2 font-medium">
                <WifiOff className="h-3.5 w-3.5 shrink-0" />
                <span>{offlineMessage}</span>
              </div>
              {!isBrowserOffline && status !== 'connected' && (
                <button
                  type="button"
                  onClick={onReconnectNow}
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-primary)] shadow-card transition hover:opacity-85"
                >
                  <RefreshCw className={cn('h-3 w-3', status === 'connecting' && 'animate-spin')} />
                  Retry now
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
