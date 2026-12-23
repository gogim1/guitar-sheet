import type { Duration } from './model/types';
import type { ParseError } from './model/dsl';

export type Lang = 'en' | 'zh';

/* ------------------------------ English ------------------------------ */

const en = {
  documentTitle: 'Guitar Tab Sheet',
  appTitle: 'Guitar Tab Sheet',
  appSubtitle: 'Tablature editor · PNG export · text round-trip',
  dropHint: 'Drop the PNG to restore its score',

  topbar: {
    import: 'Import',
    share: 'Share link',
    play: 'Play',
    stop: 'Stop',
    exportPng: 'Export PNG',
  },

  views: {
    editor: 'Score',
    extras: 'Text tab',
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
    slideTo: 'sl Quick slide',
    slideToTitle: 'Quick slide: open the dropdown (g) and type the target fret (e.g. 4 -> 6)',
    slideToPlaceholder: 'To',
    slideToInputTitle: 'Quick-slide target fret (0-24)',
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
    undo: '↶ Undo',
    undoTitle: 'Undo (Ctrl+Z)',
    redo: '↷ Redo',
    redoTitle: 'Redo (Ctrl+Shift+Z)',
    clear: 'Clear',
    clearTitle: 'Clear the score (undo can restore it)',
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
    hint: 'Type a common chord name to fill in the frets automatically, or leave the name blank and enter frets to detect the chord name. The grid goes above the column at the cursor; base fret is detected automatically.',
    add: 'Add chord',
    update: 'Update chord',
    delete: 'Delete chord',
  },

  dslPanel: {
    heading: 'Score text',
    copy: 'Copy text',
    sampleNote: '# Example score — edit this text to write your own',
    pngHint: 'Exported PNGs carry this text inside the image: drag a PNG onto the page to restore an editable score.',
  },

  help: {
    syntaxSummary: 'Text tab syntax',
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
      'Suffixes: `h` hammer, `p` pull, `/` slide up, `\\` slide down, `t` tie, `~` vibrato, `b` bend, `*` natural harmonic, `12<12>` artificial harmonic, `sl6` quick slide (pluck the fret, then quickly slide to fret 6 on the same string; e.g. `s:4-4sl6` prints `4/6`)',
      '`1-x` dead note; `1-(5)` ghost note',
      'A trailing `^` rolls a chord upwards (arpeggio), e.g. `q:1-0+2-1+3-0^`',
      '`capo: 2` and `key: C` print capo and key above the first staff',
      'Chord grids: a `chords:` block with `measure.column name frets` lines, frets from low E to high e, e.g. `1.1 C x,3,2,0,1,0`',
    ],
    shortcutsHeading: 'Shortcuts',
    shortcuts: [
      '`0-9` enter a fret (type two digits quickly for 10+)',
      '`←/→/↑/↓` move cursor, `Enter` insert column, `Delete` delete column',
      '`x` dead, `h/p/t` hammer/pull/tie, `/ \\` slides, `b` bend, `v` vibrato, `g` quick slide (then type the target fret), `*` harmonic',
      '`[` / `]` change duration, `.` dotted, `Ctrl+Z` / `Ctrl+Shift+Z` undo / redo',
      'Drag to select columns or chord grids; click a chord grid to select it; `Ctrl+C` / `Ctrl+V` copy / paste at the cursor, or paste over a selection to replace it; `Delete` removes the selection; `Esc` clears it',
    ],
  },

  toast: {
    copied: 'Score text copied',
    copiedColumns: 'Copied {n} column(s)',
    copiedChords: 'Copied {n} chord grid(s)',
    pasted: 'Pasted',
    copyFailed: 'Copy failed, long-press the text box to copy it manually',
    parseFailed: 'Parse failed: {msg}',
    exported: 'PNG exported (score text embedded)',
    exportFailed: 'Export failed: {msg}',
    pngNoMeta: 'This PNG has no embedded tab text',
    restoredPng: 'Score restored from PNG metadata',
    invalidJson: 'That JSON is not a valid score file',
    loadedJson: 'Score loaded from JSON',
    loadedText: 'Score loaded from text',
    importFailed: 'Import failed: {msg}',
    shareCopied: 'Share link copied',
    shareManual: 'Share link generated — copy it from the address bar',
    shareLongCopied: 'Share link copied ({n} chars) — chat apps may truncate it; for long scores share a PNG or text file instead',
    shareLongManual: 'Share link generated ({n} chars) — copy it from the address bar; chat apps may truncate it, a PNG or text file is safer',
    hashInvalid: 'Share link text could not be parsed ({msg}) — the original text is in the Text tab',
    hashCorrupt: 'Share link is damaged or was truncated — loaded your saved score instead',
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
  dropHint: '松开即可从图片里还原谱面',

  topbar: {
    import: '导入',
    share: '分享链接',
    play: '试听',
    stop: '停止',
    exportPng: '导出 PNG',
  },

  views: {
    editor: '谱面',
    extras: '文字谱',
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
    slideTo: 'sl 快滑',
    slideToTitle: '快滑音：打开下拉输入框（g），填写目标品（如 4 → 6）',
    slideToPlaceholder: '目标',
    slideToInputTitle: '快滑目标品（0-24）',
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
    undo: '↶ 撤销',
    undoTitle: '撤销 Ctrl+Z',
    redo: '↷ 恢复',
    redoTitle: '恢复 Ctrl+Shift+Z',
    clear: '清空',
    clearTitle: '清空谱面（撤销可恢复）',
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
    hint: '输入常见和弦名会自动填好品位；反过来，名称留空时手动填好品位也会自动补上和弦名。和弦图放在光标所在列上方，起始品位自动判断。',
    add: '添加和弦',
    update: '更新和弦',
    delete: '删除和弦',
  },

  dslPanel: {
    heading: '谱面文字',
    copy: '复制文字',
    sampleNote: '# 示例谱面：照着改就能写自己的谱子',
    pngHint: '导出的 PNG 里带着这段文字：把 PNG 直接拖进页面，就能还原成可编辑的谱子。',
  },

  help: {
    syntaxSummary: '文字谱写法',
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
      '后缀：`h` 击弦 `p` 勾弦 `/` 上滑 `\\` 下滑 `t` 连音线 `~` 揉弦 `b` 推弦 `*` 自然泛音 `12<12>` 人工泛音 `sl6` 快滑音（弹响后同弦快速滑到 6 品，如 `s:4-4sl6` 显示 `4/6`）',
      '`1-x` 闷音；`1-(5)` 幽灵音',
      '列尾加 `^` 表示琶音（分解和弦向上滚奏），如 `q:1-0+2-1+3-0^`',
      '`capo: 2`、`key: C` 会在第一行谱表上方印出变调夹与调性',
      '和弦图：用 `chords:` 段落加上 `小节.列 名称 品位` 行，品位顺序为低 E 到高 e，如 `1.1 C x,3,2,0,1,0`',
    ],
    shortcutsHeading: '快捷键',
    shortcuts: [
      '`0-9` 输入品位（连按两位输入 10 以上）',
      '`←/→/↑/↓` 移动光标，`Enter` 插入列，`Delete` 删除列',
      '`x` 闷音，`h/p/t` 击勾连连音，`/ \\` 滑音，`b` 推弦，`v` 揉弦，`g` 快滑音（再输入目标品），`*` 泛音',
      '`[` / `]` 改时值，`.` 附点，`Ctrl+Z` / `Ctrl+Shift+Z` 撤销 / 恢复',
      '在谱面上按住拖动可圈选列或和弦图，点击和弦图可单独选中；`Ctrl+C` / `Ctrl+V` 在光标处复制 / 粘贴，圈选后粘贴会直接替换选中内容；`Delete` 删除选中内容，`Esc` 取消选区',
    ],
  },

  toast: {
    copied: '谱面文字已复制',
    copiedColumns: '已复制 {n} 列',
    copiedChords: '已复制 {n} 个和弦图',
    pasted: '已粘贴',
    copyFailed: '复制失败，请长按文本框手动复制',
    parseFailed: '解析失败：{msg}',
    exported: 'PNG 已导出（含谱面文本）',
    exportFailed: '导出失败：{msg}',
    pngNoMeta: '这张 PNG 里没有内嵌的谱面文本',
    restoredPng: '已从 PNG 元信息还原谱面',
    invalidJson: 'JSON 不是有效的谱面文件',
    loadedJson: '已载入 JSON 谱面',
    loadedText: '已从文本载入谱面',
    importFailed: '导入失败：{msg}',
    shareCopied: '分享链接已复制',
    shareManual: '分享链接已生成，请从地址栏复制',
    shareLongCopied: '分享链接已复制（{n} 字符），部分聊天工具可能截断；长谱建议改用 PNG 或文字谱分享',
    shareLongManual: '分享链接已生成（{n} 字符），请从地址栏复制；链接较长，聊天工具可能截断，长谱建议改用 PNG 或文字谱分享',
    hashInvalid: '分享链接里的谱面文字无法解析（{msg}），原文已放在文字谱里',
    hashCorrupt: '分享链接已损坏或被截断，已改为载入本机保存的谱面',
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

/** A saved choice wins; otherwise follow the browser language (default en). */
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
