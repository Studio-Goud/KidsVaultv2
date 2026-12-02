/**
 * The drawing of Zoek de twee: the cards, their backs, and every picture on them, all in code.
 *
 * The animals are Kiekeboe's (`kiekeboe/critters.ts`), reused rather than drawn again, so the two
 * games for the youngest share one family of faces. A young animal is the same animal, small and
 * low on the card: "big and small of the same" is the whole of what a child needs to see. Fruit,
 * vehicles and food are drawn here in the same way: one colour, one unmistakable feature, a dark
 * rim, readable at the size of a thumb.
 */

import { roundRectPath, shade, type Ctx } from '../../render/look';
import { paintAnimal } from '../kiekeboe/critters';
import type { AnimalId } from '../kiekeboe/model';
import { faceKind, faceName, type Face } from './model';

const TAU = Math.PI * 2;

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0, rim = 0.08): void {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  ctx.fillStyle = fill; ctx.fill();
  if (rim > 0) { ctx.lineWidth = Math.max(1, Math.min(rx, ry) * rim * 2); ctx.strokeStyle = shade(fill, -0.3); ctx.stroke(); }
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, lw: number): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill; ctx.fill();
  ctx.lineWidth = lw; ctx.strokeStyle = shade(fill, -0.3); ctx.stroke();
}

function leaf(ctx: Ctx, x: number, y: number, s: number, rot: number): void { ell(ctx, x, y, s, s * 0.45, '#5fb84e', rot); }

/** One picture, centred on (x, y), fitting in a circle of radius R. */
export function paintFace(ctx: Ctx, face: Face, x: number, y: number, R: number, t: number, seed: number): void {
  const kind = faceKind(face), name = faceName(face);
  const lw = Math.max(1.2, R * 0.06);
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (kind === 'a') paintAnimal(ctx, name as AnimalId, x, y - R * 0.2, R * 0.8, t, seed);
  else if (kind === 'b') paintAnimal(ctx, name as AnimalId, x, y + R * 0.35, R * 0.45, t, seed);
  else if (kind === 'f') paintFruit(ctx, name, x, y, R, lw);
  else if (kind === 'v') paintVehicle(ctx, name, x, y, R, lw);
  else paintFood(ctx, name, x, y, R, lw, t);
  ctx.restore();
}

function paintFruit(ctx: Ctx, name: string, x: number, y: number, R: number, lw: number): void {
  const stalk = (sx: number, sy: number, len: number): void => {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = lw * 1.3;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(sx + len * 0.2, sy - len * 0.6, sx + len * 0.35, sy - len); ctx.stroke();
  };
  switch (name) {
    case 'apple':
      stalk(x, y - R * 0.45, R * 0.3); leaf(ctx, x + R * 0.22, y - R * 0.62, R * 0.2, -0.5);
      ell(ctx, x - R * 0.2, y, R * 0.42, R * 0.48, '#e4463d'); ell(ctx, x + R * 0.2, y, R * 0.42, R * 0.48, '#e4463d');
      ell(ctx, x, y + R * 0.02, R * 0.4, R * 0.44, '#e4463d', 0, 0);
      ell(ctx, x - R * 0.25, y - R * 0.18, R * 0.1, R * 0.16, 'rgba(255,255,255,0.5)', 0.4, 0);
      break;
    case 'banana': {
      ctx.beginPath();
      ctx.moveTo(x - R * 0.62, y - R * 0.38);
      ctx.quadraticCurveTo(x - R * 0.45, y + R * 0.58, x + R * 0.62, y + R * 0.2);
      ctx.quadraticCurveTo(x - R * 0.1, y + R * 0.2, x - R * 0.48, y - R * 0.44);
      ctx.closePath();
      ctx.fillStyle = '#ffd84a'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = '#b8902a'; ctx.stroke();
      ell(ctx, x - R * 0.56, y - R * 0.44, R * 0.07, R * 0.07, '#6b4b2a', 0, 0);
      break;
    }
    case 'pear':
      stalk(x, y - R * 0.55, R * 0.25);
      ell(ctx, x, y + R * 0.2, R * 0.42, R * 0.4, '#a9d158');
      ell(ctx, x, y - R * 0.22, R * 0.25, R * 0.3, '#a9d158', 0, 0);
      ctx.strokeStyle = shade('#a9d158', -0.3); ctx.lineWidth = lw;
      ctx.beginPath(); ctx.ellipse(x, y - R * 0.22, R * 0.25, R * 0.3, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
      break;
    case 'cherry':
      ctx.strokeStyle = '#5d8a2e'; ctx.lineWidth = lw * 1.2;
      ctx.beginPath(); ctx.moveTo(x - R * 0.32, y + R * 0.15); ctx.quadraticCurveTo(x - R * 0.1, y - R * 0.3, x + R * 0.08, y - R * 0.6); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + R * 0.3, y + R * 0.2); ctx.quadraticCurveTo(x + R * 0.2, y - R * 0.2, x + R * 0.08, y - R * 0.6); ctx.stroke();
      leaf(ctx, x + R * 0.28, y - R * 0.58, R * 0.2, 0.3);
      ell(ctx, x - R * 0.32, y + R * 0.32, R * 0.27, R * 0.27, '#c8213a'); ell(ctx, x + R * 0.3, y + R * 0.38, R * 0.27, R * 0.27, '#c8213a');
      break;
    case 'strawberry':
      ctx.beginPath();
      ctx.moveTo(x - R * 0.5, y - R * 0.25);
      ctx.quadraticCurveTo(x - R * 0.48, y + R * 0.4, x, y + R * 0.62);
      ctx.quadraticCurveTo(x + R * 0.48, y + R * 0.4, x + R * 0.5, y - R * 0.25);
      ctx.quadraticCurveTo(x, y - R * 0.45, x - R * 0.5, y - R * 0.25);
      ctx.fillStyle = '#ec3f4f'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = '#a3222e'; ctx.stroke();
      ctx.fillStyle = '#ffe38a';
      for (const [dx, dy] of [[-0.25, -0.05], [0.1, -0.1], [0.3, 0.05], [-0.1, 0.18], [0.12, 0.3], [-0.28, 0.25], [0, 0.45]]) {
        ctx.beginPath(); ctx.ellipse(x + dx * R, y + dy * R, R * 0.035, R * 0.055, 0, 0, TAU); ctx.fill();
      }
      for (let k = -2; k <= 2; k++) leaf(ctx, x + k * R * 0.14, y - R * 0.34, R * 0.16, k * 0.5 + (k < 0 ? Math.PI : 0) * 0);
      break;
    default: // orange
      ell(ctx, x, y + R * 0.05, R * 0.5, R * 0.5, '#f79a2a');
      ell(ctx, x, y - R * 0.42, R * 0.05, R * 0.05, '#7a5230', 0, 0);
      leaf(ctx, x + R * 0.16, y - R * 0.5, R * 0.18, -0.3);
      ell(ctx, x - R * 0.2, y - R * 0.12, R * 0.1, R * 0.14, 'rgba(255,255,255,0.45)', 0.4, 0);
  }
}

function wheel(ctx: Ctx, x: number, y: number, r: number): void {
  ell(ctx, x, y, r, r, '#2e2a33', 0, 0);
  ell(ctx, x, y, r * 0.45, r * 0.45, '#c9c4cf', 0, 0);
}

function paintVehicle(ctx: Ctx, name: string, x: number, y: number, R: number, lw: number): void {
  switch (name) {
    case 'car':
      box(ctx, x - R * 0.62, y - R * 0.05, R * 1.24, R * 0.38, R * 0.12, '#e5493f', lw);
      box(ctx, x - R * 0.34, y - R * 0.36, R * 0.62, R * 0.36, R * 0.12, '#e5493f', lw);
      box(ctx, x - R * 0.26, y - R * 0.3, R * 0.22, R * 0.22, R * 0.05, '#bfe6f7', lw * 0.6);
      box(ctx, x + R * 0.0, y - R * 0.3, R * 0.2, R * 0.22, R * 0.05, '#bfe6f7', lw * 0.6);
      wheel(ctx, x - R * 0.35, y + R * 0.34, R * 0.17); wheel(ctx, x + R * 0.35, y + R * 0.34, R * 0.17);
      break;
    case 'bus':
      box(ctx, x - R * 0.68, y - R * 0.42, R * 1.36, R * 0.74, R * 0.12, '#f6c02c', lw);
      for (let k = 0; k < 4; k++) box(ctx, x - R * 0.58 + k * R * 0.3, y - R * 0.32, R * 0.22, R * 0.22, R * 0.04, '#bfe6f7', lw * 0.6);
      wheel(ctx, x - R * 0.4, y + R * 0.34, R * 0.16); wheel(ctx, x + R * 0.4, y + R * 0.34, R * 0.16);
      break;
    case 'boat':
      ctx.fillStyle = '#7cc6ef'; ctx.fillRect(x - R * 0.75, y + R * 0.35, R * 1.5, R * 0.22);
      ctx.beginPath(); ctx.moveTo(x - R * 0.68, y + R * 0.08); ctx.lineTo(x + R * 0.68, y + R * 0.08); ctx.lineTo(x + R * 0.45, y + R * 0.42); ctx.lineTo(x - R * 0.45, y + R * 0.42); ctx.closePath();
      ctx.fillStyle = '#9c5b35'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = shade('#9c5b35', -0.3); ctx.stroke();
      ctx.strokeStyle = '#6b4b2a'; ctx.beginPath(); ctx.moveTo(x, y + R * 0.08); ctx.lineTo(x, y - R * 0.62); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + R * 0.04, y - R * 0.58); ctx.lineTo(x + R * 0.5, y - R * 0.02); ctx.lineTo(x + R * 0.04, y - R * 0.02); ctx.closePath();
      ctx.fillStyle = '#fdfbf6'; ctx.fill(); ctx.strokeStyle = '#b9b2a6'; ctx.stroke();
      break;
    case 'plane':
      ell(ctx, x, y, R * 0.68, R * 0.17, '#e9eef5');
      ctx.beginPath(); ctx.moveTo(x - R * 0.05, y); ctx.lineTo(x - R * 0.3, y + R * 0.5); ctx.lineTo(x - R * 0.12, y + R * 0.5); ctx.lineTo(x + R * 0.2, y); ctx.closePath();
      ctx.fillStyle = '#4c8fd6'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = shade('#4c8fd6', -0.3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - R * 0.5, y - R * 0.05); ctx.lineTo(x - R * 0.66, y - R * 0.42); ctx.lineTo(x - R * 0.52, y - R * 0.42); ctx.lineTo(x - R * 0.36, y - R * 0.08); ctx.closePath();
      ctx.fill(); ctx.stroke();
      for (let k = 0; k < 3; k++) ell(ctx, x + R * 0.12 + k * R * 0.14, y - R * 0.03, R * 0.04, R * 0.04, '#4c8fd6', 0, 0);
      break;
    case 'train':
      box(ctx, x - R * 0.62, y - R * 0.1, R * 0.86, R * 0.4, R * 0.06, '#3f8f5a', lw);
      box(ctx, x + R * 0.12, y - R * 0.48, R * 0.5, R * 0.78, R * 0.06, '#3f8f5a', lw);
      box(ctx, x + R * 0.22, y - R * 0.38, R * 0.3, R * 0.24, R * 0.04, '#bfe6f7', lw * 0.6);
      box(ctx, x - R * 0.48, y - R * 0.38, R * 0.18, R * 0.28, R * 0.03, '#2e2a33', lw * 0.6);
      wheel(ctx, x - R * 0.4, y + R * 0.36, R * 0.15); wheel(ctx, x - R * 0.05, y + R * 0.36, R * 0.15); wheel(ctx, x + R * 0.38, y + R * 0.36, R * 0.15);
      break;
    default: { // bike
      const wr = R * 0.28;
      ctx.lineWidth = lw * 1.4; ctx.strokeStyle = '#2e2a33';
      ctx.beginPath(); ctx.arc(x - R * 0.4, y + R * 0.2, wr, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.arc(x + R * 0.4, y + R * 0.2, wr, 0, TAU); ctx.stroke();
      ctx.strokeStyle = '#2f7fd0'; ctx.lineWidth = lw * 1.6;
      ctx.beginPath();
      ctx.moveTo(x - R * 0.4, y + R * 0.2); ctx.lineTo(x - R * 0.05, y + R * 0.2); ctx.lineTo(x + R * 0.22, y - R * 0.2); ctx.lineTo(x - R * 0.2, y - R * 0.2); ctx.closePath();
      ctx.moveTo(x - R * 0.05, y + R * 0.2); ctx.lineTo(x - R * 0.24, y - R * 0.3);
      ctx.moveTo(x + R * 0.4, y + R * 0.2); ctx.lineTo(x + R * 0.18, y - R * 0.4);
      ctx.stroke();
      box(ctx, x - R * 0.36, y - R * 0.38, R * 0.24, R * 0.08, R * 0.04, '#3a2a2a', lw * 0.5);
      ctx.strokeStyle = '#3a2a2a'; ctx.beginPath(); ctx.moveTo(x + R * 0.1, y - R * 0.42); ctx.lineTo(x + R * 0.28, y - R * 0.42); ctx.stroke();
    }
  }
}

function paintFood(ctx: Ctx, name: string, x: number, y: number, R: number, lw: number, t: number): void {
  switch (name) {
    case 'fish':
      ctx.beginPath(); ctx.moveTo(x + R * 0.25, y); ctx.lineTo(x + R * 0.65, y - R * 0.3); ctx.lineTo(x + R * 0.65, y + R * 0.3); ctx.closePath();
      ctx.fillStyle = '#5aa7e0'; ctx.fill(); ctx.lineWidth = lw; ctx.strokeStyle = shade('#5aa7e0', -0.3); ctx.stroke();
      ell(ctx, x - R * 0.1, y, R * 0.48, R * 0.3, '#5aa7e0');
      ell(ctx, x - R * 0.36, y - R * 0.06, R * 0.06, R * 0.06, '#1f2430', 0, 0);
      break;
    case 'bone': {
      const c = '#f6efdc';
      ell(ctx, x - R * 0.5, y - R * 0.14, R * 0.15, R * 0.15, c); ell(ctx, x - R * 0.5, y + R * 0.14, R * 0.15, R * 0.15, c);
      ell(ctx, x + R * 0.5, y - R * 0.14, R * 0.15, R * 0.15, c); ell(ctx, x + R * 0.5, y + R * 0.14, R * 0.15, R * 0.15, c);
      box(ctx, x - R * 0.5, y - R * 0.12, R, R * 0.24, R * 0.08, c, lw);
      ell(ctx, x - R * 0.5, y - R * 0.14, R * 0.13, R * 0.13, c, 0, 0); ell(ctx, x - R * 0.5, y + R * 0.14, R * 0.13, R * 0.13, c, 0, 0);
      ell(ctx, x + R * 0.5, y - R * 0.14, R * 0.13, R * 0.13, c, 0, 0); ell(ctx, x + R * 0.5, y + R * 0.14, R * 0.13, R * 0.13, c, 0, 0);
      break;
    }
    case 'fly': {
      const flap = Math.sin(t * 30) * 0.25;
      ell(ctx, x - R * 0.22, y - R * 0.22, R * 0.28, R * 0.16, 'rgba(210,235,250,0.85)', -0.6 + flap, 0.05);
      ell(ctx, x + R * 0.22, y - R * 0.22, R * 0.28, R * 0.16, 'rgba(210,235,250,0.85)', 0.6 - flap, 0.05);
      ell(ctx, x, y + R * 0.05, R * 0.2, R * 0.3, '#3b3f4a');
      ell(ctx, x - R * 0.09, y - R * 0.2, R * 0.08, R * 0.08, '#c8344a', 0, 0); ell(ctx, x + R * 0.09, y - R * 0.2, R * 0.08, R * 0.08, '#c8344a', 0, 0);
      break;
    }
    case 'mouse':
      ctx.strokeStyle = '#d99aa0'; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(x + R * 0.42, y + R * 0.2); ctx.quadraticCurveTo(x + R * 0.75, y + R * 0.1, x + R * 0.66, y - R * 0.25); ctx.stroke();
      ell(ctx, x + R * 0.05, y + R * 0.12, R * 0.42, R * 0.3, '#a9a3ae');
      ell(ctx, x - R * 0.3, y - R * 0.18, R * 0.16, R * 0.16, '#a9a3ae'); ell(ctx, x - R * 0.3, y - R * 0.18, R * 0.08, R * 0.08, '#f2b8bd', 0, 0);
      ell(ctx, x - R * 0.32, y + R * 0.04, R * 0.05, R * 0.05, '#1f2430', 0, 0);
      ell(ctx, x - R * 0.48, y + R * 0.16, R * 0.05, R * 0.05, '#e58a98', 0, 0);
      break;
    case 'grass':
      ctx.fillStyle = '#5fb84e'; ctx.strokeStyle = shade('#5fb84e', -0.3); ctx.lineWidth = lw;
      for (let k = -3; k <= 3; k++) {
        const bx = x + k * R * 0.14, tip = y - R * (0.55 - Math.abs(k) * 0.07);
        ctx.beginPath(); ctx.moveTo(bx - R * 0.08, y + R * 0.4); ctx.quadraticCurveTo(bx + k * R * 0.04, y, bx + k * R * 0.08, tip); ctx.quadraticCurveTo(bx + R * 0.02, y, bx + R * 0.08, y + R * 0.4); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      ell(ctx, x - R * 0.28, y - R * 0.1, R * 0.08, R * 0.08, '#fff6a0', 0, 0.1);
      break;
    default: // bread
      box(ctx, x - R * 0.42, y - R * 0.05, R * 0.84, R * 0.5, R * 0.06, '#e8b46a', lw);
      ell(ctx, x - R * 0.22, y - R * 0.12, R * 0.24, R * 0.22, '#e8b46a', 0, 0.08);
      ell(ctx, x + R * 0.22, y - R * 0.12, R * 0.24, R * 0.22, '#e8b46a', 0, 0.08);
      ctx.fillStyle = '#e8b46a'; ctx.fillRect(x - R * 0.4, y - R * 0.12, R * 0.8, R * 0.4);
      box(ctx, x - R * 0.32, y - R * 0.02, R * 0.64, R * 0.38, R * 0.05, '#fbe7c0', lw * 0.5);
  }
}

/**
 * A card: the back (a little meerkat paw pattern on blue) or the front (cream, the picture),
 * squeezed horizontally by `turn` (0 is the back full on, 1 the front) so turning reads as turning.
 */
export function paintCard(
  ctx: Ctx, x: number, y: number, w: number, h: number, face: Face, turn: number, t: number, seed: number,
  o: { lift?: number; glow?: number; hop?: number } = {},
): void {
  const cx = x + w / 2, cy = y + h / 2 - (o.lift ?? 0) * h * 0.06;
  const k = Math.abs(Math.cos(turn * Math.PI));
  const front = turn >= 0.5;
  const r = Math.min(w, h) * 0.14;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(Math.max(0.02, k), 1);
  ctx.save();
  ctx.shadowColor = 'rgba(30,40,60,0.3)'; ctx.shadowBlur = w * 0.08; ctx.shadowOffsetY = w * 0.04 * (1 + (o.lift ?? 0));
  roundRectPath(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fillStyle = front ? '#fffaf0' : '#4f8fd8'; ctx.fill();
  ctx.restore();
  if (o.glow) {
    ctx.lineWidth = Math.max(3, w * 0.06); ctx.strokeStyle = `rgba(255, 214, 90, ${0.5 + 0.45 * o.glow})`;
    roundRectPath(ctx, -w / 2, -h / 2, w, h, r); ctx.stroke();
  }
  if (front) {
    ctx.lineWidth = Math.max(1.5, w * 0.025); ctx.strokeStyle = '#e3d6bd';
    roundRectPath(ctx, -w / 2 + w * 0.06, -h / 2 + w * 0.06, w - w * 0.12, h - w * 0.12, r * 0.7); ctx.stroke();
    const R = Math.min(w, h * 0.9) * 0.44;
    paintFace(ctx, face, 0, -(o.hop ?? 0) * h * 0.18, R, t, seed);
  } else {
    // the back: a lighter frame and a few dots in a diamond, the same on every card
    ctx.lineWidth = Math.max(1.5, w * 0.03); ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    roundRectPath(ctx, -w / 2 + w * 0.08, -h / 2 + w * 0.08, w - w * 0.16, h - w * 0.16, r * 0.6); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    const s = w * 0.11;
    for (const [dx, dy] of [[0, -1.3], [-1, 0], [1, 0], [0, 1.3], [0, 0]]) {
      ctx.beginPath(); ctx.arc(dx * s * 1.3, dy * s * 1.3, dx === 0 && dy === 0 ? s * 0.7 : s * 0.45, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

/** The table the cards lie on: a soft green felt with a lighter middle. */
export function paintTable(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createRadialGradient(w / 2, h * 0.45, Math.min(w, h) * 0.1, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, '#9ed99a'); g.addColorStop(1, '#5aa96a');
  ctx.fillStyle = g;
  ctx.fillRect(-400, -400, w + 800, h + 800);
}

/** Two cards side by side with a small heart between: "these two belong together". */
export function paintExample(ctx: Ctx, x: number, y: number, cw: number, a: Face, b: Face, t: number): number {
  const ch = cw / 0.8;
  paintCard(ctx, x, y, cw, ch, a, 1, t, 3);
  const hx = x + cw * 1.35, hy = y + ch / 2;
  ctx.save();
  ctx.fillStyle = '#ff6f8a';
  const s = cw * 0.16 * (1 + Math.sin(t * 4) * 0.08);
  ctx.beginPath();
  ctx.moveTo(hx, hy + s * 0.9);
  ctx.bezierCurveTo(hx - s * 1.6, hy - s * 0.2, hx - s * 0.6, hy - s * 1.4, hx, hy - s * 0.4);
  ctx.bezierCurveTo(hx + s * 0.6, hy - s * 1.4, hx + s * 1.6, hy - s * 0.2, hx, hy + s * 0.9);
  ctx.fill();
  ctx.restore();
  paintCard(ctx, x + cw * 1.7, y, cw, ch, b, 1, t, 5);
  return cw * 2.7;
}

/** The icons on the end card's buttons: again, next, all levels. */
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
