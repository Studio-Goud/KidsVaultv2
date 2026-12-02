/**
 * Marsrover - drive a little rover over Mars to pick up coloured stones and bring them home.
 *
 * A grid of ochre ground under a pink sky, with rocks, craters and dunes in the way. The rover
 * stands on its lander; it has to visit every stone and come back. The ladder goes from the
 * finger to the plan:
 *
 *  - for three and under (`simpleNow`), the rover follows a finger square by square and bumps
 *    softly into a rock. Three small fields in turn, nothing to get wrong, nothing written down;
 *  - levels 1 and 2: four big arrow buttons, one square a tap, a small maze;
 *  - levels 3 to 6: the arrows are laid in a row of boxes first and the play button runs the row,
 *    lighting each tile as the rover does it. A bump stops the rover and rings the tile where it
 *    went wrong; the child changes the row and tries again. This is what it practises: thinking
 *    ahead and putting steps in order, as with the floor robots in an infant class;
 *  - 7 and 8 give fewer boxes than a plain row needs, and a x2 and x3 tile to do the next one again;
 *  - 9 and 10 change the arrows into "turn left, turn right, forward", so it is the rover's own
 *    front that counts. Its eyes and lamp show where that is.
 *
 * Every level ends with the rover back on its lander and a puff of dust. The page is quiet (rule 6
 * in CLAUDE.md): the hand of the coach shows the first step once, comes back after nine quiet
 * seconds or three bumps, and every button has a picture. `say()` keeps a line for Suri's bubble,
 * for a grown-up to read out. Rules: `./model.ts`; drawing: `./paint.ts`; sound: `./marsroversfx.ts`.
 */

import { clamp, TAU } from '../../util/math';
import { GUIDE_KEEP, safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import {
  bleedEdges, chunkyButton, drawStar, easeOutBack, glassPanel, heading, Particles, roundRectPath, type Ctx,
} from '../../render/look';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';
import { simpleNow } from '../../platform/who';
import { Coach, type Beat, type Spot } from '../../platform/coach';
import {
  DRIVE_SECS, LEVELS, SIMPLE_LEVELS, STEP_SECS, dirOfArrow, fieldOf, isRepeat, lockedLine, move, nextDir,
  paletteOf, programHint, run, solve, starsFor, startRover, type Dir, type Field, type Level, type Rover, type RunResult, type Tile,
} from './model';
import {
  MARS, TILE_TONE, angleOf, paintBackdrop, paintBinIcon, paintField, paintLander, paintPlayIcon, paintRover, paintStone, paintTileIcon,
} from './paint';
import { roverSfx as sfx } from './marsroversfx';

type Phase = 'levels' | 'play' | 'won';
interface Rect { x: number; y: number; w: number; h: number }
interface Hit extends Rect { id: string }

interface Lay {
  u: number;
  portrait: boolean;
  /** the field: top-left corner and the side of one square */
  bx: number; by: number; cell: number;
  slots: Rect[];
  palette: Rect[];
  play: Rect | null;
  clear: Rect | null;
  arrows: Rect[];
}

const saveKey = (l: Level): string => `marsrover:${l.id}`;
const lineOf = (l: Level): string => (NL() ? l.lineNl : l.line);
const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
/**
 * A button as a place for the coach to point at. A circle, not a rectangle: the coach cuts a
 * rectangular hole with `roundRectPath`, which starts a new path and so throws away the dimmed
 * screen around it (the hole was drawn dark and nothing else was dimmed).
 */
const spotOf = (r: Rect): Spot => ({ x: r.x + r.w / 2, y: r.y + r.h / 2, r: Math.max(r.w, r.h) * 0.62 });

/** Seconds after the rover is home before the card comes: long enough to see the dust settle. */
const HOME_HOLD = 1.6;
/** Seconds a bump keeps the rover's eyes shut and the tile ringed in a shake. A look, not a rule. */
const BUMP_SECS = 0.6;
/** Seconds of a quiet row before the play button starts to breathe, a product decision. */
const PLAY_NUDGE = 4;

export class MarsRover {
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

  private phase: Phase = 'levels';
  private phaseT = 0;
  private easy = simpleNow();
  private easyIndex = 0;
  private levelIndex = 0;
  private level: Level = LEVELS[0];
  private field: Field = fieldOf(LEVELS[0]);
  private rover: Rover = startRover(LEVELS[0]);
  /** where the rover is drawn, in squares, easing after `rover` */
  private disp = { x: 0, y: 0, a: 0 };
  private rolling = 0;
  private bumpT = 0;
  private bumpDir: Dir = 1;
  private homeT = -1;

  // the row
  private program: Tile[] = [];
  private runRes: RunResult | null = null;
  private runIdx = 0;
  private runT = 0;
  private running = false;
  /** the tile the last run bumped on, ringed until the row changes */
  private failTile = -1;
  /** the last run stopped short of home without a bump */
  private short = false;
  private trail: Array<{ x: number; y: number }> = [];
  private activeTile = -1;
  private activeRep = -1;
  private quietRow = 0;

  // counts for the stars
  private bumps = 0;
  private bumpedRuns = 0;
  private earned = 0;

  // the finger, in the simple shape
  private dragging = false;
  private lastBumpAt = -10;

  private coach = new Coach();
  private lesson = '';
  private hits: Hit[] = [];
  private held: string | null = null;
  private ps = new Particles();
  private note = '';
  private cardPop = 0;
  private lockTap: { i: number; t: number } | null = null;

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', () => this.onUp());
    canvas.addEventListener('pointercancel', () => this.onUp());
    (window as unknown as { __rover?: MarsRover }).__rover = this;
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
    else this.note = T('Pick a level. One with a lock opens after the one before it.', 'Kies een niveau. Een met een slotje gaat open na die ervoor.');
  }

  destroy(): void { cancelAnimationFrame(this.raf); }

  canBack(): boolean { return this.phase !== 'levels' && !this.easy; }
  back(): void {
    if (this.easy) return;
    this.phase = 'levels'; this.cardPop = 0; this.running = false; this.dragging = false; this.coach.finish();
  }

  /** The last thing said, for Suri in the corner to show again. */
  spoken(): string { return this.note; }

  private say(text: string): void { this.note = text; speakLine(text); }

  debugState(): Record<string, unknown> {
    const L = this.lay();
    const centre = (x: number, y: number): { x: number; y: number } =>
      ({ x: Math.round(L.bx + (x + 0.5) * L.cell), y: Math.round(L.by + (y + 0.5) * L.cell) });
    return {
      phase: this.phase, level: this.level.id, mode: this.level.mode, turning: this.level.turning, repeat: this.level.repeat,
      easy: this.easy, slots: this.level.slots, palette: paletteOf(this.level), program: this.program.slice(),
      rover: { x: this.rover.x, y: this.rover.y, heading: this.rover.heading, got: this.rover.got.slice(), at: centre(this.rover.x, this.rover.y) },
      lander: this.field.lander, stones: this.field.stones.map(s => ({ ...s, at: centre(s.x, s.y) })),
      size: { w: this.w, h: this.h, cols: this.field.w, rows: this.field.h }, cell: Math.round(L.cell),
      running: this.running, failTile: this.failTile, short: this.short, activeTile: this.activeTile,
      bumps: this.bumps, bumpedRuns: this.bumpedRuns, earned: this.earned, home: this.homeT >= 0,
      coach: this.coach.busy, lesson: this.lesson, note: this.note,
      buttons: this.hits.map(b => ({ id: b.id, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2) })),
    };
  }

  /** Test hook: the screen position of a square, in the canvas's own coordinates. */
  debugCell(x: number, y: number): { x: number; y: number } {
    const L = this.lay();
    return { x: Math.round(L.bx + (x + 0.5) * L.cell), y: Math.round(L.by + (y + 0.5) * L.cell) };
  }

  /** Test hook: lay a row as if tapped in, or the shortest row the level allows. */
  debugProgram(tiles?: Tile[]): void {
    if (this.level.mode !== 'program') return;
    this.program = (tiles ?? solve(this.level) ?? []).slice(0, this.level.slots);
    this.edited();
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

  /**
   * Where everything sits. The top band belongs to the goal on the left and the way home on the
   * right; the bottom-left corner to Suri (`GUIDE_KEEP`), so nothing to press starts left of it
   * down there. On a tall screen the field is above and the controls below it; on a wide one the
   * field is on the left, past Suri's column, and the controls on the right.
   */
  private lay(): Lay {
    const u = this.u(), w = this.w, h = this.h, f = this.field, lv = this.level;
    const portrait = h >= w;
    const gap = 6 * u;
    const keep = GUIDE_KEEP + 4;
    const top = 62 * u;
    const out: Lay = { u, portrait, bx: 0, by: 0, cell: 0, slots: [], palette: [], play: null, clear: null, arrows: [] };
    let area: Rect;

    if (lv.mode === 'program') {
      const pal = paletteOf(lv);
      const rows = Math.ceil(lv.slots / 6);
      const perRow = Math.ceil(lv.slots / rows);
      const ah = 54 * u;
      if (portrait) {
        const ts = Math.min(56 * u, (w - 24 * u - (Math.max(perRow, pal.length) - 1) * gap) / Math.max(perRow, pal.length));
        const actionY = h - 10 * u - ah;
        const palY = actionY - 12 * u - ts;
        const slotsY = palY - 16 * u - rows * ts - (rows - 1) * gap;
        this.rowOfRects(out.slots, lv.slots, perRow, w / 2, slotsY, ts, gap);
        this.rowOfRects(out.palette, pal.length, pal.length, w / 2, palY, ts, gap);
        const pw = Math.min(150 * u, w - keep - ah - 28 * u);
        out.play = { x: w - 12 * u - pw, y: actionY, w: pw, h: ah };
        out.clear = { x: Math.max(keep, out.play.x - 14 * u - ah - 40 * u), y: actionY, w: ah, h: ah };
        area = { x: 12 * u, y: top, w: w - 24 * u, h: slotsY - 14 * u - top };
      } else {
        const fieldW = Math.max(f.w / f.h * (h - top - 10 * u), 0);
        const panelW = clamp(w - keep - 16 * u - fieldW, 6 * 40 * u + 5 * gap, 6 * 58 * u + 5 * gap);
        const px = w - 10 * u - panelW;
        const avail = h - top - 12 * u;
        const ts = Math.min(56 * u, (panelW - 5 * gap) / 6, (avail - ah - 30 * u - (rows - 1) * gap) / (rows + 1));
        const actionY = h - 10 * u - ah;
        const palY = actionY - 12 * u - ts;
        const slotsY = palY - 16 * u - rows * ts - (rows - 1) * gap;
        const cx = px + panelW / 2;
        this.rowOfRects(out.slots, lv.slots, perRow, cx, slotsY, ts, gap);
        this.rowOfRects(out.palette, pal.length, pal.length, cx, palY, ts, gap);
        const pw = Math.min(150 * u, panelW - ah - 16 * u);
        out.play = { x: px + panelW - pw, y: actionY, w: pw, h: ah };
        out.clear = { x: out.play.x - 14 * u - ah, y: actionY, w: ah, h: ah };
        area = { x: keep, y: 56 * u, w: px - 16 * u - keep, h: h - 56 * u - 10 * u };
      }
    } else if (lv.mode === 'step') {
      if (portrait) {
        const bs = Math.min(76 * u, w / 4.4, (h - top) / 7.5);
        const cy = h - 10 * u - bs * 1.5 - gap;
        this.dpad(out.arrows, w / 2, cy, bs, gap);
        area = { x: 12 * u, y: top, w: w - 24 * u, h: cy - bs * 1.5 - gap - 14 * u - top };
      } else {
        const bs = Math.min(76 * u, (h - top - 20 * u) / 3.2);
        const cx = w - 10 * u - bs * 1.5 - gap;
        const cy = top + (h - top) / 2;
        this.dpad(out.arrows, cx, cy, bs, gap);
        area = { x: keep, y: 56 * u, w: cx - bs * 1.5 - gap - 16 * u - keep, h: h - 56 * u - 10 * u };
      }
    } else {
      area = portrait
        ? { x: 12 * u, y: top + 10 * u, w: w - 24 * u, h: h - top - 10 * u - keep - 6 * u }
        : { x: keep, y: 56 * u, w: w - keep - 70 * u, h: h - 56 * u - 10 * u };
    }

    const cell = Math.max(8, Math.min(area.w / (f.w + 0.3), area.h / (f.h + 0.3), (lv.mode === 'drag' ? 110 : 88) * u));
    out.cell = cell;
    out.bx = area.x + (area.w - cell * f.w) / 2;
    out.by = area.y + (area.h - cell * f.h) / 2;
    return out;
  }

  private rowOfRects(into: Rect[], n: number, perRow: number, cx: number, y0: number, ts: number, gap: number): void {
    for (let i = 0; i < n; i++) {
      const row = Math.floor(i / perRow), col = i % perRow;
      const inRow = Math.min(perRow, n - row * perRow);
      const rowW = inRow * ts + (inRow - 1) * gap;
      into.push({ x: cx - rowW / 2 + col * (ts + gap), y: y0 + row * (ts + gap), w: ts, h: ts });
    }
  }

  /** The four arrow buttons as a cross, in `Dir` order: up, right, down, left. */
  private dpad(into: Rect[], cx: number, cy: number, bs: number, gap: number): void {
    const d = bs + gap;
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) into.push({ x: cx + dx * d - bs / 2, y: cy + dy * d - bs / 2, w: bs, h: bs });
  }

  private cellCentre(L: Lay, x: number, y: number): { x: number; y: number } {
    return { x: L.bx + (x + 0.5) * L.cell, y: L.by + (y + 0.5) * L.cell };
  }

  // ---------- levels ----------

  private unlocked(i: number): boolean { return i === 0 || levelProgress(saveKey(LEVELS[i - 1])).completed; }
  private firstUnfinished(): number {
    const i = LEVELS.findIndex(l => !levelProgress(saveKey(l)).completed);
    return i < 0 ? LEVELS.length - 1 : i;
  }

  private start(i: number): void {
    if (this.easy) {
      this.easyIndex = i % SIMPLE_LEVELS.length;
      this.level = SIMPLE_LEVELS[this.easyIndex];
    } else {
      this.levelIndex = clamp(i, 0, LEVELS.length - 1);
      this.level = LEVELS[this.levelIndex];
    }
    this.field = fieldOf(this.level);
    this.program = [];
    this.bumps = 0; this.bumpedRuns = 0; this.earned = 0;
    this.phase = 'play'; this.phaseT = 0; this.cardPop = 0;
    this.ps.clear();
    this.home();
    this.say(lineOf(this.level));
    this.teach();
  }

  /** Back to the lander with nothing picked up: at the start, and whenever the row changes. */
  private home(): void {
    this.rover = startRover(this.level, this.field);
    this.disp = { x: this.rover.x, y: this.rover.y, a: angleOf(this.rover.heading) };
    this.running = false; this.runRes = null; this.runIdx = 0; this.runT = 0;
    this.failTile = -1; this.short = false; this.trail = [];
    this.activeTile = -1; this.activeRep = -1; this.homeT = -1;
    this.bumpT = 0; this.quietRow = 0;
  }

  /**
   * The lesson for this kind of driving, once per kind: the finger, the arrow buttons, the row,
   * the repeat tile, the turns. Each is a hand doing the first move of a right answer, so the hand
   * never shows a move that bumps.
   */
  private teach(): void {
    const lv = this.level;
    const key = lv.mode === 'drag' ? 'marsrover.drag' : lv.mode === 'step' ? 'marsrover.step'
      : lv.turning ? 'marsrover.turn' : lv.repeat ? 'marsrover.repeat' : 'marsrover.program';
    const beats = this.lessonFor(key);
    this.coach.start(beats, save.taught.includes(key));
    this.lesson = this.coach.busy ? key : '';
  }

  private lessonFor(key: string): Beat[] {
    const roverSpot = (): Spot => { const L = this.lay(); const c = this.cellCentre(L, this.rover.x, this.rover.y); return { x: c.x, y: c.y, r: L.cell * 0.6 }; };
    if (key === 'marsrover.drag') {
      return [{ act: 'drag', at: roverSpot, to: () => this.nextSquare(),
        say: 'Drive the rover with your finger.', sayNl: 'Rijd de rover met je vinger.' }];
    }
    if (key === 'marsrover.step') {
      return [{ act: 'tap', at: () => { const d = nextDir(this.level, this.rover); const L = this.lay(); return d === null ? null : spotOf(L.arrows[d]); },
        say: 'Tap an arrow. The rover takes one step.', sayNl: 'Tik op een pijl. De rover zet één stap.' }];
    }
    const first = (): Tile | null => (solve(this.level) ?? [])[0] ?? null;
    const palSpot = (pick: () => Tile | null) => (): Spot | null => {
      const t = pick(); const L = this.lay(); const i = t ? paletteOf(this.level).indexOf(t) : -1;
      return i < 0 ? null : spotOf(L.palette[i]);
    };
    if (key === 'marsrover.turn') {
      return [
        { act: 'watch', hold: 2.4, at: roverSpot, say: 'Its eyes are its front.', sayNl: 'Zijn ogen zijn zijn voorkant.' },
        { act: 'tap', at: palSpot(first), say: 'Turn it, or drive it forward.', sayNl: 'Draai hem, of rijd vooruit.' },
      ];
    }
    if (key === 'marsrover.repeat') {
      return [{ act: 'tap', at: palSpot(() => 'x2'), say: 'This one does the next arrow twice.', sayNl: 'Deze doet de volgende pijl twee keer.' }];
    }
    return [
      { act: 'tap', at: palSpot(first), say: 'Put an arrow in the row.', sayNl: 'Leg een pijl in de rij.' },
      { act: 'watch', hold: 1.8, at: () => { const L = this.lay(); return L.slots[0] ? spotOf(L.slots[0]) : null; },
        say: 'Fill the row, then press play.', sayNl: 'Maak de rij vol, druk dan op start.' },
    ];
  }

  private taught(): void {
    if (this.lesson && !save.taught.includes(this.lesson)) { save.taught.push(this.lesson); persist(); }
    this.lesson = '';
  }

  /** Where the next square of a good drive is, for the hand that drags. */
  private nextSquare(): Spot | null {
    const d = nextDir(this.level, this.rover);
    if (d === null) return null;
    const L = this.lay();
    const nx = this.rover.x + [0, 1, 0, -1][d], ny = this.rover.y + [-1, 0, 1, 0][d];
    const c = this.cellCentre(L, nx, ny);
    return { x: c.x, y: c.y, r: L.cell * 0.5 };
  }

  /** The hand for a child who is stuck: the next good move, whatever kind of driving this is. */
  private stuckBeat(): Beat | null {
    if (this.running || this.homeT >= 0) return null;
    const L = this.lay();
    if (this.level.mode === 'drag') {
      return { act: 'drag', at: () => { const c = this.cellCentre(this.lay(), this.rover.x, this.rover.y); return { x: c.x, y: c.y, r: L.cell * 0.6 }; },
        to: () => this.nextSquare(), say: '', sayNl: '' };
    }
    if (this.level.mode === 'step') {
      const d = nextDir(this.level, this.rover);
      return d === null ? null : { act: 'tap', at: () => spotOf(this.lay().arrows[d]), say: '', sayNl: '' };
    }
    const hint = programHint(this.level, this.program);
    if (!hint) return null;
    if (hint.kind === 'play') return { act: 'tap', at: () => (this.lay().play ? spotOf(this.lay().play!) : null), say: '', sayNl: '' };
    if (hint.kind === 'remove') return { act: 'tap', at: () => spotOf(this.lay().slots[hint.index]), say: '', sayNl: '' };
    const i = paletteOf(this.level).indexOf(hint.tile);
    return i < 0 ? null : { act: 'tap', at: () => spotOf(this.lay().palette[i]), say: '', sayNl: '' };
  }

  // ---------- driving ----------

  /** One square under a finger or an arrow button. */
  private drive(dir: Dir): void {
    if (this.homeT >= 0) return;
    const res = move(this.field, this.rover, dir);
    this.rover = res.rover;
    if (res.bumped) {
      this.bump(dir);
      return;
    }
    sfx.drive();
    this.coach.played();
    if (res.picked >= 0) this.picked(res.picked);
    if (res.done) this.arrived();
  }

  private bump(dir: Dir): void {
    this.bumpT = 1; this.bumpDir = dir;
    sfx.bump();
    const L = this.lay();
    const c = this.cellCentre(L, this.rover.x + [0, 1, 0, -1][dir] * 0.45, this.rover.y + [-1, 0, 1, 0][dir] * 0.45);
    this.ps.spawn('dust', c.x, c.y, 6, { colour: '#f3d2ae', speed: 60 * this.u(), size: 5 * this.u(), max: 0.5 });
    // in the simple shape a bump is nothing at all; with the arrows it is counted for the stars
    if (this.level.mode === 'step') { this.bumps++; this.coach.trouble('wrong'); }
  }

  private picked(i: number): void {
    sfx.pick(this.rover.got.filter(Boolean).length - 1);
    const L = this.lay();
    const s = this.field.stones[i], c = this.cellCentre(L, s.x, s.y);
    this.ps.spawn('spark', c.x, c.y, 12, { colour: s.colour, speed: 150 * this.u(), size: 7 * this.u(), max: 0.8, spread: TAU });
  }

  private arrived(): void {
    this.homeT = 0;
    this.running = false;
    sfx.complete();
    const L = this.lay();
    const c = this.cellCentre(L, this.field.lander.x, this.field.lander.y);
    // the puff of dust the brief asks for: the rover settles on its lander
    this.ps.spawn('dust', c.x, c.y + L.cell * 0.2, 26, { colour: '#f6d9b8', speed: 120 * this.u(), size: 9 * this.u(), max: 1.1, grav: 40 });
    this.ps.spawn('spark', c.x, c.y - L.cell * 0.2, 10, { colour: '#fff1b0', speed: 140 * this.u(), size: 7 * this.u(), max: 0.9, spread: TAU });
    this.say(T('Home, with every stone.', 'Thuis, met alle stenen.'));
  }

  private finish(): void {
    this.phase = 'won'; this.phaseT = 0; this.cardPop = 0;
    if (this.easy) { this.earned = 3; return; }
    this.earned = starsFor(this.level, this.bumps, this.bumpedRuns);
    recordLevelResult(saveKey(this.level), this.earned, this.earned, true);
  }

  // ---------- the row ----------

  private edited(): void {
    this.home();
    this.coach.played();
  }

  private addTile(t: Tile): void {
    if (this.running || this.program.length >= this.level.slots) { sfx.tap(); return; }
    this.program.push(t);
    sfx.place(this.program.length);
    this.edited();
  }

  private removeTile(i: number): void {
    if (this.running || i >= this.program.length) return;
    this.program.splice(i, 1);
    sfx.remove();
    this.edited();
  }

  private play(): void {
    if (this.running) return;
    if (!this.program.length) { sfx.tap(); return; }
    this.home();
    this.runRes = run(this.level, this.program, this.field);
    this.running = true; this.runIdx = 0; this.runT = STEP_SECS * 0.6;
    this.trail = [{ x: this.rover.x, y: this.rover.y }];
    sfx.go();
  }

  private stepRun(): void {
    const res = this.runRes!;
    const s = res.steps[this.runIdx++];
    this.activeTile = s.tile; this.activeRep = s.rep;
    if (s.kind === 'bump') {
      this.rover = { ...this.rover, heading: s.heading };
      this.failTile = s.tile;
      this.running = false;
      this.bumpedRuns++;
      this.bump(s.heading);
      this.coach.trouble('wrong');
      this.say(T('Bump. The orange ring shows the tile.', 'Bots. De oranje ring wijst het vakje aan.'));
      return;
    }
    const before = this.rover.got.slice();
    this.rover = { x: s.x, y: s.y, heading: s.heading, got: this.rover.got.map((g, i) => g || i === s.picked) };
    if (s.kind === 'turn') sfx.turn(); else { sfx.drive(); this.trail.push({ x: s.x, y: s.y }); }
    if (s.picked >= 0 && !before[s.picked]) this.picked(s.picked);
    if (this.runIdx >= res.steps.length) {
      if (res.done) { this.arrived(); return; }
      this.running = false;
      this.short = true;
      this.activeTile = -1;
      this.say(T('Not home yet. Put more in the row.', 'Nog niet thuis. Leg er meer bij.'));
    }
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.phaseT += dt;
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    if (this.phase !== 'play') return;

    // the drawn rover eases after the real one: a square in DRIVE_SECS, a quarter turn as fast
    const k = Math.min(1, dt / (DRIVE_SECS * 0.45));
    const dx = this.rover.x - this.disp.x, dy = this.rover.y - this.disp.y;
    this.disp.x += dx * k; this.disp.y += dy * k;
    const want = angleOf(this.rover.heading);
    let da = want - this.disp.a;
    while (da > Math.PI) da -= TAU;
    while (da < -Math.PI) da += TAU;
    this.disp.a += da * k;
    if (Math.hypot(dx, dy) > 0.02) this.rolling = (this.rolling + dt * 3) % 1;
    this.bumpT = Math.max(0, this.bumpT - dt / BUMP_SECS);

    if (this.running) {
      this.runT += dt;
      if (this.runT >= STEP_SECS) { this.runT = 0; this.stepRun(); }
    }
    if (this.homeT >= 0) {
      this.homeT += dt;
      if (this.homeT >= HOME_HOLD) { this.homeT = -1; this.finish(); }
      return;
    }

    this.coach.update(dt);
    if (this.lesson && !this.coach.busy) this.taught();
    const quiet = !this.running && !this.dragging;
    if (quiet && !this.coach.busy) { this.coach.trouble('idle', dt); this.coach.offer(this.stuckBeat()); }
    this.quietRow = quiet && this.program.length && !this.short && this.failTile < 0 ? this.quietRow + dt : 0;
  }

  // ---------- input ----------

  private at(e: PointerEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left - this.sl, y: e.clientY - r.top - this.st };
  }

  private hitAt(p: { x: number; y: number }): string | null {
    for (let i = this.hits.length - 1; i >= 0; i--) if (inside(this.hits[i], p.x, p.y)) return this.hits[i].id;
    return null;
  }

  private onDown(e: PointerEvent): void {
    unlockAudio();
    const p = this.at(e);
    if (this.phase === 'play') {
      if (this.coach.tappedGuide(p.x, p.y)) return;
      // while the hand is still showing, a tap means "I have seen it"; once it has handed over, the
      // tap is the child's own and goes on to the game
      if (this.lesson && this.coach.busy && !this.coach.listening) { if (this.coach.did()) this.taught(); return; }
      if (this.coach.busy) { if (this.coach.did()) this.taught(); }
      this.coach.played();
    }
    // the rover is listed among the things to touch, but touching it is the start of a drag
    const hit = this.hitAt(p);
    const id = hit === 'rover' ? null : hit;
    this.held = id;
    if (id) {
      if (id.startsWith('level:')) {
        const i = Number(id.slice(6));
        if (this.unlocked(i)) { sfx.tap(); this.start(i); }
        else { sfx.bump(); this.lockTap = { i, t: this.t }; this.say(lockedLine(i, NL())); }
      } else if (id === 'retry') { sfx.tap(); this.start(this.easy ? this.easyIndex + 1 : this.levelIndex); }
      else if (id === 'next') { sfx.tap(); this.start(this.levelIndex + 1); }
      else if (id === 'levels') { sfx.tap(); this.phase = 'levels'; this.cardPop = 0; }
      else if (this.phase === 'play' && this.homeT < 0) {
        if (id.startsWith('tile:')) this.addTile(id.slice(5) as Tile);
        else if (id.startsWith('slot:')) this.removeTile(Number(id.slice(5)));
        else if (id === 'play') this.play();
        else if (id === 'clear') { if (!this.running && this.program.length) { this.program = []; sfx.remove(); this.edited(); } }
        else if (id.startsWith('arrow:')) this.drive(dirOfArrow(id.slice(6) as Tile));
      }
      return;
    }
    if (this.phase === 'play' && this.level.mode === 'drag' && this.homeT < 0) {
      this.dragging = true;
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has none */ }
      this.follow(p);
    }
  }

  private onMove(e: PointerEvent): void {
    if (!this.dragging) return;
    this.follow(this.at(e));
  }

  private onUp(): void { this.held = null; this.dragging = false; }

  /**
   * The simple shape: one square towards the finger along whichever way it is further, but only
   * once the drawn rover has caught up, so a fast finger is followed square by square and never
   * jumps. A rock in the way is a bump, at most one every half second, not a buzz.
   */
  private follow(p: { x: number; y: number }): void {
    if (this.homeT >= 0) return;
    if (Math.hypot(this.rover.x - this.disp.x, this.rover.y - this.disp.y) > 0.35) return;
    const L = this.lay();
    const fx = (p.x - L.bx) / L.cell - 0.5, fy = (p.y - L.by) / L.cell - 0.5;
    const dx = fx - this.rover.x, dy = fy - this.rover.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 0.6) return;
    const dir: Dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    const res = move(this.field, this.rover, dir);
    if (res.bumped) {
      if (this.t - this.lastBumpAt < 0.5) return;
      this.lastBumpAt = this.t;
    }
    this.drive(dir);
  }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    if (this.phase === 'levels') { this.drawLevels(); return; }
    const L = this.lay();
    paintBackdrop(ctx, this.w, this.h, Math.min(this.h * 0.16, 90 * L.u), this.t);
    this.drawWorld(L);
    this.drawGoal(L);
    if (this.level.mode === 'program') this.drawRow(L);
    if (this.level.mode === 'step') this.drawArrows(L);
    this.ps.draw(ctx);
    if (this.phase === 'play') this.coach.draw(ctx, this.w, this.h, L.u, NL(), (wt, s) => this.font(wt, s));
    if (this.phase === 'won') this.drawEnd();
    ctx.textAlign = 'left';
  }

  private drawWorld(L: Lay): void {
    const ctx = this.ctx, f = this.field, cell = L.cell;
    paintField(ctx, f, L.bx, L.by, cell, this.t);
    const lc = this.cellCentre(L, f.lander.x, f.lander.y);
    paintLander(ctx, lc.x, lc.y, cell, this.t, this.rover.got.every(Boolean) ? 0.6 + 0.4 * Math.sin(this.t * 3) : 0);
    // the tracks of the last run: where the row took the rover, in a dotted line
    if (this.trail.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(110, 50, 24, 0.35)'; ctx.lineWidth = Math.max(2, cell * 0.06);
      ctx.setLineDash([cell * 0.08, cell * 0.1]); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      this.trail.forEach((q, i) => { const c = this.cellCentre(L, q.x, q.y); if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y); });
      ctx.stroke();
      ctx.restore();
    }
    f.stones.forEach((s, i) => {
      if (this.rover.got[i]) return;
      const c = this.cellCentre(L, s.x, s.y);
      paintStone(ctx, c.x, c.y, cell * 0.24, s.colour, this.t);
    });
    // the rover, leaning into a bump
    const b = Math.sin(clamp(this.bumpT, 0, 1) * Math.PI) * 0.22;
    const bx = [0, 1, 0, -1][this.bumpDir] * b, by = [-1, 0, 1, 0][this.bumpDir] * b;
    const rc = this.cellCentre(L, this.disp.x + bx, this.disp.y + by);
    const carrying = f.stones.filter((_, i) => this.rover.got[i]).map(s => s.colour);
    paintRover(ctx, rc.x, rc.y, cell, this.disp.a, this.t, { bump: this.bumpT, carrying, rolling: this.rolling });
    if (this.level.mode === 'drag') this.hits.push({ id: 'rover', x: rc.x - cell * 0.45, y: rc.y - cell * 0.45, w: cell * 0.9, h: cell * 0.9 });
    // stopped short of home: a little question in a bubble over the rover
    if (this.short && !this.running) {
      const r = cell * 0.2, x = rc.x + cell * 0.38, y = rc.y - cell * 0.42 + Math.sin(this.t * 3) * 2;
      ctx.fillStyle = 'rgba(255,253,246,0.95)';
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#e0607e'; ctx.font = `900 ${Math.round(r * 1.4)}px Nunito, system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.fillText('?', x, y + r * 0.5);
    }
  }

  /** Top left: the stones to fetch, hollow until they are in the basket, and the lander to end on. */
  private drawGoal(L: Lay): void {
    const ctx = this.ctx, u = L.u, n = this.field.stones.length;
    const r = 12 * u, step = 32 * u;
    const pw = 22 * u + n * step + 26 * u + step, ph = 44 * u;
    glassPanel(ctx, 10 * u, 10 * u, pw, ph, 18 * u, 0.85);
    this.field.stones.forEach((s, i) => {
      const x = 10 * u + 22 * u + i * step, y = 10 * u + ph / 2;
      if (this.rover.got[i]) paintStone(ctx, x, y - 2 * u, r, s.colour, this.t, false);
      else {
        ctx.strokeStyle = s.colour; ctx.lineWidth = 2.5 * u; ctx.setLineDash([4 * u, 3 * u]);
        ctx.beginPath(); ctx.arc(x, y, r * 0.85, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
      }
    });
    // an arrow, then the lander: "and then home"
    const ax = 10 * u + 22 * u + n * step - 10 * u, ay = 10 * u + ph / 2;
    ctx.fillStyle = 'rgba(74, 38, 24, 0.55)';
    ctx.beginPath(); ctx.moveTo(ax + 12 * u, ay); ctx.lineTo(ax + 2 * u, ay - 7 * u); ctx.lineTo(ax + 2 * u, ay + 7 * u); ctx.closePath(); ctx.fill();
    paintLander(ctx, ax + 34 * u, ay, 34 * u, this.t, 0);
  }

  private drawRow(L: Lay): void {
    const ctx = this.ctx, u = L.u;
    const pal = paletteOf(this.level);
    // the boxes: filled ones are tiles a finger can take out again, empty ones show how many are left
    L.slots.forEach((r, i) => {
      const t = this.program[i];
      if (!t) {
        ctx.fillStyle = 'rgba(255, 246, 232, 0.35)';
        roundRectPath(ctx, r.x, r.y, r.w, r.h, r.w * 0.22); ctx.fill();
        ctx.strokeStyle = 'rgba(255, 246, 232, 0.85)'; ctx.lineWidth = 2 * u; ctx.setLineDash([5 * u, 4 * u]);
        roundRectPath(ctx, r.x + 1, r.y + 1, r.w - 2, r.h - 2, r.w * 0.22); ctx.stroke(); ctx.setLineDash([]);
        // after a short run, the next empty box breathes: "more here"
        if (this.short && i === this.program.length) {
          ctx.strokeStyle = `rgba(255, 216, 107, ${0.5 + 0.5 * Math.sin(this.t * 5)})`; ctx.lineWidth = 3.5 * u;
          roundRectPath(ctx, r.x - 2 * u, r.y - 2 * u, r.w + 4 * u, r.h + 4 * u, r.w * 0.26); ctx.stroke();
        }
        return;
      }
      const lit = this.running && (i === this.activeTile || i === this.activeRep);
      const fail = i === this.failTile;
      const shake = fail ? Math.sin(this.t * 40) * 3 * u * this.bumpT : 0;
      // a repeat and the tile it repeats are joined by a bracket underneath
      if (isRepeat(t) && this.program[i + 1] && !isRepeat(this.program[i + 1]) && L.slots[i + 1] && L.slots[i + 1].y === r.y) {
        ctx.fillStyle = 'rgba(224, 96, 126, 0.45)';
        roundRectPath(ctx, r.x - 2 * u, r.y + r.h * 0.78, L.slots[i + 1].x + r.w - r.x + 4 * u, r.h * 0.3, r.h * 0.15); ctx.fill();
      }
      ctx.save();
      ctx.translate(shake, lit ? -4 * u : 0);
      if (lit) {
        ctx.fillStyle = 'rgba(255, 240, 160, 0.9)';
        roundRectPath(ctx, r.x - 5 * u, r.y - 5 * u, r.w + 10 * u, r.h + 10 * u, r.w * 0.3); ctx.fill();
      }
      const face = chunkyButton(ctx, r.x, r.y, r.w, r.h * 0.92, { tone: TILE_TONE[t], pressed: this.held === `slot:${i}`, radius: r.w * 0.22 });
      paintTileIcon(ctx, t, r.x + r.w / 2, face.y + r.h * 0.46, r.w * 0.8);
      if (fail) {
        ctx.strokeStyle = '#ff7a2e'; ctx.lineWidth = 4 * u;
        roundRectPath(ctx, r.x - 4 * u, r.y - 4 * u, r.w + 8 * u, r.h + 8 * u, r.w * 0.3); ctx.stroke();
      }
      ctx.restore();
      this.hits.push({ id: `slot:${i}`, ...r });
    });
    // the tiles to choose from, on a shelf
    if (pal.length) {
      const a = L.palette[0], z = L.palette[pal.length - 1];
      ctx.fillStyle = 'rgba(90, 40, 20, 0.28)';
      roundRectPath(ctx, a.x - 8 * u, a.y - 6 * u, z.x + z.w - a.x + 16 * u, a.h + 14 * u, 14 * u); ctx.fill();
    }
    const full = this.program.length >= this.level.slots;
    pal.forEach((t, i) => {
      const r = L.palette[i];
      const face = chunkyButton(ctx, r.x, r.y, r.w, r.h * 0.92, { tone: TILE_TONE[t], pressed: this.held === `tile:${t}`, disabled: full || this.running, radius: r.w * 0.22 });
      ctx.save();
      if (full || this.running) ctx.globalAlpha = 0.5;
      paintTileIcon(ctx, t, r.x + r.w / 2, face.y + r.h * 0.46, r.w * 0.8);
      ctx.restore();
      this.hits.push({ id: `tile:${t}`, ...r });
    });
    // play, and the bin
    const p = L.play!;
    const breathe = this.quietRow > PLAY_NUDGE ? 1 + 0.05 * Math.sin(this.t * 5) : 1;
    ctx.save();
    ctx.translate(p.x + p.w / 2, p.y + p.h / 2); ctx.scale(breathe, breathe); ctx.translate(-(p.x + p.w / 2), -(p.y + p.h / 2));
    const pf = chunkyButton(ctx, p.x, p.y, p.w, p.h, { tone: '#4fae6e', pressed: this.held === 'play', disabled: !this.program.length || this.running });
    paintPlayIcon(ctx, p.x + p.w / 2, pf.y + p.h / 2, p.h * 0.8);
    ctx.restore();
    this.hits.push({ id: 'play', ...p });
    const c = L.clear!;
    const cf = chunkyButton(ctx, c.x, c.y, c.w, c.h, { tone: '#fdf6ec', pressed: this.held === 'clear', disabled: !this.program.length || this.running });
    ctx.save();
    if (!this.program.length || this.running) ctx.globalAlpha = 0.5;
    paintBinIcon(ctx, c.x + c.w / 2, cf.y + c.h / 2, c.h * 0.7, '#a0583a');
    ctx.restore();
    this.hits.push({ id: 'clear', ...c });
  }

  private drawArrows(L: Lay): void {
    const ctx = this.ctx;
    const names: Tile[] = ['up', 'right', 'down', 'left'];
    L.arrows.forEach((r, d) => {
      const t = names[d];
      const face = chunkyButton(ctx, r.x, r.y, r.w, r.h * 0.92, { tone: TILE_TONE[t], pressed: this.held === `arrow:${t}`, radius: r.w * 0.26 });
      paintTileIcon(ctx, t, r.x + r.w / 2, face.y + r.h * 0.46, r.w * 0.85);
      this.hits.push({ id: `arrow:${t}`, ...r });
    });
  }

  /** A button with a picture first and a word beside it, so it can be pressed without reading. */
  private button(id: string, icon: 'again' | 'next' | 'levels', label: string, x: number, y: number, bw: number, bh: number, tone: string, ink: string): void {
    const ctx = this.ctx, u = this.u();
    const face = chunkyButton(ctx, x, y, bw, bh, { tone, pressed: this.held === id });
    const ix = x + 24 * u, iy = face.y + bh / 2, s = 12 * u;
    ctx.save();
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineWidth = 3.2 * u; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (icon === 'again') {
      ctx.beginPath(); ctx.arc(ix, iy, s * 0.75, -Math.PI * 0.2, Math.PI * 1.45); ctx.stroke();
      const a = -Math.PI * 0.2, hx = ix + Math.cos(a) * s * 0.75, hy = iy + Math.sin(a) * s * 0.75;
      ctx.beginPath(); ctx.moveTo(hx + s * 0.4, hy - s * 0.05); ctx.lineTo(hx - s * 0.05, hy - s * 0.45); ctx.lineTo(hx - s * 0.15, hy + s * 0.25); ctx.closePath(); ctx.fill();
    } else if (icon === 'next') {
      ctx.beginPath(); ctx.moveTo(ix - s * 0.5, iy - s * 0.7); ctx.lineTo(ix + s * 0.4, iy); ctx.lineTo(ix - s * 0.5, iy + s * 0.7); ctx.stroke();
    } else {
      for (const [gx, gy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        roundRectPath(ctx, ix + gx * s * 0.42 - s * 0.32, iy + gy * s * 0.42 - s * 0.32, s * 0.64, s * 0.64, s * 0.14); ctx.fill();
      }
    }
    ctx.restore();
    ctx.fillStyle = ink;
    ctx.font = this.font('900', bh > 46 * u ? 14.5 : 12.5);
    ctx.textAlign = 'center';
    ctx.fillText(label, x + bw / 2 + 14 * u, face.y + bh * 0.62, bw - 50 * u);
    this.hits.push({ id, x, y, w: bw, h: bh });
  }

  private drawEnd(): void {
    const ctx = this.ctx, u = this.u();
    ctx.fillStyle = 'rgba(60, 24, 14, 0.42)';
    ctx.fillRect(0, 0, this.w, this.h);
    const pop = easeOutBack(clamp(this.cardPop, 0, 1));
    const three = !this.easy && this.levelIndex + 1 < LEVELS.length;
    const cw = Math.min(this.w - 24 * u, three ? 380 * u : 340 * u), ch = Math.min(this.h - 20 * u, this.easy ? 230 * u : 262 * u);
    const x = (this.w - cw) / 2, y = (this.h - ch) / 2;
    ctx.save();
    ctx.translate(this.w / 2, this.h / 2); ctx.scale(pop, pop); ctx.translate(-this.w / 2, -this.h / 2);
    glassPanel(ctx, x, y, cw, ch, 26 * u, 0.97);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 26 * u); ctx.clip();
    const band = ctx.createLinearGradient(0, y, 0, y + 100 * u);
    band.addColorStop(0, MARS.skyTop); band.addColorStop(1, 'rgba(251,217,191,0)');
    ctx.fillStyle = band; ctx.fillRect(x, y, cw, 100 * u);
    ctx.restore();
    ctx.textAlign = 'center';
    heading(ctx, T('Home again', 'Weer thuis'), this.w / 2, y + 42 * u, this.font('900', 22), MARS.ink);
    // the rover on its lander, with what it brought home beside it
    const cy = y + 92 * u;
    paintLander(ctx, this.w / 2 - 30 * u, cy, 56 * u, this.t, 0.5);
    paintRover(ctx, this.w / 2 - 30 * u, cy, 52 * u, -Math.PI / 2 + Math.sin(this.t * 2) * 0.1, this.t);
    this.field.stones.forEach((s, i) => paintStone(ctx, this.w / 2 + 14 * u + i * 26 * u, cy + 4 * u, 10 * u, s.colour, this.t));
    if (!this.easy) {
      for (let i = 0; i < 3; i++) {
        const shown = clamp(this.cardPop * 1.6 - i * 0.25, 0, 1);
        drawStar(ctx, this.w / 2 + (i - 1) * 40 * u, y + 148 * u, 16 * u, i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
      }
    }
    ctx.restore();
    const bh = 50 * u, by = y + ch - bh - 18 * u;
    if (this.easy) {
      const bw = Math.min(200 * u, cw - 40 * u);
      this.button('retry', 'again', T('One more', 'Nog een keer'), this.w / 2 - bw / 2, by, bw, bh, '#4fae6e', '#ffffff');
      return;
    }
    const n = three ? 3 : 2, gap = 8 * u;
    const bw = (cw - 24 * u - (n - 1) * gap) / n;
    const x0 = x + 12 * u;
    this.button('retry', 'again', T('Again', 'Opnieuw'), x0, by, bw, bh, '#4fae6e', '#ffffff');
    if (three) this.button('next', 'next', T('Next', 'Volgende'), x0 + bw + gap, by, bw, bh, '#fdfbf6', '#4a2618');
    this.button('levels', 'levels', T('All levels', 'Alle niveaus'), x0 + (bw + gap) * (n - 1), by, bw, bh, '#fdfbf6', '#4a2618');
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u(), w = this.w, h = this.h;
    paintBackdrop(ctx, w, h, Math.min(h * 0.22, 120 * u), this.t);
    ctx.textAlign = 'center';
    heading(ctx, T('Mars Rover', 'Marsrover'), w / 2, 46 * u, this.font('900', 26), MARS.ink);
    const cols = w > h ? 5 : w > 600 * u ? 3 : 2;
    const rows = Math.ceil(LEVELS.length / cols);
    const pad = 10 * u, top = 70 * u, bottom = GUIDE_KEEP + 4;
    const cw = Math.min(200 * u, (w - 24 * u - (cols - 1) * pad) / cols);
    const chh = Math.min(cw * 1.05, (h - top - bottom - (rows - 1) * pad) / rows);
    const x0 = (w - (cols * cw + (cols - 1) * pad)) / 2;
    LEVELS.forEach((lv, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = x0 + col * (cw + pad), y = top + row * (chh + pad);
      const open = this.unlocked(i);
      const prog = levelProgress(saveKey(lv));
      const appear = easeOutBack(clamp(this.cardPop * 1.5 - i * 0.06, 0, 1));
      const since = this.lockTap ? this.t - this.lockTap.t : Infinity;
      const shake = this.lockTap?.i === i && since < 0.5 ? Math.sin(since * 42) * 5 * u * (1 - since / 0.5) : 0;
      const pointed = this.lockTap !== null && since < 2.4 && i === this.firstUnfinished();
      ctx.save();
      ctx.translate(shake, 0);
      if (pointed) {
        ctx.strokeStyle = `rgba(255, 216, 107, ${0.6 + 0.4 * Math.sin(since * 7)})`; ctx.lineWidth = 4 * u;
        roundRectPath(ctx, x - 4 * u, y - 4 * u, cw + 8 * u, chh + 8 * u, 18 * u); ctx.stroke();
      }
      ctx.translate(x + cw / 2, y + chh / 2); ctx.scale(appear, appear); ctx.translate(-(x + cw / 2), -(y + chh / 2));
      ctx.save();
      ctx.shadowColor = 'rgba(80, 30, 10, 0.3)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = '#fff8ef';
      roundRectPath(ctx, x, y, cw, chh, 16 * u); ctx.fill();
      ctx.restore();
      // the field itself, small: the card shows what the level is
      const f = fieldOf(lv);
      const artH = chh - 30 * u;
      const cell = Math.min((cw - 16 * u) / f.w, (artH - 12 * u) / f.h);
      const fx = x + (cw - cell * f.w) / 2, fy = y + 8 * u + (artH - 8 * u - cell * f.h) / 2;
      paintField(ctx, f, fx, fy, cell, this.t);
      const lc = { x: fx + (f.lander.x + 0.5) * cell, y: fy + (f.lander.y + 0.5) * cell };
      paintLander(ctx, lc.x, lc.y, cell, this.t, 0);
      f.stones.forEach(s => paintStone(ctx, fx + (s.x + 0.5) * cell, fy + (s.y + 0.5) * cell, cell * 0.24, s.colour, this.t, false));
      paintRover(ctx, lc.x, lc.y, cell, angleOf(lv.heading), this.t);
      // a badge with how it is driven: the arrow buttons, a row, a repeat, or the turns
      const badge: Tile = lv.mode === 'step' ? 'up' : lv.turning ? 'turnL' : lv.repeat ? 'x2' : 'right';
      const br = 13 * u, bxx = x + cw - br - 6 * u, byy = y + br + 6 * u;
      ctx.fillStyle = lv.mode === 'step' ? '#4a6fb5' : TILE_TONE[badge];
      ctx.beginPath(); ctx.arc(bxx, byy, br, 0, TAU); ctx.fill();
      if (lv.mode === 'step') {
        for (const d of [0, 1, 2, 3]) {
          ctx.save(); ctx.translate(bxx, byy); ctx.rotate(d * Math.PI / 2);
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -br * 0.75); ctx.lineTo(-br * 0.25, -br * 0.4); ctx.lineTo(br * 0.25, -br * 0.4); ctx.closePath(); ctx.fill();
          ctx.restore();
        }
      } else paintTileIcon(ctx, badge, bxx, byy, br * 1.6);
      if (!open) {
        ctx.fillStyle = 'rgba(255, 248, 239, 0.55)';
        roundRectPath(ctx, x, y, cw, chh, 16 * u); ctx.fill();
        ctx.save();
        ctx.translate(x + cw / 2, y + artH / 2);
        ctx.fillStyle = 'rgba(74, 38, 24, 0.75)';
        ctx.beginPath(); ctx.arc(0, 0, 24 * u, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffe9a8'; ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3.4 * u;
        ctx.beginPath(); ctx.arc(0, -6 * u, 7.5 * u, Math.PI, 0); ctx.stroke();
        roundRectPath(ctx, -11 * u, -6 * u, 22 * u, 17 * u, 4 * u); ctx.fill();
        ctx.restore();
      }
      // the number, and the stars
      ctx.fillStyle = 'rgba(74, 38, 24, 0.8)';
      ctx.beginPath(); ctx.arc(x + 16 * u, y + chh - 15 * u, 11 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = this.font('900', 11); ctx.textAlign = 'center';
      ctx.fillText(`${i + 1}`, x + 16 * u, y + chh - 11 * u);
      for (let k = 0; k < 3; k++) drawStar(ctx, x + cw - 50 * u + k * 17 * u, y + chh - 15 * u, 7 * u, k < prog.stars);
      ctx.restore();
      this.hits.push({ id: `level:${i}`, x, y, w: cw, h: chh });
    });
  }
}
