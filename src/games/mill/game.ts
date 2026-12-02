/**
 * Watermolen - the water game in Suri.
 *
 * A spring at the top of a valley. Fields that need watering, wheels that need turning, houses
 * that must stay dry, and the sea at the bottom eating anything you let past. You never touch the
 * water. You dig, and you bank, and the water goes where downhill now is.
 *
 * It practises spatial reasoning and planning ahead: reading which way the land falls, working out
 * where a fork has to be to reach two places, and the hard lesson that water you have let run down
 * can never be brought back up.
 *
 * The valley fills the screen edge to edge and the interface floats over it, because a game that
 * sits in a box in the middle of a phone looks like a form to fill in. Everything is drawn with
 * canvas paths and every sound is synthesised. No advertising, no tracking.
 */

import { clamp, TAU, type Vec } from '../../util/math';
import { safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import {
  bleedEdges, breathe, chunkyButton, contactShadow, drawStar, easeOutBack, easeOutCubic,
  glassPanel, handCursor, heading, hexA, outlinedText, Particles, progressRing, Shake, vignette,
} from '../../render/look';
import { mill, Stream } from './millsfx';
import {
  blurbFor, build, buildById, canAffordSomething, fewerRocks, floodLimit, grain, hasBuilt,
  paintSheaf, paintVillage, payFor, withVillage,
} from './village';
import { levelThumb, paintHorizon, ValleyArt, type Grid } from './paint';
import {
  bankAt, buildValley, digAt, fieldDone, gridForAspect, houseFlooded, LEVELS, starsFor, stepWater,
  totalWater, wheelDone, type Level, type Valley,
} from './world';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'play' | 'won' | 'failed' | 'village';
type Tool = 'dig' | 'bank';

/** How long the valley stays dry at the start, so there is time to look and to dig. */
const PREP_SECONDS = 15;
/** seconds of doing nothing before the hand shows the stroke: sooner on the first two valleys */
const HAND_AFTER_EARLY = 1.1;
const HAND_AFTER_LATE = 2.6;
/** how long one pass of the hand takes, in seconds */
const HAND_PASS = 3;

const nameOf = (l: Level): string => (NL() ? l.nameNl : l.name);
const saveKey = (l: Level): string => `mill:${l.id}`;

interface Hit { id: string; x: number; y: number; w: number; h: number }

export class Millstream {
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
  private size = { cols: 44, rows: 62 };
  private valley: Valley = buildValley(LEVELS[0]);
  private art: ValleyArt | null = null;
  private scratch = new Float32Array(this.valley.water.length);
  private tool: Tool = 'dig';
  private spade = 0;
  private springLeft = 0;
  /**
   * Seconds before the water comes.
   *
   * The valley used to start wet: the spring opened on the first frame and a child who was still
   * working out what the picture meant had already lost. Now there is a quiet minute first - dig
   * as much as you like, and press the button when you are ready rather than waiting it out.
   */
  private prep = 0;
  private wasted = 0;
  private moving = 0;
  private wheelAngle: number[] = [];
  private wheelSpeed: number[] = [];
  private wheelLastCreak: number[] = [];
  private done = { fields: [] as boolean[], wheels: [] as boolean[] };
  private failWhy = '';
  /** the sheaves this run of the valley just earned, shown on the win card */
  private earnedGrain = 0;
  /** the plot the finger last touched in the village, and the one that just went up */
  private pickedPlot: string | null = null;
  private justBuilt: { id: string; age: number } | null = null;
  private villageNote = '';
  private villageOk = true;
  private earned = 0;
  private digging = false;
  private lastCell = { x: -99, y: -99 };
  private note = '';
  private noteT = 0;
  private settleT = 0;
  private dryFor = 0;
  private hits: Hit[] = [];
  private held: string | null = null;
  private stream = new Stream();
  private ps = new Particles();
  private shake = new Shake();
  /** how long the player has gone without digging, which brings the pointing hand back */
  private idle = 0;
  /** when the water button was pressed with no channel dug: it shakes its head, and the hand comes */
  private notYetT = -9;
  /** the ridge tool has been used in this valley, so the hand stops showing it */
  private banked = false;
  /** the locked valley that was tapped, and when: it shakes, and the valley to play first is ringed */
  private lockTap: { i: number; t: number } | null = null;
  private cardPop = 0;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    this.reshape();
    window.addEventListener('resize', () => { this.resize(); if (this.phase === 'levels') this.reshape(); });
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', () => this.release());
    canvas.addEventListener('pointercancel', () => this.release());
    (window as unknown as { __mill?: Millstream }).__mill = this;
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

  destroy(): void { cancelAnimationFrame(this.raf); this.stream.stop(); }

  /**
   * One step back, for the button every game shares.
   *
   * What "back" means is the game's business; that there is a back at all, in the same corner and
   * the same shape everywhere, is not.
   */
  canBack(): boolean { return this.phase !== 'levels'; }
  back(): void { this.phase = 'levels'; }

  debugState(): Record<string, unknown> {
    return {
      phase: this.phase, level: this.level.id, prep: Math.round(this.prep), spade: Math.round(this.spade), springLeft: Math.round(this.springLeft),
      filled: this.valley.filled.map(x => Math.round(x)), turned: this.valley.turned.map(x => Math.round(x * 10) / 10),
      wet: this.valley.wet.map(x => Math.round(x * 100) / 100), wasted: Math.round(this.wasted),
      water: Math.round(totalWater(this.valley) * 10) / 10, tool: this.tool,
      buttons: this.hits.map(h => ({ id: h.id, x: Math.round(h.x + h.w / 2), y: Math.round(h.y + h.h / 2) })),
      grid: this.grid(),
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

  /** How much sky sits above the valley, which is also where the interface lives. */
  private topInset(): number { return 92 * this.u(); }

  /** Give the valley the shape of the window, so it can fill it without a letterbox. */
  private reshape(): void {
    const next = gridForAspect(this.w / Math.max(80, this.h - this.topInset()));
    if (next.cols === this.size.cols && next.rows === this.size.rows && this.art) return;
    this.size = next;
    this.valley = buildValley(this.level, this.size);
    this.scratch = new Float32Array(this.valley.water.length);
    this.art = new ValleyArt(this.valley, this.level.seed);
  }

  /** The valley fills everything below the band of sky; nothing is framed by empty background. */
  private grid(): Grid {
    const inset = this.topInset();
    const cell = Math.max(this.w / this.valley.cols, (this.h - inset) / this.valley.rows);
    const w = cell * this.valley.cols, h = cell * this.valley.rows;
    return { x: (this.w - w) / 2, y: inset, cell, w, h };
  }

  // ---------- levels ----------

  /** The valley to play next: the first one not finished, which is the one a lock is waiting on. */
  private firstUnfinished(): number {
    const i = LEVELS.findIndex(l => !levelProgress(saveKey(l)).completed);
    return i < 0 ? LEVELS.length - 1 : i;
  }

  private unlocked(i: number): boolean {
    return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed;
  }

  private start(i: number): void {
    this.levelIndex = clamp(i, 0, LEVELS.length - 1);
    // the same puzzle, with whatever the village has built into it
    this.level = withVillage(LEVELS[this.levelIndex]);
    this.size = gridForAspect(this.w / Math.max(80, this.h - this.topInset()));
    this.valley = buildValley(this.level, this.size, { fewerRocks: fewerRocks() });
    this.art = new ValleyArt(this.valley, this.level.seed);
    this.scratch = new Float32Array(this.valley.water.length);
    this.spade = this.level.spade;
    this.springLeft = this.level.springFor;
    this.wasted = 0;
    this.moving = 0;
    this.tool = 'dig';
    this.wheelAngle = this.level.wheels.map(() => 0);
    this.wheelSpeed = this.level.wheels.map(() => 0);
    this.wheelLastCreak = this.level.wheels.map(() => 0);
    this.done = { fields: this.level.fields.map(() => false), wheels: this.level.wheels.map(() => false) };
    this.settleT = 0;
    this.dryFor = 0;
    this.earned = 0;
    this.idle = 0;
    this.banked = false;
    this.ps.clear();
    this.prep = PREP_SECONDS;
    this.phase = 'play'; this.phaseT = 0;
    this.say(NL() ? this.level.hintNl : this.level.hint, 6);
  }

  /**
   * The finger comes off. During the quiet minute the countdown starts over from here: it stood
   * still while the finger was down, because a child half way along a channel when the water
   * came had the water running over half a channel.
   */
  private release(): void {
    if (this.digging && this.prep > 0) this.prep = PREP_SECONDS;
    this.digging = false;
    this.held = null;
  }

  /** Has any earth been moved in this valley yet? */
  private dugAny(): boolean { return this.spade < this.level.spade; }

  /**
   * The big blue button, pressed.
   *
   * It is the brightest thing on the screen and a child presses it first. With nothing dug, that
   * used to send the water straight over the edge and, half a minute later, show a card saying
   * why in a sentence. Now the button shakes its head and the hand shows the stroke at once: the
   * water waits until there is somewhere for it to go.
   */
  private pressGo(): void {
    if (this.dugAny()) { this.openSpring(); mill.tap(); return; }
    this.notYetT = this.t;
    this.idle = Math.max(this.idle, HAND_AFTER_LATE);
    mill.blocked();
  }

  /** Open the spring: either the quiet minute ran out, or the button was pressed. */
  private openSpring(): void {
    if (this.prep <= 0) return;
    this.prep = 0;
    this.idle = 0;
    mill.spring();
    this.say(T('Here it comes.', 'Daar komt het.'), 2.2);
  }

  /** What this valley is asking for, in the words a child would use. */
  private goalLine(): string {
    const nl = NL();
    const f = this.level.fields.length, w = this.level.wheels.length;
    const bits: string[] = [];
    if (f) bits.push(nl ? `${f} ${f === 1 ? 'akker' : 'akkers'}` : `${f} ${f === 1 ? 'field' : 'fields'}`);
    if (w) bits.push(nl ? `${w} ${w === 1 ? 'molenrad' : 'molenraderen'}` : `${w} ${w === 1 ? 'mill wheel' : 'mill wheels'}`);
    const list = bits.join(nl ? ' en ' : ' and ');
    const dry = this.level.houses.length
      ? (nl ? ' Hou de huizen droog.' : ' Keep the houses dry.') : '';
    return (nl ? `Breng het water naar ${list}.` : `Get the water to ${list}.`) + dry;
  }

  /** The last thing the game said, so the guide in the corner can say it again. */
  spoken(): string { return this.note; }

  private say(text: string, secs = 4): void {
    this.note = text;
    this.noteT = secs;
    // the valley is played without a voice (rule 6): the note is for whoever reads, and for
    // Suri's bubble. What a child has to do is shown by the hand in `drawHandHint`.
    speakLine(text);
  }

  private update(dt: number): void {
    this.phaseT += dt;
    this.noteT = Math.max(0, this.noteT - dt);
    this.ps.update(dt);
    this.shake.update(dt);
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    if (this.justBuilt) {
      this.justBuilt.age += dt;
      if (this.justBuilt.age > 1.2) this.justBuilt = null;
    }
    if (this.phase !== 'play') { this.stream.update(0); return; }
    this.idle += dt;

    // the quiet minute: dig all you like, nothing is flowing yet, and the clock waits for the finger
    if (this.prep > 0) {
      // and it does not start counting until there is a first spadeful: a child who is still
      // looking is not a child who has had their turn
      if (!this.digging && this.dugAny()) this.prep = Math.max(0, this.prep - dt);
      if (this.prep === 0) this.openSpring();
      this.stream.update(0);
      return;
    }

    const v = this.valley, L = this.level;

    // the spring
    if (this.springLeft > 0) {
      this.springLeft = Math.max(0, this.springLeft - dt);
      for (const [sx, sy] of L.springs) {
        const cx = Math.round(sx * (v.cols - 1)), cy = Math.round(sy * (v.rows - 1));
        v.water[cy * v.cols + cx] += L.springRate * dt;
      }
      if (this.springLeft === 0) { mill.dry(); this.say(T('The spring has run dry.', 'De bron is opgedroogd.')); }
    }

    // the water, in three sub steps for smoothness
    let movedTotal = 0;
    const before = totalWater(v);
    for (let k = 0; k < 3; k++) {
      const r = stepWater(v, dt / 3, this.scratch);
      this.wasted += r.wasted;
      r.wheelFlow.forEach((f, i) => {
        // a wheel turns when enough passes through, and only then does the clock run
        const spin = clamp(f * 60, 0, 1);
        this.wheelSpeed[i] += (spin - this.wheelSpeed[i]) * 0.15;
        if (spin > 0.28) v.turned[i] += dt / 3;
        movedTotal += f;
      });
    }
    const after = totalWater(v);
    this.moving = clamp(Math.abs(before - after) * 6 + movedTotal * 40 + (this.springLeft > 0 ? 0.12 : 0), 0, 1);
    this.stream.update(this.moving);

    this.wheelAngle = this.wheelAngle.map((a, i) => {
      const next = a + this.wheelSpeed[i] * dt * 4;
      if (Math.floor(next / TAU) > Math.floor(a / TAU) && this.wheelSpeed[i] > 0.3) {
        if (this.t - this.wheelLastCreak[i] > 0.6) { mill.creak(); this.wheelLastCreak[i] = this.t; }
      }
      return next;
    });

    // goals
    L.fields.forEach((f, i) => {
      if (!this.done.fields[i] && fieldDone(v, L, i)) {
        this.done.fields[i] = true;
        mill.fieldFull();
        this.burst(f.x, f.y, '#ffe07a');
        this.say(T('That field has had enough.', 'Die akker heeft genoeg gehad.'), 2.5);
      }
    });
    L.wheels.forEach((wh, i) => {
      if (!this.done.wheels[i] && wheelDone(v, L, i)) {
        this.done.wheels[i] = true;
        mill.wheelDone();
        this.burst(wh.x, wh.y, '#c9f0ff');
        this.say(T('The wheel has done its work.', 'Het rad heeft zijn werk gedaan.'), 2.5);
      }
    });
    for (let i = 0; i < L.houses.length; i++) {
      if (houseFlooded(v, i, floodLimit())) { this.fail(T('A house flooded.', 'Een huis is ondergelopen.')); mill.flood(); this.shake.add(0.8); return; }
    }
    const allDone = this.done.fields.every(Boolean) && this.done.wheels.every(Boolean);
    if (allDone) { this.win(); return; }

    // after the spring stops, give the water a moment to settle, then call it. A trickle can go on
    // for a long time, so there is also a hard limit: fourteen seconds after the spring, it is over.
    if (this.springLeft === 0) {
      this.dryFor += dt;
      this.settleT = this.moving < 0.04 ? this.settleT + dt : 0;
      if (this.settleT > 2.2 || (after < 0.3 && this.settleT > 0.6) || this.dryFor > 14) {
        this.fail(this.ranOutWhy());
      }
    }
  }

  /** A shower of light where something has just come good. */
  private burst(fx: number, fy: number, colour: string): void {
    const g = this.grid(), v = this.valley;
    const x = g.x + (Math.round(fx * (v.cols - 1)) + 0.5) * g.cell;
    const y = g.y + (Math.round(fy * (v.rows - 1)) + 0.5) * g.cell;
    this.ps.spawn('spark', x, y, 16, { colour, speed: 180, size: g.cell * 1.1, max: 0.9, spread: TAU });
    this.ps.spawn('ring', x, y, 1, { colour, size: g.cell * 3, max: 0.7 });
  }

  private win(): void {
    this.earned = starsFor(this.level, this.spade, this.wasted, true);
    recordLevelResult(saveKey(this.level), 1, this.earned, true);
    this.earnedGrain = payFor(this.level, this.earned);
    save.coins = Math.max(0, Math.round(save.coins + 25 + this.earned * 15)); persist();
    this.phase = 'won'; this.phaseT = 0; this.cardPop = 0;
    mill.complete();
  }

  private fail(why: string): void {
    this.failWhy = why;
    this.phase = 'failed'; this.phaseT = 0; this.cardPop = 0;
    // the reason is the one line on the card that matters, so it is in Suri's bubble too
    this.say(why);
  }

  /**
   * Why the water ran out before the work was done, as what actually happened: the water never
   * got anywhere, or most of it went into the sea. Only when neither is true is it just "ran out".
   */
  private ranOutWhy(): string {
    const L = this.level, v = this.valley;
    const nothing = L.fields.every((_, i) => v.filled[i] < 1) && L.wheels.every((_, i) => v.turned[i] < 0.5);
    if (nothing) {
      const many = L.fields.length + L.wheels.length > 1;
      return many
        ? T('The water did not reach anything. The channel has to go all the way.', 'Het water kwam nergens aan. De geul moet helemaal tot het eind.')
        : (L.fields.length
          ? T('The water did not reach the field. The channel has to go all the way.', 'Het water kwam niet bij de akker. De geul moet helemaal tot het eind.')
          : T('The water did not reach the wheel. The channel has to go all the way.', 'Het water kwam niet bij het rad. De geul moet helemaal tot het eind.'));
    }
    const all = L.springFor * L.springRate * L.springs.length;
    if (this.wasted > all * 0.5) return T('Most of the water ran into the sea.', 'Het meeste water liep de zee in.');
    return T('The water ran out before everything was done.', 'Het water was op voordat alles klaar was.');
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
    const p = this.at(e);
    const hit = this.hitAt(p);
    if (hit) { this.held = hit; this.onHit(hit); return; }
    if (this.phase !== 'play') return;
    this.digging = true;
    this.idle = 0;
    this.lastCell = { x: -99, y: -99 };
    this.stroke(p);
  }

  private onMove(e: PointerEvent): void {
    if (!this.digging || this.phase !== 'play') return;
    this.stroke(this.at(e));
  }

  private onHit(id: string): void {
    if (id.startsWith('level:')) {
      const i = Number(id.slice(6));
      if (this.unlocked(i)) { this.start(i); mill.tap(); return; }
      // a lock that only buzzed was a card that looked broken: it shakes, the valley that opens it
      // is ringed, and the line is there for whoever reads Suri's bubble
      mill.blocked();
      this.lockTap = { i, t: this.t };
      this.say(T(`Finish valley ${i} first, then this one opens.`, `Eerst vallei ${i} afmaken, dan gaat deze open.`));
      return;
    }
    if (id === 'levels') { this.phase = 'levels'; this.phaseT = 0; this.cardPop = 0; this.reshape(); mill.tap(); return; }
    if (id === 'gonow') { this.pressGo(); return; }
    if (id === 'retry') { this.start(this.levelIndex); return; }
    if (id === 'next') { this.start(Math.min(LEVELS.length - 1, this.levelIndex + 1)); return; }
    if (id === 'tool:dig' || id === 'tool:bank') { this.tool = id.slice(5) as Tool; this.idle = 0; mill.tap(); return; }
    if (id === 'village') {
      this.phase = 'village'; this.phaseT = 0; this.pickedPlot = null; this.villageNote = ''; mill.tap();
      this.say(blurbFor(null, NL()));
      return;
    }
    if (id.startsWith('plot:')) { this.tapPlot(id.slice(5)); return; }
  }

  /**
   * A plot in the village. The first touch says what would go there, which is how a child finds
   * out what a building is for; touching the same one again with enough sheaves puts it up.
   */
  private tapPlot(id: string): void {
    const b = buildById(id);
    const nl = NL();
    // the plot's line is written under the green and said as well: a child who cannot read yet
    // still finds out what a bridge is for by touching it
    if (hasBuilt(id)) {
      this.pickedPlot = id;
      this.villageOk = true;
      this.villageNote = blurbFor(id, nl);
      mill.tap();
      this.say(this.villageNote);
      return;
    }
    if (this.pickedPlot !== id) {
      this.pickedPlot = id;
      this.villageOk = grain() >= b.cost;
      this.villageNote = blurbFor(id, nl);
      mill.tap();
      this.say(this.villageNote);
      return;
    }
    if (build(id)) {
      this.justBuilt = { id, age: 0 };
      this.villageOk = true;
      this.villageNote = nl ? `${b.nameNl} staat er. ${b.whatNl}` : `${b.name} is up. ${b.what}`;
      mill.complete();
      this.say(this.villageNote);
      return;
    }
    this.villageOk = false;
    const short = b.cost - grain();
    this.villageNote = nl
      ? `Nog ${short} ${short === 1 ? 'schoof' : 'schoven'} nodig. Bevloei een vallei, dan komen ze binnen.`
      : `${short} more ${short === 1 ? 'sheaf' : 'sheaves'} needed. Water a valley and they come in.`;
    mill.blocked();
    this.say(this.villageNote);
  }

  private stroke(p: Vec): void {
    const g = this.grid();
    const cx = (p.x - g.x) / g.cell, cy = (p.y - g.y) / g.cell;
    if (cx < -1 || cy < -1 || cx > this.valley.cols + 1 || cy > this.valley.rows + 1) return;
    if (Math.abs(cx - this.lastCell.x) < 0.6 && Math.abs(cy - this.lastCell.y) < 0.6) return;
    this.lastCell = { x: cx, y: cy };
    this.idle = 0;
    if (this.spade <= 0) { mill.blocked(); if (this.noteT <= 0) this.say(T('Your spade is worn out.', 'Je schop is op.')); return; }
    const used = this.tool === 'dig' ? digAt(this.valley, cx, cy, 1.55) : bankAt(this.valley, cx, cy, 1.4);
    if (used > 0) this.art?.touch();   // the land changed, so the ground has to be drawn again
    if (used <= 0) return;
    if (this.tool === 'bank') this.banked = true;
    this.spade = Math.max(0, this.spade - used);
    // earth flying off the spade, thrown the way the stroke is going
    const colour = this.tool === 'dig' ? 'rgba(126,92,58,0.95)' : 'rgba(168,146,108,0.95)';
    this.ps.spawn(this.tool === 'dig' ? 'crumb' : 'dust', p.x, p.y, 2, { colour, speed: 70, size: g.cell * 0.85, max: 0.5 });
    mill.dig();
  }

  // ---------- drawing ----------

  private font(weight: string, size: number): string {
    return `${weight} ${Math.round(size * this.u())}px Nunito, system-ui, sans-serif`;
  }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    ctx.fillStyle = '#8fc8e8';
    ctx.fillRect(0, 0, this.w, this.h);
    this.hits = [];

    if (this.phase === 'levels') { this.drawLevels(); return; }
    if (this.phase === 'village') { this.drawVillage(); return; }

    ctx.save();
    this.shake.apply(ctx, 10 * this.u());
    paintHorizon(ctx, this.w, this.topInset(), this.t, this.level.seed);
    this.drawValley();
    this.ps.draw(ctx);
    ctx.restore();
    vignette(ctx, this.w, this.h, 0.26);
    this.drawChrome();
    // the hand goes over the buttons, because one of the things it shows is a button being pressed
    if (this.phase === 'play') this.drawHandHint(this.grid());
    if (this.phase === 'won' || this.phase === 'failed') this.drawEnd();
  }

  /** The land, the water on it, and everything standing in the valley. */
  private drawValley(): void {
    const ctx = this.ctx, v = this.valley, g = this.grid();
    const art = this.art;
    if (!art) return;
    art.paintGround(ctx, g, v);
    art.paintGrowth(ctx, g, v, this.t, true);
    art.paintWater(ctx, g, v, this.t);
    art.paintRocks(ctx, g);
    this.level.fields.forEach((f, k) => {
      art.paintField(ctx, g, v, f, clamp(v.filled[k] / f.need, 0, 1), this.done.fields[k], this.t);
    });
    this.level.houses.forEach(([hx, hy], k) => {
      art.paintHouse(ctx, g, v, hx, hy, clamp(v.wet[k], 0, 1), this.t, k);
    });
    this.level.wheels.forEach((wh, k) => {
      art.paintWheel(ctx, g, v, wh, this.wheelAngle[k], this.wheelSpeed[k], clamp(v.turned[k] / wh.need, 0, 1), this.t, this.ps);
    });
    for (const [sx, sy] of this.level.springs) {
      art.paintSpring(ctx, g, v, sx, sy, this.prep <= 0 && this.springLeft > 0, this.t, this.ps);
    }
    art.paintSea(ctx, g, v, this.t);
    if (this.phase === 'play') this.drawWants(g);
  }

  /**
   * A drop over everything that is still waiting.
   *
   * Without this the valley is a pretty picture with no question in it: a child can see a field
   * and a wheel but nothing says those are the things to get the water to. The drop bobs over
   * each one until it is satisfied, and then it is simply gone.
   */
  private drawWants(g: Grid): void {
    const ctx = this.ctx, v = this.valley, u = this.u();
    const marks: Array<{ x: number; y: number }> = [];
    this.level.fields.forEach((f, i) => { if (!this.done.fields[i]) marks.push(f); });
    this.level.wheels.forEach((wh, i) => { if (!this.done.wheels[i]) marks.push(wh); });
    if (!marks.length) return;
    const r = 15 * u;
    for (const m of marks) {
      const x = g.x + (m.x * (v.cols - 1) + 0.5) * g.cell;
      const y = g.y + (m.y * (v.rows - 1) + 0.5) * g.cell;
      const beat = breathe(this.t, 2.4, x * 0.01);
      const cy = y - Math.max(g.cell * 0.9, 34 * u) - r + Math.sin(this.t * 2.4 + x * 0.01) * 3 * u;
      ctx.save();
      // a ring that opens outward, the way a drop lands in water
      ctx.strokeStyle = `rgba(122, 200, 240, ${0.5 * (1 - beat)})`;
      ctx.lineWidth = 2.4 * u;
      ctx.beginPath(); ctx.arc(x, cy, r * (1 + beat * 0.55), 0, TAU); ctx.stroke();
      contactShadow(ctx, x, cy + r * 1.25, r * 0.85, r * 0.3, 0.3);
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath(); ctx.arc(x, cy, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(30, 80, 120, 0.25)';
      ctx.lineWidth = 1.4 * u;
      ctx.stroke();
      // the drop itself: a point at the top, round at the bottom
      const dr = r * 0.56;
      const drop = ctx.createLinearGradient(x, cy - dr * 1.3, x, cy + dr);
      drop.addColorStop(0, '#8fd8f7');
      drop.addColorStop(1, '#2a86c4');
      ctx.fillStyle = drop;
      ctx.beginPath();
      ctx.moveTo(x, cy - dr * 1.35);
      ctx.quadraticCurveTo(x + dr * 1.05, cy + dr * 0.1, x, cy + dr);
      ctx.quadraticCurveTo(x - dr * 1.05, cy + dr * 0.1, x, cy - dr * 1.35);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath(); ctx.ellipse(x - dr * 0.32, cy + dr * 0.08, dr * 0.18, dr * 0.3, -0.35, 0, TAU); ctx.fill();
      // a point down at the thing that wants it
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.moveTo(x - 5.5 * u, cy + r * 0.82);
      ctx.lineTo(x + 5.5 * u, cy + r * 0.82);
      ctx.lineTo(x, cy + r * 1.5);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }

  /**
   * When nothing has happened for a while, a hand comes in and shows the stroke: from the spring
   * towards a thing that still needs water. It is the only instruction a four year old needs, and
   * it costs no words at all. On the first two valleys it comes almost at once, because there the
   * child does not yet know there is a stroke to make.
   *
   * Each pass shows a different stroke. It used to point at the first field every time, and a
   * child who copied it in the valley with two fields watered one and lost. Where there are
   * houses, one pass is the other tool: a tap on the ridge button and a ridge drawn above the
   * houses, until the child has built one themselves.
   */
  private handStrokes(g: Grid): Array<{ ax: number; ay: number; bx: number; by: number; bank: boolean }> {
    const L = this.level, v = this.valley;
    if (!L.springs.length) return [];
    const px = (x: number): number => g.x + (x * (v.cols - 1) + 0.5) * g.cell;
    const py = (y: number): number => g.y + (y * (v.rows - 1) + 0.5) * g.cell;
    const todo = [
      ...L.fields.filter((_, i) => !this.done.fields[i]),
      ...L.wheels.filter((_, i) => !this.done.wheels[i]),
    ];
    const out = todo.map(tg => {
      // from the spring nearest to it, so two springs each get a stroke of their own
      const [sx, sy] = [...L.springs].sort((p, q) => Math.abs(p[0] - tg.x) - Math.abs(q[0] - tg.x))[0];
      return { ax: px(sx), ay: py(sy), bx: px(tg.x), by: py(tg.y), bank: false };
    });
    if (L.houses.length && !this.banked) {
      const xs = L.houses.map(h => h[0]), top = Math.min(...L.houses.map(h => h[1])) - 0.07;
      out.push({ ax: px(Math.min(...xs) - 0.09), ay: py(top), bx: px(Math.max(...xs) + 0.09), by: py(top), bank: true });
    }
    return out;
  }

  private drawHandHint(g: Grid): void {
    const wait = this.levelIndex < 2 ? HAND_AFTER_EARLY : HAND_AFTER_LATE;
    if (this.idle < wait || this.spade <= 0) return;
    const strokes = this.handStrokes(g);
    if (!strokes.length) return;
    const since = this.idle - wait;
    const st = strokes[Math.floor(since / HAND_PASS) % strokes.length];
    const cycle = (since % HAND_PASS) / HAND_PASS;
    const ctx = this.ctx, u = this.u();
    const size = Math.max(20 * u, g.cell * 2.2);
    const fade = clamp(Math.sin(cycle * Math.PI) * 2.2, 0, 1) * clamp(since / 0.6, 0, 1);
    ctx.save();
    ctx.globalAlpha = fade * 0.92;
    // the other tool first: the hand presses its button, so it is plain which one draws a ridge
    const btn = st.bank && this.tool !== 'bank' ? this.hits.find(h => h.id === 'tool:bank') : undefined;
    const lead = btn ? 0.34 : 0;
    if (btn && cycle < lead) {
      const beat = 0.5 + 0.5 * Math.sin(this.t * 8);
      ctx.strokeStyle = `rgba(255, 216, 107, ${0.6 + 0.4 * beat})`;
      ctx.lineWidth = (3 + 2 * beat) * u;
      ctx.beginPath(); ctx.roundRect(btn.x - 3 * u, btn.y - 3 * u, btn.w + 6 * u, btn.h + 6 * u, 16 * u); ctx.stroke();
      handCursor(ctx, btn.x + btn.w * 0.62, btn.y + btn.h * 0.55, size, cycle > lead * 0.45 ? 1 : 0);
      ctx.restore();
      return;
    }
    const k = easeOutCubic(clamp(((cycle - lead) / (1 - lead)) * 1.5, 0, 1));
    const hx = st.ax + (st.bx - st.ax) * k, hy = st.ay + (st.by - st.ay) * k;
    ctx.strokeStyle = st.bank ? 'rgba(232, 205, 150, 0.95)' : 'rgba(255,255,255,0.85)';
    ctx.lineWidth = (st.bank ? 5 : 3.4) * u;
    ctx.lineCap = 'round';
    ctx.setLineDash([2 * u, 7 * u]);
    ctx.beginPath();
    ctx.moveTo(st.ax, st.ay);
    ctx.lineTo(hx, hy);
    ctx.stroke();
    ctx.setLineDash([]);
    handCursor(ctx, hx, hy, size, 1);
    ctx.restore();
  }

  // ---------- the interface over the valley ----------

  private drawChrome(): void {
    const ctx = this.ctx, u = this.u();
    const inset = this.topInset();

    // two dials in the sky, out of the valley's way: spade left, and how long the spring runs
    const r = 19 * u;
    this.dial(this.w / 2 - 52 * u, inset - 28 * u, r, this.spade / this.level.spade, '#e0a552', 'spade');
    this.dial(this.w / 2 + 52 * u, inset - 28 * u, r, this.springLeft / this.level.springFor, '#5ab6ea', 'drop');

    // what still has to happen, as the things themselves
    const goals = [
      ...this.level.fields.map((_, i) => ({ done: this.done.fields[i], kind: 'field' as const })),
      ...this.level.wheels.map((_, i) => ({ done: this.done.wheels[i], kind: 'wheel' as const })),
      ...this.level.houses.map((_, i) => ({ done: this.valley.wet[i] < 0.5, kind: 'house' as const })),
    ];
    const gap = 25 * u, x0 = this.w / 2 - ((goals.length - 1) * gap) / 2;
    goals.forEach((gl, i) => this.goalPip(x0 + i * gap, inset - 2 * u, 9 * u, gl.kind, gl.done));

    // the valley's name, only for the first moments of a level
    if (this.phase === 'play' && this.phaseT < 2.6) {
      const a = clamp(Math.min(this.phaseT * 2.4, (2.6 - this.phaseT) * 1.6), 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      const slide = (1 - easeOutCubic(clamp(this.phaseT * 1.6, 0, 1))) * 16 * u;
      heading(ctx, nameOf(this.level), this.w / 2, this.h * 0.34 + slide, this.font('900', 30), '#ffffff');
      ctx.restore();
    }

    // during the quiet minute the prep panel already says what to do, so one card is enough
    if (this.noteT > 0 && this.phase === 'play' && this.prep <= 0) {
      const a = clamp(this.noteT, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = this.font('800', 12);
      const tw = Math.min(this.w - 40 * u, ctx.measureText(this.note).width + 34 * u);
      const ny = inset + 12 * u;
      glassPanel(ctx, this.w / 2 - tw / 2, ny, tw, 30 * u, 15 * u, 0.93);
      ctx.fillStyle = '#123047';
      ctx.textAlign = 'center';
      ctx.fillText(this.note, this.w / 2, ny + 20 * u, tw - 24 * u);
      ctx.restore();
    }

    if (this.phase === 'play') {
      // the tools sit on a shelf at the bottom, over a scrim so they never fight the grass
      const bot = ctx.createLinearGradient(0, this.h - 120 * u, 0, this.h);
      bot.addColorStop(0, 'rgba(8, 28, 48, 0)');
      bot.addColorStop(1, 'rgba(8, 28, 48, 0.42)');
      ctx.fillStyle = bot;
      ctx.fillRect(0, this.h - 120 * u, this.w, 120 * u);
      const bw = 118 * u, bh = 52 * u, yb = this.h - bh - 28 * u;
      this.toolButton('tool:dig', T('Dig', 'Graven'), this.w / 2 - bw - 7 * u, yb, bw, bh, this.tool === 'dig');
      this.toolButton('tool:bank', T('Bank', 'Ophogen'), this.w / 2 + 7 * u, yb, bw, bh, this.tool === 'bank');
      if (this.prep > 0) this.drawPrep(yb - 16 * u);
    }
    ctx.textAlign = 'left';
  }

  /** A round gauge with a picture in it: no percentage, no word, still perfectly clear. */
  private dial(x: number, y: number, r: number, t: number, colour: string, icon: 'spade' | 'drop'): void {
    const ctx = this.ctx, u = this.u();
    ctx.save();
    ctx.shadowColor = 'rgba(8,28,48,0.35)';
    ctx.shadowBlur = 10 * u;
    ctx.shadowOffsetY = 2 * u;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.restore();
    const low = t < 0.22;
    progressRing(ctx, x, y, r - 3 * u, clamp(t, 0, 1), low ? '#e8685c' : colour, 5 * u, 'rgba(18,48,71,0.14)');
    ctx.save();
    ctx.translate(x, y);
    const pulse = low ? 1 + breathe(this.t, 7) * 0.12 : 1;
    ctx.scale(pulse, pulse);
    ctx.fillStyle = low ? '#e8685c' : '#2c5570';
    ctx.strokeStyle = ctx.fillStyle as string;
    ctx.lineWidth = 2.2 * u;
    ctx.lineCap = 'round';
    if (icon === 'spade') {
      ctx.beginPath(); ctx.moveTo(0, -8 * u); ctx.lineTo(0, 1 * u); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-4.4 * u, 0);
      ctx.lineTo(4.4 * u, 0);
      ctx.lineTo(3.2 * u, 7 * u);
      ctx.quadraticCurveTo(0, 10 * u, -3.2 * u, 7 * u);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(0, -9 * u);
      ctx.bezierCurveTo(6 * u, -1 * u, 6.4 * u, 3 * u, 6.4 * u, 4 * u);
      ctx.arc(0, 4 * u, 6.4 * u, 0, Math.PI);
      ctx.bezierCurveTo(-6.4 * u, 3 * u, -6 * u, -1 * u, 0, -9 * u);
      ctx.fill();
    }
    ctx.restore();
  }

  /**
   * The quiet minute: what this valley wants, and the button that says you are ready.
   *
   * A countdown alone would be a wait, and a button alone would be a thing to press without
   * knowing why. Together they are a moment to read the valley: the goal in words, the same
   * pins already sitting over the fields and the wheels, and a way to start when you have seen it.
   */
  private drawPrep(bottom: number): void {
    const ctx = this.ctx, u = this.u();
    const left = Math.ceil(this.prep);

    // What to do, high up and out of the way of the digging - and fading out well before the water
    // comes, so the last seconds are a clear view of the valley rather than a card over the spring.
    // It sits beside the springs, in the widest stretch of sky-edge between them, because the
    // spring is where every stroke starts and the card used to sit right on top of it.
    const fade = clamp((this.prep - PREP_SECONDS * 0.45) / (PREP_SECONDS * 0.2), 0, 1);
    const inset = this.topInset();
    const g = this.grid(), v = this.valley;
    const springX = this.level.springs.map(([sx]) => g.x + (sx * (v.cols - 1) + 0.5) * g.cell).sort((a, b) => a - b);
    const springY = Math.max(...this.level.springs.map(([, sy]) => g.y + (sy * (v.rows - 1) + 0.5) * g.cell));
    const keep = 34 * u;
    const edges = [8 * u, ...springX.flatMap(x => [x - keep, x + keep]), this.w - 8 * u];
    let gapL = 0, gapW = 0;
    for (let k = 0; k < edges.length; k += 2) {
      if (edges[k + 1] - edges[k] > gapW) { gapW = edges[k + 1] - edges[k]; gapL = edges[k]; }
    }
    // a strip narrower than this makes a card taller than it is wide, so the card goes under the springs instead
    const beside = gapW >= 150 * u;
    const tw = beside ? Math.min(gapW, this.w - 32 * u) : this.w - 32 * u;
    const line = this.goalLine();
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.font = this.font('900', 14);
    const head = wrapLines(ctx, line, tw - 26 * u);
    ctx.font = this.font('800', 11.5);
    const hint = wrapLines(ctx, NL() ? this.level.hintNl : this.level.hint, tw - 26 * u);
    const th = head.length * 18 * u + hint.length * 15 * u + 24 * u;
    const gx = beside ? gapL : this.w / 2 - tw / 2;
    const gy = beside ? inset + 8 * u : springY + 36 * u;
    glassPanel(ctx, gx, gy, tw, th, 16 * u, 0.94);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#123047';
    ctx.font = this.font('900', 14);
    head.forEach((row, i) => ctx.fillText(row, gx + tw / 2, gy + 21 * u + i * 18 * u, tw - 26 * u));
    ctx.font = this.font('800', 11.5);
    ctx.fillStyle = 'rgba(18, 48, 71, 0.68)';
    hint.forEach((row, i) => ctx.fillText(row, gx + tw / 2, gy + 21 * u + head.length * 18 * u + 2 * u + i * 15 * u, tw - 26 * u));
    ctx.restore();

    // and the button
    const bw = Math.min(250 * u, this.w - 48 * u), bh = 50 * u;
    const no = this.t - this.notYetT;
    const wag = no < 0.5 ? Math.sin(no * 42) * 6 * u * (1 - no / 0.5) : 0;
    const bx = this.w / 2 - bw / 2 + wag, by = bottom - bh;
    // until there is a channel the button is pale: it is not yet the thing to press
    const face = chunkyButton(ctx, bx, by, bw, bh, { tone: this.dugAny() ? '#5ab6ea' : '#b9d6e6', pressed: this.held === 'gonow' });
    ctx.fillStyle = '#062338';
    ctx.font = this.font('900', 15);
    ctx.fillText(T(`Let the water go  ${left}`, `Laat het water lopen  ${left}`),
      this.w / 2, face.y + bh * 0.62, bw - 22 * u);
    this.hits.push({ id: 'gonow', x: bx, y: by, w: bw, h: bh });
    ctx.textAlign = 'left';
  }

  /** One goal, drawn as a tiny version of the thing it stands for. */
  private goalPip(x: number, y: number, r: number, kind: 'field' | 'wheel' | 'house', done: boolean): void {
    const ctx = this.ctx, u = this.u();
    ctx.save();
    ctx.translate(x, y);
    const pop = done ? 1 + Math.sin(this.t * 4) * 0.04 : 1;
    ctx.scale(pop, pop);
    ctx.fillStyle = done ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = done ? '#4fae6e' : 'rgba(18,48,71,0.35)';
    ctx.lineWidth = 2 * u;
    ctx.stroke();
    const ink = done ? '#3c8f58' : 'rgba(18,48,71,0.5)';
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 1.6 * u;
    ctx.lineCap = 'round';
    if (kind === 'field') {
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 2.6 * u, 4 * u);
        ctx.lineTo(i * 2.6 * u + i * 0.8 * u, -3.6 * u);
        ctx.stroke();
      }
    } else if (kind === 'wheel') {
      ctx.beginPath(); ctx.arc(0, 0, 4.4 * u, 0, TAU); ctx.stroke();
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 4.4 * u, Math.sin(a) * 4.4 * u);
        ctx.lineTo(-Math.cos(a) * 4.4 * u, -Math.sin(a) * 4.4 * u);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.moveTo(-4.4 * u, 4.4 * u);
      ctx.lineTo(-4.4 * u, -0.6 * u);
      ctx.lineTo(0, -4.6 * u);
      ctx.lineTo(4.4 * u, -0.6 * u);
      ctx.lineTo(4.4 * u, 4.4 * u);
      ctx.closePath();
      ctx.stroke();
    }
    ctx.restore();
  }

  private toolButton(id: string, label: string, x: number, y: number, w: number, h: number, on: boolean): void {
    const ctx = this.ctx, u = this.u();
    const face = chunkyButton(ctx, x, y, w, h, {
      tone: on ? '#3f9ee0' : '#fdfbf6',
      pressed: on || this.held === id,
    });
    ctx.save();
    ctx.translate(x + 28 * u, face.y + h / 2);
    const ink = on ? '#ffffff' : '#25506e';
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = 2.6 * u;
    ctx.lineCap = 'round';
    if (id === 'tool:dig') {
      // a spade biting in
      ctx.rotate(0.3);
      ctx.beginPath(); ctx.moveTo(0, -11 * u); ctx.lineTo(0, -1 * u); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5 * u, -1 * u);
      ctx.lineTo(5 * u, -1 * u);
      ctx.lineTo(3.6 * u, 8 * u);
      ctx.quadraticCurveTo(0, 11.5 * u, -3.6 * u, 8 * u);
      ctx.closePath();
      ctx.fill();
    } else {
      // a mound of earth with a shovel-load landing on it
      ctx.beginPath();
      ctx.moveTo(-10 * u, 7 * u);
      ctx.quadraticCurveTo(0, -9 * u, 10 * u, 7 * u);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.ellipse(2 * u, -9 * u, 3.6 * u, 2.4 * u, 0.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = on ? '#ffffff' : '#25506e';
    ctx.font = this.font('900', 14);
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2 + 14 * u, face.y + h * 0.62, w - 48 * u);
    this.hits.push({ id, x, y, w, h });
  }

  // ---------- end of a level ----------

  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    const won = this.phase === 'won';
    ctx.fillStyle = 'rgba(8, 26, 44, 0.5)';
    ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const cw = Math.min(360 * u, this.w - 32 * u);
    const ch = (won && canAffordSomething() ? 328 : 268) * u;
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2);
    ctx.scale(pop, pop);
    ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    // a band of colour across the top of the card
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, cw, ch, 26 * u);
    ctx.clip();
    const band = ctx.createLinearGradient(0, y, 0, y + 90 * u);
    band.addColorStop(0, won ? '#7fd8a4' : '#f0b27a');
    band.addColorStop(1, won ? 'rgba(127,216,164,0)' : 'rgba(240,178,122,0)');
    ctx.fillStyle = band;
    ctx.fillRect(x, y, cw, 90 * u);
    ctx.restore();

    ctx.textAlign = 'center';
    heading(ctx, won ? T('The valley is watered', 'De vallei is bevloeid') : T('Not this time', 'Deze keer niet'),
      this.w / 2, y + 52 * u, this.font('900', 21), '#123047');

    if (won) {
      for (let i = 0; i < 3; i++) {
        const shown = clamp((this.cardPop * 1.6) - i * 0.25, 0, 1);
        drawStar(ctx, this.w / 2 + (i - 1) * 42 * u, y + 108 * u, 18 * u, i < this.earned,
          i < this.earned ? easeOutBack(shown) : 1);
      }
      ctx.fillStyle = 'rgba(18,48,71,0.72)';
      ctx.font = this.font('700', 12);
      ctx.fillText(
        `${T('Earth moved', 'Grond verzet')}: ${Math.round((1 - this.spade / this.level.spade) * 100)}%  ·  ${T('lost to the sea', 'naar zee verloren')}: ${Math.round(this.wasted)}`,
        this.w / 2, y + 148 * u, cw - 40 * u);
      // what the valley paid into the barn
      if (this.earnedGrain > 0) {
        paintSheaf(ctx, this.w / 2 - 26 * u, y + 176 * u, 9 * u);
        ctx.fillStyle = '#4a6a2e';
        ctx.font = this.font('900', 14);
        ctx.textAlign = 'left';
        ctx.fillText(`+${this.earnedGrain} ${T(this.earnedGrain === 1 ? 'sheaf' : 'sheaves', this.earnedGrain === 1 ? 'schoof' : 'schoven')}`,
          this.w / 2 - 10 * u, y + 181 * u, cw - 60 * u);
        ctx.textAlign = 'center';
      } else {
        ctx.fillStyle = 'rgba(18,48,71,0.5)';
        ctx.font = this.font('700', 11.5);
        ctx.fillText(T('This valley has already paid. More stars, more sheaves.',
          'Deze vallei heeft al betaald. Meer sterren, meer schoven.'), this.w / 2, y + 180 * u, cw - 40 * u);
      }
    } else {
      ctx.fillStyle = 'rgba(18,48,71,0.78)';
      ctx.font = this.font('800', 13);
      ctx.fillText(this.failWhy, this.w / 2, y + 100 * u, cw - 40 * u);
      ctx.fillStyle = 'rgba(18,48,71,0.6)';
      ctx.font = this.font('700', 12);
      ctx.fillText(NL() ? this.level.hintNl : this.level.hint, this.w / 2, y + 132 * u, cw - 40 * u);
    }
    ctx.restore();

    const bw = 138 * u, bh = 50 * u, by = y + ch - 78 * u;
    if (won && canAffordSomething()) {
      this.bigButton('village', T('To the village', 'Naar het dorp'), this.w / 2 - 88 * u, by - 56 * u, 176 * u, 44 * u, '#f3e6c7', '#4a6a2e');
    }
    // the green button is the one a child presses, so it is the one that keeps them playing:
    // the next valley after a win, the same valley again after a loss. It used to be "all
    // valleys" on the loss card, which put a child who had just lost out of the valley.
    if (won && this.levelIndex + 1 < LEVELS.length) {
      this.bigButton('retry', T('Again', 'Opnieuw'), this.w / 2 - bw - 7 * u, by, bw, bh, '#fdfbf6', '#25506e');
      this.bigButton('next', T('Next valley', 'Volgende vallei'), this.w / 2 + 7 * u, by, bw, bh, '#4fae6e', '#ffffff');
    } else if (won) {
      this.bigButton('retry', T('Again', 'Opnieuw'), this.w / 2 - bw - 7 * u, by, bw, bh, '#fdfbf6', '#25506e');
      this.bigButton('levels', T('All valleys', 'Alle valleien'), this.w / 2 + 7 * u, by, bw, bh, '#4fae6e', '#ffffff');
    } else {
      this.bigButton('levels', T('All valleys', 'Alle valleien'), this.w / 2 - bw - 7 * u, by, bw, bh, '#fdfbf6', '#25506e');
      this.bigButton('retry', T('Again', 'Opnieuw'), this.w / 2 + 7 * u, by, bw, bh, '#4fae6e', '#ffffff');
    }
  }

  private bigButton(id: string, label: string, x: number, y: number, w: number, h: number, tone: string, ink: string): void {
    const ctx = this.ctx;
    const face = chunkyButton(ctx, x, y, w, h, { tone, pressed: this.held === id });
    ctx.fillStyle = ink;
    ctx.font = this.font('900', 15);
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, face.y + h * 0.63, w - 20);
    this.hits.push({ id, x, y, w, h });
  }

  // ---------- the village ----------

  /** The village green, the six plots, and a line saying what the one you touched would do. */
  private drawVillage(): void {
    const ctx = this.ctx, u = this.u();
    this.hits = paintVillage(ctx, this.w, this.h, u, this.t, NL(),
      (wt, sz) => this.font(wt, sz), this.justBuilt);

    // what the plot you last touched is for, or how to get started
    const note = this.villageNote || blurbFor(this.pickedPlot, NL());
    const ny = this.h - 112 * u;
    ctx.save();
    ctx.font = this.font('700', 12.5);
    const lines = wrapLines(ctx, note, this.w - 76 * u);
    const bh = lines.length * 17 * u + 16 * u;
    glassPanel(ctx, 24 * u, ny - bh / 2, this.w - 48 * u, bh, 15 * u, 0.95);
    ctx.fillStyle = this.villageNote && !this.villageOk ? '#8a3a2a' : '#123047';
    ctx.textAlign = 'center';
    lines.forEach((ln, i) => ctx.fillText(ln, this.w / 2, ny - bh / 2 + 21 * u + i * 17 * u, this.w - 76 * u));
    ctx.restore();

    this.bigButton('levels', T('Valleys', 'Valleien'), this.w / 2 - 78 * u, this.h - 74 * u, 156 * u, 50 * u, '#4fae6e', '#ffffff');
    ctx.textAlign = 'left';
  }

  // ---------- the list of valleys ----------

  /** Every valley, painted, with the stars you have earned in it. */
  private drawLevels(): void {
    const ctx = this.ctx, u = this.u();
    // the list has its own quiet backdrop, warmer than the sky in the game
    const bg = ctx.createLinearGradient(0, 0, 0, this.h);
    bg.addColorStop(0, '#9fd8f2');
    bg.addColorStop(0.55, '#bde6c9');
    bg.addColorStop(1, '#e7dcb6');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.w, this.h);

    // the way into the village, with what is in the barn written on it
    const vw = 104 * u, vh = 44 * u, vx = 14 * u, vy = 12 * u;
    // On a narrow phone a centred title has nowhere to be: the chip is on one side and the way
    // home on the other, and the title ran straight under the chip. So it steps below them both.
    const narrow = this.w < (vx + vw) * 2 + 170 * u;
    const headY = narrow ? vy + vh + 28 * u : 60 * u;

    ctx.textAlign = 'center';
    heading(ctx, T('Water Mill', 'Watermolen'), this.w / 2, headY, this.font('900', 26), '#123047');
    ctx.fillStyle = 'rgba(18,48,71,0.7)';
    ctx.font = this.font('700', 12.5);
    ctx.fillText(T('Dig, and the water finds its way.', 'Graaf, en het water vindt zijn weg.'), this.w / 2, headY + 24 * u);

    const face = chunkyButton(ctx, vx, vy, vw, vh, { tone: '#f3e6c7', pressed: this.held === 'village' });
    paintSheaf(ctx, vx + 20 * u, face.y + vh * 0.5, 8 * u);
    ctx.fillStyle = '#4a6a2e';
    ctx.font = this.font('900', 13);
    ctx.textAlign = 'left';
    ctx.fillText(`${T('Village', 'Dorp')} ${grain()}`, vx + 36 * u, face.y + vh * 0.62, vw - 44 * u);
    ctx.textAlign = 'center';
    this.hits.push({ id: 'village', x: vx, y: vy, w: vw, h: vh });

    const cols = this.w > 640 * u ? 4 : 2;
    const pad = 14 * u;
    const cw = Math.min(210 * u, (this.w - 28 * u - (cols - 1) * pad) / cols);
    const thumbH = cw * 0.62;
    const chh = thumbH + 64 * u;
    const total = cols * cw + (cols - 1) * pad;
    const x0 = (this.w - total) / 2;
    const rowsNeeded = Math.ceil(LEVELS.length / cols);
    const listTop = Math.max(104 * u, headY + 44 * u);
    const avail = this.h - listTop - 20 * u;
    const needed = rowsNeeded * chh + (rowsNeeded - 1) * pad;
    const squeeze = Math.min(1, avail / needed);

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
      const appear = easeOutBack(clamp(this.cardPop * 1.5 - i * 0.05, 0, 1));
      const since = this.lockTap ? this.t - this.lockTap.t : Infinity;
      const wag = this.lockTap?.i === i && since < 0.5 ? Math.sin(since * 42) * 5 * u * (1 - since / 0.5) : 0;
      ctx.save();
      ctx.translate(wag, 0);
      if (this.lockTap && since < 2.4 && i === this.firstUnfinished()) {
        const beat = 0.5 + 0.5 * Math.sin(since * 7);
        ctx.strokeStyle = `rgba(255, 216, 107, ${0.55 + 0.4 * beat})`;
        ctx.lineWidth = (3 + 2 * beat) * u;
        ctx.beginPath(); ctx.roundRect(x - 4 * u, y - 4 * u, cw + 8 * u, chh + 8 * u, 21 * u); ctx.stroke();
      }
      ctx.translate(x + cw / 2, y + chh / 2);
      ctx.scale(appear, appear);
      ctx.translate(-(x + cw / 2), -(y + chh / 2));

      ctx.save();
      ctx.shadowColor = 'rgba(12,40,60,0.3)';
      ctx.shadowBlur = 18 * u;
      ctx.shadowOffsetY = 6 * u;
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.roundRect(x, y, cw, chh, 18 * u);
      ctx.fill();
      ctx.restore();

      // the valley itself, painted into the top of the card
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x + 6 * u, y + 6 * u, cw - 12 * u, thumbH, 13 * u);
      ctx.clip();
      const thumb = levelThumb(L, (lv, size) => buildValley(lv, size), (cw - 12 * u) * 1.5, thumbH * 1.5);
      ctx.drawImage(thumb, x + 6 * u, y + 6 * u, cw - 12 * u, thumbH);
      if (!open) {
        ctx.fillStyle = 'rgba(232, 238, 240, 0.82)';
        ctx.fillRect(x, y, cw, thumbH + 12 * u);
      }
      ctx.restore();

      // number badge
      ctx.fillStyle = 'rgba(12,32,52,0.55)';
      ctx.beginPath();
      ctx.arc(x + 24 * u, y + 24 * u, 13 * u, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = this.font('900', 12);
      ctx.textAlign = 'center';
      ctx.fillText(`${i + 1}`, x + 24 * u, y + 28.5 * u);

      ctx.textAlign = 'left';
      ctx.fillStyle = open ? '#123047' : 'rgba(18,48,71,0.68)';
      ctx.font = this.font('900', 14);
      ctx.fillText(nameOf(L), x + 14 * u, y + thumbH + 28 * u, cw - 28 * u);

      for (let s = 0; s < 3; s++) drawStar(ctx, x + 22 * u + s * 20 * u, y + thumbH + 48 * u, 8 * u, s < p.stars);

      if (!open) {
        // a padlock, rather than a sentence a five year old cannot read
        ctx.save();
        ctx.translate(x + cw / 2, y + thumbH / 2 + 6 * u);
        contactShadow(ctx, 0, 16 * u, 16 * u, 5 * u, 0.25);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.strokeStyle = 'rgba(18,48,71,0.55)';
        ctx.lineWidth = 3 * u;
        ctx.beginPath();
        ctx.arc(0, -6 * u, 7 * u, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(-11 * u, -6 * u, 22 * u, 17 * u, 4 * u);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      // the list is scaled down when there is not enough room, so the touch targets follow it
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

/** Break a line of text to fit a width, so a building's explanation never runs off the card. */
function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > maxW) { lines.push(line); line = w; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
