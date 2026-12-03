/**
 * The sound of Spiegelvlinder: a tap, the clink of a paint pot being picked up, a soft wet dab when
 * a colour goes on a square, a hum for the glow on a square that is not right yet, the flutter of
 * wings flying away, and a little run of chimes when the figures are done.
 *
 * A square that is not right yet hums, it never buzzes: nothing is lost and the colour stays where
 * it was put. Every sound is synthesised here and stays underneath as the fallback for the
 * recordings (`withSamples`).
 *
 * Rows for src/platform/sfxspec.ts (paste under a "---- Spiegelvlinder" comment):
 *
 *   'spiegel.tap': tap('a light tap on a wooden toy tray'),
 *   'spiegel.pick': { prompt: `a small glass paint pot being picked up from a table, a soft clink, ${SOFT}`, secs: 0.5, max: 0.35 },
 *   'spiegel.dab': { prompt: `a soft wet dab of a paintbrush on paper, short and gentle, ${SOFT}`, secs: 0.5, max: 0.3 },
 *   'spiegel.hint': { prompt: `a soft warm hum, a gentle glow appearing, friendly and calm, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
 *   'spiegel.brush': { prompt: `a soft paintbrush stroke on paper, a light swish, ${SOFT}`, secs: 0.5, max: 0.3, gain: 0.7 },
 *   'spiegel.flap': { prompt: `the soft fluttering of butterfly wings taking off, light and airy, ${SOFT}`, secs: 1.5, max: 1.2 },
 *   'spiegel.complete': done('a warm gentle glockenspiel flourish rising, a butterfly flying away into the sky'),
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

function hush(freq: number, q: number, dur: number, gain: number, to?: number, when = 0): void {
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
  g.gain.linearRampToValueAtTime(gain, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t); src.stop(t + dur + 0.02);
}

export const spiegelSfx = withSamples('spiegel', {
  tap(): void { ping(760, 0.06, 0.05); },
  pick(): void { ping(1320, 0.12, 0.04, 'sine', 1500); ping(1980, 0.09, 0.02, 'sine', undefined, 0.02); },
  dab(): void { hush(900, 1.4, 0.12, 0.07, 500); ping(330, 0.1, 0.04, 'sine', 250); },
  hint(): void { ping(392, 0.5, 0.045, 'triangle'); ping(494, 0.5, 0.03, 'triangle', undefined, 0.08); },
  brush(): void { hush(2200, 0.9, 0.18, 0.03, 1400); },
  flap(): void { for (let i = 0; i < 6; i++) hush(1600 + i * 120, 1.1, 0.09, 0.05, 900, i * 0.13); },
  complete(): void { [523, 659, 784, 1047, 1319].forEach((f, i) => ping(f, 0.45, 0.05, 'triangle', undefined, i * 0.11)); },
});
