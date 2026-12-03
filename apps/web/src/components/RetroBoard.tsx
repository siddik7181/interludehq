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
  CheckSquare,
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
  Sparkles,
  Square,
  ThumbsUp,
  Trash2,
  Ungroup,
} from 'lucide-react';
import {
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
  mergeCardsIntoGroup,
  removeVote,
  renameGroup,
  setRotiScore,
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
import { cn } from '../lib/cn';

interface RetroBoardProps {
  doc: Y.Doc;
  snapshot: RoomSnapshot;
  participants: Participant[];
  currentUserId: string;
  currentUserName: string;
}

const COL_STYLES: Record<
  ColumnColor,
  { dot: string; tint: string; badge: string; border: string }
> = {
  emerald: {
    dot: 'bg-[#2E8B57]',
    tint: 'bg-[#F3F8F5]',
    badge: 'bg-[#E5F2EA] text-[#1E6B47]',
    border: 'border-[#DCECE2]',
  },
  rose: {
    dot: 'bg-[#C94A3F]',
    tint: 'bg-[#FCF5F4]',
    badge: 'bg-[#F8E5E3] text-[#9F2D24]',
    border: 'border-[#F1DAD7]',
  },
  amber: {
    dot: 'bg-[#C4821D]',
    tint: 'bg-[#FCF9F1]',
    badge: 'bg-[#F7ECDA] text-[#8E5511]',
    border: 'border-[#EFE2C6]',
  },
  sky: {
    dot: 'bg-[#2D76B5]',
    tint: 'bg-[#F3F8FC]',
    badge: 'bg-[#E3EFF9] text-[#1B5887]',
    border: 'border-[#D7E6F4]',
  },
  violet: {
    dot: 'bg-[#7A52B3]',
    tint: 'bg-[#F8F5FC]',
    badge: 'bg-[#ECE4F7] text-[#5B3886]',
    border: 'border-[#E3D8F2]',
  },
  slate: {
    dot: 'bg-[#78756E]',
    tint: 'bg-[#F5F4F1]',
    badge: 'bg-[#EAE8E3] text-[#4E4C46]',
    border: 'border-[#E5E3DD]',
  },
};

function DraggableCardItem({
  card,
  onUngroup,
}: {
  card: RetroCard;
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
        'group flex items-start gap-2 rounded-xl border bg-white p-3 text-[13px] shadow-card transition',
        isDragging ? 'z-30 opacity-85 shadow-float ring-1 ring-[#1C1B18]' : '',
        isOver
          ? 'border-[#1C1B18] bg-[#F5F4F1] ring-2 ring-[#1C1B18]/15'
          : 'border-[#E9E7E2]',
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="mt-0.5 cursor-grab text-[#B4B1A9] transition hover:text-[#1C1B18] active:cursor-grabbing"
        title="Drag onto another card or group to cluster"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap break-words leading-relaxed text-[#1C1B18]">
          {card.content}
        </p>
        <div className="mt-1.5 text-[11px] text-[#9A9891]">{card.authorName}</div>
      </div>
      {onUngroup && (
        <Tip label="Remove from group">
          <button
            type="button"
            onClick={onUngroup}
            className="rounded-md p-1 text-[#9A9891] transition hover:bg-[#F3F2EE] hover:text-[#1C1B18]"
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
  doc,
}: {
  group: CardGroup;
  cards: RetroCard[];
  doc: Y.Doc;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `group:${group.id}` });

  return (
    <div
      ref={setNodeRef}
      className={cn(
        'rounded-2xl border border-dashed p-2.5 transition',
        isOver
          ? 'border-[#1C1B18] bg-[#EFECE6]/70'
          : 'border-[#D4D1C9] bg-white/70',
      )}
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <input
          type="text"
          value={group.title}
          onChange={(e) => renameGroup(doc, group.id, { title: e.target.value })}
          placeholder="Group theme"
          className="min-w-0 flex-1 rounded-lg border border-transparent bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1B18] focus:border-[#1C1B18]/30 focus:outline-none"
        />
        <input
          type="text"
          value={group.topic}
          onChange={(e) => renameGroup(doc, group.id, { topic: e.target.value })}
          placeholder="#topic"
          className="w-24 rounded-lg border border-transparent bg-white px-2 py-1 text-xs font-medium text-[#6B6964] focus:border-[#1C1B18]/30 focus:outline-none"
        />
      </div>
      <div className="space-y-2">
        {cards.map((c) => (
          <DraggableCardItem key={c.id} card={c} onUngroup={() => ungroupCard(doc, c.id)} />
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
}: RetroBoardProps) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [actionTitle, setActionTitle] = useState('');
  const [actionAssignee, setActionAssignee] = useState('');

  const isFacilitator =
    !snapshot.facilitatorId || snapshot.facilitatorId === currentUserId;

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

  const handleAddCard = (columnId: string) => {
    const text = (drafts[columnId] || '').trim();
    if (!text) return;
    addCard(doc, {
      columnId,
      authorId: currentUserId,
      authorName: currentUserName,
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

  // STEP 4: ACTION PLAN (DISCUSS)
  if (snapshot.step === 'discuss') {
    const items = getSortedDiscussionItems(snapshot);
    const colMap = new Map(snapshot.columns.map((c) => [c.id, c]));

    return (
      <motion.main
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-3"
      >
        <section className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
              Prioritized Discussion ({items.length})
            </h2>
            <span className="text-xs text-[#9A9891]">Ranked by votes</span>
          </div>

          {items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFDDD6] bg-white p-10 text-center text-sm text-[#6B6964]">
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
                    'rounded-2xl border bg-white p-4 transition-all duration-200',
                    isSpotlight
                      ? 'border-[#1C1B18] shadow-float ring-1 ring-[#1C1B18]'
                      : 'border-[#E9E7E2] shadow-card',
                  )}
                >
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#1C1B18] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                        <ThumbsUp className="h-2.5 w-2.5" />
                        {item.votes}
                      </span>
                      {col && (
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-[11px] font-medium',
                            style.badge,
                          )}
                        >
                          {col.title}
                        </span>
                      )}
                      {item.topic && (
                        <span className="rounded-full bg-[#F3F2EE] px-2.5 py-0.5 text-[11px] font-medium text-[#57554F]">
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
                      <h3 className="mb-2 text-[14px] font-semibold tracking-[-0.01em] text-[#1C1B18]">
                        {item.title}
                      </h3>
                      <ul className="space-y-1.5 border-l-2 border-[#E5E3DD] pl-3">
                        {item.cards.map((c) => (
                          <li key={c.id} className="text-[13px] leading-relaxed text-[#37352F]">
                            {c.content}{' '}
                            <span className="text-xs text-[#9A9891]">— {c.authorName}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-[14px] leading-relaxed text-[#1C1B18]">
                      {item.cards[0].content}{' '}
                      <span className="text-xs text-[#9A9891]">— {item.cards[0].authorName}</span>
                    </p>
                  )}
                </motion.div>
              );
            })
          )}
        </section>

        <aside className="shadow-card rounded-2xl border border-[#E9E7E2] bg-white p-5 lg:sticky lg:top-28 lg:self-start">
          <h2 className="mb-3 text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
            Action Items ({snapshot.actions.length})
          </h2>

          <form onSubmit={handleAddAction} className="mb-4 space-y-2">
            <Input
              type="text"
              value={actionTitle}
              onChange={(e) => setActionTitle(e.target.value)}
              placeholder="What will we change next sprint?"
            />
            <div className="flex gap-2">
              <Input
                type="text"
                list="retro-participants"
                value={actionAssignee}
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
                className="flex items-start gap-2.5 rounded-xl border border-[#EFECE6] bg-[#FBFBFA] p-3 text-[13px]"
              >
                <button
                  type="button"
                  onClick={() => toggleActionItem(doc, act.id)}
                  className="mt-0.5 text-[#1C1B18]"
                >
                  {act.done ? (
                    <CheckSquare className="h-4 w-4 text-[#2E8B57]" />
                  ) : (
                    <Square className="h-4 w-4 text-[#B4B1A9]" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className={act.done ? 'text-[#9A9891] line-through' : 'text-[#1C1B18]'}>
                    {act.title}
                  </div>
                  {act.assigneeName && (
                    <div className="mt-0.5 text-[11px] font-medium text-[#6B6964]">
                      @{act.assigneeName}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => deleteActionItem(doc, act.id)}
                  className="text-[#B4B1A9] transition hover:text-[#9F2D24]"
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

  // STEP 5: CLOSE & EXPORT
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
        className="mx-auto max-w-4xl space-y-5 px-4 py-6 sm:px-6"
      >
        <section className="print-break-avoid shadow-card rounded-2xl border border-[#E9E7E2] bg-white p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-[16px] font-semibold tracking-[-0.02em] text-[#1C1B18]">
                ROTI — Return on Time Invested
              </h2>
              <p className="mt-0.5 text-xs text-[#6B6964]">
                Rate how valuable this session was (1 = low, 5 = super valuable).
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-semibold tracking-[-0.03em] tabular-nums text-[#1C1B18]">
                {roti.count ? `${roti.average} / 5` : '—'}
              </div>
              <div className="text-xs text-[#9A9891]">{roti.count} responses</div>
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
                    ? 'bg-[#1C1B18] text-white shadow-pill'
                    : 'border border-[#E5E3DD] bg-[#FBFBFA] text-[#57554F] hover:border-[#C9C6BE] hover:text-[#1C1B18]',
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
                    <span className="w-6 font-medium tabular-nums text-[#6B6964]">{s}★</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFECE6]">
                      <div
                        className="h-full rounded-full bg-[#1C1B18] transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-8 text-right tabular-nums text-[#9A9891]">{count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="no-print shadow-card rounded-2xl border border-[#E9E7E2] bg-white p-6">
          <div className="mb-3 flex items-center gap-2">
            <Download className="h-4 w-4 text-[#1C1B18]" />
            <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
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
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#6B6964]" />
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
              <FileJson className="h-3.5 w-3.5 text-[#6B6964]" />
              JSON (.json)
            </Button>
            <Button type="button" variant="secondary" size="md" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5 text-[#6B6964]" />
              Print / Save PDF
            </Button>
          </div>
        </section>

        <section className="shadow-card rounded-2xl border border-[#E9E7E2] bg-white p-6">
          <h2 className="mb-5 text-[17px] font-semibold tracking-[-0.02em] text-[#1C1B18]">
            {snapshot.title} — Summary
          </h2>

          <div className="mb-6">
            <h3 className="mb-2 text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
              Action Items ({snapshot.actions.length})
            </h3>
            {snapshot.actions.length === 0 ? (
              <p className="text-sm text-[#9A9891]">No action items recorded.</p>
            ) : (
              <ul className="space-y-1.5 text-[13px]">
                {snapshot.actions.map((a) => (
                  <li key={a.id} className="flex items-center gap-2">
                    <span>{a.done ? '☑' : '☐'}</span>
                    <span className={a.done ? 'text-[#9A9891] line-through' : 'text-[#1C1B18]'}>
                      {a.title}
                    </span>
                    {a.assigneeName && (
                      <span className="text-xs font-medium text-[#6B6964]">@{a.assigneeName}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
              Prioritized Comments ({snapshot.cards.length})
            </h3>
            <div className="space-y-2.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="print-break-avoid rounded-xl border border-[#EFECE6] bg-[#FBFBFA] p-3.5 text-[13px]"
                >
                  <div className="mb-1.5 flex items-center gap-2 text-[11px] font-medium text-[#6B6964]">
                    <span className="rounded-full bg-[#1C1B18] px-2 py-0.5 tabular-nums text-white">
                      {item.votes} votes
                    </span>
                    <span>{colMap.get(item.columnId)}</span>
                    {item.topic && <span>#{item.topic}</span>}
                  </div>
                  {item.kind === 'group' ? (
                    <>
                      <div className="font-semibold text-[#1C1B18]">{item.title}</div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[#37352F]">
                        {item.cards.map((c) => (
                          <li key={c.id}>
                            {c.content}{' '}
                            <span className="text-xs text-[#9A9891]">({c.authorName})</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <div className="text-[#1C1B18]">
                      {item.cards[0].content}{' '}
                      <span className="text-xs text-[#9A9891]">({item.cards[0].authorName})</span>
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

  // STEPS 1, 2, 3: COMMENTS, GROUP, VOTE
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
      className="mx-auto max-w-7xl px-4 py-5 sm:px-6"
    >
      {/* Contextual Step Banner */}
      <div className="shadow-card mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E9E7E2] bg-white px-4 py-2.5 text-xs">
        {snapshot.step === 'comments' && (
          <>
            <span className="text-[#6B6964]">
              Write your thoughts in each column. Press{' '}
              <kbd className="rounded border border-[#E5E3DD] bg-[#F5F4F1] px-1.5 py-0.5 font-mono text-[10px] text-[#1C1B18]">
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
          <span className="text-[#6B6964]">
            Drag any card onto another card or group to cluster themes, then name each group and add an optional{' '}
            <strong className="font-semibold text-[#1C1B18]">#topic</strong>.
          </span>
        )}

        {snapshot.step === 'vote' && (
          <>
            <div className="flex items-center gap-3">
              <span className="text-[#6B6964]">
                Vote on the cards or themes you want to discuss most.
              </span>
              <span className="rounded-full bg-[#1C1B18] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                {remainingVotes} / {snapshot.config.maxVotes} left
              </span>
            </div>
            {isFacilitator && (
              <div className="flex items-center gap-2">
                <span className="text-[#9A9891]">Votes / person</span>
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

      {/* Columns */}
      <div className={`grid items-start gap-4 ${gridColsClass}`}>
        {snapshot.columns.map((col) => {
          const style = COL_STYLES[col.color] ?? COL_STYLES.slate;
          const colCards = snapshot.cards.filter((c) => c.columnId === col.id);
          const ungrouped = colCards.filter((c) => !c.groupId);
          const colGroups = snapshot.groups.filter((g) => g.columnId === col.id);

          return (
            <div
              key={col.id}
              className={cn(
                'flex flex-col rounded-2xl border p-3',
                style.tint,
                style.border,
              )}
            >
              <div className="mb-3 px-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={cn('h-2 w-2 rounded-full', style.dot)} />
                    <h2 className="text-[13px] font-semibold tracking-[-0.01em] text-[#1C1B18]">
                      {col.title}
                    </h2>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums',
                      style.badge,
                    )}
                  >
                    {colCards.length}
                  </span>
                </div>
                {col.prompt && (
                  <p className="mt-1 text-[11px] leading-relaxed text-[#6B6964]">{col.prompt}</p>
                )}
              </div>

              <div className="flex-1 space-y-2.5">
                {snapshot.step === 'comments' && (
                  <div className="flex gap-1.5">
                    <Input
                      type="text"
                      value={drafts[col.id] || ''}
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
                      className="h-9 min-w-0 flex-1 bg-white"
                    />
                    <Button
                      type="button"
                      variant="primary"
                      size="md"
                      onClick={() => handleAddCard(col.id)}
                      className="w-9 shrink-0 px-0"
                      title="Add card"
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  </div>
                )}

                {colGroups.map((grp) => {
                  const members = colCards.filter((c) => c.groupId === grp.id);
                  if (members.length === 0) return null;

                  if (snapshot.step === 'group') {
                    return <DroppableGroupBox key={grp.id} group={grp} cards={members} doc={doc} />;
                  }

                  const totalVotes = getTargetVotes(snapshot.votes, grp.id);
                  const myVotes = snapshot.votes[`${currentUserId}:${grp.id}`] ?? 0;

                  return (
                    <div
                      key={grp.id}
                      className="shadow-card rounded-xl border border-[#DFDDD6] bg-white p-3.5"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-semibold text-[#1C1B18]">{grp.title}</div>
                          {grp.topic && (
                            <span className="text-[11px] font-medium text-[#6B6964]">
                              #{grp.topic}
                            </span>
                          )}
                        </div>
                        {snapshot.step === 'vote' && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={myVotes === 0}
                              onClick={() => removeVote(doc, currentUserId, grp.id)}
                              className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E5E3DD] bg-white text-[#57554F] hover:bg-[#F5F4F1] disabled:opacity-30"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-6 text-center text-xs font-semibold tabular-nums text-[#1C1B18]">
                              {totalVotes}
                            </span>
                            <button
                              type="button"
                              disabled={remainingVotes === 0}
                              onClick={() => castVote(doc, currentUserId, grp.id)}
                              className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1C1B18] text-white hover:bg-[#312F2A] disabled:opacity-30"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                      <ul className="space-y-1.5 border-l-2 border-[#EAE8E3] pl-2.5">
                        {members.map((c) => (
                          <li key={c.id} className="text-[13px] leading-relaxed text-[#37352F]">
                            {c.content}{' '}
                            <span className="text-[11px] text-[#9A9891]">— {c.authorName}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}

                {ungrouped.map((card) => {
                  if (snapshot.step === 'group') {
                    return <DraggableCardItem key={card.id} card={card} />;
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
                      className="shadow-card group rounded-xl border border-[#E9E7E2] bg-white p-3.5"
                    >
                      {editingCardId === card.id ? (
                        <div className="space-y-2">
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={2}
                            className="w-full rounded-lg border border-[#1C1B18]/30 p-2 text-[13px] text-[#1C1B18] focus:outline-none"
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
                              'whitespace-pre-wrap break-words text-[13px] leading-relaxed text-[#1C1B18]',
                              blurred && 'select-none blur-[5px]',
                            )}
                          >
                            {card.content}
                          </p>
                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-[#9A9891]">{card.authorName}</span>

                            {snapshot.step === 'comments' && (isMine || isFacilitator) && (
                              <div className="flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                                {isMine && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCardId(card.id);
                                      setEditingText(card.content);
                                    }}
                                    className="rounded-md p-1 text-[#9A9891] hover:bg-[#F3F2EE] hover:text-[#1C1B18]"
                                    title="Edit card"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => deleteCard(doc, card.id)}
                                  className="rounded-md p-1 text-[#9A9891] hover:bg-[#FDF0EE] hover:text-[#9F2D24]"
                                  title="Delete card"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}

                            {snapshot.step === 'vote' && (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={myVotes === 0}
                                  onClick={() => removeVote(doc, currentUserId, card.id)}
                                  className="flex h-6 w-6 items-center justify-center rounded-md border border-[#E5E3DD] bg-white text-[#57554F] hover:bg-[#F5F4F1] disabled:opacity-30"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-6 text-center text-xs font-semibold tabular-nums text-[#1C1B18]">
                                  {totalVotes}
                                </span>
                                <button
                                  type="button"
                                  disabled={remainingVotes === 0}
                                  onClick={() => castVote(doc, currentUserId, card.id)}
                                  className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1C1B18] text-white hover:bg-[#312F2A] disabled:opacity-30"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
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
