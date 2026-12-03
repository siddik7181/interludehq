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
  mergeCardsIntoGroup,
  readSnapshot,
  removeVote,
  renameGroup,
  setRadarScore,
  setRotiScore,
  ungroupCard,
} from './store';
import { exportRadarCsv, exportRetroCsv, exportRetroMarkdown } from './export';
import { RADAR_TEMPLATES, RETRO_TEMPLATES } from './templates';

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
});
