# Guitar Tab Sheet

[English](README.md) | [简体中文](README.zh-CN.md)

A static web app for writing and editing pure guitar tablature (Guitar Pro "TAB only" style) in the browser.

- Six-line tab with fret numbers; every duration shows a stem (beams for eighth and shorter, flags for single notes) and rests are drawn explicitly
- Guitar Pro-style TAB clef, time signature on the first system, measure numbers, tuning, key, capo and tempo marks in the centered header
- Notes plucked together are joined by a vertical chord line, like Guitar Pro
- Chord diagrams (name, muted/open markers, auto base fret) above any column
- 4 measures per system, justified
- Single notes, chords/dyads, hammer-ons, pull-offs, slides, quick slides (pluck once and glide to a target fret), arpeggios, ties, vibrato, bends, harmonics, ghost and dead notes
- Mixed beamed rhythms (e.g. an eighth followed by two sixteenths) draw the short secondary beam only over the shorter notes
- Click a cell to place the cursor and type frets on the keyboard; the text tab stays in sync with the score
- Drag on the score to select columns or chord grids (click a chord grid to select it), then copy and paste them at another cursor position or over a selection to replace it; `Delete` removes the selection
- The column currently playing is highlighted on the score during preview
- Export PNG (2× resolution, white background, automatic height) with the DSL embedded in the PNG metadata
- Autosave to localStorage, shareable URL, WebAudio preview
- UI follows the browser language (English / Chinese)

Tech: Vite + React + TypeScript with a custom SVG renderer (no third-party notation library).

## Local development

```bash
npm install
npm run dev
```

## Build & deploy to GitHub Pages

```bash
npm run build   # outputs to dist/
```

The repo ships with [.github/workflows/deploy.yml](.github/workflows/deploy.yml):

1. Push to the `main` branch
2. In the repository: Settings → Pages → Build and deployment → Source, choose **GitHub Actions**
3. The workflow builds and publishes automatically, at `https://<user>.github.io/<repo>/`

`base: './'` in `vite.config.ts` lets the build run from any sub-path.

## Editing

| Action | Description |
| --- | --- |
| Click the score | Place the cursor (and select a string) |
| Drag on the score / click a chord grid, `Ctrl+C` / `Ctrl+V` | Select columns or chord grids (a click selects one chord grid), copy, then paste at the cursor or paste over a selection to replace it; `Esc` clears the selection |
| `0-9` | Enter a fret; type two digits quickly for 10+ |
| `←/→` | Move between columns, `↑/↓` change string |
| `Enter` | Insert a column after the cursor |
| `Delete` / `Backspace` | Delete the whole selection when there is one; otherwise delete the column / clear the note on the current string |
| `[` `]` | Change duration, `.` toggles dotted |
| `x` | Dead note |
| `h` `p` `t` | Hammer-on / pull-off / tie (to the next note on the same string) |
| `/` `\` | Slide up / down |
| `b` `v` `*` | Bend / vibrato / natural harmonic |
| `g` | Quick slide: press `g` (or click **sl Quick slide**) to open the dropdown, then type the target fret; clear it to remove |
| `a` | Arpeggio (rolled chord, wavy arrow left of the column) |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo; the **Clear** button resets the score to empty |

Techniques are also available as toolbar buttons. Click another string in the same column to build a chord. The **Chord diagrams** panel puts a grid above the column at the cursor: type a common chord name (such as `Am7` or `F#sus4`) and the six frets (low E → high e, `x` for muted) are filled in automatically; or leave the name blank and type the frets to have the chord name detected. Edit them if needed, then **Add chord**. Base fret is detected automatically.

## DSL text format

```
title: Fingerstyle Study No.1
artist: Tab Sheet
tempo: 84
time: 4/4
capo: 2
key: C

| e:6-0 3-0 2-0 1-0 e:5-2 2-0 1-0 3-0 |
| s:3-0h s:3-2 ... |
| q:5-3+4-2+3-0+2-1+1-0 ... |

chords:
1.1 C x,3,2,0,1,0
```

- Columns are separated by spaces; `|` is a bar line
- A note is `string-fret`: 1 is the high e string, 6 the low E string
- `1-0+2-1+3-0` is a chord in a single column
- Duration prefixes: `w` whole, `h` half, `q` quarter, `e` eighth, `s` sixteenth, `t` thirty-second; add `.` for dotted; omit to keep the previous value
- `r` rest
- Suffixes: `h` hammer, `p` pull, `/` `\` slides, `t` tie, `~` vibrato, `b` bend, `*` natural harmonic, `<N>` artificial harmonic node, `slN` quick slide (pluck the fret once, then quickly slide to target fret `N` on the same string, e.g. `s:4-4sl6` shows `4/6`)
- A trailing `^` rolls the chord upwards (arpeggio), e.g. `q:1-0+2-1+3-0^`; the score draws a wavy up-arrow left of the chord
- `1-x` dead note, `1-(5)` ghost note
- `capo: 2` and `key: C` print the capo fret and key in the header
- A `chords:` block places chord grids above the staff: `measure.column name frets`, with frets ordered low E → high e

Serialization always writes the duration prefix, so the text and the score round-trip exactly.

## PNG metadata

Exported PNGs carry an `iTXt` chunk right after `IHDR`, with the keyword `GuitarSheetDSL` and the current DSL as its value. Drag the PNG onto the page, or use the **Import** button (handy on phones), to restore an editable score; `.json` and `.txt` files can be imported the same way.

## Language

The UI ships in English and Chinese and picks the language from the browser on load (falling back to English); a value already stored in `localStorage` still wins. There is no manual switcher. All UI strings live in [`src/i18n.ts`](src/i18n.ts); DSL parse errors are language-neutral codes that the UI formats for the active locale.

## Known limitations

- Standard tuning EADGBE only, single voice
- No staff noteheads; rhythm is conveyed by stems/beams and spacing. Ornaments and repeat signs are not implemented yet
- Preview audio uses Karplus-Strong synthesis and is only meant for checking rhythm and pitch
