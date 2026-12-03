import { useRef, useState } from 'react';
import type * as Y from 'yjs';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Image,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import { computeRadarSummary, setRadarAxes, setRadarScore } from '../model/store';
import { downloadTextFile, exportRadarCsv, exportRadarMarkdown } from '../model/export';
import type { RoomSnapshot } from '../model/types';

interface RadarBoardProps {
  doc: Y.Doc;
  snapshot: RoomSnapshot;
  currentUserId: string;
}

const CX = 220;
const CY = 200;
const RADIUS = 135;

function polarPoint(index: number, total: number, value: number): [number, number] {
  const angle = (Math.PI * 2 * index) / total - Math.PI / 2;
  const r = (value / 5) * RADIUS;
  return [CX + r * Math.cos(angle), CY + r * Math.sin(angle)];
}

export function RadarBoard({ doc, snapshot, currentUserId }: RadarBoardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [newAxisLabel, setNewAxisLabel] = useState('');
  const [newAxisDesc, setNewAxisDesc] = useState('');

  const isFacilitator =
    !snapshot.facilitatorId || snapshot.facilitatorId === currentUserId;
  const stats = computeRadarSummary(snapshot.radarAxes, snapshot.radarScores);
  const myScores = snapshot.radarScores[currentUserId] ?? {};
  const totalAxes = Math.max(stats.length, 3);
  const respondentCount = Object.keys(snapshot.radarScores).length;

  const avgPoints = stats
    .map((s, i) => polarPoint(i, totalAxes, s.average).join(','))
    .join(' ');
  const maxPoints = stats
    .map((s, i) => polarPoint(i, totalAxes, s.max).join(','))
    .join(' ');

  const slug =
    snapshot.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'radar';

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const serialized = new XMLSerializer().serializeToString(svgRef.current);
    downloadTextFile(`${slug}.svg`, serialized, 'image/svg+xml');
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
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
        <div className="text-xs text-slate-600">
          Rate each dimension from <strong>1</strong> (needs attention) to <strong>5</strong> (thriving). Chart updates live across all participants ({respondentCount} rated).
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(`${slug}.md`, exportRadarMarkdown(snapshot), 'text/markdown')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileText className="h-3.5 w-3.5" />
            Markdown
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(`${slug}.csv`, exportRadarCsv(snapshot), 'text/csv')
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            CSV
          </button>
          <button
            type="button"
            onClick={handleExportSvg}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Image className="h-3.5 w-3.5" />
            SVG
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Inline SVG Spider Chart */}
        <section className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <svg
            ref={svgRef}
            viewBox="0 0 440 400"
            className="h-auto w-full max-w-md"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Concentric rings 1..5 */}
            {[1, 2, 3, 4, 5].map((level) => {
              const pts = stats
                .map((_, i) => polarPoint(i, totalAxes, level).join(','))
                .join(' ');
              return (
                <polygon
                  key={level}
                  points={pts}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth={level === 5 ? 1.5 : 1}
                />
              );
            })}

            {/* Axis lines & labels */}
            {stats.map((s, i) => {
              const [x2, y2] = polarPoint(i, totalAxes, 5);
              const [lx, ly] = polarPoint(i, totalAxes, 5.95);
              const anchor =
                Math.abs(lx - CX) < 12 ? 'middle' : lx > CX ? 'start' : 'end';
              return (
                <g key={s.axis.id}>
                  <line x1={CX} y1={CY} x2={x2} y2={y2} stroke="#cbd5e1" strokeWidth={1} />
                  <text
                    x={lx}
                    y={ly}
                    textAnchor={anchor}
                    dominantBaseline="middle"
                    fontSize="12"
                    fontWeight="600"
                    fill="#334155"
                  >
                    {s.axis.label}
                  </text>
                </g>
              );
            })}

            {/* Max spread polygon */}
            {respondentCount > 1 && (
              <polygon
                points={maxPoints}
                fill="rgba(99, 102, 241, 0.08)"
                stroke="rgba(99, 102, 241, 0.3)"
                strokeDasharray="4 3"
                strokeWidth={1.2}
              />
            )}

            {/* Team Average polygon */}
            {respondentCount > 0 && (
              <polygon
                points={avgPoints}
                fill="rgba(79, 70, 229, 0.25)"
                stroke="#4f46e5"
                strokeWidth={2.5}
              />
            )}

            {/* Average dots */}
            {stats.map((s, i) => {
              if (!s.count) return null;
              const [px, py] = polarPoint(i, totalAxes, s.average);
              return (
                <circle
                  key={s.axis.id}
                  cx={px}
                  cy={py}
                  r={4.5}
                  fill="#4f46e5"
                  stroke="#ffffff"
                  strokeWidth={1.5}
                />
              );
            })}
          </svg>

          <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
              Team average
            </span>
            {respondentCount > 1 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full border border-dashed border-indigo-400 bg-indigo-100" />
                Highest score
              </span>
            )}
          </div>
        </section>

        {/* Rating Controls */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-700">
              Your Ratings
            </h2>
            <span className="inline-flex items-center gap-1 text-xs text-slate-500">
              <Download className="h-3.5 w-3.5" />
              Live synced
            </span>
          </div>

          <div className="space-y-3">
            {stats.map((s) => {
              const mine = myScores[s.axis.id] ?? 0;
              return (
                <div
                  key={s.axis.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-3"
                >
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{s.axis.label}</div>
                      {s.axis.description && (
                        <div className="text-xs text-slate-500">{s.axis.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-right">
                      <div>
                        <div className="text-sm font-bold text-indigo-700">
                          {s.count ? `${s.average}/5` : '—'}
                        </div>
                        {s.count > 1 && (
                          <div className="text-[10px] text-slate-400">
                            {s.min}–{s.max} spread
                          </div>
                        )}
                      </div>
                      {isFacilitator && snapshot.radarAxes.length > 3 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveAxis(s.axis.id)}
                          className="no-print rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          title="Remove dimension"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="no-print flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((val) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setRadarScore(doc, currentUserId, s.axis.id, val)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-bold transition ${
                          mine === val
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-indigo-50 hover:text-indigo-700'
                        }`}
                      >
                        {val}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {isFacilitator && (
            <form
              onSubmit={handleAddAxis}
              className="no-print mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4"
            >
              <input
                type="text"
                value={newAxisLabel}
                onChange={(e) => setNewAxisLabel(e.target.value)}
                placeholder="New dimension..."
                className="w-40 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={newAxisDesc}
                onChange={(e) => setNewAxisDesc(e.target.value)}
                placeholder="Description (optional)"
                className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
