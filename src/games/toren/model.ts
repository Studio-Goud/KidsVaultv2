/**
 * Torenbouwer: the rules, with nothing of the screen in them, so a test can build every level.
 *
 * Wooden blocks seen from the side, stacked on the ground, on pillars or on a table. A block falls
 * straight down from where it is let go and lands on whatever is highest under it. Then the stack
 * is weighed, from the top down: every block carries its own weight plus what rests on it, and if
 * the middle of all that (the centre of mass) lies outside the part of the block below that holds
 * it up, it tips over that edge. That is the whole physics, and it is honest: it is the rule the
 * classic stack of blocks over a table edge (the harmonic overhang) is built on.
 *
 * Decisions this file embodies:
 *  - Not a physics engine. Blocks only ever rest flat or tip as a group; nothing slides, bounces
 *    off another block or comes to rest crooked. A child sees "it stands" or "it falls, there",
 *    which is the thing this game practises; a full engine would add jitter and nothing to see.
 *  - The edge counts as holding (`EDGE`): a block whose centre is exactly over the edge stands.
 *    Physically that is a knife edge; for a child who lined it up on purpose it is kinder, and the
 *    overhang level's planned solution uses it.
 *  - A block that rests on two others passes its weight to them by the lever rule, at the edges
 *    nearest its centre (`analyse`). That is one fair choice among many for a statically
 *    indeterminate case; it makes a gate's two columns each carry half the lintel, as one expects.
 *  - Nothing can rest on a triangle: it is the roof, and what lands on it tips off.
 *  - Where a block is let go is rounded to a quarter of a cube (`SNAP`), so a finger's wobble does
 *    not decide between standing and falling, and the levels can be checked by a test.
 *  - Weight is the drawn area: a cube is 1, a triangle half its box. A toy world, not real wood.
 *  - Every level comes with one written-down solution (`solution`), and the tests build it with
 *    the same `drop` the game uses: every level can be done with the blocks it gives.
 *  - Stars count blocks that fell: none is three, one or two is two, more is one. A product
 *    decision, the same shape as the other games, not research. A fall is never a loss: the block
 *    comes back to the tray.
 */

// ---------------------------------------------------------------- blocks

export type Kind = 'cube' | 'beam' | 'plank' | 'long' | 'cyl' | 'tri' | 'big';

/** Width and height in cubes. A look, chosen so the levels' sums come out (see each level). */
export const SHAPES: Record<Kind, { w: number; h: number }> = {
  cube: { w: 1, h: 1 },
  beam: { w: 3, h: 0.8 },
  plank: { w: 2, h: 0.5 },
  long: { w: 5, h: 0.5 },
  cyl: { w: 1, h: 1.6 },
  tri: { w: 1.4, h: 1 },
  big: { w: 2, h: 1.2 },
};

export const massOf = (k: Kind): number => SHAPES[k].w * SHAPES[k].h * (k === 'tri' ? 0.5 : 1);

/** A block in the world: `x` is its middle, `y` its underside. Fixed ones (ground, pillars, the table) never tip. */
export interface Body {
  id: number;
  kind: Kind | 'ground';
  x: number;
  y: number;
  w: number;
  h: number;
  fixed: boolean;
}

/** Where a let-go block is rounded to, in cubes. */
export const SNAP = 0.25;
/** How close two heights or edges must be to count as touching. */
export const EPS = 1e-6;
/** The edge holds (see the opening comment). */
export const EDGE = 1e-6;

export const snapX = (x: number): number => Math.round(x / SNAP) * SNAP;

export function fixedBody(id: number, x0: number, x1: number, y0: number, y1: number): Body {
  return { id, kind: 'ground', x: (x0 + x1) / 2, y: y0, w: x1 - x0, h: y1 - y0, fixed: true };
}

const top = (b: Body): number => b.y + b.h;
const overlap = (a0: number, a1: number, b0: number, b1: number): [number, number] | null => {
  const lo = Math.max(a0, b0), hi = Math.min(a1, b1);
  return hi - lo > EPS ? [lo, hi] : null;
};

/** The height a block of `kind` let go at `x` comes to rest on, or null when nothing is under it (water, the void). */
export function landY(bodies: readonly Body[], kind: Kind, x: number): number | null {
  const { w } = SHAPES[kind];
  let best: number | null = null;
  for (const b of bodies) {
    if (!overlap(x - w / 2, x + w / 2, b.x - b.w / 2, b.x + b.w / 2)) continue;
    if (best === null || top(b) > best) best = top(b);
  }
  return best;
}

let nextId = 1000;
/** The block as it lands, not yet added; null when it falls past everything. */
export function drop(bodies: readonly Body[], kind: Kind, x: number): Body | null {
  const y = landY(bodies, kind, x);
  if (y === null) return null;
  const { w, h } = SHAPES[kind];
  return { id: nextId++, kind, x, y, w, h, fixed: false };
}

export interface Support { id: number; lo: number; hi: number; tri: boolean }

/** What a body rests on: every body whose top is at its underside and that it overlaps, and where. */
export function supportsOf(bodies: readonly Body[], b: Body): Support[] {
  const out: Support[] = [];
  for (const o of bodies) {
    if (o === b || Math.abs(top(o) - b.y) > 1e-4) continue;
    const ov = overlap(b.x - b.w / 2, b.x + b.w / 2, o.x - o.w / 2, o.x + o.w / 2);
    if (ov) out.push({ id: o.id, lo: ov[0], hi: ov[1], tri: o.kind === 'tri' });
  }
  return out;
}

export interface Fall {
  /** the lowest block that tips; everything resting on it goes with it */
  id: number;
  /** the middle of all it carries, the dot that is shown */
  com: number;
  /** the edge it tips over, and which way (1 right, -1 left); for nothing underneath, `drop` is true */
  pivot: number;
  dir: 1 | -1;
  /** the height of that edge */
  py: number;
  /** what held it up: the stretch the dot fell outside of */
  lo: number;
  hi: number;
}

export interface Analysis {
  ok: boolean;
  fall: Fall | null;
  /** for every movable block, the centre of mass of what it carries (itself included) */
  com: Record<number, number>;
}

/**
 * Weigh the stack, top down. Each block's load is its own weight at its middle plus the forces of
 * what rests on it. If the middle of that load is outside the stretch it is held on, it tips; if
 * not, its load goes down to what holds it (lever rule between the two nearest supports).
 */
export function analyse(bodies: readonly Body[]): Analysis {
  const loads = new Map<number, Array<[number, number]>>();
  for (const b of bodies) loads.set(b.id, b.fixed ? [] : [[b.x, massOf(b.kind as Kind)]]);
  const order = bodies.filter(b => !b.fixed).sort((a, b) => b.y - a.y);
  const com: Record<number, number> = {};
  const falls: Fall[] = [];
  for (const b of order) {
    const f = loads.get(b.id)!;
    const W = f.reduce((s, [, m]) => s + m, 0);
    const X = f.reduce((s, [x, m]) => s + x * m, 0) / W;
    com[b.id] = X;
    const sup = supportsOf(bodies, b);
    if (!sup.length) { falls.push({ id: b.id, com: X, pivot: X, dir: 1, py: b.y, lo: X, hi: X }); continue; }
    const lo = Math.min(...sup.map(s => s.lo)), hi = Math.max(...sup.map(s => s.hi));
    const tri = sup.find(s => s.tri);
    if (tri) {
      const apex = (tri.lo + tri.hi) / 2;
      falls.push({ id: b.id, com: X, pivot: apex, dir: X < apex ? -1 : 1, py: b.y, lo: apex, hi: apex });
      continue;
    }
    if (X < lo - EDGE || X > hi + EDGE) {
      const right = X > hi;
      falls.push({ id: b.id, com: X, pivot: right ? hi : lo, dir: right ? 1 : -1, py: b.y, lo, hi });
      continue;
    }
    // it stands: pass the load down
    const inside = sup.find(s => X >= s.lo - EDGE && X <= s.hi + EDGE);
    if (inside) { loads.get(inside.id)!.push([clampTo(X, inside.lo, inside.hi), W]); continue; }
    const left = sup.filter(s => s.hi < X).sort((a, c) => c.hi - a.hi)[0];
    const rightS = sup.filter(s => s.lo > X).sort((a, c) => a.lo - c.lo)[0];
    const pl = left.hi, pr = rightS.lo;
    const fr = W * (X - pl) / (pr - pl);
    loads.get(left.id)!.push([pl, W - fr]);
    loads.get(rightS.id)!.push([pr, fr]);
  }
  falls.sort((a, c) => bodies.find(b => b.id === a.id)!.y - bodies.find(b => b.id === c.id)!.y);
  return { ok: falls.length === 0, fall: falls[0] ?? null, com };
}

const clampTo = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** A block and everything that rests on it, all the way up: what goes when it tips. */
export function groupAbove(bodies: readonly Body[], id: number): number[] {
  const out = new Set<number>([id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const b of bodies) {
      if (b.fixed || out.has(b.id)) continue;
      if (supportsOf(bodies, b).some(s => out.has(s.id))) { out.add(b.id); grew = true; }
    }
  }
  return [...out];
}

/** Can this block be picked up again? Only when nothing rests on it. */
export function isFree(bodies: readonly Body[], b: Body): boolean {
  return !b.fixed && !bodies.some(o => o !== b && !o.fixed && supportsOf(bodies, o).some(s => s.id === b.id));
}

// ---------------------------------------------------------------- levels

export type Goal =
  | { k: 'free' }
  | { k: 'flag'; height: number }
  | { k: 'bridge'; pillars: [number, number] }
  | { k: 'reach'; x: number }
  | { k: 'gate'; path: [number, number]; under: number };

export type Scene = 'meadow' | 'river' | 'table';

export interface Level {
  id: number;
  name: string;
  nameNl: string;
  scene: Scene;
  /** the blocks in the tray at the start; a fallen one comes back */
  tray: Kind[];
  /** ground, pillars, the table: [x0, x1, y0, y1] */
  fixed: Array<[number, number, number, number]>;
  goal: Goal;
  /** what is shown: x from, x to, y from, y to, in cubes */
  view: [number, number, number, number];
  /** one way to do it, block by block: the kind and where to let it go */
  solution: Array<[Kind, number]>;
}

/** The simple form: big blocks, they always land in the middle of the stack, five and you may push it over. */
export const SIMPLE_LEVEL: Level = {
  id: 0, name: 'Build and push', nameNl: 'Bouwen en omduwen', scene: 'meadow', tray: ['big'],
  fixed: [[-6, 6, -1, 0]], goal: { k: 'free' }, view: [-3.2, 3.2, -0.7, 7.4],
  solution: [['big', 0], ['big', 0], ['big', 0], ['big', 0], ['big', 0]],
};
/** Blocks in the simple form before Suri claps and the tower may go over. A product decision. */
export const SIMPLE_BLOCKS = 5;

/** The bridge's pillars are the third and fourth fixed bodies of its scene. */
export const PILLARS: [number, number] = [2, 3];

export const LEVELS: Level[] = [
  {
    // three cubes make three: the flag
    id: 1, name: 'Up to the flag', nameNl: 'Tot de vlag', scene: 'meadow', tray: ['cube', 'cube', 'cube', 'beam'],
    fixed: [[-6, 6, -1, 0]], goal: { k: 'flag', height: 3 }, view: [-3, 3, -0.7, 4.4],
    solution: [['cube', 0], ['cube', 0], ['cube', 0]],
  },
  {
    // 0.8 + 1 + 1 + 1.6 + 1 = 5.4; without the triangle 4.4, under the flag at 4.8: the roof goes on last
    id: 2, name: 'All the shapes', nameNl: 'Alle vormen', scene: 'meadow', tray: ['beam', 'cube', 'cube', 'cyl', 'tri'],
    fixed: [[-6, 6, -1, 0]], goal: { k: 'flag', height: 4.8 }, view: [-3, 3, -0.7, 6.3],
    solution: [['beam', 0], ['cube', 0], ['cube', 0], ['cyl', 0], ['tri', 0]],
  },
  {
    // the pillars' inner edges are 3 apart: the beam of 3 just fails to reach, the long one of 5 rests on both
    id: 3, name: 'A bridge', nameNl: 'Een brug', scene: 'river', tray: ['beam', 'long', 'cube'],
    fixed: [[-6, -1.5, -1, 0], [1.5, 6, -1, 0], [-2.5, -1.5, 0, 2], [1.5, 2.5, 0, 2]],
    goal: { k: 'bridge', pillars: PILLARS }, view: [-4.5, 4.5, -1.3, 4.6],
    solution: [['long', 0]],
  },
  {
    // the table's edge is at 0; the flag hangs at 1.5. Four planks of 2, each set out as far as the
    // ones above allow (1, 1/2, 1/4, 1/4 rounded to the snap): the top one's end reaches 2.
    id: 4, name: 'Over the edge', nameNl: 'Over de rand', scene: 'table', tray: ['plank', 'plank', 'plank', 'plank'],
    fixed: [[-7, 0, 0, 2]], goal: { k: 'reach', x: 1.5 }, view: [-3.6, 3.4, -1.0, 5.2],
    solution: [['plank', -0.75], ['plank', -0.5], ['plank', 0], ['plank', 1]],
  },
  {
    // the duck is 1.4 high and the path 2 wide: two columns of 1.6 beside it and the long beam on top
    id: 5, name: 'A gate for the duck', nameNl: 'Een poort voor de eend', scene: 'meadow',
    tray: ['cyl', 'cyl', 'cube', 'cube', 'long', 'tri'],
    fixed: [[-6, 6, -1, 0]], goal: { k: 'gate', path: [-1, 1], under: 1.4 }, view: [-4.5, 4.5, -0.7, 4.6],
    solution: [['cyl', -1.5], ['cyl', 1.5], ['long', 0]],
  },
];

/** The fixed bodies a level starts with. Ids are their place in `fixed`, so the bridge's pillars are 2 and 3. */
export function sceneBodies(level: Level): Body[] {
  return level.fixed.map(([x0, x1, y0, y1], i) => fixedBody(i, x0, x1, y0, y1));
}

/** Is the level's goal met by these blocks? Only a stack that stands counts. */
export function goalMet(level: Level, bodies: readonly Body[]): boolean {
  if (!analyse(bodies).ok) return false;
  const moving = bodies.filter(b => !b.fixed);
  const g = level.goal;
  switch (g.k) {
    case 'free': return moving.length >= SIMPLE_BLOCKS;
    case 'flag': return moving.some(b => top(b) >= g.height - EPS);
    case 'bridge': {
      const [a, c] = g.pillars;
      return moving.some(b => { const s = supportsOf(bodies, b).map(x => x.id); return s.includes(a) && s.includes(c); });
    }
    case 'reach': return moving.some(b => b.x + b.w / 2 >= g.x - EPS);
    case 'gate': {
      const [p0, p1] = g.path;
      const blocked = moving.some(b => b.y < g.under - EPS && overlap(p0, p1, b.x - b.w / 2, b.x + b.w / 2));
      const roof = moving.some(b => b.y >= g.under - EPS && b.x - b.w / 2 <= p0 + EPS && b.x + b.w / 2 >= p1 - EPS);
      return !blocked && roof;
    }
  }
}

/** Build a list of drops one after the other, as the game does. Null if a block found nothing to land on. */
export function build(level: Level, steps: ReadonlyArray<[Kind, number]>): Body[] | null {
  const bodies = sceneBodies(level);
  for (const [k, x] of steps) {
    const b = drop(bodies, k, level.goal.k === 'free' ? magnetX(bodies) : snapX(x));
    if (!b) return null;
    bodies.push(b);
  }
  return bodies;
}

/** The simple form's gentle magnet: a block always lands in the middle of the one below. */
export function magnetX(bodies: readonly Body[]): number {
  const moving = bodies.filter(b => !b.fixed);
  if (!moving.length) return 0;
  return moving.reduce((a, b) => (top(b) > top(a) ? b : a)).x;
}

/** Can a tray of `tray` pay for these steps? */
export function trayCovers(tray: readonly Kind[], steps: ReadonlyArray<[Kind, number]>): boolean {
  const left = [...tray];
  for (const [k] of steps) { const i = left.indexOf(k); if (i < 0) return false; left.splice(i, 1); }
  return true;
}

export function starsFor(falls: number): number {
  if (falls === 0) return 3;
  if (falls <= 2) return 2;
  return 1;
}

// ---------------------------------------------------------------- layout

export interface Box { x: number; y: number; w: number; h: number }

/** Suri's corner, bottom left, and the strip at the top where the way home and back are (CSS px). */
export const GUIDE_CORNER = 62;
export const TOP_KEEP = 64;
export const TOP_RIGHT_KEEP = 124;

export interface Layout { tall: boolean; scene: Box; tray: Box }

export function layout(w: number, h: number, u: number): Layout {
  const tall = h >= w * 1.05;
  if (tall) {
    const trayH = Math.min(h * 0.2, 130 * u);
    const tray = { x: 12 * u, y: h - GUIDE_CORNER - 8 - trayH, w: w - 24 * u, h: trayH };
    const sy = TOP_KEEP + 4 * u;
    return { tall, scene: { x: 0, y: sy, w, h: tray.y - 8 * u - sy }, tray };
  }
  const trayW = Math.min(w * 0.26, 230 * u);
  const ty = TOP_RIGHT_KEEP * 0.5 + 30 * u;
  const tray = { x: w - trayW - 10 * u, y: ty, w: trayW, h: h - ty - 10 * u };
  const left = GUIDE_CORNER + 6;
  return { tall, scene: { x: left, y: 30 * u, w: tray.x - left - 10 * u, h: h - 30 * u - 4 * u }, tray };
}

/** World (cubes, y up) to screen (CSS px, y down) for a level's view fitted in `box`, standing on its bottom. */
export interface View { s: number; ox: number; oy: number }
export function viewFor(level: Level, box: Box): View {
  const [x0, x1, y0, y1] = level.view;
  const s = Math.min(box.w / (x1 - x0), box.h / (y1 - y0));
  const ox = box.x + box.w / 2 - ((x0 + x1) / 2) * s;
  const oy = box.y + box.h + y0 * s;
  return { s, ox, oy };
}

/** The cells of the tray, one per block, laid out to fit. */
export function trayCells(tray: Box, n: number, tall: boolean, gap: number): Box[] {
  if (n <= 0) return [];
  const out: Box[] = [];
  if (tall) {
    // more than four in a row gets too narrow for a long beam to read: two rows then
    const rows = n > 4 ? 2 : 1, cols = Math.ceil(n / rows);
    const ch = (tray.h - gap * (rows - 1)) / rows;
    const cw = Math.min(ch * (rows > 1 ? 2.2 : 1.25), (tray.w - gap * (cols - 1)) / cols);
    const x0 = tray.x + (tray.w - (cw * cols + gap * (cols - 1))) / 2;
    for (let i = 0; i < n; i++) out.push({ x: x0 + (i % cols) * (cw + gap), y: tray.y + Math.floor(i / cols) * (ch + gap), w: cw, h: ch });
    return out;
  }
  const cols = n > 3 ? 2 : 1;
  const rows = Math.ceil(n / cols);
  const ch = Math.min(tray.w * 0.6 / cols * 1.2, (tray.h - gap * (rows - 1)) / rows);
  const cw = (tray.w - gap * (cols - 1)) / cols;
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    out.push({ x: tray.x + c * (cw + gap), y: tray.y + r * (ch + gap), w: cw, h: ch });
  }
  return out;
}

// ---------------------------------------------------------------- the lines (shown in Suri's bubble)

export const LINES = {
  levels: { en: 'Pick a game. The blocks are ready.', nl: 'Kies een spel. De blokken liggen klaar.' },
  free: { en: 'Put a block on the tower.', nl: 'Zet een blok op de toren.' },
  push: { en: 'What a tower. Give it a push.', nl: 'Wat een toren. Geef hem een duwtje.' },
  flag: { en: 'Build up to the flag.', nl: 'Bouw tot aan de vlag.' },
  bridge: { en: 'Make a bridge for the duck.', nl: 'Maak een brug voor de eend.' },
  reach: { en: 'Build out over the edge, to the flag.', nl: 'Bouw over de rand, tot aan de vlag.' },
  gate: { en: 'Build a gate the duck can walk through.', nl: 'Bouw een poort waar de eend door kan.' },
  fell: { en: 'It fell. See the dot? It was past the edge.', nl: 'Hij viel. Zie je de stip? Die was over de rand.' },
  roof: { en: 'Nothing stays on a roof.', nl: 'Op een dak blijft niets liggen.' },
  splash: { en: 'Splash. It did not reach.', nl: 'Plons. Hij kwam er niet bij.' },
  done: { en: 'It stands.', nl: 'Hij staat.' },
  all: { en: 'Built.', nl: 'Gebouwd.' },
};
