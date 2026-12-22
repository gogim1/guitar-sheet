import type { ChordDiagram, Column, Duration, LinkType, Measure, Note, NoteTech, Score } from './types';
import { uid } from './score';

const DUR_TOKENS: Record<Duration, string> = { 1: 'w', 2: 'h', 4: 'q', 8: 'e', 16: 's', 32: 't' };
const TOKEN_TO_DUR: Record<string, Duration> = { w: 1, h: 2, q: 4, e: 8, s: 16, t: 32 };

/* ------------------------------ Serialize ------------------------------ */

function linkChar(link?: LinkType): string {
  switch (link) {
    case 'hammer': return 'h';
    case 'pull': return 'p';
    case 'tie': return 't';
    case 'slideUp': return '/';
    case 'slideDown': return '\\';
    default: return '';
  }
}

function techSuffix(n: Note): string {
  const t = n.tech;
  if (!t) return '';
  let s = linkChar(t.link);
  if (t.vibrato) s += '~';
  if (t.bend) s += 'b';
  if (t.harmonic === 'natural') s += '*';
  else if (typeof t.harmonic === 'number') s += `<${t.harmonic}>`;
  if (typeof t.slideTo === 'number') s += `sl${t.slideTo}`;
  return s;
}

function serializeNote(n: Note): string {
  const ghost = n.tech?.ghost && typeof n.fret === 'number' ? `(${n.fret})` : String(n.fret);
  return `${n.string}-${ghost}${techSuffix(n)}`;
}

function serializeColumn(c: Column): string {
  const dur = DUR_TOKENS[c.duration] + (c.dotted ? '.' : '');
  if (c.rest || c.notes.length === 0) return `${dur}:r`;
  const notes = [...c.notes].sort((a, b) => a.string - b.string).map(serializeNote).join('+');
  return `${dur}:${notes}${c.arpeggio ? '^' : ''}`;
}

export function serializeScore(score: Score): string {
  const lines: string[] = [];
  lines.push(`title: ${score.title}`);
  lines.push(`artist: ${score.artist}`);
  lines.push(`tempo: ${score.tempo}`);
  lines.push(`time: ${score.timeNum}/${score.timeDen}`);
  if (score.capo && score.capo > 0) lines.push(`capo: ${score.capo}`);
  if (score.key && score.key.trim()) lines.push(`key: ${score.key.trim()}`);
  lines.push('');
  for (const m of score.measures) {
    lines.push(`| ${m.columns.map(serializeColumn).join(' ')} |`);
  }

  const chordLines: string[] = [];
  score.measures.forEach((m, mi) => {
    for (const chord of m.chords ?? []) {
      const name = chord.name.trim() || '-';
      chordLines.push(`${mi + 1}.${chord.column + 1} ${name} ${chord.frets.join(',')}`);
    }
  });
  if (chordLines.length > 0) {
    lines.push('');
    lines.push('chords:');
    lines.push(...chordLines);
  }
  return lines.join('\n');
}

/* -------------------------------- Parse -------------------------------- */

export type ParseErrorCode = 'duration' | 'note' | 'tempo' | 'time' | 'capo' | 'chord';

/** Language-neutral parse issue; the UI formats it for the active locale. */
export interface ParseError {
  code: ParseErrorCode;
  detail: string;
}

export interface ParseResult {
  score: Score;
  errors: ParseError[];
}

const NOTE_RE = /^([1-6])-(x|\((\d+)\)|\d+)((?:sl\d+|h|p|t|b|~|\/|\\|\*|<[^>]*>)*)$/;

function parseNoteToken(tok: string): Note | null {
  const m = NOTE_RE.exec(tok);
  if (!m) return null;
  const string = Number(m[1]);
  const rawFret = m[2];
  const tech: NoteTech = {};
  let fretText = rawFret;

  if (rawFret === 'x') {
    return { string, fret: 'x', tech: { dead: true } };
  }
  if (rawFret.startsWith('(')) {
    tech.ghost = true;
    fretText = m[3] ?? '';
  }
  const fret = Number(fretText);
  if (!Number.isInteger(fret) || fret < 0 || fret > 24) return null;

  let suffix = m[4] ?? '';
  while (suffix.length > 0) {
    if (suffix.startsWith('<')) {
      const end = suffix.indexOf('>');
      if (end < 0) return null;
      const node = Number(suffix.slice(1, end));
      if (Number.isFinite(node) && node > 0) tech.harmonic = node;
      suffix = suffix.slice(end + 1);
      continue;
    }
    const slideTo = /^sl(\d+)/.exec(suffix);
    if (slideTo) {
      const target = Number(slideTo[1]);
      if (!Number.isInteger(target) || target < 0 || target > 24) return null;
      tech.slideTo = target;
      suffix = suffix.slice(slideTo[0].length);
      continue;
    }
    const ch = suffix[0];
    suffix = suffix.slice(1);
    switch (ch) {
      case 'h': tech.link = 'hammer'; break;
      case 'p': tech.link = 'pull'; break;
      case 't': tech.link = 'tie'; break;
      case 'b': tech.bend = true; break;
      case '~': tech.vibrato = true; break;
      case '/': tech.link = 'slideUp'; break;
      case '\\': tech.link = 'slideDown'; break;
      case '*': tech.harmonic = 'natural'; break;
      default: return null;
    }
  }

  return { string, fret, tech: Object.keys(tech).length > 0 ? tech : undefined };
}

function parseColumnToken(tok: string, lastDuration: Duration, errors: ParseError[]): Column | null {
  let duration = lastDuration;
  let dotted = false;
  let body = tok;

  const colon = tok.indexOf(':');
  if (colon > 0) {
    const durTok = tok.slice(0, colon);
    const m = /^([whqest])(\.)?$/.exec(durTok);
    if (!m) {
      errors.push({ code: 'duration', detail: tok });
      return null;
    }
    duration = TOKEN_TO_DUR[m[1]];
    dotted = !!m[2];
    body = tok.slice(colon + 1);
  }

  if (body === 'r' || body === '-' || body === '') {
    return { duration, dotted, rest: true, notes: [] };
  }

  let arpeggio = false;
  if (body.endsWith('^')) {
    arpeggio = true;
    body = body.slice(0, -1);
  }

  const notes: Note[] = [];
  for (const part of body.split('+')) {
    if (!part) continue;
    const n = parseNoteToken(part);
    if (!n) {
      errors.push({ code: 'note', detail: part });
      continue;
    }
    if (!notes.some((x) => x.string === n.string)) notes.push(n);
  }
  if (notes.length === 0) return null;
  notes.sort((a, b) => a.string - b.string);
  return { duration, dotted, notes, ...(arpeggio ? { arpeggio } : {}) };
}

export function parseDsl(text: string): ParseResult {
  const errors: ParseError[] = [];
  const score: Score = {
    version: 1,
    title: '',
    artist: '',
    tempo: 90,
    timeNum: 4,
    timeDen: 4,
    capo: 0,
    key: '',
    measures: [],
  };

  const bodyTokens: string[] = [];
  const chordSpecs: string[] = [];
  let inChords = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;

    if (/^chords\s*:/i.test(line)) {
      inChords = true;
      continue;
    }
    if (inChords) {
      if (!line.startsWith('|')) {
        chordSpecs.push(line);
        continue;
      }
      inChords = false;
    }

    const head = /^(title|artist|tempo|time|capo|key|tuning)\s*:\s*(.*)$/i.exec(line);
    if (head) {
      const key = head[1].toLowerCase();
      const val = head[2].trim();
      if (key === 'title') score.title = val;
      else if (key === 'artist') score.artist = val;
      else if (key === 'key') score.key = val;
      else if (key === 'capo') {
        const n = Number(val);
        if (Number.isInteger(n) && n >= 0 && n <= 12) score.capo = n;
        else errors.push({ code: 'capo', detail: val });
      } else if (key === 'tempo') {
        const n = Number(val);
        if (Number.isFinite(n) && n > 0) score.tempo = n;
        else errors.push({ code: 'tempo', detail: val });
      } else if (key === 'time') {
        const tm = /^(\d+)\s*\/\s*(\d+)$/.exec(val);
        if (tm) {
          score.timeNum = Number(tm[1]);
          score.timeDen = Number(tm[2]);
        } else {
          errors.push({ code: 'time', detail: val });
        }
      }
      // "tuning" is accepted for forward compatibility but always ignored (standard tuning only)
      continue;
    }

    bodyTokens.push(...line.replace(/\|/g, ' | ').split(/\s+/).filter(Boolean));
  }

  let current: Column[] = [];
  let lastDuration: Duration = 4;

  const pushMeasure = () => {
    score.measures.push({ id: uid(), columns: current });
    current = [];
  };

  for (const tok of bodyTokens) {
    if (tok === '|') {
      // Only close a measure when it has content, so a leading "|" on each line
      // does not produce empty measures.
      if (current.length > 0) pushMeasure();
      continue;
    }
    const col = parseColumnToken(tok, lastDuration, errors);
    if (col) {
      lastDuration = col.duration;
      current.push(col);
    }
  }
  if (current.length > 0) pushMeasure();

  if (score.measures.length === 0) {
    score.measures.push({ id: uid(), columns: [{ duration: 1, rest: true, notes: [] }] });
  }

  for (const spec of chordSpecs) {
    const m = /^(\d+)\.(\d+)\s+(\S+)\s+([xX0-9,\s]+)$/.exec(spec);
    if (!m) {
      errors.push({ code: 'chord', detail: spec });
      continue;
    }
    const measure = score.measures[Number(m[1]) - 1];
    if (!measure) {
      errors.push({ code: 'chord', detail: spec });
      continue;
    }
    const parts = m[4].split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length !== 6) {
      errors.push({ code: 'chord', detail: spec });
      continue;
    }
    const frets: (number | 'x')[] = [];
    let bad = false;
    for (const part of parts) {
      if (part.toLowerCase() === 'x') {
        frets.push('x');
        continue;
      }
      const n = Number(part);
      if (!Number.isInteger(n) || n < 0 || n > 24) {
        bad = true;
        break;
      }
      frets.push(n);
    }
    if (bad) {
      errors.push({ code: 'chord', detail: spec });
      continue;
    }
    const column = Math.max(0, Math.min(measure.columns.length - 1, Number(m[2]) - 1));
    const chords = measure.chords ? measure.chords.slice() : [];
    if (!chords.some((c) => c.column === column)) {
      chords.push({ id: uid(), name: m[3] === '-' ? '' : m[3], frets, column });
      chords.sort((a, b) => a.column - b.column);
      measure.chords = chords;
    }
  }

  return { score, errors };
}
