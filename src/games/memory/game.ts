/**
 * Zoek de twee (Find the Pair): memory, with cards drawn in code.
 *
 * Cards lie face down on a green felt. Tap one and it turns, tap a second: if the two belong
 * together the animal on them hops, they hug and slide up to the row at the top; if not they turn
 * softly back by themselves. It practises keeping in mind where you saw something, and on the later
 * levels seeing that two different pictures belong together (a mother and her young, an animal and
 * what it eats); those levels show an example pair at the top, so the kind of pair is visible
 * without a word. Rules, the deal and the grid: `./model.ts`.
 *
 * It is a quiet game (rule 6 in CLAUDE.md): nothing is said. The first two taps are shown once by
 * the coach's hand (`save.taught` remembers it); after nine seconds of nothing or three pairs that
 * did not belong together the hand comes back for one beat. The line Suri would say is kept for the
 * bubble in the corner. There is no clock: stars count tries, generously (`starsFor`).
 *
 * For three and under (`src/platform/who.ts`) there is first a round with every card face up (tap
 * or drag two of the same together), then a round of two pairs face down. Nothing can go wrong in
 * either; no stars and no list of levels.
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
  bring, deal, GUIDE_CORNER, grid, HUG_SECS, hintFor, LEVELS, LINES, newBoard, rngFor, settle, SHOW_MISS, SIMPLE_ROUNDS, starsFor,
  TOP_RIGHT_KEEP, turn, twinOf, type Board, type Deal, type Face, type Grid, type Level, type Rect,
} from './model';
import { paintCard, paintExample, paintIcon, paintTable } from './paint';
import { memorySfx as sfx } from './memorysfx';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'play' | 'won';
interface Hit { id: string; x: number; y: number; w: number; h: number }
interface Pt { x: number; y: number }

const TAUGHT = 'memory';
const saveKey = (l: Level): string => `memory:${l.id}`;
const line = (k: keyof typeof LINES): string => (NL() ? LINES[k].nl : LINES[k].en);
/** How far a finger may move and still be a tap (CSS px). */
const TAP_WOBBLE = 10;
/** Seconds a found pair takes to fly to the row at the top. A look. */
const FLY_SECS = 0.5;
/** A breath after the last pair before the end card. A look. */
const END_AFTER = 0.7;

export class Memory {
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
  private easyRound = 0;
  /** the youngest are shown the two taps once a visit, when the cards first lie face down */
  private shownTaps = false;
  private phase: Phase = 'levels';
  private levelIndex = 0;
  private level: Level = LEVELS[0];
  private attempt = 0;
  private dl: Deal = deal(LEVELS[0], rngFor(LEVELS[0], 0));
  private board: Board = newBoard(this.dl);
  private earned = 0;

  /** how far each card is turned: 0 the back, 1 the front */
  private turnV: number[] = [];
  /** a card that has hugged and gone to the row at the top is not drawn on the felt again */
  private gone: boolean[] = [];
  private missT = -1;
  private hug: { a: number; b: number; t: number } | null = null;
  private flying: Array<{ face: Face; from: Pt; t: number; slot: number }> = [];
  /** the pairs in the row at the top, in the order they were found */
  private row: Face[] = [];
  private endT = -1;
  private wobble: Record<number, number> = {};
  /** the open board: the card lifted by a tap, and a card being dragged */
  private selected = -1;
  private drag: { i: number; x: number; y: number; x0: number; y0: number; moved: boolean } | null = null;

  private coach = new Coach();
  private lesson = false;
  private hits: Hit[] = [];
  private held0: string | null = null;
  private ps = new Particles();
  private note = '';
  private cardPop = 0;
  private nudgeAt = -1e9;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', e => this.onUp(e));
    canvas.addEventListener('pointercancel', () => { this.drag = null; this.held0 = null; });
    (window as unknown as { __memory?: Memory }).__memory = this;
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
    this.drag = null; this.hug = null; this.flying = [];
    this.coach.finish(); this.lesson = false;
  }

  /** The last line, for the guide in the corner to show again. */
  spoken(): string { return this.phase === 'levels' ? line('levels') : this.note; }

  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    const G = this.grid();
    return {
      phase: this.phase, easy: this.easy, easyRound: this.easyRound, level: this.level.id, kind: this.level.kind,
      open: !!this.level.open, pairs: this.dl.pairs.length,
      cards: this.dl.cards.map((c, i) => ({
        i, face: c.face, pair: c.pair, x: Math.round(G.cards[i].x + G.cards[i].w / 2), y: Math.round(G.cards[i].y + G.cards[i].h / 2),
        up: this.board.up.includes(i), found: this.board.found[i], gone: this.gone[i],
      })),
      card: { w: Math.round(G.cw), h: Math.round(G.ch), cols: G.cols, rows: G.rows },
      up: this.board.up.slice(), tries: this.board.tries, flips: this.board.flips, found: this.board.pairsFound,
      hugging: !!this.hug, earned: this.earned, selected: this.selected,
      example: this.dl.example, row: this.row.length,
      coach: this.coach.busy, lesson: this.lesson, taught: save.taught.includes(TAUGHT), note: this.note,
      size: { w: this.w, h: this.h },
      buttons: this.hits.map(b => ({ id: b.id, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: Math.round(b.w), h: Math.round(b.h) })),
    };
  }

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

  private grid(): Grid { return grid(this.dl.cards.length, this.w, this.h, this.u()); }

  /** The band at the top: the example pair on the left where there is one, then the found row. */
  private band(): { exX: number; exW: number; rowX: number; rowW: number; y: number; cw: number } {
    const u = this.u();
    const cw = Math.min(30 * u, 40);
    const y = 10 * u;
    const exW = this.dl.example ? cw * 2.7 + 12 * u : 0;
    const rowX = 12 * u + exW;
    return { exX: 12 * u, exW, rowX, rowW: Math.max(0, this.w - TOP_RIGHT_KEEP - rowX), y, cw };
  }

  private slotAt(k: number, n: number): Pt {
    const B = this.band();
    const step = Math.min(B.cw * 0.9, B.rowW / Math.max(1, n));
    return { x: B.rowX + k * step + B.cw / 2, y: B.y + B.cw / 0.8 / 2 };
  }

  // ---------- levels and rounds ----------

  private unlocked(i: number): boolean { return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed; }

  private start(i: number): void {
    this.levelIndex = clamp(i, 0, LEVELS.length - 1);
    this.easyRound = 0;
    this.level = this.easy ? SIMPLE_ROUNDS[0] : LEVELS[this.levelIndex];
    this.earned = 0;
    this.phase = 'play'; this.cardPop = 0;
    this.newBoard();
  }

  private newBoard(): void {
    this.attempt++;
    this.dl = deal(this.level, rngFor(this.level, this.attempt + Math.floor(Math.random() * 1e6)));
    this.board = newBoard(this.dl);
    const n = this.dl.cards.length;
    const open = !!this.level.open;
    this.turnV = Array.from({ length: n }, () => (open ? 1 : 0));
    this.gone = Array.from({ length: n }, () => false);
    this.missT = -1; this.hug = null; this.flying = []; this.row = []; this.endT = -1; this.wobble = {};
    this.selected = -1; this.drag = null;
    this.ps.clear();
    this.say(line(open ? 'open' : this.level.kind === 'young' ? 'young' : this.level.kind === 'food' ? 'food' : 'ask'));
    // the first two taps are shown once, ever, on whichever board comes first
    // and the youngest, who first brought open cards together, are shown the two taps once too
    const easyTaps = this.easy && !this.level.open && !this.shownTaps;
    if (!save.taught.includes(TAUGHT) || easyTaps) {
      if (easyTaps) this.shownTaps = true;
      this.coach.start(this.lessonBeats(), false);
      this.lesson = this.coach.busy;
    } else {
      this.coach.finish(); this.lesson = false;
    }
  }

  private taught(): void {
    this.lesson = false;
    if (!save.taught.includes(TAUGHT)) { save.taught.push(TAUGHT); persist(); }
  }

  private cardSpot(i: number): Rect | null {
    if (i < 0 || i >= this.dl.cards.length || this.gone[i]) return null;
    const r = this.grid().cards[i];
    return { x: r.x - 4, y: r.y - 4, w: r.w + 8, h: r.h + 8 };
  }

  /**
   * The lesson. Face down: the hand taps a card, waits for the child to tap, then taps the one that
   * belongs with whatever is up. Face up (the youngest): the hand drags one card onto its twin.
   */
  private lessonBeats(): Beat[] {
    const first = (): number => this.board.found.findIndex(f => !f);
    if (this.level.open) {
      return [{
        act: 'drag', at: () => this.cardSpot(first()), to: () => this.cardSpot(twinOf(this.dl, first())),
        say: 'Bring two the same together.', sayNl: 'Breng twee dezelfde bij elkaar.',
      }];
    }
    return [
      { act: 'tap', at: () => this.cardSpot(this.board.up[0] ?? first()), say: 'Tap a card.', sayNl: 'Tik een kaartje.' },
      {
        act: 'tap', at: () => { const a = this.board.up[0] ?? first(); return this.cardSpot(twinOf(this.dl, a)); },
        say: 'Tap a second one.', sayNl: 'Tik een tweede.',
      },
    ];
  }

  /** The hand when a child is stuck: see `hintFor`. */
  private stuckBeat(): Beat | null {
    const h = hintFor(this.board);
    if (!h.length) return null;
    if (this.level.open) {
      return { act: 'drag', at: () => this.cardSpot(h[0]), to: () => this.cardSpot(twinOf(this.dl, h[0])), say: 'Bring two the same together.', sayNl: 'Breng twee dezelfde bij elkaar.' };
    }
    const i = this.board.up.length === 1 ? h[1] : h[0];
    return { act: 'tap', at: () => this.cardSpot(i), say: 'Tap a card.', sayNl: 'Tik een kaartje.' };
  }

  private finishBoard(): void {
    if (this.easy && this.easyRound === 0) {
      this.easyRound = 1;
      this.level = SIMPLE_ROUNDS[1];
      this.newBoard();
      return;
    }
    this.phase = 'won'; this.cardPop = 0;
    this.earned = this.easy ? 3 : starsFor(this.board.tries, this.dl.pairs.length);
    if (!this.easy) recordLevelResult(saveKey(this.level), this.board.tries, this.earned, true);
    sfx.complete();
    this.say(line('done'));
  }

  // ---------- turning ----------

  private tapCard(i: number): void {
    if (this.level.open) { this.tapOpen(i); return; }
    const had = this.board.up.length;
    const res = turn(this.board, i);
    if (res.kind === 'ignored') return;
    if (had >= 2) { sfx.back(); this.missT = -1; }
    sfx.flip();
    if (res.kind === 'match') this.found(res.a, res.b);
    else if (res.kind === 'miss') { this.missT = 0; this.coach.trouble('wrong'); this.say(line('miss')); }
  }

  private tapOpen(i: number): void {
    if (this.board.found[i]) return;
    if (this.selected < 0 || this.selected === i) { this.selected = this.selected === i ? -1 : i; sfx.tap(); return; }
    const a = this.selected;
    this.selected = -1;
    if (bring(this.board, a, i)) this.found(a, i);
    else { this.wobble[i] = 0.5; this.wobble[a] = 0.5; sfx.back(); this.coach.trouble('wrong'); this.selected = i; }
  }

  private found(a: number, b: number): void {
    this.hug = { a, b, t: 0 };
    sfx.pair();
    this.say(line('pair'));
    const G = this.grid();
    const ra = G.cards[a], rb = G.cards[b];
    const mx = (ra.x + rb.x + ra.w) / 2, my = (ra.y + rb.y + ra.h) / 2;
    this.ps.spawn('heart', mx, my, 4, { colour: '#ff8aa0', speed: 70 * this.u(), size: 9 * this.u(), max: 1 });
    this.ps.spawn('spark', mx, my, 12, { colour: '#ffe28a', speed: 140 * this.u(), size: 6 * this.u(), max: 0.8 });
  }

  /** Where a hugging card is drawn: the two slide towards each other until they touch. */
  private hugRect(i: number): Rect {
    const G = this.grid();
    const r = G.cards[i];
    const hg = this.hug;
    if (!hg || (i !== hg.a && i !== hg.b)) return r;
    const o = G.cards[i === hg.a ? hg.b : hg.a];
    // the middle between the two, and each card's place beside it, a little overlapping: a hug
    const mx = (r.x + o.x) / 2 + r.w / 2, my = (r.y + o.y) / 2;
    const left = r.x < o.x || (r.x === o.x && i === hg.a);
    const tx = clamp(left ? mx - r.w * 0.8 : mx - r.w * 0.2, 4, this.w - r.w - 4);
    const k = easeInOut(clamp(hg.t / 0.35, 0, 1));
    return { x: r.x + (tx - r.x) * k, y: r.y + (my - r.y) * k, w: r.w, h: r.h };
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    this.coach.update(dt);
    if (this.lesson && !this.coach.busy) this.taught();
    for (const k of Object.keys(this.wobble)) { const n = Number(k); this.wobble[n] = Math.max(0, this.wobble[n] - dt); }
    if (this.phase !== 'play') return;

    const open = !!this.level.open;
    this.turnV = this.turnV.map((v, i) => {
      const want = open || this.board.found[i] || this.board.up.includes(i) ? 1 : 0;
      return want > v ? Math.min(want, v + dt * 5) : Math.max(want, v - dt * 4);
    });

    if (this.missT >= 0) {
      this.missT += dt;
      if (this.missT >= SHOW_MISS) { settle(this.board); this.missT = -1; sfx.back(); }
    }

    if (this.hug) {
      this.hug.t += dt;
      if (this.hug.t >= HUG_SECS) {
        const { a, b } = this.hug;
        const r = this.hugRect(a), r2 = this.hugRect(b);
        this.gone[a] = this.gone[b] = true;
        this.flying.push({ face: this.dl.cards[a].face, from: { x: (r.x + r2.x + r2.w) / 2, y: r.y + r.h / 2 }, t: 0, slot: this.row.length + this.flying.length });
        this.hug = null;
        sfx.away();
      }
    }
    for (const f of this.flying) f.t += dt;
    for (const f of this.flying.filter(f => f.t >= FLY_SECS)) this.row.push(f.face);
    this.flying = this.flying.filter(f => f.t < FLY_SECS);

    if (this.board.found.every(Boolean) && !this.hug && !this.flying.length) {
      if (this.endT < 0) this.endT = 0;
      this.endT += dt;
      if (this.endT >= END_AFTER) this.finishBoard();
      return;
    }
    if (!this.drag && !this.hug && !this.coach.busy && this.missT < 0) {
      this.coach.trouble('idle', dt);
      this.coach.offer(this.stuckBeat());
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
    // a touch while the hand is showing is the child starting to play, which is the point: the
    // lesson moves on and the touch still counts
    if (this.coach.busy && this.coach.did()) this.taught();
    this.coach.played();
    const id = this.hitAt(p);
    if (!id) { this.selected = -1; return; }
    this.held0 = id;
    if (this.phase === 'levels') {
      if (id.startsWith('level:')) {
        const i = Number(id.slice(6));
        if (this.unlocked(i)) { sfx.tap(); this.start(i); } else { sfx.back(); this.nudgeAt = this.t; }
      }
      return;
    }
    if (this.phase === 'won') {
      if (id === 'retry') { sfx.tap(); this.start(this.levelIndex); }
      else if (id === 'next') { sfx.tap(); this.start(Math.min(LEVELS.length - 1, this.levelIndex + 1)); }
      else if (id === 'levels') { sfx.tap(); this.phase = 'levels'; this.cardPop = 0; }
      return;
    }
    if (!id.startsWith('card:')) return;
    const i = Number(id.slice(5));
    if (this.level.open) {
      this.drag = { i, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false };
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has none */ }
      return;
    }
    this.tapCard(i);
  }

  private onMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    const p = this.at(e);
    d.x = p.x; d.y = p.y;
    if (Math.hypot(p.x - d.x0, p.y - d.y0) > TAP_WOBBLE) { d.moved = true; this.selected = -1; }
    this.coach.played();
  }

  private onUp(e: PointerEvent): void {
    this.held0 = null;
    const d = this.drag;
    this.drag = null;
    if (!d || this.phase !== 'play' || this.board.found[d.i]) return;
    if (!d.moved) { this.tapOpen(d.i); return; }
    // dropped on another card: bring the two together; anywhere else it slides back
    const p = this.at(e);
    const G = this.grid();
    const target = G.cards.findIndex((r, k) => k !== d.i && !this.gone[k] && !this.board.found[k]
      && p.x >= r.x - 6 && p.x <= r.x + r.w + 6 && p.y >= r.y - 6 && p.y <= r.y + r.h + 6);
    if (target < 0) return;
    if (bring(this.board, d.i, target)) this.found(d.i, target);
    else { this.wobble[target] = 0.5; sfx.back(); this.coach.trouble('wrong'); }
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
    paintTable(ctx, this.w, this.h);
    const G = this.grid();
    this.drawBand();

    const hg = this.hug;
    const order = this.dl.cards.map((_, i) => i).filter(i => !this.gone[i] && !(this.drag?.moved && this.drag.i === i));
    // the hugging pair on top of the rest
    order.sort((a, b) => (hg && (a === hg.a || a === hg.b) ? 1 : 0) - (hg && (b === hg.a || b === hg.b) ? 1 : 0));
    for (const i of order) {
      const r = hg && (i === hg.a || i === hg.b) ? this.hugRect(i) : G.cards[i];
      const wob = this.wobble[i] ?? 0;
      const x = r.x + Math.sin(this.t * 40) * wob * r.w * 0.08;
      const hop = hg && (i === hg.a || i === hg.b) ? Math.abs(Math.sin(clamp(hg.t / HUG_SECS, 0, 1) * Math.PI * 2)) : 0;
      const sel = i === this.selected;
      const glow = sel ? 0.6 + 0.4 * Math.sin(this.t * 6) : hg && (i === hg.a || i === hg.b) ? 1 : 0;
      paintCard(ctx, x, r.y, r.w, r.h, this.dl.cards[i].face, this.turnV[i] ?? 0, this.t, i, { lift: sel ? 1 : 0, glow, hop });
      if (!this.board.found[i]) this.hits.push({ id: `card:${i}`, x: G.cards[i].x, y: G.cards[i].y, w: G.cards[i].w, h: G.cards[i].h });
    }

    // pairs on their way to the row at the top
    for (const f of this.flying) {
      const k = easeInOut(clamp(f.t / FLY_SECS, 0, 1));
      const to = this.slotAt(f.slot, this.dl.pairs.length);
      const B = this.band();
      const s = G.cw + (B.cw - G.cw) * k;
      const x = f.from.x + (to.x - f.from.x) * k, y = f.from.y + (to.y - f.from.y) * k - Math.sin(k * Math.PI) * 30 * u;
      paintCard(ctx, x - s / 2, y - s / 0.8 / 2, s, s / 0.8, f.face, 1, this.t, 0);
    }

    this.ps.draw(ctx);

    const d = this.drag;
    if (d && d.moved) {
      const r = G.cards[d.i];
      paintCard(ctx, d.x - r.w / 2, d.y - r.h * 0.6, r.w, r.h, this.dl.cards[d.i].face, 1, this.t, d.i, { lift: 1 });
    }
    this.coach.draw(ctx, this.w, this.h, u, NL(), (wt, sz) => this.font(wt, sz));
  }

  /** The example pair (on the levels of pairs that belong together) and the row of found pairs. */
  private drawBand(): void {
    const ctx = this.ctx, u = this.u();
    const B = this.band();
    const ex = this.dl.example;
    if (ex) {
      const ch = B.cw / 0.8;
      glassPanel(ctx, B.exX - 6 * u, B.y - 5 * u, B.cw * 2.7 + 12 * u, ch + 10 * u, 10 * u, 0.55);
      paintExample(ctx, B.exX, B.y, B.cw, ex.a, ex.b, this.t);
    }
    const n = this.dl.pairs.length;
    for (let k = 0; k < n; k++) {
      const s = this.slotAt(k, n);
      if (k < this.row.length) {
        paintCard(ctx, s.x - B.cw / 2, s.y - B.cw / 0.8 / 2, B.cw, B.cw / 0.8, this.row[k], 1, this.t, k);
      } else {
        // an empty place for each pair still to find: the count, without a number
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1.5, 2 * u);
        ctx.setLineDash([4 * u, 3 * u]);
        ctx.beginPath(); ctx.roundRect(s.x - B.cw * 0.4, s.y - B.cw * 0.5, B.cw * 0.8, B.cw, 5 * u); ctx.stroke();
        ctx.restore();
      }
    }
  }

  private button(id: string, label: string, icon: 'retry' | 'next' | 'levels', x: number, y: number, bw: number, bh: number, tone: string, ink: string): void {
    const ctx = this.ctx, u = this.u();
    const face = chunkyButton(ctx, x, y, bw, bh, { tone, pressed: this.held0 === id });
    paintIcon(ctx, icon, x + bw / 2, face.y + bh * 0.36, 13 * u, ink);
    ctx.fillStyle = ink; ctx.font = this.font('900', 12.5); ctx.textAlign = 'center';
    ctx.fillText(label, x + bw / 2, face.y + bh * 0.82, bw - 10 * u);
    this.hits.push({ id, x, y, w: bw, h: bh });
  }

  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    ctx.fillStyle = 'rgba(20, 40, 24, 0.45)'; ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(360 * u, this.w - 28 * u), ch = Math.min((this.easy ? 220 : 280) * u, this.h - 20 * u);
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.textAlign = 'center';
    heading(ctx, T('Every pair found', 'Alle paren gevonden'), this.w / 2, y + 40 * u, this.font('900', 19), '#1f3a24');
    // the pairs themselves, small, in a row
    const n = this.row.length, step = Math.min(34 * u, (cw - 30 * u) / Math.max(1, n));
    const mw = Math.min(28 * u, step * 0.95);
    this.row.forEach((f, i) => paintCard(ctx, this.w / 2 + (i - (n - 1) / 2) * step - mw / 2, y + 58 * u, mw, mw / 0.8, f, 1, this.t, i));
    if (!this.easy) {
      for (let i = 0; i < 3; i++) {
        const shown = clamp(this.cardPop * 1.6 - i * 0.25, 0, 1);
        drawStarGem(ctx, this.w / 2 + (i - 1) * 40 * u, y + 130 * u, 16 * u, i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
      }
    }
    ctx.restore();
    // the buttons are not part of the pop, so a tap lands where it is drawn
    this.hits = [];
    const bh = 64 * u, by = y + ch - bh - 18 * u;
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
    if (more) { this.button('next', T('Next', 'Volgende'), 'next', bx, by, bw, bh, '#fdfbf6', '#1f3a24'); bx += bw + gap; }
    this.button('levels', T('All levels', 'Alle niveaus'), 'levels', bx, by, bw, bh, '#fdfbf6', '#1f3a24');
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u();
    paintTable(ctx, this.w, this.h);
    ctx.textAlign = 'center';
    heading(ctx, T('Find the Pair', 'Zoek de twee'), this.w / 2, 44 * u, this.font('900', 25), '#1f3a24');
    ctx.fillStyle = 'rgba(31,58,36,0.78)'; ctx.font = this.font('700', 12.5);
    ctx.fillText(line('levels'), this.w / 2, 66 * u, this.w - 140 * u);
    // in units, like the cards: counted in pixels, an iPad got four columns of cards drawn twice
    // as large, and every name on them was pressed flat
    const cols = this.w >= 700 * u ? 4 : this.w > 520 * u ? 3 : 2;
    const pad = 10 * u;
    const cw = Math.min(250 * u, (this.w - 24 * u - (cols - 1) * pad) / cols);
    const chh = 96 * u;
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
      ctx.shadowColor = 'rgba(20,50,30,0.25)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = open ? '#fffaf0' : '#e6e9e0';
      ctx.beginPath(); ctx.roundRect(x, y, cw, chh, 16 * u); ctx.fill();
      ctx.restore();
      ctx.fillStyle = open ? '#3f8f5a' : '#a9b3a6';
      ctx.beginPath(); ctx.arc(x + 20 * u, y + 20 * u, 13 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = this.font('900', 14); ctx.textAlign = 'center';
      ctx.fillText(String(L.id), x + 20 * u, y + 25 * u);
      ctx.textAlign = 'left'; ctx.fillStyle = open ? '#1f3a24' : 'rgba(31,58,36,0.55)';
      ctx.font = this.font('900', 13);
      fitText(ctx, NL() ? L.nameNl : L.name, x + 40 * u, y + 25 * u, cw - 48 * u);
      this.drawSample(L, x + 12 * u, y + 38 * u, cw - 24 * u, open);
      for (let s = 0; s < 3; s++) drawStarGem(ctx, x + cw - 14 * u - (2 - s) * 17 * u, y + chh - 12 * u, 7 * u, s < p.stars);
      if (!open) this.drawLock(x + 18 * u, y + chh - 14 * u, 7 * u);
      ctx.restore();
      this.hits.push({
        id: `level:${i}`, x: this.w / 2 + (x - this.w / 2) * squeeze, y: listTop + (y - listTop) * squeeze, w: cw * squeeze, h: chh * squeeze,
      });
    });
    ctx.restore();
    ctx.textAlign = 'left';
  }

  /**
   * The picture on a level's card: one pair of the kind the level asks for, and a little card back
   * for every pair, so "more cards" can be seen without reading a number.
   */
  private drawSample(L: Level, x: number, y: number, w: number, open: boolean): void {
    const ctx = this.ctx, u = this.u();
    const mw = 22 * u;
    ctx.save();
    if (!open) ctx.globalAlpha = 0.5;
    const ex = L.kind === 'young' ? { a: 'a:duck', b: 'b:duck' } : L.kind === 'food' ? { a: 'a:dog', b: 'e:bone' } : { a: L.pool[0], b: L.pool[0] };
    const used = paintExample(ctx, x, y, mw, ex.a, ex.b, 0);
    const bx = x + used + 6 * u;
    const bw = 13 * u, step = Math.min(bw + 2 * u, (w - used - 6 * u - bw) / Math.max(1, L.pairs - 1));
    for (let k = 0; k < L.pairs; k++) paintCard(ctx, bx + k * step, y + 5 * u, bw, bw / 0.8, 'a:cow', 0, 0, k);
    ctx.restore();
  }

  private drawLock(x: number, y: number, s: number): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = '#7d8a79'; ctx.fillStyle = '#7d8a79'; ctx.lineWidth = s * 0.3;
    ctx.beginPath(); ctx.arc(x, y - s * 0.2, s * 0.55, Math.PI, 0); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(x - s * 0.85, y - s * 0.2, s * 1.7, s * 1.3, s * 0.25); ctx.fill();
    ctx.restore();
  }
}
