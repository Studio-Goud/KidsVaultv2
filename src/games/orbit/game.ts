/**
 * Planetarium - the planets game in Suri.
 *
 * Four rounds, each one question repeated: which planet comes next? The child taps, the planet
 * flies onto the track and says one true thing about itself. Rounds one and two take the inner and
 * the outer planets in turn, round three takes all eight, and round four asks for them largest
 * first, which is a different ordering and therefore a different piece of knowledge.
 *
 * Everything is drawn with canvas paths. No photographs, no advertising, no tracking.
 */

import { clamp, dist, lerp, TAU, type Vec } from '../../util/math';
import { BODIES, EXPLORE_WORLDS, MOONS, moonsOf, type Body, type Moon } from './bodies';
import { drawExplore, hitAt } from './explore';
import { rowSentence, type Row } from './words';
import { drawScale } from './scale';
import { MissionScreen } from './missionscreen';
import { drawBody, drawSun, radiusFor, reachOf, sizeOrder, starField, sunOrder } from './draw';
import { CREDITS, loadAllMoons, loadAllPlanets } from '../../platform/planetphoto';
import { safeArea, uiScale, GUIDE_KEEP } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { chunkyButton } from '../../render/look';
import { paintSpace } from './paint';
import { orbit as osfx } from './orbitsfx';
import { NL, T } from '../../util/lang';
import { US } from '../../util/units';
import { forgetLine, speakLine } from '../../platform/voice';

type Ctx = CanvasRenderingContext2D;
type Phase = 'picking' | 'flying' | 'wrong' | 'roundDone' | 'finished';
type Mode = 'quiz' | 'explore' | 'scale' | 'missions';

interface Slot { body: Body; pos: Vec; r: number; placed: boolean }
interface Flyer { body: Body; from: Vec; to: Vec; r0: number; r1: number; t0: number }

const nameOf = (b: Body): string => (NL() ? b.nameNl : b.name);
const factOf = (b: Body): string => (NL() ? b.factNl : b.fact);

interface Round { title: string; titleNl: string; bodies: Body[]; order: (b: Body[]) => Body[] }

const ROUNDS: Round[] = [
  { title: 'The four rocky planets, nearest the sun first', titleNl: 'De vier rotsplaneten, dichtst bij de zon eerst', bodies: BODIES.slice(0, 4), order: sunOrder },
  { title: 'The four giants, nearest the sun first', titleNl: 'De vier reuzen, dichtst bij de zon eerst', bodies: BODIES.slice(4), order: sunOrder },
  { title: 'All eight, nearest the sun first', titleNl: 'Alle acht, dichtst bij de zon eerst', bodies: BODIES, order: sunOrder },
  { title: 'All eight again, largest first', titleNl: 'Alle acht opnieuw, de grootste eerst', bodies: BODIES, order: sizeOrder },
];

/**
 * How big the k-th planet of the size round is drawn, as a share of the biggest. Not to scale, and
 * on purpose: true to scale Jupiter is eleven Earths across and Mercury a dot, and with its rings
 * to fit in Saturn came out smaller than Uranus. Here every planet is a clear step smaller than
 * the one before, which is the only thing this round asks a child to see; "Op schaal" is where the
 * real sizes are.
 */
const sizeRank = (k: number): number => 1 - 0.08 * k;

export class Orbit {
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

  private round = 0;
  private phase: Phase = 'picking';
  private phaseT = 0;
  private want: Body[] = [];
  private placedCount = 0;
  private choices: Slot[] = [];
  private flyer: Flyer | null = null;
  private fact = '';
  private factT = 0;
  private wrongId: string | null = null;
  private stars = starField(1, 1);
  private photosReady = false;
  private mode: Mode = 'quiz';
  private missions = new MissionScreen((wt, sz) => this.font(wt, sz));
  private exploreIndex = 0;
  private openMoon: Moon | null = null;
  /** the row of the Verken table that was tapped last, and is what Suri repeats */
  private openRow: Row | null = null;
  private hits: Array<{ id: string; x: number; y: number; w: number; h: number }> = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => {
      if (this.mode !== 'missions') return;
      const r0 = this.canvas.getBoundingClientRect();
      this.missions.onMove({ x: e.clientX - r0.left, y: e.clientY - r0.top - this.st });
    });
    canvas.addEventListener('pointerup', () => this.missions.onUp());
    canvas.addEventListener('pointercancel', () => this.missions.onUp());
    this.startRound(0);
    void loadAllPlanets(EXPLORE_WORLDS.map(b => b.id)).then(() => { this.photosReady = true; this.layout(); });
    void loadAllMoons(MOONS.map(m => m.id));
    (window as unknown as { __orbit?: Orbit }).__orbit = this;
    const loop = (ms: number): void => {
      const now = ms / 1000;
      const dt = Math.min(0.05, now - this.t || 0);
      this.t = now;
      this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy(): void { cancelAnimationFrame(this.raf); }

  missionState(): Record<string, unknown> { return this.missions.debugState(); }

  /**
   * One step back, for the button every game shares.
   *
   * What "back" means is the game's business; that there is a back at all, in the same corner and
   * the same shape everywhere, is not.
   */
  canBack(): boolean { return this.openMoon !== null || this.openRow !== null; }
  back(): void { this.openMoon = null; this.openRow = null; }

  debugState(): Record<string, unknown> {
    return {
      mode: this.mode, phase: this.phase, round: this.round, placed: this.placedCount,
      next: this.want[this.placedCount]?.id ?? null,
      choices: this.choices.map(c => ({ id: c.body.id, x: Math.round(c.pos.x), y: Math.round(c.pos.y), r: Math.round(c.r), placed: c.placed })),
      explore: EXPLORE_WORLDS[this.exploreIndex].id, row: this.openRow,
      spoken: this.spoken(),
      // every tab's taps, the missions' included: the audit presses what it finds here
      buttons: this.hits.map(h => ({ id: h.id, x: Math.round(h.x + h.w / 2), y: Math.round(h.y + h.h / 2) })),
    };
  }

  // ---------- layout ----------

  private resize(): void {
    // The art fills the whole screen, but nothing a child reads or presses may sit under the
    // notch or the home bar. So w and h are the safe box, the canvas is the whole screen, and
    // draw() shifts everything down by the top inset. See safeArea() in util/ui.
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
    this.stars = starField(this.w, this.fullH).map(s => ({ ...s, y: s.y - this.st }));
    if (this.want.length) this.layout();
  }

  /** How much bigger than a phone this screen is. */
  private u(): number { return uiScale(this.w, this.h); }

  /** The track along the bottom, and the tray of planets still to place. */
  private trackY(): number { return this.h - 92 * this.u() - this.tabRoom(); }
  /** the sun sits at the start of the track, fully on screen */
  private sunX(): number { return 34 * this.u(); }
  // no hard ceiling: on a tablet the planets should actually fill the room they have
  private maxR(): number { return clamp(Math.min(this.w / 11, this.h / 13), 16, 110); }

  /** How wide a body is on screen, rings included. */
  private halfWidth(b: Body, r: number): number { return r * reachOf(b); }

  /**
   * A planet on the track must fit its slot, rings included: with eight slots on a phone Saturn's
   * rings used to lie over Jupiter and Uranus, so the radius follows the spacing and the reach.
   */
  private trackR(b: Body, step: number): number {
    return Math.min(radiusFor(b, this.maxR()), step * 0.40, (step * 0.5) / reachOf(b));
  }

  /** Is this the round that goes by size, rather than by distance from the sun? */
  private bySize(): boolean { return ROUNDS[this.round].order === sizeOrder; }

  /**
   * Where the k-th planet of this round belongs, and how big it is drawn there.
   *
   * The three rounds by distance share one picture: the sun on the left and a row of equal
   * sockets along its orbits. The last round asks for the largest first, and used to be drawn with
   * that same picture, so everything on the screen still said "distance" and only the subtitle
   * said "size" - to a child who cannot read it was the same puzzle with a different answer. So
   * that round has no sun and no orbits: it is a flight of steps, wide and tall on the left and
   * narrow and low on the right, each with a socket the size of what stands on it.
   */
  private slotAt(k: number): { x: number; y: number; w: number; r: number; top: number } {
    const u = this.u(), n = this.want.length, b = this.want[k];
    if (!this.bySize()) {
      const left = 78 * u, step = (this.w - 22 * u - left) / n;
      return { x: left + step * (k + 0.5), y: this.trackY(), w: step, r: this.trackR(b, step), top: this.trackY() };
    }
    // each step as wide as its planet needs, rings included
    const need = (i: number): number => 2.1 * sizeRank(i) * Math.min(reachOf(this.want[i]), 2.4);
    let total = 0, before = 0;
    for (let i = 0; i < n; i++) { if (i < k) before += need(i); total += need(i); }
    const left = 12 * u, room = this.w - 24 * u;
    const unit = Math.min(room / total, 30 * u);
    const w = unit * need(k), r = unit * sizeRank(k);
    const top = this.trackY() + 16 * u;
    return { x: left + (room - unit * total) / 2 + unit * before + w / 2, y: top - r - 2 * u, w, r, top };
  }

  private layout(): void {
    const placed = this.choices.filter(c => c.placed);
    const loose = this.choices.filter(c => !c.placed);

    for (const c of placed) {
      const sl = this.slotAt(this.want.findIndex(b => b.id === c.body.id));
      c.r = sl.r;
      c.pos = { x: sl.x, y: sl.y };
    }

    if (!loose.length) return;
    const tray = this.trayRect();
    const cols = Math.min(4, loose.length);
    const rows = Math.ceil(loose.length / cols);
    const cellW = tray.w / cols;
    // shrink the whole tray until the widest body, Saturn with its rings, fits inside one cell
    let scale = 1;
    for (const c of loose) {
      const half = this.halfWidth(c.body, radiusFor(c.body, this.maxR()) * 1.3);
      scale = Math.min(scale, (cellW * 0.46) / half);
    }
    const rowH = Math.min(tray.h / rows, this.maxR() * 3.2);
    const y0 = tray.y + (tray.h - rowH * rows) / 2;
    // In the round by size the tray is drawn by rank as well, so what the child compares in the
    // tray is what the steps ask for; true to scale, Saturn's rings shrank it below Uranus
    const bySize = this.bySize();
    const rankOf = (c: Slot): number => sizeRank(this.want.findIndex(b => b.id === c.body.id));
    let unit = this.maxR() * 1.1;
    if (bySize) for (const c of loose) unit = Math.min(unit, (cellW * 0.46) / (rankOf(c) * Math.min(reachOf(c.body), 2.4)), (rowH * 0.42) / rankOf(c));
    loose.forEach((c, i) => {
      // never smaller than a fingertip can see: with all eight in the tray the shrink that fits
      // Saturn's rings made Mercury and Mars dots of a few pixels. The order of sizes is kept
      // for the giants, where it is the point of the last round; the rocky four were already
      // indistinguishable by eye at that scale
      c.r = bySize ? unit * rankOf(c) : Math.max(10 * this.u(), radiusFor(c.body, this.maxR()) * 1.3 * scale);
      const col = i % cols, row = Math.floor(i / cols);
      // a short final row is centred rather than left over on one side
      const inRow = Math.min(cols, loose.length - row * cols);
      const rowX = tray.x + (tray.w - cellW * inRow) / 2;
      c.pos = { x: rowX + cellW * (col + 0.5), y: y0 + rowH * (row + 0.5) };
    });
  }

  private trayRect(): { x: number; y: number; w: number; h: number } {
    const u = this.u();
    const top = 130 * u, bottom = this.trackY() - 82 * u;
    return { x: 16 * u, y: top, w: this.w - 32 * u, h: Math.max(110 * u, bottom - top) };
  }


  /** The three ways in: the puzzle, one planet up close, and the honest scale. */
  private drawTabs(): Array<{ id: string; x: number; y: number; w: number; h: number }> {
    const ctx = this.ctx, u = this.u();
    const labels: Array<[Mode, string]> = [
      ['quiz', T('Puzzle', 'Puzzel')],
      ['missions', T('Missions', 'Missies')],
      ['explore', T('Explore', 'Verken')],
      ['scale', T('To scale', 'Op schaal')],
    ];
    const bh = 44 * u, pad = 9 * u;
    ctx.font = this.font('800', 11.5);
    const widths = labels.map(([, l]) => ctx.measureText(l).width + pad * 2.2);
    const total = widths.reduce((a, b) => a + b, 0) + pad * (labels.length - 1);
    let x = (this.w - total) / 2;
    // On a narrow phone the row runs into the guide's corner, so it sits above him instead.
    const y = this.tabsLifted() ? this.h - GUIDE_KEEP - bh - 4 * u : this.h - bh - 14 * u;
    const hits: Array<{ id: string; x: number; y: number; w: number; h: number }> = [];
    labels.forEach(([id, label], i) => {
      const bw = widths[i];
      const on = this.mode === id;
      const face = chunkyButton(ctx, x, y, bw, bh, { tone: on ? '#7de3ac' : '#2b3566' });
      ctx.fillStyle = on ? '#0b2a1c' : 'rgba(226,236,255,0.9)';
      ctx.font = this.font('900', 11.5);
      ctx.textAlign = 'center';
      ctx.fillText(label, x + bw / 2, face.y + bh * 0.62);
      hits.push({ id: `tab:${id}`, x, y, w: bw, h: bh });
      x += bw + pad;
    });
    ctx.textAlign = 'left';
    return hits;
  }

  /**
   * Whether the tab row has to sit above the guide rather than beside him. Four tabs are about
   * 300 px wide; centred on anything narrower than 360 px the first one lands in his corner.
   */
  private tabsLifted(): boolean { return this.w < 360; }

  /** How much room the tab bar takes off the bottom of every screen. */
  private tabRoom(): number { return this.tabsLifted() ? GUIDE_KEEP + 56 * this.u() : 68 * this.u(); }

  // ---------- rounds ----------

  private startRound(i: number): void {
    this.round = i;
    const r = ROUNDS[i];
    this.want = r.order(r.bodies);
    this.placedCount = 0;
    this.fact = '';
    // the tray is shuffled, but deterministically, so a child who replays sees the same puzzle
    const shuffled = [...r.bodies].sort((a, b) => ((a.diameter * 7 + i) % 97) - ((b.diameter * 7 + i) % 97));
    this.choices = shuffled.map(b => ({ body: b, pos: { x: 0, y: 0 }, r: 20, placed: false }));
    this.layout();
    this.phase = 'picking'; this.phaseT = 0;
    this.speakNow();
  }

  /** Say what the guide would repeat, now, even when it is the same line as before. */
  private speakNow(): void { forgetLine(); speakLine(this.spoken()); }

  private update(dt: number): void {
    if (this.mode === 'missions') { this.missions.update(dt); return; }
    if (this.mode !== 'quiz') return;
    this.phaseT += dt;
    this.factT = Math.max(0, this.factT - dt);
    if (this.flyer && this.t - this.flyer.t0 > 0.55) {
      const c = this.choices.find(x => x.body.id === this.flyer!.body.id)!;
      c.placed = true;
      this.flyer = null;
      osfx.place(this.placedCount);
      this.placedCount++;
      this.layout();
      if (this.placedCount >= this.want.length) { osfx.roundDone(); this.phase = 'roundDone'; this.phaseT = 0; this.speakNow(); }
      else this.phase = 'picking';
    }
    if (this.phase === 'wrong' && this.phaseT > 0.7) { this.wrongId = null; this.phase = 'picking'; }
    if (this.phase === 'roundDone' && this.phaseT > 2.4) {
      if (this.round + 1 >= ROUNDS.length) { this.phase = 'finished'; this.phaseT = 0; this.speakNow(); }
      else this.startRound(this.round + 1);
    }
  }

  // ---------- input ----------

  private onDown(e: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    // draw() shifts everything down past the notch, so a tap comes back up by the same amount
    const p = { x: e.clientX - r.left - this.sl, y: e.clientY - r.top - this.st };
    unlockAudio();
    const hit = hitAt(this.hits, p);
    if (hit && hit.startsWith('tab:')) {
      if (this.mode !== hit.slice(4)) osfx.tab();
      this.mode = hit.slice(4) as Mode;
      this.openMoon = null; this.openRow = null;
      // each tab says what it is for as it opens; the quiz asks its question again
      this.speakNow();
      return;
    }
    if (this.mode === 'missions') { this.missions.onDown(p, hit); return; }
    if (hit) {
      if (hit === 'again') { osfx.tap(); this.startRound(0); return; }
      if (hit === 'prev' || hit === 'next') {
        const d = hit === 'next' ? 1 : -1;
        this.exploreIndex = (this.exploreIndex + d + EXPLORE_WORLDS.length) % EXPLORE_WORLDS.length;
        this.openMoon = null; this.openRow = null;
        osfx.turn();
        this.speakNow();
        return;
      }
      if (hit.startsWith('moon:')) {
        const id = hit.slice(5);
        this.openMoon = this.openMoon && this.openMoon.id === id ? null : (moonsOf(EXPLORE_WORLDS[this.exploreIndex].id).find(m => m.id === id) ?? null);
        this.openRow = null;
        osfx.moon();
        this.speakNow();
        return;
      }
      if (hit.startsWith('row:')) {
        // a row of the table, said as a sentence: the same tap again says it again
        this.openRow = hit.slice(4) as Row;
        this.openMoon = null;
        osfx.tap();
        this.speakNow();
        return;
      }
    }
    if (this.mode !== 'quiz' || this.phase !== 'picking') return;
    const want = this.want[this.placedCount];
    for (const c of this.choices) {
      if (c.placed) continue;
      if (dist(c.pos, p) > Math.max(30 * this.u(), c.r * 1.5)) continue;
      if (c.body.id === want.id) {
        const sl = this.slotAt(this.placedCount);
        this.flyer = { body: c.body, from: { ...c.pos }, to: { x: sl.x, y: sl.y }, r0: c.r, r1: sl.r, t0: this.t };
        this.fact = `${nameOf(c.body)} - ${factOf(c.body)}`;
        // long enough for the fact to be heard, not only read, before the question comes back
        this.factT = 5;
        osfx.pick();
        this.phase = 'flying'; this.phaseT = 0;
        this.speakNow();
      } else {
        osfx.wrong();
        this.wrongId = c.body.id;
        this.phase = 'wrong'; this.phaseT = 0;
        this.speakNow();
      }
      return;
    }
  }

  // ---------- drawing ----------

  private font(weight: string, size: number): string { return `${weight} ${Math.round(size * this.u())}px Nunito, system-ui, sans-serif`; }

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // deep space, painted once: a graded dark, a band of far stars, nebulae, a few near stars.
    // It runs edge to edge, under the notch and the home bar; only the chrome keeps clear of them.
    // The full width, not the safe width, or a phone on its side shows a bare strip down one edge.
    paintSpace(ctx, this.fullW, this.fullH);
    ctx.translate(this.sl, this.st);
    // the twinkling few on top, which do move
    for (const s of this.stars) {
      ctx.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(this.t * 0.8 + s.p));
      ctx.fillStyle = '#dbe6ff';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    this.hits = [];

    if (this.mode === 'missions') {
      this.hits = this.missions.draw(ctx, this.w, this.h - this.tabRoom(), this.u(), this.dpr, this.t);
      this.hits.push(...this.drawTabs());
      return;
    }
    if (this.mode === 'explore') {
      const body = EXPLORE_WORLDS[this.exploreIndex];
      this.hits = drawExplore(ctx, body, this.openMoon, this.t, this.w, this.h - this.tabRoom(),
        this.u(), this.dpr, (wt, sz) => this.font(wt, sz), this.openRow);
      this.hits.push(...this.drawTabs());
      return;
    }
    if (this.mode === 'scale') {
      drawScale(ctx, this.t, this.w, this.h - this.tabRoom(), this.u(), this.dpr, (wt, sz) => this.font(wt, sz));
      this.hits = this.drawTabs();
      return;
    }

    if (this.phase === 'finished') { this.drawFinish(); this.hits.push(...this.drawTabs()); return; }

    // The orbits themselves, as rings around the sun rather than a bare row of dots. They pass
    // through the slot each planet belongs in, so the empty middle of the screen says what the
    // puzzle is about - things going round the sun, the near ones first - instead of nothing.
    const u = this.u(), sx = this.sunX(), ty = this.trackY();
    const nSlots = this.want.length;
    const l0 = 78 * u, r0 = this.w - 22 * u, stp = (r0 - l0) / nSlots;
    if (this.bySize()) this.drawSteps();
    else {
    ctx.save();
    ctx.lineWidth = 1.2;
    for (let k = 0; k < nSlots; k++) {
      const rad = l0 + stp * (k + 0.5) - sx;
      if (rad <= 0) continue;
      const g = ctx.createLinearGradient(sx, ty - rad, sx, ty);
      g.addColorStop(0, 'rgba(150, 180, 255, 0.015)');
      g.addColorStop(0.72, `rgba(170, 196, 255, ${0.05 + (k === this.placedCount ? 0.1 : 0)})`);
      g.addColorStop(1, `rgba(200, 220, 255, ${0.16 + (k === this.placedCount ? 0.16 : 0)})`);
      ctx.strokeStyle = g;
      ctx.beginPath();
      ctx.arc(sx, ty, rad, -Math.PI * 0.62, 0);
      ctx.stroke();
    }
    ctx.restore();

    // the track along the bottom with the sun at its left end
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2;
    ctx.setLineDash([3, 9]);
    ctx.beginPath(); ctx.moveTo(sx + 30 * u, ty); ctx.lineTo(this.w - 14, ty); ctx.stroke();
    ctx.setLineDash([]);
    // an empty slot is a socket, so it is clear there is somewhere to put a planet
    for (let k = this.placedCount; k < nSlots; k++) {
      const x = l0 + stp * (k + 0.5);
      ctx.strokeStyle = k === this.placedCount ? 'rgba(180, 208, 255, 0.5)' : 'rgba(160, 186, 230, 0.2)';
      ctx.lineWidth = k === this.placedCount ? 2 : 1.4;
      ctx.setLineDash(k === this.placedCount ? [] : [2, 5]);
      ctx.beginPath(); ctx.arc(x, ty, 13 * u, 0, TAU); ctx.stroke();
    }
    ctx.setLineDash([]);
    drawSun(ctx, sx, ty, 22 * u, this.t);
    }

    // a ledge under the planets still waiting, so they are standing somewhere rather than floating
    const loose = this.choices.filter(c => !c.placed && !(this.flyer && c.body.id === this.flyer.body.id));
    if (loose.length) {
      const by = Math.max(...loose.map(c => c.pos.y + c.r)) + 10 * u;
      const bx0 = Math.min(...loose.map(c => c.pos.x - c.r)) - 16 * u;
      const bx1 = Math.max(...loose.map(c => c.pos.x + c.r)) + 16 * u;
      const lg = ctx.createLinearGradient(bx0, 0, bx1, 0);
      lg.addColorStop(0, 'rgba(170, 198, 255, 0)');
      lg.addColorStop(0.5, 'rgba(178, 204, 255, 0.28)');
      lg.addColorStop(1, 'rgba(170, 198, 255, 0)');
      ctx.strokeStyle = lg; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(bx0, by); ctx.lineTo(bx1, by); ctx.stroke();
      // a soft halo round each, so a small planet is still a thing to aim a finger at
      for (const c of loose) {
        const hr = Math.max(c.r + 10 * u, 22 * u);
        const hg = ctx.createRadialGradient(c.pos.x, c.pos.y, c.r * 0.8, c.pos.x, c.pos.y, hr);
        hg.addColorStop(0, 'rgba(170, 200, 255, 0.22)');
        hg.addColorStop(1, 'rgba(170, 200, 255, 0)');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.arc(c.pos.x, c.pos.y, hr, 0, TAU); ctx.fill();
      }
      // each one casts a little onto it
      for (const c of loose) {
        const sg = ctx.createRadialGradient(c.pos.x, by, 0, c.pos.x, by, c.r * 1.2);
        sg.addColorStop(0, 'rgba(150, 180, 255, 0.22)');
        sg.addColorStop(1, 'rgba(150, 180, 255, 0)');
        ctx.fillStyle = sg;
        ctx.save();
        ctx.translate(c.pos.x, by); ctx.scale(1, 0.22); ctx.translate(-c.pos.x, -by);
        ctx.beginPath(); ctx.arc(c.pos.x, by, c.r * 1.2, 0, TAU); ctx.fill();
        ctx.restore();
      }
    }

    // planets already on the track, and the tray
    for (const c of this.choices) {
      if (this.flyer && c.body.id === this.flyer.body.id) continue;
      const shake = this.wrongId === c.body.id ? Math.sin(this.t * 40) * 5 : 0;
      drawBody(ctx, c.body, c.pos.x + shake, c.pos.y, c.r, this.dpr);
      if (c.placed) {
        // with eight planets the slots are too narrow for eight names in a row, so only the newest
        // is spelled out until the round is done; then they go under and over the track by turns,
        // each with two slots' width, so "Uranus" and "Neptunus" no longer run into each other
        const k = this.want.findIndex(x => x.id === c.body.id);
        const roomy = this.want.length <= 5;
        if (roomy || k === this.placedCount - 1 || this.phase === 'roundDone') {
          const above = !roomy && k % 2 === 1;
          ctx.fillStyle = roomy ? 'rgba(226,236,255,0.85)' : 'rgba(226,236,255,0.7)';
          ctx.font = this.font('800', roomy ? 10 : 9); ctx.textAlign = 'center';
          // on the steps the names go under the flight in two rows, clear of the planets and the fact
          const ny = this.bySize() ? this.trackY() + (above ? 78 : 64) * this.u() : this.trackY() + (above ? -22 : 26) * this.u();
          ctx.fillText(nameOf(c.body), this.bySize() ? clamp(c.pos.x, 28 * this.u(), this.w - 28 * this.u()) : c.pos.x, ny, roomy ? 64 * this.u() : stp * 1.9);
        }
      }
    }
    if (this.flyer) {
      const k = clamp((this.t - this.flyer.t0) / 0.55, 0, 1);
      const e = 1 - Math.pow(1 - k, 3);
      drawBody(ctx, this.flyer.body,
        lerp(this.flyer.from.x, this.flyer.to.x, e), lerp(this.flyer.from.y, this.flyer.to.y, e),
        lerp(this.flyer.r0, this.flyer.r1, e), this.dpr);
    }

    this.drawChrome();
    this.hits.push(...this.drawTabs());
  }

  /** The last round's picture: a flight of steps from the largest to the smallest, each with its socket. */
  private drawSteps(): void {
    const ctx = this.ctx, u = this.u(), n = this.want.length;
    for (let k = 0; k < n; k++) {
      const sl = this.slotAt(k);
      const next = k === this.placedCount;
      const high = (38 - 3.6 * k) * u;
      const g = ctx.createLinearGradient(0, sl.top, 0, sl.top + high);
      g.addColorStop(0, `rgba(150, 184, 255, ${next ? 0.5 : 0.26})`);
      g.addColorStop(1, 'rgba(110, 140, 220, 0.08)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.roundRect(sl.x - sl.w / 2 + 1.5 * u, sl.top, sl.w - 3 * u, high, 5 * u); ctx.fill();
      ctx.strokeStyle = `rgba(200, 220, 255, ${next ? 0.75 : 0.3})`;
      ctx.lineWidth = next ? 2 : 1.2;
      ctx.beginPath(); ctx.moveTo(sl.x - sl.w / 2 + 3 * u, sl.top); ctx.lineTo(sl.x + sl.w / 2 - 3 * u, sl.top); ctx.stroke();
      if (k < this.placedCount) continue;
      // the socket: as big as the planet that belongs on this step, which is the whole clue
      ctx.strokeStyle = next ? 'rgba(180, 208, 255, 0.7)' : 'rgba(160, 186, 230, 0.28)';
      ctx.lineWidth = next ? 2 : 1.4;
      ctx.setLineDash(next ? [] : [2, 5]);
      ctx.beginPath(); ctx.arc(sl.x, sl.y, sl.r, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  /**
   * What the guide in the corner repeats: the line that belongs to the tab that is open. The
   * puzzle's question, and which set of planets it is about, written out as one sentence rather
   * than two lines, because that is how it has to be heard: a child who cannot read gets "Which
   * comes next? The four rocky planets, nearest the sun first." While a planet has just landed,
   * its name and its one true thing; on Verken the planet or moon on screen; on Op schaal the
   * one lesson that screen has; on Missies whatever mission control last said.
   */
  spoken(): string {
    if (this.mode === 'missions') return this.missions.spoken();
    if (this.mode === 'explore') {
      const b = EXPLORE_WORLDS[this.exploreIndex];
      if (this.openRow) return rowSentence(b, this.openRow, NL(), US());
      if (this.openMoon) return `${NL() ? this.openMoon.nameNl : this.openMoon.name}. ${NL() ? this.openMoon.factNl : this.openMoon.fact}`;
      return `${nameOf(b)}. ${factOf(b)}`;
    }
    if (this.mode === 'scale') {
      return T('The real thing. No picture can be honest about size and distance at once.',
        'Hoe het echt is. Geen plaatje kan tegelijk eerlijk zijn over grootte en afstand.');
    }
    if (this.phase === 'finished') return T('You know your way around. Eight planets, in both orders.', 'Je kent de weg nu. Acht planeten, in allebei de volgordes.');
    if (this.factT > 0 && this.fact && this.phase !== 'roundDone') return this.fact.replace(' - ', '. ');
    const r = ROUNDS[this.round];
    const ask = this.phase === 'roundDone' ? T('That is the order.', 'Dat is de volgorde.')
      : this.phase === 'wrong' ? T('Not that one yet.', 'Die nog even niet.')
        : T('Which comes next?', 'Welke komt hierna?');
    return `${ask} ${NL() ? r.titleNl : r.title}.`;
  }

  private drawChrome(): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    const r = ROUNDS[this.round];
    ctx.fillStyle = '#eaf2ff'; ctx.font = this.font('900', 19);
    ctx.fillText(
      this.phase === 'roundDone' ? T('That is the order', 'Dat is de volgorde')
        : this.phase === 'wrong' ? T('Not that one yet', 'Die nog even niet')
          : T('Which comes next?', 'Welke komt hierna?'),
      this.w / 2, 62 * this.u());
    ctx.fillStyle = 'rgba(214,228,255,0.68)'; ctx.font = this.font('700', 12.5);
    ctx.fillText(NL() ? r.titleNl : r.title, this.w / 2, 86 * this.u(), this.w - 40);

    // progress dots, one per round
    const gap = 16 * this.u(), x0 = this.w / 2 - ((ROUNDS.length - 1) * gap) / 2;
    for (let i = 0; i < ROUNDS.length; i++) {
      ctx.fillStyle = i < this.round ? '#9df7c4' : i === this.round ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.28)';
      ctx.beginPath(); ctx.arc(x0 + i * gap, 106 * this.u(), (i < this.round ? 4.5 : 3.5) * this.u(), 0, TAU); ctx.fill();
    }

    if (this.factT > 0 && this.fact) {
      const a = clamp(this.factT / 0.6, 0, 1);
      ctx.globalAlpha = a;
      const u = this.u(), y = this.trackY() - 54 * u;
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.beginPath(); ctx.roundRect(18 * u, y - 22 * u, this.w - 36 * u, 36 * u, 12 * u); ctx.fill();
      ctx.fillStyle = '#eaf2ff'; ctx.font = this.font('800', 12.5);
      ctx.fillText(this.fact, this.w / 2, y + 2 * u, this.w - 52 * u);
      ctx.globalAlpha = 1;
    }
  }

  private drawFinish(): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#eaf2ff'; ctx.font = this.font('900', 24);
    ctx.fillText(T('You know your way around', 'Je kent de weg nu'), this.w / 2, this.h * 0.24);
    ctx.fillStyle = 'rgba(214,228,255,0.7)'; ctx.font = this.font('700', 13);
    ctx.fillText(T('Eight planets, in both orders.', 'Acht planeten, in allebei de volgordes.'), this.w / 2, this.h * 0.24 + 26);

    // a parade of all eight at their real relative sizes, rings and labels given their own room
    const order = sunOrder(BODIES);
    const gap = 6;
    let maxR = clamp(this.w / 13, 12, 90);
    const widths = (mr: number): number[] => order.map(b => Math.max(this.halfWidth(b, radiusFor(b, mr)) * 2 + gap, 40));
    while (maxR > 8 && widths(maxR).reduce((s, x) => s + x, 0) > this.w - 16) maxR -= 1;
    const ws = widths(maxR);
    let x = (this.w - ws.reduce((s, v) => s + v, 0)) / 2;
    order.forEach((b, i) => {
      const rr = radiusFor(b, maxR);
      const cx = x + ws[i] / 2;
      drawBody(ctx, b, cx, this.h * 0.5, rr, this.dpr);
      ctx.fillStyle = 'rgba(226,236,255,0.8)'; ctx.font = this.font('800', 8.5);
      ctx.fillText(nameOf(b), cx, this.h * 0.5 + maxR + 18 * this.u(), ws[i] - 2);
      x += ws[i];
    });

    const u = this.u(), w = 200 * u, h = 48 * u, bx = this.w / 2 - w / 2, by = this.h * 0.68;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.roundRect(bx, by, w, h, h / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#eaf2ff'; ctx.font = this.font('800', 15);
    ctx.fillText(T('Go round again', 'Nog een rondje'), this.w / 2, by + h * 0.63);
    this.hits.push({ id: 'again', x: bx, y: by, w, h });
    ctx.fillStyle = 'rgba(200,214,240,0.6)'; ctx.font = this.font('700', 11);
    ctx.fillText(T('Or go and meet them one at a time.', 'Of ga ze een voor een ontmoeten.'), this.w / 2, by - 14 * u);

    // the photographs are somebody's work, even when they are free to use
    ctx.fillStyle = 'rgba(200,214,240,0.45)'; ctx.font = this.font('700', 9);
    ctx.fillText(T('Photographs:', 'Foto’s:') + ' NASA, JPL-Caltech, ESA/Hubble, Cassini, Voyager, Apollo', this.w / 2, by + h + 26 * u, this.w - 24);
    const shown = [...new Set(Object.values(CREDITS))].slice(0, 3).join(' · ');
    ctx.fillText(shown, this.w / 2, by + h + 40 * u, this.w - 24);
  }
}
