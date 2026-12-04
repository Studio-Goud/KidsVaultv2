/**
 * Stippen verbinden - numbered dots; join them in order and the picture comes alive.
 *
 * The child taps the next dot, or draws a finger along the way; a line follows. When the last
 * dot has been joined the line runs on to the first, the outline fills with colour from the
 * middle outward, and the picture moves (a fish swims, a rocket flies, a cat waves its tail). A
 * set is three pictures, and then it is over: a calm card, and a choice of going again or
 * choosing another size.
 *
 * Nothing is counted against anybody (rule 2 in CLAUDE.md): a dot that is not the next one just
 * wobbles, and after `HINT_AFTER` quiet seconds the next dot pulses softly. There is no clock
 * inside a picture and no score. The ladder (`./model.ts`) grows the counting range 5, 5, 8, 10,
 * 12, 15, 18, 20; the first level has pips beside each numeral, so a child who cannot read a
 * numeral yet can count the dot.
 *
 * What it practises: counting in order, and recognising a numeral. The page is quiet (rule 6): the
 * hand from the coach shows the first join once, and `say()` keeps a line for Suri's bubble.
 */

import { clamp, TAU } from '../../util/math';
import { GUIDE_KEEP, safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { persist, recordLevelResult, save } from '../../util/storage';
import { bleedEdges, chunkyButton, easeOutBack, glassPanel, heading, hexA, Particles, roundRectPath, type Ctx } from '../../render/look';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';
import { simpleNow } from '../../platform/who';
import { Coach, type Beat, type Spot } from '../../platform/coach';
import {
  HINT_AFTER, LEVELS, SIMPLE_LEVELS, advanceStep, current, isOver, minGap, newSession, nextPicture, pictureById, tapDot,
  type Level, type Session,
} from './model';
import { INK, paintBackdrop, paintDot, paintLine, paintMini, paintPaper, paintPicture, screenPts, type Board } from './paint';
import { stippenSfx as sfx } from './stippensfx';

type Phase = 'levels' | 'play' | 'won';
interface Rect { x: number; y: number; w: number; h: number }
interface Hit extends Rect { id: string }
interface Lay extends Board { u: number; pad: number }

const saveKey = (l: Level): string => `stippen:${l.id}`;
const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** Seconds the last dot takes to run on to the first. */
const CLOSE_SECONDS = 0.7;
/** Seconds the colour takes to spread. */
const FILL_SECONDS = 1.1;
/** Seconds a living picture is shown before the next one comes; a tap after `ALIVE_MIN` goes on sooner. */
const ALIVE_HOLD = 4.6;
const ALIVE_MIN = 1.4;
/** A finger's half-width in CSS pixels: a hit box is never smaller than 44 across. */
const FINGER_HALF = 22;

const PICTURE_LINE = (): string => T('Join the dots from 1 upwards.', 'Verbind de stippen van 1 omhoog.');

export class Stippen {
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

  private phase: Phase = 'levels';
  private easy = simpleNow();
  private levelIndex = 0;
  private level: Level = LEVELS[0];
  private s: Session = newSession(LEVELS[0], 1);
  private seed = Math.floor(Math.random() * 1e9);

  // the picture
  private closeT = 0;
  private fillT = 0;
  private aliveT = 0;
  private sparkT = 0;
  private wobble: number[] = [];
  private quiet = 0;
  private hint = false;
  private lineFlash = 0;

  // the finger
  private dragging = false;
  private finger: { x: number; y: number } | null = null;

  private coach = new Coach();
  private lessons: string[] = [];
  private hits: Hit[] = [];
  private held: string | null = null;
  private ps = new Particles();
  private note = '';
  private cardPop = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', () => this.onUp());
    canvas.addEventListener('pointercancel', () => this.onUp());
    (window as unknown as { __stippen?: Stippen }).__stippen = this;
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
    else this.note = T('Pick how many dots. Then join them from 1 upwards.', 'Kies hoeveel stippen. Verbind ze dan van 1 omhoog.');
  }

  destroy(): void { cancelAnimationFrame(this.raf); }

  canBack(): boolean { return this.phase !== 'levels' && !this.easy; }
  back(): void {
    if (this.easy) return;
    this.phase = 'levels'; this.cardPop = 0; this.dragging = false; this.coach.finish();
  }

  /** The last thing said, for Suri in the corner to show again. */
  spoken(): string { return this.note; }
  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    const pl = this.phase === 'play' ? current(this.s) : null;
    return {
      phase: this.phase, level: this.level.id, easy: this.easy, picture: pl?.pic.id ?? null, dots: pl?.pts.length ?? 0,
      joined: this.s.joined, next: this.s.joined, step: this.s.step, round: this.s.at, rounds: this.s.set.length,
      hint: this.hint, coach: this.coach.busy, lessons: this.lessons.slice(), note: this.note,
      size: { w: this.w, h: this.h }, board: this.phase === 'play' ? { ...this.lay() } : null,
      buttons: this.hits.map(b => ({ id: b.id, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: Math.round(b.w), h: Math.round(b.h) })),
    };
  }

  /** Test hook: where dot `i` is on the screen, in the canvas's own coordinates. */
  debugDot(i: number): { x: number; y: number } {
    const pl = current(this.s), L = this.lay(), q = pl.pts[i];
    return { x: Math.round(L.bx + q[0] * L.S), y: Math.round(L.by + q[1] * L.S) };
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
  }

  /**
   * The picture is a square, as large as fits once the top band (the progress of the set on the
   * left, the home button on the right) and Suri's corner are kept free. On a tall screen Suri's
   * corner is a band along the bottom; on a wide one a column on the left. The dots sit inside the
   * square with a margin, so none of them is under the paper's edge.
   */
  private lay(): Lay {
    const u = this.u(), w = this.w, h = this.h;
    const keep = GUIDE_KEEP + 4;
    const top = 66 * u;
    const area = h >= w
      ? { x: 8 * u, y: top, w: w - 16 * u, h: h - top - keep - 4 * u }
      : { x: keep + 4 * u, y: top, w: w - keep - 4 * u - 12 * u, h: h - top - 8 * u };
    const pad = 22 * u; // a dot's radius and a bit: no dot may hang over the paper's edge
    const S = Math.max(40, Math.min(area.w, area.h) - 2 * pad);
    return { u, pad, S, bx: area.x + (area.w - S) / 2, by: area.y + (area.h - S) / 2 };
  }

  /** The drawn size of a dot: big while there is room, never more than a bit under half the gap to the next. */
  private dotRadius(L: Lay, gapUnit: number): number {
    const cap = (this.level.pips ? 34 : 26) * L.u;
    return clamp(gapUnit * L.S * 0.42, 14, cap);
  }

  // ---------- levels and pictures ----------

  private start(i: number): void {
    if (this.easy) this.level = SIMPLE_LEVELS[i % SIMPLE_LEVELS.length];
    else { this.levelIndex = clamp(i, 0, LEVELS.length - 1); this.level = LEVELS[this.levelIndex]; }
    this.seed = (this.seed * 1103515245 + 12345 + Date.now()) >>> 0;
    this.s = newSession(this.level, this.seed);
    this.phase = 'play'; this.cardPop = 0;
    this.ps.clear();
    this.loadPicture();
    this.teach();
  }

  private loadPicture(): void {
    this.closeT = 0; this.fillT = 0; this.aliveT = 0; this.sparkT = 0;
    this.wobble = current(this.s).pts.map(() => 0);
    this.quiet = 0; this.hint = false; this.lineFlash = 0;
    this.dragging = false; this.finger = null;
    this.say(PICTURE_LINE());
  }

  /** One look at the first join, once ever: the hand goes from dot 1 to dot 2. */
  private teach(): void {
    this.lessons = [];
    if (save.taught.includes('stippen.drag')) { this.coach.start([], true); return; }
    this.lessons.push('stippen.drag');
    const beat: Beat = {
      act: 'drag', at: () => this.dotSpot(0), to: () => this.dotSpot(1),
      say: 'Join 1 to 2.', sayNl: 'Verbind 1 met 2.',
    };
    this.coach.start([beat], false);
  }

  private dotSpot(i: number): Spot {
    const L = this.lay(), pl = current(this.s), c = this.debugDot(i);
    return { x: c.x, y: c.y, r: this.dotRadius(L, minGap(pl.pts)) * 1.5 };
  }

  private taught(): void {
    let changed = false;
    for (const k of this.lessons) if (!save.taught.includes(k)) { save.taught.push(k); changed = true; }
    if (changed) persist();
    this.lessons = [];
  }

  // ---------- playing ----------

  private join(i: number, byDrag: boolean): void {
    if (this.s.step !== 'dots') return;
    const r = tapDot(this.s, i);
    if (r === 'ignored') return;
    if (r === 'wrong') {
      // no penalty and no count: the dot just shakes its head, once, and only for a tap (a finger
      // passing over dots on its way to the right one is not a mistake)
      if (!byDrag) { this.wobble[i] = 1; sfx.wobble(); }
      return;
    }
    this.coach.played();
    if (this.coach.busy && this.coach.listening && this.coach.did()) this.taught();
    this.quiet = 0; this.hint = false;
    const L = this.lay(), c = this.debugDot(i);
    sfx.join(this.s.joined);
    this.ps.spawn('spark', c.x, c.y, 7, { colour: current(this.s).pic.colour, speed: 90 * L.u, size: 5 * L.u, max: 0.6 });
    if (r === 'closed') {
      this.closeT = 0; this.dragging = false; this.finger = null;
      sfx.close();
    }
  }

  private finishSet(): void {
    this.phase = 'won'; this.cardPop = 0;
    recordLevelResult(saveKey(this.level), 1, 1, true);
    sfx.complete();
    this.say(T('All done. A good moment to stop.', 'Klaar. Een mooi moment om te stoppen.'));
  }

  private goOn(): void {
    nextPicture(this.s);
    if (isOver(this.s)) this.finishSet(); else this.loadPicture();
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    this.lineFlash = Math.max(0, this.lineFlash - dt * 3);
    if (this.phase !== 'play') return;
    for (let i = 0; i < this.wobble.length; i++) this.wobble[i] = Math.max(0, this.wobble[i] - dt * 2.2);
    const pl = current(this.s), L = this.lay();

    switch (this.s.step) {
      case 'dots':
        this.coach.update(dt);
        if (this.lessons.length && !this.coach.busy) this.taught();
        // a short pause without progress: the next dot pulses softly; it is a hint, not a timer
        if (!this.dragging && !this.coach.busy) this.quiet += dt;
        if (!this.hint && this.quiet >= HINT_AFTER) this.hint = true;
        break;
      case 'closing':
        this.closeT = Math.min(1, this.closeT + dt / CLOSE_SECONDS);
        if (this.closeT >= 1) { advanceStep(this.s); this.fillT = 0; sfx.fill(); }
        break;
      case 'filling':
        this.fillT = Math.min(1, this.fillT + dt / FILL_SECONDS);
        if (this.fillT >= 1) {
          advanceStep(this.s); this.aliveT = 0; sfx.alive();
          const c = this.centreOf(L);
          this.ps.spawn('spark', c.x, c.y, 16, { colour: '#ffffff', speed: 150 * L.u, size: 7 * L.u, max: 0.9 });
        }
        break;
      case 'alive': {
        this.aliveT += dt;
        // a little something drifts off the picture while it moves
        this.sparkT -= dt;
        if (this.sparkT <= 0) {
          this.sparkT = 0.16;
          const c = this.centreOf(L), kind = pl.pic.alive;
          if (kind === 'swim') this.ps.spawn('bubble', c.x, c.y - L.S * 0.05, 1, { colour: 'rgba(255,255,255,0.8)', size: 6 * L.u, speed: 20 * L.u, max: 1.4 });
          else if (kind === 'fly') this.ps.spawn('spark', c.x, c.y + L.S * 0.42, 2, { colour: '#ffb347', vx: 0, vy: 140 * L.u, size: 8 * L.u, max: 0.5, grav: 0 });
          else this.ps.spawn('spark', c.x + (Math.random() - 0.5) * L.S * 0.7, c.y + (Math.random() - 0.5) * L.S * 0.5, 1, { colour: '#ffffff', speed: 30 * L.u, size: 6 * L.u, max: 0.8, grav: -20 });
        }
        if (this.aliveT >= ALIVE_HOLD) this.goOn();
        break;
      }
    }
  }

  /** Where the middle of the picture is now, for things that come out of it. */
  private centreOf(L: Lay): { x: number; y: number } {
    const pl = current(this.s);
    let x = 0, y = 0;
    for (const q of pl.pts) { x += q[0]; y += q[1]; }
    return { x: L.bx + x / pl.pts.length * L.S, y: L.by + y / pl.pts.length * L.S };
  }

  // ---------- input ----------

  private at(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left - this.sl, y: e.clientY - r.top - this.st };
  }

  private hitAt(p: { x: number; y: number }): string | null {
    for (let i = this.hits.length - 1; i >= 0; i--) if (!this.hits[i].id.startsWith('dot:') && inside(this.hits[i], p.x, p.y)) return this.hits[i].id;
    return null;
  }

  /** The dot whose hit box holds the point, the nearest one where boxes overlap on a small screen. */
  private dotAt(p: { x: number; y: number }): number {
    let best = -1, bd = Infinity;
    for (const b of this.hits) {
      if (!b.id.startsWith('dot:') || !inside(b, p.x, p.y)) continue;
      const d = Math.hypot(b.x + b.w / 2 - p.x, b.y + b.h / 2 - p.y);
      if (d < bd) { bd = d; best = Number(b.id.slice(4)); }
    }
    return best;
  }

  private onDown(e: PointerEvent): void {
    unlockAudio();
    const p = this.at(e);
    if (this.phase === 'play') {
      if (this.coach.tappedGuide(p.x, p.y)) return;
      // while the hand is showing, a touch means "I have seen it"; once it has handed over, the
      // touch is the child's own and goes on to the dots
      if (this.lessons.length && this.coach.busy && !this.coach.listening) { if (this.coach.did()) this.taught(); return; }
      this.coach.played();
      if (this.s.step === 'alive' && this.aliveT >= ALIVE_MIN) { this.goOn(); return; }
    }
    const id = this.hitAt(p);
    this.held = id;
    if (id) {
      if (id.startsWith('level:')) { sfx.tap(); this.start(Number(id.slice(6))); }
      else if (id === 'retry') { sfx.tap(); this.start(this.easy ? 0 : this.levelIndex); }
      else if (id === 'levels') { sfx.tap(); this.phase = 'levels'; this.cardPop = 0; }
      return;
    }
    if (this.phase === 'play' && this.s.step === 'dots') {
      this.dragging = true; this.finger = p; this.quiet = 0;
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has none */ }
      const i = this.dotAt(p);
      if (i >= 0) this.join(i, false);
    }
  }

  private onMove(e: PointerEvent): void {
    if (!this.dragging) return;
    this.finger = this.at(e);
    this.quiet = 0;
    const i = this.dotAt(this.finger);
    if (i >= 0) this.join(i, true);
  }

  private onUp(): void { this.held = null; this.dragging = false; this.finger = null; }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    paintBackdrop(ctx, this.w, this.h, this.t);
    if (this.phase === 'levels') { this.drawLevels(); return; }
    const L = this.lay();
    this.drawProgress(L);
    paintPaper(ctx, L, L.pad);
    this.drawBoard(L);
    this.ps.draw(ctx);
    if (this.phase === 'play' && this.s.step === 'dots') this.coach.draw(ctx, this.w, this.h, L.u, NL(), (wt, s) => this.font(wt, s));
    if (this.phase === 'won') this.drawEnd();
    ctx.textAlign = 'left';
  }

  private drawBoard(L: Lay): void {
    const ctx = this.ctx;
    if (this.phase !== 'play') return;
    const s = this.s, pl = current(s), n = pl.pts.length;
    const pts = screenPts(pl.pts, L);
    if (s.step === 'filling' || s.step === 'alive') {
      paintPicture(ctx, pl, L, { fill: s.step === 'alive' ? 1 : this.fillT, alive: s.step === 'alive' ? this.aliveT : -1, t: this.t });
      return;
    }
    const lw = Math.max(4, L.S * 0.014);
    paintLine(ctx, pts, s.joined, s.step === 'closing' ? this.closeT : 0, lw);
    // the line follows the finger from the last joined dot, so a drawing finger is never alone
    if (this.dragging && this.finger && s.step === 'dots') {
      const a = pts[s.joined - 1];
      ctx.save();
      ctx.strokeStyle = hexA('#ff8a3d', 0.45); ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.setLineDash([lw * 1.6, lw * 1.6]);
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(this.finger.x, this.finger.y); ctx.stroke();
      ctx.restore();
    }
    const r = this.dotRadius(L, minGap(pl.pts));
    const half = Math.max(FINGER_HALF, r * 1.05);
    const pulse = this.hint ? 0.5 + 0.5 * Math.sin(this.t * 4.2) : 0;
    // drawn from the top of the pile down to 1, so a low number is never hidden by a high one
    for (let i = n - 1; i >= 0; i--) {
      const [x, y] = pts[i];
      const state = i < s.joined ? 'joined' : i === s.joined ? 'next' : 'wait';
      paintDot(ctx, x, y, r, {
        n: i + 1, state, pips: this.level.pips, colour: pl.pic.colour, wobble: this.wobble[i] ?? 0,
        hint: state === 'next' ? pulse : 0, t: this.t,
      });
      if (s.step === 'dots') this.hits.push({ id: `dot:${i}`, x: x - half, y: y - half, w: half * 2, h: half * 2 });
    }
  }

  /** Top left: the pictures of this set, one small round each; the ones done are in their colour. */
  private drawProgress(L: Lay): void {
    if (this.phase !== 'play') return;
    const ctx = this.ctx, u = L.u, n = this.s.set.length;
    const step = 30 * u, pw = 20 * u + n * step - 4 * u, ph = 42 * u, x0 = 10 * u, y0 = 10 * u;
    glassPanel(ctx, x0, y0, pw, ph, 16 * u, 0.85);
    for (let i = 0; i < n; i++) {
      const cx = x0 + 12 * u + step / 2 + i * step - 2 * u, cy = y0 + ph / 2;
      const done = i < this.s.at || (i === this.s.at && (this.s.step === 'filling' || this.s.step === 'alive'));
      const now = i === this.s.at;
      ctx.beginPath(); ctx.arc(cx, cy, (now ? 11 : 9) * u, 0, TAU);
      ctx.fillStyle = done ? this.s.set[i].pic.colour : 'rgba(255,255,255,0.9)'; ctx.fill();
      ctx.lineWidth = 2.4 * u; ctx.strokeStyle = now ? INK : hexA(INK, 0.35); ctx.stroke();
    }
  }

  /** A button with a picture first and a word beside it, so it can be pressed without reading. */
  private button(id: string, icon: 'again' | 'levels', label: string, x: number, y: number, bw: number, bh: number, tone: string, ink: string): void {
    const ctx = this.ctx, u = this.u();
    const face = chunkyButton(ctx, x, y, bw, bh, { tone, pressed: this.held === id });
    const ix = x + 24 * u, iy = face.y + bh / 2, s = 12 * u;
    ctx.save();
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 3.2 * u; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (icon === 'again') {
      ctx.beginPath(); ctx.arc(ix, iy, s * 0.75, -Math.PI * 0.2, Math.PI * 1.45); ctx.stroke();
      const a = -Math.PI * 0.2, hx = ix + Math.cos(a) * s * 0.75, hy = iy + Math.sin(a) * s * 0.75;
      ctx.beginPath(); ctx.moveTo(hx + s * 0.4, hy - s * 0.05); ctx.lineTo(hx - s * 0.05, hy - s * 0.45); ctx.lineTo(hx - s * 0.15, hy + s * 0.25); ctx.closePath(); ctx.fill();
    } else {
      for (const [gx, gy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        roundRectPath(ctx, ix + gx * s * 0.42 - s * 0.32, iy + gy * s * 0.42 - s * 0.32, s * 0.64, s * 0.64, s * 0.14); ctx.fill();
      }
    }
    ctx.restore();
    ctx.fillStyle = ink;
    ctx.font = this.font('900', 14);
    ctx.textAlign = 'center';
    ctx.fillText(label, x + bw / 2 + 14 * u, face.y + bh * 0.62, bw - 50 * u);
    this.hits.push({ id, x, y, w: bw, h: bh });
  }

  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    ctx.fillStyle = 'rgba(20, 24, 40, 0.35)';
    ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(this.w - 24 * u, 360 * u), ch = Math.min(this.h - 20 * u, this.easy ? 250 * u : 262 * u);
    const x = (this.w - cw) / 2, y = (this.h - ch) / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.textAlign = 'center';
    heading(ctx, T('All done', 'Klaar'), this.w / 2, y + 42 * u, this.font('900', 22), INK);
    // the pictures of this set, finished, side by side
    const n = this.s.set.length, sz = Math.min(80 * u, (cw - 40 * u) / n - 8 * u), gap = 12 * u;
    const rowW = n * sz + (n - 1) * gap, rx = this.w / 2 - rowW / 2;
    this.s.set.forEach((pl, i) => paintMini(ctx, pl, rx + i * (sz + gap), y + 62 * u, sz, true, false));
    ctx.restore();
    const bh = 50 * u, by = y + ch - bh - 18 * u;
    if (this.easy) {
      const bw = Math.min(200 * u, cw - 40 * u);
      this.button('retry', 'again', T('One more', 'Nog een keer'), this.w / 2 - bw / 2, by, bw, bh, '#4fae6e', '#ffffff');
      return;
    }
    const gap2 = 8 * u, bw = (cw - 24 * u - gap2) / 2, x0 = x + 12 * u;
    this.button('retry', 'again', T('Again', 'Nog een keer'), x0, by, bw, bh, '#4fae6e', '#ffffff');
    this.button('levels', 'levels', T('Choose', 'Kiezen'), x0 + bw + gap2, by, bw, bh, '#fdfbf6', '#28324a');
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u(), w = this.w, h = this.h;
    const title = T('Dot to Dot', 'Stippen verbinden');
    let size = 24;
    ctx.font = this.font('900', size);
    // the title stays clear of the home button, which is 126 wide at the top right
    while (size > 14 && ctx.measureText(title).width > w - 126 - 28 * u) { size -= 1; ctx.font = this.font('900', size); }
    ctx.textAlign = 'center';
    heading(ctx, title, 14 * u + ctx.measureText(title).width / 2, 44 * u, this.font('900', size), INK);
    ctx.textAlign = 'center';
    const cols = w > h ? 4 : w > 600 * u ? 4 : 2;
    const rows = Math.ceil(LEVELS.length / cols);
    const pad = 10 * u, top = 70 * u, bottom = GUIDE_KEEP + 4;
    const cw = Math.min(200 * u, (w - 24 * u - (cols - 1) * pad) / cols);
    const chh = Math.min(cw * 1.1, (h - top - bottom - (rows - 1) * pad) / rows);
    const x0 = (w - (cols * cw + (cols - 1) * pad)) / 2;
    LEVELS.forEach((lv, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = x0 + col * (cw + pad), y = top + row * (chh + pad);
      const appear = easeOutBack(clamp(this.cardPop * 1.5 - i * 0.06, 0, 1));
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2); ctx.scale(appear, appear); ctx.translate(-(x + cw / 2), -(y + chh / 2));
      ctx.save();
      ctx.shadowColor = 'rgba(30, 50, 70, 0.28)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = 'rgba(255, 253, 246, 0.95)';
      roundRectPath(ctx, x, y, cw, chh, 16 * u); ctx.fill();
      ctx.restore();
      // the first picture of the level, as its dots: the card shows how many there are
      const pl = { pic: pictureById(lv.pictures[0]), pts: pictureById(lv.pictures[0]).pts.slice(), flip: false };
      const side = Math.min(cw - 28 * u, chh - 52 * u);
      paintMini(ctx, pl, x + (cw - side) / 2, y + 10 * u, side, false, true);
      ctx.fillStyle = INK; ctx.font = this.font('900', 17);
      ctx.fillText(`1 – ${lv.dots}`, x + cw / 2, y + chh - 14 * u);
      ctx.restore();
      this.hits.push({ id: `level:${i}`, x, y, w: cw, h: chh });
    });
  }
}
