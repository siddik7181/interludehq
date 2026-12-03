import { useState } from 'react';
import { Columns3, Plus, Radar, ShieldCheck, Trash2, Users } from 'lucide-react';
import { RADAR_TEMPLATES, RETRO_TEMPLATES } from '../model/templates';
import type { ColumnColor, ColumnDef, RadarAxis, SessionMode } from '../model/types';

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

const COLORS: ColumnColor[] = ['emerald', 'rose', 'sky', 'amber', 'violet', 'slate'];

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
    <div className="min-h-screen bg-slate-50 px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <header className="mb-8 text-center">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            100% Free · Open Source · Human-Driven · E2E Encrypted
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            OpenRetro
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Live agile retrospectives and team health radars. No accounts, no AI, no database, no paywalls.
          </p>
        </header>

        <div className="mb-6 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => handleModeSwitch('retro')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              mode === 'retro'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
            }`}
          >
            <Columns3 className="h-4 w-4" />
            Live Retrospective
          </button>
          <button
            type="button"
            onClick={() => handleModeSwitch('radar')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition ${
              mode === 'radar'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100'
            }`}
          >
            <Radar className="h-4 w-4" />
            Team Health Radar
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200"
        >
          <div className="mb-6 grid gap-4 sm:grid-cols-3">
            <div className={mode === 'retro' ? 'sm:col-span-2' : 'sm:col-span-3'}>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                Session Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                placeholder="e.g. Sprint 42 Retro"
              />
            </div>

            {mode === 'retro' && (
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Votes per person
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxVotes}
                  onChange={(e) => setMaxVotes(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
              </div>
            )}
          </div>

          {mode === 'retro' ? (
            <>
              <div className="mb-4">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Pick a Template
                </label>
                <div className="grid gap-2 sm:grid-cols-3">
                  {RETRO_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectRetroTemplate(tpl.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        selectedRetroId === tpl.id
                          ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900">{tpl.name}</div>
                      <div className="mt-0.5 text-xs text-slate-500">{tpl.description}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-6">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Customize Columns ({columns.length})
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setColumns([
                        ...columns,
                        {
                          title: `Column ${columns.length + 1}`,
                          prompt: '',
                          color: COLORS[columns.length % COLORS.length],
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add column
                  </button>
                </div>
                <div className="space-y-2">
                  {columns.map((col, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                      <input
                        type="text"
                        value={col.title}
                        onChange={(e) => {
                          const next = [...columns];
                          next[idx] = { ...next[idx], title: e.target.value };
                          setColumns(next);
                        }}
                        placeholder="Column title"
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:w-44"
                      />
                      <input
                        type="text"
                        value={col.prompt}
                        onChange={(e) => {
                          const next = [...columns];
                          next[idx] = { ...next[idx], prompt: e.target.value };
                          setColumns(next);
                        }}
                        placeholder="Prompt question (optional)"
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                      <select
                        value={col.color}
                        onChange={(e) => {
                          const next = [...columns];
                          next[idx] = { ...next[idx], color: e.target.value as ColumnColor };
                          setColumns(next);
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1.5 text-xs capitalize"
                      >
                        {COLORS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                      {columns.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setColumns(columns.filter((_, i) => i !== idx))}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove column"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="mb-4">
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Pick a Radar Preset
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {RADAR_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => handleSelectRadarTemplate(tpl.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        selectedRadarId === tpl.id
                          ? 'border-indigo-500 bg-indigo-50/60 ring-1 ring-indigo-500'
                          : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="text-sm font-semibold text-slate-900">{tpl.name}</div>
                      <div className="mt-0.5 text-xs text-slate-500">{tpl.description}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-6">
                <div className="mb-2 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Radar Dimensions ({axes.length}, min 3)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAxes([...axes, { label: `Dimension ${axes.length + 1}`, description: '' }])
                    }
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add dimension
                  </button>
                </div>
                <div className="space-y-2">
                  {axes.map((ax, idx) => (
                    <div key={idx} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                      <input
                        type="text"
                        value={ax.label}
                        onChange={(e) => {
                          const next = [...axes];
                          next[idx] = { ...next[idx], label: e.target.value };
                          setAxes(next);
                        }}
                        placeholder="Dimension name"
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm sm:w-48"
                      />
                      <input
                        type="text"
                        value={ax.description}
                        onChange={(e) => {
                          const next = [...axes];
                          next[idx] = { ...next[idx], description: e.target.value };
                          setAxes(next);
                        }}
                        placeholder="Short description"
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                      {axes.length > 3 && (
                        <button
                          type="button"
                          onClick={() => setAxes(axes.filter((_, i) => i !== idx))}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove dimension"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Users className="h-4 w-4 text-slate-400" />
              Share the room link with unlimited teammates — encryption key stays in the URL fragment.
            </div>
            <button
              type="submit"
              className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
            >
              Start Live Session
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
