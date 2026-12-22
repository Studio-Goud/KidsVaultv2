/**
 * Weegschaal: a wooden balance with two pans that really tips, smoothly and with a little bounce,
 * towards whatever is heavier.
 *
 * It practises comparing (heavier, lighter, the same) and, higher up, counting with weights. The
 * ladder: which of two is heavier (a pin holds the beam until the child has chosen), three things
 * weighed two at a time and put on a shelf from light to heavy, blocks on the right pan until it
 * hangs level, two things against blocks (adding up), weights of one, two and five (the fewest
 * earns the star), and a riddle: two things against a pile of blocks when one of them has been
 * weighed already. Rules, the tilt and the generator per level: `./model.ts`.
 *
 * It is a quiet game (rule 6 in CLAUDE.md): nothing is said. The first drag (a block or a thing to
 * a pan) and the first tap are each shown once by the coach's hand (`save.taught` remembers them);
 * after nine seconds of nothing or three wrong answers the hand comes back for one beat. A thing's
 * weight is not written on it until the child has weighed it against blocks; then a small number
 * stands by it for the rest of the visit.
 *
 * For three and under (`src/platform/who.ts`) there is only the balance and a couple of things to
 * put on it, nothing to get wrong; after a few goes something new comes to the table. No stars and
 * no list of levels.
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
  cells, fewestPieces, GUIDE_CORNER, heftOf, inOrder, layout, LEVELS, LINES, makeTask, panAt, rngFor, SIMPLE_LEVEL,
  starsFor, swing, thing, tiltFor,
  type Box, type Layout, type Level, type Piece, type Pt, type Task, type ThingId,
} from './model';
import { paintBalance, paintIcon, paintPiece, paintRoom, paintSlot, paintTag, paintThing } from './paint';
import { weegschaalSfx as sfx } from './weegschaalsfx';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'play' | 'won';
type Side = 'left' | 'right';
/** Where a thing on the table (free, order) is now. */
type Place = 'table' | Side | 'slot0' | 'slot1' | 'slot2';
interface Hit { id: string; x: number; y: number; w: number; h: number }

const TAUGHT_DRAG = 'weegschaal.drag';
const TAUGHT_TAP = 'weegschaal.tap';
const saveKey = (l: Level): string => `weegschaal:${l.id}`;
const line = (k: keyof typeof LINES): string => (NL() ? LINES[k].nl : LINES[k].en);
/** How far a finger may move and still be a tap (CSS px). */
const TAP_WOBBLE = 10;
/** Seconds the solved balance is shown before the next round. A look. */
const DONE_SECS = 2.2;
/** Drops on a pan before something new comes to the table, in the simple form. A product decision. */
const FREE_DROPS = 3;
/** Seconds with everything on the pans before something new comes anyway. A product decision. */
const FREE_STILL = 5;

type DragSrc = { k: 'thing'; i: number } | { k: 'piece'; piece: Piece; fromPan: boolean };

export class Weegschaal {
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
  private attempt = 0;
  private round = 0;
  private task: Task = makeTask(SIMPLE_LEVEL, rngFor(SIMPLE_LEVEL, 0, 0));

  // the balance
  private angle = 0;
  private speed = 0;
  /** the pin: 1 in, 0 out */
  private pin = 0;
  private pinOut = false;
  private lastTarget = 0;

  // what is where
  private places: Place[] = [];
  private pieces: Piece[] = [];
  /** things weighed against blocks this visit, which wear their number from then on */
  private known = new Set<ThingId>();
  private drops = 0;
  private still = 0;
  private picked: Side | null = null;
  private chose = -1;
  private wrongCard = -1;
  private wrongAt = -1e9;

  private done: { t: number } | null = null;
  private missedThis = false;
  private clean = 0;
  private mistakes = 0;
  private earned = 0;

  private drag: { src: DragSrc; x: number; y: number; x0: number; y0: number; moved: boolean } | null = null;
  private coach = new Coach();
  private lesson: string | null = null;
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
    (window as unknown as { __weeg?: Weegschaal }).__weeg = this;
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
    this.drag = null; this.done = null;
    this.coach.finish(); this.lesson = null;
  }

  /** The last line, for the guide in the corner to show again. */
  spoken(): string { return this.phase === 'levels' ? line('levels') : this.note; }
  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    return {
      phase: this.phase, easy: this.easy, level: this.level.id, kind: this.task.kind, round: this.round, rounds: this.level.rounds,
      angle: Math.round(this.angle * 1000) / 1000, target: Math.round(this.targetAngle() * 1000) / 1000, pin: this.pin,
      left: this.sideHeft('left'), right: this.sideHeft('right'), goal: this.task.target,
      task: { left: this.task.left, right: this.task.right, table: this.task.table, order: this.task.order, answer: this.task.answer, choices: this.task.choices, known: this.task.known, asked: this.task.asked },
      places: this.places, pieces: this.pieces, known: [...this.known], drops: this.drops, done: !!this.done,
      mistakes: this.mistakes, clean: this.clean, earned: this.earned,
      coach: this.coach.busy, lesson: this.lesson, taught: save.taught.filter(k => k.startsWith('weegschaal')), note: this.note,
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

  private lay(): Layout { return layout(this.w, this.h, this.u()); }

  /** The cells of the band for this kind of task. */
  private bandCells(L: Layout): { table: Box[]; slots: Box[]; tray: Box[]; cards: Box[]; mini: Box | null } {
    const gap = 8 * this.u();
    const k = this.task.kind;
    const none = { table: [], slots: [], tray: [], cards: [], mini: null };
    // keep cells from growing silly on a tablet
    const band = { ...L.band };
    const maxW = (k === 'balance' ? this.task.pieces.length : 3) * 150 * this.u();
    if (band.w > maxW) { band.x += (band.w - maxW) / 2; band.w = maxW; }
    if (k === 'free') {
      const b = { ...band, h: Math.min(band.h, 150 * this.u()) };
      b.y = band.y + band.h - b.h;
      return { ...none, table: cells(b, 1, this.task.table.length, gap) };
    }
    if (k === 'order') { const c = cells(band, 2, 3, gap); return { ...none, slots: c.slice(0, 3), table: c.slice(3) }; }
    if (k === 'balance') {
      const b = { ...band, h: Math.min(band.h, 140 * this.u()) };
      b.y = band.y + band.h - b.h;
      return { ...none, tray: cells(b, 1, this.task.pieces.length, gap) };
    }
    if (k === 'riddle') {
      const c = cells(band, 2, 3, gap);
      return { ...none, cards: c.slice(3), mini: { x: band.x, y: band.y, w: band.w, h: c[0].h } };
    }
    return none;
  }

  // ---------- the balance ----------

  private onSide(side: Side): ThingId[] {
    const k = this.task.kind;
    if (k === 'free' || k === 'order') return this.task.table.filter((_, i) => this.places[i] === side);
    if (k === 'riddle' && this.done && side === 'left') return [this.task.asked!];
    return side === 'left' ? this.task.left : this.task.right;
  }

  private blocksRight(): number {
    if (this.task.kind !== 'riddle') return 0;
    return this.done ? this.task.target - thing(this.task.known!).heft : this.task.target;
  }

  private sideHeft(side: Side): number {
    let n = heftOf(this.onSide(side));
    if (side === 'right') n += this.pieces.reduce((s, p) => s + p, 0) + this.blocksRight();
    return n;
  }

  private targetAngle(): number {
    if (this.pin > 0.5) return 0;
    return tiltFor(this.sideHeft('left'), this.sideHeft('right'));
  }

  /** Where each thing and each piece on a pan stands (bottom middle) and how big it is. */
  private panItems(L: Layout, side: Side): { things: Array<{ id: ThingId; x: number; y: number; s: number }>; pieces: Array<{ n: Piece; x: number; y: number; b: number }> } {
    const p = panAt(L, side, this.angle);
    const ids = this.onSide(side);
    const things = ids.map((id, i) => {
      const two = ids.length > 1;
      const s = L.pan * 0.8 * thing(id).size * (two ? 0.74 : 1);
      return { id, x: p.x + (two ? (i - 0.5) * L.pan * 0.48 : 0), y: p.y + L.pan * 0.04, s };
    });
    const list: Piece[] = side === 'right' ? [...this.pieces, ...Array.from({ length: this.blocksRight() }, () => 1 as Piece)] : [];
    const b = L.pan / 7.4;
    const perRow = 6;
    const pieces: Array<{ n: Piece; x: number; y: number; b: number }> = [];
    let rowBase = p.y + L.pan * 0.04, rowTop = 0;
    list.forEach((n, i) => {
      const col = i % perRow;
      if (i > 0 && col === 0) { rowBase -= rowTop; rowTop = 0; }
      const inRow = Math.min(perRow, list.length - (i - col));
      pieces.push({ n, x: p.x + (col - (inRow - 1) / 2) * b * 1.12, y: rowBase, b });
      rowTop = Math.max(rowTop, n * b);
    });
    return { things, pieces };
  }

  // ---------- levels and rounds ----------

  private unlocked(i: number): boolean { return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed; }

  private start(i: number): void {
    this.levelIndex = clamp(i, 0, LEVELS.length - 1);
    this.level = this.easy ? SIMPLE_LEVEL : LEVELS[this.levelIndex];
    this.attempt++;
    this.round = 0; this.clean = 0; this.mistakes = 0; this.earned = 0;
    this.phase = 'play'; this.cardPop = 0;
    this.newRound();
  }

  private newRound(): void {
    // something new each time: not the same things as the round before
    const before = [...this.task.table, ...this.task.left].sort().join();
    for (let tries = 0; tries < 8; tries++) {
      this.task = makeTask(this.level, rngFor(this.level, this.attempt * 977 + Math.floor(Math.random() * 1e6), this.round));
      if ([...this.task.table, ...this.task.left].sort().join() !== before) break;
    }
    this.places = this.task.table.map(() => 'table' as Place);
    this.pieces = [];
    this.drops = 0; this.still = 0; this.picked = null; this.chose = -1; this.wrongCard = -1;
    this.done = null; this.missedThis = false; this.drag = null;
    this.pin = this.task.kind === 'pick' ? 1 : 0;
    this.pinOut = false;
    this.ps.clear();
    if (this.task.kind === 'riddle') this.known.add(this.task.known!);
    this.say(line(this.task.kind));
    const kind = this.task.kind;
    const key = kind === 'pick' || kind === 'riddle' ? TAUGHT_TAP : TAUGHT_DRAG;
    if (!save.taught.includes(key)) {
      this.coach.start([this.hintBeat()], false);
      this.lesson = this.coach.busy ? key : null;
    }
  }

  private taught(): void {
    const key = this.lesson;
    this.lesson = null;
    if (key && !save.taught.includes(key)) { save.taught.push(key); persist(); }
  }

  private roundDone(ok: boolean): void {
    this.done = { t: 0 };
    if (ok && !this.missedThis) this.clean++;
  }

  private nextRound(): void {
    this.round++;
    if (this.round >= this.level.rounds) { this.finishLevel(); return; }
    this.newRound();
  }

  private finishLevel(): void {
    this.phase = 'won'; this.cardPop = 0; this.done = null;
    this.earned = this.easy ? 3 : starsFor(this.clean, this.level.rounds);
    if (!this.easy) recordLevelResult(saveKey(this.level), this.clean, this.earned, true);
    sfx.complete();
    this.say(line('all'));
  }

  /** The hand's one beat for where the task stands now. */
  private hintBeat(): Beat {
    const k = this.task.kind;
    const L = (): Layout => this.lay();
    const pan = (side: Side) => (): { x: number; y: number; r: number } => {
      const l = L(), p = panAt(l, side, this.angle);
      return { x: p.x, y: p.y - l.pan * 0.3, r: l.pan * 0.6 };
    };
    const box = (b: Box | undefined): { x: number; y: number; w: number; h: number } | null => (b ? { x: b.x, y: b.y, w: b.w, h: b.h } : null);
    if (k === 'pick') {
      return { act: 'tap', at: pan(this.task.answer!), say: 'Tap the heavier one.', sayNl: 'Tik de zwaarste aan.' };
    }
    if (k === 'riddle') {
      const i = Math.max(0, this.task.choices.indexOf(this.task.target - thing(this.task.known!).heft));
      return { act: 'tap', at: () => box(this.bandCells(L()).cards[i]), say: 'How many blocks?', sayNl: 'Hoeveel blokjes?' };
    }
    if (k === 'balance') {
      const over = this.sideHeft('right') > this.task.target;
      if (over) return { act: 'drag', at: pan('right'), to: () => box(this.bandCells(L()).tray[0]), say: 'Take one off.', sayNl: 'Haal er een af.' };
      const need = this.task.target - this.sideHeft('right');
      const best = fewestPieces(need, this.task.pieces)[0] ?? 1;
      const ti = Math.max(0, this.task.pieces.indexOf(best));
      return { act: 'drag', at: () => box(this.bandCells(L()).tray[ti]), to: pan('right'), say: 'A block on the scales.', sayNl: 'Een blokje op de weegschaal.' };
    }
    // free and order: a thing from the table to an empty pan, or, both pans full, the right thing
    // to the first empty place on the shelf
    const tableAt = (i: number) => () => box(this.bandCells(L()).table[i]);
    const onTable = this.places.findIndex(p => p === 'table');
    const emptyPan: Side | null = k === 'free' ? (this.places.includes('left') ? 'right' : 'left')
      : !this.places.includes('left') ? 'left' : !this.places.includes('right') ? 'right' : null;
    if (onTable >= 0 && emptyPan) return { act: 'drag', at: tableAt(onTable), to: pan(emptyPan), say: 'Put it on the scales.', sayNl: 'Leg hem op de weegschaal.' };
    if (k === 'order') {
      const slot = [0, 1, 2].find(s => !this.places.includes(`slot${s}` as Place)) ?? 0;
      const want = this.task.table.indexOf(this.task.order[slot]);
      const at = (): { x: number; y: number; w: number; h: number } | { x: number; y: number; r: number } | null => {
        const pl = this.places[want];
        if (pl === 'left' || pl === 'right') return pan(pl)();
        const c = this.bandCells(L());
        return box(pl === 'table' ? c.table[want] : c.slots[Number(pl.slice(4))]);
      };
      return { act: 'drag', at, to: () => box(this.bandCells(L()).slots[slot]), say: 'Light to heavy.', sayNl: 'Van licht naar zwaar.' };
    }
    return { act: 'drag', at: pan('left'), to: pan('right'), say: 'Put it on the other side.', sayNl: 'Leg hem aan de andere kant.' };
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    this.coach.update(dt);
    if (this.lesson && !this.coach.busy) this.taught();
    if (this.pinOut) this.pin = Math.max(0, this.pin - dt * 3.2);
    const target = this.targetAngle();
    if (Math.abs(target - this.lastTarget) > 0.02) {
      // a creak when the beam sets off, not sixty times a second
      if (this.phase === 'play') sfx.creak();
      this.lastTarget = target;
    }
    const s = swing(this.angle, this.speed, target, dt);
    this.angle = s.angle; this.speed = s.speed;
    if (this.phase !== 'play') return;

    if (this.done) {
      this.done.t += dt;
      if (this.done.t >= DONE_SECS) this.nextRound();
      return;
    }
    // the simple form: everything on the pans and left there a while also brings something new
    if (this.task.kind === 'free' && !this.drag && !this.places.includes('table')) {
      this.still += dt;
      if (this.still >= FREE_STILL) { this.drops = FREE_DROPS; this.afterChange(); return; }
    } else this.still = 0;
    if (!this.drag && !this.coach.busy) {
      this.coach.trouble('idle', dt);
      this.coach.offer(this.hintBeat());
    }
  }

  // ---------- acting ----------

  /** After anything lands on a pan or comes off it: is the task done? */
  private afterChange(): void {
    const k = this.task.kind;
    if (k === 'free') {
      if (this.drops >= FREE_DROPS && !this.done) {
        // something new comes: this scene ends with a little sparkle and the next pair arrives
        this.done = { t: DONE_SECS * 0.35 };
        this.clean++;
      }
      return;
    }
    if (k === 'balance') {
      const r = this.sideHeft('right');
      if (r > this.task.target && !this.missedThis) { this.missedThis = true; this.mistakes++; this.say(line('over')); }
      else if (r > this.task.target) this.say(line('over'));
      if (r === this.task.target) {
        const fewest = fewestPieces(this.task.target, this.task.pieces).length;
        if (this.task.pieces.length > 1 && this.pieces.length > fewest) { this.missedThis = true; this.say(line('fewer')); }
        else this.say(line('level'));
        this.level0();
        // what was weighed alone is known now; of two, the other is known if one already was
        const ids = this.task.left;
        if (ids.length === 1) this.known.add(ids[0]);
        else if (ids.length === 2) {
          if (this.known.has(ids[0])) this.known.add(ids[1]);
          else if (this.known.has(ids[1])) this.known.add(ids[0]);
        }
        this.roundDone(true);
      }
      return;
    }
    if (k === 'order') {
      const shelf = [0, 1, 2].map(s => { const i = this.places.indexOf(`slot${s}` as Place); return i < 0 ? null : this.task.table[i]; });
      if (shelf.every(Boolean)) {
        if (inOrder(shelf)) { sfx.bell(); this.say(line('shelfRight')); this.sparkleBand(); this.roundDone(true); }
        else {
          // the ones in the wrong place go back to the table; the right ones stay
          shelf.forEach((id, s) => { if (id !== this.task.order[s]) this.places[this.task.table.indexOf(id!)] = 'table'; });
          sfx.wobble();
          if (!this.missedThis) this.mistakes++;
          this.missedThis = true;
          this.coach.trouble('wrong');
          this.say(line('shelfWrong'));
        }
      }
    }
  }

  /** The bell and a burst of light over the pointer: it hangs level. */
  private level0(): void {
    const L = this.lay(), u = this.u();
    sfx.bell();
    this.ps.spawn('spark', L.pivot.x, L.pivot.y - L.beam * 0.4, 14, { colour: '#ffe28a', speed: 150 * u, size: 7 * u, max: 0.9 });
  }

  private sparkleBand(): void {
    const c = this.bandCells(this.lay()), u = this.u();
    for (const b of c.slots) this.ps.spawn('spark', b.x + b.w / 2, b.y + b.h / 2, 8, { colour: '#ffe28a', speed: 120 * u, size: 6 * u, max: 0.8 });
  }

  private pick(side: Side): void {
    if (this.picked) return;
    this.picked = side;
    this.pinOut = true;
    sfx.pin();
    const ok = side === this.task.answer;
    const L = this.lay(), p = panAt(L, side, this.angle), u = this.u();
    if (ok) {
      this.ps.spawn('spark', p.x, p.y - L.pan * 0.3, 12, { colour: '#ffe28a', speed: 130 * u, size: 7 * u, max: 0.9 });
      this.say(line('right'));
    } else {
      sfx.wobble();
      this.missedThis = true; this.mistakes++;
      this.coach.trouble('wrong');
      this.say(line('wrong'));
    }
    this.roundDone(ok);
  }

  private choose(i: number): void {
    const answer = this.task.target - thing(this.task.known!).heft;
    if (this.task.choices[i] === answer) {
      this.chose = i;
      this.known.add(this.task.asked!);
      sfx.bell();
      const c = this.bandCells(this.lay()).cards[i], u = this.u();
      this.ps.spawn('spark', c.x + c.w / 2, c.y + c.h / 2, 12, { colour: '#ffe28a', speed: 130 * u, size: 7 * u, max: 0.9 });
      this.say(T(`Yes. The ${thing(this.task.asked!).name} is ${answer} blocks.`, `Ja. De ${thing(this.task.asked!).nameNl} is ${answer} blokjes.`));
      this.roundDone(true);
      return;
    }
    this.wrongCard = i; this.wrongAt = this.t;
    sfx.wobble();
    if (!this.missedThis) this.mistakes++;
    this.missedThis = true;
    this.coach.trouble('wrong');
  }

  /** Put a dragged (or tapped) thing or piece down at `zone`. */
  private land(src: DragSrc, zone: Place | null): void {
    const k = this.task.kind;
    if (src.k === 'piece') {
      if (src.fromPan) {
        // it was lifted off; landing on the right pan again puts it back, anywhere else it goes home
        if (zone === 'right') { this.pieces.push(src.piece); sfx.thunk(); }
        else sfx.pick();
        this.afterChange();
        return;
      }
      if (zone === 'right') { this.pieces.push(src.piece); sfx.thunk(); this.afterChange(); }
      return;
    }
    const i = src.i;
    if (zone === null) { this.places[i] = 'table'; return; }
    if (zone === 'left' || zone === 'right') {
      // in the order game a pan holds one thing: whatever was there goes back to the table
      if (k === 'order') this.places.forEach((pl, j) => { if (pl === zone && j !== i) this.places[j] = 'table'; });
      else if (this.places.filter((pl, j) => pl === zone && j !== i).length >= 2) { this.places[i] = 'table'; return; }
      const before = this.places[i];
      this.places[i] = zone;
      sfx.thunk();
      if (before !== zone) this.drops++;
    } else if (zone.startsWith('slot')) {
      this.places.forEach((pl, j) => { if (pl === zone && j !== i) this.places[j] = 'table'; });
      this.places[i] = zone;
      sfx.thunk();
    } else this.places[i] = 'table';
    this.afterChange();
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

  /** Where a drop at `p` lands: a pan (generously: a child aims at the pan, not at its middle) or a shelf place. */
  private zoneAt(p: Pt): Place | null {
    const L = this.lay();
    for (const side of ['left', 'right'] as Side[]) {
      const c = panAt(L, side, this.angle);
      if (Math.abs(p.x - c.x) <= L.pan * 0.75 && p.y >= c.y - L.hang * 1.1 && p.y <= c.y + L.pan * 0.4) return side;
    }
    const slots = this.bandCells(L).slots;
    for (let s = 0; s < slots.length; s++) {
      const b = slots[s];
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return `slot${s}` as Place;
    }
    return null;
  }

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
    if (this.done) return;
    let src: DragSrc | null = null;
    if (id === 'pan:left' || id === 'pan:right') {
      const side: Side = id === 'pan:left' ? 'left' : 'right';
      if (this.task.kind === 'pick') { this.pick(side); return; }
      if (this.task.kind === 'balance' && side === 'right' && this.pieces.length) {
        src = { k: 'piece', piece: this.pieces.pop()!, fromPan: true };
        this.afterChange();
      } else if (this.task.kind === 'free' || this.task.kind === 'order') {
        const i = this.places.lastIndexOf(side);
        if (i >= 0) src = { k: 'thing', i };
      }
    } else if (id.startsWith('card:')) { this.choose(Number(id.slice(5))); return; }
    else if (id.startsWith('tray:')) src = { k: 'piece', piece: this.task.pieces[Number(id.slice(5))], fromPan: false };
    else if (id.startsWith('thing:')) src = { k: 'thing', i: Number(id.slice(6)) };
    if (!src) return;
    sfx.pick();
    this.drag = { src, x: p.x, y: p.y, x0: p.x, y0: p.y, moved: false };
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
    if (!d || this.phase !== 'play' || this.done) return;
    const p = this.at(e);
    if (!d.moved) {
      // a tap does the obvious thing: from the tray or the table onto a pan, off a pan back home
      const src = d.src;
      if (src.k === 'piece') { this.land(src, src.fromPan ? null : 'right'); return; }
      const pl = this.places[src.i];
      if (pl === 'table') {
        const free: Side = this.task.kind === 'order'
          ? (!this.places.includes('left') ? 'left' : 'right')
          : (this.places.filter(x => x === 'left').length <= this.places.filter(x => x === 'right').length ? 'left' : 'right');
        this.land(src, free);
      } else this.land(src, null);
      return;
    }
    this.land(d.src, this.zoneAt(p));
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
    const L = this.lay();
    paintRoom(ctx, this.w, this.h, L.floor);
    this.drawProgress();
    const isLevel = Math.abs(this.angle) < 0.004 && Math.abs(this.speed) < 0.05 && this.pin < 0.5
      && this.sideHeft('left') === this.sideHeft('right') && this.sideHeft('left') > 0;
    const pans = paintBalance(ctx, L, this.angle, this.pin, isLevel ? 1 : 0);
    const play = this.phase === 'play' && !this.done;
    const tagS = 9 * u;

    for (const side of ['left', 'right'] as Side[]) {
      const items = this.panItems(L, side);
      for (const it of items.things) {
        paintThing(ctx, it.id, it.x, it.y, it.s, this.t);
        if (this.known.has(it.id)) paintTag(ctx, thing(it.id).heft, it.x + it.s * 0.42, it.y - it.s * 0.92, tagS);
      }
      for (const pc of items.pieces) paintPiece(ctx, pc.n, pc.x, pc.y, pc.b);
      // the known one and its blocks lifting away when the riddle is solved: the proof
      if (this.task.kind === 'riddle' && this.done) {
        const k = easeInOut(clamp(this.done.t / 0.9, 0, 1));
        ctx.save(); ctx.globalAlpha = 1 - k;
        const p = panAt(L, side, this.angle);
        if (side === 'left') paintThing(ctx, this.task.known!, p.x - L.pan * 0.3, p.y - k * 60 * u, L.pan * 0.5 * thing(this.task.known!).size, this.t);
        else {
          const b = L.pan / 7.4, n = thing(this.task.known!).heft;
          for (let i = 0; i < n; i++) paintPiece(ctx, 1, p.x + (i - (n - 1) / 2) * b * 1.12, p.y - b * 2.6 - k * 60 * u, b);
        }
        ctx.restore();
      }
      // L4: the two together, once weighed, wear the sum above them
      if (this.task.kind === 'balance' && this.task.left.length === 2 && side === 'left' && this.done) {
        const p = panAt(L, side, this.angle);
        paintTag(ctx, this.task.target, p.x, p.y - L.pan * 0.75, tagS * 1.2);
      }
      const pt = pans[side];
      const tappable = play && (this.task.kind === 'pick'
        || (this.task.kind === 'balance' && side === 'right' && this.pieces.length > 0)
        || ((this.task.kind === 'free' || this.task.kind === 'order') && this.places.includes(side)));
      if (tappable) this.hits.push({ id: `pan:${side}`, x: pt.x - L.pan * 0.55, y: pt.y - L.pan * 0.85, w: L.pan * 1.1, h: L.pan * 1.05 });
    }

    if (this.task.kind === 'pick' && this.picked && this.done) {
      // the one that went down gets a ring of light, whichever the child tapped
      const p = panAt(L, this.task.answer!, this.angle);
      ctx.save(); ctx.strokeStyle = `rgba(255,214,90,${0.5 + 0.4 * Math.sin(this.t * 6)})`; ctx.lineWidth = 4 * u;
      ctx.beginPath(); ctx.ellipse(p.x, p.y - L.pan * 0.25, L.pan * 0.6, L.pan * 0.45, 0, 0, TAU); ctx.stroke(); ctx.restore();
    }

    this.drawBand(L, play);
    this.ps.draw(ctx);
    const d = this.drag;
    if (d && d.moved) {
      if (d.src.k === 'piece') paintPiece(ctx, d.src.piece, d.x, d.y - 14 * u, L.pan / 7.4, 1);
      else paintThing(ctx, this.task.table[d.src.i], d.x, d.y - 10 * u, L.pan * 0.8 * thing(this.task.table[d.src.i]).size, this.t);
    }
    if (this.phase === 'play') this.coach.draw(ctx, this.w, this.h, u, NL(), (wt, sz) => this.font(wt, sz));
  }

  private drawBand(L: Layout, play: boolean): void {
    const ctx = this.ctx, u = this.u();
    const c = this.bandCells(L);
    const d = this.drag;
    // the shelf, light to heavy
    c.slots.forEach((b, s) => {
      paintSlot(ctx, b.x, b.y, b.w, b.h, s, this.done ? 1 : 0);
      const i = this.places.indexOf(`slot${s}` as Place);
      if (i >= 0 && !(d && d.moved && d.src.k === 'thing' && d.src.i === i)) {
        const id = this.task.table[i];
        const sz = Math.min(b.h * 0.7, b.w * 0.55) * thing(id).size;
        paintThing(ctx, id, b.x + b.w / 2, b.y + b.h - 12, sz, this.t);
        if (this.known.has(id)) paintTag(ctx, thing(id).heft, b.x + b.w / 2 + sz * 0.42, b.y + b.h - 12 - sz * 0.9, 8 * u);
        if (play) this.hits.push({ id: `thing:${i}`, x: b.x, y: b.y, w: b.w, h: b.h });
      }
    });
    // the table's places
    c.table.forEach((b, i) => {
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, 14 * u); ctx.fill();
      ctx.restore();
      if (this.places[i] !== 'table' || (d && d.moved && d.src.k === 'thing' && d.src.i === i)) return;
      const id = this.task.table[i];
      const sz = Math.min(b.h * 0.75, b.w * 0.55) * thing(id).size;
      paintThing(ctx, id, b.x + b.w / 2, b.y + b.h * 0.9, sz, this.t);
      if (this.known.has(id)) paintTag(ctx, thing(id).heft, b.x + b.w / 2 + sz * 0.42, b.y + b.h * 0.9 - sz * 0.9, 8 * u);
      if (play) this.hits.push({ id: `thing:${i}`, x: b.x, y: b.y, w: b.w, h: b.h });
    });
    // the tray of blocks and weights: it never runs out
    c.tray.forEach((b, i) => {
      ctx.save();
      ctx.fillStyle = '#c98c50';
      ctx.beginPath(); ctx.roundRect(b.x, b.y + b.h * 0.35, b.w, b.h * 0.65, 12 * u); ctx.fill();
      ctx.fillStyle = '#e4b07a';
      ctx.beginPath(); ctx.roundRect(b.x + 4 * u, b.y + b.h * 0.35 + 4 * u, b.w - 8 * u, b.h * 0.2, 8 * u); ctx.fill();
      ctx.restore();
      const n = this.task.pieces[i];
      const bs = Math.min(b.h * 0.7 / Math.max(3, n), b.w * 0.22, 34 * u);
      // a little pile: the same piece three times, so it reads as "plenty"
      for (const dx of [-1.25, 1.25, 0]) paintPiece(ctx, n, b.x + b.w / 2 + dx * bs, b.y + b.h - 8 * u - (dx === 0 ? bs * 0.25 : 0), bs);
      if (play) this.hits.push({ id: `tray:${i}`, x: b.x, y: b.y, w: b.w, h: b.h });
    });
    // the riddle: what is known, shown on a small balance, and three piles to choose from
    if (c.mini) this.drawMini(c.mini);
    c.cards.forEach((b, i) => {
      const n = this.task.choices[i];
      const wob = i === this.wrongCard ? Math.max(0, 1 - (this.t - this.wrongAt) / 0.6) : 0;
      ctx.save();
      ctx.translate(Math.sin(this.t * 40) * wob * 6 * u, 0);
      const face = chunkyButton(ctx, b.x, b.y, b.w, b.h, { tone: i === this.chose ? '#ffe7a0' : '#fffaf0', pressed: this.held0 === `card:${i}` });
      const bs = Math.min(face.h * 0.62 / Math.ceil(n / 4), b.w / 6.2, 22 * u);
      for (let k = 0; k < n; k++) {
        const col = k % 4, row = Math.floor(k / 4), inRow = Math.min(4, n - row * 4);
        paintPiece(ctx, 1, b.x + b.w / 2 + (col - (inRow - 1) / 2) * bs * 1.1, face.y + face.h * 0.72 - row * bs, bs);
      }
      ctx.fillStyle = '#5a3210'; ctx.font = this.font('900', 15); ctx.textAlign = 'center';
      ctx.fillText(String(n), b.x + b.w / 2, face.y + face.h * 0.93);
      ctx.restore();
      if (play) this.hits.push({ id: `card:${i}`, x: b.x, y: b.y, w: b.w, h: b.h });
    });
  }

  /** The known thing on a small balance against its own blocks, hanging level. */
  private drawMini(b: Box): void {
    const ctx = this.ctx;
    const beam = Math.min(b.w * 0.3, b.h * 0.6);
    const ml: Layout = { tall: true, pivot: { x: b.x + b.w / 2, y: b.y + beam * 0.35 }, beam, hang: beam * 0.55, pan: beam * 0.9, floor: b.y + b.h - 2, band: b };
    const p = paintBalance(ctx, ml, 0, 0, 1);
    const id = this.task.known!;
    paintThing(ctx, id, p.left.x, p.left.y + ml.pan * 0.04, ml.pan * 0.7 * thing(id).size, this.t);
    paintTag(ctx, thing(id).heft, p.left.x + ml.pan * 0.35, p.left.y - ml.pan * 0.6, 8 * this.u());
    const n = thing(id).heft, bs = ml.pan / 5.6;
    for (let i = 0; i < n; i++) {
      const col = i % 4, row = Math.floor(i / 4), inRow = Math.min(4, n - row * 4);
      paintPiece(ctx, 1, p.right.x + (col - (inRow - 1) / 2) * bs * 1.1, p.right.y + ml.pan * 0.03 - row * bs, bs);
    }
  }

  /** The rounds of this go, as dots at the top left. */
  private drawProgress(): void {
    const ctx = this.ctx, u = this.u();
    for (let i = 0; i < this.level.rounds; i++) {
      const done = i < this.round || (i === this.round && !!this.done);
      ctx.fillStyle = done ? '#e8803a' : 'rgba(120,80,40,0.25)';
      ctx.beginPath(); ctx.arc(22 * u + i * 22 * u, 26 * u, 7 * u, 0, TAU); ctx.fill();
    }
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
    ctx.fillStyle = 'rgba(40, 24, 10, 0.45)'; ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(360 * u, this.w - 28 * u), ch = Math.min(270 * u, this.h - 20 * u);
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.textAlign = 'center';
    heading(ctx, line('all').replace(/\.$/, ''), this.w / 2, y + 40 * u, this.font('900', 18), '#3a2410');
    // a small balance hanging level, as the picture of "done"
    const beam = 46 * u;
    const ml: Layout = { tall: true, pivot: { x: this.w / 2, y: y + 66 * u }, beam, hang: beam * 0.55, pan: beam * 0.9, floor: y + 66 * u + beam * 1.05, band: { x, y, w: cw, h: ch } };
    paintBalance(ctx, ml, Math.sin(this.t * 2) * 0.02 * (1 - clamp(this.cardPop, 0, 1)), 0, 1);
    if (!this.easy) {
      for (let i = 0; i < 3; i++) {
        const shown = clamp(this.cardPop * 1.6 - i * 0.25, 0, 1);
        drawStarGem(ctx, this.w / 2 + (i - 1) * 40 * u, y + 150 * u, 16 * u, i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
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
    paintRoom(ctx, this.w, this.h, this.h + 10);
    ctx.textAlign = 'center';
    heading(ctx, T('Balance scale', 'Weegschaal'), this.w / 2, 44 * u, this.font('900', 25), '#3a2410');
    ctx.fillStyle = 'rgba(58,36,16,0.72)'; ctx.font = this.font('700', 12.5);
    ctx.fillText(T('Heavier, lighter, the same', 'Zwaarder, lichter, even zwaar'), this.w / 2, 66 * u, this.w - 140 * u);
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
      fitText(ctx, NL() ? L.nameNl : L.name, x + 42 * u, y + 26.5 * u, cw - 50 * u, 2);
      ctx.save();
      if (!open) ctx.globalAlpha = 0.45;
      this.drawSample(L, x + cw * 0.42, y + chh - 12 * u, Math.min(48 * u, chh * 0.46));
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

  /** The picture on a level's card: what that level puts on the scales. */
  private drawSample(L: Level, cx: number, by: number, s: number): void {
    const ctx = this.ctx;
    const b = s * 0.2;
    const blocks = (n: number, x: number): void => { for (let i = 0; i < n; i++) paintPiece(ctx, 1, x + (i % 3 - 1) * b * 1.1, by - Math.floor(i / 3) * b, b); };
    switch (L.kind) {
      case 'pick': paintThing(ctx, 'elephant', cx - s * 0.6, by, s, 0); paintThing(ctx, 'mouse', cx + s * 0.6, by, s * 0.55, 0); break;
      case 'order': paintThing(ctx, 'feather', cx - s * 0.9, by, s * 0.6, 0); paintThing(ctx, 'apple', cx, by, s * 0.6, 0); paintThing(ctx, 'melon', cx + s * 0.9, by, s * 0.8, 0); break;
      case 'balance':
        if (L.pieces!.length > 1) { paintPiece(ctx, 1, cx - b * 2.2, by, b); paintPiece(ctx, 2, cx, by, b); paintPiece(ctx, 5, cx + b * 2.2, by, b); }
        else if (L.things === 2) { paintThing(ctx, 'mouse', cx - s * 0.85, by, s * 0.5, 0); paintThing(ctx, 'cat', cx - s * 0.3, by, s * 0.7, 0); blocks(6, cx + s * 0.6); }
        else { paintThing(ctx, 'cat', cx - s * 0.5, by, s * 0.8, 0); blocks(4, cx + s * 0.5); }
        break;
      default: {
        paintThing(ctx, 'cat', cx - s * 0.85, by, s * 0.7, 0); paintThing(ctx, 'dog', cx - s * 0.2, by, s * 0.75, 0);
        ctx.fillStyle = '#c0632b'; ctx.font = this.font('900', 20); ctx.textAlign = 'center';
        ctx.fillText('?', cx + s * 0.65, by - s * 0.2);
      }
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
