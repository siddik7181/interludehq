import { useState } from 'react';
import type * as Y from 'yjs';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  ArrowRight,
  Check,
  CheckSquare,
  CornerDownLeft,
  Dices,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FileSpreadsheet,
  FileText,
  GripVertical,
  Minus,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Shuffle,
  Sparkles,
  Square,
  ThumbsUp,
  Trash2,
  Ungroup,
} from 'lucide-react';
import {
  MAX_ACTION_LENGTH,
  MAX_CARD_LENGTH,
  MAX_TAG_LENGTH,
  MAX_TITLE_LENGTH,
  addActionItem,
  addCard,
  addCardToGroup,
  castVote,
  computeRotiSummary,
  deleteActionItem,
  deleteCard,
  getSortedDiscussionItems,
  getTargetVotes,
  getVoterUsedVotes,
  isOwnVoteTarget,
  mergeCardsIntoGroup,
  pickIcebreakerSpeaker,
  pickRandomIcebreakerSpeaker,
  removeVote,
  renameGroup,
  resetIcebreakerRound,
  setRotiScore,
  setStep,
  shuffleIcebreakerQuestion,
  toggleActionItem,
  ungroupCard,
  updateCard,
  updateConfig,
} from '../model/store';
import {
  downloadTextFile,
  exportRetroCsv,
  exportRetroJson,
  exportRetroMarkdown,
} from '../model/export';
import type {
  CardGroup,
  ColumnColor,
  Participant,
  RetroCard,
  RoomSnapshot,
} from '../model/types';
import { Button, Input, Tip } from './ui/primitives';
import { UserAvatar } from './ui/UserAvatar';
import { cn } from '../lib/cn';

interface RetroBoardProps {
  doc: Y.Doc;
  snapshot: RoomSnapshot;
  participants: Participant[];
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarSeed?: string;
}

const COL_STYLES: Record<
  ColumnColor,
  { dot: string; pill: string }
> = {
  emerald: {
    dot: 'bg-[#2E8B57]',
    pill: 'bg-[var(--tag-emerald-bg)] text-[var(--tag-emerald-fg)]',
  },
  rose: {
    dot: 'bg-[#C94A3F]',
    pill: 'bg-[var(--tag-rose-bg)] text-[var(--tag-rose-fg)]',
  },
  amber: {
    dot: 'bg-[#C4821D]',
    pill: 'bg-[var(--tag-amber-bg)] text-[var(--tag-amber-fg)]',
  },
  sky: {
    dot: 'bg-[#2D76B5]',
    pill: 'bg-[var(--tag-sky-bg)] text-[var(--tag-sky-fg)]',
  },
  violet: {
    dot: 'bg-[#7A52B3]',
    pill: 'bg-[var(--tag-violet-bg)] text-[var(--tag-violet-fg)]',
  },
  slate: {
    dot: 'bg-[#78756E]',
    pill: 'bg-[var(--tag-slate-bg)] text-[var(--tag-slate-fg)]',
  },
};

function DraggableCardItem({
  card,
  avatarSeed,
  onUngroup,
}: {
  card: RetroCard;
  avatarSeed?: string;
  onUngroup?: () => void;
}) {
  const { attributes, listeners, setNodeRef: setDragRef, transform, isDragging } = useDraggable({
    id: `card:${card.id}`,
  });
  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: `card:${card.id}`,
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  return (
    <div
      ref={(el) => {
        setDragRef(el);
        setDropRef(el);
      }}
      style={style}
      className={cn(
        'group flex items-start gap-2 rounded-xl bg-[var(--bg-elevated)] p-3 text-[13px] shadow-card transition',
        isDragging ? 'z-30 opacity-85 shadow-float ring-1 ring-[var(--fg-primary)]' : '',
        isOver ? 'bg-[var(--bg-hover)] ring-2 ring-[var(--fg-primary)]/25' : '',
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="mt-0.5 cursor-grab text-[var(--fg-muted)] transition hover:text-[var(--fg-primary)] active:cursor-grabbing"
        title="Drag onto another card or group to cluster"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap break-words leading-relaxed text-[var(--fg-primary)]">
          {card.content}
        </p>
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
          <UserAvatar name={card.authorName} seed={avatarSeed ?? card.authorAvatarSeed} size={16} />
          <span>{card.authorName}</span>
        </div>
      </div>
      {onUngroup && (
        <Tip label="Remove from group">
          <button
            type="button"
            onClick={onUngroup}
            className="rounded-md p-1 text-[var(--fg-muted)] transition hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
          >
            <Ungroup className="h-3.5 w-3.5" />
          </button>
        </Tip>
      )}
    </div>
  );
}

function DroppableGroupBox({
  group,
  cards,
  avatarSeedByUserId,
  doc,
}: {
  group: CardGroup;
  cards: RetroCard[];
  avatarSeedByUserId: Map<string, string>;
  doc: Y.Doc;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `group:${group.id}` });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'rounded-2xl border border-dashed p-2.5 transition',
        isOver
          ? 'border-[var(--fg-primary)] bg-[var(--bg-hover)]'
          : 'border-[var(--border-strong)] bg-[var(--bg-canvas)]/60',
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <input
          type="text"
          value={group.title}
          maxLength={MAX_TITLE_LENGTH}
          onChange={(e) => renameGroup(doc, group.id, { title: e.target.value })}
          placeholder="Group theme"
          className="min-w-0 flex-1 rounded-lg border border-transparent bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--fg-primary)] focus:border-[var(--border-strong)] focus:outline-none"
        />
        <input
          type="text"
          value={group.topic}
          maxLength={MAX_TAG_LENGTH}
          onChange={(e) => renameGroup(doc, group.id, { topic: e.target.value })}
          placeholder="#topic"
          className="w-24 rounded-lg border border-transparent bg-[var(--bg-elevated)] px-2 py-1 text-xs font-medium text-[var(--fg-secondary)] focus:border-[var(--border-strong)] focus:outline-none"
        />
      </div>
      <div className="space-y-2">
        {cards.map((c) => (
          <DraggableCardItem
            key={c.id}
            card={c}
            avatarSeed={avatarSeedByUserId.get(c.authorId)}
            onUngroup={() => ungroupCard(doc, c.id)}
          />
        ))}
      </div>
    </div>
  );
}

export function RetroBoard({
  doc,
  snapshot,
  participants,
  currentUserId,
  currentUserName,
  currentUserAvatarSeed,
}: RetroBoardProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [actionTitle, setActionTitle] = useState('');
  const [actionAssignee, setActionAssignee] = useState('');

  const isFacilitator =
    Boolean(snapshot.facilitatorId) && snapshot.facilitatorId === currentUserId;

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const usedVotes = getVoterUsedVotes(snapshot.votes, currentUserId);
  const remainingVotes = Math.max(0, snapshot.config.maxVotes - usedVotes);

  const handleDragEnd = (event: DragEndEvent) => {
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId || activeId === overId || !activeId.startsWith('card:')) return;

    const sourceCardId = activeId.slice(5);
    if (overId.startsWith('card:')) {
      mergeCardsIntoGroup(doc, sourceCardId, overId.slice(5));
    } else if (overId.startsWith('group:')) {
      addCardToGroup(doc, sourceCardId, overId.slice(6));
    }
  };

  const avatarSeedByUserId = new Map<string, string>();
  for (const p of participants) {
    if (p.avatarSeed) avatarSeedByUserId.set(p.id, p.avatarSeed);
  }
  if (currentUserAvatarSeed) {
    avatarSeedByUserId.set(currentUserId, currentUserAvatarSeed);
  }

  const handleAddCard = (columnId: string) => {
    const text = (drafts[columnId] || '').trim();
    if (!text) return;
    addCard(doc, {
      columnId,
      authorId: currentUserId,
      authorName: currentUserName,
      authorAvatarSeed: currentUserAvatarSeed || currentUserName,
      content: text,
    });
    setDrafts((prev) => ({ ...prev, [columnId]: '' }));
  };

  const handleAddAction = (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTitle.trim()) return;
    addActionItem(doc, actionTitle, actionAssignee);
    setActionTitle('');
  };

  const slug =
    snapshot.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'retro';

  // STEP 1: ICEBREAKER — Pick a person & ask them a question about themselves
  if (snapshot.step === 'icebreaker') {
    const uniquePeople = Array.from(
      new Map(
        participants.map((p) => [
          p.id,
          { id: p.id, name: p.name, color: p.color, avatarSeed: p.avatarSeed },
        ]),
      ).values(),
    );
    if (!uniquePeople.some((p) => p.id === currentUserId)) {
      uniquePeople.unshift({
        id: currentUserId,
        name: currentUserName,
        color: '#0ea5e9',
        avatarSeed: currentUserAvatarSeed || currentUserName,
      });
    }

    const { speakerId, speakerName, speakerAvatarSeed, question, askedIds } = snapshot.icebreaker;
    const askedSet = new Set(askedIds);
    const remainingCount = uniquePeople.filter((p) => !askedSet.has(p.id)).length;
    const liveSpeakerSeed =
      (speakerId ? avatarSeedByUserId.get(speakerId) : undefined) ?? speakerAvatarSeed;

    return (
      <motion.main
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10 sm:px-6"
      >
        {/* Top inline header */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-0.5">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--fg-muted)]">
              Icebreaker
            </span>
            <p className="mt-0.5 text-xs text-[var(--fg-secondary)]">
              Pick someone from the team and ask them a question about themselves.
            </p>
          </div>
          {isFacilitator && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setStep(doc, 'comments')}
            >
              Start Retro
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>

        {/* Spotlight Card */}
        <section className="rounded-3xl bg-[var(--bg-subtle)] p-6 sm:p-8">
          {speakerId && speakerName ? (
            <motion.div
              key={speakerId}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="flex items-center gap-3.5">
                <UserAvatar
                  name={speakerName}
                  seed={liveSpeakerSeed}
                  size={48}
                  className="shadow-pill ring-2 ring-[var(--bg-elevated)]"
                />
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                    In the spotlight
                  </div>
                  <div className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--fg-primary)]">
                    {speakerName}
                  </div>
                </div>
              </div>
            </motion.div>
          ) : (
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--bg-elevated)] text-[var(--fg-muted)] shadow-card">
                <Dices className="h-5 w-5" />
              </div>
              <div>
                <div className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--fg-primary)]">
                  Who&apos;s up first?
                </div>
                <div className="text-xs text-[var(--fg-muted)]">
                  Spin to pick someone randomly, or click a teammate below.
                </div>
              </div>
            </div>
          )}

          {/* The Question */}
          <div className="mt-6 rounded-2xl bg-[var(--bg-elevated)] p-5 shadow-card">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                {speakerName ? `Question for ${speakerName}` : 'Question'}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => shuffleIcebreakerQuestion(doc)}
              >
                <Shuffle className="h-3 w-3" />
                New question
              </Button>
            </div>

            <p className="text-[20px] font-semibold leading-[1.35] tracking-[-0.02em] text-[var(--fg-primary)] sm:text-[22px]">
              {question}
            </p>
          </div>

          {/* Primary Action Bar */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={() => pickRandomIcebreakerSpeaker(doc, uniquePeople)}
              >
                <Dices className="h-4 w-4" />
                {speakerId ? 'Pick Next Person' : 'Pick Random Person'}
              </Button>
              {askedIds.length > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => resetIcebreakerRound(doc)}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset round
                </Button>
              )}
            </div>
            <span className="text-xs tabular-nums text-[var(--fg-muted)]">
              {remainingCount === 0
                ? 'Everyone has had a turn'
                : `${remainingCount} of ${uniquePeople.length} left`}
            </span>
          </div>
        </section>

        {/* People in the room */}
        <section className="mt-6">
          <div className="mb-2.5 px-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--fg-muted)]">
            Team in room ({uniquePeople.length}) — click anyone to pick them
          </div>
          <div className="flex flex-wrap gap-2">
            {uniquePeople.map((person) => {
              const isCurrent = person.id === speakerId;
              const hasGone = askedSet.has(person.id) && !isCurrent;
              return (
                <button
                  key={person.id}
                  type="button"
                  onClick={() =>
                    pickIcebreakerSpeaker(doc, person, { newQuestion: Boolean(speakerId) })
                  }
                  className={cn(
                    'inline-flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-xs font-medium transition-all duration-150 active:scale-[0.97]',
                    isCurrent
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-fg)] shadow-pill'
                      : hasGone
                        ? 'bg-[var(--bg-subtle)] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]'
                        : 'bg-[var(--bg-elevated)] text-[var(--fg-primary)] shadow-card hover:bg-[var(--bg-hover)]',
                  )}
                >
                  <UserAvatar name={person.name} seed={person.avatarSeed} size={24} />
                  <span>{person.name}</span>
                  {hasGone && <Check className="h-3 w-3 text-[#2E8B57]" />}
                </button>
              );
            })}
          </div>
        </section>
      </motion.main>
    );
  }

  // STEP 5: ACTION PLAN (DISCUSS)
  if (snapshot.step === 'discuss') {
    const items = getSortedDiscussionItems(snapshot);
    const colMap = new Map(snapshot.columns.map((c) => [c.id, c]));

    return (
      <motion.main
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mx-auto grid max-w-7xl gap-8 px-4 py-7 sm:px-6 lg:grid-cols-3"
      >
        <section className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--fg-muted)]">
              Prioritized Discussion ({items.length})
            </h2>
            <span className="text-xs text-[var(--fg-muted)]">Ranked by votes</span>
          </div>

          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-hairline)] p-10 text-center text-sm text-[var(--fg-secondary)]">
              No comments yet. Return to Comments to add cards.
            </div>
          ) : (
            items.map((item) => {
              const col = colMap.get(item.columnId);
              const style = COL_STYLES[col?.color ?? 'slate'];
              const isSpotlight = snapshot.config.spotlightId === item.id;
              return (
                <motion.div
                  layout
                  key={item.id}
                  className={cn(
                    'rounded-2xl bg-[var(--bg-elevated)] p-4 transition-all duration-200',
                    isSpotlight
                      ? 'shadow-float ring-1 ring-[var(--fg-primary)]'
                      : 'shadow-card',
                  )}
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-solid)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--accent-solid-fg)]">
                        <ThumbsUp className="h-2.5 w-2.5" />
                        {item.votes}
                      </span>
                      {col && (
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                            style.pill,
                          )}
                        >
                          {col.title}
                        </span>
                      )}
                      {item.topic && (
                        <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--fg-secondary)]">
                          #{item.topic}
                        </span>
                      )}
                    </div>
                    {isFacilitator && (
                      <Button
                        type="button"
                        variant={isSpotlight ? 'primary' : 'ghost'}
                        size="xs"
                        onClick={() =>
                          updateConfig(doc, { spotlightId: isSpotlight ? null : item.id })
                        }
                      >
                        <Sparkles className="h-3 w-3" />
                        {isSpotlight ? 'Spotlit' : 'Spotlight'}
                      </Button>
                    )}
                  </div>

                  {item.kind === 'group' ? (
                    <>
                      <h3 className="mb-2 text-[14px] font-semibold tracking-[-0.01em] text-[var(--fg-primary)]">
                        {item.title}
                      </h3>
                      <ul className="space-y-1.5 border-l-2 border-[var(--border-hairline)] pl-3">
                        {item.cards.map((c) => (
                          <li key={c.id} className="text-[13px] leading-relaxed text-[var(--fg-primary)]">
                            {c.content}{' '}
                            <span className="text-xs text-[var(--fg-muted)]">— {c.authorName}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-[14px] leading-relaxed text-[var(--fg-primary)]">
                      {item.cards[0].content}{' '}
                      <span className="text-xs text-[var(--fg-muted)]">— {item.cards[0].authorName}</span>
                    </p>
                  )}
                </motion.div>
              );
            })
          )}
        </section>

        <aside className="rounded-2xl bg-[var(--bg-subtle)] p-5 lg:sticky lg:top-28 lg:self-start">
          <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--fg-muted)]">
            Action Items ({snapshot.actions.length})
          </h2>

          <form onSubmit={handleAddAction} className="mb-4 space-y-2">
            <Input
              type="text"
              value={actionTitle}
              maxLength={MAX_ACTION_LENGTH}
              onChange={(e) => setActionTitle(e.target.value)}
              placeholder="What will we change next sprint?"
            />
            <div className="flex gap-2">
              <Input
                type="text"
                list="retro-participants"
                value={actionAssignee}
                maxLength={MAX_TAG_LENGTH}
                onChange={(e) => setActionAssignee(e.target.value)}
                placeholder="Owner (optional)"
                className="h-8 min-w-0 flex-1 text-xs"
              />
              <datalist id="retro-participants">
                {participants.map((p) => (
                  <option key={p.clientId} value={p.name} />
                ))}
              </datalist>
              <Button type="submit" variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </div>
          </form>

          <ul className="space-y-2">
            {snapshot.actions.map((act) => (
              <li
                key={act.id}
                className="flex items-start gap-2.5 rounded-xl bg-[var(--bg-elevated)] p-3 text-[13px] shadow-card"
              >
                <button
                  type="button"
                  onClick={() => toggleActionItem(doc, act.id)}
                  className="mt-0.5 text-[var(--fg-primary)]"
                >
                  {act.done ? (
                    <CheckSquare className="h-4 w-4 text-[#2E8B57]" />
                  ) : (
                    <Square className="h-4 w-4 text-[var(--fg-muted)]" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div
                    className={
                      act.done
                        ? 'text-[var(--fg-muted)] line-through'
                        : 'text-[var(--fg-primary)]'
                    }
                  >
                    {act.title}
                  </div>
                  {act.assigneeName && (
                    <div className="mt-0.5 text-[11px] font-medium text-[var(--fg-secondary)]">
                      @{act.assigneeName}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => deleteActionItem(doc, act.id)}
                  className="text-[var(--fg-muted)] transition hover:text-[var(--tag-rose-fg)]"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </motion.main>
    );
  }

  // STEP 6: CLOSE & EXPORT
  if (snapshot.step === 'close') {
    const roti = computeRotiSummary(snapshot.roti);
    const myRoti = snapshot.roti[currentUserId] ?? 0;
    const items = getSortedDiscussionItems(snapshot);
    const colMap = new Map(snapshot.columns.map((c) => [c.id, c.title]));

    return (
      <motion.main
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mx-auto max-w-4xl space-y-6 px-4 py-7 sm:px-6"
      >
        <section className="print-break-avoid rounded-2xl bg-[var(--bg-subtle)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[var(--fg-primary)]">
                ROTI — Return on Time Invested
              </h2>
              <p className="mt-0.5 text-xs text-[var(--fg-secondary)]">
                Rate how valuable this session was (1 = low, 5 = super valuable).
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-semibold tracking-[-0.03em] tabular-nums text-[var(--fg-primary)]">
                {roti.count ? `${roti.average} / 5` : '—'}
              </div>
              <div className="text-xs text-[var(--fg-muted)]">{roti.count} responses</div>
            </div>
          </div>

          <div className="no-print mt-5 flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((score) => (
              <button
                key={score}
                type="button"
                onClick={() => setRotiScore(doc, currentUserId, score)}
                className={cn(
                  'h-10 w-12 rounded-xl text-sm font-semibold tabular-nums transition-all duration-150 active:scale-[0.97]',
                  myRoti === score
                    ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-fg)] shadow-pill'
                    : 'bg-[var(--bg-elevated)] text-[var(--fg-secondary)] shadow-card hover:text-[var(--fg-primary)]',
                )}
              >
                {score}
              </button>
            ))}
          </div>

          {roti.count > 0 && (
            <div className="mt-5 space-y-2">
              {[5, 4, 3, 2, 1].map((s) => {
                const count = roti.distribution[s] ?? 0;
                const pct = Math.round((count / roti.count) * 100);
                return (
                  <div key={s} className="flex items-center gap-3 text-xs">
                    <span className="w-6 font-medium tabular-nums text-[var(--fg-secondary)]">
                      {s}★
                    </span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--border-hairline)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent-solid)] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right tabular-nums text-[var(--fg-muted)]">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="no-print rounded-2xl bg-[var(--bg-subtle)] p-6">
          <div className="mb-3 flex items-center gap-2">
            <Download className="h-4 w-4 text-[var(--fg-primary)]" />
            <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--fg-muted)]">
              Export Report — Nothing is saved on any server
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={() => {
                downloadTextFile(`${slug}.md`, exportRetroMarkdown(snapshot), 'text/markdown');
                toast.success('Exported Markdown report');
              }}
            >
              <FileText className="h-3.5 w-3.5" />
              Markdown (.md)
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                downloadTextFile(`${slug}.csv`, exportRetroCsv(snapshot), 'text/csv');
                toast.success('Exported CSV');
              }}
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--fg-secondary)]" />
              CSV (.csv)
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="md"
              onClick={() => {
                downloadTextFile(`${slug}.json`, exportRetroJson(snapshot), 'application/json');
                toast.success('Exported JSON');
              }}
            >
              <FileJson className="h-3.5 w-3.5 text-[var(--fg-secondary)]" />
              JSON (.json)
            </Button>
            <Button type="button" variant="secondary" size="md" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5 text-[var(--fg-secondary)]" />
              Print / Save PDF
            </Button>
          </div>
        </section>

        <section className="rounded-2xl bg-[var(--bg-elevated)] p-6 shadow-card">
          <h2 className="mb-5 text-[17px] font-semibold tracking-[-0.02em] text-[var(--fg-primary)]">
            {snapshot.title} — Summary
          </h2>

          <div className="mb-6">
            <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--fg-muted)]">
              Action Items ({snapshot.actions.length})
            </h3>
            {snapshot.actions.length === 0 ? (
              <p className="text-sm text-[var(--fg-muted)]">No action items recorded.</p>
            ) : (
              <ul className="space-y-1.5 text-[13px]">
                {snapshot.actions.map((a) => (
                  <li key={a.id} className="flex items-center gap-2">
                    <span>{a.done ? '☑' : '☐'}</span>
                    <span
                      className={
                        a.done
                          ? 'text-[var(--fg-muted)] line-through'
                          : 'text-[var(--fg-primary)]'
                      }
                    >
                      {a.title}
                    </span>
                    {a.assigneeName && (
                      <span className="text-xs font-medium text-[var(--fg-secondary)]">
                        @{a.assigneeName}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--fg-muted)]">
              Prioritized Comments ({snapshot.cards.length})
            </h3>
            <div className="space-y-2.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="print-break-avoid rounded-xl bg-[var(--bg-subtle)] p-3.5 text-[13px]"
                >
                  <div className="mb-1.5 flex items-center gap-2 text-[11px] font-medium text-[var(--fg-secondary)]">
                    <span className="rounded-full bg-[var(--accent-solid)] px-2 py-0.5 tabular-nums text-[var(--accent-solid-fg)]">
                      {item.votes} votes
                    </span>
                    <span>{colMap.get(item.columnId)}</span>
                    {item.topic && <span>#{item.topic}</span>}
                  </div>
                  {item.kind === 'group' ? (
                    <>
                      <div className="font-semibold text-[var(--fg-primary)]">{item.title}</div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[var(--fg-secondary)]">
                        {item.cards.map((c) => (
                          <li key={c.id}>
                            {c.content}{' '}
                            <span className="text-xs text-[var(--fg-muted)]">({c.authorName})</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <div className="text-[var(--fg-primary)]">
                      {item.cards[0].content}{' '}
                      <span className="text-xs text-[var(--fg-muted)]">
                        ({item.cards[0].authorName})
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </motion.main>
    );
  }

  // STEPS 2, 3, 4: COMMENTS, GROUP, VOTE
  const gridColsClass =
    snapshot.columns.length <= 2
      ? 'md:grid-cols-2'
      : snapshot.columns.length === 3
        ? 'md:grid-cols-3'
        : 'md:grid-cols-2 lg:grid-cols-4';

  const boardContent = (
    <motion.main
      key={snapshot.step}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
      className="mx-auto max-w-7xl px-4 py-6 sm:px-6"
    >
      {/* Borderless inline step toolbar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-0.5 text-xs">
        {snapshot.step === 'comments' && (
          <>
            <span className="text-[var(--fg-secondary)]">
              Add your thoughts below. Press{' '}
              <kbd className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-primary)] ring-1 ring-[var(--border-hairline)]">
                Enter
              </kbd>{' '}
              to post.
            </span>
            {isFacilitator && (
              <Button
                type="button"
                variant={snapshot.config.blurOthers ? 'primary' : 'secondary'}
                size="xs"
                onClick={() => updateConfig(doc, { blurOthers: !snapshot.config.blurOthers })}
              >
                {snapshot.config.blurOthers ? (
                  <>
                    <Eye className="h-3.5 w-3.5" />
                    Reveal All Cards
                  </>
                ) : (
                  <>
                    <EyeOff className="h-3.5 w-3.5" />
                    Blur Others&apos; Cards
                  </>
                )}
              </Button>
            )}
          </>
        )}

        {snapshot.step === 'group' && (
          <span className="text-[var(--fg-secondary)]">
            Drag any card onto another card or group to cluster themes, then name each group and add an optional{' '}
            <strong className="font-semibold text-[var(--fg-primary)]">#topic</strong>.
          </span>
        )}

        {snapshot.step === 'vote' && (
          <>
            <div className="flex items-center gap-3">
              <span className="text-[var(--fg-secondary)]">
                Vote on teammates&apos; cards or themes you want to discuss most.
              </span>
              <span className="rounded-full bg-[var(--accent-solid)] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--accent-solid-fg)]">
                {remainingVotes} / {snapshot.config.maxVotes} left
              </span>
            </div>
            {isFacilitator && (
              <div className="flex items-center gap-2">
                <span className="text-[var(--fg-muted)]">Votes / person</span>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={snapshot.config.maxVotes}
                  onChange={(e) =>
                    updateConfig(doc, {
                      maxVotes: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                    })
                  }
                  className="h-7 w-16 px-2 text-center text-xs font-semibold tabular-nums"
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Quiet borderless columns */}
      <div className={`grid items-start gap-4 ${gridColsClass}`}>
        {snapshot.columns.map((col) => {
          const style = COL_STYLES[col.color] ?? COL_STYLES.slate;
          const colCards = snapshot.cards.filter((c) => c.columnId === col.id);
          const ungrouped = colCards.filter((c) => !c.groupId);
          const colGroups = snapshot.groups.filter((g) => g.columnId === col.id);
          const draftText = drafts[col.id] || '';

          return (
            <div
              key={col.id}
              className="flex flex-col rounded-2xl bg-[var(--bg-subtle)] p-3"
            >
              <div className="mb-3 px-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[12.5px] font-semibold tracking-[-0.01em]',
                      style.pill,
                    )}
                  >
                    <span className={cn('h-1.5 w-1.5 rounded-full', style.dot)} />
                    {col.title}
                  </span>
                  <span className="text-[11px] font-medium tabular-nums text-[var(--fg-muted)]">
                    {colCards.length}
                  </span>
                </div>
                {col.prompt && (
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--fg-muted)]">
                    {col.prompt}
                  </p>
                )}
              </div>

              <div className="flex-1 space-y-2.5">
                {/* Seamless inline card composer */}
                {snapshot.step === 'comments' && (
                  <div className="relative flex items-center rounded-xl bg-[var(--bg-elevated)] shadow-card ring-1 ring-transparent transition focus-within:ring-[var(--border-strong)]">
                    <input
                      type="text"
                      value={draftText}
                      maxLength={MAX_CARD_LENGTH}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [col.id]: e.target.value }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCard(col.id);
                        }
                      }}
                      placeholder="Add a note…"
                      className="h-9 w-full bg-transparent pl-3 pr-9 text-[13px] text-[var(--fg-primary)] placeholder:text-[var(--fg-muted)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCard(col.id)}
                      disabled={!draftText.trim()}
                      title="Add card (Enter)"
                      className={cn(
                        'absolute right-1.5 flex h-6 w-6 items-center justify-center rounded-md transition',
                        draftText.trim()
                          ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-fg)]'
                          : 'text-[var(--fg-muted)] opacity-40 hover:opacity-70',
                      )}
                    >
                      <CornerDownLeft className="h-3 w-3" />
                    </button>
                  </div>
                )}

                {colGroups.map((grp) => {
                  const members = colCards.filter((c) => c.groupId === grp.id);
                  if (members.length === 0) return null;

                  if (snapshot.step === 'group') {
                    return (
                      <DroppableGroupBox
                        key={grp.id}
                        group={grp}
                        cards={members}
                        avatarSeedByUserId={avatarSeedByUserId}
                        doc={doc}
                      />
                    );
                  }

                  const totalVotes = getTargetVotes(snapshot.votes, grp.id);
                  const myVotes = snapshot.votes[`${currentUserId}:${grp.id}`] ?? 0;
                  const ownTarget = isOwnVoteTarget(snapshot, currentUserId, grp.id);

                  return (
                    <div
                      key={grp.id}
                      className="rounded-xl bg-[var(--bg-elevated)] p-3.5 shadow-card"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[var(--fg-primary)]">
                            {grp.title}
                          </div>
                          {grp.topic && (
                            <span className="text-[11px] font-medium text-[var(--fg-muted)]">
                              #{grp.topic}
                            </span>
                          )}
                        </div>
                        {snapshot.step === 'vote' && (
                          ownTarget && myVotes === 0 ? (
                            <Tip label="You can't vote on your own comments">
                              <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                                <span>Yours</span>
                                <span className="tabular-nums text-[var(--fg-secondary)]">
                                  {totalVotes}
                                </span>
                              </span>
                            </Tip>
                          ) : (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={myVotes === 0}
                                onClick={() => removeVote(doc, currentUserId, grp.id)}
                                className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-[var(--fg-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="min-w-6 text-center text-xs font-semibold tabular-nums text-[var(--fg-primary)]">
                                {totalVotes}
                              </span>
                              <button
                                type="button"
                                disabled={remainingVotes === 0 || ownTarget}
                                onClick={() => castVote(doc, currentUserId, grp.id)}
                                className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--accent-solid)] text-[var(--accent-solid-fg)] hover:opacity-85 disabled:opacity-30"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          )
                        )}
                      </div>
                      <ul className="space-y-1.5 border-l-2 border-[var(--border-hairline)] pl-2.5">
                        {members.map((c) => (
                          <li key={c.id} className="text-[13px] leading-relaxed text-[var(--fg-primary)]">
                            {c.content}{' '}
                            <span className="text-[11px] text-[var(--fg-muted)]">
                              — {c.authorName}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}

                {ungrouped.map((card) => {
                  if (snapshot.step === 'group') {
                    return (
                      <DraggableCardItem
                        key={card.id}
                        card={card}
                        avatarSeed={avatarSeedByUserId.get(card.authorId)}
                      />
                    );
                  }

                  const isMine = card.authorId === currentUserId;
                  const blurred =
                    snapshot.step === 'comments' && snapshot.config.blurOthers && !isMine;
                  const totalVotes = getTargetVotes(snapshot.votes, card.id);
                  const myVotes = snapshot.votes[`${currentUserId}:${card.id}`] ?? 0;

                  return (
                    <motion.div
                      layout
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.16 }}
                      key={card.id}
                      className="group rounded-xl bg-[var(--bg-elevated)] p-3.5 shadow-card transition-shadow hover:shadow-float"
                    >
                      {editingCardId === card.id ? (
                        <div className="space-y-2">
                          <textarea
                            value={editingText}
                            maxLength={MAX_CARD_LENGTH}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={2}
                            className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-2 text-[13px] text-[var(--fg-primary)] focus:outline-none"
                          />
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => setEditingCardId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              type="button"
                              variant="primary"
                              size="xs"
                              onClick={() => {
                                updateCard(doc, card.id, editingText);
                                setEditingCardId(null);
                              }}
                            >
                              Save
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p
                            className={cn(
                              'whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[var(--fg-primary)]',
                              blurred && 'select-none blur-[5px]',
                            )}
                          >
                            {card.content}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-[var(--fg-muted)]">
                              <UserAvatar
                                name={card.authorName}
                                seed={avatarSeedByUserId.get(card.authorId) ?? card.authorAvatarSeed}
                                size={16}
                              />
                              <span>{card.authorName}</span>
                            </span>

                            {snapshot.step === 'comments' && (isMine || isFacilitator) && (
                              <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                                {isMine && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCardId(card.id);
                                      setEditingText(card.content);
                                    }}
                                    className="rounded-md p-1 text-[var(--fg-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]"
                                    title="Edit card"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => deleteCard(doc, card.id)}
                                  className="rounded-md p-1 text-[var(--fg-muted)] hover:bg-[var(--tag-rose-bg)] hover:text-[var(--tag-rose-fg)]"
                                  title="Delete card"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}

                            {snapshot.step === 'vote' && (
                              isMine && myVotes === 0 ? (
                                <Tip label="You can't vote on your own comment">
                                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)]">
                                    <span>Yours</span>
                                    <span className="tabular-nums text-[var(--fg-secondary)]">
                                      {totalVotes}
                                    </span>
                                  </span>
                                </Tip>
                              ) : (
                                <div className="flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={myVotes === 0}
                                    onClick={() => removeVote(doc, currentUserId, card.id)}
                                    className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--bg-subtle)] text-[var(--fg-secondary)] hover:bg-[var(--bg-hover)] disabled:opacity-30"
                                  >
                                    <Minus className="h-3 w-3" />
                                  </button>
                                  <span className="min-w-6 text-center text-xs font-semibold tabular-nums text-[var(--fg-primary)]">
                                    {totalVotes}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={remainingVotes === 0 || isMine}
                                    onClick={() => castVote(doc, currentUserId, card.id)}
                                    className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--accent-solid)] text-[var(--accent-solid-fg)] hover:opacity-85 disabled:opacity-30"
                                  >
                                    <Plus className="h-3 w-3" />
                                  </button>
                                </div>
                              )
                            )}
                          </div>
                        </>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </motion.main>
  );

  if (snapshot.step === 'group') {
    return (
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        {boardContent}
      </DndContext>
    );
  }

  return boardContent;
}
