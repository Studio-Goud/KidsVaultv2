/**
 * Doolhof - the rules, without a browser: how a maze is made, where a finger may go, and what the
 * shortest good way is.
 *
 * Every maze is generated from a seed, so a level is a different maze every time it is played and
 * the same maze every time a test asks for that seed. The shapes:
 *
 *  - the youngest shape (`SIMPLE_LEVELS`) is one wide corridor with one or two bends: every cell
 *    of it has exactly two neighbours except its two ends, so there is no wrong way to go;
 *  - the ladder (`LEVELS`) is a recursive backtracker on a growing grid: a perfect maze, one way
 *    between any two cells, and more side ways the bigger it gets;
 *  - then three sweets to pick up before the end lets you in, a door that opens only once the key
 *    is picked up, and last one-way arrows on a maze that has been given a few loops.
 *
 * Solvability is not hoped for, it is searched: `solveFrom` is a breadth-first search over the
 * cell together with what has been picked up, and the tests in `tests/run.mjs` run it over many
 * seeds of every level. A one-way level is only kept if no cell you can reach is a trap, so a
 * child can never walk into a place from which the end cannot be reached.
 */

export type Dir = 0 | 1 | 2 | 3;
/** up, right, down, left; one bit each in `Maze.open` */
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const BIT = [1, 2, 4, 8];
export const back = (d: Dir): Dir => ((d + 2) % 4) as Dir;

export type WorldId = 'ant' | 'hedgehog' | 'fish' | 'mouse' | 'penguin';
export const WORLDS: WorldId[] = ['ant', 'hedgehog', 'fish', 'mouse', 'penguin'];

export interface Level {
  id: number;
  /** the age it is meant for, for the ladder; a product decision, not a measurement */
  years: number;
  /** columns and rows in portrait; a sideways phone gets the same maze turned a quarter */
  w: number;
  h: number;
  world: WorldId;
  simple?: boolean;
  candies: number;
  key: boolean;
  /** how many one-way passages; 0 for none */
  arrows: number;
  /** the share of dead ends opened into a loop, before the arrows go in */
  braid: number;
}

/** A passage that may only be walked from `a` to `b`. */
export interface OneWay { a: number; b: number }

export interface Maze {
  w: number;
  h: number;
  /** per cell: the bits of the directions that are open */
  open: number[];
  /** per cell: part of the maze at all (the youngest shape leaves most of its grid as rock) */
  live: boolean[];
  start: number;
  goal: number;
  candies: number[];
  key: number;
  /** the passage the door stands in, closed until the key is picked up */
  door: { a: number; b: number } | null;
  oneway: OneWay[];
  seed: number;
}

/** The bit in a pick-up mask for the key; the sweets are bits 0, 1 and 2. */
export const KEY_BIT = 8;

// ---------------------------------------------------------------- the dice

/** mulberry32: small, fast and the same on every machine, which is all a maze needs */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const shuffle = <T>(xs: T[], r: () => number): T[] => {
  for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [xs[i], xs[j]] = [xs[j], xs[i]]; }
  return xs;
};

// ---------------------------------------------------------------- the grid

export const cellOf = (m: { w: number }, x: number, y: number): number => y * m.w + x;
export const xyOf = (m: { w: number }, i: number): { x: number; y: number } => ({ x: i % m.w, y: Math.floor(i / m.w) });

/** The cell one step from `i` in direction `d`, or -1 off the edge or into rock. */
export function neighbour(m: Maze, i: number, d: Dir): number {
  const { x, y } = xyOf(m, i);
  const nx = x + DX[d], ny = y + DY[d];
  if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) return -1;
  const j = cellOf(m, nx, ny);
  return m.live[j] ? j : -1;
}

const carve = (m: Maze, i: number, d: Dir): void => {
  const j = neighbour(m, i, d);
  if (j < 0) return;
  m.open[i] |= BIT[d];
  m.open[j] |= BIT[back(d)];
};

export const degree = (m: Maze, i: number): number => BIT.filter(b => m.open[i] & b).length;

const blank = (w: number, h: number, seed: number): Maze => ({
  w, h, open: new Array(w * h).fill(0), live: new Array(w * h).fill(true),
  start: 0, goal: 0, candies: [], key: -1, door: null, oneway: [], seed,
});

const sameEdge = (e: { a: number; b: number }, i: number, j: number): boolean =>
  (e.a === i && e.b === j) || (e.a === j && e.b === i);

// ---------------------------------------------------------------- walking

/**
 * May a finger go from cell `i` one step in direction `d`, with `mask` picked up so far? A wall,
 * the edge, a closed door and an arrow the wrong way all say no, and all in the same quiet way.
 */
export function canStep(m: Maze, i: number, d: Dir, mask: number): boolean {
  if (!(m.open[i] & BIT[d])) return false;
  const j = neighbour(m, i, d);
  if (j < 0) return false;
  if (m.door && sameEdge(m.door, i, j) && !(mask & KEY_BIT)) return false;
  for (const o of m.oneway) if (o.a === j && o.b === i) return false;
  return true;
}

/** What entering cell `i` picks up. */
export function pickAt(m: Maze, i: number, mask: number): number {
  let out = mask;
  m.candies.forEach((c, k) => { if (c === i) out |= 1 << k; });
  if (m.key === i) out |= KEY_BIT;
  return out;
}

export const allCandies = (m: Maze): number => (1 << m.candies.length) - 1;
/** Is the walk over: on the end, with every sweet? */
export const arrived = (m: Maze, i: number, mask: number): boolean =>
  i === m.goal && (mask & allCandies(m)) === allCandies(m);

/**
 * The shortest good way from here, as the cells to walk through, ending on the goal; [] when the
 * walk is already over and null when there is no way at all. Breadth first over (cell, what has
 * been picked up), so the sweets and the key are fetched in the best order.
 */
export function solveFrom(m: Maze, from: number, mask: number): number[] | null {
  if (arrived(m, from, mask)) return [];
  const key = (i: number, k: number): number => k * m.w * m.h + i;
  const prev = new Map<number, number>();
  const startK = key(from, mask);
  prev.set(startK, -1);
  const queue: Array<[number, number]> = [[from, mask]];
  for (let q = 0; q < queue.length; q++) {
    const [i, k] = queue[q];
    for (const d of [0, 1, 2, 3] as Dir[]) {
      if (!canStep(m, i, d, k)) continue;
      const j = neighbour(m, i, d);
      const nk = pickAt(m, j, k);
      const s = key(j, nk);
      if (prev.has(s)) continue;
      prev.set(s, key(i, k));
      if (arrived(m, j, nk)) {
        const path: number[] = [];
        for (let c = s; c !== startK; c = prev.get(c)!) path.push(c % (m.w * m.h));
        return path.reverse();
      }
      queue.push([j, nk]);
    }
  }
  return null;
}

/** Every (cell, mask) a child can get to from the start, for the no-trap check. */
export function reachable(m: Maze): Array<[number, number]> {
  const seen = new Set<number>();
  const out: Array<[number, number]> = [[m.start, 0]];
  seen.add(m.start);
  for (let q = 0; q < out.length; q++) {
    const [i, k] = out[q];
    for (const d of [0, 1, 2, 3] as Dir[]) {
      if (!canStep(m, i, d, k)) continue;
      const j = neighbour(m, i, d), nk = pickAt(m, j, k), s = nk * m.w * m.h + j;
      if (seen.has(s)) continue;
      seen.add(s); out.push([j, nk]);
    }
  }
  return out;
}

/** No place a child can reach is one the end cannot be reached from. */
export const trapFree = (m: Maze): boolean => reachable(m).every(([i, k]) => solveFrom(m, i, k) !== null);

/** Cells reachable from `from` without going through the door, the door counted shut. */
function sideOf(m: Maze, from: number): Set<number> {
  const seen = new Set([from]);
  const q = [from];
  while (q.length) {
    const i = q.pop()!;
    for (const d of [0, 1, 2, 3] as Dir[]) {
      if (!canStep(m, i, d, 0)) continue;
      const j = neighbour(m, i, d);
      if (!seen.has(j)) { seen.add(j); q.push(j); }
    }
  }
  return seen;
}
export const keySide = (m: Maze): Set<number> => sideOf(m, m.start);

/** Plain distances from `from` along open passages, ignoring doors and arrows. */
function distances(m: Maze, from: number): number[] {
  const dist = new Array(m.w * m.h).fill(-1);
  dist[from] = 0;
  const q = [from];
  for (let k = 0; k < q.length; k++) {
    const i = q[k];
    for (const d of [0, 1, 2, 3] as Dir[]) {
      if (!(m.open[i] & BIT[d])) continue;
      const j = neighbour(m, i, d);
      if (j >= 0 && dist[j] < 0) { dist[j] = dist[i] + 1; q.push(j); }
    }
  }
  return dist;
}

/** The cells of the plain way from start to goal, both ends included. */
function plainWay(m: Maze): number[] {
  const dist = distances(m, m.goal);
  const way = [m.start];
  let i = m.start;
  while (i !== m.goal) {
    const d = ([0, 1, 2, 3] as Dir[]).find(dd => (m.open[i] & BIT[dd]) && dist[neighbour(m, i, dd)] === dist[i] - 1)!;
    i = neighbour(m, i, d);
    way.push(i);
  }
  return way;
}

/**
 * The finger is at grid position (fx, fy), in cells, and the animal is on cell `i`: the one step
 * toward the finger that the walls allow, the longer way first, or null. This is what makes the
 * line stop at a wall and slide along a corridor when the finger cuts a corner.
 */
export function stepToward(m: Maze, i: number, mask: number, fx: number, fy: number): Dir | null {
  const { x, y } = xyOf(m, i);
  const dx = fx - x, dy = fy - y;
  const h: Dir | null = Math.abs(dx) >= 0.5 ? (dx > 0 ? 1 : 3) : null;
  const v: Dir | null = Math.abs(dy) >= 0.5 ? (dy > 0 ? 2 : 0) : null;
  const order = Math.abs(dx) >= Math.abs(dy) ? [h, v] : [v, h];
  for (const d of order) if (d !== null && canStep(m, i, d, mask)) return d;
  return null;
}

// ---------------------------------------------------------------- making a maze

/** The recursive backtracker, iteratively: a perfect maze over every live cell. */
function backtrack(m: Maze, r: () => number, from: number): void {
  const seen = new Array(m.w * m.h).fill(false);
  seen[from] = true;
  const stack = [from];
  while (stack.length) {
    const i = stack[stack.length - 1];
    const ways = shuffle([0, 1, 2, 3] as Dir[], r).filter(d => { const j = neighbour(m, i, d); return j >= 0 && !seen[j]; });
    if (!ways.length) { stack.pop(); continue; }
    const d = ways[0];
    const j = neighbour(m, i, d);
    carve(m, i, d);
    seen[j] = true;
    stack.push(j);
  }
}

/** Open some dead ends into a neighbour, which makes loops; arrows need loops to mean anything. */
function braid(m: Maze, r: () => number, share: number): void {
  for (let i = 0; i < m.w * m.h; i++) {
    if (degree(m, i) !== 1 || r() > share) continue;
    const shut = shuffle([0, 1, 2, 3] as Dir[], r).filter(d => !(m.open[i] & BIT[d]) && neighbour(m, i, d) >= 0);
    if (shut.length) carve(m, i, shut[0]);
  }
}

const corners = (w: number, h: number): number[] => [0, w - 1, (h - 1) * w, h * w - 1];

/** The youngest shape: one corridor with one or two bends, the rest of the grid rock. */
function corridor(w: number, h: number, seed: number): Maze {
  const r = rng(seed);
  const m = blank(w, h, seed);
  m.live.fill(false);
  const pts: Array<[number, number]> = [];
  const shape = Math.floor(r() * 3);
  const line = (x0: number, y0: number, x1: number, y1: number): void => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let k = 0; k <= n; k++) {
      const p: [number, number] = [x0 + Math.sign(x1 - x0) * k, y0 + Math.sign(y1 - y0) * k];
      const last = pts[pts.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
    }
  };
  if (shape === 0) {
    // one bend: down the side, then across the bottom
    line(0, 0, 0, h - 1); line(0, h - 1, w - 1, h - 1);
  } else if (shape === 1) {
    // two bends, a Z: down a little, across, down to the bottom
    const k = 1 + Math.floor(r() * Math.max(1, h - 2));
    line(0, 0, 0, k); line(0, k, w - 1, k); line(w - 1, k, w - 1, h - 1);
  } else {
    // two bends, a U: down, across the bottom, back up
    line(0, 0, 0, h - 1); line(0, h - 1, w - 1, h - 1); line(w - 1, h - 1, w - 1, 0);
  }
  const fx = r() < 0.5, fy = shape !== 2 && r() < 0.5;
  const cells = pts.map(([x, y]) => cellOf(m, fx ? w - 1 - x : x, fy ? h - 1 - y : y));
  if (r() < 0.5) cells.reverse();
  for (const c of cells) m.live[c] = true;
  for (let k = 1; k < cells.length; k++) {
    const d = ([0, 1, 2, 3] as Dir[]).find(dd => neighbour(m, cells[k - 1], dd) === cells[k])!;
    carve(m, cells[k - 1], d);
  }
  m.start = cells[0];
  m.goal = cells[cells.length - 1];
  return m;
}

/**
 * The maze for a level and a seed. `turned` swaps columns and rows, for a phone on its side. A
 * try that comes out wrong (a one-way maze with a trap, or a key that cannot be put before the
 * door) is thrown away and the next seed tried, so the result always obeys the rules.
 */
export function makeMaze(level: Level, seed: number, turned = false): Maze {
  const w = turned ? level.h : level.w, h = turned ? level.w : level.h;
  if (level.simple) return corridor(w, h, seed);
  for (let attempt = 0; attempt < 60; attempt++) {
    const m = tryMaze(level, w, h, (seed + attempt * 7919) >>> 0);
    if (m) return m;
  }
  // never seen in the tests; a plain maze rather than nothing
  const m = blank(w, h, seed);
  backtrack(m, rng(seed), 0);
  m.goal = w * h - 1;
  return m;
}

function tryMaze(level: Level, w: number, h: number, seed: number): Maze | null {
  const r = rng(seed);
  const m = blank(w, h, seed);
  const cs = corners(w, h);
  m.start = cs[Math.floor(r() * 4)];
  backtrack(m, r, m.start);
  if (level.braid > 0) braid(m, r, level.braid);
  // the end is as far from the start as the maze allows: the longest walk it has
  const dist = distances(m, m.start);
  let far = 0;
  for (let i = 0; i < dist.length; i++) if (dist[i] > dist[far]) far = i;
  m.goal = far;
  const way = plainWay(m);
  const onWay = new Set(way);

  if (level.key) {
    // the door stands about two thirds of the way along, so there is a walk before it and after it
    const at = Math.max(2, Math.min(way.length - 2, Math.round(way.length * (0.55 + r() * 0.2))));
    m.door = { a: way[at - 1], b: way[at] };
    const side = keySide(m);
    if (side.has(m.goal)) return null;
    // the key off the way, as far down a side way as there is, so fetching it is a little errand
    const off = [...side].filter(i => i !== m.start && !onWay.has(i));
    const pool = off.length ? off : [...side].filter(i => i !== m.start && i !== m.door!.a);
    if (!pool.length) return null;
    const dw = distances(m, way[0]);
    pool.sort((a, b) => dw[b] - dw[a]);
    m.key = pool[Math.floor(r() * Math.min(3, pool.length))];
  }

  if (level.candies > 0) {
    const taken = new Set([m.start, m.goal, m.key]);
    // sweets at the ends of side ways first: that is what makes a child look down them
    const ends = shuffle([...Array(w * h).keys()].filter(i => degree(m, i) === 1 && !taken.has(i) && !onWay.has(i)), r);
    const rest = shuffle([...Array(w * h).keys()].filter(i => !taken.has(i) && !ends.includes(i) && !onWay.has(i)), r);
    const pick = [...ends, ...rest].slice(0, level.candies);
    if (pick.length < level.candies) return null;
    m.candies = pick;
  }

  if (level.arrows > 0) {
    const edges: OneWay[] = [];
    for (let i = 0; i < w * h; i++) {
      for (const d of [1, 2] as Dir[]) if (m.open[i] & BIT[d]) edges.push({ a: i, b: neighbour(m, i, d) });
    }
    // not next to the start or the end: an arrow there is a wall by another name
    const pool = shuffle(edges.filter(e => ![e.a, e.b].includes(m.start) && ![e.a, e.b].includes(m.goal)), r);
    for (const e of pool) {
      if (m.oneway.length >= level.arrows) break;
      const o = r() < 0.5 ? e : { a: e.b, b: e.a };
      m.oneway.push(o);
      if (!trapFree(m)) {
        m.oneway.pop();
        m.oneway.push({ a: o.b, b: o.a });
        if (!trapFree(m)) m.oneway.pop();
      }
    }
    if (m.oneway.length < level.arrows) return null;
  }

  return solveFrom(m, m.start, 0) && trapFree(m) ? m : null;
}

// ---------------------------------------------------------------- the ladder

export const SIMPLE_LEVELS: Level[] = WORLDS.map((world, i) => ({
  id: 101 + i, years: 2, w: 3, h: 4, world, simple: true, candies: 0, key: false, arrows: 0, braid: 0,
}));

const L = (id: number, years: number, w: number, h: number, world: WorldId, o: Partial<Level> = {}): Level =>
  ({ id, years, w, h, world, candies: 0, key: false, arrows: 0, braid: 0, ...o });

/**
 * Ten rungs. The sizes and ages are product decisions: big enough to need looking ahead, small
 * enough that a cell stays wider than a fingertip on a 320-point phone (6 columns at most).
 */
export const LEVELS: Level[] = [
  L(1, 3, 3, 4, 'ant'),
  L(2, 4, 4, 5, 'hedgehog'),
  L(3, 4, 4, 6, 'fish'),
  L(4, 5, 5, 7, 'mouse'),
  L(5, 5, 4, 5, 'penguin', { candies: 3 }),
  L(6, 6, 5, 7, 'ant', { candies: 3 }),
  L(7, 6, 4, 6, 'hedgehog', { key: true }),
  L(8, 7, 5, 7, 'fish', { key: true, candies: 3 }),
  L(9, 7, 4, 6, 'mouse', { arrows: 3, braid: 0.6 }),
  L(10, 8, 6, 8, 'penguin', { arrows: 5, braid: 0.6 }),
];

/**
 * Stars count the steps beyond the shortest good walk, back-steps included. Two spare steps is
 * still a clean walk; up to as many again as the shortest is a fine one. Product decisions: a maze
 * is about looking before you go, and this is the one measure of that the screen has.
 */
export function starsFor(steps: number, best: number): number {
  const spare = steps - best;
  if (spare <= 2) return 3;
  if (spare <= Math.max(4, best)) return 2;
  return 1;
}

export function lockedLine(index: number, nl: boolean): string {
  return nl ? `Eerst niveau ${index} afmaken, dan gaat deze open.` : `Finish level ${index} first, then this one opens.`;
}
