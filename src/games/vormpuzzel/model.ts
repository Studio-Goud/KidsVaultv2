/**
 * Vormpuzzel - the rules, with nothing of the screen in them.
 *
 * A silhouette (a house, a boat, a cat) is filled with loose shapes, the way a tangram is. Every
 * silhouette here is not a drawing but the union of its own solution: each puzzle lists its pieces
 * where they belong, as the corners they have in the finished picture, and `slotsOf` works out
 * which piece that is and how it has been turned and flipped. So a puzzle can only ever be the
 * shape its pieces make, and `tests/run.mjs` checks that those pieces do not overlap and hang
 * together, which is what "really solvable" means.
 *
 * Decisions this file embodies (short, docs/decisions.md style):
 *  - A piece fits a place when it is the same kind of shape, turned and flipped so that its corners
 *    land on that place's corners, and dropped near enough. Identical pieces (the two big
 *    triangles) fit each other's places: whichever free place matches counts.
 *  - Turning is by a tap, an eighth or a quarter of a turn depending on the level; mirroring is a
 *    button on the parallelogram only, because it is the one tangram piece that is not its own
 *    mirror image. Every piece starts in a state from which those taps reach its place
 *    (`reachable`), and the tests check that too.
 *  - In the simple shape for two and three (`src/platform/who.ts`) nothing can be wrong: any piece
 *    near a hole of its own shape glides in and takes the hole's turn, and nothing is counted.
 *  - Help: after STUCK_WRONGS drops that did not fit, the right place of one piece lights up; after
 *    STUCK_SECONDS of nothing, a hand shows one move. Both are the coach's numbers
 *    (src/platform/coach.ts), a product decision and not research. Stars count the puzzles that
 *    needed neither, the same rule as Schaduwspel.
 *
 * Units: one unit is the short side of the small tangram triangle; y grows downwards, as on screen.
 * It practises seeing a shape inside a shape and turning a shape in the mind. It does not claim to
 * teach either.
 */

import { makeRng } from '../../util/rng';

export interface Pt { x: number; y: number }

// ---------------------------------------------------------------- shapes

export type Kind =
  | 'ts' | 'tm' | 'tl' | 'sq' | 'pa'          // the seven tangram pieces: small, medium and large triangle, square, parallelogram
  | 'sq2' | 'r21' | 'r41' | 'c1' | 'c05'      // the plain shapes of the first levels: big square, two rectangles, two circles
  | 'cone' | 'nose' | 'hull';                 // three shapes the simple pictures need: an ice-cream cone, a pointed roof, a boat

interface KindDef {
  /** the outline in its own coordinates; absent for a circle */
  poly?: Array<[number, number]>;
  /** the radius of a circle */
  r?: number;
}

export const KINDS: Record<Kind, KindDef> = {
  ts: { poly: [[0, 0], [1, 0], [0, 1]] },
  tm: { poly: [[0, 0], [2, 0], [1, 1]] },
  tl: { poly: [[0, 0], [2, 0], [0, 2]] },
  sq: { poly: [[0, 0], [1, 0], [1, 1], [0, 1]] },
  pa: { poly: [[0, 0], [1, 0], [2, 1], [1, 1]] },
  sq2: { poly: [[0, 0], [2, 0], [2, 2], [0, 2]] },
  r21: { poly: [[0, 0], [2, 0], [2, 1], [0, 1]] },
  r41: { poly: [[0, 0], [4, 0], [4, 1], [0, 1]] },
  cone: { poly: [[0, 0], [2, 0], [1, 2]] },
  nose: { poly: [[0, 1], [1, 1], [0.5, 0]] },
  hull: { poly: [[0, 0], [4, 0], [3.4, 1], [0.6, 1]] },
  c1: { r: 1 },
  c05: { r: 0.5 },
};

/** The seven pieces of a real tangram, which the last level uses all of. */
export const TANGRAM: Kind[] = ['tl', 'tl', 'tm', 'ts', 'ts', 'sq', 'pa'];

export const isRound = (k: Kind): boolean => KINDS[k].r !== undefined;

/** Not its own mirror image under any turn, so only this one ever needs the mirror button. */
export const needsMirror = (k: Kind): boolean => k === 'pa';

export function centroidOf(poly: Pt[]): Pt {
  // the centre of area, so a piece turns about the middle of what the child sees
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const c = p.x * q.y - q.x * p.y;
    a += c; cx += (p.x + q.x) * c; cy += (p.y + q.y) * c;
  }
  if (Math.abs(a) < 1e-12) return { x: poly[0].x, y: poly[0].y };
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

export function areaOf(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p.x * q.y - q.x * p.y; }
  return Math.abs(a) / 2;
}

/** A kind's outline about its own centre, in the stand it has with no turn and no flip. */
function baseShape(k: Kind): Pt[] {
  const d = KINDS[k];
  if (!d.poly) return [];
  const pts = d.poly.map(([x, y]) => ({ x, y }));
  const c = centroidOf(pts);
  return pts.map(p => ({ x: p.x - c.x, y: p.y - c.y }));
}

/**
 * A kind turned `rot` eighths of a turn (clockwise on the screen) after an optional mirror in the
 * vertical axis, about its centre.
 */
export function shapeAt(k: Kind, rot: number, flip: boolean): Pt[] {
  const a = (((rot % 8) + 8) % 8) * Math.PI / 4;
  const c = Math.cos(a), s = Math.sin(a);
  return baseShape(k).map(p => {
    const x = flip ? -p.x : p.x, y = p.y;
    return { x: x * c - y * s, y: x * s + y * c };
  });
}

/** How far the furthest corner of a kind is from its centre: what a piece needs around it. */
export function reachOf(k: Kind): number {
  const d = KINDS[k];
  if (d.r !== undefined) return d.r;
  return Math.max(...baseShape(k).map(p => Math.hypot(p.x, p.y)));
}

const EPS = 1e-3;

/** Do two outlines about their centres have the same corners, in any order? */
export function sameCorners(a: Pt[], b: Pt[]): boolean {
  if (a.length !== b.length) return false;
  return a.every(p => b.some(q => Math.abs(p.x - q.x) < EPS && Math.abs(p.y - q.y) < EPS));
}

/** Does a piece of kind `k` in this stand cover a place of the same kind in that stand? */
export function sameStand(k: Kind, rotA: number, flipA: boolean, rotB: number, flipB: boolean): boolean {
  if (isRound(k)) return true;
  return sameCorners(shapeAt(k, rotA, flipA), shapeAt(k, rotB, flipB));
}

/**
 * Mirror a piece where it lies, left for right on the screen. Flipping what is drawn is the turn
 * undone and the mirror toggled: F * R(rot) * F(flip) = R(-rot) * F(!flip).
 */
export function mirrored(rot: number, flip: boolean): { rot: number; flip: boolean } {
  return { rot: (8 - (((rot % 8) + 8) % 8)) % 8, flip: !flip };
}

// ---------------------------------------------------------------- puzzles

export type ThingId = 'huis' | 'ijsje' | 'auto' | 'boot' | 'raket' | 'vis' | 'boom' | 'kat' | 'vogel' | 'kasteel';
/** What the finished picture does once it has become the thing itself. */
export type Anim = 'smoke' | 'blink' | 'drive' | 'sail' | 'fly' | 'swim' | 'sway' | 'flap' | 'flag';

export interface PieceSpec {
  kind: Kind;
  /** the corners in the finished picture, or for a circle its centre */
  at: Array<[number, number]>;
  /** the colour this piece turns when the picture comes alive */
  c: string;
}

export interface Puzzle {
  id: string;
  thing: ThingId;
  pieces: PieceSpec[];
  anim: Anim;
  /** where the eyes are, in units */
  eyes?: Array<[number, number]>;
  /** windows and doors: x, y, w, h in units; round when `round` */
  windows?: Array<{ x: number; y: number; w: number; h: number; round?: boolean; colour?: string }>;
  /** small round things: a nose, apples. x, y, r, colour */
  dots?: Array<[number, number, number, string]>;
  /** where smoke, a flag or a flame comes from */
  from?: [number, number];
}

export const THING_NAMES: Record<ThingId, { en: string; nl: string }> = {
  huis: { en: 'A house', nl: 'Een huis' },
  ijsje: { en: 'An ice cream', nl: 'Een ijsje' },
  auto: { en: 'A car', nl: 'Een auto' },
  boot: { en: 'A boat', nl: 'Een boot' },
  raket: { en: 'A rocket', nl: 'Een raket' },
  vis: { en: 'A fish', nl: 'Een vis' },
  boom: { en: 'A tree', nl: 'Een boom' },
  kat: { en: 'A cat', nl: 'Een kat' },
  vogel: { en: 'A bird', nl: 'Een vogel' },
  kasteel: { en: 'A castle', nl: 'Een kasteel' },
};

const S = Math.SQRT1_2;
const WALL = '#f4d9a6', ROOF = '#d9534f', SAIL = '#fbf6ea', WOOD = '#9a6a3c', RED = '#e04f4f', WHITE = '#eef1f6';
const CAT = '#f2a65a', FISH = '#58b9e0', BIRD = '#5aa9e6', GREEN = '#4caf50', STONE = '#bdb5a8', BLUE_ROOF = '#5a7bd0';
const LIT = '#ffe08a';

const p = (kind: Kind, c: string, ...at: Array<[number, number]>): PieceSpec => ({ kind, c, at });

// The pictures that come back on more than one level, turned the other way the second time.
const HOUSE: Puzzle = {
  id: 'huis', thing: 'huis', anim: 'smoke', from: [1, 1],
  pieces: [
    p('sq2', WALL, [0, 2], [2, 2], [2, 4], [0, 4]),
    p('tm', ROOF, [0, 2], [2, 2], [1, 1]),
    p('sq', WALL, [2, 3], [3, 3], [3, 4], [2, 4]),
    p('ts', ROOF, [2, 3], [2, 2], [3, 3]),
  ],
  windows: [{ x: 0.3, y: 2.4, w: 0.55, h: 0.55 }, { x: 1.15, y: 2.4, w: 0.55, h: 0.55 }, { x: 0.75, y: 3.2, w: 0.5, h: 0.8, colour: '#8d5a33' }, { x: 2.25, y: 3.3, w: 0.5, h: 0.45 }],
};
const BOAT: Puzzle = {
  id: 'boot', thing: 'boot', anim: 'sail',
  pieces: [
    p('ts', WOOD, [0, 3], [1, 3], [1, 4]),
    p('r21', WOOD, [1, 3], [3, 3], [3, 4], [1, 4]),
    p('ts', WOOD, [3, 3], [4, 3], [3, 4]),
    p('tl', SAIL, [2, 1], [2, 3], [0, 3]),
    p('ts', SAIL, [2, 2], [2, 3], [3, 3]),
  ],
  windows: [{ x: 1.3, y: 3.3, w: 0.4, h: 0.4, round: true }, { x: 2.3, y: 3.3, w: 0.4, h: 0.4, round: true }],
};
const BIRD_4: Puzzle = {
  id: 'vogel', thing: 'vogel', anim: 'flap', eyes: [[2.55, 0.4]],
  pieces: [
    p('tl', BIRD, [0, 2], [2, 2], [2, 0]),
    p('sq', BIRD, [2, 0], [3, 0], [3, 1], [2, 1]),
    p('ts', '#f2b134', [3, 0], [3, 1], [4, 1]),
    p('ts', '#3f86c9', [1, 1], [2, 0], [1, 0]),
  ],
};
const CAT_5: Puzzle = {
  id: 'kat', thing: 'kat', anim: 'blink', eyes: [[0.6, 1.9], [1.4, 1.9]], dots: [[1, 2.35, 0.13, '#e86f8a']],
  pieces: [
    p('sq2', CAT, [0, 1], [2, 1], [2, 3], [0, 3]),
    p('ts', CAT, [0, 1], [1, 1], [0, 0]),
    p('ts', CAT, [1, 1], [2, 1], [2, 0]),
    p('sq2', CAT, [0, 3], [2, 3], [2, 5], [0, 5]),
    p('pa', '#e08a3c', [2, 4], [2, 5], [3, 4], [3, 3]),
  ],
};

/** For two and three: three or four big plain shapes, each with a hole of its own. */
export const SIMPLE_PUZZLES: Puzzle[] = [
  {
    id: 's-huis', thing: 'huis', anim: 'smoke', from: [1, 0],
    pieces: [
      p('sq2', WALL, [0, 1], [2, 1], [2, 3], [0, 3]),
      p('tm', ROOF, [0, 1], [2, 1], [1, 0]),
      p('r21', '#e9c48a', [2, 2], [4, 2], [4, 3], [2, 3]),
    ],
    windows: [{ x: 0.3, y: 1.4, w: 0.55, h: 0.55 }, { x: 1.15, y: 1.4, w: 0.55, h: 0.55 }, { x: 0.75, y: 2.2, w: 0.5, h: 0.8, colour: '#8d5a33' }],
  },
  {
    id: 's-ijsje', thing: 'ijsje', anim: 'blink', eyes: [[0.65, 1.05], [1.35, 1.05]],
    pieces: [
      p('cone', '#e2a65b', [0, 2], [2, 2], [1, 4]),
      p('c1', '#f6a5c0', [1, 1]),
      p('c05', '#d63b3b', [1, -0.5]),
    ],
  },
  {
    id: 's-auto', thing: 'auto', anim: 'drive',
    pieces: [
      p('r41', RED, [0, 1], [4, 1], [4, 2], [0, 2]),
      p('r21', RED, [1, 0], [3, 0], [3, 1], [1, 1]),
      p('c05', '#333a44', [1, 2.5]),
      p('c05', '#333a44', [3, 2.5]),
    ],
    windows: [{ x: 1.2, y: 0.15, w: 0.7, h: 0.7 }, { x: 2.1, y: 0.15, w: 0.7, h: 0.7 }],
  },
  {
    id: 's-boot', thing: 'boot', anim: 'sail',
    pieces: [
      p('hull', WOOD, [0, 2], [4, 2], [3.4, 3], [0.6, 3]),
      p('tl', SAIL, [2, 0], [2, 2], [0, 2]),
      p('ts', SAIL, [2, 1], [2, 2], [3, 2]),
    ],
    windows: [{ x: 1.3, y: 2.3, w: 0.4, h: 0.4, round: true }, { x: 2.3, y: 2.3, w: 0.4, h: 0.4, round: true }],
  },
  {
    id: 's-raket', thing: 'raket', anim: 'fly', from: [1.5, 3],
    pieces: [
      p('r21', WHITE, [1, 1], [2, 1], [2, 3], [1, 3]),
      p('nose', RED, [1, 1], [2, 1], [1.5, 0]),
      p('ts', RED, [1, 2], [1, 3], [0, 3]),
      p('ts', RED, [2, 2], [2, 3], [3, 3]),
    ],
    windows: [{ x: 1.2, y: 1.35, w: 0.6, h: 0.6, round: true, colour: '#7cc6f2' }],
  },
];

const L1: Puzzle[] = [
  {
    id: 'vis', thing: 'vis', anim: 'swim', eyes: [[0.6, 0.85]],
    pieces: [
      p('tm', FISH, [0, 1], [2, 1], [1, 0]),
      p('tm', FISH, [0, 1], [2, 1], [1, 2]),
      p('tm', '#3f95c4', [2, 1], [3, 0], [3, 2]),
    ],
  },
  {
    id: 'boom', thing: 'boom', anim: 'sway',
    pieces: [
      p('tl', GREEN, [0, 3], [2, 3], [2, 1]),
      p('tl', GREEN, [2, 1], [2, 3], [4, 3]),
      p('r21', '#8d5a33', [1.5, 3], [2.5, 3], [2.5, 5], [1.5, 5]),
    ],
    dots: [[1.4, 2.5, 0.16, '#e0443e'], [2.6, 2.2, 0.16, '#e0443e'], [2, 1.8, 0.14, '#e0443e']],
  },
  HOUSE,
  CAT_5,
];

const L2: Puzzle[] = [
  {
    id: 'raket', thing: 'raket', anim: 'fly', from: [1.5, 4],
    pieces: [
      p('r21', WHITE, [1, 1], [2, 1], [2, 3], [1, 3]),
      p('sq', WHITE, [1, 3], [2, 3], [2, 4], [1, 4]),
      p('nose', RED, [1, 1], [2, 1], [1.5, 0]),
      p('ts', RED, [1, 3], [1, 4], [0, 4]),
      p('ts', RED, [2, 3], [2, 4], [3, 4]),
    ],
    windows: [{ x: 1.2, y: 1.4, w: 0.6, h: 0.6, round: true, colour: '#7cc6f2' }],
  },
  BOAT,
  {
    id: 'auto', thing: 'auto', anim: 'drive',
    pieces: [
      p('r41', RED, [0, 1], [4, 1], [4, 2], [0, 2]),
      p('ts', RED, [1, 1], [2, 0], [2, 1]),
      p('sq', RED, [2, 0], [3, 0], [3, 1], [2, 1]),
      p('ts', RED, [3, 0], [3, 1], [4, 1]),
      p('c05', '#333a44', [1, 2.5]),
      p('c05', '#333a44', [3, 2.5]),
    ],
    windows: [{ x: 2.15, y: 0.2, w: 0.7, h: 0.6 }],
  },
  BIRD_4,
];

const L3: Puzzle[] = [
  {
    id: 'kasteel', thing: 'kasteel', anim: 'flag', from: [3.5, 0],
    pieces: [
      p('r21', STONE, [0, 1], [1, 1], [1, 3], [0, 3]),
      p('r21', STONE, [3, 1], [4, 1], [4, 3], [3, 3]),
      p('r21', STONE, [1, 2], [3, 2], [3, 3], [1, 3]),
      p('sq', STONE, [1.5, 1], [2.5, 1], [2.5, 2], [1.5, 2]),
      p('nose', BLUE_ROOF, [0, 1], [1, 1], [0.5, 0]),
      p('nose', BLUE_ROOF, [3, 1], [4, 1], [3.5, 0]),
    ],
    windows: [{ x: 1.65, y: 2.3, w: 0.7, h: 0.7, colour: '#6b4a2e' }, { x: 0.3, y: 1.5, w: 0.4, h: 0.5 }, { x: 3.3, y: 1.5, w: 0.4, h: 0.5 }],
  },
  { ...HOUSE, id: 'huis-2' },
  { ...BIRD_4, id: 'vogel-2' },
  { ...BOAT, id: 'boot-2' },
];

const L4: Puzzle[] = [
  { ...CAT_5, id: 'kat-2' },
  {
    id: 'vis-2', thing: 'vis', anim: 'swim', eyes: [[0.6, 0.85]],
    pieces: [
      p('tm', FISH, [0, 1], [2, 1], [1, 0]),
      p('tm', FISH, [0, 1], [2, 1], [1, 2]),
      p('tm', '#3f95c4', [2, 1], [3, 0], [3, 2]),
      p('pa', '#3f95c4', [0, 1], [1, 0], [1, -1], [0, 0]),
    ],
  },
  {
    id: 'vogel-3', thing: 'vogel', anim: 'flap', eyes: [[2.55, 0.4]],
    pieces: [
      p('tl', BIRD, [0, 2], [2, 2], [2, 0]),
      p('sq', BIRD, [2, 0], [3, 0], [3, 1], [2, 1]),
      p('ts', '#f2b134', [3, 0], [3, 1], [4, 1]),
      p('pa', '#3f86c9', [0, 2], [1, 1], [1, 0], [0, 1]),
    ],
  },
  {
    id: 'boot-3', thing: 'boot', anim: 'sail',
    pieces: [...BOAT.pieces, p('pa', RED, [2, 1], [2, 0], [3, -1], [3, 0])],
    windows: BOAT.windows,
  },
];

const L5: Puzzle[] = [
  {
    id: 'raket-7', thing: 'raket', anim: 'fly', from: [1, 4],
    pieces: [
      p('tl', WHITE, [0, 1], [2, 1], [2, 3]),
      p('tl', WHITE, [0, 1], [0, 3], [2, 3]),
      p('tm', RED, [0, 1], [2, 1], [1, 0]),
      p('pa', RED, [0, 2], [0, 3], [-1, 4], [-1, 3]),
      p('ts', RED, [2, 2], [2, 3], [3, 3]),
      p('ts', RED, [2, 3], [3, 3], [3, 4]),
      p('sq', '#8a93a3', [0.5, 3], [1.5, 3], [1.5, 4], [0.5, 4]),
    ],
    windows: [{ x: 0.7, y: 1.4, w: 0.6, h: 0.6, round: true, colour: '#7cc6f2' }],
  },
  {
    id: 'kat-7', thing: 'kat', anim: 'blink', eyes: [[-0.22, -0.05], [0.22, -0.05]], dots: [[0, 0.22, 0.09, '#e86f8a']],
    pieces: [
      p('sq', CAT, [0, -S], [S, 0], [0, S], [-S, 0]),
      p('ts', CAT, [0, -S], [-S, 0], [-S, -2 * S]),
      p('ts', CAT, [0, -S], [S, 0], [S, -2 * S]),
      p('tl', CAT, [0, S], [0, S + 2], [-2, S + 2]),
      p('tl', CAT, [0, S], [0, S + 2], [2, S + 2]),
      p('tm', CAT, [-1, S + 1], [-2, S + 2], [-3, S + 1]),
      p('pa', '#e08a3c', [2, S + 1], [2, S + 2], [3, S + 1], [3, S]),
    ],
  },
  {
    id: 'boot-7', thing: 'boot', anim: 'sail',
    pieces: [
      p('ts', WOOD, [0.5, 3], [1.5, 3], [1.5, 4]),
      p('sq', WOOD, [1.5, 3], [2.5, 3], [2.5, 4], [1.5, 4]),
      p('ts', WOOD, [2.5, 3], [3.5, 3], [2.5, 4]),
      p('tl', SAIL, [0, 3], [2, 3], [2, 1]),
      p('tl', SAIL, [2, 1], [2, 3], [4, 3]),
      p('pa', RED, [2, 1], [2, 0], [3, -1], [3, 0]),
      p('tm', WOOD, [1, 4], [3, 4], [2, 5]),
    ],
  },
  {
    id: 'vis-7', thing: 'vis', anim: 'swim', eyes: [[0.45, 1.6]],
    pieces: [
      p('tl', FISH, [0, 0], [0, 2], [2, 2]),
      p('tl', FISH, [0, 2], [0, 4], [2, 2]),
      p('tm', '#3f95c4', [2, 2], [3, 1], [3, 3]),
      p('ts', FISH, [0, 2], [-1, 2], [0, 1]),
      p('ts', FISH, [0, 2], [-1, 2], [0, 3]),
      p('pa', '#3f95c4', [0, 0], [1, 1], [2, 1], [1, 0]),
      p('sq', '#3f95c4', [-1, 3], [0, 3], [0, 4], [-1, 4]),
    ],
  },
];

// ---------------------------------------------------------------- levels

export interface Level {
  id: number;
  name: string;
  nameNl: string;
  line: string;
  lineNl: string;
  puzzles: Puzzle[];
  /** are the outlines of the separate places drawn inside the silhouette */
  lines: boolean;
  /** eighths of a turn per tap; 0 means the pieces arrive the right way up and a tap does not turn them */
  turn: 0 | 1 | 2;
  /** does the parallelogram arrive mirrored, with a button to mirror it back */
  mirror: boolean;
  /** how near a piece's centre has to be to its place's, in units */
  snap: number;
}

export const LEVELS: Level[] = [
  { id: 1, name: 'With lines', nameNl: 'Met lijntjes', line: 'Every shape has its own place.', lineNl: 'Elke vorm heeft een eigen plek.', puzzles: L1, lines: true, turn: 0, mirror: false, snap: 0.75 },
  { id: 2, name: 'Just the outline', nameNl: 'Alleen de rand', line: 'Now without the lines inside.', lineNl: 'Nu zonder lijntjes erin.', puzzles: L2, lines: false, turn: 0, mirror: false, snap: 0.6 },
  { id: 3, name: 'Turning', nameNl: 'Draaien', line: 'Tap a shape to turn it.', lineNl: 'Tik op een vorm om hem te draaien.', puzzles: L3, lines: true, turn: 2, mirror: false, snap: 0.6 },
  { id: 4, name: 'Mirror', nameNl: 'Spiegelen', line: 'Turn, and flip the slanted one.', lineNl: 'Draaien, en de scheve omdraaien.', puzzles: L4, lines: true, turn: 1, mirror: true, snap: 0.55 },
  { id: 5, name: 'Seven pieces', nameNl: 'Zeven stukken', line: 'A real tangram, without lines.', lineNl: 'Een echte tangram, zonder lijntjes.', puzzles: L5, lines: false, turn: 1, mirror: true, snap: 0.5 },
];

/** For a child of two or three: big holes that show their shape, nothing to turn, nothing counted. */
export const SIMPLE_LEVEL: Level = {
  id: 0, name: 'Shapes', nameNl: 'Vormen', line: 'Slide each shape into its hole.', lineNl: 'Schuif elke vorm in zijn gat.',
  puzzles: SIMPLE_PUZZLES, lines: true, turn: 0, mirror: false, snap: 1.5,
};

export const LINE_DRAG = { en: 'Slide each shape to its place.', nl: 'Schuif elke vorm naar zijn plek.' };
export const LINE_TURN = { en: 'Tap a shape to turn it.', nl: 'Tik op een vorm om hem te draaien.' };
export const LINE_FLIP = { en: 'Tap the mirror to flip it over.', nl: 'Tik op het spiegeltje om hem om te draaien.' };
export const LINE_DONE = { en: 'All done. Every shape has found its place.', nl: 'Klaar. Elke vorm heeft zijn plek.' };
export const LINE_LEVELS = { en: 'Pick a puzzle. One with a lock opens after the one before it.', nl: 'Kies een puzzel. Een met een slotje gaat open na die ervoor.' };

export function lockedLine(index: number, nl: boolean): string {
  return nl ? `Eerst niveau ${index} afmaken, dan gaat deze open.` : `Finish level ${index} first, then this one opens.`;
}

/** The same as the coach's: a product decision, not research. */
export const STUCK_SECONDS = 9;
export const STUCK_WRONGS = 3;
/** How long the lit-up place stays lit, in seconds. A look, not a rule. */
export const GLOW_SECS = 2.6;

/** Three stars for all but one puzzle without help; finishing is always worth one. The same as Schaduwspel. */
export function starsFor(clean: number, total: number): number {
  if (clean >= total - 1) return 3;
  if (clean >= Math.ceil(total / 2)) return 2;
  return 1;
}

export const rngFor = (level: Level, attempt: number): (() => number) => makeRng(level.id * 7919 + attempt * 104729 + 17);

// ---------------------------------------------------------------- places

export interface Slot {
  kind: Kind;
  rot: number;
  flip: boolean;
  /** the centre, in units */
  x: number;
  y: number;
  /** the outline in units, or for a circle an empty list */
  pts: Pt[];
  r: number;
  colour: string;
}

/**
 * The places of a puzzle, each with the turn and flip that puts its kind on its corners. Throws
 * when a piece's corners are not a shape of its kind at all, which the tests turn into a failure.
 */
export function slotsOf(pz: Puzzle): Slot[] {
  return pz.pieces.map((ps, i) => {
    if (isRound(ps.kind)) {
      const [x, y] = ps.at[0];
      return { kind: ps.kind, rot: 0, flip: false, x, y, pts: [], r: KINDS[ps.kind].r!, colour: ps.c };
    }
    const pts = ps.at.map(([x, y]) => ({ x, y }));
    const c = centroidOf(pts);
    const rel = pts.map(q => ({ x: q.x - c.x, y: q.y - c.y }));
    for (const flip of [false, true]) {
      for (let rot = 0; rot < 8; rot++) {
        if (sameCorners(shapeAt(ps.kind, rot, flip), rel)) return { kind: ps.kind, rot, flip, x: c.x, y: c.y, pts, r: 0, colour: ps.c };
      }
    }
    throw new Error(`${pz.id}: piece ${i} is not a ${ps.kind}`);
  });
}

/** The box round a puzzle, in units. */
export function boundsOf(slots: Slot[]): { x0: number; y0: number; x1: number; y1: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of slots) {
    const pts = s.pts.length ? s.pts : [{ x: s.x - s.r, y: s.y - s.r }, { x: s.x + s.r, y: s.y + s.r }];
    for (const q of pts) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
  }
  return { x0, y0, x1, y1 };
}

// ---------------------------------------------------------------- pieces

export interface Piece {
  kind: Kind;
  rot: number;
  flip: boolean;
  /** the place it has been put in, or -1 while it is loose */
  slot: number;
}

/**
 * The loose pieces a puzzle starts with, one per place, in a shuffled order.
 *
 * Where the level turns, each piece arrives turned away from its place by a whole number of taps,
 * and never already right when it could be wrong; where it mirrors, the parallelogram arrives
 * mirrored. In the simple shape and the first two levels every piece arrives the right way up.
 */
export function dealPieces(slots: Slot[], level: Level, rng: () => number): Piece[] {
  const out: Piece[] = slots.map(s => {
    let rot = s.rot, flip = s.flip;
    if (level.mirror && needsMirror(s.kind)) { const m = mirrored(rot, flip); rot = m.rot; flip = m.flip; }
    if (level.turn > 0 && !isRound(s.kind)) {
      const steps = 8 / level.turn;
      // the turns that would leave it looking different from its place; a square turned a
      // quarter is still a square, so it may arrive as it is
      const away: number[] = [];
      for (let k = 1; k < steps; k++) {
        const r = (rot + k * level.turn) % 8;
        if (!sameStand(s.kind, r, flip, s.rot, s.flip)) away.push(r);
      }
      if (away.length) rot = away[Math.floor(rng() * away.length)];
    }
    return { kind: s.kind, rot, flip, slot: -1 };
  });
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** One tap on a piece: turn it on by the level's step. */
export function turned(pc: Piece, level: Level): Piece {
  return level.turn ? { ...pc, rot: (pc.rot + level.turn) % 8 } : pc;
}

/** Can taps and the mirror (where the level has it) bring this piece into that place's stand? */
export function reachable(pc: Piece, s: Slot, level: Level): boolean {
  if (pc.kind !== s.kind) return false;
  const seen = new Set<string>();
  const todo: Array<{ rot: number; flip: boolean }> = [{ rot: pc.rot, flip: pc.flip }];
  while (todo.length) {
    const st = todo.pop()!;
    const key = `${st.rot}:${st.flip}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (sameStand(pc.kind, st.rot, st.flip, s.rot, s.flip)) return true;
    if (level.turn) todo.push({ rot: (st.rot + level.turn) % 8, flip: st.flip });
    if (level.mirror && needsMirror(pc.kind)) todo.push(mirrored(st.rot, st.flip));
  }
  return false;
}

export interface Fit {
  /** the place it goes into, or -1 */
  slot: number;
  /** a free place of its own kind was near, but the piece was turned or flipped the wrong way */
  wrongStand: boolean;
}

/**
 * Where a piece dropped with its centre at (x, y) goes. Any free place of its kind and stand near
 * enough counts, the nearest first; with `loose` (the simple shape) the stand does not matter and
 * the piece takes the place's own.
 */
export function fitFor(pc: Piece, x: number, y: number, slots: Slot[], filled: boolean[], snap: number, loose: boolean): Fit {
  let best = -1, bestD = Infinity, wrongStand = false;
  slots.forEach((s, i) => {
    if (filled[i] || s.kind !== pc.kind) return;
    const d = Math.hypot(s.x - x, s.y - y);
    if (d > snap) return;
    if (!loose && !sameStand(pc.kind, pc.rot, pc.flip, s.rot, s.flip)) { wrongStand = true; return; }
    if (d < bestD) { bestD = d; best = i; }
  });
  return { slot: best, wrongStand: best < 0 && wrongStand };
}

/** The free place a piece belongs in for a hint: one of its stand if there is one, else any of its kind. */
export function placeFor(pc: Piece, slots: Slot[], filled: boolean[]): number {
  let any = -1;
  for (let i = 0; i < slots.length; i++) {
    if (filled[i] || slots[i].kind !== pc.kind) continue;
    if (sameStand(pc.kind, pc.rot, pc.flip, slots[i].rot, slots[i].flip)) return i;
    if (any < 0) any = i;
  }
  return any;
}

// ---------------------------------------------------------------- geometry the tests use

/** The outline of a place in units, with a circle as a 48-gon. */
export function outlineOf(s: Slot, seg = 48): Pt[] {
  if (s.pts.length) return s.pts;
  return Array.from({ length: seg }, (_, i) => ({ x: s.x + Math.cos((i / seg) * Math.PI * 2) * s.r, y: s.y + Math.sin((i / seg) * Math.PI * 2) * s.r }));
}

/** The area two convex outlines share (Sutherland-Hodgman). Every shape here is convex. */
export function overlapArea(a: Pt[], b: Pt[]): number {
  const orient = Math.sign(signedArea(b)) || 1;
  let out = a.slice();
  for (let i = 0; i < b.length && out.length; i++) {
    const p = b[i], q = b[(i + 1) % b.length];
    const inside = (r: Pt): boolean => orient * ((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x)) >= -1e-9;
    const cut = (r: Pt, s: Pt): Pt => {
      const d1 = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
      const d2 = (q.x - p.x) * (s.y - p.y) - (q.y - p.y) * (s.x - p.x);
      const t = d1 / (d1 - d2);
      return { x: r.x + (s.x - r.x) * t, y: r.y + (s.y - r.y) * t };
    };
    const inp = out; out = [];
    for (let j = 0; j < inp.length; j++) {
      const r = inp[j], s = inp[(j + 1) % inp.length];
      const ri = inside(r), si = inside(s);
      if (ri) out.push(r);
      if (ri !== si) out.push(cut(r, s));
    }
  }
  return out.length >= 3 ? areaOf(out) : 0;
}

function signedArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) { const p = poly[i], q = poly[(i + 1) % poly.length]; a += p.x * q.y - q.x * p.y; }
  return a / 2;
}

function segDist(pt: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(pt.x - (a.x + dx * t), pt.y - (a.y + dy * t));
}

/** The gap between two places: 0 when they touch, at a corner or along a side. */
export function gapBetween(a: Slot, b: Slot): number {
  if (!a.pts.length && !b.pts.length) return Math.max(0, Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r);
  if (!a.pts.length || !b.pts.length) {
    const c = a.pts.length ? b : a, poly = a.pts.length ? a.pts : b.pts;
    let d = Infinity;
    for (let i = 0; i < poly.length; i++) d = Math.min(d, segDist(c, poly[i], poly[(i + 1) % poly.length]));
    return Math.max(0, d - c.r);
  }
  let d = Infinity;
  for (const [P, Q] of [[a.pts, b.pts], [b.pts, a.pts]]) {
    for (const pt of P) for (let i = 0; i < Q.length; i++) d = Math.min(d, segDist(pt, Q[i], Q[(i + 1) % Q.length]));
  }
  return d;
}

/** Does every place touch the rest, so the silhouette is one thing and not two? */
export function inOnePiece(slots: Slot[]): boolean {
  const seen = new Set<number>([0]);
  const todo = [0];
  while (todo.length) {
    const i = todo.pop()!;
    slots.forEach((s, j) => { if (!seen.has(j) && gapBetween(slots[i], s) < 1e-6) { seen.add(j); todo.push(j); } });
  }
  return seen.size === slots.length;
}

// ---------------------------------------------------------------- layout

export interface Box { x: number; y: number; w: number; h: number }
export interface Layout {
  wide: boolean;
  /** where the silhouette is drawn, and how many pixels one unit is there */
  board: Box;
  scale: number;
  /** the top-left of unit (0, 0) on the screen */
  ox: number;
  oy: number;
  /** one cell per loose piece, and the scale the pieces are drawn at in their cells */
  cells: Box[];
  trayScale: number;
  tray: Box;
}

/** What the phone's chrome takes: the two round buttons top right, Suri bottom left (`GUIDE_KEEP`). */
export const TOP_KEEP = 62;
export const CORNER = 66;

/**
 * Where the board and the loose pieces go on a screen of w x h (inside the safe area).
 *
 * Upright, the board is above and the pieces below; on its side, the board is left and the pieces
 * in a column on the right, under the home button. No cell may sit in Suri's corner. The pieces in
 * the tray all share one scale, so a big triangle still looks bigger than a small one there.
 */
export function layoutFor(w: number, h: number, slots: Slot[], u: number): Layout {
  const wide = w > h * 1.05;
  const b = boundsOf(slots);
  const bw = b.x1 - b.x0, bh = b.y1 - b.y0;
  let board: Box, tray: Box;
  if (wide) {
    const split = Math.round(w * 0.56);
    // the board starts right of Suri's corner, so no part of a silhouette lies under him
    board = { x: CORNER - 4, y: 14, w: split - CORNER - 4, h: h - 28 };
    tray = { x: split + 4, y: TOP_KEEP, w: w - split - 12, h: h - TOP_KEEP - 8 };
  } else {
    const top = TOP_KEEP + 6;
    const bh0 = Math.round((h - top) * 0.5);
    board = { x: 14, y: top, w: w - 28, h: bh0 };
    tray = { x: 8, y: top + bh0 + 8, w: w - 16, h: h - (top + bh0 + 8) - 8 };
  }
  const scale = Math.min(board.w / (bw + 0.6), board.h / (bh + 0.6), 150 * u);
  const ox = board.x + board.w / 2 - (b.x0 + bw / 2) * scale;
  const oy = board.y + board.h / 2 - (b.y0 + bh / 2) * scale;

  const n = slots.length;
  const blocked = (c: Box): boolean => c.x < CORNER && c.y + c.h > h - CORNER;
  let bestCells: Box[] = [], bestSize = -1;
  for (let cols = 1; cols <= n + 1; cols++) {
    for (let rows = 1; rows <= n + 1; rows++) {
      if (cols * rows < n) continue;
      const cw = tray.w / cols, ch = tray.h / rows;
      const cells: Box[] = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const cell = { x: tray.x + c * cw, y: tray.y + r * ch, w: cw, h: ch };
        if (!blocked(cell)) cells.push(cell);
      }
      if (cells.length < n) continue;
      const size = Math.min(cw, ch);
      if (size > bestSize + 0.5 || (Math.abs(size - bestSize) <= 0.5 && cells.length < bestCells.length)) { bestSize = size; bestCells = cells.slice(0, n); }
    }
  }
  const maxReach = Math.max(...slots.map(s => reachOf(s.kind)));
  const trayScale = Math.min(scale, (bestSize * 0.42) / maxReach);
  return { wide, board, scale, ox, oy, cells: bestCells, trayScale, tray };
}
