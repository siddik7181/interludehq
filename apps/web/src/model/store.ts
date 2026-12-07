import * as Y from 'yjs';
import {
  MAX_ACTION_LENGTH,
  MAX_CARD_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  MAX_TAG_LENGTH,
  MAX_TITLE_LENGTH,
  type ActionItem,
  type CardGroup,
  type CardReactionEmoji,
  type CheckInMood,
  type ColumnDef,
  type IcebreakerState,
  type RadarAxis,
  type RadarNote,
  type RetroCard,
  type RetroStep,
  type RoomConfig,
  type RoomSnapshot,
  type SessionMode,
} from './types';
import { getRandomIcebreakerQuestion } from './icebreakers';

export {
  MAX_ACTION_LENGTH,
  MAX_CARD_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  MAX_TAG_LENGTH,
  MAX_TITLE_LENGTH,
};

/**
 * Transaction origin used for local user edits tracked by Y.UndoManager.
 * Remote sync updates, room initialization, and background avatar sync use
 * different origins so Cmd/Ctrl+Z only undoes the current user's content edits.
 */
export const UNDO_ORIGIN = 'interlude:local-undo';

export function createRoomUndoManager(doc: Y.Doc): Y.UndoManager {
  return new Y.UndoManager(
    [
      doc.getMap('cards'),
      doc.getMap('groups'),
      doc.getMap('actions'),
      doc.getMap('reactions'),
      doc.getArray('radarAxes'),
      doc.getMap('radarScores'),
      doc.getMap('radarNotes'),
    ],
    {
      trackedOrigins: new Set([UNDO_ORIGIN]),
      captureTimeout: 500,
    },
  );
}

function clampText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

function sanitizeDueDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : undefined;
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

const DEFAULT_CONFIG: RoomConfig = {
  maxVotes: 5,
  blurOthers: false,
  timerEndsAt: null,
  timerPausedMs: null,
  spotlightId: null,
  handsClearedAt: 0,
};

const DEFAULT_ICEBREAKER: IcebreakerState = {
  speakerId: null,
  speakerName: null,
  speakerColor: null,
  speakerAvatarSeed: null,
  question: 'What is a small thing that always makes your day better?',
  askedIds: [],
};

export function initRetroDoc(
  doc: Y.Doc,
  params: {
    title: string;
    columns: Omit<ColumnDef, 'id'>[];
    facilitatorId: string;
    maxVotes?: number;
  },
): void {
  doc.transact(() => {
    const meta = doc.getMap<unknown>('meta');
    meta.set('initialized', true);
    meta.set('title', clampText(params.title, MAX_TITLE_LENGTH) || 'Sprint Retrospective');
    meta.set('mode', 'retro' satisfies SessionMode);
    meta.set('step', 'icebreaker' satisfies RetroStep);
    meta.set('facilitatorId', params.facilitatorId);
    meta.set('icebreaker', {
      ...DEFAULT_ICEBREAKER,
      question: getRandomIcebreakerQuestion(),
    } satisfies IcebreakerState);
    meta.set('config', {
      ...DEFAULT_CONFIG,
      maxVotes: params.maxVotes ?? DEFAULT_CONFIG.maxVotes,
    } satisfies RoomConfig);

    const cols = doc.getArray<ColumnDef>('columns');
    cols.delete(0, cols.length);
    cols.push(
      params.columns.map((c, idx) => ({
        id: `col_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        title: clampText(c.title, MAX_TITLE_LENGTH),
        prompt: clampText(c.prompt, MAX_SHORT_TEXT_LENGTH),
        color: c.color,
      })),
    );
  });
}

export function initRadarDoc(
  doc: Y.Doc,
  params: {
    title: string;
    axes: Omit<RadarAxis, 'id'>[];
    facilitatorId: string;
  },
): void {
  doc.transact(() => {
    const meta = doc.getMap<unknown>('meta');
    meta.set('initialized', true);
    meta.set('title', clampText(params.title, MAX_TITLE_LENGTH) || 'Team Health Radar');
    meta.set('mode', 'radar' satisfies SessionMode);
    meta.set('step', 'comments' satisfies RetroStep);
    meta.set('facilitatorId', params.facilitatorId);
    meta.set('config', { ...DEFAULT_CONFIG } satisfies RoomConfig);

    const axes = doc.getArray<RadarAxis>('radarAxes');
    axes.delete(0, axes.length);
    axes.push(
      params.axes.map((a, idx) => ({
        id: `axis_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        label: clampText(a.label, MAX_TITLE_LENGTH),
        description: clampText(a.description, MAX_SHORT_TEXT_LENGTH),
      })),
    );
  });
}

export function readSnapshot(doc: Y.Doc): RoomSnapshot {
  const meta = doc.getMap<unknown>('meta');
  const rawConfig = (meta.get('config') as Partial<RoomConfig> | undefined) ?? {};

  const cardsMap = doc.getMap<RetroCard>('cards');
  const cards: RetroCard[] = [];
  cardsMap.forEach((v) => cards.push(v));
  cards.sort((a, b) => a.createdAt - b.createdAt);

  const groupsMap = doc.getMap<CardGroup>('groups');
  const groups: CardGroup[] = [];
  groupsMap.forEach((v) => groups.push(v));

  const votesMap = doc.getMap<number>('votes');
  const votes: Record<string, number> = {};
  votesMap.forEach((v, k) => {
    if (v > 0) votes[k] = v;
  });

  const reactionsMap = doc.getMap<number>('reactions');
  const reactions: Record<string, Record<string, string[]>> = {};
  reactionsMap.forEach((v, k) => {
    if (!v) return;
    const parts = k.split('|');
    if (parts.length !== 3) return;
    const [cardId, emoji, userId] = parts;
    if (!cardId || !emoji || !userId) return;
    if (!reactions[cardId]) reactions[cardId] = {};
    if (!reactions[cardId][emoji]) reactions[cardId][emoji] = [];
    reactions[cardId][emoji].push(userId);
  });

  const moodsMap = doc.getMap<CheckInMood>('moods');
  const moods: Record<string, CheckInMood> = {};
  moodsMap.forEach((v, k) => {
    if (v) moods[k] = v;
  });

  const actionsMap = doc.getMap<ActionItem>('actions');
  const actions: ActionItem[] = [];
  actionsMap.forEach((v) => actions.push(v));
  actions.sort((a, b) => a.createdAt - b.createdAt);

  const rotiMap = doc.getMap<number>('roti');
  const roti: Record<string, number> = {};
  rotiMap.forEach((v, k) => {
    roti[k] = v;
  });

  const radarScoresMap = doc.getMap<Record<string, number>>('radarScores');
  const radarScores: Record<string, Record<string, number>> = {};
  radarScoresMap.forEach((v, k) => {
    radarScores[k] = { ...v };
  });

  const radarNotesMap = doc.getMap<RadarNote>('radarNotes');
  const radarNotes: Record<string, RadarNote[]> = {};
  radarNotesMap.forEach((v, k) => {
    const sep = k.indexOf('|');
    if (sep <= 0 || !v?.text) return;
    const axisId = k.slice(0, sep);
    if (!radarNotes[axisId]) radarNotes[axisId] = [];
    radarNotes[axisId].push(v);
  });
  for (const list of Object.values(radarNotes)) {
    list.sort((a, b) => a.updatedAt - b.updatedAt);
  }

  const rawIcebreaker = (meta.get('icebreaker') as Partial<IcebreakerState> | undefined) ?? {};

  return {
    initialized: Boolean(meta.get('initialized')),
    title: (meta.get('title') as string) || 'Untitled Session',
    mode: ((meta.get('mode') as SessionMode) || 'retro'),
    step: ((meta.get('step') as RetroStep) || 'comments'),
    facilitatorId: (meta.get('facilitatorId') as string) || '',
    icebreaker: {
      ...DEFAULT_ICEBREAKER,
      ...rawIcebreaker,
      askedIds: Array.isArray(rawIcebreaker.askedIds) ? rawIcebreaker.askedIds : [],
    },
    config: { ...DEFAULT_CONFIG, ...rawConfig },
    columns: doc.getArray<ColumnDef>('columns').toArray(),
    cards,
    groups,
    votes,
    reactions,
    moods,
    actions,
    roti,
    radarAxes: doc.getArray<RadarAxis>('radarAxes').toArray(),
    radarScores,
    radarNotes,
  };
}

export function setStep(doc: Y.Doc, step: RetroStep): void {
  doc.getMap<unknown>('meta').set('step', step);
}

function pickNextQuestion(current?: string): string {
  return getRandomIcebreakerQuestion(current);
}

export function setIcebreakerQuestion(doc: Y.Doc, question: string): void {
  const clean = clampText(question, MAX_SHORT_TEXT_LENGTH);
  if (!clean) return;
  const snap = readSnapshot(doc);
  doc.getMap<unknown>('meta').set('icebreaker', {
    ...snap.icebreaker,
    question: clean,
  } satisfies IcebreakerState);
}

export function shuffleIcebreakerQuestion(doc: Y.Doc): void {
  const snap = readSnapshot(doc);
  doc.getMap<unknown>('meta').set('icebreaker', {
    ...snap.icebreaker,
    question: pickNextQuestion(snap.icebreaker.question),
  } satisfies IcebreakerState);
}

export function pickIcebreakerSpeaker(
  doc: Y.Doc,
  person: { id: string; name: string; color: string; avatarSeed?: string },
  options?: { newQuestion?: boolean },
): void {
  const snap = readSnapshot(doc);
  const asked = new Set(snap.icebreaker.askedIds);
  if (snap.icebreaker.speakerId) asked.add(snap.icebreaker.speakerId);
  asked.add(person.id);

  doc.getMap<unknown>('meta').set('icebreaker', {
    speakerId: person.id,
    speakerName: person.name,
    speakerColor: person.color,
    speakerAvatarSeed: person.avatarSeed ?? null,
    question: options?.newQuestion
      ? pickNextQuestion(snap.icebreaker.question)
      : snap.icebreaker.question,
    askedIds: Array.from(asked),
  } satisfies IcebreakerState);
}

export function pickRandomIcebreakerSpeaker(
  doc: Y.Doc,
  people: Array<{ id: string; name: string; color: string; avatarSeed?: string }>,
): { id: string; name: string; color: string; avatarSeed?: string } | null {
  if (people.length === 0) return null;
  const snap = readSnapshot(doc);
  const asked = new Set(snap.icebreaker.askedIds);
  if (snap.icebreaker.speakerId) asked.add(snap.icebreaker.speakerId);

  let pool = people.filter((p) => !asked.has(p.id));
  let nextAsked = Array.from(asked);

  // Everyone has had a turn — start a fresh round, avoiding repeating the immediate last speaker if possible
  if (pool.length === 0) {
    nextAsked = [];
    pool = people.filter((p) => p.id !== snap.icebreaker.speakerId);
    if (pool.length === 0) pool = people;
  }

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  doc.getMap<unknown>('meta').set('icebreaker', {
    speakerId: chosen.id,
    speakerName: chosen.name,
    speakerColor: chosen.color,
    speakerAvatarSeed: chosen.avatarSeed ?? null,
    question: pickNextQuestion(snap.icebreaker.question),
    askedIds: [...nextAsked, chosen.id],
  } satisfies IcebreakerState);
  return chosen;
}

export function resetIcebreakerRound(doc: Y.Doc): void {
  const snap = readSnapshot(doc);
  doc.getMap<unknown>('meta').set('icebreaker', {
    speakerId: null,
    speakerName: null,
    speakerColor: null,
    speakerAvatarSeed: null,
    question: pickNextQuestion(snap.icebreaker.question),
    askedIds: [],
  } satisfies IcebreakerState);
}

export function setFacilitator(
  doc: Y.Doc,
  nextFacilitatorId: string,
  actorId: string,
): boolean {
  const meta = doc.getMap<unknown>('meta');
  const current = (meta.get('facilitatorId') as string) || '';
  if (current && current !== actorId) return false;
  meta.set('facilitatorId', nextFacilitatorId);
  return true;
}

/**
 * Allows another participant to recover host controls if the current host has
 * disconnected (i.e. is absent from active Awareness participants).
 * Refuses to take host while the current facilitator is still online.
 */
export function claimFacilitator(
  doc: Y.Doc,
  claimantId: string,
  onlineParticipantIds: Iterable<string>,
): boolean {
  if (!claimantId) return false;
  const meta = doc.getMap<unknown>('meta');
  const current = (meta.get('facilitatorId') as string) || '';
  if (current && current !== claimantId) {
    const online = new Set(onlineParticipantIds);
    if (online.has(current)) return false;
  }
  meta.set('facilitatorId', claimantId);
  return true;
}

export function clearRaisedHands(doc: Y.Doc): void {
  updateConfig(doc, { handsClearedAt: Date.now() });
}

export function toggleCardReaction(
  doc: Y.Doc,
  cardId: string,
  emoji: CardReactionEmoji,
  userId: string,
): boolean {
  if (!cardId || !userId) return false;
  const reactions = doc.getMap<number>('reactions');
  const key = `${cardId}|${emoji}|${userId}`;
  if (reactions.get(key)) {
    reactions.delete(key);
    return false;
  }
  reactions.set(key, 1);
  return true;
}

export function setCheckInMood(
  doc: Y.Doc,
  participantId: string,
  mood: CheckInMood | null,
): void {
  if (!participantId) return;
  const moods = doc.getMap<CheckInMood>('moods');
  if (!mood || moods.get(participantId) === mood) {
    moods.delete(participantId);
  } else {
    moods.set(participantId, mood);
  }
}

export function updateConfig(doc: Y.Doc, patch: Partial<RoomConfig>): void {
  const meta = doc.getMap<unknown>('meta');
  const current = (meta.get('config') as Partial<RoomConfig> | undefined) ?? {};
  meta.set('config', { ...DEFAULT_CONFIG, ...current, ...patch });
}

export function startTimer(doc: Y.Doc, durationMs: number): void {
  updateConfig(doc, {
    timerEndsAt: Date.now() + durationMs,
    timerPausedMs: null,
  });
}

export function pauseTimer(doc: Y.Doc): void {
  const snap = readSnapshot(doc);
  if (!snap.config.timerEndsAt) return;
  const remaining = Math.max(0, snap.config.timerEndsAt - Date.now());
  updateConfig(doc, { timerEndsAt: null, timerPausedMs: remaining });
}

export function resumeTimer(doc: Y.Doc): void {
  const snap = readSnapshot(doc);
  if (!snap.config.timerPausedMs) return;
  updateConfig(doc, {
    timerEndsAt: Date.now() + snap.config.timerPausedMs,
    timerPausedMs: null,
  });
}

export function addTimerMinute(doc: Y.Doc): void {
  const snap = readSnapshot(doc);
  if (snap.config.timerEndsAt) {
    const base = Math.max(Date.now(), snap.config.timerEndsAt);
    updateConfig(doc, { timerEndsAt: base + 60_000 });
  } else if (snap.config.timerPausedMs !== null) {
    updateConfig(doc, { timerPausedMs: snap.config.timerPausedMs + 60_000 });
  } else {
    startTimer(doc, 60_000);
  }
}

export function resetTimer(doc: Y.Doc): void {
  updateConfig(doc, { timerEndsAt: null, timerPausedMs: null });
}

export function addCard(
  doc: Y.Doc,
  params: {
    columnId: string;
    authorId: string;
    authorName: string;
    authorAvatarSeed?: string;
    content: string;
  },
): string {
  const text = clampText(params.content, MAX_CARD_LENGTH);
  if (!text) return '';
  const id = makeId('card');
  const card: RetroCard = {
    id,
    columnId: params.columnId,
    groupId: null,
    authorId: params.authorId,
    authorName: clampText(params.authorName, MAX_TAG_LENGTH),
    ...(params.authorAvatarSeed ? { authorAvatarSeed: params.authorAvatarSeed } : {}),
    content: text,
    createdAt: Date.now(),
  };
  doc.transact(() => {
    doc.getMap<RetroCard>('cards').set(id, card);
  }, UNDO_ORIGIN);
  return id;
}

export function updateCard(doc: Y.Doc, cardId: string, content: string): void {
  const cards = doc.getMap<RetroCard>('cards');
  const existing = cards.get(cardId);
  const text = clampText(content, MAX_CARD_LENGTH);
  if (!existing || !text) return;
  doc.transact(() => {
    cards.set(cardId, { ...existing, content: text });
  }, UNDO_ORIGIN);
}

export function syncUserAvatarInDoc(doc: Y.Doc, userId: string, avatarSeed: string): void {
  const cleanSeed = avatarSeed.trim();
  if (!userId || !cleanSeed) return;

  const cards = doc.getMap<RetroCard>('cards');
  const cardsToUpdate: Array<[string, RetroCard]> = [];
  cards.forEach((card, id) => {
    if (card.authorId === userId && card.authorAvatarSeed !== cleanSeed) {
      cardsToUpdate.push([id, card]);
    }
  });

  const radarNotes = doc.getMap<RadarNote>('radarNotes');
  const notesToUpdate: Array<[string, RadarNote]> = [];
  radarNotes.forEach((note, key) => {
    if (note.authorId === userId && note.authorAvatarSeed !== cleanSeed) {
      notesToUpdate.push([key, note]);
    }
  });

  const meta = doc.getMap<unknown>('meta');
  const icebreaker = meta.get('icebreaker') as IcebreakerState | undefined;
  const shouldUpdateSpeaker = Boolean(
    icebreaker?.speakerId === userId && icebreaker.speakerAvatarSeed !== cleanSeed,
  );

  if (cardsToUpdate.length === 0 && notesToUpdate.length === 0 && !shouldUpdateSpeaker) return;

  doc.transact(() => {
    for (const [id, card] of cardsToUpdate) {
      cards.set(id, { ...card, authorAvatarSeed: cleanSeed });
    }
    for (const [key, note] of notesToUpdate) {
      radarNotes.set(key, { ...note, authorAvatarSeed: cleanSeed });
    }
    if (shouldUpdateSpeaker && icebreaker) {
      meta.set('icebreaker', {
        ...icebreaker,
        speakerAvatarSeed: cleanSeed,
      } satisfies IcebreakerState);
    }
  });
}

export function deleteCard(doc: Y.Doc, cardId: string): void {
  doc.transact(() => {
    const cards = doc.getMap<RetroCard>('cards');
    const existing = cards.get(cardId);
    cards.delete(cardId);
    const reactions = doc.getMap<number>('reactions');
    const prefix = `${cardId}|`;
    const toDelete: string[] = [];
    reactions.forEach((_, key) => {
      if (key.startsWith(prefix)) toDelete.push(key);
    });
    for (const key of toDelete) {
      reactions.delete(key);
    }
    if (existing?.groupId) {
      cleanupEmptyOrSingletonGroup(doc, existing.groupId);
    }
  }, UNDO_ORIGIN);
}

function cleanupEmptyOrSingletonGroup(doc: Y.Doc, groupId: string): void {
  const cards = doc.getMap<RetroCard>('cards');
  const members: RetroCard[] = [];
  cards.forEach((c) => {
    if (c.groupId === groupId) members.push(c);
  });
  if (members.length <= 1) {
    for (const m of members) {
      cards.set(m.id, { ...m, groupId: null });
    }
    doc.getMap<CardGroup>('groups').delete(groupId);
  }
}

export function mergeCardsIntoGroup(
  doc: Y.Doc,
  sourceCardId: string,
  targetCardId: string,
): string | null {
  if (sourceCardId === targetCardId) return null;
  let resultGroupId: string | null = null;
  doc.transact(() => {
    const cards = doc.getMap<RetroCard>('cards');
    const groups = doc.getMap<CardGroup>('groups');
    const source = cards.get(sourceCardId);
    const target = cards.get(targetCardId);
    if (!source || !target) return;

    const oldSourceGroup = source.groupId;
    if (target.groupId) {
      resultGroupId = target.groupId;
      cards.set(source.id, { ...source, columnId: target.columnId, groupId: target.groupId });
    } else {
      const groupId = makeId('grp');
      resultGroupId = groupId;
      groups.set(groupId, {
        id: groupId,
        columnId: target.columnId,
        title: 'Grouped theme',
        topic: '',
      });
      cards.set(target.id, { ...target, groupId });
      cards.set(source.id, { ...source, columnId: target.columnId, groupId });
    }

    if (oldSourceGroup && oldSourceGroup !== resultGroupId) {
      cleanupEmptyOrSingletonGroup(doc, oldSourceGroup);
    }
  }, UNDO_ORIGIN);
  return resultGroupId;
}

export function addCardToGroup(doc: Y.Doc, cardId: string, groupId: string): void {
  doc.transact(() => {
    const cards = doc.getMap<RetroCard>('cards');
    const groups = doc.getMap<CardGroup>('groups');
    const card = cards.get(cardId);
    const group = groups.get(groupId);
    if (!card || !group || card.groupId === groupId) return;

    const oldGroup = card.groupId;
    cards.set(card.id, { ...card, columnId: group.columnId, groupId });
    if (oldGroup) {
      cleanupEmptyOrSingletonGroup(doc, oldGroup);
    }
  }, UNDO_ORIGIN);
}

export function ungroupCard(doc: Y.Doc, cardId: string): void {
  doc.transact(() => {
    const cards = doc.getMap<RetroCard>('cards');
    const card = cards.get(cardId);
    if (!card || !card.groupId) return;
    const oldGroup = card.groupId;
    cards.set(card.id, { ...card, groupId: null });
    cleanupEmptyOrSingletonGroup(doc, oldGroup);
  }, UNDO_ORIGIN);
}

export function renameGroup(
  doc: Y.Doc,
  groupId: string,
  patch: { title?: string; topic?: string },
): void {
  const groups = doc.getMap<CardGroup>('groups');
  const existing = groups.get(groupId);
  if (!existing) return;
  doc.transact(() => {
    groups.set(groupId, {
      ...existing,
      title: patch.title !== undefined ? patch.title.slice(0, MAX_TITLE_LENGTH) : existing.title,
      topic: patch.topic !== undefined ? patch.topic.slice(0, MAX_TAG_LENGTH) : existing.topic,
    });
  }, UNDO_ORIGIN);
}

export function getVoterUsedVotes(votes: Record<string, number>, voterId: string): number {
  const prefix = `${voterId}:`;
  let total = 0;
  for (const [k, count] of Object.entries(votes)) {
    if (k.startsWith(prefix)) total += count;
  }
  return total;
}

export function getTargetVotes(votes: Record<string, number>, targetId: string): number {
  const suffix = `:${targetId}`;
  let total = 0;
  for (const [k, count] of Object.entries(votes)) {
    if (k.endsWith(suffix)) total += count;
  }
  return total;
}

export function isOwnVoteTarget(
  snapshot: Pick<RoomSnapshot, 'cards'>,
  voterId: string,
  targetId: string,
): boolean {
  const card = snapshot.cards.find((c) => c.id === targetId);
  if (card) return card.authorId === voterId;

  const groupMembers = snapshot.cards.filter((c) => c.groupId === targetId);
  if (groupMembers.length > 0) {
    return groupMembers.every((c) => c.authorId === voterId);
  }
  return false;
}

export function castVote(doc: Y.Doc, voterId: string, targetId: string): boolean {
  const snap = readSnapshot(doc);
  if (isOwnVoteTarget(snap, voterId, targetId)) return false;
  const used = getVoterUsedVotes(snap.votes, voterId);
  if (used >= snap.config.maxVotes) return false;

  const votesMap = doc.getMap<number>('votes');
  const key = `${voterId}:${targetId}`;
  votesMap.set(key, (votesMap.get(key) ?? 0) + 1);
  return true;
}

export function removeVote(doc: Y.Doc, voterId: string, targetId: string): void {
  const votesMap = doc.getMap<number>('votes');
  const key = `${voterId}:${targetId}`;
  const current = votesMap.get(key) ?? 0;
  if (current <= 1) {
    votesMap.delete(key);
  } else {
    votesMap.set(key, current - 1);
  }
}

export function addActionItem(
  doc: Y.Doc,
  title: string,
  assigneeName: string,
  options?: { dueDate?: string; sourceId?: string; sourceLabel?: string },
): string {
  const text = clampText(title, MAX_ACTION_LENGTH);
  if (!text) return '';
  const id = makeId('act');
  const dueDate = sanitizeDueDate(options?.dueDate);
  const sourceLabel = options?.sourceLabel ? clampText(options.sourceLabel, MAX_TITLE_LENGTH) : undefined;
  const item: ActionItem = {
    id,
    title: text,
    assigneeName: clampText(assigneeName, MAX_TAG_LENGTH),
    done: false,
    createdAt: Date.now(),
    ...(dueDate ? { dueDate } : {}),
    ...(options?.sourceId && sourceLabel ? { sourceId: options.sourceId, sourceLabel } : {}),
  };
  doc.transact(() => {
    doc.getMap<ActionItem>('actions').set(id, item);
  }, UNDO_ORIGIN);
  return id;
}

export function toggleActionItem(doc: Y.Doc, actionId: string): void {
  const actions = doc.getMap<ActionItem>('actions');
  const existing = actions.get(actionId);
  if (!existing) return;
  doc.transact(() => {
    actions.set(actionId, { ...existing, done: !existing.done });
  }, UNDO_ORIGIN);
}

export function updateActionItem(
  doc: Y.Doc,
  actionId: string,
  patch: Partial<Pick<ActionItem, 'title' | 'assigneeName' | 'dueDate' | 'sourceId' | 'sourceLabel'>>,
): void {
  const actions = doc.getMap<ActionItem>('actions');
  const existing = actions.get(actionId);
  if (!existing) return;
  const next: ActionItem = {
    ...existing,
    ...(patch.title !== undefined ? { title: clampText(patch.title, MAX_ACTION_LENGTH) } : {}),
    ...(patch.assigneeName !== undefined
      ? { assigneeName: clampText(patch.assigneeName, MAX_TAG_LENGTH) }
      : {}),
  };
  if ('dueDate' in patch) {
    const clean = sanitizeDueDate(patch.dueDate);
    if (clean) next.dueDate = clean;
    else delete next.dueDate;
  }
  if ('sourceId' in patch || 'sourceLabel' in patch) {
    const label = patch.sourceLabel ? clampText(patch.sourceLabel, MAX_TITLE_LENGTH) : undefined;
    if (patch.sourceId && label) {
      next.sourceId = patch.sourceId;
      next.sourceLabel = label;
    } else {
      delete next.sourceId;
      delete next.sourceLabel;
    }
  }
  doc.transact(() => {
    actions.set(actionId, next);
  }, UNDO_ORIGIN);
}

export function deleteActionItem(doc: Y.Doc, actionId: string): void {
  doc.transact(() => {
    doc.getMap<ActionItem>('actions').delete(actionId);
  }, UNDO_ORIGIN);
}

export function setRotiScore(doc: Y.Doc, participantId: string, score: number): void {
  const clamped = Math.max(1, Math.min(5, Math.round(score)));
  doc.getMap<number>('roti').set(participantId, clamped);
}

export function computeRotiSummary(roti: Record<string, number>): {
  count: number;
  average: number;
  distribution: Record<number, number>;
} {
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const scores = Object.values(roti);
  if (scores.length === 0) {
    return { count: 0, average: 0, distribution };
  }
  let sum = 0;
  for (const s of scores) {
    const clamped = Math.max(1, Math.min(5, Math.round(s)));
    distribution[clamped] += 1;
    sum += clamped;
  }
  return {
    count: scores.length,
    average: Number((sum / scores.length).toFixed(2)),
    distribution,
  };
}

export function setRadarAxes(doc: Y.Doc, axes: Omit<RadarAxis, 'id'>[]): void {
  doc.transact(() => {
    const arr = doc.getArray<RadarAxis>('radarAxes');
    arr.delete(0, arr.length);
    arr.push(
      axes.map((a, idx) => ({
        id: `axis_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        label: clampText(a.label, MAX_TITLE_LENGTH) || `Axis ${idx + 1}`,
        description: clampText(a.description, MAX_SHORT_TEXT_LENGTH),
      })),
    );
  }, UNDO_ORIGIN);
}

export function setRadarScore(
  doc: Y.Doc,
  participantId: string,
  axisId: string,
  score: number,
): void {
  const clamped = Math.max(1, Math.min(5, Math.round(score)));
  const map = doc.getMap<Record<string, number>>('radarScores');
  const existing = map.get(participantId) ?? {};
  doc.transact(() => {
    map.set(participantId, { ...existing, [axisId]: clamped });
  }, UNDO_ORIGIN);
}

export function setRadarNote(
  doc: Y.Doc,
  params: {
    axisId: string;
    authorId: string;
    authorName: string;
    authorAvatarSeed?: string;
    text: string;
  },
): void {
  if (!params.axisId || !params.authorId) return;
  const map = doc.getMap<RadarNote>('radarNotes');
  const key = `${params.axisId}|${params.authorId}`;
  const clean = clampText(params.text, MAX_ACTION_LENGTH);
  doc.transact(() => {
    if (!clean) {
      map.delete(key);
    } else {
      map.set(key, {
        authorId: params.authorId,
        authorName: clampText(params.authorName, MAX_TAG_LENGTH),
        ...(params.authorAvatarSeed ? { authorAvatarSeed: params.authorAvatarSeed } : {}),
        text: clean,
        updatedAt: Date.now(),
      });
    }
  }, UNDO_ORIGIN);
}

export interface RadarAxisStat {
  axis: RadarAxis;
  average: number;
  min: number;
  max: number;
  count: number;
}

export function computeRadarSummary(
  axes: RadarAxis[],
  radarScores: Record<string, Record<string, number>>,
): RadarAxisStat[] {
  const participants = Object.values(radarScores);
  return axes.map((axis) => {
    const vals: number[] = [];
    for (const p of participants) {
      const v = p[axis.id];
      if (typeof v === 'number' && v >= 1 && v <= 5) vals.push(v);
    }
    if (vals.length === 0) {
      return { axis, average: 0, min: 0, max: 0, count: 0 };
    }
    const sum = vals.reduce((a, b) => a + b, 0);
    return {
      axis,
      average: Number((sum / vals.length).toFixed(2)),
      min: Math.min(...vals),
      max: Math.max(...vals),
      count: vals.length,
    };
  });
}

export interface DiscussionItem {
  id: string;
  kind: 'group' | 'card';
  columnId: string;
  title: string;
  topic: string;
  cards: RetroCard[];
  votes: number;
}

export function getSortedDiscussionItems(snapshot: RoomSnapshot): DiscussionItem[] {
  const items: DiscussionItem[] = [];
  const cardsByGroup = new Map<string, RetroCard[]>();

  for (const card of snapshot.cards) {
    if (card.groupId) {
      const list = cardsByGroup.get(card.groupId) ?? [];
      list.push(card);
      cardsByGroup.set(card.groupId, list);
    } else {
      items.push({
        id: card.id,
        kind: 'card',
        columnId: card.columnId,
        title: card.content,
        topic: '',
        cards: [card],
        votes: getTargetVotes(snapshot.votes, card.id),
      });
    }
  }

  for (const grp of snapshot.groups) {
    const members = cardsByGroup.get(grp.id) ?? [];
    if (members.length === 0) continue;
    items.push({
      id: grp.id,
      kind: 'group',
      columnId: grp.columnId,
      title: grp.title || 'Grouped theme',
      topic: grp.topic,
      cards: members,
      votes: getTargetVotes(snapshot.votes, grp.id),
    });
  }

  items.sort((a, b) => b.votes - a.votes);
  return items;
}
