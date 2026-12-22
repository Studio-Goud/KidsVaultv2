/**
 * Wereldatlas - the map, in Suri.
 *
 * A drawn map and pieces you drag onto it. Pick up Friesland, put it down where Friesland is, and
 * it clicks home; put it on Drenthe and it springs back, Friesland lights up where it really was,
 * and a line appears that is worth knowing. That is the whole game, nine times over, and the nine
 * work outward from where a Dutch child is standing: the provinces, the water, the cities, the
 * neighbours, Europe, its capitals, the continents and oceans, the world, the flags.
 *
 * Three things it does deliberately:
 *  - the piece is carried at the map's own scale. Once it is off the tray it is exactly as big as
 *    the hole it is going into, so a child can see it nestle in rather than guess;
 *  - a wrong drop is never a dead end. The map explains itself and then puts the piece home by
 *    itself, so nobody is ever stuck on a shape they do not know. The stars count only what went
 *    home first time, before the map showed you;
 *  - a continent or a country offers "welke dieren wonen hier?", which opens the animal book at
 *    that part of the world. The atlas and the animal book are two halves of the same shelf.
 */

import { clamp, TAU, type Vec } from '../../util/math';
import { GUIDE_KEEP, safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import {
  bleedEdges, breathe, chunkyButton, drawStar, easeOutBack, easeOutCubic, glassPanel, handCursor,
  heading, hexA, outlinedText, Particles, roundRectPath, shade, Shake, vignette,
} from '../../render/look';
import {
  anchorOf, capitalOf, factOf, fit, nameOf, pointInRings, project, spanOf, unproject, NL_WATERS, PROVINCES,
  type Box, type Feature, type View,
} from './geo';
import {
  boardFor, dropTarget, isRight, levelsFor, nextLevel, outlinable, pieceKindFor, poolFor, rngFor,
  runFor, SEA_OFF, SEA_STORM, starsFor, teachLine, VIEWS, windowFor, type Level,
} from './model';
import {
  drawDesk, drawFlag, drawFlow, drawGraticule, drawHeightMap, drawLine, drawLineAt, drawPieceAt, drawPin,
  drawSatellite, drawSea, drawShape, scaleToFit, INK, SEA,
} from './paint';
import { atlassfx } from './atlassfx';
import { US_INSETS } from './us';
import { U } from '../../util/units';
import { NL, T } from '../../util/lang';
import { forgetLine, sayRecorded, speakLine, speaksHere } from '../../platform/voice';

type Ctx = CanvasRenderingContext2D;
type Phase = 'levels' | 'explore' | 'play' | 'won';

/** The two paths that are dykes rather than water: drawn as a wall, not as something that flows. */
const DYKES = new Set(['afsluitdijk', 'deltawerken']);
const flows = (f: Feature): boolean => !!f.path?.length && !DYKES.has(f.id);

const levelName = (l: Level): string => (NL() ? l.nameNl : l.name);
const saveKey = (l: Level): string => `atlas:${l.id}`;

interface Hit { id: string; x: number; y: number; w: number; h: number }
interface Rect { x: number; y: number; w: number; h: number }

interface Layout {
  /** the whole area the map may use */
  area: Rect;
  /** the map itself, fitted inside that area */
  board: Box;
  prompt: Rect;
  hand: Rect;
  /** where the fact card and the correction go */
  card: Rect;
  wide: boolean;
  /** the whole map small, when the board shows a part of it */
  locator: Box | null;
}

/** How long the fact card stays up after a right answer, and after a wrong one. */
const RIGHT_FOR = 4;
const WRONG_FOR = 6.5;

interface Flight { from: Vec; to: Vec; t: number; dur: number; into: boolean }

/** How long the outline a city pin lies in stays lit when the pin comes into the hand, in seconds. */
const REGION_FOR = 2.6;

/** What the round back and home buttons take of the top right corner, in CSS pixels (style.css). */
const CORNER = 112;

/** How high the small map of the whole is, above a board that shows a part of it. */
const LOCATOR_H = 58;

export class Atlas {
  private ctx: Ctx;
  private dpr = 1;
  private w = 0;
  private h = 0;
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
  private levelIndex = 0;
  private level: Level = levelsFor(NL())[0];
  private attempt = 0;
  private queue: Feature[] = [];
  private placed: Feature[] = [];
  private round = 0;
  private firstTry = 0;
  private tried = false;
  private streak = 0;
  private earned = 0;

  /** the finger, in screen pixels, while a piece is being carried */
  private drag: Vec | null = null;
  /** 0 in the tray, 1 out on the map: how far the piece has been lifted */
  private lift = 0;
  private flight: Flight | null = null;

  private fb: 'none' | 'right' | 'wrong' = 'none';
  private fbT = 0;
  /** what the child hit instead, for the correction */
  private missed: Feature | null = null;
  /** the feature the map is pointing at right now */
  private shown: Feature | null = null;
  private showT = 0;

  /** the part of the map on a tall screen (`windowFor`), sliding to the next; null is all of it */
  private cam: View | null = null;

  /** where `cam` is sliding to, and which level, go and screen it was set for */
  private camTo: View | null = null;
  private camFor = '';

  /** in the look-first round, which place Ruth is telling about */
  private exploreAt = 0;
  /** when the hint was asked for, so the map can glow round the right part of it for a while */
  private hintT = 0;
  /**
   * The province or state a city pin belongs in, lit for a moment when that pin comes into the
   * hand. A city piece is only a word on a pin - "Middelburg" - and a child who cannot read it has
   * nothing else to go on; the outline it lies in is the picture that word stands for.
   */
  private region: Feature | null = null;
  private regionT = 0;
  /** whether the photograph was under the map this frame: pieces are then glass, not paint */
  private sat = false;

  /** the sea level outside the dykes, in metres, or null for dykes on */
  private sea: number | null = null;

  private hits: Hit[] = [];
  private held: string | null = null;
  private ps = new Particles();
  private shake = new Shake();
  private pop = 0;
  private note = '';
  private noteT = 0;
  /** where a name has already been written this frame, so the next one can step out of its way */
  private labels: Rect[] = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', e => this.onUp(e));
    canvas.addEventListener('pointercancel', () => { this.drag = null; this.held = null; });
    (window as unknown as { __atlas?: Atlas }).__atlas = this;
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

  destroy(): void { cancelAnimationFrame(this.raf); }

  canBack(): boolean { return this.phase !== 'levels'; }
  back(): void { this.phase = 'levels'; this.pop = 0; this.drag = null; this.flight = null; }

  // ---------------------------------------------------------------- driving it from outside

  debugState(): Record<string, unknown> {
    const L = this.layout();
    const piece = this.piece();
    const view = this.view();
    const home = piece ? project(anchorOf(piece), view, L.board) : null;
    return {
      phase: this.phase,
      level: this.level.id,
      levelIndex: this.levelIndex,
      round: this.round,
      rounds: this.level.rounds,
      piece: piece ? piece.id : null,
      pieceName: piece ? nameOf(piece, NL()) : null,
      /** the middle of the piece in the tray: where a drag has to start */
      handAt: piece ? { x: Math.round(L.hand.x + L.hand.w / 2), y: Math.round(L.hand.y + L.hand.h / 2) } : null,
      /** and where it belongs on the map: where a correct drag has to end */
      homeAt: home ? { x: Math.round(home.x), y: Math.round(home.y) } : null,
      placed: this.placed.map(f => f.id),
      remaining: this.queue.length,
      feedback: this.fb,
      /** what the finger landed on instead, after a wrong drop */
      missed: this.missed?.id ?? null,
      firstTry: this.firstTry,
      streak: this.streak,
      stars: this.earned,
      sea: this.sea,
      outlines: save.atlas.outlines,
      /** every place this level can be asked about, at its spot on the screen */
      explore: this.phase === 'explore' ? poolFor(this.level)[this.exploreAt]?.id ?? null : null,
      satellite: this.sat,
      targets: this.phase === 'play' || this.phase === 'explore' ? poolFor(this.level).map(f => {
        const q = project(anchorOf(f), view, L.board);
        return { id: f.id, x: Math.round(q.x), y: Math.round(q.y) };
      }) : [],
      window: this.cam ? { lon0: this.cam.lon0, lon1: this.cam.lon1 } : null,
      board: { x: Math.round(L.board.x), y: Math.round(L.board.y), w: Math.round(L.board.w), h: Math.round(L.board.h) },
      buttons: this.hits.map(b => ({ id: b.id, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) })),
    };
  }

  /** Press a button by name: the same path a tap takes, without having to aim. */
  tap(id: string): boolean {
    if (id === 'back') { this.back(); return true; }
    if (!this.hits.some(b => b.id === id)) return false;
    this.press(id);
    return true;
  }

  // ---------------------------------------------------------------- layout

  private u(): number { return uiScale(this.w, this.h); }

  private resize(): void {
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

  private font(weight: string, size: number): string {
    return `${weight} ${Math.round(size * this.u())}px Nunito, system-ui, sans-serif`;
  }

  /**
   * Where everything goes.
   *
   * Upright: the name of the thing at the top, the map in the middle taking everything it can, the
   * piece in a tray along the bottom where a thumb reaches it. Turned on its side there is no
   * height for three bands, so the map takes the left and the name, the piece and whatever the
   * game has to say stack down the right.
   */
  private layout(): Layout {
    const u = this.u(), w = this.w, h = this.h;
    const pad = 13 * u;
    const wide = w > h * 1.25;
    const top = 58 * u;
    const view = this.view();

    if (wide) {
      // Turned on its side, the column beside the map takes whatever the map does not want. A map
      // of the Netherlands is tall and narrow and leaves half the width over; a map of the world
      // is a letterbox and leaves none. Handing the difference to the column is the difference
      // between a fact on four cramped lines and a fact on two.
      const areaH = h - top - 16 * u;
      const aspect = ((view.lon1 - view.lon0) * view.kx) / (view.lat1 - view.lat0);
      const wants = Math.min(areaH * aspect, w * 0.62);
      const colW = clamp(w - wants - pad * 3, 240 * u, 420 * u);
      const colX = w - colW - pad;
      const area: Rect = { x: pad, y: top, w: colX - pad * 2, h: areaH };
      const prompt: Rect = { x: colX, y: top, w: colW, h: 48 * u };
      const handH = Math.min(150 * u, Math.max(84 * u, (h - top - 48 * u - 40 * u) * 0.5));
      const hand: Rect = { x: colX, y: prompt.y + prompt.h + 8 * u, w: colW, h: handH };
      const card: Rect = {
        x: colX, y: hand.y + hand.h + 8 * u, w: colW,
        h: Math.max(84 * u, h - (hand.y + hand.h + 8 * u) - 14 * u),
      };
      return { area, board: this.boardBox(area, view), prompt, hand, card, wide, locator: null };
    }

    // Upright, the three bands under the map are all reserved whether or not there is anything in
    // them, the way the clock reserves its strip: a card that appeared over the bottom of the map
    // would hide Zeeland and Limburg at the very moment a child was looking for them.
    const prompt: Rect = { x: pad, y: top, w: w - pad * 2, h: 44 * u };
    const handH = Math.min(104 * u, Math.max(76 * u, h * 0.18));
    const cardH = 88 * u;
    const hand: Rect = { x: pad, y: h - 16 * u - handH, w: w - pad * 2, h: handH };
    const card: Rect = { x: pad, y: hand.y - cardH - 6 * u, w: w - pad * 2, h: cardH };
    const area: Rect = {
      x: pad, y: prompt.y + prompt.h + 6 * u, w: w - pad * 2,
      h: card.y - (prompt.y + prompt.h) - 12 * u,
    };
    if (!this.cam) return { area, board: this.boardBox(area, view), prompt, hand, card, wide, locator: null };
    const room = this.windowRoom(area);
    const strip: Rect = { x: area.x, y: area.y, w: area.w, h: LOCATOR_H * u };
    return {
      area: room, board: this.boardBox(room, view), prompt, hand, card, wide,
      locator: this.boardBox(strip, VIEWS[this.level.board]),
    };
  }

  /** What is on the board: the whole map, or on a tall screen the part `cam` is looking at. */
  private view(): View { return this.cam ?? VIEWS[this.level.board]; }

  /** What is left of the map's room under the small map of the whole. */
  private windowRoom(area: Rect): Rect {
    const used = (LOCATOR_H + 8) * this.u();
    return { ...area, y: area.y + used, h: area.h - used };
  }

  /**
   * Keep the board looking at the part of the map the piece in the hand belongs in. It waits while
   * the map is still telling about the last piece, so the place being told about does not slide
   * away; and it slides rather than jumps, because the sliding is what says the two parts are one
   * country. A new level or a turned phone is not a place to slide from, so there it jumps.
   */
  private aim(dt: number): void {
    if (this.camFor !== this.camKey()) { this.cam = null; this.camTo = null; }
    const { area, wide } = this.layoutWhole();
    const room = this.windowRoom(area);
    const f = this.phase === 'explore' || this.fb !== 'none' ? this.shown : this.piece();
    const to = wide || room.h <= 0 ? null : windowFor(this.level, f, room.w / room.h, this.camTo);
    this.camTo = to;
    if (!to || !this.cam) { this.cam = to; this.camFor = this.camKey(); return; }
    const k = 1 - Math.exp(-dt * 9);
    const near = Math.abs(to.lon0 - this.cam.lon0) + Math.abs(to.lon1 - this.cam.lon1) < 0.02;
    this.cam = near ? to : {
      ...to,
      lon0: this.cam.lon0 + (to.lon0 - this.cam.lon0) * k,
      lon1: this.cam.lon1 + (to.lon1 - this.cam.lon1) * k,
    };
  }

  private camKey(): string { return `${this.level.id}:${this.attempt}:${this.w}x${this.h}`; }

  /** The layout as it is with the whole map on the board, which is what decides if a part is better. */
  private layoutWhole(): Layout {
    const cam = this.cam;
    this.cam = null;
    const L = this.layout();
    this.cam = cam;
    return L;
  }

  /** The map, fitted into the room it has, so the sea is exactly the shape of the world shown. */
  private boardBox(area: Rect, view: { lon0: number; lon1: number; lat0: number; lat1: number; kx: number }): Box {
    const f = fit(view, area);
    return {
      x: f.x, y: f.y,
      w: (view.lon1 - view.lon0) * view.kx * f.s,
      h: (view.lat1 - view.lat0) * f.s,
    };
  }

  // ---------------------------------------------------------------- the run of a level

  private unlocked(i: number): boolean {
    return i === 0 || levelProgress(saveKey(levelsFor(NL())[i - 1])).completed;
  }

  private start(i: number): void {
    const ladder = levelsFor(NL());
    this.levelIndex = clamp(i, 0, ladder.length - 1);
    this.level = ladder[this.levelIndex];
    this.attempt++;
    this.queue = runFor(this.level, rngFor(this.level, this.attempt));
    this.placed = [];
    this.round = 0;
    this.firstTry = 0;
    this.tried = false;
    this.streak = 0;
    this.earned = 0;
    this.fb = 'none';
    this.fbT = 0;
    this.missed = null;
    this.shown = null;
    this.drag = null;
    this.flight = null;
    this.lift = 0;
    this.sea = null;
    this.ps.clear();
    this.pop = 0;
    this.hintT = 0;
    // Every level opens by looking before it asks. The owner's point was that a child was left to
    // guess where a stretch of river went without anyone ever having shown them the map, so
    // Ruth first walks through every place in the level with its name and what is worth knowing
    // about it, and the puzzle comes after. A child who already knows presses Puzzelen.
    this.exploreAt = 0;
    // On a page that does not speak, the look round is ten to forty-seven cards of reading. A
    // child goes straight to the puzzle instead, and the eye at the top brings the look round back
    // for whoever wants it.
    if (!speaksHere()) { this.startPuzzle(); return; }
    this.phase = 'explore';
    this.tellAbout(poolFor(this.level)[0], true);
  }

  /** The outline that is lit for this piece, if it is the one the light was meant for. */
  private regionOf(p: Feature | null): Feature | null {
    return p && this.region && p.at && this.region.rings && pointInRings(p.at, this.region.rings) ? this.region : null;
  }

  /** Light the outline a city pin lies in, if the piece now in the hand is one. */
  private showRegion(): void {
    const p = this.piece();
    this.region = null;
    this.regionT = 0;
    if (!p?.at || this.phase !== 'play') return;
    const home = boardFor(this.level).find(f => f.rings?.length && pointInRings(p.at!, f.rings));
    if (home) { this.region = home; this.regionT = REGION_FOR; }
  }

  /** The puzzle itself, after the look round. */
  private startPuzzle(): void {
    this.phase = 'play';
    this.shown = null;
    this.showT = 0;
    this.say(NL() ? this.level.hintNl : this.level.hint, 6);
    this.showRegion();
  }

  /**
   * Say one place out loud: its name, its capital where the level is about capitals, and its fact.
   * Each of those is a whole sentence Ruth recorded on its own, played back to back.
   */
  private tellAbout(f: Feature | undefined, first = false): void {
    if (!f) return;
    const nl = NL();
    const lines: string[] = [];
    if (first) lines.push(T('First we look together. Tap a place on the map, or Next.', 'Eerst kijken we samen. Tik op een plek op de kaart, of op Volgende.'));
    lines.push(nameOf(f, nl));
    if (this.level.piece === 'name' && f.capNl) lines.push(capitalOf(f, nl));
    lines.push(factOf(f, nl));
    this.note = lines.join(' ');
    this.noteT = 0;
    this.shown = f;
    this.showT = 0;
    if (!sayRecorded(lines)) { forgetLine(); speakLine(lines.join(' ')); }
  }

  /** The last thing the game said, so the guide in the corner can say it again. */
  spoken(): string { return this.note; }

  private say(text: string, secs = 3.5): void {
    this.note = text;
    this.noteT = secs;
    // audio-first: the note is the game's instruction, so it is heard as well as read.
    // Today that is the machine's own voice; a recording slots in without touching this.
    speakLine(text);
  }

  private piece(): Feature | null { return this.queue[0] ?? null; }

  /** The piece is home. Take it off the queue, and end the level when the queue runs out. */
  private settle(): void {
    const p = this.queue.shift();
    if (p) this.placed.push(p);
    this.round = this.placed.length;
    this.tried = false;
    this.showRegion();
    if (!this.queue.length) {
      this.earned = starsFor(this.firstTry, this.level.rounds);
      recordLevelResult(saveKey(this.level), this.firstTry, this.earned, true);
      save.coins = Math.max(0, Math.round(save.coins + 10 + this.earned * 10));
      persist();
      this.phase = 'won';
      this.pop = 0;
      atlassfx.complete();
    }
  }

  /** Send the piece flying from where it is to where it belongs, and settle it when it lands. */
  private flyHome(from: Vec): void {
    const p = this.piece();
    if (!p) return;
    const L = this.layout();
    const to = project(anchorOf(p), this.view(), L.board);
    this.flight = { from, to, t: 0, dur: 0.34, into: true };
    this.drag = null;
  }

  private drop(at: Vec): void {
    const p = this.piece();
    if (!p || this.fb === 'wrong') return;
    const L = this.layout();
    const world = unproject(at.x, at.y, this.view(), L.board);
    if (isRight(this.level, p, world)) {
      if (!this.tried) { this.firstTry++; this.streak++; }
      this.fb = 'right';
      this.fbT = RIGHT_FOR;
      // no amber outline on a right drop: the piece has just taken its own colour and its name,
      // and the mark the map uses to correct you should never appear when you were correct
      this.shown = p;
      this.showT = 0;
      this.missed = null;
      atlassfx.snap(this.streak);
      this.note = `${nameOf(p, NL())}. ${factOf(p, NL())}`;
      this.noteT = 0;
      this.sayPlace(p);
      const home = project(anchorOf(p), this.view(), L.board);
      this.ps.spawn('spark', home.x, home.y, 14, {
        colour: '#ffd873', speed: 200, size: 7 * this.u(), max: 0.8, spread: TAU,
      });
      this.ps.spawn('ring', home.x, home.y, 2, {
        colour: 'rgba(120, 220, 160, 0.9)', speed: 0, size: 26 * this.u(), max: 0.7,
      });
      this.flyHome(at);
      return;
    }
    // wrong: back to the tray, and the map says where it really was
    this.tried = true;
    this.streak = 0;
    this.fb = 'wrong';
    this.fbT = WRONG_FOR;
    this.missed = dropTarget(this.level, world);
    if (this.missed?.id === p.id) this.missed = null;
    this.shown = p;
    this.showT = WRONG_FOR;
    this.shake.add(0.45);
    atlassfx.miss();
    // the correction is heard as well as shown: where it really was, and why it is worth knowing.
    // And it is what Suri says again when tapped - he used to repeat the line from before the drop.
    this.note = `${teachLine(p, this.missed, NL())} ${factOf(p, NL())}`;
    this.noteT = 0;
    this.sayPlace(p);
    this.flight = {
      from: at,
      to: { x: L.hand.x + L.hand.w / 2, y: L.hand.y + L.hand.h / 2 },
      t: 0, dur: 0.32, into: false,
    };
    this.drag = null;
  }

  /** A place's name and its fact, out loud, from Ruth's recordings where she has them. */
  private sayPlace(f: Feature): void {
    const nl = NL();
    const lines = [nameOf(f, nl), factOf(f, nl)];
    if (!sayRecorded(lines)) { forgetLine(); speakLine(lines.join(' ')); }
  }

  /** The way on from a correction: the piece goes home by itself, so nobody can get stuck. */
  private carryOn(): void {
    if (this.fb !== 'wrong') return;
    const L = this.layout();
    this.fb = 'none';
    this.fbT = 0;
    this.showT = 0.9;
    atlassfx.slide();
    this.flyHome({ x: L.hand.x + L.hand.w / 2, y: L.hand.y + L.hand.h / 2 });
  }

  private update(dt: number): void {
    this.noteT = Math.max(0, this.noteT - dt);
    this.showT = Math.max(0, this.showT - dt);
    this.hintT = Math.max(0, this.hintT - dt);
    this.regionT = Math.max(0, this.regionT - dt);
    this.ps.update(dt);
    this.shake.update(dt);
    this.pop = Math.min(1, this.pop + dt * 2.8);
    this.aim(dt);
    this.lift = clamp(this.lift + (this.drag || this.flight ? 1 : -1) * dt * 6, 0, 1);
    if (this.flight) {
      this.flight.t += dt;
      if (this.flight.t >= this.flight.dur) {
        const into = this.flight.into;
        this.flight = null;
        if (into) this.settle();
      }
    }
    if (this.phase !== 'play') return;
    if (this.fb === 'right') {
      this.fbT -= dt;
      if (this.fbT <= 0) this.fb = 'none';
    } else if (this.fb === 'wrong') {
      this.fbT -= dt;
      if (this.fbT <= 0) this.carryOn();
    }
  }

  // ---------------------------------------------------------------- input

  private at(e: PointerEvent): Vec {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left - this.sl, y: e.clientY - r.top - this.st };
  }

  private hitAt(p: Vec): string | null {
    for (let i = this.hits.length - 1; i >= 0; i--) {
      const h = this.hits[i];
      if (p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h) return h.id;
    }
    return null;
  }

  private onDown(e: PointerEvent): void {
    unlockAudio();
    const p = this.at(e);
    const hit = this.hitAt(p);
    if (hit) { this.held = hit; this.press(hit); return; }
    if (this.phase === 'explore') {
      // in the look round the map itself is the thing to press: a place tapped is a place told
      const L = this.layout();
      const b = L.board;
      if (p.x < b.x || p.x > b.x + b.w || p.y < b.y || p.y > b.y + b.h) return;
      const f = dropTarget(this.level, unproject(p.x, p.y, this.view(), b));
      const i = f ? poolFor(this.level).findIndex(g => g.id === f.id) : -1;
      if (i < 0) return;
      atlassfx.tap();
      this.exploreAt = i;
      this.tellAbout(f!);
      return;
    }
    if (this.phase !== 'play' || this.fb === 'wrong' || this.flight) return;
    // anywhere in the tray picks the piece up, and so does the piece itself wherever it has got to
    const L = this.layout();
    const inHand = p.x >= L.hand.x && p.x <= L.hand.x + L.hand.w
      && p.y >= L.hand.y && p.y <= L.hand.y + L.hand.h;
    if (!inHand) return;
    if (!this.piece()) return;
    // the card after a right drop is a bonus, not a wait: touching the tray takes it away
    if (this.fb === 'right') { this.fb = 'none'; this.fbT = 0; }
    this.drag = p;
    atlassfx.lift();
  }

  private onMove(e: PointerEvent): void {
    if (!this.drag) return;
    this.drag = this.at(e);
  }

  private onUp(e: PointerEvent): void {
    this.held = null;
    if (!this.drag) return;
    const at = this.at(e);
    const L = this.layout();
    const u = this.u();
    this.drag = null;
    // Only a drop on the map is an answer. Let go anywhere else - back in the tray, on the card,
    // out on the desk - and the piece simply goes back, with nothing gained and nothing lost.
    // (This used to ask whether the finger was below the tray's top edge, which is the same thing
    // upright and quite wrong on a phone turned sideways, where the tray is off to the right and
    // most of the map is below its top edge.)
    const b = L.board;
    const onMap = at.x >= b.x - 8 * u && at.x <= b.x + b.w + 8 * u
      && at.y >= b.y - 8 * u && at.y <= b.y + b.h + 8 * u;
    if (!onMap) { atlassfx.slide(); return; }
    this.drop(at);
  }

  private press(id: string): void {
    if (id.startsWith('level:')) {
      const i = Number(id.slice(6));
      if (this.unlocked(i)) { atlassfx.tap(); this.start(i); } else atlassfx.miss();
      return;
    }
    if (id === 'levels') { atlassfx.tap(); this.back(); return; }
    if (id === 'outlines') {
      save.atlas.outlines = !save.atlas.outlines;
      persist();
      atlassfx.tap();
      this.say(save.atlas.outlines
        ? T('The empty places are outlined.', 'De lege plekken staan nu omlijnd.')
        : T('Outlines off. Now you have to know.', 'Omlijning uit. Nu moet je het weten.'), 2.4);
      return;
    }
    if (id === 'dykes') {
      atlassfx.tap();
      if (this.sea == null) { this.sea = SEA_OFF; atlassfx.flood(); this.say(T(
        'No dykes, ordinary sea. A quarter of the country is already under.',
        'Geen dijken, gewone zee. Een kwart van het land staat al onder water.'), 5); } else if (this.sea === SEA_OFF) {
        this.sea = SEA_STORM;
        atlassfx.flood();
        this.say(T(U('And now a storm surge, five meters, as in 1953.', 'And now a storm surge, sixteen feet, as in 1953.'),
          'En nu stormvloed, vijf meter, zoals in 1953.'), 5);
      } else { this.sea = null; atlassfx.drain(); this.say(T('Dykes back on.', 'Dijken weer aan.'), 2.4); }
      return;
    }
    if (id === 'go') { this.carryOn(); return; }
    if (id === 'explore:next' || id === 'explore:prev') {
      const pool = poolFor(this.level);
      atlassfx.tap();
      this.exploreAt = (this.exploreAt + (id === 'explore:next' ? 1 : pool.length - 1)) % pool.length;
      this.tellAbout(pool[this.exploreAt]);
      return;
    }
    if (id === 'explore:play') { atlassfx.tap(); this.startPuzzle(); return; }
    if (id === 'explore:again') { atlassfx.tap(); this.phase = 'explore'; this.tellAbout(poolFor(this.level)[this.exploreAt]); return; }
    if (id === 'hint') {
      // A hint that explains rather than points: the fact about the place is said again, which
      // nearly always says where it is (in the north, on the border, where three countries meet),
      // and a wide soft glow lies over the part of the map it is in - a region, not the spot.
      // The piece no longer counts as first time, the same as after a wrong drop.
      const f = this.piece();
      if (!f) return;
      atlassfx.tap();
      this.tried = true;
      this.hintT = 6;
      const nl = NL();
      const lines = [nameOf(f, nl), factOf(f, nl)];
      this.note = factOf(f, nl);
      this.noteT = 6;
      if (!sayRecorded(lines)) { forgetLine(); speakLine(lines.join(' ')); }
      return;
    }
    if (id === 'retry') { atlassfx.tap(); this.start(this.levelIndex); return; }
    if (id === 'next') { atlassfx.tap(); this.start(Math.min(levelsFor(NL()).length - 1, this.levelIndex + 1)); return; }
    if (id.startsWith('animals:')) {
      atlassfx.tap();
      // the animal book opens at this part of the world: `animals.html#af` is Africa
      window.location.href = `./animals.html#${id.slice(8)}`;
    }
  }

  // ---------------------------------------------------------------- drawing

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    drawDesk(ctx, this.w, this.h);
    if (this.phase === 'levels') { this.drawLevels(); return; }
    ctx.save();
    this.shake.apply(ctx, 6 * this.u());
    this.drawPlay();
    ctx.restore();
    vignette(ctx, this.w, this.h, 0.16);
    this.drawChrome();
    if (this.phase === 'won') this.drawEnd();
  }

  private drawPlay(): void {
    const ctx = this.ctx, u = this.u();
    const L = this.layout();
    const view = this.view();
    const piece = this.piece();

    this.labels = [];

    // ---- the map: the earth from space where the picture has loaded, the painted sea until then
    this.sat = drawSatellite(ctx, this.level.board, view, L.board, this.t);
    if (!this.sat) {
      drawSea(ctx, L.board, Math.min(L.board.w, L.board.h) * 0.04);
      drawGraticule(ctx, view, L.board, { world: 30, eu: 10, na: 10, us: 5 }[this.level.board as string] ?? 1);
    }

    const board = boardFor(this.level);
    const pool = poolFor(this.level);
    const exploring = this.phase === 'explore';
    // in the look round everything is on the map already, named, the way an atlas is
    const home = exploring ? pool : this.placed;
    const placedIds = new Set(home.map(f => f.id));

    // everything from here to the end of the map is cut to the sea, because a coarse outline runs
    // off the edge of the window it is drawn in - Germany reaches past a map of the neighbours,
    // Russia past a map of Europe - and a country spilling onto the desk is not a map
    ctx.save();
    roundRectPath(ctx, L.board.x, L.board.y, L.board.w, L.board.h,
      Math.min(L.board.w, L.board.h) * 0.04);
    ctx.clip();

    if (this.level.dykes && (this.sea != null || !this.sat)) {
      drawHeightMap(ctx, view, L.board, this.sea, PROVINCES.flatMap(p => p.rings ?? []));
      for (const f of board) {
        drawShape(ctx, f.rings ?? [], view, L.board, { stroke: 'rgba(255,255,255,0.65)', width: 1 });
      }
    } else if (this.level.dykes || this.sat) {
      // on the photograph the land is already there: an outline is all a border needs, and a
      // piece that is home is tinted glass over the real ground rather than paint over it
      for (const f of board) {
        const done = placedIds.has(f.id) && !this.level.dykes;
        drawShape(ctx, f.rings ?? [], view, L.board, {
          fill: done ? hexA(f.tone, 0.42) : undefined,
          stroke: 'rgba(255,255,255,0.8)',
          width: 1.1,
        });
      }
    } else {
      for (const f of board) {
        const done = placedIds.has(f.id);
        drawShape(ctx, f.rings ?? [], view, L.board, {
          fill: done ? shade(f.tone, 0.1) : '#d9cfae',
          stroke: 'rgba(255,255,255,0.72)',
          width: 1.2,
        });
      }
      // The IJsselmeer is the hole in the outline of the country, and without it the Netherlands
      // is a lump rather than a shape you would recognise. It is drawn on every map of the
      // Netherlands except the one where finding the water is the game itself.
      if (this.level.board === 'nl' && !this.level.dykes && this.sat) {
        // on the photograph the IJsselmeer is summer-green with algae and reads as a field, so it
        // gets a wash of water over it: the hole in the country has to look like water to be one
        const lake = NL_WATERS.find(f => f.id === 'ijsselmeer');
        if (lake?.rings) drawShape(ctx, lake.rings, view, L.board, { fill: 'rgba(40, 110, 160, 0.55)' });
      }
      if (this.level.board === 'nl' && !this.level.dykes && !this.sat) {
        const lake = NL_WATERS.find(f => f.id === 'ijsselmeer');
        if (lake?.rings) {
          drawShape(ctx, lake.rings, view, L.board, {
            fill: SEA, stroke: 'rgba(255,255,255,0.6)', width: 1,
          });
        }
      }
    }

    // Alaska and Hawaii are not really in the corner: a frame round each says they were moved
    // there, the way a school map of the United States does it
    if (this.level.board === 'us') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 4]);
      for (const b of US_INSETS) {
        const a = project([b.lon0, b.lat1], view, L.board), z = project([b.lon1, b.lat0], view, L.board);
        roundRectPath(ctx, a.x, a.y, z.x - a.x, z.y - a.y, 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // the empty places, outlined, for a child still finding the holes
    if (!exploring && save.atlas.outlines && outlinable(this.level)) {
      for (const f of pool) {
        if (placedIds.has(f.id) || f.id === piece?.id) continue;
        if (f.rings?.length && this.level.piece === 'shape' && f.kind !== 'ocean') {
          drawShape(ctx, f.rings, view, L.board, {
            stroke: 'rgba(30, 70, 95, 0.3)', width: 1.2, dash: [4, 4],
          });
        } else if (f.at) {
          const q = project(f.at, view, L.board);
          ctx.save();
          ctx.strokeStyle = 'rgba(30, 70, 95, 0.32)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([3, 3]);
          ctx.beginPath(); ctx.arc(q.x, q.y, 5 * u, 0, TAU); ctx.stroke();
          ctx.restore();
        }
      }
    }

    // ---- what is already home
    for (const f of home) this.drawPlaced(f, view, L.board);
    // every name after every shape: Limburg goes down after Noord-Brabant and would otherwise
    // cover the tail of its neighbour's label
    // (the one being told about is named by the light on it instead, further down)
    if (exploring && this.shown) this.labels.push(this.pointedSpot(this.shown, view, L.board));
    for (const f of home) if (!(exploring && f === this.shown)) this.drawPlacedLabel(f, view, L.board);

    // ---- the hint: a soft light over the part of the map the piece is in, never on the spot
    if (this.phase === 'play' && this.hintT > 0 && piece) this.drawHintGlow(piece, view, L.board);
    if (this.phase === 'play' && this.regionT > 0 && this.region?.rings && this.region === this.regionOf(piece)) {
      const k = clamp(this.regionT, 0, 1) * (0.7 + 0.3 * breathe(this.t, 4));
      drawShape(ctx, this.region.rings, view, L.board, {
        fill: `rgba(255, 224, 138, ${0.32 * k})`, stroke: `rgba(232, 160, 32, ${0.9 * k})`, width: 2.4,
      });
    }

    // ---- the one the map is pointing at, after a wrong drop
    if (this.shown && (this.showT > 0 || exploring)) this.drawPointedAt(this.shown, view, L.board);
    if (this.fb === 'wrong' && this.missed) {
      drawShape(ctx, this.missed.rings ?? [], view, L.board, {
        stroke: '#c0512f', width: 2, dash: [5, 4],
      });
    }
    this.ps.draw(ctx);
    ctx.restore();

    if (L.locator) this.drawLocator(L.locator, board, placedIds);

    if (exploring) { this.drawExplore(L); return; }

    // ---- the tray, the piece, and the piece under the finger
    this.drawPrompt(L.prompt, piece);
    this.drawHand(L.hand, piece);
    if (piece) this.drawCarried(piece, L, view);

    // ---- whatever the game has to say
    if (this.fb === 'wrong') this.drawTeach(L.card);
    else if (this.fb === 'right' && this.shown) this.drawFactCard(L.card, this.shown, true);
    else if (this.noteT > 0) this.drawNote(L.card);

  }

  /** The whole map small above the board, with a frame round the part the board is showing. */
  private drawLocator(box: Box, board: Feature[], done: Set<string>): void {
    const ctx = this.ctx, u = this.u();
    const all = VIEWS[this.level.board], now = this.view();
    drawSea(ctx, box, 5 * u);
    ctx.save();
    roundRectPath(ctx, box.x, box.y, box.w, box.h, 5 * u);
    ctx.clip();
    const shapes = this.level.board === 'us' ? board : [...board, ...this.placed];
    for (const f of shapes) {
      drawShape(ctx, f.rings ?? [], all, box, {
        fill: done.has(f.id) ? f.tone : '#d9cfae', stroke: 'rgba(255,255,255,0.6)', width: 0.5,
      });
    }
    const a = project([now.lon0, now.lat1], all, box), z = project([now.lon1, now.lat0], all, box);
    ctx.fillStyle = 'rgba(18,48,71,0.28)';
    ctx.fillRect(box.x, box.y, a.x - box.x, box.h);
    ctx.fillRect(z.x, box.y, box.x + box.w - z.x, box.h);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = '#e8a020';
    ctx.lineWidth = 2.4 * u;
    roundRectPath(ctx, a.x, a.y, z.x - a.x, z.y - a.y, 5 * u);
    ctx.stroke();
    ctx.restore();
  }

  /** A piece that is home: filled in its own colour, with its name across it. */
  private drawPlaced(f: Feature, view: typeof VIEWS['nl'], box: Box): void {
    const ctx = this.ctx, u = this.u();
    // an ocean is not filled in: its outline is only a region to aim at, and what has been learnt
    // is that the name goes there
    if (f.rings?.length && f.kind !== 'ocean') {
      drawShape(ctx, f.rings, view, box, {
        fill: this.sat ? hexA(f.tone, f.kind === 'water' ? 0.35 : 0.5) : f.tone,
        stroke: 'rgba(255,255,255,0.95)', width: 1.8,
      });
    } else if (f.path?.length && flows(f)) {
      drawFlow(ctx, f.path, view, box, f.tone, Math.max(2.6, 3.4 * u), this.t);
    } else if (f.path?.length) {
      drawLine(ctx, f.path, view, box, f.tone, Math.max(2.6, 3.4 * u));
    }
    const q = project(anchorOf(f), view, box);
    if (f.at) drawPin(ctx, q.x, q.y, 9 * u, f.tone);
  }

  /** The name over a piece that is home, drawn after every shape so nothing can cover it. */
  private drawPlacedLabel(f: Feature, view: typeof VIEWS['nl'], box: Box): void {
    const ctx = this.ctx, u = this.u();
    const kind = pieceKindFor(this.level, f);
    const q = project(anchorOf(f), view, box);
    if (kind === 'flag' && f.flag) {
      // kept inside the map, the way a name is: Iceland's middle is a hand's breadth from the
      // left edge of a map of Europe, and a flag drawn there is half a flag
      const fw = 34 * u, fh = 22 * u;
      const fx = clamp(q.x, box.x + fw / 2 + 2 * u, box.x + box.w - fw / 2 - 2 * u);
      const fy = clamp(q.y, box.y + fh / 2 + 2 * u, box.y + box.h - fh / 2 - 2 * u);
      drawFlag(ctx, fx - fw / 2, fy - fh / 2, fw, fh, f.flag);
      return;
    }
    // the board may be showing a part of the map, and a name whose place is out of sight would be
    // pushed back in at the edge, on a state that is not the one it names
    if (this.cam && (q.x < box.x || q.x > box.x + box.w)) return;
    // a name is only written where the shape can carry one; on a map of Europe that fits a phone,
    // Albania is twenty pixels across and its label would land squarely on Croatia
    if (f.rings?.length && !f.at && f.kind !== 'ocean') {
      if (spanOf(f, view.kx) * fit(view, box).s < 34 * u) return;
    }
    // On the map of the fifty states a whole name does not fit on most states, and the names that
    // did not fit were pushed a line and a half away - onto the next state: "Oklahoma" sat in
    // Texas. So a state carries its two letters, the way an American school map does, and the
    // one being told about or asked for is named in full by the light on it.
    const us = this.level.board === 'us' && kind !== 'name' && f.id.startsWith('us_') && !!f.rings?.length && !f.at;
    const label = us ? f.id.slice(3).toUpperCase()
      : kind === 'name' && f.capNl ? capitalOf(f, NL()) : nameOf(f, NL());
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = this.font('900', f.kind === 'ocean' ? 11 : this.level.board === 'nl' ? 10 : 9);
    // and it is kept inside the map: a label written at the anchor of the Arctic runs off the edge
    const half = ctx.measureText(label).width / 2 + 4 * u;
    const lx = clamp(q.x, box.x + half, box.x + box.w - half);
    const line = 13 * u;
    const top = box.y + 13 * u, foot = box.y + box.h - 6 * u;
    let ly = clamp(q.y + (f.at ? -16 * u : 3 * u), top, foot);
    const free = (y: number): boolean => !this.labels.some(r =>
      Math.abs(r.x - lx) < (r.w + half * 2) / 2 && Math.abs(r.y - y) < line);
    if (!free(ly)) {
      // Leeuwarden and Groningen are eighty kilometres apart and their names are longer than that
      // on a phone. A pin's name may step a line down or up, because the pin still says where it
      // belongs. A shape's name may not: moved, it lands on the neighbour and names the wrong
      // place, which is worse than no name. It is left off, and the shape is still there.
      const down = clamp(ly + line * 1.6, top, foot), up = clamp(ly - line * 1.6, top, foot);
      if (f.at && free(down)) ly = down;
      else if (f.at && free(up)) ly = up;
      else { ctx.restore(); return; }
    }
    this.labels.push({ x: lx, y: ly, w: half * 2, h: line });
    outlinedText(ctx, label, lx, ly, ctx.font,
      f.kind === 'ocean' ? '#1c5a86' : '#123047', 'rgba(255,255,255,0.95)', 4);
    ctx.restore();
  }

  /**
   * Where the name of the place the map is pointing at goes, worked out before the other names are
   * written so they can keep out of its way: on the map of the capitals "Oklahoma City" and
   * "Atlanta" were written under "Alabama" in the look round.
   */
  private pointedSpot(f: Feature, view: typeof VIEWS['nl'], box: Box): Rect & { ly: number } {
    const ctx = this.ctx, u = this.u();
    const q = project(anchorOf(f), view, box);
    ctx.save();
    ctx.font = this.font('900', 12);
    const half = ctx.measureText(nameOf(f, NL())).width / 2 + 4 * u;
    ctx.restore();
    const lx = clamp(q.x, box.x + half, box.x + box.w - half);
    // The name goes across the shape where the shape is big enough to carry it, and above it
    // where it is not. Switzerland on a map of Europe that fits a phone is seventeen pixels wide
    // and the word Zwitserland is eighty, so writing it at the middle hides the very thing the
    // map has just lit up - which is the one moment the whole correction exists for.
    const wide = !!f.rings?.length && spanOf(f, view.kx) * fit(view, box).s >= 46 * u;
    const dy = f.at || !wide ? -20 * u : 4 * u;
    const ly = clamp(q.y + dy, box.y + 15 * u, box.y + box.h - 7 * u);
    return { x: lx, y: ly, w: half * 2, h: 15 * u, ly };
  }

  /** The place the map is pointing at: a bright outline that pulses, with its name beside it. */
  private drawPointedAt(f: Feature, view: typeof VIEWS['nl'], box: Box): void {
    const ctx = this.ctx, u = this.u();
    const beat = 0.55 + breathe(this.t, 5) * 0.45;
    ctx.save();
    ctx.globalAlpha = beat;
    if (f.rings?.length) {
      drawShape(ctx, f.rings, view, box, {
        fill: hexA('#ffe08a', 0.5), stroke: '#e8a020', width: 3, glow: 'rgba(240,180,60,0.9)',
      });
    } else if (f.path?.length) {
      drawLine(ctx, f.path, view, box, '#e8a020', Math.max(4, 5 * u));
    }
    const q = project(anchorOf(f), view, box);
    if (f.at) drawPin(ctx, q.x, q.y, 11 * u, '#e8a020', true);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = this.font('900', 12);
    // where it goes is worked out in one place, so the other names can keep out of its way
    const { x: lx, ly } = this.pointedSpot(f, view, box);
    outlinedText(ctx, nameOf(f, NL()), lx, ly,
      this.font('900', 12), '#7a3d10', 'rgba(255,255,255,0.96)', 5);
  }

  /**
   * The hint's light: a wide soft glow over the part of the map the piece belongs in. Its middle is
   * pushed off the piece's own spot by a fixed amount in a direction that depends on the piece, so
   * it says "up here, in the north" without putting a finger on Groningen.
   */
  private drawHintGlow(f: Feature, view: typeof VIEWS['nl'], box: Box): void {
    const ctx = this.ctx;
    const q = project(anchorOf(f), view, box);
    const r = Math.min(box.w, box.h) * 0.3;
    let hsh = 0;
    for (const ch of f.id) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
    const a = (hsh % 360) * Math.PI / 180;
    const cx = q.x + Math.cos(a) * r * 0.4, cy = q.y + Math.sin(a) * r * 0.4;
    const k = clamp(this.hintT, 0, 1) * (0.75 + 0.25 * breathe(this.t, 3));
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, `rgba(255, 236, 150, ${0.6 * k})`);
    g.addColorStop(0.75, `rgba(255, 236, 150, ${0.35 * k})`);
    g.addColorStop(1, 'rgba(255, 236, 150, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.save();
    ctx.strokeStyle = `rgba(255, 244, 200, ${0.8 * k})`;
    ctx.lineWidth = 2.5 * this.u();
    ctx.setLineDash([8 * this.u(), 6 * this.u()]);
    ctx.lineDashOffset = -this.t * 20;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.85, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  /**
   * The look round: the place Ruth is telling about lit on the map, its name and fact on the card,
   * and three buttons where the tray will be - back, on, and to the puzzle.
   */
  private drawExplore(L: Layout): void {
    const ctx = this.ctx, u = this.u();
    const pool = poolFor(this.level);
    const f = pool[this.exploreAt];
    const nl = NL();

    // the prompt: what this round is, and how far through it
    const r = L.prompt;
    glassPanel(ctx, r.x, r.y, r.w, r.h, 16 * u, 0.93);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(18,48,71,0.6)';
    ctx.font = this.font('800', 11);
    ctx.fillText(T('Look around first', 'Eerst rondkijken'), r.x + r.w / 2, r.y + 19 * u, r.w - 20 * u);
    ctx.fillStyle = '#123047';
    ctx.font = this.font('900', 17);
    ctx.fillText(`${levelName(this.level)} · ${this.exploreAt + 1} / ${pool.length}`, r.x + r.w / 2, r.y + 40 * u, r.w - 20 * u);

    // the card: the name, the capital where that is the subject, the fact
    const b = L.card;
    if (f) {
      glassPanel(ctx, b.x, b.y, b.w, b.h, 16 * u, 0.96);
      const top = this.cardTop(b);
      const tx = b.x + b.w / 2, textW = b.w - 24 * u;
      ctx.fillStyle = '#7a3d10';
      ctx.font = this.font('900', 14);
      const title = this.level.piece === 'name' && f.capNl ? `${nameOf(f, nl)} · ${capitalOf(f, nl)}` : nameOf(f, nl);
      ctx.fillText(title, tx, top + 15 * u, textW);
      ctx.fillStyle = 'rgba(18,48,71,0.85)';
      ctx.font = this.font('700', 10.5);
      this.wrapText(factOf(f, nl), tx, top + 48 * u, textW, 12.5 * u, 4);
    }

    // the buttons, clear of the guide in the bottom corner
    const h = L.hand;
    const x0 = Math.max(h.x, GUIDE_KEEP), x1 = h.x + h.w;
    const gap = 8 * u, bh = Math.min(52 * u, h.h - 12 * u);
    const by = h.y + (h.h - bh) / 2;
    const small = 52 * u;
    const playW = Math.min(150 * u, (x1 - x0 - small * 2 - gap * 2) * 0.55);
    const nextW = x1 - x0 - small - playW - gap * 2;
    this.button('explore:prev', '<', x0, by, small, bh);
    this.button('explore:next', T('Next', 'Volgende'), x0 + small + gap, by, nextW, bh);
    this.button('explore:play', T('Puzzle', 'Puzzelen'), x1 - playW, by, playW, bh, '#4fae6e', '#ffffff');
  }

  /** The instruction and the name of the thing being looked for. */
  private drawPrompt(r: Rect, piece: Feature | null): void {
    const ctx = this.ctx, u = this.u();
    glassPanel(ctx, r.x, r.y, r.w, r.h, 16 * u, 0.93);
    ctx.textAlign = 'center';
    const cx = r.x + r.w / 2;
    const kind = piece ? pieceKindFor(this.level, piece) : this.level.piece;
    const small = kind === 'name' && piece?.kind !== 'ocean'
      ? this.level.board === 'us'
        ? T('Which state has this capital?', 'Welke staat heeft deze hoofdstad?')
        : T('Which country has this capital?', 'Welk land heeft deze hoofdstad?')
      : kind === 'flag'
        ? T('Whose flag is this?', 'Van wie is deze vlag?')
        : T('Put it where it belongs', 'Leg het neer waar het hoort');
    ctx.fillStyle = 'rgba(18,48,71,0.6)';
    ctx.font = this.font('800', 11);
    ctx.fillText(small, cx, r.y + 19 * u, r.w - 20 * u);
    ctx.fillStyle = '#123047';
    ctx.font = this.font('900', 17);
    const big = !piece ? '' : (kind === 'name' && piece.kind !== 'ocean') || kind === 'flag'
      ? `${this.placed.length + 1} / ${this.level.rounds}`
      : nameOf(piece, NL());
    ctx.fillText(big, cx, r.y + 40 * u, r.w - 20 * u);
  }

  /** The tray: the piece waiting to be picked up, and a hand showing what to do with it. */
  private drawHand(r: Rect, piece: Feature | null): void {
    const ctx = this.ctx, u = this.u();
    ctx.save();
    ctx.fillStyle = 'rgba(255, 253, 246, 0.72)';
    roundRectPath(ctx, r.x, r.y, r.w, r.h, 18 * u);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 70, 95, 0.18)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 5]);
    roundRectPath(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, 18 * u);
    ctx.stroke();
    ctx.restore();
    if (!piece) return;
    // while it is being carried or flying, the tray is empty
    if (this.drag || this.flight) return;
    this.drawPieceIn(piece, r, 0);
    // a hand at the edge of the tray on the very first piece of a level, so nobody has to be told
    // to drag - never over the piece itself, where it reads as a mark on the map
    if (this.placed.length === 0 && this.fb === 'none' && this.noteT > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5 + breathe(this.t, 3) * 0.35;
      handCursor(ctx, r.x + r.w - 30 * u, r.y + r.h * 0.62, 13 * u, breathe(this.t, 3));
      ctx.restore();
    }
  }

  /** The piece drawn to fit a box: its shape, its pin, its flag or its name on a card. */
  private drawPieceIn(f: Feature, r: Rect, lifted: number): void {
    const ctx = this.ctx, u = this.u();
    const kx = VIEWS[this.level.board].kx;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const inner: Box = { x: r.x + 10 * u, y: r.y + 10 * u, w: r.w - 20 * u, h: r.h - 20 * u };
    const kind = pieceKindFor(this.level, f);
    if (kind === 'name') {
      const ocean = f.kind === 'ocean';
      const cw = Math.min(inner.w, 260 * u), ch = Math.min(inner.h, 56 * u);
      chunkyButton(ctx, cx - cw / 2, cy - ch / 2, cw, ch, { tone: ocean ? '#bfe0ee' : '#fff4d8' });
      ctx.fillStyle = ocean ? '#1c5a86' : '#7a3d10';
      ctx.font = this.font('900', ocean ? 15 : 18);
      ctx.textAlign = 'center';
      ctx.fillText(ocean ? nameOf(f, NL()) : capitalOf(f, NL()), cx, cy + 6 * u, cw - 18 * u);
      return;
    }
    if (kind === 'flag' && f.flag) {
      const fh = Math.min(inner.h * 0.9, 72 * u), fw = fh * 1.5;
      drawFlag(ctx, cx - fw / 2, cy - fh / 2, fw, fh, f.flag);
      return;
    }
    if (f.at) {
      drawPin(ctx, cx, cy + 16 * u, 20 * u, f.tone, true);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#123047';
      ctx.font = this.font('900', 13);
      ctx.fillText(nameOf(f, NL()), cx, cy + 40 * u, inner.w);
      return;
    }
    const rings = f.rings?.length ? f.rings : f.path ? [f.path] : [];
    if (!rings.length) return;
    const a = anchorOf(f);
    const s = scaleToFit(rings, inner, kx, 0.86, a);
    if (f.rings?.length) drawPieceAt(ctx, f.rings, a, s, kx, cx, cy, f.tone, lifted);
    else if (f.path) drawLineAt(ctx, f.path, a, s, kx, cx, cy, f.tone, Math.max(4, 6 * u));
  }

  /**
   * The piece under the finger, or on its way home.
   *
   * Once it is off the tray it is drawn at the map's own scale, so it is exactly as big as the
   * hole it is going into. That is the whole feel of the game: a child can see Zeeland fit.
   */
  private drawCarried(f: Feature, L: Layout, view: typeof VIEWS['nl']): void {
    const ctx = this.ctx, u = this.u();
    let at: Vec | null = null;
    let k = 1;
    if (this.drag) { at = this.drag; k = this.lift; } else if (this.flight) {
      const t = easeOutCubic(clamp(this.flight.t / this.flight.dur, 0, 1));
      at = {
        x: this.flight.from.x + (this.flight.to.x - this.flight.from.x) * t,
        y: this.flight.from.y + (this.flight.to.y - this.flight.from.y) * t,
      };
      k = this.flight.into ? 1 : 1 - t;
    }
    if (!at) return;
    const kx = view.kx;
    const mapS = fit(view, L.board).s;
    const rings = f.rings?.length ? f.rings : f.path ? [f.path] : [];
    const kind = pieceKindFor(this.level, f);
    if (kind === 'name' || kind === 'flag' || f.at) {
      // a card, a flag or a pin has no size on the map, so it simply follows the finger
      const box: Rect = { x: at.x - 90 * u, y: at.y - 34 * u, w: 180 * u, h: 68 * u };
      if (f.at) {
        drawPin(ctx, at.x, at.y, 14 * u, f.tone, true);
        ctx.textAlign = 'center';
        outlinedText(ctx, nameOf(f, NL()), at.x, at.y - 26 * u, this.font('900', 12),
          '#123047', 'rgba(255,255,255,0.95)', 4);
      } else {
        this.drawPieceIn(f, box, 1);
      }
      return;
    }
    if (!rings.length) return;
    const a = anchorOf(f);
    const trayS = scaleToFit(
      rings, { x: 0, y: 0, w: L.hand.w - 20 * u, h: L.hand.h - 20 * u }, kx, 0.86, a);
    const s = trayS + (mapS - trayS) * clamp(k, 0, 1);
    if (f.rings?.length) drawPieceAt(ctx, f.rings, a, s, kx, at.x, at.y, f.tone, 1);
    else if (f.path) drawLineAt(ctx, f.path, a, s, kx, at.x, at.y, f.tone, Math.max(3, 4 * u));
  }

  /**
   * Where the writing sits in the card.
   *
   * Upright the card is a strip just tall enough for a line and a fact. Turned on its side it is
   * a whole column and takes whatever the map does not want, which can be three hundred pixels -
   * and a heading pinned nineteen pixels from its top leaves a card that is two thirds empty. So
   * the heading and the fact are one block, and the block sits in the middle of whatever it got.
   */
  private cardTop(b: Rect): number {
    return b.y + Math.max(0, (b.h - 74 * this.u()) / 2);
  }

  /** The correction: what it really was, why it is worth knowing, and the way on. */
  private drawTeach(b: Rect): void {
    const ctx = this.ctx, u = this.u();
    const p = this.shown;
    if (!p) return;
    const nl = NL();
    glassPanel(ctx, b.x, b.y, b.w, b.h, 16 * u, 0.96);
    const bw = 72 * u, bh = 38 * u;
    const textW = b.w - bw - 26 * u;
    const tx = b.x + 12 * u + textW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#a5432a';
    ctx.font = this.font('900', 12.5);
    const top = this.cardTop(b);
    ctx.fillText(teachLine(p, this.missed, nl), tx, top + 15 * u, textW);
    ctx.fillStyle = 'rgba(18,48,71,0.8)';
    ctx.font = this.font('700', 10);
    this.wrapText(factOf(p, nl), tx, top + 48 * u, textW, 12 * u, 4);
    this.button('go', T('Next', 'Verder'), b.x + b.w - bw - 10 * u, b.y + (b.h - bh) / 2, bw, bh,
      '#4fae6e', '#ffffff');
  }

  /** After a right drop: the name in green, the fact, and the way into the animal book. */
  private drawFactCard(b: Rect, f: Feature, right: boolean): void {
    const ctx = this.ctx, u = this.u();
    const nl = NL();
    ctx.save();
    ctx.globalAlpha = clamp(this.fbT * 0.8, 0, 1);
    glassPanel(ctx, b.x, b.y, b.w, b.h, 16 * u, 0.95);
    // only where the question makes sense: a country or a whole continent
    const hasAnimals = !!f.cont && (f.kind === 'country' || f.kind === 'continent');
    const bw = 78 * u, bh = 36 * u;
    const textW = b.w - (hasAnimals ? bw + 26 * u : 24 * u);
    const tx = b.x + 12 * u + textW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = right ? '#2f7a4c' : '#a5432a';
    ctx.font = this.font('900', 13);
    const top = this.cardTop(b);
    ctx.fillText(nameOf(f, nl), tx, top + 15 * u, textW);
    ctx.fillStyle = 'rgba(18,48,71,0.8)';
    ctx.font = this.font('700', 10);
    this.wrapText(factOf(f, nl), tx, top + 48 * u, textW, 12 * u, 4);
    ctx.restore();
    if (hasAnimals && this.fbT > 0.4) {
      this.button(`animals:${f.cont}`, T('Animals', 'Dieren'),
        b.x + b.w - bw - 10 * u, b.y + (b.h - bh) / 2, bw, bh, '#c98a50', '#ffffff');
    }
  }

  /** The level's own hint, in the same strip, fading out on its own. */
  private drawNote(b: Rect): void {
    const ctx = this.ctx, u = this.u();
    ctx.save();
    ctx.globalAlpha = clamp(this.noteT, 0, 1);
    glassPanel(ctx, b.x, b.y, b.w, b.h, 16 * u, 0.9);
    ctx.fillStyle = 'rgba(18,48,71,0.85)';
    ctx.font = this.font('700', 10.5);
    ctx.textAlign = 'center';
    this.wrapText(this.note, b.x + b.w / 2, b.y + b.h / 2 + 3 * u, b.w - 26 * u, 13 * u, 4);
    ctx.restore();
  }

  private wrapText(text: string, cx: number, cy: number, maxW: number, lh: number, maxLines: number): void {
    const ctx = this.ctx;
    const words = text.split(' ');
    const lines: string[] = [];
    let cur = '';
    for (const word of words) {
      const test = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(test).width > maxW && cur) { lines.push(cur); cur = word; } else cur = test;
      if (lines.length === maxLines) break;
    }
    if (cur && lines.length < maxLines) lines.push(cur);
    const y0 = cy - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => ctx.fillText(l, cx, y0 + i * lh, maxW));
  }

  /** The bar across the top, and how far through the level you are. */
  private drawChrome(): void {
    const ctx = this.ctx, u = this.u();
    if (this.phase !== 'play' && this.phase !== 'explore') return;
    const playing = this.phase === 'play';
    // On a 320-point phone the row of four ran under the round back button in the corner, and the
    // outline switch could not be pressed. That back button goes to the same place as Levels, so
    // where the row does not fit it is Levels that goes.
    const signs = playing ? 2 + (outlinable(this.level) ? 1 : 0) + (this.level.dykes ? 1 : 0) : 0;
    let nx = 13 * u;
    if (nx + 89 * u + signs * 51 * u <= this.w - CORNER) {
      this.button('levels', T('Levels', 'Niveaus'), nx, 9 * u, 82 * u, 40 * u);
      nx += 89 * u;
    }
    // back to the look round, and the hint, in the puzzle only
    if (playing) {
      this.iconButton('explore:again', nx, 9 * u, 'look');
      nx += 51 * u;
      if (this.piece() && this.fb === 'none') { this.iconButton('hint', nx, 9 * u, 'hint'); }
      nx += 51 * u;
    }
    // the outline switch, but only where there is something for it to outline. On the water, the
    // capitals and the flags the piece is a line, a name or a flag, and the places it can go are
    // already drawn on the board - so the button had nothing to do there, and a button that does
    // nothing when a child presses it is worse than no button at all.
    const canOutline = playing && outlinable(this.level);
    if (canOutline) {
      const on = save.atlas.outlines;
      const face = chunkyButton(ctx, nx, 9 * u, 44 * u, 40 * u, {
        tone: on ? '#f0b653' : '#fffdf6', pressed: this.held === 'outlines',
      });
      ctx.save();
      ctx.strokeStyle = on ? '#4a2f10' : '#1d4763';
      ctx.lineWidth = 2 * u;
      ctx.setLineDash([3 * u, 3 * u]);
      roundRectPath(ctx, nx + 12 * u, face.y + 12 * u, 20 * u, 16 * u, 4 * u);
      ctx.stroke();
      ctx.restore();
      this.hits.push({ id: 'outlines', x: nx, y: 9 * u, w: 44 * u, h: 40 * u });
    }

    // the dyke switch, beside it, only on the level that has one: a drawn dyke with the sea
    // against it, and the sea climbs as the switch goes round
    if (this.level.dykes) {
      const dx = canOutline ? nx + 51 * u : nx;
      const tone = this.sea == null ? '#fffdf6' : this.sea === SEA_OFF ? '#6fb8d8' : '#3f86bd';
      const df = chunkyButton(ctx, dx, 9 * u, 44 * u, 40 * u, { tone, pressed: this.held === 'dykes' });
      ctx.save();
      ctx.translate(dx + 22 * u, df.y + 20 * u);
      const wet = this.sea == null ? 5 * u : this.sea === SEA_OFF ? 0 : -5 * u;
      ctx.fillStyle = this.sea == null ? '#5fb5e0' : '#1c5a86';
      ctx.beginPath();
      ctx.rect(-16 * u, wet, 13 * u, 12 * u - wet);
      ctx.fill();
      ctx.fillStyle = '#8a7f5a';
      ctx.beginPath();
      ctx.moveTo(-4 * u, 12 * u); ctx.lineTo(-1 * u, -6 * u);
      ctx.lineTo(4 * u, -6 * u); ctx.lineTo(7 * u, 12 * u);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = this.sea == null ? '#9ec37a' : '#1c5a86';
      ctx.fillRect(6 * u, 4 * u, 10 * u, 8 * u);
      ctx.restore();
      this.hits.push({ id: 'dykes', x: dx, y: 9 * u, w: 44 * u, h: 40 * u });
    }

    if (!playing) { ctx.textAlign = 'left'; return; }
    const n = this.level.rounds;
    const dot = 4.5 * u, gap = 4.5 * u;
    const total = n * dot * 2 + (n - 1) * gap;
    const dx = this.w / 2 - total / 2;
    const dy = this.h - 9 * u;
    for (let i = 0; i < n; i++) {
      const done = i < this.placed.length;
      ctx.fillStyle = done ? 'rgba(79, 174, 110, 0.95)'
        : i === this.placed.length ? 'rgba(18,48,71,0.6)' : 'rgba(18,48,71,0.2)';
      ctx.beginPath();
      ctx.arc(dx + dot + i * (dot * 2 + gap), dy, dot * (i === this.placed.length ? 1.25 : 1), 0, TAU);
      ctx.fill();
    }
    ctx.textAlign = 'left';
  }

  /** A small square button in the top bar with a drawn sign on it: an eye to look, a bulb for a hint. */
  private iconButton(id: string, x: number, y: number, sign: 'look' | 'hint'): void {
    const ctx = this.ctx, u = this.u();
    const on = sign === 'hint' && this.hintT > 0;
    const face = chunkyButton(ctx, x, y, 44 * u, 40 * u, { tone: on ? '#ffe08a' : '#fffdf6', pressed: this.held === id });
    const cx = x + 22 * u, cy = face.y + 20 * u;
    ctx.save();
    ctx.strokeStyle = '#1d4763';
    ctx.fillStyle = '#1d4763';
    ctx.lineWidth = 2 * u;
    if (sign === 'look') {
      ctx.beginPath();
      ctx.moveTo(cx - 12 * u, cy);
      ctx.quadraticCurveTo(cx, cy - 11 * u, cx + 12 * u, cy);
      ctx.quadraticCurveTo(cx, cy + 11 * u, cx - 12 * u, cy);
      ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 4 * u, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(cx, cy - 3 * u, 7 * u, Math.PI * 0.8, Math.PI * 2.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 4 * u, cy + 3 * u); ctx.lineTo(cx - 4 * u, cy + 7 * u);
      ctx.lineTo(cx + 4 * u, cy + 7 * u); ctx.lineTo(cx + 4 * u, cy + 3 * u); ctx.stroke();
      ctx.fillRect(cx - 3 * u, cy + 9 * u, 6 * u, 2 * u);
    }
    ctx.restore();
    this.hits.push({ id, x, y, w: 44 * u, h: 40 * u });
  }

  private button(
    id: string, label: string, x: number, y: number, w: number, h: number,
    tone = '#fffdf6', ink = '#25506e',
  ): void {
    const ctx = this.ctx;
    const face = chunkyButton(ctx, x, y, w, h, { tone, pressed: this.held === id });
    ctx.fillStyle = ink;
    ctx.font = this.font('900', h > 46 * this.u() ? 15 : 12.5);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(label, x + w / 2, face.y + h * 0.63, w - 14);
    this.hits.push({ id, x, y, w, h });
  }

  // ---------------------------------------------------------------- the card at the end

  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    ctx.fillStyle = 'rgba(12, 32, 52, 0.5)';
    ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.pop, 0, 1));
    const cw = Math.min(348 * u, this.w - 30 * u);
    const ch = Math.min(272 * u, this.h - 36 * u);
    const x = this.w / 2 - cw / 2, y = this.h / 2 - ch / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2);
    ctx.scale(pop, pop);
    ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 24 * u, 0.97);
    ctx.save();
    ctx.beginPath(); roundRectPath(ctx, x, y, cw, ch, 24 * u); ctx.clip();
    const band = ctx.createLinearGradient(0, y, 0, y + 86 * u);
    band.addColorStop(0, this.earned > 0 ? '#8fd6e8' : '#f0c78a');
    band.addColorStop(1, 'rgba(143, 214, 232, 0)');
    ctx.fillStyle = band;
    ctx.fillRect(x, y, cw, 86 * u);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.font = this.font('900', 16);
    const title = this.wrapOne(levelName(this.level), cw - 36 * u);
    heading(ctx, title, this.w / 2, y + 40 * u, this.font('900', 16), '#123047');
    for (let i = 0; i < 3; i++) {
      const shown = clamp(this.pop * 1.6 - i * 0.25, 0, 1);
      drawStar(ctx, this.w / 2 + (i - 1) * 40 * u, y + 86 * u, 17 * u,
        i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
    }
    ctx.fillStyle = 'rgba(18,48,71,0.78)';
    ctx.font = this.font('800', 12.5);
    ctx.fillText(T(`${this.firstTry} of ${this.level.rounds} right first time`,
      `${this.firstTry} van de ${this.level.rounds} in één keer goed`), this.w / 2, y + 128 * u, cw - 36 * u);
    ctx.fillStyle = 'rgba(18,48,71,0.6)';
    ctx.font = this.font('700', 11.5);
    this.wrapText(this.earned === 3
      ? T('Every one straight onto its place.', 'Allemaal meteen op de goede plek.')
      : this.earned === 0
        ? T('The map showed you most of them. Look once more.', 'De kaart wees de meeste aan. Kijk nog eens.')
        : T('Good. The ones the map showed you are the ones to look at again.',
          'Goed. De plekken die de kaart aanwees zijn de plekken om nog eens te bekijken.'),
    this.w / 2, y + 152 * u, cw - 36 * u, 14 * u, 2);
    ctx.restore();

    // the ladder is always one of the ways on, not only after the last level: a child who wants a
    // different map should not have to find the arrow in the corner to get to it
    const next = nextLevel(this.level.id, NL());
    const n = next ? 3 : 2, gap = 8 * u;
    const bw = Math.min(n === 3 ? 108 * u : 136 * u, (cw - 28 * u - gap * (n - 1)) / n), bh = 48 * u, by = y + ch - 66 * u;
    const x0 = this.w / 2 - (bw * n + gap * (n - 1)) / 2;
    if (next) {
      this.button('levels', T('Levels', 'Niveaus'), x0, by, bw, bh);
      this.button('retry', T('Again', 'Opnieuw'), x0 + bw + gap, by, bw, bh);
      this.button('next', T('Next', 'Volgende'), x0 + (bw + gap) * 2, by, bw, bh, '#4fae6e', '#ffffff');
    } else {
      this.button('retry', T('Again', 'Opnieuw'), x0, by, bw, bh);
      this.button('levels', T('All levels', 'Alle niveaus'), x0 + bw + gap, by, bw, bh, '#4fae6e', '#ffffff');
    }
  }

  private wrapOne(text: string, maxW: number): string {
    const ctx = this.ctx;
    if (ctx.measureText(text).width <= maxW) return text;
    let out = text;
    while (out.length > 4 && ctx.measureText(`${out}…`).width > maxW) out = out.slice(0, -1);
    return `${out}…`;
  }

  // ---------------------------------------------------------------- the ladder

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u();
    ctx.textAlign = 'center';
    heading(ctx, T('World atlas', 'Wereldatlas'), this.w / 2, 44 * u, this.font('900', 23), '#123047');
    ctx.fillStyle = 'rgba(18,48,71,0.72)';
    ctx.font = this.font('700', 11.5);
    ctx.fillText(T('From your own state outward to the whole world.',
      'Van je eigen provincie naar de hele wereld.'), this.w / 2, 66 * u);

    const cols = this.w > 640 * u ? 4 : this.w > 440 * u ? 3 : 2;
    const pad = 10 * u;
    const cw = Math.min(190 * u, (this.w - 22 * u - (cols - 1) * pad) / cols);
    const art = cw * 0.62;
    const chh = art + 48 * u;
    const total = cols * cw + (cols - 1) * pad;
    const x0 = (this.w - total) / 2;
    const listTop = 82 * u;
    const rows = Math.ceil(levelsFor(NL()).length / cols);
    const needed = rows * chh + (rows - 1) * pad;
    const squeeze = Math.min(1, (this.h - listTop - 14 * u) / needed);

    ctx.save();
    if (squeeze < 1) {
      ctx.translate(this.w / 2, listTop);
      ctx.scale(squeeze, squeeze);
      ctx.translate(-this.w / 2, -listTop);
    }
    levelsFor(NL()).forEach((L, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = x0 + col * (cw + pad), y = listTop + row * (chh + pad);
      const open = this.unlocked(i);
      const p = levelProgress(saveKey(L));
      const appear = easeOutBack(clamp(this.pop * 1.5 - i * 0.045, 0, 1));
      ctx.save();
      ctx.translate(x + cw / 2, y + chh / 2);
      ctx.scale(appear, appear);
      ctx.translate(-(x + cw / 2), -(y + chh / 2));
      ctx.save();
      ctx.shadowColor = 'rgba(12,40,60,0.26)';
      ctx.shadowBlur = 14 * u;
      ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = '#fffdf8';
      roundRectPath(ctx, x, y, cw, chh, 15 * u);
      ctx.fill();
      ctx.restore();

      // the card's own little map: the board this level is played on
      const thumb: Box = { x: x + 8 * u, y: y + 6 * u, w: cw - 16 * u, h: art - 6 * u };
      ctx.save();
      ctx.globalAlpha = open ? 1 : 0.45;
      this.drawThumb(L, thumb);
      ctx.restore();

      ctx.fillStyle = 'rgba(12,32,52,0.5)';
      ctx.beginPath(); ctx.arc(x + 18 * u, y + 18 * u, 11 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = this.font('900', 10.5);
      ctx.textAlign = 'center';
      ctx.fillText(`${i + 1}`, x + 18 * u, y + 22 * u);

      ctx.fillStyle = open ? '#123047' : 'rgba(18,48,71,0.6)';
      ctx.font = this.font('900', 11);
      this.wrapText(levelName(L), x + cw / 2, y + art + 13 * u, cw - 12 * u, 12.5 * u, 2);
      for (let s = 0; s < 3; s++) {
        drawStar(ctx, x + cw / 2 + (s - 1) * 17 * u, y + art + 34 * u, 7 * u, s < p.stars);
      }
      if (!open) {
        ctx.save();
        ctx.translate(x + cw / 2, y + art * 0.5);
        ctx.fillStyle = 'rgba(255,255,255,0.95)';
        ctx.strokeStyle = 'rgba(18,48,71,0.55)';
        ctx.lineWidth = 3 * u;
        ctx.beginPath(); ctx.arc(0, -6 * u, 7 * u, Math.PI, 0); ctx.stroke();
        roundRectPath(ctx, -11 * u, -6 * u, 22 * u, 17 * u, 4 * u);
        ctx.fill(); ctx.stroke();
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

  /** A level card's picture: the board it is played on, with a couple of its pieces already down. */
  private drawThumb(L: Level, box: Box): void {
    const ctx = this.ctx;
    const view = VIEWS[L.board];
    const inner = this.boardBox(box, view);
    drawSea(ctx, inner, Math.min(inner.w, inner.h) * 0.06);
    ctx.save();
    roundRectPath(ctx, inner.x, inner.y, inner.w, inner.h, Math.min(inner.w, inner.h) * 0.06);
    ctx.clip();
    for (const f of boardFor(L)) {
      drawShape(ctx, f.rings ?? [], view, inner, { fill: '#d9cfae', stroke: 'rgba(255,255,255,0.7)', width: 0.8 });
    }
    const pool = poolFor(L);
    const some = pool.slice(0, Math.min(4, pool.length));
    for (const f of some) {
      if (f.rings?.length) {
        drawShape(ctx, f.rings, view, inner, { fill: f.tone, stroke: 'rgba(255,255,255,0.9)', width: 1 });
      } else if (f.path?.length) {
        drawLine(ctx, f.path, view, inner, f.tone, 2, false);
      } else if (f.at) {
        const q = project(f.at, view, inner);
        drawPin(ctx, q.x, q.y, 5, f.tone);
      }
    }
    if (L.piece === 'flag') {
      const f = pool[0];
      if (f?.flag) drawFlag(ctx, inner.x + inner.w * 0.32, inner.y + inner.h * 0.34, inner.w * 0.36, inner.w * 0.24, f.flag);
    }
    ctx.restore();
    ctx.strokeStyle = hexA(INK, 0.2);
    ctx.lineWidth = 1;
    roundRectPath(ctx, inner.x + 0.5, inner.y + 0.5, inner.w - 1, inner.h - 1, Math.min(inner.w, inner.h) * 0.06);
    ctx.stroke();
  }
}
