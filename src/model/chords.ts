/**
 * Guitar chord shapes and reverse chord recognition for the chord panel.
 *
 * Shapes are listed from the low E string to the high e string, matching the
 * `chords:` block of the DSL. Open-position chords (including every fingering
 * on the common "chords by key" chart) come from an explicit table; everything
 * else is built from a movable E-shape or A-shape barre chord at the lowest
 * fret on the neck. `identifyChord` reverses the lookup so frets typed by hand
 * can fill in a missing chord name.
 */

type Shape = (number | 'x')[];

type Quality =
  | 'maj'
  | 'm'
  | '7'
  | 'm7'
  | 'maj7'
  | 'm9'
  | 'maj9'
  | '9'
  | 'sus2'
  | 'sus4'
  | '6'
  | 'm6'
  | 'add9'
  | '5'
  | 'dim'
  | 'dim7'
  | 'aug'
  | 'm7b5'
  | '7sus4';

/** Open-position favourites and the chart fingerings that are easier than a barre. */
const OPEN: Partial<Record<number, Partial<Record<Quality, Shape>>>> = {
  0: {
    maj: ['x', 3, 2, 0, 1, 0],
    '7': ['x', 3, 2, 3, 1, 0],
    maj7: ['x', 3, 2, 0, 0, 0],
    sus2: ['x', 3, 0, 0, 3, 3],
    sus4: ['x', 3, 3, 0, 1, 1],
    '6': ['x', 3, 2, 2, 1, 0],
    add9: ['x', 3, 2, 0, 3, 3],
    '9': ['x', 3, 2, 3, 3, 3],
  },
  1: {
    m: ['x', 4, 6, 6, 5, 4],
  },
  2: {
    maj: ['x', 'x', 0, 2, 3, 2],
    m: ['x', 'x', 0, 2, 3, 1],
    '7': ['x', 'x', 0, 2, 1, 2],
    m7: ['x', 'x', 0, 2, 1, 1],
    maj7: ['x', 'x', 0, 2, 2, 2],
    sus2: ['x', 'x', 0, 2, 3, 0],
    sus4: ['x', 'x', 0, 2, 3, 3],
    '6': ['x', 'x', 0, 2, 0, 2],
    m6: ['x', 'x', 0, 2, 0, 1],
    add9: ['x', 5, 4, 2, 3, 0],
    '9': ['x', 5, 4, 5, 3, 0],
  },
  3: {
    m: ['x', 6, 8, 8, 7, 6],
  },
  4: {
    maj: [0, 2, 2, 1, 0, 0],
    m: [0, 2, 2, 0, 0, 0],
    '7': [0, 2, 0, 1, 0, 0],
    m7: [0, 2, 0, 0, 0, 0],
    maj7: [0, 2, 1, 1, 0, 0],
    sus2: [0, 2, 4, 4, 0, 0],
    sus4: [0, 2, 2, 2, 0, 0],
    '6': [0, 2, 2, 1, 2, 0],
    m6: [0, 2, 2, 0, 2, 0],
    add9: [0, 2, 4, 1, 0, 0],
    '9': [0, 2, 0, 1, 0, 2],
    m9: [0, 2, 0, 0, 0, 2],
    maj9: [0, 2, 1, 1, 0, 2],
  },
  5: {
    maj: [1, 3, 3, 2, 1, 1],
    maj7: ['x', 'x', 3, 2, 1, 0],
    sus2: [1, 3, 3, 0, 1, 1],
  },
  6: {
    maj: [2, 4, 4, 3, 2, 2],
    m: [2, 4, 4, 2, 2, 2],
    '7': [2, 4, 2, 3, 2, 2],
    sus2: ['x', 'x', 4, 6, 7, 4],
  },
  7: {
    maj: [3, 2, 0, 0, 0, 3],
    m: [3, 5, 5, 3, 3, 3],
    '7': [3, 2, 0, 0, 0, 1],
    maj7: [3, 2, 0, 0, 0, 2],
    sus2: [3, 0, 0, 0, 3, 3],
    sus4: [3, 3, 0, 0, 1, 3],
    '6': [3, 2, 0, 0, 0, 0],
    add9: [3, 2, 0, 2, 0, 3],
    '9': [3, 2, 0, 2, 0, 1],
  },
  8: {
    m: [4, 6, 6, 4, 4, 4],
  },
  9: {
    maj: ['x', 0, 2, 2, 2, 0],
    m: ['x', 0, 2, 2, 1, 0],
    '7': ['x', 0, 2, 0, 2, 0],
  },
  10: {
    maj: ['x', 1, 3, 3, 3, 1],
  },
  11: {
    maj: ['x', 2, 4, 4, 4, 2],
    m: ['x', 2, 4, 4, 3, 2],
    '7': ['x', 2, 1, 2, 0, 2],
  },
};

/** Movable shapes rooted on the low E string; index 0 = open position. */
const E_SHAPES: Record<Quality, Shape> = {
  maj: [0, 2, 2, 1, 0, 0],
  m: [0, 2, 2, 0, 0, 0],
  '7': [0, 2, 0, 1, 0, 0],
  m7: [0, 2, 0, 0, 0, 0],
  maj7: [0, 2, 1, 1, 0, 0],
  m9: [0, 2, 0, 0, 0, 2],
  maj9: [0, 2, 1, 1, 0, 2],
  '9': [0, 2, 0, 1, 0, 2],
  sus2: [0, 2, 4, 4, 0, 0],
  sus4: [0, 2, 2, 2, 0, 0],
  '6': [0, 2, 2, 1, 2, 0],
  m6: [0, 2, 2, 0, 2, 0],
  add9: [0, 2, 2, 1, 0, 2],
  '5': [0, 2, 2, 'x', 'x', 'x'],
  dim: [0, 1, 2, 0, 'x', 'x'],
  dim7: [0, 1, 2, 0, 2, 0],
  aug: [0, 3, 2, 1, 1, 0],
  m7b5: [0, 1, 0, 0, 3, 3],
  '7sus4': [0, 2, 0, 2, 0, 0],
};

/** Movable shapes rooted on the A string; the low E string stays muted. */
const A_SHAPES: Record<Quality, Shape> = {
  maj: ['x', 0, 2, 2, 2, 0],
  m: ['x', 0, 2, 2, 1, 0],
  '7': ['x', 0, 2, 0, 2, 0],
  m7: ['x', 0, 2, 0, 1, 0],
  maj7: ['x', 0, 2, 1, 2, 0],
  m9: ['x', 0, 2, 4, 1, 3],
  maj9: ['x', 0, 2, 4, 2, 4],
  '9': ['x', 0, 2, 4, 2, 3],
  sus2: ['x', 0, 2, 2, 0, 0],
  sus4: ['x', 0, 2, 2, 3, 0],
  '6': ['x', 0, 2, 2, 2, 2],
  m6: ['x', 0, 2, 2, 1, 2],
  add9: ['x', 0, 2, 4, 2, 0],
  '5': ['x', 0, 2, 2, 'x', 'x'],
  dim: ['x', 0, 1, 2, 1, 'x'],
  dim7: ['x', 0, 1, 2, 1, 2],
  aug: ['x', 0, 3, 2, 2, 1],
  m7b5: ['x', 0, 1, 2, 1, 3],
  '7sus4': ['x', 0, 2, 0, 3, 0],
};

const BASE_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Preferred display spelling for each pitch class: sharps except Bb, matching the chart. */
const PC_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

const QUALITY_SUFFIX: Record<Quality, string> = {
  maj: '',
  m: 'm',
  '7': '7',
  m7: 'm7',
  maj7: 'maj7',
  m9: 'm9',
  maj9: 'maj9',
  '9': '9',
  sus2: 'sus2',
  sus4: 'sus4',
  '6': '6',
  m6: 'm6',
  add9: 'add9',
  '5': '5',
  dim: 'dim',
  dim7: 'dim7',
  aug: 'aug',
  m7b5: 'm7b5',
  '7sus4': '7sus4',
};

const QUALITY_ORDER: Quality[] = [
  'maj',
  'm',
  '7',
  'm7',
  'maj7',
  'sus2',
  'sus4',
  '6',
  'm6',
  'add9',
  'm9',
  'maj9',
  '9',
  '5',
  'dim',
  'dim7',
  'aug',
  'm7b5',
  '7sus4',
];

function parseQuality(raw: string): Quality | null {
  const trimmed = raw.trim();
  // Uppercase M means major, while lowercase m means minor.
  if (trimmed === 'M') return 'maj';
  if (trimmed === 'M7') return 'maj7';

  const q = trimmed.toLowerCase();
  switch (q) {
    case '':
    case 'maj':
    case 'major':
      return 'maj';
    case 'm':
    case 'min':
    case 'minor':
      return 'm';
    case '7':
    case 'dom7':
      return '7';
    case 'm7':
    case 'min7':
    case 'minor7':
      return 'm7';
    case 'maj7':
    case 'ma7':
      return 'maj7';
    case 'm9':
    case 'min9':
      return 'm9';
    case 'maj9':
    case 'ma9':
      return 'maj9';
    case '9':
    case 'dom9':
      return '9';
    case 'sus2':
      return 'sus2';
    case 'sus4':
    case 'sus':
      return 'sus4';
    case '6':
    case 'maj6':
      return '6';
    case 'm6':
    case 'min6':
      return 'm6';
    case 'add9':
    case 'add2':
      return 'add9';
    case '5':
    case 'power':
      return '5';
    case 'dim':
    case 'o':
    case '°':
      return 'dim';
    case 'dim7':
    case 'o7':
    case '°7':
      return 'dim7';
    case 'aug':
    case '+':
    case '+5':
      return 'aug';
    case 'm7b5':
    case 'm7-5':
    case 'min7b5':
    case 'ø':
    case 'ø7':
      return 'm7b5';
    case '7sus4':
    case '7sus':
      return '7sus4';
    default:
      return null;
  }
}

function transpose(shape: Shape, fret: number): Shape {
  return shape.map((value) => (value === 'x' ? 'x' : value + fret));
}

/**
 * Look up a standard six-string fingering for a chord name such as "Am7" or
 * "F#sus4". Returns null for names that are not in the library, so callers can
 * leave whatever the user typed manually untouched.
 */
export function lookupChordFrets(name: string): (number | 'x')[] | null {
  const clean = name.normalize('NFKC').trim().replace(/\s+/g, '');
  const match = /^([A-Ga-g])([#b♯♭]?)(.*)$/.exec(clean);
  if (!match) return null;

  const letter = match[1].toUpperCase();
  const accidental = match[2];
  let pc = BASE_PC[letter];
  if (accidental === '#' || accidental === '♯') pc += 1;
  if (accidental === 'b' || accidental === '♭') pc -= 1;
  pc = (pc + 12) % 12;

  const quality = parseQuality(match[3]);
  if (!quality) return null;

  const open = OPEN[pc]?.[quality];
  if (open) return open.slice();

  // Root frets for the E-shape (low E string) and A-shape (A string).
  const eFret = (pc - 4 + 12) % 12;
  const aFret = (pc - 9 + 12) % 12;
  return eFret < aFret
    ? transpose(E_SHAPES[quality], eFret)
    : transpose(A_SHAPES[quality], aFret);
}

/* --------------------------- Reverse recognition --------------------------- */

/** Open-string MIDI notes for frets[0..5] = low E ... high e. */
const STRING_OPEN_MIDI = [40, 45, 50, 55, 59, 64];

interface ChordTemplate {
  quality: Quality;
  /** Semitones above the root; the perfect fifth (7) is optional in practice. */
  tones: number[];
}

/** Ordered from the most specific chord to the simplest one. */
const TEMPLATES: ChordTemplate[] = [
  { quality: 'maj7', tones: [0, 4, 7, 11] },
  { quality: 'm7', tones: [0, 3, 7, 10] },
  { quality: '7', tones: [0, 4, 7, 10] },
  { quality: 'm9', tones: [0, 2, 3, 7, 10] },
  { quality: 'maj9', tones: [0, 2, 4, 7, 11] },
  { quality: '9', tones: [0, 2, 4, 7, 10] },
  { quality: 'm7b5', tones: [0, 3, 6, 10] },
  { quality: '7sus4', tones: [0, 5, 7, 10] },
  { quality: 'add9', tones: [0, 2, 4, 7] },
  { quality: 'm6', tones: [0, 3, 7, 9] },
  { quality: '6', tones: [0, 4, 7, 9] },
  { quality: 'dim7', tones: [0, 3, 6, 9] },
  { quality: 'm', tones: [0, 3, 7] },
  { quality: 'maj', tones: [0, 4, 7] },
  { quality: 'sus4', tones: [0, 5, 7] },
  { quality: 'sus2', tones: [0, 2, 7] },
  { quality: 'dim', tones: [0, 3, 6] },
  { quality: 'aug', tones: [0, 4, 8] },
  { quality: '5', tones: [0, 7] },
];

let exactIndex: Record<string, string> | null = null;

/** Exact shape -> name, seeded with the chart tables first so their names win. */
function exactChordIndex(): Record<string, string> {
  if (exactIndex) return exactIndex;
  const index: Record<string, string> = {};
  const add = (name: string, shape: Shape | undefined) => {
    if (!shape) return;
    const key = shape.join(',');
    if (!(key in index)) index[key] = name;
  };

  for (const [pcKey, byQuality] of Object.entries(OPEN)) {
    if (!byQuality) continue;
    const pc = Number(pcKey);
    for (const [quality, shape] of Object.entries(byQuality)) {
      add(PC_NAMES[pc] + QUALITY_SUFFIX[quality as Quality], shape);
    }
  }
  for (let pc = 0; pc < 12; pc += 1) {
    for (const quality of QUALITY_ORDER) {
      const name = PC_NAMES[pc] + QUALITY_SUFFIX[quality];
      const shape = lookupChordFrets(name);
      if (shape) add(name, shape);
    }
  }

  exactIndex = index;
  return index;
}

function matchByPitchClass(pitchClasses: number[], bassPc: number): string | null {
  let best: { name: string; score: number } | null = null;
  for (let root = 0; root < 12; root += 1) {
    const relative = new Set(pitchClasses.map((pc) => (pc - root + 12) % 12));
    if (!relative.has(0)) continue;

    TEMPLATES.forEach((template, templateIndex) => {
      if (![...relative].every((step) => template.tones.includes(step))) return;
      // Allow the fifth to be left out, but every other chord tone must sound.
      const essential = template.tones.filter((step) => step !== 7 || template.tones.length === 2);
      if (!essential.every((step) => relative.has(step))) return;

      const omitted = template.tones.filter((step) => !relative.has(step)).length;
      let score = omitted * 10 + templateIndex * 0.1;
      if (root !== bassPc) score += 4;
      if (best && score >= best.score) return;

      let name = PC_NAMES[root] + QUALITY_SUFFIX[template.quality];
      if (root !== bassPc) name += `/${PC_NAMES[bassPc]}`;
      best = { name, score };
    });
  }
  return best ? (best as { name: string }).name : null;
}

/**
 * Guess the chord name for manually entered frets (low E → high e, 'x' muted).
 * Exact matches with the library return the chart spelling; other voicings are
 * identified by their pitch classes, adding a slash bass note when inverted.
 */
export function identifyChord(frets: (number | 'x')[]): string | null {
  if (!Array.isArray(frets) || frets.length !== 6) return null;
  const clean: (number | 'x')[] = frets.map((fret) => {
    if (fret === 'x') return 'x';
    const n = Number(fret);
    if (!Number.isFinite(n)) return 'x';
    return Math.max(0, Math.min(24, Math.round(n)));
  });

  const exact = exactChordIndex()[clean.join(',')];
  if (exact) return exact;

  const pitchClasses: number[] = [];
  let bassPc = -1;
  clean.forEach((fret, i) => {
    if (fret === 'x') return;
    const pc = (STRING_OPEN_MIDI[i] + fret) % 12;
    if (bassPc < 0) bassPc = pc;
    if (!pitchClasses.includes(pc)) pitchClasses.push(pc);
  });
  if (bassPc < 0 || pitchClasses.length < 2) return null;
  return matchByPitchClass(pitchClasses, bassPc);
}
