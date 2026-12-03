/**
 * Schuifpuzzel: the pure rules, with no canvas and no sound, so a test can shuffle a board and
 * solve it again.
 *
 * A picture cut into a grid with one square left empty. A tile next to the empty square slides
 * into it when tapped or pushed; the picture is whole when every tile is back where it belongs.
 * It practises looking ahead (which tile has to move first so another can get through) and seeing
 * a part of a picture as belonging to one place in it. It makes no claim beyond what happens on
 * the screen (rule 3).
 *
 * The board is kept as `tiles[pos] = tile`, read left to right and top to bottom. Tile `k`
 * belongs at position `k`; the empty square is the last tile, `n - 1`, and belongs bottom right,
 * as in every wooden fifteen puzzle. So a board is solved exactly when `tiles[k] === k` for all k.
 *
 * Every shuffle starts from the solved board and makes real moves, so whatever it ends on can be
 * slid back; `solvable` checks that with the parity rule anyway, and the tests check both.
 */

import { makeRng } from '../../util/rng';
import type { SceneId } from '../legpuzzel/model';

// ---------------------------------------------------------------- levels

export interface Level {
  /** 1-based on the cards; 0 is the simple shape */
  id: number;
  scene: SceneId;
  cols: number;
  rows: number;
  /** how many moves the shuffle makes away from the solved picture */
  shuffle: number;
  /** the empty square glows and the tiles that can move wiggle at the start, and after a miss */
  showMovable: boolean;
}

/**
 * The ladder. Product decisions, each of them, not research: the grid grows from three tiles to
 * fifteen in the steps the brief names (2x2, 2x3, 3x3, 3x4, 4x4; written here as columns by rows
 * so every board keeps the pictures' 4:3 shape), and the shuffle grows faster than the grid, so a
 * level is first a bigger board pushed only a little out of place and then the same board pushed
 * far. Two or three moves on the first level is what a four-year-old can see through; seventy on
 * the last is a real fifteen puzzle for an eight-year-old.
 */
export const LEVELS: Level[] = [
  { id: 1, scene: 'meadow', cols: 2, rows: 2, shuffle: 3, showMovable: true },
  { id: 2, scene: 'farm', cols: 3, rows: 2, shuffle: 6, showMovable: true },
  { id: 3, scene: 'sea', cols: 3, rows: 3, shuffle: 10, showMovable: false },
  { id: 4, scene: 'city', cols: 3, rows: 3, shuffle: 22, showMovable: false },
  { id: 5, scene: 'savanna', cols: 4, rows: 3, shuffle: 30, showMovable: false },
  { id: 6, scene: 'winter', cols: 4, rows: 4, shuffle: 40, showMovable: false },
  { id: 7, scene: 'space', cols: 4, rows: 4, shuffle: 70, showMovable: false },
];

/** The simple shape's pictures, in turn; it goes round and round. */
export const SIMPLE_SCENES: SceneId[] = ['meadow', 'sea', 'farm', 'space', 'dino', 'city', 'savanna', 'winter'];

/**
 * The simple shape's k-th board (from 0), for a child of two or three who has found the game:
 * always four squares, pushed two moves out of place, and the empty square and the tiles that can
 * move always showing. Product decision.
 */
export function simpleLevel(k: number): Level {
  const n = SIMPLE_SCENES.length;
  return { id: 0, scene: SIMPLE_SCENES[((k % n) + n) % n], cols: 2, rows: 2, shuffle: 2, showMovable: true };
}

export const tileCount = (l: Level): number => l.cols * l.rows;

export function lockedLine(index: number, nl: boolean): string {
  return nl ? `Eerst puzzel ${index} afmaken, dan gaat deze open.` : `Finish puzzle ${index} first, then this one opens.`;
}

/**
 * Stars for a finished board, from how many slides it took against how many the shuffle made. A
 * slide is never a mistake (going round is how a sliding puzzle is solved), so the margin is wide:
 * three stars up to twice the shuffle and a few more, two up to four times, one for any finish.
 * Product decision.
 */
export function starsFor(moves: number, shuffle: number): number {
  if (moves <= shuffle * 2 + 4) return 3;
  if (moves <= shuffle * 4 + 8) return 2;
  return 1;
}

// ---------------------------------------------------------------- the board

export type Board = number[];

export const solvedBoard = (cols: number, rows: number): Board => Array.from({ length: cols * rows }, (_, k) => k);

export const blankOf = (b: Board): number => b.indexOf(b.length - 1);

export const isSolved = (b: Board): boolean => b.every((t, k) => t === k);

/** The positions next to `pos` (up, down, left, right), never across an edge. */
export function neighbours(cols: number, rows: number, pos: number): number[] {
  const c = pos % cols, r = Math.floor(pos / cols);
  const out: number[] = [];
  if (r > 0) out.push(pos - cols);
  if (r < rows - 1) out.push(pos + cols);
  if (c > 0) out.push(pos - 1);
  if (c < cols - 1) out.push(pos + 1);
  return out;
}

/** May the tile at `pos` slide? Only when it lies right beside the empty square. */
export function canMove(b: Board, cols: number, rows: number, pos: number): boolean {
  if (pos < 0 || pos >= b.length) return false;
  return neighbours(cols, rows, blankOf(b)).includes(pos);
}

/** The tiles that can slide now. */
export const movable = (b: Board, cols: number, rows: number): number[] => neighbours(cols, rows, blankOf(b));

/**
 * Slide the tile at `pos` into the empty square. Returns a new board, or null when that tile is
 * not beside the empty square: the board never changes from a move that is not allowed.
 */
export function slide(b: Board, cols: number, rows: number, pos: number): Board | null {
  if (!canMove(b, cols, rows, pos)) return null;
  const e = blankOf(b);
  const out = b.slice();
  out[e] = b[pos]; out[pos] = b[e];
  return out;
}

/**
 * Which way the tile at `pos` goes when it slides: the step from it to the empty square, as
 * (dc, dr). Zero when it cannot slide.
 */
export function slideDir(b: Board, cols: number, rows: number, pos: number): { dc: number; dr: number } {
  if (!canMove(b, cols, rows, pos)) return { dc: 0, dr: 0 };
  const e = blankOf(b);
  return { dc: (e % cols) - (pos % cols), dr: Math.floor(e / cols) - Math.floor(pos / cols) };
}

/**
 * The parity rule. A slide swaps the empty square with a neighbour: one transposition of the
 * whole arrangement, and one step of the empty square. So the arrangement's parity always equals
 * the parity of how far the empty square is (in steps) from its own corner. A board that breaks
 * that cannot be slid back, whatever its shape; one that keeps it always can (Johnson and Story,
 * 1879, for the fifteen puzzle; Wilson, 1974, for every rectangle of at least two by two).
 */
export function solvable(b: Board, cols: number, rows: number): boolean {
  const n = b.length;
  if (n !== cols * rows) return false;
  const seen = new Array<boolean>(n).fill(false);
  let swaps = 0;
  for (let i = 0; i < n; i++) {
    if (seen[i]) continue;
    let len = 0;
    for (let j = i; !seen[j]; j = b[j]) { seen[j] = true; len++; }
    swaps += len - 1;
  }
  const e = blankOf(b);
  const dist = Math.abs((e % cols) - (cols - 1)) + Math.abs(Math.floor(e / cols) - (rows - 1));
  return swaps % 2 === dist % 2;
}

export interface Shuffled {
  board: Board;
  /** positions to tap, in order, that bring it back: the shuffle undone */
  path: number[];
}

/**
 * Shuffle by sliding: from the solved board, `moves` real slides, never straight back to where the
 * empty square just was, so no move is wasted undoing the one before. The way back is kept, so
 * the hand can always show a move that leads home. If the walk happens to end on the solved
 * picture (it cannot within eleven moves on a two by two, but a long walk could), it takes one
 * step more.
 */
export function shuffle(cols: number, rows: number, moves: number, seed: number): Shuffled {
  const rng = makeRng(seed);
  let b = solvedBoard(cols, rows);
  const path: number[] = [];
  let prev = -1;
  let made = 0;
  while (made < moves || isSolved(b)) {
    const e = blankOf(b);
    const opts = neighbours(cols, rows, e).filter(p => p !== prev);
    const pos = opts[Math.floor(rng() * opts.length)];
    b = slide(b, cols, rows, pos)!;
    // to undo this slide, tap where the empty square was: the tile now sits there
    path.push(e);
    prev = e;
    made++;
  }
  path.reverse();
  return { board: b, path };
}

/**
 * Keep the way home up to date after the child slides the tile at `pos` (the empty square was at
 * `emptyWas`). The child's slide matches the next step: that step is done. Otherwise the way home
 * now starts by undoing the child's slide. So the path is always a real way back, and the hand
 * points at its first step.
 */
export function followPath(path: number[], pos: number, emptyWas: number): number[] {
  if (path.length && path[0] === pos) return path.slice(1);
  return [emptyWas, ...path];
}

/** How far the board is from done, counting the tiles out of place (not the empty square). */
export const misplaced = (b: Board): number => b.filter((t, k) => t !== k && t !== b.length - 1).length;

// ---------------------------------------------------------------- the table

export interface Rect { x: number; y: number; w: number; h: number }

/** The board is always this shape, width over height, as are the Legpuzzel's pictures. */
export const ASPECT = 4 / 3;
/** room for the board's wooden frame */
export const FRAME = 18;
const BTN = 56;
const GAP = 14;

export interface Layout {
  board: Rect;
  cw: number;
  ch: number;
  /** the three round buttons: show the picture, the little marks, shuffle again */
  eye: Rect;
  marks: Rect;
  again: Rect;
}

/**
 * Board and buttons for a screen of w x h (inside the safe area). The corners belong to the rest
 * of Suri: home and back at the top right (126 x 68), Suri at the bottom left (68 x 68).
 *
 * Tall: the board across the top under the corner buttons, the three buttons in a row under it,
 * centred, which keeps them clear of Suri's corner. Wide: the board in the middle, clear of Suri's
 * strip on the left, and the buttons in a column on the right under the way home.
 */
export function layoutFor(w: number, h: number, cols: number, rows: number): Layout {
  const tall = h >= w * 0.95;
  let board: Rect;
  let eye: Rect, marks: Rect, again: Rect;
  if (tall) {
    const top = 74;
    const maxW = w - FRAME * 2 - 8;
    const maxH = Math.max(80, h - top - FRAME * 2 - BTN - 68 - GAP);
    const bw = Math.min(maxW, maxH * ASPECT, 720), bh = bw / ASPECT;
    // board and buttons as one group, a little above the middle of the room left between the
    // corner buttons and Suri, so a tall phone is not all board at the top and table below
    const group = FRAME * 2 + bh + GAP + 4 + BTN;
    const room = h - 68 - top;
    const y0 = top + Math.max(0, (room - group) * 0.4);
    board = { x: (w - bw) / 2, y: y0 + FRAME, w: bw, h: bh };
    const rowW = BTN * 3 + GAP * 2;
    const by = Math.min(board.y + bh + FRAME + GAP + 4, h - 68 - BTN - 6);
    const bx = (w - rowW) / 2;
    eye = { x: bx, y: by, w: BTN, h: BTN };
    marks = { x: bx + BTN + GAP, y: by, w: BTN, h: BTN };
    again = { x: bx + (BTN + GAP) * 2, y: by, w: BTN, h: BTN };
  } else {
    // the board stays left of the way home, whose corner reaches 126 in from the right
    const colX = w - BTN - 12;
    const left = 70 + FRAME, right = w - 126 - FRAME - 4;
    const maxW = right - left, maxH = h - FRAME * 2 - 8;
    const bw = Math.min(maxW, maxH * ASPECT), bh = bw / ASPECT;
    board = { x: left + (maxW - bw) / 2, y: (h - bh) / 2, w: bw, h: bh };
    const top = 80;
    const span = Math.max(BTN * 3 + GAP * 2, 0);
    const y0 = Math.max(top, Math.min((h - span) / 2, h - span - 10));
    eye = { x: colX, y: y0, w: BTN, h: BTN };
    marks = { x: colX, y: y0 + BTN + GAP, w: BTN, h: BTN };
    again = { x: colX, y: y0 + (BTN + GAP) * 2, w: BTN, h: BTN };
  }
  return { board, cw: board.w / cols, ch: board.h / rows, eye, marks, again };
}

/** Where position `pos` lies on the board. */
export function cellRect(L: Layout, cols: number, pos: number): Rect {
  const c = pos % cols, r = Math.floor(pos / cols);
  return { x: L.board.x + c * L.cw, y: L.board.y + r * L.ch, w: L.cw, h: L.ch };
}

/** The position under (x, y), or -1 off the board. */
export function posAt(L: Layout, cols: number, rows: number, x: number, y: number): number {
  const b = L.board;
  if (x < b.x || y < b.y || x >= b.x + b.w || y >= b.y + b.h) return -1;
  const c = Math.min(cols - 1, Math.floor((x - b.x) / L.cw)), r = Math.min(rows - 1, Math.floor((y - b.y) / L.ch));
  return r * cols + c;
}

/**
 * The little mark in a tile's corner, when the marks are on: dots for the small boards (a
 * four-year-old counts three dots before reading a 3), the number from 1 above that.
 */
export function markFor(tile: number, n: number): { dots: number } | { text: string } {
  return n <= 6 ? { dots: tile + 1 } : { text: String(tile + 1) };
}
