/**
 * Schuifpuzzel - a sliding puzzle, on the tile Bouwen en vormen.
 *
 * One of the Legpuzzel's pictures cut into square wooden tiles, with one square left empty. Tap a
 * tile next to the empty square, or push it there, and it slides in. When every tile is back in
 * place, the missing last piece drops into the corner and the picture comes to life, as it does
 * in the Legpuzzel. Then a card: the same again, the next one, or all of them. Nothing is timed,
 * nothing is counted down, and every puzzle ends (rule 2).
 *
 * It is a quiet game (rule 6). Nothing in it needs a word: the first slide is done once by a hand
 * (`save.taught`), and the hand comes back after nine seconds of nothing or three taps on a tile
 * that cannot move (`STUCK_SECONDS`, `STUCK_WRONGS` in `src/platform/coach.ts`). On the first two
 * levels the empty square glows and the tiles that can move wiggle now and then; a tile that
 * cannot move only shakes. Every button is a picture: an eye to see the whole picture for a
 * moment, a tile with a mark for the little dots or numbers in each corner, and crossing arrows to
 * shuffle again.
 *
 * The ages on the shelf start at four. A child of two or three who opens it anyway (`simpleNow()`)
 * gets four squares pushed two moves out of place, over and over with a new picture, and no list,
 * no stars and no buttons beyond the card. Rules in `./model.ts`, drawing in `./paint.ts` and the
 * Legpuzzel's pictures, sound in `./schuifsfx.ts`.
 */

import { clamp, TAU } from '../../util/math';
import { safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import {
  bleedEdges, chunkyButton, drawStar, easeInCubic, easeInOut, easeOutBack, glassPanel, handCursor, heading, Particles, roundRectPath, type Ctx,
} from '../../render/look';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';
import { simpleNow } from '../../platform/who';
import { STUCK_SECONDS, STUCK_WRONGS } from '../../platform/coach';
import { ALIVE_BEFORE_CARD, showcase } from '../legpuzzel/model';
import { iconAll, iconEye, iconLock, iconNext, iconRetry, paintScene, paintTable } from '../legpuzzel/paint';
import { sceneSound } from '../legpuzzel/legpuzzelsfx';
import {
  LEVELS, blankOf, canMove, cellRect, followPath, isSolved, layoutFor, lockedLine, markFor, movable, posAt, shuffle, simpleLevel, slide,
  slideDir, starsFor, FRAME, type Board, type Layout, type Level, type Rect,
} from './model';
import { iconMarks, iconShuffle, paintEmptyGlow, paintMark, paintTile, paintTray } from './paint';
import { schuifSfx as sfx } from './schuifsfx';

type Phase = 'levels' | 'play' | 'alive';
interface Hit { id: string; x: number; y: number; w: number; h: number }

const saveKey = (l: Level): string => `schuif:${l.id}`;
const TAUGHT = 'schuif';
/** one loop of the hand's slide, in seconds; it shows it twice */
const DEMO_LOOP = 2.2;
/** how long the picture stays over the board after a tap on the eye. Product decision. */
const EYE_SECS = 3;
/** a press that moves less than this is a tap; a push of more than PUSH of a cell slides it */
const TAP_PX = 10;
const PUSH = 0.35;
/** how a tile that cannot move answers a tap, and how long a wiggle lasts */
const SHAKE_SECS = 0.45;
const WIGGLE_SECS = 0.9;
/** on the levels that show what can move, it wiggles again after this much stillness */
const WIGGLE_EVERY = 4;
/** the last piece's fall into its corner, before the picture comes to life */
const DROP_SECS = 0.6;
const LOCK_SHAKE = 0.5;
const LOCK_POINT = 2.4;

export class Schuif {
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
  private simpleK = 0;
  private attempt = 0;

  private board: Board = [];
  private path: number[] = [];
  /** where each tile is drawn, in cells, easing toward where it lies */
  private disp: Array<{ c: number; r: number }> = [];
  private lay: Layout | null = null;
  private layKey = '';
  private picture: HTMLCanvasElement | null = null;

  private drag: { pos: number; sx: number; sy: number; moved: boolean; off: number } | null = null;
  private moves = 0;
  private misses = 0;
  private missesSinceHelp = 0;
  private idle = 0;
  private demo: { pos: number; t: number } | null = null;
  private demoWait = 0;
  private eyeT = 0;
  private marks = false;
  private wiggleT = 0;
  private shake: { pos: number; t: number } | null = null;
  private earned = 0;

  private aliveT = 0;
  private fired = { drop: false, done: false, sound: false };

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
    canvas.addEventListener('pointercancel', () => { this.drag = null; this.held = null; });
    (window as unknown as { __schuif?: Schuif }).__schuif = this;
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
      phase: this.phase, easy: this.easy, level: this.level.id, scene: this.level.scene,
      cols: this.level.cols, rows: this.level.rows, board: this.board.slice(), blank: blankOf(this.board),
      movable: this.board.length ? movable(this.board, this.level.cols, this.level.rows) : [],
      hint: this.path[0] ?? -1, pathLength: this.path.length, solved: this.board.length ? isSolved(this.board) : false,
      moves: this.moves, misses: this.misses, earned: this.earned, marks: this.marks,
      eye: Math.round(this.eyeT * 10) / 10, demo: this.demo ? { pos: this.demo.pos } : null,
      idle: Math.round(this.idle * 10) / 10, aliveT: Math.round(this.aliveT * 10) / 10, note: this.note,
      size: { w: this.w, h: this.h },
      boardRect: L ? { x: Math.round(L.board.x), y: Math.round(L.board.y), w: Math.round(L.board.w), h: Math.round(L.board.h) } : null,
      buttons: this.hits.map(b => ({ id: b.id, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: Math.round(b.w), h: Math.round(b.h) })),
    };
  }

  /** For tests and the audit: slide the tile at `pos` as a tap would, or solve the board. */
  debugSlide(pos: number): boolean { return this.phase === 'play' ? this.trySlide(pos) : false; }
  debugSolve(): void {
    let guard = 2000;
    while (this.phase === 'play' && this.path.length && guard-- > 0) this.trySlide(this.path[0]);
  }

  // ---------- layout ----------

  private u(): number { return uiScale(this.w, this.h); }
  private font(weight: string, size: number): string { return `${weight} ${Math.round(size * this.u())}px Nunito, system-ui, sans-serif`; }

  private resize(): void {
    const safe = safeArea();
    this.st = safe.top; this.sb = safe.bottom; this.sl = safe.left; this.sr = safe.right;
    const fullW = Math.max(1, window.innerWidth), fullH = Math.max(1, window.innerHeight);
    this.w = Math.max(1, fullW - this.sl - this.sr);
    this.h = Math.max(1, fullH - this.st - this.sb);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(fullW * this.dpr);
    this.canvas.height = Math.round(fullH * this.dpr);
    this.thumbs.clear();
    if (this.board.length) this.relayout();
  }

  /** Board and buttons for this screen, and the picture painted again at the new size. */
  private relayout(): void {
    const l = this.level;
    const key = `${this.w}x${this.h}:${l.scene}:${l.cols}x${l.rows}:${this.dpr}`;
    if (key === this.layKey && this.lay) return;
    this.layKey = key;
    this.drag = null;
    const L = layoutFor(this.w, this.h, l.cols, l.rows);
    this.lay = L;
    const pic = document.createElement('canvas');
    pic.width = Math.max(1, Math.round(L.board.w * this.dpr));
    pic.height = Math.max(1, Math.round(L.board.h * this.dpr));
    const pc = pic.getContext('2d')!;
    pc.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    paintScene(pc, l.scene, L.board.w, L.board.h, -1);
    this.picture = pic;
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
    this.drag = null;
    this.ps.clear();
    this.say(T('Choose a puzzle.', 'Kies een puzzel.'));
  }

  private start(i: number): void {
    this.attempt++;
    if (this.easy) { this.simpleK = Math.max(0, i); this.level = simpleLevel(this.simpleK); }
    else { this.levelIndex = clamp(i, 0, LEVELS.length - 1); this.level = LEVELS[this.levelIndex]; }
    const l = this.level;
    const seed = (l.id * 7919 + this.simpleK * 31 + this.attempt * 104729 + Math.floor(Math.random() * 1e6)) >>> 0;
    const sh = shuffle(l.cols, l.rows, l.shuffle, seed);
    this.board = sh.board;
    this.path = sh.path;
    this.disp = [];
    this.board.forEach((tile, pos) => { this.disp[tile] = { c: pos % l.cols, r: Math.floor(pos / l.cols) }; });
    this.layKey = '';
    this.relayout();
    this.phase = 'play';
    this.moves = 0; this.misses = 0; this.missesSinceHelp = 0; this.idle = 0; this.eyeT = 0; this.earned = 0;
    this.aliveT = 0; this.fired = { drop: false, done: false, sound: false };
    this.cardPop = 0;
    this.demo = null;
    this.shake = null;
    this.wiggleT = l.showMovable ? WIGGLE_SECS : 0;
    this.ps.clear();
    this.drag = null;
    // the first time, the hand shows what to do before anyone has to ask
    this.demoWait = !save.taught.includes(TAUGHT) ? 0.9 : -1;
    this.say(T('Slide a piece into the empty square.', 'Schuif een stukje naar het lege vakje.'));
  }

  private taught(): void {
    if (!save.taught.includes(TAUGHT)) { save.taught.push(TAUGHT); persist(); }
  }

  /** The hand: a tap on the tile that leads home, and a see-through copy sliding into the gap. */
  private help(): void {
    if (this.phase !== 'play' || !this.path.length) return;
    this.demo = { pos: this.path[0], t: 0 };
    this.idle = 0; this.missesSinceHelp = 0;
    this.wiggleT = WIGGLE_SECS;
  }

  /** Slide the tile at `pos` if it can go; true when it went. */
  private trySlide(pos: number): boolean {
    const l = this.level;
    const emptyWas = blankOf(this.board);
    const next = slide(this.board, l.cols, l.rows, pos);
    if (!next) return false;
    this.board = next;
    this.path = followPath(this.path, pos, emptyWas);
    this.moves++;
    this.idle = 0;
    this.demo = null;
    this.demoWait = -1;
    sfx.slide();
    this.taught();
    if (isSolved(this.board)) this.finish();
    return true;
  }

  private miss(pos: number): void {
    this.shake = { pos, t: 0 };
    sfx.stuck();
    // the simple shape has no mistakes in it; elsewhere three of these bring the hand back
    if (!this.easy) { this.misses++; this.missesSinceHelp++; }
    if (this.level.showMovable) this.wiggleT = WIGGLE_SECS;
  }

  private finish(): void {
    this.phase = 'alive';
    this.aliveT = 0;
    this.demo = null;
    this.drag = null;
    if (this.easy) this.earned = 3;
    else {
      this.earned = starsFor(this.moves, this.level.shuffle);
      recordLevelResult(saveKey(this.level), this.moves, this.earned, true);
    }
    this.say(T('Look, the picture comes to life.', 'Kijk, het plaatje komt tot leven.'));
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.ps.update(dt);
    this.cardPop = Math.min(1, this.cardPop + dt * ((this.phase === 'alive' && this.aliveT >= ALIVE_BEFORE_CARD) || this.phase === 'levels' ? 2.6 : 0));
    this.eyeT = Math.max(0, this.eyeT - dt);
    this.wiggleT = Math.max(0, this.wiggleT - dt);
    if (this.shake) { this.shake.t += dt; if (this.shake.t > SHAKE_SECS) this.shake = null; }
    // tiles glide to where they lie, quickly: a slide is a small thing
    const cols = this.level.cols;
    const k = 1 - Math.exp(-dt * 16);
    this.board.forEach((tile, pos) => {
      const d = this.disp[tile];
      if (!d || this.drag?.pos === pos) return;
      d.c += (pos % cols - d.c) * k; d.r += (Math.floor(pos / cols) - d.r) * k;
    });
    if (this.phase === 'alive') { this.updateAlive(dt); return; }
    if (this.phase !== 'play' || !this.lay) return;

    if (this.demoWait >= 0) {
      this.demoWait -= dt;
      if (this.demoWait < 0) this.help();
    }
    if (this.demo) {
      this.demo.t += dt;
      if (this.demo.t >= DEMO_LOOP * 2) this.demo = null;
      return;
    }
    if (!this.drag) {
      this.idle += dt;
      if (this.level.showMovable && this.idle > 0 && this.wiggleT === 0 && this.idle % WIGGLE_EVERY < dt) this.wiggleT = WIGGLE_SECS;
      if (this.idle >= STUCK_SECONDS || this.missesSinceHelp >= STUCK_WRONGS) this.help();
    }
  }

  private updateAlive(dt: number): void {
    this.aliveT += dt;
    const L = this.lay;
    if (!L) return;
    if (!this.fired.drop && this.aliveT >= DROP_SECS) {
      this.fired.drop = true;
      sfx.drop();
      const c = cellRect(L, this.level.cols, this.board.length - 1);
      this.ps.spawn('spark', c.x + c.w / 2, c.y + c.h / 2, 12, { colour: '#fff1a8', speed: 120, size: 5, max: 0.6 });
    }
    if (!this.fired.done && this.aliveT > DROP_SECS + 0.2) {
      this.fired.done = true;
      sfx.complete();
      const b = L.board;
      for (let i = 0; i < 4; i++) this.ps.spawn('spark', b.x + b.w * (0.2 + i * 0.2), b.y + b.h * 0.3, 8, { colour: i % 2 ? '#ffe27a' : '#ffffff', speed: 160, size: 6, max: 0.9 });
    }
    if (!this.fired.sound && this.aliveT > DROP_SECS + 0.9) { this.fired.sound = true; sceneSound(this.level.scene); }
  }

  /** Where the board is drawn: where it was played, then over to where it is shown off. */
  private boardNow(): Rect {
    const b = this.lay!.board;
    if (this.phase !== 'alive') return b;
    const to = showcase(this.w, this.h).board;
    const k = easeInOut(clamp((this.aliveT - DROP_SECS - 0.9) / 0.7, 0, 1));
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
      if (h.id.startsWith('tile:')) continue;
      if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) return h.id;
    }
    return null;
  }

  private onDown(e: PointerEvent): void {
    unlockAudio();
    const p = this.at(e);
    const hit = this.hitAt(p);
    if (hit) { this.held = hit; this.press(hit); return; }
    if (this.phase !== 'play' || this.drag || !this.lay) return;
    const l = this.level;
    const pos = posAt(this.lay, l.cols, l.rows, p.x, p.y);
    if (pos < 0 || pos === blankOf(this.board)) return;
    this.idle = 0;
    // a child's own finger on the board ends the hand's showing, so the two never move at once
    this.demo = null;
    this.demoWait = -1;
    this.drag = { pos, sx: p.x, sy: p.y, moved: false, off: 0 };
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has nothing to capture */ }
  }

  private onMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d || !this.lay) return;
    const p = this.at(e);
    const dx = p.x - d.sx, dy = p.y - d.sy;
    if (Math.hypot(dx, dy) > TAP_PX) d.moved = true;
    // a tile that can move follows the finger along its one road, and no further than the gap
    const dir = slideDir(this.board, this.level.cols, this.level.rows, d.pos);
    if (dir.dc || dir.dr) d.off = clamp((dx * dir.dc) / this.lay.cw + (dy * dir.dr) / this.lay.ch, 0, 1);
  }

  private onUp(e: PointerEvent): void {
    this.held = null;
    const d = this.drag;
    if (!d || !this.lay) return;
    this.onMove(e);
    this.drag = null;
    const l = this.level;
    const can = canMove(this.board, l.cols, l.rows, d.pos);
    if (can && (!d.moved || d.off >= PUSH)) {
      // carry on from where the finger left it, so a push does not jump back first
      const tile = this.board[d.pos], dir = slideDir(this.board, l.cols, l.rows, d.pos);
      const dd = this.disp[tile];
      if (dd) { dd.c = d.pos % l.cols + dir.dc * d.off; dd.r = Math.floor(d.pos / l.cols) + dir.dr * d.off; }
      this.trySlide(d.pos);
      return;
    }
    if (can) {
      // pushed a little and let go: it slides back where it was
      const tile = this.board[d.pos], dir = slideDir(this.board, l.cols, l.rows, d.pos);
      const dd = this.disp[tile];
      if (dd) { dd.c = d.pos % l.cols + dir.dc * d.off; dd.r = Math.floor(d.pos / l.cols) + dir.dr * d.off; }
      return;
    }
    this.miss(d.pos);
  }

  private press(id: string): void {
    if (id.startsWith('level:')) {
      const i = Number(id.slice(6));
      sfx.tap();
      if (this.unlocked(i)) this.start(i);
      else { this.lockTap = { i, t: this.t }; this.say(lockedLine(i, NL())); }
    } else if (id === 'eye') {
      this.eyeT = EYE_SECS; sfx.eye(); this.idle = 0;
    } else if (id === 'marks') {
      this.marks = !this.marks; sfx.marks(); this.idle = 0;
    } else if (id === 'again') {
      sfx.shuffle(); this.start(this.easy ? this.simpleK : this.levelIndex);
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
    const b = this.lay.board;
    paintTray(ctx, b.x, b.y, b.w, b.h, FRAME);
    this.drawEmpty();
    this.drawTiles(b, 1);
    this.drawEyeOver();
    this.drawDemo();
    this.ps.draw(ctx);
    if (!this.easy) this.drawButtons();
  }

  /** On the levels that show it, the empty square glows: "something goes here". */
  private drawEmpty(): void {
    if (!this.level.showMovable && !this.demo) return;
    const c = cellRect(this.lay!, this.level.cols, blankOf(this.board));
    paintEmptyGlow(this.ctx, c.x, c.y, c.w, c.h, 0.65 + 0.35 * Math.sin(this.t * 4));
  }

  /** How far a tile is nudged now: a push, a wiggle toward the gap, or a shake. In pixels. */
  private nudge(pos: number): { x: number; y: number } {
    const l = this.level, L = this.lay!;
    let x = 0, y = 0;
    const dir = slideDir(this.board, l.cols, l.rows, pos);
    if (this.drag?.pos === pos) { x += dir.dc * this.drag.off * L.cw; y += dir.dr * this.drag.off * L.ch; }
    if (this.wiggleT > 0 && (dir.dc || dir.dr) && this.phase === 'play') {
      const k = Math.sin((WIGGLE_SECS - this.wiggleT) * 22) * Math.sin((this.wiggleT / WIGGLE_SECS) * Math.PI);
      const a = Math.min(L.cw, L.ch) * 0.06 * Math.max(0, k);
      x += dir.dc * a; y += dir.dr * a;
    }
    if (this.shake?.pos === pos) {
      const s = this.shake.t;
      x += Math.sin(s * 46) * 6 * (1 - s / SHAKE_SECS);
    }
    return { x, y };
  }

  /** Every tile in its square of the board rect `b`; `alpha` fades them over the living picture. */
  private drawTiles(b: Rect, alpha: number): void {
    const ctx = this.ctx, l = this.level, pic = this.picture;
    if (!pic) return;
    const n = this.board.length;
    const cw = b.w / l.cols, ch = b.h / l.rows;
    const pw = pic.width / l.cols, ph = pic.height / l.rows;
    ctx.save();
    ctx.globalAlpha = alpha;
    // the tile being moved is drawn last, so it slides over its neighbours and never under them
    const order = this.board.map((_, pos) => pos).sort((a, c) => Number(this.drag?.pos === a) - Number(this.drag?.pos === c));
    for (const pos of order) {
      const tile = this.board[pos];
      if (tile === n - 1) continue;
      const d = this.disp[tile];
      const nd = this.phase === 'play' ? this.nudge(pos) : { x: 0, y: 0 };
      const x = b.x + d.c * cw + nd.x, y = b.y + d.r * ch + nd.y;
      paintTile(ctx, pic, (tile % l.cols) * pw, Math.floor(tile / l.cols) * ph, pw, ph, x, y, cw, ch);
      if (this.marks && this.phase === 'play') {
        const s = Math.max(9, Math.min(cw, ch) * 0.13);
        paintMark(ctx, x + s + 5, y + s + 5, s, markFor(tile, n));
      }
      if (this.phase === 'play') this.hits.push({ id: `tile:${pos}`, x: b.x + (pos % l.cols) * cw, y: b.y + Math.floor(pos / l.cols) * ch, w: cw, h: ch });
    }
    ctx.restore();
  }

  /** The eye: the whole picture over the board for a moment, tiles faint beneath. */
  private drawEyeOver(): void {
    if (this.eyeT <= 0 || !this.picture) return;
    const ctx = this.ctx, b = this.lay!.board;
    const k = Math.min(1, this.eyeT * 2, (EYE_SECS - this.eyeT) * 6);
    ctx.save();
    ctx.globalAlpha = 0.92 * k;
    ctx.drawImage(this.picture, b.x, b.y, b.w, b.h);
    ctx.restore();
  }

  /**
   * The hand. It presses on the tile that leads home, and a see-through copy of it slides into the
   * empty square along a dotted road, which is ringed. It is never a sentence.
   */
  private drawDemo(): void {
    const d = this.demo;
    if (!d || !this.lay || !this.picture) return;
    const ctx = this.ctx, l = this.level, L = this.lay, u = this.u();
    const from = cellRect(L, l.cols, d.pos), to = cellRect(L, l.cols, blankOf(this.board));
    const ph = (d.t % DEMO_LOOP) / DEMO_LOOP;
    const move = easeInOut(clamp((ph - 0.25) / 0.4, 0, 1));
    const fade = ph < 0.08 ? ph / 0.08 : ph > 0.86 ? Math.max(0, 1 - (ph - 0.86) / 0.14) : 1;
    const x = from.x + (to.x - from.x) * move, y = from.y + (to.y - from.y) * move;
    ctx.save();
    ctx.globalAlpha = fade * (0.5 + 0.4 * Math.sin(this.t * 6));
    ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = Math.max(3, 3 * u);
    roundRectPath(ctx, to.x + 3, to.y + 3, to.w - 6, to.h - 6, Math.min(to.w, to.h) * 0.12); ctx.stroke();
    ctx.restore();
    if (move > 0) {
      const tile = this.board[d.pos], pic = this.picture;
      const pw = pic.width / l.cols, phh = pic.height / l.rows;
      ctx.save();
      ctx.globalAlpha = 0.7 * fade;
      paintTile(ctx, pic, (tile % l.cols) * pw, Math.floor(tile / l.cols) * phh, pw, phh, x, y, L.cw, L.ch);
      ctx.restore();
    }
    const hs = Math.max(22, 24 * u);
    const press = ph > 0.12 && ph < 0.7 ? 1 : 0;
    ctx.save(); ctx.globalAlpha = fade;
    handCursor(ctx, x + L.cw / 2 + hs * 0.15, y + L.ch / 2 + hs * 0.2, hs, press);
    ctx.restore();
  }

  private drawButtons(): void {
    const ctx = this.ctx, L = this.lay!;
    const round = (id: string, r: Rect, tone: string, icon: (cx: number, cy: number) => void): void => {
      const face = chunkyButton(ctx, r.x, r.y, r.w, r.h, { tone, pressed: this.held === id, radius: r.w / 2 });
      icon(r.x + r.w / 2, face.y + r.h / 2 - 1);
      this.hits.push({ id, ...r });
    };
    round('eye', L.eye, this.eyeT > 0 ? '#ffe9a8' : '#ffffff', (x, y) => iconEye(ctx, x, y, L.eye.w * 0.3, this.eyeT > 0 ? 1 : 0.75 + 0.25 * Math.abs(Math.sin(this.t * 0.7))));
    round('marks', L.marks, this.marks ? '#ffe9a8' : '#ffffff', (x, y) => iconMarks(ctx, x, y, L.marks.w * 0.26, this.marks));
    round('again', L.again, '#ffffff', (x, y) => iconShuffle(ctx, x, y, L.again.w * 0.24, '#2b3a55'));
  }

  // ---------- the picture comes to life ----------

  private drawAlive(): void {
    const ctx = this.ctx, l = this.level, L = this.lay!;
    const b = this.boardNow();
    const fr = FRAME;
    const live = this.aliveT - DROP_SECS;
    if (live < 0.15) {
      // the board as it was, and the missing piece falling into its corner
      paintTray(ctx, b.x, b.y, b.w, b.h, fr);
      this.drawTiles(b, 1);
      const pic = this.picture!;
      const k = easeInCubic(clamp(this.aliveT / DROP_SECS, 0, 1));
      const pos = this.board.length - 1, c = cellRect(L, l.cols, pos);
      const pw = pic.width / l.cols, ph = pic.height / l.rows;
      const y = c.y - (c.y + c.h + 20) * (1 - k);
      paintTile(ctx, pic, (pos % l.cols) * pw, Math.floor(pos / l.cols) * ph, pw, ph, c.x, y, c.w, c.h);
      this.ps.draw(ctx);
      return;
    }
    ctx.save();
    ctx.shadowColor = 'rgba(30,40,60,0.3)'; ctx.shadowBlur = fr * 2; ctx.shadowOffsetY = fr * 0.6;
    const wood = ctx.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
    wood.addColorStop(0, '#e9b57a'); wood.addColorStop(1, '#c98a4c');
    ctx.fillStyle = wood;
    roundRectPath(ctx, b.x - fr, b.y - fr, b.w + fr * 2, b.h + fr * 2, fr * 1.2); ctx.fill();
    ctx.restore();
    const glow = clamp(1 - Math.abs(live - 0.6) / 0.8, 0, 1);
    if (glow > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(255, 226, 122, ${0.8 * glow})`; ctx.lineWidth = fr * 0.8;
      ctx.shadowColor = '#ffe27a'; ctx.shadowBlur = fr * 3;
      roundRectPath(ctx, b.x - fr, b.y - fr, b.w + fr * 2, b.h + fr * 2, fr * 1.2); ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(b.x, b.y);
    paintScene(ctx, l.scene, b.w, b.h, Math.max(0, live - 0.5));
    ctx.restore();
    // the seams between the tiles fade away as the picture wakes up
    const seams = clamp(1 - (live - 0.15) / 0.5, 0, 1);
    if (seams > 0) {
      this.drawTiles(b, seams);
      const pic = this.picture!, pos = this.board.length - 1;
      const cw = b.w / l.cols, ch = b.h / l.rows, pw = pic.width / l.cols, ph = pic.height / l.rows;
      ctx.save(); ctx.globalAlpha = seams;
      paintTile(ctx, pic, (pos % l.cols) * pw, Math.floor(pos / l.cols) * ph, pw, ph, b.x + (pos % l.cols) * cw, b.y + Math.floor(pos / l.cols) * ch, cw, ch);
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
    ids.forEach((id, k) => this.iconButton(id, cx - total / 2 + k * (bw + 12), by, bw, bh, pop));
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

  /** A puzzle's card picture: the still picture cut into its grid, the corner square empty. */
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
    const cw = w / l.cols, ch = h / l.rows;
    ctx.fillStyle = '#8a5a30';
    ctx.fillRect((l.cols - 1) * cw, (l.rows - 1) * ch, cw, ch);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2;
    for (let k = 1; k < l.cols; k++) { ctx.beginPath(); ctx.moveTo(k * cw, 0); ctx.lineTo(k * cw, h); ctx.stroke(); }
    for (let k = 1; k < l.rows; k++) { ctx.beginPath(); ctx.moveTo(0, k * ch); ctx.lineTo(w, k * ch); ctx.stroke(); }
    this.thumbs.set(key, c);
    return c;
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u(), w = this.w, h = this.h;
    paintTable(ctx, w, h);
    ctx.textAlign = 'center';
    heading(ctx, T('Slide Puzzle', 'Schuifpuzzel'), Math.min(w / 2, w - 140 - 60 * u), 44, this.font('900', 26), '#123047');
    const wide = w > h;
    const cols = wide ? 4 : 2, rows = Math.ceil(LEVELS.length / cols);
    const gap = 12 * u;
    // two ways to keep Suri's corner free: leave the bottom strip, or the left strip
    const option = (left: number, bottom: number): { cw: number; ch: number; x0: number; y0: number } => {
      const top = 70, aw = w - left - 12, ah = h - top - bottom;
      const cw0 = (aw - gap * (cols - 1)) / cols, ch0 = (ah - gap * (rows - 1)) / rows;
      const cw = Math.min(cw0, ch0 * (4 / 3), 300 * u), ch = cw * 0.75;
      const tw = cols * cw + (cols - 1) * gap, th = rows * ch + (rows - 1) * gap;
      return { cw, ch, x0: left + (aw - tw) / 2, y0: top + (ah - th) / 2 };
    };
    const a = option(12, 68), bb = option(70, 12);
    const g = a.cw >= bb.cw ? a : bb;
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
