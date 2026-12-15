/**
 * Guitar chord shape lookup for the chord diagram panel.
 *
 * Shapes are listed from the low E string to the high e string, matching the
 * `chords:` block of the DSL. Common open-position chords come from a small
 * table; everything else is built from a movable E-shape or A-shape barre
 * chord at the lowest fret on the neck.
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
  | 'dim7'
  | 'aug';

/** Open-position favourites that are easier than a barre shape. */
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
    sus2: ['x', 'x', 4, 6, 7, 4],
  },
  7: {
    maj: [3, 2, 0, 0, 0, 3],
    '7': [3, 2, 0, 0, 0, 1],
    maj7: [3, 2, 0, 0, 0, 2],
    sus2: [3, 0, 0, 0, 3, 3],
    sus4: [3, 3, 0, 0, 1, 3],
    '6': [3, 2, 0, 0, 0, 0],
    add9: [3, 2, 0, 2, 0, 3],
    '9': [3, 2, 0, 2, 0, 1],
  },
  11: {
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
  dim7: [0, 1, 2, 0, 2, 0],
  aug: [0, 3, 2, 1, 1, 0],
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
  dim7: ['x', 0, 1, 2, 1, 2],
  aug: ['x', 0, 3, 2, 2, 1],
};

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
    case 'dim7':
    case 'o':
    case 'o7':
    case '°':
    case '°7':
      return 'dim7';
    case 'aug':
    case '+':
    case '+5':
      return 'aug';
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
  const match = /^([A-Ga-g])([#b♯♭]?)(.*)$/.exec(name.trim());
  if (!match) return null;

  const letter = match[1].toUpperCase();
  const accidental = match[2];
  const basePc: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  let pc = basePc[letter];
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
