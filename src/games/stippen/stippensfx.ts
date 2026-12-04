/**
 * The sound of Stippen verbinden: a soft rising pop for each dot that joins (a little higher with
 * every dot, on a pentatonic scale so any run of dots sounds right), a quiet wobble for a dot that
 * is not the next one (never a buzz: nothing was wrong, only not yet), a pencil sweep as the last
 * dot meets the first, a shimmer as the colour spreads, a whoosh as the picture comes alive, and a
 * calm tune at the end of the set.
 *
 * Synthesised, like every game's first sound. When `npm run sfx` has rendered the rows below, the
 * recordings play instead (`withSamples`). Rows to paste into `src/platform/sfxspec.ts`:
 *
 *   // ---- Stippen verbinden
 *   'stippen.tap': tap('a soft wooden tap on a toy'),
 *   'stippen.join': { prompt: `one small soft wooden pop, a bead clicking gently into place, ${SOFT}`, secs: 0.5, max: 0.2, gain: 0.7 },
 *   'stippen.wobble': { prompt: `a very soft rubbery boing, a small shy wobble, ${SOFT}`, secs: 0.5, max: 0.3, gain: 0.6 },
 *   'stippen.close': { prompt: `a soft pencil line sweeping quickly across paper, ${SOFT}`, secs: 0.6, max: 0.5 },
 *   'stippen.fill': { prompt: `a warm bright shimmer, colour spreading, a soft glockenspiel glissando rising, ${SOFT}`, secs: 1.0, max: 0.9 },
 *   'stippen.alive': { prompt: `a gentle friendly whoosh with a tiny sparkle, a drawing coming to life, ${SOFT}`, secs: 1.0, max: 0.9 },
 *   'stippen.complete': done('a warm calm little flourish, soft marimba notes rising and settling, a picture book closing'),
 */

import { audioContext } from '../../util/audio';
import { save } from '../../util/storage';
import { withSamples } from '../../platform/samples';

const on = (): boolean => save.sound !== false;

let noiseBuf: AudioBuffer | null = null;
function noise(ctx: AudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  const n = ctx.sampleRate;
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  noiseBuf = b;
  return b;
}

function ping(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', to?: number, when = 0): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function burst(freq: number, q: number, dur: number, gain: number, to?: number, when = 0): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx); src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
  if (to) f.frequency.linearRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t); src.stop(t + dur + 0.02);
}

/** A pentatonic scale, so a run of dots never sounds wrong whatever its length. */
const SCALE = [392, 440, 523, 587, 659, 784, 880, 1047];

export const stippenSfx = withSamples('stippen', {
  tap(): void { ping(740, 0.06, 0.05); },
  join(n = 0): void { ping(SCALE[n % SCALE.length] * (n >= SCALE.length ? 2 : 1), 0.12, 0.05, 'triangle'); burst(2200, 2, 0.04, 0.012); },
  wobble(): void { ping(240, 0.18, 0.04, 'sine', 170); ping(200, 0.14, 0.025, 'sine', 150, 0.08); },
  close(): void { burst(1800, 1.2, 0.3, 0.03, 4200); },
  fill(): void { [523, 659, 784, 1047, 1319].forEach((f, i) => ping(f, 0.3, 0.035, 'sine', undefined, i * 0.07)); },
  alive(): void { burst(500, 3, 0.5, 0.025, 1500); ping(1568, 0.3, 0.02, 'triangle', undefined, 0.1); },
  complete(): void { [523, 659, 784, 1047].forEach((f, i) => ping(f, 0.5, 0.05, 'triangle', undefined, i * 0.16)); },
});
