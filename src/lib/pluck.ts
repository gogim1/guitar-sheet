/**
 * Plucked-string synthesis, kept free of Web Audio so it can be rendered and
 * measured outside the browser.
 *
 * The model is an extended Karplus-Strong loop:
 *
 *   excitation -> delay line -> loop filter -> loop gain -> back into the line
 *
 * The delay is solved so the loop repeats at exactly the requested pitch: the
 * loop filter's analytic phase delay at the fundamental and the interpolation
 * fraction are subtracted from one period. The loop gain is the requested T60
 * divided by the filter's magnitude loss, so the fundamental decays on time
 * while its harmonics fade faster — the way a real string does.
 */

/** Deterministic PRNG: the same seed always renders the same tone. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface PluckSpec {
  /** Fundamental frequency in Hz. */
  freq: number;
  sampleRate: number;
  /** Seconds until the tone has decayed by 60 dB. */
  decay: number;
  /** Loop filter mix: 0.5 keeps the tone bright, 0.9 darkens it. */
  damping: number;
  /** Spectral brightness of the pick noise, 0..1. */
  brightness: number;
  /** Plucking point along the string, 0..0.5 (creates a comb notch). */
  position: number;
  /** Noise seed; the same seed always yields the same tone. */
  seed: number;
}

/** Render a single plucked note into a mono buffer. */
export function renderPluck(spec: PluckSpec): Float32Array {
  const { freq, sampleRate, decay, brightness, position, seed } = spec;
  const damping = Math.min(0.9, Math.max(0.5, spec.damping));
  const total = Math.max(1, Math.round(sampleRate * decay));
  const out = new Float32Array(total);

  const period = sampleRate / freq;
  const omega = (2 * Math.PI * freq) / sampleRate;
  const cosW = Math.cos(omega);
  const sinW = Math.sin(omega);

  // Loop filter y = (1 - c) x + c x[-1]: a gentle low-pass whose delay and loss
  // at the fundamental are known in closed form.
  const lag = Math.atan2(damping * sinW, 1 - damping + damping * cosW) / omega;
  const loss = Math.hypot(1 - damping + damping * cosW, damping * sinW);

  // Read one slot ahead of the write pointer, so blending two neighbours covers
  // any fractional lag; `frac` is the blend weight towards the newer slot.
  const delay = Math.max(3, period - lag);
  const whole = Math.floor(delay);
  const frac = whole + 1 - delay;
  const ringLen = whole + 1;
  const ring = new Float32Array(ringLen);

  // Excitation: a short noise burst, low-passed like a pick scraping the string.
  const rand = mulberry32(seed);
  // Do not let the pick noise reach far above the pitch itself. On bass strings a
  // fixed cutoff keeps most of the energy in the 1-2 kHz harmonics, which makes the
  // low E sound harsh and buzzy instead of full.
  const cutoff = Math.min(900 + 5400 * brightness, freq * (2 + 10 * brightness));
  const alpha = 1 - Math.exp((-2 * Math.PI * cutoff) / sampleRate);
  let lowpassed = 0;
  for (let i = 0; i < ringLen; i += 1) {
    lowpassed += alpha * (rand() * 2 - 1 - lowpassed);
    ring[i] = lowpassed;
  }

  // Plucking-point comb, applied backwards so it reads unmodified taps.
  const tap = Math.max(1, Math.min(ringLen - 1, Math.round(position * ringLen)));
  for (let i = ringLen - 1; i >= tap; i -= 1) ring[i] -= 0.85 * ring[i - tap];

  // Normalise the burst, then trim DC twice: once here, once after the fade-in
  // below, because a fade on a noise burst leaves a slow thump in the loop.
  let peak = 0;
  for (let i = 0; i < ringLen; i += 1) peak = Math.max(peak, Math.abs(ring[i]));
  const scale = peak > 1e-9 ? 1 / peak : 0;
  for (let i = 0; i < ringLen; i += 1) ring[i] *= scale;

  // A pluck takes a few milliseconds to reach full amplitude; starting on a step
  // would add a click on top of the tone.
  const fadeIn = Math.min(ringLen, Math.max(2, Math.round(sampleRate * 0.004)));
  for (let i = 0; i < fadeIn; i += 1) ring[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeIn);
  let mean = 0;
  for (let i = 0; i < ringLen; i += 1) mean += ring[i];
  mean /= ringLen;
  for (let i = 0; i < ringLen; i += 1) ring[i] -= mean;

  // Loop gain: one lossy trip round the string per period, filter loss included.
  const wanted = 10 ** ((-3 * period) / (decay * sampleRate));
  const gain = Math.min(0.9995, wanted / Math.max(0.5, loss));
  const fadeOut = Math.max(1, Math.round(sampleRate * 0.03));

  let idx = 0;
  let previous = 0;
  for (let n = 0; n < total; n += 1) {
    const next = idx + 1 === ringLen ? 0 : idx + 1;
    let sample = ring[idx] + (ring[next] - ring[idx]) * frac;
    if (n >= total - fadeOut) sample *= (total - n) / fadeOut;
    out[n] = sample;
    ring[idx] = gain * (1 - damping) * sample + gain * damping * previous;
    previous = sample;
    idx = next;
  }

  // Level-match the notes by loudness rather than by peak, so a chord of open
  // strings and a single high note sit at the same place in the mix.
  const window = Math.min(total, Math.round(sampleRate * 0.4));
  let energy = 0;
  for (let i = 0; i < window; i += 1) energy += out[i] * out[i];
  const rms = Math.sqrt(energy / window);
  const level = rms > 1e-7 ? 0.16 / rms : 0;

  // A high string's pick transient spikes far above its sustain, so a hard peak
  // cap would leave treble notes several dB quieter than bass ones. Soft-limit
  // the spike instead so every pitch keeps the same RMS.
  const knee = 0.85;
  const span = 0.35;
  for (let i = 0; i < total; i += 1) {
    const v = out[i] * level;
    const a = Math.abs(v);
    out[i] = a <= knee ? v : Math.sign(v) * (knee + span * Math.tanh((a - knee) / span));
  }

  return out;
}
