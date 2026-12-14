import { OPEN_MIDI } from '../model/score';
import type { Score } from '../model/types';

let ctx: AudioContext | null = null;
const bufferCache = new Map<string, AudioBuffer>();

function audioContext(): AudioContext {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
  }
  return ctx;
}

/** Karplus-Strong plucked-string synthesis, cached per pitch. */
function pluckBuffer(ac: AudioContext, midi: number): AudioBuffer {
  const key = `${midi}@${ac.sampleRate}`;
  const cached = bufferCache.get(key);
  if (cached) return cached;

  const freq = 440 * 2 ** ((midi - 69) / 12);
  const seconds = 2.0;
  const length = Math.floor(ac.sampleRate * seconds);
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);

  const period = Math.max(2, Math.round(ac.sampleRate / freq));
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i += 1) ring[i] = Math.random() * 2 - 1;

  const decay = 0.9965;
  for (let i = 0; i < length; i += 1) {
    const idx = i % period;
    const next = ring[(idx + 1) % period];
    data[i] = ring[idx];
    ring[idx] = decay * 0.5 * (ring[idx] + next);
  }

  // Fade out the tail to avoid clicks.
  const fade = Math.floor(ac.sampleRate * 0.15);
  for (let i = 0; i < fade && i < length; i += 1) {
    data[length - 1 - i] *= i / fade;
  }

  bufferCache.set(key, buffer);
  return buffer;
}

export interface Playback {
  stop: () => void;
  durationMs: number;
}

/** Play the score from the given measure. */
export function playScore(score: Score, startMeasure: number, onEnd?: () => void): Playback {
  const ac = audioContext();
  void ac.resume();

  const master = ac.createGain();
  master.gain.value = 0.7;
  master.connect(ac.destination);

  const secPerQuarter = 60 / score.tempo;
  const start = Math.max(0, Math.min(startMeasure, score.measures.length - 1));
  const sources: AudioBufferSourceNode[] = [];
  let t = ac.currentTime + 0.1;

  for (let mi = start; mi < score.measures.length; mi += 1) {
    for (const col of score.measures[mi].columns) {
      const dur = (4 / col.duration) * (col.dotted ? 1.5 : 1) * secPerQuarter;
      for (const note of col.notes) {
        if (note.fret === 'x') continue;
        const midi = OPEN_MIDI[note.string - 1] + note.fret;
        if (midi < 24 || midi > 108) continue;
        const src = ac.createBufferSource();
        src.buffer = pluckBuffer(ac, midi);
        const gain = ac.createGain();
        gain.gain.value = 0.32;
        src.connect(gain);
        gain.connect(master);
        src.start(t);
        sources.push(src);
      }
      t += dur;
    }
  }

  const durationMs = Math.max(0, (t - ac.currentTime) * 1000);
  const timer = window.setTimeout(() => {
    master.disconnect();
    onEnd?.();
  }, durationMs + 300);

  return {
    durationMs,
    stop: () => {
      window.clearTimeout(timer);
      for (const src of sources) {
        try {
          src.stop();
        } catch {
          /* already stopped */
        }
      }
      master.disconnect();
    },
  };
}
