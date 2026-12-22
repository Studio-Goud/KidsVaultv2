/**
 * Marktdag - the counting game in Suri.
 *
 * You keep a fruit stall. Customers come up one at a time with an order card: pictures and a
 * numeral, never a sum. You tap crates to fill the basket, take fruit out again if you overshoot,
 * and ring the bell when you think it is right. A wrong basket is not the end: the customer looks
 * puzzled, the basket shows what is off (a piece too many wobbles, a missing one is an empty
 * outline), and you get another go. Nobody is timed: a customer only walks
 * off after two wrong baskets, never because a child counted slowly (rule 2 in CLAUDE.md).
 *
 * It practises counting out, keeping two counts at once, sharing equally, and how many more.
 * Everything is drawn with canvas paths and every sound is synthesised.
 */

import { clamp, TAU, type Vec } from '../../util/math';
import { listSqueeze, safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import { market, Square } from './marketsfx';
import {
  bleedEdges, breathe, chunkyButton, drawStar as drawStarGem, easeOutBack, easeOutCubic,
  fitText, glassPanel, handCursor, heading, outlinedText, Particles, vignette,
} from '../../render/look';
import { paintBasket, paintBell, paintCrate, paintCustomer, paintFruit, paintSquare, paintStall, type Mood } from './paint';
import {
  check, crateRow, FRUITS, fruitName, GUIDE_BOX, LEVELS, makeOrder, nextStep, offByBasket, rngFor, starsFor,
  type Step,
  type Basket, type Customer, type Fruit, type Level, type Order,
} from './model';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'play' | 'won' | 'failed';

const nameOf = (l: Level): string => (NL() ? l.nameNl : l.name);
const saveKey = (l: Level): string => `market:${l.id}`;

const FRUIT_COLOUR: Record<Fruit, string> = { apple: '#e0574a', pear: '#9fc45a', strawberry: '#e04a6a', plum: '#7a5aa8', carrot: '#f08c3a' };

/**
 * Seconds of nobody touching the stall before the hand shows the next move. The same nine as
 * `STUCK_SECONDS` in `src/platform/coach.ts`: a product decision, not research.
 */
const STUCK = 9;
/** How long a right basket waits before the bell starts asking to be rung, after the first day. */
const BELL_WAIT = 6;
/** How long a wrong basket stays marked up: long enough to mend it piece by piece. A look, not a rule. */
const FIX_SECS = 8;

interface Hit { id: string; x: number; y: number; w: number; h: number }
interface Pop { x: number; y: number; t0: number; text: string; good: boolean }

export class MarketDay {
  private ctx: Ctx;
  private dpr = 1;
  private w = 0;
  /** the safe height: the screen less the notch and the home bar */
  private h = 0;
  /** the whole screen, for the art that runs under them */
  private fullH = 0;
  private st = 0;
  private sb = 0;
  /** the notch and the home bar when the phone is on its side, which live left and right */
  private sl = 0;
  private sr = 0;
  private fullW = 0;
  private t = 0;
  private raf = 0;

  private phase: Phase = 'levels';
  private phaseT = 0;
  private levelIndex = 0;
  private level: Level = LEVELS[0];
  private attempt = 0;
  private rng = rngFor(LEVELS[0], 0);
  private orders: Order[] = [];
  private index = 0;
  private order: Order | null = null;
  private baskets: Basket[] = [{}];
  private active = 0;
  private strikes = 0;
  private served = 0;
  private left = 0;
  private wrong = 0;
  private coins = 0;
  private arriveT = 0;
  private leaveT = 0;
  private verdictText = '';
  private verdictT = 0;
  private pops: Pop[] = [];
  private earned = 0;
  private hits: Hit[] = [];
  private square = new Square();
  private note = '';
  private noteT = 0;
  private bounce = new Map<string, number>();
  private ps = new Particles();
  private held0: string | null = null;
  private ringT = 0;
  private mood: Mood = 'waiting';
  private cardPop = 0;
  /**
   * Showing instead of telling: the stall is played without a voice (rule 6 in CLAUDE.md), and the
   * sentence that explained it - tap the crate, ring the bell - is no use to a child who cannot
   * read. `idle` is how long nothing has been touched; `fixT` is how long the last wrong basket
   * stays marked up (a piece too many wobbles in a red ring, a missing piece is an empty outline);
   * `spots` is where the things a hand can point at were drawn this frame.
   */
  private idle = 0;
  private fixT = 0;
  /**
   * When a locked card was last tapped. The answer is not a sentence but the card that IS open,
   * which hops: this one first.
   */
  private nudgeAt = -1e9;

  private spots = new Map<string, Vec>();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    (window as unknown as { __market?: MarketDay }).__market = this;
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
  }

  destroy(): void { cancelAnimationFrame(this.raf); this.square.stop(); }

  /**
   * One step back, for the button every game shares.
   *
   * What "back" means is the game's business; that there is a back at all, in the same corner and
   * the same shape everywhere, is not.
   */
  canBack(): boolean { return this.phase !== 'levels'; }
  back(): void { this.phase = 'levels'; this.square.stop(); }

  debugState(): Record<string, unknown> {
    return {
      phase: this.phase, level: this.level.id, index: this.index, order: this.order, baskets: this.baskets, active: this.active,
      served: this.served, left: this.left, wrong: this.wrong, coins: this.coins, verdictText: this.verdictText,
      buttons: this.hits.map(h => ({ id: h.id, x: Math.round(h.x + h.w / 2), y: Math.round(h.y + h.h / 2) })),
    };
  }

  // ---------- layout ----------

  private u(): number { return uiScale(this.w, this.h); }

  private resize(): void {
    // The picture fills the screen, but nothing a child reads or presses may sit under the notch
    // or the home bar. So w and h are the safe box, the canvas is the whole screen, and draw()
    // shifts everything down by the top inset and carries the art on into the strips.
    const safe = safeArea();
    this.st = safe.top;
    this.sb = safe.bottom;
    this.sl = safe.left;
    this.sr = safe.right;
    this.fullH = Math.max(1, window.innerHeight);
    this.fullW = Math.max(1, window.innerWidth);
    this.w = Math.max(1, this.fullW - this.sl - this.sr);
    this.h = Math.max(1, this.fullH - this.st - this.sb);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(this.fullW * this.dpr);
    this.canvas.height = Math.round(this.fullH * this.dpr);
  }

  // ---------- levels ----------

  /** The newest card that can be played: the one a tap on a locked card points at. */
  private openIndex(): number { let k = 0; for (let i = 0; i < LEVELS.length; i++) if (this.unlocked(i)) k = i; return k; }
  /** The hop of that card, as a scale. */
  private nudge(i: number): number {
    const s = (this.t - this.nudgeAt) / 0.8;
    return i === this.openIndex() && s > 0 && s < 1 ? 1 + Math.sin(s * Math.PI * 3) * 0.07 * (1 - s) : 1;
  }

  private unlocked(i: number): boolean { return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed; }

  private start(i: number): void {
    this.levelIndex = clamp(i, 0, LEVELS.length - 1);
    this.level = LEVELS[this.levelIndex];
    this.attempt++;
    this.rng = rngFor(this.level, this.attempt);
    this.orders = Array.from({ length: this.level.customers }, (_, k) => makeOrder(this.level, this.rng, k));
    this.index = -1;
    this.served = 0; this.left = 0; this.wrong = 0; this.coins = 0;
    this.earned = 0;
    this.phase = 'play'; this.phaseT = 0;
    this.say(NL() ? this.level.hintNl : this.level.hint, 5);
    this.square.start();
    this.nextCustomer();
  }

  /** The last thing the game said, so the guide in the corner can say it again. */
  spoken(): string {
    // on the list of days there is a line too, so Suri is there to be asked
    if (this.phase === 'levels') return T('Pick a day. One with a lock opens after the one before it.', 'Kies een dag. Een met een slotje gaat open na die ervoor.');
    return this.note;
  }

  private say(text: string, secs = 3): void {
    this.note = text;
    this.noteT = secs;
    // the stall is quiet (rule 6): the note is what Suri's bubble shows when a grown-up taps him.
    // `speakLine` stays so a recording would play if this page were ever allowed to speak
    speakLine(text);
  }

  private nextCustomer(): void {
    this.index++;
    if (this.index >= this.orders.length) { this.finish(); return; }
    this.order = this.orders[this.index];
    this.baskets = Array.from({ length: this.order.between }, () => ({}));
    if (this.order.kind === 'more') this.baskets[0] = { ...this.order.already };
    this.active = 0;
    this.strikes = 0;
    this.arriveT = 0.6;
    this.leaveT = 0;
    this.verdictT = 0;
    this.fixT = 0;
    this.idle = 0;
    this.mood = 'waiting';
    market.arrives();
  }

  private finish(): void {
    this.order = null;
    this.earned = starsFor(this.served, this.left, this.wrong, this.level.customers);
    recordLevelResult(saveKey(this.level), this.served, this.earned, this.earned > 0);
    save.coins = Math.max(0, Math.round(save.coins + this.coins)); persist();
    this.phase = this.earned > 0 ? 'won' : 'failed'; this.phaseT = 0;
    this.square.stop();
    if (this.earned > 0) market.complete(); else market.fail();
    this.say(this.earned > 0
      ? T('The stall is sold out. Well done.', 'De kraam is uitverkocht. Goed gedaan.')
      : T('A quiet day. Shall we try again?', 'Een stille dag. Nog een keer?'), 4);
  }

  private update(dt: number): void {
    this.phaseT += dt;
    this.noteT = Math.max(0, this.noteT - dt);
    this.verdictT = Math.max(0, this.verdictT - dt);
    this.fixT = Math.max(0, this.fixT - dt);
    this.idle += dt;
    this.arriveT = Math.max(0, this.arriveT - dt);
    this.pops = this.pops.filter(p => this.t - p.t0 < 1.1);
    this.ps.update(dt);
    this.ringT = Math.max(0, this.ringT - dt * 1.6);
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    for (const [k, v] of this.bounce) { if (v <= 0) this.bounce.delete(k); else this.bounce.set(k, v - dt); }
    if (this.phase !== 'play' || !this.order) return;
    if (this.leaveT > 0) {
      this.leaveT -= dt;
      if (this.leaveT <= 0) this.nextCustomer();
      return;
    }
    if (this.arriveT > 0) return;
    if (this.mood !== 'waiting' && this.verdictT <= 0 && this.leaveT <= 0) this.mood = 'waiting';
  }

  // ---------- input ----------

  private at(e: PointerEvent): Vec {
    const r = this.canvas.getBoundingClientRect();
    // draw() shifts everything down past the notch, so a tap comes back up by the same amount
    return { x: e.clientX - r.left - this.sl, y: e.clientY - r.top - this.st };
  }

  private hitAt(p: Vec): string | null {
    for (const h of this.hits) if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) return h.id;
    return null;
  }

  private onDown(e: PointerEvent): void {
    unlockAudio();
    this.idle = 0;
    const p = this.at(e);
    const hit = this.hitAt(p);
    this.held0 = hit;
    setTimeout(() => { this.held0 = null; }, 130);
    if (!hit) return;
    if (hit.startsWith('level:')) { const i = Number(hit.slice(6)); if (this.unlocked(i)) { market.tap(); this.start(i); } else { market.puzzled(); this.nudgeAt = this.t; } return; }
    if (hit === 'levels') { this.phase = 'levels'; this.square.stop(); market.tap(); return; }
    if (hit === 'retry') { this.start(this.levelIndex); return; }
    if (hit === 'next') { this.start(Math.min(LEVELS.length - 1, this.levelIndex + 1)); return; }
    // While the customer walks up the stall is already open: a child who starts on the crates half
    // a second early used to have those taps swallowed without a sound. Only the bell waits for
    // somebody to ring it for (it is drawn grey until then).
    if (this.phase !== 'play' || !this.order || this.leaveT > 0) return;

    if (hit.startsWith('crate:')) {
      const f = hit.slice(6) as Fruit;
      const b = this.baskets[this.active];
      const total = FRUITS.reduce((s, k) => s + (b[k] ?? 0), 0);
      if (total >= 12) { market.puzzled(); return; }
      b[f] = (b[f] ?? 0) + 1;
      market.drop(total);
      this.bounce.set(`basket:${this.active}`, 0.25);
      this.bounce.set(`drop:${this.active}:${f}:${(b[f] ?? 1) - 1}`, 0.3);
      return;
    }
    if (hit.startsWith('basket:')) {
      const i = Number(hit.slice(7));
      this.active = i;
      market.tap();
      return;
    }
    if (hit.startsWith('take:')) {
      const [, bi, f] = hit.split(':');
      const b = this.baskets[Number(bi)];
      const fruit = f as Fruit;
      if ((b[fruit] ?? 0) > 0) { b[fruit] = (b[fruit] ?? 0) - 1; if (!b[fruit]) delete b[fruit]; market.take(); this.active = Number(bi); }
      return;
    }
    if (hit === 'bell' && this.arriveT <= 0) this.ring();
  }

  private ring(): void {
    if (!this.order) return;
    market.bell();
    this.ringT = 1;
    const v = check(this.order, this.baskets);
    if (v.ok) {
      const n = FRUITS.reduce((s, f) => s + (this.order!.wants[f] ?? 0), 0);
      this.coins += n;
      this.served++;
      market.happy(); market.coins(Math.min(4, n));
      this.mood = 'happy';
      this.pops.push({ x: this.w / 2, y: this.counterTop() - 8 * this.u(), t0: this.t, text: `+${n}`, good: true });
      // coins tumbling onto the counter
      this.ps.spawn('spark', this.w / 2, this.counterTop(), Math.min(10, n + 3),
        { colour: '#f3c14a', speed: 200, size: 9 * this.u(), max: 0.9, spread: 2.2 });
      this.leaveT = 0.9;
      this.verdictText = '';
      return;
    }
    this.wrong++;
    this.strikes++;
    this.mood = 'puzzled';
    market.puzzled();
    // say what is off, in words a four year old can act on
    const parts: string[] = [];
    if (v.unequal) parts.push(T('not the same in every basket', 'niet in elke mand evenveel'));
    for (const f of FRUITS) {
      const d = v.off[f];
      if (!d) continue;
      const n = Math.abs(d);
      parts.push(d > 0
        ? T(`${n} ${fruitName(f, n, false)} too many`, `${n} ${fruitName(f, n, true)} te veel`)
        : T(`${n} more ${fruitName(f, n, false)}`, `nog ${n} ${fruitName(f, n, true)}`));
    }
    this.verdictText = parts.join(' · ');
    this.verdictT = 3.5;
    // and shown in the basket itself, for longer than the words: it stays true as the child mends it
    this.fixT = FIX_SECS;
    // the same in a sentence, for Suri's bubble
    const line = parts.join(', ') + '.';
    this.say(line.charAt(0).toUpperCase() + line.slice(1), 3.5);
    if (this.strikes >= 2) {
      this.left++;
      market.leaves();
      this.say(T('They went to another stall.', 'Ze zijn naar een andere kraam gegaan.'), 2.5);
      this.leaveT = 1.1;
    }
  }

  // ---------- drawing ----------

  private font(weight: string, size: number): string {
    return `${weight} ${Math.round(size * this.u())}px Nunito, system-ui, sans-serif`;
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    this.spots.clear();
    if (this.phase === 'levels') { this.drawLevels(); return; }
    paintSquare(ctx, this.w, this.h, this.counterTop(), this.t, this.u());
    if (this.order) this.drawCustomer();
    paintStall(ctx, this.w, this.h, this.counterTop(), this.u());
    if (this.order) { this.drawBaskets(); this.drawCrates(); }
    this.ps.draw(ctx);
    vignette(ctx, this.w, this.h, 0.2);
    this.drawChrome();
    this.drawHand();
    if (this.phase === 'won' || this.phase === 'failed') this.drawEnd();
  }

  private drawCustomer(): void {
    const ctx = this.ctx, u = this.u(), o = this.order!;
    const slide = this.leaveT > 0 ? (1 - this.leaveT / 1.0) : this.arriveT > 0 ? -(this.arriveT / 0.6) : 0;
    const cx = this.w * 0.24 + slide * this.w * 0.9;
    const r = 42 * u;
    // they stand behind the counter, not under it: on a short screen that means further up
    const cy = Math.min(236 * u, this.counterTop() - r * 1.5);
    paintCustomer(ctx, o.who, cx, cy, r, this.t, this.mood);

    this.drawOrderCard(o, cx, cy, r);
  }

  /**
   * The order, on a scrap of paper pinned up beside the customer. Every count is shown as that
   * many pieces of fruit, in rows of five, so a child who cannot read the numeral can count the
   * card itself. One piece and the word "6" was a reading task in disguise: whoever did not read
   * saw a six and one strawberry.
   */
  private drawOrderCard(o: Order, cx: number, cy: number, r: number): void {
    const ctx = this.ctx, u = this.u();
    const items = FRUITS.filter(f => o.wants[f]);
    const cardX = Math.min(this.w * 0.46, cx + r * 1.5);
    // on a wide screen the card must not stretch to the far edge; an order is a note, not a banner
    const cardW = Math.min(this.w - cardX - 14 * u, 300 * u);
    const perRow = 5, rowH = 19 * u;
    const lineH = (f: Fruit): number => 34 * u + (Math.ceil((o.wants[f] ?? 0) / perRow) - 1) * rowH;
    // a shared or a how-many-more order has a picture at its foot, and needs the room for it
    const cardH = (o.kind === 'share' || o.kind === 'more' ? 40 : 30) * u + items.reduce((h, f) => h + lineH(f), 0);
    const cardY = Math.max(52 * u, cy - r - 16 * u);
    const tilt = -0.02;

    ctx.save();
    ctx.translate(cardX + cardW / 2, cardY + cardH / 2);
    ctx.rotate(tilt);
    ctx.translate(-(cardX + cardW / 2), -(cardY + cardH / 2));
    ctx.save();
    ctx.shadowColor = 'rgba(30, 20, 10, 0.28)';
    ctx.shadowBlur = 16 * u;
    ctx.shadowOffsetY = 5 * u;
    const paper = ctx.createLinearGradient(0, cardY, 0, cardY + cardH);
    paper.addColorStop(0, '#fffdf4');
    paper.addColorStop(1, '#f3e9d2');
    ctx.fillStyle = paper;
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 10 * u);
    ctx.fill();
    ctx.restore();
    // a speech tail back towards the customer
    ctx.fillStyle = '#fffdf4';
    ctx.beginPath();
    ctx.moveTo(cardX + 1, cardY + 34 * u);
    ctx.lineTo(cardX - 12 * u, cardY + 44 * u);
    ctx.lineTo(cardX + 1, cardY + 56 * u);
    ctx.closePath();
    ctx.fill();

    ctx.textAlign = 'left';
    let y = cardY + 26 * u;
    for (const f of items) {
      const n = o.wants[f] ?? 0;
      const rows = Math.ceil(n / perRow);
      ctx.fillStyle = '#2d1f10';
      ctx.font = this.font('900', 23);
      ctx.fillText(String(n), cardX + 13 * u, y + 9 * u + (rows - 1) * rowH * 0.5);
      const step = Math.min(23 * u, (cardW - 56 * u) / Math.min(perRow, Math.max(1, n)));
      for (let k = 0; k < n; k++) {
        paintFruit(ctx, f, cardX + 48 * u + (k % perRow) * step + step * 0.4, y + Math.floor(k / perRow) * rowH, step * 0.4, false);
      }
      y += lineH(f);
    }
    // What kind of order it is, at the foot of the card: as a picture first, because this line
    // decides what the child has to do and used to be nine-point type and nothing else. Sharing is
    // that many little baskets with an equals sign between them; "how many more" is a basket that
    // already has the fruit in it, and a plus.
    const fy = cardY + cardH - 13 * u;
    let fx = cardX + 13 * u;
    const mini = 9 * u;
    ctx.fillStyle = '#2d1f10';
    ctx.font = this.font('900', 13);
    ctx.textAlign = 'center';
    if (o.kind === 'share') {
      for (let k = 0; k < o.between; k++) {
        if (k > 0) { ctx.fillText('=', fx + 3 * u, fy + 4.5 * u); fx += 12 * u; }
        this.miniBasket(fx + mini, fy, mini, null);
        fx += mini * 2 + 6 * u;
      }
    } else if (o.kind === 'more') {
      this.miniBasket(fx + mini, fy, mini, items[0] ?? null);
      fx += mini * 2 + 8 * u;
      ctx.fillText('+', fx, fy + 4.5 * u);
      fx += 10 * u;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(45,31,16,0.6)';
    ctx.font = this.font('800', 9.5);
    const kindLine =
      o.kind === 'share' ? T(`shared fairly between ${o.between}`, `eerlijk verdeeld over ${o.between}`) :
      o.kind === 'more' ? T('some are already in the basket', 'er zit al wat in de mand') :
      o.kind === 'mixed' ? T('two kinds', 'twee soorten') : T('please', 'alsjeblieft');
    ctx.fillText(kindLine, fx, cardY + cardH - 9 * u, Math.max(20, cardX + cardW - 13 * u - fx));
    ctx.restore();
  }

  /** A basket the size of a letter, for the foot of the order card; `inside` puts one fruit in it. */
  private miniBasket(cx: number, cy: number, r: number, inside: Fruit | null): void {
    const ctx = this.ctx;
    ctx.save();
    if (inside) paintFruit(ctx, inside, cx, cy - r * 0.45, r * 0.5, false);
    ctx.fillStyle = '#c79457';
    ctx.strokeStyle = '#7a5226';
    ctx.lineWidth = Math.max(1, r * 0.16);
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r * 0.25); ctx.lineTo(cx + r, cy - r * 0.25);
    ctx.lineTo(cx + r * 0.72, cy + r * 0.8); ctx.lineTo(cx - r * 0.72, cy + r * 0.8);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - r * 0.85, cy + r * 0.25); ctx.lineTo(cx + r * 0.85, cy + r * 0.25); ctx.stroke();
    ctx.restore();
  }

  /**
   * The crates and the bell live on the counter at the bottom; the counter starts just above them.
   * The row keeps clear of the guide in the bottom-left corner, see `crateRow` in the model.
   */
  private crateLeft(): number { return crateRow(this.w, this.u(), this.level.fruits.length, this.bellW()).x0; }
  private crateTop(): number {
    const u = this.u();
    const lift = crateRow(this.w, u, this.level.fruits.length, this.bellW()).lift;
    return this.h - 66 * u - (lift ? GUIDE_BOX * u + 4 * u : 20 * u);
  }
  private bellW(): number { return 74 * this.u(); }
  /** The counter is deep enough for the baskets to stand on it rather than float above it. */
  private counterTop(): number { return this.crateTop() - Math.min(156 * this.u(), this.h * 0.3); }

  private basketRects(): Array<{ x: number; y: number; w: number; h: number }> {
    const u = this.u(), n = this.baskets.length;
    // baskets sit in the band between the hint and the counter, no taller than a basket should be
    // the baskets stand on the counter, their feet just over its front edge
    const bandBottom = this.counterTop() + 122 * u;
    const bh = 148 * u;
    const top = bandBottom - bh;
    const gap = 10 * u;
    const bw = Math.min(n === 1 ? 178 * u : 168 * u, (this.w - 24 * u - gap * (n - 1)) / n);
    const total = n * bw + gap * (n - 1);
    const x0 = (this.w - total) / 2;
    return this.baskets.map((_, i) => ({ x: x0 + i * (bw + gap), y: top, w: bw, h: bh }));
  }

  private drawBaskets(): void {
    const ctx = this.ctx, u = this.u();
    const rects = this.basketRects();
    rects.forEach((r, i) => {
      const on = this.active === i && this.baskets.length > 1;
      const bounce = this.bounce.get(`basket:${i}`) ?? 0;
      const lift = Math.sin(bounce * Math.PI * 4) * 3 * u * bounce;
      ctx.save();
      ctx.translate(0, -lift);
      paintBasket(ctx, r, u, on);
      // what is in it, stacked in rows, each piece tappable to take it out again
      const b = this.baskets[i];
      let k = 0;
      const cols = Math.max(3, Math.floor((r.w - 30 * u) / (30 * u)));
      const fr = 13 * u;
      const place = (n: number): Vec => ({
        x: r.x + 26 * u + (n % cols) * ((r.w - 52 * u) / (cols - 1 || 1)),
        y: r.y + r.h - 34 * u - Math.floor(n / cols) * 27 * u,
      });
      // after a wrong bell the basket itself says what is off, for as long as `fixT` runs
      const off = this.fixT > 0 && this.order ? offByBasket(this.order, this.baskets)[i] : {};
      const fade = clamp(this.fixT, 0, 1);
      for (const f of FRUITS) {
        const have = b[f] ?? 0;
        const over = Math.max(0, Math.round(off[f] ?? 0));
        for (let q = 0; q < have; q++) {
          const { x, y } = place(k);
          // a piece that has just gone in drops the last little way
          const age = this.bounce.get(`drop:${i}:${f}:${q}`) ?? 0;
          const fall = age > 0 ? -easeOutCubic(1 - age) * 26 * u : 0;
          // the pieces that are too many wobble in a red ring: these are the ones to tap away
          const extra = q >= have - over;
          const wob = extra ? Math.sin(this.t * 14 + q) * 2.2 * u * fade : 0;
          paintFruit(ctx, f, x + wob, y + fall, fr);
          if (extra) {
            ctx.save();
            ctx.globalAlpha = fade;
            ctx.strokeStyle = '#e0574a'; ctx.lineWidth = 2.4 * u;
            ctx.beginPath(); ctx.arc(x + wob, y + fall, fr * 1.25, 0, TAU); ctx.stroke();
            ctx.restore();
          }
          this.hits.push({ id: `take:${i}:${f}`, x: x - 16 * u, y: y - 16 * u + lift, w: 32 * u, h: 32 * u });
          this.spots.set(`take:${i}:${f}`, { x, y: y - lift });
          k++;
        }
      }
      // and what is still missing is an empty place with the fruit faint in it
      let g = k;
      for (const f of FRUITS) {
        const short = Math.max(0, Math.round(-(off[f] ?? 0)));
        for (let q = 0; q < short && g < 12; q++, g++) {
          const { x, y } = place(g);
          ctx.save();
          ctx.globalAlpha = 0.34 * fade;
          paintFruit(ctx, f, x, y, fr, false);
          ctx.globalAlpha = 0.9 * fade;
          ctx.setLineDash([4 * u, 3 * u]);
          ctx.strokeStyle = '#fff6e0'; ctx.lineWidth = 2 * u;
          ctx.beginPath(); ctx.arc(x, y, fr * 1.2, 0, TAU); ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
      this.spots.set(`basket:${i}`, { x: r.x + r.w / 2, y: r.y + r.h * 0.45 });
      if (this.baskets.length > 1) {
        ctx.textAlign = 'center';
        outlinedText(ctx, `${i + 1}`, r.x + r.w / 2, r.y + 6 * u, this.font('900', 13), '#3d2a14', 'rgba(255,255,255,0.9)', 4);
      }
      this.hits.push({ id: `basket:${i}`, x: r.x, y: r.y, w: r.w, h: r.h });
    });
  }

  private drawCrates(): void {
    const ctx = this.ctx, u = this.u();
    const fruits = this.level.fruits;
    const n = fruits.length;
    const bellW = this.bellW();
    const x0 = this.crateLeft();
    const cw = Math.min(82 * u, (this.w - x0 - 12 * u - bellW - 8 * u * n) / n), ch = 66 * u;
    const y = this.crateTop();
    let x = x0;
    for (const f of fruits) {
      paintCrate(ctx, x, y, cw, ch, f, u, this.held0 === `crate:${f}`);
      ctx.textAlign = 'center';
      outlinedText(ctx, fruitName(f, 2, NL()), x + cw / 2, y + ch - 7 * u, this.font('800', 9.5), '#fff6e6', 'rgba(60,36,14,0.85)', 3.5);
      this.hits.push({ id: `crate:${f}`, x, y, w: cw, h: ch });
      this.spots.set(`crate:${f}`, { x: x + cw / 2, y: y + ch * 0.45 });
      x += cw + 8 * u;
    }
    const bx = this.w - 12 * u - bellW;
    const ready = !!this.order && this.leaveT === 0 && this.arriveT === 0;
    // The bell asks to be rung when the basket is right: it rocks, and a ring breathes round it.
    // On the first morning that happens at once, because there the lesson is that the bell exists;
    // on every later day only after a quiet while, so the counting is still the child's own.
    const right = ready && this.fixT <= 0 && check(this.order!, this.baskets).ok
      && (this.levelIndex === 0 || this.idle > BELL_WAIT);
    ctx.save();
    if (right) {
      ctx.translate(bx + bellW / 2, y + ch * 0.2);
      ctx.rotate(Math.sin(this.t * 9) * 0.09);
      ctx.translate(-(bx + bellW / 2), -(y + ch * 0.2));
    }
    paintBell(ctx, bx, y, bellW, ch, u, ready, this.ringT);
    ctx.restore();
    if (right) {
      const pulse = breathe(this.t, 3);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 216, 107, ${0.55 + pulse * 0.4})`;
      ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.roundRect(bx - 3 * u - pulse * 2 * u, y - 3 * u - pulse * 2 * u, bellW + 6 * u + pulse * 4 * u, ch + 6 * u + pulse * 4 * u, 14 * u); ctx.stroke();
      ctx.restore();
    }
    this.spots.set('bell', { x: bx + bellW / 2, y: y + ch * 0.45 });
    ctx.textAlign = 'center';
    outlinedText(ctx, T('Ring', 'Bel'), bx + bellW / 2, y + ch - 7 * u, this.font('900', 10), '#fff6e6', 'rgba(60,36,14,0.85)', 3.5);
    this.hits.push({ id: 'bell', x: bx, y, w: bellW, h: ch });
  }

  /**
   * The hand that does the next thing once, and keeps doing it until the child does.
   *
   * It comes at once for the very first customer (tap the crate, then tap the bell: the two things
   * the opening sentence used to say), soon for the first order with more than one basket (tap the
   * other basket: nothing on the stall said a basket can be chosen), and otherwise only when a
   * child has plainly been stuck for a while. What it shows is `nextStep` in the model.
   */
  private drawHand(): void {
    if (this.phase !== 'play' || !this.order || this.leaveT > 0 || this.arriveT > 0) return;
    const firstEver = this.levelIndex === 0 && this.index === 0;
    const firstShare = this.baskets.length > 1 && this.orders.findIndex(o => o.between > 1) === this.index;
    const after = firstEver ? 1.2 : firstShare ? 2.5 : STUCK;
    if (this.idle < after) return;
    const step: Step = nextStep(this.order, this.baskets, this.active);
    const id = step.act === 'bell' ? 'bell' : step.act === 'crate' ? `crate:${step.fruit}`
      : step.act === 'basket' ? `basket:${step.basket}` : `take:${step.basket}:${step.fruit}`;
    const at = this.spots.get(id);
    if (!at) return;
    const ctx = this.ctx, u = this.u();
    const LOOP = 1.3;
    const ph = ((this.idle - after) % LOOP) / LOOP;
    // down, press, up: a tap, drawn slowly enough to be read as one
    const press = ph > 0.35 && ph < 0.7 ? 1 : 0;
    const hover = (1 - easeOutCubic(clamp(ph / 0.35, 0, 1))) * 22 * u;
    ctx.save();
    ctx.globalAlpha = clamp(Math.min(ph * 6, (1 - ph) * 6), 0, 1);
    if (press) {
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.6 * u;
      ctx.beginPath(); ctx.arc(at.x, at.y, (14 + (ph - 0.35) * 40) * u, 0, TAU); ctx.stroke();
    }
    handCursor(ctx, at.x + 6 * u, at.y + 10 * u + hover, 19 * u, press);
    ctx.restore();
  }

  private drawChrome(): void {
    const ctx = this.ctx, u = this.u();
    // how far through the day, and the coins taken, on a wooden tally hanging from the awning
    // (it hangs between the Days button and the round back button, which leave it less than its
    // full width on a 320-point phone)
    const free = this.w - 114 - 110 * u;
    const tw2 = Math.min(148 * u, free), th = 30 * u, ty = 44 * u;
    const tx = clamp(this.w / 2 - tw2 / 2, 110 * u, 110 * u + free - tw2);
    ctx.save();
    ctx.shadowColor = 'rgba(30,20,10,0.3)';
    ctx.shadowBlur = 12 * u;
    ctx.shadowOffsetY = 4 * u;
    const board = ctx.createLinearGradient(0, ty, 0, ty + th);
    board.addColorStop(0, '#f6e7c7');
    board.addColorStop(1, '#e0cda4');
    ctx.fillStyle = board;
    ctx.beginPath();
    ctx.roundRect(tx, ty, tw2, th, 9 * u);
    ctx.fill();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4a3218';
    ctx.font = this.font('900', 12);
    ctx.fillText(`${this.served + this.left} / ${this.level.customers}`, tx + tw2 * 0.28, ty + th * 0.66);
    // a coin, then the number of them
    ctx.save();
    ctx.translate(tx + tw2 * 0.6, ty + th * 0.5);
    const cg = ctx.createLinearGradient(-6 * u, -6 * u, 6 * u, 6 * u);
    cg.addColorStop(0, '#ffe9a0');
    cg.addColorStop(0.5, '#f0c33b');
    cg.addColorStop(1, '#c08f1c');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, 0, 8 * u, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,84,20,0.6)';
    ctx.lineWidth = 1.2 * u;
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.fillStyle = '#4a3218';
    ctx.fillText(String(this.coins), tx + tw2 * 0.68, ty + th * 0.66);

    ctx.textAlign = 'center';
    if (this.verdictT > 0 && this.verdictText) {
      ctx.save();
      ctx.globalAlpha = clamp(this.verdictT, 0, 1);
      ctx.font = this.font('900', 12);
      const vw = Math.min(this.w - 28 * u, ctx.measureText(this.verdictText).width + 32 * u);
      const vy = 286 * u;
      ctx.fillStyle = 'rgba(224,87,74,0.96)';
      ctx.beginPath();
      ctx.roundRect(this.w / 2 - vw / 2, vy, vw, 30 * u, 15 * u);
      ctx.fill();
      ctx.fillStyle = '#fff';
      fitText(ctx, this.verdictText, this.w / 2, vy + 19.5 * u, vw - 24 * u, 2);
      ctx.restore();
    } else if (this.noteT > 0 && this.phase === 'play') {
      ctx.save();
      ctx.globalAlpha = clamp(this.noteT, 0, 1);
      ctx.font = this.font('800', 12);
      const vw = Math.min(this.w - 28 * u, ctx.measureText(this.note).width + 32 * u);
      const vy = 286 * u;
      glassPanel(ctx, this.w / 2 - vw / 2, vy, vw, 30 * u, 15 * u, 0.94);
      ctx.fillStyle = '#123047';
      fitText(ctx, this.note, this.w / 2, vy + 19.5 * u, vw - 24 * u, 2);
      ctx.restore();
    }

    for (const p of this.pops) {
      const k = (this.t - p.t0) / 1.1;
      ctx.save();
      ctx.globalAlpha = 1 - k;
      const pop = easeOutBack(clamp(k * 4, 0, 1));
      ctx.translate(p.x, p.y - easeOutCubic(k) * 46 * u);
      ctx.scale(pop, pop);
      outlinedText(ctx, p.text, 0, 0, this.font('900', 23), p.good ? '#2c8a54' : '#c9452f', '#ffffff', 6);
      ctx.restore();
    }

    this.button('levels', T('Days', 'Dagen'), 12 * u, 46 * u, 92 * u, 44 * u);
    ctx.textAlign = 'left';
  }

  private button(id: string, label: string, x: number, y: number, w: number, h: number, tone = '#fdfbf6', ink = '#25506e'): void {
    const ctx = this.ctx;
    const face = chunkyButton(ctx, x, y, w, h, { tone, pressed: this.held0 === id });
    ctx.fillStyle = ink;
    ctx.font = this.font('900', h > 40 * this.u() ? 15 : 12);
    ctx.textAlign = 'center';
    fitText(ctx, label, x + w / 2, face.y + h * 0.63, w - 18);
    this.hits.push({ id, x, y, w, h });
  }

  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    const won = this.phase === 'won';
    ctx.fillStyle = 'rgba(8, 26, 44, 0.5)';
    ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(360 * u, this.w - 32 * u), ch = 276 * u;
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2);
    ctx.scale(pop, pop);
    ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 26 * u); ctx.clip();
    const band = ctx.createLinearGradient(0, y, 0, y + 92 * u);
    band.addColorStop(0, won ? '#f3c14a' : '#f0b27a');
    band.addColorStop(1, won ? 'rgba(243,193,74,0)' : 'rgba(240,178,122,0)');
    ctx.fillStyle = band;
    ctx.fillRect(x, y, cw, 92 * u);
    ctx.restore();
    ctx.textAlign = 'center';
    heading(ctx, won ? T('The stall is sold out', 'De kraam is uitverkocht') : T('A quiet day', 'Een stille dag'),
      this.w / 2, y + 50 * u, this.font('900', 20), '#123047');
    if (won) {
      for (let i = 0; i < 3; i++) {
        const shown = clamp(this.cardPop * 1.6 - i * 0.25, 0, 1);
        drawStarGem(ctx, this.w / 2 + (i - 1) * 42 * u, y + 104 * u, 18 * u, i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
      }
    }
    ctx.fillStyle = 'rgba(18,48,71,0.72)';
    ctx.font = this.font('700', 12);
    ctx.fillText(`${T('served', 'geholpen')} ${this.served}  ·  ${T('walked off', 'weggelopen')} ${this.left}  ·  ${this.coins} ${T('coins', 'munten')}`,
      this.w / 2, y + (won ? 148 : 108) * u, cw - 40 * u);
    if (!won) {
      ctx.fillStyle = 'rgba(18,48,71,0.6)';
      fitText(ctx, NL() ? this.level.hintNl : this.level.hint, this.w / 2, y + 140 * u, cw - 40 * u, 2);
    }
    ctx.restore();
    const bw = 138 * u, bh = 50 * u, by = y + ch - 78 * u;
    this.button('retry', T('Again', 'Opnieuw'), this.w / 2 - bw - 7 * u, by, bw, bh);
    if (won && this.levelIndex + 1 < LEVELS.length) this.button('next', T('Next day', 'Volgende dag'), this.w / 2 + 7 * u, by, bw, bh, '#4fae6e', '#ffffff');
    else this.button('levels', T('All days', 'Alle dagen'), this.w / 2 + 7 * u, by, bw, bh, '#4fae6e', '#ffffff');
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u();
    const bg = ctx.createLinearGradient(0, 0, 0, this.h);
    bg.addColorStop(0, '#8fd2f2');
    bg.addColorStop(0.5, '#d8ecc9');
    bg.addColorStop(1, '#eed8ad');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.w, this.h);

    ctx.textAlign = 'center';
    heading(ctx, T('Market Day', 'Marktdag'), this.w / 2, 60 * u, this.font('900', 26), '#123047');
    ctx.fillStyle = 'rgba(18,48,71,0.7)';
    ctx.font = this.font('700', 12.5);
    ctx.fillText(T('Fill the basket. Ring the bell.', 'Vul de mand. Bel.'), this.w / 2, 84 * u);

    const cols = this.w > 640 * u ? 4 : 2;
    const pad = 14 * u;
    const cw = Math.min(210 * u, (this.w - 28 * u - (cols - 1) * pad) / cols);
    const art = cw * 0.5;
    const chh = art + 62 * u;
    const total = cols * cw + (cols - 1) * pad;
    const x0 = (this.w - total) / 2;
    const listTop = 104 * u;
    const rowsNeeded = Math.ceil(LEVELS.length / cols);
    const needed = rowsNeeded * chh + (rowsNeeded - 1) * pad;
    const squeeze = listSqueeze(this.w, this.h, listTop, needed, total, 20 * u);

    ctx.save();
    if (squeeze < 1) {
      ctx.translate(this.w / 2, listTop);
      ctx.scale(squeeze, squeeze);
      ctx.translate(-this.w / 2, -listTop);
    }
    LEVELS.forEach((L, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = x0 + col * (cw + pad), y = listTop + row * (chh + pad);
      const open = this.unlocked(i);
      const p = levelProgress(saveKey(L));
      const appear = easeOutBack(clamp(this.cardPop * 1.5 - i * 0.05, 0, 1)) * this.nudge(i);
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      ctx.scale(appear, appear);
      ctx.translate(-(x + cw / 2), -(y + chh / 2));
      ctx.save();
      ctx.shadowColor = 'rgba(12,40,60,0.3)';
      ctx.shadowBlur = 18 * u;
      ctx.shadowOffsetY = 6 * u;
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath(); ctx.roundRect(x, y, cw, chh, 18 * u); ctx.fill();
      ctx.restore();

      // the day's stall: the awning, the fruit on offer, and who is coming
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x + 6 * u, y + 6 * u, cw - 12 * u, art, 13 * u);
      ctx.clip();
      const sky = ctx.createLinearGradient(0, y, 0, y + art);
      sky.addColorStop(0, '#bfe4f6');
      sky.addColorStop(1, '#f0e3c4');
      ctx.fillStyle = sky;
      ctx.fillRect(x, y, cw, art + 12 * u);
      const stripe = 18 * u;
      for (let k = 0; k * stripe < cw; k++) {
        ctx.fillStyle = k % 2 === 0 ? '#e0574a' : '#fff6ea';
        ctx.fillRect(x + k * stripe, y + 6 * u, stripe, 15 * u);
      }
      const shelf = y + art * 0.82;
      ctx.fillStyle = '#b98b5a';
      ctx.fillRect(x, shelf, cw, art);
      ctx.fillStyle = '#d9a86c';
      ctx.fillRect(x, shelf - 4 * u, cw, 6 * u);
      L.fruits.slice(0, 4).forEach((f, k) => {
        const fx = x + 20 * u + k * ((cw - 40 * u) / Math.max(1, Math.min(4, L.fruits.length) - 1 || 1));
        paintFruit(ctx, f, fx, shelf - 10 * u, 11 * u);
      });
      paintCustomer(ctx, (['hedgehog', 'rabbit', 'fox', 'owl', 'badger'] as const)[i % 5],
        x + cw * 0.5, y + art * 0.45, art * 0.2, this.t, 'waiting');
      if (!open) {
        ctx.fillStyle = 'rgba(232, 238, 240, 0.84)';
        ctx.fillRect(x, y, cw, art + 12 * u);
      }
      ctx.restore();

      ctx.fillStyle = 'rgba(12,32,52,0.55)';
      ctx.beginPath(); ctx.arc(x + 24 * u, y + 24 * u, 13 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = this.font('900', 12);
      ctx.textAlign = 'center';
      ctx.fillText(`${i + 1}`, x + 24 * u, y + 28.5 * u);

      ctx.textAlign = 'left';
      ctx.fillStyle = open ? '#123047' : 'rgba(18,48,71,0.68)';
      ctx.font = this.font('900', 14);
      fitText(ctx, nameOf(L), x + 14 * u, y + art + 28 * u, cw - 28 * u);
      for (let sI = 0; sI < 3; sI++) drawStarGem(ctx, x + 22 * u + sI * 20 * u, y + art + 46 * u, 8 * u, sI < p.stars);

      if (!open) {
        ctx.save();
        ctx.translate(x + cw / 2, y + art / 2);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.strokeStyle = 'rgba(18,48,71,0.55)';
        ctx.lineWidth = 3 * u;
        ctx.beginPath(); ctx.arc(0, -6 * u, 7 * u, Math.PI, 0); ctx.stroke();
        ctx.beginPath(); ctx.roundRect(-11 * u, -6 * u, 22 * u, 17 * u, 4 * u); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      this.hits.push({
        id: `level:${i}`,
        x: this.w / 2 + (x - this.w / 2) * squeeze,
        y: listTop + (y - listTop) * squeeze,
        w: cw * squeeze, h: chh * squeeze,
      });
    });
    ctx.restore();
    ctx.textAlign = 'left';
  }
}
