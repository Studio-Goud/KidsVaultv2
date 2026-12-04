/**
 * Opruimen: everything drawn, in code. A wooden playroom floor with a rug, the toys on it and the
 * boxes they go in. Shapes only: no picture files (CLAUDE.md).
 *
 * A box is told apart by a round badge on its front and, for colours, by its own paint, because a
 * child who cannot read has to be able to see which box is which from across the room.
 */

import { contactShadow, hexA, roundRectPath, shade, starPath } from '../../render/look';
import { art, PAINT, SMALL, type ArtId, type ColourId, type Mark } from './model';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** The floor: planks all over, and a rug where the toys lie. `rug` is the rectangle of the floor area. */
export function paintFloor(ctx: Ctx, w: number, h: number, rug: { x: number; y: number; w: number; h: number }): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#f1cf9a'); g.addColorStop(1, '#e2b676');
  ctx.fillStyle = g; ctx.fillRect(-200, -200, w + 400, h + 400);
  ctx.strokeStyle = 'rgba(120,70,20,0.13)'; ctx.lineWidth = 2;
  const plank = Math.max(40, h / 12);
  for (let y = -((plank * 2) | 0); y < h + plank; y += plank) { ctx.beginPath(); ctx.moveTo(-200, y); ctx.lineTo(w + 200, y); ctx.stroke(); }
  // the rug
  ctx.save();
  ctx.shadowColor = 'rgba(80,40,10,0.25)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#7fc6c9';
  roundRectPath(ctx, rug.x, rug.y, rug.w, rug.h, Math.min(rug.w, rug.h) * 0.14); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]);
  roundRectPath(ctx, rug.x + 9, rug.y + 9, rug.w - 18, rug.h - 18, Math.min(rug.w, rug.h) * 0.11); ctx.stroke();
  ctx.setLineDash([]);
}

// ---------------------------------------------------------------- toys

/** A toy, centred on (x, y), about `s` across when big. `big` false draws it at `SMALL` of that. */
export function paintToy(ctx: Ctx, id: ArtId, colour: ColourId, big: boolean, x: number, y: number, s: number, shadow = true): void {
  const a = art(id);
  const k = big ? 1 : SMALL;
  const r = (s * k) / 2;
  const c = PAINT[colour];
  if (shadow) contactShadow(ctx, x, y + r * 0.92, r * 0.8, r * 0.2, 0.28);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, r * 0.07);
  ctx.strokeStyle = shade(c, -0.45);
  const body = (col: string): void => { ctx.fillStyle = col; ctx.fill(); ctx.stroke(); };
  const shine = (px: number, py: number, rr: number): void => { ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.beginPath(); ctx.ellipse(px, py, rr, rr * 0.6, -0.6, 0, TAU); ctx.fill(); };
  const eye = (px: number, py: number, rr: number): void => {
    ctx.fillStyle = '#2b1b10'; ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px + rr * 0.3, py - rr * 0.3, rr * 0.35, 0, TAU); ctx.fill();
  };
  switch (id) {
    case 'ball':
      ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); body(c);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = r * 0.14;
      ctx.beginPath(); ctx.arc(0, 0, r * 0.7, -0.4, 1.9); ctx.stroke();
      shine(-r * 0.4, -r * 0.45, r * 0.22);
      break;
    case 'block':
      roundRectPath(ctx, -r * 0.82, -r * 0.82, r * 1.64, r * 1.64, r * 0.2); body(c);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (const [dx, dy] of [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]]) { ctx.beginPath(); ctx.arc(dx * r, dy * r, r * 0.12, 0, TAU); ctx.fill(); }
      shine(-r * 0.5, -r * 0.55, r * 0.18);
      break;
    case 'roof':
      ctx.beginPath(); ctx.moveTo(0, -r * 0.95); ctx.lineTo(r * 0.98, r * 0.78); ctx.lineTo(-r * 0.98, r * 0.78); ctx.closePath(); body(c);
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.beginPath(); ctx.arc(0, r * 0.2, r * 0.16, 0, TAU); ctx.fill();
      shine(-r * 0.25, -r * 0.2, r * 0.14);
      break;
    case 'star':
      starPath(ctx, 0, r * 0.05, r * 1.05); body(c);
      shine(-r * 0.22, -r * 0.3, r * 0.16);
      break;
    case 'cat': {
      const fur = '#e9a24f';
      ctx.strokeStyle = shade(fur, -0.5);
      for (const sx of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sx * r * 0.28, -r * 0.5); ctx.lineTo(sx * r * 0.82, -r * 0.98); ctx.lineTo(sx * r * 0.78, -r * 0.2); ctx.closePath(); body(fur); }
      ctx.beginPath(); ctx.ellipse(0, r * 0.05, r * 0.95, r * 0.82, 0, 0, TAU); body(fur);
      eye(-r * 0.36, -r * 0.1, r * 0.11); eye(r * 0.36, -r * 0.1, r * 0.11);
      ctx.fillStyle = '#e0707a'; ctx.beginPath(); ctx.moveTo(-r * 0.1, r * 0.16); ctx.lineTo(r * 0.1, r * 0.16); ctx.lineTo(0, r * 0.28); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = shade(fur, -0.5); ctx.lineWidth = r * 0.04;
      for (const sx of [-1, 1]) for (const dy of [0.2, 0.34]) { ctx.beginPath(); ctx.moveTo(sx * r * 0.3, r * dy); ctx.lineTo(sx * r * 0.85, r * (dy - 0.08 + (dy - 0.27))); ctx.stroke(); }
      break;
    }
    case 'duck':
      ctx.beginPath(); ctx.ellipse(-r * 0.05, r * 0.3, r * 0.92, r * 0.62, 0, 0, TAU); body(c);
      ctx.beginPath(); ctx.arc(r * 0.35, -r * 0.4, r * 0.48, 0, TAU); body(c);
      ctx.fillStyle = '#f08a2c'; ctx.strokeStyle = shade('#f08a2c', -0.4);
      ctx.beginPath(); ctx.ellipse(r * 0.86, -r * 0.34, r * 0.3, r * 0.16, 0, 0, TAU); body('#f08a2c');
      eye(r * 0.42, -r * 0.5, r * 0.09);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = r * 0.08;
      ctx.beginPath(); ctx.arc(-r * 0.15, r * 0.3, r * 0.4, 3.4, 5.2); ctx.stroke();
      break;
    case 'fish':
      ctx.beginPath(); ctx.moveTo(r * 0.55, 0); ctx.lineTo(r * 1.05, -r * 0.5); ctx.lineTo(r * 1.05, r * 0.5); ctx.closePath(); body(shade(PAINT.blue, 0.1));
      ctx.beginPath(); ctx.ellipse(-r * 0.2, 0, r * 0.85, r * 0.55, 0, 0, TAU); body(PAINT.blue);
      eye(-r * 0.62, -r * 0.12, r * 0.1);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = r * 0.07;
      ctx.beginPath(); ctx.arc(-r * 0.05, 0, r * 0.35, -0.9, 0.9); ctx.stroke();
      break;
    case 'car':
      roundRectPath(ctx, -r * 0.5, -r * 0.62, r * 1.0, r * 0.6, r * 0.2); body(shade(c, 0.1));
      ctx.fillStyle = '#d7efff'; roundRectPath(ctx, -r * 0.34, -r * 0.5, r * 0.68, r * 0.36, r * 0.1); ctx.fill();
      roundRectPath(ctx, -r * 1.0, -r * 0.1, r * 2.0, r * 0.62, r * 0.22); body(c);
      for (const sx of [-1, 1]) { ctx.fillStyle = '#3a3330'; ctx.beginPath(); ctx.arc(sx * r * 0.55, r * 0.52, r * 0.25, 0, TAU); ctx.fill(); ctx.fillStyle = '#ddd'; ctx.beginPath(); ctx.arc(sx * r * 0.55, r * 0.52, r * 0.1, 0, TAU); ctx.fill(); }
      break;
    case 'boat':
      ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.moveTo(0, -r * 0.95); ctx.lineTo(r * 0.7, r * 0.2); ctx.lineTo(0, r * 0.2); ctx.closePath(); body('#fffaf0');
      ctx.beginPath(); ctx.moveTo(-r * 0.12, -r * 0.7); ctx.lineTo(-r * 0.12, r * 0.2); ctx.lineTo(-r * 0.6, r * 0.2); ctx.closePath(); body('#fff1d6');
      ctx.beginPath(); ctx.moveTo(-r * 1.0, r * 0.2); ctx.lineTo(r * 1.0, r * 0.2); ctx.lineTo(r * 0.7, r * 0.78); ctx.lineTo(-r * 0.7, r * 0.78); ctx.closePath(); body(c);
      break;
    case 'plane':
      ctx.beginPath(); ctx.moveTo(-r * 0.3, 0); ctx.lineTo(-r * 0.7, -r * 0.7); ctx.lineTo(-r * 0.45, -r * 0.7); ctx.lineTo(r * 0.2, 0); ctx.closePath(); body(shade(c, -0.12));
      ctx.beginPath(); ctx.moveTo(-r * 0.9, 0); ctx.lineTo(-r * 1.05, -r * 0.5); ctx.lineTo(-r * 0.8, -r * 0.5); ctx.lineTo(-r * 0.55, 0); ctx.closePath(); body(shade(c, -0.12));
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.0, r * 0.3, 0, 0, TAU); body(c);
      ctx.fillStyle = '#d7efff'; ctx.beginPath(); ctx.ellipse(r * 0.45, -r * 0.06, r * 0.2, r * 0.12, 0, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-r * 0.25, r * 0.1); ctx.lineTo(-r * 0.75, r * 0.7); ctx.lineTo(-r * 0.5, r * 0.7); ctx.lineTo(r * 0.2, r * 0.1); ctx.closePath(); body(c);
      break;
    case 'apple':
      ctx.beginPath(); ctx.arc(-r * 0.3, r * 0.1, r * 0.66, 0, TAU); ctx.arc(r * 0.3, r * 0.1, r * 0.66, 0, TAU); ctx.fillStyle = PAINT.red; ctx.fill();
      ctx.beginPath(); ctx.arc(0, r * 0.15, r * 0.88, 0, TAU); body(PAINT.red);
      ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = r * 0.1; ctx.beginPath(); ctx.moveTo(0, -r * 0.6); ctx.lineTo(r * 0.1, -r * 0.95); ctx.stroke();
      ctx.fillStyle = '#4fa03a'; ctx.beginPath(); ctx.ellipse(r * 0.35, -r * 0.78, r * 0.3, r * 0.14, -0.5, 0, TAU); ctx.fill();
      shine(-r * 0.4, -r * 0.2, r * 0.2);
      break;
    case 'banana':
      ctx.beginPath(); ctx.moveTo(-r * 0.95, -r * 0.1); ctx.quadraticCurveTo(-r * 0.2, r * 1.05, r * 0.95, -r * 0.65);
      ctx.quadraticCurveTo(r * 0.3, r * 0.45, -r * 0.95, -r * 0.1); ctx.closePath(); body(PAINT.yellow);
      ctx.fillStyle = '#6b4a2a'; ctx.beginPath(); ctx.arc(r * 0.95, -r * 0.65, r * 0.09, 0, TAU); ctx.fill();
      break;
    case 'carrot':
      ctx.fillStyle = '#4fa03a'; ctx.strokeStyle = '#2f7020';
      for (const a2 of [-0.6, 0, 0.6]) { ctx.save(); ctx.translate(-r * 0.55, -r * 0.55); ctx.rotate(-Math.PI * 0.75 + a2); ctx.beginPath(); ctx.ellipse(r * 0.4, 0, r * 0.4, r * 0.13, 0, 0, TAU); body('#4fa03a'); ctx.restore(); }
      ctx.beginPath(); ctx.moveTo(-r * 0.7, -r * 0.7); ctx.lineTo(r * 0.95, r * 0.75); ctx.lineTo(r * 0.75, r * 0.95); ctx.lineTo(-r * 0.95, -r * 0.5); ctx.closePath(); body('#f08a2c');
      break;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- boxes

const WOOD = '#c98c50';
export const boxBody = (m: Mark): string => (m.colour ? PAINT[m.colour] : WOOD);

/** The back of a box and the dark opening of it, seen a little from above. (x, y) is the top left. */
export function paintBoxBack(ctx: Ctx, x: number, y: number, w: number, h: number, m: Mark): void {
  const c = boxBody(m);
  ctx.save();
  ctx.fillStyle = shade(c, -0.25);
  roundRectPath(ctx, x, y, w, h * 0.5, h * 0.12); ctx.fill();
  ctx.fillStyle = shade(c, -0.55);
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.3, w * 0.44, h * 0.2, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

/** The front of a box with its badge. Drawn after whatever is inside, so the toys sink behind it. */
export function paintBoxFront(ctx: Ctx, x: number, y: number, w: number, h: number, m: Mark): void {
  const c = boxBody(m);
  const top = y + h * 0.3;
  ctx.save();
  ctx.shadowColor = 'rgba(60,30,5,0.3)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3;
  const g = ctx.createLinearGradient(0, top, 0, y + h);
  g.addColorStop(0, shade(c, 0.12)); g.addColorStop(1, shade(c, -0.12));
  ctx.fillStyle = g;
  roundRectPath(ctx, x, top, w, y + h - top, h * 0.14); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = shade(c, -0.4); ctx.lineWidth = Math.max(2, h * 0.025);
  roundRectPath(ctx, x, top, w, y + h - top, h * 0.14); ctx.stroke();
  // the rim
  ctx.fillStyle = shade(c, 0.22);
  roundRectPath(ctx, x - w * 0.02, top - h * 0.03, w * 1.04, h * 0.1, h * 0.05); ctx.fill();
  ctx.stroke();
  paintMark(ctx, m, x + w / 2, top + (y + h - top) * 0.56, Math.min(w * 0.3, (y + h - top) * 0.36));
}

/** The picture that says which box this is: a badge with the colour, the shape, the kind or the size on it. */
export function paintMark(ctx: Ctx, m: Mark, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = 'rgba(90,50,20,0.55)'; ctx.lineWidth = Math.max(1.5, r * 0.08);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill(); ctx.stroke();
  const ink = '#6a4a2a';
  if (m.shape) {
    ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineJoin = 'round';
    const q = r * 0.62;
    ctx.beginPath();
    if (m.shape === 'circle') ctx.arc(cx, cy, q, 0, TAU);
    else if (m.shape === 'square') ctx.rect(cx - q * 0.9, cy - q * 0.9, q * 1.8, q * 1.8);
    else if (m.shape === 'triangle') { ctx.moveTo(cx, cy - q * 1.05); ctx.lineTo(cx + q * 1.1, cy + q * 0.85); ctx.lineTo(cx - q * 1.1, cy + q * 0.85); ctx.closePath(); }
    else starPath(ctx, cx, cy + q * 0.05, q * 1.15);
    ctx.fill();
  } else if (m.kind) {
    const rep: ArtId = m.kind === 'animal' ? 'cat' : m.kind === 'vehicle' ? 'car' : 'apple';
    paintToy(ctx, rep, 'red', true, cx, cy, r * 1.45, false);
  } else {
    // a disc of the colour, or a plain one; big or small when size is part of it
    const full = r * 0.72;
    const rr = m.big === undefined ? full : m.big ? full : full * 0.34;
    ctx.fillStyle = m.colour ? PAINT[m.colour] : ink;
    ctx.strokeStyle = m.colour ? shade(PAINT[m.colour], -0.4) : ink;
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, TAU); ctx.fill(); ctx.stroke();
    if (m.big !== undefined) {
      // the faint ring of the big one around the small one, so "small" reads as small and not as "nothing"
      ctx.strokeStyle = 'rgba(90,50,20,0.28)'; ctx.setLineDash([4, 4]); ctx.lineWidth = Math.max(1, r * 0.05);
      ctx.beginPath(); ctx.arc(cx, cy, full, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  ctx.restore();
}

/** A soft ring of light round something, for the selected toy and the box a toy hovers over. */
export function paintGlow(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number): void {
  ctx.save();
  ctx.strokeStyle = hexA('#ffe28a', a); ctx.lineWidth = Math.max(3, rx * 0.08);
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}
