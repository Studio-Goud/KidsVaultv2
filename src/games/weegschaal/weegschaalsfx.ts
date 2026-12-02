/**
 * The sound of Weegschaal: a thing or a block picked up, a soft wooden thunk as it lands on a brass
 * pan, the creak of the beam as it tips, the pin popping out, a small bell when the balance hangs
 * level, a soft wobble for a wrong answer, and a run of chimes when all is weighed.
 *
 * A wrong answer is a wobble, never a buzz: the pin comes out anyway and the balance shows how it
 * is. Every sound is synthesised here and stays underneath as the fallback for the recordings
 * (`withSamples`).
 *
 * Rows for src/platform/sfxspec.ts (paste under a "---- Weegschaal" comment):
 *
 *   'weegschaal.tap': tap('a light tap on a wooden toy tray'),
 *   'weegschaal.pick': { prompt: `a small wooden toy block lifted off a table, a soft knock, ${SOFT}`, secs: 0.5, max: 0.3 },
 *   'weegschaal.thunk': { prompt: `a small wooden block set down on a brass pan of a toy balance, a soft metallic thunk, ${SOFT}`, secs: 0.5, max: 0.35 },
 *   'weegschaal.creak': { prompt: `the wooden beam of a toy balance scale tipping over, a short soft creak, ${SOFT}`, secs: 0.7, max: 0.6 },
 *   'weegschaal.pin': { prompt: `a small wooden peg pulled out of a hole, a light pop, ${SOFT}`, secs: 0.5, max: 0.3 },
 *   'weegschaal.bell': { prompt: `one small clear brass bell, a single gentle ding, ${SOFT}`, secs: 1.0, max: 0.9 },
 *   'weegschaal.wobble': { prompt: `a soft wooden wobble, gentle and friendly, ${SOFT}`, secs: 0.7, max: 0.6, gain: 0.8 },
 *   'weegschaal.complete': done('a warm gentle marimba and glockenspiel flourish, everything weighed'),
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

export const weegschaalSfx = withSamples('weegschaal', {
  tap(): void { ping(760, 0.05, 0.05); },
  pick(): void { knock(2400, 0.1, 0); },
  thunk(): void { knock(700, 0.22, 0, 0.1); ping(1480, 0.18, 0.025, 'triangle'); },
  creak(): void { ping(180, 0.32, 0.05, 'sawtooth', 140); knock(500, 0.05, 0.05, 0.25); },
  pin(): void { knock(1600, 0.14, 0, 0.05); ping(900, 0.1, 0.04, 'sine', 1400, 0.02); },
  bell(): void { ping(1568, 0.9, 0.07, 'sine'); ping(3136, 0.5, 0.02, 'sine'); ping(2352, 0.6, 0.015, 'triangle'); },
  wobble(): void { ping(330, 0.16, 0.06, 'sine', 280); ping(300, 0.16, 0.05, 'sine', 250, 0.16); },
  complete(): void { [523, 659, 784, 1047].forEach((f, i) => ping(f, 0.42, 0.055, 'triangle', undefined, i * 0.12)); },
});
