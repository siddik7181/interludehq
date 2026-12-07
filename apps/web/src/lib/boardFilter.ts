import type { CardGroup, RetroCard } from '../model/types';

export interface BoardFilterState {
  query: string;
  authorId: string; // 'all' or authorId
  columnId: string; // 'all' or columnId
}

export interface BoardAuthorOption {
  id: string;
  name: string;
  count: number;
}

export function hasActiveBoardFilter(filter: BoardFilterState): boolean {
  return (
    filter.query.trim().length > 0 ||
    filter.authorId !== 'all' ||
    filter.columnId !== 'all'
  );
}

export function extractCardAuthors(cards: RetroCard[]): BoardAuthorOption[] {
  const map = new Map<string, BoardAuthorOption>();
  for (const card of cards) {
    const existing = map.get(card.authorId);
    if (existing) {
      existing.count += 1;
      // Keep latest non-empty author display name
      if (card.authorName) existing.name = card.authorName;
    } else {
      map.set(card.authorId, {
        id: card.authorId,
        name: card.authorName || 'Guest',
        count: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export interface FilterRetroCardOptions {
  filter: BoardFilterState;
  groupsById: ReadonlyMap<string, CardGroup>;
  blurOthersActive: boolean;
  currentUserId: string;
}

/**
 * Determines whether a single card matches the active Comments/Group filter.
 * Privacy guard: when `blurOthersActive` is true (Comments step with blur enabled),
 * keyword queries NEVER match against blurred teammates' hidden card text.
 */
export function cardMatchesFilter(
  card: RetroCard,
  opts: FilterRetroCardOptions,
): boolean {
  const { filter, groupsById, blurOthersActive, currentUserId } = opts;

  if (filter.columnId !== 'all' && card.columnId !== filter.columnId) {
    return false;
  }

  if (filter.authorId !== 'all' && card.authorId !== filter.authorId) {
    return false;
  }

  const normalizedQuery = filter.query.trim().toLowerCase();
  if (!normalizedQuery) return true;

  const isBlurred = blurOthersActive && card.authorId !== currentUserId;
  if (isBlurred) {
    // Only allow matching author name (which is visible), never blurred card content.
    return card.authorName.toLowerCase().includes(normalizedQuery);
  }

  if (
    card.content.toLowerCase().includes(normalizedQuery) ||
    card.authorName.toLowerCase().includes(normalizedQuery)
  ) {
    return true;
  }

  if (card.groupId) {
    const grp = groupsById.get(card.groupId);
    if (
      grp &&
      (grp.title.toLowerCase().includes(normalizedQuery) ||
        grp.topic.toLowerCase().includes(normalizedQuery))
    ) {
      return true;
    }
  }

  return false;
}
