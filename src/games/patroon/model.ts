/**
 * The rules of Patroontrein, without a browser: a train whose wagons carry a repeating pattern of
 * coloured shapes, one or two wagons empty, and the loose pieces from which the child picks the one
 * that goes on.
 *
 * A pattern is a unit that repeats: `AB`, `AAB`, `ABC`, `AABB`. Each letter is a piece (a colour, a
 * shape, or both). What makes a train fair is `deducible`: every letter of the unit is visible
 * somewhere on the train outside the gaps, so the empty wagon has exactly one right answer and a
 * child who sees the pattern can always know it. Candidates are all different from each other and
 * exactly one of them fits each gap (`oneRightPerGap`); the rest are near misses (same colour,
 * other shape, or the reverse) so that on the last levels looking at only one thing is not enough.
 *
 * The ladder (eight levels, four trains each) is a product decision, not research: first two
 * colours alternate, then two shapes, then a doubled letter, then three, then two empty wagons,
 * then pairs, then colour and shape together with the gap in the middle, then all of it. It
 * follows the order in which patterns are usually met in early maths: copy and continue an AB
 * pattern, then find the unit of a longer one (the age bands 3-7 are the product's, not a claim
 * about what a child will manage).
 *
 * Nothing is scored. A wrong piece goes back where it came from; there is no count of mistakes in
 * this file because the game keeps none. The pieces in the tray are never used up (a gap can need
 * the same piece twice), so a tray piece is a stamp rather than a part.
 */

import { makeRng } from '../../util/rng';

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }

export const COLOURS = [
  { id: 0, colour: '#e4524b', dark: '#a8302b', name: 'red', nameNl: 'rood' },
  { id: 1, colour: '#3b78d8', dark: '#1f4d96', name: 'blue', nameNl: 'blauw' },
  { id: 2, colour: '#f6c42c', dark: '#b88a0c', name: 'yellow', nameNl: 'geel' },
  { id: 3, colour: '#3fa95a', dark: '#24743a', name: 'green', nameNl: 'groen' },
  { id: 4, colour: '#9b5fc8', dark: '#663b8c', name: 'purple', nameNl: 'paars' },
] as const;
export const SHAPES = ['circle', 'square', 'triangle', 'star'] as const;
export type ShapeName = typeof SHAPES[number];

/** One loose piece: an index into COLOURS and one into SHAPES. */
export interface Piece { colour: number; shape: number }
export const samePiece = (a: Piece, b: Piece): boolean => a.colour === b.colour && a.shape === b.shape;
export const pieceKey = (p: Piece): string => `${p.colour}:${p.shape}`;
/** how many of the two things (colour, shape) differ */
export const distance = (a: Piece, b: Piece): number => (a.colour !== b.colour ? 1 : 0) + (a.shape !== b.shape ? 1 : 0);

/** What changes along the train: only the colour, only the shape, or both together. */
export type Vary = 'colour' | 'shape' | 'both';
export type GapAt = 'end' | 'middle';

export interface Level {
  id: number;
  name: string;
  nameNl: string;
  vary: Vary;
  /** the units this level may use; one is picked for each train */
  units: string[];
  /** wagons in all, empty ones included */
  wagons: number;
  gaps: number;
  gapAt: GapAt;
  /** loose pieces in the tray */
  candidates: number;
  /** trains in one go; the session ends after them */
  trains: number;
}

export const LEVELS: Level[] = [
  { id: 1, name: 'Two colours', nameNl: 'Twee kleuren', vary: 'colour', units: ['AB'], wagons: 5, gaps: 1, gapAt: 'end', candidates: 3, trains: 4 },
  { id: 2, name: 'Two shapes', nameNl: 'Twee vormen', vary: 'shape', units: ['AB'], wagons: 5, gaps: 1, gapAt: 'end', candidates: 3, trains: 4 },
  { id: 3, name: 'Double ones', nameNl: 'Dubbele', vary: 'colour', units: ['AAB', 'ABB'], wagons: 6, gaps: 1, gapAt: 'end', candidates: 3, trains: 4 },
  { id: 4, name: 'Three in a row', nameNl: 'Drie op een rij', vary: 'colour', units: ['ABC'], wagons: 7, gaps: 1, gapAt: 'end', candidates: 4, trains: 4 },
  { id: 5, name: 'Two empty wagons', nameNl: 'Twee lege wagons', vary: 'shape', units: ['ABC'], wagons: 7, gaps: 2, gapAt: 'end', candidates: 4, trains: 4 },
  { id: 6, name: 'In pairs', nameNl: 'Twee aan twee', vary: 'colour', units: ['AABB'], wagons: 7, gaps: 2, gapAt: 'end', candidates: 4, trains: 4 },
  { id: 7, name: 'Colour and shape', nameNl: 'Kleur en vorm', vary: 'both', units: ['AB', 'AAB'], wagons: 6, gaps: 1, gapAt: 'middle', candidates: 4, trains: 4 },
  { id: 8, name: 'Everything at once', nameNl: 'Alles tegelijk', vary: 'both', units: ['ABC', 'AAB'], wagons: 7, gaps: 2, gapAt: 'middle', candidates: 4, trains: 4 },
];

/** The toddler shape (`src/platform/who.ts`): level one, with only two pieces to pick from. */
export const EASY_LEVEL = 0;
export const EASY_CANDIDATES = 2;
export const EASY_TRAINS = 3;

export interface Train {
  unit: string;
  vary: Vary;
  /** every wagon's piece, as it will be once the gaps are filled */
  wagons: Piece[];
  /** indexes of the empty wagons, ascending */
  gaps: number[];
  /** the loose pieces, in tray order */
  candidates: Piece[];
}

export const rngFor = (level: Level, attempt: number, round: number): (() => number) =>
  makeRng(level.id * 7919 + attempt * 104729 + round * 1299709 + 53);

function shuffle<T>(a: T[], rng: () => number): T[] {
  const r = a.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

/** Where the empty wagons are: the last ones, or a block in the middle. */
export function gapIndexes(wagons: number, gaps: number, at: GapAt): number[] {
  const first = at === 'end' ? wagons - gaps : Math.floor((wagons - gaps) / 2);
  return Array.from({ length: gaps }, (_, i) => first + i);
}

/**
 * Deal a train. `candidates` overrides the level's count (the toddler shape has two).
 * The same `rng` gives the same train, which the tests lean on.
 */
export function makeTrain(level: Level, rng: () => number, candidates = level.candidates): Train {
  const unit = level.units[Math.floor(rng() * level.units.length)];
  const letters = [...new Set(unit)];
  const colours = shuffle(COLOURS.map(c => c.id), rng);
  const shapes = shuffle(SHAPES.map((_, i) => i), rng);
  const fixedColour = colours[0], fixedShape = shapes[0];
  const symbol = (l: string): Piece => {
    const k = letters.indexOf(l);
    if (level.vary === 'colour') return { colour: colours[k], shape: fixedShape };
    if (level.vary === 'shape') return { colour: fixedColour, shape: shapes[k] };
    return { colour: colours[k], shape: shapes[k] };
  };
  const wagons = Array.from({ length: level.wagons }, (_, i) => symbol(unit[i % unit.length]));
  const gaps = gapIndexes(level.wagons, level.gaps, level.gapAt);

  // the pool of pieces this level can show; the answers come out of it, the near misses go in
  const pool: Piece[] = [];
  for (const c of COLOURS) for (let s = 0; s < SHAPES.length; s++) {
    if (level.vary === 'colour' && s !== fixedShape) continue;
    if (level.vary === 'shape' && c.id !== fixedColour) continue;
    pool.push({ colour: c.id, shape: s });
  }
  const answers: Piece[] = [];
  for (const g of gaps) if (!answers.some(a => samePiece(a, wagons[g]))) answers.push(wagons[g]);
  const others = shuffle(pool.filter(p => !answers.some(a => samePiece(a, p))), rng)
    // near misses first: on the levels where both things change, a piece that shares one of them
    // with an answer is the one that makes a child look at both
    .map(p => ({ p, d: Math.min(...answers.map(a => distance(a, p))) }))
    .sort((a, b) => a.d - b.d)
    .map(x => x.p);
  const cands = shuffle([...answers, ...others.slice(0, Math.max(0, candidates - answers.length))], rng);
  return { unit, vary: level.vary, wagons, gaps, candidates: cands };
}

/** Is `piece` the right one for wagon `wagon`? Only an empty wagon can be asked. */
export function isRight(t: Train, wagon: number, piece: Piece): boolean {
  return t.gaps.includes(wagon) && samePiece(t.wagons[wagon], piece);
}

/** The tray slot holding the right piece for a wagon, or -1. */
export function slotFor(t: Train, wagon: number): number {
  return t.candidates.findIndex(c => isRight(t, wagon, c));
}

/** The first wagon still empty, given which gaps are filled, or -1 when the train is done. */
export function firstOpen(t: Train, filled: boolean[]): number {
  return t.gaps.find(g => !filled[g]) ?? -1;
}

export const isComplete = (t: Train, filled: boolean[]): boolean => firstOpen(t, filled) < 0;

/**
 * Is the pattern visible enough? Every letter of the unit must show on a wagon that is not a gap,
 * so each empty wagon has one answer and a child is never asked to guess.
 */
export function deducible(t: Train): boolean {
  const seen = new Set<number>();
  t.wagons.forEach((_, i) => { if (!t.gaps.includes(i)) seen.add(i % t.unit.length); });
  return seen.size === t.unit.length;
}

/** Exactly one candidate fits each empty wagon, and no two candidates are the same piece. */
export function oneRightPerGap(t: Train): boolean {
  const keys = new Set(t.candidates.map(pieceKey));
  if (keys.size !== t.candidates.length) return false;
  return t.gaps.every(g => t.candidates.filter(c => samePiece(c, t.wagons[g])).length === 1);
}

/** The wagons all follow the unit (what makes it a pattern at all). */
export function isPattern(t: Train): boolean {
  const letters = [...new Set(t.unit)];
  const first = letters.map(l => t.wagons[t.unit.indexOf(l)]);
  return t.wagons.every((p, i) => samePiece(p, first[letters.indexOf(t.unit[i % t.unit.length])]));
}

/** Different letters are different pieces, so the unit means something. */
export function lettersDiffer(t: Train): boolean {
  const letters = [...new Set(t.unit)];
  const pcs = letters.map(l => t.wagons[t.unit.indexOf(l)]);
  return new Set(pcs.map(pieceKey)).size === letters.length;
}

// ---------------------------------------------------------------- layout

/** Suri's corner at the foot of the screen, and the buttons in the top right (src/style.css). */
export const GUIDE_CORNER = 62;
export const TOP_KEEP = 66;
export const TOP_RIGHT_KEEP = 122;

export interface Layout {
  /** one wagon's width; the loco is a little wider */
  wagonW: number;
  wagonH: number;
  /** the wagons where they stand when the train is still, left to right */
  wagons: Box[];
  loco: Box;
  /** the track under the wheels */
  rail: number;
  /** half the size of a piece sitting in a wagon */
  pieceR: number;
  tray: Pt[];
  trayR: number;
  /** where the row of finished trains starts */
  dots: Pt;
  /** the whole train from the first wagon to the loco's nose */
  span: { x: number; w: number };
}

/**
 * Where everything goes on a screen `w` by `h` (already inside the safe area): the train in the
 * middle, the tray along the foot to the right of Suri's corner, the row of finished trains top
 * left. Wagons shrink to fit the width, so the widest train (seven wagons and a loco) still fits a
 * phone standing up.
 */
export function layout(w: number, h: number, u: number, n: number, cands: number): Layout {
  const left = GUIDE_CORNER + 6, right = w - 10;
  const trayR = Math.max(18, Math.min(34 * u, ((right - left) / Math.max(1, cands)) * 0.42));
  const trayY = h - 12 * u - trayR;
  const tray = Array.from({ length: cands }, (_, i) => ({ x: left + (right - left) * ((i + 0.5) / cands), y: trayY }));
  const top = TOP_KEEP + 4, bottom = trayY - trayR - 18 * u;
  const regionH = Math.max(60, bottom - top);
  const pitchK = 1.1, locoK = 1.25;
  const wagonW = Math.max(26, Math.min(92 * u, (w - 16) / (n * pitchK + locoK), regionH / 2.3));
  const wagonH = wagonW * 0.9;
  const total = n * wagonW * pitchK + wagonW * locoK;
  const x0 = (w - total) / 2;
  // the train sits a little above the middle of what is left, so the smoke has room over it
  const y = top + regionH * 0.45 - wagonH / 2;
  const wagons = Array.from({ length: n }, (_, i) => ({ x: x0 + i * wagonW * pitchK, y, w: wagonW, h: wagonH }));
  const loco = { x: x0 + n * wagonW * pitchK, y: y - wagonH * 0.12, w: wagonW * locoK, h: wagonH * 1.12 };
  return {
    wagonW, wagonH, wagons, loco, rail: y + wagonH + wagonW * 0.2, pieceR: wagonW * 0.29, tray, trayR,
    dots: { x: 24 * u, y: 30 * u }, span: { x: x0, w: total },
  };
}
