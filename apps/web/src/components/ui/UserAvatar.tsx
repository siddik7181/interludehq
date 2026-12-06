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

export function buildAvatarDataUri(seed: string): string {
  const normalized = seed.trim() || 'OpenRetro';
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

interface UserAvatarProps {
  name: string;
  seed?: string | null;
  size?: number;
  className?: string;
}

export function UserAvatar({ name, seed, size = 24, className }: UserAvatarProps) {
  const effectiveSeed = seed?.trim() || name.trim() || 'OpenRetro';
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
