import { OPEN_MIDI } from '../model/score';
import type { LinkType, Note, Score } from '../model/types';
import { renderPluck } from './pluck';

let ctx: AudioContext | null = null;
let room: AudioBuffer | null = null;
const tones = new Map<string, AudioBuffer>();

function audioContext(): AudioContext {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
  }
  return ctx;
}

/** Deterministic 0..1 noise, so a repeated bar varies without being random on replay. */
function jitter(n: number): number {
  const v = Math.sin(n * 12.9898) * 43758.5453;
  return v - Math.floor(v);
}

/** Longest tone kept in memory; longer notes are faded while still audible but quiet. */
const MAX_TONE_SECONDS = 2.6;

/** Low strings ring for seconds, high strings die away quickly. */
function decayFor(freq: number): number {
  return Math.min(MAX_TONE_SECONDS, Math.max(1.1, 3.6 * (110 / freq) ** 0.3));
}

/** Ear sensitivity rises with pitch: pull the bass down so chords do not bury the treble. */
function balanceFor(midi: number): number {
  const t = Math.max(0, Math.min(1, (midi - 40) / 26));
  return 0.7 + 0.3 * t;
}

function toneBuffer(ac: AudioContext, midi: number): AudioBuffer {
  const key = `${midi}@${ac.sampleRate}`;
  const cached = tones.get(key);
  if (cached) return cached;

  const freq = 440 * 2 ** ((midi - 69) / 12);
  const data = renderPluck({
    freq,
    sampleRate: ac.sampleRate,
    decay: decayFor(freq),
    damping: Math.min(0.82, Math.max(0.55, 0.8 - 0.0045 * (midi - 40))),
    brightness: Math.min(0.9, Math.max(0.2, 0.2 + (midi - 40) / 42)),
    position: 0.19,
    seed: 1000 + midi * 7919,
  });

  const buffer = ac.createBuffer(1, data.length, ac.sampleRate);
  // Copy into a fresh buffer: TS 5.7+ types Float32Array over ArrayBuffer only.
  buffer.copyToChannel(new Float32Array(data), 0);
  tones.set(key, buffer);
  return buffer;
}

function biquad(
  ac: AudioContext,
  type: BiquadFilterType,
  frequency: number,
  gain = 0,
  q = 0.7,
): BiquadFilterNode {
  const node = ac.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  node.Q.value = q;
  node.gain.value = gain;
  return node;
}

/** A small room: decorrelated noise bursts with a smooth decay. */
function roomImpulse(ac: AudioContext): AudioBuffer {
  if (room) return room;
  const seconds = 1.6;
  const length = Math.floor(ac.sampleRate * seconds);
  const preDelay = Math.floor(ac.sampleRate * 0.02);
  const buffer = ac.createBuffer(2, length, ac.sampleRate);
  let seed = 20240214;

  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    let previous = 0;
    let energy = 0;
    for (let i = preDelay; i < length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const noise = (seed / 4294967296) * 2 - 1;
      // One-pole low-pass: the room gets darker as the tail decays.
      previous += 0.42 * (noise - previous);
      const t = (i - preDelay) / (length - preDelay);
      data[i] = previous * (1 - t) ** 2.8;
      energy += data[i] * data[i];
    }
    // Energy-normalise: a convolution then leaves the level roughly unchanged.
    const scale = energy > 0 ? 1 / Math.sqrt(energy) : 0;
    for (let i = 0; i < length; i += 1) data[i] *= scale;
  }

  room = buffer;
  return buffer;
}

interface Bus {
  /** Note voices attach here. */
  mix: GainNode;
  /** Master fader, used for click-free stop and teardown. */
  out: GainNode;
}

/**
 * Build the shared output path: body resonances, a soft limiter so stacked notes
 * never clip, and a touch of room so the strings do not sound like a test tone.
 */
function buildBus(ac: AudioContext): Bus {
  const mix = ac.createGain();
  mix.gain.value = 1;

  const body: BiquadFilterNode[] = [
    biquad(ac, 'highpass', 65, 0, 0.6),
    biquad(ac, 'peaking', 110, 1, 1),
    biquad(ac, 'peaking', 230, 0.5, 1.3),
    biquad(ac, 'peaking', 480, 1, 1.4),
    biquad(ac, 'peaking', 1800, 0.5, 1),
    biquad(ac, 'highshelf', 3600, 0.5, 0.7),
    biquad(ac, 'lowpass', 10500, 0, 0.6),
  ];

  const limiter = ac.createDynamicsCompressor();
  limiter.threshold.value = -4;
  limiter.knee.value = 6;
  limiter.ratio.value = 4;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.16;

  const out = ac.createGain();
  out.gain.value = 0.85;
  out.connect(ac.destination);

  let tail: AudioNode = mix;
  for (const node of body) {
    tail.connect(node);
    tail = node;
  }
  tail.connect(limiter);
  limiter.connect(out);

  const send = ac.createGain();
  send.gain.value = 0.5;
  const convolver = ac.createConvolver();
  convolver.buffer = roomImpulse(ac);
  const wet = ac.createGain();
  wet.gain.value = 0.26;
  mix.connect(send);
  send.connect(convolver);
  convolver.connect(wet);
  wet.connect(out);

  return { mix, out };
}

export interface Playback {
  stop: () => void;
  durationMs: number;
}

export interface PlaybackPosition {
  m: number;
  c: number;
}

interface Voice {
  gain: GainNode;
  source: AudioBufferSourceNode;
}

/** Play the score from the given measure. */
export function playScore(
  score: Score,
  startMeasure: number,
  onEnd?: () => void,
  onPosition?: (position: PlaybackPosition) => void,
): Playback {
  const ac = audioContext();
  void ac.resume();

  const bus = buildBus(ac);
  const sources: AudioBufferSourceNode[] = [];
  /** Latest voice per string, plus the link that decides how the next note starts. */
  const byString = new Map<number, { voices: Voice[]; link?: LinkType; midi: number }>();

  const secondsPerQuarter = 60 / score.tempo;
  const capo = Math.max(0, Math.round(score.capo ?? 0));
  const startTime = ac.currentTime + 0.15;
  const start = Math.max(0, Math.min(startMeasure, score.measures.length - 1));
  const panFor = (stringNo: number) => Math.max(-0.6, Math.min(0.6, (stringNo - 3.5) * 0.07));
  /** When each column starts on the audio clock, used to drive the playhead. */
  const starts: { m: number; c: number; at: number }[] = [];
  let measureAt = startTime;
  let soundingUntil = startTime;

  for (let mi = start; mi < score.measures.length; mi += 1) {
    const measure = score.measures[mi];
    let offset = 0; // quarter notes elapsed inside the measure

    for (let ci = 0; ci < measure.columns.length; ci += 1) {
      const column = measure.columns[ci];
      const span = (4 / column.duration) * (column.dotted ? 1.5 : 1);
      const at = measureAt + offset * secondsPerQuarter;
      starts.push({ m: mi, c: ci, at });

      // Accent the beat, the off-beat a little less: it keeps time audible.
      const onBeat = Math.abs(offset - Math.round(offset)) < 1e-6;
      const onHalfBeat = Math.abs(offset * 2 - Math.round(offset * 2)) < 1e-6;
      const accent = onBeat ? 1 : onHalfBeat ? 0.88 : 0.78;

      const sounding = (note: Note) =>
        OPEN_MIDI[note.string - 1] + (typeof note.fret === 'number' ? note.fret : 0) + capo;
      const notes = column.notes.filter((note) => note.fret !== 'x');
      const spread = column.arpeggio ? 0.035 : 0;
      // A rolled chord speaks from the lowest string up.
      const ordered = spread > 0 ? [...notes].sort((a, b) => sounding(a) - sounding(b)) : notes;

      const columnSeconds = span * secondsPerQuarter;
      for (let ni = 0; ni < ordered.length; ni += 1) {
        const note = ordered[ni];
        const midi = sounding(note);
        if (midi < 21 || midi > 108) continue;
        const when = at + ni * spread;
        const previous = byString.get(note.string);

        // A tie means the string keeps ringing: nothing new is plucked here.
        if (previous?.link === 'tie' && previous.midi === midi) {
          // Carry the chain forward so only the last tied note is re-struck.
          byString.set(note.string, { voices: previous.voices, link: note.tech?.link, midi });
          continue;
        }

        // A hammer-on or pull-off changes pitch without a fresh pick stroke, so
        // the string is damped abruptly and re-struck much more softly.
        const slurred = previous?.link === 'hammer' || previous?.link === 'pull';
        if (previous) {
          for (const voice of previous.voices) {
            voice.gain.gain.cancelScheduledValues(when);
            voice.gain.gain.setTargetAtTime(0, when, slurred ? 0.004 : 0.008);
            try {
              voice.source.stop(when + 0.06);
            } catch {
              /* already finished */
            }
          }
        }

        const voices = [...(previous?.voices ?? [])];
        const buffer = toneBuffer(ac, midi);
        const gain = ac.createGain();
        const level =
          0.3 * accent * (slurred ? 0.45 : 1) * balanceFor(midi) * (0.94 + 0.06 * jitter(mi * 97 + ci * 31 + note.string));
        gain.gain.setValueAtTime(0, when);
        gain.gain.linearRampToValueAtTime(level, when + (slurred ? 0.003 : 0.006));

        const source = ac.createBufferSource();
        source.buffer = buffer;
        // A few cents of drift keeps repeated notes from sounding mechanical.
        const baseRate = 2 ** (((jitter(mi * 13 + ci * 7 + note.string) * 2 - 1) * 4) / 1200);
        source.playbackRate.setValueAtTime(baseRate, when);
        // Quick slide: pluck the starting fret once, then glide the string pitch to the target fret.
        if (typeof note.tech?.slideTo === 'number' && typeof note.fret === 'number') {
          const targetMidi = OPEN_MIDI[note.string - 1] + note.tech.slideTo + capo;
          if (targetMidi >= 21 && targetMidi <= 108 && targetMidi !== midi) {
            const hold = Math.min(0.035, columnSeconds * 0.25);
            const glide = Math.max(0.055, Math.min(0.12, columnSeconds * 0.55));
            source.playbackRate.setValueAtTime(baseRate, when + hold);
            source.playbackRate.exponentialRampToValueAtTime(
              baseRate * 2 ** ((targetMidi - midi) / 12),
              when + hold + glide,
            );
          }
        }
        source.connect(gain);

        let tail: AudioNode = gain;
        if (typeof ac.createStereoPanner === 'function') {
          const panner = ac.createStereoPanner();
          panner.pan.value = panFor(note.string);
          gain.connect(panner);
          tail = panner;
        }
        tail.connect(bus.mix);

        source.start(when);
        sources.push(source);
        voices.push({ gain, source });
        soundingUntil = Math.max(soundingUntil, when + buffer.duration);
        byString.set(note.string, {
          voices,
          link: note.tech?.link,
          midi,
        });
      }

      offset += span;
    }
    measureAt += offset * secondsPerQuarter;
  }

  // Let the final chord ring, but not for the full tone length on short scores.
  const ending = Math.min(soundingUntil, measureAt + 1.5);
  const durationMs = Math.max(0, (Math.max(ending, measureAt) - ac.currentTime) * 1000);
  let finished = false;
  let raf = 0;
  let lastPosition = '';

  // Follow the audio clock instead of timers so the playhead stays in step with the sound.
  if (onPosition && starts.length > 0) {
    const tick = () => {
      if (finished) return;
      const now = ac.currentTime;
      let current = starts[0];
      for (const item of starts) {
        if (item.at <= now + 0.005) current = item;
        else break;
      }
      const key = `${current.m}:${current.c}`;
      if (key !== lastPosition) {
        lastPosition = key;
        onPosition({ m: current.m, c: current.c });
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
  }

  const stopClock = () => {
    if (raf) {
      window.cancelAnimationFrame(raf);
      raf = 0;
    }
  };

  const teardown = () => {
    stopClock();
    for (const source of sources) {
      try {
        source.stop();
      } catch {
        /* already finished */
      }
    }
    bus.mix.disconnect();
    bus.out.disconnect();
  };

  const timer = window.setTimeout(() => {
    finished = true;
    stopClock();
    // Let the room tail die out instead of cutting it.
    bus.out.gain.setTargetAtTime(0, ac.currentTime, 0.08);
    window.setTimeout(teardown, 400);
    onEnd?.();
  }, durationMs + 150);

  return {
    durationMs,
    stop: () => {
      if (finished) return;
      finished = true;
      stopClock();
      window.clearTimeout(timer);
      const now = ac.currentTime;
      bus.out.gain.cancelScheduledValues(now);
      bus.out.gain.setValueAtTime(bus.out.gain.value, now);
      bus.out.gain.setTargetAtTime(0, now, 0.02);
      for (const source of sources) {
        try {
          source.stop(now + 0.12);
        } catch {
          /* already finished */
        }
      }
      window.setTimeout(teardown, 250);
    },
  };
}
