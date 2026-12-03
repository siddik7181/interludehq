import { useRef, useState } from 'react';
import type * as Y from 'yjs';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import {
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
import { Button, Input, Tip } from './ui/primitives';
import { cn } from '../lib/cn';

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
      className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6"
    >
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E9E7E2] bg-white px-4 py-3 shadow-card">
        <p className="text-xs text-[#6B6964]">
          Rate each dimension from <strong className="font-semibold text-[#1C1B18]">1</strong>{' '}
          (needs attention) to <strong className="font-semibold text-[#1C1B18]">5</strong>{' '}
          (thriving). Live synced across{' '}
          <span className="font-medium tabular-nums text-[#1C1B18]">{respondentCount}</span>{' '}
          {respondentCount === 1 ? 'person' : 'people'}.
        </p>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => {
              downloadTextFile(`${slug}.md`, exportRadarMarkdown(snapshot), 'text/markdown');
              toast.success('Exported Markdown report');
            }}
          >
            <FileText className="h-3.5 w-3.5 text-[#6B6964]" />
            Markdown
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => {
              downloadTextFile(`${slug}.csv`, exportRadarCsv(snapshot), 'text/csv');
              toast.success('Exported CSV');
            }}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#6B6964]" />
            CSV
          </Button>
          <Button type="button" variant="secondary" size="xs" onClick={handleExportSvg}>
            <Image className="h-3.5 w-3.5 text-[#6B6964]" />
            SVG
          </Button>
          <Button type="button" variant="primary" size="xs" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Inline SVG Spider Chart */}
        <section className="shadow-card flex flex-col items-center justify-center rounded-2xl border border-[#E9E7E2] bg-white p-6">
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
                  stroke={level === 5 ? '#D4D1C9' : '#ECEAE4'}
                  strokeWidth={level === 5 ? 1.25 : 1}
                />
              );
            })}

            {stats.map((s, i) => {
              const [x2, y2] = polarPoint(i, totalAxes, 5);
              const [lx, ly] = polarPoint(i, totalAxes, 5.95);
              const anchor =
                Math.abs(lx - CX) < 12 ? 'middle' : lx > CX ? 'start' : 'end';
              return (
                <g key={s.axis.id}>
                  <line x1={CX} y1={CY} x2={x2} y2={y2} stroke="#E5E3DD" strokeWidth={1} />
                  <text
                    x={lx}
                    y={ly}
                    textAnchor={anchor}
                    dominantBaseline="middle"
                    fontSize="11.5"
                    fontWeight="500"
                    fill="#37352F"
                    fontFamily="Inter, -apple-system, sans-serif"
                  >
                    {s.axis.label}
                  </text>
                </g>
              );
            })}

            {respondentCount > 1 && (
              <polygon
                points={maxPoints}
                fill="rgba(28, 27, 24, 0.04)"
                stroke="rgba(28, 27, 24, 0.25)"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
            )}

            {respondentCount > 0 && (
              <polygon
                points={avgPoints}
                fill="rgba(28, 27, 24, 0.12)"
                stroke="#1C1B18"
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
                  fill="#1C1B18"
                  stroke="#FFFFFF"
                  strokeWidth={1.75}
                />
              );
            })}
          </svg>

          <div className="mt-3 flex items-center gap-5 text-[11px] font-medium text-[#6B6964]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-[#1C1B18]" />
              Team average
            </span>
            {respondentCount > 1 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full border border-dashed border-[#6B6964] bg-[#F3F2EE]" />
                Highest score
              </span>
            )}
          </div>
        </section>

        {/* Rating Controls */}
        <section className="shadow-card space-y-3 rounded-2xl border border-[#E9E7E2] bg-white p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#9A9891]">
              Your Ratings
            </h2>
            <span className="text-[11px] text-[#9A9891]">Updates live</span>
          </div>

          <div className="space-y-2.5">
            {stats.map((s) => {
              const mine = myScores[s.axis.id] ?? 0;
              return (
                <div
                  key={s.axis.id}
                  className="rounded-xl border border-[#EFECE6] bg-[#FBFBFA] p-3.5"
                >
                  <div className="mb-2.5 flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold tracking-[-0.01em] text-[#1C1B18]">
                        {s.axis.label}
                      </div>
                      {s.axis.description && (
                        <div className="mt-0.5 text-xs text-[#6B6964]">{s.axis.description}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-right">
                      <div>
                        <div className="text-[13px] font-semibold tabular-nums text-[#1C1B18]">
                          {s.count ? `${s.average} / 5` : '—'}
                        </div>
                        {s.count > 1 && (
                          <div className="text-[10px] tabular-nums text-[#9A9891]">
                            {s.min}–{s.max} spread
                          </div>
                        )}
                      </div>
                      {isFacilitator && snapshot.radarAxes.length > 3 && (
                        <Tip label="Remove dimension">
                          <Button
                            type="button"
                            variant="danger"
                            size="xs"
                            onClick={() => handleRemoveAxis(s.axis.id)}
                            className="no-print h-7 w-7 p-0"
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
                            ? 'bg-[#1C1B18] text-white shadow-pill'
                            : 'border border-[#E5E3DD] bg-white text-[#57554F] hover:border-[#C9C6BE] hover:text-[#1C1B18]',
                        )}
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
              className="no-print mt-4 flex flex-wrap gap-2 border-t border-[#EFECE6] pt-4"
            >
              <Input
                type="text"
                value={newAxisLabel}
                onChange={(e) => setNewAxisLabel(e.target.value)}
                placeholder="New dimension…"
                className="h-8 w-40 text-xs"
              />
              <Input
                type="text"
                value={newAxisDesc}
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
