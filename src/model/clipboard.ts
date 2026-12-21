import type {
  ChordDiagram,
  Column,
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

export type ScoreClipboard =
  | { kind: 'columns'; columns: Column[]; chords: CopiedChord[] }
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

  const picked: Column[] = [];
  for (let mi = a.m; mi <= b.m; mi += 1) {
    const measure = score.measures[mi];
    if (!measure) continue;
    const first = mi === a.m ? Math.max(0, a.c) : 0;
    const last = mi === b.m ? Math.min(measure.columns.length - 1, b.c) : measure.columns.length - 1;
    for (let ci = first; ci <= last; ci += 1) picked.push(cloneColumn(measure.columns[ci]));
  }
  if (picked.length === 0) return null;

  const startIndex = measureStart(score, a.m) + Math.max(0, a.c);
  const endIndex = startIndex + picked.length;
  const chords: CopiedChord[] = [];
  for (let mi = a.m; mi <= b.m; mi += 1) {
    const measure = score.measures[mi];
    if (!measure) continue;
    const base = measureStart(score, mi);
    for (const chord of measure.chords ?? []) {
      const index = base + chord.column;
      if (index >= startIndex && index < endIndex) {
        chords.push({ offset: index - startIndex, name: chord.name, frets: [...chord.frets] });
      }
    }
  }
  return { kind: 'columns', columns: picked, chords: chords.sort((x, y) => x.offset - y.offset) };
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

/** Paste a clipboard block at the cursor. Pasted columns are inserted before the cursor column. */
export function pasteClipboard(
  score: Score,
  clip: ScoreClipboard,
  at: SelectionPoint,
): PasteResult | null {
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

  if (clip.columns.length === 0) return null;
  const insertAt = Math.max(0, Math.min(at.c, measure.columns.length));
  const inserted = clip.columns.map(cloneColumn);
  const columns = [
    ...measure.columns.slice(0, insertAt),
    ...inserted,
    ...measure.columns.slice(insertAt),
  ];
  const shifted: ChordDiagram[] = (measure.chords ?? []).map((chord) =>
    chord.column >= insertAt ? { ...chord, column: chord.column + inserted.length } : chord,
  );
  const pastedChords: ChordDiagram[] = clip.chords.map((copied) => ({
    id: uid(),
    name: copied.name,
    frets: [...copied.frets],
    column: Math.max(0, Math.min(columns.length - 1, insertAt + copied.offset)),
  }));
  const taken = new Set(pastedChords.map((chord) => chord.column));
  const chords = shifted.filter((chord) => !taken.has(chord.column)).concat(pastedChords);
  chords.sort((x, y) => x.column - y.column);
  measures[at.m] = { ...measure, columns, ...(chords.length > 0 ? { chords } : {}) };
  return {
    score: { ...score, measures },
    selection: {
      kind: 'columns',
      from: { m: at.m, c: insertAt },
      to: { m: at.m, c: insertAt + inserted.length - 1 },
    },
  };
}
