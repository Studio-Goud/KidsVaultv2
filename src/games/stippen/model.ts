/**
 * The rules of Stippen verbinden, without a browser: the pictures as lists of numbered dots, the
 * ladder of levels, and the little state machine of one session (a set of pictures, each joined
 * dot by dot, each coming alive when the last dot meets the first).
 *
 * A picture is a closed outline given as points in a unit box (0..1 each way); dot 1 is the first
 * point, the outline runs on in order, and the last point joins the first. Nothing here is a score:
 * a wrong dot is simply not the next one, and the game wobbles it (`tapDot` says `wrong`, nothing
 * else changes). The session ends by itself after `SET_SIZE` pictures.
 *
 * The ladder is a product decision, not research: the counting range grows 5, 5, 8, 10, 12, 15,
 * 18, 20. The first level has a row of pips beside each numeral, so a child who cannot read "4"
 * yet can still count four. The second has the numerals alone. After that the range grows, and
 * the dots get closer. What it practises: counting in order up to five, ten, twenty, and
 * recognising a numeral (never "learns", rule 3 in CLAUDE.md).
 *
 * The pictures for 8, 12, 18 and 20 dots are made from a star, a sun or a flower outline by a
 * formula (`radial`), because a hand-drawn outline of that many dots that is still no closer than
 * a finger is a long job; the 5, 10 and 15 dot ones are drawn by hand. Both are checked by
 * `checkPicture` in the tests: every dot inside the box, no two dots closer than `MIN_GAP`, and
 * an outline that does not cross itself.
 */

export type Pt = readonly [number, number];

/** What a finished picture does. `swim` and `wave` wag the tail part (`Picture.wag`). */
export type Alive = 'swim' | 'fly' | 'wave' | 'hop' | 'spin' | 'sway';

/** Small shapes drawn over the filled picture, in unit coordinates; `r` is a fraction of the box. */
export interface Detail { k: 'eye' | 'window' | 'smile' | 'beak' | 'door' | 'leaf' | 'spot'; x: number; y: number; r: number }

/**
 * The part of the outline that moves: points beyond `at` along `dir` (unit vector) are pushed
 * sideways, more the further out they are, over `span`.
 */
export interface Wag { at: Pt; dir: Pt; span: number }

export interface Picture {
  id: string;
  name: string;
  nameNl: string;
  pts: Pt[];
  colour: string;
  edge: string;
  alive: Alive;
  wag?: Wag;
  details: Detail[];
}

/** Two dots closer than this (a fraction of the board's side) are too close for a finger on a phone. */
export const MIN_GAP = 0.135;
/** Dots in a picture, at most; the ladder tops out at twenty. */
export const MAX_DOTS = 20;
/** Pictures in one go. A product decision: about three minutes at the youngest, then it ends. */
export const SET_SIZE = 3;
/**
 * Seconds without a join before the next dot gently pulses. A product decision: long enough that a
 * child who is thinking is not nudged, short enough that a child who is lost is not left.
 */
export const HINT_AFTER = 6;

const p100 = (a: Array<[number, number]>): Pt[] => a.map(([x, y]) => [x / 100, y / 100] as Pt);

/**
 * A star-like outline of `k` points (2k dots), starting at the top. `inner` is the radius of the
 * dents as a fraction of the points' radius; it is raised where the dents would otherwise sit
 * closer together than `MIN_GAP`.
 */
export function radial(k: number, inner: number, turn = 0): Pt[] {
  const R = 0.5;
  const need = (MIN_GAP * 1.12) / (2 * Math.sin(Math.PI / k)) / R;
  const r = R * Math.max(inner, need);
  const out: Pt[] = [];
  for (let i = 0; i < 2 * k; i++) {
    const a = -Math.PI / 2 + turn + (i * Math.PI) / k;
    const rad = i % 2 === 0 ? R : r;
    out.push([0.5 + Math.cos(a) * rad, 0.5 + Math.sin(a) * rad]);
  }
  return out;
}

/** A round or egg-shaped outline of n dots, starting at the top. */
export function blob(n: number, rx: number, ry: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    out.push([0.5 + Math.cos(a) * rx, 0.5 + Math.sin(a) * ry]);
  }
  return out;
}

const star = (id: string, name: string, nameNl: string, k: number, colour: string, edge: string): Picture =>
  ({ id, name, nameNl, pts: radial(k, 0.42), colour, edge, alive: 'spin', details: [{ k: 'eye', x: 0.42, y: 0.46, r: 0.03 }, { k: 'eye', x: 0.58, y: 0.46, r: 0.03 }, { k: 'smile', x: 0.5, y: 0.54, r: 0.07 }] });
const sun = (id: string, k: number): Picture =>
  ({ id, name: 'Sun', nameNl: 'Zon', pts: radial(k, 0.72), colour: '#ffc933', edge: '#e08e0b', alive: 'spin', details: [{ k: 'eye', x: 0.42, y: 0.46, r: 0.035 }, { k: 'eye', x: 0.58, y: 0.46, r: 0.035 }, { k: 'smile', x: 0.5, y: 0.55, r: 0.09 }] });
const flower = (id: string, k: number): Picture =>
  ({ id, name: 'Flower', nameNl: 'Bloem', pts: radial(k, 0.52, Math.PI / (2 * k)), colour: '#f2709c', edge: '#b83c6b', alive: 'sway', details: [{ k: 'spot', x: 0.5, y: 0.5, r: 0.09 }] });

export const PICTURES: Picture[] = [
  // ---- five dots
  { id: 'house', name: 'House', nameNl: 'Huis', pts: p100([[50, 6], [94, 40], [82, 94], [18, 94], [6, 40]]), colour: '#f08a5d', edge: '#b4552d', alive: 'sway',
    details: [{ k: 'window', x: 0.5, y: 0.5, r: 0.09 }, { k: 'door', x: 0.5, y: 0.82, r: 0.1 }] },
  { id: 'rocket5', name: 'Rocket', nameNl: 'Raket', pts: p100([[50, 3], [74, 38], [74, 97], [26, 97], [26, 38]]), colour: '#e5564f', edge: '#9d2d29', alive: 'fly',
    details: [{ k: 'window', x: 0.5, y: 0.42, r: 0.1 }] },
  { id: 'gem', name: 'Jewel', nameNl: 'Edelsteen', pts: p100([[30, 12], [70, 12], [95, 42], [50, 94], [5, 42]]), colour: '#5ec8f2', edge: '#2a82ad', alive: 'hop',
    details: [{ k: 'spot', x: 0.36, y: 0.3, r: 0.05 }] },
  // ---- ten dots
  { id: 'fish', name: 'Fish', nameNl: 'Vis', pts: p100([[6, 50], [28, 28], [52, 22], [74, 40], [94, 22], [86, 50], [94, 78], [74, 60], [52, 78], [28, 72]]), colour: '#ff9f43', edge: '#c0641a', alive: 'swim',
    wag: { at: [0.7, 0.5], dir: [1, 0], span: 0.3 }, details: [{ k: 'eye', x: 0.24, y: 0.46, r: 0.035 }] },
  { id: 'rocket', name: 'Rocket', nameNl: 'Raket', pts: p100([[50, 3], [68, 28], [68, 56], [94, 84], [62, 96], [50, 86], [38, 96], [6, 84], [32, 56], [32, 28]]), colour: '#e5564f', edge: '#9d2d29', alive: 'fly',
    details: [{ k: 'window', x: 0.5, y: 0.38, r: 0.075 }] },
  { id: 'tree', name: 'Tree', nameNl: 'Boom', pts: p100([[36, 6], [64, 6], [88, 30], [80, 58], [60, 66], [60, 97], [40, 97], [40, 66], [20, 58], [12, 30]]), colour: '#4fae6e', edge: '#2b7544', alive: 'sway',
    details: [{ k: 'spot', x: 0.35, y: 0.28, r: 0.04 }, { k: 'spot', x: 0.62, y: 0.4, r: 0.04 }] },
  // ---- fifteen dots
  { id: 'cat', name: 'Cat', nameNl: 'Kat', pts: p100([[8, 6], [30, 24], [50, 6], [62, 30], [66, 66], [80, 44], [92, 28], [98, 50], [88, 84], [80, 98], [52, 98], [24, 98], [12, 76], [24, 50], [6, 34]]), colour: '#b9b3a8', edge: '#6d675c', alive: 'wave',
    wag: { at: [0.66, 0.66], dir: [0.55, -0.83], span: 0.5 }, details: [{ k: 'eye', x: 0.22, y: 0.3, r: 0.035 }, { k: 'eye', x: 0.42, y: 0.3, r: 0.035 }, { k: 'smile', x: 0.32, y: 0.38, r: 0.05 }] },
  { id: 'smiley', name: 'Smiley', nameNl: 'Smiley', pts: blob(15, 0.5, 0.5), colour: '#ffd23f', edge: '#d49a06', alive: 'hop',
    details: [{ k: 'eye', x: 0.37, y: 0.4, r: 0.04 }, { k: 'eye', x: 0.63, y: 0.4, r: 0.04 }, { k: 'smile', x: 0.5, y: 0.55, r: 0.16 }] },
  { id: 'chick', name: 'Chick', nameNl: 'Kuiken', pts: blob(15, 0.4, 0.5), colour: '#ffe36e', edge: '#d9a61c', alive: 'hop',
    details: [{ k: 'eye', x: 0.4, y: 0.4, r: 0.035 }, { k: 'eye', x: 0.6, y: 0.4, r: 0.035 }, { k: 'beak', x: 0.5, y: 0.5, r: 0.06 }] },
  // ---- generated: eight, twelve, eighteen, twenty
  star('star4', 'Star', 'Ster', 4, '#ffd23f', '#d49a06'), sun('sun4', 4), flower('flower4', 4),
  star('star6', 'Star', 'Ster', 6, '#ffd23f', '#d49a06'), sun('sun6', 6), flower('flower6', 6),
  star('star9', 'Star', 'Ster', 9, '#9b7bd8', '#6a47ab'), sun('sun9', 9), flower('flower9', 9),
  star('star10', 'Star', 'Ster', 10, '#5ec8f2', '#2a82ad'), sun('sun10', 10), flower('flower10', 10),
];

export const pictureById = (id: string): Picture => {
  const p = PICTURES.find(q => q.id === id);
  if (!p) throw new Error(`no picture ${id}`);
  return p;
};

export interface Level {
  id: number;
  /** how many dots in each picture */
  dots: number;
  /** a row of pips in the dot beside its numeral, so the dot can be counted without reading */
  pips: boolean;
  pictures: string[];
  /** the youngest age it is made for, in years; a product decision */
  years: number;
}

export const LEVELS: Level[] = [
  { id: 1, dots: 5, pips: true, pictures: ['house', 'rocket5', 'gem'], years: 2 },
  { id: 2, dots: 5, pips: false, pictures: ['house', 'rocket5', 'gem'], years: 3 },
  { id: 3, dots: 8, pips: false, pictures: ['star4', 'sun4', 'flower4'], years: 4 },
  { id: 4, dots: 10, pips: false, pictures: ['fish', 'rocket', 'tree'], years: 4 },
  { id: 5, dots: 12, pips: false, pictures: ['star6', 'sun6', 'flower6'], years: 5 },
  { id: 6, dots: 15, pips: false, pictures: ['cat', 'smiley', 'chick'], years: 5 },
  { id: 7, dots: 18, pips: false, pictures: ['star9', 'sun9', 'flower9'], years: 6 },
  { id: 8, dots: 20, pips: false, pictures: ['star10', 'sun10', 'flower10'], years: 7 },
];

/** The youngest children get the first level only, with pips: nothing to choose, nothing to read. */
export const SIMPLE_LEVELS: Level[] = [LEVELS[0]];

// ---------------------------------------------------------------- geometry

export const dist = (a: Pt, b: Pt): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The smallest distance between any two dots of a picture, in the unit box. */
export function minGap(pts: readonly Pt[]): number {
  let m = Infinity;
  for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) m = Math.min(m, dist(pts[i], pts[j]));
  return m;
}

function segsCross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt): number => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

/** True when no two sides of the closed outline cross, so the picture is one clean shape. */
export function isSimple(pts: readonly Pt[]): boolean {
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segsCross(pts[i], pts[(i + 1) % n], pts[j], pts[(j + 1) % n])) return false;
    }
  }
  return true;
}

/** Everything wrong with a picture, as words; an empty list means it is fine. */
export function checkPicture(p: Picture, dots: number): string[] {
  const bad: string[] = [];
  if (p.pts.length !== dots) bad.push(`has ${p.pts.length} dots, wants ${dots}`);
  if (p.pts.some(([x, y]) => x < 0 || x > 1 || y < 0 || y > 1)) bad.push('a dot is outside the box');
  const g = minGap(p.pts);
  if (g < MIN_GAP) bad.push(`two dots are ${g.toFixed(3)} apart, under ${MIN_GAP}`);
  if (!isSimple(p.pts)) bad.push('the outline crosses itself');
  return bad;
}

/**
 * Where the outline's points are while the tail wags. `phase` runs on with time; `amp` is the most
 * a point at the end of the tail is moved, as a fraction of the box. Pictures with no `wag` come
 * back unchanged.
 */
export function wagged(p: Picture, phase: number, amp: number): Pt[] {
  const w = p.wag;
  if (!w) return p.pts.slice();
  const nx = -w.dir[1], ny = w.dir[0];
  return p.pts.map(([x, y]) => {
    const along = ((x - w.at[0]) * w.dir[0] + (y - w.at[1]) * w.dir[1]) / w.span;
    const k = Math.max(0, Math.min(1, along));
    const s = Math.sin(phase) * amp * k * k;
    return [x + nx * s, y + ny * s] as Pt;
  });
}

/** The middle of the outline, where the colour starts to spread from. */
export function centroid(pts: readonly Pt[]): Pt {
  let x = 0, y = 0;
  for (const q of pts) { x += q[0]; y += q[1]; }
  return [x / pts.length, y / pts.length];
}

// ---------------------------------------------------------------- the session

/** A picture as it is put on the board this time: possibly turned to face the other way. */
export interface Placed { pic: Picture; pts: Pt[]; flip: boolean }

/** `closing` is the last dot meeting the first, `filling` the colour, `alive` the picture moving. */
export type Step = 'dots' | 'closing' | 'filling' | 'alive';
export type TapResult = 'joined' | 'closed' | 'wrong' | 'ignored';

export interface Session {
  level: Level;
  set: Placed[];
  /** which picture of the set */
  at: number;
  /** how many dots are joined; dot `joined` (0-based) is the next one */
  joined: number;
  step: Step;
}

/** A small deterministic generator, so a session can be reproduced from its seed in a test. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

export function makeSet(level: Level, seed: number): Placed[] {
  const r = rng(seed);
  const pool = level.pictures.map(pictureById);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, SET_SIZE).map(pic => {
    const flip = r() < 0.5 && !pic.wag;
    return { pic, flip, pts: flip ? pic.pts.map(([x, y]) => [1 - x, y] as Pt) : pic.pts.slice() };
  });
}

export function newSession(level: Level, seed: number): Session {
  // dot 1 is lit from the start: the first line is from it to dot 2
  return { level, set: makeSet(level, seed), at: 0, joined: 1, step: 'dots' };
}

export const current = (s: Session): Placed => s.set[s.at];
export const dotsLeft = (s: Session): number => current(s).pts.length - s.joined;
export const isOver = (s: Session): boolean => s.at >= s.set.length;

/**
 * A finger on dot `i` (0-based). The next dot joins; a dot already joined is ignored; any other
 * dot is `wrong`, which changes nothing at all (no count, no penalty): the game only wobbles it.
 * Joining the last dot closes the outline.
 */
export function tapDot(s: Session, i: number): TapResult {
  if (s.step !== 'dots' || isOver(s)) return 'ignored';
  if (i < s.joined) return 'ignored';
  if (i !== s.joined) return 'wrong';
  s.joined++;
  if (s.joined >= current(s).pts.length) { s.step = 'closing'; return 'closed'; }
  return 'joined';
}

/** The picture moves on through its steps; returns the new step. `dots` -> `closing` is `tapDot`'s. */
export function advanceStep(s: Session): Step {
  if (s.step === 'closing') s.step = 'filling';
  else if (s.step === 'filling') s.step = 'alive';
  return s.step;
}

/** The next picture of the set; once the last has had its turn the session is over. */
export function nextPicture(s: Session): void {
  s.at++; s.joined = 1; s.step = 'dots';
}
