import type { Column, Duration, Measure, Score } from '../model/types';

export const PAGE_WIDTH = 1040;
export const MARGIN_X = 42;
export const CLEF_WIDTH = 34;
/** Room reserved for the time signature after the TAB clef on the first system. */
export const TIME_SIG_WIDTH = 30;
export const LINE_GAP = 14;
export const STAFF_LINES = 6;
export const STAFF_HEIGHT = LINE_GAP * (STAFF_LINES - 1);
export const MEASURE_PAD = 14;
export const STEM_SPACE = 26;
/** Vertical gap between a system's beam baseline and the next staff. */
export const SYSTEM_GAP = 28;
/** Height reserved above a system that carries chord diagrams. */
export const CHORD_AREA = 88;

/** Natural column width for each duration when writing by hand. */
const BASE_WIDTH: Record<Duration, number> = { 1: 74, 2: 50, 4: 34, 8: 25, 16: 18, 32: 15 };

export function durUnits(duration: Duration, dotted?: boolean): number {
  return (4 / duration) * (dotted ? 1.5 : 1);
}

export function columnWidth(c: Column): number {
  let w = BASE_WIDTH[c.duration] ?? 20;
  if (c.dotted) w *= 1.3;
  for (const n of c.notes) {
    if (typeof n.fret === 'number' && n.fret >= 10) w += 3;
    if (n.tech?.ghost) w += 6;
    if (typeof n.tech?.harmonic === 'number') w += 10;
    if (n.tech?.vibrato) w += 4;
    if (typeof n.tech?.slideTo === 'number') {
      w += 15;
      if (n.tech.slideTo >= 10) w += 3;
    }
  }
  return w;
}

export function measureNaturalWidth(m: Measure): number {
  let w = MEASURE_PAD * 2;
  for (const c of m.columns) w += columnWidth(c);
  return Math.max(w, 60);
}

export interface ColumnLayout {
  index: number;
  /** Column center x */
  x: number;
  width: number;
}

export interface MeasureLayout {
  index: number;
  x: number;
  width: number;
  columns: ColumnLayout[];
}

export interface SystemLayout {
  index: number;
  /** Left edge of the staff area (at the TAB clef) */
  x: number;
  /** Top y of the staff */
  y: number;
  width: number;
  measures: MeasureLayout[];
}

export interface ScoreLayout {
  width: number;
  height: number;
  headerHeight: number;
  systems: SystemLayout[];
}

export interface LayoutOptions {
  measuresPerRow?: number;
}

export function layoutScore(score: Score, opts: LayoutOptions = {}): ScoreLayout {
  const hasTitle = !!(score.title || score.artist);
  const hasMetaExtra = !!(score.key?.trim() || (score.capo ?? 0) > 0);
  const headerHeight = (hasTitle ? 116 : 92) + (hasMetaExtra ? 18 : 0);
  const perRow = Math.max(1, Math.min(8, opts.measuresPerRow ?? 4));
  const contentRight = PAGE_WIDTH - MARGIN_X;

  const systems: SystemLayout[] = [];
  let si = 0;
  let y = headerHeight;

  for (let start = 0; start < score.measures.length; start += perRow) {
    const slice = score.measures.slice(start, start + perRow);
    const hasChords = slice.some((m) => (m.chords?.length ?? 0) > 0);
    if (hasChords) y += CHORD_AREA;

    // The first system reserves room for the time signature, the rest start at the clef.
    const contentLeft = MARGIN_X + CLEF_WIDTH + (si === 0 ? TIME_SIG_WIDTH : 0);
    const avail = contentRight - contentLeft;
    // Equal-width measures per system, so the page is justified like the reference tab.
    const targetWidth = avail / slice.length;

    let x = contentLeft;
    const measures: MeasureLayout[] = [];
    slice.forEach((m, i) => {
      const naturalInner = Math.max(1, measureNaturalWidth(m) - MEASURE_PAD * 2);
      const inner = Math.max(30, targetWidth - MEASURE_PAD * 2);
      const scale = inner / naturalInner;
      const columns: ColumnLayout[] = [];
      let cx = x + MEASURE_PAD;
      for (const c of m.columns) {
        const cw = columnWidth(c) * scale;
        columns.push({ index: columns.length, x: cx + cw / 2, width: cw });
        cx += cw;
      }
      measures.push({ index: start + i, x, width: targetWidth, columns });
      x += targetWidth;
    });

    systems.push({ index: si, x: MARGIN_X, y, width: x, measures });
    y += STAFF_HEIGHT + STEM_SPACE + SYSTEM_GAP;
    si += 1;
  }

  const last = systems[systems.length - 1];
  const height = last ? last.y + STAFF_HEIGHT + STEM_SPACE + 48 : headerHeight + 160;
  return { width: PAGE_WIDTH, height, headerHeight, systems };
}

export interface StemGroup {
  colIndices: number[];
  beams: number;
  /** Beam count for each column, parallel to `colIndices` (1 = eighth, 2 = sixteenth, 3 = 32nd). */
  colBeams: number[];
}

function beamCount(duration: Duration): number {
  return duration === 8 ? 1 : duration === 16 ? 2 : 3;
}

/** Group stems/beams by beat: columns shorter than a quarter note are beamed together. */
export function stemGroups(measure: Measure, beatUnit: number): StemGroup[] {
  const groups: StemGroup[] = [];
  let start = 0;
  let i = 0;

  while (i < measure.columns.length) {
    const c = measure.columns[i];
    const units = durUnits(c.duration, c.dotted);
    if (c.duration >= 8 && c.notes.length > 0) {
      const beat = Math.floor(start / beatUnit + 1e-6);
      const indices = [i];
      const colBeams = [beamCount(c.duration)];
      let beams = colBeams[0];
      let pos = start + units;
      let j = i + 1;
      while (j < measure.columns.length) {
        const n = measure.columns[j];
        if (n.duration < 8 || n.notes.length === 0) break;
        const nextBeat = Math.floor(pos / beatUnit + 1e-6);
        if (nextBeat !== beat) break;
        indices.push(j);
        const count = beamCount(n.duration);
        colBeams.push(count);
        beams = Math.max(beams, count);
        pos += durUnits(n.duration, n.dotted);
        j += 1;
      }
      groups.push({ colIndices: indices, beams, colBeams });
      i = j;
      start = pos;
      continue;
    }
    start += units;
    i += 1;
  }
  return groups;
}
