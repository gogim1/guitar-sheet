import { useEffect, useMemo, useRef, useState } from 'react';
import type { Cursor, Duration, LinkType, Note, Score } from './model/types';
import { defaultScore, restMeasure, SAMPLE_DSL, uid } from './model/score';
import { parseDsl, serializeScore } from './model/dsl';
import { layoutScore } from './render/layout';
import TabSvg from './render/TabSvg';
import { downloadBlob, safeFilename, svgToPngBlob } from './lib/png';
import { dslFromPng } from './lib/pngMeta';
import { isScore, loadFromHash, loadSaved, saveScore, shareUrl } from './lib/storage';
import { playScore, type Playback } from './lib/audio';

const DURATION_ORDER: Duration[] = [32, 16, 8, 4, 2, 1];
const DURATION_LABEL: Record<Duration, string> = { 1: '全', 2: '二分', 4: '四分', 8: '八分', 16: '十六', 32: '三二' };
const TIME_OPTIONS = ['4/4', '3/4', '2/4', '6/8', '12/8', '5/4'];

function initialScore(): Score {
  return loadFromHash() ?? loadSaved() ?? defaultScore();
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeScore(input: Score): Score {
  return {
    ...input,
    measures: input.measures.map((m) => ({
      id: typeof m.id === 'string' && m.id ? m.id : uid(),
      columns: Array.isArray(m.columns) ? m.columns : [],
    })),
  };
}

export default function App() {
  const [score, setScore] = useState<Score>(initialScore);
  const scoreRef = useRef(score);
  const pastRef = useRef<Score[]>([]);
  const futureRef = useRef<Score[]>([]);

  const [cursor, setCursor] = useState<Cursor>({ m: 0, c: 0, s: 6 });
  const [duration, setDuration] = useState<Duration>(8);
  const [dotted, setDotted] = useState(false);
  const [measuresPerRow, setMeasuresPerRow] = useState<number>(() => {
    const saved = Number(localStorage.getItem('guitar-sheet:per-row'));
    return Number.isFinite(saved) && saved >= 1 ? saved : 4;
  });
  const [pngScale, setPngScale] = useState(2);
  const [dslText, setDslText] = useState('');
  const [dslErrors, setDslErrors] = useState<string[]>([]);
  const [playing, setPlaying] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const playbackRef = useRef<Playback | null>(null);
  const toastTimerRef = useRef(0);
  const digitRef = useRef({ digits: '', at: 0, timer: 0 });
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});

  const layout = useMemo(() => layoutScore(score, { measuresPerRow }), [score, measuresPerRow]);
  const noteAtCursor = score.measures[cursor.m]?.columns[cursor.c]?.notes.find((n) => n.string === cursor.s);

  /* ------------------------------ 历史与状态 ------------------------------ */

  function apply(next: Score, record = true) {
    if (next === scoreRef.current) return;
    if (record) {
      pastRef.current.push(scoreRef.current);
      if (pastRef.current.length > 150) pastRef.current.shift();
      futureRef.current = [];
    }
    scoreRef.current = next;
    setScore(next);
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
  }

  function redo() {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(scoreRef.current);
    scoreRef.current = next;
    setScore(next);
  }

  function showToast(message: string) {
    setToast(message);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }

  useEffect(() => {
    scoreRef.current = score;
  }, [score]);

  useEffect(() => {
    const m = clamp(cursor.m, 0, score.measures.length - 1);
    const cols = score.measures[m]?.columns.length ?? 0;
    const c = cols === 0 ? 0 : clamp(cursor.c, 0, cols - 1);
    const s = clamp(cursor.s, 1, 6);
    if (m !== cursor.m || c !== cursor.c || s !== cursor.s) setCursor({ m, c, s });
  }, [score, cursor]);

  // 光标所在列的时值同步回工具栏
  useEffect(() => {
    const col = score.measures[cursor.m]?.columns[cursor.c];
    if (!col) return;
    if (col.duration !== duration) setDuration(col.duration);
    if (!!col.dotted !== dotted) setDotted(!!col.dotted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cursor.m, cursor.c, score]);

  useEffect(() => {
    // 从分享链接载入后清掉 hash，避免后续编辑被旧 hash 覆盖
    if (window.location.hash.startsWith('#d=')) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => saveScore(score), 350);
    return () => window.clearTimeout(timer);
  }, [score]);

  useEffect(() => {
    localStorage.setItem('guitar-sheet:per-row', String(measuresPerRow));
  }, [measuresPerRow]);

  useEffect(() => () => playbackRef.current?.stop(), []);

  /* -------------------------------- 音符编辑 -------------------------------- */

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

  function toggleGhost() {
    mutateCurrentNote((n) => {
      if (typeof n.fret !== 'number') return n;
      const tech = { ...(n.tech ?? {}) };
      if (tech.ghost) delete tech.ghost;
      else tech.ghost = true;
      return { ...n, tech };
    });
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

  /* ------------------------------- 列与小节 ------------------------------- */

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
    const measures = scoreRef.current.measures.slice();
    measures[cursor.m] = { ...measure, columns };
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
    const measures = scoreRef.current.measures.slice();
    measures[cursor.m] = { ...measure, columns };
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

  function patchMeta(patch: Partial<Score>) {
    apply({ ...scoreRef.current, ...patch }, false);
  }

  /* -------------------------------- 光标移动 -------------------------------- */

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

  /* -------------------------------- 文本往返 -------------------------------- */

  function applyDsl(text: string): boolean {
    const result = parseDsl(text);
    setDslText(text);
    if (result.errors.length > 0) {
      setDslErrors(result.errors);
      showToast(`解析失败：${result.errors[0]}`);
      return false;
    }
    setDslErrors([]);
    apply(result.score);
    setCursor({ m: 0, c: 0, s: 6 });
    return true;
  }

  function refreshDsl() {
    setDslText(serializeScore(scoreRef.current));
    setDslErrors([]);
  }

  /* ------------------------------ 导出 / 导入 ------------------------------ */

  async function exportPng() {
    const svg = svgRef.current;
    if (!svg) return;
    try {
      const dsl = serializeScore(scoreRef.current);
      const blob = await svgToPngBlob(svg, layout.width, layout.height, pngScale, dsl);
      downloadBlob(blob, `${safeFilename(scoreRef.current.title)}.png`);
      showToast(`PNG 已导出（${pngScale}x，含谱面文本）`);
    } catch (err) {
      showToast(`导出失败：${(err as Error).message}`);
    }
  }

  function downloadText(filename: string, text: string, type: string) {
    downloadBlob(new Blob([text], { type }), filename);
    showToast(`已下载 ${filename}`);
  }

  async function handleFiles(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    try {
      if (file.name.toLowerCase().endsWith('.png')) {
        const dsl = dslFromPng(await file.arrayBuffer());
        if (!dsl) {
          showToast('这张 PNG 里没有内嵌的谱面文本');
          return;
        }
        if (applyDsl(dsl)) showToast('已从 PNG 元信息还原谱面');
        return;
      }
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed: unknown = JSON.parse(text);
        if (!isScore(parsed)) {
          showToast('JSON 不是有效的谱面文件');
          return;
        }
        apply(normalizeScore(parsed));
        setCursor({ m: 0, c: 0, s: 6 });
        showToast('已载入 JSON 谱面');
        return;
      }
      if (applyDsl(text)) showToast('已从文本载入谱面');
    } catch (err) {
      showToast(`导入失败：${(err as Error).message}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function onShare() {
    const url = shareUrl(scoreRef.current);
    history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url);
      showToast('分享链接已复制');
    } catch {
      showToast('分享链接已生成，请从地址栏复制');
    }
  }

  function togglePlay() {
    if (playing) {
      playbackRef.current?.stop();
      playbackRef.current = null;
      setPlaying(false);
      return;
    }
    playbackRef.current = playScore(scoreRef.current, cursor.m, () => {
      playbackRef.current = null;
      setPlaying(false);
    });
    setPlaying(true);
  }

  function newScore() {
    if (!window.confirm('清空当前谱面并新建？')) return;
    const next = defaultScore();
    apply(next);
    setDslText('');
    setDslErrors([]);
    setCursor({ m: 0, c: 0, s: 6 });
  }

  /* -------------------------------- 键盘输入 -------------------------------- */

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
    if (mod || e.altKey) return;

    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      typeDigit(e.key);
      return;
    }

    switch (e.key) {
      case 'Backspace':
        e.preventDefault();
        if (noteAtCursor) clearNote();
        else deleteColumn();
        break;
      case 'Delete':
        e.preventDefault();
        deleteColumn();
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

  /* --------------------------------- 渲染 --------------------------------- */

  const timeValue = `${score.timeNum}/${score.timeDen}`;
  const timeChoices = TIME_OPTIONS.includes(timeValue) ? TIME_OPTIONS : [timeValue, ...TIME_OPTIONS];
  const tech = noteAtCursor?.tech;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">TAB</span>
          <div className="brand-text">
            <h1>吉他指弹谱</h1>
            <p>六线谱编写 · PNG 导出 · 文本往返</p>
          </div>
        </div>
        <div className="top-actions">
          <label className="btn ghost file-label">
            导入
            <input
              ref={fileInputRef}
              type="file"
              accept=".png,.json,.txt,.tab,text/plain"
              onChange={(e) => void handleFiles(e.target.files)}
            />
          </label>
          <button type="button" className="btn ghost" onClick={() => void onShare()}>
            分享链接
          </button>
          <button type="button" className="btn ghost" onClick={togglePlay}>
            {playing ? '停止' : '试听'}
          </button>
          <select className="select" value={pngScale} onChange={(e) => setPngScale(Number(e.target.value))} title="PNG 倍率">
            <option value={2}>2x</option>
            <option value={3}>3x</option>
            <option value={4}>4x</option>
          </select>
          <button type="button" className="btn primary" onClick={() => void exportPng()}>
            导出 PNG
          </button>
        </div>
      </header>

      <div className="workspace">
        <main className="stage">
          <div className="toolbar">
            <div className="tool-group">
              <span className="tool-label">时值</span>
              {DURATION_ORDER.map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`tool-btn ${duration === d ? 'active' : ''}`}
                  onClick={() => setColumnDuration(d, dotted)}
                  title={DURATION_LABEL[d]}
                >
                  {DURATION_LABEL[d]}
                </button>
              ))}
              <button
                type="button"
                className={`tool-btn ${dotted ? 'active' : ''}`}
                onClick={() => setColumnDuration(duration, !dotted)}
                title="附点（.）"
              >
                ·附点
              </button>
            </div>

            <div className="tool-group">
              <span className="tool-label">技巧</span>
              <button type="button" className={`tool-btn ${tech?.link === 'hammer' ? 'active' : ''}`} onClick={() => toggleLink('hammer')} title="击弦 h">
                h 击弦
              </button>
              <button type="button" className={`tool-btn ${tech?.link === 'pull' ? 'active' : ''}`} onClick={() => toggleLink('pull')} title="勾弦 p">
                p 勾弦
              </button>
              <button type="button" className={`tool-btn ${tech?.link === 'slideUp' ? 'active' : ''}`} onClick={() => toggleLink('slideUp')} title="上滑音 /">
                / 上滑
              </button>
              <button type="button" className={`tool-btn ${tech?.link === 'slideDown' ? 'active' : ''}`} onClick={() => toggleLink('slideDown')} title="下滑音 \">
                \ 下滑
              </button>
              <button type="button" className={`tool-btn ${tech?.link === 'tie' ? 'active' : ''}`} onClick={() => toggleLink('tie')} title="连音线 t">
                ⌒ 连音
              </button>
              <button type="button" className={`tool-btn ${tech?.vibrato ? 'active' : ''}`} onClick={() => toggleFlag('vibrato')} title="揉弦 v">
                ~ 揉弦
              </button>
              <button type="button" className={`tool-btn ${tech?.bend ? 'active' : ''}`} onClick={() => toggleFlag('bend')} title="推弦 b">
                b 推弦
              </button>
              <button type="button" className={`tool-btn ${tech?.harmonic === 'natural' ? 'active' : ''}`} onClick={toggleHarmonic} title="自然泛音 *">
                ◇ 泛音
              </button>
              <button type="button" className={`tool-btn ${tech?.ghost ? 'active' : ''}`} onClick={toggleGhost} title="幽灵音 ( )">
                ( ) 幽灵
              </button>
              <button type="button" className="tool-btn" onClick={() => setNoteAt(cursor, 'x')} title="闷音 x">
                x 闷音
              </button>
              <button type="button" className="tool-btn" onClick={clearNote} title="清除该弦的音">
                清音
              </button>
            </div>

            <div className="tool-group">
              <span className="tool-label">列 / 小节</span>
              <button type="button" className="tool-btn" onClick={insertColumnAfter} title="插入列（Enter）">
                + 列
              </button>
              <button type="button" className="tool-btn" onClick={deleteColumn} title="删除列（Delete）">
                − 列
              </button>
              <button type="button" className="tool-btn" onClick={addMeasure}>
                + 小节
              </button>
              <button type="button" className="tool-btn" onClick={removeMeasure}>
                − 小节
              </button>
              <button type="button" className="tool-btn" onClick={clearMeasure}>
                清空小节
              </button>
            </div>

            <div className="tool-group">
              <button type="button" className="tool-btn" onClick={undo} title="撤销 Ctrl+Z">
                撤销
              </button>
              <button type="button" className="tool-btn" onClick={redo} title="重做 Ctrl+Shift+Z">
                重做
              </button>
              <button type="button" className="tool-btn" onClick={newScore}>
                新建
              </button>
            </div>
          </div>

          <div className="sheet-scroll">
            <div className="sheet">
              <TabSvg score={score} layout={layout} cursor={cursor} svgRef={svgRef} onCellClick={handleCellClick} />
            </div>
          </div>

          <div className="keypad">
            <span className="tool-label">虚拟键盘</span>
            <select className="select" value={cursor.s} onChange={(e) => setCursor({ ...cursor, s: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6].map((s) => (
                <option key={s} value={s}>
                  {s} 弦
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
            <button type="button" className="key-btn" onClick={clearNote}>
              ⌫
            </button>
          </div>
        </main>

        <aside className="side">
          <section className="panel">
            <h2>谱面信息</h2>
            <label className="field">
              <span>标题</span>
              <input value={score.title} onChange={(e) => patchMeta({ title: e.target.value })} placeholder="未命名谱子" />
            </label>
            <label className="field">
              <span>作者</span>
              <input value={score.artist} onChange={(e) => patchMeta({ artist: e.target.value })} placeholder="可选" />
            </label>
            <div className="field-row">
              <label className="field">
                <span>速度</span>
                <input
                  type="number"
                  min={20}
                  max={260}
                  value={score.tempo}
                  onChange={(e) => patchMeta({ tempo: clamp(Number(e.target.value) || 90, 20, 260) })}
                />
              </label>
              <label className="field">
                <span>拍号</span>
                <select
                  value={timeValue}
                  onChange={(e) => {
                    const [num, den] = e.target.value.split('/').map(Number);
                    patchMeta({ timeNum: num, timeDen: den });
                  }}
                >
                  {timeChoices.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>每行小节</span>
                <select value={measuresPerRow} onChange={(e) => setMeasuresPerRow(Number(e.target.value))}>
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} 小节
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <p className="hint">调弦固定为标准调弦 EADGBE；空标题时导出图只有调弦与速度信息。</p>
          </section>

          <section className="panel">
            <h2>文本 / DSL</h2>
            <textarea
              className="dsl-text"
              value={dslText}
              onChange={(e) => setDslText(e.target.value)}
              rows={12}
              spellCheck={false}
              placeholder="从谱面生成，或粘贴文本后应用"
            />
            {dslErrors.length > 0 ? (
              <ul className="error-list">
                {dslErrors.slice(0, 5).map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            ) : null}
            <div className="btn-row">
              <button type="button" className="btn" onClick={() => applyDsl(dslText)}>
                应用到谱面
              </button>
              <button type="button" className="btn ghost" onClick={refreshDsl}>
                从谱面生成
              </button>
              <button type="button" className="btn ghost" onClick={() => applyDsl(SAMPLE_DSL)}>
                示例
              </button>
            </div>
          </section>

          <section className="panel">
            <h2>文件</h2>
            <div className="btn-row">
              <button type="button" className="btn ghost" onClick={() => downloadText(`${safeFilename(score.title)}.txt`, serializeScore(score), 'text/plain')}>
                下载 DSL
              </button>
              <button type="button" className="btn ghost" onClick={() => downloadText(`${safeFilename(score.title)}.json`, JSON.stringify(score, null, 2), 'application/json')}>
                下载 JSON
              </button>
              <button type="button" className="btn ghost" onClick={() => fileInputRef.current?.click()}>
                导入文件
              </button>
            </div>
            <p className="hint">导出的 PNG 里内嵌了 DSL 文本：把 PNG 拖回「导入」即可还原成可编辑的谱子。</p>
          </section>

          <section className="panel">
            <details>
              <summary>语法与快捷键</summary>
              <div className="help">
                <h3>DSL 文本格式</h3>
                <pre>{`title: 曲名
artist: 作者
tempo: 90
time: 4/4

| q:1-0 e:1-2 e:1-3 e:1-0 |`}</pre>
                <ul>
                  <li><code>6-0</code>：弦号-品（1 是高音 e 弦，6 是低音 E 弦）</li>
                  <li><code>1-0+2-1+3-0</code>：同一列多个音（和弦）</li>
                  <li>时值前缀 <code>w h q e s t</code> = 全 / 二分 / 四分 / 八分 / 十六 / 三十二，<code>e.</code> 为附点；省略则沿用上一个</li>
                  <li><code>r</code> 休止；<code>|</code> 小节线</li>
                  <li>后缀：<code>h</code> 击弦 <code>p</code> 勾弦 <code>/</code> 上滑 <code>\\</code> 下滑 <code>t</code> 连音线 <code>~</code> 揉弦 <code>b</code> 推弦 <code>*</code> 自然泛音 <code>12&lt;12&gt;</code> 人工泛音</li>
                  <li><code>1-x</code> 闷音；<code>1-(5)</code> 幽灵音</li>
                </ul>
                <h3>快捷键</h3>
                <ul>
                  <li><code>0-9</code> 输入品位（连按两位输入 10 以上）</li>
                  <li><code>←/→/↑/↓</code> 移动光标，<code>Enter</code> 插入列，<code>Delete</code> 删除列</li>
                  <li><code>x</code> 闷音，<code>h/p/t</code> 击勾连连音，<code>/ \\</code> 滑音，<code>b</code> 推弦，<code>v</code> 揉弦，<code>*</code> 泛音</li>
                  <li><code>[</code> / <code>]</code> 改时值，<code>.</code> 附点，<code>Ctrl+Z</code> 撤销</li>
                </ul>
              </div>
            </details>
          </section>
        </aside>
      </div>

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
