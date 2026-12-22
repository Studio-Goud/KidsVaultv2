/**
 * Torenbouwer: wooden blocks stacked with a small, honest physics. A block that sticks out too far
 * tips over the edge and falls, slowly enough to see why.
 *
 * It practises seeing what holds a stack up (balance, a centre of weight over what is under it),
 * and, higher up, building to a goal: up to a flag, with every shape including a roof that only
 * goes on top, a bridge that has to rest on both pillars, a stack reaching out over a table's
 * edge, and a gate a duck can walk through. Rules and the levels: `./model.ts`.
 *
 * It is a quiet game (rule 6 in CLAUDE.md): nothing is said. The first drag from the tray is shown
 * once by the coach's hand (`save.taught` remembers it); after nine seconds of nothing or three
 * falls the hand comes back for one beat and shows the next block of the level's own solution.
 * When something falls it stops for a moment first and shows why: a dot at the middle of the
 * weight, a line straight down, and the green stretch that held it, with the line beside it. Then
 * it tips, softly, and the block goes back to the tray. Nothing is lost.
 *
 * For three and under (`src/platform/who.ts`) there are only big blocks, dragged (or tapped) onto
 * one tower; a soft magnet puts each in the middle, so nothing falls by accident. After five Suri's
 * hands clap and a tap pushes the tower over, which is the fun. Three towers and a card with
 * "again". No stars and no list of levels.
 */

import { clamp, TAU } from '../../util/math';
import { safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';
import { simpleNow } from '../../platform/who';
import { Coach, type Beat } from '../../platform/coach';
import {
  bleedEdges, chunkyButton, drawStar as drawStarGem, easeOutBack, fitText, glassPanel, heading, Particles,
} from '../../render/look';
import {
  analyse, drop, GUIDE_CORNER, goalMet, groupAbove, isFree, landY, layout, LEVELS, LINES, magnetX, sceneBodies,
  SHAPES, SIMPLE_BLOCKS, SIMPLE_LEVEL, snapX, starsFor, trayCells,
  type Body, type Box, type Fall, type Kind, type Layout, type Level, type View, viewFor,
} from './model';
import {
  BIG_TONES, paintBlock, paintClap, paintDuck, paintFixed, paintFlag, paintFlagLine, paintIcon, paintSky, paintWater, paintWhy, TONE,
} from './paint';
import { torenSfx as sfx } from './torensfx';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'play' | 'won';
interface Hit { id: string; x: number; y: number; w: number; h: number }
interface Pt { x: number; y: number }

const TAUGHT_DRAG = 'toren.drag';
const TAUGHT_PUSH = 'toren.push';
const saveKey = (l: Level): string => `toren:${l.id}`;
const line = (k: keyof typeof LINES): string => (NL() ? LINES[k].nl : LINES[k].en);
/** How far a finger may move and still be a tap (CSS px). */
const TAP_WOBBLE = 10;
/** Seconds a fall stands still first, showing the dot and the line. Long enough to look. A look. */
const WHY_SECS = 1.1;
/** Seconds of tipping and falling before the block is back in the tray. A look. */
const TIP_SECS = 1.25;
/** Seconds of the built thing being shown before the card. A look. */
const DONE_SECS = 2.4;
/** Seconds the duck takes to walk through or across. A look. */
const DUCK_SECS = 3.4;
/** Towers pushed over in the simple form before the card. A product decision. */
const SIMPLE_TOWERS = 3;
/** Gravity for a falling block, in cubes per second squared. A look, slower than real: soft. */
const GRAVITY = 26;

interface Dropping { body: Body; y: number; vy: number }
interface Tipping {
  bodies: Body[];
  /** null: nothing was under it, it falls straight down */
  fall: Fall | null;
  comY: number;
  t: number;
  why: number;
  /** the simple form's push: the tower lies down on the grass and stays a moment */
  push: boolean;
  splashed: boolean;
}
const tipping = (bodies: Body[], fall: Fall | null, comY: number, why: number, push: boolean): Tipping =>
  ({ bodies, fall, comY, t: 0, why, push, splashed: false });
type DragSrc = { k: 'tray'; i: number } | { k: 'body'; body: Body };

export class Toren {
  private ctx: Ctx;
  private dpr = 1;
  private w = 0;
  private h = 0;
  private st = 0;
  private sb = 0;
  private sl = 0;
  private sr = 0;
  private t = 0;
  private raf = 0;

  private easy = simpleNow();
  private phase: Phase = 'levels';
  private levelIndex = 0;
  private level: Level = LEVELS[0];

  private bodies: Body[] = [];
  private tray: Kind[] = [];
  private dropping: Dropping | null = null;
  private tipping: Tipping | null = null;
  private done: { t: number } | null = null;
  private falls = 0;
  private earned = 0;
  /** the simple form */
  private pushReady = false;
  private pushReadyAt = 0;
  private towers = 0;
  private placed = 0;

  private drag: { src: DragSrc; kind: Kind; tone: string; x: number; y: number; x0: number; y0: number; moved: boolean } | null = null;
  private coach = new Coach();
  private lesson: string | null = null;
  private hits: Hit[] = [];
  private held0: string | null = null;
  private ps = new Particles();
  private note = '';
  private cardPop = 0;
  private nudgeAt = -1e9;
  private wiggle: { i: number; t: number } | null = null;
  private tones = new Map<number, string>();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', e => this.onUp(e));
    canvas.addEventListener('pointercancel', () => this.cancelDrag());
    (window as unknown as { __toren?: Toren }).__toren = this;
    const loop = (ms: number): void => {
      const now = ms / 1000;
      const dt = Math.min(0.05, now - this.t || 0);
      this.t = now;
      this.update(dt);
      this.draw();
      bleedEdges(this.ctx, this.canvas, this.w, this.dpr, this.st, this.sb, this.h, this.sl, this.sr);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
    if (this.easy) this.start(0);
  }

  destroy(): void { cancelAnimationFrame(this.raf); }

  canBack(): boolean { return this.phase !== 'levels' && !this.easy; }
  back(): void {
    if (this.easy) return;
    this.phase = 'levels';
    this.cardPop = 0;
    this.drag = null; this.done = null; this.dropping = null; this.tipping = null;
    this.coach.finish(); this.lesson = null;
  }

  /** The last line, for the guide in the corner to show again. */
  spoken(): string { return this.phase === 'levels' ? line('levels') : this.note; }
  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    const moving = this.bodies.filter(b => !b.fixed);
    return {
      phase: this.phase, easy: this.easy, level: this.level.id, goal: this.level.goal.k,
      bodies: moving.map(b => ({ id: b.id, kind: b.kind, x: b.x, y: Math.round(b.y * 1000) / 1000 })),
      tray: [...this.tray], falls: this.falls, earned: this.earned, stable: analyse(this.bodies).ok,
      met: goalMet(this.level, this.bodies), dropping: !!this.dropping, tipping: !!this.tipping, done: !!this.done,
      pushReady: this.pushReady, towers: this.towers,
      coach: this.coach.busy, lesson: this.lesson, taught: save.taught.filter(k => k.startsWith('toren')), note: this.note,
      size: { w: this.w, h: this.h },
      buttons: this.hits.map(b => ({ id: b.id, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: Math.round(b.w), h: Math.round(b.h) })),
    };
  }

  /** For the browser check: where a point of the world is on the screen (the canvas's own px, before the safe-area shift). */
  screenFor(x: number, y: number): Pt {
    const v = this.view();
    return { x: v.ox + x * v.s + this.sl, y: v.oy - y * v.s + this.st };
  }

  // ---------- layout ----------

  private u(): number { return uiScale(this.w, this.h); }
  private font(weight: string, size: number): string { return `${weight} ${Math.round(size * this.u())}px Nunito, system-ui, sans-serif`; }

  private resize(): void {
    const safe = safeArea();
    this.st = safe.top; this.sb = safe.bottom; this.sl = safe.left; this.sr = safe.right;
    const fullH = Math.max(1, window.innerHeight), fullW = Math.max(1, window.innerWidth);
    this.w = Math.max(1, fullW - this.sl - this.sr);
    this.h = Math.max(1, fullH - this.st - this.sb);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(fullW * this.dpr);
    this.canvas.height = Math.round(fullH * this.dpr);
  }

  private lay(): Layout { return layout(this.w, this.h, this.u()); }
  private view(): View { return viewFor(this.level, this.lay().scene); }
  private toScreen(v: View, x: number, y: number): Pt { return { x: v.ox + x * v.s, y: v.oy - y * v.s }; }

  /** The tray's cells: in the simple form one, with a big block that never runs out. */
  private cells(L: Layout): Box[] {
    return trayCells(L.tray, this.easy ? 1 : this.tray.length, L.tall, 8 * this.u());
  }

  private toneOf(b: Body): string {
    if (b.kind === 'big') return this.tones.get(b.id) ?? BIG_TONES[0];
    return TONE[b.kind as Kind];
  }
  private nextTone(): string { return BIG_TONES[this.placed % BIG_TONES.length]; }

  // ---------- levels ----------

  private unlocked(i: number): boolean { return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed; }

  private start(i: number): void {
    this.levelIndex = clamp(i, 0, LEVELS.length - 1);
    this.level = this.easy ? SIMPLE_LEVEL : LEVELS[this.levelIndex];
    this.phase = 'play'; this.cardPop = 0;
    this.falls = 0; this.earned = 0; this.towers = 0;
    this.fresh();
  }

  /** A clear scene and a full tray. */
  private fresh(): void {
    this.bodies = sceneBodies(this.level);
    this.tray = [...this.level.tray];
    this.dropping = null; this.tipping = null; this.done = null; this.drag = null;
    this.pushReady = false;
    this.ps.clear();
    this.say(line(this.level.goal.k));
    if (!save.taught.includes(TAUGHT_DRAG)) {
      this.coach.start([this.hintBeat()], false);
      this.lesson = this.coach.busy ? TAUGHT_DRAG : null;
    }
  }

  private taught(): void {
    const key = this.lesson;
    this.lesson = null;
    if (key && !save.taught.includes(key)) { save.taught.push(key); persist(); }
  }

  private finishLevel(): void {
    this.phase = 'won'; this.cardPop = 0; this.done = null;
    this.earned = this.easy ? 3 : starsFor(this.falls);
    if (!this.easy) recordLevelResult(saveKey(this.level), Math.max(0, 3 - this.falls), this.earned, true);
    sfx.complete();
    this.say(line('all'));
  }

  /**
   * The hand's beat for now: in a level, the next block of its written solution, if what stands
   * so far is that solution's beginning; otherwise the first block in the tray onto the top of
   * what stands. In the simple form, a block onto the tower, or, once it is ready, a push.
   */
  private hintBeat(): Beat {
    const box = (b: Box | undefined): { x: number; y: number; w: number; h: number } | null => (b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null);
    if (this.easy && this.pushReady) {
      return { act: 'tap', at: () => this.towerBox(), say: 'Push it over.', sayNl: 'Duw hem om.' };
    }
    const moving = this.bodies.filter(b => !b.fixed);
    const sol = this.level.solution;
    const prefix = moving.length < sol.length && moving.every((b, i) => b.kind === sol[i][0] && Math.abs(b.x - snapX(sol[i][1])) < 1e-6);
    let kind: Kind = this.tray[0] ?? 'cube';
    let x = magnetX(this.bodies);
    if (this.easy) kind = 'big';
    else if (prefix && this.tray.includes(sol[moving.length][0])) { kind = sol[moving.length][0]; x = snapX(sol[moving.length][1]); }
    const ti = this.easy ? 0 : Math.max(0, this.tray.indexOf(kind));
    const to = (): { x: number; y: number; r: number } | null => {
      const v = this.view();
      const y = landY(this.bodies, kind, x) ?? 0;
      const p = this.toScreen(v, x, y + SHAPES[kind].h / 2);
      return { x: p.x, y: p.y, r: Math.max(26 * this.u(), SHAPES[kind].w * v.s * 0.4) };
    };
    return { act: 'drag', at: () => box(this.cells(this.lay())[ti]), to, say: 'A block on top.', sayNl: 'Een blok erop.' };
  }

  /** The simple form's tower, as a box on the screen: what a tap pushes over. */
  private towerBox(): { x: number; y: number; w: number; h: number } | null {
    const moving = this.bodies.filter(b => !b.fixed);
    if (!moving.length) return null;
    const v = this.view();
    const top = Math.max(...moving.map(b => b.y + b.h));
    const p0 = this.toScreen(v, -1.6, top), p1 = this.toScreen(v, 1.6, 0);
    return { x: p0.x, y: p0.y, w: p1.x - p0.x, h: p1.y - p0.y };
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    this.coach.update(dt);
    if (this.lesson && !this.coach.busy) this.taught();
    if (this.phase !== 'play') return;

    const d = this.dropping;
    if (d) {
      d.vy += GRAVITY * dt;
      d.y -= d.vy * dt;
      if (d.y <= d.body.y) this.landed();
    }
    if (this.tipping) this.updateTip(dt);
    if (this.done) {
      this.done.t += dt;
      const g = this.level.goal.k;
      const secs = g === 'bridge' || g === 'gate' ? DUCK_SECS + 0.6 : DONE_SECS;
      if (Math.floor((this.done.t - dt) * 2.2) !== Math.floor(this.done.t * 2.2) && (g === 'bridge' || g === 'gate') && this.done.t < DUCK_SECS) {
        if (Math.floor(this.done.t * 2.2) % 3 === 0) sfx.quack();
      }
      if (this.done.t >= secs) this.finishLevel();
      return;
    }
    if (!this.drag && !this.dropping && !this.tipping && !this.coach.busy) {
      this.coach.trouble('idle', dt);
      this.coach.offer(this.hintBeat());
    }
  }

  private updateTip(dt: number): void {
    const tp = this.tipping!;
    tp.t += dt;
    const fallY = this.tipDrop(tp);
    if (!tp.splashed && this.level.scene === 'river' && fallY > 0.1) {
      // into the water: a splash where it goes in
      const b = tp.bodies[0];
      if (b.y - fallY < 0.2 && Math.abs(b.x) < 1.6) {
        tp.splashed = true;
        sfx.splash();
        const v = this.view(), p = this.toScreen(v, b.x, 0);
        this.ps.spawn('splash', p.x, p.y + v.s * 0.2, 14, { colour: '#bfe6ff', speed: 160 * this.u(), size: 6 * this.u(), max: 0.8 });
      }
    }
    if (tp.push && !tp.splashed && tp.t > 0.55) {
      // the tower lands in the grass: a puff of dust where its top comes down
      tp.splashed = true;
      const v = this.view(), p = this.toScreen(v, tp.fall!.pivot + tp.fall!.dir * 3, 0);
      this.ps.spawn('dust', p.x, p.y, 14, { colour: 'rgba(255,255,255,0.9)', speed: 120 * this.u(), size: 8 * this.u(), max: 0.6 });
    }
    const end = tp.why + (tp.push ? TIP_SECS + 0.9 : TIP_SECS);
    if (tp.t >= end) {
      this.tipping = null;
      if (tp.push) {
        this.towers++;
        if (this.towers >= SIMPLE_TOWERS) { this.finishLevel(); return; }
        this.fresh();
        return;
      }
      // back in the tray, ready to try again
      for (const b of tp.bodies) this.tray.push(b.kind as Kind);
      const v = this.view(), L = this.lay();
      const c = this.cells(L)[Math.max(0, this.cells(L).length - 1)];
      if (c) this.ps.spawn('spark', c.x + c.w / 2, c.y + c.h / 2, 8, { colour: '#ffe28a', speed: 90 * v.s / 40, size: 5 * this.u(), max: 0.6 });
      this.settle();
    }
  }

  /** How far the tipping group has dropped (cubes), and its turn (radians), at its time. */
  private tipDrop(tp: Tipping): number {
    const tau = Math.max(0, tp.t - tp.why);
    if (!tp.fall) return 0.5 * GRAVITY * 0.5 * tau * tau;
    if (tp.push) return 0;
    return Math.max(0, tau - 0.45) ** 2 * 14;
  }
  private tipTurn(tp: Tipping): number {
    if (!tp.fall) return 0;
    const tau = Math.max(0, tp.t - tp.why);
    const a = tp.push ? Math.min(Math.PI / 2, 3.2 * tau * tau) : 3.4 * tau * tau;
    return tp.fall.dir * Math.min(a, Math.PI * 0.9);
  }

  /** After a landing or a block lifted off: does it stand? If not, the lowest that tips goes, with all on it. */
  private settle(): void {
    const a = analyse(this.bodies);
    if (!a.fall) {
      if (!this.done && this.phase === 'play' && goalMet(this.level, this.bodies)) this.built();
      return;
    }
    const f = a.fall;
    const ids = new Set(groupAbove(this.bodies, f.id));
    const group = this.bodies.filter(b => ids.has(b.id));
    this.bodies = this.bodies.filter(b => !ids.has(b.id));
    // the height of the dot: the middle of the weight of the group, up and down
    const m = group.reduce((s, b) => s + b.w * b.h, 0);
    const comY = group.reduce((s, b) => s + (b.y + b.h / 2) * b.w * b.h, 0) / m;
    this.tipping = tipping(group, f, comY, WHY_SECS, false);
    this.falls++;
    sfx.creak();
    this.coach.trouble('wrong');
    const onRoof = f.lo === f.hi;
    this.say(line(onRoof ? 'roof' : 'fell'));
  }

  private built(): void {
    const g = this.level.goal.k;
    const v = this.view(), u = this.u();
    if (g === 'free') {
      // five: the hands clap, and the tower is ready to be pushed
      this.pushReady = true; this.pushReadyAt = this.t;
      sfx.clap();
      const tb = this.towerBox();
      if (tb) this.ps.spawn('spark', tb.x + tb.w / 2, tb.y, 18, { colour: '#ffe28a', speed: 180 * u, size: 7 * u, max: 1 });
      this.say(line('push'));
      if (!save.taught.includes(TAUGHT_PUSH)) {
        this.coach.start([this.hintBeat()], false);
        this.lesson = this.coach.busy ? TAUGHT_PUSH : null;
      }
      return;
    }
    this.done = { t: 0 };
    sfx.bell();
    this.say(line('done'));
    const top = this.bodies.filter(b => !b.fixed).reduce((a, b) => (b.y + b.h > a.y + a.h ? b : a));
    const p = this.toScreen(v, top.x, top.y + top.h);
    this.ps.spawn('spark', p.x, p.y, 18, { colour: '#ffe28a', speed: 170 * u, size: 7 * u, max: 1 });
  }

  private landed(): void {
    const d = this.dropping!;
    this.dropping = null;
    this.bodies.push(d.body);
    this.placed++;
    sfx.clack();
    const v = this.view(), p = this.toScreen(v, d.body.x, d.body.y);
    this.ps.spawn('dust', p.x, p.y, 6, { colour: 'rgba(255,255,255,0.8)', speed: 50 * this.u(), size: 5 * this.u(), max: 0.4 });
    this.settle();
  }

  /** Let a block go at world x, from world height `fromY`. */
  private release(kind: Kind, tone: string, x: number, fromY: number): void {
    const b = drop(this.bodies, kind, x);
    if (!b) {
      // nothing under it: it falls into the river or off the table, and comes back
      const ghost: Body = { id: -1, kind, x, y: fromY, w: SHAPES[kind].w, h: SHAPES[kind].h, fixed: false };
      this.tipping = tipping([ghost], null, 0, 0, false);
      this.falls++;
      this.coach.trouble('wrong');
      if (this.level.scene === 'river') this.say(line('splash'));
      else sfx.tumble();
      return;
    }
    if (kind === 'big') this.tones.set(b.id, tone);
    this.dropping = { body: b, y: Math.max(fromY, b.y), vy: 0 };
  }

  // ---------- input ----------

  private at(e: PointerEvent): Pt {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left - this.sl, y: e.clientY - r.top - this.st };
  }

  private hitAt(p: Pt): string | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const b = this.hits[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return b.id;
    }
    return null;
  }

  private busyNow(): boolean { return !!(this.dropping || this.tipping || this.done); }

  private onDown(e: PointerEvent): void {
    unlockAudio();
    const p = this.at(e);
    if (this.coach.busy && this.coach.did()) this.taught();
    this.coach.played();
    const id = this.hitAt(p);
    if (!id) return;
    this.held0 = id;
    if (this.phase === 'levels') {
      if (id.startsWith('level:')) {
        const i = Number(id.slice(6));
        if (this.unlocked(i)) { sfx.tap(); this.start(i); } else { sfx.tap(); this.nudgeAt = this.t; }
      }
      return;
    }
    if (this.phase === 'won') {
      if (id === 'retry') { sfx.tap(); this.start(this.levelIndex); }
      else if (id === 'next') { sfx.tap(); this.start(Math.min(LEVELS.length - 1, this.levelIndex + 1)); }
      else if (id === 'levels') { sfx.tap(); this.phase = 'levels'; }
      return;
    }
    if (this.busyNow()) return;
    if (id === 'tower') { this.push(p); return; }
    let src: DragSrc | null = null;
    let kind: Kind = 'cube';
    if (id.startsWith('tray:')) {
      const i = Number(id.slice(5));
      kind = this.easy ? 'big' : this.tray[i];
      src = { k: 'tray', i };
    } else if (id.startsWith('block:')) {
      const body = this.bodies.find(b => b.id === Number(id.slice(6)));
      if (!body) return;
      kind = body.kind as Kind;
      src = { k: 'body', body };
    }
    if (!src || !kind) return;
    sfx.pick();
    const tone = src.k === 'body' ? this.toneOf(src.body) : this.easy ? this.nextTone() : TONE[kind];
    if (src.k === 'body') this.bodies = this.bodies.filter(b => b !== (src as { body: Body }).body);
    this.drag = { src, kind, tone, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false };
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has none */ }
  }

  private onMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    const p = this.at(e);
    d.x = p.x; d.y = p.y;
    if (Math.hypot(p.x - d.x0, p.y - d.y0) > TAP_WOBBLE) d.moved = true;
    this.coach.played();
  }

  private cancelDrag(): void {
    const d = this.drag;
    this.drag = null; this.held0 = null;
    if (d && d.src.k === 'body') { this.tray.push(d.kind); this.settle(); }
  }

  /** Where the dragged block's middle is: a little above the finger, so the finger does not hide it. */
  private dragCentre(d: { x: number; y: number; kind: Kind }): Pt {
    const v = this.view();
    return { x: d.x, y: d.y - SHAPES[d.kind].h * v.s * 0.5 - 18 * this.u() };
  }

  /** The x a drag would let go at, or null when it is not over the scene. */
  private releaseX(d: { x: number; y: number; kind: Kind }): number | null {
    const L = this.lay();
    const c = this.dragCentre(d);
    const over = L.tall ? d.y < L.tray.y - 4 : d.x < L.tray.x - 4;
    if (!over) return null;
    if (this.easy) return magnetX(this.bodies);
    const v = this.view();
    const [x0, x1] = this.level.view;
    const half = SHAPES[d.kind].w / 2;
    return snapX(clamp((c.x - v.ox) / v.s, x0 + half - 0.5, x1 - half + 0.5));
  }

  private onUp(e: PointerEvent): void {
    this.held0 = null;
    const d = this.drag;
    this.drag = null;
    if (!d || this.phase !== 'play') return;
    const p = this.at(e);
    d.x = p.x; d.y = p.y;
    if (!d.moved) {
      if (d.src.k === 'tray' && this.easy) {
        // the simple form: a tap does it too, the block goes on the tower
        const v = this.view();
        this.release('big', d.tone, magnetX(this.bodies), (this.lay().scene.y - v.oy) / -v.s);
        return;
      }
      if (d.src.k === 'body') {
        // a tap on a block on the stack takes it back to the tray
        this.tray.push(d.kind); sfx.pick(); this.settle();
        return;
      }
      // a tap on the tray: the block hops, as if to say "pull me"
      this.wiggle = { i: d.src.i, t: this.t };
      return;
    }
    const x = this.releaseX(d);
    if (x === null) {
      if (d.src.k === 'body') { this.tray.push(d.kind); this.settle(); }
      return;
    }
    if (d.src.k === 'tray' && !this.easy) this.tray.splice(d.src.i, 1);
    const v = this.view(), c = this.dragCentre(d);
    this.release(d.kind, d.tone, x, (v.oy - c.y) / v.s - SHAPES[d.kind].h / 2);
  }

  /** The simple form: a tap on the finished tower pushes it over, away from the finger. */
  private push(p: Pt): void {
    if (!this.pushReady) return;
    if (this.lesson === TAUGHT_PUSH) this.taught();
    const v = this.view();
    const moving = this.bodies.filter(b => !b.fixed);
    const dir: 1 | -1 = p.x < v.ox ? 1 : -1;
    const base = moving[0];
    const pivot = base.x + dir * base.w / 2;
    this.bodies = this.bodies.filter(b => b.fixed);
    this.tipping = tipping(moving, { id: base.id, com: 0, pivot, dir, py: 0, lo: 0, hi: 0 }, 0, 0, true);
    this.pushReady = false;
    sfx.tumble();
  }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    if (this.phase === 'levels') { this.drawLevels(); return; }
    this.drawPlay();
    if (this.phase === 'won') this.drawEnd();
    ctx.textAlign = 'left';
  }

  private drawPlay(): void {
    const ctx = this.ctx, u = this.u();
    const L = this.lay(), v = this.view();
    const lv = this.level, g = lv.goal;
    const play = this.phase === 'play';
    paintSky(ctx, this.w, this.h, lv.scene, this.t);
    if (lv.scene === 'river') paintWater(ctx, v, -1.5, 1.5, this.h, this.t);
    // the ground first, then pillars and the table over it
    for (const [x0, x1, y0, y1] of lv.fixed) if (y0 < 0) paintFixed(ctx, v, lv.scene, x0, x1, y0, y1, this.h);
    if (g.k === 'gate') {
      // the sand path, coming from behind the build towards us, and, faint, the opening the duck needs
      const a = this.toScreen(v, g.path[0], 0), b = this.toScreen(v, g.path[1], g.under);
      ctx.fillStyle = '#ecd59a';
      ctx.beginPath(); ctx.moveTo(a.x + v.s * 0.15, a.y); ctx.lineTo(b.x - v.s * 0.15, a.y);
      ctx.lineTo(b.x + v.s * 0.35, a.y + v.s * 0.75); ctx.lineTo(a.x - v.s * 0.35, a.y + v.s * 0.75); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(2, v.s * 0.05);
      ctx.setLineDash([v.s * 0.18, v.s * 0.14]);
      ctx.strokeRect(a.x, b.y, b.x - a.x, a.y - b.y); ctx.restore();
    }
    for (const [x0, x1, y0, y1] of lv.fixed) if (y0 >= 0) paintFixed(ctx, v, lv.scene, x0, x1, y0, y1, this.h);
    if (g.k === 'bridge') {
      const a = this.toScreen(v, -1.5, 2), b = this.toScreen(v, 1.5, 2);
      ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(2, v.s * 0.05);
      ctx.setLineDash([v.s * 0.18, v.s * 0.14]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    }
    const reached = this.done ? 1 : 0;
    if (g.k === 'flag') paintFlagLine(ctx, v, g.height, lv.view[1] - 0.7, this.w, this.t, reached);
    if (g.k === 'reach') {
      const a = this.toScreen(v, g.x, 2), b = this.toScreen(v, g.x, lv.view[3] - 0.4);
      ctx.save(); ctx.strokeStyle = reached ? '#f2b544' : 'rgba(120,80,40,0.55)'; ctx.lineWidth = Math.max(2, v.s * 0.06);
      ctx.setLineDash([v.s * 0.2, v.s * 0.16]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
      paintFlag(ctx, b.x, b.y + v.s * 0.2, b.y, v.s, this.t, reached);
    }

    // the gate's duck waits behind the build, and stays behind it for the first part of its walk
    const duckK = this.done ? clamp(this.done.t / DUCK_SECS, 0, 1) : 0;
    if (g.k === 'gate' && duckK < 0.45) this.drawDuck(v);

    // the blocks that stand
    for (const b of this.bodies) {
      if (b.fixed) continue;
      const p = this.toScreen(v, b.x, b.y);
      const wob = this.pushReady ? Math.sin((this.t - this.pushReadyAt) * 6) * 0.012 * Math.min(1, (this.t - this.pushReadyAt)) : 0;
      ctx.save();
      if (wob) { const o = this.toScreen(v, 0, 0); ctx.translate(o.x, o.y); ctx.rotate(wob * 2); ctx.translate(-o.x, -o.y); }
      paintBlock(ctx, b.kind as Kind, p.x, p.y, v.s, this.toneOf(b));
      ctx.restore();
      if (play && !this.easy && !this.busyNow() && isFree(this.bodies, b)) {
        this.hits.push({ id: `block:${b.id}`, x: p.x - b.w * v.s / 2, y: p.y - b.h * v.s, w: b.w * v.s, h: b.h * v.s });
      }
    }
    if (this.easy && this.pushReady && play) {
      const tb = this.towerBox();
      if (tb) {
        this.hits.push({ id: 'tower', ...tb });
        paintClap(ctx, tb.x + tb.w / 2, tb.y - 30 * u, 28 * u, this.t);
      }
    }

    // a block on its way down
    const d = this.dropping;
    if (d) { const p = this.toScreen(v, d.body.x, d.y); paintBlock(ctx, d.body.kind as Kind, p.x, p.y, v.s, d.body.kind === 'big' ? this.tones.get(d.body.id) : undefined); }
    this.drawTip(v);

    // the duck: waiting, then across or through
    if (g.k === 'bridge' || (g.k === 'gate' && duckK >= 0.45)) this.drawDuck(v);

    this.drawTray(L, play);
    this.ps.draw(ctx);
    this.drawDrag(v);
    if (play) this.coach.draw(ctx, this.w, this.h, u, NL(), (wt, sz) => this.font(wt, sz));
  }

  private drawDuck(v: View): void {
    const g = this.level.goal;
    const s = 1.3 * v.s;
    const k = this.done ? clamp(this.done.t / DUCK_SECS, 0, 1) : 0;
    if (g.k === 'gate') {
      // from behind the gate, through the opening, towards us: it comes nearer, so it grows
      const p = this.toScreen(v, 0, 0);
      paintDuck(this.ctx, p.x, p.y + k * v.s * 0.75, s * (0.72 + 0.4 * k), this.t, !!this.done && k < 1);
      return;
    }
    if (!this.done) { const p = this.toScreen(v, this.level.view[0] + 0.7, 0); paintDuck(this.ctx, p.x, p.y, s, this.t, false); return; }
    // over the bridge: up the left bank, along the beam, down the right
    const bridge = this.bodies.find(b => !b.fixed && b.y >= 2 - 1e-6 && b.x - b.w / 2 < -1.5 && b.x + b.w / 2 > 1.5);
    const topY = bridge ? bridge.y + bridge.h : 2.5;
    const x0 = this.level.view[0] + 0.7, x1 = this.level.view[1] - 0.7;
    const x = x0 + k * (x1 - x0);
    const y = Math.abs(x) <= 2.6 ? topY : Math.max(0, topY - (Math.abs(x) - 2.6) * 2.2);
    const p = this.toScreen(v, x, y);
    paintDuck(this.ctx, p.x, p.y, s, this.t, k < 1);
  }

  private drawTip(v: View): void {
    const tp = this.tipping;
    if (!tp) return;
    const ctx = this.ctx;
    const drop = this.tipDrop(tp), turn = this.tipTurn(tp);
    const tau = Math.max(0, tp.t - tp.why);
    const fadeFrom = tp.push ? TIP_SECS : TIP_SECS * 0.6;
    const alpha = 1 - clamp((tau - fadeFrom) / (TIP_SECS * 0.4 + (tp.push ? 0.9 : 0)), 0, 1);
    ctx.save();
    // see-through while it shows why, so the dot and the bar under it read
    ctx.globalAlpha = alpha * (tp.t < tp.why && tp.fall && !tp.push ? 0.7 : 1);
    // while it stands still and shows why, it trembles a little at the edge
    const shiver = tp.t < tp.why && tp.fall ? Math.sin(tp.t * 40) * 0.015 * tp.fall.dir : 0;
    if (tp.fall) {
      const pv = this.toScreen(v, tp.fall.pivot, tp.fall.py);
      ctx.translate(pv.x, pv.y); ctx.rotate(turn + shiver); ctx.translate(-pv.x, -pv.y);
    }
    ctx.translate(0, drop * v.s);
    for (const b of tp.bodies) {
      const p = this.toScreen(v, b.x, b.y);
      paintBlock(ctx, b.kind as Kind, p.x, p.y, v.s, this.toneOf(b));
    }
    ctx.restore();
    // the reason, on the levels: the dot, its line, and what held it
    if (tp.fall && !tp.push && !this.easy) {
      const a = tp.t < tp.why ? Math.min(1, tp.t * 4) : Math.max(0, 1 - (tp.t - tp.why) * 2.5);
      paintWhy(ctx, v, tp.fall.com, tp.comY, tp.fall.py, tp.fall.lo, tp.fall.hi, a);
    }
  }

  private drawTray(L: Layout, play: boolean): void {
    const ctx = this.ctx, u = this.u();
    const cells = this.cells(L);
    // the wooden box the blocks wait in
    ctx.save();
    ctx.fillStyle = 'rgba(120,72,30,0.28)';
    ctx.beginPath(); ctx.roundRect(L.tray.x - 4 * u, L.tray.y - 4 * u, L.tray.w + 8 * u, L.tray.h + 8 * u, 18 * u); ctx.fill();
    ctx.restore();
    const d = this.drag;
    cells.forEach((c, i) => {
      ctx.save();
      ctx.fillStyle = 'rgba(255,250,240,0.85)';
      ctx.beginPath(); ctx.roundRect(c.x, c.y, c.w, c.h, 14 * u); ctx.fill();
      ctx.restore();
      const kind: Kind = this.easy ? 'big' : this.tray[i];
      const lifted = d && d.src.k === 'tray' && d.src.i === i && d.moved && !this.easy;
      const off = this.easy && this.pushReady;
      if (lifted) return;
      const sh = SHAPES[kind];
      const s = Math.min(c.w * 0.8 / sh.w, c.h * 0.62 / sh.h, this.view().s);
      const hop = this.wiggle && this.wiggle.i === i ? Math.abs(Math.sin((this.t - this.wiggle.t) * 12)) * 8 * u * Math.max(0, 1 - (this.t - this.wiggle.t) / 0.6) : 0;
      ctx.save();
      if (off) ctx.globalAlpha = 0.35;
      paintBlock(ctx, kind, c.x + c.w / 2, c.y + c.h / 2 + sh.h * s / 2 - hop, s, this.easy ? this.nextTone() : TONE[kind]);
      ctx.restore();
      if (play && !this.busyNow() && !off) this.hits.push({ id: `tray:${i}`, x: c.x, y: c.y, w: c.w, h: c.h });
    });
  }

  private drawDrag(v: View): void {
    const d = this.drag;
    if (!d || !d.moved) return;
    const ctx = this.ctx;
    const c = this.dragCentre(d);
    const x = this.releaseX(d);
    if (x !== null) {
      // where it will land, faint, with a dotted line straight down to it
      const y = landY(this.bodies, d.kind, x);
      const gp = this.toScreen(v, x, y ?? this.level.view[2]);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(2, v.s * 0.04);
      ctx.setLineDash([v.s * 0.1, v.s * 0.12]);
      ctx.beginPath(); ctx.moveTo(gp.x, c.y); ctx.lineTo(gp.x, gp.y - SHAPES[d.kind].h * v.s); ctx.stroke();
      ctx.setLineDash([]);
      if (y !== null) { ctx.globalAlpha = 0.35; paintBlock(ctx, d.kind, gp.x, gp.y, v.s, d.tone); }
      ctx.restore();
    }
    paintBlock(ctx, d.kind, c.x, c.y + SHAPES[d.kind].h * v.s / 2, v.s, d.tone);
  }

  private button(id: string, label: string, icon: 'retry' | 'next' | 'levels', x: number, y: number, bw: number, bh: number, tone: string, ink: string): void {
    const ctx = this.ctx, u = this.u();
    const face = chunkyButton(ctx, x, y, bw, bh, { tone, pressed: this.held0 === id });
    paintIcon(ctx, icon, x + bw / 2, face.y + bh * 0.36, 13 * u, ink);
    ctx.fillStyle = ink; ctx.font = this.font('900', 12.5); ctx.textAlign = 'center';
    fitText(ctx, label, x + bw / 2, face.y + bh * 0.82, bw - 10 * u);
    this.hits.push({ id, x, y, w: bw, h: bh });
  }

  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    ctx.fillStyle = 'rgba(20, 30, 50, 0.45)'; ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(360 * u, this.w - 28 * u), ch = Math.min(270 * u, this.h - 20 * u);
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.textAlign = 'center';
    heading(ctx, line('all').replace(/\.$/, ''), this.w / 2, y + 38 * u, this.font('900', 18), '#3a2410');
    // a little tower with a flag, as the picture of "built"
    const bs = 22 * u, base = y + 128 * u;
    paintBlock(ctx, 'beam', this.w / 2, base, bs);
    paintBlock(ctx, 'cube', this.w / 2, base - 0.8 * bs, bs);
    paintBlock(ctx, 'tri', this.w / 2, base - 1.8 * bs, bs);
    paintFlag(ctx, this.w / 2 + 2 * bs, base, base - 2.6 * bs, bs, this.t, 1);
    if (!this.easy) {
      for (let i = 0; i < 3; i++) {
        const shown = clamp(this.cardPop * 1.6 - i * 0.25, 0, 1);
        drawStarGem(ctx, this.w / 2 + (i - 1) * 40 * u, y + 155 * u, 16 * u, i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
      }
    }
    ctx.restore();
    // the buttons are not part of the pop, so a tap lands where it is drawn
    this.hits = [];
    const bh = 64 * u, by = y + ch - bh - 16 * u;
    if (this.easy) {
      const bw = 130 * u;
      this.button('retry', T('Again', 'Opnieuw'), 'retry', this.w / 2 - bw / 2, by, bw, bh, '#4fae6e', '#ffffff');
      return;
    }
    const gap = 8 * u;
    const more = this.levelIndex + 1 < LEVELS.length;
    const count = more ? 3 : 2;
    const bw = Math.min(110 * u, (cw - 24 * u - gap * (count - 1)) / count);
    let bx = this.w / 2 - (count * bw + (count - 1) * gap) / 2;
    this.button('retry', T('Again', 'Opnieuw'), 'retry', bx, by, bw, bh, '#4fae6e', '#ffffff');
    bx += bw + gap;
    if (more) { this.button('next', T('Next', 'Volgende'), 'next', bx, by, bw, bh, '#fdfbf6', '#5a3a1a'); bx += bw + gap; }
    this.button('levels', T('All levels', 'Alle niveaus'), 'levels', bx, by, bw, bh, '#fdfbf6', '#5a3a1a');
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u();
    paintSky(ctx, this.w, this.h, 'meadow', this.t);
    ctx.textAlign = 'center';
    heading(ctx, T('Tower Builder', 'Torenbouwer'), this.w / 2, 44 * u, this.font('900', 25), '#123047');
    ctx.fillStyle = 'rgba(18,48,71,0.75)'; ctx.font = this.font('700', 12.5);
    ctx.fillText(T('Build it so it stands', 'Bouw het zo dat het blijft staan'), this.w / 2, 66 * u, this.w - 140 * u);
    // in units, like the cards, so an iPad does not get a third column its names do not fit
    const cols = this.w >= 700 * u ? 3 : 2;
    const pad = 10 * u;
    const cw = Math.min(250 * u, (this.w - 24 * u - (cols - 1) * pad) / cols);
    const chh = 104 * u;
    const rows = Math.ceil(LEVELS.length / cols);
    const needed = rows * chh + (rows - 1) * pad;
    const listTop = 86 * u;
    // the list stops above Suri's corner, so no card lies under him
    const squeeze = Math.min(1, (this.h - listTop - GUIDE_CORNER - 4) / needed);
    const total = cols * cw + (cols - 1) * pad, x0 = (this.w - total) / 2;
    ctx.save();
    ctx.translate(this.w / 2, listTop); ctx.scale(squeeze, squeeze); ctx.translate(-this.w / 2, -listTop);
    LEVELS.forEach((L, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = x0 + col * (cw + pad), y = listTop + row * (chh + pad);
      const open = this.unlocked(i);
      const p = levelProgress(saveKey(L));
      const ns = (this.t - this.nudgeAt) / 0.8;
      const newest = open && (i + 1 >= LEVELS.length || !this.unlocked(i + 1));
      const hop = newest && ns > 0 && ns < 1 ? Math.abs(Math.sin(ns * Math.PI * 3)) * 6 * u * (1 - ns) : 0;
      const press = this.held0 === `level:${i}` ? 0.97 : 1;
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2 - hop); ctx.scale(press, press); ctx.translate(-(x + cw / 2), -(y + chh / 2));
      ctx.save();
      ctx.shadowColor = 'rgba(20,40,60,0.25)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = open ? '#fffaf0' : '#e8eef2';
      ctx.beginPath(); ctx.roundRect(x, y, cw, chh, 16 * u); ctx.fill();
      ctx.restore();
      ctx.fillStyle = open ? '#e2574c' : '#a9b4bd';
      ctx.beginPath(); ctx.arc(x + 22 * u, y + 22 * u, 14 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = this.font('900', 15); ctx.textAlign = 'center';
      ctx.fillText(String(L.id), x + 22 * u, y + 27.5 * u);
      ctx.textAlign = 'left'; ctx.fillStyle = open ? '#123047' : 'rgba(18,48,71,0.5)';
      ctx.font = this.font('900', 13);
      fitText(ctx, NL() ? L.nameNl : L.name, x + 42 * u, y + 26.5 * u, cw - 50 * u, 2);
      ctx.save();
      if (!open) ctx.globalAlpha = 0.45;
      this.drawSample(L, x + cw * 0.42, y + chh - 12 * u, Math.min(13 * u, chh * 0.12));
      ctx.restore();
      for (let s = 0; s < 3; s++) drawStarGem(ctx, x + cw - 14 * u - (2 - s) * 17 * u, y + chh - 13 * u, 7 * u, s < p.stars);
      if (!open) this.drawLock(x + 18 * u, y + chh - 15 * u, 7 * u);
      ctx.restore();
      this.hits.push({
        id: `level:${i}`, x: this.w / 2 + (x - this.w / 2) * squeeze, y: listTop + (y - listTop) * squeeze, w: cw * squeeze, h: chh * squeeze,
      });
    });
    ctx.restore();
    ctx.textAlign = 'left';
  }

  /** The picture on a level's card: what that level asks for, in little blocks. `s` is px per cube. */
  private drawSample(L: Level, cx: number, by: number, s: number): void {
    const ctx = this.ctx;
    const g = L.goal;
    if (g.k === 'flag' && L.id === 1) {
      for (let k = 0; k < 3; k++) paintBlock(ctx, 'cube', cx, by - k * s, s);
      paintFlag(ctx, cx + 1.6 * s, by, by - 3 * s, s, 0, 0);
    } else if (g.k === 'flag') {
      paintBlock(ctx, 'beam', cx - s, by, s); paintBlock(ctx, 'cyl', cx - s, by - 0.8 * s, s); paintBlock(ctx, 'tri', cx - s, by - 2.4 * s, s);
      paintBlock(ctx, 'cube', cx + 1.4 * s, by, s);
    } else if (g.k === 'bridge') {
      ctx.fillStyle = '#4fa8e0'; ctx.fillRect(cx - 1.5 * s, by - 0.3 * s, 3 * s, 0.3 * s);
      ctx.fillStyle = '#a9a39a'; ctx.fillRect(cx - 2.5 * s, by - 2 * s, s, 2 * s); ctx.fillRect(cx + 1.5 * s, by - 2 * s, s, 2 * s);
      paintBlock(ctx, 'long', cx, by - 2 * s, s);
    } else if (g.k === 'reach') {
      ctx.fillStyle = '#b97c44'; ctx.fillRect(cx - 3 * s, by - 2 * s, 3 * s, 0.4 * s);
      paintBlock(ctx, 'plank', cx - 0.75 * s, by - 2 * s, s); paintBlock(ctx, 'plank', cx - 0.5 * s, by - 2.5 * s, s);
      paintBlock(ctx, 'plank', cx, by - 3 * s, s); paintBlock(ctx, 'plank', cx + 1 * s, by - 3.5 * s, s);
    } else if (g.k === 'gate') {
      paintBlock(ctx, 'cyl', cx - 1.5 * s, by, s); paintBlock(ctx, 'cyl', cx + 1.5 * s, by, s); paintBlock(ctx, 'long', cx, by - 1.6 * s, s);
      paintDuck(ctx, cx, by, 1.2 * s, 0, false);
    }
  }

  private drawLock(x: number, y: number, s: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = '#8b7a66'; ctx.fillStyle = '#8b7a66'; ctx.lineWidth = s * 0.3;
    ctx.beginPath(); ctx.arc(x, y - s * 0.2, s * 0.55, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(x - s * 0.85, y - s * 0.2, s * 1.7, s * 1.3, s * 0.25); ctx.fill();
    ctx.restore();
  }
}
