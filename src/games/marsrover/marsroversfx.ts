/**
 * The sound of Marsrover: a small whirr of wheels for each square, a soft whirr up for a turn on
 * the spot, a padded thump when it bumps (a shrug, never a buzzer), a little crystal ping when a
 * stone goes into the basket, a wooden click for a tile going into the row and one coming out,
 * a rising beep for play, and a soft hiss of dust and chimes when it is home.
 *
 * Synthesised here; when `npm run sfx` has rendered the rows below, the recordings play instead
 * (`withSamples`). Nothing is loud and nothing is sharp: Mars in this game is a friendly place.
 *
 * Rows to paste into `src/platform/sfxspec.ts`:
 *
 *   // ---- Marsrover
 *   'marsrover.tap': tap('a soft plastic tap on a toy control panel'),
 *   'marsrover.place': { prompt: `a small wooden tile clicking into a slot in a wooden tray, ${SOFT}`, secs: 0.5, max: 0.25, step: 1 },
 *   'marsrover.remove': { prompt: `a small wooden tile lifted out of a wooden tray, a soft pop, ${SOFT}`, secs: 0.5, max: 0.25, gain: 0.8 },
 *   'marsrover.drive': { prompt: `a tiny toy rover driving one short step over sand, a soft electric whirr and crunch of small wheels, ${SOFT}`, secs: 0.6, max: 0.35, gap: 120, gain: 0.7 },
 *   'marsrover.turn': { prompt: `a tiny toy robot turning on the spot, a short soft rising servo whirr, ${SOFT}`, secs: 0.5, max: 0.3, gap: 120, gain: 0.7 },
 *   'marsrover.bump': wrong('a toy rover gently bumping into a soft rock, a padded thump and a little wobble, friendly, not a crash'),
 *   'marsrover.pick': right('a small bright crystal chime, a shiny stone being picked up'),
 *   'marsrover.go': { prompt: `a friendly little toy robot starting up, two soft rising beeps, ${SOFT}`, secs: 0.6, max: 0.5 },
 *   'marsrover.complete': done('a warm little celebration: a soft puff of dust settling and gentle chimes rising, a toy rover home on its lander'),
 */

import { audioContext } from '../../util/audio';
import { save } from '../../util/storage';
import { withSamples } from '../../platform/samples';

const on = (): boolean => save.sound !== false;

let noiseBuf: AudioBuffer | null = null;
function noise(ctx: AudioContext): AudioBuffer {
  if (noiseBuf) return noiseBuf;
  const n = ctx.sampleRate * 2;
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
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
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  if (to) f.frequency.linearRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t); src.stop(t + dur + 0.02);
}

export const roverSfx = withSamples('marsrover', {
  tap(): void { ping(820, 0.06, 0.05, 'sine'); },
  /** `n` is how many tiles the row now has: each click is a little higher, as the row grows */
  place(n = 0): void { const k = 2 ** (Math.min(n, 8) / 12); ping(520 * k, 0.07, 0.07, 'triangle', 640 * k); burst(1800, 2, 0.04, 0.03); },
  remove(): void { ping(600, 0.08, 0.06, 'triangle', 420); },
  drive(): void { ping(140, 0.2, 0.04, 'sawtooth', 190); burst(900, 1.4, 0.18, 0.035, 600); },
  turn(): void { ping(260, 0.18, 0.035, 'triangle', 420); },
  bump(): void { ping(160, 0.18, 0.08, 'sine', 100); burst(500, 0.8, 0.12, 0.04); },
  /** `n` is which stone this is: the ping climbs, so three stones sound like three */
  pick(n = 0): void {
    const k = 2 ** (Math.min(n, 4) * 2 / 12);
    ping(1046 * k, 0.32, 0.05, 'triangle'); ping(1568 * k, 0.4, 0.035, 'sine', undefined, 0.06);
  },
  go(): void { ping(523, 0.1, 0.05, 'triangle'); ping(784, 0.14, 0.05, 'triangle', undefined, 0.11); },
  complete(): void {
    burst(700, 0.6, 0.6, 0.05, 300);
    [523, 659, 784, 1047].forEach((f, i) => ping(f, 0.42, 0.055, 'triangle', undefined, 0.2 + i * 0.12));
  },
});
