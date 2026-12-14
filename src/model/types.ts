export type Duration = 1 | 2 | 4 | 8 | 16 | 32;

export type LinkType = 'hammer' | 'pull' | 'slideUp' | 'slideDown' | 'tie';

/** Playing technique on a single note. `link` connects it to the next note on the same string. */
export interface NoteTech {
  vibrato?: boolean;
  bend?: boolean;
  harmonic?: number | 'natural';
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
  notes: Note[];
}

export interface Measure {
  id: string;
  columns: Column[];
}

export interface Score {
  version: 1;
  title: string;
  artist: string;
  tempo: number;
  timeNum: number;
  timeDen: number;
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
