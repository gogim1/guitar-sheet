import type { Column, Duration, Measure, Score } from './types';

export const STRING_LABELS = ['e', 'B', 'G', 'D', 'A', 'E'];

/** Open-string MIDI pitches: string 1 (high e4) ... string 6 (low E2) */
export const OPEN_MIDI = [64, 59, 55, 50, 45, 40];

let seq = 0;
export function uid(): string {
  seq += 1;
  return `m${Date.now().toString(36)}${seq.toString(36)}`;
}

export function emptyColumn(duration: Duration = 4, dotted = false): Column {
  return { duration, dotted, rest: true, notes: [] };
}

export function emptyMeasure(columns: Column[] = []): Measure {
  return { id: uid(), columns };
}

/** Build a full measure of rests for the given time signature. */
export function restMeasure(timeNum: number, timeDen: number, duration: Duration = 8, dotted = false): Measure {
  const total = timeNum * (4 / timeDen);
  const unit = (4 / duration) * (dotted ? 1.5 : 1);
  const count = Math.max(1, Math.round(total / unit));
  return emptyMeasure(Array.from({ length: count }, () => emptyColumn(duration, dotted)));
}

/** Frets for strings 6..1 (low E to high e); 'x' = muted, 0 = open. */
export type FretList = (number | 'x')[];

/** Lowest fret shown in a chord grid: the nut for open-position shapes, otherwise the lowest fretted note. */
export function chordBaseFret(frets: FretList): number {
  const nums = frets.filter((f): f is number => typeof f === 'number' && f > 0);
  if (nums.length === 0) return 1;
  return Math.max(...nums) <= 4 ? 1 : Math.min(...nums);
}

export function defaultScore(): Score {
  return {
    version: 1,
    title: '',
    artist: '',
    tempo: 90,
    timeNum: 4,
    timeDen: 4,
    capo: 0,
    key: '',
    measures: [restMeasure(4, 4, 8), restMeasure(4, 4, 8)],
  };
}

/** Sample score: a short fingerstyle arpeggio study. */
export const SAMPLE_DSL = `# Sample score — paste it into the text box below and tweak
title: Fingerstyle Study No.1
artist: Tab Sheet
tempo: 84
time: 4/4
capo: 2
key: C

| e:6-0 3-0 2-0 1-0 e:5-2 2-0 1-0 3-0 |
| e:6-0 4-2 3-0 2-0 e:1-0 2-0 3-0 4-2 |
| s:6-0 s:3-0h s:3-2 s:2-0 s:1-0 s:2-0 s:3-2~ s:1-0 |
| q:5-3+4-2+3-0+2-1+1-0 q:5-3+4-2+3-0+2-1+1-0 q:6-0+3-0+2-0+1-0 q:6-0+3-0+2-0+1-0 |
| q:6-0t+3-0+2-0+1-0^ q:6-0+3-0+2-0+1-0 q:5-3+4-2+3-0+2-1+1-0 q:5-3+4-2+3-0+2-1+1-0 |
| e:6-0 3-0 2-0 1-0 e:2-(3) 1-0 2-0 3-0 |
| s:1-0 s:1-2/ s:1-4 s:1-2 s:1-0 s:1-2/ s:1-4 s:2-5b |
| q:1-12<12> q:1-12<12> q:1-x+2-x q:6-0+3-0+2-0+1-0 |

chords:
1.1 C x,3,2,0,1,0
2.1 Am x,0,2,2,1,0
3.1 F 1,3,3,2,1,1
4.1 G 3,2,0,0,0,3
`;
