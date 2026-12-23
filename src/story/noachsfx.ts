/**
 * The sounds of Noach: all of them made here, none recorded, because this is a trial and a recording costs
 * credit. Soft on purpose; the rain is a hush and there is no thunder.
 */
import { audioContext } from '../util/audio';
import { save } from '../util/storage';

const on = (): boolean => save.sound !== false;

function ping(freq: number, dur: number, gain: number, type: OscillatorType = 'sine', to?: number, when = 0): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}

let hush: AudioBuffer | null = null;
/** Four seconds of soft noise, made once: rain, sea and wings are the same noise through another filter. */
function noise(ctx: AudioContext): AudioBuffer {
  if (hush && hush.sampleRate === ctx.sampleRate) return hush;
  const n = ctx.sampleRate * 4, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < n; i++) { last = 0.82 * last + 0.18 * (Math.random() * 2 - 1); d[i] = last * 2; }
  return (hush = b);
}
function puff(freq: number, gain: number, dur: number, when = 0): void {
  const ctx = audioContext();
  if (!ctx || !on()) return;
  const t = ctx.currentTime + when, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = noise(ctx); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(gain, t + dur * 0.35); g.gain.linearRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(t, Math.random() * 2); s.stop(t + dur + 0.02);
}
const tune = (notes: number[], gap: number, dur: number, gain: number, type: OscillatorType = 'triangle'): void => notes.forEach((f, i) => ping(f, dur, gain, type, undefined, i * gap));

export const noachSfx = {
  hello: (): void => tune([392, 523], 0.14, 0.4, 0.04),
  /** light in the sky: a slow open chord */
  light: (): void => tune([262, 392, 523, 659], 0.22, 2.2, 0.03, 'sine'),
  /** a hammer on wood, a little higher with every row */
  knock: (n: number): void => { for (const w of [0, 0.22]) { ping(190 + n * 22, 0.12, 0.09, 'triangle', 120 + n * 14, w); puff(1500, 0.05, 0.05, w); } },
  good: (): void => tune([523, 659, 784], 0.12, 0.5, 0.04),
  step: (): void => tune([330, 392], 0.12, 0.25, 0.035),
  /** the other animal: low and friendly, not a buzzer */
  other: (): void => tune([294, 262], 0.14, 0.3, 0.03, 'sine'),
  door: (): void => { ping(120, 0.9, 0.04, 'triangle', 80); puff(400, 0.08, 0.5, 0.9); ping(90, 0.3, 0.09, 'sine', 60, 1.2); },
  stroke: (): void => puff(900, 0.07, 0.35),
  calm: (): void => tune([440, 392, 330], 0.2, 0.7, 0.035, 'sine'),
  wings: (): void => { for (let i = 0; i < 6; i++) puff(700, 0.08, 0.13, i * 0.16); },
  /** one note of a scale for how far along the rainbow the finger is */
  bow: (k: number): void => ping([262, 294, 330, 392, 440, 523, 587, 659][Math.min(7, Math.floor(k * 8))], 0.6, 0.03),
  rainbow: (): void => tune([523, 659, 784, 1047, 784, 1047], 0.15, 1, 0.035),
};

export type Bed = 'birds' | 'rain' | 'inside' | 'sea';
let playing: { g: GainNode; stop: () => void } | null = null;
/** What is heard underneath. `birds` is quiet: a chirp now and then. */
export function bed(which: Bed | null): void {
  const ctx = audioContext();
  if (playing) { const p = playing; playing = null; if (ctx) p.g.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + 0.8); setTimeout(p.stop, 900); }
  if (!which || !ctx || !on()) return;
  const g = ctx.createGain(); g.gain.value = 0.0001; g.connect(ctx.destination);
  if (which === 'birds') {
    const id = window.setInterval(() => { if (document.hidden || Math.random() < 0.5) return; const f = 1900 + Math.random() * 900; ping(f, 0.09, 0.012, 'sine', f * 1.25); ping(f * 1.1, 0.12, 0.01, 'sine', f * 0.9, 0.13); }, 2600);
    playing = { g, stop: () => clearInterval(id) };
    return;
  }
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), slow = ctx.createOscillator(), depth = ctx.createGain();
  s.buffer = noise(ctx); s.loop = true; f.type = 'lowpass'; f.frequency.value = which === 'rain' ? 3200 : which === 'inside' ? 700 : 480;
  const level = which === 'rain' ? 0.07 : which === 'inside' ? 0.08 : 0.1;
  slow.frequency.value = which === 'sea' ? 0.13 : 0.3; depth.gain.value = level * (which === 'sea' ? 0.6 : 0.15); slow.connect(depth); depth.connect(g.gain);
  s.connect(f); f.connect(g); g.gain.linearRampToValueAtTime(level, ctx.currentTime + 1.2); s.start(); slow.start();
  playing = { g, stop: () => { try { s.stop(); slow.stop(); } catch { /* already gone */ } g.disconnect(); } };
}
