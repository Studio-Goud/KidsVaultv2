/**
 * Weegschaal: the rules, with nothing of the screen in them, so a test can play every level.
 *
 * A wooden balance with two pans. What lies on the pans decides how far it tips: the heavier side
 * goes down, and the more it is heavier the further, up to a limit. It practises comparing
 * (heavier, lighter, the same) and, higher up, counting with weights; it makes no claim that a
 * child learns either.
 *
 * Decisions this file embodies:
 *  - Every thing has one fixed weight, counted in wooden blocks, so a cat weighs the same on every
 *    level and what a child found out on one level still holds on the next. The numbers are a
 *    product decision for a toy world, not real grams: they keep the order a child already knows
 *    (a feather is light, an elephant is heavy) and stay small enough to count.
 *  - The tilt is a function of the difference alone, bounded (`tiltFor`): one block shows, an
 *    elephant against a mouse goes as far as the beam may go and no further. The swing towards it
 *    is a damped spring (`swing`), so the beam overshoots a little and settles.
 *  - "Heavier" is never a tie. The pairs on the first level are chosen so a child can know the
 *    answer before the pin comes out, and the tests check that they differ.
 *  - Every task can be done with what is in the tray (the tray never runs out), every riddle has
 *    exactly one answer, and the fewest weights for a target are worked out here, not guessed.
 *  - Nothing is lost. A wrong answer shows the truth (the pin comes out anyway); a block too many
 *    tips the beam the other way, and taking it off again is all there is to do. Stars count
 *    rounds done without that: a product decision, the same shape as the other games, not research.
 */

import { makeRng } from '../../util/rng';

// ---------------------------------------------------------------- things

export type ThingId = 'feather' | 'cherry' | 'mouse' | 'apple' | 'cat' | 'stone' | 'dog' | 'melon' | 'elephant';

export interface Thing {
  id: ThingId;
  name: string;
  nameNl: string;
  /** the weight in blocks; see the opening comment for where these come from */
  heft: number;
  /** how big it is drawn, as a share of the biggest; a look */
  size: number;
}

export const THINGS: readonly Thing[] = [
  { id: 'feather', name: 'feather', nameNl: 'veer', heft: 1, size: 0.62 },
  { id: 'cherry', name: 'cherry', nameNl: 'kers', heft: 1, size: 0.48 },
  { id: 'mouse', name: 'mouse', nameNl: 'muis', heft: 2, size: 0.55 },
  { id: 'apple', name: 'apple', nameNl: 'appel', heft: 3, size: 0.6 },
  { id: 'cat', name: 'cat', nameNl: 'kat', heft: 4, size: 0.8 },
  { id: 'stone', name: 'stone', nameNl: 'steen', heft: 5, size: 0.66 },
  { id: 'dog', name: 'dog', nameNl: 'hond', heft: 6, size: 0.9 },
  { id: 'melon', name: 'watermelon', nameNl: 'watermeloen', heft: 8, size: 0.9 },
  { id: 'elephant', name: 'elephant', nameNl: 'olifant', heft: 12, size: 1 },
];
export const thing = (id: ThingId): Thing => THINGS.find(t => t.id === id)!;

/**
 * Pairs for "which is heavier": things whose order a three year old already knows from life, so
 * the pin coming out confirms what they thought rather than surprising them.
 */
export const KNOWN_PAIRS: ReadonlyArray<readonly [ThingId, ThingId]> = [
  ['elephant', 'mouse'], ['stone', 'feather'], ['melon', 'cherry'], ['dog', 'mouse'],
  ['apple', 'feather'], ['elephant', 'cat'], ['melon', 'apple'], ['dog', 'feather'], ['cat', 'cherry'],
];

// ---------------------------------------------------------------- weights

/** A piece in the tray: a block of one, or (level 5) a weight of 2 or 5, drawn as that many blocks joined. */
export type Piece = 1 | 2 | 5;

/** The fewest pieces from `kinds` that add up to `n` (all three sets used here make greedy exact). */
export function fewestPieces(n: number, kinds: readonly Piece[]): Piece[] {
  const sorted = [...kinds].sort((a, b) => b - a);
  const out: Piece[] = [];
  let left = n;
  for (const k of sorted) while (left >= k) { out.push(k); left -= k; }
  return left === 0 ? out : [];
}

// ---------------------------------------------------------------- the balance

/** How far the beam may tip, in radians either way (about 17 degrees). A look. */
export const MAX_TILT = 0.3;
/** The difference that tips it half way. Small, so one block is plainly visible. A look. */
export const HALF_AT = 2;

/**
 * The angle the beam comes to rest at: positive is the right pan down. A function of the
 * difference alone, never more than `MAX_TILT`, zero only when the sides weigh the same.
 */
export function tiltFor(left: number, right: number): number {
  const d = right - left;
  return MAX_TILT * d / (Math.abs(d) + HALF_AT);
}

/** Spring constants for the swing: stiff enough to get there in about a second, a bounce or two. */
export const SPRING = 34;
export const DAMP = 6.5;

/** One step of the swing towards `target`. Returns the new angle and speed. */
export function swing(angle: number, speed: number, target: number, dt: number): { angle: number; speed: number } {
  // small fixed steps, so a long frame does not throw the beam about
  let a = angle, v = speed, left = Math.min(dt, 0.1);
  while (left > 1e-6) {
    const h = Math.min(left, 1 / 120);
    v += (SPRING * (target - a) - DAMP * v) * h;
    a += v * h;
    left -= h;
  }
  // a spring overshoots a little, which is the point; it may never swing past the stops
  if (a > MAX_TILT * 1.12) { a = MAX_TILT * 1.12; v = Math.min(0, v); }
  if (a < -MAX_TILT * 1.12) { a = -MAX_TILT * 1.12; v = Math.max(0, v); }
  return { angle: a, speed: v };
}

// ---------------------------------------------------------------- levels

export type Kind = 'free' | 'pick' | 'order' | 'balance' | 'riddle';

export interface Level {
  id: number;
  name: string;
  nameNl: string;
  kind: Kind;
  rounds: number;
  /** for `balance`: how many things lie on the left pan */
  things?: number;
  /** for `balance`: what the tray holds */
  pieces?: Piece[];
  /** for `balance`: the range of the target in blocks */
  range?: [number, number];
}

export const SIMPLE_LEVEL: Level = { id: 0, name: 'Weigh things', nameNl: 'Wegen maar', kind: 'free', rounds: 3 };

export const LEVELS: Level[] = [
  { id: 1, name: 'Which is heavier?', nameNl: 'Welke is zwaarder?', kind: 'pick', rounds: 5 },
  { id: 2, name: 'Light to heavy', nameNl: 'Op volgorde', kind: 'order', rounds: 3 },
  { id: 3, name: 'Make it level', nameNl: 'Maak hem recht', kind: 'balance', rounds: 4, things: 1, pieces: [1], range: [2, 8] },
  { id: 4, name: 'Two things', nameNl: 'Twee dingen', kind: 'balance', rounds: 4, things: 2, pieces: [1], range: [4, 10] },
  { id: 5, name: 'One, two and five', nameNl: 'Eén, twee en vijf', kind: 'balance', rounds: 4, things: 1, pieces: [1, 2, 5], range: [6, 12] },
  { id: 6, name: 'Riddle', nameNl: 'Raadsel', kind: 'riddle', rounds: 4 },
];

export interface Task {
  kind: Kind;
  /** what lies on the left pan at the start (pick: the left thing) */
  left: ThingId[];
  /** pick: the right thing */
  right: ThingId[];
  /** free and order: the things on the table */
  table: ThingId[];
  /** balance: what the tray holds; riddle: none */
  pieces: Piece[];
  /** balance: blocks needed to make it level; riddle: blocks on the right pan */
  target: number;
  /** pick: the heavier side; order: the things from light to heavy */
  answer: 'left' | 'right' | null;
  order: ThingId[];
  /** riddle: the thing already weighed, the one asked about, and the three numbers to choose from */
  known: ThingId | null;
  asked: ThingId | null;
  choices: number[];
}

export const rngFor = (level: Level, seed: number, round: number): (() => number) =>
  makeRng((level.id + 1) * 7919 + seed * 131 + round * 17);

const pickOf = <T>(rng: () => number, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length) % arr.length];
function shuffle<T>(rng: () => number, arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
const blank = (kind: Kind): Task => ({
  kind, left: [], right: [], table: [], pieces: [], target: 0, answer: null, order: [], known: null, asked: null, choices: [],
});
export const heftOf = (ids: readonly ThingId[]): number => ids.reduce((s, id) => s + thing(id).heft, 0);

/** Things a pan can hold two of without the picture getting silly: everything but the elephant. */
const PAN_PAIRABLE = THINGS.filter(t => t.id !== 'elephant');

export function makeTask(level: Level, rng: () => number): Task {
  const t = blank(level.kind);
  if (level.kind === 'free' || level.kind === 'pick') {
    const [a, b] = pickOf(rng, KNOWN_PAIRS);
    if (level.kind === 'free') { t.table = rng() < 0.5 ? [a, b] : [b, a]; return t; }
    const heavyLeft = rng() < 0.5;
    t.left = [heavyLeft ? a : b]; t.right = [heavyLeft ? b : a];
    t.answer = heavyLeft ? 'left' : 'right';
    return t;
  }
  if (level.kind === 'order') {
    // three things of three different weights, laid out in any order but the answer
    for (;;) {
      const pool = shuffle(rng, THINGS.map(x => x.id));
      const three: ThingId[] = [];
      for (const id of pool) if (three.length < 3 && !three.some(o => thing(o).heft === thing(id).heft)) three.push(id);
      t.order = [...three].sort((x, y) => thing(x).heft - thing(y).heft);
      t.table = three;
      if (three.join() !== t.order.join()) return t;
    }
  }
  if (level.kind === 'balance') {
    const [lo, hi] = level.range!;
    const n = level.things ?? 1;
    const options: ThingId[][] = [];
    if (n === 1) for (const x of THINGS) { if (x.heft >= lo && x.heft <= hi) options.push([x.id]); }
    else for (const x of PAN_PAIRABLE) for (const y of PAN_PAIRABLE) {
      if (x.id < y.id && x.heft + y.heft >= lo && x.heft + y.heft <= hi) options.push([x.id, y.id]);
    }
    t.left = pickOf(rng, options);
    t.pieces = [...level.pieces!];
    t.target = heftOf(t.left);
    return t;
  }
  // riddle: two things on the left, as many blocks on the right as they weigh together. One of the
  // two has been weighed already and wears its number; the other is the question.
  const pairs: Array<[ThingId, ThingId]> = [];
  for (const k of PAN_PAIRABLE) for (const a of PAN_PAIRABLE) {
    if (k.id !== a.id && k.heft >= 2 && a.heft >= 2 && k.heft !== a.heft && k.heft + a.heft <= 12) pairs.push([k.id, a.id]);
  }
  const [known, asked] = pickOf(rng, pairs);
  t.left = [known, asked];
  t.known = known; t.asked = asked;
  t.target = heftOf(t.left);
  t.choices = riddleChoices(thing(asked).heft, t.target, thing(known).heft, rng);
  return t;
}

/**
 * Three numbers to choose from: the answer, and two that a child who has not yet worked it out
 * would reach for (one either side, or the whole pile, or the known one). All different, all at
 * least one, exactly one of them right.
 */
export function riddleChoices(answer: number, total: number, known: number, rng: () => number): number[] {
  const wrong = [answer - 1, answer + 1, total, known, answer + 2].filter((n, i, a) => n >= 1 && n !== answer && a.indexOf(n) === i);
  const two = shuffle(rng, wrong).slice(0, 2);
  return shuffle(rng, [answer, ...two]);
}

/** Is the order on the shelf from light to heavy? */
export const inOrder = (shelf: ReadonlyArray<ThingId | null>): boolean =>
  shelf.every(Boolean) && shelf.every((id, i) => i === 0 || thing(id!).heft > thing(shelf[i - 1]!).heft);

/**
 * Stars for a go: rounds done without a wrong answer, a block too many, or (level 5) more weights
 * than needed. The same shape as the other games; a product decision, not research.
 */
export function starsFor(clean: number, rounds: number): number {
  if (clean >= rounds) return 3;
  if (clean * 2 >= rounds) return 2;
  return 1;
}

// ---------------------------------------------------------------- layout

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }

/** Suri's corner, bottom left, and the strip at the top right where the way home is (CSS px). */
export const GUIDE_CORNER = 62;
export const TOP_KEEP = 64;
export const TOP_RIGHT_KEEP = 124;

export interface Layout {
  tall: boolean;
  pivot: Pt;
  /** half the beam */
  beam: number;
  /** from the beam's end down to the pan */
  hang: number;
  /** the pan's width */
  pan: number;
  /** the base the post stands on */
  floor: number;
  /** the band for the tray, the table, the shelf or the answers */
  band: Box;
}

export function layout(w: number, h: number, u: number): Layout {
  const tall = h >= w * 1.05;
  if (tall) {
    const bandH = Math.min(h * 0.34, 250 * u);
    const band = { x: 12 * u, y: h - GUIDE_CORNER - 8 - bandH, w: w - 24 * u, h: bandH };
    const top = TOP_KEEP + 8 * u;
    const room = band.y - top - 10 * u;
    // the pans' outer rims stay on the screen: beam plus half a pan is under half the width
    const beam = Math.min(w * 0.3, room * 0.5, 230 * u);
    const hang = Math.min(room * 0.42, beam * 1.15);
    const pivot = { x: w / 2, y: top + Math.max(beam * 0.42, room * 0.16) };
    return { tall, pivot, beam, hang, pan: beam * 0.92, floor: band.y - 6 * u, band };
  }
  // lying down: the balance on the left, the band in a column on the right under the way home
  const bandW = Math.min(w * 0.4, 380 * u);
  const band = { x: w - bandW - 10 * u, y: TOP_RIGHT_KEEP * 0.5 + 30 * u, w: bandW, h: h - (TOP_RIGHT_KEEP * 0.5 + 30 * u) - 10 * u };
  const left = GUIDE_CORNER + 6;
  const stageW = band.x - left - 10 * u;
  const beam = Math.min(stageW * 0.33, h * 0.3, 230 * u);
  const hang = Math.min(beam * 1.0, h * 0.4);
  const pivot = { x: left + stageW / 2, y: Math.max(40 * u, h * 0.16) };
  return { tall, pivot, beam, hang, pan: beam * 0.92, floor: Math.min(h - 8 * u, pivot.y + hang + beam * 0.95), band };
}

/** Where a pan hangs (its rim's middle) when the beam is at `angle`. */
export function panAt(L: Layout, side: 'left' | 'right', angle: number): Pt {
  const s = side === 'left' ? -1 : 1;
  return { x: L.pivot.x + Math.cos(angle) * L.beam * s, y: L.pivot.y + Math.sin(angle) * L.beam * s + L.hang };
}

/** The cells of the band, laid out in `rows` rows of `cols` each, left to right, top to bottom. */
export function cells(band: Box, rows: number, cols: number, gap: number): Box[] {
  const cw = (band.w - gap * (cols - 1)) / cols, ch = (band.h - gap * (rows - 1)) / rows;
  const out: Box[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push({ x: band.x + c * (cw + gap), y: band.y + r * (ch + gap), w: cw, h: ch });
  return out;
}

// ---------------------------------------------------------------- the lines (shown in Suri's bubble)

export const LINES = {
  levels: { en: 'Pick a game. The scales are ready.', nl: 'Kies een spel. De weegschaal staat klaar.' },
  free: { en: 'Put something on the scales.', nl: 'Leg iets op de weegschaal.' },
  pick: { en: 'Which one is heavier? Tap it.', nl: 'Welke is zwaarder? Tik hem aan.' },
  order: { en: 'Weigh them. Then put them on the shelf, light to heavy.', nl: 'Weeg ze. Zet ze dan op de plank, van licht naar zwaar.' },
  balance: { en: 'Put blocks on until it hangs level.', nl: 'Leg blokjes erop tot hij recht hangt.' },
  riddle: { en: 'How many blocks is the other one?', nl: 'Hoeveel blokjes is de ander?' },
  right: { en: 'Yes, that one is heavier.', nl: 'Ja, die is zwaarder.' },
  wrong: { en: 'Look, the other side goes down.', nl: 'Kijk, de andere kant gaat omlaag.' },
  level: { en: 'Level. Hear the bell.', nl: 'Recht. Hoor je het belletje?' },
  over: { en: 'Too many. Take one off.', nl: 'Te veel. Haal er een af.' },
  shelfWrong: { en: 'Not yet. Weigh them again.', nl: 'Nog niet. Weeg ze nog eens.' },
  shelfRight: { en: 'Light to heavy. That is it.', nl: 'Van licht naar zwaar. Zo is het.' },
  fewer: { en: 'It can be done with fewer weights.', nl: 'Het kan met minder gewichten.' },
  all: { en: 'All weighed.', nl: 'Alles gewogen.' },
};
