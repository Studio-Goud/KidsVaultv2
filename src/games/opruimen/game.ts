/**
 * Opruimen: a playroom floor with toys on it and two to four boxes, each marked by a picture.
 * The child drags every toy into the box it belongs in. It practises sorting by a colour, a
 * shape, a kind and a size, and in the last room by two of those at once; rules, the ladder and
 * the dealing of a room: `./model.ts`. It makes no claim that a child learns to sort.
 *
 * It is a quiet game (rule 6 in CLAUDE.md): nothing is said. The first drag is shown once by the
 * coach's hand (`save.taught` remembers it) and comes back for a beat when a child is stuck. A
 * right box takes the toy with a little bounce; a wrong one shakes its head, gently, and the toy
 * slides back. Nothing is counted, nothing is lost: there is no score and no star.
 *
 * Every session ends (rule 2): a few rooms, climbing the ladder two rooms to a level, then a
 * calm finish with "again" and "home". Where it starts is the first level not yet finished, and
 * for three and under (`src/platform/who.ts`) the ladder is two short levels.
 *
 * Tapping works as well as dragging: tap a toy, it lifts, tap a box. A two year old does not
 * always drag, and the audit cannot.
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
import { soundThenGo } from '../../hub/homebtn';
import { bleedEdges, chunkyButton, easeInOut, easeOutBack, easeOutCubic, glassPanel, Particles } from '../../render/look';
import {
  floorCols, floorSpot, GUIDE_CORNER, LEVELS, LINES, makeRoom, rightBox, roomRng, sessionLevels, startLevel, TOP_KEEP,
  type Level, type Room, type Toy,
} from './model';
import { paintBoxBack, paintBoxFront, paintFloor, paintGlow, paintToy } from './paint';
import { opruimenSfx as sfx } from './opruimensfx';

type Ctx = CanvasRenderingContext2D;
type Phase = 'play' | 'cleared' | 'end';
interface Rect { x: number; y: number; w: number; h: number }
interface Hit { id: string; x: number; y: number; w: number; h: number }
interface Lay { floor: Rect; boxes: Rect[]; toy: number; cols: number }

const TAUGHT_DRAG = 'opruimen.drag';
const saveKey = (l: Level): string => `opruimen:${l.id}`;
const line = (k: keyof typeof LINES): string => (NL() ? LINES[k].nl : LINES[k].en);
/** How far a finger may move and still be a tap (CSS px). */
const TAP_WOBBLE = 10;
/** Seconds a tidy room sparkles before the next. A look. */
const CLEAR_SECS = 2.6;
/** Seconds a toy takes to slide home after a wrong box, and to fly into a right one. A look. */
const SLIDE_SECS = 0.38;
const FLY_SECS = 0.3;
/** Seconds a box shakes its head. A look. */
const SHAKE_SECS = 0.6;

/** Where one toy is and what it is doing. `floor` means it lies at its home on the rug. */
interface ToyState {
  mode: 'floor' | 'slide' | 'fly' | 'in';
  x: number; y: number;
  fx: number; fy: number;
  t: number;
  box: number;
}
interface BoxState { shake: number; bounce: number; items: number[] }

export class Opruimen {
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
  private phase: Phase = 'play';
  private session = 0;
  private plan: Level[] = [];
  private roomNo = 0;
  private room!: Room;
  private ts: ToyState[] = [];
  private bs: BoxState[] = [];
  private age = 0;
  private clearT = 0;

  private selected = -1;
  private drag: { i: number; x: number; y: number; x0: number; y0: number; moved: boolean } | null = null;
  private coach = new Coach();
  private lesson: string | null = null;
  private hits: Hit[] = [];
  private held0: string | null = null;
  private ps = new Particles();
  private note = '';
  private cardPop = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', e => this.onUp(e));
    canvas.addEventListener('pointercancel', () => { this.drag = null; this.held0 = null; });
    (window as unknown as { __opruim?: Opruimen }).__opruim = this;
    const loop = (ms: number): void => {
      const now = ms / 1000;
      const dt = Math.min(0.05, now - this.t || 0);
      this.t = now;
      this.update(dt);
      this.draw();
      bleedEdges(this.ctx, this.canvas, this.w, this.dpr, this.st, this.sb, this.h, this.sl, this.sr);
      this.raf = requestAnimationFrame(loop);
    };
    this.startSession();
    this.raf = requestAnimationFrame(loop);
  }

  destroy(): void { cancelAnimationFrame(this.raf); }

  /** There is one screen and a way home; nothing to go back to. */
  canBack(): boolean { return false; }
  back(): void { /* see canBack */ }

  /** The last line, for the guide in the corner to show again. */
  spoken(): string { return this.note || line('start'); }
  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    return {
      phase: this.phase, easy: this.easy, session: this.session, level: this.room.level.id, rule: this.room.level.rule,
      room: this.roomNo, rooms: this.plan.length, selected: this.selected,
      boxes: this.room.boxes.map((b, k) => ({ k, marks: b.marks, items: this.bs[k]?.items.length ?? 0 })),
      toys: this.room.toys.map((t, i) => ({ i, art: t.art, colour: t.colour, big: t.big, right: rightBox(this.room, i), mode: this.ts[i]?.mode })),
      left: this.ts.filter(s => s.mode !== 'in').length,
      coach: this.coach.busy, lesson: this.lesson, taught: save.taught.filter(k => k.startsWith('opruimen')), note: this.note,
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
    const fullH = Math.max(1, window.innerHeight), fullW = Math.max(1, window.innerWidth);
    this.w = Math.max(1, fullW - this.sl - this.sr);
    this.h = Math.max(1, fullH - this.st - this.sb);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(fullW * this.dpr);
    this.canvas.height = Math.round(fullH * this.dpr);
  }

  /** The rug the toys lie on, the boxes along the foot of the screen, and how big a toy is. */
  private lay(): Lay {
    const u = this.u(), w = this.w, h = this.h;
    const tall = h >= w * 0.95;
    const n = this.room.boxes.length;
    // Suri's corner is bottom left: in a tall screen the boxes sit above it, in a wide one beside it
    const bandX = tall ? 12 * u : GUIDE_CORNER + 8;
    const bandR = w - 12 * u;
    const bandBottom = tall ? h - GUIDE_CORNER - 8 : h - 8;
    const bandH = Math.min(tall ? h * 0.3 : h * 0.4, 190 * u);
    const gap = 10 * u;
    const bw = Math.min(170 * u, (bandR - bandX - gap * (n - 1)) / n);
    const bh = Math.min(bandH, bw * 0.95);
    const rowW = n * bw + (n - 1) * gap;
    const x0 = bandX + (bandR - bandX - rowW) / 2;
    const boxes = this.room.boxes.map((_, k) => ({ x: x0 + k * (bw + gap), y: bandBottom - bh, w: bw, h: bh }));
    const floor = { x: 12 * u, y: TOP_KEEP, w: w - 24 * u, h: Math.max(60, bandBottom - bh - 12 * u - TOP_KEEP) };
    const cols = floorCols(this.room.toys.length, floor.w, floor.h);
    const rows = Math.ceil(this.room.toys.length / cols);
    const toy = Math.min(96 * u, Math.min(floor.w / cols, floor.h / rows) * 0.6);
    return { floor, boxes, toy, cols };
  }

  private homeOf(t: Toy, L: Lay): { x: number; y: number } {
    const sp = floorSpot(t, this.room.toys.length, L.cols);
    return { x: L.floor.x + sp.x * L.floor.w, y: L.floor.y + sp.y * L.floor.h };
  }

  private mouth(b: Rect): { x: number; y: number } { return { x: b.x + b.w / 2, y: b.y + b.h * 0.26 }; }

  // ---------- session and rooms ----------

  private startSession(): void {
    this.session++;
    const done = LEVELS.map(L => levelProgress(saveKey(L)).completed);
    this.plan = sessionLevels(startLevel(done, this.easy), this.easy);
    this.roomNo = -1;
    this.nextRoom();
  }

  private nextRoom(): void {
    this.roomNo++;
    const L = this.plan[this.roomNo];
    this.room = makeRoom(L, roomRng(L, this.session * 31 + Math.floor(Math.random() * 1e6), this.roomNo));
    this.ts = this.room.toys.map(() => ({ mode: 'floor', x: 0, y: 0, fx: 0, fy: 0, t: 0, box: -1 }));
    this.bs = this.room.boxes.map(() => ({ shake: 0, bounce: 0, items: [] }));
    this.age = 0; this.selected = -1; this.drag = null; this.phase = 'play';
    this.ps.clear();
    this.say(line('start'));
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

  /** The hand's one beat: the first toy still on the floor, to the box it belongs in. */
  private hintBeat(): Beat {
    const first = (): number => this.ts.findIndex(s => s.mode === 'floor');
    return {
      act: 'drag',
      at: () => {
        const k = first(); if (k < 0) return null;
        const L = this.lay(), p = this.homeOf(this.room.toys[k], L);
        return { x: p.x, y: p.y, r: L.toy * 0.7 };
      },
      to: () => {
        const k = first(); if (k < 0) return null;
        const b = this.lay().boxes[rightBox(this.room, k)];
        return b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null;
      },
      say: 'Put it in the box that looks like it.', sayNl: 'Leg het in de doos die erop lijkt.',
    };
  }

  private roomCleared(): void {
    this.phase = 'cleared'; this.clearT = 0;
    const L = this.plan[this.roomNo];
    // a level counts as finished when its last room of this session is tidy, so the next session starts after it
    const last = this.roomNo + 1 >= this.plan.length || this.plan[this.roomNo + 1].id !== L.id;
    if (last) recordLevelResult(saveKey(L), 0, 0, true);
    const lay = this.lay(), u = this.u();
    const final = this.roomNo + 1 >= this.plan.length;
    if (final) sfx.complete(); else sfx.sparkle();
    for (let k = 0; k < 5; k++) {
      this.ps.spawn('spark', lay.floor.x + lay.floor.w * (0.12 + k * 0.19), lay.floor.y + lay.floor.h * (0.3 + 0.2 * ((k * 7) % 3)), 12,
        { colour: k % 2 ? '#ffe28a' : '#ffffff', speed: 150 * u, size: 8 * u, max: 1.1 });
    }
    this.say(final ? line('end') : line('room'));
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.age += dt;
    this.ps.update(dt);
    this.coach.update(dt);
    if (this.lesson && !this.coach.busy) this.taught();
    if (this.phase === 'end') return;
    const L = this.lay();
    this.bs.forEach(b => { b.shake = Math.max(0, b.shake - dt / SHAKE_SECS); b.bounce = Math.max(0, b.bounce - dt / 0.5); });
    this.room.toys.forEach((toy, i) => {
      const s = this.ts[i], home = this.homeOf(toy, L);
      if (s.mode === 'floor') { s.x = home.x; s.y = home.y; return; }
      if (s.mode === 'slide') {
        s.t += dt / SLIDE_SECS;
        const k = easeOutCubic(clamp(s.t, 0, 1));
        s.x = s.fx + (home.x - s.fx) * k; s.y = s.fy + (home.y - s.fy) * k;
        if (s.t >= 1) s.mode = 'floor';
      } else if (s.mode === 'fly') {
        s.t += dt / FLY_SECS;
        const m = this.mouth(L.boxes[s.box]);
        const k = easeInOut(clamp(s.t, 0, 1));
        s.x = s.fx + (m.x - s.fx) * k; s.y = s.fy + (m.y - s.fy) * k - Math.sin(k * Math.PI) * 18 * this.u();
        if (s.t >= 1) this.arrive(i);
      }
    });
    if (this.phase === 'cleared') {
      this.clearT += dt;
      if (this.clearT >= CLEAR_SECS) {
        if (this.roomNo + 1 >= this.plan.length) { this.phase = 'end'; this.cardPop = 0; this.ps.clear(); } else this.nextRoom();
      }
      return;
    }
    if (!this.drag && !this.coach.busy) {
      this.coach.trouble('idle', dt);
      this.coach.offer(this.hintBeat());
    }
  }

  /** The toy lands in its box: a bounce, a puff, and a check whether the floor is empty. */
  private arrive(i: number): void {
    const s = this.ts[i], b = this.bs[s.box];
    s.mode = 'in';
    b.items.push(i); b.bounce = 1;
    sfx.drop();
    const m = this.mouth(this.lay().boxes[s.box]), u = this.u();
    this.ps.spawn('spark', m.x, m.y, 8, { colour: '#ffe28a', speed: 90 * u, size: 6 * u, max: 0.7 });
    if (this.ts.every(x => x.mode === 'in')) this.roomCleared();
  }

  // ---------- acting ----------

  /** Toy `i`, let go at (x, y), is offered to box `k`. */
  private offer(i: number, k: number, x: number, y: number): void {
    const s = this.ts[i];
    if (s.mode !== 'floor') return;
    this.selected = -1;
    s.fx = x; s.fy = y; s.t = 0; s.x = x; s.y = y;
    if (rightBox(this.room, i) === k) {
      s.mode = 'fly'; s.box = k;
    } else {
      s.mode = 'slide';
      this.bs[k].shake = 1;
      sfx.nope();
      this.coach.trouble('wrong');
    }
  }

  // ---------- input ----------

  private at(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left - this.sl, y: e.clientY - r.top - this.st };
  }

  private hitAt(p: { x: number; y: number }): string | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const b = this.hits[i];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return b.id;
    }
    return null;
  }

  /** The box a drop at `p` lands in: generous, a child aims at the box and not at its middle. */
  private boxAt(p: { x: number; y: number }): number {
    const u = this.u();
    const bx = this.lay().boxes;
    for (let k = 0; k < bx.length; k++) {
      const b = bx[k];
      if (p.x >= b.x - 10 * u && p.x <= b.x + b.w + 10 * u && p.y >= b.y - b.h * 0.35 && p.y <= b.y + b.h + 10 * u) return k;
    }
    return -1;
  }

  private onDown(e: PointerEvent): void {
    unlockAudio();
    const p = this.at(e);
    if (this.coach.busy && this.coach.did()) this.taught();
    this.coach.played();
    const id = this.hitAt(p);
    if (!id) { this.selected = -1; return; }
    this.held0 = id;
    if (this.phase === 'end') {
      if (id === 'again') { sfx.tap(); this.startSession(); }
      else if (id === 'home') soundThenGo(new Event('click'), './', 'home');
      return;
    }
    if (this.phase !== 'play') return;
    if (id.startsWith('box:')) {
      // a box tapped with a toy lifted: put it there
      if (this.selected >= 0) { const s = this.ts[this.selected]; this.offer(this.selected, Number(id.slice(4)), s.x, s.y); }
      return;
    }
    if (!id.startsWith('toy:')) return;
    const i = Number(id.slice(4));
    if (this.ts[i].mode !== 'floor') return;
    sfx.pick();
    this.drag = { i, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false };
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

  private onUp(e: PointerEvent): void {
    this.held0 = null;
    const d = this.drag;
    this.drag = null;
    if (!d || this.phase !== 'play') return;
    const p = this.at(e);
    if (!d.moved) { this.selected = this.selected === d.i ? -1 : d.i; return; }
    const k = this.boxAt(p);
    const s = this.ts[d.i];
    const lift = 10 * this.u();
    if (k < 0) { s.fx = d.x; s.fy = d.y - lift; s.t = 0; s.mode = 'slide'; return; }
    this.offer(d.i, k, d.x, d.y - lift);
  }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    this.drawPlay();
    if (this.phase === 'end') this.drawEnd();
    ctx.textAlign = 'left';
  }

  private drawPlay(): void {
    const ctx = this.ctx, u = this.u();
    const L = this.lay();
    paintFloor(ctx, this.w, this.h, L.floor);
    this.drawProgress();
    const play = this.phase === 'play';
    const d = this.drag && this.drag.moved ? this.drag : null;
    const hover = d ? this.boxAt(d) : -1;

    // boxes, with whatever is in them peeking over the front
    L.boxes.forEach((b, k) => {
      const st = this.bs[k], m = this.room.boxes[k].marks;
      ctx.save();
      ctx.translate(b.x + b.w / 2, b.y + b.h);
      ctx.rotate(Math.sin(this.t * 30) * 0.09 * st.shake);
      const sq = Math.sin((1 - st.bounce) * TAU * 1.5) * st.bounce;
      ctx.scale(1 + sq * 0.05, 1 - sq * 0.1 + (hover === k ? 0.03 : 0));
      ctx.translate(-(b.x + b.w / 2), -(b.y + b.h));
      paintBoxBack(ctx, b.x, b.y, b.w, b.h, m);
      st.items.slice(-3).forEach((ti, j, arr) => {
        const toy = this.room.toys[ti];
        paintToy(ctx, toy.art, toy.colour, toy.big, b.x + b.w / 2 + (j - (arr.length - 1) / 2) * b.w * 0.24, b.y + b.h * 0.2, b.w * 0.36, false);
      });
      paintBoxFront(ctx, b.x, b.y, b.w, b.h, m);
      ctx.restore();
      if (hover === k) paintGlow(ctx, b.x + b.w / 2, b.y + b.h * 0.3, b.w * 0.5, b.h * 0.24, 0.55 + 0.35 * Math.sin(this.t * 8));
      if (play) this.hits.push({ id: `box:${k}`, x: b.x, y: b.y, w: b.w, h: b.h });
    });

    // toys on the floor, then the one in the hand on top
    this.room.toys.forEach((toy, i) => {
      const s = this.ts[i];
      if (s.mode === 'in' || (d && d.i === i)) return;
      let sc = easeOutBack(clamp((this.age - i * 0.07) / 0.35, 0, 1));
      if (s.mode === 'fly') sc *= 1 - 0.5 * easeInOut(clamp(s.t, 0, 1));
      const sel = this.selected === i;
      const y = s.y - (sel ? 8 * u + Math.abs(Math.sin(this.t * 6)) * 4 * u : 0);
      if (sel) paintGlow(ctx, s.x, y, L.toy * 0.62, L.toy * 0.5, 0.8);
      paintToy(ctx, toy.art, toy.colour, toy.big, s.x, y, L.toy * sc, s.mode === 'floor' || s.mode === 'slide');
      if (play && s.mode === 'floor') {
        const r = L.toy * 0.6;
        this.hits.push({ id: `toy:${i}`, x: s.x - r, y: s.y - r, w: r * 2, h: r * 2 });
      }
    });
    this.ps.draw(ctx);
    if (d) {
      const toy = this.room.toys[d.i];
      paintToy(ctx, toy.art, toy.colour, toy.big, d.x, d.y - 10 * u, L.toy * 1.12);
    }
    if (this.phase === 'cleared') this.drawCheer(L.floor);
    if (this.phase === 'play') this.coach.draw(ctx, this.w, this.h, u, NL(), (wt, sz) => this.font(wt, sz));
  }

  /** Suri cheering over the empty rug: the room is tidy. */
  private drawCheer(f: Rect): void {
    const ctx = this.ctx, u = this.u();
    const k = easeOutBack(clamp(this.clearT / 0.45, 0, 1));
    const size = Math.min(150 * u, f.h * 0.8);
    ctx.save();
    ctx.translate(f.x + f.w / 2, f.y + f.h * 0.5 + size * 0.5);
    ctx.scale(k, k);
    drawGuide(ctx, 0, 0, size, { pose: 'cheer', t: this.t });
    ctx.restore();
  }

  /** The rooms of this go, as dots at the top left. */
  private drawProgress(): void {
    const ctx = this.ctx, u = this.u();
    for (let i = 0; i < this.plan.length; i++) {
      const done = i < this.roomNo || (i === this.roomNo && this.phase !== 'play');
      ctx.fillStyle = done ? '#e8803a' : 'rgba(120,80,40,0.25)';
      ctx.beginPath(); ctx.arc(22 * u + i * 22 * u, 26 * u, 7 * u, 0, TAU); ctx.fill();
    }
  }

  private button(id: string, label: string, icon: 'again' | 'home', x: number, y: number, bw: number, bh: number, tone: string, ink: string): void {
    const ctx = this.ctx, u = this.u();
    const face = chunkyButton(ctx, x, y, bw, bh, { tone, pressed: this.held0 === id });
    const cx = x + bw / 2, cy = face.y + bh * 0.36, r = 13 * u;
    ctx.save();
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 3 * u; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (icon === 'again') {
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.8, -0.4, TAU - 1.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + r * 0.95, cy - r * 0.95); ctx.lineTo(cx + r * 0.75, cy - r * 0.2); ctx.lineTo(cx + r * 1.5, cy - r * 0.35); ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.moveTo(cx - r, cy); ctx.lineTo(cx, cy - r * 0.9); ctx.lineTo(cx + r, cy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - r * 0.7, cy - r * 0.1); ctx.lineTo(cx - r * 0.7, cy + r * 0.85); ctx.lineTo(cx + r * 0.7, cy + r * 0.85); ctx.lineTo(cx + r * 0.7, cy - r * 0.1); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = ink; ctx.font = this.font('900', 12.5); ctx.textAlign = 'center';
    ctx.fillText(label, x + bw / 2, face.y + bh * 0.82, bw - 10 * u);
    this.hits.push({ id, x, y, w: bw, h: bh });
  }

  /** The calm finish: Suri pleased, and two ways on. No score, no stars. */
  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    ctx.fillStyle = 'rgba(40, 24, 10, 0.4)'; ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(320 * u, this.w - 28 * u), ch = Math.min(280 * u, this.h - 20 * u);
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    const bh = 64 * u;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    drawGuide(ctx, this.w / 2, y + ch - bh - 30 * u, Math.min(150 * u, ch - bh - 60 * u), { pose: 'cheer', t: this.t });
    ctx.restore();
    // the buttons are not part of the pop, so a tap lands where it is drawn
    this.hits = [];
    const by = y + ch - bh - 18 * u;
    const bw = Math.min(120 * u, (cw - 36 * u) / 2), gap = 12 * u;
    const bx = this.w / 2 - (2 * bw + gap) / 2;
    this.button('again', T('Again', 'Opnieuw'), 'again', bx, by, bw, bh, '#4fae6e', '#ffffff');
    this.button('home', T('Home', 'Thuis'), 'home', bx + bw + gap, by, bw, bh, '#fdfbf6', '#5a3a1a');
  }
}
