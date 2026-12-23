/**
 * Noach - a story from the Bible on the shared stage (`stage.ts`). A trial: the page is for the web only and
 * is not built into the app (`vite.config.ts` says how). What is told, and what is left out and why,
 * is in the header of `noachscript.ts`.
 *
 * Every chapter is one picture rather than a world to turn round in, so nothing has to be looked for:
 *   noach      tap Noah to say hello
 *   ark        tap the ark; every tap puts on a row of planks, and the last one is the roof
 *   dieren     tap the animal that is the same as the one at the ramp, four times
 *   regen      stroke three frightened animals until they are calm
 *   duif       swipe (or tap) to let the dove fly, twice
 *   regenboog  slide a finger along the dots and the rainbow comes
 *
 * The camera comes close when a line is about how Noah feels and stays put while the child is doing
 * something (`shot`), as in Suri en het donker. Nothing can be failed: the wrong animal shakes its head and
 * stays, a stroke that was too short is simply not counted, and nothing times out.
 */

import { NL } from '../util/lang';
import { isSpeaking } from '../platform/voice';
import { handCursor, outlinedText } from '../render/look';
import { ASIDES, CHAPTERS, GODS_WORDS, HIS_WORDS, KINDS, PLANKS, ROWS, STROKES, type Chapter, type Kind } from './noachscript';
import {
  AIRS, ARK, drawAnimal, drawArk, drawBow, drawDove, drawFolk, drawFront, drawHouse, drawInside, drawLand, drawOlive, drawRain, drawSea,
  drawSky, FAMILY, headOf, mixAir, NOAH, SIZE, type Air, type Gaze, type Pose,
} from './noachart';
import { bed, noachSfx, type Bed } from './noachsfx';
import { Stage, type Pt } from './stage';
import type { Palette } from './world';

const TAU = Math.PI * 2;
/** The palette is never used (every chapter paints itself), but the stage wants one. */
const UNUSED: Palette = {
  skyTop: '#000', skyLow: '#000', sun: '#fff', sunAt: 0, sunUp: 0, cloud: '#000', clouds: 0,
  far: '#000', mid: '#000', ground: '#000', groundNear: '#000', haze: '#000', space: true,
};

/** The room point (cx, cy) lands on the screen point (px, py), `z` times as large. */
interface Shot { z: number; cx: number; cy: number; px: number; py: number }
interface Placed { x: number; y: number; s: number }
/** An animal or a person on the way into the ark: `p` 0 at `from`, 1 through the door. */
interface Walker { kind?: Kind | 'tortoise'; folk?: number; from: Placed; p: number; wait: number; speed: number; seed: number }

const ease = (k: number): number => k * k * (3 - 2 * k);
const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
/** Pieces the rainbow is drawn in; enough that a finger leaves a line and few enough that none is missed. */
const PIECES = 24;

export class Noach extends Stage {
  protected readonly id = 'noach';
  protected readonly chapters: Chapter[] = CHAPTERS;
  protected readonly title = { en: 'Noah and the ark', nl: 'Noach en de ark' };
  protected lookAround = ASIDES.tapNoah;

  private cam: Shot | null = null;
  private face = { gx: 0, gy: 0, lids: 0, worry: 0, smile: 0.4 };
  private idleT = 0;
  private nagged = false;
  /** 1 straight after a cut to another place, fading to 0 */
  private dark = 0;

  private lightT = 0; private lightK = 0;
  private waveT = 0;

  private planks = 0; private planksK = 0; private hammerT = 0;

  private walkers: Walker[] = [];
  private round = 0; private rowK = 0;
  /** the chosen one on its way from the row to its friend */
  private joining: { i: number; p: number } | null = null;
  private no = { i: -1, t: 0 };
  private doorT = 1; private doorK = 1;
  private noahIn = false;

  private inside = false;
  private riseT = 0; private riseK = 0;
  private strokes = [0, 0, 0]; private calmK = [0, 0, 0];
  private rub: { i: number; far: number; x: number; y: number } | null = null;
  private rubbed = 0;

  private dove = { p: 0, dir: 0 as -1 | 0 | 1, leaf: false, wing: 0 };
  private swipe: Pt | null = null;
  private weekT = -1;

  private outT = 0; private thanks = false;
  private skyT = 0; private skyK = 0;
  private bow: number[] = new Array<number>(PIECES).fill(0);
  private bowK: number[] = new Array<number>(PIECES).fill(0);
  private drawing = false;

  private playing: Bed | null = null;

  constructor(canvas: HTMLCanvasElement) {
    super(canvas);
    // the other stories ask an iPhone for its tilt so you can look round; there is no round here
    this.look.askForTilt = () => { /* nothing to turn */ };
    this.run();
  }

  // ---------------------------------------------------------------- layout

  private wide(): boolean { return this.w > this.h; }
  private S(): number { return Math.min(this.w, this.h * 0.62); }

  /** Where Noah stands in this chapter. */
  private noah(): Placed {
    const w = this.w, h = this.h, S = this.S(), id = this.chapterId(), wide = this.wide();
    const at = (x: number, y: number, tall: number): Placed => ({ x: w * x, y: h * y, s: tall * S / 104 });
    if (id === 'noach') return at(0.5, wide ? 0.78 : 0.79, wide ? 0.66 : 0.74);
    if (id === 'ark') return at(0.2, wide ? 0.78 : 0.82, wide ? 0.42 : 0.5);
    if (id === 'dieren') return at(wide ? 0.09 : 0.13, wide ? 0.72 : 0.52, 0.36);
    // upright never taller than a third of the picture, or his head is where the lantern hangs
    if (id === 'regen') return at(wide ? 0.17 : 0.24, wide ? 0.74 : 0.62, wide ? 0.72 : Math.min(0.6, 0.3 * h / S));
    if (id === 'duif') return at(wide ? 0.4 : 0.36, wide ? 0.98 : 0.86, wide ? 1.0 : 0.84);
    return at(wide ? 0.42 : 0.5, wide ? 0.8 : 0.83, wide ? 0.44 : 0.46);
  }

  private ark(): { x: number; y: number; k: number } {
    const w = this.w, h = this.h, id = this.chapterId(), wide = this.wide();
    if (id === 'ark') { const W = Math.min(w * 0.94, h * 1.02); return { x: w * (wide ? 0.54 : 0.5), y: h * (wide ? 0.7 : 0.66), k: W / ARK.w }; }
    if (id === 'dieren') { const W = Math.min(w * (wide ? 0.46 : 0.86), h * (wide ? 0.86 : 0.5)); return { x: w * (wide ? 0.3 : 0.54), y: h * (wide ? 0.58 : 0.41), k: W / ARK.w }; }
    if (id === 'regen') { const W = Math.min(w * 0.76, h * 0.86); return { x: w * 0.5, y: h * lerp(wide ? 0.72 : 0.62, wide ? 0.66 : 0.58, this.riseK), k: W / ARK.w }; }
    const W = wide ? Math.min(w * 0.27, h * 0.56) : w * 0.56; return { x: w * (wide ? 0.15 : 0.3), y: h * (wide ? 0.62 : 0.56), k: W / ARK.w };
  }

  /** The row to choose from, the one who is asking, and the empty place beside it. */
  private pairs(): { ask: Placed; gap: Placed; row: Placed[] } {
    const w = this.w, h = this.h, wide = this.wide();
    const slot = wide ? w * 0.155 : w * 0.32, s = Math.min(slot / 82, h * (wide ? 0.42 : 0.215) / 118);
    const row = [0, 1, 2].map(i => ({ x: wide ? w * 0.61 + i * slot : w * 0.5 + (i - 1) * slot, y: h * (wide ? 0.76 : 0.83), s }));
    const y = h * (wide ? 0.8 : 0.6), x = w * (wide ? 0.24 : 0.36);
    return { ask: { x, y, s }, gap: { x: x + 78 * s, y: y + 3 * s, s }, row };
  }

  /** The three animals that are frightened by the rain. */
  private scared(): Array<Placed & { kind: Kind }> {
    const w = this.w, h = this.h, wide = this.wide();
    const s = wide ? Math.min(w * 0.2 / 76, h * 0.0062) : Math.min(w * 0.48 / 76, h * 0.0026);
    return wide
      ? [{ kind: 'lion', x: w * 0.4, y: h * 0.79, s }, { kind: 'elephant', x: w * 0.62, y: h * 0.75, s: s * 1.16 }, { kind: 'sheep', x: w * 0.85, y: h * 0.79, s }]
      : [{ kind: 'lion', x: w * 0.25, y: h * 0.83, s }, { kind: 'elephant', x: w * 0.65, y: h * 0.67, s: s * 1.16 }, { kind: 'sheep', x: w * 0.75, y: h * 0.835, s }];
  }

  /** The grass nearest to us: just over the words, or it would only ever be behind them. */
  private front(): number { return this.h - 78 * this.u(); }

  private perch(): Placed { const n = this.noah(); return { x: n.x + 37 * n.s, y: n.y - 55 * n.s, s: n.s * 1.15 }; }

  private arc(): { cx: number; cy: number; rx: number; ry: number; band: number } {
    // on its side the ark stands beside the bow, or it would hide the end a child starts at
    const w = this.w, h = this.h, wide = this.wide(), rx = w * (wide ? 0.36 : 0.45), ry = Math.min(rx * 1.1, h * 0.44);
    return { cx: w * (wide ? 0.61 : 0.5), cy: h * (wide ? 0.6 : 0.52), rx, ry, band: Math.min(rx, ry) * 0.042 };
  }
  private arcAt(k: number): Pt { const a = this.arc(), q = Math.PI * (1 + k), m = a.band * 3; return { x: a.cx + Math.cos(q) * (a.rx - m), y: a.cy + Math.sin(q) * (a.ry - m) }; }

  /** On the way from where it stood, by the foot of the ramp, to inside the door. */
  private way(k: Walker): Placed & { fade: number } {
    const a = this.ark(), foot = { x: a.x + ARK.rampX * a.k, y: a.y + ARK.rampY * a.k }, door = { x: a.x + ARK.door.x * a.k, y: a.y + ARK.door.y * a.k };
    const p = clamp(k.p, 0, 1), s = k.from.s * lerp(1, 0.52, p);
    const at = p < 0.6 ? { x: lerp(k.from.x, foot.x, p / 0.6), y: lerp(k.from.y, foot.y, p / 0.6) } : { x: lerp(foot.x, door.x, (p - 0.6) / 0.4), y: lerp(foot.y, door.y, (p - 0.6) / 0.4) };
    return { ...at, s, fade: 1 - clamp((p - 0.88) / 0.12, 0, 1) };
  }

  // ---------------------------------------------------------------- the camera

  private shot(): Shot {
    const w = this.w, h = this.h, wide = this.wide(), n = this.place.step, id = this.chapterId();
    const all: Shot = { z: 1, cx: w / 2, cy: h / 2, px: w / 2, py: h / 2 };
    if (!this.started || this.finished) return all;
    const N = this.noah(), hd = headOf(N.x, N.y, N.s);
    const near = (z: number, py = 0.4, dx = 0): Shot => this.within({ z, cx: hd.x + dx * N.s, cy: hd.y + 10 * N.s, px: w / 2, py: h * (wide ? py - 0.02 : py) });
    if (id === 'noach') return n === 0 ? all : n <= 2 ? near(1.3, 0.44) : n <= 5 ? near(2.1) : n <= 8 ? near(1.35, 0.52) : near(2);
    if (id === 'ark') return n >= 4 ? near(2.1) : all;
    if (id === 'regen') return this.inside && this.flags.has('calm') ? near(1.6) : all;
    if (id === 'duif') return n >= 11 ? near(wide ? 1.3 : 1.35, 0.42, 24) : all;
    if (id === 'regenboog') return this.thanks ? near(1.7, 0.44) : all;
    return all;
  }

  /** Never so far that the edge of the picture comes into view. */
  private within(s: Shot): Shot {
    return { ...s, cx: clamp(s.cx, s.px / s.z, this.w - (this.w - s.px) / s.z), cy: clamp(s.cy, s.py / s.z, this.h - (this.h - s.py) / s.z) };
  }
  private toScene(p: Pt): Pt { const c = this.cam; return c ? { x: (p.x - c.px) / c.z + c.cx, y: (p.y - c.py) / c.z + c.cy } : p; }
  private toScreen(p: Pt): Pt { const c = this.cam; return c ? { x: (p.x - c.cx) * c.z + c.px, y: (p.y - c.cy) * c.z + c.py } : p; }

  // ---------------------------------------------------------------- debug

  protected debugExtra(): Record<string, unknown> {
    const r = (p: Pt): Pt => ({ x: Math.round(p.x), y: Math.round(p.y) });
    const N = this.noah(), a = this.ark(), P = this.pairs(), pv = this.perch();
    return {
      zoom: Math.round((this.cam?.z ?? 1) * 100) / 100, planks: this.planks, round: this.round, joining: !!this.joining, walking: this.walkers.length,
      inside: this.inside, strokes: [...this.strokes], dove: Math.round(this.dove.p * 100) / 100, leaf: this.dove.leaf,
      bow: this.bow.filter(Boolean).length,
      spots: {
        noah: r(this.toScreen(headOf(N.x, N.y, N.s))), ark: r({ x: a.x, y: a.y - 40 * a.k }),
        row: P.row.map((q, i) => ({ kind: ROWS[this.round]?.[i], ...r({ x: q.x, y: q.y - 30 * q.s }) })), want: KINDS[this.round],
        scared: this.scared().map(q => r({ x: q.x + 8 * q.s, y: q.y - 36 * q.s })), dove: r({ x: pv.x, y: pv.y - 8 * pv.s }),
        arc: [0.03, 0.25, 0.5, 0.75, 0.97].map(k => r(this.arcAt(k))),
      },
    };
  }

  // ---------------------------------------------------------------- chapters and cues

  protected palette(): Palette { return UNUSED; }
  protected drawBeast(): void { /* every chapter draws its own animals */ }

  protected setup(c: Chapter): void {
    this.props = []; this.beast = null; this.life = null;
    this.idleT = 0; this.nagged = false; this.dark = this.started ? 1 : 0;
    this.lightT = 0; this.lightK = 0; this.waveT = 0;
    this.planks = c.id === 'ark' ? 0 : PLANKS; this.planksK = this.planks; this.hammerT = 0;
    this.walkers = []; this.round = 0; this.rowK = 0; this.joining = null; this.no = { i: -1, t: 0 }; this.noahIn = false;
    this.doorT = c.id === 'dieren' ? 1 : 0; this.doorK = this.doorT;
    this.inside = false; this.riseT = 0; this.riseK = 0; this.strokes = [0, 0, 0]; this.calmK = [0, 0, 0]; this.rub = null; this.rubbed = 0;
    this.dove = { p: 0, dir: 0, leaf: false, wing: 0 }; this.swipe = null; this.weekT = -1;
    this.outT = 0; this.thanks = false; this.skyT = 0; this.skyK = 0; this.bow.fill(0); this.bowK.fill(0); this.drawing = false;
    this.face = { gx: 0, gy: 0, lids: 0, worry: 0, smile: 0.4 };
    this.cam = null;
  }

  protected cue(name: string): void {
    if (name === 'light') { this.lightT = 1; noachSfx.light(); }
    else if (name === 'tortoises') this.send([{ kind: 'tortoise' }, { kind: 'tortoise' }], 0.16, 1.5);
    else if (name === 'family') { this.noahIn = true; this.send([{ folk: -1 }, ...FAMILY.map((_, i) => ({ folk: i }))], 0.34, 0.42); }
    else if (name === 'close') { this.doorT = 0; noachSfx.door(); }
    else if (name === 'rise') this.riseT = 1;
    else if (name === 'inside') { this.inside = true; this.dark = 1; }
    else if (name === 'back' || name === 'leaf') { this.dove.leaf = name === 'leaf'; this.dove.p = 1; this.dove.dir = -1; noachSfx.wings(); if (name === 'leaf') noachSfx.good(); }
    else if (name === 'week') this.weekT = 0;
    else if (name === 'out') { this.doorT = 1; this.outT = 0.001; noachSfx.door(); }
    else if (name === 'thanks') this.thanks = true;
    else if (name === 'sky') { this.skyT = 1; this.thanks = false; noachSfx.light(); }
    // nothing is kept: it is a trial and stands on no shelf, so there is no `markSeen` here
    else if (name === 'end') this.finished = true;
  }

  /** Send a line of them into the ark, each a little after the one before. */
  private send(who: Array<{ kind?: 'tortoise'; folk?: number }>, speed: number, gap: number): void {
    const N = this.noah(), P = this.pairs();
    who.forEach((q, i) => {
      const from = q.folk === -1 ? N : q.kind ? { x: -30 * P.ask.s, y: P.ask.y, s: P.ask.s } : { x: -26 * N.s, y: N.y + 6 * N.s * (i % 2), s: N.s };
      this.walkers.push({ ...q, from, p: 0, wait: i * gap, speed, seed: i * 1.7 });
    });
  }

  protected ambience(): void {
    if (!this.started) return;
    const id = this.chapterId();
    const want: Bed = id === 'regen' ? (this.inside ? 'inside' : 'rain') : id === 'duif' ? 'sea' : 'birds';
    if (want === this.playing) return;
    this.playing = want; bed(want);
  }
  destroy(): void { super.destroy(); bed(null); }
  protected facingOf(): -1 | 1 { return 1; }

  /** Which pair is being asked for at this step, or -1 between two of them. */
  private asked(): number {
    if (this.chapterId() !== 'dieren') return -1;
    const s = this.chapters[this.place.chapter].steps;
    for (const q of [s[this.place.step], s[this.place.step + 1], this.place.step === 0 ? s[2] : undefined]) if (q && 'wait' in q) return Number(q.wait.slice(4)) - 1;
    return -1;
  }

  // ---------------------------------------------------------------- per frame

  protected tick(dt: number): void {
    const to = (k: number, goal: number, rate: number): number => k + (goal - k) * Math.min(1, dt * rate);
    this.dark = Math.max(0, this.dark - dt * 1.6);
    this.lightK = to(this.lightK, this.lightT, 1.2);
    this.waveT = Math.max(0, this.waveT - dt);
    this.hammerT = Math.max(0, this.hammerT - dt);
    this.planksK = Math.min(this.planks, this.planksK + dt * 2.6);
    // the door waits until the last of them is through
    if (this.doorT > this.doorK || !this.walkers.length) this.doorK += clamp(this.doorT - this.doorK, -dt * 0.7, dt * 0.7);
    this.riseK = to(this.riseK, this.riseT, 0.7);
    this.skyK = to(this.skyK, this.skyT, 1);
    if (this.outT > 0) this.outT += dt;
    if (this.weekT >= 0) this.weekT += dt;
    this.no.t = Math.max(0, this.no.t - dt);
    for (let i = 0; i < 3; i++) this.calmK[i] = to(this.calmK[i], this.strokes[i] / STROKES, 2.4);
    for (let i = 0; i < PIECES; i++) this.bowK[i] = to(this.bowK[i], this.bow[i], 4);
    this.tickPairs(dt);
    this.tickDove(dt);
    this.faceTick(dt);

    const w = this.waiting();
    const help = w === 'hello' ? ASIDES.tapNoah : w === 'built' ? ASIDES.tapArk : w?.startsWith('pair') ? ASIDES.same : w === 'calm' ? ASIDES.stroke
      : w?.startsWith('fly') ? ASIDES.swipe : w === 'rainbow' ? ASIDES.draw : null;
    if (help) {
      this.idleT += dt;
      if (this.idleT > 9 && !this.nagged && !isSpeaking()) { this.nagged = true; this.aside(help); }
    } else { this.idleT = 0; this.nagged = false; }
    this.ambience();
  }

  private tickPairs(dt: number): void {
    const q = this.asked();
    if (q >= 0 && q !== this.round && !this.joining) { this.round = q; this.rowK = 0; }
    // they come in when they are asked for and leave when the pair has been made
    const here = q >= 0 && q === this.round && !this.flags.has(`pair${q + 1}`);
    this.rowK = clamp(this.rowK + (here || this.joining ? dt : -dt) * 1.5, 0, 1);
    if (this.joining) {
      this.joining.p += dt * 1.5;
      if (this.joining.p >= 1) {
        const P = this.pairs(), kind = KINDS[this.round];
        this.walkers.push({ kind, from: P.gap, p: 0, wait: 0.1, speed: 0.34, seed: 1 }, { kind, from: P.ask, p: 0, wait: 0.75, speed: 0.34, seed: 0 });
        this.joining = null;
        this.flags.add(`pair${this.round + 1}`);
        noachSfx.good();
        this.ps.spawn('heart', (P.ask.x + P.gap.x) / 2, P.ask.y - 60 * P.ask.s, 4, { colour: '#ff9fb2', speed: 50, size: 12 * this.u(), max: 1.5, grav: -30, spread: 1.4 });
      }
    }
    for (const k of this.walkers) { if (k.wait > 0) k.wait -= dt; else k.p += dt * k.speed; }
    this.walkers = this.walkers.filter(k => k.p < 1);
  }

  private tickDove(dt: number): void {
    const d = this.dove;
    if (!d.dir) return;
    d.wing += dt * 13;
    d.p += d.dir * dt * 0.42;
    if (d.p <= 0) { d.p = 0; d.dir = 0; } else if (d.p >= 1) { d.p = 1; d.dir = 0; }
  }

  /** Noah's face, eased towards what this moment asks, and the camera after it. */
  private faceTick(dt: number): void {
    const id = this.chapterId(), n = this.place.step, t = this.t;
    let gx = 0.25 * Math.sin(t * 0.5), gy = 0, lids = 0.05, worry = 0, smile = 0.5;
    if (id === 'noach') {
      if (n >= 3 && n <= 4) smile = 0.9;
      if (n === 5) { worry = 0.9; smile = 0; gy = 0.5; lids = 0.25; }
      if (n >= 6 && n <= 8) { gx = 0.5; gy = -1; smile = 0.15; worry = 0.15; }
      if (n === 9) { smile = 0.6; gx = 0; }
    } else if (id === 'ark') { if (n < 3) { gx = 0.9; gy = -0.3; } else { gx = 0; smile = 0.95; } }
    else if (id === 'dieren') { gx = 0.9; gy = 0.1; smile = 0.8; }
    else if (id === 'regen') { if (this.flags.has('calm')) { gx = 0; smile = 0.7; } else { gx = 0.8; gy = 0.4; worry = 0.35; smile = 0.1; } }
    else if (id === 'duif') {
      const away = this.dove.p > 0.25;
      gx = away ? 0.6 : 0.9; gy = away ? -0.8 : -0.1; smile = this.dove.leaf ? 1 : 0.35; worry = !this.dove.leaf && this.flags.has('fly1') && !this.flags.has('fly2') ? 0.4 : 0;
      if (n >= 12) gx = 0;
    } else if (id === 'regenboog') { smile = 0.9; if (this.skyT > 0) gy = -0.8; if (this.thanks) gy = -0.9; }
    const goal = { gx, gy, lids, worry, smile }, k = Math.min(1, dt * 4);
    for (const q of Object.keys(goal) as Array<keyof typeof goal>) this.face[q] += (goal[q] - this.face[q]) * k;

    const s = this.shot();
    if (!this.cam) { this.cam = s; return; }
    const kc = Math.min(1, dt * 1.7);
    for (const q of Object.keys(s) as Array<keyof Shot>) this.cam[q] += (s[q] - this.cam[q]) * kc;
    this.cam = this.within(this.cam);
  }

  // ---------------------------------------------------------------- the child's hands

  protected down(at: Pt): boolean {
    const id = this.chapterId(), p = this.toScene(at);
    this.idleT = 0;
    if (id === 'noach') {
      const N = this.noah();
      if (Math.abs(p.x - N.x) < 34 * N.s && p.y > N.y - 112 * N.s && p.y < N.y + 8 * N.s && !this.flags.has('hello')) {
        this.flags.add('hello'); this.waveT = 2.6; noachSfx.hello();
        const hd = this.toScreen(headOf(N.x, N.y, N.s));
        this.ps.spawn('heart', hd.x, hd.y - 26 * N.s, 4, { colour: '#ffb08a', speed: 45, size: 12 * this.u(), max: 1.6, grav: -25, spread: 1.3 });
      }
    } else if (id === 'ark') this.build(p);
    else if (id === 'dieren') this.choose(p);
    else if (id === 'regen' && this.inside) {
      const i = this.scaredAt(p);
      if (i >= 0) { this.rub = { i, far: 0, x: p.x, y: p.y }; this.stroke(i); }
    } else if (id === 'duif') this.swipe = at;
    else if (id === 'regenboog' && this.skyT > 0) { this.drawing = true; this.paint(p); }
    return true;
  }

  protected drag(at: Pt): boolean {
    const p = this.toScene(at);
    if (this.rub) {
      const r = this.rub, i = this.scaredAt(p);
      r.far += i === r.i ? Math.hypot(p.x - r.x, p.y - r.y) : 0; r.x = p.x; r.y = p.y;
      if (i >= 0 && i !== r.i) { r.i = i; r.far = 0; }
      if (r.far > 0.12 * this.S()) { r.far = 0; this.stroke(r.i); }
    }
    // a little way up is enough: a small child's swipe is short and rarely straight
    if (this.swipe && this.swipe.y - at.y > 26 * this.u()) { this.swipe = null; this.letFly(); }
    if (this.drawing) this.paint(p);
    return true;
  }

  protected release(): void {
    // a tap lets her go as well: a swipe is hard for the youngest
    if (this.swipe) { const pv = this.perch(), s = this.swipe; this.swipe = null; if (Math.hypot(s.x - pv.x, s.y - pv.y) < 60 * pv.s) this.letFly(); }
    this.rub = null; this.drawing = false;
  }

  private build(p: Pt): void {
    const a = this.ark();
    if (this.planks >= PLANKS || this.planksK < this.planks - 0.45 || Math.abs(p.x - a.x) > 112 * a.k || p.y > a.y + 24 * a.k || p.y < a.y - 134 * a.k) return;
    this.planks++; this.hammerT = 0.9; noachSfx.knock(this.planks);
    this.ps.spawn('dust', p.x, p.y, 7, { colour: '#e9c795', speed: 80, size: 6 * this.u(), max: 0.7 });
    if (this.planks === PLANKS) {
      this.flags.add('built'); noachSfx.good();
      this.ps.spawn('spark', a.x, a.y - 110 * a.k, 16, { colour: '#ffe9a0', speed: 130, size: 6 * this.u(), max: 1.2, grav: 60 });
    }
  }

  private choose(p: Pt): void {
    if (this.joining || this.asked() !== this.round || this.flags.has(`pair${this.round + 1}`)) return;
    const i = this.pairs().row.findIndex((q, k) => { const z = SIZE[ROWS[this.round][k]]; return Math.abs(p.x - q.x) < Math.max(38, z.w * 0.56) * q.s && p.y < q.y + 12 * q.s && p.y > q.y - Math.max(60, z.h + 8) * q.s; });
    if (i < 0) return;
    if (ROWS[this.round][i] === KINDS[this.round]) { this.joining = { i, p: 0 }; noachSfx.step(); }
    else { this.no = { i, t: 0.8 }; noachSfx.other(); }
  }

  private scaredAt(p: Pt): number {
    const list = this.scared();
    // the two in front lie over the one behind, so they are asked first
    for (const i of [0, 2, 1]) { const q = list[i], z = SIZE[q.kind]; if (Math.abs(p.x - q.x) < z.w * 0.55 * q.s && p.y < q.y + 6 * q.s && p.y > q.y - (z.h + 4) * q.s) return i; }
    return -1;
  }
  private stroke(i: number): void {
    // held to three a second, so rubbing hard is no quicker than stroking gently
    if (this.t - this.rubbed < 0.32 || this.strokes[i] >= STROKES) return;
    this.rubbed = this.t; this.strokes[i]++; this.idleT = 0; noachSfx.stroke();
    const q = this.scared()[i];
    if (this.strokes[i] === STROKES) {
      noachSfx.calm();
      this.ps.spawn('heart', q.x + 12 * q.s, q.y - SIZE[q.kind].h * q.s, 5, { colour: '#ffb0a8', speed: 45, size: 13 * this.u(), max: 1.8, grav: -25, spread: 1.3 });
    }
    if (this.strokes.every(k => k >= STROKES)) this.flags.add('calm');
  }

  private letFly(): void {
    const w = this.waiting();
    if (!w?.startsWith('fly') || this.dove.dir || this.dove.p > 0) return;
    this.dove.dir = 1; this.flags.add(w); this.weekT = -1; noachSfx.wings();
  }

  private paint(p: Pt): void {
    if (this.waiting() !== 'rainbow' && !this.flags.has('rainbow')) return;
    const a = this.arc();
    // anywhere near the arc counts, inside it or outside: what matters is which way round the finger is
    const k = (Math.atan2((p.y - a.cy) / a.ry, (p.x - a.cx) / a.rx) + Math.PI) / Math.PI;
    if (k < -0.06 || k > 1.06 || Math.hypot((p.x - a.cx) / a.rx, (p.y - a.cy) / a.ry) < 0.4) return;
    const i = clamp(Math.floor(k * PIECES), 0, PIECES - 1);
    let fresh = false;
    for (let q = i - 2; q <= i + 2; q++) if (q >= 0 && q < PIECES && !this.bow[q]) { this.bow[q] = 1; fresh = true; }
    if (fresh) { this.idleT = 0; noachSfx.bow(i / PIECES); this.ps.spawn('spark', p.x, p.y, 3, { colour: '#fff6c8', speed: 60, size: 5 * this.u(), max: 0.8, grav: 20 }); }
    if (!this.flags.has('rainbow') && this.bow.filter(Boolean).length >= PIECES - 3) {
      this.bow.fill(1); this.flags.add('rainbow'); noachSfx.rainbow();
      for (const q of [0.15, 0.35, 0.5, 0.65, 0.85]) { const e = this.arcAt(q); this.ps.spawn('spark', e.x, e.y, 6, { colour: '#fff3b8', speed: 90, size: 6 * this.u(), max: 1.4, grav: 30 }); }
    }
  }

  // ---------------------------------------------------------------- drawing

  private noahLook(pose: Pose): Gaze & { pose: Pose; t: number } {
    const talk = isSpeaking() && HIS_WORDS.test(this.line) ? 0.5 + 0.5 * Math.sin(this.t * 12) : 0;
    return { ...this.face, talk, t: this.t, pose };
  }

  /** Off the rainbow: above it upright, and under its arch on a screen on its side. */
  protected againAt(): Pt { return this.wide() ? { x: this.arc().cx, y: this.h * 0.31 } : { x: this.w / 2, y: this.h * 0.095 }; }
  protected edges(): number { return this.inside ? 0.3 : 0.16; }

  protected drawScene(): boolean {
    const ctx = this.ctx, c = this.cam ?? this.shot(), id = this.chapterId();
    ctx.save();
    ctx.translate(c.px, c.py); ctx.scale(c.z, c.z); ctx.translate(-c.cx, -c.cy);
    if (id === 'noach') this.drawHome(); else if (id === 'ark') this.drawYard(); else if (id === 'dieren') this.drawPairs();
    else if (id === 'regen') { if (this.inside) this.drawHold(); else this.drawFlood(); } else if (id === 'duif') this.drawWindow(); else this.drawMountain();
    ctx.restore();
    if (this.dark > 0) { ctx.fillStyle = `rgba(20, 16, 30, ${ease(this.dark)})`; ctx.fillRect(0, 0, this.w, this.h); }
    return true;
  }

  /** Light from above: the only thing there is to see when God speaks. */
  private drawLight(k: number, x: number): void {
    if (k < 0.02) return;
    const ctx = this.ctx, h = this.h, S = this.S(), pulse = GODS_WORDS.test(this.line) ? 0.85 + 0.15 * Math.sin(this.t * 2.2) : 0.7;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, -0.1 * S, 0, x, -0.1 * S, 1.15 * S);
    g.addColorStop(0, `rgba(255, 238, 190, ${0.75 * k * pulse})`); g.addColorStop(1, 'rgba(255, 220, 150, 0)');
    ctx.fillStyle = g; ctx.fillRect(-2, -2, this.w + 4, h);
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.2 + 0.03 * Math.sin(this.t * 0.5 + i), L = 1.5 * S, b = 0.06;
      const rg = ctx.createLinearGradient(x, 0, x + Math.sin(a) * L, Math.cos(a) * L);
      rg.addColorStop(0, `rgba(255, 240, 200, ${0.3 * k * pulse})`); rg.addColorStop(1, 'rgba(255, 240, 200, 0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(x, -0.1 * S); ctx.lineTo(x + Math.sin(a - b) * L, Math.cos(a - b) * L); ctx.lineTo(x + Math.sin(a + b) * L, Math.cos(a + b) * L); ctx.fill();
    }
    ctx.restore();
  }

  private drawHome(): void {
    const ctx = this.ctx, w = this.w, h = this.h, S = this.S(), N = this.noah(), hz = h * (this.wide() ? 0.5 : 0.55), a = AIRS.evening;
    drawSky(ctx, w, hz + 0.1 * S, a, this.t, { sun: this.lightK > 0.5 ? undefined : { x: w * 0.8, y: hz - 0.16 * S }, clouds: 5 });
    drawLand(ctx, w, h, hz, a, S);
    drawHouse(ctx, N.x - (this.wide() ? 0.62 : 0.3) * S, N.y - 0.1 * S, 0.0046 * S);
    drawOlive(ctx, N.x + (this.wide() ? 0.62 : 0.4) * S, N.y - 0.09 * S, 0.0052 * S, a, this.t);
    this.drawLight(this.lightK, w * 0.62);
    const n = this.place.step, calm = this.lightK > 0.4;
    drawAnimal(ctx, 'sheep', N.x + 0.3 * S, N.y + 0.03 * S, 0.0036 * S, { dir: -1, t: this.t, seed: 2, gx: calm ? 0 : -0.8, gy: calm ? -0.9 : -0.6, smile: 0.4 });
    drawAnimal(ctx, 'sheep', N.x - 0.34 * S, N.y + 0.05 * S, 0.0027 * S, { t: this.t, seed: 5, gx: 0.8, gy: -0.5, smile: 0.5 });
    drawFolk(ctx, N.x, N.y, N.s, NOAH, this.noahLook(this.waveT > 0 ? 'wave' : n >= 6 ? 'listen' : 'rest'));
    drawFront(ctx, w, this.front(), S, a.ground, this.t, true);
    if (this.waiting() === 'hello') { const k = 0.5 + 0.5 * Math.sin(this.t * 4); handCursor(ctx, N.x + 16 * N.s, N.y - 56 * N.s, 0.05 * S, k); }
  }

  private drawYard(): void {
    const ctx = this.ctx, w = this.w, h = this.h, S = this.S(), N = this.noah(), A = this.ark(), hz = h * (this.wide() ? 0.5 : 0.52), a = AIRS.day;
    drawSky(ctx, w, hz + 0.1 * S, a, this.t, { sun: { x: w * 0.16, y: h * 0.17 }, clouds: 5 });
    drawLand(ctx, w, h, hz, a, S);
    drawOlive(ctx, w * 0.95, hz + 0.18 * S, 0.0036 * S, a, this.t);
    const asking = this.waiting() === 'built';
    drawArk(ctx, A.x, A.y, A.k, { planks: this.planksK, door: 0, hint: asking && this.planks < PLANKS ? 0.45 + 0.4 * Math.sin(this.t * 4) : 0 });
    // a heap of planks that gets smaller as they go on
    const px = w * (this.wide() ? 0.8 : 0.72), py = N.y;
    for (let i = 0; i < PLANKS - this.planks; i++) { ctx.fillStyle = i % 2 ? '#c98f58' : '#b57a45'; ctx.save(); ctx.translate(px + (i % 2) * 0.02 * S, py - i * 0.022 * S); ctx.rotate(0.03 * ((i % 3) - 1)); ctx.beginPath(); ctx.roundRect(-0.15 * S, -0.02 * S, 0.3 * S, 0.02 * S, 0.004 * S); ctx.fill(); ctx.restore(); }
    drawAnimal(ctx, 'sheep', w * (this.wide() ? 0.31 : 0.42), N.y + 0.05 * S, 0.0026 * S, { dir: 1, t: this.t, gx: 0.7, gy: -0.8, smile: 0.5 });
    drawFolk(ctx, N.x, N.y, N.s, NOAH, this.noahLook(this.hammerT > 0 ? 'work' : 'rest'));
    drawFront(ctx, w, this.front(), S, a.near, this.t, true);
    if (asking && (this.planks === 0 || this.idleT > 4)) handCursor(ctx, A.x + 20 * A.k, A.y - 20 * A.k, 0.055 * S, 0.5 + 0.5 * Math.sin(this.t * 4));
  }

  private drawPairs(): void {
    const ctx = this.ctx, w = this.w, h = this.h, S = this.S(), A = this.ark(), P = this.pairs(), hz = h * (this.wide() ? 0.44 : 0.33), a = AIRS.gather;
    drawSky(ctx, w, hz + 0.1 * S, a, this.t, { clouds: 7, low: 0.1 });
    drawLand(ctx, w, h, hz, a, S);
    drawArk(ctx, A.x, A.y, A.k, { planks: 6, door: this.doorK, lamp: 0.8, ground: true });
    const kind = KINDS[this.round], on = ease(this.rowK), t = this.t;
    const items: Array<{ y: number; draw: () => void }> = [];
    if (this.rowK > 0) {
      const off = (1 - on) * -(P.ask.x + 90 * P.ask.s), strolling = this.rowK < 1 ? t * 1.6 : 0;
      const j = this.joining, made = this.flags.has(`pair${this.round + 1}`);
      if (!made) {
        items.push({ y: P.ask.y, draw: () => drawAnimal(ctx, kind, P.ask.x + off, P.ask.y, P.ask.s, { t, walk: strolling, gx: j ? 0.9 : 0.7, gy: 0.5, smile: j ? 1 : 0.2, worry: j ? 0 : 0.25 }) });
        // the empty place beside it, in the shape of who is missing
        if (!j) items.push({ y: P.gap.y - 1, draw: () => this.ghost(kind, P.gap, on) });
      }
      ROWS[this.round].forEach((k, i) => {
        const q = P.row[i], mine = j?.i === i;
        if (made && k === kind) return;
        const e = mine ? ease(clamp(j!.p, 0, 1)) : 0, shake = this.no.i === i && this.no.t > 0 ? Math.sin(this.no.t * 24) * 3 * q.s * this.no.t : 0;
        const x = lerp(q.x, P.gap.x, e) + (1 - on) * (w - q.x + 90 * q.s) + shake, y = lerp(q.y, P.gap.y, e);
        items.push({ y, draw: () => drawAnimal(ctx, k, x, y, q.s, { dir: mine ? 1 : -1, t, seed: i + 1, walk: mine ? j!.p * 2.4 : strolling, gx: -0.4, gy: -0.5, smile: mine ? 1 : 0.45 }) });
      });
    }
    const N = this.noah();
    if (!this.noahIn) items.push({ y: N.y, draw: () => drawFolk(ctx, N.x, N.y, N.s, NOAH, this.noahLook(this.joining ? 'wave' : 'rest')) });
    for (const k of this.walkers) {
      if (k.wait > 0 && k.folk !== undefined && k.folk >= 0) continue;
      const q = this.way(k), step = k.wait > 0 ? 0 : k.p * (k.kind === 'tortoise' ? 14 : 7);
      items.push({
        y: q.y - (k.p > 0.6 ? 2 : 0), draw: () => {
          ctx.save(); ctx.globalAlpha = q.fade;
          if (k.kind) drawAnimal(ctx, k.kind, q.x, q.y, q.s, { t, seed: k.seed, walk: step, smile: 0.9, gx: 0.6 });
          else drawFolk(ctx, q.x, q.y, q.s, k.folk! < 0 ? NOAH : FAMILY[k.folk!], { t, seed: k.seed, walk: step, smile: 0.7, gx: 0.7 });
          ctx.restore();
        },
      });
    }
    items.sort((p, q) => p.y - q.y).forEach(i => i.draw());
    drawFront(ctx, w, this.front(), S, a.near, t, true);
    if (this.waiting()?.startsWith('pair') && !this.joining && (this.round === 0 || this.idleT > 5)) {
      const q = P.row[ROWS[this.round].indexOf(kind)];
      // the hand shows the very first one, and after that only somebody who has been waiting
      if (this.idleT > 2.5) handCursor(ctx, q.x + 14 * q.s, q.y - 26 * q.s, 0.055 * S, 0.5 + 0.5 * Math.sin(t * 4));
    }
  }

  private shade: HTMLCanvasElement | null = null;
  /** The shape of an animal and nothing else, in pale light: somebody belongs here. */
  private ghost(kind: Kind, at: Placed, k: number): void {
    const z = SIZE[kind], pad = 1.3, W = Math.ceil(z.w * pad * at.s * this.dpr), H = Math.ceil(z.h * pad * at.s * this.dpr);
    const c = (this.shade ??= document.createElement('canvas'));
    if (c.width !== W || c.height !== H || c.dataset.kind !== kind) {
      c.width = W; c.height = H; c.dataset.kind = kind;
      const g = c.getContext('2d')!;
      drawAnimal(g, kind, W / 2, H * 0.92, at.s * this.dpr);
      g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff8dc'; g.fillRect(0, 0, W, H);
    }
    const ctx = this.ctx, w = W / this.dpr, h = H / this.dpr;
    ctx.save(); ctx.globalAlpha = k * (0.42 + 0.16 * Math.sin(this.t * 3));
    ctx.drawImage(c, at.x - w / 2, at.y - h * 0.92, w, h);
    ctx.restore();
  }

  private drawFlood(): void {
    const ctx = this.ctx, w = this.w, h = this.h, S = this.S(), A = this.ark(), r = this.riseK, t = this.t, a = mixAir(AIRS.gather, AIRS.rain, 0.5 + 0.5 * r);
    const hz = h * (this.wide() ? 0.5 : 0.46);
    drawSky(ctx, w, hz + 0.12 * S, a, t, { clouds: 9, low: 0.06 });
    ctx.save(); ctx.translate(0, r * 0.32 * S); drawLand(ctx, w, h + S, hz, a, S); ctx.restore();
    // the water comes up from the bottom of the picture until the ark is lifted off the ground
    const top = lerp(h * 0.97, hz + 0.09 * S, ease(clamp(r * 1.05, 0, 1)));
    const back = Math.min(top, A.y);
    drawSea(ctx, w, h, back, S, a, t, 0.5, 6, 0);
    ctx.save(); ctx.translate(A.x, A.y); ctx.rotate(Math.sin(t * 0.9) * 0.035 * r); ctx.translate(0, Math.sin(t * 1.3) * 0.012 * S * r);
    drawArk(ctx, 0, 0, A.k, { planks: 6, door: 0, lamp: 1, ground: r < 0.4 });
    ctx.restore();
    if (r > 0.03) drawSea(ctx, w, h, Math.max(top, A.y - 19 * A.k * r), S, a, t + 3, 0.6, 5, 0);
    drawRain(ctx, w, h, S, t, 1);
  }

  private drawHold(): void {
    const ctx = this.ctx, w = this.w, h = this.h, S = this.S(), t = this.t, N = this.noah(), floor = h * (this.wide() ? 0.6 : 0.56);
    const lamp = drawInside(ctx, w, h, floor, S, t);
    ctx.save();
    // everything leans a little with the sea
    ctx.translate(w / 2, h); ctx.rotate(Math.sin(t * 0.9) * 0.008); ctx.translate(-w / 2, -h);
    drawFolk(ctx, N.x, N.y, N.s, NOAH, this.noahLook('listen'));
    const list = this.scared();
    for (const i of [1, 0, 2]) {
      const q = list[i], k = this.calmK[i], tremble = (1 - k) * Math.sin(t * 26 + i) * 0.5 * q.s;
      drawAnimal(ctx, q.kind, q.x + tremble, q.y, q.s, { dir: i === 2 ? -1 : 1, t, seed: i * 2, worry: 1 - k, lids: 0.95 * k * k, shut: k > 0.94, smile: k, gy: -0.7 * (1 - k), gx: 0.5 * Math.sin(t * 0.8 + i) * (1 - k) });
    }
    ctx.restore();
    // lamplight, added to what is there
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, 1.25 * S); g.addColorStop(0, 'rgba(255, 200, 110, 0.34)'); g.addColorStop(0.16, 'rgba(255, 170, 80, 0.13)'); g.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.fillStyle = g; ctx.fillRect(-2, -2, w + 4, h + 4); ctx.restore();
    if (this.waiting() === 'calm') {
      const i = this.strokes.findIndex(k => k < STROKES), q = list[Math.max(0, i)];
      if (this.strokes[Math.max(0, i)] === 0 || this.idleT > 3) handCursor(ctx, q.x + (4 + 12 * Math.sin(t * 2.6)) * q.s, q.y - SIZE[q.kind].h * 0.6 * q.s, 0.06 * S, 0.7);
    }
  }

  private drawWindow(): void {
    const ctx = this.ctx, w = this.w, h = this.h, S = this.S(), t = this.t, N = this.noah(), pv = this.perch(), low = this.flags.has('fly2') && this.dove.leaf ? 1 : 0;
    const a = mixAir(AIRS.rain, AIRS.clear, low ? 1 : 0.82), hz = h * (this.wide() ? 0.46 : 0.44);
    drawSky(ctx, w, hz + 0.02 * S, a, t, { sun: { x: w * 0.24, y: hz - 0.3 * S }, clouds: 5 });
    drawSea(ctx, w, h, hz, S, a, t, 0.1);
    // the seven days, one little sun after another
    if (this.weekT >= 0 && this.weekT < 9) {
      const r = 0.03 * S, gap = 0.092 * S;
      for (let i = 0; i < 7; i++) {
        const k = clamp(this.weekT * 1.5 - i * 0.8, 0, 1), x = w / 2 + (i - 3) * gap, y = h * (this.wide() ? 0.2 : 0.15);
        ctx.globalAlpha = 0.35 + 0.65 * k; ctx.fillStyle = k > 0 ? '#ffd65a' : '#ffffff'; ctx.strokeStyle = '#fff6d0'; ctx.lineWidth = r * 0.24;
        if (k > 0) for (let j = 0; j < 8; j++) { const q = j / 8 * TAU; ctx.beginPath(); ctx.moveTo(x + Math.cos(q) * r * 1.15, y + Math.sin(q) * r * 1.15); ctx.lineTo(x + Math.cos(q) * r * 1.5, y + Math.sin(q) * r * 1.5); ctx.stroke(); }
        ctx.beginPath(); ctx.arc(x, y, r * (0.5 + 0.45 * k), 0, TAU); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    drawFolk(ctx, N.x, N.y, N.s, NOAH, this.noahLook('hold'));
    // the roof of the ark he stands in
    const y = N.y - 40 * N.s, g = ctx.createLinearGradient(0, y, 0, h); g.addColorStop(0, '#b9603f'); g.addColorStop(1, '#6f3226');
    ctx.fillStyle = '#7a4c2b'; ctx.beginPath(); ctx.roundRect(N.x - 44 * N.s, y - 4 * N.s, 88 * N.s, 10 * N.s, 4 * N.s); ctx.fill();
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-4, y + 16 * N.s); ctx.quadraticCurveTo(w * 0.5, y - 6 * N.s, w + 4, y + 16 * N.s); ctx.lineTo(w + 4, h + 4); ctx.lineTo(-4, h + 4); ctx.fill();
    ctx.strokeStyle = 'rgba(50, 18, 14, 0.35)'; ctx.lineWidth = 1.4 * N.s;
    for (let i = 0; i < 7; i++) { const yy = y + (16 + i * 12) * N.s; ctx.beginPath(); ctx.moveTo(-4, yy + 14 * N.s); ctx.quadraticCurveTo(w * 0.5, yy - 8 * N.s, w + 4, yy + 14 * N.s); ctx.stroke(); }
    // the dove: out over the water and small, or on his hand
    const d = this.dove, k = ease(d.p), far = { x: w * 0.12, y: hz - 0.34 * S };
    if (d.p < 0.995) {
      const mx = w * 0.98, my = hz - 0.42 * S, q = 1 - k;
      const x = q * q * pv.x + 2 * q * k * mx + k * k * far.x, yy = q * q * pv.y + 2 * q * k * my + k * k * far.y;
      const ahead = (1 - k) * (mx - pv.x) + k * (far.x - mx) > 0 ? 1 : -1;
      drawDove(ctx, x, yy, pv.s * lerp(1, 0.12, k), { dir: (d.dir < 0 ? -ahead : ahead) as 1 | -1, fly: d.p, wing: d.wing, leaf: d.leaf, t });
    }
    if (this.waiting()?.startsWith('fly') && !d.dir && d.p === 0) { const q = (t * 0.7) % 1; ctx.globalAlpha = Math.sin(q * Math.PI); handCursor(ctx, pv.x + 8 * pv.s, pv.y - ease(q) * 0.24 * S, 0.06 * S, 0); ctx.globalAlpha = 1; }
  }

  private drawMountain(): void {
    const ctx = this.ctx, w = this.w, h = this.h, S = this.S(), t = this.t, A = this.ark(), N = this.noah(), hz = h * (this.wide() ? 0.5 : 0.45), a = AIRS.after, wide = this.wide();
    drawSky(ctx, w, hz + 0.1 * S, a, t, { sun: { x: w * 0.86, y: h * 0.13 }, clouds: 4 });
    const B = this.arc();
    if (this.skyK > 0.02) {
      drawBow(ctx, B.cx, B.cy, B.rx, B.ry, B.band, k => this.bowK[Math.min(PIECES - 1, Math.floor(k * PIECES))], this.flags.has('rainbow') ? 0.5 + 0.5 * Math.sin(t * 1.6) : 0);
      if (!this.flags.has('rainbow')) {
        for (let i = 0; i <= 16; i++) { const k = i / 16; if (this.bow[Math.min(PIECES - 1, Math.floor(k * PIECES))]) continue; const e = this.arcAt(k); ctx.fillStyle = `rgba(255, 255, 255, ${this.skyK * (0.6 + 0.35 * Math.sin(t * 4 - i * 0.6))})`; ctx.beginPath(); ctx.arc(e.x, e.y, 0.014 * S, 0, TAU); ctx.fill(); }
      }
    }
    drawSea(ctx, w, h, hz + 0.02 * S, S, a, t, 0, 3);
    ctx.fillStyle = '#8fb58a'; ctx.beginPath(); ctx.moveTo(-4, h); ctx.lineTo(-4, hz + 0.05 * S); ctx.quadraticCurveTo(w * 0.3, hz - 0.03 * S, w * 0.62, hz + 0.12 * S); ctx.quadraticCurveTo(w * 0.85, hz + 0.2 * S, w + 4, hz + 0.21 * S); ctx.lineTo(w + 4, h); ctx.fill();
    const g = ctx.createLinearGradient(0, hz, 0, h); g.addColorStop(0, '#9ccb6c'); g.addColorStop(1, '#5f9440');
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-4, h + 4); ctx.lineTo(-4, hz + 0.12 * S); ctx.quadraticCurveTo(w * 0.4, hz + 0.05 * S, w + 4, hz + 0.27 * S); ctx.lineTo(w + 4, h + 4); ctx.fill();
    drawOlive(ctx, w * (wide ? 0.95 : 0.93), hz + 0.29 * S, 0.0034 * S, a, t);
    drawArk(ctx, A.x, A.y, A.k, { planks: 6, door: this.doorK });
    // out they come, two by two, and find a place
    const slots: Array<[Kind | 'tortoise', number, number, number]> = wide
      ? [['giraffe', 0.62, 0.68, 0.6], ['giraffe', 0.69, 0.66, 0.6], ['elephant', 0.8, 0.74, 0.75], ['elephant', 0.92, 0.78, 0.75], ['lion', 0.22, 0.8, 0.7], ['lion', 0.12, 0.76, 0.7], ['sheep', 0.6, 0.82, 0.62], ['sheep', 0.7, 0.83, 0.62], ['tortoise', 0.32, 0.83, 0.6]]
      : [['giraffe', 0.66, 0.62, 0.62], ['giraffe', 0.78, 0.615, 0.62], ['elephant', 0.86, 0.71, 0.74], ['elephant', 0.68, 0.7, 0.74], ['lion', 0.12, 0.7, 0.74], ['lion', 0.36, 0.715, 0.74], ['sheep', 0.13, 0.855, 0.76], ['sheep', 0.72, 0.865, 0.76], ['tortoise', 0.9, 0.86, 0.66]];
    const items: Array<{ y: number; draw: () => void }> = [];
    const door = { x: A.x + ARK.rampX * A.k, y: A.y + ARK.rampY * A.k }, up = this.skyT > 0 ? -0.9 : -0.1;
    const walk = (i: number, x: number, y: number, scale: number): { x: number; y: number; s: number; k: number } | null => {
      const k = clamp((this.outT - 0.5 - i * 0.42) / 2.4, 0, 1);
      if (this.outT <= 0 || k <= 0) return null;
      return { x: lerp(door.x, w * x, ease(k)), y: lerp(door.y, h * y, ease(k)), s: scale * 0.0034 * S * lerp(0.6, 1, k), k };
    };
    slots.forEach(([kind, x, y, sc], i) => { const q = walk(i + 1, x, y, sc); if (q) items.push({ y: q.y, draw: () => drawAnimal(ctx, kind, q.x, q.y, q.s, { t, seed: i, dir: x > 0.5 ? (i % 2 ? 1 : -1) : (i % 2 ? -1 : 1), walk: q.k < 1 ? q.k * 5 : 0, smile: 0.9, gy: up }) }); });
    FAMILY.slice(0, wide ? 3 : 3).forEach((f, i) => { const q = walk(i * 0.8 + 0.4, (N.x / w) + [0.2, -0.2, 0.36][i] * (wide ? 0.5 : 1), (N.y / h) - [0.012, 0.018, 0.034][i], 1); if (q) items.push({ y: q.y, draw: () => drawFolk(ctx, q.x, q.y, N.s * lerp(0.6, 0.94, q.k), f, { t, seed: i * 2, walk: q.k < 1 ? q.k * 5 : 0, smile: 0.9, gy: up, pose: this.flags.has('rainbow') && i === 0 ? 'wave' : 'rest' }) }); });
    const n = walk(0, N.x / w, N.y / h, 1);
    if (n) items.push({ y: n.y, draw: () => drawFolk(ctx, n.x, n.y, N.s * lerp(0.6, 1, n.k), NOAH, { ...this.noahLook(this.thanks || this.flags.has('rainbow') ? 'thank' : 'rest'), walk: n.k < 1 ? n.k * 5 : 0 }) });
    items.sort((p, q) => p.y - q.y).forEach(i => i.draw());
    this.drawLight(0.5 * this.skyK * (this.flags.has('rainbow') ? 1 : 0.6), w * 0.5);
    drawFront(ctx, w, this.front(), S, '#6fa548', t, true);
    if (this.waiting() === 'rainbow' && (this.bow.filter(Boolean).length === 0 || this.idleT > 3)) { const q = (t * 0.28) % 1, e = this.arcAt(ease(q)); ctx.globalAlpha = Math.min(1, Math.sin(q * Math.PI) * 2); handCursor(ctx, e.x, e.y, 0.06 * S, 0.3); ctx.globalAlpha = 1; }
  }

  protected drawUi(): void {
    if (this.titleT <= 0) return;
    const ctx = this.ctx, u = this.u(), c = this.chapters[this.place.chapter], name = NL() ? c.titleNl : c.title;
    ctx.save(); ctx.globalAlpha = Math.min(1, this.titleT); ctx.textAlign = 'center';
    outlinedText(ctx, name, this.titleX(name), 40 * u, this.titleFont(20, name), '#ffffff', 'rgba(60, 40, 40, 0.85)', 6);
    ctx.restore();
  }
}
