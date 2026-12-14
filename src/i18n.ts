import type { Duration } from './model/types';
import type { ParseError } from './model/dsl';

export type Lang = 'en' | 'zh';

/* ------------------------------ English ------------------------------ */

const en = {
  documentTitle: 'Guitar Tab Sheet',
  appTitle: 'Guitar Tab Sheet',
  appSubtitle: 'Tablature editor · PNG export · text round-trip',
  languageButton: '中文',
  languageTitle: 'Switch to Chinese',

  topbar: {
    import: 'Import',
    share: 'Share link',
    play: 'Play',
    stop: 'Stop',
    exportPng: 'Export PNG',
    pngScale: 'PNG scale',
  },

  views: {
    editor: 'Score',
    extras: 'Text & files',
  },

  durations: { 1: '1', 2: '1/2', 4: '1/4', 8: '1/8', 16: '1/16', 32: '1/32' } as Record<Duration, string>,
  durationTitles: {
    1: 'Whole note',
    2: 'Half note',
    4: 'Quarter note',
    8: 'Eighth note',
    16: 'Sixteenth note',
    32: 'Thirty-second note',
  } as Record<Duration, string>,

  toolbar: {
    duration: 'Length',
    dotted: '· Dotted',
    dottedTitle: 'Dotted (.)',
    techniques: 'Techniques',
    hammer: 'h Hammer',
    hammerTitle: 'Hammer-on (h)',
    pull: 'p Pull',
    pullTitle: 'Pull-off (p)',
    slideUp: '/ Slide up',
    slideUpTitle: 'Slide up (/)',
    slideDown: '\\ Slide down',
    slideDownTitle: 'Slide down (\\)',
    tie: '⌒ Tie',
    tieTitle: 'Tie (t)',
    vibrato: '~ Vibrato',
    vibratoTitle: 'Vibrato (v)',
    bend: 'b Bend',
    bendTitle: 'Bend (b)',
    harmonic: '◇ Harmonic',
    harmonicTitle: 'Natural harmonic (*)',
    ghost: '( ) Ghost',
    ghostTitle: 'Ghost note ( )',
    arpeggio: '↑ Arp',
    arpeggioTitle: 'Arpeggio / rolled chord (a)',
    dead: 'x Dead',
    deadTitle: 'Dead note (x)',
    clearNote: 'Clear note',
    clearNoteTitle: 'Clear the note on this string',
    groupColumns: 'Columns / bars',
    insertColumn: '+ Column',
    insertColumnTitle: 'Insert column (Enter)',
    deleteColumn: '− Column',
    deleteColumnTitle: 'Delete column (Delete)',
    addMeasure: '+ Bar',
    removeMeasure: '− Bar',
    clearMeasure: 'Clear bar',
    undo: 'Undo',
    undoTitle: 'Undo (Ctrl+Z)',
    redo: 'Redo',
    redoTitle: 'Redo (Ctrl+Shift+Z)',
    newScore: 'New',
  },

  keypad: {
    label: 'Keypad',
    stringOption: '{n} string',
  },

  info: {
    heading: 'Score info',
    title: 'Title',
    titlePlaceholder: 'Untitled score',
    artist: 'Artist',
    artistPlaceholder: 'Optional',
    tempo: 'Tempo',
    time: 'Time',
    capo: 'Capo',
    key: 'Key',
    keyPlaceholder: 'e.g. C, Am',
    barsPerRow: 'Bars / row',
    barsOption: '{n} bars',
    tuningHint: 'Tuning is fixed to standard EADGBE. Capo and key are printed above the first staff.',
  },

  chords: {
    heading: 'Chord diagrams',
    name: 'Name',
    namePlaceholder: 'e.g. Am7',
    frets: 'Frets (low E → high e)',
    hint: 'The grid is placed above the column at the cursor; base fret is detected automatically.',
    add: 'Add chord',
    update: 'Update chord',
    delete: 'Delete chord',
  },

  dslPanel: {
    heading: 'Text / DSL',
    placeholder: 'Generated from the score, or paste text and apply',
    apply: 'Apply to score',
    generate: 'Generate from score',
    sample: 'Sample',
  },

  files: {
    heading: 'Files',
    downloadDsl: 'Download DSL',
    downloadJson: 'Download JSON',
    import: 'Import file',
    pngHint: 'Exported PNGs embed the DSL text: drag a PNG back into Import to restore an editable score.',
  },

  help: {
    summary: 'Syntax & shortcuts',
    dslHeading: 'DSL text format',
    example: `title: Song title
artist: Artist
tempo: 90
time: 4/4
capo: 2
key: C

| q:1-0 e:1-2 e:1-3 e:1-0 |

chords:
1.1 C x,3,2,0,1,0`,
    items: [
      '`6-0`: string-fret (1 = high e string, 6 = low E string)',
      '`1-0+2-1+3-0`: several notes in one column (chord)',
      'Duration prefixes `w h q e s t` = whole / half / quarter / eighth / sixteenth / thirty-second, add `.` for dotted; omit to keep the previous value',
      '`r` rest; `|` bar line',
      'Suffixes: `h` hammer, `p` pull, `/` slide up, `\\` slide down, `t` tie, `~` vibrato, `b` bend, `*` natural harmonic, `12<12>` artificial harmonic',
      '`1-x` dead note; `1-(5)` ghost note',
      'A trailing `^` rolls a chord upwards (arpeggio), e.g. `q:1-0+2-1+3-0^`',
      '`capo: 2` and `key: C` print capo and key above the first staff',
      'Chord grids: a `chords:` block with `measure.column name frets` lines, frets from low E to high e, e.g. `1.1 C x,3,2,0,1,0`',
    ],
    shortcutsHeading: 'Shortcuts',
    shortcuts: [
      '`0-9` enter a fret (type two digits quickly for 10+)',
      '`←/→/↑/↓` move cursor, `Enter` insert column, `Delete` delete column',
      '`x` dead, `h/p/t` hammer/pull/tie, `/ \\` slides, `b` bend, `v` vibrato, `*` harmonic',
      '`[` / `]` change duration, `.` dotted, `Ctrl+Z` undo',
    ],
  },

  toast: {
    parseFailed: 'Parse failed: {msg}',
    exported: 'PNG exported ({scale}x, score text embedded)',
    exportFailed: 'Export failed: {msg}',
    downloaded: 'Downloaded {name}',
    pngNoMeta: 'This PNG has no embedded tab text',
    restoredPng: 'Score restored from PNG metadata',
    invalidJson: 'That JSON is not a valid score file',
    loadedJson: 'Score loaded from JSON',
    loadedText: 'Score loaded from text',
    importFailed: 'Import failed: {msg}',
    shareCopied: 'Share link copied',
    shareManual: 'Share link generated — copy it from the address bar',
    newConfirm: 'Clear the current score and start a new one?',
  },

  dslErrors: {
    duration: 'Unrecognized duration: {tok}',
    note: 'Unrecognized note: {tok}',
    tempo: 'Invalid tempo: {val}',
    time: 'Invalid time signature: {val}',
    capo: 'Invalid capo: {val}',
    chord: 'Invalid chord line: {val}',
  },
};

export type Dict = typeof en;

/* ------------------------------ 中文 ------------------------------ */

const zh: Dict = {
  documentTitle: '吉他指弹谱',
  appTitle: '吉他指弹谱',
  appSubtitle: '六线谱编写 · PNG 导出 · 文本往返',
  languageButton: 'EN',
  languageTitle: '切换到英文',

  topbar: {
    import: '导入',
    share: '分享链接',
    play: '试听',
    stop: '停止',
    exportPng: '导出 PNG',
    pngScale: 'PNG 倍率',
  },

  views: {
    editor: '谱面',
    extras: '文本与文件',
  },

  durations: { 1: '全', 2: '二分', 4: '四分', 8: '八分', 16: '十六', 32: '三二' } as Record<Duration, string>,
  durationTitles: {
    1: '全音符',
    2: '二分音符',
    4: '四分音符',
    8: '八分音符',
    16: '十六分音符',
    32: '三十二分音符',
  } as Record<Duration, string>,

  toolbar: {
    duration: '时值',
    dotted: '· 附点',
    dottedTitle: '附点（.）',
    techniques: '技巧',
    hammer: 'h 击弦',
    hammerTitle: '击弦 h',
    pull: 'p 勾弦',
    pullTitle: '勾弦 p',
    slideUp: '/ 上滑',
    slideUpTitle: '上滑音 /',
    slideDown: '\\ 下滑',
    slideDownTitle: '下滑音 \\',
    tie: '⌒ 连音',
    tieTitle: '连音线 t',
    vibrato: '~ 揉弦',
    vibratoTitle: '揉弦 v',
    bend: 'b 推弦',
    bendTitle: '推弦 b',
    harmonic: '◇ 泛音',
    harmonicTitle: '自然泛音 *',
    ghost: '( ) 幽灵',
    ghostTitle: '幽灵音 ( )',
    arpeggio: '↑ 琶音',
    arpeggioTitle: '琶音 / 分解和弦（a）',
    dead: 'x 闷音',
    deadTitle: '闷音 x',
    clearNote: '清音',
    clearNoteTitle: '清除该弦的音',
    groupColumns: '列 / 小节',
    insertColumn: '+ 列',
    insertColumnTitle: '插入列（Enter）',
    deleteColumn: '− 列',
    deleteColumnTitle: '删除列（Delete）',
    addMeasure: '+ 小节',
    removeMeasure: '− 小节',
    clearMeasure: '清空小节',
    undo: '撤销',
    undoTitle: '撤销 Ctrl+Z',
    redo: '重做',
    redoTitle: '重做 Ctrl+Shift+Z',
    newScore: '新建',
  },

  keypad: {
    label: '虚拟键盘',
    stringOption: '{n} 弦',
  },

  info: {
    heading: '谱面信息',
    title: '标题',
    titlePlaceholder: '未命名谱子',
    artist: '作者',
    artistPlaceholder: '可选',
    tempo: '速度',
    time: '拍号',
    capo: '变调夹',
    key: '调性',
    keyPlaceholder: '如 C、Am',
    barsPerRow: '每行小节',
    barsOption: '{n} 小节',
    tuningHint: '调弦固定为标准调弦 EADGBE；变调夹与调性会印在第一行谱表上方。',
  },

  chords: {
    heading: '和弦图',
    name: '名称',
    namePlaceholder: '如 Am7',
    frets: '品位（低 E → 高 e）',
    hint: '和弦图会放在光标所在列的上方，起始品位自动判断。',
    add: '添加和弦',
    update: '更新和弦',
    delete: '删除和弦',
  },

  dslPanel: {
    heading: '文本 / DSL',
    placeholder: '从谱面生成，或粘贴文本后应用',
    apply: '应用到谱面',
    generate: '从谱面生成',
    sample: '示例',
  },

  files: {
    heading: '文件',
    downloadDsl: '下载 DSL',
    downloadJson: '下载 JSON',
    import: '导入文件',
    pngHint: '导出的 PNG 里内嵌了 DSL 文本：把 PNG 拖回「导入」即可还原成可编辑的谱子。',
  },

  help: {
    summary: '语法与快捷键',
    dslHeading: 'DSL 文本格式',
    example: `title: 曲名
artist: 作者
tempo: 90
time: 4/4
capo: 2
key: C

| q:1-0 e:1-2 e:1-3 e:1-0 |

chords:
1.1 C x,3,2,0,1,0`,
    items: [
      '`6-0`：弦号-品（1 是高音 e 弦，6 是低音 E 弦）',
      '`1-0+2-1+3-0`：同一列多个音（和弦）',
      '时值前缀 `w h q e s t` = 全 / 二分 / 四分 / 八分 / 十六 / 三十二，加 `.` 为附点；省略则沿用上一个',
      '`r` 休止；`|` 小节线',
      '后缀：`h` 击弦 `p` 勾弦 `/` 上滑 `\\` 下滑 `t` 连音线 `~` 揉弦 `b` 推弦 `*` 自然泛音 `12<12>` 人工泛音',
      '`1-x` 闷音；`1-(5)` 幽灵音',
      '列尾加 `^` 表示琶音（分解和弦向上滚奏），如 `q:1-0+2-1+3-0^`',
      '`capo: 2`、`key: C` 会在第一行谱表上方印出变调夹与调性',
      '和弦图：用 `chords:` 段落加上 `小节.列 名称 品位` 行，品位顺序为低 E 到高 e，如 `1.1 C x,3,2,0,1,0`',
    ],
    shortcutsHeading: '快捷键',
    shortcuts: [
      '`0-9` 输入品位（连按两位输入 10 以上）',
      '`←/→/↑/↓` 移动光标，`Enter` 插入列，`Delete` 删除列',
      '`x` 闷音，`h/p/t` 击勾连连音，`/ \\` 滑音，`b` 推弦，`v` 揉弦，`*` 泛音',
      '`[` / `]` 改时值，`.` 附点，`Ctrl+Z` 撤销',
    ],
  },

  toast: {
    parseFailed: '解析失败：{msg}',
    exported: 'PNG 已导出（{scale}x，含谱面文本）',
    exportFailed: '导出失败：{msg}',
    downloaded: '已下载 {name}',
    pngNoMeta: '这张 PNG 里没有内嵌的谱面文本',
    restoredPng: '已从 PNG 元信息还原谱面',
    invalidJson: 'JSON 不是有效的谱面文件',
    loadedJson: '已载入 JSON 谱面',
    loadedText: '已从文本载入谱面',
    importFailed: '导入失败：{msg}',
    shareCopied: '分享链接已复制',
    shareManual: '分享链接已生成，请从地址栏复制',
    newConfirm: '清空当前谱面并新建？',
  },

  dslErrors: {
    duration: '无法识别的时值：{tok}',
    note: '无法识别音符：{tok}',
    tempo: 'tempo 无效：{val}',
    time: 'time 无效：{val}',
    capo: 'capo 无效：{val}',
    chord: '和弦行无效：{val}',
  },
};

/* ------------------------------ Lookup ------------------------------ */

const DICT: Record<Lang, Dict> = { en, zh };

export function messages(lang: Lang): Dict {
  return DICT[lang];
}

/** Replace `{name}` placeholders in a template string. */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(vars[key] ?? ''));
}

export function formatParseError(error: ParseError, t: Dict): string {
  switch (error.code) {
    case 'duration':
      return fill(t.dslErrors.duration, { tok: error.detail });
    case 'note':
      return fill(t.dslErrors.note, { tok: error.detail });
    case 'tempo':
      return fill(t.dslErrors.tempo, { val: error.detail });
    case 'time':
      return fill(t.dslErrors.time, { val: error.detail });
    case 'capo':
      return fill(t.dslErrors.capo, { val: error.detail });
    case 'chord':
      return fill(t.dslErrors.chord, { val: error.detail });
  }
}

const LANG_KEY = 'guitar-sheet:lang';

/** A saved choice wins; on the first visit follow the browser language (default en). */
export function loadLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'zh' || saved === 'en') return saved;
  } catch {
    /* storage unavailable: fall back to the browser language */
  }
  const preferred = typeof navigator !== 'undefined' ? navigator.language : '';
  return /^zh/i.test(preferred) ? 'zh' : 'en';
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* ignore storage failures (private mode) */
  }
}
