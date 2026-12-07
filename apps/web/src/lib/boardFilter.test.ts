import { describe, expect, it } from 'vitest';
import type { CardGroup, RetroCard } from '../model/types';
import {
  cardMatchesFilter,
  extractCardAuthors,
  hasActiveBoardFilter,
  type BoardFilterState,
} from './boardFilter';

const CARDS: RetroCard[] = [
  {
    id: 'c1',
    columnId: 'col-good',
    authorId: 'u-alice',
    authorName: 'Alice',
    content: 'Fast staging deploys this sprint',
    groupId: 'g1',
    createdAt: 1,
  },
  {
    id: 'c2',
    columnId: 'col-bad',
    authorId: 'u-bob',
    authorName: 'Bob',
    content: 'Secret payroll outage caused stress',
    groupId: null,
    createdAt: 2,
  },
  {
    id: 'c3',
    columnId: 'col-good',
    authorId: 'u-alice',
    authorName: 'Alice',
    content: 'Great pairing session on auth',
    groupId: null,
    createdAt: 3,
  },
];

const GROUPS = new Map<string, CardGroup>([
  [
    'g1',
    {
      id: 'g1',
      columnId: 'col-good',
      title: 'Release Velocity',
      topic: 'ci-cd',
    },
  ],
]);

const EMPTY_FILTER: BoardFilterState = { query: '', authorId: 'all', columnId: 'all' };

describe('boardFilter', () => {
  it('detects active filter state', () => {
    expect(hasActiveBoardFilter(EMPTY_FILTER)).toBe(false);
    expect(hasActiveBoardFilter({ ...EMPTY_FILTER, query: '   ' })).toBe(false);
    expect(hasActiveBoardFilter({ ...EMPTY_FILTER, query: 'deploy' })).toBe(true);
    expect(hasActiveBoardFilter({ ...EMPTY_FILTER, authorId: 'u-alice' })).toBe(true);
    expect(hasActiveBoardFilter({ ...EMPTY_FILTER, columnId: 'col-bad' })).toBe(true);
  });

  it('extracts sorted author list with card counts', () => {
    expect(extractCardAuthors(CARDS)).toEqual([
      { id: 'u-alice', name: 'Alice', count: 2 },
      { id: 'u-bob', name: 'Bob', count: 1 },
    ]);
  });

  it('filters by keyword, author, column, and group title/topic', () => {
    expect(
      cardMatchesFilter(CARDS[0], {
        filter: { query: 'velocity', authorId: 'all', columnId: 'all' },
        groupsById: GROUPS,
        blurOthersActive: false,
        currentUserId: 'u-bob',
      }),
    ).toBe(true);

    expect(
      cardMatchesFilter(CARDS[0], {
        filter: { query: 'ci-cd', authorId: 'u-alice', columnId: 'col-good' },
        groupsById: GROUPS,
        blurOthersActive: false,
        currentUserId: 'u-bob',
      }),
    ).toBe(true);

    expect(
      cardMatchesFilter(CARDS[0], {
        filter: { query: '', authorId: 'u-bob', columnId: 'all' },
        groupsById: GROUPS,
        blurOthersActive: false,
        currentUserId: 'u-bob',
      }),
    ).toBe(false);
  });

  it('never leaks blurred teammates card text via keyword search while keeping own cards searchable', () => {
    // Alice searches for a word inside Bob's blurred card — MUST NOT match!
    expect(
      cardMatchesFilter(CARDS[1], {
        filter: { query: 'payroll', authorId: 'all', columnId: 'all' },
        groupsById: GROUPS,
        blurOthersActive: true,
        currentUserId: 'u-alice',
      }),
    ).toBe(false);

    // Searching Bob's visible author name still works while blurred.
    expect(
      cardMatchesFilter(CARDS[1], {
        filter: { query: 'bob', authorId: 'all', columnId: 'all' },
        groupsById: GROUPS,
        blurOthersActive: true,
        currentUserId: 'u-alice',
      }),
    ).toBe(true);

    // Bob's own card remains searchable to Bob even when blurOthers is active.
    expect(
      cardMatchesFilter(CARDS[1], {
        filter: { query: 'payroll', authorId: 'all', columnId: 'all' },
        groupsById: GROUPS,
        blurOthersActive: true,
        currentUserId: 'u-bob',
      }),
    ).toBe(true);
  });
});
