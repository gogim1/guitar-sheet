import type { Column, Duration, Measure, Score } from './types';

export const STRING_LABELS = ['e', 'B', 'G', 'D', 'A', 'E'];

/** 各弦空弦的 MIDI 音高：1 弦 e4 ... 6 弦 E2 */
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

/** 按拍号生成一小节休止列，时值取 duration */
export function restMeasure(timeNum: number, timeDen: number, duration: Duration = 8, dotted = false): Measure {
  const total = timeNum * (4 / timeDen);
  const unit = (4 / duration) * (dotted ? 1.5 : 1);
  const count = Math.max(1, Math.round(total / unit));
  return emptyMeasure(Array.from({ length: count }, () => emptyColumn(duration, dotted)));
}

export function defaultScore(): Score {
  return {
    version: 1,
    title: '',
    artist: '',
    tempo: 90,
    timeNum: 4,
    timeDen: 4,
    measures: [restMeasure(4, 4, 8), restMeasure(4, 4, 8)],
  };
}

/** 示例曲谱：一段简单的指弹琶音练习 */
export const SAMPLE_DSL = `# 示例谱 —— 可以直接粘贴到下面的文本框里修改
title: 指弹练习 No.1
artist: Tab Sheet
tempo: 84
time: 4/4

| e:6-0 3-0 2-0 1-0 e:5-2 2-0 1-0 3-0 |
| e:6-0 4-2 3-0 2-0 e:1-0 2-0 3-0 4-2 |
| s:6-0 s:3-0h s:3-2 s:2-0 s:1-0 s:2-0 s:3-2~ s:1-0 |
| q:5-3+4-2+3-0+2-1+1-0 q:5-3+4-2+3-0+2-1+1-0 q:6-0+3-0+2-0+1-0 q:6-0+3-0+2-0+1-0 |
| q:6-0t+3-0+2-0+1-0 q:6-0+3-0+2-0+1-0 q:5-3+4-2+3-0+2-1+1-0 q:5-3+4-2+3-0+2-1+1-0 |
| e:6-0 3-0 2-0 1-0 e:2-(3) 1-0 2-0 3-0 |
| s:1-0 s:1-2/ s:1-4 s:1-2 s:1-0 s:1-2/ s:1-4 s:2-5b |
| q:1-12<12> q:1-12<12> q:1-x+2-x q:6-0+3-0+2-0+1-0 |
`;
