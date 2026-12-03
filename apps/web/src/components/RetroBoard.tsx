import { useState } from 'react';
import type * as Y from 'yjs';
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

interface RetroBoardProps {
  doc: Y.Doc;
  snapshot: RoomSnapshot;
  participants: Participant[];
  currentUserId: string;
  currentUserName: string;
}

const COL_STYLES: Record<ColumnColor, { header: string; border: string; badge: string }> = {
  emerald: {
    header: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    border: 'border-emerald-200',
    badge: 'bg-emerald-100 text-emerald-800',
  },
  rose: {
    header: 'bg-rose-50 text-rose-900 border-rose-200',
    border: 'border-rose-200',
    badge: 'bg-rose-100 text-rose-800',
  },
  amber: {
    header: 'bg-amber-50 text-amber-900 border-amber-200',
    border: 'border-amber-200',
    badge: 'bg-amber-100 text-amber-800',
  },
  sky: {
    header: 'bg-sky-50 text-sky-900 border-sky-200',
    border: 'border-sky-200',
    badge: 'bg-sky-100 text-sky-800',
  },
  violet: {
    header: 'bg-violet-50 text-violet-900 border-violet-200',
    border: 'border-violet-200',
    badge: 'bg-violet-100 text-violet-800',
  },
  slate: {
    header: 'bg-slate-100 text-slate-900 border-slate-200',
    border: 'border-slate-200',
    badge: 'bg-slate-200 text-slate-800',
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
      className={`group flex items-start gap-2 rounded-lg border bg-white p-2.5 text-sm shadow-xs transition ${
        isDragging ? 'z-30 opacity-75 shadow-md ring-2 ring-indigo-400' : ''
      } ${isOver ? 'border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-300' : 'border-slate-200'}`}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        className="mt-0.5 cursor-grab text-slate-400 hover:text-slate-600 active:cursor-grabbing"
        title="Drag onto another card or group to cluster"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      <div className="min-w-0 flex-1">
        <p className="whitespace-pre-wrap break-words text-slate-800">{card.content}</p>
        <div className="mt-1 text-[11px] text-slate-400">{card.authorName}</div>
      </div>
      {onUngroup && (
        <button
          type="button"
          onClick={onUngroup}
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          title="Remove from group"
        >
          <Ungroup className="h-3.5 w-3.5" />
        </button>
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
      className={`rounded-xl border-2 p-2.5 transition ${
        isOver
          ? 'border-indigo-500 bg-indigo-50/50'
          : 'border-dashed border-indigo-200 bg-indigo-50/20'
      }`}
    >
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <input
          type="text"
          value={group.title}
          onChange={(e) => renameGroup(doc, group.id, { title: e.target.value })}
          placeholder="Group title"
          className="min-w-0 flex-1 rounded-md border border-transparent bg-white/80 px-2 py-1 text-xs font-semibold text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none"
        />
        <input
          type="text"
          value={group.topic}
          onChange={(e) => renameGroup(doc, group.id, { topic: e.target.value })}
          placeholder="#topic"
          className="w-24 rounded-md border border-transparent bg-white/80 px-2 py-1 text-xs text-indigo-700 focus:border-indigo-400 focus:bg-white focus:outline-none"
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

  const slug = snapshot.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'retro';

  // STEP 4: ACTION PLAN (DISCUSS)
  if (snapshot.step === 'discuss') {
    const items = getSortedDiscussionItems(snapshot);
    const colMap = new Map(snapshot.columns.map((c) => [c.id, c]));

    return (
      <main className="mx-auto grid max-w-7xl gap-6 px-4 py-6 lg:grid-cols-3">
        <section className="space-y-3 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-600">
              Prioritized Discussion ({items.length})
            </h2>
            <span className="text-xs text-slate-500">Sorted by votes</span>
          </div>

          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No comments yet. Go back to Comments to add cards.
            </div>
          ) : (
            items.map((item) => {
              const col = colMap.get(item.columnId);
              const style = COL_STYLES[col?.color ?? 'slate'];
              const isSpotlight = snapshot.config.spotlightId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border bg-white p-4 shadow-xs transition ${
                    isSpotlight
                      ? 'border-indigo-500 ring-2 ring-indigo-300'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-800">
                        <ThumbsUp className="h-3 w-3" />
                        {item.votes}
                      </span>
                      {col && (
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${style.badge}`}>
                          {col.title}
                        </span>
                      )}
                      {item.topic && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                          #{item.topic}
                        </span>
                      )}
                    </div>
                    {isFacilitator && (
                      <button
                        type="button"
                        onClick={() =>
                          updateConfig(doc, { spotlightId: isSpotlight ? null : item.id })
                        }
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${
                          isSpotlight
                            ? 'bg-indigo-600 text-white'
                            : 'text-slate-500 hover:bg-slate-100'
                        }`}
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {isSpotlight ? 'Spotlit' : 'Spotlight'}
                      </button>
                    )}
                  </div>

                  {item.kind === 'group' ? (
                    <>
                      <h3 className="mb-2 text-sm font-bold text-slate-900">{item.title}</h3>
                      <ul className="space-y-1.5 border-l-2 border-indigo-200 pl-3">
                        {item.cards.map((c) => (
                          <li key={c.id} className="text-sm text-slate-700">
                            {c.content}{' '}
                            <span className="text-xs text-slate-400">— {c.authorName}</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <p className="text-sm text-slate-800">
                      {item.cards[0].content}{' '}
                      <span className="text-xs text-slate-400">— {item.cards[0].authorName}</span>
                    </p>
                  )}
                </div>
              );
            })
          )}
        </section>

        <aside className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:sticky lg:top-32 lg:self-start">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-700">
            Action Items ({snapshot.actions.length})
          </h2>

          <form onSubmit={handleAddAction} className="mb-4 space-y-2">
            <input
              type="text"
              value={actionTitle}
              onChange={(e) => setActionTitle(e.target.value)}
              placeholder="What will we do next sprint?"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex gap-2">
              <input
                type="text"
                list="retro-participants"
                value={actionAssignee}
                onChange={(e) => setActionAssignee(e.target.value)}
                placeholder="Owner (optional)"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
              />
              <datalist id="retro-participants">
                {participants.map((p) => (
                  <option key={p.clientId} value={p.name} />
                ))}
              </datalist>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </form>

          <ul className="space-y-2">
            {snapshot.actions.map((act) => (
              <li
                key={act.id}
                className="flex items-start gap-2 rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-sm"
              >
                <button
                  type="button"
                  onClick={() => toggleActionItem(doc, act.id)}
                  className="mt-0.5 text-indigo-600"
                >
                  {act.done ? (
                    <CheckSquare className="h-4 w-4" />
                  ) : (
                    <Square className="h-4 w-4 text-slate-400" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <div className={act.done ? 'text-slate-400 line-through' : 'text-slate-800'}>
                    {act.title}
                  </div>
                  {act.assigneeName && (
                    <div className="mt-0.5 text-[11px] font-medium text-indigo-600">
                      @{act.assigneeName}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => deleteActionItem(doc, act.id)}
                  className="text-slate-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </main>
    );
  }

  // STEP 5: CLOSE & EXPORT
  if (snapshot.step === 'close') {
    const roti = computeRotiSummary(snapshot.roti);
    const myRoti = snapshot.roti[currentUserId] ?? 0;
    const items = getSortedDiscussionItems(snapshot);
    const colMap = new Map(snapshot.columns.map((c) => [c.id, c.title]));

    return (
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-6">
        <section className="print-break-avoid rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">ROTI — Return on Time Invested</h2>
              <p className="text-xs text-slate-500">
                Rate how valuable this retrospective was (1 = low, 5 = super valuable).
              </p>
            </div>
            <div className="text-right">
              <div className="text-3xl font-extrabold text-indigo-600">
                {roti.count ? `${roti.average} / 5` : '—'}
              </div>
              <div className="text-xs text-slate-500">{roti.count} responses</div>
            </div>
          </div>

          <div className="no-print mt-4 flex flex-wrap gap-2">
            {[1, 2, 3, 4, 5].map((score) => (
              <button
                key={score}
                type="button"
                onClick={() => setRotiScore(doc, currentUserId, score)}
                className={`h-10 w-12 rounded-lg text-sm font-bold transition ${
                  myRoti === score
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-700 hover:bg-indigo-50 hover:text-indigo-700'
                }`}
              >
                {score}
              </button>
            ))}
          </div>

          {roti.count > 0 && (
            <div className="mt-4 space-y-1.5">
              {[5, 4, 3, 2, 1].map((s) => {
                const count = roti.distribution[s] ?? 0;
                const pct = Math.round((count / roti.count) * 100);
                return (
                  <div key={s} className="flex items-center gap-2 text-xs">
                    <span className="w-6 font-semibold text-slate-600">{s}★</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-indigo-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-slate-500">{count}</span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="no-print rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-3 flex items-center gap-2">
            <Download className="h-4 w-4 text-indigo-600" />
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
              Export Session Report (Nothing is stored on any server)
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() =>
                downloadTextFile(`${slug}.md`, exportRetroMarkdown(snapshot), 'text/markdown')
              }
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <FileText className="h-4 w-4" />
              Markdown (.md)
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(`${slug}.csv`, exportRetroCsv(snapshot), 'text/csv')
              }
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              CSV (.csv)
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(`${slug}.json`, exportRetroJson(snapshot), 'application/json')
              }
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <FileJson className="h-4 w-4" />
              JSON (.json)
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-4 w-4" />
              Print / Save PDF
            </button>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <h2 className="mb-4 text-lg font-bold text-slate-900">
            {snapshot.title} — Summary
          </h2>

          <div className="mb-6">
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              Action Items ({snapshot.actions.length})
            </h3>
            {snapshot.actions.length === 0 ? (
              <p className="text-sm text-slate-400">No action items recorded.</p>
            ) : (
              <ul className="space-y-1.5 text-sm">
                {snapshot.actions.map((a) => (
                  <li key={a.id} className="flex items-center gap-2">
                    <span>{a.done ? '☑' : '☐'}</span>
                    <span className={a.done ? 'line-through text-slate-400' : 'text-slate-800'}>
                      {a.title}
                    </span>
                    {a.assigneeName && (
                      <span className="text-xs font-medium text-indigo-600">@{a.assigneeName}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">
              Prioritized Comments ({snapshot.cards.length})
            </h3>
            <div className="space-y-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="print-break-avoid rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm"
                >
                  <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-600">
                    <span className="rounded bg-indigo-100 px-1.5 py-0.5 text-indigo-800">
                      {item.votes} votes
                    </span>
                    <span>{colMap.get(item.columnId)}</span>
                    {item.topic && <span className="text-indigo-600">#{item.topic}</span>}
                  </div>
                  {item.kind === 'group' ? (
                    <>
                      <div className="font-semibold text-slate-900">{item.title}</div>
                      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-slate-700">
                        {item.cards.map((c) => (
                          <li key={c.id}>
                            {c.content} <span className="text-xs text-slate-400">({c.authorName})</span>
                          </li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <div className="text-slate-800">
                      {item.cards[0].content}{' '}
                      <span className="text-xs text-slate-400">({item.cards[0].authorName})</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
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
    <main className="mx-auto max-w-7xl px-4 py-5">
      {/* Contextual Step Banner */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs">
        {snapshot.step === 'comments' && (
          <>
            <span className="text-slate-600">
              Write your thoughts in each column. Press <strong>Enter</strong> to post quickly.
            </span>
            {isFacilitator && (
              <button
                type="button"
                onClick={() => updateConfig(doc, { blurOthers: !snapshot.config.blurOthers })}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition ${
                  snapshot.config.blurOthers
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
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
              </button>
            )}
          </>
        )}

        {snapshot.step === 'group' && (
          <span className="text-slate-600">
            Drag any card onto another card (or group) to cluster similar themes, then give each group a title and optional <strong>#topic</strong>.
          </span>
        )}

        {snapshot.step === 'vote' && (
          <>
            <div className="flex items-center gap-3">
              <span className="text-slate-600">
                Vote on the cards or groups you want to discuss most.
              </span>
              <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 font-bold text-indigo-800">
                {remainingVotes} / {snapshot.config.maxVotes} votes left
              </span>
            </div>
            {isFacilitator && (
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Votes/person:</span>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={snapshot.config.maxVotes}
                  onChange={(e) =>
                    updateConfig(doc, {
                      maxVotes: Math.max(1, Math.min(20, Number(e.target.value) || 1)),
                    })
                  }
                  className="w-16 rounded-md border border-slate-300 px-2 py-1 text-center font-semibold"
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* Columns */}
      <div className={`grid gap-4 ${gridColsClass}`}>
        {snapshot.columns.map((col) => {
          const style = COL_STYLES[col.color] ?? COL_STYLES.slate;
          const colCards = snapshot.cards.filter((c) => c.columnId === col.id);
          const ungrouped = colCards.filter((c) => !c.groupId);
          const colGroups = snapshot.groups.filter((g) => g.columnId === col.id);

          return (
            <div
              key={col.id}
              className={`flex flex-col rounded-2xl border bg-slate-50/70 ${style.border}`}
            >
              <div className={`rounded-t-2xl border-b px-4 py-3 ${style.header}`}>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">{col.title}</h2>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${style.badge}`}>
                    {colCards.length}
                  </span>
                </div>
                {col.prompt && <p className="mt-0.5 text-xs opacity-80">{col.prompt}</p>}
              </div>

              <div className="flex-1 space-y-2.5 p-3">
                {/* Input in Comments step */}
                {snapshot.step === 'comments' && (
                  <div className="flex gap-1.5">
                    <input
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
                      placeholder="Add a card..."
                      className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCard(col.id)}
                      className="rounded-lg bg-indigo-600 px-3 py-2 text-white hover:bg-indigo-700"
                      title="Add card"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Groups */}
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
                      className="rounded-xl border border-indigo-200 bg-white p-3 shadow-xs"
                    >
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900">{grp.title}</div>
                          {grp.topic && (
                            <span className="text-[11px] font-medium text-indigo-600">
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
                              className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="min-w-6 text-center text-xs font-bold text-indigo-700">
                              {totalVotes}
                            </span>
                            <button
                              type="button"
                              disabled={remainingVotes === 0}
                              onClick={() => castVote(doc, currentUserId, grp.id)}
                              className="rounded bg-indigo-600 p-1 text-white hover:bg-indigo-700 disabled:opacity-30"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                      <ul className="space-y-1.5 border-l-2 border-indigo-100 pl-2.5">
                        {members.map((c) => (
                          <li key={c.id} className="text-sm text-slate-700">
                            {c.content}{' '}
                            <span className="text-[11px] text-slate-400">— {c.authorName}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}

                {/* Ungrouped Cards */}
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
                    <div
                      key={card.id}
                      className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs"
                    >
                      {editingCardId === card.id ? (
                        <div className="space-y-2">
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            rows={2}
                            className="w-full rounded-md border border-indigo-400 p-2 text-sm focus:outline-none"
                          />
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setEditingCardId(null)}
                              className="rounded px-2 py-1 text-xs text-slate-500 hover:bg-slate-100"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                updateCard(doc, card.id, editingText);
                                setEditingCardId(null);
                              }}
                              className="rounded bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <p
                            className={`whitespace-pre-wrap break-words text-sm text-slate-800 ${
                              blurred ? 'select-none blur-xs' : ''
                            }`}
                          >
                            {card.content}
                          </p>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-400">{card.authorName}</span>

                            {snapshot.step === 'comments' && (isMine || isFacilitator) && (
                              <div className="flex items-center gap-1">
                                {isMine && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingCardId(card.id);
                                      setEditingText(card.content);
                                    }}
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                    title="Edit card"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => deleteCard(doc, card.id)}
                                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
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
                                  className="rounded border border-slate-200 p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30"
                                >
                                  <Minus className="h-3 w-3" />
                                </button>
                                <span className="min-w-6 text-center text-xs font-bold text-indigo-700">
                                  {totalVotes}
                                </span>
                                <button
                                  type="button"
                                  disabled={remainingVotes === 0}
                                  onClick={() => castVote(doc, currentUserId, card.id)}
                                  className="rounded bg-indigo-600 p-1 text-white hover:bg-indigo-700 disabled:opacity-30"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </main>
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
