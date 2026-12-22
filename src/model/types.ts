export type Duration = 1 | 2 | 4 | 8 | 16 | 32;

export type LinkType = 'hammer' | 'pull' | 'slideUp' | 'slideDown' | 'tie';

/** Playing technique on a single note. `link` connects it to the next note on the same string. */
export interface NoteTech {
  vibrato?: boolean;
  bend?: boolean;
  harmonic?: number | 'natural';
  /** Quick slide ornament: pluck `fret` once, then glide to this fret on the same string. */
  slideTo?: number;
  dead?: boolean;
  ghost?: boolean;
  link?: LinkType;
}

export interface Note {
  /** 1 = high e string ... 6 = low E string */
  string: number;
  fret: number | 'x';
  tech?: NoteTech;
}

export interface Column {
  duration: Duration;
  dotted?: boolean;
  rest?: boolean;
  /** Rolled chord: a wavy up-arrow is drawn left of the note stack. */
  arpeggio?: boolean;
  notes: Note[];
}

/** Chord grid printed above the staff. */
export interface ChordDiagram {
  id: string;
  /** Name shown above the grid, e.g. "Am7" (may be empty). */
  name: string;
  /** Frets for strings 6..1 (low E to high e); 'x' = muted, 0 = open. */
  frets: (number | 'x')[];
  /** Column index in the measure the grid is placed above. */
  column: number;
}

export interface Measure {
  id: string;
  columns: Column[];
  /** Chord grids shown above this measure, sorted by column. */
  chords?: ChordDiagram[];
}

export interface Score {
  version: 1;
  title: string;
  artist: string;
  tempo: number;
  timeNum: number;
  timeDen: number;
  /** Capo fret (0 = none), printed in the score header. */
  capo?: number;
  /** Key printed in the score header, e.g. "C" or "Am". */
  key?: string;
  measures: Measure[];
}

export interface Cursor {
  /** Measure index */
  m: number;
  /** Column index */
  c: number;
  /** String number 1..6 */
  s: number;
}

/** A position in the score's reading order: measure plus column. */
export interface SelectionPoint {
  m: number;
  c: number;
}

/** A rectangle-like selection of columns or chord diagrams. */
export interface ScoreSelection {
  kind: 'columns' | 'chords';
  from: SelectionPoint;
  to: SelectionPoint;
}
