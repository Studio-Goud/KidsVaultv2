/**
 * Legpuzzel - a real jigsaw, the first thing on the tile Bouwen en vormen.
 *
 * A board with the picture faint on it, and round it the pieces, cut with knobs and holes. Drag a
 * piece to its place and it clicks in; let it go somewhere else and it slides back to where it lay.
 * When the last piece is in, the seams fade and the picture comes to life: the cow chews, the
 * train leaves the platform, the rocket goes up. Then a card: the same again, the next one, or all
 * of them. Nothing is timed, nothing is counted down, and every puzzle ends (rule 2).
 *
 * It is a quiet game (rule 6). Nothing in it needs a word: the first drag is done once by a hand
 * (`save.taught`), and the hand comes back after nine seconds of nothing or three pieces put in the
 * wrong place (`STUCK_SECONDS`, `STUCK_WRONGS` in `src/platform/coach.ts`). On the two levels where
 * pieces lie turned, the hand first shows a tap turning one. Every button is a picture.
 *
 * For two and three (`simpleNow()`) there is no list and no stars: two, three, then four big
 * pieces with their outlines on the board, and a piece let go anywhere near the board glides to its
 * own place. Rules in `./model.ts`, drawing in `./paint.ts`, sound in `./legpuzzelsfx.ts`.
 */

import { clamp, TAU } from '../../util/math';
import { safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import {
  bleedEdges, chunkyButton, drawStar, easeInOut, easeOutBack, easeOutCubic, glassPanel, handCursor, heading, Particles, roundRectPath, type Ctx,
} from '../../render/look';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';
import { simpleNow } from '../../platform/who';
import { STUCK_SECONDS, STUCK_WRONGS } from '../../platform/coach';
import { makeRng } from '../../util/rng';
import {
  ALIVE_BEFORE_CARD, LEVELS, cellRect, cut, deal, dropAt, eyeRect, hintPiece, layoutFor, lockedLine, showcase, simpleLevel,
  starsFor, turns, type Layout, type Level, type Piece, type Rect,
} from './model';
import {
  bakePiece, iconAll, iconEye, iconLock, iconNext, iconRetry, iconTurn, paintBoard, paintRim, paintScene, paintTable, piecePath2D, type Sprite,
} from './paint';
import { legpuzzelSfx as sfx, sceneSound } from './legpuzzelsfx';

type Phase = 'levels' | 'play' | 'alive';
interface Hit { id: string; x: number; y: number; w: number; h: number }

/** One piece as it is on the screen now: where its cell's middle is, how big, how turned. */
interface Live {
  x: number; y: number; s: number;
  /** drawn angle, in quarter turns; eases toward `rot` */
  ang: number;
  /** quarter turns it lies away from right; only `rot % 4` matters */
  rot: number;
  placed: boolean;
  slot: number;
  /** still gliding to where it rests */
  moving: boolean;
  /** play the click when it arrives */
  clickOnArrival: boolean;
}

interface Demo { kind: 'drag' | 'turn'; i: number; t: number }

const saveKey = (l: Level): string => `legpuzzel:${l.id}`;
const TAUGHT = 'legpuzzel';
const TAUGHT_TURN = 'legpuzzel-turn';
/** one loop of the hand's drag, and of its tap-to-turn, in seconds; it shows each twice */
const DRAG_LOOP = 2.6;
const TURN_LOOP = 1.9;
/** how long the picture stays clear after a tap on the eye. Product decision. */
const EYE_SECS = 3;
/** a press that moves less than this and lets go within TAP_SECS is a tap, not a drag */
const TAP_PX = 10;
const TAP_SECS = 0.45;
/** how a locked card answers a tap: it shakes, and the one to play first is ringed */
const LOCK_SHAKE = 0.5;
const LOCK_POINT = 2.4;

export class Legpuzzel {
  private ctx: Ctx;
  private dpr = 1;
  private w = 0;
  private h = 0;
  private st = 0;
  private sb = 0;
  private sl = 0;
  private sr = 0;
  private fullW = 0;
  private fullH = 0;
  private t = 0;
  private raf = 0;

  private easy = simpleNow();
  private phase: Phase = 'levels';
  private levelIndex = 0;
  private level: Level = LEVELS[0];
  /** the simple shape's puzzle number, which sets its size and its picture */
  private simpleK = 0;
  private attempt = 0;

  private pieces: Piece[] = [];
  private live: Live[] = [];
  private lay: Layout | null = null;
  private layKey = '';
  private picture: HTMLCanvasElement | null = null;
  private sprites: Sprite[] = [];
  private outlines: Path2D[] = [];

  private drag: { i: number; ox: number; oy: number; sx: number; sy: number; t0: number; moved: boolean } | null = null;
  private wrongs = 0;
  /** wrong drops since the hand last helped, for bringing it back */
  private wrongsSinceHelp = 0;
  private idle = 0;
  private demo: Demo | null = null;
  private demoWait = 0;
  private eyeT = 0;
  private earned = 0;

  private aliveT = 0;
  private aliveFired = { done: false, sound: false };
  private shown: Rect | null = null;

  private ps = new Particles();
  private hits: Hit[] = [];
  private held: string | null = null;
  private note = '';
  private lockTap: { i: number; t: number } | null = null;
  private cardPop = 0;
  private thumbs = new Map<string, HTMLCanvasElement>();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', e => this.onUp(e));
    canvas.addEventListener('pointercancel', () => this.cancelDrag());
    (window as unknown as { __legpuzzel?: Legpuzzel }).__legpuzzel = this;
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
    else this.say(T('Choose a puzzle.', 'Kies een puzzel.'));
  }

  destroy(): void { cancelAnimationFrame(this.raf); }

  canBack(): boolean { return this.phase !== 'levels' && !this.easy; }
  back(): void {
    if (this.easy || this.phase === 'levels') return;
    this.toLevels();
  }

  /** The last thing said, for Suri in the corner to show again. */
  spoken(): string { return this.note; }

  debugState(): Record<string, unknown> {
    const L = this.lay;
    return {
      phase: this.phase, easy: this.easy, level: this.level.id, scene: this.level.scene, pieces: this.pieces.length,
      placed: this.live.filter(p => p.placed).length, wrongs: this.wrongs, earned: this.earned, rotate: this.level.rotate,
      ghost: this.level.ghost, eye: Math.round(this.eyeT * 10) / 10, demo: this.demo ? { kind: this.demo.kind, i: this.demo.i } : null,
      idle: Math.round(this.idle * 10) / 10, aliveT: Math.round(this.aliveT * 10) / 10, note: this.note,
      size: { w: this.w, h: this.h }, scale: L ? Math.round(L.scale * 100) / 100 : null,
      board: L ? { x: Math.round(L.board.x), y: Math.round(L.board.y), w: Math.round(L.board.w), h: Math.round(L.board.h) } : null,
      loose: this.live.map((p, i) => ({ i, x: Math.round(p.x), y: Math.round(p.y), rot: ((p.rot % 4) + 4) % 4, placed: p.placed, target: this.targetOf(i) })).filter(p => !p.placed),
      buttons: this.hits.map(b => ({ id: b.id, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: Math.round(b.w), h: Math.round(b.h) })),
    };
  }

  /** For tests and the audit: put piece i in its place, or every piece. */
  debugPlace(i: number): void {
    const p = this.live[i];
    if (!p || p.placed || this.phase !== 'play') return;
    p.rot = 0; p.ang = 0;
    this.placeIt(i, false);
  }
  debugSolve(): void { this.live.forEach((_, i) => this.debugPlace(i)); }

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
    this.thumbs.clear();
    if (this.pieces.length) this.relayout();
  }

  /** Work out board and tray for this screen, and cut the picture again at the new size. */
  private relayout(): void {
    const key = `${this.w}x${this.h}:${this.level.id}:${this.level.scene}:${this.level.cols}x${this.level.rows}:${this.dpr}`;
    if (key === this.layKey && this.lay) return;
    this.layKey = key;
    this.cancelDrag();
    const l = this.level;
    const L = layoutFor(this.w, this.h, l.cols, l.rows, l.knob, !this.easy, l.rotate);
    this.lay = L;
    const pic = document.createElement('canvas');
    pic.width = Math.max(1, Math.round(L.board.w * this.dpr));
    pic.height = Math.max(1, Math.round(L.board.h * this.dpr));
    const pc = pic.getContext('2d')!;
    pc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    paintScene(pc, l.scene, L.board.w, L.board.h, -1);
    if (l.rim) paintRim(pc, L.board.w, L.board.h);
    this.picture = pic;
    this.sprites = this.pieces.map(p => bakePiece(pic, p, L.cw, L.ch, L.tab, l.knob, this.dpr));
    this.outlines = l.outlines ? this.pieces.map(p => piecePath2D(p, L.cw, L.ch, l.knob, p.col * L.cw, p.row * L.ch)) : [];
    // everything goes straight to where it rests: a turned phone is not a reason for pieces to fly
    this.live.forEach((p, i) => {
      const r = this.rest(i);
      p.x = r.x; p.y = r.y; p.s = r.s; p.moving = false;
    });
  }

  /** Where piece i rests now: in its cell when placed, in its slot when not. */
  private rest(i: number): { x: number; y: number; s: number } {
    const L = this.lay!;
    const p = this.live[i];
    if (p.placed) { const c = cellRect(L, this.pieces[i]); return { x: c.x + c.w / 2, y: c.y + c.h / 2, s: 1 }; }
    const s = L.slots[p.slot] ?? L.slots[0];
    // a small, fixed nudge off the grid, so the pieces lie like pieces and not like buttons
    const jx = Math.sin(i * 12.9898) * s.w * 0.04, jy = Math.cos(i * 78.233) * s.h * 0.04;
    return { x: s.x + s.w / 2 + jx, y: s.y + s.h / 2 + jy, s: L.scale };
  }

  private targetOf(i: number): { x: number; y: number } | null {
    if (!this.lay || !this.pieces[i]) return null;
    const c = cellRect(this.lay, this.pieces[i]);
    return { x: Math.round(c.x + c.w / 2), y: Math.round(c.y + c.h / 2) };
  }

  // ---------- puzzles ----------

  private say(text: string): void {
    this.note = text;
    speakLine(text);
  }

  private unlocked(i: number): boolean { return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed; }
  private firstUnfinished(): number {
    const i = LEVELS.findIndex(l => !levelProgress(saveKey(l)).completed);
    return i < 0 ? LEVELS.length - 1 : i;
  }

  private toLevels(): void {
    this.phase = 'levels';
    this.cardPop = 0;
    this.demo = null;
    this.cancelDrag();
    this.ps.clear();
    this.say(T('Choose a puzzle.', 'Kies een puzzel.'));
  }

  private start(i: number): void {
    this.attempt++;
    if (this.easy) { this.simpleK = Math.max(0, i); this.level = simpleLevel(this.simpleK); }
    else { this.levelIndex = clamp(i, 0, LEVELS.length - 1); this.level = LEVELS[this.levelIndex]; }
    const l = this.level;
    const seed = (l.id * 7919 + this.simpleK * 31 + this.attempt * 104729 + Math.floor(Math.random() * 1e6)) >>> 0;
    const rng = makeRng(seed);
    this.pieces = cut(l.cols, l.rows, seed);
    const slotOf = deal(this.pieces, rng, l.rim);
    const rot = turns(this.pieces.length, rng, l.rotate);
    this.live = this.pieces.map((_, k) => ({ x: 0, y: 0, s: 1, ang: rot[k], rot: rot[k], placed: false, slot: slotOf[k], moving: false, clickOnArrival: false }));
    this.layKey = '';
    this.relayout();
    this.phase = 'play';
    this.wrongs = 0; this.wrongsSinceHelp = 0; this.idle = 0; this.eyeT = 0; this.earned = 0;
    this.aliveT = 0; this.aliveFired = { done: false, sound: false }; this.shown = null;
    this.cardPop = 0;
    this.demo = null;
    this.ps.clear();
    this.cancelDrag();
    // the first time, the hand shows what to do before anyone has to ask
    this.demoWait = !save.taught.includes(TAUGHT) || (l.rotate && !save.taught.includes(TAUGHT_TURN)) ? 0.9 : -1;
    this.say(l.rotate
      ? T('Tap a piece to turn it, and drag it to its place.', 'Tik op een stukje om het te draaien, en sleep het naar zijn plek.')
      : T('Drag each piece to its place.', 'Sleep elk stukje naar zijn plek.'));
  }

  private taught(key: string): void {
    if (!save.taught.includes(key)) { save.taught.push(key); persist(); }
  }

  /** The hand: a drag of the piece that should go next, or first a tap that turns it. */
  private help(prefer?: number): void {
    if (this.phase !== 'play') return;
    const placed = this.live.map(p => p.placed);
    const i = prefer ?? hintPiece(this.pieces, placed, this.level.cols, this.level.rim);
    if (i < 0) return;
    const turned = ((this.live[i].rot % 4) + 4) % 4 !== 0;
    this.demo = { kind: turned ? 'turn' : 'drag', i, t: 0 };
    this.idle = 0; this.wrongsSinceHelp = 0;
  }

  private placeIt(i: number, click: boolean): void {
    const p = this.live[i];
    p.placed = true; p.moving = true; p.clickOnArrival = click;
    if (!click) { const r = this.rest(i); p.x = r.x; p.y = r.y; p.s = 1; p.moving = false; }
    if (this.live.every(q => q.placed)) this.idle = 0;
  }

  private finish(): void {
    this.phase = 'alive';
    this.aliveT = 0;
    this.demo = null;
    if (this.easy) this.earned = 3;
    else {
      this.earned = starsFor(this.wrongs, this.pieces.length);
      recordLevelResult(saveKey(this.level), this.pieces.length, this.earned, true);
    }
    this.say(T('Look, the picture comes to life.', 'Kijk, het plaatje komt tot leven.'));
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.ps.update(dt);
    this.cardPop = Math.min(1, this.cardPop + dt * (this.phase === 'alive' && this.aliveT >= ALIVE_BEFORE_CARD ? 2.6 : this.phase === 'levels' ? 2.6 : 0));
    this.eyeT = Math.max(0, this.eyeT - dt);
    if (this.phase === 'alive') { this.updateAlive(dt); return; }
    if (this.phase !== 'play' || !this.lay) return;

    // pieces glide toward where they rest, the one in a hand follows the hand
    const k = 1 - Math.exp(-dt * (this.easy ? 7 : 10));
    this.live.forEach((p, i) => {
      p.ang += (p.rot - p.ang) * (1 - Math.exp(-dt * 14));
      if (this.drag?.i === i) { p.s += (1 - p.s) * (1 - Math.exp(-dt * 16)); return; }
      const r = this.rest(i);
      p.x += (r.x - p.x) * k; p.y += (r.y - p.y) * k; p.s += (r.s - p.s) * k;
      if (p.moving && Math.hypot(r.x - p.x, r.y - p.y) < 0.6 && Math.abs(r.s - p.s) < 0.01) {
        p.x = r.x; p.y = r.y; p.s = r.s; p.moving = false;
        if (p.placed && p.clickOnArrival) {
          p.clickOnArrival = false;
          sfx.snap();
          this.ps.spawn('spark', p.x, p.y, 10, { colour: '#fff1a8', speed: 110, size: 5, max: 0.6 });
        }
      }
    });
    if (this.live.length && this.live.every(p => p.placed && !p.moving)) { this.finish(); return; }

    if (this.demoWait >= 0) {
      this.demoWait -= dt;
      if (this.demoWait < 0) {
        // on a level of turned pieces, never taught to turn: show the turn first, on a turned piece
        if (this.level.rotate && !save.taught.includes(TAUGHT_TURN)) {
          const j = this.live.findIndex(p => !p.placed && p.rot % 4 !== 0);
          if (j >= 0) this.demo = { kind: 'turn', i: j, t: 0 };
          else this.help();
        } else this.help();
      }
    }
    if (this.demo) {
      this.demo.t += dt;
      const loop = this.demo.kind === 'drag' ? DRAG_LOOP : TURN_LOOP;
      if (this.demo.t >= loop * 2 || this.live[this.demo.i]?.placed) this.demo = null;
      return;
    }
    if (!this.drag) {
      this.idle += dt;
      if (this.idle >= STUCK_SECONDS || this.wrongsSinceHelp >= STUCK_WRONGS) this.help();
    }
  }

  private updateAlive(dt: number): void {
    this.aliveT += dt;
    const L = this.lay;
    if (!L) return;
    if (!this.aliveFired.done && this.aliveT > 0.1) {
      this.aliveFired.done = true;
      sfx.complete();
      const b = L.board;
      for (let i = 0; i < 4; i++) this.ps.spawn('spark', b.x + b.w * (0.2 + i * 0.2), b.y + b.h * 0.3, 8, { colour: i % 2 ? '#ffe27a' : '#ffffff', speed: 160, size: 6, max: 0.9 });
    }
    if (!this.aliveFired.sound && this.aliveT > 0.8) { this.aliveFired.sound = true; sceneSound(this.level.scene); }
  }

  /** Where the board is drawn: where it was played, then over to where it is shown off. */
  private boardNow(): Rect {
    const b = this.lay!.board;
    if (this.phase !== 'alive') return b;
    const to = showcase(this.w, this.h).board;
    const k = easeInOut(clamp((this.aliveT - 0.9) / 0.7, 0, 1));
    return { x: b.x + (to.x - b.x) * k, y: b.y + (to.y - b.y) * k, w: b.w + (to.w - b.w) * k, h: b.h + (to.h - b.h) * k };
  }

  // ---------- input ----------

  private at(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left - this.sl, y: e.clientY - r.top - this.st };
  }

  private hitAt(p: { x: number; y: number }): string | null {
    for (let k = this.hits.length - 1; k >= 0; k--) {
      const h = this.hits[k];
      if (h.id.startsWith('piece:')) continue;
      if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) return h.id;
    }
    return null;
  }

  /** The loose piece under a finger, the top one first. */
  private pieceAt(px: number, py: number): number {
    const L = this.lay;
    if (!L) return -1;
    const order = this.drawOrder();
    for (let k = order.length - 1; k >= 0; k--) {
      const i = order[k], p = this.live[i];
      if (p.placed) continue;
      const a = -p.ang * Math.PI / 2;
      const dx = px - p.x, dy = py - p.y;
      const lx = (dx * Math.cos(a) - dy * Math.sin(a)) / p.s, ly = (dx * Math.sin(a) + dy * Math.cos(a)) / p.s;
      const hx = Math.max(L.cw / 2 + L.tab * 0.7, 24 / p.s), hy = Math.max(L.ch / 2 + L.tab * 0.7, 24 / p.s);
      if (Math.abs(lx) <= hx && Math.abs(ly) <= hy) return i;
    }
    return -1;
  }

  private onDown(e: PointerEvent): void {
    unlockAudio();
    const p = this.at(e);
    const hit = this.hitAt(p);
    if (hit) { this.held = hit; this.press(hit); return; }
    if (this.phase !== 'play' || this.drag) return;
    const i = this.pieceAt(p.x, p.y);
    if (i < 0) return;
    const q = this.live[i];
    this.demo = null;
    this.demoWait = -1;
    this.idle = 0;
    this.drag = { i, ox: (p.x - q.x) / Math.max(0.2, q.s), oy: (p.y - q.y) / Math.max(0.2, q.s), sx: p.x, sy: p.y, t0: this.t, moved: false };
    q.moving = true;
    // the piece goes on top of the others
    this.lastLifted = i;
    sfx.pick();
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has nothing to capture */ }
  }

  private lastLifted = -1;

  private onMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    const p = this.at(e);
    if (Math.hypot(p.x - d.sx, p.y - d.sy) > TAP_PX) d.moved = true;
    const q = this.live[d.i];
    // on a phone the finger covers what it holds, so the piece rides a little above it
    const lift = d.moved ? Math.min(18, (this.lay?.ch ?? 40) * 0.18) : 0;
    q.x = p.x - d.ox * q.s; q.y = p.y - d.oy * q.s - lift;
  }

  private onUp(e: PointerEvent): void {
    this.held = null;
    const d = this.drag;
    if (!d || !this.lay) return;
    this.onMove(e);
    this.drag = null;
    const q = this.live[d.i];
    this.idle = 0;
    q.moving = true;
    const tap = !d.moved && this.t - d.t0 < TAP_SECS;
    if (tap) {
      if (this.level.rotate) {
        q.rot += 1;
        sfx.turn();
        this.taught(TAUGHT_TURN);
      }
      return;
    }
    const res = dropAt(this.lay, this.pieces[d.i], q.x, q.y, q.rot, this.level, this.easy);
    if (res === 'snap') {
      this.placeIt(d.i, true);
      this.taught(TAUGHT);
      return;
    }
    sfx.back();
    if (res === 'wrong') { this.wrongs++; this.wrongsSinceHelp++; }
    // right place, wrong way round: the hand shows the turn on this very piece
    if (res === 'turned') this.demo = { kind: 'turn', i: d.i, t: 0 };
  }

  private cancelDrag(): void {
    if (this.drag) { const q = this.live[this.drag.i]; if (q) q.moving = true; }
    this.drag = null;
  }

  private press(id: string): void {
    if (id.startsWith('level:')) {
      const i = Number(id.slice(6));
      if (this.unlocked(i)) { sfx.tap(); this.start(i); }
      else { sfx.tap(); this.lockTap = { i, t: this.t }; this.say(lockedLine(i, NL())); }
    } else if (id === 'eye') {
      this.eyeT = EYE_SECS; sfx.eye(); this.idle = 0;
    } else if (id === 'retry') {
      sfx.tap(); this.start(this.easy ? this.simpleK : this.levelIndex);
    } else if (id === 'next') {
      sfx.tap(); this.start(this.easy ? this.simpleK + 1 : Math.min(LEVELS.length - 1, this.levelIndex + 1));
    } else if (id === 'levels') {
      sfx.tap(); this.toLevels();
    }
  }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    if (this.phase === 'levels') { this.drawLevels(); return; }
    paintTable(ctx, this.w, this.h);
    if (!this.lay) return;
    if (this.phase === 'alive') { this.drawAlive(); return; }
    this.drawBoard();
    this.drawPieces();
    this.drawDemo();
    this.ps.draw(ctx);
    if (!this.easy) this.drawEye();
  }

  private drawBoard(): void {
    const ctx = this.ctx, L = this.lay!, b = L.board;
    const eye = this.eyeT > 0 ? Math.min(1, this.eyeT * 2, (EYE_SECS - this.eyeT) * 6) : 0;
    const ghost = Math.max(this.level.ghost, 0.62 * eye);
    ctx.save();
    ctx.translate(b.x, b.y);
    paintBoard(ctx, b.w, b.h, this.picture, ghost, this.outlines);
    ctx.restore();
  }

  /** Placed pieces first (flat, in the board), then loose ones, then the one being moved. */
  private drawOrder(): number[] {
    const order = this.live.map((_, i) => i).filter(i => !this.live[i].placed || this.live[i].moving);
    order.sort((a, b) => {
      const ka = (this.drag?.i === a ? 3 : 0) + (a === this.lastLifted ? 1 : 0) + (this.live[a].placed ? 2 : 0);
      const kb = (this.drag?.i === b ? 3 : 0) + (b === this.lastLifted ? 1 : 0) + (this.live[b].placed ? 2 : 0);
      return ka - kb || this.live[a].slot - this.live[b].slot;
    });
    return order;
  }

  private drawPieces(): void {
    const ctx = this.ctx, L = this.lay!;
    this.live.forEach((p, i) => {
      if (!p.placed || p.moving) return;
      const c = cellRect(L, this.pieces[i]), sp = this.sprites[i];
      ctx.drawImage(sp.flat, c.x - sp.margin, c.y - sp.margin, L.cw + sp.margin * 2, L.ch + sp.margin * 2);
    });
    for (const i of this.drawOrder()) {
      const p = this.live[i];
      this.drawLoose(i, p.x, p.y, p.s, p.ang, 1);
      if (!p.placed) {
        const span = (Math.max(L.cw, L.ch) / 2 + L.tab * 0.5) * p.s;
        this.hits.push({ id: `piece:${i}`, x: p.x - span, y: p.y - span, w: span * 2, h: span * 2 });
      }
    }
  }

  private drawLoose(i: number, x: number, y: number, s: number, ang: number, alpha: number): void {
    const ctx = this.ctx, L = this.lay!, sp = this.sprites[i];
    if (!sp) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(ang * Math.PI / 2);
    ctx.scale(s, s);
    const m = sp.liftMargin;
    ctx.drawImage(sp.lifted, -L.cw / 2 - m, -L.ch / 2 - m, L.cw + m * 2, L.ch + m * 2);
    ctx.restore();
  }

  /**
   * The hand. For a drag it presses on the piece, and a see-through copy of the piece travels with
   * it to the place it belongs, along a dotted road; for a turn it taps, and the copy turns a
   * quarter with an arrow round it. It is never a sentence.
   */
  private drawDemo(): void {
    const d = this.demo;
    if (!d || !this.lay) return;
    const ctx = this.ctx, L = this.lay, p = this.live[d.i];
    if (!p) return;
    const u = this.u();
    const hs = Math.max(22, 24 * u);
    if (d.kind === 'drag') {
      const ph = (d.t % DRAG_LOOP) / DRAG_LOOP;
      const c = cellRect(L, this.pieces[d.i]);
      const tx = c.x + c.w / 2, ty = c.y + c.h / 2;
      const move = easeInOut(clamp((ph - 0.18) / 0.5, 0, 1));
      const fade = ph < 0.08 ? ph / 0.08 : ph > 0.86 ? Math.max(0, 1 - (ph - 0.86) / 0.14) : 1;
      const x = p.x + (tx - p.x) * move, y = p.y + (ty - p.y) * move;
      const s = p.s + (1 - p.s) * clamp(move * 2, 0, 1);
      ctx.save();
      ctx.globalAlpha = 0.55 * fade;
      ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = Math.max(3, 3 * u); ctx.setLineDash([7 * u, 7 * u]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
      ctx.restore();
      // where it goes, ringed
      ctx.save();
      ctx.globalAlpha = fade * (0.5 + 0.4 * Math.sin(this.t * 6));
      ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = Math.max(3, 3 * u);
      roundRectPath(ctx, c.x + 2, c.y + 2, c.w - 4, c.h - 4, Math.min(c.w, c.h) * 0.16); ctx.stroke();
      ctx.restore();
      if (move > 0) this.drawLoose(d.i, x, y, s, p.ang, 0.72 * fade);
      const press = ph > 0.1 && ph < 0.78 ? 1 : 0;
      ctx.save(); ctx.globalAlpha = fade;
      handCursor(ctx, x + hs * 0.15, y + hs * 0.2, hs, press);
      ctx.restore();
    } else {
      const ph = (d.t % TURN_LOOP) / TURN_LOOP;
      const turn = easeOutCubic(clamp((ph - 0.32) / 0.3, 0, 1));
      const fade = ph < 0.08 ? ph / 0.08 : ph > 0.88 ? Math.max(0, 1 - (ph - 0.88) / 0.12) : 1;
      const r = (Math.max(L.cw, L.ch) / 2 + L.tab) * p.s;
      this.drawLoose(d.i, p.x, p.y, p.s, p.ang + turn, 0.75 * fade);
      iconTurn(ctx, p.x, p.y, r, turn, fade);
      const press = Math.max(0, 1 - Math.abs(ph - 0.28) * 9);
      ctx.save(); ctx.globalAlpha = fade;
      handCursor(ctx, p.x + hs * 0.2, p.y + hs * 0.3, hs, press);
      ctx.restore();
    }
  }

  private drawEye(): void {
    const ctx = this.ctx, r = eyeRect();
    // on the levels where the picture is already plain on the board it is not needed
    if (this.level.ghost >= 0.45) return;
    chunkyButton(ctx, r.x, r.y, r.w, r.h, { tone: this.eyeT > 0 ? '#ffe9a8' : '#ffffff', pressed: this.held === 'eye', radius: r.w / 2 });
    const open = this.eyeT > 0 ? 1 : 0.75 + 0.25 * Math.abs(Math.sin(this.t * 0.7));
    iconEye(ctx, r.x + r.w / 2, r.y + r.h / 2 - 1, r.w * 0.3, open);
    this.hits.push({ id: 'eye', ...r });
  }

  // ---------- the picture comes to life ----------

  private drawAlive(): void {
    const ctx = this.ctx, L = this.lay!;
    const b = this.boardNow();
    const fr = Math.min(16, Math.max(6, Math.min(b.w, b.h) * 0.04));
    // the frame, the living picture in it, and for a moment the seams of the pieces fading away
    ctx.save();
    ctx.shadowColor = 'rgba(30,40,60,0.3)'; ctx.shadowBlur = fr * 2; ctx.shadowOffsetY = fr * 0.6;
    const wood = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    wood.addColorStop(0, '#e9b57a'); wood.addColorStop(1, '#c98a4c');
    ctx.fillStyle = wood;
    roundRectPath(ctx, b.x - fr, b.y - fr, b.w + fr * 2, b.h + fr * 2, fr * 1.4); ctx.fill();
    ctx.restore();
    // a warm glow round the frame as it comes to life
    const glow = clamp(1 - Math.abs(this.aliveT - 0.6) / 0.8, 0, 1);
    if (glow > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 226, 122, ${0.8 * glow})`; ctx.lineWidth = fr * 0.8;
      ctx.shadowColor = '#ffe27a'; ctx.shadowBlur = fr * 3;
      roundRectPath(ctx, b.x - fr, b.y - fr, b.w + fr * 2, b.h + fr * 2, fr * 1.4); ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(b.x, b.y);
    paintScene(ctx, this.level.scene, b.w, b.h, Math.max(0, this.aliveT - 0.5));
    if (this.level.rim) paintRim(ctx, b.w, b.h);
    ctx.restore();
    const seams = clamp(1 - (this.aliveT - 0.1) / 0.5, 0, 1);
    if (seams > 0) {
      ctx.save();
      ctx.globalAlpha = seams;
      this.live.forEach((_, i) => {
        const c = cellRect(L, this.pieces[i]), sp = this.sprites[i];
        ctx.drawImage(sp.flat, c.x - sp.margin, c.y - sp.margin, L.cw + sp.margin * 2, L.ch + sp.margin * 2);
      });
      ctx.restore();
    }
    this.ps.draw(ctx);
    if (this.aliveT >= ALIVE_BEFORE_CARD) this.drawCard();
  }

  private drawCard(): void {
    const ctx = this.ctx, u = this.u();
    const card = showcase(this.w, this.h).card;
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    ctx.save();
    const cx = card.x + card.w / 2, cy = card.y + card.h / 2;
    ctx.translate(cx, cy); ctx.scale(pop, pop); ctx.translate(-cx, -cy);
    glassPanel(ctx, card.x, card.y, card.w, card.h, 24, 0.96);
    ctx.textAlign = 'center';
    const fs = Math.min(22, card.h * 0.11);
    heading(ctx, T('All done', 'Klaar'), cx, card.y + fs * 1.7, `900 ${Math.round(fs * Math.min(u, 1.4))}px Nunito, system-ui, sans-serif`, '#123047');
    const ids: Array<'retry' | 'next' | 'levels'> = this.easy ? ['retry', 'next']
      : this.levelIndex + 1 < LEVELS.length ? ['retry', 'next', 'levels'] : ['retry', 'levels'];
    const labelH = 18;
    const bh = Math.min(58, card.h * 0.3), bw = Math.min(86, (card.w - 32 - (ids.length - 1) * 12) / ids.length);
    const by = card.y + card.h - bh - labelH - 14;
    if (!this.easy) {
      const sy = card.y + fs * 1.7 + (by - (card.y + fs * 1.7)) / 2;
      const sr = Math.min(17, (by - card.y - fs * 1.7) * 0.32);
      for (let k = 0; k < 3; k++) {
        const shown = clamp(this.cardPop * 1.6 - k * 0.25, 0, 1);
        drawStar(ctx, cx + (k - 1) * sr * 2.5, sy, sr, k < this.earned, k < this.earned ? easeOutBack(shown) : 1);
      }
    }
    ctx.restore();
    const total = ids.length * bw + (ids.length - 1) * 12;
    ids.forEach((id, k) => {
      const x = cx - total / 2 + k * (bw + 12);
      this.iconButton(id, x, by, bw, bh, pop);
    });
  }

  /** A button that is a picture, with its word small underneath for whoever reads. */
  private iconButton(id: 'retry' | 'next' | 'levels', x: number, y: number, bw: number, bh: number, pop: number): void {
    const ctx = this.ctx;
    const tone = id === 'retry' ? '#4fae6e' : id === 'next' ? '#4f8fe0' : '#ffffff';
    const ink = id === 'levels' ? '#2b3a55' : '#ffffff';
    ctx.save();
    ctx.globalAlpha = clamp(pop, 0, 1);
    const face = chunkyButton(ctx, x, y, bw, bh, { tone, pressed: this.held === id });
    const s = Math.min(bw, bh) * 0.34;
    const ix = x + bw / 2, iy = face.y + bh * 0.48;
    if (id === 'retry') iconRetry(ctx, ix, iy, s, ink);
    else if (id === 'next') iconNext(ctx, ix, iy, s, ink);
    else iconAll(ctx, ix, iy, s, ink);
    ctx.fillStyle = '#123047';
    ctx.font = `800 12px Nunito, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const label = id === 'retry' ? T('Again', 'Opnieuw') : id === 'next' ? T('Next', 'Volgende') : T('All puzzles', 'Alle puzzels');
    ctx.fillText(label, x + bw / 2, y + bh + 17, bw + 10);
    ctx.restore();
    this.hits.push({ id, x, y, w: bw, h: bh });
  }

  // ---------- the list of puzzles ----------

  /** A puzzle's card picture: the still picture with its cut drawn over it, kept once drawn. */
  private thumb(i: number, w: number, h: number): HTMLCanvasElement {
    const key = `${i}:${Math.round(w)}x${Math.round(h)}`;
    const got = this.thumbs.get(key);
    if (got) return got;
    const l = LEVELS[i];
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * this.dpr)); c.height = Math.max(1, Math.round(h * this.dpr));
    const ctx = c.getContext('2d')!;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    paintScene(ctx, l.scene, w, h, -1);
    if (l.rim) paintRim(ctx, w, h);
    // the cut, so a child sees from the card how many pieces it is
    const ps = cut(l.cols, l.rows, 1000 + l.id);
    const cw = w / l.cols, ch = h / l.rows;
    ctx.lineJoin = 'round';
    for (const p of ps) {
      const path = piecePath2D(p, cw, ch, l.knob, p.col * cw, p.row * ch);
      ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.2; ctx.stroke(path);
      ctx.strokeStyle = 'rgba(40,30,20,0.35)'; ctx.lineWidth = 0.9; ctx.stroke(path);
    }
    this.thumbs.set(key, c);
    return c;
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u(), w = this.w, h = this.h;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#bfe6d6'); bg.addColorStop(1, '#8fcbbb');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    paintTable(ctx, w, h);
    ctx.textAlign = 'center';
    heading(ctx, T('Jigsaw', 'Legpuzzel'), Math.min(w / 2, w - 140 - 60 * u), 44, this.font('900', 26), '#123047');

    // two ways to keep Suri's corner free: leave the bottom strip, or the left strip; whichever
    // gives the bigger cards
    const wide = w > h;
    const cols = wide ? 4 : 2, rows = Math.ceil(LEVELS.length / cols);
    const gap = 12 * u;
    const option = (left: number, bottom: number): { cw: number; ch: number; x0: number; y0: number } => {
      const top = 70, aw = w - left - 12, ah = h - top - bottom;
      const cw0 = (aw - gap * (cols - 1)) / cols, ch0 = (ah - gap * (rows - 1)) / rows;
      const cw = Math.min(cw0, ch0 * (4 / 3), 300 * u), ch = cw * 0.75;
      const tw = cols * cw + (cols - 1) * gap, th = rows * ch + (rows - 1) * gap;
      return { cw, ch, x0: left + (aw - tw) / 2, y0: top + (ah - th) / 2 };
    };
    const a = option(12, 68), b = option(70, 12);
    const g = a.cw >= b.cw ? a : b;
    LEVELS.forEach((l, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = g.x0 + col * (g.cw + gap), y = g.y0 + row * (g.ch + gap);
      const open = this.unlocked(i);
      const prog = levelProgress(saveKey(l));
      const appear = easeOutBack(clamp(this.cardPop * 1.6 - i * 0.07, 0, 1));
      const since = this.lockTap ? this.t - this.lockTap.t : Infinity;
      const shake = this.lockTap?.i === i && since < LOCK_SHAKE ? Math.sin(since * 42) * 5 * (1 - since / LOCK_SHAKE) : 0;
      const pointed = this.lockTap !== null && since < LOCK_POINT && i === this.firstUnfinished();
      ctx.save();
      ctx.translate(x + g.cw / 2 + shake, y + g.ch / 2);
      const press = this.held === `level:${i}` ? 0.96 : 1;
      ctx.scale(appear * press, appear * press);
      ctx.translate(-g.cw / 2, -g.ch / 2);
      if (pointed) {
        const k = 0.5 + 0.5 * Math.sin(since * 7);
        ctx.strokeStyle = `rgba(255, 196, 60, ${0.6 + 0.4 * k})`;
        ctx.lineWidth = 3 + 2 * k;
        roundRectPath(ctx, -5, -5, g.cw + 10, g.ch + 10, 16); ctx.stroke();
      }
      ctx.save();
      ctx.shadowColor = 'rgba(20,50,50,0.3)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#fffaf0';
      roundRectPath(ctx, 0, 0, g.cw, g.ch, 14); ctx.fill();
      ctx.restore();
      const inset = 5;
      ctx.save();
      roundRectPath(ctx, inset, inset, g.cw - inset * 2, g.ch - inset * 2, 10); ctx.clip();
      ctx.drawImage(this.thumb(i, g.cw - inset * 2, g.ch - inset * 2), inset, inset, g.cw - inset * 2, g.ch - inset * 2);
      if (!open) { ctx.fillStyle = 'rgba(30, 40, 60, 0.45)'; ctx.fillRect(0, 0, g.cw, g.ch); }
      ctx.restore();
      // the number, and the stars won
      const br = Math.max(11, g.ch * 0.11);
      ctx.fillStyle = 'rgba(18, 48, 71, 0.78)';
      ctx.beginPath(); ctx.arc(inset + br + 3, inset + br + 3, br, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff'; ctx.font = `900 ${Math.round(br * 1.1)}px Nunito, system-ui, sans-serif`; ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), inset + br + 3, inset + br + 3 + br * 0.4);
      const sr = Math.max(7, g.ch * 0.075);
      const sw = sr * 2.4 * 3 + 8;
      glassPanel(ctx, g.cw - inset - sw - 4, g.ch - inset - sr * 2.4 - 4, sw, sr * 2.4, sr * 1.2, 0.88);
      for (let k = 0; k < 3; k++) drawStar(ctx, g.cw - inset - sw - 4 + 4 + sr * 1.2 + k * sr * 2.4, g.ch - inset - sr * 1.2 - 4, sr, k < prog.stars);
      if (!open) iconLock(ctx, g.cw / 2, g.ch / 2, Math.max(12, g.ch * 0.14));
      ctx.restore();
      this.hits.push({ id: `level:${i}`, x, y, w: g.cw, h: g.ch });
    });
    ctx.textAlign = 'left';
  }
}
