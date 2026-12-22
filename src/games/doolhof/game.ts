/**
 * Doolhof - draw the way through a maze with your finger, and an animal walks along it.
 *
 * An ant to its sugar through tunnels under the grass, a hedgehog home through a hedge, a fish to
 * its anemone through the coral, a mouse through a cheese to its hole, a penguin over the ice to
 * its egg. The finger draws a glowing line from the animal; the animal follows it cell by cell. A
 * wall stops the line where it is, quietly: it is a wall, not a mistake. Going back along the line
 * takes it back in. The ladder:
 *
 *  - for three and under (`simpleNow`), one wide corridor with one or two bends and no side ways,
 *    so there is nothing to get wrong. Five worlds in turn, no stars;
 *  - levels 1 to 4: a generated maze that grows, and with it the side ways;
 *  - 5 and 6: three sweets to pick up first; the end waits, faded, until they are all in;
 *  - 7 and 8: a door in the way that opens once the key is picked up (8 has sweets as well);
 *  - 9 and 10: one-way arrows on a maze with loops.
 *
 * What it practises: looking ahead along a way before going, and finding a way through a space
 * (the brief's "aardrijkskunde": a map seen from above). Every maze is made anew from a seed, so a
 * level is never the same twice, and `./model.ts` proves it can always be done.
 *
 * The page is quiet (rule 6 in CLAUDE.md): the hand of the coach does the first swipe once, the
 * sweets, the key and the arrows each get one look the first time they appear, and after nine
 * quiet seconds or three bumps against a wall the first few steps of the good way light up softly
 * with a hand going along them. `say()` keeps a line for Suri's bubble, for a grown-up to read out.
 */

import { clamp, TAU } from '../../util/math';
import { GUIDE_KEEP, safeArea, uiScale } from '../../util/ui';
import { unlockAudio } from '../../util/audio';
import { levelProgress, persist, recordLevelResult, save } from '../../util/storage';
import {
  bleedEdges, chunkyButton, drawStar, easeOutBack, glassPanel, handCursor, heading, hexA, Particles, roundRectPath, type Ctx,
} from '../../render/look';
import { NL, T } from '../../util/lang';
import { speakLine } from '../../platform/voice';
import { simpleNow } from '../../platform/who';
import { Coach, STUCK_SECONDS, STUCK_WRONGS, type Beat, type Spot } from '../../platform/coach';
import {
  DX, DY, KEY_BIT, LEVELS, SIMPLE_LEVELS, allCandies, arrived, lockedLine, makeMaze, neighbour, pickAt,
  solveFrom, starsFor, stepToward, xyOf, type Dir, type Level, type Maze, type WorldId,
} from './model';
import {
  ARRIVE_BURST, WORLD, paintAnimal, paintArrow, paintBackdrop, paintCandy, paintDoor, paintGoal, paintKey, paintMaze,
} from './paint';
import { doolhofSfx as sfx } from './doolhofsfx';

type Phase = 'levels' | 'play' | 'won';
interface Rect { x: number; y: number; w: number; h: number }
interface Hit extends Rect { id: string }
interface Lay { u: number; bx: number; by: number; cell: number }

const saveKey = (l: Level): string => `doolhof:${l.id}`;
const inside = (r: Rect, x: number, y: number): boolean => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** Seconds from arriving to the card: long enough to see the end do its small thing. */
const ARRIVE_HOLD = 1.9;
/** Seconds between two bumps that count, so a finger held against a wall is one bump, not sixty. */
const BUMP_GAP = 0.6;
/** How many cells of the good way the hint lights. A product decision: enough to see a turn. */
const HINT_CELLS = 4;
/** Cells per second the drawn animal walks at most; it never jumps. */
const WALK_SPEED = 9;

const GOAL_NAME: Record<WorldId, [string, string]> = {
  ant: ['the ant to the sugar', 'de mier naar de suiker'],
  hedgehog: ['the hedgehog home', 'de egel naar huis'],
  fish: ['the fish to its anemone', 'de vis naar zijn anemoon'],
  mouse: ['the mouse to its hole', 'de muis naar zijn hol'],
  penguin: ['the penguin to its egg', 'de pinguïn naar zijn ei'],
};
const ARRIVED: Record<WorldId, [string, string]> = {
  ant: ['Sugar', 'Suiker'],
  hedgehog: ['Home', 'Thuis'],
  fish: ['Safe and sound', 'Veilig thuis'],
  mouse: ['In its hole', 'In zijn hol'],
  penguin: ['Hello, little one', 'Dag, kleintje'],
};

function lineFor(l: Level): string {
  const [en, nl] = GOAL_NAME[l.world];
  if (l.candies) return T(`Fetch the three candies, then take ${en}.`, `Haal de drie snoepjes, breng dan ${nl}.`);
  if (l.key) return T(`Fetch the key for the door, then take ${en}.`, `Haal de sleutel voor de deur, breng dan ${nl}.`);
  if (l.arrows) return T(`Help ${en}. An arrow goes only one way.`, `Help ${nl}. Een pijl gaat maar één kant op.`);
  return T(`Help ${en}. Draw the way with your finger.`, `Help ${nl}. Trek de weg met je vinger.`);
}

export class Doolhof {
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
  private easyIndex = 0;
  private levelIndex = 0;
  private level: Level = LEVELS[0];
  private maze: Maze = makeMaze(LEVELS[0], 1);
  private seed = Math.floor(Math.random() * 1e9);

  // the walk
  private head = 0;
  private mask = 0;
  private path: number[] = [];
  private visited = new Set<number>();
  private steps = 0;
  private best = 0;
  private disp = { x: 0, y: 0 };
  private face = 1;
  private walk = 0;
  private arriveT = -1;
  private doorT = -1;
  private earned = 0;

  // the finger
  private dragging = false;
  private finger: { x: number; y: number } | null = null;
  private lastBumpAt = -10;
  private bumpCell = -1;
  private bumpDir: Dir = 0;
  private bumpT = 0;

  // help
  private quiet = 0;
  private bumps = 0;
  private hint = false;
  private goalNudge = 0;
  private coach = new Coach();
  private lessons: string[] = [];

  private hits: Hit[] = [];
  private held: string | null = null;
  private ps = new Particles();
  private note = '';
  private cardPop = 0;
  private lockTap: { i: number; t: number } | null = null;
  private previews = new Map<number, Maze>();

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    canvas.addEventListener('pointerdown', e => this.onDown(e));
    canvas.addEventListener('pointermove', e => this.onMove(e));
    canvas.addEventListener('pointerup', () => this.onUp());
    canvas.addEventListener('pointercancel', () => this.onUp());
    (window as unknown as { __doolhof?: Doolhof }).__doolhof = this;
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
    else this.note = T('Pick a maze. One with a lock opens after the one before it.', 'Kies een doolhof. Een met een slotje gaat open na die ervoor.');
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
    const m = this.maze;
    return {
      phase: this.phase, level: this.level.id, easy: this.easy, world: this.level.world, seed: m.seed,
      maze: { w: m.w, h: m.h, start: m.start, goal: m.goal, candies: m.candies, key: m.key, door: m.door, oneway: m.oneway },
      head: this.head, at: this.cellXY(this.head), mask: this.mask, path: this.path.slice(), steps: this.steps, best: this.best,
      arrived: this.arriveT >= 0, earned: this.earned, hint: this.hint, bumps: this.bumps,
      coach: this.coach.busy, lessons: this.lessons.slice(), note: this.note, size: { w: this.w, h: this.h }, cell: Math.round(this.lay().cell),
      buttons: this.hits.map(b => ({ id: b.id, x: Math.round(b.x + b.w / 2), y: Math.round(b.y + b.h / 2), w: Math.round(b.w), h: Math.round(b.h) })),
    };
  }

  /** Test hook: the screen position of a cell, in the canvas's own coordinates. */
  debugCell(i: number): { x: number; y: number } { return this.cellXY(i); }
  /** Test hook: the good way from where the animal is now. */
  debugRoute(): number[] { return solveFrom(this.maze, this.head, this.mask) ?? []; }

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
   * The maze fills what is left once the top band (the goal on the left, the way home on the
   * right) and Suri's corner are kept free. On a tall screen Suri's corner is a band along the
   * bottom; on a wide one a column on the left.
   */
  private lay(): Lay {
    const u = this.u(), w = this.w, h = this.h, m = this.maze;
    const keep = GUIDE_KEEP + 4;
    const top = 66 * u;
    const area = h >= w
      ? { x: 14 * u, y: top, w: w - 28 * u, h: h - top - keep - 4 * u }
      : { x: keep + 4 * u, y: top, w: w - keep - 4 * u - 16 * u, h: h - top - 12 * u };
    const cell = Math.max(10, Math.min(area.w / (m.w + 0.3), area.h / (m.h + 0.3), (this.level.simple ? 130 : 96) * u));
    return { u, cell, bx: area.x + (area.w - cell * m.w) / 2, by: area.y + (area.h - cell * m.h) / 2 };
  }

  private centre(L: Lay, x: number, y: number): { x: number; y: number } {
    return { x: L.bx + (x + 0.5) * L.cell, y: L.by + (y + 0.5) * L.cell };
  }
  private cellXY(i: number): { x: number; y: number } {
    const L = this.lay(); const p = xyOf(this.maze, i); const c = this.centre(L, p.x, p.y);
    return { x: Math.round(c.x), y: Math.round(c.y) };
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
    // a new maze every time; a phone on its side gets it turned so it fills the screen
    this.seed = (this.seed * 1103515245 + 12345 + Date.now()) >>> 0;
    this.maze = makeMaze(this.level, this.seed, this.w > this.h);
    this.head = this.maze.start;
    this.mask = 0;
    this.path = [this.head];
    this.visited = new Set([this.head]);
    this.steps = 0;
    this.best = solveFrom(this.maze, this.maze.start, 0)?.length ?? 0;
    const p = xyOf(this.maze, this.head);
    this.disp = { x: p.x, y: p.y };
    this.face = p.x < this.maze.w / 2 ? 1 : -1;
    this.arriveT = -1; this.doorT = -1; this.earned = 0;
    this.dragging = false; this.finger = null;
    this.quiet = 0; this.bumps = 0; this.hint = false; this.goalNudge = 0;
    this.phase = 'play'; this.cardPop = 0;
    this.ps.clear();
    this.say(lineFor(this.level));
    this.teach();
  }

  /**
   * The lessons this maze needs and has not had: the first swipe, then one look at whatever is
   * new (the sweets, the key and its door, an arrow). Each is given once and saved in `taught`.
   */
  private teach(): void {
    const beats: Beat[] = [];
    this.lessons = [];
    const want = (key: string, b: Beat[]): void => {
      if (save.taught.includes(key)) return;
      this.lessons.push(key); beats.push(...b);
    };
    const m = this.maze;
    const spotCell = (i: number, r = 0.55) => (): Spot => { const c = this.cellXY(i); return { x: c.x, y: c.y, r: this.lay().cell * r }; };
    want('doolhof.drag', [{
      act: 'drag', at: spotCell(m.start, 0.5), to: () => this.demoTo(),
      say: 'Draw the way with your finger.', sayNl: 'Trek de weg met je vinger.',
    }]);
    if (m.candies.length) {
      want('doolhof.candy', [{ act: 'watch', hold: 2.4, at: spotCell(m.candies[0]), say: 'First the candies.', sayNl: 'Eerst de snoepjes.' }]);
    }
    if (m.key >= 0 && m.door) {
      const d = m.door;
      want('doolhof.key', [
        { act: 'watch', hold: 2.2, at: spotCell(m.key), say: 'The key ...', sayNl: 'De sleutel ...' },
        { act: 'watch', hold: 2.2, at: () => { const a = this.cellXY(d.a), b = this.cellXY(d.b); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: this.lay().cell * 0.55 }; },
          say: '... opens the door.', sayNl: '... maakt de deur open.' },
      ]);
    }
    if (m.oneway.length) {
      const o = m.oneway[0];
      want('doolhof.arrow', [{ act: 'watch', hold: 2.6, at: () => { const a = this.cellXY(o.a), b = this.cellXY(o.b); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, r: this.lay().cell * 0.5 }; },
        say: 'An arrow goes one way only.', sayNl: 'Een pijl gaat maar één kant op.' }]);
    }
    // the swipe is shown last, so the hand hands over to the child's own finger
    const drag = beats.findIndex(b => b.act === 'drag');
    if (drag >= 0) beats.push(...beats.splice(drag, 1));
    this.coach.start(beats, false);
    if (!this.coach.busy) this.lessons = [];
  }

  /** Where the demonstrated swipe ends: the last cell of the first straight stretch of the good way. */
  private demoTo(): Spot | null {
    const route = solveFrom(this.maze, this.head, this.mask) ?? [];
    if (!route.length) return null;
    let end = route[0];
    const a = xyOf(this.maze, this.head), b = xyOf(this.maze, route[0]);
    const dx = b.x - a.x, dy = b.y - a.y;
    for (let k = 1; k < Math.min(3, route.length); k++) {
      const p = xyOf(this.maze, route[k - 1]), q = xyOf(this.maze, route[k]);
      if (q.x - p.x !== dx || q.y - p.y !== dy) break;
      end = route[k];
    }
    const c = this.cellXY(end);
    return { x: c.x, y: c.y, r: this.lay().cell * 0.45 };
  }

  private taught(): void {
    let changed = false;
    for (const k of this.lessons) if (!save.taught.includes(k)) { save.taught.push(k); changed = true; }
    if (changed) persist();
    this.lessons = [];
  }

  // ---------- walking ----------

  private stepTo(d: Dir): void {
    const m = this.maze;
    const j = neighbour(m, this.head, d);
    if (j < 0) return;
    const at = this.path.lastIndexOf(j);
    if (at >= 0) this.path.length = at + 1; // back along the line: it comes back in
    else this.path.push(j);
    this.head = j;
    this.visited.add(j);
    this.steps++;
    if (DX[d]) this.face = DX[d];
    this.quiet = 0; this.bumps = 0; this.hint = false;
    this.coach.played();
    // the swipe the hand showed has been copied: the lesson is done
    if (this.coach.busy && this.coach.listening && this.coach.did()) this.taught();
    sfx.step(this.path.length);
    const before = this.mask;
    this.mask = pickAt(m, j, this.mask);
    const L = this.lay(), p = xyOf(m, j), c = this.centre(L, p.x, p.y);
    if (this.mask !== before) {
      if ((this.mask & KEY_BIT) && !(before & KEY_BIT)) {
        sfx.key();
        this.doorT = 0;
        this.ps.spawn('spark', c.x, c.y, 14, { colour: '#ffd23f', speed: 150 * L.u, size: 7 * L.u, max: 0.8 });
      } else {
        const k = m.candies.indexOf(j);
        sfx.pick(k);
        this.ps.spawn('spark', c.x, c.y, 12, { colour: ['#ff6f91', '#5ec8f2', '#8ee07a'][k % 3], speed: 140 * L.u, size: 7 * L.u, max: 0.8 });
      }
    }
    if (j === m.goal && !arrived(m, j, this.mask)) this.goalNudge = 1.6;
    if (arrived(m, j, this.mask)) this.arrive();
  }

  private arrive(): void {
    this.arriveT = 0;
    this.dragging = false; this.finger = null; this.hint = false;
    sfx.complete();
    const L = this.lay(), p = xyOf(this.maze, this.maze.goal), c = this.centre(L, p.x, p.y);
    const b = ARRIVE_BURST[this.level.world];
    this.ps.spawn(b.kind, c.x, c.y - L.cell * 0.2, 18, { colour: b.colour, speed: 140 * L.u, size: 9 * L.u, max: 1.2, grav: b.kind === 'bubble' ? -60 : 120 });
    this.say(T(ARRIVED[this.level.world][0], ARRIVED[this.level.world][1]));
  }

  private finish(): void {
    this.phase = 'won'; this.cardPop = 0;
    if (this.easy) { this.earned = 3; return; }
    this.earned = starsFor(this.steps, this.best);
    recordLevelResult(saveKey(this.level), this.earned, this.earned, true);
  }

  private bump(d: Dir): void {
    if (this.t - this.lastBumpAt < BUMP_GAP) return;
    this.lastBumpAt = this.t;
    this.bumpCell = this.head; this.bumpDir = d; this.bumpT = 1;
    this.bumps++;
    sfx.bump();
  }

  /**
   * The finger is somewhere over the maze: walk toward it, one cell at a time and only once the
   * drawn animal has caught up, so a quick finger is followed step by step and never skips. Where
   * the walls allow no step toward it, the line stops, and a finger pulled well past a wall is one
   * soft bump.
   */
  private follow(): void {
    if (!this.finger || this.arriveT >= 0) return;
    const p = xyOf(this.maze, this.head);
    if (Math.hypot(p.x - this.disp.x, p.y - this.disp.y) > 0.4) return;
    const L = this.lay();
    const fx = (this.finger.x - L.bx) / L.cell - 0.5, fy = (this.finger.y - L.by) / L.cell - 0.5;
    const d = stepToward(this.maze, this.head, this.mask, fx, fy);
    if (d !== null) { this.stepTo(d); return; }
    const dx = fx - p.x, dy = fy - p.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 0.75) {
      this.bump((Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0)) as Dir);
    }
  }

  // ---------- update ----------

  private update(dt: number): void {
    this.cardPop = Math.min(1, this.cardPop + dt * 2.6);
    this.ps.update(dt);
    if (this.phase !== 'play') return;

    // the drawn animal walks after the real one, never faster than WALK_SPEED
    const p = xyOf(this.maze, this.head);
    const dx = p.x - this.disp.x, dy = p.y - this.disp.y, dist = Math.hypot(dx, dy);
    const stepLen = Math.min(dist, WALK_SPEED * dt);
    if (dist > 0.001) { this.disp.x += dx / dist * stepLen; this.disp.y += dy / dist * stepLen; this.walk = (this.walk + dt * 4) % 1; }
    this.bumpT = Math.max(0, this.bumpT - dt * 2.5);
    this.goalNudge = Math.max(0, this.goalNudge - dt);
    if (this.doorT >= 0 && this.doorT < 1) {
      const was = this.doorT;
      this.doorT = Math.min(1, this.doorT + dt * 1.4);
      if (was < 0.2 && this.doorT >= 0.2) sfx.door();
    }

    if (this.arriveT >= 0) {
      this.arriveT += dt;
      if (this.arriveT >= ARRIVE_HOLD) { this.arriveT = -1; this.finish(); }
      return;
    }
    if (this.dragging) this.follow();

    this.coach.update(dt);
    if (this.lessons.length && !this.coach.busy) this.taught();
    // stuck: nine quiet seconds or three bumps light the first few steps of the good way
    if (!this.dragging && !this.coach.busy) this.quiet += dt;
    if (!this.hint && (this.quiet >= STUCK_SECONDS || this.bumps >= STUCK_WRONGS)) { this.hint = true; this.bumps = 0; }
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
      // while the hand is still showing, a touch means "I have seen it"; once it has handed
      // over, the touch is the child's own and goes on to the maze
      if (this.lessons.length && this.coach.busy && !this.coach.listening) { if (this.coach.did()) this.taught(); return; }
      this.coach.played();
    }
    const hit = this.hitAt(p);
    const id = hit === 'animal' ? null : hit;
    this.held = id;
    if (id) {
      if (id.startsWith('level:')) {
        const i = Number(id.slice(6));
        if (this.unlocked(i)) { sfx.tap(); this.start(i); }
        else { sfx.bump(); this.lockTap = { i, t: this.t }; this.say(lockedLine(i, NL())); }
      } else if (id === 'retry') { sfx.tap(); this.start(this.easy ? this.easyIndex + 1 : this.levelIndex); }
      else if (id === 'next') { sfx.tap(); this.start(this.levelIndex + 1); }
      else if (id === 'levels') { sfx.tap(); this.phase = 'levels'; this.cardPop = 0; }
      return;
    }
    if (this.phase === 'play' && this.arriveT < 0) {
      this.dragging = true;
      this.finger = p;
      this.quiet = 0;
      try { this.canvas.setPointerCapture(e.pointerId); } catch { /* a synthetic pointer has none */ }
    }
  }

  private onMove(e: PointerEvent): void {
    if (!this.dragging) return;
    this.finger = this.at(e);
    this.quiet = 0;
    this.follow();
  }

  private onUp(): void { this.held = null; this.dragging = false; this.finger = null; }

  // ---------- drawing ----------

  private draw(): void {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.translate(this.sl, this.st);
    this.hits = [];
    if (this.phase === 'levels') { this.drawLevels(); return; }
    const L = this.lay();
    paintBackdrop(ctx, this.level.world, this.w, this.h, this.t);
    this.drawWorld(L);
    this.drawGoalPanel(L);
    this.ps.draw(ctx);
    if (this.phase === 'play') this.coach.draw(ctx, this.w, this.h, L.u, NL(), (wt, s) => this.font(wt, s));
    if (this.phase === 'won') this.drawEnd();
    ctx.textAlign = 'left';
  }

  private drawWorld(L: Lay): void {
    const ctx = this.ctx, m = this.maze, cell = L.cell, world = this.level.world, pal = WORLD[world];
    paintMaze(ctx, m, world, L.bx, L.by, cell, !!this.level.simple);
    const C = (i: number): { x: number; y: number } => { const p = xyOf(m, i); return this.centre(L, p.x, p.y); };

    // where you have been: a soft glow on every cell walked
    ctx.fillStyle = hexA(pal.glow, 0.22);
    for (const i of this.visited) { const c = C(i); ctx.beginPath(); ctx.arc(c.x, c.y, cell * 0.3, 0, TAU); ctx.fill(); }

    // the arrows, the door, the sweets and the key
    for (const o of m.oneway) {
      const a = C(o.a), b = C(o.b);
      const d = ([0, 1, 2, 3] as Dir[]).find(dd => neighbour(m, o.a, dd) === o.b)!;
      paintArrow(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, d, cell, this.t);
    }
    if (m.door) {
      const a = C(m.door.a), b = C(m.door.b);
      paintDoor(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(a.x - b.x) > 1, cell, this.doorT < 0 ? 0 : this.doorT);
    }
    m.candies.forEach((c, k) => { if (!(this.mask & (1 << k))) { const p = C(c); paintCandy(ctx, p.x, p.y, cell * 0.62, k, this.t); } });
    if (m.key >= 0 && !(this.mask & KEY_BIT)) { const p = C(m.key); paintKey(ctx, p.x, p.y, cell * 0.62, this.t); }

    // the end, waiting faded until every sweet is in
    const g = C(m.goal);
    const ready = (this.mask & allCandies(m)) === allCandies(m) ? 1 : 0;
    const arrive = this.arriveT >= 0 ? clamp(this.arriveT / (ARRIVE_HOLD * 0.8), 0, 1) : this.phase === 'won' ? 1 : 0;
    paintGoal(ctx, world, g.x, g.y, cell * 0.92, this.t, ready, arrive);

    // the line: from the start to the animal, glowing
    if (this.path.length > 1) {
      ctx.save();
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      const pts = this.path.map(C);
      // the last bit follows the drawn animal, so the line grows as it walks
      pts[pts.length - 1] = this.centre(L, this.disp.x, this.disp.y);
      for (const [wd, col] of [[0.3, hexA(pal.glow, 0.35)], [0.12, hexA(pal.glow, 0.95)], [0.045, 'rgba(255,255,255,0.85)']] as Array<[number, string]>) {
        ctx.strokeStyle = col; ctx.lineWidth = cell * wd;
        ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y))); ctx.stroke();
      }
      ctx.restore();
    }

    // the hint: the next few cells of the good way, breathing, and a hand walking along them
    if (this.hint && this.arriveT < 0) {
      const route = (solveFrom(m, this.head, this.mask) ?? []).slice(0, HINT_CELLS);
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 3.4);
      route.forEach((i, k) => {
        const c = C(i);
        ctx.fillStyle = hexA(pal.glow, (0.4 + 0.35 * pulse) * (1 - k * 0.18));
        ctx.beginPath(); ctx.arc(c.x, c.y, cell * 0.17, 0, TAU); ctx.fill();
      });
      if (route.length) {
        const pts = [C(this.head), ...route.map(C)];
        const f = (this.t * 0.8) % 1 * (pts.length - 1);
        const k = Math.floor(f), r = f - k;
        const a = pts[k], b = pts[Math.min(pts.length - 1, k + 1)];
        handCursor(ctx, a.x + (b.x - a.x) * r, a.y + (b.y - a.y) * r + cell * 0.1, Math.min(24 * L.u, cell * 0.4), 0.6);
      }
    }

    // the animal, leaning into a wall it bumped
    const lean = Math.sin(this.bumpT * Math.PI) * 0.12;
    const ax = this.disp.x + DX[this.bumpDir] * lean, ay = this.disp.y + DY[this.bumpDir] * lean;
    const ac = this.centre(L, ax, ay);
    const hop = this.arriveT >= 0 ? (this.arriveT * 1.6) % 1 : 0;
    paintAnimal(ctx, world, ac.x, ac.y, cell * 0.78, { face: this.face, walk: this.walk, hop, t: this.t });
    if (this.phase === 'play' && this.arriveT < 0) this.hits.push({ id: 'animal', x: ac.x - cell * 0.4, y: ac.y - cell * 0.4, w: cell * 0.8, h: cell * 0.8 });

    // a wall that was bumped flashes once, softly, on the side the finger pushed
    if (this.bumpT > 0 && this.bumpCell >= 0) {
      const c = C(this.bumpCell);
      ctx.strokeStyle = `rgba(255, 255, 255, ${this.bumpT * 0.8})`; ctx.lineWidth = cell * 0.07; ctx.lineCap = 'round';
      const ex = c.x + DX[this.bumpDir] * cell * 0.5, ey = c.y + DY[this.bumpDir] * cell * 0.5;
      ctx.beginPath(); ctx.moveTo(ex - DY[this.bumpDir] * cell * 0.3, ey - DX[this.bumpDir] * cell * 0.3); ctx.lineTo(ex + DY[this.bumpDir] * cell * 0.3, ey + DX[this.bumpDir] * cell * 0.3); ctx.stroke();
    }
  }

  /** Top left: what this walk is for, in pictures: the sweets and the key to fetch, then the end. */
  private drawGoalPanel(L: Lay): void {
    const ctx = this.ctx, u = L.u, m = this.maze, world = this.level.world;
    const step = 28 * u, ph = 46 * u;
    const items = m.candies.length + (m.key >= 0 ? 1 : 0);
    // with things to fetch the panel shows those and the end; without, the animal and the end. It
    // has to stay clear of the two round buttons at the top right on a 320-point phone.
    const pw = items ? 14 * u + items * step + 22 * u + 46 * u : 14 * u + 34 * u + 16 * u + 46 * u;
    const x0 = 10 * u, y0 = 10 * u, cy = y0 + ph / 2;
    glassPanel(ctx, x0, y0, pw, ph, 18 * u, 0.85);
    let x = x0 + 14 * u + step / 2;
    const nudge = this.goalNudge > 0 ? 1 + 0.15 * Math.sin(this.t * 14) : 1;
    m.candies.forEach((_, k) => {
      const got = !!(this.mask & (1 << k));
      ctx.save(); ctx.translate(x, cy); if (!got) ctx.scale(nudge, nudge);
      paintCandy(ctx, 0, 0, 30 * u, k, this.t, !got);
      ctx.restore();
      x += step;
    });
    if (m.key >= 0) { paintKey(ctx, x, cy, 30 * u, this.t, !(this.mask & KEY_BIT)); x += step; }
    if (!items) { paintAnimal(ctx, world, x + 3 * u, cy, 32 * u, { face: 1, walk: 0, hop: 0, t: this.t }); x += 34 * u; }
    x -= step / 2 - 6 * u;
    ctx.fillStyle = 'rgba(40, 40, 60, 0.45)';
    ctx.beginPath(); ctx.moveTo(x + 10 * u, cy); ctx.lineTo(x, cy - 7 * u); ctx.lineTo(x, cy + 7 * u); ctx.closePath(); ctx.fill();
    paintGoal(ctx, world, x + 34 * u, cy + 2 * u, 36 * u, this.t, 1, 0);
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
    const ctx = this.ctx, u = this.u(), world = this.level.world, pal = WORLD[world];
    ctx.fillStyle = 'rgba(20, 24, 40, 0.4)';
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
    const band = ctx.createLinearGradient(0, y, 0, y + 110 * u);
    band.addColorStop(0, pal.skyTop); band.addColorStop(1, hexA(pal.skyLow, 0));
    ctx.fillStyle = band; ctx.fillRect(x, y, cw, 110 * u);
    ctx.restore();
    ctx.textAlign = 'center';
    heading(ctx, T(ARRIVED[world][0], ARRIVED[world][1]), this.w / 2, y + 42 * u, this.font('900', 22), pal.ink);
    // the animal beside its end, still glad
    const cy = y + 94 * u;
    paintGoal(ctx, world, this.w / 2 + 26 * u, cy, 64 * u, this.t, 1, 1);
    paintAnimal(ctx, world, this.w / 2 - 30 * u, cy + 4 * u, 56 * u, { face: 1, walk: 0, hop: (this.t * 0.8) % 1, t: this.t });
    if (!this.easy) {
      for (let i = 0; i < 3; i++) {
        const shown = clamp(this.cardPop * 1.6 - i * 0.25, 0, 1);
        drawStar(ctx, this.w / 2 + (i - 1) * 40 * u, y + 150 * u, 16 * u, i < this.earned, i < this.earned ? easeOutBack(shown) : 1);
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
    if (three) this.button('next', 'next', T('Next', 'Volgende'), x0 + bw + gap, by, bw, bh, '#fdfbf6', '#28324a');
    this.button('levels', 'levels', T('All levels', 'Alle niveaus'), x0 + (bw + gap) * (n - 1), by, bw, bh, '#fdfbf6', '#28324a');
  }

  private previewOf(l: Level): Maze {
    let m = this.previews.get(l.id);
    if (!m) { m = makeMaze(l, 4242 + l.id * 31); this.previews.set(l.id, m); }
    return m;
  }

  private drawLevels(): void {
    const ctx = this.ctx, u = this.u(), w = this.w, h = this.h;
    paintBackdrop(ctx, 'hedgehog', w, h, this.t);
    ctx.textAlign = 'center';
    heading(ctx, T('Maze', 'Doolhof'), w / 2, 46 * u, this.font('900', 26), '#2e4a1f');
    const cols = w > h ? 5 : w > 600 * u ? 3 : 2;
    const rows = Math.ceil(LEVELS.length / cols);
    const pad = 10 * u, top = 70 * u, bottom = GUIDE_KEEP + 4;
    const cw = Math.min(200 * u, (w - 24 * u - (cols - 1) * pad) / cols);
    const chh = Math.min(cw * 1.1, (h - top - bottom - (rows - 1) * pad) / rows);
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
      ctx.shadowColor = 'rgba(30, 50, 20, 0.3)'; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 4 * u;
      ctx.fillStyle = WORLD[lv.world].skyLow;
      roundRectPath(ctx, x, y, cw, chh, 16 * u); ctx.fill();
      ctx.restore();
      // the maze itself, small, with its animal and its end: the card shows what the level is
      const m = this.previewOf(lv);
      const artH = chh - 30 * u;
      const cell = Math.min((cw - 22 * u) / m.w, (artH - 14 * u) / m.h);
      const fx = x + (cw - cell * m.w) / 2, fy = y + 10 * u + (artH - 10 * u - cell * m.h) / 2;
      paintMaze(ctx, m, lv.world, fx, fy, cell, false);
      const at = (i2: number): { x: number; y: number } => { const p = xyOf(m, i2); return { x: fx + (p.x + 0.5) * cell, y: fy + (p.y + 0.5) * cell }; };
      const s0 = at(m.start), g0 = at(m.goal);
      paintGoal(ctx, lv.world, g0.x, g0.y, cell * 0.95, this.t, 1, 0);
      m.candies.forEach((c, k) => { const p = at(c); paintCandy(ctx, p.x, p.y, cell * 0.7, k, this.t); });
      if (m.key >= 0) { const p = at(m.key); paintKey(ctx, p.x, p.y, cell * 0.7, this.t); }
      for (const o of m.oneway) { const a = at(o.a), b = at(o.b); paintArrow(ctx, (a.x + b.x) / 2, (a.y + b.y) / 2, ([0, 1, 2, 3] as Dir[]).find(d => neighbour(m, o.a, d) === o.b)!, cell, this.t); }
      paintAnimal(ctx, lv.world, s0.x, s0.y, cell * 0.95, { face: 1, walk: 0, hop: 0, t: this.t });
      if (!open) {
        ctx.fillStyle = 'rgba(255, 252, 244, 0.55)';
        roundRectPath(ctx, x, y, cw, chh, 16 * u); ctx.fill();
        ctx.save();
        ctx.translate(x + cw / 2, y + artH / 2);
        ctx.fillStyle = 'rgba(40, 50, 40, 0.75)';
        ctx.beginPath(); ctx.arc(0, 0, 24 * u, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffe9a8'; ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3.4 * u;
        ctx.beginPath(); ctx.arc(0, -6 * u, 7.5 * u, Math.PI, 0); ctx.stroke();
        roundRectPath(ctx, -11 * u, -6 * u, 22 * u, 17 * u, 4 * u); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(40, 50, 40, 0.8)';
      ctx.beginPath(); ctx.arc(x + 16 * u, y + chh - 15 * u, 11 * u, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = this.font('900', 11); ctx.textAlign = 'center';
      ctx.fillText(`${i + 1}`, x + 16 * u, y + chh - 11 * u);
      for (let k = 0; k < 3; k++) drawStar(ctx, x + cw - 50 * u + k * 17 * u, y + chh - 15 * u, 7 * u, k < prog.stars);
      ctx.restore();
      this.hits.push({ id: `level:${i}`, x, y, w: cw, h: chh });
    });
  }
}
