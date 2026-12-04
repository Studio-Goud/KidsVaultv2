/**
 * The sound of Opruimen: a toy picked up off the floor, a soft thud and a small bounce as it lands
 * in the right box, a gentle low wobble when it is the wrong one, a run of chimes when the floor
 * is empty and a longer flourish when the last room is tidy.
 *
 * A wrong box is a wobble, never a buzz: the toy goes back and nothing is taken away. Every sound
 * is synthesised here and stays underneath as the fallback for the recordings (`withSamples`).
 *
 * Rows for src/platform/sfxspec.ts (paste under a "---- Opruimen" comment):
 *
 *   'opruimen.tap': tap('a soft wooden tap on a toy box'),
 *   'opruimen.pick': { prompt: `a small soft toy lifted off a wooden floor, a light rustle and knock, ${SOFT}`, secs: 0.5, max: 0.3 },
 *   'opruimen.drop': { prompt: `a soft toy dropping into a wooden toy box with a gentle thud and a small bounce, ${SOFT}`, secs: 0.6, max: 0.45 },
 *   'opruimen.nope': wrong('two soft low wooden wobbles, a toy box gently shaking its head, friendly'),
 *   'opruimen.sparkle': { prompt: `a soft shimmer of tiny glass chimes, a room tidied up, ${SOFT}`, secs: 1.2, max: 1.1 },
 *   'opruimen.complete': done('a warm gentle marimba and glockenspiel flourish, a playroom all tidy'),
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
  g.gain.linearRampToValueAtTime(gain, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

/** A soft knock: a short band of noise through a resonant filter. */
function knock(freq: number, gain: number, when = 0, dur = 0.06): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t); src.stop(t + dur + 0.02);
}

export const opruimenSfx = withSamples('opruimen', {
  tap(): void { ping(700, 0.05, 0.05); },
  pick(): void { knock(1800, 0.08, 0, 0.05); },
  drop(): void { knock(420, 0.2, 0, 0.1); ping(660, 0.14, 0.03, 'triangle', 520); knock(520, 0.09, 0.13, 0.07); },
  nope(): void { ping(300, 0.14, 0.06, 'sine', 250); ping(280, 0.14, 0.05, 'sine', 235, 0.15); },
  sparkle(): void { [1047, 1319, 1568, 2093].forEach((f, i) => ping(f, 0.3, 0.035, 'sine', undefined, i * 0.07)); },
  complete(): void { [523, 659, 784, 1047, 1319].forEach((f, i) => ping(f, 0.42, 0.055, 'triangle', undefined, i * 0.12)); },
});
