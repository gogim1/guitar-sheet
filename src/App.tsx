import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChordDiagram, Cursor, Duration, LinkType, Note, Score, ScoreSelection, SelectionPoint } from './model/types';
import { defaultScore, restMeasure, SAMPLE_DSL, STRING_LABELS, uid } from './model/score';
import { parseDsl, serializeScore, type ParseError } from './model/dsl';
import {
  copySelection as copyToClipboard,
  deleteSelection as deleteSelectionInScore,
  pasteClipboard,
  type ScoreClipboard,
} from './model/clipboard';
import { identifyChord, lookupChordFrets } from './model/chords';
import { layoutScore } from './render/layout';
import TabSvg from './render/TabSvg';
import { downloadBlob, safeFilename, svgToPngBlob } from './lib/png';
import { dslFromPng } from './lib/pngMeta';
import { isScore, loadFromHash, loadSaved, saveScore, shareUrl } from './lib/storage';
import { playScore, type Playback } from './lib/audio';
import { fill, formatParseError, loadLang, messages, type Dict, type Lang } from './i18n';

const DURATION_ORDER: Duration[] = [32, 16, 8, 4, 2, 1];

/** PNG export resolution: twice the on-screen size keeps the tab crisp on phones. */
const PNG_SCALE = 2;
/** Share URLs above this length are likely to be truncated by chat apps or QR codes. */
const SHARE_URL_WARN_LENGTH = 8000;
const TIME_OPTIONS = ['4/4', '3/4', '2/4', '6/8', '12/8', '5/4'];

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function parseChordFretInput(raw: string[]): (number | 'x')[] {
  return raw.map((value) => {
    const v = value.trim().toLowerCase();
    if (!v || v === 'x' || v === '-') return 'x';
    const n = Number(v);
    return Number.isFinite(n) ? clamp(Math.round(n), 0, 24) : 'x';
  });
}

function normalizeScore(input: Score): Score {
  return {
    ...input,
    measures: input.measures.map((m) => ({
      id: typeof m.id === 'string' && m.id ? m.id : uid(),
      columns: Array.isArray(m.columns) ? m.columns : [],
      chords: Array.isArray(m.chords)
        ? m.chords
            .filter((c) => c && Array.isArray(c.frets) && c.frets.length === 6)
            .map((c) => ({
              ...c,
              id: typeof c.id === 'string' && c.id ? c.id : uid(),
              name: String(c.name ?? ''),
              column: Math.max(0, Math.floor(Number(c.column) || 0)),
            }))
        : m.chords,
    })),
  };
}

/** True when the score has no notes or chords yet, so the text box can show the sample placeholder. */
function isBlankScore(score: Score): boolean {
  return score.measures.every((m) => m.columns.every((c) => c.notes.length === 0) && !m.chords?.length);
}

/** Text shown in the score text box; empty while the score is blank. */
function scoreText(score: Score): string {
  return isBlankScore(score) ? '' : serializeScore(score);
}

interface InitialState {
  score: Score;
  dslText: string;
  dslErrors: ParseError[];
  view: 'editor' | 'extras';
  notice: string | null;
}

/**
 * Pick the starting score: a valid `#d=` share link wins, otherwise the saved score.
 * A link that fails to decode or parse is never dropped silently: the broken text is
 * shown in the text tab with its parse errors so it can be fixed or copied back out.
 */
function loadInitial(t: Dict): InitialState {
  const fallback = loadSaved() ?? defaultScore();
  const load = loadFromHash();
  if (!load) {
    return { score: fallback, dslText: scoreText(fallback), dslErrors: [], view: 'editor', notice: null };
  }
  if (load.score) {
    return { score: load.score, dslText: scoreText(load.score), dslErrors: [], view: 'editor', notice: null };
  }
  if (load.dsl === null) {
    return {
      score: fallback,
      dslText: scoreText(fallback),
      dslErrors: [],
      view: 'editor',
      notice: t.toast.hashCorrupt,
    };
  }
  const first = load.errors[0];
  return {
    score: fallback,
    dslText: load.dsl,
    dslErrors: load.errors,
    view: 'extras',
    notice: first ? fill(t.toast.hashInvalid, { msg: formatParseError(first, t) }) : t.toast.hashCorrupt,
  };
}

/** Render a help string, turning `backtick` segments into <code>. */
function rich(text: string): React.ReactNode[] {
  return text.split('`').map((part, i) => (i % 2 === 1 ? <code key={i}>{part}</code> : <span key={i}>{part}</span>));
}

/**
 * Numeric field that edits a local draft instead of the score.
 *
 * Clamping on every keystroke rewrites the value the moment it is cleared or
 * only partly typed — the first digit of "90" becomes the minimum — so the
 * draft is committed only while it is a usable number, and clamped on blur.
 */
function NumberField({
  value,
  min,
  max,
  onCommit,
}: {
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);

  function handleChange(raw: string) {
    setDraft(raw);
    const next = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(next) && next >= min && next <= max) onCommit(next);
  }

  function commit() {
    if (draft === null) return;
    const next = Number(draft);
    if (draft.trim() !== '' && Number.isFinite(next)) {
      const clamped = clamp(Math.round(next), min, max);
      if (clamped !== value) onCommit(clamped);
    }
    setDraft(null);
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      value={draft ?? String(value)}
      onChange={(e) => handleChange(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
    />
  );
}

export default function App() {
  const [lang] = useState<Lang>(loadLang);
  const t = messages(lang);

  const [initial] = useState(() => loadInitial(t));
  const [score, setScore] = useState<Score>(initial.score);
  const scoreRef = useRef(score);
  const pastRef = useRef<Score[]>([]);
  const futureRef = useRef<Score[]>([]);

  const [cursor, setCursor] = useState<Cursor>({ m: 0, c: 0, s: 6 });
  const [selection, setSelection] = useState<ScoreSelection | null>(null);
  const clipboardRef = useRef<ScoreClipboard | null>(null);
  const [duration, setDuration] = useState<Duration>(8);
  const [dotted, setDotted] = useState(false);
  const [measuresPerRow, setMeasuresPerRow] = useState<number>(() => {
    const saved = Number(localStorage.getItem('guitar-sheet:per-row'));
    return Number.isFinite(saved) && saved >= 1 ? saved : 4;
  });
  const [dslText, setDslText] = useState(initial.dslText);
  const [dslErrors, setDslErrors] = useState<ParseError[]>(initial.dslErrors);
  const [chordName, setChordName] = useState('');
  const [chordFrets, setChordFrets] = useState<string[]>(['x', 'x', 'x', 'x', 'x', 'x']);
  const [playing, setPlaying] = useState(false);
  const [playingAt, setPlayingAt] = useState<SelectionPoint | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [view, setView] = useState<'editor' | 'extras'>(initial.view);
  const [dragging, setDragging] = useState(false);
  const [slideToOpen, setSlideToOpen] = useState(false);

  const svgRef = useRef<SVGSVGElement>(null);
  const dragDepthRef = useRef(0);
  const dslRef = useRef<HTMLTextAreaElement>(null);
  const slideToWrapRef = useRef<HTMLDivElement>(null);
  const slideToInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const playbackRef = useRef<Playback | null>(null);
  const toastTimerRef = useRef(0);
  const digitRef = useRef({ digits: '', at: 0, timer: 0 });
  const autoChordNameRef = useRef('');
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});

  const layout = useMemo(() => layoutScore(score, { measuresPerRow }), [score, measuresPerRow]);
  const noteAtCursor = score.measures[cursor.m]?.columns[cursor.c]?.notes.find((n) => n.string === cursor.s);
  const arpAtCursor = !!score.measures[cursor.m]?.columns[cursor.c]?.arpeggio;
  const chordAtCursor = score.measures[cursor.m]?.chords?.find((c) => c.column === cursor.c);

  /* ----------------------------- History & state ----------------------------- */

  function apply(next: Score, record = true, syncText = true) {
    if (next === scoreRef.current) return;
    if (record) {
      pastRef.current.push(scoreRef.current);
      if (pastRef.current.length > 150) pastRef.current.shift();
      futureRef.current = [];
    }
    scoreRef.current = next;
    setScore(next);
    setSelection(null);
    // Edits made on the score flow straight into the text tab.
    if (syncText) {
      setDslText(scoreText(next));
      setDslErrors([]);
    }
  }

  function edit(fn: (s: Score) => Score) {
    apply(fn(scoreRef.current));
  }

  function undo() {
    const prev = pastRef.current.pop();
    if (!prev) return;
    futureRef.current.push(scoreRef.current);
    scoreRef.current = prev;
    setScore(prev);
    setSelection(null);
    setDslText(scoreText(prev));
    setDslErrors([]);
  }

  function redo() {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(scoreRef.current);
    scoreRef.current = next;
    setScore(next);
    setSelection(null);
    setDslText(scoreText(next));
    setDslErrors([]);
  }

  /** Clear the score back to empty; the previous state stays on the undo stack. */
  function clearScore() {
    apply(defaultScore());
    setCursor({ m: 0, c: 0, s: 6 });
  }

  /** Copy the selected columns or chord grids into the in-app clipboard. */
  function copySelected() {
    if (!selection) return;
    const clip = copyToClipboard(scoreRef.current, selection);
    if (!clip) return;
    clipboardRef.current = clip;
    const message = clip.kind === 'columns'
      ? fill(t.toast.copiedColumns, { n: clip.columns.length })
      : fill(t.toast.copiedChords, { n: clip.chords.length });
    showToast(message);
  }

  /** Paste the copied block; with a column selection, replace that selection instead of inserting. */
  function pasteSelected() {
    const clip = clipboardRef.current;
    if (!clip) return;
    const result = pasteClipboard(scoreRef.current, clip, { m: cursor.m, c: cursor.c }, selection);
    if (!result) return;
    apply(result.score);
    setSelection(result.selection);
    setCursor((prev) => ({ m: result.selection.from.m, c: result.selection.from.c, s: prev.s }));
    showToast(t.toast.pasted);
  }

  /** Remove every selected column or chord diagram, or clear the selection if nothing matched. */
  function deleteSelected() {
    if (!selection) return;
    const next = deleteSelectionInScore(scoreRef.current, selection);
    if (!next) {
      setSelection(null);
      return;
    }
    apply(next);
  }

  function showToast(message: string, ms = 2400) {
    setToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), ms);
  }

  useEffect(() => {
    if (initial.notice) showToast(initial.notice, 5000);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  // The DSL box hugs its text so an empty one does not reserve a whole screen.
  useEffect(() => {
    const el = dslRef.current;
    if (!el) return;
    const fit = () => {
      el.style.height = 'auto';
      // scrollHeight excludes the border (border-box would clip it) and can round
      // down a fractional line-height, so add the border plus 1px of slack to keep
      // a perfectly fitting box from showing a nearly full scrollbar.
      const border = el.offsetHeight - el.clientHeight;
      el.style.height = `${el.scrollHeight + border + 1}px`;
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [dslText, view]);

  useEffect(() => {
    const m = clamp(cursor.m, 0, score.measures.length - 1);
    const cols = score.measures[m]?.columns.length ?? 0;
    const c = cols === 0 ? 0 : clamp(cursor.c, 0, cols - 1);
    const s = clamp(cursor.s, 1, 6);
    if (m !== cursor.m || c !== cursor.c || s !== cursor.s) setCursor({ m, c, s });
  }, [score, cursor]);

  // Keep the toolbar duration in sync with the column under the cursor.
  useEffect(() => {
    const col = score.measures[cursor.m]?.columns[cursor.c];
    if (!col) return;
    if (col.duration !== duration) setDuration(col.duration);
    if (!!col.dotted !== dotted) setDotted(!!col.dotted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor.m, cursor.c, score]);

  // Reflect the chord diagram at the cursor in the editor fields.
  useEffect(() => {
    setChordName(chordAtCursor?.name ?? '');
    setChordFrets(Array.from({ length: 6 }, (_, i) => String(chordAtCursor?.frets[i] ?? 'x')));
    autoChordNameRef.current = '';
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chordAtCursor?.id, cursor.m, cursor.c]);

  // Mirror the language onto the document; it follows the browser, so nothing to persist.
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = t.documentTitle;
  }, [lang, t]);

  useEffect(() => {
    const clearHash = () => {
      // Drop the hash after loading a share link so later edits are not overwritten.
      if (window.location.hash.startsWith('#d=')) {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
    };
    clearHash();

    // Pasting another share link into the address bar only changes the hash,
    // which does not reload the page, so listen for it and swap the score in place.
    const onHashChange = () => {
      const load = loadFromHash();
      if (!load) return;
      clearHash();
      if (load.score) {
        pastRef.current = [];
        futureRef.current = [];
        apply(load.score, false);
        setCursor({ m: 0, c: 0, s: 6 });
        setView('editor');
        return;
      }
      if (load.dsl === null) {
        showToast(t.toast.hashCorrupt, 5000);
        return;
      }
      const first = load.errors[0];
      setDslText(load.dsl);
      setDslErrors(load.errors);
      setView('extras');
      showToast(
        first ? fill(t.toast.hashInvalid, { msg: formatParseError(first, t) }) : t.toast.hashCorrupt,
        5000,
      );
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => saveScore(score), 350);
    return () => window.clearTimeout(timer);
  }, [score]);

  useEffect(() => {
    localStorage.setItem('guitar-sheet:per-row', String(measuresPerRow));
  }, [measuresPerRow]);

  useEffect(() => () => playbackRef.current?.stop(), []);

  // Quick-slide dropdown: focus its field when opened and close on outside clicks.
  useEffect(() => {
    if (!slideToOpen) return;
    const input = slideToInputRef.current;
    input?.focus();
    input?.select();
    const onPointerDown = (e: PointerEvent) => {
      if (!slideToWrapRef.current?.contains(e.target as Node)) setSlideToOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [slideToOpen]);

  /* ------------------------------- Note editing ------------------------------- */

  function setNoteAt(at: Cursor, fret: number | 'x') {
    edit((sc) => {
      const measure = sc.measures[at.m];
      if (!measure) return sc;
      const columns = measure.columns.slice();
      const index = Math.min(at.c, columns.length);
      let column = columns[index];
      if (!column) {
        column = { duration, dotted, notes: [] };
        columns.push(column);
      }
      const notes = column.notes.filter((n) => n.string !== at.s);
      notes.push(fret === 'x' ? { string: at.s, fret: 'x', tech: { dead: true } } : { string: at.s, fret });
      notes.sort((a, b) => a.string - b.string);
      columns[index] = { ...column, rest: false, notes };
      const measures = sc.measures.slice();
      measures[at.m] = { ...measure, columns };
      return { ...sc, measures };
    });
    setCursor(at);
  }

  function mutateCurrentNote(fn: (note: Note) => Note) {
    const measure = scoreRef.current.measures[cursor.m];
    const column = measure?.columns[cursor.c];
    if (!measure || !column) return;
    const index = column.notes.findIndex((n) => n.string === cursor.s);
    if (index < 0) return;
    const notes = column.notes.slice();
    notes[index] = fn(notes[index]);
    const columns = measure.columns.slice();
    columns[cursor.c] = { ...column, notes };
    const measures = scoreRef.current.measures.slice();
    measures[cursor.m] = { ...measure, columns };
    apply({ ...scoreRef.current, measures });
  }

  function toggleFlag(key: 'vibrato' | 'bend') {
    mutateCurrentNote((n) => {
      const tech = { ...(n.tech ?? {}) };
      if (tech[key]) delete tech[key];
      else tech[key] = true;
      return { ...n, tech };
    });
  }

  function toggleLink(link: LinkType) {
    mutateCurrentNote((n) => {
      const tech = { ...(n.tech ?? {}) };
      if (tech.link === link) delete tech.link;
      else tech.link = link;
      return { ...n, tech };
    });
  }

  /** Toggle the quick-slide dropdown where the user types the target fret explicitly. */
  function toggleSlideTo() {
    if (typeof noteAtCursor?.fret !== 'number') return;
    setSlideToOpen((open) => !open);
  }

  /** Explicit target fret entry: empty removes the slide; a valid 0-24 value applies it. */
  function setSlideToTarget(raw: string) {
    const value = raw.trim();
    if (value !== '' && !/^\d{1,2}$/.test(value)) return;
    mutateCurrentNote((n) => {
      if (typeof n.fret !== 'number') return n;
      const tech = { ...(n.tech ?? {}) };
      if (value === '') {
        if (typeof tech.slideTo !== 'number') return n;
        delete tech.slideTo;
        return { ...n, tech };
      }
      const target = Number(value);
      if (!Number.isInteger(target) || target < 0 || target > 24 || tech.slideTo === target) return n;
      tech.slideTo = target;
      return { ...n, tech };
    });
  }

  function toggleGhost() {
    mutateCurrentNote((n) => {
      if (typeof n.fret !== 'number') return n;
      const tech = { ...(n.tech ?? {}) };
      if (tech.ghost) delete tech.ghost;
      else tech.ghost = true;
      return { ...n, tech };
    });
  }

  /** Rolled-chord mark on the column at the cursor. */
  function toggleArpeggio() {
    edit((s) => ({
      ...s,
      measures: s.measures.map((m, mi) =>
        mi !== cursor.m
          ? m
          : {
              ...m,
              columns: m.columns.map((c, ci) => (ci === cursor.c ? { ...c, arpeggio: !c.arpeggio } : c)),
            },
      ),
    }));
  }

  function toggleHarmonic() {
    mutateCurrentNote((n) => {
      const tech = { ...(n.tech ?? {}) };
      if (tech.harmonic === 'natural') delete tech.harmonic;
      else tech.harmonic = 'natural';
      return { ...n, tech };
    });
  }

  function clearNote() {
    const measure = scoreRef.current.measures[cursor.m];
    const column = measure?.columns[cursor.c];
    if (!measure || !column) return;
    const notes = column.notes.filter((n) => n.string !== cursor.s);
    const columns = measure.columns.slice();
    columns[cursor.c] = { ...column, notes, rest: notes.length === 0 };
    const measures = scoreRef.current.measures.slice();
    measures[cursor.m] = { ...measure, columns };
    apply({ ...scoreRef.current, measures });
  }

  /* ------------------------------ Columns & bars ------------------------------ */

  function setColumnDuration(next: Duration, nextDotted = dotted) {
    setDuration(next);
    setDotted(nextDotted);
    const measure = scoreRef.current.measures[cursor.m];
    const column = measure?.columns[cursor.c];
    if (!measure || !column) return;
    const columns = measure.columns.slice();
    columns[cursor.c] = { ...column, duration: next, dotted: nextDotted };
    const measures = scoreRef.current.measures.slice();
    measures[cursor.m] = { ...measure, columns };
    apply({ ...scoreRef.current, measures });
  }

  function stepDuration(dir: number) {
    const index = DURATION_ORDER.indexOf(duration);
    const next = DURATION_ORDER[clamp(index + dir, 0, DURATION_ORDER.length - 1)];
    setColumnDuration(next, dotted);
  }

  function insertColumnAfter() {
    const measure = scoreRef.current.measures[cursor.m];
    if (!measure) return;
    const index = Math.min(cursor.c + 1, measure.columns.length);
    const columns = measure.columns.slice();
    columns.splice(index, 0, { duration, dotted, notes: [], rest: true });
    const chords = measure.chords?.map((c) => (c.column >= index ? { ...c, column: c.column + 1 } : c));
    const measures = scoreRef.current.measures.slice();
    measures[cursor.m] = { ...measure, columns, ...(chords ? { chords } : {}) };
    apply({ ...scoreRef.current, measures });
    setCursor({ ...cursor, c: index });
  }

  function deleteColumn() {
    const measure = scoreRef.current.measures[cursor.m];
    if (!measure) return;
    const index = Math.min(cursor.c, measure.columns.length - 1);
    if (index < 0) return;
    const columns = measure.columns.slice();
    columns.splice(index, 1);
    const chords = measure.chords
      ?.filter((c) => c.column !== index)
      .map((c) => (c.column > index ? { ...c, column: c.column - 1 } : c));
    const measures = scoreRef.current.measures.slice();
    measures[cursor.m] = { ...measure, columns, ...(chords ? { chords } : {}) };
    apply({ ...scoreRef.current, measures });
    setCursor({ ...cursor, c: Math.max(0, index - 1) });
  }

  function addMeasure() {
    edit((sc) => ({ ...sc, measures: [...sc.measures, restMeasure(sc.timeNum, sc.timeDen, duration, dotted)] }));
    setCursor({ m: score.measures.length, c: 0, s: cursor.s });
  }

  function removeMeasure() {
    if (scoreRef.current.measures.length <= 1) return;
    edit((sc) => ({ ...sc, measures: sc.measures.filter((_, i) => i !== cursor.m) }));
    setCursor({ m: Math.max(0, cursor.m - 1), c: 0, s: cursor.s });
  }

  function clearMeasure() {
    edit((sc) => {
      const measures = sc.measures.slice();
      measures[cursor.m] = restMeasure(sc.timeNum, sc.timeDen, duration, dotted);
      return { ...sc, measures };
    });
  }

  /* --------------------------------- Chords --------------------------------- */

  function saveChord() {
    const frets = parseChordFretInput(chordFrets);
    const name = chordName.trim().replace(/\s+/g, '') || identifyChord(frets) || '';
    const target = { m: cursor.m, c: cursor.c };
    edit((sc) => {
      const measure = sc.measures[target.m];
      if (!measure) return sc;
      const existing = (measure.chords ?? []).find((c) => c.column === target.c);
      const chord: ChordDiagram = { id: existing?.id ?? uid(), name, frets, column: target.c };
      const chords = (measure.chords ?? []).filter((c) => c.column !== target.c).concat(chord);
      chords.sort((a, b) => a.column - b.column);
      const measures = sc.measures.slice();
      measures[target.m] = { ...measure, chords };
      return { ...sc, measures };
    });
  }

  function deleteChord() {
    const target = { m: cursor.m, c: cursor.c };
    edit((sc) => {
      const measure = sc.measures[target.m];
      if (!measure?.chords?.length) return sc;
      const chords = measure.chords.filter((c) => c.column !== target.c);
      const measures = sc.measures.slice();
      measures[target.m] = { ...measure, chords };
      return { ...sc, measures };
    });
  }

  function patchMeta(patch: Partial<Score>) {
    apply({ ...scoreRef.current, ...patch }, false);
  }

  /* -------------------------------- Cursor move -------------------------------- */

  function moveCursor(dc: number, ds: number) {
    let { m, c, s } = cursor;
    if (ds !== 0) s = clamp(s + ds, 1, 6);
    if (dc !== 0) {
      const cols = score.measures[m]?.columns.length ?? 1;
      if (dc > 0) {
        if (c + 1 < cols) c += 1;
        else if (m + 1 < score.measures.length) {
          m += 1;
          c = 0;
        }
      } else if (c > 0) {
        c -= 1;
      } else if (m > 0) {
        m -= 1;
        c = Math.max(0, (score.measures[m - 1]?.columns.length ?? 1) - 1);
      }
    }
    setCursor({ m, c, s });
    resetDigitBuffer();
  }

  function resetDigitBuffer() {
    const buf = digitRef.current;
    window.clearTimeout(buf.timer);
    buf.digits = '';
    buf.timer = 0;
  }

  function typeDigit(ch: string) {
    const buf = digitRef.current;
    const now = Date.now();
    const digits = (buf.timer !== 0 && now - buf.at < 900 ? buf.digits : '') + ch;
    const fret = Math.min(24, Number(digits));
    buf.digits = digits;
    buf.at = now;
    window.clearTimeout(buf.timer);
    buf.timer = window.setTimeout(() => {
      buf.digits = '';
      buf.timer = 0;
    }, 900);
    setNoteAt(cursor, fret);
  }

  function handleCellClick(m: number, c: number, s: number) {
    const measure = scoreRef.current.measures[m];
    if (!measure) return;
    setSelection(null);
    if (c >= measure.columns.length) {
      const columns = measure.columns.slice();
      columns.push({ duration, dotted, notes: [], rest: true });
      const measures = scoreRef.current.measures.slice();
      measures[m] = { ...measure, columns };
      apply({ ...scoreRef.current, measures });
      setCursor({ m, c: measure.columns.length, s });
    } else {
      setCursor({ m, c, s });
    }
  }

  /* -------------------------------- Text round-trip -------------------------------- */

  /** Live sync from the text box: valid text updates the score immediately, bad lines wait for a fix. */
  function changeDsl(text: string) {
    setDslText(text);
    if (!text.trim()) {
      setDslErrors([]);
      apply(defaultScore(), false, false);
      return;
    }
    const result = parseDsl(text);
    if (result.errors.length > 0) {
      setDslErrors(result.errors);
      return;
    }
    setDslErrors([]);
    apply(result.score, false, false);
  }

  /** Replace the whole score from dropped or embedded text (PNG metadata, JSON, plain text). */
  function applyDsl(text: string): boolean {
    const result = parseDsl(text);
    if (result.errors.length > 0) {
      setDslText(text);
      setDslErrors(result.errors);
      showToast(fill(t.toast.parseFailed, { msg: formatParseError(result.errors[0], t) }));
      return false;
    }
    setDslErrors([]);
    apply(result.score);
    setCursor({ m: 0, c: 0, s: 6 });
    return true;
  }

  /* ------------------------------- Export / import ------------------------------- */

  async function exportPng() {
    const svg = svgRef.current;
    if (!svg) return;
    try {
      const dsl = serializeScore(scoreRef.current);
      const blob = await svgToPngBlob(svg, layout.width, layout.height, PNG_SCALE, dsl);
      downloadBlob(blob, `${safeFilename(scoreRef.current.title)}.png`);
      showToast(t.toast.exported);
    } catch (err) {
      showToast(fill(t.toast.exportFailed, { msg: (err as Error).message }));
    }
  }

  /** Copy the text box contents, falling back to the text generated from the score. */
  async function copyDsl() {
    const text = dslText || serializeScore(scoreRef.current);
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(text);
      showToast(t.toast.copied);
    } catch {
      showToast(t.toast.copyFailed);
    }
  }

  async function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith('.png')) {
        const dsl = dslFromPng(await file.arrayBuffer());
        if (!dsl) {
          showToast(t.toast.pngNoMeta);
          return;
        }
        if (applyDsl(dsl)) showToast(t.toast.restoredPng);
        return;
      }
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed: unknown = JSON.parse(text);
        if (!isScore(parsed)) {
          showToast(t.toast.invalidJson);
          return;
        }
        apply(normalizeScore(parsed));
        setCursor({ m: 0, c: 0, s: 6 });
        showToast(t.toast.loadedJson);
        return;
      }
      if (applyDsl(text)) showToast(t.toast.loadedText);
    } catch (err) {
      showToast(fill(t.toast.importFailed, { msg: (err as Error).message }));
    }
  }

  /** Drop a PNG exported by this app (or a text file) anywhere on the page to load it. */
  function hasFiles(e: React.DragEvent): boolean {
    return Array.from(e.dataTransfer.types).includes('Files');
  }

  function onDragEnter(e: React.DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    setDragging(true);
  }

  function onDragOver(e: React.DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  }

  function onDragLeave() {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  }

  function onDrop(e: React.DragEvent) {
    if (!hasFiles(e)) return;
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    void handleFiles(e.dataTransfer.files);
  }

  async function onShare() {
    const url = shareUrl(scoreRef.current);
    history.replaceState(null, '', url);
    let copied = false;
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
    } catch {
      copied = false;
    }
    if (url.length > SHARE_URL_WARN_LENGTH) {
      const template = copied ? t.toast.shareLongCopied : t.toast.shareLongManual;
      showToast(fill(template, { n: url.length }), 5000);
      return;
    }
    showToast(copied ? t.toast.shareCopied : t.toast.shareManual);
  }

  function togglePlay() {
    if (playing) {
      playbackRef.current?.stop();
      playbackRef.current = null;
      setPlaying(false);
      setPlayingAt(null);
      return;
    }
    playbackRef.current = playScore(
      scoreRef.current,
      cursor.m,
      () => {
        playbackRef.current = null;
        setPlaying(false);
        setPlayingAt(null);
      },
      setPlayingAt,
    );
    setPlaying(true);
  }

  /* -------------------------------- Keyboard input -------------------------------- */

  keyHandlerRef.current = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;

    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && e.key.toLowerCase() === 'c') {
      if (!selection) return;
      e.preventDefault();
      copySelected();
      return;
    }
    if (mod && e.key.toLowerCase() === 'v') {
      if (!clipboardRef.current) return;
      e.preventDefault();
      pasteSelected();
      return;
    }
    if (mod || e.altKey) return;
    if (e.key === 'Escape') {
      if (selection) {
        e.preventDefault();
        setSelection(null);
      }
      return;
    }

    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      typeDigit(e.key);
      return;
    }

    switch (e.key) {
      case 'Backspace':
        e.preventDefault();
        if (selection) deleteSelected();
        else if (noteAtCursor) clearNote();
        else deleteColumn();
        break;
      case 'Delete':
        e.preventDefault();
        if (selection) deleteSelected();
        else deleteColumn();
        break;
      case 'Enter':
        e.preventDefault();
        insertColumnAfter();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        moveCursor(-1, 0);
        break;
      case 'ArrowRight':
        e.preventDefault();
        moveCursor(1, 0);
        break;
      case 'ArrowUp':
        e.preventDefault();
        moveCursor(0, -1);
        break;
      case 'ArrowDown':
        e.preventDefault();
        moveCursor(0, 1);
        break;
      case '[':
        e.preventDefault();
        stepDuration(-1);
        break;
      case ']':
        e.preventDefault();
        stepDuration(1);
        break;
      case '.':
        e.preventDefault();
        setColumnDuration(duration, !dotted);
        break;
      case 'x':
        e.preventDefault();
        setNoteAt(cursor, 'x');
        break;
      case 'h':
        e.preventDefault();
        toggleLink('hammer');
        break;
      case 'p':
        e.preventDefault();
        toggleLink('pull');
        break;
      case 't':
        e.preventDefault();
        toggleLink('tie');
        break;
      case '/':
        e.preventDefault();
        toggleLink('slideUp');
        break;
      case '\\':
        e.preventDefault();
        toggleLink('slideDown');
        break;
      case 'b':
        e.preventDefault();
        toggleFlag('bend');
        break;
      case 'v':
        e.preventDefault();
        toggleFlag('vibrato');
        break;
      case 'g':
        e.preventDefault();
        toggleSlideTo();
        break;
      case 'a':
        e.preventDefault();
        toggleArpeggio();
        break;
      case '*':
        e.preventDefault();
        toggleHarmonic();
        break;
      default:
        break;
    }
  };

  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  /* ---------------------------------- Render ---------------------------------- */

  const timeValue = `${score.timeNum}/${score.timeDen}`;
  const timeChoices = TIME_OPTIONS.includes(timeValue) ? TIME_OPTIONS : [timeValue, ...TIME_OPTIONS];
  const tech = noteAtCursor?.tech;

  return (
    <div
      className="app"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            {/* Same art as public/favicon.svg, so the tab and the page agree. */}
            <svg viewBox="0 0 64 64" width="42" height="42">
              <rect width="64" height="64" rx="14" fill="#1f2328" />
              <path
                d="M11 32 C19 16 25 16 32 32 C39 48 45 48 53 32"
                fill="none"
                stroke="#fbbf24"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <div className="brand-text">
            <h1>{t.appTitle}</h1>
            <p>{t.appSubtitle}</p>
          </div>
        </div>

        <nav className="view-tabs">
          <button type="button" className={view === 'editor' ? 'active' : ''} onClick={() => setView('editor')}>
            {t.views.editor}
          </button>
          <button type="button" className={view === 'extras' ? 'active' : ''} onClick={() => setView('extras')}>
            {t.views.extras}
          </button>
        </nav>

        <div className="top-actions">
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.json,.txt,image/png,application/json,text/plain"
            style={{ display: 'none' }}
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <button type="button" className="btn ghost" onClick={() => void onShare()}>
            {t.topbar.share}
          </button>
          <button type="button" className="btn ghost" onClick={togglePlay}>
            {playing ? t.topbar.stop : t.topbar.play}
          </button>
          <button type="button" className="btn ghost" onClick={() => fileInputRef.current?.click()}>
            {t.topbar.import}
          </button>
          <button type="button" className="btn primary" onClick={() => void exportPng()}>
            {t.topbar.exportPng}
          </button>
        </div>
      </header>

      {view === 'editor' ? (
      <div className="workspace">
        <main className="stage">
          <div className="toolbar">
            <div className="tool-group">
              <span className="tool-label">{t.toolbar.duration}</span>
              {DURATION_ORDER.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`tool-btn ${duration === d ? 'active' : ''}`}
                  onClick={() => setColumnDuration(d, dotted)}
                  title={t.durationTitles[d]}
                >
                  {t.durations[d]}
                </button>
              ))}
              <button
                type="button"
                className={`tool-btn ${dotted ? 'active' : ''}`}
                onClick={() => setColumnDuration(duration, !dotted)}
                title={t.toolbar.dottedTitle}
              >
                {t.toolbar.dotted}
              </button>
            </div>

            <div className="tool-group">
              <span className="tool-label">{t.toolbar.techniques}</span>
              <button
                type="button"
                className={`tool-btn ${tech?.link === 'hammer' ? 'active' : ''}`}
                onClick={() => toggleLink('hammer')}
                title={t.toolbar.hammerTitle}
              >
                {t.toolbar.hammer}
              </button>
              <button
                type="button"
                className={`tool-btn ${tech?.link === 'pull' ? 'active' : ''}`}
                onClick={() => toggleLink('pull')}
                title={t.toolbar.pullTitle}
              >
                {t.toolbar.pull}
              </button>
              <button
                type="button"
                className={`tool-btn ${tech?.link === 'slideUp' ? 'active' : ''}`}
                onClick={() => toggleLink('slideUp')}
                title={t.toolbar.slideUpTitle}
              >
                {t.toolbar.slideUp}
              </button>
              <button
                type="button"
                className={`tool-btn ${tech?.link === 'slideDown' ? 'active' : ''}`}
                onClick={() => toggleLink('slideDown')}
                title={t.toolbar.slideDownTitle}
              >
                {t.toolbar.slideDown}
              </button>
              <button
                type="button"
                className={`tool-btn ${tech?.link === 'tie' ? 'active' : ''}`}
                onClick={() => toggleLink('tie')}
                title={t.toolbar.tieTitle}
              >
                {t.toolbar.tie}
              </button>
              <button
                type="button"
                className={`tool-btn ${tech?.vibrato ? 'active' : ''}`}
                onClick={() => toggleFlag('vibrato')}
                title={t.toolbar.vibratoTitle}
              >
                {t.toolbar.vibrato}
              </button>
              <div className="slide-to-wrap" ref={slideToWrapRef}>
                <button
                  type="button"
                  className={`tool-btn ${typeof tech?.slideTo === 'number' ? 'active' : ''}`}
                  onClick={toggleSlideTo}
                  title={t.toolbar.slideToTitle}
                  aria-expanded={slideToOpen}
                >
                  {t.toolbar.slideTo}
                </button>
                {slideToOpen && (
                  <div className="slide-to-pop">
                    <input
                      ref={slideToInputRef}
                      className="tool-input"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={2}
                      autoComplete="off"
                      value={typeof tech?.slideTo === 'number' ? String(tech.slideTo) : ''}
                      disabled={typeof noteAtCursor?.fret !== 'number'}
                      placeholder={t.toolbar.slideToPlaceholder}
                      aria-label={t.toolbar.slideToInputTitle}
                      title={t.toolbar.slideToInputTitle}
                      onChange={(e) => setSlideToTarget(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === 'Escape') {
                          e.preventDefault();
                          setSlideToOpen(false);
                        }
                      }}
                    />
                  </div>
                )}
              </div>
              <button
                type="button"
                className={`tool-btn ${tech?.bend ? 'active' : ''}`}
                onClick={() => toggleFlag('bend')}
                title={t.toolbar.bendTitle}
              >
                {t.toolbar.bend}
              </button>
              <button
                type="button"
                className={`tool-btn ${tech?.harmonic === 'natural' ? 'active' : ''}`}
                onClick={toggleHarmonic}
                title={t.toolbar.harmonicTitle}
              >
                {t.toolbar.harmonic}
              </button>
              <button
                type="button"
                className={`tool-btn ${tech?.ghost ? 'active' : ''}`}
                onClick={toggleGhost}
                title={t.toolbar.ghostTitle}
              >
                {t.toolbar.ghost}
              </button>
              <button
                type="button"
                className={`tool-btn ${arpAtCursor ? 'active' : ''}`}
                onClick={toggleArpeggio}
                title={t.toolbar.arpeggioTitle}
              >
                {t.toolbar.arpeggio}
              </button>
              <button type="button" className="tool-btn" onClick={() => setNoteAt(cursor, 'x')} title={t.toolbar.deadTitle}>
                {t.toolbar.dead}
              </button>
              <button type="button" className="tool-btn" onClick={clearNote} title={t.toolbar.clearNoteTitle}>
                {t.toolbar.clearNote}
              </button>
            </div>

            <div className="tool-group">
              <span className="tool-label">{t.toolbar.groupColumns}</span>
              <button type="button" className="tool-btn" onClick={insertColumnAfter} title={t.toolbar.insertColumnTitle}>
                {t.toolbar.insertColumn}
              </button>
              <button
                type="button"
                className="tool-btn"
                onClick={() => (selection?.kind === 'columns' ? deleteSelected() : deleteColumn())}
                title={t.toolbar.deleteColumnTitle}
              >
                {t.toolbar.deleteColumn}
              </button>
              <button type="button" className="tool-btn" onClick={addMeasure}>
                {t.toolbar.addMeasure}
              </button>
              <button type="button" className="tool-btn" onClick={removeMeasure}>
                {t.toolbar.removeMeasure}
              </button>
              <button type="button" className="tool-btn" onClick={clearMeasure}>
                {t.toolbar.clearMeasure}
              </button>
            </div>

            <div className="tool-group">
              <button type="button" className="tool-btn" onClick={undo} title={t.toolbar.undoTitle}>
                {t.toolbar.undo}
              </button>
              <button type="button" className="tool-btn" onClick={redo} title={t.toolbar.redoTitle}>
                {t.toolbar.redo}
              </button>
              <button type="button" className="tool-btn" onClick={clearScore} title={t.toolbar.clearTitle}>
                {t.toolbar.clear}
              </button>
            </div>
          </div>

          <div className="sheet-scroll">
            <div className="sheet">
              <TabSvg
                score={score}
                layout={layout}
                cursor={cursor}
                selection={selection}
                playhead={playing ? playingAt : null}
                svgRef={svgRef}
                onCellClick={handleCellClick}
                onSelect={setSelection}
              />
            </div>
          </div>

          <div className="keypad">
            <span className="tool-label">{t.keypad.label}</span>
            <select className="select" value={cursor.s} onChange={(e) => setCursor({ ...cursor, s: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6].map((s) => (
                <option key={s} value={s}>
                  {fill(t.keypad.stringOption, { n: s })}
                </option>
              ))}
            </select>
            {['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button key={d} type="button" className="key-btn" onClick={() => setNoteAt(cursor, Number(d))}>
                {d}
              </button>
            ))}
            <button type="button" className="key-btn" onClick={() => setNoteAt(cursor, 'x')}>
              x
            </button>
            <button type="button" className="key-btn" onClick={() => (selection ? deleteSelected() : clearNote())}>
              ⌫
            </button>
          </div>
        </main>

        <aside className="side">
          <details className="panel collapsible" open>
            <summary>{t.info.heading}</summary>
            <label className="field">
              <span>{t.info.title}</span>
              <input value={score.title} onChange={(e) => patchMeta({ title: e.target.value })} placeholder={t.info.titlePlaceholder} />
            </label>
            <label className="field">
              <span>{t.info.artist}</span>
              <input value={score.artist} onChange={(e) => patchMeta({ artist: e.target.value })} placeholder={t.info.artistPlaceholder} />
            </label>
            <div className="field-row">
              <label className="field">
                <span>{t.info.tempo}</span>
                <NumberField value={score.tempo} min={20} max={260} onCommit={(tempo) => patchMeta({ tempo })} />
              </label>
              <label className="field">
                <span>{t.info.time}</span>
                <select
                  value={timeValue}
                  onChange={(e) => {
                    const [num, den] = e.target.value.split('/').map(Number);
                    patchMeta({ timeNum: num, timeDen: den });
                  }}
                >
                  {timeChoices.map((tv) => (
                    <option key={tv} value={tv}>
                      {tv}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{t.info.barsPerRow}</span>
                <select value={measuresPerRow} onChange={(e) => setMeasuresPerRow(Number(e.target.value))}>
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {fill(t.info.barsOption, { n })}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span>{t.info.capo}</span>
                <NumberField value={score.capo ?? 0} min={0} max={12} onCommit={(capo) => patchMeta({ capo })} />
              </label>
              <label className="field">
                <span>{t.info.key}</span>
                <input
                  value={score.key ?? ''}
                  onChange={(e) => patchMeta({ key: e.target.value })}
                  placeholder={t.info.keyPlaceholder}
                />
              </label>
            </div>
            <p className="hint">{t.info.tuningHint}</p>
          </details>

          <details className="panel collapsible" open>
            <summary>{t.chords.heading}</summary>
            <label className="field">
              <span>{t.chords.name}</span>
              <input
                value={chordName}
                onChange={(e) => {
                  setChordName(e.target.value);
                  autoChordNameRef.current = '';
                  const known = lookupChordFrets(e.target.value);
                  if (known) setChordFrets(known.map((fret) => String(fret)));
                }}
                placeholder={t.chords.namePlaceholder}
              />
            </label>
            <span className="tool-label">{t.chords.frets}</span>
            <div className="chord-frets">
              {[6, 5, 4, 3, 2, 1].map((stringNo, i) => (
                <label key={stringNo} className="chord-fret">
                  <input
                    value={chordFrets[i]}
                    onChange={(e) => {
                      const next = chordFrets.map((v, j) => (j === i ? e.target.value : v));
                      setChordFrets(next);
                      const currentName = chordName.trim();
                      if (currentName !== '' && currentName !== autoChordNameRef.current) return;
                      const guessed = identifyChord(parseChordFretInput(next));
                      if (guessed) {
                        autoChordNameRef.current = guessed;
                        setChordName(guessed);
                      } else if (currentName !== '') {
                        autoChordNameRef.current = '';
                        setChordName('');
                      }
                    }}
                    maxLength={2}
                    inputMode="numeric"
                    aria-label={`${STRING_LABELS[stringNo - 1]} string`}
                  />
                  <span>{STRING_LABELS[stringNo - 1]}</span>
                </label>
              ))}
            </div>
            <p className="hint">{t.chords.hint}</p>
            <div className="btn-row">
              <button type="button" className="btn" onClick={saveChord}>
                {chordAtCursor ? t.chords.update : t.chords.add}
              </button>
              <button
                type="button"
                className="btn ghost"
                onClick={() => (selection?.kind === 'chords' ? deleteSelected() : deleteChord())}
                disabled={!chordAtCursor && selection?.kind !== 'chords'}
              >
                {t.chords.delete}
              </button>
            </div>
          </details>

          <details className="panel collapsible">
            <summary>{t.help.shortcutsHeading}</summary>
            <div className="help">
              <ul>
                {t.help.shortcuts.map((item, i) => (
                  <li key={i}>{rich(item)}</li>
                ))}
              </ul>
            </div>
          </details>
        </aside>
      </div>
      ) : (
      <div className="extras-scroll">
        <div className="extras">
          <section className="panel">
            <h2>{t.dslPanel.heading}</h2>
            <div className="dsl-wrap">
              <textarea
                ref={dslRef}
                className="dsl-text"
                value={dslText}
                onChange={(e) => changeDsl(e.target.value)}
                rows={2}
                spellCheck={false}
                placeholder={`${t.dslPanel.sampleNote}\n${SAMPLE_DSL}`}
              />
              <button
                type="button"
                className="copy-btn"
                onClick={() => void copyDsl()}
                title={t.dslPanel.copy}
                aria-label={t.dslPanel.copy}
              >
                <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3">
                  <rect x="5.5" y="2.5" width="8" height="9" rx="1.5" />
                  <path d="M10.5 5.5H4.5A1.5 1.5 0 0 0 3 7v6.5A1.5 1.5 0 0 0 4.5 15H9" />
                </svg>
              </button>
            </div>
            {dslErrors.length > 0 ? (
              <ul className="error-list">
                {dslErrors.slice(0, 5).map((err, i) => (
                  <li key={i}>{formatParseError(err, t)}</li>
                ))}
              </ul>
            ) : null}
            <p className="hint">{t.dslPanel.pngHint}</p>
          </section>

          <section className="panel">
            <h2>{t.help.syntaxSummary}</h2>
            <div className="help">
              <pre>{t.help.example}</pre>
              <ul>
                {t.help.items.map((item, i) => (
                  <li key={i}>{rich(item)}</li>
                ))}
              </ul>
            </div>
          </section>
        </div>
      </div>
      )}

      {dragging ? <div className="drop-overlay">{t.dropHint}</div> : null}
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
