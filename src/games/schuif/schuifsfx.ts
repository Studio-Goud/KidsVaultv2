/**
 * The sound of the Schuifpuzzel: a short wooden slide when a tile moves into the empty square (the
 * sound the whole game is for), a small soft knock when a tile that cannot move is tapped, a rattle
 * for shuffling again, a shimmer for the eye, a tick for the marks, and when the picture is whole,
 * the last piece dropping in and a run of chimes. The picture's own sound as it comes to life is
 * the Legpuzzel's (`sceneSound` in `../legpuzzel/legpuzzelsfx.ts`), because it is the same picture.
 *
 * A tile that cannot move is not a mistake that is announced: its knock is quieter than a slide,
 * and the tile only shakes (rule 2).
 *
 * These are the fallback; when `npm run sfx` has rendered the rows below, the recordings play
 * instead (`withSamples`). Rows to paste into `src/platform/sfxspec.ts`:
 *
 *   // ---- Schuifpuzzel
 *   'schuif.tap': tap('a soft wooden tap on a toy puzzle box'),
 *   'schuif.slide': { prompt: `a small wooden tile sliding one step in a wooden sliding puzzle tray, short and smooth, ${SOFT}`, secs: 0.5, max: 0.25 },
 *   'schuif.stuck': { prompt: `a very soft muffled wooden knock, a toy tile that does not move, ${SOFT}`, secs: 0.5, max: 0.2, gain: 0.6 },
 *   'schuif.shuffle': { prompt: `a quick soft rattle of small wooden tiles being shuffled in a tray, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
 *   'schuif.eye': { prompt: `a soft airy shimmer, a picture appearing for a moment, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
 *   'schuif.marks': { prompt: `a tiny soft wooden tick, ${SOFT}`, secs: 0.5, max: 0.15 },
 *   'schuif.drop': { prompt: `a wooden puzzle tile dropping into place with a small satisfying click, ${SOFT}`, secs: 0.5, max: 0.35 },
 *   'schuif.complete': done('a warm little celebration: soft wooden chimes rising, a sliding puzzle finished'),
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
  g.gain.linearRampToValueAtTime(gain, t + 0.006);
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

export const schuifSfx = withSamples('schuif', {
  tap(): void { ping(740, 0.06, 0.05, 'sine'); },
  slide(): void { burst(1300, 1.1, 0.13, 0.05, 700); ping(330, 0.05, 0.03, 'triangle', 260, 0.11); },
  stuck(): void { ping(190, 0.07, 0.04, 'sine', 150); burst(600, 1.2, 0.04, 0.02); },
  shuffle(): void { for (let i = 0; i < 6; i++) burst(1100 + (i % 3) * 400, 1.2, 0.07, 0.035, 700, i * 0.07); },
  eye(): void { [880, 1175, 1568].forEach((f, i) => ping(f, 0.3, 0.025, 'sine', undefined, i * 0.05)); },
  marks(): void { ping(1400, 0.04, 0.035, 'triangle'); },
  drop(): void { burst(3000, 2.5, 0.03, 0.08); ping(1180, 0.07, 0.06, 'triangle', 880); ping(240, 0.08, 0.05, 'sine', 160, 0.005); },
  complete(): void { [523, 659, 784, 1047, 1319].forEach((f, i) => ping(f, 0.5, 0.05, 'triangle', undefined, i * 0.11)); },
});
