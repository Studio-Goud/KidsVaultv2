/**
 * Vormpuzzel - the drawing. Nothing here decides anything; `./model.ts` does that and
 * `./game.ts` says where.
 *
 * The pieces are drawn the way a wooden tangram looks: a flat colour per kind, a lighter edge on
 * the top and a darker one underneath, so two pieces of the same kind are the same colour and a
 * child can see that the two big triangles are twins. The silhouette is a dark slate shape on a
 * sheet of paper; on the levels with lines each place has its own pale outline, and in the
 * simple shape each place is a cut-out hole with a rim in the colour of the piece that goes in it.
 */

import { TAU } from '../../util/math';
import { mix, roundRectPath, shade, type Ctx } from '../../render/look';
import { KINDS, shapeAt, type Kind, type Puzzle, type Slot } from './model';

/** One colour per kind, so twins look like twins. */
export const KIND_COLOUR: Record<Kind, string> = {
  ts: '#f7c548', tm: '#5bbf8a', tl: '#ef6b5b', sq: '#4fa3e0', pa: '#a77bd8',
  sq2: '#4fa3e0', r21: '#f29a4a', r41: '#e8743b', c1: '#ef7fb0', c05: '#f0a6c9',
  cone: '#e8b04a', nose: '#5bbf8a', hull: '#a77bd8',
};

export const SIL = '#4a5670';
const SIL_EDGE = '#2f394f';

/** Trace a kind about (0, 0) at its own size in units, turned by `ang` and mirrored by `sx` (1 or -1, or between while it flips). */
function kindPath(ctx: Ctx, kind: Kind, scale: number): void {
  const d = KINDS[kind];
  ctx.beginPath();
  if (d.r !== undefined) { ctx.arc(0, 0, d.r * scale, 0, TAU); return; }
  const pts = shapeAt(kind, 0, false);
  ctx.moveTo(pts[0].x * scale, pts[0].y * scale);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x * scale, pts[i].y * scale);
  ctx.closePath();
}

export interface PieceLook {
  /** a shadow under it, for a piece in the hand */
  lift?: number;
  /** drawn see-through, for the hand's ghost */
  ghost?: number;
  /** a ring round it, for a piece a hint is about */
  glow?: number;
}

/**
 * One piece at screen (x, y), `scale` pixels to a unit, turned by `ang` radians after a mirror of
 * `flipSign` (-1 mirrored), with `squash` a screen-space mirror for the moment it is being flipped.
 */
export function drawPiece(
  ctx: Ctx, kind: Kind, x: number, y: number, scale: number, ang: number, flipSign: number, colour: string, look: PieceLook = {}, squash = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(squash, 1);
  ctx.rotate(ang);
  ctx.scale(flipSign, 1);
  if (look.ghost !== undefined) ctx.globalAlpha *= look.ghost;
  ctx.lineJoin = 'round';
  if (look.lift) {
    ctx.save();
    ctx.shadowColor = 'rgba(20, 30, 50, 0.35)';
    ctx.shadowBlur = 14 * look.lift;
    ctx.shadowOffsetY = 8 * look.lift;
    kindPath(ctx, kind, scale);
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.restore();
  }
  kindPath(ctx, kind, scale);
  const g = ctx.createLinearGradient(0, -scale, 0, scale);
  g.addColorStop(0, shade(colour, 0.14));
  g.addColorStop(1, shade(colour, -0.1));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = shade(colour, -0.32);
  ctx.lineWidth = Math.max(1.5, scale * 0.045);
  ctx.stroke();
  // a little light along the inside of the edge, which is what makes it read as a wooden piece
  ctx.save();
  kindPath(ctx, kind, scale);
  ctx.clip();
  ctx.translate(-scale * 0.04, -scale * 0.05);
  kindPath(ctx, kind, scale);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = Math.max(1.5, scale * 0.06);
  ctx.stroke();
  ctx.restore();
  if (look.glow) {
    kindPath(ctx, kind, scale);
    ctx.strokeStyle = `rgba(255, 216, 107, ${0.5 + 0.5 * look.glow})`;
    ctx.lineWidth = Math.max(3, scale * 0.09);
    ctx.stroke();
  }
  ctx.restore();
}

/** A place's outline as a path on the screen. */
export function slotPath(ctx: Ctx, s: Slot, ox: number, oy: number, scale: number, grow = 0): void {
  if (!s.pts.length) { ctx.moveTo(ox + (s.x + s.r) * scale + grow, oy + s.y * scale); ctx.arc(ox + s.x * scale, oy + s.y * scale, s.r * scale + grow, 0, TAU); return; }
  // `grow` pushes each corner out from the centre: enough for a glow ring, not geometry
  const pts = s.pts.map(q => {
    const dx = q.x - s.x, dy = q.y - s.y, l = Math.hypot(dx, dy) || 1;
    return { x: ox + q.x * scale + (dx / l) * grow, y: oy + q.y * scale + (dy / l) * grow };
  });
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
}

/** The sheet of paper the silhouette lies on. */
export function drawBoard(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  ctx.save();
  ctx.shadowColor = 'rgba(40, 60, 90, 0.22)';
  ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#fffaf0';
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.restore();
}

/**
 * The silhouette: `holes` in the simple shape (each place a cut-out with a rim in its piece's
 * colour), `lines` with a pale outline round each place, `plain` with only the outside edge.
 * Places already filled are left to the pieces drawn on top.
 */
export function drawSilhouette(ctx: Ctx, slots: Slot[], ox: number, oy: number, scale: number, mode: 'holes' | 'lines' | 'plain'): void {
  ctx.save();
  ctx.lineJoin = 'round';
  if (mode === 'holes') {
    for (const s of slots) {
      ctx.beginPath(); slotPath(ctx, s, ox, oy, scale);
      ctx.fillStyle = '#3d475e'; ctx.fill();
      // the inside of the cut, darker at the top where the sheet's own edge throws a shadow
      ctx.save();
      ctx.beginPath(); slotPath(ctx, s, ox, oy, scale); ctx.clip();
      ctx.beginPath(); slotPath(ctx, s, ox, oy + scale * 0.08, scale);
      ctx.strokeStyle = 'rgba(10,16,30,0.45)'; ctx.lineWidth = scale * 0.16; ctx.stroke();
      ctx.restore();
      ctx.beginPath(); slotPath(ctx, s, ox, oy, scale);
      ctx.strokeStyle = KIND_COLOUR[s.kind]; ctx.lineWidth = Math.max(3, scale * 0.07); ctx.stroke();
    }
    ctx.restore();
    return;
  }
  // the outside edge: every place stroked thick, then every place filled over it, which leaves
  // only the part of the stroke outside the whole shape
  ctx.beginPath();
  for (const s of slots) slotPath(ctx, s, ox, oy, scale);
  ctx.strokeStyle = SIL_EDGE; ctx.lineWidth = Math.max(3, scale * 0.08); ctx.stroke();
  for (const s of slots) {
    ctx.beginPath(); slotPath(ctx, s, ox, oy, scale);
    ctx.fillStyle = SIL; ctx.fill();
    // the same colour round the seams, so two places side by side read as one shape
    ctx.strokeStyle = SIL; ctx.lineWidth = 1.5; ctx.stroke();
  }
  if (mode === 'lines') {
    ctx.beginPath();
    for (const s of slots) slotPath(ctx, s, ox, oy, scale);
    ctx.strokeStyle = 'rgba(255,255,255,0.62)'; ctx.lineWidth = Math.max(1.6, scale * 0.035);
    ctx.setLineDash([scale * 0.12, scale * 0.08]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();
}

/** A place lit up for a moment, as a hint. */
export function drawSlotGlow(ctx: Ctx, s: Slot, ox: number, oy: number, scale: number, k: number, t: number): void {
  const pulse = 0.5 + 0.5 * Math.sin(t * 6);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.globalAlpha = k;
  ctx.beginPath(); slotPath(ctx, s, ox, oy, scale);
  ctx.fillStyle = `rgba(255, 226, 130, ${0.35 + 0.25 * pulse})`; ctx.fill();
  ctx.beginPath(); slotPath(ctx, s, ox, oy, scale, 2 + 3 * pulse);
  ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = Math.max(3, scale * 0.08); ctx.stroke();
  ctx.restore();
}

/**
 * The finished picture's own face: windows, eyes, a nose, apples. `blink` 0..1 closes the eyes.
 * Drawn in units on top of the pieces, inside whatever transform the picture moves with.
 */
export function drawDetails(ctx: Ctx, pz: Puzzle, ox: number, oy: number, scale: number, k: number, blink: number, t: number): void {
  if (k <= 0) return;
  ctx.save();
  ctx.globalAlpha *= k;
  for (const wdw of pz.windows ?? []) {
    const x = ox + wdw.x * scale, y = oy + wdw.y * scale, w = wdw.w * scale, h = wdw.h * scale;
    const lit = wdw.colour ?? mix('#fff3c4', '#ffd36b', 0.5 + 0.5 * Math.sin(t * 2 + wdw.x));
    ctx.fillStyle = lit;
    ctx.strokeStyle = 'rgba(60,40,30,0.45)';
    ctx.lineWidth = Math.max(1.2, scale * 0.03);
    ctx.beginPath();
    if (wdw.round) ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU);
    else ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.18);
    ctx.fill(); ctx.stroke();
  }
  for (const [x, y, r, c] of pz.dots ?? []) {
    ctx.fillStyle = c;
    ctx.beginPath(); ctx.arc(ox + x * scale, oy + y * scale, r * scale, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.arc(ox + (x - r * 0.3) * scale, oy + (y - r * 0.3) * scale, r * 0.35 * scale, 0, TAU); ctx.fill();
  }
  for (const [x, y] of pz.eyes ?? []) {
    const ex = ox + x * scale, ey = oy + y * scale, r = scale * 0.16;
    const open = 1 - blink;
    if (open < 0.15) {
      ctx.strokeStyle = '#1d2433'; ctx.lineWidth = Math.max(1.5, r * 0.35); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(ex, ey - r * 0.2, r * 0.8, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
      continue;
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(ex, ey, r, r * open, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1d2433';
    ctx.beginPath(); ctx.ellipse(ex, ey + r * 0.1, r * 0.55, r * 0.55 * open, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(ex - r * 0.2, ey - r * 0.12 * open, r * 0.18, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- small pictures for buttons

/** A round arrow: turn. */
export function iconTurn(ctx: Ctx, x: number, y: number, r: number, colour: string, width?: number): void {
  ctx.save();
  ctx.strokeStyle = colour; ctx.fillStyle = colour;
  ctx.lineWidth = width ?? Math.max(2, r * 0.28); ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(x, y, r, -Math.PI * 0.85, Math.PI * 0.45); ctx.stroke();
  // the head points along the circle, the way it turns: clockwise, like the piece
  const a = Math.PI * 0.45, ex = x + Math.cos(a) * r, ey = y + Math.sin(a) * r;
  const tx = -Math.sin(a), ty = Math.cos(a), nx = Math.cos(a), ny = Math.sin(a);
  const s = r * 0.7;
  ctx.beginPath();
  ctx.moveTo(ex + tx * s * 0.75, ey + ty * s * 0.75);
  ctx.lineTo(ex + nx * s * 0.6, ey + ny * s * 0.6);
  ctx.lineTo(ex - nx * s * 0.6, ey - ny * s * 0.6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** Two halves of a triangle either side of a dashed line: mirror. */
export function iconMirror(ctx: Ctx, x: number, y: number, r: number, colour: string): void {
  ctx.save();
  ctx.fillStyle = colour; ctx.strokeStyle = colour;
  ctx.beginPath(); ctx.moveTo(x - r * 0.18, y - r * 0.8); ctx.lineTo(x - r * 0.18, y + r * 0.7); ctx.lineTo(x - r * 1.0, y + r * 0.7); ctx.closePath(); ctx.fill();
  ctx.globalAlpha *= 0.45;
  ctx.beginPath(); ctx.moveTo(x + r * 0.18, y - r * 0.8); ctx.lineTo(x + r * 0.18, y + r * 0.7); ctx.lineTo(x + r * 1.0, y + r * 0.7); ctx.closePath(); ctx.fill();
  ctx.globalAlpha /= 0.45;
  ctx.lineWidth = Math.max(1.5, r * 0.14); ctx.setLineDash([r * 0.22, r * 0.18]);
  ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x, y + r); ctx.stroke();
  ctx.restore();
}

/** Two arrows chasing each other: once more. */
export function iconAgain(ctx: Ctx, x: number, y: number, r: number, colour: string): void {
  iconTurn(ctx, x, y, r, colour);
}

/** An arrow to the right: next. */
export function iconNext(ctx: Ctx, x: number, y: number, r: number, colour: string): void {
  ctx.save();
  ctx.strokeStyle = colour; ctx.lineWidth = Math.max(2.5, r * 0.32); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x + r * 0.8, y); ctx.moveTo(x + r * 0.15, y - r * 0.7); ctx.lineTo(x + r * 0.85, y); ctx.lineTo(x + r * 0.15, y + r * 0.7); ctx.stroke();
  ctx.restore();
}

/** Four little squares: all levels. */
export function iconGrid(ctx: Ctx, x: number, y: number, r: number, colour: string): void {
  ctx.save();
  ctx.fillStyle = colour;
  const s = r * 0.82, g = r * 0.22;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    ctx.beginPath(); ctx.roundRect(x + (dx < 0 ? -s - g / 2 : g / 2), y + (dy < 0 ? -s - g / 2 : g / 2), s, s, s * 0.25); ctx.fill();
  }
  ctx.restore();
}

/** A padlock. */
export function iconLock(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(20, 30, 50, 0.72)';
  ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.strokeStyle = 'rgba(43,33,64,0.8)'; ctx.lineWidth = Math.max(1.5, r * 0.2);
  ctx.beginPath(); ctx.arc(x, y - r * 0.35, r * 0.55, Math.PI, 0); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(x - r * 0.8, y - r * 0.35, r * 1.6, r * 1.2, r * 0.25); ctx.fill(); ctx.stroke();
  ctx.restore();
}

/** The soft blue room behind it all. */
export function drawRoom(ctx: Ctx, w: number, h: number, x0: number, y0: number, fw: number, fh: number): void {
  const g = ctx.createLinearGradient(0, y0, 0, y0 + fh);
  g.addColorStop(0, '#bfe3f5'); g.addColorStop(1, '#e8f4ec');
  ctx.fillStyle = g;
  ctx.fillRect(x0, y0, fw, fh);
  void w; void h;
}
