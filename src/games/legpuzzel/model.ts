/**
 * Legpuzzel: the pure rules, with no canvas and no sound, so a test can cut a puzzle and lay it.
 *
 * A real jigsaw: a picture cut into pieces with knobs and holes, a board with the picture faintly
 * on it, and pieces lying round the board that are dragged to their place and click in when they
 * are near enough. It practises fitting a part into a whole by its shape and by what is on it, and
 * from the higher levels turning a piece in the mind before turning it with a tap. It makes no
 * claim beyond what happens on the screen (rule 3).
 *
 * Two shapes of the same game:
 *
 *  - the simplest, for two and three (`src/platform/who.ts`): two, three, then four big pieces, the
 *    outline of each one on the board, the picture clearly underneath, and a piece let go anywhere
 *    near the board glides to its own place. Nothing can go wrong and nothing is written down.
 *  - the ladder, from four to eight: eight puzzles from four pieces to thirty. Outlines go after the
 *    third, the picture underneath fades out, edge pieces carry a strip of frame (so starting with
 *    the edge is something a child finds rather than is told), and on the last two the pieces lie
 *    turned and a tap turns them a quarter.
 *
 * Every number below that is not geometry is a product decision; none of it is research. The
 * piece counts follow what toy shops sell by age (four to twelve big pieces for a three- or
 * four-year-old, twenty-four to forty-eight for six to eight), which is a convention, not a study.
 */

import { makeRng } from '../../util/rng';

// ---------------------------------------------------------------- pictures

export type SceneId = 'meadow' | 'farm' | 'sea' | 'city' | 'savanna' | 'winter' | 'dino' | 'space';

export interface SceneInfo { id: SceneId; name: string; nameNl: string }

export const SCENES: SceneInfo[] = [
  { id: 'meadow', name: 'The meadow', nameNl: 'De weide' },
  { id: 'farm', name: 'The farm', nameNl: 'De boerderij' },
  { id: 'sea', name: 'Under the sea', nameNl: 'Onder water' },
  { id: 'city', name: 'The little train', nameNl: 'Het treintje' },
  { id: 'savanna', name: 'The savanna', nameNl: 'De savanne' },
  { id: 'winter', name: 'Snow', nameNl: 'Sneeuw' },
  { id: 'dino', name: 'The volcano', nameNl: 'De vulkaan' },
  { id: 'space', name: 'To the moon', nameNl: 'Naar de maan' },
];

export const sceneInfo = (id: SceneId): SceneInfo => SCENES.find(s => s.id === id) ?? SCENES[0];

/** The board is always this shape, width over height; every picture is drawn for it. */
export const ASPECT = 4 / 3;

// ---------------------------------------------------------------- levels

export interface Level {
  /** 1-based on the cards; 0 is the simple shape */
  id: number;
  scene: SceneId;
  cols: number;
  rows: number;
  /** each piece's outline drawn on the empty board */
  outlines: boolean;
  /** how clearly the picture shows on the empty board, 0..1 */
  ghost: number;
  /** edge pieces carry a strip of frame along their straight sides */
  rim: boolean;
  /** pieces start turned, and a tap turns one a quarter */
  rotate: boolean;
  /** size of the knobs, 1 is an ordinary jigsaw */
  knob: number;
  /** how near a piece must be let go to click in, as a fraction of the smaller side of a cell */
  snap: number;
}

/**
 * The ladder. Product decisions, each of them: the counts rise by about half each step so no step
 * doubles the work; outlines go when there are twelve pieces, because by then a child is looking
 * at the picture rather than at the holes; the picture underneath goes at twenty-four, and the eye
 * button brings it back for a moment whenever it is wanted.
 */
export const LEVELS: Level[] = [
  { id: 1, scene: 'meadow', cols: 2, rows: 2, outlines: true, ghost: 0.5, rim: false, rotate: false, knob: 1.15, snap: 0.5 },
  { id: 2, scene: 'farm', cols: 3, rows: 2, outlines: true, ghost: 0.45, rim: false, rotate: false, knob: 1.1, snap: 0.45 },
  { id: 3, scene: 'sea', cols: 3, rows: 3, outlines: true, ghost: 0.38, rim: false, rotate: false, knob: 1.05, snap: 0.42 },
  { id: 4, scene: 'city', cols: 4, rows: 3, outlines: false, ghost: 0.32, rim: true, rotate: false, knob: 1, snap: 0.38 },
  { id: 5, scene: 'savanna', cols: 4, rows: 4, outlines: false, ghost: 0.22, rim: true, rotate: false, knob: 1, snap: 0.36 },
  { id: 6, scene: 'winter', cols: 5, rows: 4, outlines: false, ghost: 0.13, rim: true, rotate: false, knob: 1, snap: 0.34 },
  { id: 7, scene: 'dino', cols: 6, rows: 4, outlines: false, ghost: 0, rim: true, rotate: true, knob: 1, snap: 0.32 },
  { id: 8, scene: 'space', cols: 6, rows: 5, outlines: false, ghost: 0, rim: false, rotate: true, knob: 1, snap: 0.3 },
];

/** The simple shape's pictures, in the order they come; it goes round and round. */
export const SIMPLE_SCENES: SceneId[] = ['meadow', 'sea', 'farm', 'space', 'dino', 'city', 'savanna', 'winter'];

/**
 * The simple shape's n-th puzzle (from 0): two halves, then three strips, then four quarters, and
 * four from then on. Big knobs, because a toddler sees the knob before the picture.
 */
export function simpleLevel(k: number): Level {
  const cut = k <= 0 ? [2, 1] : k === 1 ? [3, 1] : [2, 2];
  return {
    id: 0, scene: SIMPLE_SCENES[((k % SIMPLE_SCENES.length) + SIMPLE_SCENES.length) % SIMPLE_SCENES.length],
    cols: cut[0], rows: cut[1], outlines: true, ghost: 0.6, rim: false, rotate: false, knob: 1.3, snap: 9,
  };
}

export const pieceCount = (l: Level): number => l.cols * l.rows;

export function lockedLine(index: number, nl: boolean): string {
  // levels are numbered from one on the cards, so "the one before" is the index itself
  return nl ? `Eerst puzzel ${index} afmaken, dan gaat deze open.` : `Finish puzzle ${index} first, then this one opens.`;
}

/**
 * Stars for a finished puzzle, from the pieces put down in a wrong place on the board. A piece let
 * go beside the board is not a mistake: that is sorting. A piece that is only turned wrong is not
 * one either; the hand shows how to turn it instead. Product decision.
 */
export function starsFor(wrongs: number, pieces: number): number {
  if (wrongs <= Math.ceil(pieces / 8)) return 3;
  if (wrongs <= Math.ceil(pieces / 3)) return 2;
  return 1;
}

// ---------------------------------------------------------------- the cut

/** -1 a hole, 0 straight (the edge of the picture), 1 a knob */
export type Side = -1 | 0 | 1;

export interface Edge { sign: Side; shift: number }

export interface Piece {
  i: number;
  col: number;
  row: number;
  /** outward: 1 knob, -1 hole, 0 straight */
  top: Side; right: Side; bottom: Side; left: Side;
  /** the knob's place along each side, as an offset from the middle in the side's own direction of travel */
  shiftTop: number; shiftRight: number; shiftBottom: number; shiftLeft: number;
  edge: boolean;
  corner: boolean;
}

/**
 * Cut a picture. Every inner edge gets a knob on one side and the matching hole on the other, at a
 * place a little off the middle so the pieces do not all look alike.
 *
 * Edges are stored in one direction (left to right, top to bottom) with the sign of their knob
 * toward the lower or the right piece; a piece walking round itself clockwise reads its bottom and
 * left side backwards, which flips the shift. That is what makes two neighbours fit exactly.
 */
export function cut(cols: number, rows: number, seed: number): Piece[] {
  const rng = makeRng(seed);
  const edge = (): Edge => ({ sign: rng() < 0.5 ? 1 : -1, shift: (rng() - 0.5) * 0.12 });
  // horizontal edges: h[r][c] lies above row r; vertical edges: v[r][c] lies left of column c
  const h: Edge[][] = [], v: Edge[][] = [];
  for (let r = 0; r <= rows; r++) h.push(Array.from({ length: cols }, () => (r === 0 || r === rows ? { sign: 0 as Side, shift: 0 } : edge())));
  for (let r = 0; r < rows; r++) v.push(Array.from({ length: cols + 1 }, (_, c) => (c === 0 || c === cols ? { sign: 0 as Side, shift: 0 } : edge())));
  const out: Piece[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = h[r][c], b = h[r + 1][c], l = v[r][c], rt = v[r][c + 1];
      const flats = (r === 0 ? 1 : 0) + (r === rows - 1 ? 1 : 0) + (c === 0 ? 1 : 0) + (c === cols - 1 ? 1 : 0);
      out.push({
        i: r * cols + c, col: c, row: r,
        top: (-t.sign) as Side, right: rt.sign, bottom: b.sign, left: (-l.sign) as Side,
        shiftTop: t.shift, shiftRight: rt.shift, shiftBottom: -b.shift, shiftLeft: -l.shift,
        edge: flats > 0, corner: flats >= 2,
      });
    }
  }
  return out;
}

/** One cubic piece of an outline: two control points and where it ends. */
export interface Seg { c1x: number; c1y: number; c2x: number; c2y: number; x: number; y: number }

/**
 * The classic knob, along a side of length 1 with the knob centred at 0.5, outward upward (y), at
 * the size of a side as long as the cell is short. Symmetric about its middle, so the same curve
 * read backwards is its own mirror: the neighbour's hole is this knob walked the other way.
 * Each point says whether it belongs to the knob (moves with it) or to the straight run beside it.
 */
const KNOB: Array<[number, number, boolean, number, number, boolean, number, number, boolean]> = [
  [0.30, 0.00, false, 0.45, -0.01, true, 0.44, 0.06, true],
  [0.43, 0.10, true, 0.36, 0.13, true, 0.38, 0.19, true],
  [0.40, 0.30, true, 0.60, 0.30, true, 0.62, 0.19, true],
  [0.64, 0.13, true, 0.57, 0.10, true, 0.56, 0.06, true],
  [0.55, -0.01, true, 0.70, 0.00, false, 1.00, 0.00, false],
];

/** How far a knob stands out, as a fraction of the cell's shorter side, at knob size 1. */
export const KNOB_OUT = 0.3;

/**
 * One side as cubic segments, in the side's own frame: `a` along it from 0 to `len`, `o` outward.
 * `m` is the cell's shorter side, which sets the knob's size whatever the side's length.
 */
export function sidePath(len: number, m: number, sign: Side, shift: number, knob: number): Array<[number, number, number, number, number, number]> {
  if (sign === 0) return [[len / 3, 0, (len * 2) / 3, 0, len, 0]];
  const centre = len * (0.5 + shift);
  const k = m * knob;
  const at = (x: number, inner: boolean): number => (inner ? centre + (x - 0.5) * k : x * len);
  return KNOB.map(([ax, ay, ai, bx, by, bi, cx, cy, ci]) => [at(ax, ai), ay * k * sign, at(bx, bi), by * k * sign, at(cx, ci), cy * k * sign]);
}

/**
 * The outline of one piece, clockwise from its top-left corner, in the piece's own frame: the cell
 * is (0,0)-(cw,ch) and knobs stand outside it.
 */
export function piecePath(p: Piece, cw: number, ch: number, knob: number): { x: number; y: number; segs: Seg[] } {
  const m = Math.min(cw, ch);
  const segs: Seg[] = [];
  const side = (len: number, sign: Side, shift: number, map: (a: number, o: number) => [number, number]): void => {
    for (const [a1, o1, a2, o2, a3, o3] of sidePath(len, m, sign, shift, knob)) {
      const [c1x, c1y] = map(a1, o1), [c2x, c2y] = map(a2, o2), [x, y] = map(a3, o3);
      segs.push({ c1x, c1y, c2x, c2y, x, y });
    }
  };
  side(cw, p.top, p.shiftTop, (a, o) => [a, -o]);
  side(ch, p.right, p.shiftRight, (a, o) => [cw + o, a]);
  side(cw, p.bottom, p.shiftBottom, (a, o) => [cw - a, ch + o]);
  side(ch, p.left, p.shiftLeft, (a, o) => [-o, ch - a]);
  return { x: 0, y: 0, segs };
}

// ---------------------------------------------------------------- the table

export interface Rect { x: number; y: number; w: number; h: number }

export const overlaps = (a: Rect, b: Rect, slack = 0): boolean =>
  a.x < b.x + b.w - slack && b.x < a.x + a.w - slack && a.y < b.y + b.h - slack && b.y < a.y + a.h - slack;

/**
 * The corners the rest of Suri owns, in the game's own coordinates (inside the safe area): the
 * way home and one step back at the top right, Suri at the bottom left (`GUIDE_KEEP` in
 * `src/util/ui.ts` is 62; this keeps a few more). The eye button, when there is one, is the
 * game's own, top left.
 */
export function keepOuts(w: number, h: number, eye: boolean): Rect[] {
  const out: Rect[] = [{ x: w - 126, y: 0, w: 126, h: 68 }, { x: 0, y: h - 68, w: 68, h: 68 }];
  if (eye) out.push({ x: 0, y: 0, w: 68, h: 68 });
  return out;
}

/** The eye button's own place. */
export const eyeRect = (): Rect => ({ x: 10, y: 10, w: 48, h: 48 });

export interface Layout {
  board: Rect;
  cw: number;
  ch: number;
  /** how far a knob stands out, in pixels */
  tab: number;
  /** where loose pieces lie, one per piece, none touching another, the board or a corner */
  slots: Rect[];
  /** loose pieces are drawn this much smaller until they are picked up */
  scale: number;
}

const PAD = 10;
const GAP = 10;
/** room for the board's wooden frame, which stands outside the picture */
const FRAME = 20;

/**
 * Squares of side `s` that fit in the free strips round the board, out of the way of every corner.
 * Each strip is filled from its board side outward, so loose pieces lie close to where they go.
 */
function freeCells(w: number, h: number, board: Rect, s: number, keep: Rect[], aspect = 1): Rect[] {
  const sw = s * aspect;
  const bx2 = board.x + board.w, by2 = board.y + board.h;
  const g = FRAME;
  const strips: Rect[] = [
    { x: PAD, y: by2 + g, w: w - PAD * 2, h: h - PAD - (by2 + g) },   // below
    { x: PAD, y: PAD, w: w - PAD * 2, h: board.y - g - PAD },          // above
    { x: PAD, y: board.y - g, w: board.x - g - PAD, h: board.h + g * 2 },   // left
    { x: bx2 + g, y: board.y - g, w: w - PAD - (bx2 + g), h: board.h + g * 2 },   // right
  ];
  const out: Rect[] = [];
  for (const st of strips) {
    const nx = Math.floor(st.w / sw), ny = Math.floor(st.h / s);
    if (nx < 1 || ny < 1) continue;
    const ox = st.x + (st.w - nx * sw) / 2, oy = st.y + (st.h - ny * s) / 2;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const r = { x: ox + i * sw, y: oy + j * s, w: sw, h: s };
        if (keep.some(k => overlaps(r, k, 1))) continue;
        out.push(r);
      }
    }
  }
  return out;
}

/**
 * Board and tray for a screen of w x h (the safe area) and a cut of cols x rows.
 *
 * On a tall screen the board sits across the top, under the corner buttons, and the pieces below;
 * on a wide one the board stands in the middle and the pieces either side. The board is made as
 * big as it can be while the loose pieces still lie at a size a child can see what is on them:
 * at least `minScale` of their size on the board. They grow to full size the moment they are
 * picked up.
 */
export function layoutFor(w: number, h: number, cols: number, rows: number, knob: number, eye: boolean, rotate = false): Layout {
  const n = cols * rows;
  const keep = keepOuts(w, h, eye);
  const tall = h >= w * 0.95;
  const minScale = n <= 4 ? 0.62 : n <= 9 ? 0.56 : n <= 16 ? 0.5 : 0.45;
  let best: Layout | null = null;
  for (let f = 1; f >= 0.42; f -= 0.03) {
    let board: Rect;
    if (tall) {
      const top = 74;
      const maxW = w - FRAME * 2, maxH = (h - top - PAD) * 0.62;
      const bw = Math.min(maxW, maxH * ASPECT) * f, bh = bw / ASPECT;
      board = { x: (w - bw) / 2, y: top, w: bw, h: bh };
    } else {
      const left = 70, right = w - 128;
      const maxW = right - left, maxH = h - FRAME * 2;
      const bw = Math.min(maxW, maxH * ASPECT) * f, bh = bw / ASPECT;
      board = { x: left + (maxW - bw) / 2, y: (h - bh) / 2, w: bw, h: bh };
    }
    const cw = board.w / cols, ch = board.h / rows;
    const tab = KNOB_OUT * knob * Math.min(cw, ch);
    // a loose piece that may lie turned needs a square with room for its longer side and both
    // knobs; one that cannot turn gets a place of its own shape, so a tall strip lies in a tall slot
    const pw = cw + tab * 2 + 6, ph = ch + tab * 2 + 6;
    const span = rotate ? Math.max(pw, ph) : ph;
    const aspect = rotate ? 1 : pw / ph;
    let lo = 16, hi = Math.max(w, h), slots: Rect[] = [];
    for (let k = 0; k < 18; k++) {
      const mid = (lo + hi) / 2;
      const cells = freeCells(w, h, board, mid, keep, aspect);
      if (cells.length >= n) { lo = mid; slots = cells; } else hi = mid;
    }
    if (slots.length < n) slots = freeCells(w, h, board, lo, keep, aspect);
    if (slots.length < n) continue;
    const scale = Math.min(1, (lo - 4) / span);
    const lay: Layout = { board, cw, ch, tab, slots: pickSlots(slots, board, n), scale };
    if (!best || lay.scale > best.scale) best = lay;
    if (scale >= minScale) return lay;
  }
  if (best) return best;
  // a screen too small for anything sensible still gets a board; the pieces then sit on it
  const bw = Math.min(w - PAD * 2, (h - PAD * 2) * ASPECT), bh = bw / ASPECT;
  const board = { x: (w - bw) / 2, y: (h - bh) / 2, w: bw, h: bh };
  const cw = bw / cols, ch = bh / rows;
  return { board, cw, ch, tab: KNOB_OUT * knob * Math.min(cw, ch), slots: Array.from({ length: n }, () => ({ ...board })), scale: 0.4 };
}

/** The n free cells nearest the board, in order of nearness, so the first ones are the handiest. */
function pickSlots(cells: Rect[], board: Rect, n: number): Rect[] {
  const cx = board.x + board.w / 2, cy = board.y + board.h / 2;
  const d = (r: Rect): number => {
    // distance to the board's edge, not its middle: a cell right under the board is nearest
    const px = r.x + r.w / 2, py = r.y + r.h / 2;
    const dx = Math.max(board.x - px, 0, px - (board.x + board.w));
    const dy = Math.max(board.y - py, 0, py - (board.y + board.h));
    return Math.hypot(dx, dy) * 1000 + Math.hypot(px - cx, py - cy) * 0.001;
  };
  return cells.map(r => ({ r, d: d(r) })).sort((a, b) => a.d - b.d).slice(0, n).map(o => o.r);
}

/**
 * Which piece lies in which slot. Shuffled; where the edge is the way in (`rim`), the edge pieces
 * get the slots nearest the board, so the natural first grab is a piece of the frame.
 */
export function deal(pieces: Piece[], rng: () => number, edgeFirst: boolean): number[] {
  const ids = pieces.map(p => p.i);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  if (edgeFirst) ids.sort((a, b) => Number(pieces[b].edge) - Number(pieces[a].edge));
  // slotOf[piece] = slot index
  const slotOf: number[] = new Array(pieces.length);
  ids.forEach((pid, s) => { slotOf[pid] = s; });
  return slotOf;
}

/**
 * How each piece starts out turned, in quarter turns. Only on levels that turn; most pieces are
 * turned and a few lie right, so the first tap is not always needed.
 */
export function turns(n: number, rng: () => number, rotate: boolean): number[] {
  return Array.from({ length: n }, () => (rotate ? (rng() < 0.2 ? 0 : 1 + Math.floor(rng() * 3)) : 0));
}

/** Where piece i's cell lies on the board. */
export function cellRect(L: Layout, p: Piece): Rect {
  return { x: L.board.x + p.col * L.cw, y: L.board.y + p.row * L.ch, w: L.cw, h: L.ch };
}

export type Drop = 'snap' | 'wrong' | 'turned' | 'back';

/**
 * What happens to a piece let go with its middle at (x, y), lying `rot` quarter turns out.
 *
 * Near its own place and the right way round: it clicks in. Near its own place but turned: it goes
 * back, and the hand shows how to turn it. Anywhere else on the board: it goes back, and that is a
 * mistake. Off the board: it goes back, and that is sorting. In the simple shape anything let go
 * over the board or near it glides to its place; there is no mistake to make.
 */
export function dropAt(L: Layout, p: Piece, x: number, y: number, rot: number, level: Level, simple: boolean): Drop {
  const c = cellRect(L, p);
  const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
  const d = Math.hypot(x - cx, y - cy);
  const b = L.board;
  if (simple) {
    const near = Math.max(L.cw, L.ch) * 1.1;
    const over = x >= b.x - L.cw * 0.4 && x <= b.x + b.w + L.cw * 0.4 && y >= b.y - L.ch * 0.4 && y <= b.y + b.h + L.ch * 0.4;
    return over || d < near ? 'snap' : 'back';
  }
  if (d <= level.snap * Math.min(L.cw, L.ch)) return ((rot % 4) + 4) % 4 === 0 ? 'snap' : 'turned';
  const onBoard = x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
  return onBoard ? 'wrong' : 'back';
}

/**
 * The piece the hand should show next: one that is not down yet, from the edge while the edge is
 * the way in, and next to one that is already down where there is such a piece, because that is
 * the piece a grown-up sitting beside the child would point at.
 */
export function hintPiece(pieces: Piece[], placed: boolean[], cols: number, edgeFirst: boolean): number {
  const open = pieces.filter(p => !placed[p.i]);
  if (!open.length) return -1;
  const edgeLeft = open.some(p => p.edge);
  const pool = edgeFirst && edgeLeft ? open.filter(p => p.edge) : open;
  const touching = (p: Piece): boolean => [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dc, dr]) => {
    const c = p.col + dc, r = p.row + dr;
    if (c < 0 || c >= cols || r < 0) return false;
    const j = r * cols + c;
    return j < placed.length && placed[j];
  });
  const next = pool.find(touching);
  if (next) return next.i;
  const corner = pool.find(p => p.corner);
  return (corner ?? pool[0]).i;
}

/**
 * The card at the end, and where the board goes while the picture comes to life: the board stays
 * as big as it can be, and the card takes the room beside it (on a wide screen) or under it.
 */
export function showcase(w: number, h: number): { board: Rect; card: Rect } {
  const tall = h >= w * 0.95;
  if (tall) {
    const cardH = 196;
    const top = 74;
    const room = h - top - GAP - cardH - 70;
    const bw = Math.min(w - FRAME * 2, Math.max(120, room) * ASPECT), bh = bw / ASPECT;
    const board = { x: (w - bw) / 2, y: top, w: bw, h: bh };
    const cy = board.y + bh + FRAME;
    const cw = Math.min(w - PAD * 2 - 8, 360);
    const ch = Math.min(cardH, h - 70 - cy);
    return { board, card: { x: (w - cw) / 2, y: cy + Math.max(0, (h - 70 - cy - ch) * 0.3), w: cw, h: ch } };
  }
  const cardW = Math.min(300, Math.max(240, w * 0.3));
  const left = 70;
  const room = w - left - FRAME - cardW - PAD;
  const bh = Math.min(h - FRAME * 2, room / ASPECT), bw = bh * ASPECT;
  const board = { x: left, y: (h - bh) / 2, w: bw, h: bh };
  const cx = board.x + bw + FRAME + Math.max(0, (w - PAD - (board.x + bw + FRAME) - cardW) / 2);
  const ch = Math.min(232, h - 68 - PAD);
  return { board, card: { x: cx, y: 68 + Math.max(0, (h - 68 - PAD - ch) / 2), w: cardW, h: ch } };
}

/** How long the picture plays before the card comes up, in seconds. Product decision. */
export const ALIVE_BEFORE_CARD = 3.4;
