export type Duration = 1 | 2 | 4 | 8 | 16 | 32;

export type LinkType = 'hammer' | 'pull' | 'slideUp' | 'slideDown' | 'tie';

/** 单个音上的演奏技巧。link 表示与下一列同弦音之间的连接关系 */
export interface NoteTech {
  vibrato?: boolean;
  bend?: boolean;
  harmonic?: number | 'natural';
  dead?: boolean;
  ghost?: boolean;
  link?: LinkType;
}

export interface Note {
  /** 1 = 高音 e 弦 ... 6 = 低音 E 弦 */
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
  /** 小节下标 */
  m: number;
  /** 列下标 */
  c: number;
  /** 弦号 1..6 */
  s: number;
}
