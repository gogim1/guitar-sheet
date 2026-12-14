import type { PointerEvent as ReactPointerEvent } from 'react';
import type { ChordDiagram, Note, Score } from '../model/types';
import type { Cursor } from '../model/types';
import { chordBaseFret } from '../model/score';
import type { MeasureLayout, ScoreLayout, SystemLayout } from './layout';
import {
  CLEF_WIDTH,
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
/** Time signature and other engraved text use a serif face, like Guitar Pro's printouts. */
const SERIF = "'Times New Roman', 'Liberation Serif', 'Nimbus Roman', Georgia, serif";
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
  // Compound meters (6/8, 12/8) beat in dotted quarters; simple meters beat by the denominator.
  const beatUnit = score.timeDen === 8 && score.timeNum % 3 === 0 ? 1.5 : 4 / score.timeDen;
  const nodes: React.ReactNode[] = [];

  for (const ml of system.measures) {
    const measure = score.measures[ml.index];
    if (!measure) continue;

    // Every column with notes gets a stem, so quarter and longer values still show rhythm.
    measure.columns.forEach((col, ci) => {
      const cl = ml.columns[ci];
      if (!cl || col.notes.length === 0) return;
      const ys = col.notes.map((n) => noteY(n.string, system.y));
      const lowest = Math.max(...col.notes.map((n) => n.string));
      // Notes plucked together are joined by a vertical line, like Guitar Pro's chord stems.
      if (col.notes.length > 1) {
        nodes.push(
          <line
            key={`chord-line-${ml.index}-${ci}`}
            x1={cl.x}
            x2={cl.x}
            y1={Math.min(...ys)}
            y2={Math.max(...ys)}
            stroke={INK}
            strokeWidth={1.1}
          />,
        );
      }
      nodes.push(
        <line
          key={`stem-${ml.index}-${ci}`}
          x1={cl.x}
          x2={cl.x}
          y1={noteY(lowest, system.y) + 7.5}
          y2={beamY}
          stroke={INK}
          strokeWidth={1.1}
        />,
      );
    });

    for (const group of stemGroups(measure, beatUnit)) {
      const xs: number[] = [];
      for (const ci of group.colIndices) {
        const cl = ml.columns[ci];
        const col = measure.columns[ci];
        if (!cl || !col || col.notes.length === 0) continue;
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

function quarterRestPath(x: number, y: number): string {
  return `M ${x + 3.2} ${y - 10} C ${x + 8} ${y - 7}, ${x - 2.5} ${y - 4.5}, ${x + 2.5} ${y - 1.5} C ${x + 7.5} ${y + 1.5}, ${x - 2.5} ${y + 4}, ${x + 2.8} ${y + 8}`;
}

function RestGlyph({ x, y, duration, dotted }: { x: number; y: number; duration: number; dotted?: boolean }) {
  const nodes: React.ReactNode[] = [];

  if (duration >= 8) {
    nodes.push(
      <line key="slash" x1={x + 1.5} y1={y - 10} x2={x - 2.5} y2={y + 5} stroke={INK} strokeWidth={2} strokeLinecap="round" />,
    );
    const blobs = duration === 8 ? 1 : duration === 16 ? 2 : 3;
    for (let i = 0; i < blobs; i += 1) {
      nodes.push(<circle key={`blob-${i}`} cx={x + 3.2} cy={y - 7 + i * 4} r={1.7} fill={INK} />);
    }
  } else if (duration === 4) {
    nodes.push(<path key="q" d={quarterRestPath(x, y)} fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />);
  } else if (duration === 2) {
    nodes.push(<rect key="h" x={x - 4.5} y={y - 1} width={9} height={3.2} fill={INK} />);
  } else {
    nodes.push(<rect key="w" x={x - 4.5} y={y + 1} width={9} height={3.2} fill={INK} />);
  }

  if (dotted) nodes.push(<circle key="rdot" cx={x + 9} cy={y} r={1.7} fill={INK} />);
  return <g className="rest">{nodes}</g>;
}

/** Rest symbols for columns without notes. */
function RestLayer({ score, system }: { score: Score; system: SystemLayout }) {
  const midY = system.y + STAFF_HEIGHT / 2;
  const nodes: React.ReactNode[] = [];
  for (const ml of system.measures) {
    const measure = score.measures[ml.index];
    if (!measure) continue;
    measure.columns.forEach((col, ci) => {
      const cl = ml.columns[ci];
      if (!cl || col.notes.length > 0) return;
      nodes.push(
        <RestGlyph key={`rest-${ml.index}-${ci}`} x={cl.x} y={midY} duration={col.duration} dotted={col.dotted} />,
      );
    });
  }
  return <g className="rest-layer">{nodes}</g>;
}

/** Rolled chord: wavy vertical line with an up arrow, left of the note stack. */
function ArpGlyph({ x, top, bottom }: { x: number; top: number; bottom: number }) {
  const amp = 1.7;
  const step = 4.2;
  let d = `M ${x} ${bottom}`;
  let dir = 1;
  for (let y = bottom; y > top + step; y -= step) {
    d += ` Q ${x + amp * dir} ${y - step / 2} ${x} ${y - step}`;
    dir = -dir;
  }
  d += ` L ${x} ${top}`;
  return (
    <g className="arp-glyph">
      <path d={d} fill="none" stroke={INK} strokeWidth={1} strokeLinecap="round" />
      <path d={`M ${x - 2.8} ${top + 4.8} L ${x} ${top} L ${x + 2.8} ${top + 4.8}`} fill="none" stroke={INK} strokeWidth={1} strokeLinecap="round" />
    </g>
  );
}

/** Arpeggio marks for rolled chords. */
function ArpLayer({ score, system }: { score: Score; system: SystemLayout }) {
  const nodes: React.ReactNode[] = [];
  for (const ml of system.measures) {
    const measure = score.measures[ml.index];
    if (!measure) continue;
    measure.columns.forEach((col, ci) => {
      if (!col.arpeggio || col.notes.length < 2) return;
      const cl = ml.columns[ci];
      if (!cl) return;
      const ys = col.notes.map((n) => noteY(n.string, system.y));
      const top = Math.min(...ys) - 6.5;
      const bottom = Math.max(...ys) + 6.5;
      const w = Math.max(...col.notes.map((n) => labelWidth(noteLabel(n))));
      const x = cl.x - w / 2 - 7;
      nodes.push(<ArpGlyph key={`arp-${ml.index}-${ci}`} x={x} top={top} bottom={bottom} />);
    });
  }
  return <g className="arp-layer">{nodes}</g>;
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
      stroke="#ffffff"
      strokeWidth={2.4}
      paintOrder="stroke"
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

function ChordGlyph({ chord, x, staffTop }: { chord: ChordDiagram; x: number; staffTop: number }) {
  const width = 34;
  const height = 40;
  const gridTop = staffTop - 70;
  const left = x - width / 2;
  const step = width / 5;
  const base = chordBaseFret(chord.frets);
  const nodes: React.ReactNode[] = [];

  if (chord.name) {
    nodes.push(
      <text key="name" x={x} y={gridTop - 17} fontFamily={SANS} fontSize={10.5} fontWeight={600} fill={INK} textAnchor="middle">
        {chord.name}
      </text>,
    );
  }

  chord.frets.forEach((fret, i) => {
    const sx = left + i * step;
    if (fret === 'x' || fret === 0) {
      nodes.push(
        <text
          key={`mark-${i}`}
          x={sx}
          y={gridTop - 6}
          fontFamily={MONO}
          fontSize={8}
          fill="#4b5563"
          textAnchor="middle"
        >
          {fret === 'x' ? 'x' : 'o'}
        </text>,
      );
    }
  });

  for (let i = 0; i < 6; i += 1) {
    nodes.push(
      <line key={`v-${i}`} x1={left + i * step} x2={left + i * step} y1={gridTop} y2={gridTop + height} stroke={INK} strokeWidth={0.8} />,
    );
  }
  for (let i = 0; i <= 5; i += 1) {
    nodes.push(
      <line key={`h-${i}`} x1={left} x2={left + width} y1={gridTop + (i * height) / 5} y2={gridTop + (i * height) / 5} stroke={INK} strokeWidth={0.8} />,
    );
  }
  if (base === 1) {
    nodes.push(<line key="nut" x1={left} x2={left + width} y1={gridTop} y2={gridTop} stroke={INK} strokeWidth={2.4} />);
  } else {
    nodes.push(
      <text key="base" x={left - 4} y={gridTop + 9} fontFamily={SANS} fontSize={7.5} fill="#4b5563" textAnchor="end">
        {base}
      </text>,
    );
  }

  chord.frets.forEach((fret, i) => {
    if (typeof fret !== 'number' || fret <= 0) return;
    const row = fret - base + 1;
    if (row < 1 || row > 5) return;
    nodes.push(
      <circle key={`dot-${i}`} cx={left + i * step} cy={gridTop + (row - 0.5) * (height / 5)} r={3} fill={INK} />,
    );
  });

  return <g className="chord-glyph">{nodes}</g>;
}

/** Chord diagrams printed in the strip above each system. */
function ChordLayer({ score, system }: { score: Score; system: SystemLayout }) {
  const nodes: React.ReactNode[] = [];
  for (const ml of system.measures) {
    const measure = score.measures[ml.index];
    if (!measure?.chords?.length || ml.columns.length === 0) continue;
    for (const chord of measure.chords) {
      const cl = ml.columns[Math.min(chord.column, ml.columns.length - 1)];
      const x = Math.max(ml.x + 20, Math.min(ml.x + ml.width - 20, cl.x));
      nodes.push(<ChordGlyph key={`chord-${ml.index}-${chord.id}`} chord={chord} x={x} staffTop={system.y} />);
    }
  }
  return <g className="chord-layer">{nodes}</g>;
}

function Header({ score, layout }: { score: Score; layout: ScoreLayout }) {
  const hasMetaExtra = !!(score.key?.trim() || (score.capo ?? 0) > 0);
  const lineGap = 18;
  const tempoY = layout.headerHeight - 18;
  const metaTop = tempoY - lineGap * (hasMetaExtra ? 2 : 1);
  const extraY = metaTop + lineGap;
  const keyParts: string[] = [];
  if (score.key?.trim()) keyParts.push(`Key ${score.key.trim()}`);
  if ((score.capo ?? 0) > 0) keyParts.push(`Capo ${score.capo}`);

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
      {/* Meta block stays flush left, like the reference printout */}
      <text x={MARGIN_X} y={metaTop} fontFamily={SANS} fontSize={11.5} fill="#4b5563">
        Standard tuning
      </text>
      {hasMetaExtra ? (
        <text x={MARGIN_X} y={extraY} fontFamily={SANS} fontSize={11.5} fill="#4b5563">
          {keyParts.join(' · ')}
        </text>
      ) : null}
      <g transform={`translate(${MARGIN_X} ${tempoY - 4})`}>
        <ellipse cx={0} cy={0} rx={3.4} ry={2.5} fill={INK} transform="rotate(-22)" />
        <line x1={3} y1={-0.5} x2={3} y2={-12} stroke={INK} strokeWidth={0.9} />
      </g>
      <text x={MARGIN_X + 11} y={tempoY + 0.5} fontFamily={SANS} fontSize={11.5} fill="#4b5563">
        = {score.tempo}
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
        const twoDigitTime = score.timeNum >= 10 || score.timeDen >= 10;
        const timeSigX = MARGIN_X + CLEF_WIDTH + 2 + (twoDigitTime ? 4 : 0);
        const timeFont = twoDigitTime ? 15 : 22;
        return (
          <g key={`sys-${system.index}`}>
            {/* Staff lines run through the TAB clef, like Guitar Pro */}
            {Array.from({ length: 6 }, (_, i) => (
              <line
                key={`line-${i}`}
                x1={MARGIN_X + 2}
                x2={rightEdge}
                y1={staffTop + i * LINE_GAP}
                y2={staffTop + i * LINE_GAP}
                stroke="#9ca3af"
                strokeWidth={0.8}
              />
            ))}

            {/* TAB clef: bold letters spanning the full six-line staff */}
            <line x1={MARGIN_X} x2={MARGIN_X} y1={staffTop - 6} y2={staffBottom + 6} stroke={INK} strokeWidth={1} />
            {['T', 'A', 'B'].map((letter, i) => (
              <text
                key={letter}
                x={MARGIN_X + CLEF_WIDTH / 2 - 2}
                y={staffTop + 19 + i * ((STAFF_HEIGHT - 19) / 2)}
                fontFamily={SANS}
                fontSize={25}
                fontWeight={700}
                fill={INK}
                textAnchor="middle"
              >
                {letter}
              </text>
            ))}

            {/* Time signature on the first system only */}
            {system.index === 0 ? (
              <g className="time-signature">
                {(() => {
                  const cap = timeFont * 0.66;
                  const gap = 3;
                  const top = (STAFF_HEIGHT - (cap * 2 + gap)) / 2;
                  return (
                    <>
                      <text
                        x={timeSigX}
                        y={staffTop + top + cap}
                        fontFamily={SERIF}
                        fontSize={timeFont}
                        fontWeight={700}
                        fill={INK}
                        stroke="#ffffff"
                        strokeWidth={3}
                        paintOrder="stroke"
                        textAnchor="middle"
                      >
                        {score.timeNum}
                      </text>
                      <text
                        x={timeSigX}
                        y={staffTop + top + cap * 2 + gap}
                        fontFamily={SERIF}
                        fontSize={timeFont}
                        fontWeight={700}
                        fill={INK}
                        stroke="#ffffff"
                        strokeWidth={3}
                        paintOrder="stroke"
                        textAnchor="middle"
                      >
                        {score.timeDen}
                      </text>
                    </>
                  );
                })()}
              </g>
            ) : null}

            {/* String count, only next to the first staff */}
            {system.index === 0 ? (
              <text
                x={MARGIN_X - 12}
                y={staffTop + STAFF_HEIGHT / 2}
                fontFamily={SANS}
                fontSize={9}
                fill="#6b7280"
                textAnchor="middle"
                transform={`rotate(-90 ${MARGIN_X - 12} ${staffTop + STAFF_HEIGHT / 2})`}
              >
                6-string
              </text>
            ) : null}

            {/* Measure numbers and barlines. The clef bar already opens each system. */}
            {system.measures.map((ml) => {
              const isLastMeasure = ml.index === score.measures.length - 1;
              return (
                <g key={`m-${ml.index}`}>
                  <text x={ml.x + 5} y={staffTop - 13} fontFamily={SANS} fontSize={10} fill="#9ca3af">
                    {ml.index + 1}
                  </text>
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

            <ChordLayer score={score} system={system} />
            <RhythmLayer score={score} system={system} />
            <RestLayer score={score} system={system} />
            <ArpLayer score={score} system={system} />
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
