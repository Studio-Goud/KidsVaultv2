/**
 * The drawing of Stippen verbinden: a calm paper-and-sky backdrop, the numbered dots (with pips
 * beside the numeral on the first level), the line that follows the child, and the finished
 * picture: filled with colour from the middle outward, then moving (a fish swims, a rocket flies,
 * a cat waves its tail, a sun turns).
 *
 * Everything is a point list from `./model.ts` drawn with plain paths, as everywhere here. The
 * dots are the only thing that has to be big enough for a finger; the line and the picture are
 * drawn behind them so they never get in the way of a tap.
 */

import { TAU } from '../../util/math';
import { hexA, roundRectPath, shade, type Ctx } from '../../render/look';
import { centroid, wagged, type Alive, type Detail, type Picture, type Placed, type Pt } from './model';

/** The board's square on the screen: top-left corner and side. */
export interface Board { bx: number; by: number; S: number }

export const INK = '#2a3a5c';
export const LINE = '#ff8a3d';

export function paintBackdrop(ctx: Ctx, w: number, h: number, t: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#bfe6fb'); g.addColorStop(0.6, '#f4f6e6'); g.addColorStop(1, '#fdf1d3');
  ctx.fillStyle = g; ctx.fillRect(-200, -200, w + 400, h + 400);
  // a few slow, pale dots drifting up: the same idea as the game, and nothing a child must watch
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 12; i++) {
    const x = ((i * 79) % 100) / 100 * w + Math.sin(t * 0.3 + i) * 8;
    const y = h - ((t * 8 + i * 113) % (h + 30));
    ctx.beginPath(); ctx.arc(x, y, 2 + (i % 3), 0, TAU); ctx.fill();
  }
}

/** The paper the dots lie on. */
export function paintPaper(ctx: Ctx, b: Board, pad: number): void {
  ctx.save();
  ctx.shadowColor = 'rgba(30, 60, 90, 0.22)'; ctx.shadowBlur = pad * 0.9; ctx.shadowOffsetY = pad * 0.25;
  ctx.fillStyle = 'rgba(255, 253, 246, 0.9)';
  roundRectPath(ctx, b.bx - pad, b.by - pad, b.S + pad * 2, b.S + pad * 2, pad * 0.9); ctx.fill();
  ctx.restore();
}

export const screenPts = (pts: readonly Pt[], b: Board): Array<[number, number]> =>
  pts.map(([x, y]) => [b.bx + x * b.S, b.by + y * b.S] as [number, number]);

/** The line from dot 1 to the dot last joined, and on round to dot 1 as `close` goes from 0 to 1. */
export function paintLine(ctx: Ctx, pts: Array<[number, number]>, joined: number, close: number, width: number, colour = LINE): void {
  if (joined < 2) return;
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = pts.slice(0, joined);
  if (close > 0) {
    const a = pts[joined - 1], z = pts[0];
    path.push([a[0] + (z[0] - a[0]) * close, a[1] + (z[1] - a[1]) * close]);
  }
  for (const [wd, col] of [[1.9, hexA(colour, 0.28)], [1, colour]] as Array<[number, string]>) {
    ctx.strokeStyle = col; ctx.lineWidth = width * wd;
    ctx.beginPath(); path.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
  }
  ctx.restore();
}

export interface DotLook {
  n: number;
  /** `wait` not yet, `next` the one to tap, `joined` done */
  state: 'wait' | 'next' | 'joined';
  pips: boolean;
  colour: string;
  /** 1 just after a wrong tap, falling to 0 */
  wobble: number;
  /** the gentle pulse of the hint, 0..1, or 0 when there is none */
  hint: number;
  t: number;
}

export function paintDot(ctx: Ctx, x: number, y: number, r: number, d: DotLook): void {
  ctx.save();
  ctx.translate(x, y);
  if (d.wobble > 0) { ctx.rotate(Math.sin(d.wobble * 26) * 0.32 * d.wobble); const k = 1 + 0.12 * d.wobble; ctx.scale(k, k); }
  if (d.hint > 0) {
    const k = 1 + 0.16 * d.hint;
    ctx.fillStyle = hexA('#ffd23f', 0.35 + 0.35 * d.hint);
    ctx.beginPath(); ctx.arc(0, 0, r * (1.35 + 0.25 * d.hint), 0, TAU); ctx.fill();
    ctx.scale(k, k);
  } else if (d.state === 'next') {
    // the next dot is always a little warmer than the rest, so there is one place to look
    ctx.fillStyle = hexA('#ffd23f', 0.4);
    ctx.beginPath(); ctx.arc(0, 0, r * 1.3, 0, TAU); ctx.fill();
  }
  const joined = d.state === 'joined';
  ctx.shadowColor = 'rgba(20, 40, 70, 0.25)'; ctx.shadowBlur = r * 0.3; ctx.shadowOffsetY = r * 0.1;
  ctx.fillStyle = joined ? d.colour : '#ffffff';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = Math.max(2, r * 0.12);
  ctx.strokeStyle = joined ? shade(d.colour, -0.3) : INK;
  ctx.stroke();
  // the numeral, and under it one pip for each, so the dot can be counted
  const ink = joined ? '#ffffff' : INK;
  const two = d.n >= 10;
  const size = r * (d.pips ? 0.95 : two ? 0.9 : 1.15);
  ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(size)}px Nunito, system-ui, sans-serif`;
  ctx.fillText(String(d.n), 0, d.pips ? -r * 0.22 : r * 0.04);
  if (d.pips) {
    const gap = r * 0.27;
    for (let i = 0; i < d.n; i++) {
      ctx.beginPath(); ctx.arc((i - (d.n - 1) / 2) * gap, r * 0.52, r * 0.09, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the finished picture

function outline(ctx: Ctx, pts: Array<[number, number]>): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function paintDetail(ctx: Ctx, d: Detail, flip: boolean, b: Board, colour: string): void {
  const x = b.bx + (flip ? 1 - d.x : d.x) * b.S, y = b.by + d.y * b.S, r = d.r * b.S;
  ctx.save();
  ctx.lineCap = 'round';
  switch (d.k) {
    case 'eye':
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, r * 1.5, 0, TAU); ctx.fill();
      ctx.fillStyle = '#23304a'; ctx.beginPath(); ctx.arc(x + r * 0.2, y + r * 0.1, r * 0.85, 0, TAU); ctx.fill();
      break;
    case 'window':
      ctx.fillStyle = '#e9f7ff'; ctx.strokeStyle = shade(colour, -0.35); ctx.lineWidth = r * 0.3;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
      break;
    case 'door':
      ctx.fillStyle = shade(colour, -0.35); roundRectPath(ctx, x - r * 0.7, y - r, r * 1.4, r * 2, r * 0.3); ctx.fill();
      break;
    case 'smile':
      ctx.strokeStyle = '#23304a'; ctx.lineWidth = Math.max(2, r * 0.3);
      ctx.beginPath(); ctx.arc(x, y - r * 0.4, r, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();
      break;
    case 'beak':
      ctx.fillStyle = '#ff8a3d';
      ctx.beginPath(); ctx.moveTo(x - r, y - r * 0.5); ctx.lineTo(x + r, y - r * 0.5); ctx.lineTo(x, y + r); ctx.closePath(); ctx.fill();
      break;
    case 'leaf':
      ctx.fillStyle = '#4fae6e'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.5, -0.6, 0, TAU); ctx.fill();
      break;
    case 'spot':
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      break;
  }
  ctx.restore();
}

/** How a finished picture moves, `a` seconds after it came alive. Offsets are in units of the board's side. */
export function aliveMove(kind: Alive, a: number): { dx: number; dy: number; rot: number; sx: number; sy: number } {
  const m = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 };
  switch (kind) {
    case 'swim': m.dx = Math.sin(a * 1.2) * 0.2; m.dy = Math.sin(a * 2.4) * 0.025; m.rot = Math.cos(a * 1.2) * 0.05; break;
    case 'fly': { const k = Math.max(0, a - 0.6); m.dy = -0.5 * k * k * 0.5 + Math.sin(a * 40) * 0.004; m.rot = Math.sin(a * 30) * 0.01; break; }
    case 'wave': m.rot = Math.sin(a * 2) * 0.02; break;
    case 'hop': { const s = Math.abs(Math.sin(a * 3.2)); m.dy = -s * 0.1; m.sy = 1 - (1 - s) * 0.06; m.sx = 1 + (1 - s) * 0.04; break; }
    case 'spin': m.rot = a * 0.9; m.sx = m.sy = 1 + Math.sin(a * 2.4) * 0.04; break;
    case 'sway': m.rot = Math.sin(a * 2) * 0.07; break;
  }
  return m;
}

/**
 * The picture, filled and (once `alive >= 0`) moving. `fill` runs 0..1 and spreads the colour
 * from the middle outward. Returns where its middle is on the screen, for particles to come from.
 */
export function paintPicture(ctx: Ctx, pl: Placed, b: Board, o: { fill: number; alive: number; t: number }): { x: number; y: number } {
  const pic: Picture = pl.pic;
  const a = Math.max(0, o.alive);
  const pts = o.alive >= 0 && pic.wag ? wagged(pic, a * 7, 0.14) : pl.pts;
  const s = screenPts(pts, b);
  const c = centroid(pts);
  const cx = b.bx + c[0] * b.S, cy = b.by + c[1] * b.S;
  const mv = o.alive >= 0 ? aliveMove(pic.alive, a) : { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 };
  ctx.save();
  ctx.translate(cx + mv.dx * b.S, cy + mv.dy * b.S); ctx.rotate(mv.rot); ctx.scale(mv.sx, mv.sy); ctx.translate(-cx, -cy);
  // the paper takes the colour from the middle outward
  ctx.save();
  outline(ctx, s); ctx.clip();
  ctx.fillStyle = hexA(pic.colour, 0.22 + 0.2 * o.fill);
  ctx.fillRect(b.bx - b.S, b.by - b.S, b.S * 3, b.S * 3);
  ctx.fillStyle = pic.colour;
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(0.01, o.fill) * b.S * 0.95, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.strokeStyle = pic.edge; ctx.lineWidth = Math.max(3, b.S * 0.016);
  outline(ctx, s); ctx.stroke();
  if (o.fill > 0.7) {
    ctx.globalAlpha = Math.min(1, (o.fill - 0.7) / 0.3);
    for (const d of pic.details) paintDetail(ctx, d, pl.flip, b, pic.colour);
  }
  ctx.restore();
  return { x: cx + mv.dx * b.S, y: cy + mv.dy * b.S };
}

/** A whole picture, small: for the set's row on the finish card and the level cards. */
export function paintMini(ctx: Ctx, pl: Placed, x: number, y: number, size: number, filled: boolean, dots: boolean): void {
  const b: Board = { bx: x, by: y, S: size };
  const s = screenPts(pl.pts, b);
  if (filled) { paintPicture(ctx, pl, b, { fill: 1, alive: -1, t: 0 }); return; }
  ctx.save();
  ctx.strokeStyle = hexA(INK, 0.22); ctx.lineWidth = Math.max(1, size * 0.012); ctx.lineJoin = 'round';
  outline(ctx, s); ctx.stroke();
  if (dots) {
    ctx.fillStyle = INK;
    for (const [px, py] of s) { ctx.beginPath(); ctx.arc(px, py, Math.max(1.6, size * 0.028), 0, TAU); ctx.fill(); }
  }
  ctx.restore();
}
