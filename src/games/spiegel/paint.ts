/**
 * The drawing of Spiegelvlinder: the meadow and the lake, the cells with their colour and pattern,
 * the bits round a figure that make a grid read as a butterfly or a castle (a body, feelers, a stem,
 * a flag), the paint pots, the free-painting butterfly, and the little icons on the buttons.
 *
 * Every colour has a pattern of its own and the pattern is drawn in the cell as well as on the pot
 * (`POTS` in model.ts), so matching works for a child who cannot tell red from green.
 */

import { TAU } from '../../util/math';
import { hexA, roundRectPath, shade } from '../../render/look';
import { POTS, type Box, type Grid, type Pot, type Puzzle, type ShapeId } from './model';

type Ctx = CanvasRenderingContext2D;

export const potOf = (id: number): Pot | null => POTS.find(p => p.id === id) ?? null;

export function paintMeadow(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#bfe6fb'); g.addColorStop(0.55, '#e4f6f0'); g.addColorStop(1, '#cdeeb8');
  ctx.fillStyle = g; ctx.fillRect(-60, -60, w + 120, h + 120);
  // a few soft blobs of flowers in the grass, the same every frame
  ctx.save();
  for (let i = 0; i < 14; i++) {
    const x = 24 + ((i * 137.5) % 100) / 100 * (w - 48), y = h * (0.72 + ((i * 61) % 25) / 100);
    ctx.fillStyle = hexA(['#ffffff', '#ffd86e', '#ffb3c7'][i % 3], 0.55);
    ctx.beginPath(); ctx.arc(x, y, 3 + (i % 3), 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** The colour of a pot and its pattern, in a square. */
export function paintSwatch(ctx: Ctx, pot: Pot, x: number, y: number, s: number, r: number): void {
  ctx.save();
  roundRectPath(ctx, x, y, s, s, r);
  ctx.fillStyle = pot.colour; ctx.fill();
  ctx.clip();
  paintPattern(ctx, pot, x, y, s);
  ctx.restore();
}

export function paintPattern(ctx: Ctx, pot: Pot, x: number, y: number, s: number): void {
  ctx.save();
  const ink = hexA(pot.dark, 0.62);
  ctx.fillStyle = ink; ctx.strokeStyle = ink;
  ctx.lineWidth = Math.max(1.2, s * 0.09); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  switch (pot.pattern) {
    case 'dots':
      for (const [a, b] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) { ctx.beginPath(); ctx.arc(x + a * s, y + b * s, s * 0.09, 0, TAU); ctx.fill(); }
      break;
    case 'stripes':
      for (const k of [-0.35, 0.15, 0.65]) { ctx.beginPath(); ctx.moveTo(x + k * s, y + s); ctx.lineTo(x + (k + 0.7) * s, y); ctx.stroke(); }
      break;
    case 'zigzag':
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) { const px = x + s * (0.1 + i * 0.2), py = y + s * (i % 2 ? 0.32 : 0.68); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
      ctx.stroke();
      break;
    case 'checks':
      ctx.fillRect(x + s * 0.14, y + s * 0.14, s * 0.32, s * 0.32);
      ctx.fillRect(x + s * 0.54, y + s * 0.54, s * 0.32, s * 0.32);
      break;
    case 'rings':
      ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.25, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.06, 0, TAU); ctx.fill();
      break;
  }
  ctx.restore();
}

/** A place still to paint: a dashed square on paper. */
export function paintEmpty(ctx: Ctx, x: number, y: number, s: number, r: number): void {
  ctx.save();
  roundRectPath(ctx, x, y, s, s, r);
  ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.fill();
  ctx.setLineDash([Math.max(2, s * 0.1), Math.max(2, s * 0.08)]);
  ctx.strokeStyle = 'rgba(70,60,110,0.45)'; ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.stroke();
  ctx.restore();
}

export interface FigureLook {
  /** the colours on screen now */
  cells: number[];
  /** cells that glow softly because they are not right yet */
  glow?: Set<number>;
  /** the cell the colour just went on, and how far along its little pop is */
  pop?: { i: number; k: number } | null;
  /** 1 is flat open; less folds both halves towards the line, as a flap */
  flap?: number;
  t: number;
  /** draw the dashed empty places (not on a level card) */
  empties?: boolean;
}

/**
 * A figure: its decorations, then its cells. The two halves are drawn each with its own squash
 * towards the line, which is how the wings flap when the figure is done.
 */
export function paintFigure(ctx: Ctx, pz: Puzzle, area: Box, look: FigureLook): void {
  const g = pz.grid, s = area.w / g.cols;
  const flap = look.flap ?? 1;
  const vert = g.axis === 'v';
  const lineAt = vert ? area.x + area.w / 2 : area.y + area.h / 2;
  if (!vert) paintLake(ctx, area, look.t);
  paintBehind(ctx, pz.shape, area, g, look.t);
  for (const side of [0, 1]) {
    ctx.save();
    if (flap !== 1) {
      if (vert) { ctx.translate(lineAt, 0); ctx.scale(flap, 1); ctx.translate(-lineAt, 0); }
      else { ctx.translate(0, lineAt); ctx.scale(1, flap); ctx.translate(0, -lineAt); }
    }
    for (let i = 0; i < look.cells.length; i++) {
      if (!pz.mask[i]) continue;
      const r = Math.floor(i / g.cols), c = i % g.cols;
      const mine = vert ? (c < g.cols / 2 ? 0 : 1) : (r < g.rows / 2 ? 0 : 1);
      if (mine !== side) continue;
      let x = area.x + c * s, y = area.y + r * s, sz = s;
      const p = look.pop && look.pop.i === i ? Math.sin(Math.min(1, look.pop.k) * Math.PI) * 0.16 : 0;
      x -= sz * p / 2; y -= sz * p / 2; sz *= 1 + p;
      const pad = Math.max(1, s * 0.05), rr = s * 0.18;
      const v = look.cells[i];
      const pot = potOf(v);
      if (pot) {
        paintSwatch(ctx, pot, x + pad, y + pad, sz - pad * 2, rr);
        // the given cells have a fine rim, so it is clear which cells are the example
        if (!pz.open[i]) {
          ctx.save(); roundRectPath(ctx, x + pad, y + pad, sz - pad * 2, sz - pad * 2, rr);
          ctx.strokeStyle = hexA(pot.dark, 0.7); ctx.lineWidth = Math.max(1, s * 0.035); ctx.stroke(); ctx.restore();
        }
      } else if (look.empties !== false) paintEmpty(ctx, x + pad, y + pad, sz - pad * 2, rr);
      else { ctx.fillStyle = 'rgba(255,255,255,0.75)'; roundRectPath(ctx, x + pad, y + pad, sz - pad * 2, sz - pad * 2, rr); ctx.fill(); }
      if (look.glow?.has(i)) {
        const k = 0.55 + 0.45 * Math.sin(look.t * 4.5);
        ctx.save();
        ctx.shadowColor = '#ffd23f'; ctx.shadowBlur = s * 0.5 * k;
        ctx.strokeStyle = hexA('#ffcf3a', 0.65 + 0.35 * k); ctx.lineWidth = Math.max(2.5, s * 0.1);
        roundRectPath(ctx, x + pad * 1.5, y + pad * 1.5, sz - pad * 3, sz - pad * 3, rr); ctx.stroke();
        ctx.restore();
      }
    }
    ctx.restore();
  }
  paintInFront(ctx, pz.shape, area, g, flap, look.t);
  paintLine(ctx, area, g);
}

/** The mirror line itself: a thin dashed silver line through the figure. */
function paintLine(ctx: Ctx, area: Box, g: Grid): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.shadowColor = 'rgba(40,30,80,0.35)'; ctx.shadowBlur = 3;
  ctx.beginPath();
  if (g.axis === 'v') { ctx.moveTo(area.x + area.w / 2, area.y - 10); ctx.lineTo(area.x + area.w / 2, area.y + area.h + 10); }
  else { ctx.moveTo(area.x - 10, area.y + area.h / 2); ctx.lineTo(area.x + area.w + 10, area.y + area.h / 2); }
  ctx.stroke();
  ctx.restore();
}

/** The lake under a figure on a horizontal line: the bottom half is water. */
function paintLake(ctx: Ctx, area: Box, t: number): void {
  const pad = area.h * 0.08;
  const y = area.y + area.h / 2;
  ctx.save();
  const g = ctx.createLinearGradient(0, y, 0, area.y + area.h + pad);
  g.addColorStop(0, '#7cc6ea'); g.addColorStop(1, '#3d8fc4');
  ctx.fillStyle = g;
  roundRectPath(ctx, area.x - pad, y, area.w + pad * 2, area.h / 2 + pad, pad);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2;
  for (let k = 0; k < 4; k++) {
    const yy = y + area.h * (0.12 + k * 0.1), off = Math.sin(t * 1.3 + k) * 8;
    ctx.beginPath(); ctx.moveTo(area.x - pad * 0.6 + off, yy); ctx.lineTo(area.x + area.w * 0.2 + off, yy); ctx.stroke();
  }
  ctx.restore();
}

function paintBehind(ctx: Ctx, shape: ShapeId, area: Box, g: Grid, t: number): void {
  const cx = area.x + area.w / 2, s = area.w / g.cols;
  ctx.save();
  ctx.lineCap = 'round';
  if (shape === 'flower') {
    // a stem and two leaves below the head
    ctx.strokeStyle = '#3f8f3f'; ctx.lineWidth = Math.max(3, s * 0.35);
    ctx.beginPath(); ctx.moveTo(cx, area.y + area.h * 0.5); ctx.lineTo(cx, area.y + area.h + s * 0.6); ctx.stroke();
  } else if (shape === 'beetle') {
    ctx.strokeStyle = '#3a2f45'; ctx.lineWidth = Math.max(2, s * 0.14);
    for (const k of [0.42, 0.6, 0.78]) {
      for (const d of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(cx, area.y + area.h * k); ctx.lineTo(cx + d * (area.w / 2 + s * 0.6), area.y + area.h * k + s * 0.25); ctx.stroke();
      }
    }
  } else if (shape === 'castle') {
    // a flag on the left tower, in the sky
    const fx = area.x + area.w * 0.18, top = area.y;
    ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = Math.max(2, s * 0.08);
    ctx.beginPath(); ctx.moveTo(fx, top + s * 0.2); ctx.lineTo(fx, top - s * 0.9); ctx.stroke();
    ctx.fillStyle = '#e4524b';
    const wv = Math.sin(t * 3) * s * 0.08;
    ctx.beginPath(); ctx.moveTo(fx, top - s * 0.9); ctx.lineTo(fx + s * 0.7, top - s * 0.7 + wv); ctx.lineTo(fx, top - s * 0.5); ctx.closePath(); ctx.fill();
  } else if (shape === 'tree') {
    void 0;
  }
  ctx.restore();
}

function paintInFront(ctx: Ctx, shape: ShapeId, area: Box, g: Grid, flap: number, t: number): void {
  const cx = area.x + area.w / 2, s = area.w / g.cols;
  ctx.save();
  ctx.lineCap = 'round';
  if (shape === 'butterfly') {
    // the body down the line, and two feelers
    const bw = Math.max(4, s * 0.24);
    ctx.fillStyle = '#3a2f45';
    roundRectPath(ctx, cx - bw / 2, area.y - s * 0.15, bw, area.h + s * 0.3, bw / 2); ctx.fill();
    ctx.strokeStyle = '#3a2f45'; ctx.lineWidth = Math.max(2, s * 0.08);
    for (const d of [-1, 1]) {
      const ex = cx + d * s * 0.9 * (0.6 + 0.4 * flap), ey = area.y - s * 0.95 + Math.sin(t * 2 + d) * s * 0.05;
      ctx.beginPath(); ctx.moveTo(cx, area.y - s * 0.1); ctx.quadraticCurveTo(cx + d * s * 0.2, ey + s * 0.2, ex, ey); ctx.stroke();
      ctx.fillStyle = '#3a2f45'; ctx.beginPath(); ctx.arc(ex, ey, Math.max(2, s * 0.1), 0, TAU); ctx.fill();
    }
  } else if (shape === 'cat') {
    // whiskers and a nose over the face
    const ny = area.y + area.h * 0.66;
    ctx.fillStyle = '#e88aa0';
    ctx.beginPath(); ctx.moveTo(cx - s * 0.25, ny - s * 0.12); ctx.lineTo(cx + s * 0.25, ny - s * 0.12); ctx.lineTo(cx, ny + s * 0.15); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,50,0.75)'; ctx.lineWidth = Math.max(1.5, s * 0.05);
    for (const d of [-1, 1]) for (const k of [-0.15, 0.1]) {
      ctx.beginPath(); ctx.moveTo(cx + d * s * 0.4 * flap, ny + k * s); ctx.lineTo(cx + d * (area.w / 2 + s * 0.4) * flap, ny + k * s * 2.2); ctx.stroke();
    }
  } else if (shape === 'beetle') {
    ctx.strokeStyle = 'rgba(40,30,50,0.6)'; ctx.lineWidth = Math.max(1.5, s * 0.06);
    ctx.beginPath(); ctx.moveTo(cx, area.y + area.h * 0.3); ctx.lineTo(cx, area.y + area.h); ctx.stroke();
    for (const d of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(cx + d * s * 0.3, area.y + s * 0.05); ctx.quadraticCurveTo(cx + d * s * 0.5, area.y - s * 0.6, cx + d * s * 1.1, area.y - s * 0.7); ctx.stroke();
    }
  }
  ctx.restore();
}

/** A paint pot: a little jar with its colour on top and its pattern on the label. */
export function paintPot(ctx: Ctx, pot: Pot, x: number, y: number, r: number, chosen: boolean, t: number): void {
  ctx.save();
  const lift = chosen ? r * 0.18 : 0;
  ctx.translate(x, y - lift);
  if (chosen) {
    const k = 0.5 + 0.5 * Math.sin(t * 4);
    ctx.fillStyle = hexA('#fff6c8', 0.75);
    ctx.beginPath(); ctx.arc(0, 0, r * (1.18 + 0.05 * k), 0, TAU); ctx.fill();
    ctx.strokeStyle = hexA(pot.dark, 0.9); ctx.lineWidth = Math.max(2.5, r * 0.12);
    ctx.stroke();
  }
  // the jar
  ctx.fillStyle = 'rgba(0,0,0,0.14)';
  ctx.beginPath(); ctx.ellipse(0, r * 0.88 + lift, r * 0.7, r * 0.14, 0, 0, TAU); ctx.fill();
  const jw = r * 1.3, jh = r * 1.45;
  ctx.fillStyle = '#f7f4ff'; ctx.strokeStyle = 'rgba(60,50,90,0.45)'; ctx.lineWidth = Math.max(1, r * 0.06);
  roundRectPath(ctx, -jw / 2, -jh / 2 + r * 0.1, jw, jh, r * 0.3); ctx.fill(); ctx.stroke();
  // the paint, filling it nearly to the brim
  ctx.save();
  roundRectPath(ctx, -jw / 2, -jh / 2 + r * 0.1, jw, jh, r * 0.3); ctx.clip();
  ctx.fillStyle = pot.colour; ctx.fillRect(-jw / 2, -jh / 2 + r * 0.32, jw, jh);
  paintPattern(ctx, pot, -jw / 2, -jh / 2 + r * 0.4, jw);
  ctx.restore();
  // the rim
  ctx.fillStyle = shade(pot.colour, 0.25);
  ctx.beginPath(); ctx.ellipse(0, -jh / 2 + r * 0.3, jw * 0.5, r * 0.16, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

/** The wings of the free-painting butterfly, as a path in its box. */
export function wingsPath(ctx: Ctx, b: Box, variant: number): void {
  const cx = b.x + b.w / 2;
  const up = variant % 2 === 0 ? 0.36 : 0.3;
  // each wing its own closed oval, started on its own rim so no stray line joins them
  const oval = (x: number, y: number, rx: number, ry: number, rot: number): void => {
    ctx.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot));
    ctx.ellipse(x, y, rx, ry, rot, 0, TAU);
    ctx.closePath();
  };
  for (const d of [-1, 1]) {
    oval(cx + d * b.w * 0.25, b.y + b.h * up, b.w * 0.25, b.h * up, d * -0.25);
    oval(cx + d * b.w * 0.2, b.y + b.h * 0.72, b.w * 0.2, b.h * 0.24, d * 0.35);
  }
}

export function paintFreeBody(ctx: Ctx, b: Box, t: number): void {
  const cx = b.x + b.w / 2, s = b.w * 0.05;
  ctx.save();
  ctx.fillStyle = '#3a2f45';
  roundRectPath(ctx, cx - s, b.y + b.h * 0.12, s * 2, b.h * 0.8, s); ctx.fill();
  ctx.strokeStyle = '#3a2f45'; ctx.lineWidth = Math.max(2, s * 0.4); ctx.lineCap = 'round';
  for (const d of [-1, 1]) {
    const ex = cx + d * b.w * 0.14, ey = b.y + Math.sin(t * 2 + d) * s * 0.3;
    ctx.beginPath(); ctx.moveTo(cx, b.y + b.h * 0.14); ctx.quadraticCurveTo(cx + d * s, b.y + b.h * 0.05, ex, ey); ctx.stroke();
    ctx.fillStyle = '#3a2f45'; ctx.beginPath(); ctx.arc(ex, ey, s * 0.6, 0, TAU); ctx.fill();
  }
  // two eyes, so it is somebody
  ctx.fillStyle = '#ffffff';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(cx + d * s * 0.45, b.y + b.h * 0.17, s * 0.35, 0, TAU); ctx.fill(); }
  ctx.restore();
}

export type Icon = 'retry' | 'next' | 'levels' | 'check' | 'butterfly';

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
  } else if (kind === 'levels') {
    const k = s * 0.5, g = s * 0.14;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      roundRectPath(ctx, x + (dx < 0 ? -k - g / 2 : g / 2), y + (dy < 0 ? -k - g / 2 : g / 2), k, k, k * 0.25); ctx.fill();
    }
  } else if (kind === 'check') {
    ctx.lineWidth = s * 0.26;
    ctx.beginPath(); ctx.moveTo(x - s * 0.6, y + s * 0.02); ctx.lineTo(x - s * 0.15, y + s * 0.45); ctx.lineTo(x + s * 0.65, y - s * 0.45); ctx.stroke();
  } else {
    // a butterfly with its wings up, going
    for (const d of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(x + d * s * 0.42, y - s * 0.2, s * 0.42, s * 0.5, d * -0.5, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + d * s * 0.32, y + s * 0.42, s * 0.28, s * 0.3, d * 0.4, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = '#ffffff'; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.ellipse(x, y + s * 0.05, s * 0.1, s * 0.6, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/** A small butterfly for the row at the top: full when that figure is done, an outline when not. */
export function paintMark(ctx: Ctx, x: number, y: number, s: number, done: boolean): void {
  ctx.save();
  if (done) paintIcon(ctx, 'butterfly', x, y, s, '#9b5fc8');
  else {
    ctx.strokeStyle = 'rgba(70,60,110,0.4)'; ctx.lineWidth = Math.max(1.5, s * 0.12);
    for (const d of [-1, 1]) {
      ctx.beginPath(); ctx.ellipse(x + d * s * 0.42, y - s * 0.2, s * 0.42, s * 0.5, d * -0.5, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(x + d * s * 0.32, y + s * 0.42, s * 0.28, s * 0.3, d * 0.4, 0, TAU); ctx.stroke();
    }
  }
  ctx.restore();
}
