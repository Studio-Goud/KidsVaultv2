/**
 * The sound of wooden shapes on a table.
 *
 * A soft knock when a piece is picked up, a small wooden tick for each turn, a swish for the
 * mirror, a click with a spark of a chime when a piece drops into its place, a soft slide when one
 * goes back, and a little tune when the picture comes alive. Nothing sounds wrong, because a piece
 * that does not fit is not a mistake, just a piece that goes back. Synthesised first, with the
 * ElevenLabs recordings on top when `npm run sfx` has made them (src/platform/samples.ts).
 *
 * Rows for src/platform/sfxspec.ts (paste under a "---- Vormpuzzel" heading):
 *
 *   'vormpuzzel.pick': tap('a small wooden puzzle piece lifted off a wooden table, a soft knock'),
 *   'vormpuzzel.turn': { prompt: `a very short soft wooden tick, a wooden shape turned a little on a table, ${SOFT}`, secs: 0.5, max: 0.15, gain: 0.6 },
 *   'vormpuzzel.flip': { prompt: `a short soft swish of a small wooden shape being flipped over, ${SOFT}`, secs: 0.6, max: 0.35, gain: 0.7 },
 *   'vormpuzzel.snap': { prompt: `a soft wooden click of a puzzle piece dropping into its place, followed by one tiny warm chime, ${SOFT}`, secs: 0.8, max: 0.7 },
 *   'vormpuzzel.back': { prompt: `a soft wooden slide, a small wooden shape sliding gently across a table, ${SOFT}`, secs: 0.6, max: 0.4, gain: 0.6 },
 *   'vormpuzzel.hint': { prompt: `one soft questioning marimba note going gently up, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
 *   'vormpuzzel.alive': { prompt: `a short happy little marimba phrase, a picture coming to life, ${SOFT}`, secs: 1.5, max: 1.3 },
 *   'vormpuzzel.complete': done('a warm soft celebration of marimba and wooden blocks, a puzzle finished'),
 *   'vormpuzzel.tap': tap('a small soft wooden tap, like a fingertip on a wooden toy'),
 */

import { audioContext } from '../../util/audio';
import { save } from '../../util/storage';
import { withSamples } from '../../platform/samples';

const on = (): boolean => save.sound !== false;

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

/** A short burst of soft filtered noise, for a slide or a swish. */
function hush(dur: number, gain: number, freq: number, to: number): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime;
  const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = b;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
  f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t); src.stop(t + dur + 0.02);
}

export const vormSfx = withSamples('vormpuzzel', {
  pick(): void { ping(300, 0.08, 0.05, 'triangle', 240); },
  turn(): void { ping(880, 0.04, 0.035, 'triangle', 640); },
  flip(): void { hush(0.25, 0.05, 900, 2400); },
  /** it fits: a wooden click, then a small warm chime */
  snap(): void {
    ping(420, 0.05, 0.08, 'triangle', 260);
    ping(988, 0.4, 0.04, 'sine', undefined, 0.06);
    ping(1318, 0.45, 0.025, 'sine', undefined, 0.06);
  },
  back(): void { hush(0.3, 0.035, 700, 300); },
  hint(): void { ping(523, 0.3, 0.045, 'sine', 659); },
  alive(): void { [659, 784, 988, 1175].forEach((f, i) => ping(f, 0.35, 0.045, 'triangle', undefined, i * 0.09)); },
  complete(): void { [523, 659, 784, 1047, 1319].forEach((f, i) => ping(f, 0.5, 0.05, 'triangle', undefined, i * 0.12)); },
  tap(): void { ping(740, 0.06, 0.05, 'sine'); },
});
