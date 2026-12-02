/**
 * Vormpuzzel - a silhouette filled with loose shapes, like a tangram.
 *
 * A dark shape lies on a sheet of paper (a house, a boat, a cat); the loose pieces lie beside it.
 * Drag a piece onto the shape: near a free place of its own shape and stand it clicks in with a
 * small spark, anywhere else it slides softly back. When the shape is full it takes its colours and
 * becomes the thing itself: the boat sails off, the cat blinks, the rocket goes up.
 *
 * The ladder (model.ts `LEVELS`): first the pieces arrive the right way up with every place drawn
 * in the silhouette; then only the outside edge; then pieces that have to be turned by a tap; then
 * a parallelogram that has to be mirrored too; and last the seven pieces of a real tangram in a
 * silhouette with no lines. For two and three (`src/platform/who.ts`) there is one puzzle set of
 * three or four big plain shapes with holes that show their shape, and anything near its hole
 * slides in: nothing to turn and nothing to get wrong.
 *
 * Quiet (rule 6 in CLAUDE.md): nothing here is said. A hand shows the first move once (drag, and
 * on the levels that have them, the turn and the mirror), and comes back after STUCK_SECONDS of
 * nothing; after STUCK_WRONGS pieces that went back, the right place of one lights up. `say()`
 * keeps the line for Suri's bubble in the corner, for a grown-up who wants to read it.
 *
 * It practises seeing a shape inside a shape and turning a shape in the mind. Rules: ./model.ts.
 * Drawing: ./paint.ts. Sound: ./vormpuzzelsfx.ts.
 */

import { clamp, TAU } from '../../util/math';
import { safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import {
  bleedEdges, chunkyButton, drawStar as drawStarGem, easeInCubic, easeInOut, easeOutBack, glassPanel, handCursor, heading, hexA, mix, Particles,
} from '../../render/look';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';
import { simpleNow } from '../../platform/who';
import {
  boundsOf, dealPieces, fitFor, GLOW_SECS, layoutFor, LEVELS, LINE_DONE, LINE_DRAG, LINE_FLIP, LINE_LEVELS, LINE_TURN, lockedLine, mirrored,
  needsMirror, placeFor, reachable, rngFor, sameStand, SIMPLE_LEVEL, slotsOf, starsFor, STUCK_SECONDS, STUCK_WRONGS, THING_NAMES, turned,
  type Layout, type Level, type Piece, type Puzzle, type Slot,
} from './model';
import {
  drawBoard, drawDetails, drawPiece, drawSilhouette, drawSlotGlow, iconAgain, iconGrid, iconLock, iconMirror, iconNext, iconTurn, KIND_COLOUR,
} from './paint';
import { vormSfx as sfx } from './vormpuzzelsfx';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'play' | 'alive' | 'won';
type DemoKind = 'drag' | 'turn' | 'flip';

interface Hit { id: string; x: number; y: number; w: number; h: number }
/** What is drawn of a piece, eased toward where it belongs. */
interface Disp { x: number; y: number; scale: number; ang: number; goalAng: number; flipT: number; rate: number; wiggle: number; nudge: number; pop: number }
interface Drag { i: number; x: number; y: number; sx: number; sy: number; moved: boolean }
interface Demo { kind: DemoKind; piece: number; slot: number; t: number; first: boolean }

const saveKey = (l: Level): string => `vormpuzzel:${l.id}`;
const lineOf = (l: Level): string => (NL() ? l.lineNl : l.line);
const pick = (o: { en: string; nl: string }): string => (NL() ? o.nl : o.en);

/** How far a finger may wander and still be a tap on a piece rather than a drag. */
const TAP_WOBBLE = 10;
/** Seconds the finished picture lives before the next puzzle comes. A look, not a rule. */
const ALIVE_SECS = 3.8;
/** One loop of the hand's demonstration. */
const DEMO_LOOP = 2.4;
/** A hint the child did not need any more goes after this many loops. */
const DEMO_LOOPS = 3;
const LOCK_SHAKE = 0.5;
const LOCK_POINT = 2.4;
/** The keys in `save.taught`: the hand shows each move once, ever. */
const TAUGHT: Record<DemoKind, string> = { drag: 'vormpuzzel', turn: 'vormpuzzel.turn', flip: 'vormpuzzel.flip' };

export class Vormpuzzel {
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

  private phase: Phase = 'levels';
  private phaseT = 0;
  private levelIndex = 0;
  private level: Level = LEVELS[0];
  private attempt = 0;
  private rng: () => number = Math.random;
  private index = 0;
  private puzzle: Puzzle = LEVELS[0].puzzles[0];
  private slots: Slot[] = [];
  private pieces: Piece[] = [];
  private disp: Disp[] = [];
  private filled: boolean[] = [];
  private drag: Drag | null = null;
  private lay: Layout | null = null;

  private idle = 0;
  private wrongs = 0;
  private helped = false;
  private clean = 0;
  private earned = 0;
  private glow: { slot: number; t: number } | null = null;
  private demo: Demo | null = null;
  /** the hand's first lesson waits a breath after a puzzle opens */
  private demoIn = -1;

  private hits: Hit[] = [];
  private held: string | null = null;
  private ps = new Particles();
  private cardPop = 0;
  private lockTap: { i: number; t: number } | null = null;
  private note = '';
  /** For two and three: one set of big holes, no menu, no stars and nothing written down. */
  private easy = simpleNow();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', e => this.onUp(e));
    canvas.addEventListener('pointercancel', () => this.cancelDrag());
    (window as unknown as { __vormpuzzel?: Vormpuzzel }).__vormpuzzel = this;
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
    else this.say(pick(LINE_LEVELS));
  }

  destroy(): void { cancelAnimationFrame(this.raf); }

  canBack(): boolean { return this.phase !== 'levels' && !this.easy; }
  back(): void {
    if (this.easy || this.phase === 'levels') return;
    this.phase = 'levels'; this.cardPop = 0; this.drag = null; this.demo = null; this.glow = null;
    this.ps.clear();
    this.say(pick(LINE_LEVELS));
  }

  /** The line for Suri's bubble: what to do now. */
  spoken(): string { return this.note; }

  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    const L = this.lay;
    return {
      phase: this.phase, easy: this.easy, level: this.level.id, puzzle: this.puzzle.id, index: this.index, count: this.level.puzzles.length,
      turn: this.level.turn, mirror: this.level.mirror, lines: this.level.lines,
      wrongs: this.wrongs, idle: Math.round(this.idle * 10) / 10, helped: this.helped, clean: this.clean, earned: this.earned,
      glow: this.glow ? this.glow.slot : -1, demo: this.demo ? { kind: this.demo.kind, piece: this.demo.piece, slot: this.demo.slot } : null,
      pieces: this.pieces.map((pc, i) => ({
        i, kind: pc.kind, rot: pc.rot, flip: pc.flip, slot: pc.slot,
        x: Math.round(this.disp[i]?.x ?? 0), y: Math.round(this.disp[i]?.y ?? 0),
        home: L && pc.slot < 0 ? { x: Math.round(L.cells[i].x + L.cells[i].w / 2), y: Math.round(L.cells[i].y + L.cells[i].h / 2) } : null,
      })),
      slots: L ? this.slots.map((s, i) => ({ i, kind: s.kind, rot: s.rot, flip: s.flip, filled: this.filled[i], x: Math.round(L.ox + s.x * L.scale), y: Math.round(L.oy + s.y * L.scale) })) : [],
      note: this.note,
      buttons: this.hits.map(h => ({ id: h.id, x: Math.round(h.x + h.w / 2), y: Math.round(h.y + h.h / 2) })),
    };
  }

  /** For tests and the audit: put every loose piece in a place of its own. */
  debugSolve(): void {
    if (this.phase !== 'play') return;
    for (let i = 0; i < this.pieces.length; i++) {
      const pc = this.pieces[i];
      if (pc.slot >= 0) continue;
      const s = this.slots.findIndex((sl, k) => !this.filled[k] && sl.kind === pc.kind);
      if (s >= 0) { pc.rot = this.slots[s].rot; pc.flip = this.slots[s].flip; this.place(i, s); }
    }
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
    if (this.slots.length) { this.lay = layoutFor(this.w, this.h, this.slots, this.u()); this.snapDisp(); }
  }

  /** Where a piece belongs on the screen right now: its place, its cell, or under the finger. */
  private goal(i: number): { x: number; y: number; scale: number } {
    const L = this.lay!;
    const pc = this.pieces[i];
    if (pc.slot >= 0) { const s = this.slots[pc.slot]; return { x: L.ox + s.x * L.scale, y: L.oy + s.y * L.scale, scale: L.scale }; }
    if (this.drag && this.drag.i === i && this.drag.moved) return { x: this.drag.x, y: this.drag.y - this.lift(), scale: L.scale };
    const c = L.cells[i];
    return { x: c.x + c.w / 2, y: c.y + c.h / 2, scale: L.trayScale };
  }

  /** A piece in the hand rides a little above the finger, so the finger does not hide where it lands. */
  private lift(): number { return Math.min(34 * this.u(), this.lay!.scale * 0.5); }

  private snapDisp(): void {
    this.disp.forEach((d, i) => { const g = this.goal(i); d.x = g.x; d.y = g.y; d.scale = g.scale; });
  }

  // ---------- levels and puzzles ----------

  private unlocked(i: number): boolean { return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed; }
  private firstUnfinished(): number {
    const i = LEVELS.findIndex(l => !levelProgress(saveKey(l)).completed);
    return i < 0 ? LEVELS.length - 1 : i;
  }

  private start(i: number): void {
    this.levelIndex = clamp(i, 0, LEVELS.length - 1);
    this.level = this.easy ? SIMPLE_LEVEL : LEVELS[this.levelIndex];
    this.attempt++;
    this.rng = rngFor(this.level, this.attempt);
    this.index = 0; this.clean = 0; this.earned = 0;
    this.ps.clear();
    this.loadPuzzle();
  }

  private loadPuzzle(): void {
    this.puzzle = this.level.puzzles[this.index];
    this.slots = slotsOf(this.puzzle);
    this.pieces = dealPieces(this.slots, this.level, this.rng);
    this.filled = this.slots.map(() => false);
    this.lay = layoutFor(this.w, this.h, this.slots, this.u());
    this.disp = this.pieces.map((pc, i) => {
      const c = this.lay!.cells[i];
      const a = pc.rot * Math.PI / 4;
      return { x: c.x + c.w / 2, y: c.y + c.h / 2, scale: this.lay!.trayScale, ang: a, goalAng: a, flipT: 1, rate: 14, wiggle: 0, nudge: 0, pop: 0 };
    });
    this.phase = 'play'; this.phaseT = 0;
    this.drag = null; this.glow = null; this.demo = null;
    this.idle = 0; this.wrongs = 0; this.helped = false;
    // the hand's lesson: the newest move this level has that has not been shown yet
    this.demoIn = this.firstLesson() ? 0.9 : -1;
    this.say(this.instruction());
  }

  private instruction(): string {
    if (this.level.mirror) return `${pick(LINE_TURN)} ${pick(LINE_FLIP)}`;
    if (this.level.turn) return pick(LINE_TURN);
    return this.easy ? lineOf(this.level) : pick(LINE_DRAG);
  }

  private taught(k: DemoKind): boolean { return save.taught.includes(TAUGHT[k]); }
  private learnt(k: DemoKind): void {
    if (this.easy) return;   // a toddler's play writes nothing down; the hand simply comes back next time
    if (!this.taught(k)) { save.taught.push(TAUGHT[k]); persist(); }
  }

  private firstLesson(): DemoKind | null {
    if (this.easy) return this.index === 0 ? 'drag' : null;
    if (this.level.mirror && !this.taught('flip') && this.pieces.some(pc => needsMirror(pc.kind))) return 'flip';
    if (this.level.turn && !this.taught('turn')) return 'turn';
    if (!this.taught('drag')) return 'drag';
    return null;
  }

  /** A demonstration of `kind`, about a piece it applies to; null when no piece needs it. */
  private demoFor(kind: DemoKind | null, first: boolean): Demo | null {
    const loose = this.pieces.map((pc, i) => ({ pc, i })).filter(({ pc }) => pc.slot < 0);
    if (!loose.length) return null;
    const ready = (pc: Piece): number => {
      const s = placeFor(pc, this.slots, this.filled);
      return s >= 0 && sameStand(pc.kind, pc.rot, pc.flip, this.slots[s].rot, this.slots[s].flip) ? s : -1;
    };
    // would a tap of turning (without the mirror) bring it in?
    const turnable = (pc: Piece): boolean => this.slots.some((s, k) => !this.filled[k] && reachable(pc, s, { ...this.level, mirror: false }));
    const pickDemo = (k: DemoKind): Demo | null => {
      for (const { pc, i } of loose) {
        if (k === 'drag' && ready(pc) >= 0) return { kind: k, piece: i, slot: ready(pc), t: 0, first };
        if (k === 'turn' && this.level.turn && ready(pc) < 0 && turnable(pc)) return { kind: k, piece: i, slot: placeFor(pc, this.slots, this.filled), t: 0, first };
        if (k === 'flip' && this.level.mirror && needsMirror(pc.kind) && !turnable(pc)) return { kind: k, piece: i, slot: placeFor(pc, this.slots, this.filled), t: 0, first };
      }
      return null;
    };
    if (kind) return pickDemo(kind);
    return pickDemo('drag') ?? pickDemo('turn') ?? pickDemo('flip');
  }

  private place(i: number, s: number): void {
    const pc = this.pieces[i], d = this.disp[i], sl = this.slots[s];
    if (this.level === SIMPLE_LEVEL || !sameStand(pc.kind, pc.rot, pc.flip, sl.rot, sl.flip)) {
      // the simple shape: it takes the hole's own turn as it slides in
      if (pc.flip !== sl.flip) d.flipT = 0;
      pc.rot = sl.rot; pc.flip = sl.flip;
      const want = sl.rot * Math.PI / 4;
      d.goalAng = want + Math.round((d.ang - want) / TAU) * TAU;
    }
    pc.slot = s;
    this.filled[s] = true;
    d.rate = 16; d.pop = 1;
    if (this.glow?.slot === s) this.glow = null;
    if (this.demo && (this.demo.piece === i || this.demo.slot === s)) this.demo = null;
    this.learnt('drag');
    this.wrongs = 0; this.idle = 0;
    sfx.snap();
    const L = this.lay!;
    this.ps.spawn('spark', L.ox + sl.x * L.scale, L.oy + sl.y * L.scale, 12, { colour: '#ffe9a8', speed: 150 * this.u(), size: 5 * this.u(), max: 0.6 });
    if (this.filled.every(Boolean)) {
      this.phase = 'alive'; this.phaseT = 0;
      if (!this.helped) this.clean++;
      this.demo = null; this.glow = null;
      this.say(NL() ? THING_NAMES[this.puzzle.thing].nl : THING_NAMES[this.puzzle.thing].en);
    }
  }

  private nextPuzzle(): void {
    this.index++;
    if (this.index < this.level.puzzles.length) { this.loadPuzzle(); return; }
    if (this.easy) this.earned = 3;
    else {
      this.earned = starsFor(this.clean, this.level.puzzles.length);
      recordLevelResult(saveKey(this.level), this.clean, this.earned, true);
    }
    this.phase = 'won'; this.phaseT = 0; this.cardPop = 0;
    sfx.complete();
    this.say(pick(LINE_DONE));
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.phaseT += dt;
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    if (this.glow) { this.glow.t += dt; if (this.glow.t > GLOW_SECS) this.glow = null; }
    if (this.phase !== 'play' && this.phase !== 'alive') return;
    if (!this.lay) return;

    for (let i = 0; i < this.disp.length; i++) {
      const d = this.disp[i], g = this.goal(i);
      const dragging = this.drag?.i === i && this.drag.moved;
      const k = Math.min(1, dt * (dragging ? 30 : d.rate));
      d.x += (g.x - d.x) * k; d.y += (g.y - d.y) * k;
      d.scale += (g.scale - d.scale) * Math.min(1, dt * 12);
      d.ang += (d.goalAng - d.ang) * Math.min(1, dt * 16);
      d.flipT = Math.min(1, d.flipT + dt * 4);
      d.wiggle = Math.max(0, d.wiggle - dt * 2);
      d.nudge = Math.max(0, d.nudge - dt * 0.7);
      d.pop = Math.max(0, d.pop - dt * 3);
      // a piece gliding back settles into its usual speed once home
      if (Math.hypot(g.x - d.x, g.y - d.y) < 1) d.rate = 14;
    }

    if (this.phase === 'alive') {
      if (this.phaseT > 0.3 && this.phaseT - dt <= 0.3) sfx.alive();
      this.aliveFx(dt);
      if (this.phaseT >= ALIVE_SECS) this.nextPuzzle();
      return;
    }

    if (this.demoIn >= 0) {
      this.demoIn -= dt;
      if (this.demoIn < 0) { this.demo = this.demoFor(this.firstLesson(), true); this.idle = 0; }
    }
    if (this.demo) {
      this.demo.t += dt;
      // the first lesson stays until the child touches something; a hint goes after a few loops
      if (!this.demo.first && this.demo.t > DEMO_LOOP * DEMO_LOOPS) { this.demo = null; this.idle = 0; }
      return;
    }
    if (this.drag) return;
    this.idle += dt;
    if (this.idle >= STUCK_SECONDS) {
      this.idle = 0;
      const d = this.demoFor(null, false);
      if (d) { this.demo = d; if (!this.easy) this.helped = true; sfx.hint(); }
    }
  }

  /** Smoke, bubbles, sparks: what the living picture gives off. */
  private aliveFx(dt: number): void {
    const L = this.lay!, t = this.phaseT;
    if (t < 0.9) return;
    const at = (x: number, y: number): { x: number; y: number } => {
      const o = this.aliveOffset();
      return { x: L.ox + x * L.scale + o.dx, y: L.oy + y * L.scale + o.dy };
    };
    const b = boundsOf(this.slots);
    const every = (rate: number): boolean => Math.floor(t * rate) !== Math.floor((t - dt) * rate);
    switch (this.puzzle.anim) {
      case 'smoke': if (every(5) && this.puzzle.from) { const q = at(...this.puzzle.from); this.ps.spawn('dust', q.x, q.y, 1, { colour: '#f4f4f4', speed: 30, size: 10 * this.u(), max: 1.6, grav: -40, spread: 0.6 }); } break;
      case 'fly': if (every(30) && this.puzzle.from) { const q = at(...this.puzzle.from); this.ps.spawn('spark', q.x, q.y, 2, { colour: Math.random() < 0.5 ? '#ffb347' : '#ffe08a', speed: 60, size: 6 * this.u(), max: 0.5, grav: 300, spread: 0.8 }); } break;
      case 'swim': if (every(4)) { const q = at(b.x0, (b.y0 + b.y1) / 2 - 0.3); this.ps.spawn('bubble', q.x, q.y, 1, { colour: '#cfefff', speed: 20, size: 6 * this.u(), max: 1.4 }); } break;
      case 'flap': if (every(6)) { const q = at((b.x0 + b.x1) / 2, b.y1); this.ps.spawn('leaf', q.x, q.y, 1, { colour: '#bfe0ff', speed: 30, size: 5 * this.u(), max: 1 }); } break;
      case 'blink': case 'sway': case 'flag': if (every(3)) { const q = at(b.x0 + Math.random() * (b.x1 - b.x0), b.y0); this.ps.spawn('spark', q.x, q.y, 1, { colour: '#ffe9a8', speed: 40, size: 5 * this.u(), max: 0.8 }); } break;
      default: break;
    }
  }

  /** How the finished picture moves: off to the side, up, or staying and swaying. */
  private aliveOffset(): { dx: number; dy: number; rot: number; sc: number } {
    const L = this.lay!, t = Math.max(0, this.phaseT - 0.9), u = this.u();
    const out = easeInCubic(clamp(t / 2.6, 0, 1));
    const far = this.w + this.h;
    switch (this.puzzle.anim) {
      case 'sail': return { dx: out * far * 0.7, dy: Math.sin(t * 4) * 3 * u, rot: Math.sin(t * 3) * 0.04, sc: 1 };
      case 'drive': return { dx: out * far * 0.8, dy: -Math.abs(Math.sin(t * 14)) * 2 * u, rot: 0, sc: 1 };
      case 'fly': return { dx: Math.sin(t * 30) * 1.5 * u * (1 - out), dy: -out * far * 0.8, rot: 0, sc: 1 };
      case 'swim': return { dx: -out * far * 0.7, dy: Math.sin(t * 5) * 6 * u, rot: Math.sin(t * 8) * 0.05, sc: 1 };
      case 'flap': return { dx: out * far * 0.35, dy: -out * far * 0.6 - Math.abs(Math.sin(t * 9)) * 8 * u * (1 - out), rot: Math.sin(t * 9) * 0.06, sc: 1 };
      case 'sway': return { dx: 0, dy: 0, rot: Math.sin(t * 3) * 0.05, sc: 1 };
      case 'blink': case 'smoke': case 'flag': return { dx: 0, dy: 0, rot: 0, sc: 1 + 0.03 * Math.sin(Math.min(t, 0.6) / 0.6 * Math.PI) };
      default: void L; return { dx: 0, dy: 0, rot: 0, sc: 1 };
    }
  }

  // ---------- input ----------

  private at(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left - this.sl, y: e.clientY - r.top - this.st };
  }

  private hitAt(p: { x: number; y: number }): string | null {
    for (const h of this.hits) if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) return h.id;
    return null;
  }

  private onDown(e: PointerEvent): void {
    unlockAudio();
    const p = this.at(e);
    const hit = this.hitAt(p);
    this.held = hit;
    this.idle = 0;
    if (this.phase === 'levels') {
      if (hit?.startsWith('level:')) {
        const i = Number(hit.slice(6));
        if (this.unlocked(i)) { sfx.tap(); this.start(i); }
        else { sfx.tap(); this.lockTap = { i, t: this.t }; this.say(lockedLine(i, NL())); }
      }
      return;
    }
    if (this.phase === 'won') {
      if (hit === 'retry') { sfx.tap(); this.start(this.levelIndex); }
      else if (hit === 'next') { sfx.tap(); this.start(this.levelIndex + 1); }
      else if (hit === 'levels') { sfx.tap(); this.back(); }
      return;
    }
    if (this.phase === 'alive') {
      // a child who has seen enough of the boat may tap on
      if (this.phaseT > 1.4) this.nextPuzzle();
      return;
    }
    // the first lesson is over at the first touch; the child is playing, which is the point
    if (this.demo?.first) this.demo = null;
    else if (this.demo && hit !== `piece:${this.demo.piece}` && hit !== `flip:${this.demo.piece}`) this.demo = null;
    this.demoIn = -1;
    if (hit?.startsWith('flip:')) { this.flip(Number(hit.slice(5))); return; }
    if (hit?.startsWith('piece:')) {
      const i = Number(hit.slice(6));
      this.drag = { i, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: false };
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has nothing to capture */ }
      sfx.pick();
    }
  }

  private onMove(e: PointerEvent): void {
    if (!this.drag) return;
    const p = this.at(e);
    this.drag.x = p.x; this.drag.y = p.y;
    if (!this.drag.moved && Math.hypot(p.x - this.drag.sx, p.y - this.drag.sy) > TAP_WOBBLE) {
      this.drag.moved = true;
      if (this.demo) this.demo = null;
    }
    this.idle = 0;
  }

  private cancelDrag(): void { this.drag = null; this.held = null; }

  private onUp(e: PointerEvent): void {
    this.held = null;
    const dr = this.drag;
    if (!dr || this.phase !== 'play') { this.drag = null; return; }
    this.drag = null;
    const p = this.at(e);
    if (!dr.moved) { this.tapPiece(dr.i); return; }
    const L = this.lay!, pc = this.pieces[dr.i], d = this.disp[dr.i];
    const cx = p.x, cy = p.y - this.lift();
    const ux = (cx - L.ox) / L.scale, uy = (cy - L.oy) / L.scale;
    const loose = this.level === SIMPLE_LEVEL;
    const fit = fitFor(pc, ux, uy, this.slots, this.filled, this.level.snap, loose);
    if (fit.slot >= 0) { this.place(dr.i, fit.slot); return; }
    // it goes back, softly
    d.rate = 6;
    sfx.back();
    const b = L.board;
    const overBoard = cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h;
    if (!overBoard) return;
    if (loose) {
      // nothing is wrong in the simple shape: the hole it belongs in simply lights up
      const s = placeFor(pc, this.slots, this.filled);
      if (s >= 0) this.glow = { slot: s, t: 0 };
      return;
    }
    if (fit.wrongStand) d.nudge = 1;   // its place was right there; the turn arrow says what is missing
    this.wrongs++;
    if (this.wrongs >= STUCK_WRONGS) {
      this.wrongs = 0;
      const s = placeFor(pc, this.slots, this.filled);
      if (s >= 0) { this.glow = { slot: s, t: 0 }; this.helped = true; sfx.hint(); }
    }
  }

  private tapPiece(i: number): void {
    const d = this.disp[i];
    if (!this.level.turn) {
      // nothing to turn: it gives a little shake, and in the simple shape its hole lights up
      d.wiggle = 1;
      sfx.tap();
      if (this.level === SIMPLE_LEVEL) { const s = placeFor(this.pieces[i], this.slots, this.filled); if (s >= 0) this.glow = { slot: s, t: 0 }; }
      return;
    }
    this.pieces[i] = turned(this.pieces[i], this.level);
    d.goalAng += this.level.turn * Math.PI / 4;
    sfx.turn();
    this.learnt('turn');
  }

  private flip(i: number): void {
    const pc = this.pieces[i];
    if (!this.level.mirror || !needsMirror(pc.kind) || pc.slot >= 0) return;
    const m = mirrored(pc.rot, pc.flip);
    this.pieces[i] = { ...pc, rot: m.rot, flip: m.flip };
    const d = this.disp[i];
    const want = m.rot * Math.PI / 4;
    d.ang = d.goalAng = want + Math.round((-d.ang - want) / TAU) * TAU;
    d.flipT = 0;
    sfx.flip();
    this.learnt('flip');
  }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    // the room, edge to edge under the notch as well
    const g = ctx.createLinearGradient(0, -this.st, 0, this.h + this.sb);
    g.addColorStop(0, '#bfe3f5'); g.addColorStop(1, '#eaf5e6');
    ctx.fillStyle = g;
    ctx.fillRect(-this.sl, -this.st, this.fullW, this.fullH);
    if (this.phase === 'levels') { this.drawLevels(); return; }
    this.drawPlay();
    if (this.phase === 'won') this.drawEnd();
  }

  private pieceColour(i: number): string {
    const pc = this.pieces[i];
    const base = KIND_COLOUR[pc.kind];
    if (this.phase !== 'alive' && this.phase !== 'won') return base;
    if (pc.slot < 0) return base;
    const k = this.phase === 'won' ? 1 : clamp(this.phaseT / 0.6, 0, 1);
    return mix(base, this.slots[pc.slot].colour, k);
  }

  private drawPlay(): void {
    const ctx = this.ctx, L = this.lay!, u = this.u();
    const B = L.board;
    drawBoard(ctx, B.x, B.y, B.w, B.h, 22 * u);
    const living = this.phase === 'alive' || this.phase === 'won';
    const o = this.phase === 'alive' ? this.aliveOffset() : { dx: 0, dy: 0, rot: 0, sc: 1 };
    const b = boundsOf(this.slots);
    const pcx = L.ox + ((b.x0 + b.x1) / 2) * L.scale, pcy = L.oy + ((b.y0 + b.y1) / 2) * L.scale;

    ctx.save();
    ctx.beginPath(); ctx.roundRect(B.x, B.y, B.w, B.h, 22 * u); ctx.clip();
    if (this.puzzle.anim === 'sail' && living) this.drawWater(B.x, L.oy + b.y1 * L.scale - 0.15 * L.scale, B.w, B.y + B.h);
    ctx.translate(pcx + o.dx, pcy + o.dy);
    if (this.puzzle.anim === 'sway') { ctx.translate(0, (b.y1 - (b.y0 + b.y1) / 2) * L.scale); ctx.rotate(o.rot); ctx.translate(0, -(b.y1 - (b.y0 + b.y1) / 2) * L.scale); }
    else ctx.rotate(o.rot);
    ctx.scale(o.sc, o.sc);
    ctx.translate(-pcx, -pcy);
    if (!living) drawSilhouette(ctx, this.slots, L.ox, L.oy, L.scale, this.level === SIMPLE_LEVEL ? 'holes' : this.level.lines ? 'lines' : 'plain');
    if (this.glow) drawSlotGlow(ctx, this.slots[this.glow.slot], L.ox, L.oy, L.scale, Math.min(1, (GLOW_SECS - this.glow.t) * 2), this.t);
    if (living && this.puzzle.anim === 'flag' && this.puzzle.from) this.drawFlag(L.ox + this.puzzle.from[0] * L.scale, L.oy + this.puzzle.from[1] * L.scale, L.scale);
    if (living && this.puzzle.anim === 'fly' && this.puzzle.from && this.phaseT > 0.9) this.drawFlame(L.ox + this.puzzle.from[0] * L.scale, L.oy + this.puzzle.from[1] * L.scale, L.scale);
    // the pieces in their places
    this.pieces.forEach((pc, i) => { if (pc.slot >= 0) this.drawOne(i, false); });
    if (living) {
      const t = this.phaseT;
      const blink = this.phase === 'won' ? 0 : this.puzzle.anim === 'blink'
        ? ((t > 1.2 && t < 1.38) || (t > 2.2 && t < 2.38) || (t > 2.6 && t < 2.78) ? 1 : 0)
        : (t > 2 && t < 2.16 ? 1 : 0);
      drawDetails(ctx, this.puzzle, L.ox, L.oy, L.scale, clamp((t - 0.35) / 0.4, 0, 1), blink, this.t);
    }
    ctx.restore();

    // the cells, and the loose pieces in them
    if (this.phase === 'play') {
      L.cells.forEach((c, i) => {
        if (this.pieces[i].slot >= 0) return;
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.roundRect(c.x + 4, c.y + 4, c.w - 8, c.h - 8, 16 * u); ctx.fill();
        ctx.restore();
        this.hits.push({ id: `piece:${i}`, x: c.x, y: c.y, w: c.w, h: c.h });
      });
      this.pieces.forEach((pc, i) => { if (pc.slot < 0 && this.drag?.i !== i) this.drawOne(i, true); });
      this.drawFlipButtons();
      if (this.drag) this.drawOne(this.drag.i, true);
    }
    this.ps.draw(ctx);
    if (this.demo && this.phase === 'play') this.drawDemo(this.demo);
    this.drawDots();
    if (living && this.phase === 'alive') this.drawName();
  }

  private drawOne(i: number, loose: boolean): void {
    const d = this.disp[i], pc = this.pieces[i];
    const squash = d.flipT < 1 ? -1 + 2 * easeInOut(d.flipT) : 1;
    const wig = d.wiggle > 0 ? Math.sin(d.wiggle * 26) * 0.12 * d.wiggle : 0;
    const lifting = this.drag?.i === i && this.drag.moved;
    const pop = 1 + 0.08 * Math.sin(d.pop * Math.PI);
    drawPiece(this.ctx, pc.kind, d.x, d.y, d.scale * pop, d.ang + wig, pc.flip ? -1 : 1, this.pieceColour(i), { lift: lifting ? 1 : loose ? 0.35 : 0 }, Math.abs(squash) < 0.04 ? 0.04 : squash);
    if (loose && d.nudge > 0 && this.level.turn) {
      // a piece that went back because it was the wrong way round: a turn arrow round it
      this.ctx.save();
      this.ctx.globalAlpha = Math.min(1, d.nudge * 2);
      iconTurn(this.ctx, d.x, d.y, Math.max(22 * this.u(), d.scale * 1.2), 'rgba(255, 196, 60, 0.95)', 5 * this.u());
      this.ctx.restore();
    }
  }

  private flipSpot(i: number): { x: number; y: number; r: number } {
    const c = this.lay!.cells[i], u = this.u();
    const r = 19 * u;
    return { x: c.x + c.w - r - 6, y: c.y + r + 6, r };
  }

  private drawFlipButtons(): void {
    if (!this.level.mirror) return;
    const ctx = this.ctx;
    this.pieces.forEach((pc, i) => {
      if (pc.slot >= 0 || !needsMirror(pc.kind)) return;
      const f = this.flipSpot(i);
      const pressed = this.held === `flip:${i}`;
      chunkyButton(ctx, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2, { tone: '#fdfbf6', pressed, radius: f.r });
      iconMirror(ctx, f.x, f.y + (pressed ? 3 : 0), f.r * 0.5, '#7a55b8');
      // hit first: the button lies over the corner of the piece's own cell
      this.hits.unshift({ id: `flip:${i}`, x: f.x - f.r - 4, y: f.y - f.r - 4, w: f.r * 2 + 8, h: f.r * 2 + 8 });
    });
  }

  /** The hand, doing one move: dragging a ghost of a piece to its place, tapping it to turn, tapping the mirror. */
  private drawDemo(dm: Demo): void {
    const ctx = this.ctx, L = this.lay!, u = this.u();
    const pc = this.pieces[dm.piece], d = this.disp[dm.piece];
    if (!pc || pc.slot >= 0) return;
    const ph = (dm.t % DEMO_LOOP) / DEMO_LOOP;
    const fade = Math.min(1, dm.t * 3);
    ctx.save();
    ctx.globalAlpha = fade;
    if (dm.kind === 'drag' && dm.slot >= 0) {
      const s = this.slots[dm.slot];
      const tx = L.ox + s.x * L.scale, ty = L.oy + s.y * L.scale;
      const k = easeInOut(clamp((ph - 0.18) / 0.6, 0, 1));
      const x = d.x + (tx - d.x) * k, y = d.y + (ty - d.y) * k;
      // the road the hand takes
      ctx.strokeStyle = hexA('#ffb020', 0.6); ctx.lineWidth = Math.max(2, 3 * u); ctx.setLineDash([7 * u, 7 * u]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
      drawSlotGlow(ctx, s, L.ox, L.oy, L.scale, 0.55, this.t);
      const sc = d.scale + (L.scale - d.scale) * k;
      drawPiece(ctx, pc.kind, x, y, sc, pc.rot * Math.PI / 4, pc.flip ? -1 : 1, KIND_COLOUR[pc.kind], { ghost: 0.6 });
      handCursor(ctx, x + 6 * u, y + 10 * u, 26 * u, k > 0 && k < 1 ? 1 : 0);
    } else if (dm.kind === 'turn') {
      const press = Math.max(0, 1 - Math.abs(ph - 0.4) * 8);
      const after = ph > 0.42;
      if (after) drawPiece(ctx, pc.kind, d.x, d.y, d.scale, (pc.rot + this.level.turn) * Math.PI / 4, pc.flip ? -1 : 1, KIND_COLOUR[pc.kind], { ghost: 0.55 * Math.min(1, (ph - 0.42) * 5) });
      iconTurn(ctx, d.x, d.y, Math.max(24 * u, d.scale * 1.25), 'rgba(255, 176, 32, 0.9)', 5 * u);
      handCursor(ctx, d.x + 4 * u, d.y + 8 * u, 26 * u, press);
      if (dm.slot >= 0) drawSlotGlow(ctx, this.slots[dm.slot], L.ox, L.oy, L.scale, 0.45, this.t);
    } else if (dm.kind === 'flip') {
      const f = this.flipSpot(dm.piece);
      const press = Math.max(0, 1 - Math.abs(ph - 0.4) * 8);
      if (ph > 0.42) {
        const m = mirrored(pc.rot, pc.flip);
        drawPiece(ctx, pc.kind, d.x, d.y, d.scale, m.rot * Math.PI / 4, m.flip ? -1 : 1, KIND_COLOUR[pc.kind], { ghost: 0.55 * Math.min(1, (ph - 0.42) * 5) });
      }
      ctx.strokeStyle = hexA('#ffb020', 0.5 + 0.4 * Math.sin(this.t * 6)); ctx.lineWidth = 4 * u;
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r + 5 * u, 0, TAU); ctx.stroke();
      handCursor(ctx, f.x + 4 * u, f.y + 10 * u, 26 * u, press);
    }
    ctx.restore();
  }

  private drawWater(x: number, y: number, w: number, bottom: number): void {
    const ctx = this.ctx, u = this.u();
    ctx.fillStyle = '#8fd0ef';
    ctx.beginPath(); ctx.moveTo(x, bottom);
    for (let px = 0; px <= w; px += 8) ctx.lineTo(x + px, y + Math.sin(px * 0.05 + this.t * 3) * 3 * u);
    ctx.lineTo(x + w, bottom); ctx.closePath(); ctx.fill();
  }

  private drawFlag(x: number, y: number, s: number): void {
    const ctx = this.ctx;
    ctx.strokeStyle = '#6b4a2e'; ctx.lineWidth = Math.max(2, s * 0.05);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 0.8); ctx.stroke();
    ctx.fillStyle = '#e04f4f';
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.8);
    for (let k = 0; k <= 10; k++) ctx.lineTo(x + k * s * 0.06, y - s * 0.8 + Math.sin(k * 0.8 - this.t * 8) * s * 0.04);
    for (let k = 10; k >= 0; k--) ctx.lineTo(x + k * s * 0.06, y - s * 0.5 + Math.sin(k * 0.8 - this.t * 8) * s * 0.04);
    ctx.closePath(); ctx.fill();
  }

  private drawFlame(x: number, y: number, s: number): void {
    const ctx = this.ctx;
    const f = 0.8 + 0.2 * Math.sin(this.t * 40);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath(); ctx.moveTo(x - s * 0.35, y); ctx.quadraticCurveTo(x, y + s * 1.1 * f, x + s * 0.35, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.moveTo(x - s * 0.18, y); ctx.quadraticCurveTo(x, y + s * 0.6 * f, x + s * 0.18, y); ctx.closePath(); ctx.fill();
  }

  private drawName(): void {
    const ctx = this.ctx, u = this.u(), L = this.lay!;
    const text = NL() ? THING_NAMES[this.puzzle.thing].nl : THING_NAMES[this.puzzle.thing].en;
    const k = clamp((this.phaseT - 0.4) * 3, 0, 1);
    ctx.save();
    ctx.globalAlpha = k;
    ctx.font = this.font('900', 18);
    const tw = Math.min(L.tray.w - 16, ctx.measureText(text).width + 40 * u);
    const cx = L.tray.x + L.tray.w / 2, cy = L.tray.y + Math.min(L.tray.h * 0.4, 60 * u);
    glassPanel(ctx, cx - tw / 2, cy - 20 * u, tw, 40 * u, 20 * u, 0.94);
    ctx.fillStyle = '#123047'; ctx.textAlign = 'center';
    ctx.fillText(text, cx, cy + 6 * u, tw - 16 * u);
    ctx.restore();
  }

  /** How far through the level: one dot per puzzle, top left, away from the round buttons top right. */
  private drawDots(): void {
    const ctx = this.ctx, u = this.u(), L = this.lay!;
    const n = this.level.puzzles.length;
    const gap = 18 * u;
    const x0 = L.wide ? L.tray.x + 16 * u : 22 * u, y = L.wide ? 30 : 32;
    for (let i = 0; i < n; i++) {
      const done = i < this.index || (i === this.index && this.phase !== 'play');
      ctx.beginPath(); ctx.arc(x0 + i * gap, y, 6 * u, 0, TAU);
      ctx.fillStyle = done ? '#f5bd3a' : 'rgba(18,48,71,0.16)'; ctx.fill();
      if (i === this.index && !done) { ctx.strokeStyle = '#f5bd3a'; ctx.lineWidth = 2.5; ctx.stroke(); }
    }
  }

  private button(id: string, label: string, icon: (x: number, y: number, r: number, c: string) => void, x: number, y: number, bw: number, bh: number, tone: string, ink: string): void {
    const ctx = this.ctx, u = this.u();
    const face = chunkyButton(ctx, x, y, bw, bh, { tone, pressed: this.held === id });
    icon(x + bw / 2, face.y + bh * 0.36, 11 * u, ink);
    ctx.fillStyle = ink; ctx.font = this.font('900', 12); ctx.textAlign = 'center';
    ctx.fillText(label, x + bw / 2, face.y + bh * 0.82, bw - 10);
    this.hits.push({ id, x, y, w: bw, h: bh });
  }

  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    ctx.fillStyle = 'rgba(14, 30, 50, 0.45)';
    ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(360 * u, this.w - 28 * u), ch = Math.min((this.easy ? 214 : 264) * u, this.h - 24);
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.textAlign = 'center';
    heading(ctx, T('All done', 'Klaar'), this.w / 2, y + 46 * u, this.font('900', 24), '#123047');
    // the pictures of this level, small, in their own colours: what the child made
    const pzs = this.level.puzzles;
    const step = (cw - 30 * u) / pzs.length, size = Math.min(step * 0.8, 52 * u);
    pzs.forEach((pz, i) => this.drawMini(pz, x + 15 * u + step * (i + 0.5), y + (this.easy ? 104 : 92) * u, size, 'colour'));
    if (!this.easy) {
      for (let i = 0; i < 3; i++) {
        const shown = clamp(this.cardPop * 1.6 - i * 0.25, 0, 1);
        drawStarGem(ctx, this.w / 2 + (i - 1) * 40 * u, y + 148 * u, 16 * u, i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
      }
    }
    ctx.restore();
    const bh = 58 * u, by = y + ch - bh - 18 * u;
    if (this.easy) {
      const bw = 150 * u;
      this.button('retry', T('Once more', 'Nog een keer'), (a, b, r, c) => iconAgain(ctx, a, b, r, c), this.w / 2 - bw / 2, by, bw, bh, '#4fae6e', '#ffffff');
      return;
    }
    const gap = 8 * u, bw = Math.min(104 * u, (cw - 24 * u - gap * 2) / 3);
    const x0 = this.w / 2 - (bw * 3 + gap * 2) / 2;
    this.button('retry', T('Again', 'Opnieuw'), (a, b, r, c) => iconAgain(ctx, a, b, r, c), x0, by, bw, bh, '#4fae6e', '#ffffff');
    if (this.levelIndex + 1 < LEVELS.length) this.button('next', T('Next', 'Volgende'), (a, b, r, c) => iconNext(ctx, a, b, r, c), x0 + bw + gap, by, bw, bh, '#fdfbf6', '#2f5f8f');
    this.button('levels', T('All levels', 'Alle niveaus'), (a, b, r, c) => iconGrid(ctx, a, b, r, c), x0 + (bw + gap) * 2, by, bw, bh, '#fdfbf6', '#2f5f8f');
  }

  /** A puzzle drawn small, centred on (cx, cy) inside a box of `size`: as a silhouette, or in its own colours. */
  private drawMini(pz: Puzzle, cx: number, cy: number, size: number, mode: 'lines' | 'plain' | 'colour'): void {
    const ctx = this.ctx;
    const slots = slotsOf(pz);
    const b = boundsOf(slots);
    const sc = size / Math.max(b.x1 - b.x0, b.y1 - b.y0);
    const ox = cx - ((b.x0 + b.x1) / 2) * sc, oy = cy - ((b.y0 + b.y1) / 2) * sc;
    if (mode === 'colour') {
      for (const s of slots) drawPiece(ctx, s.kind, ox + s.x * sc, oy + s.y * sc, sc, s.rot * Math.PI / 4, s.flip ? -1 : 1, s.colour);
      drawDetails(ctx, pz, ox, oy, sc, 1, 0, this.t);
    } else drawSilhouette(ctx, slots, ox, oy, sc, mode);
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u();
    ctx.textAlign = 'center';
    heading(ctx, T('Shape Puzzle', 'Vormpuzzel'), this.w / 2, 46 * u, this.font('900', 26), '#123047');
    const lockNote = this.lockTap && this.t - this.lockTap.t < LOCK_POINT + 1;
    ctx.fillStyle = 'rgba(18,48,71,0.75)'; ctx.font = this.font('700', 12.5);
    ctx.fillText(lockNote ? this.note : T('Fill the shape with the loose pieces.', 'Vul de vorm met de losse stukken.'), this.w / 2, 70 * u, this.w - 24 * u);
    const n = LEVELS.length, top = 90 * u, bottom = 14 * u, pad = 12 * u;
    const availW = this.w - 24 * u, availH = this.h - top - bottom;
    let best = { cols: 1, cw: 0, chh: 0, score: -1 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const cw = Math.min(230 * u, (availW - (cols - 1) * pad) / cols);
      const chh = Math.min(cw * 1.05, (availH - (rows - 1) * pad) / rows);
      const score = Math.min(cw, chh * 1.1);
      if (score > best.score) best = { cols, cw, chh, score };
    }
    const { cols, cw, chh } = best;
    const rows = Math.ceil(n / cols);
    const total = cols * cw + (cols - 1) * pad, x0 = (this.w - total) / 2;
    const y0 = top + Math.max(0, (availH - (rows * chh + (rows - 1) * pad)) / 2) * 0.4;
    LEVELS.forEach((L, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      // the last row is centred when it is not full
      const inRow = row === rows - 1 ? n - row * cols : cols;
      const rx = x0 + (cols - inRow) * (cw + pad) / 2;
      const x = rx + col * (cw + pad), y = y0 + row * (chh + pad);
      const open = this.unlocked(i);
      const prog = levelProgress(saveKey(L));
      const appear = easeOutBack(clamp(this.cardPop * 1.5 - i * 0.08, 0, 1));
      const since = this.lockTap ? this.t - this.lockTap.t : Infinity;
      const shake = this.lockTap?.i === i && since < LOCK_SHAKE ? Math.sin(since * 42) * 5 * u * (1 - since / LOCK_SHAKE) : 0;
      const pointed = this.lockTap !== null && since < LOCK_POINT && i === this.firstUnfinished();
      ctx.save();
      ctx.translate(shake, 0);
      if (pointed) {
        const beat = 0.5 + 0.5 * Math.sin(since * 7);
        ctx.strokeStyle = `rgba(245, 189, 58, ${0.55 + 0.4 * beat})`; ctx.lineWidth = (3 + 2 * beat) * u;
        ctx.beginPath(); ctx.roundRect(x - 4 * u, y - 4 * u, cw + 8 * u, chh + 8 * u, 21 * u); ctx.stroke();
      }
      ctx.translate(x + cw / 2, y + chh / 2); ctx.scale(appear, appear); ctx.translate(-(x + cw / 2), -(y + chh / 2));
      ctx.save();
      ctx.shadowColor = 'rgba(12,40,60,0.25)'; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = open ? '#fffdf8' : '#e8eef0';
      ctx.beginPath(); ctx.roundRect(x, y, cw, chh, 18 * u); ctx.fill();
      ctx.restore();
      const art = chh - 30 * u;
      ctx.save();
      if (!open) ctx.globalAlpha = 0.45;
      this.drawMini(L.puzzles[0], x + cw / 2, y + art * 0.55, Math.min(cw * 0.6, art * 0.66), L.lines ? 'lines' : 'plain');
      ctx.restore();
      // the level's number, and a picture of what is new on it
      ctx.fillStyle = open ? '#2f6fb0' : '#9aa9b2';
      ctx.beginPath(); ctx.arc(x + 20 * u, y + 20 * u, 13 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = this.font('900', 13); ctx.textAlign = 'center';
      ctx.fillText(String(L.id), x + 20 * u, y + 25 * u);
      const bx = x + cw - 20 * u, by = y + 20 * u;
      if (L.mirror) iconMirror(ctx, bx, by, 9 * u, '#7a55b8');
      else if (L.turn) iconTurn(ctx, bx, by, 8 * u, '#e08a1e');
      for (let s = 0; s < 3; s++) drawStarGem(ctx, x + cw / 2 + (s - 1) * 19 * u, y + chh - 15 * u, 7.5 * u, s < prog.stars);
      if (!open) iconLock(ctx, x + cw / 2, y + art * 0.55, 11 * u);
      ctx.restore();
      this.hits.push({ id: `level:${i}`, x, y, w: cw, h: chh });
    });
    ctx.textAlign = 'left';
  }
}
