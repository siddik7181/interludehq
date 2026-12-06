import { useMemo } from 'react';
import { createAvatar } from '@dicebear/core';
import * as notionists from '@dicebear/notionists';
import { cn } from '../../lib/cn';

const PASTEL_BACKGROUNDS = [
  'd3ebd9', // sage
  'd2e6f7', // mist
  'f7e6c4', // sand
  'f7d6d3', // coral
  'e4daf5', // plum
  'ccece6', // mint
  'fce1cc', // peach
  'e8e6df', // stone
];

const avatarCache = new Map<string, string>();
const MAX_CACHE_ENTRIES = 200;

export function getEffectiveAvatarSeed(name: string, seed?: string | null): string {
  return seed?.trim() || name.trim() || 'Interlude';
}

export function buildAvatarDataUri(seed: string): string {
  const normalized = seed.trim() || 'Interlude';
  const cached = avatarCache.get(normalized);
  if (cached) return cached;

  const uri = createAvatar(notionists, {
    seed: normalized,
    backgroundColor: PASTEL_BACKGROUNDS,
    backgroundType: ['solid'],
    scale: 100,
  }).toDataUri();

  if (avatarCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = avatarCache.keys().next().value;
    if (oldestKey !== undefined) avatarCache.delete(oldestKey);
  }
  avatarCache.set(normalized, uri);
  return uri;
}

export function getAvatarSignature(name: string, seed?: string | null): string {
  return buildAvatarDataUri(getEffectiveAvatarSeed(name, seed));
}

function randomSeedToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    return `av_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
  }
  return `av_${Math.random().toString(36).slice(2, 12)}`;
}

export function generateRandomAvatarSeed(takenSignatures?: ReadonlySet<string>): string {
  for (let i = 0; i < 64; i++) {
    const candidate = randomSeedToken();
    if (!takenSignatures || !takenSignatures.has(buildAvatarDataUri(candidate))) {
      return candidate;
    }
  }
  return `${randomSeedToken()}_${Date.now().toString(36)}`;
}

export function pickUniqueAvatarSeed(
  preferredSeed: string,
  takenSignatures: ReadonlySet<string>,
  salt = '',
): string {
  const base = preferredSeed.trim() || 'Interlude';
  if (!takenSignatures.has(buildAvatarDataUri(base))) {
    return base;
  }

  const prefix = salt ? `${base}#${salt}` : base;
  for (let i = 1; i <= 64; i++) {
    const candidate = `${prefix}#${i}`;
    if (!takenSignatures.has(buildAvatarDataUri(candidate))) {
      return candidate;
    }
  }

  return generateRandomAvatarSeed(takenSignatures);
}

export interface AvatarPeer {
  clientId: number;
  id: string;
  name: string;
  avatarSeed?: string | null;
  avatarClaimedAt?: number;
}

export interface HistoricalAvatar {
  userId: string;
  name: string;
  avatarSeed?: string | null;
}

export function collectTakenAvatarSignatures(params: {
  participants: ReadonlyArray<AvatarPeer>;
  localClientId: number;
  localUserId: string;
  historicalAvatars?: ReadonlyArray<HistoricalAvatar>;
}): Set<string> {
  const taken = new Set<string>();
  const activeUserIds = new Set<string>();

  for (const p of params.participants) {
    activeUserIds.add(p.id);
    if (p.clientId === params.localClientId) continue;
    taken.add(getAvatarSignature(p.name, p.avatarSeed));
  }

  if (params.historicalAvatars) {
    for (const h of params.historicalAvatars) {
      if (h.userId === params.localUserId || activeUserIds.has(h.userId)) continue;
      taken.add(getAvatarSignature(h.name, h.avatarSeed));
    }
  }

  return taken;
}

/**
 * Guarantees every participant in a room renders with a unique avatar signature,
 * deterministically ordered by earliest `avatarClaimedAt` then smallest `clientId`.
 * Avoids collisions with disconnected authors' historical card/icebreaker avatars too.
 */
export function dedupeParticipantAvatars<T extends AvatarPeer>(
  participants: ReadonlyArray<T>,
  historicalAvatars?: ReadonlyArray<HistoricalAvatar>,
): T[] {
  const seen = new Set<string>();
  const activeUserIds = new Set(participants.map((p) => p.id));

  if (historicalAvatars) {
    for (const h of historicalAvatars) {
      if (activeUserIds.has(h.userId)) continue;
      seen.add(getAvatarSignature(h.name, h.avatarSeed));
    }
  }

  const ordered = [...participants].sort((a, b) => {
    const claimDiff = (a.avatarClaimedAt ?? 0) - (b.avatarClaimedAt ?? 0);
    if (claimDiff !== 0) return claimDiff;
    return a.clientId - b.clientId;
  });

  const assignedByClientId = new Map<number, string>();
  for (const p of ordered) {
    const preferred = getEffectiveAvatarSeed(p.name, p.avatarSeed);
    const uniqueSeed = pickUniqueAvatarSeed(preferred, seen, String(p.clientId));
    seen.add(buildAvatarDataUri(uniqueSeed));
    assignedByClientId.set(p.clientId, uniqueSeed);
  }

  return participants.map((p) => {
    const uniqueSeed = assignedByClientId.get(p.clientId);
    if (!uniqueSeed || uniqueSeed === p.avatarSeed) return p;
    return { ...p, avatarSeed: uniqueSeed };
  });
}

/**
 * Deterministic, oscillation-free P2P avatar collision resolver.
 * Earlier `avatarClaimedAt` wins (missing/legacy treated as 0); ties break by smaller `clientId`.
 * Returns a new unique seed only when the local client must yield, otherwise null.
 */
export function resolveLocalAvatarCollision(params: {
  participants: ReadonlyArray<AvatarPeer>;
  localClientId: number;
  localUserId: string;
  localName: string;
  localAvatarSeed: string;
  localClaimedAt: number;
  historicalAvatars?: ReadonlyArray<HistoricalAvatar>;
}): string | null {
  const mySeed = getEffectiveAvatarSeed(params.localName, params.localAvatarSeed);
  const mySignature = buildAvatarDataUri(mySeed);
  const activeUserIds = new Set<string>();
  let mustYield = false;

  for (const p of params.participants) {
    activeUserIds.add(p.id);
    if (p.clientId === params.localClientId) continue;
    if (getAvatarSignature(p.name, p.avatarSeed) !== mySignature) continue;
    const otherClaimedAt = p.avatarClaimedAt ?? 0;
    if (
      otherClaimedAt < params.localClaimedAt ||
      (otherClaimedAt === params.localClaimedAt && p.clientId < params.localClientId)
    ) {
      mustYield = true;
      break;
    }
  }

  if (!mustYield && params.historicalAvatars) {
    for (const h of params.historicalAvatars) {
      if (h.userId === params.localUserId || activeUserIds.has(h.userId)) continue;
      if (getAvatarSignature(h.name, h.avatarSeed) === mySignature) {
        mustYield = true;
        break;
      }
    }
  }

  if (!mustYield) return null;

  const taken = collectTakenAvatarSignatures({
    participants: params.participants,
    localClientId: params.localClientId,
    localUserId: params.localUserId,
    historicalAvatars: params.historicalAvatars,
  });

  return pickUniqueAvatarSeed(mySeed, taken, String(params.localClientId));
}

interface UserAvatarProps {
  name: string;
  seed?: string | null;
  size?: number;
  className?: string;
}

export function UserAvatar({ name, seed, size = 24, className }: UserAvatarProps) {
  const effectiveSeed = getEffectiveAvatarSeed(name, seed);
  const src = useMemo(() => buildAvatarDataUri(effectiveSeed), [effectiveSeed]);

  return (
    <img
      src={src}
      alt={name || 'Avatar'}
      width={size}
      height={size}
      draggable={false}
      style={{ width: size, height: size }}
      className={cn(
        'shrink-0 select-none rounded-full bg-[var(--bg-subtle)] object-cover',
        className,
      )}
    />
  );
}
