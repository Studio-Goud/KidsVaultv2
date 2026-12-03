/**
 * Torenbouwer: everything drawn, in code. Wooden blocks in bright toy colours, a meadow, a river
 * with two stone pillars, a table with an edge, a flag and a duck. Shapes only: no picture files
 * (CLAUDE.md).
 */

import { roundRectPath, shade } from '../../render/look';
import { SHAPES, type Kind, type Scene, type View } from './model';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** The colour of each kind, so a child can say "the green one". A look. */
export const TONE: Record<Kind, string> = {
  cube: '#e2574c', beam: '#f2b544', plank: '#d9a066', long: '#4a8fd9', cyl: '#5bb558', tri: '#e8803a', big: '#e2574c',
};
/** The simple form's big blocks take turns through these. */
export const BIG_TONES = ['#e2574c', '#f2b544', '#4a8fd9', '#5bb558', '#b07ad9', '#e8803a'];

/**
 * One block, with its underside's middle at (x, y) on the screen and `s` pixels to a cube. The
 * caller rotates the context for a block that tips.
 */
export function paintBlock(ctx: Ctx, kind: Kind, x: number, y: number, s: number, tone = TONE[kind]): void {
  const w = SHAPES[kind].w * s, h = SHAPES[kind].h * s;
  const x0 = x - w / 2, y0 = y - h;
  const line = Math.max(1, s * 0.04);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = shade(tone, -0.38);
  ctx.lineWidth = line;
  if (kind === 'tri') {
    ctx.fillStyle = tone;
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x, y0); ctx.lineTo(x0 + w, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(tone, 0.25);
    ctx.beginPath(); ctx.moveTo(x - w * 0.08, y0 + h * 0.16); ctx.lineTo(x0 + w * 0.16, y - h * 0.1); ctx.lineTo(x0 + w * 0.3, y - h * 0.1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x, y0); ctx.lineTo(x0 + w, y); ctx.closePath(); ctx.stroke();
    ctx.restore();
    return;
  }
  if (kind === 'cyl') {
    const e = Math.min(h * 0.14, w * 0.22);
    const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, shade(tone, 0.18)); g.addColorStop(0.45, tone); g.addColorStop(1, shade(tone, -0.25));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + e); ctx.lineTo(x0, y - e);
    ctx.ellipse(x, y - e, w / 2, e, 0, Math.PI, 0, true);
    ctx.lineTo(x0 + w, y0 + e);
    ctx.ellipse(x, y0 + e, w / 2, e, 0, 0, Math.PI, true);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = shade(tone, 0.3);
    ctx.beginPath(); ctx.ellipse(x, y0 + e, w / 2, e, 0, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.restore();
    return;
  }
  const r = Math.min(w, h) * 0.12;
  ctx.fillStyle = tone;
  roundRectPath(ctx, x0, y0, w, h, r); ctx.fill();
  // light on the top edge, shade on the bottom: wood in a sunny room
  ctx.fillStyle = shade(tone, 0.22);
  roundRectPath(ctx, x0 + line, y0 + line, w - line * 2, h * 0.22, r * 0.7); ctx.fill();
  ctx.fillStyle = shade(tone, -0.12);
  ctx.fillRect(x0 + r, y - h * 0.16, w - r * 2, h * 0.12);
  // a little grain
  ctx.strokeStyle = shade(tone, -0.2);
  ctx.lineWidth = Math.max(1, s * 0.025);
  ctx.beginPath();
  ctx.moveTo(x0 + w * 0.18, y0 + h * 0.5); ctx.quadraticCurveTo(x, y0 + h * 0.38, x0 + w * 0.82, y0 + h * 0.55);
  ctx.stroke();
  ctx.strokeStyle = shade(tone, -0.38);
  ctx.lineWidth = line;
  roundRectPath(ctx, x0, y0, w, h, r); ctx.stroke();
  // the cube of a toy set wears a dot, so it reads as a toy and not as a brick
  if (kind === 'cube' || kind === 'big') {
    ctx.fillStyle = shade(tone, 0.3);
    ctx.beginPath(); ctx.arc(x, y0 + h * 0.55, Math.min(w, h) * 0.16, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** The sky and whatever stands on the ground, behind the blocks. `gy` is the ground's screen height. */
export function paintSky(ctx: Ctx, w: number, h: number, scene: Scene, t: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (scene === 'table') { g.addColorStop(0, '#fbeccd'); g.addColorStop(1, '#f2d7a8'); }
  else { g.addColorStop(0, '#6ec3f2'); g.addColorStop(1, '#dff3fb'); }
  ctx.fillStyle = g; ctx.fillRect(-200, -200, w + 400, h + 400);
  if (scene === 'table') {
    // a window on the wall
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    roundRectPath(ctx, w * 0.08, h * 0.12, w * 0.22, h * 0.18, 10); ctx.fill();
    return;
  }
  ctx.fillStyle = '#fff4c8';
  ctx.beginPath(); ctx.arc(w * 0.82, h * 0.16, Math.min(w, h) * 0.06, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [cx, cy, r] of [[0.2, 0.14, 0.05], [0.55, 0.09, 0.04]]) {
    const x = ((cx * w + t * 6) % (w + 120)) - 60, y = cy * h, rr = r * Math.min(w, h) * 1.4;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.arc(x + rr, y + rr * 0.2, rr * 0.8, 0, TAU); ctx.arc(x - rr, y + rr * 0.25, rr * 0.7, 0, TAU); ctx.fill();
  }
}

/** A fixed body: grass ground, a river bank, a stone pillar, or the table. In world units. */
export function paintFixed(ctx: Ctx, v: View, scene: Scene, x0: number, x1: number, y0: number, y1: number, screenH: number): void {
  const sx0 = v.ox + x0 * v.s, sx1 = v.ox + x1 * v.s, sy1 = v.oy - y1 * v.s;
  const sy0 = y0 <= -0.99 ? screenH + 200 : v.oy - y0 * v.s;
  ctx.save();
  if (scene === 'table') {
    // the table top and its edge, with a leg far back
    ctx.fillStyle = '#b97c44';
    ctx.fillRect(sx1 - v.s * 1.2, sy1, v.s * 0.5, screenH + 200);
    const g = ctx.createLinearGradient(0, sy1, 0, sy1 + v.s * 0.4);
    g.addColorStop(0, '#d9a066'); g.addColorStop(1, '#a8703c');
    ctx.fillStyle = g;
    ctx.fillRect(sx0 - 400, sy1, sx1 - sx0 + 400, v.s * 0.4);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(sx0 - 400, sy1, sx1 - sx0 + 400, 3);
    ctx.restore();
    return;
  }
  if (y0 >= 0) {
    // a stone pillar
    ctx.fillStyle = '#a9a39a';
    roundRectPath(ctx, sx0, sy1, sx1 - sx0, sy0 - sy1, v.s * 0.08); ctx.fill();
    ctx.strokeStyle = '#7d776e'; ctx.lineWidth = Math.max(1, v.s * 0.04);
    for (let k = 1; k < (y1 - y0) / 0.5; k++) {
      const yy = sy1 + k * v.s * 0.5;
      ctx.beginPath(); ctx.moveTo(sx0, yy); ctx.lineTo(sx1, yy); ctx.stroke();
      const xx = sx0 + (k % 2 ? 0.35 : 0.65) * (sx1 - sx0);
      ctx.beginPath(); ctx.moveTo(xx, yy - v.s * 0.5); ctx.lineTo(xx, yy); ctx.stroke();
    }
    roundRectPath(ctx, sx0, sy1, sx1 - sx0, sy0 - sy1, v.s * 0.08); ctx.stroke();
    ctx.restore();
    return;
  }
  const g = ctx.createLinearGradient(0, sy1, 0, sy1 + v.s);
  g.addColorStop(0, '#82d06b'); g.addColorStop(1, '#5bb558');
  ctx.fillStyle = g;
  const ext0 = x0 <= -5.9 ? sx0 - 400 : sx0, ext1 = x1 >= 5.9 ? sx1 + 400 : sx1;
  ctx.fillRect(ext0, sy1, ext1 - ext0, sy0 - sy1);
  ctx.fillStyle = '#9bdc82'; ctx.fillRect(ext0, sy1, ext1 - ext0, Math.max(2, v.s * 0.08));
  ctx.restore();
}

/** The river between the banks, moving. */
export function paintWater(ctx: Ctx, v: View, x0: number, x1: number, screenH: number, t: number): void {
  const sx0 = v.ox + x0 * v.s, sx1 = v.ox + x1 * v.s, sy = v.oy + v.s * 0.25;
  ctx.save();
  const g = ctx.createLinearGradient(0, sy, 0, screenH);
  g.addColorStop(0, '#4fa8e0'); g.addColorStop(1, '#2b77b8');
  ctx.fillStyle = g; ctx.fillRect(sx0, sy, sx1 - sx0, screenH + 200 - sy);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1.5, v.s * 0.05); ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const yy = sy + v.s * (0.25 + k * 0.35);
    const off = ((t * 0.6 + k * 0.37) % 1) * v.s;
    ctx.beginPath();
    for (let xx = sx0 + off; xx < sx1 - v.s * 0.4; xx += v.s * 1.1) { ctx.moveTo(xx, yy); ctx.quadraticCurveTo(xx + v.s * 0.15, yy - v.s * 0.1, xx + v.s * 0.3, yy); }
    ctx.stroke();
  }
  ctx.restore();
}

/** A dashed line at the flag's height, and the flag on a pole at the side. `x` is where the pole stands. */
export function paintFlagLine(ctx: Ctx, v: View, height: number, x: number, w: number, t: number, reached: number): void {
  const y = v.oy - height * v.s, px = v.ox + x * v.s;
  ctx.save();
  ctx.strokeStyle = reached > 0 ? '#f2b544' : 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(2, v.s * 0.06);
  ctx.setLineDash([v.s * 0.25, v.s * 0.2]);
  ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  ctx.setLineDash([]);
  paintFlag(ctx, px, v.oy, y, v.s, t, reached);
  ctx.restore();
}

/** A pole from `gy` up to `topY`, with a flag on it that waves, higher and brighter once reached. */
export function paintFlag(ctx: Ctx, px: number, gy: number, topY: number, s: number, t: number, reached: number): void {
  ctx.save();
  ctx.strokeStyle = '#8a5428'; ctx.lineWidth = Math.max(2, s * 0.08); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(px, gy); ctx.lineTo(px, topY - s * 0.1); ctx.stroke();
  const fw = s * 0.8, fh = s * 0.5;
  ctx.fillStyle = reached > 0 ? '#ffd23f' : '#e2574c';
  ctx.beginPath();
  ctx.moveTo(px, topY - s * 0.1);
  const wav = Math.sin(t * 5) * fh * 0.15;
  ctx.quadraticCurveTo(px + fw * 0.5, topY - s * 0.1 + wav, px + fw, topY - s * 0.1 + fh * 0.4);
  ctx.quadraticCurveTo(px + fw * 0.5, topY - s * 0.1 + fh + wav, px, topY - s * 0.1 + fh * 0.85);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff4c8';
  ctx.beginPath(); ctx.arc(px, topY - s * 0.14, s * 0.08, 0, TAU); ctx.fill();
  ctx.restore();
}

/** A yellow duck, standing on (x, y), `s` pixels high, waddling when `walk` is on. */
export function paintDuck(ctx: Ctx, x: number, y: number, s: number, t: number, walk: boolean, face = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(face, 1);
  const bob = walk ? Math.abs(Math.sin(t * 9)) * s * 0.05 : 0;
  const tilt = walk ? Math.sin(t * 9) * 0.08 : 0;
  ctx.rotate(tilt);
  // feet
  ctx.fillStyle = '#f08a24';
  const step = walk ? Math.sin(t * 9) * s * 0.08 : 0;
  ctx.beginPath(); ctx.ellipse(-s * 0.08 + step, -s * 0.03, s * 0.1, s * 0.04, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(s * 0.1 - step, -s * 0.03, s * 0.1, s * 0.04, 0, 0, TAU); ctx.fill();
  ctx.translate(0, -bob);
  // body
  ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#d9a514'; ctx.lineWidth = Math.max(1, s * 0.02);
  ctx.beginPath(); ctx.ellipse(-s * 0.02, -s * 0.3, s * 0.34, s * 0.24, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-s * 0.32, -s * 0.36); ctx.lineTo(-s * 0.46, -s * 0.5); ctx.lineTo(-s * 0.28, -s * 0.46); ctx.closePath(); ctx.fill();
  // wing
  ctx.fillStyle = '#f5c22e';
  ctx.beginPath(); ctx.ellipse(-s * 0.06, -s * 0.3, s * 0.17, s * 0.1, -0.2, 0, TAU); ctx.fill();
  // head
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.arc(s * 0.2, -s * 0.68, s * 0.2, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f08a24';
  ctx.beginPath(); ctx.ellipse(s * 0.42, -s * 0.64, s * 0.12, s * 0.05, 0.1, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2a1a0a';
  ctx.beginPath(); ctx.arc(s * 0.26, -s * 0.73, s * 0.035, 0, TAU); ctx.fill();
  ctx.restore();
}

/**
 * Why it fell: a dot at the middle of the weight, a line straight down from it, and the stretch
 * that held it up as a green bar. The dot's line lands beside the bar.
 */
export function paintWhy(ctx: Ctx, v: View, com: number, comY: number, py: number, lo: number, hi: number, a: number): void {
  const x = v.ox + com * v.s, y = v.oy - comY * v.s, by = v.oy - py * v.s;
  ctx.save();
  ctx.globalAlpha = a;
  // what held it: a green bar along the stretch it touched
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(8, v.s * 0.24);
  ctx.beginPath(); ctx.moveTo(v.ox + lo * v.s, by); ctx.lineTo(v.ox + Math.max(hi, lo + 0.02) * v.s, by); ctx.stroke();
  ctx.strokeStyle = '#2f9e4a'; ctx.lineWidth = Math.max(5, v.s * 0.15);
  ctx.beginPath(); ctx.moveTo(v.ox + lo * v.s, by); ctx.lineTo(v.ox + Math.max(hi, lo + 0.02) * v.s, by); ctx.stroke();
  // the middle of the weight, and straight down from it: beside the bar
  ctx.lineCap = 'butt';
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(4, v.s * 0.09);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, by + v.s * 0.6); ctx.stroke();
  ctx.strokeStyle = '#123047'; ctx.lineWidth = Math.max(2, v.s * 0.045);
  ctx.setLineDash([v.s * 0.12, v.s * 0.1]);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, by + v.s * 0.6); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, Math.max(8, v.s * 0.2), 0, TAU); ctx.fill();
  ctx.fillStyle = '#123047'; ctx.beginPath(); ctx.arc(x, y, Math.max(5, v.s * 0.13), 0, TAU); ctx.fill();
  ctx.restore();
}

/** Two hands clapping, for the simple form's five blocks. */
export function paintClap(ctx: Ctx, x: number, y: number, s: number, t: number): void {
  const open = Math.abs(Math.sin(t * 10)) * s * 0.35;
  ctx.save();
  ctx.fillStyle = '#ffd9b0'; ctx.strokeStyle = '#c98c50'; ctx.lineWidth = Math.max(1.5, s * 0.06);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(x + side * (open + s * 0.12), y);
    ctx.rotate(side * 0.25);
    roundRectPath(ctx, -s * 0.2, -s * 0.5, s * 0.4, s * 0.8, s * 0.18); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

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
