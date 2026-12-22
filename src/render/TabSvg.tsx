import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { ChordDiagram, Column, Cursor, Note, Score, ScoreSelection, SelectionPoint } from '../model/types';
import { chordBaseFret } from '../model/score';
import type { ColumnLayout, MeasureLayout, ScoreLayout, SystemLayout } from './layout';
import {
  CHORD_AREA,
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
  selection: ScoreSelection | null;
  /** Column currently sounding during preview playback. */
  playhead: SelectionPoint | null;
  svgRef: React.RefObject<SVGSVGElement>;
  onCellClick: (m: number, c: number, s: number) => void;
  onSelect: (selection: ScoreSelection | null) => void;
}

function noteLabel(n: Note): string {
  if (n.fret === 'x') return 'x';
  let label: string;
  if (typeof n.tech?.harmonic === 'number') label = `${n.fret}<${n.tech.harmonic}>`;
  else if (n.tech?.ghost) label = `(${n.fret})`;
  else label = String(n.fret);
  const target = n.tech?.slideTo;
  if (typeof target === 'number' && typeof n.fret === 'number' && target !== n.fret) {
    return `${label}${target > n.fret ? '/' : '\\'}${target}`;
  }
  return label;
}

function labelWidth(label: string): number {
  return label.length * 7.2;
}

function noteY(stringNo: number, staffTop: number): number {
  return staffTop + (stringNo - 1) * LINE_GAP;
}

/** Vertical spacing between stacked beam levels. */
const BEAM_GAP = 4.8;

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

    const groups = stemGroups(measure, beatUnit);
    // The primary beam is the outermost one, so every stem in a group reaches that level.
    const stemEnd = new Map<number, number>();
    for (const group of groups) {
      const outerY = beamY + (group.beams - 1) * BEAM_GAP;
      for (const ci of group.colIndices) stemEnd.set(ci, outerY);
    }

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
          y2={stemEnd.get(ci) ?? beamY}
          stroke={INK}
          strokeWidth={1.1}
        />,
      );
    });

    for (const group of groups) {
      const entries: { ci: number; x: number; beams: number }[] = [];
      for (let k = 0; k < group.colIndices.length; k += 1) {
        const ci = group.colIndices[k];
        const cl = ml.columns[ci];
        const col = measure.columns[ci];
        if (!cl || !col || col.notes.length === 0) continue;
        if (col.dotted) {
          nodes.push(<circle key={`dot-${ml.index}-${ci}`} cx={cl.x + 5} cy={beamY - 9} r={1.7} fill={INK} />);
        }
        entries.push({ ci, x: cl.x, beams: group.colBeams[k] ?? group.beams });
      }
      if (entries.length === 0) continue;
      const maxBeams = Math.max(...entries.map((entry) => entry.beams));
      // Beams stack toward the staff: the full-width primary beam is outermost (lowest).
      const levelY = (b: number) => beamY + (maxBeams - 1 - b) * BEAM_GAP;

      if (entries.length === 1) {
        const x = entries[0].x;
        for (let b = 0; b < maxBeams; b += 1) {
          const y = levelY(b);
          nodes.push(
            <path
              key={`flag-${ml.index}-${entries[0].ci}-${b}`}
              d={`M ${x} ${y} q 9 3.4 8 12`}
              fill="none"
              stroke={INK}
              strokeWidth={2.2}
              strokeLinecap="round"
            />,
          );
        }
        continue;
      }

      for (let b = 0; b < maxBeams; b += 1) {
        const y = levelY(b);
        // Only runs of columns that need this beam level get a beam there; mixed
        // values like eighth + two sixteenths therefore get a short second beam.
        let i = 0;
        while (i < entries.length) {
          if (entries[i].beams <= b) {
            i += 1;
            continue;
          }
          const start = i;
          while (i + 1 < entries.length && entries[i + 1].beams > b) i += 1;
          const end = i;
          if (end > start) {
            nodes.push(
              <line
                key={`beam-${ml.index}-${entries[start].ci}-${b}`}
                x1={entries[start].x}
                x2={entries[end].x + 0.5}
                y1={y}
                y2={y}
                stroke={INK}
                strokeWidth={2.4}
              />,
            );
          } else {
            // Partial beam pointing back toward the rest of the group.
            const x = entries[start].x;
            const dir = start > 0 ? -1 : 1;
            nodes.push(
              <line
                key={`stub-${ml.index}-${entries[start].ci}-${b}`}
                x1={x}
                x2={x + dir * 8}
                y1={y}
                y2={y}
                stroke={INK}
                strokeWidth={2.4}
              />,
            );
          }
          i += 1;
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

/** Links between notes: hammer-on, pull-off, slides and ties. A tie may run past a bar line. */
function LinkLayer({ score, system }: { score: Score; system: SystemLayout }) {
  const nodes: React.ReactNode[] = [];
  // Flatten the system's columns so a link can find its target in the next measure.
  const seq: { ml: MeasureLayout; ci: number; cl: ColumnLayout; col: Column }[] = [];
  for (const ml of system.measures) {
    const measure = score.measures[ml.index];
    if (!measure) continue;
    measure.columns.forEach((col, ci) => {
      const cl = ml.columns[ci];
      if (cl) seq.push({ ml, ci, cl, col });
    });
  }
  const firstMeasureIndex = system.measures[0]?.index ?? 0;
  const firstMeasureX = system.measures[0]?.x ?? MARGIN_X + CLEF_WIDTH;

  // A tie that continues from an earlier system is drawn only on the lower system,
  // as an arc entering from the left margin into its first note on the same string.
  for (let stringNo = 1; stringNo <= 6; stringNo += 1) {
    let prevNote: Note | null = null;
    for (let mi = firstMeasureIndex - 1; mi >= 0 && !prevNote; mi -= 1) {
      const measure = score.measures[mi];
      if (!measure) continue;
      for (let ci = measure.columns.length - 1; ci >= 0 && !prevNote; ci -= 1) {
        const found = measure.columns[ci].notes.find((x) => x.string === stringNo);
        if (found) prevNote = found;
      }
    }
    if (prevNote?.tech?.link !== 'tie') continue;
    let target: { cl: ColumnLayout; note: Note } | null = null;
    for (const item of seq) {
      const found = item.col.notes.find((x) => x.string === stringNo);
      if (found) {
        target = { cl: item.cl, note: found };
        break;
      }
    }
    if (!target) continue;
    const y = noteY(stringNo, system.y);
    const x1 = firstMeasureX;
    let x2 = target.cl.x - labelWidth(noteLabel(target.note)) / 2 - 2;
    if (x2 - x1 < 8) x2 = x1 + 8;
    nodes.push(
      <path
        key={`tie-in-${system.index}-${stringNo}`}
        d={`M ${x1} ${y - 4} Q ${(x1 + x2) / 2} ${y - 15} ${x2} ${y - 7}`}
        fill="none"
        stroke={INK}
        strokeWidth={1.1}
      />,
    );
  }

  seq.forEach((cur, idx) => {
    for (const n of cur.col.notes) {
      const link = n.tech?.link;
      if (!link) continue;
      const y = noteY(n.string, system.y);
      // The target is the next note on the same string anywhere later in the system,
      // so a slide or hammer/pull still shows when other strings sound in between.
      let target: { cl: ColumnLayout; note: Note } | null = null;
      for (let j = idx + 1; j < seq.length; j += 1) {
        const found = seq[j].col.notes.find((x) => x.string === n.string);
        if (found) {
          target = { cl: seq[j].cl, note: found };
          break;
        }
      }
      const dir = link === 'slideUp' ? 1 : -1;

      if (!target) continue;
      const a = cur.cl;
      const b = target.cl;
      const mid = (a.x + b.x) / 2;
      const wa = labelWidth(noteLabel(n));
      const wb = labelWidth(noteLabel(target.note));
      let x1 = a.x + wa / 2 + 2;
      let x2 = b.x - wb / 2 - 2;
      if (x2 - x1 < 8) {
        x1 = mid - 4;
        x2 = mid + 4;
      }
      if (link === 'tie') {
        nodes.push(
          <path
            key={`tie-${cur.ml.index}-${cur.ci}-${n.string}`}
            d={`M ${x1} ${y - 7} Q ${mid} ${y - 17} ${x2} ${y - 7}`}
            fill="none"
            stroke={INK}
            strokeWidth={1.1}
          />,
        );
      } else if (link === 'slideUp' || link === 'slideDown') {
        nodes.push(
          <line
            key={`sl-${cur.ml.index}-${cur.ci}-${n.string}`}
            x1={x1}
            y1={y + dir * 6}
            x2={x2}
            y2={y - dir * 6}
            stroke={INK}
            strokeWidth={1.1}
          />,
        );
      } else {
        nodes.push(
          <g key={`hp-${cur.ml.index}-${cur.ci}-${n.string}`}>
            <path
              d={`M ${x1} ${y - 7} Q ${mid} ${y - 12.5} ${x2} ${y - 7}`}
              fill="none"
              stroke={INK}
              strokeWidth={0.9}
              opacity={0.75}
            />
            <text
              x={mid}
              y={y - 15}
              fontFamily={MONO}
              fontSize={9}
              fill={INK}
              stroke="#ffffff"
              strokeWidth={2.6}
              paintOrder="stroke"
              textAnchor="middle"
            >
              {link === 'hammer' ? 'h' : 'p'}
            </text>
          </g>,
        );
      }
    }
  });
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

/** Left edge of a chord diagram grid, aligned with its anchor column. */
function chordLeft(ml: MeasureLayout, chord: ChordDiagram): number {
  const cl = ml.columns[Math.min(chord.column, ml.columns.length - 1)];
  if (!cl) return ml.x + 6;
  return Math.max(ml.x + 6, Math.min(ml.x + ml.width - 40, cl.x));
}

function ChordGlyph({ chord, left, staffTop }: { chord: ChordDiagram; left: number; staffTop: number }) {
  const width = 34;
  const height = 40;
  const gridTop = staffTop - 70;
  const step = width / 5;
  const base = chordBaseFret(chord.frets);
  const nodes: React.ReactNode[] = [];

  if (chord.name) {
    nodes.push(
      <text key="name" x={left + width / 2} y={gridTop - 17} fontFamily={SANS} fontSize={10.5} fontWeight={600} fill={INK} textAnchor="middle">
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
      // Left edge of the grid lines up with the column (the centre of the cursor box).
      const left = chordLeft(ml, chord);
      nodes.push(<ChordGlyph key={`chord-${ml.index}-${chord.id}`} chord={chord} left={left} staffTop={system.y} />);
    }
  }
  return <g className="chord-layer">{nodes}</g>;
}

/** Translucent boxes marking the mouse-drag selection (removed from PNG exports). */
function SelectionLayer({
  score,
  selection,
  system,
}: {
  score: Score;
  selection: ScoreSelection | null;
  system: SystemLayout;
}) {
  if (!selection) return null;
  const cmp = (a: SelectionPoint, b: SelectionPoint) => (a.m !== b.m ? a.m - b.m : a.c - b.c);
  const a = cmp(selection.from, selection.to) <= 0 ? selection.from : selection.to;
  const b = cmp(selection.from, selection.to) <= 0 ? selection.to : selection.from;
  const nodes: React.ReactNode[] = [];

  if (selection.kind === 'columns') {
    let left = Infinity;
    let right = -Infinity;
    for (const ml of system.measures) {
      if (ml.index < a.m || ml.index > b.m) continue;
      if (!score.measures[ml.index]) continue;
      ml.columns.forEach((cl, ci) => {
        if (ml.index === a.m && ci < a.c) return;
        if (ml.index === b.m && ci > b.c) return;
        left = Math.min(left, cl.x - cl.width / 2 - 1);
        right = Math.max(right, cl.x + cl.width / 2 + 1);
      });
    }
    if (left <= right) {
      nodes.push(
        <rect
          key="sel-columns"
          className="selection-box"
          x={left}
          y={system.y - 11}
          width={right - left}
          height={STAFF_HEIGHT + STEM_SPACE + 20}
          rx={4}
        />,
      );
    }
  } else {
    const gridTop = system.y - 70;
    for (const ml of system.measures) {
      if (ml.index < a.m || ml.index > b.m) continue;
      const measure = score.measures[ml.index];
      if (!measure?.chords?.length) continue;
      for (const chord of measure.chords) {
        if (ml.index === a.m && chord.column < a.c) continue;
        if (ml.index === b.m && chord.column > b.c) continue;
        const left = chordLeft(ml, chord);
        nodes.push(
          <rect
            key={`sel-chord-${ml.index}-${chord.id}`}
            className="selection-box"
            x={left - 4}
            y={gridTop - 25}
            width={42}
            height={69}
            rx={4}
          />,
        );
      }
    }
  }
  return <g className="selection-layer">{nodes}</g>;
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

export default function TabSvg({ score, layout, cursor, selection, playhead, svgRef, onCellClick, onSelect }: TabSvgProps) {
  const dragCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => dragCleanupRef.current?.(), []);

  const toSvgPoint = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const matrix = svg.getScreenCTM();
    if (!matrix) return null;
    return pt.matrixTransform(matrix.inverse());
  };

  /** Nearest existing column to a point in the score, preferring the closest system. */
  const pickColumn = (p: { x: number; y: number }): SelectionPoint | null => {
    if (layout.systems.length === 0) return null;
    let system = layout.systems[0];
    let bestBand = Infinity;
    for (const s of layout.systems) {
      const top = s.y - 20;
      const bottom = s.y + STAFF_HEIGHT + STEM_SPACE;
      const dist = p.y < top ? top - p.y : p.y > bottom ? p.y - bottom : 0;
      if (dist < bestBand) {
        bestBand = dist;
        system = s;
      }
    }
    let best: SelectionPoint | null = null;
    let bestDist = Infinity;
    let fallback: SelectionPoint | null = null;
    for (const ml of system.measures) {
      if (!score.measures[ml.index]) continue;
      if (!fallback) fallback = { m: ml.index, c: 0 };
      for (let ci = 0; ci < ml.columns.length; ci += 1) {
        const dist = Math.abs(p.x - ml.columns[ci].x);
        if (dist < bestDist) {
          bestDist = dist;
          best = { m: ml.index, c: ci };
        }
      }
    }
    return best ?? fallback;
  };

  /** Nearest chord diagram to a point in the score. */
  const pickChord = (p: { x: number; y: number }): SelectionPoint | null => {
    let best: SelectionPoint | null = null;
    let bestDist = Infinity;
    for (const system of layout.systems) {
      for (const ml of system.measures) {
        const measure = score.measures[ml.index];
        if (!measure?.chords?.length || ml.columns.length === 0) continue;
        for (const chord of measure.chords) {
          const cx = chordLeft(ml, chord) + 17;
          const cy = system.y - 50;
          const dist = Math.hypot(p.x - cx, (p.y - cy) * 0.6);
          if (dist < bestDist) {
            bestDist = dist;
            best = { m: ml.index, c: Math.max(0, Math.min(measure.columns.length - 1, chord.column)) };
          }
        }
      }
    }
    return best;
  };

  const startDrag = (
    mode: ScoreSelection['kind'],
    e: ReactPointerEvent<SVGRectElement>,
    anchor: SelectionPoint,
    onClick?: () => void,
  ) => {
    e.preventDefault();
    svgRef.current?.focus();
    dragCleanupRef.current?.();

    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;
    let lastKey = '';

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      dragCleanupRef.current = null;
    };
    const onMove = (ev: PointerEvent) => {
      if (!moved) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 4) return;
        moved = true;
      }
      const p = toSvgPoint(ev.clientX, ev.clientY);
      if (!p) return;
      const target = mode === 'columns' ? pickColumn(p) : pickChord(p);
      if (!target) return;
      const key = `${target.m}:${target.c}`;
      if (key === lastKey) return;
      lastKey = key;
      onSelect({ kind: mode, from: anchor, to: target });
    };
    const onUp = () => {
      cleanup();
      if (!moved) {
        onSelect(null);
        onClick?.();
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    dragCleanupRef.current = cleanup;
  };

  const handleStaffDown = (
    e: ReactPointerEvent<SVGRectElement>,
    m: number,
    c: number,
    staffTop: number,
  ) => {
    const p = toSvgPoint(e.clientX, e.clientY);
    if (!p) return;
    const s = Math.max(1, Math.min(6, Math.round((p.y - staffTop) / LINE_GAP) + 1));
    const fallback = Math.max(0, Math.min(c, (score.measures[m]?.columns.length ?? 1) - 1));
    const anchor = pickColumn(p) ?? { m, c: fallback };
    startDrag('columns', e, anchor, () => onCellClick(m, c, s));
  };

  const handleChordDown = (e: ReactPointerEvent<SVGRectElement>) => {
    const p = toSvgPoint(e.clientX, e.clientY);
    if (!p) return;
    // A plain click only moves the cursor when it lands on a chord grid.
    let hit: SelectionPoint | null = null;
    for (const system of layout.systems) {
      const gridTop = system.y - 70;
      if (p.y < gridTop - 27 || p.y > gridTop + 46) continue;
      for (const ml of system.measures) {
        const measure = score.measures[ml.index];
        if (!measure?.chords?.length || ml.columns.length === 0) continue;
        for (const chord of measure.chords) {
          const left = chordLeft(ml, chord);
          if (p.x >= left - 5 && p.x <= left + 39) {
            hit = { m: ml.index, c: Math.max(0, Math.min(measure.columns.length - 1, chord.column)) };
            break;
          }
        }
        if (hit) break;
      }
      if (hit) break;
    }
    const anchor = hit ?? pickChord(p);
    if (!anchor) return;
    // A click on a grid selects that chord (and moves the cursor to edit it); dragging selects a range.
    const onClick = hit
      ? () => {
          onCellClick(hit.m, hit.c, cursor?.s ?? 6);
          onSelect({ kind: 'chords', from: hit, to: hit });
        }
      : undefined;
    startDrag('chords', e, anchor, onClick);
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
  const playMeasure = playhead
    ? layout.systems.flatMap((s) => s.measures).find((ml) => ml.index === playhead.m)
    : undefined;
  const playCol = playMeasure?.columns[playhead?.c ?? -1];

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
        const hasChords = system.measures.some((ml) => (score.measures[ml.index]?.chords?.length ?? 0) > 0);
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
            <SelectionLayer score={score} selection={selection} system={system} />

            {/* Playback position during preview, stripped from PNG exports. */}
            {playCol && playMeasure && system.measures.some((ml) => ml.index === playMeasure.index) ? (
              <rect
                className="playhead"
                x={playCol.x - Math.max(14, playCol.width - 2) / 2}
                y={staffTop - 12}
                width={Math.max(14, playCol.width - 2)}
                height={STAFF_HEIGHT + STEM_SPACE + 14}
                rx={4}
                fill="rgba(5, 150, 105, 0.14)"
                stroke="#059669"
                strokeWidth={1.2}
                pointerEvents="none"
              />
            ) : null}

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
                  onPointerDown={(e) => handleStaffDown(e, ml.index, ci, staffTop)}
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
                    onPointerDown={(e) => handleStaffDown(e, ml.index, ml.columns.length, staffTop)}
                  />,
                );
              }
              return <g key={`hot-group-${ml.index}`}>{zones}</g>;
            })}

            {/* Drag in the chord strip to select chord diagrams instead of columns. */}
            {hasChords ? (
              <rect
                x={system.measures[0]?.x ?? MARGIN_X + CLEF_WIDTH}
                y={staffTop - CHORD_AREA - 10}
                width={rightEdge - (system.measures[0]?.x ?? MARGIN_X + CLEF_WIDTH)}
                height={CHORD_AREA - 7}
                fill="transparent"
                className="hit-rect"
                onPointerDown={handleChordDown}
              />
            ) : null}
          </g>
        );
      })}
    </svg>
  );
}
