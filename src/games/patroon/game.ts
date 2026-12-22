/**
 * Patroontrein: a little train drives in, its wagons carry a pattern of coloured shapes that
 * repeats, and one or two wagons at the end (later in the middle) are empty. Below lie three or
 * four loose pieces. The child drags the one that goes on into the empty wagon, or taps it and it
 * goes by itself. If it is right it clicks in, the train toots and drives off, and the next one
 * drives in. If it is wrong the piece bounces gently back to its place: nothing is counted, nothing
 * is taken away, and the wagon only shakes its head for a moment. It practises noticing what repeats
 * and carrying a pattern on: AB, AAB, ABC, AABB, then colour and shape together. Rules, levels and
 * layout: `./model.ts`; drawing: `./paint.ts`.
 *
 * It is a quiet game (rule 6 in CLAUDE.md): nothing is said. The first move is shown once by the
 * coach's hand, the right piece carried to the first empty wagon (`save.taught` remembers it); after
 * nine seconds of nothing or three wrong pieces in a row the hand comes back for one beat. The line
 * Suri would say is kept for the bubble in the corner.
 *
 * A session ends (rule 2): a level is four trains, then a calm card with Suri and the trains that
 * were made, and a way to go again, go on, or choose another level. There is no clock and no score;
 * a level that was finished only gets a tick on its card. For three and under (`src/platform/who.ts`)
 * it is the first level only, with two pieces to choose from and three trains, then the card with
 * one button.
 */

import { clamp } from '../../util/math';
import { safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';
import { simpleNow } from '../../platform/who';
import { Coach, type Beat } from '../../platform/coach';
import { drawGuide } from '../../platform/guide';
import { bleedEdges, chunkyButton, easeInCubic, easeOutBack, easeOutCubic, fitText, glassPanel, heading, Particles } from '../../render/look';
import {
  EASY_CANDIDATES, EASY_LEVEL, EASY_TRAINS, firstOpen, GUIDE_CORNER, isComplete, isRight, layout, LEVELS, makeTrain, rngFor, slotFor,
  type Box, type Layout, type Level, type Piece, type Pt, type Train, pieceKey,
} from './model';
import { paintIcon, paintLoco, paintMark, paintMeadow, paintPiece, paintPlate, paintWagon } from './paint';
import { patroonSfx as sfx } from './patroonsfx';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'play' | 'won';
type Mode = 'arrive' | 'wait' | 'depart';
interface Hit { id: string; x: number; y: number; w: number; h: number }
interface Drag { slot: number; x: number; y: number; sx: number; sy: number; moved: number; id: number }
/** a piece on its way into a wagon */
interface Flight { piece: Piece; x0: number; y0: number; wagon: number; t: number; dur: number }
/** a wrong piece on its way back to its place, perhaps by way of the wagon it was sent to */
interface Bounce { piece: Piece; slot: number; x0: number; y0: number; via: Pt | null; t: number }

const TAUGHT = 'patroon';
const saveKey = (l: Level): string => `patroon:${l.id}`;
/** Dutch first: the voice pipeline and every spoken line start from it. */
const LINES = {
  levels: { nl: 'Maak het patroon af.', en: 'Make the pattern go on.' },
  play: { nl: 'Welke hoort in de lege wagon?', en: 'Which one goes in the empty wagon?' },
  right: { nl: 'Toet toet, daar gaat de trein.', en: 'Toot toot, off goes the train.' },
  wrong: { nl: 'Die niet. Probeer een andere.', en: 'Not that one. Try another.' },
  all: { nl: 'Alle treinen zijn weg.', en: 'Every train has gone.' },
} as const;
const line = (k: keyof typeof LINES): string => (NL() ? LINES[k].nl : LINES[k].en);

// How long things take. Looks, not rules: nothing here is measured against the child.
const ARRIVE_SECS = 1.5;
const HOLD_SECS = 0.55;
const DEPART_SECS = 2.1;
const FLY_RIGHT = 0.22;
const BOUNCE_SECS = 0.5;
/** a touch that moves less than this many pixels is a tap, not a drag */
const TAP_SLOP = 10;

export class Patroon {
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
  private trains = 4;
  private train: Train = makeTrain(LEVELS[0], rngFor(LEVELS[0], 0, 0));
  private filled: boolean[] = [];
  private mode: Mode = 'arrive';
  private modeT = 0;
  private settle = 0;
  private offset = 0;
  private spin = 0;
  private puff = 0;
  private drag: Drag | null = null;
  private flights: Flight[] = [];
  private bounces: Bounce[] = [];
  private pops = new Map<number, number>();
  private shake: { wagon: number; t: number } | null = null;
  private made: Train[] = [];
  private cardPop = 0;
  private note = '';
  private samples: Train[] | null = null;

  private coach = new Coach();
  private lesson = false;
  private hits: Hit[] = [];
  private held0: string | null = null;
  private ps = new Particles();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', () => this.onUp());
    canvas.addEventListener('pointercancel', () => this.onUp());
    (window as unknown as { __patroon?: Patroon }).__patroon = this;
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
    if (this.easy) this.start(EASY_LEVEL);
  }

  destroy(): void { cancelAnimationFrame(this.raf); }

  canBack(): boolean { return this.phase !== 'levels' && !this.easy; }
  back(): void {
    if (this.easy) return;
    this.phase = 'levels';
    this.cardPop = 0;
    this.drag = null; this.flights = []; this.bounces = [];
    this.coach.finish(); this.lesson = false;
  }

  /** The last line, for the guide in the corner to show again. */
  spoken(): string { return this.phase === 'levels' ? line('levels') : this.note; }

  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    const open = firstOpen(this.train, this.filled);
    return {
      phase: this.phase, easy: this.easy, level: this.level.id, round: this.round, trains: this.trains, mode: this.mode,
      unit: this.train.unit, vary: this.train.vary,
      wagons: this.train.wagons.map(pieceKey), gaps: this.train.gaps.slice(), filled: this.filled.slice(),
      candidates: this.train.candidates.map(pieceKey), open, answerSlot: open < 0 ? -1 : slotFor(this.train, open),
      dragging: !!this.drag, flights: this.flights.length, bounces: this.bounces.length,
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

  private lay(): Layout { return layout(this.w, this.h, this.u(), this.train.wagons.length, this.train.candidates.length); }

  /** where a wagon is on the screen right now, the train being on its way in or out or standing still */
  private wagonBox(L: Layout, i: number): Box {
    const b = L.wagons[i];
    return { x: b.x + this.offset, y: b.y, w: b.w, h: b.h };
  }

  private wagonCentre(L: Layout, i: number): Pt {
    const b = this.wagonBox(L, i);
    return { x: b.x + b.w / 2, y: b.y + b.h / 2 };
  }

  // ---------- levels and trains ----------

  private start(i: number): void {
    this.levelIndex = clamp(i, 0, LEVELS.length - 1);
    this.level = LEVELS[this.levelIndex];
    this.trains = this.easy ? EASY_TRAINS : this.level.trains;
    this.attempt++;
    this.round = 0; this.made = [];
    this.phase = 'play'; this.cardPop = 0;
    this.newTrain();
  }

  private newTrain(): void {
    const cands = this.easy ? EASY_CANDIDATES : this.level.candidates;
    this.train = makeTrain(this.level, rngFor(this.level, this.attempt + Math.floor(Math.random() * 1e6), this.round), cands);
    this.filled = this.train.wagons.map(() => false);
    this.flights = []; this.bounces = []; this.pops.clear(); this.shake = null; this.drag = null;
    this.mode = 'arrive'; this.modeT = 0; this.settle = 0;
    this.offset = this.arriveFrom();
    this.ps.clear();
    sfx.chug();
    this.say(line('play'));
  }

  private arriveFrom(): number { const L = this.lay(); return -(L.span.x + L.span.w + 20); }
  private departTo(): number { return this.w - this.lay().span.x + 20; }

  private taught(): void {
    this.lesson = false;
    if (!save.taught.includes(TAUGHT)) { save.taught.push(TAUGHT); persist(); }
  }

  private spotSlot(slot: number): { x: number; y: number; r: number } | null {
    const L = this.lay();
    return slot < 0 || !L.tray[slot] ? null : { x: L.tray[slot].x, y: L.tray[slot].y, r: L.trayR * 1.35 };
  }
  private spotWagon(i: number): { x: number; y: number; r: number } | null {
    if (i < 0) return null;
    const L = this.lay(), c = this.wagonCentre(L, i);
    return { x: c.x, y: c.y, r: Math.max(24, L.wagonW * 0.7) };
  }

  /** The hand carries the right piece to the first empty wagon: shown once, and again when stuck. */
  private handBeat(say: string, sayNl: string): Beat | null {
    if (firstOpen(this.train, this.filled) < 0) return null;
    return {
      act: 'drag', say, sayNl,
      at: () => this.spotSlot(slotFor(this.train, firstOpen(this.train, this.filled))),
      to: () => this.spotWagon(firstOpen(this.train, this.filled)),
    };
  }

  private beginLesson(): void {
    if (save.taught.includes(TAUGHT) || this.round !== 0) return;
    const b = this.handBeat('Put it in the empty wagon.', 'Zet hem in de lege wagon.');
    if (!b) return;
    this.coach.start([b], false);
    this.lesson = this.coach.busy;
  }

  // ---------- placing a piece ----------

  /** Try a tray piece in a wagon. `from` is where it is let go (a tap starts at the tray itself). */
  private place(slot: number, wagon: number, from: Pt, tapped: boolean): void {
    const piece = this.train.candidates[slot];
    const L = this.lay();
    if (wagon < 0 || this.filled[wagon]) { this.bounceBack(slot, from, null); return; }
    if (isRight(this.train, wagon, piece)) {
      this.filled[wagon] = true;
      this.flights.push({ piece, x0: from.x, y0: from.y, wagon, t: 0, dur: tapped ? 0.32 : FLY_RIGHT });
      sfx.pick();
      return;
    }
    // not that one: it goes there, shrugs and comes back, or if it was dropped it just goes home
    this.shake = { wagon, t: this.t };
    this.bounceBack(slot, from, tapped ? this.wagonCentre(L, wagon) : null);
    sfx.back();
    this.coach.trouble('wrong');
    this.say(line('wrong'));
  }

  private bounceBack(slot: number, from: Pt, via: Pt | null): void {
    this.bounces.push({ piece: this.train.candidates[slot], slot, x0: from.x, y0: from.y, via, t: 0 });
  }

  private landed(f: Flight): void {
    this.pops.set(f.wagon, this.t);
    sfx.click();
    const L = this.lay(), c = this.wagonCentre(L, f.wagon);
    this.ps.spawn('spark', c.x, c.y, 10, { colour: '#ffe28a', speed: 130 * this.u(), size: 5 * this.u(), max: 0.6 });
  }

  private depart(): void {
    this.mode = 'depart'; this.modeT = 0;
    sfx.toot();
    this.say(line('right'));
  }

  private afterDepart(): void {
    this.made.push(this.train);
    this.round++;
    if (this.round >= this.trains) { this.finish(); return; }
    this.newTrain();
  }

  private finish(): void {
    this.phase = 'won'; this.cardPop = 0;
    // the tick on the level's card; a finished level scores nothing (stars are 0)
    recordLevelResult(saveKey(this.level), this.trains, 0, true);
    sfx.complete();
    this.say(line('all'));
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    this.coach.update(dt);
    if (this.lesson && !this.coach.busy) this.taught();
    if (this.phase !== 'play') return;
    const L = this.lay();
    const prev = this.offset;
    this.modeT += dt;
    if (this.mode === 'arrive') {
      const k = clamp(this.modeT / ARRIVE_SECS, 0, 1);
      this.offset = this.arriveFrom() * (1 - easeOutCubic(k));
      if (k >= 1) { this.offset = 0; this.mode = 'wait'; this.modeT = 0; this.beginLesson(); }
    } else if (this.mode === 'depart') {
      const k = clamp((this.modeT - HOLD_SECS) / DEPART_SECS, 0, 1);
      this.offset = this.departTo() * easeInCubic(k);
      if (k >= 1) { this.afterDepart(); return; }
    }
    this.spin += (this.offset - prev) / Math.max(8, L.wagonW * 0.13);
    // smoke from the chimney while it moves, and now and then while it waits
    this.puff -= dt;
    const moving = Math.abs(this.offset - prev) > 0.5 || (this.mode === 'depart' && this.modeT < HOLD_SECS);
    if (this.puff <= 0) {
      this.puff = moving ? 0.16 : 0.9;
      const cx = L.loco.x + L.loco.w * 0.82 + this.offset, cy = L.loco.y + L.loco.h * 0.1;
      this.ps.spawn('dust', cx, cy, 1, { colour: '#ffffff', speed: 24 * this.u(), size: L.wagonW * 0.14, max: 1.1, grav: -26, spread: 0.7 });
    }

    for (let i = this.flights.length - 1; i >= 0; i--) {
      const f = this.flights[i];
      f.t += dt;
      if (f.t >= f.dur) { this.flights.splice(i, 1); this.landed(f); }
    }
    for (let i = this.bounces.length - 1; i >= 0; i--) {
      this.bounces[i].t += dt;
      if (this.bounces[i].t >= BOUNCE_SECS) this.bounces.splice(i, 1);
    }
    if (this.mode === 'wait' && !this.drag) {
      if (isComplete(this.train, this.filled) && !this.flights.length) {
        this.settle += dt;
        if (this.settle > 0.45) this.depart();
      } else if (!this.coach.busy && !this.flights.length) {
        this.coach.trouble('idle', dt);
        this.coach.offer(this.handBeat('Put it in the empty wagon.', 'Zet hem in de lege wagon.'));
      }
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
      if (id?.startsWith('level:')) { sfx.tap(); this.start(Number(id.slice(6))); }
      return;
    }
    if (this.phase === 'won') {
      if (id === 'retry') { sfx.tap(); this.start(this.levelIndex); }
      else if (id === 'next') { sfx.tap(); this.start(Math.min(LEVELS.length - 1, this.levelIndex + 1)); }
      else if (id === 'levels') { sfx.tap(); this.phase = 'levels'; this.cardPop = 0; }
      return;
    }
    if (!id?.startsWith('slot:') || this.mode !== 'wait' || this.drag) return;
    const slot = Number(id.slice(5));
    this.drag = { slot, x: p.x, y: p.y, sx: p.x, sy: p.y, moved: 0, id: e.pointerId };
    try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has none */ }
  }

  private onMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    this.coach.played();
    const p = this.at(e);
    d.x = p.x; d.y = p.y;
    d.moved = Math.max(d.moved, Math.hypot(p.x - d.sx, p.y - d.sy));
  }

  /** where the dragged piece is drawn: lifted above the finger so the finger does not hide it */
  private dragPoint(d: Drag): Pt { return { x: d.x, y: d.y - (d.moved < TAP_SLOP ? 0 : this.lay().trayR * 0.9) }; }

  private onUp(): void {
    const d = this.drag;
    this.held0 = null;
    if (!d) return;
    this.drag = null;
    const L = this.lay();
    if (this.mode !== 'wait') return;
    if (d.moved < TAP_SLOP) {
      // a tap: it goes to the first empty wagon by itself
      this.place(d.slot, firstOpen(this.train, this.filled), L.tray[d.slot], true);
      return;
    }
    const at = this.dragPoint(d);
    let best = -1, bd = L.wagonW * 1.1;
    for (const g of this.train.gaps) {
      if (this.filled[g]) continue;
      const c = this.wagonCentre(L, g), dist = Math.hypot(c.x - at.x, c.y - at.y);
      if (dist < bd) { bd = dist; best = g; }
    }
    if (best < 0) { this.bounceBack(d.slot, at, null); sfx.back(); return; }
    this.place(d.slot, best, at, false);
  }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    if (this.phase === 'levels') this.drawLevels();
    else { this.drawPlay(); if (this.phase === 'won') this.drawEnd(); }
    ctx.textAlign = 'left';
  }

  private drawPlay(): void {
    const ctx = this.ctx, u = this.u();
    const L = this.lay();
    paintMeadow(ctx, this.w, this.h, L.rail, this.t);
    for (let i = 0; i < this.trains; i++) paintMark(ctx, L.dots.x + 18 * u + i * 40 * u, L.dots.y, 9 * u, i < this.made.length);

    // which empty wagon a held piece would go into
    let over = -1;
    if (this.drag && this.drag.moved >= TAP_SLOP) {
      const at = this.dragPoint(this.drag);
      let bd = L.wagonW * 1.1;
      for (const g of this.train.gaps) {
        if (this.filled[g]) continue;
        const c = this.wagonCentre(L, g), dist = Math.hypot(c.x - at.x, c.y - at.y);
        if (dist < bd) { bd = dist; over = g; }
      }
    }
    const sh = this.shake && this.t - this.shake.t < 0.5 ? this.shake : null;
    this.train.wagons.forEach((p, i) => {
      const inFlight = this.flights.some(f => f.wagon === i);
      const popT = this.pops.get(i);
      paintWagon(ctx, this.wagonBox(L, i), {
        piece: this.filled[i] && !inFlight || !this.train.gaps.includes(i) ? p : null,
        t: this.t, spin: this.spin,
        pop: popT === undefined ? undefined : (this.t - popT) / 0.4,
        breathe: this.mode === 'wait' && this.train.gaps.includes(i) && !this.filled[i],
        over: over === i,
        shake: sh && sh.wagon === i ? (this.t - sh.t) / 0.5 : undefined,
      });
    });
    paintLoco(ctx, { x: L.loco.x + this.offset, y: L.loco.y, w: L.loco.w, h: L.loco.h }, this.spin, this.t);
    this.ps.draw(ctx);

    // the tray: every piece has its own plate, and a piece that is held leaves an empty one
    this.train.candidates.forEach((c, k) => {
      const s = L.tray[k], held = this.drag?.slot === k;
      const wobble = this.mode === 'wait' && !this.drag && !this.coach.busy ? Math.sin(this.t * 2.2 + k * 1.3) * L.trayR * 0.04 : 0;
      paintPlate(ctx, s.x, s.y, L.trayR, held);
      if (!held) paintPiece(ctx, c, s.x, s.y + wobble, L.trayR * 0.74);
      if (this.mode === 'wait' && !isComplete(this.train, this.filled)) {
        this.hits.push({ id: `slot:${k}`, x: s.x - L.trayR * 1.15, y: s.y - L.trayR * 1.15, w: L.trayR * 2.3, h: L.trayR * 2.3 });
      }
    });
    // pieces in the air
    for (const f of this.flights) {
      const c = this.wagonCentre(L, f.wagon), k = easeOutCubic(clamp(f.t / f.dur, 0, 1));
      paintPiece(ctx, f.piece, f.x0 + (c.x - f.x0) * k, f.y0 + (c.y - f.y0) * k - Math.sin(k * Math.PI) * L.trayR * 0.5, L.trayR * (0.74 - 0.26 * k));
    }
    for (const b of this.bounces) {
      const home = L.tray[b.slot];
      let x: number, y: number;
      if (b.via) {
        // there, a shrug, and back with a hop
        const k = b.t / BOUNCE_SECS;
        if (k < 0.4) { const j = easeOutCubic(k / 0.4); x = b.x0 + (b.via.x - b.x0) * j; y = b.y0 + (b.via.y - b.y0) * j; }
        else { const j = easeOutBack(clamp((k - 0.4) / 0.6, 0, 1)); x = b.via.x + (home.x - b.via.x) * j; y = b.via.y + (home.y - b.via.y) * j - Math.sin(clamp((k - 0.4) / 0.6, 0, 1) * Math.PI) * L.trayR * 0.5; }
      } else {
        const j = easeOutBack(clamp(b.t / BOUNCE_SECS, 0, 1));
        x = b.x0 + (home.x - b.x0) * j; y = b.y0 + (home.y - b.y0) * j;
      }
      paintPiece(ctx, b.piece, x, y, L.trayR * 0.74);
    }
    if (this.drag) {
      const at = this.dragPoint(this.drag);
      ctx.save();
      ctx.shadowColor = 'rgba(30,20,60,0.35)'; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 6 * u;
      paintPiece(ctx, this.train.candidates[this.drag.slot], at.x, at.y, L.trayR * 0.9);
      ctx.restore();
    }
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

  /** A train as a row of small squares, its empty wagons dashed (or filled in, for the card at the end). */
  private miniTrain(t: Train, cx: number, cy: number, s: number, filledIn: boolean): void {
    const ctx = this.ctx;
    const n = t.wagons.length, x0 = cx - (n * s) / 2;
    t.wagons.forEach((p, i) => {
      const x = x0 + i * s;
      ctx.fillStyle = '#fff6df';
      ctx.beginPath(); ctx.roundRect(x + 1, cy - s / 2 + 1, s - 2, s - 2, s * 0.2); ctx.fill();
      if (filledIn || !t.gaps.includes(i)) paintPiece(ctx, p, x + s / 2, cy, s * 0.34);
      else {
        ctx.save();
        ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(123,79,176,0.8)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.roundRect(x + 3, cy - s / 2 + 3, s - 6, s - 6, s * 0.16); ctx.stroke();
        ctx.restore();
      }
    });
  }

  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    ctx.fillStyle = 'rgba(30, 24, 60, 0.42)'; ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(360 * u, this.w - 28 * u), ch = Math.min(330 * u, this.h - 20 * u);
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.textAlign = 'center';
    heading(ctx, T('Every train has gone', 'Alle treinen zijn weg'), this.w / 2, y + 36 * u, this.font('900', 18), '#2b2140');
    // Suri, pleased, and the trains that were made, one under the other
    const guideH = Math.min(78 * u, ch * 0.26);
    drawGuide(ctx, x + 18 * u + guideH * 0.35, y + 50 * u + guideH, guideH, { pose: 'cheer', t: this.t });
    const n = this.made.length;
    const rowGap = Math.min(24 * u, (ch - 150 * u) / Math.max(1, n));
    const maxN = Math.max(1, ...this.made.map(m => m.wagons.length));
    const s = Math.min(22 * u, (cw - 30 * u - guideH * 0.9) / maxN);
    const rx = x + cw - 14 * u - (maxN * s) / 2;
    this.made.forEach((m, i) => this.miniTrain(m, rx, y + 60 * u + i * rowGap, s, true));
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
    if (more) { this.button('next', T('Next', 'Volgende'), 'next', bx, by, bw, bh, '#fdfbf6', '#3a2a5a'); bx += bw + gap; }
    this.button('levels', T('All levels', 'Alle niveaus'), 'levels', bx, by, bw, bh, '#fdfbf6', '#3a2a5a');
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u();
    paintMeadow(ctx, this.w, this.h, this.h * 0.8, this.t);
    ctx.textAlign = 'center';
    heading(ctx, T('Pattern Train', 'Patroontrein'), this.w / 2, 44 * u, this.font('900', 25), '#2b2140');
    ctx.fillStyle = 'rgba(43,33,64,0.72)'; ctx.font = this.font('700', 12.5);
    ctx.fillText(line('levels'), this.w / 2, 66 * u, this.w - 140 * u);
    if (!this.samples) this.samples = LEVELS.map(L => makeTrain(L, rngFor(L, 3, 1)));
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
      const done = levelProgress(saveKey(L)).completed;
      const press = this.held0 === `level:${i}` ? 0.97 : 1;
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2); ctx.scale(press, press); ctx.translate(-(x + cw / 2), -(y + chh / 2));
      ctx.save();
      ctx.shadowColor = 'rgba(40,30,80,0.22)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = '#fffdf6';
      ctx.beginPath(); ctx.roundRect(x, y, cw, chh, 16 * u); ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#3b78d8';
      ctx.beginPath(); ctx.arc(x + 22 * u, y + 22 * u, 14 * u, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = this.font('900', 15); ctx.textAlign = 'center';
      ctx.fillText(String(L.id), x + 22 * u, y + 27.5 * u);
      ctx.textAlign = 'left'; ctx.fillStyle = '#2b2140';
      ctx.font = this.font('900', 13);
      fitText(ctx, NL() ? L.nameNl : L.name, x + 42 * u, y + 26.5 * u, cw - 50 * u, 2);
      // the picture: a train of this level with its empty wagons dashed
      const smp = this.samples![i];
      this.miniTrain(smp, x + cw / 2, y + chh - 32 * u, Math.min(28 * u, (cw - 20 * u) / smp.wagons.length), false);
      if (done) {
        ctx.strokeStyle = '#3fa95a'; ctx.lineWidth = 3 * u; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const cx = x + cw - 18 * u, cy = y + 22 * u;
        ctx.beginPath(); ctx.moveTo(cx - 7 * u, cy); ctx.lineTo(cx - 2 * u, cy + 6 * u); ctx.lineTo(cx + 8 * u, cy - 6 * u); ctx.stroke();
      }
      ctx.restore();
      this.hits.push({ id: `level:${i}`, x: this.w / 2 + (x - this.w / 2) * squeeze, y: listTop + (y - listTop) * squeeze, w: cw * squeeze, h: chh * squeeze });
    });
    ctx.restore();
    ctx.textAlign = 'left';
  }
}
