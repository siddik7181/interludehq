import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Clock, Columns3, Lock, Plus, Radar, Trash2, X } from 'lucide-react';
import { RADAR_TEMPLATES, RETRO_TEMPLATES } from '../model/templates';
import {
  MAX_SHORT_TEXT_LENGTH,
  MAX_TITLE_LENGTH,
  type ColumnColor,
  type ColumnDef,
  type RadarAxis,
  type SessionMode,
} from '../model/types';
import { formatRelativeTime, type RecentRoom } from '../lib/recentRooms';
import { Button, Input, SelectMenu, ThemeToggle, type SelectOption } from './ui/primitives';
import { UserAvatar } from './ui/UserAvatar';
import { cn } from '../lib/cn';

export interface CreateRoomPayload {
  mode: SessionMode;
  title: string;
  columns?: Omit<ColumnDef, 'id'>[];
  maxVotes?: number;
  axes?: Omit<RadarAxis, 'id'>[];
}

interface LandingProps {
  userName: string;
  userAvatarSeed?: string;
  recentRooms: RecentRoom[];
  onEditName: () => void;
  onCreateRoom: (payload: CreateRoomPayload) => void;
  onOpenRecentRoom: (room: RecentRoom) => void;
  onRemoveRecentRoom: (roomId: string) => void;
  onClearRecentRooms: () => void;
}

const SWATCH_DOT: Record<ColumnColor, string> = {
  emerald: 'bg-[#2E8B57]',
  rose: 'bg-[#C94A3F]',
  sky: 'bg-[#2D76B5]',
  amber: 'bg-[#C4821D]',
  violet: 'bg-[#7A52B3]',
  slate: 'bg-[#78756E]',
};

const COLOR_OPTIONS: SelectOption<ColumnColor>[] = [
  { value: 'emerald', label: 'Sage', dotClass: SWATCH_DOT.emerald },
  { value: 'rose', label: 'Coral', dotClass: SWATCH_DOT.rose },
  { value: 'sky', label: 'Mist', dotClass: SWATCH_DOT.sky },
  { value: 'amber', label: 'Sand', dotClass: SWATCH_DOT.amber },
  { value: 'violet', label: 'Plum', dotClass: SWATCH_DOT.violet },
  { value: 'slate', label: 'Stone', dotClass: SWATCH_DOT.slate },
];

export function Landing({
  userName,
  userAvatarSeed,
  recentRooms,
  onEditName,
  onCreateRoom,
  onOpenRecentRoom,
  onRemoveRecentRoom,
  onClearRecentRooms,
}: LandingProps) {
  const [mode, setMode] = useState<SessionMode>('retro');
  const [title, setTitle] = useState('Sprint Retrospective');
  const [selectedRetroId, setSelectedRetroId] = useState(RETRO_TEMPLATES[0].id);
  const [columns, setColumns] = useState<Omit<ColumnDef, 'id'>[]>(RETRO_TEMPLATES[0].columns);
  const [maxVotes, setMaxVotes] = useState(5);
  const [showAllRecent, setShowAllRecent] = useState(false);

  const [selectedRadarId, setSelectedRadarId] = useState(RADAR_TEMPLATES[0].id);
  const [axes, setAxes] = useState<Omit<RadarAxis, 'id'>[]>(RADAR_TEMPLATES[0].axes);

  const visibleRecentRooms = showAllRecent ? recentRooms : recentRooms.slice(0, 3);
  const hiddenRecentCount = Math.max(0, recentRooms.length - visibleRecentRooms.length);

  const handleSelectRetroTemplate = (id: string) => {
    setSelectedRetroId(id);
    const tpl = RETRO_TEMPLATES.find((t) => t.id === id);
    if (tpl) setColumns(tpl.columns.map((c) => ({ ...c })));
  };

  const handleSelectRadarTemplate = (id: string) => {
    setSelectedRadarId(id);
    const tpl = RADAR_TEMPLATES.find((t) => t.id === id);
    if (tpl) setAxes(tpl.axes.map((a) => ({ ...a })));
  };

  const handleModeSwitch = (next: SessionMode) => {
    setMode(next);
    setTitle(next === 'retro' ? 'Sprint Retrospective' : 'Team Health Radar');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'retro') {
      const validCols = columns.filter((c) => c.title.trim().length > 0);
      if (validCols.length === 0) return;
      onCreateRoom({ mode: 'retro', title, columns: validCols, maxVotes });
    } else {
      const validAxes = axes.filter((a) => a.label.trim().length > 0);
      if (validAxes.length < 3) return;
      onCreateRoom({ mode: 'radar', title, axes: validAxes });
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--fg-primary)] transition-colors duration-200">
      {/* Minimal Top Bar */}
      <nav className="mx-auto flex max-w-4xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--fg-secondary)]">
          <Lock className="h-3.5 w-3.5 text-[var(--fg-primary)]" />
          <span>End-to-End Encrypted</span>
        </div>
        <div className="flex items-center gap-2">
          {userName && (
            <button
              type="button"
              onClick={onEditName}
              title="Edit name & avatar"
              className="inline-flex h-8 items-center gap-2 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] py-1 pl-1 pr-3 text-xs font-medium text-[var(--fg-primary)] shadow-card transition hover:bg-[var(--bg-hover)]"
            >
              <UserAvatar name={userName} seed={userAvatarSeed} size={22} />
              <span className="max-w-[10rem] truncate">{userName}</span>
            </button>
          )}
          <ThemeToggle />
        </div>
      </nav>

      <div className="mx-auto max-w-3xl px-6 pb-20 pt-6 sm:pt-10">
        {/* Minimal Editorial Hero */}
        <motion.header
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="mb-10 text-center"
        >
          <h1 className="text-4xl font-semibold tracking-[-0.035em] text-[var(--fg-primary)] sm:text-5xl">
            Interlude
          </h1>
          <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-[var(--fg-secondary)]">
            Calm, live retrospectives and team health radars. Zero accounts, zero AI, zero paywalls.
          </p>
        </motion.header>

        {/* Device-Only Recent Rooms (hidden when empty) */}
        <AnimatePresence initial={false}>
          {recentRooms.length > 0 && (
            <motion.section
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              aria-label="Recent rooms on this device"
              className="mb-9"
            >
              <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                  <Clock className="h-3 w-3" />
                  <span>Recent on this device</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={onClearRecentRooms}
                  className="h-6 px-2 text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg-primary)]"
                >
                  Clear all
                </Button>
              </div>
              <div className="divide-y divide-[var(--border-hairline)] overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/55">
                {visibleRecentRooms.map((room) => {
                  const ModeIcon = room.mode === 'radar' ? Radar : Columns3;
                  return (
                    <div
                      key={room.roomId}
                      className="group flex items-center gap-2 px-3 py-2 transition-colors hover:bg-[var(--bg-hover)]/70"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenRecentRoom(room)}
                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus:outline-none"
                      >
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--fg-secondary)] shadow-card">
                          <ModeIcon className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-[var(--fg-primary)]">
                            {room.title}
                          </span>
                          <span className="block text-[11px] text-[var(--fg-muted)]">
                            {room.mode === 'radar' ? 'Team Radar' : 'Retrospective'} ·{' '}
                            {formatRelativeTime(room.lastVisitedAt)}
                          </span>
                        </span>
                        <span className="hidden items-center gap-1 text-[11.5px] font-medium text-[var(--fg-muted)] transition-colors group-hover:text-[var(--fg-primary)] sm:inline-flex">
                          Rejoin
                          <ArrowRight className="h-3 w-3" />
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveRecentRoom(room.roomId)}
                        title={`Remove "${room.title}" from this device`}
                        aria-label={`Remove ${room.title}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--fg-muted)] opacity-60 transition hover:bg-[var(--danger-bg)] hover:text-[var(--danger-fg)] hover:opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
              {recentRooms.length > 3 && (
                <div className="mt-1.5 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowAllRecent((prev) => !prev)}
                    className="rounded-md px-2 py-0.5 text-[11px] font-medium text-[var(--fg-muted)] transition hover:text-[var(--fg-primary)]"
                  >
                    {showAllRecent ? 'Show fewer' : `Show ${hiddenRecentCount} more`}
                  </button>
                </div>
              )}
            </motion.section>
          )}
        </AnimatePresence>

        {/* Segmented Mode Switcher */}
        <div className="mb-10 flex justify-center">
          <div className="inline-flex rounded-xl bg-[var(--bg-subtle)] p-1 ring-1 ring-[var(--border-hairline)]">
            {(
              [
                { id: 'retro', label: 'Retrospective', icon: Columns3 },
                { id: 'radar', label: 'Team Radar', icon: Radar },
              ] as const
            ).map(({ id, label, icon: Icon }) => {
              const active = mode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleModeSwitch(id)}
                  className={cn(
                    'relative inline-flex items-center gap-2 rounded-lg px-4 py-1.5 text-[13px] font-medium transition-colors',
                    active
                      ? 'text-[var(--fg-primary)]'
                      : 'text-[var(--fg-secondary)] hover:text-[var(--fg-primary)]',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="landing-mode-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="shadow-pill absolute inset-0 rounded-lg bg-[var(--bg-elevated)]"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace Setup */}
        <motion.form layout onSubmit={handleSubmit} className="space-y-8">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className={mode === 'retro' ? 'sm:col-span-2' : 'sm:col-span-3'}>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                Session title
              </label>
              <Input
                type="text"
                value={title}
                maxLength={MAX_TITLE_LENGTH}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g. Sprint 42 Retro"
              />
            </div>

            {mode === 'retro' && (
              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                  Votes per person
                </label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={maxVotes}
                  onChange={(e) =>
                    setMaxVotes(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                  }
                  className="tabular-nums"
                />
              </div>
            )}
          </div>

          {mode === 'retro' ? (
            <>
              <section>
                <label className="mb-2.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                  Template
                </label>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {RETRO_TEMPLATES.map((tpl) => {
                    const selected = selectedRetroId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectRetroTemplate(tpl.id)}
                        className={cn(
                          'group rounded-2xl p-4 text-left transition-all duration-150',
                          selected
                            ? 'bg-[var(--bg-elevated)] shadow-card ring-1 ring-[var(--fg-primary)]/45'
                            : 'bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--fg-primary)]">
                            {tpl.name}
                          </span>
                          <span className="flex gap-1">
                            {tpl.columns.slice(0, 4).map((c, i) => (
                              <span
                                key={i}
                                className={cn('h-1.5 w-1.5 rounded-full', SWATCH_DOT[c.color])}
                              />
                            ))}
                          </span>
                        </div>
                        <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-relaxed text-[var(--fg-secondary)]">
                          {tpl.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="border-t border-[var(--border-hairline)] pt-6">
                <div className="mb-3 flex items-center justify-between">
                  <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                    Columns ({columns.length})
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() =>
                      setColumns([
                        ...columns,
                        {
                          title: `Column ${columns.length + 1}`,
                          prompt: '',
                          color: COLOR_OPTIONS[columns.length % COLOR_OPTIONS.length].value,
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add column
                  </Button>
                </div>
                <div className="divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50">
                  {columns.map((col, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:flex-nowrap"
                    >
                      <span
                        className={cn('h-2.5 w-2.5 shrink-0 rounded-full', SWATCH_DOT[col.color])}
                      />
                      <Input
                        type="text"
                        value={col.title}
                        maxLength={MAX_TITLE_LENGTH}
                        onChange={(e) => {
                          const next = [...columns];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setColumns(next);
                        }}
                        placeholder="Column title"
                        className="h-8 border-transparent bg-transparent px-2 font-medium hover:bg-[var(--bg-elevated)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-elevated)] sm:w-40"
                      />
                      <Input
                        type="text"
                        value={col.prompt}
                        maxLength={MAX_SHORT_TEXT_LENGTH}
                        onChange={(e) => {
                          const next = [...columns];
                          next[idx] = { ...next[idx], prompt: e.target.value };
                          setColumns(next);
                        }}
                        placeholder="Prompt question (optional)"
                        className="h-8 flex-1 border-transparent bg-transparent px-2 text-[var(--fg-secondary)] hover:bg-[var(--bg-elevated)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-elevated)] focus:text-[var(--fg-primary)]"
                      />
                      <SelectMenu
                        ariaLabel="Column color"
                        value={col.color}
                        options={COLOR_OPTIONS}
                        onValueChange={(nextColor) => {
                          const next = [...columns];
                          next[idx] = { ...next[idx], color: nextColor };
                          setColumns(next);
                        }}
                      />
                      {columns.length > 1 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setColumns(columns.filter((_, i) => i !== idx))}
                          title="Remove column"
                          className="h-8 w-8 p-0 text-[var(--fg-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-fg)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </>
          ) : (
            <>
              <section>
                <label className="mb-2.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                  Radar Preset
                </label>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {RADAR_TEMPLATES.map((tpl) => {
                    const selected = selectedRadarId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectRadarTemplate(tpl.id)}
                        className={cn(
                          'rounded-2xl p-4 text-left transition-all duration-150',
                          selected
                            ? 'bg-[var(--bg-elevated)] shadow-card ring-1 ring-[var(--fg-primary)]/45'
                            : 'bg-[var(--bg-subtle)] hover:bg-[var(--bg-hover)]',
                        )}
                      >
                        <div className="text-[13px] font-semibold tracking-[-0.01em] text-[var(--fg-primary)]">
                          {tpl.name}
                        </div>
                        <p className="mt-1.5 text-[11.5px] leading-relaxed text-[var(--fg-secondary)]">
                          {tpl.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </section>

              <section className="border-t border-[var(--border-hairline)] pt-6">
                <div className="mb-3 flex items-center justify-between">
                  <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--fg-muted)]">
                    Dimensions ({axes.length}, min 3)
                  </label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() =>
                      setAxes([...axes, { label: `Dimension ${axes.length + 1}`, description: '' }])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add dimension
                  </Button>
                </div>
                <div className="divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50">
                  {axes.map((ax, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-2 px-3 py-2.5 sm:flex-nowrap"
                    >
                      <Input
                        type="text"
                        value={ax.label}
                        maxLength={MAX_TITLE_LENGTH}
                        onChange={(e) => {
                          const next = [...axes];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setAxes(next);
                        }}
                        placeholder="Dimension name"
                        className="h-8 border-transparent bg-transparent px-2 font-medium hover:bg-[var(--bg-elevated)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-elevated)] sm:w-44"
                      />
                      <Input
                        type="text"
                        value={ax.description}
                        maxLength={MAX_SHORT_TEXT_LENGTH}
                        onChange={(e) => {
                          const next = [...axes];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setAxes(next);
                        }}
                        placeholder="Short description"
                        className="h-8 flex-1 border-transparent bg-transparent px-2 text-[var(--fg-secondary)] hover:bg-[var(--bg-elevated)] focus:border-[var(--border-strong)] focus:bg-[var(--bg-elevated)] focus:text-[var(--fg-primary)]"
                      />
                      {axes.length > 3 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => setAxes(axes.filter((_, i) => i !== idx))}
                          title="Remove dimension"
                          className="h-8 w-8 p-0 text-[var(--fg-muted)] hover:bg-[var(--danger-bg)] hover:text-[var(--danger-fg)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-6">
            <p className="text-xs text-[var(--fg-muted)]">
              Encrypted in your browser. The key never leaves your URL fragment.
            </p>
            <Button type="submit" variant="primary" size="md">
              Start Live Session
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </motion.form>
      </div>
    </div>
  );
}
