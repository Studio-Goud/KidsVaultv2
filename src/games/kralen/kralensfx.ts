/**
 * The sound of Kralenketting: a bead picked out of the bowl, the small wooden click of a bead on
 * the string, a soft wobble for a bead that does not belong there, the string pulled shut, and a
 * little run of chimes when the necklaces are done.
 *
 * A wrong bead is a wobble, never a buzz: nothing is lost and the bead goes back to the bowl. Every
 * sound is synthesised here and stays underneath as the fallback for the recordings (`withSamples`).
 *
 * Rows for src/platform/sfxspec.ts (paste under a "---- Kralenketting" comment):
 *
 *   'kralen.tap': tap('a light tap on a wooden toy tray'),
 *   'kralen.pick': { prompt: `a few small wooden beads rattling softly in a bowl as one is picked up, ${SOFT}`, secs: 0.5, max: 0.4 },
 *   'kralen.click': { prompt: `one wooden bead sliding down a cord and clicking softly against another bead, ${SOFT}`, secs: 0.5, max: 0.35 },
 *   'kralen.wobble': { prompt: `a soft wooden wobble, a bead rocking and rolling back into a bowl, gentle and friendly, ${SOFT}`, secs: 0.7, max: 0.6, gain: 0.8 },
 *   'kralen.close': { prompt: `a cord being pulled shut through a row of wooden beads, a soft rattle ending in a little knot, ${SOFT}`, secs: 1.2, max: 1 },
 *   'kralen.complete': done('a warm gentle marimba and glockenspiel flourish, a necklace finished'),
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
function knock(freq: number, gain: number, when = 0, dur = 0.06): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 9;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(gain, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t); src.stop(t + dur + 0.02);
}

export const kralenSfx = withSamples('kralen', {
  tap(): void { ping(760, 0.05, 0.05); },
  pick(): void { knock(2600, 0.12, 0); knock(3100, 0.08, 0.045); knock(2200, 0.06, 0.09); },
  click(): void { knock(1900, 0.22, 0, 0.08); ping(1180, 0.12, 0.03, 'triangle'); },
  wobble(): void { ping(330, 0.16, 0.06, 'sine', 280); ping(300, 0.16, 0.05, 'sine', 250, 0.16); knock(900, 0.08, 0.34, 0.08); },
  close(): void { for (let i = 0; i < 7; i++) knock(1700 + i * 180, 0.08, i * 0.05); ping(520, 0.2, 0.04, 'triangle', 700, 0.38); },
  complete(): void { [523, 659, 784, 1047].forEach((f, i) => ping(f, 0.42, 0.055, 'triangle', undefined, i * 0.12)); },
});
