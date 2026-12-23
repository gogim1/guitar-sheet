import type {
  ChordDiagram,
  Column,
  Measure,
  Note,
  Score,
  ScoreSelection,
  SelectionPoint,
} from './types';
import { uid } from './score';

export interface CopiedChord {
  /** Column offset from the start of the copied block. */
  offset: number;
  name: string;
  frets: (number | 'x')[];
}

/** One source measure's slice of a copied column range, with chords relative to its first column. */
export interface CopiedMeasure {
  columns: Column[];
  chords: CopiedChord[];
}

export type ScoreClipboard =
  | {
      kind: 'columns';
      columns: Column[];
      chords: CopiedChord[];
      groups: CopiedMeasure[];
      /** True when the copied range started and ended on measure boundaries. */
      fullMeasures: boolean;
    }
  | { kind: 'chords'; chords: CopiedChord[] };

export interface PasteResult {
  score: Score;
  selection: ScoreSelection;
}

function comparePoints(a: SelectionPoint, b: SelectionPoint): number {
  if (a.m !== b.m) return a.m - b.m;
  return a.c - b.c;
}

function ordered(selection: ScoreSelection): [SelectionPoint, SelectionPoint] {
  return comparePoints(selection.from, selection.to) <= 0
    ? [selection.from, selection.to]
    : [selection.to, selection.from];
}

/** Number of columns in all measures before `mi`; used to compare positions across bars. */
function measureStart(score: Score, mi: number): number {
  let total = 0;
  for (let i = 0; i < mi && i < score.measures.length; i += 1) total += score.measures[i].columns.length;
  return total;
}

function cloneColumn(column: Column): Column {
  const notes: Note[] = column.notes.map((note) =>
    note.tech ? { ...note, tech: { ...note.tech } } : { ...note },
  );
  return { ...column, notes };
}

/** Snapshot the selected columns (with their chords) or chord diagrams. */
export function copySelection(score: Score, selection: ScoreSelection): ScoreClipboard | null {
  const [a, b] = ordered(selection);

  if (selection.kind === 'chords') {
    const items: { index: number; name: string; frets: (number | 'x')[] }[] = [];
    for (let mi = a.m; mi <= b.m; mi += 1) {
      const measure = score.measures[mi];
      if (!measure) continue;
      const base = measureStart(score, mi);
      for (const chord of measure.chords ?? []) {
        if (mi === a.m && chord.column < a.c) continue;
        if (mi === b.m && chord.column > b.c) continue;
        items.push({ index: base + chord.column, name: chord.name, frets: [...chord.frets] });
      }
    }
    if (items.length === 0) return null;
    const base = Math.min(...items.map((item) => item.index));
    return {
      kind: 'chords',
      chords: items
        .map((item) => ({ offset: item.index - base, name: item.name, frets: item.frets }))
        .sort((x, y) => x.offset - y.offset),
    };
  }

  const lastMeasure = score.measures[b.m];
  const lastCol = lastMeasure ? lastMeasure.columns.length - 1 : -1;
  const fullMeasures = a.c === 0 && lastCol >= 0 && b.c === lastCol;

  const picked: Column[] = [];
  const groups: CopiedMeasure[] = [];
  for (let mi = a.m; mi <= b.m; mi += 1) {
    const measure = score.measures[mi];
    if (!measure) continue;
    const first = mi === a.m ? Math.max(0, a.c) : 0;
    const last = mi === b.m ? Math.min(measure.columns.length - 1, b.c) : measure.columns.length - 1;
    const groupColumns: Column[] = [];
    if (first <= last) {
      for (let ci = first; ci <= last; ci += 1) groupColumns.push(cloneColumn(measure.columns[ci]));
    }
    if (groupColumns.length === 0 && !fullMeasures) continue;
    const groupChords: CopiedChord[] = [];
    for (const chord of measure.chords ?? []) {
      if (chord.column >= first && chord.column <= last) {
        groupChords.push({ offset: chord.column - first, name: chord.name, frets: [...chord.frets] });
      }
    }
    groupChords.sort((x, y) => x.offset - y.offset);
    groups.push({ columns: groupColumns, chords: groupChords });
    picked.push(...groupColumns);
  }
  if (picked.length === 0) return null;

  const chords: CopiedChord[] = [];
  let baseOffset = 0;
  for (const group of groups) {
    for (const chord of group.chords) {
      chords.push({ offset: baseOffset + chord.offset, name: chord.name, frets: [...chord.frets] });
    }
    baseOffset += group.columns.length;
  }
  return {
    kind: 'columns',
    columns: picked,
    chords: chords.sort((x, y) => x.offset - y.offset),
    groups,
    fullMeasures,
  };
}

/** Delete every selected column (with its chords) or chord diagram; null when nothing was removed. */
export function deleteSelection(score: Score, selection: ScoreSelection): Score | null {
  const [a, b] = ordered(selection);
  const measures = score.measures.slice();
  let changed = false;

  if (selection.kind === 'chords') {
    for (let mi = a.m; mi <= b.m; mi += 1) {
      const measure = measures[mi];
      if (!measure?.chords?.length) continue;
      const chords = measure.chords.filter(
        (chord) => !((mi > a.m || chord.column >= a.c) && (mi < b.m || chord.column <= b.c)),
      );
      if (chords.length === measure.chords.length) continue;
      changed = true;
      if (chords.length > 0) {
        measures[mi] = { ...measure, chords };
      } else {
        const next = { ...measure };
        delete next.chords;
        measures[mi] = next;
      }
    }
    return changed ? { ...score, measures } : null;
  }

  for (let mi = a.m; mi <= b.m; mi += 1) {
    const measure = measures[mi];
    if (!measure) continue;
    const first = mi === a.m ? Math.max(0, a.c) : 0;
    const last = mi === b.m ? Math.min(measure.columns.length - 1, b.c) : measure.columns.length - 1;
    if (last < first) continue;
    const count = last - first + 1;
    const columns = [...measure.columns.slice(0, first), ...measure.columns.slice(last + 1)];
    const chords = measure.chords
      ?.filter((chord) => chord.column < first || chord.column > last)
      .map((chord) => (chord.column > last ? { ...chord, column: chord.column - count } : chord));
    const next = { ...measure, columns };
    if (chords && chords.length > 0) next.chords = chords;
    else delete next.chords;
    measures[mi] = next;
    changed = true;
  }
  return changed ? { ...score, measures } : null;
}

function insertColumns(
  score: Score,
  measureIndex: number,
  insertAtRaw: number,
  blockColumns: Column[],
  blockChords: CopiedChord[],
): PasteResult | null {
  const measure = score.measures[measureIndex];
  if (!measure || blockColumns.length === 0) return null;
  const measures = score.measures.slice();
  const insertAt = Math.max(0, Math.min(insertAtRaw, measure.columns.length));
  const inserted = blockColumns.map(cloneColumn);
  const columns = [
    ...measure.columns.slice(0, insertAt),
    ...inserted,
    ...measure.columns.slice(insertAt),
  ];
  const shifted: ChordDiagram[] = (measure.chords ?? []).map((chord) =>
    chord.column >= insertAt ? { ...chord, column: chord.column + inserted.length } : chord,
  );
  const pastedChords: ChordDiagram[] = blockChords.map((copied) => ({
    id: uid(),
    name: copied.name,
    frets: [...copied.frets],
    column: Math.max(0, Math.min(columns.length - 1, insertAt + copied.offset)),
  }));
  const taken = new Set(pastedChords.map((chord) => chord.column));
  const chords = shifted.filter((chord) => !taken.has(chord.column)).concat(pastedChords);
  chords.sort((x, y) => x.column - y.column);
  const next = { ...measure, columns };
  if (chords.length > 0) next.chords = chords;
  else delete next.chords;
  measures[measureIndex] = next;
  return {
    score: { ...score, measures },
    selection: {
      kind: 'columns',
      from: { m: measureIndex, c: insertAt },
      to: { m: measureIndex, c: insertAt + inserted.length - 1 },
    },
  };
}

function coversFullMeasures(score: Score, a: SelectionPoint, b: SelectionPoint): boolean {
  if (a.c !== 0 || a.m > b.m) return false;
  const last = score.measures[b.m];
  if (!last) return false;
  return last.columns.length > 0 && b.c === last.columns.length - 1;
}

function measureFromCopied(group: CopiedMeasure): Measure {
  const columns = group.columns.map(cloneColumn);
  const measure: Measure = { id: uid(), columns };
  if (columns.length > 0 && group.chords.length > 0) {
    const lastCol = columns.length - 1;
    measure.chords = group.chords
      .map((copied) => ({
        id: uid(),
        name: copied.name,
        frets: [...copied.frets],
        column: Math.max(0, Math.min(lastCol, copied.offset)),
      }))
      .sort((x, y) => x.column - y.column);
  }
  return measure;
}

function replaceColumns(
  score: Score,
  clip: Extract<ScoreClipboard, { kind: 'columns' }>,
  selection: ScoreSelection,
): PasteResult | null {
  const [a, b] = ordered(selection);
  if (clip.fullMeasures && coversFullMeasures(score, a, b)) {
    if (clip.groups.length === 0) return null;
    const replacement = clip.groups.map(measureFromCopied);
    const measures = [
      ...score.measures.slice(0, a.m),
      ...replacement,
      ...score.measures.slice(b.m + 1),
    ];
    const last = replacement[replacement.length - 1];
    return {
      score: { ...score, measures },
      selection: {
        kind: 'columns',
        from: { m: a.m, c: 0 },
        to: { m: a.m + replacement.length - 1, c: Math.max(0, last.columns.length - 1) },
      },
    };
  }

  const cut = deleteSelection(score, selection);
  if (!cut) return null;
  const measure = cut.measures[a.m];
  if (!measure) return null;
  const insertAt = Math.max(0, Math.min(a.c, measure.columns.length));
  return insertColumns(cut, a.m, insertAt, clip.columns, clip.chords);
}

/**
 * Paste a clipboard block. With a column selection, the copied columns replace the selected
 * columns (or whole measures when both ranges align to measure boundaries); otherwise paste
 * inserts before the cursor column.
 */
export function pasteClipboard(
  score: Score,
  clip: ScoreClipboard,
  at: SelectionPoint,
  selection: ScoreSelection | null = null,
): PasteResult | null {
  if (clip.kind === 'columns' && selection?.kind === 'columns') {
    return replaceColumns(score, clip, selection);
  }
  const measure = score.measures[at.m];
  if (!measure) return null;
  const measures = score.measures.slice();

  if (clip.kind === 'chords') {
    if (clip.chords.length === 0 || measure.columns.length === 0) return null;
    const lastCol = measure.columns.length - 1;
    const target = Math.max(0, Math.min(at.c, lastCol));
    const pasted: ChordDiagram[] = clip.chords.map((copied) => ({
      id: uid(),
      name: copied.name,
      frets: [...copied.frets],
      column: Math.max(0, Math.min(lastCol, target + copied.offset)),
    }));
    // One chord per column: keep the last pasted shape when offsets collide.
    const byColumn = new Map<number, ChordDiagram>();
    for (const chord of pasted) byColumn.set(chord.column, chord);
    const taken = new Set(byColumn.keys());
    const chords = (measure.chords ?? []).filter((c) => !taken.has(c.column)).concat([...byColumn.values()]);
    chords.sort((x, y) => x.column - y.column);
    measures[at.m] = { ...measure, chords };
    const columns = [...byColumn.keys()];
    return {
      score: { ...score, measures },
      selection: {
        kind: 'chords',
        from: { m: at.m, c: Math.min(...columns) },
        to: { m: at.m, c: Math.max(...columns) },
      },
    };
  }

  return insertColumns(score, at.m, at.c, clip.columns, clip.chords);
}
