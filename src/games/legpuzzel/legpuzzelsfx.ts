/**
 * The sound of Legpuzzel: a soft wooden lift when a piece is picked up, a slide when it goes back,
 * the small dry click of a piece going into its place (the sound the whole game is for), a quarter
 * turn, and when the picture is whole, a run of chimes and the picture's own sound as it comes to
 * life: a moo, an oink, bubbles, a train's toot, an elephant, sleigh bells, a volcano's rumble, a
 * rocket going up.
 *
 * A piece put in the wrong place makes no sound of its own: it slides back with the same sound as
 * any piece going back. A mistake is not announced (rule 2; a two-year-old cannot tell a mistake
 * from a surprise, and a six-year-old does not need telling).
 *
 * These are the fallback; when `npm run sfx` has rendered the rows below, the recordings play
 * instead (`withSamples`). Rows to paste into `src/platform/sfxspec.ts`:
 *
 *   // ---- Legpuzzel
 *   'legpuzzel.tap': tap('a soft wooden tap on a toy puzzle box'),
 *   'legpuzzel.pick': { prompt: `a light cardboard jigsaw piece being picked up off a wooden table, a soft brush, ${SOFT}`, secs: 0.5, max: 0.3 },
 *   'legpuzzel.back': { prompt: `a cardboard jigsaw piece sliding softly across a wooden table, ${SOFT}`, secs: 0.6, max: 0.4, gain: 0.8 },
 *   'legpuzzel.snap': { prompt: `a small satisfying click of a cardboard jigsaw piece fitting into place, dry and crisp, ${SOFT}`, secs: 0.5, max: 0.3 },
 *   'legpuzzel.turn': { prompt: `a quick soft swish of a small card being turned on a table, ${SOFT}`, secs: 0.5, max: 0.25 },
 *   'legpuzzel.eye': { prompt: `a soft airy shimmer, a picture appearing for a moment, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
 *   'legpuzzel.complete': done('a warm little celebration: soft wooden chimes rising, a jigsaw puzzle finished'),
 *   'legpuzzel.meadow': { prompt: `a friendly cow mooing once, gentle and not too loud, ${SOFT_CALL}`, secs: 2, max: 1.6 },
 *   'legpuzzel.farm': { prompt: `a friendly pig oinking twice and a hen clucking softly, ${SOFT_CALL}`, secs: 1.6, max: 1.4 },
 *   'legpuzzel.sea': { prompt: `soft underwater bubbles rising, round and gentle, ${SOFT}`, secs: 1.6, max: 1.4 },
 *   'legpuzzel.city': { prompt: `a small toy steam train whistle tooting twice, then soft chugging, ${SOFT}`, secs: 2, max: 1.8 },
 *   'legpuzzel.savanna': { prompt: `a friendly baby elephant trumpeting once, soft and not loud, ${SOFT_CALL}`, secs: 1.6, max: 1.4 },
 *   'legpuzzel.winter': { prompt: `soft sleigh bells jingling briefly, ${SOFT}`, secs: 1.6, max: 1.4 },
 *   'legpuzzel.dino': { prompt: `a gentle deep rumble of a cartoon volcano and a soft friendly puff, ${SOFT}`, secs: 1.8, max: 1.6 },
 *   'legpuzzel.space': { prompt: `a toy rocket taking off, a soft rising whoosh, ${SOFT}`, secs: 2.4, max: 2.2 },
 *
 * (`SOFT_CALL` is the constant Kiekeboe's rows add next to `SOFT`.)
 */

import { audioContext } from '../../util/audio';
import { save } from '../../util/storage';
import { withSamples } from '../../platform/samples';
import type { SceneId } from './model';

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

/** A tone through a throat, for the animals; the same idea as Kiekeboe's calls. */
function voice(from: number, to: number, dur: number, gain: number, formant: number, when = 0, type: OscillatorType = 'sawtooth', vib = 0, depth = 0): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime + when;
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
  if (vib > 0) {
    const l = ctx.createOscillator(); l.frequency.value = vib;
    const d = ctx.createGain(); d.gain.value = depth;
    l.connect(d); d.connect(o.frequency);
    l.start(t); l.stop(t + dur + 0.05);
  }
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = formant; f.Q.value = 1.6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + Math.min(0.05, dur * 0.3));
  g.gain.setValueAtTime(gain, t + dur * 0.55);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(f); f.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.05);
}

export const legpuzzelSfx = withSamples('legpuzzel', {
  tap(): void { ping(740, 0.06, 0.05, 'sine'); },
  pick(): void { burst(1800, 1.4, 0.07, 0.035); ping(520, 0.05, 0.025, 'triangle', 640); },
  back(): void { burst(900, 0.9, 0.22, 0.035, 500); },
  snap(): void { burst(3200, 2.5, 0.03, 0.08); ping(1180, 0.07, 0.06, 'triangle', 880); ping(240, 0.08, 0.05, 'sine', 160, 0.005); },
  turn(): void { burst(2200, 1.2, 0.12, 0.04, 3200); },
  eye(): void { [880, 1175, 1568].forEach((f, i) => ping(f, 0.3, 0.025, 'sine', undefined, i * 0.05)); },
  complete(): void { [523, 659, 784, 1047, 1319].forEach((f, i) => ping(f, 0.5, 0.05, 'triangle', undefined, i * 0.11)); },
  meadow(): void { voice(150, 118, 1.0, 0.16, 650, 0, 'sawtooth', 5, 5); voice(300, 236, 0.9, 0.04, 1000, 0, 'triangle', 5, 8); },
  farm(): void {
    for (const w of [0, 0.28]) { voice(230, 130, 0.17, 0.12, 750, w, 'sawtooth', 24, 14); burst(800, 1, 0.1, 0.05, 400, w); }
    for (const w of [0.7, 0.85, 1.0]) voice(620, 520, 0.08, 0.06, 1500, w, 'square');
  },
  sea(): void { for (let i = 0; i < 7; i++) ping(300 + i * 70 + Math.random() * 60, 0.09, 0.05, 'sine', 700 + i * 90, i * 0.12 + Math.random() * 0.05); },
  city(): void {
    for (const w of [0, 0.45]) { voice(560, 560, 0.32, 0.07, 1300, w, 'square'); voice(700, 700, 0.32, 0.05, 1600, w, 'square'); }
    for (let i = 0; i < 6; i++) burst(500, 1, 0.08, 0.04, 300, 1.0 + i * 0.16);
  },
  savanna(): void { voice(380, 620, 0.55, 0.1, 1100, 0, 'sawtooth', 8, 30); burst(1400, 1.2, 0.4, 0.03, 900, 0.05); },
  winter(): void { for (let i = 0; i < 10; i++) { ping(2600 + (i % 3) * 300, 0.12, 0.02, 'sine', undefined, i * 0.09); ping(3400, 0.08, 0.012, 'sine', undefined, i * 0.09 + 0.03); } },
  dino(): void { burst(120, 0.8, 1.2, 0.09, 70); voice(95, 70, 0.9, 0.08, 300, 0.1, 'sawtooth', 6, 4); burst(900, 1, 0.3, 0.03, 300, 0.6); },
  space(): void { burst(300, 0.7, 2.0, 0.07, 1600); ping(80, 1.6, 0.06, 'sawtooth', 220); },
});

/** The picture's own sound, for when it comes to life. */
export function sceneSound(id: SceneId): void { legpuzzelSfx[id](); }
