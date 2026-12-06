import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import {
  addActionItem,
  addCard,
  castVote,
  computeRadarSummary,
  computeRotiSummary,
  getSortedDiscussionItems,
  initRadarDoc,
  initRetroDoc,
  isOwnVoteTarget,
  mergeCardsIntoGroup,
  pickRandomIcebreakerSpeaker,
  readSnapshot,
  removeVote,
  renameGroup,
  resetIcebreakerRound,
  setFacilitator,
  setIcebreakerQuestion,
  setRadarScore,
  setRotiScore,
  ungroupCard,
} from './store';
import { getAllIcebreakerQuestions, ICEBREAKER_QUESTION_COUNT } from './icebreakers';
import { exportRadarCsv, exportRetroCsv, exportRetroMarkdown } from './export';
import { RADAR_TEMPLATES, RETRO_TEMPLATES } from './templates';
import { buildAvatarDataUri } from '../components/ui/UserAvatar';

describe('Retro Yjs model & exports', () => {
  it('enforces per-voter vote budget and groups/ungroups cards cleanly', () => {
    const doc = new Y.Doc();
    initRetroDoc(doc, {
      title: 'Sprint 42 Retro',
      columns: RETRO_TEMPLATES[0].columns,
      facilitatorId: 'u1',
      maxVotes: 2,
    });

    const snap0 = readSnapshot(doc);
    const colId = snap0.columns[0].id;
    const c1 = addCard(doc, { columnId: colId, authorId: 'u1', authorName: 'Alice', content: 'CI is slow' });
    const c2 = addCard(doc, { columnId: colId, authorId: 'u2', authorName: 'Bob', content: 'Tests take 20m' });

    const groupId = mergeCardsIntoGroup(doc, c1, c2);
    expect(groupId).toBeTruthy();
    renameGroup(doc, groupId!, { title: 'Build Speed', topic: 'ci' });

    expect(castVote(doc, 'u1', groupId!)).toBe(true);
    expect(castVote(doc, 'u1', groupId!)).toBe(true);
    // 3rd vote exceeds maxVotes=2
    expect(castVote(doc, 'u1', groupId!)).toBe(false);

    removeVote(doc, 'u1', groupId!);
    expect(castVote(doc, 'u1', groupId!)).toBe(true);

    addActionItem(doc, 'Parallelize Jest shards', 'Alice');
    setRotiScore(doc, 'u1', 5);
    setRotiScore(doc, 'u2', 4);

    const snap = readSnapshot(doc);
    const items = getSortedDiscussionItems(snap);
    expect(items).toHaveLength(1);
    expect(items[0].votes).toBe(2);
    expect(items[0].title).toBe('Build Speed');

    const roti = computeRotiSummary(snap.roti);
    expect(roti.average).toBe(4.5);
    expect(roti.count).toBe(2);

    const md = exportRetroMarkdown(snap);
    expect(md).toContain('# Sprint 42 Retro');
    expect(md).toContain('[2 votes] Build Speed `#ci`');
    expect(md).toContain('Parallelize Jest shards');

    const csv = exportRetroCsv(snap);
    expect(csv).toContain('Build Speed');
    expect(csv).toContain('Action');

    // Ungrouping one card dissolves the 1-card group automatically.
    ungroupCard(doc, c1);
    expect(readSnapshot(doc).groups).toHaveLength(0);
  });

  it('aggregates Team Radar scores accurately', () => {
    const doc = new Y.Doc();
    initRadarDoc(doc, {
      title: 'Q4 Health Check',
      axes: RADAR_TEMPLATES[0].axes,
      facilitatorId: 'u1',
    });

    const snap0 = readSnapshot(doc);
    const speedAxis = snap0.radarAxes[0].id;
    setRadarScore(doc, 'u1', speedAxis, 5);
    setRadarScore(doc, 'u2', speedAxis, 3);

    const snap = readSnapshot(doc);
    const stats = computeRadarSummary(snap.radarAxes, snap.radarScores);
    expect(stats[0].average).toBe(4);
    expect(stats[0].min).toBe(3);
    expect(stats[0].max).toBe(5);

    expect(exportRadarCsv(snap)).toContain('Speed');
  });

  it('provides 2,000+ unique icebreaker questions and cycles spotlight speakers without repeats', () => {
    const all = getAllIcebreakerQuestions();
    expect(ICEBREAKER_QUESTION_COUNT).toBeGreaterThanOrEqual(2000);
    expect(new Set(all).size).toBe(all.length);
    expect(all.every((q) => q.trim().endsWith('?'))).toBe(true);

    const doc = new Y.Doc();
    initRetroDoc(doc, {
      title: 'Icebreaker Check',
      columns: RETRO_TEMPLATES[0].columns,
      facilitatorId: 'u1',
    });

    const initial = readSnapshot(doc);
    expect(initial.step).toBe('icebreaker');
    expect(initial.icebreaker.speakerId).toBeNull();
    expect(initial.icebreaker.question.endsWith('?')).toBe(true);

    const people = [
      { id: 'u1', name: 'Alice', color: '#0ea5e9' },
      { id: 'u2', name: 'Bob', color: '#10b981' },
      { id: 'u3', name: 'Cara', color: '#f59e0b' },
    ];

    const firstRound = new Set<string>();
    for (let i = 0; i < people.length; i++) {
      const picked = pickRandomIcebreakerSpeaker(doc, people);
      expect(picked).not.toBeNull();
      firstRound.add(picked!.id);
    }
    expect(firstRound.size).toBe(3);

    // Next pick starts a fresh round and does not immediately repeat the last speaker
    const lastId = readSnapshot(doc).icebreaker.speakerId;
    const nextRoundFirst = pickRandomIcebreakerSpeaker(doc, people);
    expect(nextRoundFirst!.id).not.toBe(lastId);

    setIcebreakerQuestion(doc, 'What is your favorite midnight snack?');
    expect(readSnapshot(doc).icebreaker.question).toBe('What is your favorite midnight snack?');

    resetIcebreakerRound(doc);
    expect(readSnapshot(doc).icebreaker.speakerId).toBeNull();
    expect(readSnapshot(doc).icebreaker.askedIds).toEqual([]);
  });

  it('allows only the current host to transfer host role', () => {
    const doc = new Y.Doc();
    initRetroDoc(doc, {
      title: 'Host Guard',
      columns: RETRO_TEMPLATES[0].columns,
      facilitatorId: 'u1',
    });

    // Non-host cannot steal or reassign host
    expect(setFacilitator(doc, 'u2', 'u2')).toBe(false);
    expect(setFacilitator(doc, 'u3', 'u2')).toBe(false);
    expect(readSnapshot(doc).facilitatorId).toBe('u1');

    // Current host can assign host to someone else
    expect(setFacilitator(doc, 'u2', 'u1')).toBe(true);
    expect(readSnapshot(doc).facilitatorId).toBe('u2');

    // Previous host can no longer take it back
    expect(setFacilitator(doc, 'u1', 'u1')).toBe(false);
    expect(readSnapshot(doc).facilitatorId).toBe('u2');
  });

  it('prevents participants from voting on their own comments or self-only groups', () => {
    const doc = new Y.Doc();
    initRetroDoc(doc, {
      title: 'No Self Voting',
      columns: RETRO_TEMPLATES[0].columns,
      facilitatorId: 'u1',
      maxVotes: 5,
    });

    const colId = readSnapshot(doc).columns[0].id;
    const alice1 = addCard(doc, { columnId: colId, authorId: 'u1', authorName: 'Alice', content: 'A1' });
    const alice2 = addCard(doc, { columnId: colId, authorId: 'u1', authorName: 'Alice', content: 'A2' });
    const bob1 = addCard(doc, { columnId: colId, authorId: 'u2', authorName: 'Bob', content: 'B1' });

    // Cannot vote on own standalone comment, teammates can
    expect(isOwnVoteTarget(readSnapshot(doc), 'u1', alice1)).toBe(true);
    expect(castVote(doc, 'u1', alice1)).toBe(false);
    expect(castVote(doc, 'u2', alice1)).toBe(true);

    // Grouping only own cards still blocks self-voting
    const selfGroup = mergeCardsIntoGroup(doc, alice1, alice2)!;
    expect(isOwnVoteTarget(readSnapshot(doc), 'u1', selfGroup)).toBe(true);
    expect(castVote(doc, 'u1', selfGroup)).toBe(false);
    expect(castVote(doc, 'u2', selfGroup)).toBe(true);

    // Mixed group containing a teammate's card can be voted on by both
    const mixedGroup = mergeCardsIntoGroup(doc, bob1, alice1)!;
    expect(isOwnVoteTarget(readSnapshot(doc), 'u1', mixedGroup)).toBe(false);
    expect(castVote(doc, 'u1', mixedGroup)).toBe(true);
  });

  it('generates deterministic local SVG avatars with no external URLs', () => {
    const a1 = buildAvatarDataUri('Alice');
    const a2 = buildAvatarDataUri('Alice');
    const b1 = buildAvatarDataUri('Bob');
    const fallback = buildAvatarDataUri('   ');

    expect(a1.startsWith('data:image/svg+xml;utf8,')).toBe(true);
    expect(a1).toBe(a2);
    expect(a1).not.toBe(b1);
    expect(fallback.startsWith('data:image/svg+xml;utf8,')).toBe(true);
  });
});
