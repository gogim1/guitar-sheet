import type { PointerEvent as ReactPointerEvent } from 'react';
import type { Note, Score } from '../model/types';
import type { Cursor } from '../model/types';
import type { MeasureLayout, ScoreLayout, SystemLayout } from './layout';
import {
  LINE_GAP,
  MARGIN_X,
  MEASURE_PAD,
  PAGE_WIDTH,
  STAFF_HEIGHT,
  STEM_SPACE,
  stemGroups,
} from './layout';

const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const SANS = "'PingFang SC', 'Microsoft YaHei', ui-sans-serif, system-ui, sans-serif";
const INK = '#1f2328';

interface TabSvgProps {
  score: Score;
  layout: ScoreLayout;
  cursor: Cursor | null;
  svgRef: React.RefObject<SVGSVGElement>;
  onCellClick: (m: number, c: number, s: number) => void;
}

function noteLabel(n: Note): string {
  if (n.fret === 'x') return 'x';
  if (typeof n.tech?.harmonic === 'number') return `${n.fret}<${n.tech.harmonic}>`;
  if (n.tech?.ghost) return `(${n.fret})`;
  return String(n.fret);
}

function labelWidth(label: string): number {
  return label.length * 7.2;
}

function noteY(stringNo: number, staffTop: number): number {
  return staffTop + (stringNo - 1) * LINE_GAP;
}

/** Stems + beams (Guitar Pro style TAB-only rhythm notation). */
function RhythmLayer({ score, system }: { score: Score; system: SystemLayout }) {
  const staffBottom = system.y + STAFF_HEIGHT;
  const beamY = staffBottom + STEM_SPACE;
  const beatUnit = 4 / score.timeDen;
  const nodes: React.ReactNode[] = [];

  for (const ml of system.measures) {
    const measure = score.measures[ml.index];
    if (!measure) continue;
    for (const group of stemGroups(measure, beatUnit)) {
      const xs: number[] = [];
      for (const ci of group.colIndices) {
        const cl = ml.columns[ci];
        const col = measure.columns[ci];
        if (!cl || !col || col.notes.length === 0) continue;
        const lowest = Math.max(...col.notes.map((n) => n.string));
        const top = noteY(lowest, system.y) + 7.5;
        nodes.push(
          <line
            key={`stem-${ml.index}-${ci}`}
            x1={cl.x}
            x2={cl.x}
            y1={top}
            y2={beamY}
            stroke={INK}
            strokeWidth={1.1}
          />,
        );
        if (col.dotted) {
          nodes.push(<circle key={`dot-${ml.index}-${ci}`} cx={cl.x + 5} cy={beamY - 9} r={1.7} fill={INK} />);
        }
        xs.push(cl.x);
      }
      if (xs.length === 0) continue;
      if (xs.length > 1) {
        for (let b = 0; b < group.beams; b += 1) {
          nodes.push(
            <line
              key={`beam-${ml.index}-${group.colIndices[0]}-${b}`}
              x1={xs[0]}
              x2={xs[xs.length - 1] + 0.5}
              y1={beamY + b * 4.8}
              y2={beamY + b * 4.8}
              stroke={INK}
              strokeWidth={2.4}
            />,
          );
        }
      } else {
        const x = xs[0];
        for (let b = 0; b < group.beams; b += 1) {
          nodes.push(
            <path
              key={`flag-${ml.index}-${group.colIndices[0]}-${b}`}
              d={`M ${x} ${beamY + b * 4.8} q 9 3.4 8 12`}
              fill="none"
              stroke={INK}
              strokeWidth={2.2}
              strokeLinecap="round"
            />,
          );
        }
      }
    }
  }
  return <g className="rhythm-layer">{nodes}</g>;
}

/** Links between notes: hammer-on, pull-off, slides and ties. */
function LinkLayer({ score, system }: { score: Score; system: SystemLayout }) {
  const nodes: React.ReactNode[] = [];
  for (const ml of system.measures) {
    const measure = score.measures[ml.index];
    if (!measure) continue;
    measure.columns.forEach((col, ci) => {
      const next = measure.columns[ci + 1];
      if (!next) return;
      const a = ml.columns[ci];
      const b = ml.columns[ci + 1];
      if (!a || !b) return;
      for (const n of col.notes) {
        const link = n.tech?.link;
        if (!link) continue;
        const target = next.notes.find((x) => x.string === n.string);
        if (!target) continue;
        const y = noteY(n.string, system.y);
        const mid = (a.x + b.x) / 2;
        if (link === 'tie') {
          nodes.push(
            <path
              key={`tie-${ml.index}-${ci}-${n.string}`}
              d={`M ${a.x + 6} ${y - 7} Q ${mid} ${y - 17} ${b.x - 6} ${y - 7}`}
              fill="none"
              stroke={INK}
              strokeWidth={1.1}
            />,
          );
        } else if (link === 'slideUp' || link === 'slideDown') {
          const dir = link === 'slideUp' ? 1 : -1;
          nodes.push(
            <line
              key={`sl-${ml.index}-${ci}-${n.string}`}
              x1={a.x + 7}
              y1={y + dir * 6}
              x2={b.x - 7}
              y2={y - dir * 6}
              stroke={INK}
              strokeWidth={1}
            />,
          );
        } else {
          nodes.push(
            <g key={`hp-${ml.index}-${ci}-${n.string}`}>
              <path
                d={`M ${a.x + 7} ${y - 8} Q ${mid} ${y - 16} ${b.x - 7} ${y - 8}`}
                fill="none"
                stroke={INK}
                strokeWidth={0.9}
                opacity={0.75}
              />
              <text x={mid} y={y + 4} fontFamily={MONO} fontSize={10} fill={INK} textAnchor="middle">
                {link === 'hammer' ? 'h' : 'p'}
              </text>
            </g>,
          );
        }
      }
    });
  }
  return <g className="link-layer">{nodes}</g>;
}

function NoteGlyph({ note, x, y }: { note: Note; x: number; y: number }) {
  const label = noteLabel(note);
  const w = labelWidth(label);
  const nodes: React.ReactNode[] = [];
  const isDead = note.fret === 'x';

  nodes.push(
    <text
      key="t"
      x={x}
      y={y + 0.5}
      fontFamily={MONO}
      fontSize={12}
      fill={INK}
      textAnchor="middle"
      dominantBaseline="central"
      fontStyle={isDead ? 'italic' : undefined}
    >
      {label}
    </text>,
  );

  if (note.tech?.harmonic === 'natural') {
    const hw = w / 2 + 3.6;
    const hh = 8.4;
    nodes.push(
      <polygon
        key="diamond"
        points={`${x},${y - hh} ${x + hw},${y} ${x},${y + hh} ${x - hw},${y}`}
        fill="none"
        stroke={INK}
        strokeWidth={0.9}
      />,
    );
  }

  if (note.tech?.vibrato) {
    const sx = x + w / 2 + 5;
    nodes.push(
      <path
        key="vib"
        d={`M ${sx} ${y} q 2.6 -3.4 5.2 0 t 5.2 0 t 5.2 0`}
        fill="none"
        stroke={INK}
        strokeWidth={1}
      />,
    );
  }

  if (note.tech?.bend) {
    nodes.push(
      <text key="bend" x={x + w / 2 + 2.5} y={y - 6} fontFamily={MONO} fontSize={8.5} fill={INK} fontStyle="italic">
        b
      </text>,
    );
  }

  return <g>{nodes}</g>;
}

function NoteLayer({ score, system }: { score: Score; system: SystemLayout }) {
  const nodes: React.ReactNode[] = [];
  for (const ml of system.measures) {
    const measure = score.measures[ml.index];
    if (!measure) continue;
    measure.columns.forEach((col, ci) => {
      const cl = ml.columns[ci];
      if (!cl) return;
      col.notes.forEach((n, ni) => {
        nodes.push(
          <NoteGlyph key={`n-${ml.index}-${ci}-${ni}`} note={n} x={cl.x} y={noteY(n.string, system.y)} />,
        );
      });
      if (col.dotted && col.duration >= 4 && col.notes.length > 0) {
        const top = col.notes.reduce((min, n) => Math.min(min, n.string), 6);
        const y = noteY(top, system.y);
        const w = Math.max(...col.notes.map((n) => labelWidth(noteLabel(n))));
        nodes.push(<circle key={`ldot-${ml.index}-${ci}`} cx={cl.x + w / 2 + 4} cy={y} r={1.7} fill={INK} />);
      }
    });
  }
  return <g className="note-layer">{nodes}</g>;
}

function Header({ score, layout }: { score: Score; layout: ScoreLayout }) {
  const metaY = layout.headerHeight - 44;
  const sixStringY = layout.headerHeight + STAFF_HEIGHT / 2;
  return (
    <g className="score-header">
      {score.title ? (
        <text x={PAGE_WIDTH / 2} y={38} fontFamily={SANS} fontSize={20} fontWeight={600} fill={INK} textAnchor="middle">
          {score.title}
        </text>
      ) : null}
      {score.artist ? (
        <text x={PAGE_WIDTH / 2} y={58} fontFamily={SANS} fontSize={12} fill="#6b7280" textAnchor="middle">
          {score.artist}
        </text>
      ) : null}
      <text x={MARGIN_X} y={metaY} fontFamily={SANS} fontSize={11.5} fill="#4b5563">
        Standard tuning
      </text>
      <g transform={`translate(${MARGIN_X} ${metaY + 14})`}>
        <ellipse cx={0} cy={0} rx={3.4} ry={2.5} fill={INK} transform="rotate(-22)" />
        <line x1={3} y1={-0.5} x2={3} y2={-12} stroke={INK} strokeWidth={0.9} />
      </g>
      <text x={MARGIN_X + 12} y={metaY + 18} fontFamily={SANS} fontSize={11.5} fill="#4b5563">
        = {score.tempo}
      </text>
      <text
        x={MARGIN_X - 12}
        y={sixStringY}
        fontFamily={SANS}
        fontSize={9}
        fill="#6b7280"
        textAnchor="middle"
        transform={`rotate(-90 ${MARGIN_X - 12} ${sixStringY})`}
      >
        6-string
      </text>
    </g>
  );
}

export default function TabSvg({ score, layout, cursor, svgRef, onCellClick }: TabSvgProps) {
  const handlePointer = (e: ReactPointerEvent<SVGRectElement>, m: number, c: number, staffTop: number) => {
    e.preventDefault();
    const svg = svgRef.current;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const matrix = svg.getScreenCTM();
    if (!matrix) return;
    const p = pt.matrixTransform(matrix.inverse());
    const s = Math.max(1, Math.min(6, Math.round((p.y - staffTop) / LINE_GAP) + 1));
    onCellClick(m, c, s);
    svg.focus();
  };

  const cursorMeasure: MeasureLayout | undefined = cursor
    ? layout.systems
        .flatMap((s) => s.measures)
        .find((ml) => ml.index === cursor.m)
    : undefined;
  const cursorCol = cursor && cursorMeasure ? cursorMeasure.columns[cursor.c] : undefined;
  const cursorSystem = cursor
    ? layout.systems.find((s) => s.measures.some((ml) => ml.index === cursor.m))
    : undefined;

  return (
    <svg
      ref={svgRef}
      className="tab-svg"
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      role="img"
      aria-label="Guitar tablature"
      tabIndex={0}
    >
      <rect x={0} y={0} width={layout.width} height={layout.height} fill="#ffffff" />
      <Header score={score} layout={layout} />

      {layout.systems.map((system) => {
        const staffTop = system.y;
        const staffBottom = staffTop + STAFF_HEIGHT;
        const rightEdge = system.width;
        const lastSystem = system.index === layout.systems.length - 1;
        return (
          <g key={`sys-${system.index}`}>
            {/* Staff lines */}
            {Array.from({ length: 6 }, (_, i) => (
              <line
                key={`line-${i}`}
                x1={MARGIN_X + 24}
                x2={rightEdge}
                y1={staffTop + i * LINE_GAP}
                y2={staffTop + i * LINE_GAP}
                stroke="#9ca3af"
                strokeWidth={0.8}
              />
            ))}

            {/* TAB clef */}
            <rect x={MARGIN_X} y={staffTop - 6} width={30} height={STAFF_HEIGHT + 12} rx={4} fill="#ffffff" stroke={INK} strokeWidth={1} />
            <text
              x={MARGIN_X + 15}
              y={staffTop + STAFF_HEIGHT / 2 + 0.5}
              fontFamily={MONO}
              fontSize={9}
              letterSpacing={0.4}
              fill={INK}
              textAnchor="middle"
              dominantBaseline="central"
            >
              TAB
            </text>

            {/* Measure numbers and barlines */}
            {system.measures.map((ml) => {
              const isFirstInSystem = system.measures[0].index === ml.index;
              const isLastMeasure = ml.index === score.measures.length - 1;
              return (
                <g key={`m-${ml.index}`}>
                  <text x={ml.x + 5} y={staffTop - 13} fontFamily={SANS} fontSize={10} fill="#9ca3af">
                    {ml.index + 1}
                  </text>
                  {isFirstInSystem ? (
                    <line x1={ml.x} x2={ml.x} y1={staffTop} y2={staffBottom} stroke={INK} strokeWidth={1} />
                  ) : null}
                  {isLastMeasure && lastSystem ? (
                    <>
                      <line x1={ml.x + ml.width - 4} x2={ml.x + ml.width - 4} y1={staffTop} y2={staffBottom} stroke={INK} strokeWidth={1} />
                      <line x1={ml.x + ml.width} x2={ml.x + ml.width} y1={staffTop} y2={staffBottom} stroke={INK} strokeWidth={2.2} />
                    </>
                  ) : (
                    <line x1={ml.x + ml.width} x2={ml.x + ml.width} y1={staffTop} y2={staffBottom} stroke={INK} strokeWidth={1} />
                  )}
                </g>
              );
            })}

            <RhythmLayer score={score} system={system} />
            <LinkLayer score={score} system={system} />
            <NoteLayer score={score} system={system} />

            {/* Cursor */}
            {cursor && cursorCol && cursorSystem === system ? (
              <rect
                x={cursorCol.x - cursorCol.width / 2 + 1}
                y={noteY(cursor.s, staffTop) - 9}
                width={Math.max(12, cursorCol.width - 2)}
                height={18}
                rx={3}
                fill="rgba(217, 119, 6, 0.10)"
                stroke="#d97706"
                strokeWidth={1}
                strokeDasharray="3 2.5"
                pointerEvents="none"
                className="editor-cursor"
              />
            ) : null}

            {/* Click targets */}
            {system.measures.map((ml) => {
              const measure = score.measures[ml.index];
              if (!measure) return null;
              const zones: React.ReactNode[] = ml.columns.map((cl, ci) => (
                <rect
                  key={`hot-${ml.index}-${ci}`}
                  x={cl.x - cl.width / 2}
                  y={staffTop - 16}
                  width={cl.width}
                  height={STAFF_HEIGHT + 50}
                  fill="transparent"
                  className="hit-rect"
                  onPointerDown={(e) => handlePointer(e, ml.index, ci, staffTop)}
                />
              ));
              const lastCol = ml.columns[ml.columns.length - 1];
              const startX = lastCol ? lastCol.x + lastCol.width / 2 : ml.x + MEASURE_PAD;
              const endX = ml.x + ml.width - 2;
              if (endX - startX > 4) {
                zones.push(
                  <rect
                    key={`hot-${ml.index}-end`}
                    x={startX}
                    y={staffTop - 16}
                    width={endX - startX}
                    height={STAFF_HEIGHT + 50}
                    fill="transparent"
                    className="hit-rect"
                    onPointerDown={(e) => handlePointer(e, ml.index, ml.columns.length, staffTop)}
                  />,
                );
              }
              return <g key={`hot-group-${ml.index}`}>{zones}</g>;
            })}
          </g>
        );
      })}
    </svg>
  );
}
