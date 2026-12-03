/**
 * The sound of Torenbouwer: a block picked up, a wooden clack as it lands (lower for a bigger
 * block), a soft creak when a stack starts to lean, a tumble of blocks landing in the grass, a
 * splash in the river, a little bell when the flag is reached, hands clapping for the toddler's
 * tower, and a run of chimes when a level is built.
 *
 * A fall is a soft tumble, never a crash or a buzz: falling is how a child finds out, and in the
 * simple form it is the fun. Every sound is synthesised here and stays underneath as the fallback
 * for the recordings (`withSamples`).
 *
 * Rows for src/platform/sfxspec.ts (paste under a "---- Torenbouwer" comment):
 *
 *   'toren.tap': tap('a light tap on a wooden toy box'),
 *   'toren.pick': { prompt: `a wooden toy block lifted out of a box, a soft knock, ${SOFT}`, secs: 0.5, max: 0.3 },
 *   'toren.clack': { prompt: `a wooden toy block set down on another wooden block, one soft hollow clack, ${SOFT}`, secs: 0.5, max: 0.35 },
 *   'toren.creak': { prompt: `a stack of wooden toy blocks starting to lean, a short soft wooden creak, ${SOFT}`, secs: 0.7, max: 0.6 },
 *   'toren.tumble': { prompt: `a few wooden toy blocks tumbling softly onto grass, gentle and playful, ${SOFT}`, secs: 1.2, max: 1.0 },
 *   'toren.splash': { prompt: `a small wooden block dropping into a stream, a soft little splash, ${SOFT}`, secs: 0.8, max: 0.7 },
 *   'toren.bell': { prompt: `one small clear bell, a single gentle ding, ${SOFT}`, secs: 1.0, max: 0.9 },
 *   'toren.clap': { prompt: `a small child's hands clapping a few times, warm and happy, ${SOFT}`, secs: 1.2, max: 1.0 },
 *   'toren.quack': { prompt: `one soft friendly duck quack, ${SOFT}`, secs: 0.5, max: 0.4 },
 *   'toren.complete': done('a warm gentle marimba and glockenspiel flourish, a tower built'),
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

/** A wooden knock: a short band of noise through a resonant filter. */
function knock(freq: number, gain: number, when = 0, dur = 0.06, type: BiquadFilterType = 'bandpass', q = 9): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t); src.stop(t + dur + 0.02);
}

export const torenSfx = withSamples('toren', {
  tap(): void { ping(760, 0.05, 0.05); },
  pick(): void { knock(2200, 0.1, 0); },
  clack(): void { knock(1100, 0.24, 0, 0.08); ping(620, 0.12, 0.03, 'triangle'); },
  creak(): void { ping(170, 0.4, 0.05, 'sawtooth', 130); knock(450, 0.05, 0.05, 0.3); },
  tumble(): void { [0, 0.11, 0.2, 0.34, 0.45].forEach((w, i) => knock(900 - i * 90, 0.16 - i * 0.02, w, 0.08)); },
  splash(): void { knock(1800, 0.2, 0, 0.35, 'highpass', 0.7); ping(500, 0.2, 0.03, 'sine', 180, 0.02); },
  bell(): void { ping(1568, 0.9, 0.07, 'sine'); ping(3136, 0.5, 0.02, 'sine'); },
  clap(): void { [0, 0.22, 0.44, 0.66].forEach(w => knock(1500, 0.22, w, 0.05, 'bandpass', 1.5)); },
  quack(): void { ping(520, 0.12, 0.05, 'sawtooth', 380); ping(480, 0.12, 0.04, 'sawtooth', 350, 0.13); },
  complete(): void { [523, 659, 784, 1047].forEach((f, i) => ping(f, 0.42, 0.055, 'triangle', undefined, i * 0.12)); },
});
