/**
 * The sound of Patroontrein: a tap, a piece picked up and sent to its wagon, the click when it sits
 * in, the soft knock of a piece that goes back, the toot of the train leaving, the chugging of the
 * next one arriving, and a little run of chimes when the trains are done.
 *
 * A piece that does not fit makes a soft padded knock and a low note, never a buzz: nothing is lost
 * and it simply goes home. Every sound is synthesised here and stays underneath as the fallback for
 * the recordings (`withSamples`).
 *
 * Rows for src/platform/sfxspec.ts (paste under a "---- Patroontrein" comment):
 *
 *   'patroon.tap': tap('a light tap on a wooden toy tray'),
 *   'patroon.pick': { prompt: `a small wooden toy block being picked up from a table, a soft light clack, ${SOFT}`, secs: 0.5, max: 0.3 },
 *   'patroon.click': { prompt: `a small wooden block clicking into place in a toy train wagon, a satisfying soft click, ${SOFT}`, secs: 0.5, max: 0.35 },
 *   'patroon.back': { prompt: `a small wooden block bouncing softly back on a table, two gentle padded knocks, friendly and calm, ${SOFT}`, secs: 0.6, max: 0.5, gain: 0.7 },
 *   'patroon.toot': { prompt: `a small toy steam train whistle, two friendly toots, then a soft chuff as it pulls away, ${SOFT}`, secs: 2.0, max: 1.8 },
 *   'patroon.chug': { prompt: `a small toy steam train rolling in slowly, soft chuff chuff chuff on wooden rails, gentle, ${SOFT}`, secs: 1.5, max: 1.4, gain: 0.7 },
 *   'patroon.complete': done('a warm gentle glockenspiel and marimba flourish rising, a little train arriving at its station'),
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

export const patroonSfx = withSamples('patroon', {
  tap(): void { ping(760, 0.06, 0.05); },
  pick(): void { ping(520, 0.08, 0.05, 'triangle', 640); },
  click(): void { ping(880, 0.07, 0.07, 'triangle'); ping(1320, 0.1, 0.04, 'sine', undefined, 0.03); },
  back(): void { ping(300, 0.1, 0.05, 'sine', 240); ping(260, 0.12, 0.035, 'sine', 210, 0.12); },
  toot(): void {
    ping(523, 0.28, 0.05, 'triangle'); ping(523, 0.4, 0.05, 'triangle', undefined, 0.34);
    for (let i = 0; i < 5; i++) hush(500, 0.8, 0.16, 0.04, 350, 0.8 + i * 0.22);
  },
  chug(): void { for (let i = 0; i < 5; i++) hush(420, 0.8, 0.16, 0.035, 300, i * 0.26); },
  complete(): void { [523, 659, 784, 1047, 1319].forEach((f, i) => ping(f, 0.45, 0.05, 'triangle', undefined, i * 0.11)); },
});
