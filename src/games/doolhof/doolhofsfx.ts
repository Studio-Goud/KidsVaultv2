/**
 * The sound of Doolhof: a soft tick for every step, rising a little as the walk gets longer, a
 * soft bump at a wall (never a buzz: a wall stops the finger, it is not a mistake), a chime for a
 * sweet, a jingle for the key, a creak for the door, and a small rising tune at the end.
 *
 * Synthesised, like every game's first sound. When `npm run sfx` has rendered the rows below, the
 * recordings play instead (`withSamples`). Rows to paste into `src/platform/sfxspec.ts`:
 *
 *   // ---- Doolhof
 *   'doolhof.tap': tap('a soft wooden tap on a toy'),
 *   'doolhof.step': { prompt: `one tiny soft footstep of a small animal on sand, ${SOFT}`, secs: 0.5, max: 0.15, gain: 0.6 },
 *   'doolhof.bump': { prompt: `a very soft padded bump against a cushion, ${SOFT}`, secs: 0.5, max: 0.25, gain: 0.7 },
 *   'doolhof.pick': { prompt: `a small bright glass chime, picking up a sweet, ${SOFT}`, secs: 0.6, max: 0.5 },
 *   'doolhof.key': { prompt: `a small bunch of keys jingling once, light and bright, ${SOFT}`, secs: 0.7, max: 0.6 },
 *   'doolhof.door': { prompt: `a small wooden door creaking open gently, friendly, ${SOFT}`, secs: 0.9, max: 0.8 },
 *   'doolhof.complete': done('a warm little celebration: soft marimba notes rising, a small animal arriving home'),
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

/** A pentatonic scale, so a run of steps never sounds wrong whatever order it comes in. */
const SCALE = [392, 440, 523, 587, 659, 784, 880];

export const doolhofSfx = withSamples('doolhof', {
  tap(): void { ping(740, 0.06, 0.05); },
  step(n = 0): void { ping(SCALE[n % SCALE.length], 0.09, 0.035, 'triangle'); burst(1800, 2, 0.04, 0.012); },
  bump(): void { ping(150, 0.12, 0.06, 'sine', 110); burst(400, 0.8, 0.07, 0.02); },
  pick(n = 0): void { ping(784 * Math.pow(1.26, n), 0.3, 0.06, 'triangle'); ping(1568 * Math.pow(1.26, n), 0.2, 0.02, 'sine', undefined, 0.03); },
  key(): void { [1320, 1760, 1480, 1980].forEach((f, i) => ping(f, 0.14, 0.03, 'triangle', undefined, i * 0.05)); },
  door(): void { burst(700, 6, 0.5, 0.04, 380); ping(220, 0.35, 0.03, 'sawtooth', 160, 0.05); },
  complete(): void { [523, 659, 784, 1047].forEach((f, i) => ping(f, 0.42, 0.055, 'triangle', undefined, i * 0.12)); },
});
