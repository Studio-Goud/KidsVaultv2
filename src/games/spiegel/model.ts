/**
 * The rules of Spiegelvlinder, without a browser: mirroring a grid over a line, telling whether a
 * figure is the same on both sides, and making the puzzles for each level so that every one has
 * exactly one answer.
 *
 * A figure is a grid of cells. A vertical line (`'v'`) mirrors left onto right; a horizontal one
 * (`'h'`) mirrors top onto bottom, like a castle in a lake. The child's job is always the same: make
 * every cell the same colour as the cell across the line. A cell the child may change is never
 * across from another such cell, which is what makes the answer unique (`hasOneAnswer`): if both
 * cells of a pair were open, any colour would do for the pair.
 *
 * The ladder (eight levels, three figures each) is a product decision, not research: two columns a
 * side first, then wider, then the other line, then gaps on both sides, then find the one cell that
 * is wrong, then all of it at once on the widest figure. Three and under get free painting with a
 * mirror instead (`mirrorPoint`), where nothing can be wrong.
 */

export type Axis = 'v' | 'h';
/** `half`: one side is given, the other is empty. `both`: gaps on both sides. `fix`: one cell is wrong. */
export type Kind = 'half' | 'both' | 'fix';
export type ShapeId = 'butterfly' | 'beetle' | 'mask' | 'cat' | 'flower' | 'castle' | 'tree';

export interface Level {
  id: number;
  name: string;
  nameNl: string;
  axis: Axis;
  kind: Kind;
  /** cells from the line to the edge, on one side */
  half: number;
  /** cells along the line */
  along: number;
  /** how many of the pots the figure uses */
  colours: number;
  shapes: ShapeId[];
  /** figures in one go */
  rounds: number;
}

export const LEVELS: Level[] = [
  { id: 1, name: 'Small wings', nameNl: 'Kleine vleugels', axis: 'v', kind: 'half', half: 2, along: 3, colours: 2, shapes: ['butterfly'], rounds: 3 },
  { id: 2, name: 'Bigger wings', nameNl: 'Grotere vleugels', axis: 'v', kind: 'half', half: 3, along: 4, colours: 3, shapes: ['butterfly', 'beetle'], rounds: 3 },
  { id: 3, name: 'Masks and beetles', nameNl: 'Maskers en kevers', axis: 'v', kind: 'half', half: 4, along: 5, colours: 3, shapes: ['mask', 'beetle', 'cat'], rounds: 3 },
  { id: 4, name: 'In the lake', nameNl: 'In het meer', axis: 'h', kind: 'half', half: 2, along: 5, colours: 3, shapes: ['castle', 'tree'], rounds: 3 },
  { id: 5, name: 'Deep lake', nameNl: 'Diep meer', axis: 'h', kind: 'half', half: 3, along: 6, colours: 4, shapes: ['castle', 'tree'], rounds: 3 },
  { id: 6, name: 'Gaps on both sides', nameNl: 'Gaten aan twee kanten', axis: 'v', kind: 'both', half: 4, along: 5, colours: 3, shapes: ['butterfly', 'flower', 'mask'], rounds: 3 },
  { id: 7, name: 'Find the odd one', nameNl: 'Zoek de fout', axis: 'v', kind: 'fix', half: 4, along: 6, colours: 4, shapes: ['butterfly', 'beetle', 'cat', 'flower'], rounds: 3 },
  { id: 8, name: 'Everything at once', nameNl: 'Alles tegelijk', axis: 'v', kind: 'both', half: 5, along: 6, colours: 5, shapes: ['butterfly', 'cat', 'mask', 'flower'], rounds: 3 },
];

/** The pots. Each has its own pattern as well as its own colour, so a child who sees red and green alike can still match them. */
export type Pattern = 'dots' | 'stripes' | 'zigzag' | 'checks' | 'rings';
export interface Pot { id: number; colour: string; dark: string; pattern: Pattern; name: string; nameNl: string }
export const POTS: Pot[] = [
  { id: 1, colour: '#e4524b', dark: '#a8302b', pattern: 'dots', name: 'red', nameNl: 'rood' },
  { id: 2, colour: '#3b78d8', dark: '#1f4d96', pattern: 'stripes', name: 'blue', nameNl: 'blauw' },
  { id: 3, colour: '#f6c42c', dark: '#b88a0c', pattern: 'zigzag', name: 'yellow', nameNl: 'geel' },
  { id: 4, colour: '#3fa95a', dark: '#24743a', pattern: 'checks', name: 'green', nameNl: 'groen' },
  { id: 5, colour: '#9b5fc8', dark: '#663b8c', pattern: 'rings', name: 'purple', nameNl: 'paars' },
];

export const LINES = {
  levels: { en: 'Pick a figure. One with a lock opens after the one before it.', nl: 'Kies een figuur. Een met een slotje gaat open na die ervoor.' },
  half: { en: 'Make the other side the same.', nl: 'Maak de andere kant hetzelfde.' },
  lake: { en: 'Paint the reflection in the water.', nl: 'Schilder de spiegeling in het water.' },
  both: { en: 'Fill the gaps on both sides.', nl: 'Vul de gaten aan twee kanten.' },
  fix: { en: 'One square is wrong. Paint it right.', nl: 'Eén vakje klopt niet. Schilder het goed.' },
  wrong: { en: 'The glowing squares are not the same yet.', nl: 'De vakjes die gloeien zijn nog niet hetzelfde.' },
  right: { en: 'Both sides are the same. Off it flies.', nl: 'Beide kanten zijn hetzelfde. Daar vliegt hij.' },
  all: { en: 'All the figures are done.', nl: 'Alle figuren zijn af.' },
  free: { en: 'Paint on one wing. The other wing copies you.', nl: 'Schilder op één vleugel. De andere vleugel doet je na.' },
};

// ---------------------------------------------------------------- mirroring

export interface Grid { cols: number; rows: number; axis: Axis }

export const gridOf = (L: Pick<Level, 'axis' | 'half' | 'along'>): Grid =>
  L.axis === 'v' ? { cols: L.half * 2, rows: L.along, axis: 'v' } : { cols: L.along, rows: L.half * 2, axis: 'h' };

/** The cell across the line from cell `i`. */
export function mirrorCell(i: number, g: Grid): number {
  const r = Math.floor(i / g.cols), c = i % g.cols;
  return g.axis === 'v' ? r * g.cols + (g.cols - 1 - c) : (g.rows - 1 - r) * g.cols + c;
}

/** Is cell `i` on the side that is given in the simplest levels (left, or top)? */
export function onSourceSide(i: number, g: Grid): boolean {
  const r = Math.floor(i / g.cols), c = i % g.cols;
  return g.axis === 'v' ? c < g.cols / 2 : r < g.rows / 2;
}

/** A point in a box of 0..1 by 0..1, mirrored over the middle line of that box. */
export function mirrorPoint(p: { x: number; y: number }, axis: Axis): { x: number; y: number } {
  return axis === 'v' ? { x: 1 - p.x, y: p.y } : { x: p.x, y: 1 - p.y };
}

/** Every cell the same as the cell across the line. Empty counts as a colour (0). */
export function isSymmetric(cells: number[], g: Grid): boolean {
  return cells.every((v, i) => v === cells[mirrorCell(i, g)]);
}

// ---------------------------------------------------------------- shapes

/**
 * Is a point inside the shape? `a` is the distance from the line, 0 on it and 1 at the edge; `b`
 * runs along the line, 0 at the top (or the left, for a figure in the lake) to 1.
 */
function inShape(s: ShapeId, a: number, b: number): boolean {
  const ell = (ca: number, cb: number, ra: number, rb: number): boolean => ((a - ca) / ra) ** 2 + ((b - cb) / rb) ** 2 <= 1;
  switch (s) {
    case 'butterfly': return ell(0.55, 0.3, 0.55, 0.34) || ell(0.45, 0.76, 0.45, 0.28) || a < 0.2;
    case 'beetle': return ell(0, 0.58, 1.02, 0.46) || ell(0, 0.12, 0.5, 0.2);
    case 'mask': return ell(0, 0.5, 1.05, 0.56) && !ell(0.48, 0.42, 0.2, 0.13);
    case 'cat': return ell(0, 0.58, 1.0, 0.45) || (b < 0.35 && a > 0.45 && a < 0.95 && b > 0.05 + (Math.abs(a - 0.7) * 1.1));
    case 'flower': return ell(0, 0.34, 0.95, 0.36) || (a < 0.22 && b > 0.5);
    // in the lake: `a` is the height above the water, `b` runs from left to right
    case 'castle': return (b > 0.12 && b < 0.88 && a < 0.62) || ((b < 0.32 || b > 0.68) && b > 0.04 && b < 0.96 && a < 0.92);
    case 'tree': return ell(0.68, 0.5, 0.34, 0.42) || (a < 0.42 && Math.abs(b - 0.5) < 0.13);
  }
}

/** Which cells of the grid belong to the figure. Small grids are the whole rectangle. */
export function maskFor(s: ShapeId, g: Grid): boolean[] {
  const out: boolean[] = [];
  for (let r = 0; r < g.rows; r++) {
    for (let c = 0; c < g.cols; c++) {
      let a: number, b: number;
      if (g.axis === 'v') { a = Math.abs((c + 0.5) / g.cols - 0.5) * 2; b = (r + 0.5) / g.rows; }
      else { a = Math.abs((r + 0.5) / g.rows - 0.5) * 2; b = (c + 0.5) / g.cols; }
      out.push(inShape(s, a, b));
    }
  }
  // a shape too thin for its grid falls back to the whole grid, so no figure is a handful of cells
  const n = out.filter(Boolean).length;
  if (n < g.cols * g.rows * 0.5) return out.map(() => true);
  return out;
}

// ---------------------------------------------------------------- puzzles

export interface Puzzle {
  level: number;
  kind: Kind;
  shape: ShapeId;
  grid: Grid;
  mask: boolean[];
  /** the finished figure, symmetric; 0 outside the mask */
  target: number[];
  /** the cells the child may paint */
  open: boolean[];
  /** what is on the screen at the start */
  start: number[];
  /** on `fix`: the one wrong cell */
  wrongAt: number;
}

export function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const rngFor = (level: Level, attempt: number, round: number): (() => number) =>
  makeRng(level.id * 7919 + attempt * 104729 + round * 1299709 + 31);

const pick = <T>(rng: () => number, a: T[]): T => a[Math.floor(rng() * a.length)];

/** Colour the source side in patches (a cell often takes its neighbour's colour), then mirror it. */
function colourFigure(g: Grid, mask: boolean[], colours: number[], rng: () => number): number[] {
  const t = mask.map(() => 0);
  for (let i = 0; i < t.length; i++) {
    if (!mask[i] || !onSourceSide(i, g)) continue;
    const r = Math.floor(i / g.cols), c = i % g.cols;
    const near = [r > 0 ? t[i - g.cols] : 0, c > 0 ? t[i - 1] : 0].filter(v => v > 0);
    t[i] = near.length && rng() < 0.45 ? pick(rng, near) : pick(rng, colours);
  }
  // every colour of the level is in it at least once, as long as there are cells enough
  const src = t.map((v, i) => (v > 0 ? i : -1)).filter(i => i >= 0);
  colours.forEach((col, k) => {
    if (t.some(v => v === col) || k >= src.length) return;
    // replace a cell of the most used colour
    const counts = new Map<number, number>();
    for (const i of src) counts.set(t[i], (counts.get(t[i]) ?? 0) + 1);
    const most = [...counts.entries()].sort((x, y) => y[1] - x[1])[0][0];
    const cands = src.filter(i => t[i] === most);
    t[pick(rng, cands)] = col;
  });
  for (let i = 0; i < t.length; i++) if (mask[i] && !onSourceSide(i, g)) t[i] = t[mirrorCell(i, g)];
  return t;
}

export function makePuzzle(L: Level, rng: () => number): Puzzle {
  const g = gridOf(L);
  const shape = pick(rng, L.shapes);
  const mask = maskFor(shape, g);
  const colours = POTS.slice(0, L.colours).map(p => p.id);
  const target = colourFigure(g, mask, colours, rng);
  const open = mask.map(() => false);
  const start = target.slice();
  let wrongAt = -1;
  const pairs = mask.map((m, i) => (m && onSourceSide(i, g) ? i : -1)).filter(i => i >= 0);
  if (L.kind === 'half' || L.kind === 'fix') {
    for (let i = 0; i < mask.length; i++) if (mask[i] && !onSourceSide(i, g)) open[i] = true;
  } else {
    // gaps on both sides, never both cells of one pair: about a third of the gaps on the source side
    let tries = 0;
    do {
      open.fill(false);
      for (const i of pairs) {
        const j = mirrorCell(i, g);
        if (rng() < 0.62) open[rng() < 0.36 ? i : j] = true;
      }
      tries++;
    } while (tries < 50 && !(countOpen(open, g, true) >= 2 && countOpen(open, g, false) >= 2));
  }
  if (L.kind === 'fix') {
    const side = open.map((o, i) => (o ? i : -1)).filter(i => i >= 0);
    wrongAt = pick(rng, side);
    const others = POTS.slice(0, L.colours).map(p => p.id).filter(c => c !== target[wrongAt]);
    start[wrongAt] = pick(rng, others);
  } else {
    for (let i = 0; i < start.length; i++) if (open[i]) start[i] = 0;
  }
  return { level: L.id, kind: L.kind, shape, grid: g, mask, target, open, start, wrongAt };
}

function countOpen(open: boolean[], g: Grid, source: boolean): number {
  return open.filter((o, i) => o && onSourceSide(i, g) === source).length;
}

/**
 * Does the puzzle have exactly one answer? It does when the finished figure is symmetric and
 * every cell the child may paint sits across from a cell that is given: the given cell says what
 * the open one must be, and nothing else could.
 */
export function hasOneAnswer(pz: Puzzle): boolean {
  if (!isSymmetric(pz.target, pz.grid)) return false;
  return pz.open.every((o, i) => {
    if (!o) return true;
    const j = mirrorCell(i, pz.grid);
    return j !== i && pz.mask[j] && !pz.open[j] && pz.start[j] === pz.target[j] && pz.target[i] > 0;
  });
}

/** The open cells that are not right yet: empty, or another colour than the cell across the line. */
export function wrongCells(pz: Puzzle, cells: number[]): number[] {
  const out: number[] = [];
  pz.open.forEach((o, i) => { if (o && cells[i] !== pz.target[i]) out.push(i); });
  return out;
}

/** Is the figure finished? Every cell of it painted, and the same on both sides. */
export function isFinished(pz: Puzzle, cells: number[]): boolean {
  return pz.mask.every((m, i) => !m || cells[i] > 0) && isSymmetric(cells, pz.grid);
}

/** May the child say "done" yet? Once every open cell has a colour. */
export function allPainted(pz: Puzzle, cells: number[]): boolean {
  return pz.open.every((o, i) => !o || cells[i] > 0);
}

/** A tap on a cell with a pot: the colour goes on, and the same colour again takes it off. */
export function paint(pz: Puzzle, cells: number[], i: number, pot: number): boolean {
  if (!pz.open[i]) return false;
  cells[i] = cells[i] === pot && pz.kind !== 'fix' ? 0 : pot;
  return true;
}

/** Stars: figures right at the first "done", out of the figures in a go. */
export function starsFor(clean: number, rounds: number): number {
  if (clean >= rounds) return 3;
  if (clean * 2 >= rounds) return 2;
  return 1;
}

/** The open cell the hand shows first: the one nearest the line, at the top. */
export function firstShown(pz: Puzzle): number {
  let best = -1, bd = Infinity;
  pz.open.forEach((o, i) => {
    if (!o) return;
    const r = Math.floor(i / pz.grid.cols), c = i % pz.grid.cols;
    const d = pz.grid.axis === 'v' ? Math.abs(c + 0.5 - pz.grid.cols / 2) * 10 + r : Math.abs(r + 0.5 - pz.grid.rows / 2) * 10 + c;
    if (d < bd) { bd = d; best = i; }
  });
  return best;
}

// ---------------------------------------------------------------- layout

export interface Pt { x: number; y: number }
export interface Box { x: number; y: number; w: number; h: number }
export interface Layout {
  /** the grid (or, painting freely, the butterfly) */
  area: Box;
  cell: number;
  pots: Pt[];
  potR: number;
  /** the "done" button, or the butterfly that flies away */
  done: Pt;
  doneR: number;
  /** where the row of figures made so far starts */
  dots: Pt;
}

/** Suri's corner, bottom left, and the home and back buttons, top right (CSS px). */
export const GUIDE_CORNER = 62;
export const TOP_KEEP = 66;
export const TOP_RIGHT_KEEP = 122;

/**
 * Where everything goes on a screen `w` by `h` (already inside the safe area). Standing, the pots
 * are a row at the foot, right of Suri, with the done button above them; on its side the pots are a
 * column on the left above Suri and the done button sits on the right under the home button.
 */
export function layout(w: number, h: number, u: number, cols: number, rows: number, n = POTS.length): Layout {
  const tall = h >= w;
  if (tall) {
    const left = GUIDE_CORNER + 6, right = w - 10;
    const potR = Math.max(16, Math.min(27 * u, ((right - left) / n) * 0.42));
    const potY = h - 12 * u - potR;
    const pots = Array.from({ length: n }, (_, i) => ({ x: left + (right - left) * ((i + 0.5) / n), y: potY }));
    const doneR = Math.max(24, 30 * u);
    const done = { x: w / 2, y: potY - potR - 14 * u - doneR };
    const top = TOP_KEEP + 8, bottom = done.y - doneR - 14 * u;
    const cell = Math.max(10, Math.min((w - 20) / cols, (bottom - top) / rows, 70 * u));
    const gw = cell * cols, gh = cell * rows;
    const area = { x: (w - gw) / 2, y: top + (bottom - top - gh) / 2, w: gw, h: gh };
    return { area, cell, pots, potR, done, doneR, dots: { x: 24 * u, y: 30 * u } };
  }
  const top = 52 * u, bottom = h - GUIDE_CORNER - 8;
  const potR = Math.max(16, Math.min(25 * u, ((bottom - top) / n) * 0.42));
  const potX = 14 * u + potR;
  const pots = Array.from({ length: n }, (_, i) => ({ x: potX, y: top + (bottom - top) * ((i + 0.5) / n) }));
  const doneR = Math.max(24, 30 * u);
  const done = { x: w - 18 * u - doneR, y: Math.max(TOP_KEEP + doneR + 10, h / 2 + 10 * u) };
  // the grid's top rows reach up beside the home button, so it keeps out of that corner
  const left = potX + potR + 16 * u, right = Math.min(done.x - doneR - 16 * u, w - TOP_RIGHT_KEEP);
  const gTop = 44 * u, gBottom = h - 10 * u;
  const cell = Math.max(10, Math.min((right - left) / cols, (gBottom - gTop) / rows, 70 * u));
  const gw = cell * cols, gh = cell * rows;
  const area = { x: left + (right - left - gw) / 2, y: gTop + (gBottom - gTop - gh) / 2, w: gw, h: gh };
  return { area, cell, pots, potR, done, doneR, dots: { x: w / 2 - 40 * u, y: 22 * u } };
}
