/**
 * Spiegelvlinder: a figure on a grid, one side painted and the other side empty, and a dashed line
 * down the middle. The child picks a pot and taps squares until the empty side is the mirror image
 * of the painted one, then taps the green tick. If it is right, the figure flaps its wings and flies
 * away. If not, every colour stays where it was put and the squares that are not right yet glow
 * softly; nothing is taken away. It practises symmetry: seeing that the two sides of a thing are
 * each other's mirror image, over a line down the middle and over a line across (a castle in a
 * lake), with gaps on both sides, and finding the one square that does not match. Rules, levels and
 * layout: `./model.ts`; drawing: `./paint.ts`.
 *
 * It is a quiet game (rule 6 in CLAUDE.md): nothing is said. The first move is shown once by the
 * coach's hand, a pot and then the mirrored square (`save.taught` remembers it); after nine seconds
 * of nothing or three times "done" too early, the hand comes back for one beat. The line Suri would
 * say is kept for the bubble in the corner.
 *
 * For three and under (`src/platform/who.ts`) there is no grid and nothing to get right: a white
 * butterfly to paint on with a finger, and whatever goes on one wing appears on the other at once.
 * The button with a butterfly on it lets him fly away and brings a new one. No stars, no levels.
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
  bleedEdges, chunkyButton, drawStar as drawStarGem, easeInOut, easeOutBack, fitText, glassPanel, heading, Particles,
} from '../../render/look';
import {
  allPainted, firstShown, GUIDE_CORNER, isFinished, layout, LEVELS, LINES, makePuzzle, mirrorPoint, paint, POTS, rngFor, starsFor,
  wrongCells, type Box, type Layout, type Level, type Pt, type Puzzle,
} from './model';
import { paintFigure, paintFreeBody, paintIcon, paintMark, paintMeadow, paintPot, wingsPath, type Icon } from './paint';
import { spiegelSfx as sfx } from './spiegelsfx';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'play' | 'won' | 'free';
interface Hit { id: string; x: number; y: number; w: number; h: number }
interface Stroke { pot: number; pts: Pt[] }

const TAUGHT = 'spiegel';
const TAUGHT_FREE = 'spiegel-vrij';
const saveKey = (l: Level): string => `spiegel:${l.id}`;
const line = (k: keyof typeof LINES): string => (NL() ? LINES[k].nl : LINES[k].en);
/** How long the finished figure flaps and flies before the next one comes. A look, not a rule. */
const FLY_SECS = 2.6;
/** Painting freely: at most this many points in all, so a long session stays smooth. */
const MAX_POINTS = 6000;
/** grid sizes the free-painting butterfly is laid out as, for its box */
const FREE_COLS = 10, FREE_ROWS = 9;

export class Spiegel {
  private ctx: Ctx;
  private dpr = 1;
  private w = 0;
  private h = 0;
  private fullW = 0;
  private fullH = 0;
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
  private attempt = 0;
  private round = 0;
  private pz: Puzzle = makePuzzle(LEVELS[0], rngFor(LEVELS[0], 0, 0));
  private cells: number[] = [];
  /** the pot in hand: its id, or 0 for none yet */
  private pot = 0;
  private glow = new Set<number>();
  private missedThis = false;
  private clean = 0;
  private mistakes = 0;
  private made: Array<{ pz: Puzzle; cells: number[] }> = [];
  private earned = 0;
  private flying: { t: number } | null = null;
  private pop: { i: number; t: number } | null = null;
  private shakeCell: { i: number; t: number } | null = null;
  private potsNudge = -1e9;

  // painting freely
  private strokes: Stroke[] = [];
  private drawing: Stroke | null = null;
  private points = 0;
  private variant = 0;
  private arrive = 1;
  private brushRun = 0;

  private coach = new Coach();
  private lesson = false;
  private lessonKey = TAUGHT;
  private hits: Hit[] = [];
  private held0: string | null = null;
  private ps = new Particles();
  private note = '';
  private cardPop = 0;
  private nudgeAt = -1e9;
  private samples: Puzzle[] | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', () => this.onUp());
    canvas.addEventListener('pointercancel', () => this.onUp());
    (window as unknown as { __spiegel?: Spiegel }).__spiegel = this;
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
    if (this.easy) this.startFree();
  }

  destroy(): void { cancelAnimationFrame(this.raf); }

  canBack(): boolean { return this.phase !== 'levels' && !this.easy; }
  back(): void {
    if (this.easy) return;
    this.phase = 'levels';
    this.cardPop = 0;
    this.flying = null;
    this.coach.finish(); this.lesson = false;
  }

  /** The last line, for the guide in the corner to show again. */
  spoken(): string { return this.phase === 'levels' ? line('levels') : this.note; }

  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    const L = this.lay();
    return {
      phase: this.phase, easy: this.easy, level: this.level.id, kind: this.pz.kind, axis: this.pz.grid.axis, shape: this.pz.shape,
      round: this.round, rounds: this.level.rounds, cols: this.pz.grid.cols, rows: this.pz.grid.rows,
      cells: this.cells.slice(), target: this.pz.target.slice(), open: this.pz.open.map((o, i) => (o ? i : -1)).filter(i => i >= 0),
      wrongAt: this.pz.wrongAt, pot: this.pot, glow: [...this.glow], wrong: this.phase === 'play' ? wrongCells(this.pz, this.cells) : [],
      flying: !!this.flying, mistakes: this.mistakes, clean: this.clean, earned: this.earned,
      strokes: this.strokes.length, points: this.points, variant: this.variant,
      coach: this.coach.busy, lesson: this.lesson, taught: save.taught.includes(this.lessonKey), note: this.note,
      area: { x: Math.round(L.area.x), y: Math.round(L.area.y), w: Math.round(L.area.w), h: Math.round(L.area.h) }, cell: Math.round(L.cell),
      size: { w: this.w, h: this.h },
      buttons: this.hits.map(b => ({ id: b.id, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: Math.round(b.w), h: Math.round(b.h) })),
    };
  }

  /** For tests: paint every open square right. */
  debugSolve(): void { this.pz.open.forEach((o, i) => { if (o) this.cells[i] = this.pz.target[i]; }); this.glow.clear(); }

  // ---------- layout ----------

  private u(): number { return uiScale(this.w, this.h); }
  private font(weight: string, size: number): string { return `${weight} ${Math.round(size * this.u())}px Nunito, system-ui, sans-serif`; }

  private resize(): void {
    const safe = safeArea();
    this.st = safe.top; this.sb = safe.bottom; this.sl = safe.left; this.sr = safe.right;
    this.fullH = Math.max(1, window.innerHeight);
    this.fullW = Math.max(1, window.innerWidth);
    this.w = Math.max(1, this.fullW - this.sl - this.sr);
    this.h = Math.max(1, this.fullH - this.st - this.sb);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(this.fullW * this.dpr);
    this.canvas.height = Math.round(this.fullH * this.dpr);
  }

  private potCount(): number { return this.easy ? POTS.length : this.level.colours; }

  private lay(): Layout {
    if (this.phase === 'free') return layout(this.w, this.h, this.u(), FREE_COLS, FREE_ROWS, POTS.length);
    return layout(this.w, this.h, this.u(), this.pz.grid.cols, this.pz.grid.rows, this.potCount());
  }

  private cellCentre(L: Layout, i: number): Pt {
    const c = i % this.pz.grid.cols, r = Math.floor(i / this.pz.grid.cols);
    return { x: L.area.x + (c + 0.5) * L.cell, y: L.area.y + (r + 0.5) * L.cell };
  }

  private cellAt(L: Layout, p: Pt): number {
    const c = Math.floor((p.x - L.area.x) / L.cell), r = Math.floor((p.y - L.area.y) / L.cell);
    if (c < 0 || r < 0 || c >= this.pz.grid.cols || r >= this.pz.grid.rows) return -1;
    return r * this.pz.grid.cols + c;
  }

  // ---------- levels and rounds ----------

  private unlocked(i: number): boolean { return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed; }

  private start(i: number): void {
    this.levelIndex = clamp(i, 0, LEVELS.length - 1);
    this.level = LEVELS[this.levelIndex];
    this.attempt++;
    this.round = 0; this.clean = 0; this.mistakes = 0; this.made = []; this.earned = 0;
    this.phase = 'play'; this.cardPop = 0;
    this.newFigure();
  }

  private newFigure(): void {
    this.pz = makePuzzle(this.level, rngFor(this.level, this.attempt + Math.floor(Math.random() * 1e6), this.round));
    this.cells = this.pz.start.slice();
    this.pot = 0; this.glow.clear(); this.missedThis = false;
    this.flying = null; this.pop = null; this.shakeCell = null;
    this.ps.clear();
    this.say(line(this.pz.kind === 'fix' ? 'fix' : this.pz.kind === 'both' ? 'both' : this.pz.grid.axis === 'h' ? 'lake' : 'half'));
    if (this.round === 0 && !save.taught.includes(TAUGHT)) {
      this.lessonKey = TAUGHT;
      this.coach.start(this.lessonBeats(), false);
      this.lesson = this.coach.busy;
    }
  }

  private taught(): void {
    this.lesson = false;
    if (!save.taught.includes(this.lessonKey)) { save.taught.push(this.lessonKey); persist(); }
  }

  private potIndex(id: number): number { return POTS.findIndex(p => p.id === id); }

  /** The first lesson: the hand taps the right pot, then the square across from the painted one. */
  private lessonBeats(): Beat[] {
    const shown = (): number => firstShown(this.pz);
    const potSpot = (): { x: number; y: number; r: number } | null => {
      const i = shown(); if (i < 0) return null;
      const L = this.lay(), k = this.potIndex(this.pz.target[i]);
      return k < 0 || !L.pots[k] ? null : { x: L.pots[k].x, y: L.pots[k].y, r: L.potR * 1.35 };
    };
    const cellSpot = (): { x: number; y: number; r: number } | null => {
      const i = shown(); if (i < 0) return null;
      const L = this.lay(), c = this.cellCentre(L, i);
      return { x: c.x, y: c.y, r: Math.max(24, L.cell * 0.75) };
    };
    return [
      { act: 'tap', at: potSpot, say: 'Take this color.', sayNl: 'Pak deze kleur.' },
      { act: 'tap', at: cellSpot, say: 'The same on this side.', sayNl: 'Hetzelfde aan deze kant.' },
    ];
  }

  /** When a child is stuck: the hand goes from the pot that is needed to a square that needs it. */
  private nudgeBeat(): Beat | null {
    const wrong = wrongCells(this.pz, this.cells);
    if (!wrong.length) return null;
    const i = wrong[0];
    const at = (): { x: number; y: number; r: number } | null => {
      const L = this.lay(), k = this.potIndex(this.pz.target[i]);
      return k < 0 || !L.pots[k] ? null : { x: L.pots[k].x, y: L.pots[k].y, r: L.potR * 1.35 };
    };
    const to = (): { x: number; y: number; r: number } => {
      const L = this.lay(), c = this.cellCentre(L, i);
      return { x: c.x, y: c.y, r: Math.max(24, L.cell * 0.75) };
    };
    return { act: 'drag', at, to, say: 'This color goes here.', sayNl: 'Deze kleur hoort hier.' };
  }

  private checkFigure(): void {
    const wrong = wrongCells(this.pz, this.cells);
    if (!wrong.length && isFinished(this.pz, this.cells)) {
      if (!this.missedThis) this.clean++;
      this.glow.clear();
      this.flying = { t: 0 };
      sfx.flap();
      const L = this.lay();
      this.ps.spawn('spark', L.area.x + L.area.w / 2, L.area.y + L.area.h / 2, 22, { colour: '#ffe28a', speed: 200 * this.u(), size: 7 * this.u(), max: 1 });
      this.say(line('right'));
      return;
    }
    this.glow = new Set(wrong);
    this.missedThis = true;
    this.mistakes++;
    sfx.hint();
    this.coach.trouble('wrong');
    this.say(line('wrong'));
  }

  private afterFly(): void {
    this.made.push({ pz: this.pz, cells: this.cells.slice() });
    this.flying = null;
    this.round++;
    if (this.round >= this.level.rounds) { this.finishLevel(); return; }
    this.newFigure();
  }

  private finishLevel(): void {
    this.phase = 'won'; this.cardPop = 0;
    this.earned = starsFor(this.clean, this.level.rounds);
    recordLevelResult(saveKey(this.level), this.clean, this.earned, true);
    sfx.complete();
    this.say(line('all'));
  }

  // ---------- painting freely ----------

  private startFree(): void {
    this.phase = 'free';
    this.pot = POTS[0].id;
    this.strokes = []; this.drawing = null; this.points = 0;
    this.arrive = 0; this.flying = null;
    this.say(line('free'));
    if (!save.taught.includes(TAUGHT_FREE)) {
      this.lessonKey = TAUGHT_FREE;
      this.coach.start([this.freeBeat()], false);
      this.lesson = this.coach.busy;
    }
  }

  private freeBeat(): Beat {
    const a = (): Box => this.lay().area;
    return {
      act: 'drag', say: 'Paint on a wing.', sayNl: 'Schilder op een vleugel.',
      at: () => { const b = a(); return { x: b.x + b.w * 0.22, y: b.y + b.h * 0.25, r: b.w * 0.12 }; },
      to: () => { const b = a(); return { x: b.x + b.w * 0.3, y: b.y + b.h * 0.68, r: b.w * 0.12 }; },
    };
  }

  private freeAt(p: Pt): Pt {
    const b = this.lay().area;
    return { x: (p.x - b.x) / b.w, y: (p.y - b.y) / b.h };
  }

  private flyAway(): void {
    if (this.flying) return;
    this.flying = { t: 0 };
    this.drawing = null;
    sfx.flap();
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    this.coach.update(dt);
    if (this.lesson && !this.coach.busy) this.taught();
    this.arrive = Math.min(1, this.arrive + dt * 1.6);
    if (this.phase === 'free') {
      if (this.flying) {
        this.flying.t += dt;
        if (this.flying.t >= FLY_SECS) {
          this.flying = null; this.strokes = []; this.points = 0; this.variant++; this.arrive = 0;
        }
      } else if (!this.drawing && !this.coach.busy) {
        this.coach.trouble('idle', dt);
        this.coach.offer(this.freeBeat());
      }
      return;
    }
    if (this.phase !== 'play') return;
    if (this.flying) {
      this.flying.t += dt;
      if (this.flying.t >= FLY_SECS) this.afterFly();
      return;
    }
    if (!this.coach.busy) {
      this.coach.trouble('idle', dt);
      this.coach.offer(this.nudgeBeat());
    }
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

  private onDown(e: PointerEvent): void {
    unlockAudio();
    const p = this.at(e);
    // a touch while the hand is showing is the child starting to play: the beat ends, the touch counts
    if (this.coach.busy && this.coach.did()) this.taught();
    this.coach.played();
    const id = this.hitAt(p);
    if (id) this.held0 = id;
    if (this.phase === 'levels') {
      if (id?.startsWith('level:')) {
        const i = Number(id.slice(6));
        if (this.unlocked(i)) { sfx.tap(); this.start(i); } else { sfx.hint(); this.nudgeAt = this.t; }
      }
      return;
    }
    if (this.phase === 'won') {
      if (id === 'retry') { sfx.tap(); this.start(this.levelIndex); }
      else if (id === 'next') { sfx.tap(); this.start(Math.min(LEVELS.length - 1, this.levelIndex + 1)); }
      else if (id === 'levels') { sfx.tap(); this.phase = 'levels'; this.cardPop = 0; }
      return;
    }
    if (this.flying) return;
    if (id?.startsWith('pot:')) { this.pot = POTS[Number(id.slice(4))].id; sfx.pick(); return; }
    if (this.phase === 'free') {
      if (id === 'fly') { this.flyAway(); return; }
      const q = this.freeAt(p);
      if (q.x < -0.05 || q.x > 1.05 || q.y < -0.05 || q.y > 1.05) return;
      this.drawing = { pot: this.pot, pts: [q] };
      this.strokes.push(this.drawing);
      this.points++;
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has none */ }
      sfx.brush();
      return;
    }
    if (id === 'done') { this.checkFigure(); return; }
    const L = this.lay();
    const i = this.cellAt(L, p);
    if (i < 0 || !this.pz.mask[i]) return;
    if (!this.pz.open[i]) { this.shakeCell = { i, t: this.t }; sfx.tap(); return; }
    if (!this.pot) { this.potsNudge = this.t; sfx.tap(); return; }
    paint(this.pz, this.cells, i, this.pot);
    this.glow.delete(i);
    this.pop = { i, t: this.t };
    sfx.dab();
  }

  private onMove(e: PointerEvent): void {
    const d = this.drawing;
    if (!d || this.phase !== 'free') return;
    this.coach.played();
    if (this.points >= MAX_POINTS) return;
    const q = this.freeAt(this.at(e));
    const last = d.pts[d.pts.length - 1];
    const b = this.lay().area;
    const moved = Math.hypot((q.x - last.x) * b.w, (q.y - last.y) * b.h);
    if (moved < 2) return;
    d.pts.push(q);
    this.points++;
    this.brushRun += moved;
    if (this.brushRun > 140) { this.brushRun = 0; sfx.brush(); }
  }

  private onUp(): void { this.held0 = null; this.drawing = null; }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    if (this.phase === 'levels') this.drawLevels();
    else if (this.phase === 'free') this.drawFree();
    else { this.drawPlay(); if (this.phase === 'won') this.drawEnd(); }
    ctx.textAlign = 'left';
  }

  /** How the figure moves when it is done: wings flapping, then up and away. */
  private flight(area: Box): { flap: number; dx: number; dy: number; scale: number } {
    const f = this.flying;
    if (!f) return { flap: 1, dx: 0, dy: 0, scale: 1 };
    const flap = 0.25 + 0.75 * Math.abs(Math.cos(f.t * 6.5));
    const rise = easeInOut(clamp((f.t - 0.8) / (FLY_SECS - 0.9), 0, 1));
    return { flap, dx: Math.sin(f.t * 3) * area.w * 0.12 * rise, dy: -rise * (area.y + area.h * 1.6), scale: 1 - 0.45 * rise };
  }

  private drawPots(L: Layout, n: number): void {
    const ctx = this.ctx;
    const ns = (this.t - this.potsNudge) / 0.7;
    for (let k = 0; k < n; k++) {
      const p = L.pots[k];
      const hop = ns > 0 && ns < 1 ? Math.abs(Math.sin(ns * Math.PI * 2 + k * 0.6)) * L.potR * 0.3 * (1 - ns) : 0;
      paintPot(ctx, POTS[k], p.x, p.y - hop, L.potR, this.pot === POTS[k].id, this.t);
      this.hits.push({ id: `pot:${k}`, x: p.x - L.potR * 1.15, y: p.y - L.potR * 1.2, w: L.potR * 2.3, h: L.potR * 2.4 });
    }
  }

  private roundButton(id: string, icon: Icon, c: Pt, r: number, tone: string, pulse: number): void {
    const ctx = this.ctx;
    const k = 1 + pulse * 0.06 * Math.sin(this.t * 5);
    const rr = r * k;
    const face = chunkyButton(ctx, c.x - rr, c.y - rr, rr * 2, rr * 2, { tone, pressed: this.held0 === id, radius: rr });
    paintIcon(ctx, icon, c.x, face.y + rr, rr * 0.55, '#ffffff');
    this.hits.push({ id, x: c.x - r, y: c.y - r, w: r * 2, h: r * 2 });
  }

  private drawPlay(): void {
    const ctx = this.ctx, u = this.u();
    const L = this.lay();
    paintMeadow(ctx, this.w, this.h);
    for (let i = 0; i < this.level.rounds; i++) paintMark(ctx, L.dots.x + i * 30 * u, L.dots.y, 10 * u, i < this.made.length);

    const fl = this.flight(L.area);
    ctx.save();
    const cx = L.area.x + L.area.w / 2, cy = L.area.y + L.area.h / 2;
    ctx.translate(cx + fl.dx, cy + fl.dy); ctx.scale(fl.scale, fl.scale); ctx.translate(-cx, -cy);
    // a square that is given and was tapped shakes its head
    const sh = this.shakeCell && this.t - this.shakeCell.t < 0.4 ? this.shakeCell : null;
    if (sh) ctx.translate(Math.sin((this.t - sh.t) * 50) * 3 * u * (1 - (this.t - sh.t) / 0.4), 0);
    // after the last one has flown there is nothing left on the grid: the figures are on the card
    if (this.phase === 'play') {
      paintFigure(ctx, this.pz, L.area, {
        cells: this.cells, glow: this.glow, t: this.t, flap: fl.flap,
        pop: this.pop ? { i: this.pop.i, k: (this.t - this.pop.t) / 0.3 } : null,
      });
    }
    ctx.restore();
    if (this.phase === 'play' && !this.flying) {
      this.pz.open.forEach((o, i) => {
        if (!o) return;
        const c = this.cellCentre(L, i);
        this.hits.push({ id: `cell:${i}`, x: c.x - L.cell / 2, y: c.y - L.cell / 2, w: L.cell, h: L.cell });
      });
    }
    this.ps.draw(ctx);
    if (this.phase !== 'play') return;
    this.drawPots(L, this.potCount());
    const ready = allPainted(this.pz, this.cells);
    if (!this.flying && (ready || this.pz.kind === 'fix')) {
      const grow = easeOutBack(clamp((this.t - this.readyAt(ready)) * 3, 0, 1));
      this.roundButton('done', 'check', L.done, L.doneR * Math.max(0.05, grow), '#4fae6e', ready ? 1 : 0);
    }
    this.coach.draw(ctx, this.w, this.h, u, NL(), (wt, sz) => this.font(wt, sz));
  }

  private readySince = 0;
  private wasReady = false;
  /** when the done button appeared, so it pops in rather than blinks on */
  private readyAt(ready: boolean): number {
    const show = ready || this.pz.kind === 'fix';
    if (show && !this.wasReady) this.readySince = this.t;
    this.wasReady = show;
    return this.readySince;
  }

  private drawFree(): void {
    const ctx = this.ctx, u = this.u();
    const L = this.lay();
    paintMeadow(ctx, this.w, this.h);
    // the butterfly fits in the middle of its box, a little wider than tall
    const b = L.area;
    const fl = this.flight(b);
    const come = easeOutBack(this.arrive);
    ctx.save();
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ctx.translate(cx + fl.dx, cy + fl.dy + (1 - come) * b.h * 0.3);
    ctx.scale(fl.scale * Math.max(0.05, come), fl.scale * Math.max(0.05, come));
    ctx.translate(-cx, -cy);
    // the wings flap by squashing towards the body
    ctx.save();
    ctx.translate(cx, 0); ctx.scale(fl.flap, 1); ctx.translate(-cx, 0);
    // the outline first and the white over it, so only the outer rim shows where the ovals overlap
    ctx.save();
    ctx.beginPath(); wingsPath(ctx, b, this.variant);
    ctx.shadowColor = 'rgba(60,40,90,0.25)'; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 5 * u;
    ctx.strokeStyle = 'rgba(58,47,69,0.85)'; ctx.lineWidth = Math.max(5, 6 * u); ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
    ctx.beginPath(); wingsPath(ctx, b, this.variant);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.save();
    ctx.beginPath(); wingsPath(ctx, b, this.variant); ctx.clip();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(8, b.w * 0.055);
    for (const s of this.strokes) {
      ctx.strokeStyle = POTS.find(p => p.id === s.pot)?.colour ?? '#888';
      ctx.fillStyle = ctx.strokeStyle;
      for (const mirror of [false, true]) {
        const pts = mirror ? s.pts.map(q => mirrorPoint(q, 'v')) : s.pts;
        const X = (q: Pt): number => b.x + q.x * b.w, Y = (q: Pt): number => b.y + q.y * b.h;
        if (pts.length === 1) { ctx.beginPath(); ctx.arc(X(pts[0]), Y(pts[0]), ctx.lineWidth / 2, 0, TAU); ctx.fill(); continue; }
        ctx.beginPath(); ctx.moveTo(X(pts[0]), Y(pts[0]));
        for (let k = 1; k < pts.length; k++) ctx.lineTo(X(pts[k]), Y(pts[k]));
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.restore();
    // the mirror line: a dashed line down the body, the same as on the grids
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.setLineDash([6, 5]); ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, b.y - 8 * u); ctx.lineTo(cx, b.y + b.h + 8 * u); ctx.stroke();
    ctx.restore();
    paintFreeBody(ctx, b, this.t);
    ctx.restore();
    this.ps.draw(ctx);
    this.drawPots(L, POTS.length);
    if (!this.flying) this.roundButton('fly', 'butterfly', L.done, L.doneR, '#9b5fc8', this.points > 40 ? 1 : 0);
    this.coach.draw(ctx, this.w, this.h, u, NL(), (wt, sz) => this.font(wt, sz));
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
    ctx.fillStyle = 'rgba(30, 24, 60, 0.42)'; ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(360 * u, this.w - 28 * u), ch = Math.min(300 * u, this.h - 20 * u);
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.textAlign = 'center';
    heading(ctx, T('All the figures are done', 'Alle figuren zijn af'), this.w / 2, y + 38 * u, this.font('900', 18), '#2b2140');
    // the figures themselves, side by side
    const n = this.made.length, slot = (cw - 30 * u) / Math.max(1, n), boxH = Math.min(70 * u, ch * 0.26);
    this.made.forEach((m, i) => {
      const g = m.pz.grid, s = Math.min((slot * 0.78) / g.cols, boxH / g.rows);
      const bx = this.w / 2 + (i - (n - 1) / 2) * slot - (s * g.cols) / 2;
      paintFigure(ctx, m.pz, { x: bx, y: y + 60 * u + (boxH - s * g.rows) / 2, w: s * g.cols, h: s * g.rows }, { cells: m.cells, t: this.t, empties: false });
    });
    for (let i = 0; i < 3; i++) {
      const shown = clamp(this.cardPop * 1.6 - i * 0.25, 0, 1);
      drawStarGem(ctx, this.w / 2 + (i - 1) * 40 * u, y + 60 * u + boxH + 28 * u, 16 * u, i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
    }
    ctx.restore();
    // the buttons are not part of the pop, so a tap lands where it is drawn
    this.hits = [];
    const bh = 64 * u, by = y + ch - bh - 18 * u;
    const gap = 8 * u;
    const more = this.levelIndex + 1 < LEVELS.length;
    const count = more ? 3 : 2;
    const bw = Math.min(110 * u, (cw - 24 * u - gap * (count - 1)) / count);
    let bx = this.w / 2 - (count * bw + (count - 1) * gap) / 2;
    this.button('retry', T('Again', 'Opnieuw'), 'retry', bx, by, bw, bh, '#4fae6e', '#ffffff');
    bx += bw + gap;
    if (more) { this.button('next', T('Next', 'Volgende'), 'next', bx, by, bw, bh, '#fdfbf6', '#3a2a5a'); bx += bw + gap; }
    this.button('levels', T('All levels', 'Alle niveaus'), 'levels', bx, by, bw, bh, '#fdfbf6', '#3a2a5a');
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u();
    paintMeadow(ctx, this.w, this.h);
    ctx.textAlign = 'center';
    heading(ctx, T('Mirror Butterfly', 'Spiegelvlinder'), this.w / 2, 44 * u, this.font('900', 25), '#2b2140');
    ctx.fillStyle = 'rgba(43,33,64,0.72)'; ctx.font = this.font('700', 12.5);
    ctx.fillText(T('Make both sides the same.', 'Maak beide kanten hetzelfde.'), this.w / 2, 66 * u, this.w - 140 * u);
    if (!this.samples) this.samples = LEVELS.map(L => makePuzzle(L, rngFor(L, 3, 1)));
    // in units, like the cards: counted in pixels, an iPad got four columns of cards drawn twice
    // as large, and every name on them was pressed flat
    const cols = this.w >= 700 * u ? 4 : this.w > 520 * u ? 3 : 2;
    const pad = 10 * u;
    const cw = Math.min(250 * u, (this.w - 24 * u - (cols - 1) * pad) / cols);
    const chh = 118 * u;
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
      ctx.shadowColor = 'rgba(40,30,80,0.22)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = open ? '#fffdf6' : '#ece8f0';
      ctx.beginPath(); ctx.roundRect(x, y, cw, chh, 16 * u); ctx.fill();
      ctx.restore();
      ctx.fillStyle = open ? '#7b4fb0' : '#aaa1b8';
      ctx.beginPath(); ctx.arc(x + 22 * u, y + 22 * u, 14 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = this.font('900', 15); ctx.textAlign = 'center';
      ctx.fillText(String(L.id), x + 22 * u, y + 27.5 * u);
      ctx.textAlign = 'left'; ctx.fillStyle = open ? '#2b2140' : 'rgba(43,33,64,0.55)';
      ctx.font = this.font('900', 13);
      fitText(ctx, NL() ? L.nameNl : L.name, x + 42 * u, y + 26.5 * u, cw - 50 * u, 2);
      // the picture: a finished figure of the kind this level makes, with its gaps where the child paints
      const pz = this.samples![i];
      const g = pz.grid, boxW = cw * 0.62, boxH = chh - 72 * u;
      const s = Math.max(2, Math.min(boxW / g.cols, boxH / g.rows));
      ctx.save();
      if (!open) ctx.globalAlpha = 0.45;
      paintFigure(ctx, pz, { x: x + cw / 2 - (s * g.cols) / 2, y: y + 56 * u + (boxH - s * g.rows) / 2, w: s * g.cols, h: s * g.rows }, { cells: pz.start, t: 0 });
      ctx.restore();
      for (let sI = 0; sI < 3; sI++) drawStarGem(ctx, x + cw - 14 * u - (2 - sI) * 17 * u, y + chh - 13 * u, 7 * u, sI < p.stars);
      if (!open) this.drawLock(x + 18 * u, y + chh - 15 * u, 7 * u);
      ctx.restore();
      this.hits.push({
        id: `level:${i}`, x: this.w / 2 + (x - this.w / 2) * squeeze, y: listTop + (y - listTop) * squeeze, w: cw * squeeze, h: chh * squeeze,
      });
    });
    ctx.restore();
    ctx.textAlign = 'left';
  }

  private drawLock(x: number, y: number, s: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = '#8b7a96'; ctx.fillStyle = '#8b7a96'; ctx.lineWidth = s * 0.3;
    ctx.beginPath(); ctx.arc(x, y - s * 0.2, s * 0.55, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(x - s * 0.85, y - s * 0.2, s * 1.7, s * 1.3, s * 0.25); ctx.fill();
    ctx.restore();
  }
}
