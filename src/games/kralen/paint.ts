/**
 * Kralenketting: everything that is drawn, in code, no picture files.
 *
 * A bead is a shape (round, cube, star, heart, triangle), a colour, and the colour's own mark,
 * which is the part that lets a child who does not see red and green apart still read the
 * pattern (`COLOURS` in `./model.ts`). The table is warm felt, so the beads are the brightest
 * thing on the screen.
 */

import { TAU } from '../../util/math';
import { roundRectPath, shade, type Ctx } from '../../render/look';
import { colourInfo, type Bead, type Mark, type Pt } from './model';

/** The felt the necklace is made on: warm, quiet, a little texture so it is a table and not a void. */
export function paintTable(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f6e7cf');
  g.addColorStop(1, '#ecd3b0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // a soft weave, too faint to compete with a bead
  ctx.save();
  ctx.globalAlpha = 0.07;
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 1;
  for (let y = 8; y < h; y += 14) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y + 6); ctx.stroke(); }
  ctx.restore();
}

/** The string between two pins, and the needle on its loose end. */
export function paintString(ctx: Ctx, path: Pt[], r: number, until = 1): void {
  const n = Math.max(2, Math.round(path.length * until));
  ctx.save();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(80,45,20,0.25)'; ctx.lineWidth = Math.max(3, r * 0.16);
  ctx.beginPath(); path.slice(0, n).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y + 2) : ctx.moveTo(p.x, p.y + 2))); ctx.stroke();
  ctx.strokeStyle = '#c0392b'; ctx.lineWidth = Math.max(2, r * 0.11);
  ctx.beginPath(); path.slice(0, n).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
  ctx.restore();
}

/** A pin in the felt that one end of the string is tied to. */
export function paintPin(ctx: Ctx, p: Pt, r: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(80,45,20,0.25)';
  ctx.beginPath(); ctx.ellipse(p.x + r * 0.1, p.y + r * 0.22, r * 0.32, r * 0.16, 0, 0, TAU); ctx.fill();
  const g = ctx.createRadialGradient(p.x - r * 0.1, p.y - r * 0.12, 1, p.x, p.y, r * 0.3);
  g.addColorStop(0, '#fff6d8'); g.addColorStop(1, '#c79a3c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.28, 0, TAU); ctx.fill();
  ctx.restore();
}

/**
 * The needle at the loose end, pointing on along the string: this is where beads go on. Its tip
 * is the end of the string, so it never reaches past the edge of the screen.
 */
export function paintNeedle(ctx: Ctx, p: Pt, dir: Pt, r: number): void {
  const len = r * 1.5;
  const a = Math.atan2(dir.y, dir.x);
  ctx.save();
  ctx.translate(p.x, p.y); ctx.rotate(a); ctx.translate(-len, 0);
  ctx.strokeStyle = '#8796a3'; ctx.lineWidth = Math.max(2, r * 0.13); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(len, 0); ctx.stroke();
  ctx.strokeStyle = '#dfe7ee'; ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.beginPath(); ctx.moveTo(len * 0.15, -r * 0.02); ctx.lineTo(len * 0.9, -r * 0.02); ctx.stroke();
  ctx.restore();
}

function shapePath(ctx: Ctx, shape: Bead['shape'], x: number, y: number, r: number): void {
  ctx.beginPath();
  switch (shape) {
    case 'round': ctx.arc(x, y, r, 0, TAU); break;
    case 'cube': roundRectPath(ctx, x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76, r * 0.32); break;
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU - Math.PI / 2;
        const rr = i % 2 === 0 ? r * 1.1 : r * 0.55;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr + r * 0.08;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      break;
    }
    case 'heart': {
      const s = r * 1.05;
      ctx.moveTo(x, y + s * 0.92);
      ctx.bezierCurveTo(x - s * 1.25, y + s * 0.05, x - s * 0.85, y - s * 1.05, x, y - s * 0.42);
      ctx.bezierCurveTo(x + s * 0.85, y - s * 1.05, x + s * 1.25, y + s * 0.05, x, y + s * 0.92);
      ctx.closePath();
      break;
    }
    case 'tri': {
      const s = r * 1.12;
      ctx.moveTo(x, y - s);
      ctx.lineTo(x + s * 0.98, y + s * 0.72);
      ctx.lineTo(x - s * 0.98, y + s * 0.72);
      ctx.closePath();
      break;
    }
  }
}

/** The mark a colour always wears, in the middle of the bead. */
function paintMark(ctx: Ctx, mark: Mark, x: number, y: number, r: number, ink: string): void {
  const k = r * 0.2;
  ctx.save();
  ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineCap = 'round';
  switch (mark) {
    case 'dot': ctx.beginPath(); ctx.arc(x, y, k * 1.15, 0, TAU); ctx.fill(); break;
    case 'twin':
      ctx.beginPath(); ctx.arc(x - k * 1.25, y, k * 0.85, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(x + k * 1.25, y, k * 0.85, 0, TAU); ctx.fill();
      break;
    case 'bar': ctx.lineWidth = k * 1.05; ctx.beginPath(); ctx.moveTo(x - k * 1.6, y); ctx.lineTo(x + k * 1.6, y); ctx.stroke(); break;
    case 'cross':
      ctx.lineWidth = k * 0.95;
      ctx.beginPath(); ctx.moveTo(x - k * 1.3, y); ctx.lineTo(x + k * 1.3, y); ctx.moveTo(x, y - k * 1.3); ctx.lineTo(x, y + k * 1.3); ctx.stroke();
      break;
    case 'ring': ctx.lineWidth = k * 0.75; ctx.beginPath(); ctx.arc(x, y, k * 1.2, 0, TAU); ctx.stroke(); break;
  }
  ctx.restore();
}

/** How big a bead is drawn, as a share of a big bead. */
export const sizeOf = (b: Bead): number => (b.size === 'small' ? 0.6 : 1);

/**
 * One bead, standing upright with its centre at (x, y). `r` is the radius of a big bead; a small
 * one is drawn smaller inside the same place. `glow` puts a breathing light round it.
 */
export function paintBead(ctx: Ctx, b: Bead, x: number, y: number, r: number, opts: { glow?: number; t?: number; alpha?: number; lift?: number } = {}): void {
  const rr = r * sizeOf(b);
  const info = colourInfo(b.colour);
  ctx.save();
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
  if (opts.glow && opts.glow > 0) {
    const pulse = 0.5 + 0.5 * Math.sin((opts.t ?? 0) * 5);
    ctx.save();
    ctx.globalAlpha *= opts.glow;
    const g = ctx.createRadialGradient(x, y, rr * 0.6, x, y, rr * (1.9 + pulse * 0.3));
    g.addColorStop(0, 'rgba(255,236,140,0.95)'); g.addColorStop(1, 'rgba(255,236,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rr * (1.9 + pulse * 0.3), 0, TAU); ctx.fill();
    ctx.strokeStyle = `rgba(255,190,40,${0.7 + pulse * 0.3})`;
    ctx.lineWidth = Math.max(2.5, rr * 0.12);
    ctx.beginPath(); ctx.arc(x, y, rr * (1.3 + pulse * 0.12), 0, TAU); ctx.stroke();
    ctx.restore();
  }
  // a shadow on the felt, further away when the bead is lifted
  const lift = opts.lift ?? 0;
  ctx.fillStyle = `rgba(80,45,20,${0.22 - lift * 0.1})`;
  ctx.beginPath(); ctx.ellipse(x + rr * 0.12, y + rr * (0.95 + lift * 0.5), rr * (0.8 + lift * 0.2), rr * 0.22, 0, 0, TAU); ctx.fill();
  const body = ctx.createRadialGradient(x - rr * 0.35, y - rr * 0.4, rr * 0.1, x, y, rr * 1.15);
  body.addColorStop(0, shade(info.fill, 0.35));
  body.addColorStop(0.6, info.fill);
  body.addColorStop(1, shade(info.fill, -0.22));
  ctx.fillStyle = body;
  shapePath(ctx, b.shape, x, y, rr);
  ctx.fill();
  ctx.strokeStyle = shade(info.fill, -0.4);
  ctx.lineWidth = Math.max(1.2, rr * 0.07);
  ctx.lineJoin = 'round';
  ctx.stroke();
  // a gleam
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(x - rr * 0.38, y - rr * 0.42, rr * 0.2, rr * 0.12, -0.6, 0, TAU); ctx.fill();
  paintMark(ctx, info.mark, x, y + (b.shape === 'tri' ? rr * 0.2 : b.shape === 'heart' ? -rr * 0.05 : 0), rr, b.colour === 'yellow' ? '#5a3d00' : '#ffffff');
  ctx.restore();
}

/** An empty place on the string: a dashed ring, and the next one to fill breathes. */
export function paintEmpty(ctx: Ctx, x: number, y: number, r: number, t: number, next: boolean, faint = false): void {
  ctx.save();
  const pulse = next ? 0.5 + 0.5 * Math.sin(t * 4) : 0;
  ctx.fillStyle = next ? `rgba(255,255,255,${0.55 + pulse * 0.25})` : faint ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.38)';
  ctx.beginPath(); ctx.arc(x, y, r * (next ? 0.98 + pulse * 0.06 : faint ? 0.6 : 0.9), 0, TAU); ctx.fill();
  ctx.setLineDash([r * 0.32, r * 0.22]);
  ctx.strokeStyle = next ? '#e08a1e' : faint ? 'rgba(120,80,40,0.25)' : 'rgba(120,80,40,0.5)';
  ctx.lineWidth = Math.max(2, r * (next ? 0.12 : 0.07));
  ctx.beginPath(); ctx.arc(x, y, r * (next ? 0.98 + pulse * 0.06 : faint ? 0.6 : 0.9), 0, TAU); ctx.stroke();
  ctx.restore();
}

/** The bowl the beads lie in. */
export function paintBowl(ctx: Ctx, b: { x: number; y: number; w: number; h: number }): void {
  ctx.save();
  ctx.fillStyle = 'rgba(80,45,20,0.18)';
  roundRectPath(ctx, b.x + 3, b.y + 6, b.w, b.h, b.h * 0.45); ctx.fill();
  const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  g.addColorStop(0, '#c98d55'); g.addColorStop(1, '#9c6534');
  ctx.fillStyle = g;
  roundRectPath(ctx, b.x, b.y, b.w, b.h, b.h * 0.45); ctx.fill();
  ctx.fillStyle = '#7a4a22';
  roundRectPath(ctx, b.x + 6, b.y + 6, b.w - 12, b.h - 12, (b.h - 12) * 0.45); ctx.fill();
  const g2 = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  g2.addColorStop(0, '#5f3817'); g2.addColorStop(1, '#8a5a2e');
  ctx.fillStyle = g2;
  roundRectPath(ctx, b.x + 9, b.y + 9, b.w - 18, b.h - 18, (b.h - 18) * 0.45); ctx.fill();
  ctx.restore();
}

/** How big a bead is when Suri wears a necklace of `n`, for him `size` tall: they share the arc. */
export const wornRadius = (n: number, size: number): number => (size / 100) * (59 / Math.max(1, n)) * 0.45;

/**
 * Where bead `i` of `n` sits on Suri when he wears the necklace: along the front of his neck and
 * chest, for `drawGuide` standing at (x, y) and `size` tall (his head is centred 54 of 100 up).
 */
export function wornAt(i: number, n: number, x: number, y: number, size: number): Pt {
  const s = size / 100;
  const a = Math.PI * (0.06 + 0.88 * (i + 0.5) / n);
  return { x: x + Math.cos(a) * 15 * s, y: y - 44 * s + Math.sin(a) * 22 * s };
}

/** The cord of a necklace Suri wears, under its beads, faded in by `alpha`. */
export function paintWornCord(ctx: Ctx, x: number, y: number, size: number, alpha: number): void {
  if (alpha <= 0) return;
  const s = size / 100;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = '#c0392b'; ctx.lineWidth = Math.max(1.5, 1.4 * s);
  ctx.beginPath(); ctx.ellipse(x, y - 44 * s, 15 * s, 22 * s, 0, 0, Math.PI); ctx.stroke();
  ctx.restore();
}

/** The picture on a button: once more, next, or all levels. Drawn in `ink`, centred on (x, y). */
export function paintIcon(ctx: Ctx, kind: 'retry' | 'next' | 'levels', x: number, y: number, s: number, ink: string): void {
  ctx.save();
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.lineWidth = s * 0.2;
  if (kind === 'retry') {
    ctx.beginPath(); ctx.arc(x, y, s * 0.62, -Math.PI * 0.35, Math.PI * 1.35); ctx.stroke();
    const a = -Math.PI * 0.35, ex = x + Math.cos(a) * s * 0.62, ey = y + Math.sin(a) * s * 0.62;
    ctx.beginPath(); ctx.moveTo(ex + s * 0.36, ey - s * 0.08); ctx.lineTo(ex - s * 0.04, ey + s * 0.36); ctx.lineTo(ex - s * 0.22, ey - s * 0.3); ctx.closePath(); ctx.fill();
  } else if (kind === 'next') {
    ctx.beginPath(); ctx.moveTo(x - s * 0.7, y); ctx.lineTo(x + s * 0.45, y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + s * 0.8, y); ctx.lineTo(x + s * 0.2, y - s * 0.55); ctx.lineTo(x + s * 0.2, y + s * 0.55); ctx.closePath(); ctx.fill();
  } else {
    const k = s * 0.5, g = s * 0.14;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      roundRectPath(ctx, x + (dx < 0 ? -k - g / 2 : g / 2), y + (dy < 0 ? -k - g / 2 : g / 2), k, k, k * 0.25); ctx.fill();
    }
  }
  ctx.restore();
}

/** A small closed necklace, for the row at the top that shows how many are made. */
export function paintLoop(ctx: Ctx, x: number, y: number, r: number, done: boolean, beads: Bead[] | null, t: number): void {
  ctx.save();
  if (!done) {
    ctx.setLineDash([r * 0.3, r * 0.25]);
    ctx.strokeStyle = 'rgba(120,80,40,0.45)'; ctx.lineWidth = Math.max(1.5, r * 0.12);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.strokeStyle = '#c0392b'; ctx.lineWidth = Math.max(1.2, r * 0.08);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
  const list = beads && beads.length ? beads : [];
  const n = Math.min(r < 16 ? 6 : 8, list.length);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.PI / 2 + Math.sin(t * 0.8) * 0.04;
    const c = colourInfo(list[i].colour);
    ctx.fillStyle = c.fill; ctx.strokeStyle = shade(c.fill, -0.4); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.28 * (list[i].size === 'small' ? 0.7 : 1), 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}
