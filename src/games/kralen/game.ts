/**
 * Kralenketting: a necklace on a string, a pattern of beads, and a few empty places at the end.
 *
 * The child drags the right bead from the bowl to the first empty place, or taps it and then taps
 * the place. A bead that does not belong there wobbles and goes back, and the right one in the
 * bowl lights up; nothing is lost. When the string is full the necklace closes and Suri wears it.
 * It practises seeing a pattern and carrying it on: by colour, by shape, by size, by two things at
 * once, a pattern that grows, a mistake to find, and on the last level a start the child makes
 * and Suri carries on. Rules and the generator per level: `./model.ts`.
 *
 * It is a quiet game (rule 6 in CLAUDE.md): nothing is said. The first move is shown once by the
 * coach's hand (`save.taught` remembers it); after nine seconds of nothing or three wrong beads the
 * hand comes back for one beat. The line Suri would say is kept for the bubble in the corner.
 *
 * For three and under (`src/platform/who.ts`) there is one necklace shape: two beads that differ in
 * colour and in shape, by turns, one empty place, and a bowl with only those two in it. No stars
 * and no list of levels. Stars elsewhere count necklaces with no wrong bead (`starsFor`).
 */

import { clamp, TAU } from '../../util/math';
import { safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';
import { simpleNow } from '../../platform/who';
import { Coach, type Beat } from '../../platform/coach';
import { drawGuide } from '../../platform/guide';
import {
  bleedEdges, chunkyButton, drawStar as drawStarGem, easeInOut, easeOutBack, fitText, glassPanel, heading, Particles,
} from '../../render/look';
import {
  accepts, GUIDE_CORNER, layout, LEVELS, LINES, makePuzzle, rightInTray, rngFor, SIMPLE_LEVEL, starsFor, suriContinues,
  type Bead, type Layout, type Level, type Pt, type Puzzle,
} from './model';
import { paintBead, paintBowl, paintEmpty, paintIcon, paintLoop, paintNeedle, paintPin, paintString, paintTable, paintWornCord, wornAt, wornRadius } from './paint';
import { kralenSfx as sfx } from './kralensfx';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'play' | 'won';
interface Hit { id: string; x: number; y: number; w: number; h: number }

const TAUGHT = 'kralen';
const saveKey = (l: Level): string => `kralen:${l.id}`;
const line = (k: keyof typeof LINES): string => (NL() ? LINES[k].nl : LINES[k].en);
/** How long the necklace takes to close and come to Suri, and how long he shows it off. A look. */
const CLOSE_SECS = 2.8;
/** Seconds between the beads Suri adds on the last level. */
const FILL_EVERY = 0.3;
/** How far a finger may move and still be a tap (CSS px). */
const TAP_WOBBLE = 10;

interface Flying { bead: Bead; from: Pt; to: Pt; t: number; dur: number; wobble: boolean }

export class Kralen {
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
  private pz: Puzzle = makePuzzle(SIMPLE_LEVEL, rngFor(SIMPLE_LEVEL, 0, 0));
  /** the string as it is now */
  private placed: Array<Bead | null> = [];
  /** empty places filled so far */
  private step = 0;
  private missedThis = false;
  private clean = 0;
  private mistakes = 0;
  private made: Bead[][] = [];
  private earned = 0;

  private drag: { tray: number; x: number; y: number; x0: number; y0: number; moved: boolean } | null = null;
  private selected = -1;
  private flying: Flying[] = [];
  private glowRight = false;
  private shake: Record<number, number> = {};
  private popAt: Record<number, number> = {};
  /** the last level: Suri adding beads after the child's four */
  private fill: { beads: Bead[]; next: number; t: number } | null = null;
  private closing: { t: number } | null = null;

  private coach = new Coach();
  private lesson = false;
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
    canvas.addEventListener('pointerup', e => this.onUp(e));
    canvas.addEventListener('pointercancel', () => this.cancelDrag());
    (window as unknown as { __kralen?: Kralen }).__kralen = this;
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
    this.drag = null; this.flying = []; this.closing = null; this.fill = null;
    this.coach.finish(); this.lesson = false;
  }

  /** The last line, for the guide in the corner to show again. */
  spoken(): string { return this.phase === 'levels' ? line('levels') : this.note; }

  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    const L = this.lay();
    const target = this.targetIndex();
    return {
      phase: this.phase, easy: this.easy, level: this.level.id, kind: this.pz.kind, round: this.round, rounds: this.level.rounds,
      step: this.step, empties: this.pz.empties, wrongAt: this.pz.wrongAt, target, right: rightInTray(this.pz, this.step),
      tray: this.pz.tray.map((b, i) => ({ i, bead: `${b.colour}/${b.shape}/${b.size}`, x: Math.round(L.tray[i].x), y: Math.round(L.tray[i].y) })),
      spots: L.spots.map((p, i) => ({ i, x: Math.round(p.x), y: Math.round(p.y), bead: this.placed[i] ? `${this.placed[i]!.colour}/${this.placed[i]!.shape}/${this.placed[i]!.size}` : null })),
      r: Math.round(L.r), trayR: Math.round(L.trayR), selected: this.selected, glowRight: this.glowRight,
      mistakes: this.mistakes, clean: this.clean, earned: this.earned, closing: !!this.closing, filling: !!this.fill,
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

  private lay(): Layout { return layout(this.w, this.h, this.u(), this.pz.beads.length, this.pz.tray.length); }

  /** The place the next bead goes: the first empty one, or the wrong bead on the mistake level. */
  private targetIndex(): number {
    if (this.pz.kind === 'fix') return this.closing ? -1 : this.pz.wrongAt;
    return this.step < this.pz.empties.length ? this.pz.empties[this.step] : -1;
  }

  // ---------- levels and rounds ----------

  private unlocked(i: number): boolean { return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed; }

  private start(i: number): void {
    this.levelIndex = clamp(i, 0, LEVELS.length - 1);
    this.level = this.easy ? SIMPLE_LEVEL : LEVELS[this.levelIndex];
    this.attempt++;
    this.round = 0; this.clean = 0; this.mistakes = 0; this.made = []; this.earned = 0;
    this.phase = 'play'; this.cardPop = 0;
    this.newNecklace();
  }

  private newNecklace(): void {
    this.pz = makePuzzle(this.level, rngFor(this.level, this.attempt + Math.floor(Math.random() * 1e6), this.round));
    this.placed = this.pz.beads.slice();
    this.step = 0; this.missedThis = false; this.glowRight = false;
    this.selected = -1; this.drag = null; this.flying = []; this.shake = {}; this.popAt = {};
    this.fill = null; this.closing = null;
    this.ps.clear();
    this.say(line(this.pz.kind === 'fix' ? 'fix' : this.pz.kind === 'make' ? 'make' : 'ask'));
    // the first move is shown once, ever, on whichever necklace comes first
    if (this.round === 0 && !save.taught.includes(TAUGHT)) {
      this.coach.start([this.showBeat()], false);
      this.lesson = this.coach.busy;
    }
  }

  private taught(): void {
    this.lesson = false;
    if (!save.taught.includes(TAUGHT)) { save.taught.push(TAUGHT); persist(); }
  }

  /** The hand: from the right bead in the bowl (any bead, on the last level) to where it goes. */
  private showBeat(): Beat {
    const kind = this.pz.kind;
    const from = (): { x: number; y: number; r: number } | null => {
      const L = this.lay();
      const i = kind === 'make' ? this.step % this.pz.tray.length : rightInTray(this.pz, this.step);
      return i < 0 ? null : { x: L.tray[i].x, y: L.tray[i].y, r: L.trayR * 1.35 };
    };
    const to = (): { x: number; y: number; r: number } | null => {
      const L = this.lay(), k = this.targetIndex();
      return k < 0 ? null : { x: L.spots[k].x, y: L.spots[k].y, r: L.r * 1.3 };
    };
    return kind === 'fix'
      ? { act: 'drag', at: from, to, say: 'Put the right bead on the wrong one.', sayNl: 'Leg de goede kraal op de foute.' }
      : kind === 'make'
        ? { act: 'drag', at: from, to, say: 'Drag a bead to the string.', sayNl: 'Sleep een kraal naar het touw.' }
        : { act: 'drag', at: from, to, say: 'Which bead comes next?', sayNl: 'Welke kraal komt hierna?' };
  }

  private finishNecklace(): void {
    this.closing = { t: 0 };
    this.selected = -1;
    this.glowRight = false;
    if (!this.missedThis) this.clean++;
    sfx.close();
    this.say(line('done'));
  }

  private afterClose(): void {
    this.made.push(this.placed.filter((b): b is Bead => !!b));
    this.closing = null;
    this.round++;
    if (this.round >= this.level.rounds) { this.finishLevel(); return; }
    this.newNecklace();
  }

  private finishLevel(): void {
    this.phase = 'won'; this.cardPop = 0;
    this.earned = this.easy ? 3 : starsFor(this.clean, this.level.rounds);
    if (!this.easy) recordLevelResult(saveKey(this.level), this.clean, this.earned, true);
    sfx.complete();
    this.say(line('all'));
  }

  // ---------- placing a bead ----------

  private place(trayIdx: number, at: number, from: Pt): void {
    const bead = this.pz.tray[trayIdx];
    const L = this.lay();
    this.selected = -1;
    if (accepts(this.pz, this.step, at, bead)) {
      this.placed[at] = bead;
      this.popAt[at] = this.t;
      sfx.click();
      this.glowRight = false;
      this.ps.spawn('spark', L.spots[at].x, L.spots[at].y, 10, { colour: '#ffe28a', speed: 120 * this.u(), size: 6 * this.u(), max: 0.7 });
      if (this.pz.kind === 'fix') { this.finishNecklace(); return; }
      this.step++;
      if (this.step >= this.pz.empties.length) {
        if (this.pz.kind === 'make') this.startFill();
        else this.finishNecklace();
      }
      return;
    }
    // not this one: it sits on the place for a moment, wobbles, and goes back to the bowl
    const spot = L.spots[at];
    this.flying.push({ bead, from: { x: spot.x, y: spot.y }, to: L.tray[trayIdx], t: 0, dur: 0.95, wobble: true });
    void from;
    this.shake[at] = 0.6;
    sfx.wobble();
    this.missedThis = true;
    this.mistakes++;
    this.glowRight = true;
    this.coach.trouble('wrong');
    this.say(line('wrong'));
  }

  private startFill(): void {
    const first = this.placed.slice(0, 4).filter((b): b is Bead => !!b);
    const res = suriContinues(first, this.placed.length);
    this.fill = { beads: res.beads, next: 4, t: 0 };
    this.say(line(res.pattern ? 'pattern' : 'again'));
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    this.coach.update(dt);
    if (this.lesson && !this.coach.busy) this.taught();
    for (const k of Object.keys(this.shake)) { const n = Number(k); this.shake[n] = Math.max(0, this.shake[n] - dt * 1.1); }
    for (const f of this.flying) f.t += dt;
    this.flying = this.flying.filter(f => f.t < f.dur);
    if (this.phase !== 'play') return;

    if (this.fill) {
      this.fill.t += dt;
      while (this.fill && this.fill.t >= FILL_EVERY) {
        this.fill.t -= FILL_EVERY;
        const i = this.fill.next;
        if (i >= this.placed.length) { this.fill = null; this.finishNecklace(); break; }
        this.placed[i] = this.fill.beads[i];
        this.popAt[i] = this.t;
        sfx.click();
        this.fill.next++;
      }
    }
    if (this.closing) {
      const before = this.closing.t;
      this.closing.t += dt;
      if (before < 1.5 && this.closing.t >= 1.5) {
        const g = this.suriSpot();
        this.ps.spawn('heart', g.x, g.y - g.size * 0.6, 4, { colour: '#ff8aa0', speed: 80 * this.u(), size: 10 * this.u(), max: 1.2 });
        this.ps.spawn('spark', g.x, g.y - g.size * 0.45, 14, { colour: '#ffe28a', speed: 150 * this.u(), size: 7 * this.u(), max: 0.9 });
      }
      if (this.closing.t >= CLOSE_SECS) this.afterClose();
      return;
    }
    if (!this.drag && !this.fill && !this.coach.busy && !this.flying.length) {
      this.coach.trouble('idle', dt);
      this.coach.offer(this.showBeat());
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
    // lesson ends and the touch still counts
    if (this.coach.busy && this.coach.did()) this.taught();
    this.coach.played();
    const id = this.hitAt(p);
    if (!id) { if (this.selected >= 0) this.selected = -1; return; }
    this.held0 = id;
    if (this.phase === 'levels') {
      if (id.startsWith('level:')) {
        const i = Number(id.slice(6));
        if (this.unlocked(i)) { sfx.tap(); this.start(i); } else { sfx.wobble(); this.nudgeAt = this.t; }
      }
      return;
    }
    if (this.phase === 'won') {
      if (id === 'retry') { sfx.tap(); this.start(this.levelIndex); }
      else if (id === 'next') { sfx.tap(); this.start(Math.min(LEVELS.length - 1, this.levelIndex + 1)); }
      else if (id === 'levels') { sfx.tap(); this.phase = 'levels'; }
      return;
    }
    if (this.closing || this.fill) return;
    if (id.startsWith('tray:')) {
      const i = Number(id.slice(5));
      this.drag = { tray: i, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false };
      sfx.pick();
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has none */ }
      return;
    }
    if (id.startsWith('spot:') && this.selected >= 0) {
      const at = Number(id.slice(5));
      const L = this.lay();
      this.place(this.selected, at, L.tray[this.selected]);
    }
  }

  private onMove(e: PointerEvent): void {
    const d = this.drag;
    if (!d) return;
    const p = this.at(e);
    d.x = p.x; d.y = p.y;
    if (Math.hypot(p.x - d.x0, p.y - d.y0) > TAP_WOBBLE) d.moved = true;
    this.coach.played();
  }

  private cancelDrag(): void { this.drag = null; this.held0 = null; }

  private onUp(e: PointerEvent): void {
    this.held0 = null;
    const d = this.drag;
    this.drag = null;
    if (!d || this.phase !== 'play' || this.closing || this.fill) return;
    const p = this.at(e);
    if (!d.moved) {
      // tap and tap: the first tap lifts the bead, the second puts it on the place
      this.selected = this.selected === d.tray ? -1 : d.tray;
      return;
    }
    const L = this.lay();
    const at = this.dropTarget(L, p);
    if (at >= 0) { this.place(d.tray, at, p); return; }
    // dropped on the felt: it rolls back to the bowl, nothing more
    this.flying.push({ bead: this.pz.tray[d.tray], from: p, to: L.tray[d.tray], t: 0, dur: 0.3, wobble: false });
  }

  /**
   * The place a dropped bead lands on. On the mistake level that is any bead on the string; on the
   * others only the next empty place, generously: a child aims at the place, not at its middle.
   */
  private dropTarget(L: Layout, p: Pt): number {
    const reach = Math.max(L.r * 1.6, 34);
    if (this.pz.kind === 'fix') {
      let best = -1, bd = Infinity;
      L.spots.forEach((s, i) => { const dd = Math.hypot(s.x - p.x, s.y - p.y); if (dd < bd) { bd = dd; best = i; } });
      return bd <= Math.max(L.r * 1.2, 26) ? best : -1;
    }
    const k = this.targetIndex();
    if (k < 0) return -1;
    return Math.hypot(L.spots[k].x - p.x, L.spots[k].y - p.y) <= reach ? k : -1;
  }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    if (this.phase === 'levels') { this.drawLevels(); return; }
    if (this.phase === 'won') { this.drawWearing(); this.drawEnd(); } else this.drawPlay();
    ctx.textAlign = 'left';
  }

  /** Where Suri stands to wear the necklace, and how tall he is. */
  private suriSpot(): { x: number; y: number; size: number } {
    const u = this.u();
    const size = Math.min(this.h * 0.62, 270 * u, this.w * 0.6);
    return { x: this.w / 2, y: this.h - 10 * u, size };
  }

  private drawPlay(): void {
    const ctx = this.ctx, u = this.u();
    const L = this.lay();
    paintTable(ctx, this.w, this.h);
    this.drawProgress();

    const c = this.closing;
    const ct = c ? c.t : 0;
    // 0..1: the necklace leaving the string for Suri
    const go = c ? easeInOut(clamp((ct - 0.35) / 1.1, 0, 1)) : 0;
    const rise = c ? easeOutBack(clamp(ct / 0.6, 0, 1)) : 0;

    ctx.save();
    ctx.globalAlpha = 1 - go;
    paintString(ctx, L.path, L.r);
    paintPin(ctx, L.pinL, L.r);
    const pa = L.path[L.path.length - 2], pb = L.path[L.path.length - 1];
    paintNeedle(ctx, pb, { x: pb.x - pa.x, y: pb.y - pa.y }, L.r);
    ctx.restore();

    const target = this.targetIndex();
    const beadsOn: Array<{ i: number; b: Bead }> = [];
    L.spots.forEach((s, i) => {
      const b = this.placed[i];
      if (!b) {
        if (c) return;
        const isNext = i === target && this.pz.kind !== 'fix';
        // on the last level the child's four places are plain, the rest (Suri's) are faint
        const faint = this.pz.kind === 'make' && !this.pz.empties.includes(i);
        paintEmpty(ctx, s.x, s.y, L.r, this.t, isNext && !this.flying.some(f => f.wobble), faint);
        if (isNext) this.hits.push({ id: `spot:${i}`, x: s.x - L.r * 1.3, y: s.y - L.r * 1.3, w: L.r * 2.6, h: L.r * 2.6 });
        return;
      }
      beadsOn.push({ i, b });
    });
    const g = this.suriSpot();
    if (c) {
      const gy = g.y + (1 - rise) * g.size * 1.1;
      drawGuide(ctx, g.x, gy, g.size, { pose: ct > 1.4 ? 'cheer' : 'watch', t: this.t });
    }
    const n = beadsOn.length;
    if (c) paintWornCord(ctx, g.x, g.y + (1 - rise) * g.size * 1.1, g.size, clamp((go - 0.75) / 0.25, 0, 1));
    beadsOn.forEach(({ i, b }, k) => {
      const s = L.spots[i];
      let x = s.x, y = s.y, r = L.r;
      if (c) {
        const worn = wornAt(k, n, g.x, g.y + (1 - rise) * g.size * 1.1, g.size);
        const wr = Math.min(L.r, wornRadius(n, g.size));
        x = s.x + (worn.x - s.x) * go; y = s.y + (worn.y - s.y) * go - Math.sin(go * Math.PI) * 30 * u; r = L.r + (wr - L.r) * go;
      }
      const sh = this.shake[i] ?? 0;
      x += Math.sin(this.t * 40) * sh * L.r * 0.25;
      const pop = this.popAt[i] !== undefined ? clamp((this.t - this.popAt[i]) / 0.35, 0, 1) : 1;
      const sc = 1 + Math.sin(pop * Math.PI) * 0.22;
      paintBead(ctx, b, x, y, r * sc, { t: this.t });
      if (this.pz.kind === 'fix' && !c) this.hits.push({ id: `spot:${i}`, x: s.x - L.r, y: s.y - L.r, w: L.r * 2, h: L.r * 2 });
    });

    // the bowl, sinking away while Suri shows off the necklace
    const sink = c ? easeInOut(clamp(ct / 0.5, 0, 1)) : 0;
    ctx.save();
    ctx.globalAlpha = 1 - sink;
    ctx.translate(0, sink * 60 * u);
    paintBowl(ctx, L.bowl);
    const right = rightInTray(this.pz, this.step);
    this.pz.tray.forEach((b, i) => {
      const p = L.tray[i];
      const lifted = i === this.selected;
      const glow = (this.glowRight && i === right) ? 1 : lifted ? 0.55 : 0;
      paintBead(ctx, b, p.x, p.y - (lifted ? 10 * u : 0), L.trayR, { glow, t: this.t, lift: lifted ? 1 : 0 });
      if (!c && !this.fill) this.hits.push({ id: `tray:${i}`, x: p.x - L.trayR * 1.15, y: p.y - L.trayR * 1.15, w: L.trayR * 2.3, h: L.trayR * 2.3 });
    });
    ctx.restore();

    // beads on their way back to the bowl
    for (const f of this.flying) {
      let x: number, y: number;
      if (f.wobble) {
        const hold = 0.45;
        if (f.t < hold) {
          x = f.from.x + Math.sin(f.t * 34) * L.r * 0.22 * (1 - f.t / hold); y = f.from.y;
        } else {
          const k = easeInOut(clamp((f.t - hold) / (f.dur - hold), 0, 1));
          x = f.from.x + (f.to.x - f.from.x) * k; y = f.from.y + (f.to.y - f.from.y) * k - Math.sin(k * Math.PI) * 40 * u;
        }
      } else {
        const k = easeInOut(clamp(f.t / f.dur, 0, 1));
        x = f.from.x + (f.to.x - f.from.x) * k; y = f.from.y + (f.to.y - f.from.y) * k;
      }
      paintBead(ctx, f.bead, x, y, f.wobble && f.t < 0.45 ? L.r : L.trayR, { t: this.t, lift: 0.6 });
    }

    this.ps.draw(ctx);

    // the bead under the finger, a little above it so the finger does not hide it
    const d = this.drag;
    if (d && d.moved) paintBead(ctx, this.pz.tray[d.tray], d.x, d.y - 26 * u, Math.max(L.r, L.trayR), { lift: 1, t: this.t });

    this.coach.draw(ctx, this.w, this.h, u, NL(), (wt, sz) => this.font(wt, sz));
  }

  /** After the last necklace: Suri, wearing it, behind the card. */
  private drawWearing(): void {
    const ctx = this.ctx;
    paintTable(ctx, this.w, this.h);
    this.drawProgress();
    const g = this.suriSpot();
    drawGuide(ctx, g.x, g.y, g.size, { pose: 'cheer', t: this.t });
    const last = this.made[this.made.length - 1] ?? [];
    paintWornCord(ctx, g.x, g.y, g.size, 1);
    last.forEach((b, k) => { const p = wornAt(k, last.length, g.x, g.y, g.size); paintBead(ctx, b, p.x, p.y, wornRadius(last.length, g.size), { t: this.t }); });
  }

  /** The necklaces of this go, as small loops at the top: made ones full, the rest dashed. */
  private drawProgress(): void {
    const ctx = this.ctx, u = this.u();
    const r = 12 * u;
    for (let i = 0; i < this.level.rounds; i++) {
      paintLoop(ctx, 24 * u + i * 34 * u, 28 * u, r, i < this.made.length, this.made[i] ?? null, this.t);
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
    ctx.fillStyle = 'rgba(40, 24, 10, 0.45)'; ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(360 * u, this.w - 28 * u), ch = Math.min(290 * u, this.h - 20 * u);
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.textAlign = 'center';
    heading(ctx, T('All the necklaces are done', 'Alle kettingen zijn klaar'), this.w / 2, y + 40 * u, this.font('900', 18), '#3a2410');
    // the necklaces themselves, side by side
    const n = this.made.length, step = Math.min(66 * u, (cw - 30 * u) / Math.max(1, n));
    this.made.forEach((m, i) => paintLoop(ctx, this.w / 2 + (i - (n - 1) / 2) * step, y + 84 * u, Math.min(24 * u, step * 0.36), true, m, this.t));
    if (!this.easy) {
      for (let i = 0; i < 3; i++) {
        const shown = clamp(this.cardPop * 1.6 - i * 0.25, 0, 1);
        drawStarGem(ctx, this.w / 2 + (i - 1) * 40 * u, y + 136 * u, 16 * u, i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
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
    if (more) { this.button('next', T('Next', 'Volgende'), 'next', bx, by, bw, bh, '#fdfbf6', '#5a3a1a'); bx += bw + gap; }
    this.button('levels', T('All levels', 'Alle niveaus'), 'levels', bx, by, bw, bh, '#fdfbf6', '#5a3a1a');
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u();
    paintTable(ctx, this.w, this.h);
    ctx.textAlign = 'center';
    heading(ctx, T('Bead patterns', 'Kralenketting'), this.w / 2, 44 * u, this.font('900', 25), '#3a2410');
    ctx.fillStyle = 'rgba(58,36,16,0.72)'; ctx.font = this.font('700', 12.5);
    ctx.fillText(T('Which bead comes next?', 'Welke kraal komt hierna?'), this.w / 2, 66 * u, this.w - 140 * u);
    if (!this.samples) this.samples = LEVELS.map(L => makePuzzle(L, rngFor(L, 3, 1)));
    // in units, like the cards: counted in pixels, an iPad got four columns of cards drawn twice
    // as large, and every name on them was pressed flat
    const cols = this.w >= 700 * u ? 4 : this.w > 520 * u ? 3 : 2;
    const pad = 10 * u;
    const cw = Math.min(250 * u, (this.w - 24 * u - (cols - 1) * pad) / cols);
    const chh = 92 * u;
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
      ctx.shadowColor = 'rgba(60,35,10,0.25)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = open ? '#fffaf0' : '#eee6da';
      ctx.beginPath(); ctx.roundRect(x, y, cw, chh, 16 * u); ctx.fill();
      ctx.restore();
      ctx.fillStyle = open ? '#c0632b' : '#b3a594';
      ctx.beginPath(); ctx.arc(x + 22 * u, y + 22 * u, 14 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = this.font('900', 15); ctx.textAlign = 'center';
      ctx.fillText(String(L.id), x + 22 * u, y + 27.5 * u);
      ctx.textAlign = 'left'; ctx.fillStyle = open ? '#3a2410' : 'rgba(58,36,16,0.55)';
      ctx.font = this.font('900', 13);
      fitText(ctx, NL() ? L.nameNl : L.name, x + 42 * u, y + 27 * u, cw - 50 * u);
      // the picture: a few beads of the kind this level uses, on a bit of string
      this.drawSample(i, x + 12 * u, y + 52 * u, cw - 24 * u, open);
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

  private drawSample(i: number, x: number, y: number, w: number, open: boolean): void {
    const ctx = this.ctx, u = this.u();
    const pz = this.samples![i];
    const show = pz.kind === 'make' ? [pz.tray[0], pz.tray[1], pz.tray[2], null, null, null] as Array<Bead | null>
      : pz.kind === 'fix' ? pz.beads.slice(0, 7) : [...pz.beads.filter(Boolean).slice(-5), null];
    const n = show.length, gap = w / n, r = Math.min(10 * u, gap * 0.4);
    ctx.save();
    if (!open) ctx.globalAlpha = 0.45;
    ctx.strokeStyle = '#c0392b'; ctx.lineWidth = Math.max(1.5, 2 * u);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke();
    show.forEach((b, k) => {
      const cx = x + gap * (k + 0.5);
      if (b) paintBead(ctx, b, cx, y, r, { t: 0 });
      else paintEmpty(ctx, cx, y, r, 0, false);
    });
    ctx.restore();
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
