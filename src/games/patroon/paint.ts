/**
 * The drawing of Patroontrein: the meadow with its rails, the wagons (cream, so that the only
 * colours on a train are the pieces), the little engine, the pieces themselves and the icons on the
 * buttons.
 *
 * On the levels where only the colour changes, the shape is the same every time, so there a child
 * who sees two colours alike has nothing else to go by. The pots in Spiegelvlinder carry a pattern
 * for that; here the colours are kept far apart (red, blue, yellow, green, purple) and nothing more
 * is done yet. Said plainly so it is not mistaken for solved.
 */

import { TAU } from '../../util/math';
import { hexA, roundRectPath, shade } from '../../render/look';
import { COLOURS, type Box, type Piece } from './model';

type Ctx = CanvasRenderingContext2D;

export function paintMeadow(ctx: Ctx, w: number, h: number, rail: number, t: number, scroll = 0): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#a9dcf7'); g.addColorStop(0.5, '#e4f6f0'); g.addColorStop(1, '#cdeeb8');
  ctx.fillStyle = g; ctx.fillRect(-60, -60, w + 120, h + 120);
  // two rows of soft hills behind the track; the far ones stand still, the near ones drift with the train
  ctx.save();
  for (const [k, col, amp, off] of [[0.5, '#bfe3b4', 26, 0], [0.8, '#a6d89a', 20, 1.7]] as const) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(-10, rail);
    for (let x = -10; x <= w + 10; x += 12) ctx.lineTo(x, rail - 30 - amp * (0.5 + 0.5 * Math.sin((x + scroll * k) / 70 + off)));
    ctx.lineTo(w + 10, rail); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // grass under the rail, then the rail
  ctx.fillStyle = '#9ed17f'; ctx.fillRect(-60, rail, w + 120, h - rail + 60);
  ctx.fillStyle = '#8bc46d'; ctx.fillRect(-60, rail + 10, w + 120, 5);
  ctx.fillStyle = '#8a6a4a';
  for (let x = -((scroll % 26) + 26) % 26; x < w + 26; x += 26) ctx.fillRect(x, rail - 4, 12, 10);
  ctx.fillStyle = '#6d7480'; ctx.fillRect(-60, rail - 6, w + 120, 4);
  // a few clouds
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (let i = 0; i < 3; i++) {
    const cx = ((i * 0.37 + 0.1) * w + t * 5) % (w + 160) - 80, cy = 60 + i * 34;
    ctx.beginPath(); ctx.ellipse(cx, cy, 36, 13, 0, 0, TAU); ctx.ellipse(cx + 22, cy - 7, 22, 12, 0, 0, TAU); ctx.fill();
  }
}

/** One piece, `r` from its centre to its widest. */
export function paintPiece(ctx: Ctx, p: Piece, x: number, y: number, r: number): void {
  const c = COLOURS[p.colour];
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  const path = (): void => {
    ctx.beginPath();
    switch (p.shape) {
      case 0: ctx.arc(0, 0, r * 0.95, 0, TAU); break;
      case 1: roundRectPath(ctx, -r * 0.88, -r * 0.88, r * 1.76, r * 1.76, r * 0.24); break;
      case 2: ctx.moveTo(0, -r); ctx.lineTo(r * 1.02, r * 0.8); ctx.lineTo(-r * 1.02, r * 0.8); ctx.closePath(); break;
      default:
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * TAU) / 10, rr = i % 2 ? r * 0.46 : r * 1.05;
          if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
    }
  };
  path();
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, shade(c.colour, 0.16)); g.addColorStop(1, c.colour);
  ctx.fillStyle = g; ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.14); ctx.strokeStyle = c.dark; ctx.stroke();
  // a little light on the upper left
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.35, r * 0.2, r * 0.12, -0.6, 0, TAU); ctx.fill();
  ctx.restore();
}

function wheel(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#4a4f5c'; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#c9ced8'; ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#4a4f5c'; ctx.lineWidth = Math.max(1.5, r * 0.18); ctx.lineCap = 'round';
  ctx.rotate(spin);
  ctx.beginPath(); ctx.moveTo(-r * 0.5, 0); ctx.lineTo(r * 0.5, 0); ctx.stroke();
  ctx.restore();
}

export interface WagonLook {
  /** the piece in it, or null when it is empty */
  piece: Piece | null;
  t: number;
  spin: number;
  /** 0..1 since the piece clicked in; it pops and settles */
  pop?: number;
  /** an empty wagon breathes so the eye finds it; this is its phase */
  breathe?: boolean;
  /** a piece is being held over it */
  over?: boolean;
  /** a wagon that shakes its head for a moment, 0..1 */
  shake?: number;
}

export function paintWagon(ctx: Ctx, b: Box, look: WagonLook): void {
  const wheelR = b.w * 0.13;
  ctx.save();
  if (look.shake !== undefined && look.shake < 1) ctx.translate(Math.sin(look.shake * 30) * b.w * 0.04 * (1 - look.shake), 0);
  // the hook to the next wagon
  ctx.fillStyle = '#6d7480'; ctx.fillRect(b.x + b.w - 2, b.y + b.h * 0.72, b.w * 0.14, b.h * 0.07);
  wheel(ctx, b.x + b.w * 0.24, b.y + b.h + wheelR * 0.2, wheelR, look.spin);
  wheel(ctx, b.x + b.w * 0.76, b.y + b.h + wheelR * 0.2, wheelR, look.spin);
  // the body, cream with a darker lip
  ctx.fillStyle = '#b79a72'; roundRectPath(ctx, b.x, b.y + b.h * 0.06, b.w, b.h, b.w * 0.12); ctx.fill();
  const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  g.addColorStop(0, '#fff6df'); g.addColorStop(1, '#f1dfba');
  ctx.fillStyle = g; roundRectPath(ctx, b.x, b.y, b.w, b.h, b.w * 0.12); ctx.fill();
  // the window the piece sits in
  const m = b.w * 0.12, ix = b.x + m, iy = b.y + m, iw = b.w - m * 2, ih = b.h - m * 2 - b.h * 0.06;
  ctx.fillStyle = look.piece ? '#fffdf6' : hexA('#ffffff', 0.85);
  roundRectPath(ctx, ix, iy, iw, ih, b.w * 0.09); ctx.fill();
  const cx = ix + iw / 2, cy = iy + ih / 2, r = Math.min(iw, ih) * 0.4;
  if (look.piece) {
    const k = look.pop !== undefined && look.pop < 1 ? 1 + 0.3 * Math.sin(look.pop * Math.PI) : 1;
    paintPiece(ctx, look.piece, cx, cy, r * k);
  } else {
    const br = look.breathe ? 0.5 + 0.5 * Math.sin(look.t * 3.2) : 0;
    ctx.strokeStyle = hexA(look.over ? '#3fa95a' : '#7b4fb0', 0.55 + 0.35 * br);
    ctx.lineWidth = Math.max(2, b.w * 0.045); ctx.setLineDash([b.w * 0.09, b.w * 0.07]);
    roundRectPath(ctx, ix + 2, iy + 2, iw - 4, ih - 4, b.w * 0.09); ctx.stroke();
    ctx.setLineDash([]);
    if (look.over) { ctx.fillStyle = hexA('#3fa95a', 0.18); roundRectPath(ctx, ix, iy, iw, ih, b.w * 0.09); ctx.fill(); }
  }
  ctx.restore();
}

export function paintLoco(ctx: Ctx, b: Box, spin: number, t: number): void {
  const wheelR = b.w * 0.12, base = b.y + b.h;
  ctx.save();
  // the boiler, cab and chimney
  ctx.fillStyle = '#3b78d8';
  roundRectPath(ctx, b.x + b.w * 0.34, b.y + b.h * 0.3, b.w * 0.66, b.h * 0.6, b.w * 0.1); ctx.fill();
  ctx.fillStyle = shade('#3b78d8', -0.25);
  roundRectPath(ctx, b.x + b.w * 0.04, b.y + b.h * 0.08, b.w * 0.34, b.h * 0.82, b.w * 0.08); ctx.fill();
  ctx.fillStyle = '#fff6df';
  roundRectPath(ctx, b.x + b.w * 0.1, b.y + b.h * 0.2, b.w * 0.22, b.h * 0.3, b.w * 0.05); ctx.fill();
  ctx.fillStyle = '#2b2140';
  roundRectPath(ctx, b.x + b.w * 0.74, b.y + b.h * 0.12, b.w * 0.16, b.h * 0.24, b.w * 0.04); ctx.fill();
  ctx.fillStyle = '#f6c42c'; ctx.beginPath(); ctx.arc(b.x + b.w * 0.97, b.y + b.h * 0.58, b.w * 0.06, 0, TAU); ctx.fill();
  // the light stripe along the boiler
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  roundRectPath(ctx, b.x + b.w * 0.4, b.y + b.h * 0.36, b.w * 0.54, b.h * 0.1, b.h * 0.05); ctx.fill();
  wheel(ctx, b.x + b.w * 0.2, base, wheelR * 1.15, spin);
  wheel(ctx, b.x + b.w * 0.55, base, wheelR, spin);
  wheel(ctx, b.x + b.w * 0.82, base, wheelR, spin);
  void t;
  ctx.restore();
}

/** A plate in the tray for a piece to lie on. */
export function paintPlate(ctx: Ctx, x: number, y: number, r: number, lifted: boolean): void {
  ctx.save();
  ctx.shadowColor = 'rgba(40,30,80,0.25)'; ctx.shadowBlur = r * 0.35; ctx.shadowOffsetY = r * 0.12;
  ctx.fillStyle = lifted ? 'rgba(255,255,255,0.55)' : '#fffdf6';
  ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, TAU); ctx.fill();
  ctx.restore();
}

export type Icon = 'retry' | 'next' | 'levels';

export function paintIcon(ctx: Ctx, kind: Icon, x: number, y: number, s: number, ink: string): void {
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

/** A small train for the row at the top: full when that train has gone, an outline when not. */
export function paintMark(ctx: Ctx, x: number, y: number, s: number, done: boolean): void {
  ctx.save();
  ctx.lineWidth = Math.max(1.5, s * 0.14);
  ctx.strokeStyle = done ? '#3b78d8' : 'rgba(70,60,110,0.4)'; ctx.fillStyle = '#3b78d8';
  roundRectPath(ctx, x - s * 1.2, y - s * 0.55, s * 1.6, s * 1.1, s * 0.2);
  if (done) ctx.fill(); else ctx.stroke();
  roundRectPath(ctx, x + s * 0.5, y - s * 0.2, s * 0.8, s * 0.75, s * 0.2);
  if (done) ctx.fill(); else ctx.stroke();
  ctx.fillStyle = done ? '#4a4f5c' : 'rgba(70,60,110,0.4)';
  for (const dx of [-0.6, 0.8]) { ctx.beginPath(); ctx.arc(x + s * dx, y + s * 0.62, s * 0.2, 0, TAU); ctx.fill(); }
  ctx.restore();
}
