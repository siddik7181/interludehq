import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Columns3, Lock, Plus, Radar, Trash2 } from 'lucide-react';
import { RADAR_TEMPLATES, RETRO_TEMPLATES } from '../model/templates';
import type { ColumnColor, ColumnDef, RadarAxis, SessionMode } from '../model/types';
import { Button, Input, SelectMenu, type SelectOption } from './ui/primitives';
import { cn } from '../lib/cn';

export interface CreateRoomPayload {
  mode: SessionMode;
  title: string;
  columns?: Omit<ColumnDef, 'id'>[];
  maxVotes?: number;
  axes?: Omit<RadarAxis, 'id'>[];
}

interface LandingProps {
  onCreateRoom: (payload: CreateRoomPayload) => void;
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

export function Landing({ onCreateRoom }: LandingProps) {
  const [mode, setMode] = useState<SessionMode>('retro');
  const [title, setTitle] = useState('Sprint Retrospective');
  const [selectedRetroId, setSelectedRetroId] = useState(RETRO_TEMPLATES[0].id);
  const [columns, setColumns] = useState<Omit<ColumnDef, 'id'>[]>(RETRO_TEMPLATES[0].columns);
  const [maxVotes, setMaxVotes] = useState(5);

  const [selectedRadarId, setSelectedRadarId] = useState(RADAR_TEMPLATES[0].id);
  const [axes, setAxes] = useState<Omit<RadarAxis, 'id'>[]>(RADAR_TEMPLATES[0].axes);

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
    <div className="min-h-screen bg-[#FBFBFA] px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-3xl">
        {/* Minimal Editorial Hero */}
        <motion.header
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="mb-10 text-center"
        >
          <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-[#E9E7E2] bg-white px-3 py-1 text-[11px] font-medium text-[#6B6964] shadow-[0_1px_2px_rgba(28,27,24,0.03)]">
            <Lock className="h-3 w-3 text-[#1C1B18]" />
            Open Source · Human-Driven · E2E Encrypted
          </div>
          <h1 className="text-4xl font-semibold tracking-[-0.035em] text-[#1C1B18] sm:text-5xl">
            OpenRetro
          </h1>
          <p className="mx-auto mt-3 max-w-md text-[15px] leading-relaxed text-[#6B6964]">
            Calm, live retrospectives and team health radars. Zero accounts, zero AI, zero paywalls.
          </p>
        </motion.header>

        {/* Apple-style Segmented Mode Switcher */}
        <div className="mb-7 flex justify-center">
          <div className="inline-flex rounded-xl border border-[#E9E7E2] bg-[#F3F2EE] p-1">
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
                    active ? 'text-[#1C1B18]' : 'text-[#6B6964] hover:text-[#1C1B18]',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="landing-mode-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="shadow-pill absolute inset-0 rounded-lg bg-white"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Workspace Setup Card */}
        <motion.form
          layout
          onSubmit={handleSubmit}
          className="shadow-card rounded-2xl border border-[#E9E7E2] bg-white p-6 sm:p-7"
        >
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <div className={mode === 'retro' ? 'sm:col-span-2' : 'sm:col-span-3'}>
              <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
                Session title
              </label>
              <Input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g. Sprint 42 Retro"
              />
            </div>

            {mode === 'retro' && (
              <div>
                <label className="mb-1.5 block text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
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
              <div className="mb-6">
                <label className="mb-2 block text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
                  Template
                </label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {RETRO_TEMPLATES.map((tpl) => {
                    const selected = selectedRetroId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectRetroTemplate(tpl.id)}
                        className={cn(
                          'group rounded-xl border p-3.5 text-left transition-all duration-150',
                          selected
                            ? 'border-[#1C1B18] bg-[#FBFBFA] shadow-[0_0_0_1px_#1C1B18]'
                            : 'border-[#EAE8E3] bg-white hover:border-[#D4D1C9] hover:bg-[#FBFBFA]',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-semibold tracking-[-0.01em] text-[#1C1B18]">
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
                        <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#6B6964]">
                          {tpl.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mb-6">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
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
                <div className="space-y-2">
                  {columns.map((col, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-[#EFECE6] bg-[#FBFBFA] p-2 sm:flex-nowrap"
                    >
                      <span
                        className={cn('ml-1 h-2.5 w-2.5 shrink-0 rounded-full', SWATCH_DOT[col.color])}
                      />
                      <Input
                        type="text"
                        value={col.title}
                        onChange={(e) => {
                          const next = [...columns];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setColumns(next);
                        }}
                        placeholder="Column title"
                        className="h-8 sm:w-40"
                      />
                      <Input
                        type="text"
                        value={col.prompt}
                        onChange={(e) => {
                          const next = [...columns];
                          next[idx] = { ...next[idx], prompt: e.target.value };
                          setColumns(next);
                        }}
                        placeholder="Prompt question (optional)"
                        className="h-8 flex-1"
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
                          variant="danger"
                          size="xs"
                          onClick={() => setColumns(columns.filter((_, i) => i !== idx))}
                          title="Remove column"
                          className="h-8 w-8 p-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="mb-6">
                <label className="mb-2 block text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
                  Radar Preset
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {RADAR_TEMPLATES.map((tpl) => {
                    const selected = selectedRadarId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => handleSelectRadarTemplate(tpl.id)}
                        className={cn(
                          'rounded-xl border p-3.5 text-left transition-all duration-150',
                          selected
                            ? 'border-[#1C1B18] bg-[#FBFBFA] shadow-[0_0_0_1px_#1C1B18]'
                            : 'border-[#EAE8E3] bg-white hover:border-[#D4D1C9] hover:bg-[#FBFBFA]',
                        )}
                      >
                        <div className="text-[13px] font-semibold tracking-[-0.01em] text-[#1C1B18]">
                          {tpl.name}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#6B6964]">
                          {tpl.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mb-6">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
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
                <div className="space-y-2">
                  {axes.map((ax, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-2 rounded-xl border border-[#EFECE6] bg-[#FBFBFA] p-2 sm:flex-nowrap"
                    >
                      <Input
                        type="text"
                        value={ax.label}
                        onChange={(e) => {
                          const next = [...axes];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setAxes(next);
                        }}
                        placeholder="Dimension name"
                        className="h-8 sm:w-44"
                      />
                      <Input
                        type="text"
                        value={ax.description}
                        onChange={(e) => {
                          const next = [...axes];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setAxes(next);
                        }}
                        placeholder="Short description"
                        className="h-8 flex-1"
                      />
                      {axes.length > 3 && (
                        <Button
                          type="button"
                          variant="danger"
                          size="xs"
                          onClick={() => setAxes(axes.filter((_, i) => i !== idx))}
                          title="Remove dimension"
                          className="h-8 w-8 p-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFECE6] pt-5">
            <p className="text-xs text-[#9A9891]">
              End-to-end encrypted in your browser. The key never leaves your URL fragment.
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
