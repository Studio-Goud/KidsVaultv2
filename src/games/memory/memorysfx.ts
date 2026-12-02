/**
 * The sound of Zoek de twee: a card turning over, two cards turning softly back, the little call
 * of a pair that belongs together, the whoosh of the pair going to the row at the top, and a run
 * of chimes when every pair is found.
 *
 * Two cards that do not belong together make a soft turning sound, never a buzz: in memory that is
 * how you play, not a mistake. Every sound is synthesised here and stays underneath as the
 * fallback for the recordings (`withSamples`).
 *
 * Rows for src/platform/sfxspec.ts (paste under a "---- Zoek de twee" comment):
 *
 *   'memory.tap': tap('a light tap on a cardboard card on a table'),
 *   'memory.flip': { prompt: `one small cardboard playing card flipped over on a felt table, a soft quick flick, ${SOFT}`, secs: 0.5, max: 0.3 },
 *   'memory.back': { prompt: `two small cardboard cards turned softly face down on felt, gentle and calm, ${SOFT}`, secs: 0.5, max: 0.45, gain: 0.8 },
 *   'memory.pair': { prompt: `a happy little two-note chirp, like a small friendly animal calling, cartoon, ${SOFT}`, secs: 0.7, max: 0.6 },
 *   'memory.away': { prompt: `a soft airy whoosh of two cards sliding up across a table, ${SOFT}`, secs: 0.5, max: 0.45 },
 *   'memory.complete': done('a warm gentle marimba and glockenspiel flourish, every pair found'),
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

/** A flick of card: a short band of filtered noise. */
function flick(freq: number, gain: number, when = 0, dur = 0.07, q = 2): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t); src.stop(t + dur + 0.02);
}

export const memorySfx = withSamples('memory', {
  tap(): void { ping(760, 0.05, 0.05); },
  flip(): void { flick(3200, 0.16, 0, 0.06); flick(1800, 0.08, 0.03, 0.05); },
  back(): void { flick(2200, 0.08, 0, 0.08); flick(1900, 0.07, 0.09, 0.08); },
  pair(): void { ping(660, 0.16, 0.07, 'triangle', 880); ping(990, 0.22, 0.06, 'triangle', 1180, 0.15); },
  away(): void { flick(1400, 0.07, 0, 0.3, 0.7); },
  complete(): void { [523, 659, 784, 1047].forEach((f, i) => ping(f, 0.42, 0.055, 'triangle', undefined, i * 0.12)); },
});
