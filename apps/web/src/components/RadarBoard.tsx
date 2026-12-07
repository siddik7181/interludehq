import { useRef, useState } from 'react';
import type * as Y from 'yjs';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import {
  ChevronDown,
  ChevronUp,
  FileSpreadsheet,
  FileText,
  Image,
  MessageSquare,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  MAX_ACTION_LENGTH,
  MAX_SHORT_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  computeRadarSummary,
  setRadarAxes,
  setRadarNote,
  setRadarScore,
} from '../model/store';
import type { Participant, RoomSnapshot } from '../model/types';
import { Button, Input, Tip } from './ui/primitives';
import { UserAvatar } from './ui/UserAvatar';
import { cn } from '../lib/cn';

interface RadarBoardProps {
  doc: Y.Doc;
  snapshot: RoomSnapshot;
  participants: Participant[];
  currentUserId: string;
  currentUserName: string;
  currentUserAvatarSeed?: string;
}

const CX = 220;
const CY = 200;
const RADIUS = 135;

function polarPoint(index: number, total: number, value: number): [number, number] {
  const angle = (Math.PI * 2 * index) / total - Math.PI / 2;
  const r = (value / 5) * RADIUS;
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)];
}

export function RadarBoard({
  doc,
  snapshot,
  participants,
  currentUserId,
  currentUserName,
  currentUserAvatarSeed,
}: RadarBoardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [newAxisLabel, setNewAxisLabel] = useState('');
  const [newAxisDesc, setNewAxisDesc] = useState('');
  const [expandedAxisId, setExpandedAxisId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const isFacilitator =
    Boolean(snapshot.facilitatorId) && snapshot.facilitatorId === currentUserId;
  const stats = computeRadarSummary(snapshot.radarAxes, snapshot.radarScores);
  const myScores = snapshot.radarScores[currentUserId] ?? {};
  const totalAxes = Math.max(stats.length, 3);
  const respondentCount = Object.keys(snapshot.radarScores).length;

  const avatarSeedByUserId = new Map<string, string>();
  for (const p of participants) {
    if (p.avatarSeed) avatarSeedByUserId.set(p.id, p.avatarSeed);
  }
  if (currentUserAvatarSeed) {
    avatarSeedByUserId.set(currentUserId, currentUserAvatarSeed);
  }

  const toggleExpandAxis = (axisId: string) => {
    setExpandedAxisId((prev) => {
      const next = prev === axisId ? null : axisId;
      if (next) {
        const existing = (snapshot.radarNotes[axisId] ?? []).find(
          (n) => n.authorId === currentUserId,
        );
        setNoteDrafts((drafts) => ({
          ...drafts,
          [axisId]: drafts[axisId] !== undefined ? drafts[axisId] : (existing?.text ?? ''),
        }));
      }
      return next;
    });
  };

  const handleSaveNote = (axisId: string) => {
    const text = (noteDrafts[axisId] ?? '').trim();
    setRadarNote(doc, {
      axisId,
      authorId: currentUserId,
      authorName: currentUserName,
      authorAvatarSeed: currentUserAvatarSeed || currentUserName,
      text,
    });
    toast.success(text ? 'Axis note saved' : 'Axis note cleared');
  };

  const avgPoints = stats
    .map((s, i) => polarPoint(i, totalAxes, s.average).join(','))
    .join(' ');
  const maxPoints = stats
    .map((s, i) => polarPoint(i, totalAxes, s.max).join(','))
    .join(' ');

  const slug =
    snapshot.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'radar';

  const handleExportSvg = async () => {
    if (!svgRef.current) return;
    const serialized = new XMLSerializer().serializeToString(svgRef.current);
    const { downloadTextFile } = await import('../model/export');
    downloadTextFile(`${slug}.svg`, serialized, 'image/svg+xml');
    toast.success('Exported radar as SVG');
  };

  const handleAddAxis = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAxisLabel.trim()) return;
    setRadarAxes(doc, [
      ...snapshot.radarAxes.map((a) => ({ label: a.label, description: a.description })),
      { label: newAxisLabel.trim(), description: newAxisDesc.trim() },
    ]);
    setNewAxisLabel('');
    setNewAxisDesc('');
  };

  const handleRemoveAxis = (axisId: string) => {
    if (snapshot.radarAxes.length <= 3) return;
    setRadarAxes(
      doc,
      snapshot.radarAxes
        .filter((a) => a.id !== axisId)
        .map((a) => ({ label: a.label, description: a.description })),
    );
  };

  return (
    <motion.main
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
      className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6"
    >
      {/* Borderless Inline Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[var(--fg-secondary)]">
          Rate each dimension from{' '}
          <strong className="font-semibold text-[var(--fg-primary)]">1</strong> (needs attention) to{' '}
          <strong className="font-semibold text-[var(--fg-primary)]">5</strong> (thriving). Synced
          across{' '}
          <span className="font-medium tabular-nums text-[var(--fg-primary)]">
            {respondentCount}
          </span>{' '}
          {respondentCount === 1 ? 'person' : 'people'}.
        </p>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={async () => {
              const { downloadTextFile, exportRadarMarkdown } = await import('../model/export');
              downloadTextFile(`${slug}.md`, exportRadarMarkdown(snapshot), 'text/markdown');
              toast.success('Exported Markdown report');
            }}
          >
            <FileText className="h-3.5 w-3.5 text-[var(--fg-secondary)]" />
            Markdown
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={async () => {
              const { downloadTextFile, exportRadarCsv } = await import('../model/export');
              downloadTextFile(`${slug}.csv`, exportRadarCsv(snapshot), 'text/csv');
              toast.success('Exported CSV');
            }}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--fg-secondary)]" />
            CSV
          </Button>
          <Button type="button" variant="secondary" size="xs" onClick={handleExportSvg}>
            <Image className="h-3.5 w-3.5 text-[var(--fg-secondary)]" />
            SVG
          </Button>
          <Button type="button" variant="primary" size="xs" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        {/* Inline SVG Spider Chart */}
        <section className="flex flex-col items-center justify-center rounded-2xl bg-[var(--bg-subtle)] p-6">
          <svg
            ref={svgRef}
            viewBox="0 0 440 400"
            className="h-auto w-full max-w-md"
            xmlns="http://www.w3.org/2000/svg"
          >
            {[1, 2, 3, 4, 5].map((level) => {
              const pts = stats
                .map((_, i) => polarPoint(i, totalAxes, level).join(','))
                .join(' ');
              return (
                <polygon
                  key={level}
                  points={pts}
                  fill="none"
                  stroke={level === 5 ? 'var(--border-strong)' : 'var(--border-hairline)'}
                  strokeWidth={level === 5 ? 1.25 : 1}
                />
              );
            })}

            {stats.map((s, i) => {
              const [x2, y2] = polarPoint(i, totalAxes, 5);
              const [lx, ly] = polarPoint(i, totalAxes, 5.95);
              const anchor =
                Math.abs(lx - CX) < 12 ? 'middle' : lx > CX ? 'start' : 'end';
              const axisNotesCount = snapshot.radarNotes[s.axis.id]?.length ?? 0;
              const isSelected = expandedAxisId === s.axis.id;
              return (
                <g
                  key={s.axis.id}
                  onClick={() => toggleExpandAxis(s.axis.id)}
                  className="cursor-pointer"
                >
                  <line
                    x1={CX}
                    y1={CY}
                    x2={x2}
                    y2={y2}
                    stroke={isSelected ? 'var(--fg-primary)' : 'var(--border-hairline)'}
                    strokeWidth={isSelected ? 1.5 : 1}
                  />
                  <text
                    x={lx}
                    y={ly}
                    textAnchor={anchor}
                    dominantBaseline="middle"
                    fontSize="11.5"
                    fontWeight={isSelected ? '700' : '500'}
                    fill={isSelected ? 'var(--fg-primary)' : 'var(--fg-secondary)'}
                    fontFamily="Inter, -apple-system, sans-serif"
                  >
                    {s.axis.label}
                    {axisNotesCount > 0 ? ` (${axisNotesCount})` : ''}
                  </text>
                </g>
              );
            })}

            {respondentCount > 1 && (
              <polygon
                points={maxPoints}
                fill="var(--fg-primary)"
                fillOpacity={0.05}
                stroke="var(--fg-muted)"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
            )}

            {respondentCount > 0 && (
              <polygon
                points={avgPoints}
                fill="var(--fg-primary)"
                fillOpacity={0.14}
                stroke="var(--fg-primary)"
                strokeWidth={2}
                strokeLinejoin="round"
              />
            )}

            {stats.map((s, i) => {
              if (!s.count) return null;
              const [px, py] = polarPoint(i, totalAxes, s.average);
              return (
                <circle
                  key={s.axis.id}
                  cx={px}
                  cy={py}
                  r={4.25}
                  fill="var(--fg-primary)"
                  stroke="var(--bg-subtle)"
                  strokeWidth={1.75}
                />
              );
            })}
          </svg>

          <div className="mt-3 flex items-center gap-5 text-[11px] font-medium text-[var(--fg-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[var(--fg-primary)]" />
              Team average
            </span>
            {respondentCount > 1 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full border border-dashed border-[var(--fg-muted)] bg-[var(--bg-muted)]" />
                Highest score
              </span>
            )}
          </div>
        </section>

        {/* Rating Controls */}
        <section className="space-y-3 rounded-2xl bg-[var(--bg-subtle)] p-5">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
              Your Ratings
            </h2>
            <span className="text-[11px] text-[var(--fg-muted)]">Updates live</span>
          </div>

          <div className="space-y-2">
            {stats.map((s) => {
              const mine = myScores[s.axis.id] ?? 0;
              const axisNotes = snapshot.radarNotes[s.axis.id] ?? [];
              const myNote = axisNotes.find((n) => n.authorId === currentUserId);
              const isExpanded = expandedAxisId === s.axis.id;
              const draft = noteDrafts[s.axis.id] ?? myNote?.text ?? '';
              return (
                <div
                  key={s.axis.id}
                  className={cn(
                    'shadow-card rounded-xl bg-[var(--bg-elevated)] p-3.5 transition-all',
                    isExpanded && 'ring-1 ring-[var(--border-strong)]',
                  )}
                >
                  <div className="mb-2.5 flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--fg-primary)]">
                        {s.axis.label}
                      </div>
                      {s.axis.description && (
                        <div className="mt-0.5 text-xs text-[var(--fg-secondary)]">
                          {s.axis.description}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-right">
                      <div>
                        <div className="text-[13px] font-semibold tabular-nums text-[var(--fg-primary)]">
                          {s.count ? `${s.average} / 5` : '—'}
                        </div>
                        {s.count > 1 && (
                          <div className="text-[10px] tabular-nums text-[var(--fg-muted)]">
                            {s.min}–{s.max} spread
                          </div>
                        )}
                      </div>
                      {isFacilitator && snapshot.radarAxes.length > 3 && (
                        <Tip label="Remove dimension">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => handleRemoveAxis(s.axis.id)}
                            className="no-print h-7 w-7 p-0 text-[var(--fg-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-fg)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </Tip>
                      )}
                    </div>
                  </div>

                  <div className="no-print grid grid-cols-5 gap-1.5">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setRadarScore(doc, currentUserId, s.axis.id, val)}
                        className={cn(
                          'h-8 rounded-lg text-xs font-semibold tabular-nums transition-all duration-150 active:scale-[0.97]',
                          mine === val
                            ? 'bg-[var(--accent-solid)] text-[var(--accent-solid-fg)] shadow-pill'
                            : 'bg-[var(--bg-subtle)] text-[var(--fg-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--fg-primary)]',
                        )}
                      >
                        {val}
                      </button>
                    ))}
                  </div>

                  {/* Per-axis notes toggle */}
                  <div className="no-print mt-2.5 flex items-center justify-between border-t border-[var(--border-hairline)] pt-2">
                    <button
                      type="button"
                      onClick={() => toggleExpandAxis(s.axis.id)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--fg-secondary)] transition hover:text-[var(--fg-primary)]"
                    >
                      <MessageSquare className="h-3 w-3" />
                      {axisNotes.length > 0
                        ? `${axisNotes.length} ${axisNotes.length === 1 ? 'note' : 'notes'}`
                        : 'Add note'}
                      {isExpanded ? (
                        <ChevronUp className="h-3 w-3" />
                      ) : (
                        <ChevronDown className="h-3 w-3" />
                      )}
                    </button>
                    {myNote && !isExpanded && (
                      <span className="max-w-[60%] truncate text-[11px] text-[var(--fg-muted)]">
                        You: {myNote.text}
                      </span>
                    )}
                  </div>

                  {/* Expanded per-axis notes list & composer */}
                  {isExpanded && (
                    <div className="mt-2.5 space-y-2.5 rounded-xl bg-[var(--bg-subtle)] p-3">
                      {axisNotes.length > 0 ? (
                        <ul className="space-y-2">
                          {axisNotes.map((note) => {
                            const authorScore = snapshot.radarScores[note.authorId]?.[s.axis.id];
                            return (
                              <li
                                key={note.authorId}
                                className="rounded-lg bg-[var(--bg-elevated)] p-2.5 text-xs shadow-card"
                              >
                                <div className="mb-1 flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 font-medium text-[var(--fg-primary)]">
                                    <UserAvatar
                                      name={note.authorName}
                                      seed={
                                        avatarSeedByUserId.get(note.authorId) ??
                                        note.authorAvatarSeed
                                      }
                                      size={18}
                                    />
                                    {note.authorName}
                                  </span>
                                  {authorScore !== undefined && (
                                    <span className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[var(--fg-secondary)]">
                                      {authorScore}/5
                                    </span>
                                  )}
                                </div>
                                <p className="whitespace-pre-wrap break-words leading-relaxed text-[var(--fg-secondary)]">
                                  {note.text}
                                </p>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="text-[11px] text-[var(--fg-muted)]">
                          No notes yet — share brief context on why you gave your score.
                        </p>
                      )}

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSaveNote(s.axis.id);
                        }}
                        className="no-print flex items-center gap-1.5"
                      >
                        <Input
                          type="text"
                          value={draft}
                          maxLength={MAX_ACTION_LENGTH}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [s.axis.id]: e.target.value }))
                          }
                          placeholder={`Why did you rate ${s.axis.label}${mine ? ` ${mine}/5` : ''}?`}
                          className="h-8 min-w-0 flex-1 text-xs"
                        />
                        <Button type="submit" variant="primary" size="xs">
                          Save
                        </Button>
                        {myNote && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => {
                              setNoteDrafts((prev) => ({ ...prev, [s.axis.id]: '' }));
                              setRadarNote(doc, {
                                axisId: s.axis.id,
                                authorId: currentUserId,
                                authorName: currentUserName,
                                text: '',
                              });
                              toast('Axis note cleared');
                            }}
                          >
                            Clear
                          </Button>
                        )}
                      </form>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {isFacilitator && (
            <form
              onSubmit={handleAddAxis}
              className="no-print mt-3 flex flex-wrap gap-2 border-t border-[var(--border-hairline)] pt-3"
            >
              <Input
                type="text"
                value={newAxisLabel}
                maxLength={MAX_TITLE_LENGTH}
                onChange={(e) => setNewAxisLabel(e.target.value)}
                placeholder="New dimension…"
                className="h-8 w-40 text-xs"
              />
              <Input
                type="text"
                value={newAxisDesc}
                maxLength={MAX_SHORT_TEXT_LENGTH}
                onChange={(e) => setNewAxisDesc(e.target.value)}
                placeholder="Description (optional)"
                className="h-8 min-w-0 flex-1 text-xs"
              />
              <Button type="submit" variant="primary" size="sm">
                <Plus className="h-3.5 w-3.5" />
                Add
              </Button>
            </form>
          )}
        </section>
      </div>
    </motion.main>
  );
}
