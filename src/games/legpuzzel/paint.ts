/**
 * Everything Legpuzzel draws: the eight pictures (still, and come to life), the pieces cut out of
 * them, the board they go on, and the small pictures on the buttons.
 *
 * Every picture is drawn in a 400 x 300 frame and scaled to the board, so a piece cut from it is
 * the same piece at any screen size. `live` is the number of seconds since the puzzle was finished,
 * or below zero for the still picture the pieces are cut from: a rocket on its pad, a train at the
 * platform, a cow mid-chew. The still picture is the first frame of the moving one, so the moment
 * the seams fade nothing jumps.
 */

import { TAU } from '../../util/math';
import { makeRng } from '../../util/rng';
import { roundRectPath, type Ctx } from '../../render/look';
import { piecePath, type Piece, type SceneId } from './model';

const INK = 'rgba(40, 32, 24, 0.55)';

// ---------------------------------------------------------------- little shapes

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient, stroke: string | null = INK, lw = 1.6, rot = 0): void {
  ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function eye(ctx: Ctx, x: number, y: number, r: number): void {
  ell(ctx, x, y, r, r, '#1d1a22', null);
  ell(ctx, x - r * 0.35, y - r * 0.35, r * 0.35, r * 0.35, '#ffffff', null);
}

function poly(ctx: Ctx, pts: number[], fill: string, stroke: string | null = INK, lw = 1.6): void {
  ctx.beginPath();
  ctx.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]);
  ctx.closePath();
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, stroke: string | null = INK, lw = 1.6): void {
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = fill; ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function sky(ctx: Ctx, stops: Array<[number, string]>, y1 = 300): void {
  const g = ctx.createLinearGradient(0, 0, 0, y1);
  for (const [k, c] of stops) g.addColorStop(k, c);
  ctx.fillStyle = g; ctx.fillRect(0, 0, 400, 300);
}

function cloud(ctx: Ctx, x: number, y: number, s: number, a = 0.95): void {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = '#ffffff';
  for (const [dx, dy, r] of [[-22, 4, 14], [-6, -6, 18], [14, -2, 15], [28, 6, 11], [2, 8, 14]]) {
    ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function sun(ctx: Ctx, x: number, y: number, r: number, spin: number, colour = '#ffd94a'): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  ctx.fillStyle = 'rgba(255, 226, 110, 0.55)';
  for (let i = 0; i < 12; i++) {
    ctx.rotate(TAU / 12);
    ctx.beginPath(); ctx.moveTo(r * 1.15, -r * 0.14); ctx.lineTo(r * 1.6, 0); ctx.lineTo(r * 1.15, r * 0.14); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, '#fff6c4'); g.addColorStop(1, colour);
  ell(ctx, x, y, r, r, g, 'rgba(230,160,40,0.6)', 1.6);
}

/** A band of land with a soft wavy top, filled to the bottom. */
function land(ctx: Ctx, y: number, amp: number, freq: number, phase: number, top: string, bottom: string, y2 = 300): void {
  ctx.beginPath();
  ctx.moveTo(0, 300);
  for (let x = 0; x <= 400; x += 8) ctx.lineTo(x, y + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 2.3 + phase * 1.7) * amp * 0.35);
  ctx.lineTo(400, 300);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y - amp, 0, y2);
  g.addColorStop(0, top); g.addColorStop(1, bottom);
  ctx.fillStyle = g; ctx.fill();
}

function tufts(ctx: Ctx, seed: number, n: number, y0: number, y1: number, colour: string): void {
  const rng = makeRng(seed);
  ctx.strokeStyle = colour; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = rng() * 400, y = y0 + rng() * (y1 - y0);
    ctx.beginPath();
    ctx.moveTo(x - 3, y); ctx.lineTo(x - 5, y - 6);
    ctx.moveTo(x, y); ctx.lineTo(x, y - 8);
    ctx.moveTo(x + 3, y); ctx.lineTo(x + 5, y - 6);
    ctx.stroke();
  }
}

function flower(ctx: Ctx, x: number, y: number, s: number, petal: string): void {
  ctx.strokeStyle = '#3f8f3a'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(x, y + 2); ctx.lineTo(x, y + 9 * s); ctx.stroke();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU;
    ell(ctx, x + Math.cos(a) * 3.2 * s, y + Math.sin(a) * 3.2 * s, 2.6 * s, 2.6 * s, petal, null);
  }
  ell(ctx, x, y, 2 * s, 2 * s, '#ffd84a', null);
}

function roundTree(ctx: Ctx, x: number, y: number, s: number, crown = '#4fae4f', fruit: string | null = null, sway = 0): void {
  rrect(ctx, x - 5 * s, y - 4 * s, 10 * s, 42 * s, 3 * s, '#8a5a34');
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(sway);
  for (const [dx, dy, r] of [[-16, -6, 18], [14, -8, 18], [0, -24, 22], [-2, 2, 18]]) ell(ctx, dx * s, dy * s, r * s, r * s, crown, 'rgba(30,70,30,0.5)');
  ell(ctx, -6 * s, -28 * s, 8 * s, 5 * s, 'rgba(255,255,255,0.18)', null, 1, -0.4);
  if (fruit) for (const [dx, dy] of [[-14, -4], [10, -14], [2, -30], [16, 2], [-6, -18]]) ell(ctx, dx * s, dy * s, 3.4 * s, 3.4 * s, fruit, 'rgba(90,20,20,0.5)', 1);
  ctx.restore();
}

function butterfly(ctx: Ctx, x: number, y: number, s: number, flap: number, colour: string): void {
  const k = 0.35 + 0.65 * Math.abs(Math.cos(flap));
  ctx.save();
  ctx.translate(x, y);
  for (const sd of [-1, 1]) {
    ell(ctx, sd * 6 * s * k, -3 * s, 6 * s * k, 5 * s, colour, INK, 1);
    ell(ctx, sd * 4.5 * s * k, 4 * s, 4 * s * k, 3.5 * s, colour, INK, 1);
  }
  ell(ctx, 0, 0, 1.4 * s, 6 * s, '#3a2a3a', null);
  ctx.restore();
}

// ---------------------------------------------------------------- 1. the meadow

function cow(ctx: Ctx, x: number, y: number, t: number): void {
  const live = t >= 0;
  const chew = live ? Math.sin(t * 6) * 0.8 : 0;
  const nod = live ? Math.sin(t * 1.6) * 0.08 : 0;
  const swish = live ? Math.sin(t * 3.2) * 0.5 : 0;
  // tail
  ctx.strokeStyle = '#5a4a3a'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 38, y - 10);
  ctx.quadraticCurveTo(x - 50 + swish * 8, y + 2, x - 46 + swish * 12, y + 18); ctx.stroke();
  ell(ctx, x - 46 + swish * 12, y + 20, 3, 4, '#5a4a3a', null);
  // legs
  for (const lx of [-28, -16, 18, 30]) rrect(ctx, x + lx - 4, y + 8, 8, 26, 3, '#f6f2ea');
  for (const lx of [-28, -16, 18, 30]) rrect(ctx, x + lx - 4, y + 29, 8, 6, 2, '#4a3a30', null);
  // body with patches
  ell(ctx, x, y, 44, 24, '#fbf8f1');
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x, y, 43, 23, 0, 0, TAU); ctx.clip();
  ell(ctx, x - 18, y - 10, 13, 9, '#2f2b2c', null);
  ell(ctx, x + 14, y + 8, 11, 8, '#2f2b2c', null);
  ell(ctx, x + 26, y - 14, 7, 6, '#2f2b2c', null);
  ctx.restore();
  ell(ctx, x - 2, y + 22, 8, 5, '#f4b4c4', INK, 1.2);
  // head
  ctx.save();
  ctx.translate(x + 44, y - 14);
  ctx.rotate(nod);
  for (const sd of [-1, 1]) poly(ctx, [sd * 6, -14, sd * 12, -24, sd * 10, -12], '#efe3c8', INK, 1.2);
  ell(ctx, -12, -10, 8, 4, '#2f2b2c', INK, 1.2, 0.5);
  ell(ctx, 16, -10, 8, 4, '#2f2b2c', INK, 1.2, -0.5);
  ell(ctx, 2, 0, 15, 17, '#fbf8f1');
  ell(ctx, 2, 12 + chew * 0.6, 13, 9, '#f4b4c4');
  ell(ctx, -3, 12 + chew * 0.6, 2, 2.5, '#9a5a6a', null);
  ell(ctx, 7, 12 + chew * 0.6, 2, 2.5, '#9a5a6a', null);
  eye(ctx, -5, -4, 2.6); eye(ctx, 9, -4, 2.6);
  ctx.restore();
}

function rabbit(ctx: Ctx, x: number, y: number, t: number): void {
  const live = t >= 0;
  const hop = live ? Math.max(0, Math.sin(t * 4.2)) * 16 : 0;
  const lean = live ? Math.cos(t * 4.2) * 0.12 : 0;
  ell(ctx, x, y + 14, 16, 3, 'rgba(30,60,20,0.25)', null);
  ctx.save();
  ctx.translate(x, y - hop);
  ctx.rotate(lean);
  ell(ctx, 0, 0, 15, 12, '#eceae6');
  ell(ctx, -14, -2, 5, 5, '#ffffff');
  ell(ctx, 12, -12, 10, 9, '#eceae6');
  for (const [dx, r] of [[8, -0.2], [15, 0.25]] as const) {
    ctx.save(); ctx.translate(dx, -20); ctx.rotate(r);
    ell(ctx, 0, -10, 3.6, 11, '#eceae6');
    ell(ctx, 0, -10, 1.6, 8, '#f4b4c4', null);
    ctx.restore();
  }
  eye(ctx, 16, -14, 1.8);
  ell(ctx, 21, -10, 1.6, 1.4, '#e47a92', null);
  ell(ctx, 4, 11, 6, 3, '#dcd8d2');
  ctx.restore();
}

function duck(ctx: Ctx, x: number, y: number, t: number, colour = '#ffd23f'): void {
  const bob = t >= 0 ? Math.sin(t * 2.6) * 2 : 0;
  ctx.save();
  ctx.translate(x, y + bob);
  ell(ctx, 0, 0, 14, 8, colour);
  ell(ctx, 10, -10, 7, 7, colour);
  poly(ctx, [15, -10, 23, -8, 15, -6], '#f08a2c', INK, 1);
  eye(ctx, 12, -12, 1.4);
  ell(ctx, -3, -2, 7, 4, 'rgba(255,255,255,0.35)', null, 1, -0.3);
  ctx.restore();
}

function meadow(ctx: Ctx, t: number): void {
  const live = t >= 0;
  const tt = live ? t : 0;
  sky(ctx, [[0, '#6cc4f2'], [1, '#dcf3fb']], 190);
  sun(ctx, 344, 52, 24, tt * 0.3);
  cloud(ctx, ((84 + tt * 9) % 480) - 40, 46, 1.1);
  cloud(ctx, ((228 + tt * 6) % 480) - 40, 30, 0.8);
  land(ctx, 150, 9, 0.018, 0.5, '#a6de80', '#8fd06c', 220);
  land(ctx, 186, 5, 0.012, 2.0, '#86d066', '#5fb64f');
  roundTree(ctx, 58, 132, 1.35, '#4caa4c', '#e8503e', live ? Math.sin(t * 1.3) * 0.03 : 0);
  // the pond
  ell(ctx, 318, 254, 72, 24, '#5bbbe4', 'rgba(30,90,130,0.5)');
  ell(ctx, 300, 248, 40, 8, 'rgba(255,255,255,0.35)', null);
  for (const [fx, fy, c] of [[150, 270, '#ff8fb1'], [180, 286, '#ffffff'], [36, 268, '#b48cff'], [96, 288, '#ffde59'], [240, 222, '#ff8fb1'], [120, 232, '#ffffff'], [372, 214, '#ffde59'], [20, 230, '#ff8fb1']] as Array<[number, number, string]>) flower(ctx, fx, fy, 1, c);
  tufts(ctx, 11, 26, 200, 296, '#4a9e3e');
  cow(ctx, 196, 196, t);
  rabbit(ctx, 92, 252, t);
  duck(ctx, 300, 250, t);
  duck(ctx, 344, 262, live ? t + 1.3 : -1, '#ffe27a');
  const by = live ? Math.sin(t * 1.4) * 14 : 0;
  butterfly(ctx, live ? 150 + Math.sin(t * 0.7) * 40 : 150, 118 + by, 1.2, live ? t * 14 : 0.6, '#ff9ad0');
  butterfly(ctx, live ? 268 + Math.cos(t * 0.9) * 36 : 268, 140 - by * 0.8, 1, live ? t * 12 + 1 : 1.2, '#ffb43a');
}

// ---------------------------------------------------------------- 2. the farm

function pig(ctx: Ctx, x: number, y: number, t: number): void {
  const wig = t >= 0 ? Math.sin(t * 7) * 2 : 0;
  for (const lx of [-16, -6, 8, 18]) rrect(ctx, x + lx - 3.5, y + 6, 7, 14, 3, '#f2a0b4');
  ell(ctx, x, y, 26, 17, '#f7b3c4');
  ctx.strokeStyle = '#d97c96'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 26, y - 4); ctx.bezierCurveTo(x - 36, y - 10 + wig, x - 30, y - 18, x - 34, y - 12 + wig); ctx.stroke();
  ell(ctx, x + 24, y - 6, 13, 12, '#f7b3c4');
  for (const sd of [-1, 1]) poly(ctx, [x + 24 + sd * 4, y - 16, x + 24 + sd * 12, y - 24, x + 24 + sd * 11, y - 12], '#f29ab0', INK, 1);
  ell(ctx, x + 32, y - 2, 6, 5, '#ee8fa8');
  ell(ctx, x + 30, y - 2, 1.2, 1.8, '#9a4a5e', null); ell(ctx, x + 34, y - 2, 1.2, 1.8, '#9a4a5e', null);
  eye(ctx, x + 21, y - 9, 1.8); eye(ctx, x + 29, y - 10, 1.8);
  ell(ctx, x - 10, y + 6, 8, 3, 'rgba(120,80,50,0.35)', null);
}

function chicken(ctx: Ctx, x: number, y: number, t: number): void {
  const peck = t >= 0 ? Math.max(0, Math.sin(t * 5)) : 0;
  ctx.strokeStyle = '#e8932c'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 3, y + 8); ctx.lineTo(x - 3, y + 16); ctx.moveTo(x + 4, y + 8); ctx.lineTo(x + 4, y + 16); ctx.stroke();
  poly(ctx, [x - 14, y - 4, x - 22, y - 14, x - 18, y + 2], '#f5f0e6', INK, 1.2);
  ell(ctx, x, y, 14, 11, '#fbf8f2');
  ell(ctx, x - 2, y + 1, 7, 5, '#ece4d4', null, 1, 0.3);
  ctx.save();
  ctx.translate(x + 10, y - 8);
  ctx.rotate(peck * 0.9);
  ell(ctx, 0, -2, 7, 7, '#fbf8f2');
  poly(ctx, [-3, -9, 0, -14, 2, -9, 5, -13, 6, -7], '#e64a3a', INK, 1);
  poly(ctx, [6, -2, 12, 0, 6, 2], '#f0a02c', INK, 1);
  ell(ctx, 5, 4, 2, 2.5, '#e64a3a', null);
  eye(ctx, 3, -3, 1.3);
  ctx.restore();
}

function tractor(ctx: Ctx, x: number, y: number, t: number): void {
  const spin = t >= 0 ? t * 5 : 0;
  rrect(ctx, x - 30, y - 18, 40, 18, 4, '#4fb24a');
  rrect(ctx, x + 2, y - 40, 24, 30, 4, '#4fb24a');
  rrect(ctx, x + 6, y - 36, 16, 14, 3, '#bfe9fb');
  rrect(ctx, x - 22, y - 30, 5, 14, 2, '#5d5d66');
  for (const [wx, r] of [[x - 20, 10], [x + 16, 16]] as const) {
    ell(ctx, wx, y + 4, r, r, '#2e2e36');
    ell(ctx, wx, y + 4, r * 0.5, r * 0.5, '#f3c440');
    ctx.save(); ctx.translate(wx, y + 4); ctx.rotate(spin);
    ctx.strokeStyle = '#8a6a1a'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-r * 0.5, 0); ctx.lineTo(r * 0.5, 0); ctx.moveTo(0, -r * 0.5); ctx.lineTo(0, r * 0.5); ctx.stroke();
    ctx.restore();
  }
}

function farm(ctx: Ctx, t: number): void {
  const live = t >= 0;
  const tt = live ? t : 0;
  sky(ctx, [[0, '#7fcdf3'], [1, '#e9f7fc']], 170);
  sun(ctx, 52, 46, 22, tt * 0.3);
  cloud(ctx, ((180 + tt * 8) % 480) - 40, 40, 0.9);
  land(ctx, 130, 6, 0.02, 1.0, '#c9e27a', '#a9d468', 200);
  // fields on the hill, in rows
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 128, 230, 60); ctx.clip();
  ctx.strokeStyle = 'rgba(120,150,40,0.35)'; ctx.lineWidth = 2;
  for (let i = -8; i < 20; i++) { ctx.beginPath(); ctx.moveTo(i * 18, 190); ctx.lineTo(i * 18 + 70, 128); ctx.stroke(); }
  ctx.restore();
  // a windmill on the hill
  const wx = 150, wy = 92;
  poly(ctx, [wx - 8, wy + 50, wx - 4, wy, wx + 4, wy, wx + 8, wy + 50], '#f4efe6');
  ctx.save(); ctx.translate(wx, wy); ctx.rotate(live ? t * 2.4 : 0.3);
  for (let i = 0; i < 4; i++) { ctx.rotate(TAU / 4); rrect(ctx, -3, 2, 6, 30, 2, '#ffffff'); }
  ctx.restore();
  ell(ctx, wx, wy, 3.5, 3.5, '#d9534f');
  // barn and silo
  rrect(ctx, 352, 72, 34, 124, 6, '#c9ccd4');
  ell(ctx, 369, 74, 17, 12, '#aeb2bc');
  for (let y = 92; y < 196; y += 16) { ctx.strokeStyle = 'rgba(90,90,110,0.35)'; ctx.beginPath(); ctx.moveTo(352, y); ctx.lineTo(386, y); ctx.stroke(); }
  poly(ctx, [236, 116, 254, 80, 296, 64, 338, 80, 356, 116, 356, 200, 236, 200], '#d84d44');
  poly(ctx, [230, 118, 252, 76, 296, 58, 340, 76, 362, 118, 352, 120, 334, 84, 296, 70, 258, 84, 240, 120], '#8e3b36');
  rrect(ctx, 282, 88, 28, 20, 2, '#fff7ea');
  rrect(ctx, 264, 138, 64, 62, 2, '#a93c35');
  ctx.strokeStyle = '#fff7ea'; ctx.lineWidth = 3;
  ctx.strokeRect(264, 138, 64, 62);
  ctx.beginPath(); ctx.moveTo(264, 138); ctx.lineTo(328, 200); ctx.moveTo(328, 138); ctx.lineTo(264, 200); ctx.moveTo(296, 138); ctx.lineTo(296, 200); ctx.stroke();
  land(ctx, 198, 3, 0.03, 0.2, '#88cf62', '#62b54e');
  // the fence
  ctx.fillStyle = '#f5e7cc'; ctx.strokeStyle = INK; ctx.lineWidth = 1;
  for (let x = 6; x < 250; x += 22) { rrect(ctx, x, 186, 7, 30, 2, '#f5e7cc'); }
  rrect(ctx, 0, 192, 252, 5, 2, '#f5e7cc'); rrect(ctx, 0, 204, 252, 5, 2, '#f5e7cc');
  // mud, pig, chicken, tractor
  ell(ctx, 104, 262, 52, 14, '#9a6b45', 'rgba(70,40,20,0.4)');
  pig(ctx, 100, 250, t);
  chicken(ctx, 198, 246, t);
  chicken(ctx, 226, 272, live ? t + 0.9 : -1);
  const tx = live ? ((326 + t * 46 + 60) % 520) - 60 : 326;
  tractor(ctx, tx, 252, t);
  tufts(ctx, 23, 18, 222, 298, '#4a9e3e');
  for (const [fx, fy, c] of [[30, 236, '#ffde59'], [262, 290, '#ffffff'], [380, 288, '#ff8fb1'], [160, 290, '#ffde59']] as Array<[number, number, string]>) flower(ctx, fx, fy, 1, c);
}

// ---------------------------------------------------------------- 3. under the sea

function fish(ctx: Ctx, x: number, y: number, s: number, body: string, stripe: string | null, dir: number, t: number): void {
  const wag = t >= 0 ? Math.sin(t * 9) * 0.25 : 0;
  ctx.save();
  ctx.translate(x, y); ctx.scale(dir * s, s);
  ctx.save(); ctx.translate(-14, 0); ctx.rotate(wag);
  poly(ctx, [2, 0, -12, -10, -9, 0, -12, 10], body, INK, 1.2);
  ctx.restore();
  ell(ctx, 0, 0, 17, 11, body);
  if (stripe) {
    ctx.save(); ctx.beginPath(); ctx.ellipse(0, 0, 16.5, 10.5, 0, 0, TAU); ctx.clip();
    for (const sx of [-6, 5]) { ctx.fillStyle = stripe; ctx.fillRect(sx - 2.5, -12, 5, 24); ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = 0.8; ctx.strokeRect(sx - 2.5, -12, 5, 24); }
    ctx.restore();
  }
  poly(ctx, [-4, -9, 4, -16, 8, -8], body, INK, 1);
  eye(ctx, 9, -3, 2.4);
  ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(13, 3, 2.4, 0.2, 1.6); ctx.stroke();
  ctx.restore();
}

function turtle(ctx: Ctx, x: number, y: number, t: number): void {
  const pad = t >= 0 ? Math.sin(t * 3) * 0.35 : 0;
  ctx.save(); ctx.translate(x, y);
  for (const [fx, fy, r, sd] of [[-18, -14, -0.6, 1], [18, -16, 0.6, -1], [-18, 14, 0.5, -1], [16, 16, -0.4, 1]] as const) {
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(r + pad * sd);
    ell(ctx, 0, 0, 12, 5, '#8fd07a');
    ctx.restore();
  }
  ell(ctx, 32, -2, 10, 8, '#8fd07a');
  eye(ctx, 36, -4, 1.8);
  ell(ctx, 0, 0, 26, 21, '#4f9a5a');
  ctx.strokeStyle = 'rgba(220,240,190,0.7)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; const px = Math.cos(a) * 9, py = Math.sin(a) * 8; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
  ctx.closePath(); ctx.stroke();
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 9, Math.sin(a) * 8); ctx.lineTo(Math.cos(a) * 22, Math.sin(a) * 18); ctx.stroke(); }
  ctx.restore();
}

function octopus(ctx: Ctx, x: number, y: number, t: number): void {
  const live = t >= 0;
  ctx.strokeStyle = '#a45fc9'; ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const bx = x - 15 + i * 6;
    const wv = live ? Math.sin(t * 3 + i) * 6 : Math.sin(i * 1.7) * 4;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(bx, y); ctx.quadraticCurveTo(bx + (i - 2.5) * 6 + wv, y + 12, bx + (i - 2.5) * 9 - wv, y + 20); ctx.stroke();
  }
  ell(ctx, x, y - 10, 20, 19, '#b46fd8');
  ell(ctx, x - 6, y - 18, 6, 4, 'rgba(255,255,255,0.3)', null);
  eye(ctx, x - 7, y - 8, 3); eye(ctx, x + 7, y - 8, 3);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y - 2, 4, 0.3, Math.PI - 0.3); ctx.stroke();
}

function seaweed(ctx: Ctx, x: number, y: number, hgt: number, t: number, colour: string): void {
  const sw = t >= 0 ? t : 0;
  ctx.strokeStyle = colour; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  for (let k = 1; k <= 8; k++) ctx.lineTo(x + Math.sin(k * 0.9 + sw * 1.6) * 6 * (k / 8), y - (hgt * k) / 8);
  ctx.stroke();
}

function sea(ctx: Ctx, t: number): void {
  const live = t >= 0;
  sky(ctx, [[0, '#57c8ec'], [0.6, '#2a8cc8'], [1, '#1d5f9e']]);
  // light from above
  ctx.save();
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = '#ffffff';
  for (const [x0, wd] of [[40, 30], [140, 40], [250, 26], [330, 36]]) poly(ctx, [x0, 0, x0 + wd, 0, x0 + wd + 80, 300, x0 + 50, 300], '#ffffff', null);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = 0; x <= 400; x += 10) ctx.lineTo(x, 8 + Math.sin(x * 0.06 + (live ? t * 2 : 0)) * 3);
  ctx.stroke();
  land(ctx, 252, 6, 0.025, 0.6, '#f5dc9e', '#e2bf78');
  for (const [rx, ry, r] of [[340, 254, 22], [366, 262, 16], [20, 262, 18]]) ell(ctx, rx, ry, r, r * 0.7, '#7f8aa0');
  seaweed(ctx, 30, 270, 100, t, '#3fae6a');
  seaweed(ctx, 48, 272, 70, live ? t + 1 : -1, '#56c27a');
  seaweed(ctx, 380, 262, 110, live ? t + 2 : -1, '#3fae6a');
  // coral
  ctx.strokeStyle = '#ff7f8e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(316, 262); ctx.lineTo(316, 222); ctx.moveTo(316, 240); ctx.lineTo(302, 224); ctx.moveTo(316, 232); ctx.lineTo(330, 212);
  ctx.moveTo(302, 224); ctx.lineTo(298, 210); ctx.stroke();
  ell(ctx, 254, 276, 10, 3, 'rgba(0,0,0,0.12)', null);
  // starfish
  ctx.save(); ctx.translate(254, 270); ctx.rotate(live ? Math.sin(t) * 0.1 : 0);
  ctx.beginPath();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - Math.PI / 2, r = i % 2 ? 5 : 12; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath(); ctx.fillStyle = '#ffb347'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.restore();
  octopus(ctx, 104, 246, t);
  const sw = (x0: number, v: number, span = 520): number => (live ? ((x0 + t * v + 60) % span + span) % span - 60 : x0);
  turtle(ctx, sw(140, 14), 118 + (live ? Math.sin(t * 0.8) * 6 : 0), t);
  fish(ctx, sw(272, 38), 104, 1.1, '#ff8c2e', '#ffffff', 1, t);
  fish(ctx, sw(214, 26), 188, 1, '#4fa7f5', null, 1, live ? t + 0.5 : -1);
  for (let i = 0; i < 5; i++) fish(ctx, sw(300 + (i % 3) * 18, 52) + (live ? 0 : 0), 52 + i * 9 - (i % 2) * 5, 0.45, '#ffe04a', null, 1, live ? t + i : -1);
  // bubbles
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 9; i++) {
    const bx = [112, 120, 108, 196, 364, 370, 360, 60, 250][i];
    const y0 = [214, 196, 176, 160, 222, 204, 180, 140, 90][i];
    const y = live ? ((y0 - t * 30 - i * 20) % 300 + 300) % 300 : y0;
    ctx.beginPath(); ctx.arc(bx + (live ? Math.sin(t * 2 + i) * 3 : 0), y, 2 + (i % 3) * 1.4, 0, TAU); ctx.stroke();
  }
}

// ---------------------------------------------------------------- 4. the town and the little train

function house(ctx: Ctx, x: number, y: number, w: number, h: number, wall: string, roof: string, lit: boolean): void {
  rrect(ctx, x, y, w, h, 2, wall);
  poly(ctx, [x - 4, y + 2, x + w / 2, y - h * 0.45, x + w + 4, y + 2], roof);
  const ww = 9, wh = 10;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
    rrect(ctx, x + w * 0.2 + c * (w * 0.6 - ww), y + 10 + r * (h * 0.42), ww, wh, 1.5, lit ? '#ffe68a' : '#bfe7fb', INK, 1);
  }
}

function wagon(ctx: Ctx, x: number, y: number, body: string, spin: number, rider: number): void {
  rrect(ctx, x - 26, y - 26, 52, 28, 5, body);
  rrect(ctx, x - 20, y - 22, 16, 12, 3, '#d8f2ff', INK, 1);
  rrect(ctx, x + 4, y - 22, 16, 12, 3, '#d8f2ff', INK, 1);
  // a passenger in each window, looking out
  const faces = ['#c98f5b', '#f0d7b0', '#a6a6ae', '#f2c26a'];
  ell(ctx, x - 12, y - 14, 5, 5, faces[rider % 4], INK, 1);
  ell(ctx, x + 12, y - 14, 5, 5, faces[(rider + 1) % 4], INK, 1);
  for (const sd of [-1, 1]) {
    ell(ctx, x - 12 + sd * 3, y - 19, 1.6, 3, faces[rider % 4], INK, 0.8);
    ell(ctx, x + 12 + sd * 3, y - 19, 1.6, 3, faces[(rider + 1) % 4], INK, 0.8);
  }
  eye(ctx, x - 10, y - 15, 0.9); eye(ctx, x + 14, y - 15, 0.9);
  for (const wx of [-16, 16]) wheel(ctx, x + wx, y + 4, 6, spin);
}

function wheel(ctx: Ctx, x: number, y: number, r: number, spin: number): void {
  ell(ctx, x, y, r, r, '#34343c');
  ell(ctx, x, y, r * 0.45, r * 0.45, '#c9ccd4', null);
  ctx.save(); ctx.translate(x, y); ctx.rotate(spin);
  ctx.strokeStyle = '#c9ccd4'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(-r * 0.8, 0); ctx.lineTo(r * 0.8, 0); ctx.stroke();
  ctx.restore();
}

function train(ctx: Ctx, x: number, y: number, t: number): void {
  const spin = t >= 0 ? t * 8 : 0;
  // locomotive, facing right
  rrect(ctx, x + 2, y - 24, 44, 26, 6, '#e2483e');
  rrect(ctx, x - 22, y - 42, 28, 44, 4, '#e2483e');
  rrect(ctx, x - 26, y - 46, 36, 7, 3, '#2f3a4a');
  rrect(ctx, x - 16, y - 36, 16, 12, 2, '#d8f2ff', INK, 1);
  rrect(ctx, x + 30, y - 40, 10, 17, 2, '#2f3a4a');
  ell(ctx, x + 35, y - 41, 8, 3, '#2f3a4a');
  ell(ctx, x + 47, y - 10, 4, 4, '#ffe68a');
  poly(ctx, [x + 46, y - 2, x + 56, y + 8, x + 44, y + 8], '#f3c440', INK, 1);
  // the driver
  ell(ctx, x - 8, y - 28, 5, 5, '#f0c9a0', INK, 1);
  rrect(ctx, x - 14, y - 36, 12, 4, 1.5, '#4a6fd8', null);
  eye(ctx, x - 6, y - 29, 0.9);
  wheel(ctx, x - 10, y + 4, 9, spin); wheel(ctx, x + 18, y + 4, 7, spin); wheel(ctx, x + 36, y + 4, 7, spin);
  // two wagons behind
  ctx.strokeStyle = '#2f3a4a'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - 22, y - 6); ctx.lineTo(x - 34, y - 6); ctx.moveTo(x - 92, y - 6); ctx.lineTo(x - 98, y - 6); ctx.stroke();
  wagon(ctx, x - 60, y, '#4f8fe0', spin, 0);
  wagon(ctx, x - 126, y, '#f3b23a', spin, 2);
}

function city(ctx: Ctx, t: number): void {
  const live = t >= 0;
  const tt = live ? t : 0;
  sky(ctx, [[0, '#8fd4f6'], [1, '#fff1d6']], 200);
  sun(ctx, 46, 44, 20, tt * 0.3);
  cloud(ctx, ((150 + tt * 7) % 480) - 40, 34, 0.8);
  // a balloon drifting over the roofs
  const bx = live ? 318 + Math.sin(t * 0.5) * 16 : 318, byy = live ? 48 - Math.sin(t * 0.7) * 6 : 48;
  ctx.strokeStyle = INK; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(bx - 8, byy + 14); ctx.lineTo(bx - 5, byy + 28); ctx.moveTo(bx + 8, byy + 14); ctx.lineTo(bx + 5, byy + 28); ctx.stroke();
  ell(ctx, bx, byy, 17, 20, '#ff6f61');
  ctx.save(); ctx.beginPath(); ctx.ellipse(bx, byy, 16.5, 19.5, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = '#ffe36e'; ctx.fillRect(bx - 5, byy - 22, 10, 44);
  ctx.restore();
  rrect(ctx, bx - 6, byy + 27, 12, 8, 2, '#a86b3c');
  // the town
  const homes: Array<[number, number, number, number, string, string]> = [
    [8, 110, 44, 70, '#f6c9a8', '#c4554d'], [58, 92, 40, 88, '#bfe0c8', '#557a9a'], [104, 120, 36, 60, '#fbe3a0', '#c4554d'],
    [146, 84, 46, 96, '#d8c8f0', '#6a5a9a'], [198, 112, 38, 68, '#f6c9a8', '#4d8a5a'], [242, 98, 42, 82, '#c8e4f6', '#c4554d'],
    [290, 118, 36, 62, '#fbe3a0', '#557a9a'], [330, 94, 46, 86, '#f2bcc8', '#6a5a9a'], [380, 116, 30, 64, '#bfe0c8', '#c4554d'],
  ];
  homes.forEach(([x, y, w, h, wall, roof], i) => house(ctx, x, y, w, h, wall, roof, live && Math.sin(t * 2 + i * 1.7) > 0.6));
  // the green embankment and the track
  land(ctx, 182, 3, 0.03, 0.8, '#8fd46c', '#6cc05a', 220);
  rrect(ctx, -4, 214, 408, 8, 2, '#a7805c');
  ctx.fillStyle = '#7a5a3c';
  for (let x = 0; x < 400; x += 14) ctx.fillRect(x, 222, 8, 4);
  ctx.fillStyle = '#7d8896'; ctx.fillRect(0, 212, 400, 3);
  // the train: still at the platform, then off to the right and round again from the left
  const tx = live ? ((262 + Math.max(0, t - 0.4) * 70 + 150) % 610) - 150 : 262;
  // smoke
  for (let i = 0; i < 4; i++) {
    const age = live ? ((t * 1.4 + i * 0.25) % 1) : i * 0.22;
    ell(ctx, tx + 35 - age * 30, 158 - age * 46, 5 + age * 9, 5 + age * 8, `rgba(255,255,255,${0.85 - age * 0.7})`, null);
  }
  train(ctx, tx, 206, t);
  land(ctx, 232, 3, 0.04, 2.2, '#79c95f', '#59ad4b');
  for (const [x, s] of [[30, 0.8], [120, 0.7], [220, 0.85], [350, 0.75]]) roundTree(ctx, x, 262, s, '#4caa4c', null, live ? Math.sin(t * 1.4 + x) * 0.03 : 0);
  for (const [fx, fy, c] of [[70, 286, '#ff8fb1'], [170, 290, '#ffde59'], [290, 282, '#ffffff'], [392, 290, '#ff8fb1'], [256, 296, '#b48cff']] as Array<[number, number, string]>) flower(ctx, fx, fy, 1, c);
}

// ---------------------------------------------------------------- 5. the savanna

function giraffe(ctx: Ctx, x: number, y: number, t: number): void {
  const sway = t >= 0 ? Math.sin(t * 1.2) * 0.12 : 0;
  for (const lx of [-16, -8, 10, 18]) rrect(ctx, x + lx - 3, y + 4, 6, 46, 2, '#f2c45a');
  ell(ctx, x, y, 26, 16, '#f6cc62');
  ctx.save();
  ctx.translate(x + 16, y - 6);
  ctx.rotate(-0.35 + sway);
  rrect(ctx, -6, -76, 13, 80, 6, '#f6cc62');
  // patches on the neck
  for (const [px, py] of [[0, -60], [-1, -38], [1, -16]]) ell(ctx, px, py, 4, 5, '#c07a3a', null);
  ctx.translate(0, -78);
  for (const sd of [-1, 1]) { ctx.strokeStyle = '#a8662e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(sd * 3, -6); ctx.lineTo(sd * 4, -14); ctx.stroke(); ell(ctx, sd * 4, -15, 2.4, 2.4, '#a8662e', null); }
  ell(ctx, 6, 0, 14, 8, '#f6cc62', INK, 1.6, 0.2);
  ell(ctx, -8, -4, 5, 2.4, '#f6cc62', INK, 1.2, -0.6);
  eye(ctx, 4, -3, 1.8);
  ell(ctx, 17, 2, 1.2, 1, '#6a3a1a', null);
  ctx.restore();
  for (const [px, py, r] of [[-12, -4, 5], [2, 4, 6], [14, -6, 4], [-4, -8, 3.5], [-18, 6, 3.5]]) ell(ctx, x + px, y + py, r, r * 0.8, '#c07a3a', null);
  ctx.strokeStyle = '#a8662e'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x - 25, y - 2); ctx.lineTo(x - 30, y + 14); ctx.stroke();
}

function elephant(ctx: Ctx, x: number, y: number, t: number): void {
  const live = t >= 0;
  // the trunk lifts, sprays, and comes down again, every four seconds
  const ph = live ? (t % 4) / 4 : 0;
  const lift = live ? Math.sin(Math.min(1, ph * 2.2) * Math.PI) : 0;
  for (const lx of [-24, -10, 14, 26]) rrect(ctx, x + lx - 6, y + 6, 12, 28, 4, '#a9b0bd');
  ell(ctx, x, y, 38, 26, '#b4bbc8');
  ctx.strokeStyle = '#8c93a0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(x - 38, y - 4); ctx.lineTo(x - 44, y + 12); ctx.stroke();
  // head
  ell(ctx, x + 36, y - 10, 20, 19, '#b4bbc8');
  ctx.strokeStyle = '#a2a9b6'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 50, y - 2);
  ctx.quadraticCurveTo(x + 62 + lift * 6, y + 16 - lift * 40, x + 56 + lift * 18, y + 30 - lift * 66);
  ctx.stroke();
  ell(ctx, x + 22, y - 8, 16, 20, '#a2a9b6', INK, 1.6, -0.2);
  ell(ctx, x + 24, y - 8, 10, 13, '#e8b4c0', null, 1, -0.2);
  eye(ctx, x + 42, y - 16, 2.2);
  poly(ctx, [x + 46, y + 2, x + 56, y + 8, x + 47, y + 7], '#fff8ea', INK, 1);
  if (live && ph > 0.3 && ph < 0.75) {
    const k = (ph - 0.3) / 0.45;
    for (let i = 0; i < 10; i++) {
      const a = -1.9 + (i / 9) * 1.4;
      const d = 6 + k * 46 * (0.6 + (i % 3) * 0.2);
      ell(ctx, x + 74 + Math.cos(a) * d, y - 40 + Math.sin(a) * d + k * k * 30, 2.4, 3, `rgba(120,200,255,${1 - k * 0.8})`, null);
    }
  }
}

function acacia(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.strokeStyle = '#7a4f2c'; ctx.lineWidth = 7 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 80 * s); ctx.lineTo(x, y + 20 * s); ctx.lineTo(x - 22 * s, y + 2 * s);
  ctx.moveTo(x, y + 26 * s); ctx.lineTo(x + 26 * s, y + 4 * s); ctx.stroke();
  for (const [dx, dy, rx, ry] of [[-30, -4, 34, 12], [22, -6, 36, 12], [-2, -14, 34, 12]]) ell(ctx, x + dx * s, y + dy * s, rx * s, ry * s, '#5f9a3e', 'rgba(30,60,20,0.5)');
}

function savanna(ctx: Ctx, t: number): void {
  const live = t >= 0;
  sky(ctx, [[0, '#78c4ee'], [0.65, '#ffe3a6'], [1, '#ffd17a']], 190);
  ell(ctx, 300, 150, 46, 46, '#ffcf5a', 'rgba(240,150,40,0.4)');
  land(ctx, 160, 5, 0.015, 1.3, '#d9c47a', '#cdb366', 190);
  land(ctx, 182, 3, 0.02, 0.4, '#e6c66e', '#d4a64e');
  acacia(ctx, 74, 104, 1.25);
  acacia(ctx, 352, 140, 0.6);
  // the waterhole
  ell(ctx, 240, 266, 70, 16, '#6cc0e4', 'rgba(30,90,130,0.5)');
  ell(ctx, 222, 262, 34, 5, 'rgba(255,255,255,0.35)', null);
  giraffe(ctx, 140, 186, t);
  elephant(ctx, 284, 214, t);
  tufts(ctx, 41, 26, 196, 298, '#a68a3a');
  // birds over the sun
  ctx.strokeStyle = '#3a3040'; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const bx = live ? ((200 + i * 26 + t * 24) % 460) - 30 : 200 + i * 26;
    const by = 70 + i * 10 + (live ? Math.sin(t * 2 + i) * 3 : 0);
    const f = live ? Math.sin(t * 9 + i) * 3 : 2;
    ctx.beginPath(); ctx.moveTo(bx - 7, by - f); ctx.quadraticCurveTo(bx - 3, by - 3, bx, by); ctx.quadraticCurveTo(bx + 3, by - 3, bx + 7, by - f); ctx.stroke();
  }
}

// ---------------------------------------------------------------- 6. snow

function snowman(ctx: Ctx, x: number, y: number, t: number): void {
  const live = t >= 0;
  const hop = live ? Math.max(0, Math.sin(t * 3)) * 8 : 0;
  const wave = live ? Math.sin(t * 4) * 0.4 : 0;
  ctx.strokeStyle = '#6a4a2c'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 18, y - 30); ctx.lineTo(x - 42, y - 44); ctx.stroke();
  ctx.save(); ctx.translate(x + 18, y - 30); ctx.rotate(-0.5 + wave);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(26, 0); ctx.moveTo(20, 0); ctx.lineTo(26, -6); ctx.stroke();
  ctx.restore();
  ell(ctx, x, y, 30, 26, '#ffffff', 'rgba(90,120,160,0.6)');
  ell(ctx, x, y - 34, 22, 19, '#ffffff', 'rgba(90,120,160,0.6)');
  for (const by of [-40, -30]) ell(ctx, x, y + by + 6, 2.2, 2.2, '#2f3340', null);
  rrect(ctx, x - 20, y - 54, 40, 8, 4, '#e2483e');
  rrect(ctx, x + 6, y - 50, 8, 18, 3, '#e2483e');
  ell(ctx, x, y - 70, 16, 15, '#ffffff', 'rgba(90,120,160,0.6)');
  eye(ctx, x - 6, y - 74, 2); eye(ctx, x + 6, y - 74, 2);
  poly(ctx, [x, y - 70, x + 16, y - 67, x, y - 65], '#f08a2c', INK, 1);
  ctx.save(); ctx.translate(0, -hop);
  rrect(ctx, x - 16, y - 88, 32, 5, 2, '#2f3340');
  rrect(ctx, x - 10, y - 108, 20, 22, 3, '#2f3340');
  rrect(ctx, x - 10, y - 94, 20, 4, 1, '#4f8fe0', null);
  ctx.restore();
}

function penguin(ctx: Ctx, x: number, y: number, t: number, slide: boolean): void {
  const live = t >= 0;
  ctx.save();
  ctx.translate(x, y);
  if (slide) ctx.rotate(-Math.PI / 2 + 0.15);
  else if (live) ctx.rotate(Math.sin(t * 5) * 0.12);
  ell(ctx, -5, 18, 5, 2.5, '#f08a2c', INK, 1); ell(ctx, 5, 18, 5, 2.5, '#f08a2c', INK, 1);
  ell(ctx, 0, 0, 14, 19, '#26303f');
  ell(ctx, 0, 3, 9, 14, '#ffffff', null);
  ell(ctx, -14, 2, 4, 10, '#26303f', null, 1, 0.3); ell(ctx, 14, 2, 4, 10, '#26303f', null, 1, -0.3);
  eye(ctx, -4, -9, 1.8); eye(ctx, 4, -9, 1.8);
  poly(ctx, [-3, -5, 3, -5, 0, 0], '#f08a2c', INK, 1);
  ctx.restore();
}

function pine(ctx: Ctx, x: number, y: number, s: number): void {
  rrect(ctx, x - 4 * s, y - 6 * s, 8 * s, 16 * s, 2, '#7a4f2c');
  for (let k = 0; k < 3; k++) {
    const ty = y - 10 * s - k * 18 * s, wd = (30 - k * 7) * s;
    poly(ctx, [x - wd, ty, x, ty - 28 * s, x + wd, ty], '#2f7a52', 'rgba(20,50,30,0.5)');
    poly(ctx, [x - wd * 0.6, ty - 10 * s, x, ty - 28 * s, x + wd * 0.6, ty - 10 * s, x + wd * 0.2, ty - 6 * s, x - wd * 0.2, ty - 8 * s], '#ffffff', null);
  }
}

function winter(ctx: Ctx, t: number): void {
  const live = t >= 0;
  sky(ctx, [[0, '#9fd2f3'], [1, '#eef8ff']], 180);
  // mountains
  poly(ctx, [-20, 170, 70, 60, 150, 170], '#b6c8dc', null);
  poly(ctx, [100, 170, 220, 40, 330, 170], '#a4b8d0', null);
  poly(ctx, [270, 170, 350, 76, 430, 170], '#b6c8dc', null);
  poly(ctx, [52, 82, 70, 60, 88, 82, 78, 78, 70, 86, 60, 78], '#ffffff', null);
  poly(ctx, [196, 68, 220, 40, 244, 68, 230, 62, 220, 72, 208, 62], '#ffffff', null);
  poly(ctx, [334, 96, 350, 76, 366, 96, 356, 92, 350, 100, 342, 92], '#ffffff', null);
  land(ctx, 166, 8, 0.016, 0.9, '#f4f9ff', '#dbe9f6', 220);
  land(ctx, 204, 6, 0.02, 2.6, '#ffffff', '#e0ecf8');
  pine(ctx, 26, 196, 1.1); pine(ctx, 368, 190, 1.2); pine(ctx, 392, 214, 0.8);
  // an igloo
  ctx.save();
  ctx.beginPath(); ctx.arc(92, 226, 38, Math.PI, 0); ctx.closePath();
  ctx.fillStyle = '#f7fbff'; ctx.fill(); ctx.strokeStyle = 'rgba(90,120,160,0.6)'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.clip();
  ctx.strokeStyle = 'rgba(120,150,190,0.45)'; ctx.lineWidth = 1.2;
  for (let r = 0; r < 4; r++) { ctx.beginPath(); ctx.moveTo(50, 226 - r * 10); ctx.lineTo(134, 226 - r * 10); ctx.stroke(); }
  ctx.restore();
  ctx.beginPath(); ctx.arc(92, 226, 12, Math.PI, 0); ctx.closePath(); ctx.fillStyle = '#5a6a86'; ctx.fill();
  snowman(ctx, 206, 236, t);
  // two penguins; one goes for a slide across the snow and comes back round
  penguin(ctx, 300, 246, t, false);
  const sx = live ? ((342 + t * 60 + 40) % 480) - 40 : 342;
  penguin(ctx, sx, live ? 262 : 252, t, live);
  // snow
  ctx.fillStyle = '#ffffff';
  const rng = makeRng(77);
  for (let i = 0; i < 40; i++) {
    const x0 = rng() * 400, y0 = rng() * 300, r = 1 + rng() * 1.8;
    const y = live ? (y0 + t * (24 + r * 10)) % 300 : y0;
    const x = x0 + (live ? Math.sin(t + i) * 6 : 0);
    ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- 7. the volcano

function palm(ctx: Ctx, x: number, y: number, s: number, sway: number): void {
  ctx.strokeStyle = '#a0703c'; ctx.lineWidth = 8 * s; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y + 90 * s); ctx.quadraticCurveTo(x + 12 * s, y + 40 * s, x + 4 * s, y); ctx.stroke();
  ctx.save(); ctx.translate(x + 4 * s, y); ctx.rotate(sway);
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI + (i / 5) * Math.PI;
    ctx.save(); ctx.rotate(a);
    ell(ctx, 22 * s, 4 * s, 24 * s, 7 * s, '#3f9a4a', 'rgba(20,60,20,0.5)', 1.4, 0.25);
    ctx.restore();
  }
  ell(ctx, -3 * s, 4 * s, 4 * s, 4 * s, '#7a4f2c', null); ell(ctx, 4 * s, 6 * s, 4 * s, 4 * s, '#7a4f2c', null);
  ctx.restore();
}

function brachio(ctx: Ctx, x: number, y: number, t: number): void {
  const live = t >= 0;
  const sway = live ? Math.sin(t * 1.1) * 0.1 : 0;
  const tail = live ? Math.sin(t * 2) * 6 : 0;
  ctx.fillStyle = '#6cbf6a'; ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x - 40, y); ctx.quadraticCurveTo(x - 80, y + 6 + tail, x - 100, y - 6 + tail); ctx.quadraticCurveTo(x - 76, y + 20, x - 36, y + 16); ctx.closePath(); ctx.fill(); ctx.stroke();
  for (const lx of [-30, -14, 14, 28]) rrect(ctx, x + lx - 7, y + 4, 14, 36, 5, '#5fb05e');
  ell(ctx, x, y, 48, 28, '#6cbf6a');
  for (const [px, py, r] of [[-20, -12, 5], [-4, -18, 6], [14, -12, 5], [26, -2, 4]]) ell(ctx, x + px, y + py, r, r, '#9bd98a', null);
  ctx.save();
  ctx.translate(x + 34, y - 14);
  ctx.rotate(sway);
  ctx.fillStyle = '#6cbf6a';
  ctx.beginPath(); ctx.moveTo(-8, 8); ctx.quadraticCurveTo(10, -40, 6, -92); ctx.lineTo(22, -92); ctx.quadraticCurveTo(24, -40, 12, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
  ell(ctx, 20, -96, 18, 11, '#6cbf6a');
  eye(ctx, 24, -100, 2.4);
  ctx.strokeStyle = INK; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(28, -94, 6, 0.2, 1.3); ctx.stroke();
  ell(ctx, 34, -98, 1.2, 1, '#2a4a2a', null);
  ctx.restore();
}

function ptero(ctx: Ctx, x: number, y: number, t: number): void {
  const flap = t >= 0 ? Math.sin(t * 6) : 0.4;
  ctx.save(); ctx.translate(x, y);
  for (const sd of [-1, 1]) poly(ctx, [0, 0, sd * 30, -10 - flap * 12, sd * 24, 6], '#d98a54', INK, 1.4);
  ell(ctx, 0, 2, 7, 5, '#e89a62');
  poly(ctx, [4, -2, 22, 2, 6, 4], '#e89a62', INK, 1.2);
  poly(ctx, [2, -4, -8, -12, 0, -2], '#e89a62', INK, 1);
  eye(ctx, 6, -1, 1.2);
  ctx.restore();
}

function dino(ctx: Ctx, t: number): void {
  const live = t >= 0;
  sky(ctx, [[0, '#ffad7a'], [1, '#ffe7b8']], 190);
  // the volcano
  const glow = live ? 0.6 + 0.4 * Math.sin(t * 5) : 0.6;
  poly(ctx, [140, 180, 214, 52, 262, 52, 330, 180], '#8a5a4a', 'rgba(60,30,20,0.5)');
  poly(ctx, [214, 52, 262, 52, 252, 64, 238, 58, 224, 64], `rgba(255,${120 + glow * 60},40,1)`, null);
  ctx.strokeStyle = `rgba(255,${110 + glow * 60},40,0.95)`; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(232, 60); ctx.quadraticCurveTo(222, 92, 228, 116); ctx.moveTo(250, 60); ctx.quadraticCurveTo(262, 84, 256, 104); ctx.stroke();
  // smoke and sparks
  for (let i = 0; i < 5; i++) {
    const age = live ? ((t * 0.5 + i * 0.2) % 1) : i * 0.18;
    ell(ctx, 238 + Math.sin(i * 2 + age * 3) * 8 + age * 24, 46 - age * 50, 8 + age * 14, 7 + age * 11, `rgba(110,100,110,${0.6 - age * 0.5})`, null);
  }
  if (live) for (let i = 0; i < 8; i++) {
    const age = (t * 0.9 + i * 0.125) % 1;
    const a = -Math.PI / 2 + (i - 3.5) * 0.25;
    ell(ctx, 238 + Math.cos(a) * age * 50, 52 + Math.sin(a) * age * 46 + age * age * 50, 2.4, 2.4, `rgba(255,170,40,${1 - age})`, null);
  }
  land(ctx, 172, 6, 0.02, 0.3, '#9fd27a', '#86c66a', 220);
  land(ctx, 210, 4, 0.03, 1.6, '#8cc96a', '#6cb256');
  palm(ctx, 30, 112, 1.1, live ? Math.sin(t * 1.3) * 0.06 : 0);
  palm(ctx, 372, 138, 0.9, live ? Math.sin(t * 1.3 + 1) * 0.06 : 0);
  brachio(ctx, 128, 214, t);
  ptero(ctx, live ? 320 + Math.cos(t * 0.8) * 50 : 320, live ? 96 + Math.sin(t * 1.6) * 16 : 96, t);
  // a nest of eggs, and one of them hatches
  ell(ctx, 302, 270, 40, 12, '#b08a52', 'rgba(70,40,20,0.5)');
  ell(ctx, 280, 258, 10, 13, '#fff6e0'); ell(ctx, 322, 258, 10, 13, '#f6f0ff');
  const hatch = live ? Math.min(1, Math.max(0, (t - 1.2) / 0.8)) : 0;
  if (hatch > 0) {
    ell(ctx, 301, 262 - hatch * 6, 9, 9, '#8fd47a');
    eye(ctx, 298, 258 - hatch * 6, 1.6); eye(ctx, 305, 258 - hatch * 6, 1.6);
    poly(ctx, [290, 262, 293, 256, 297, 262, 301, 255, 305, 262, 309, 256, 312, 262, 312, 270, 290, 270], '#fff8ea', INK, 1.2);
  } else {
    ell(ctx, 301, 254, 11, 15, '#fff8ea');
    ell(ctx, 297, 250, 2.4, 2, '#7fbf7a', null); ell(ctx, 305, 258, 2, 1.8, '#7fbf7a', null);
  }
  tufts(ctx, 53, 18, 222, 296, '#4a9e3e');
}

// ---------------------------------------------------------------- 8. to the moon

function rocket(ctx: Ctx, x: number, y: number, flame: number, t: number): void {
  if (flame > 0) {
    const fl = flame * (0.85 + 0.15 * Math.sin(t * 40));
    poly(ctx, [x - 10, y + 32, x, y + 32 + 46 * fl, x + 10, y + 32], '#ffb43a', null);
    poly(ctx, [x - 5, y + 32, x, y + 32 + 26 * fl, x + 5, y + 32], '#fff2a8', null);
  }
  poly(ctx, [x - 16, y + 18, x - 30, y + 40, x - 14, y + 34], '#e2483e');
  poly(ctx, [x + 16, y + 18, x + 30, y + 40, x + 14, y + 34], '#e2483e');
  ctx.beginPath();
  ctx.moveTo(x, y - 58);
  ctx.bezierCurveTo(x + 22, y - 36, x + 20, y + 10, x + 14, y + 34);
  ctx.lineTo(x - 14, y + 34);
  ctx.bezierCurveTo(x - 20, y + 10, x - 22, y - 36, x, y - 58);
  ctx.fillStyle = '#f6f4f0'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.save(); ctx.clip();
  ctx.fillStyle = '#e2483e'; ctx.fillRect(x - 30, y - 60, 60, 20);
  ctx.fillStyle = 'rgba(0,0,0,0.08)'; ctx.fillRect(x + 6, y - 60, 20, 100);
  ctx.restore();
  ell(ctx, x, y - 14, 9, 9, '#7fd0f5', '#5a6a86', 2.4);
  // a small face at the window: somebody is going to the moon
  ell(ctx, x, y - 12, 5, 5, '#d8a46a', null);
  eye(ctx, x - 2, y - 13, 0.9); eye(ctx, x + 2, y - 13, 0.9);
  ell(ctx, x - 3, y - 20, 4, 2.4, 'rgba(255,255,255,0.6)', null, 1, -0.4);
  rrect(ctx, x - 3, y + 26, 6, 10, 1, '#5a6a86');
}

function space(ctx: Ctx, t: number): void {
  const live = t >= 0;
  sky(ctx, [[0, '#0d1640'], [1, '#32337a']]);
  // soft clouds of colour, so every bit of sky is a bit of sky of its own
  for (const [nx, ny, nr, c] of [[180, 70, 90, '120, 80, 200'], [300, 170, 80, '220, 90, 170'], [60, 170, 70, '60, 140, 220'], [250, 20, 60, '90, 200, 220']] as Array<[number, number, number, string]>) {
    const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
    g.addColorStop(0, `rgba(${c}, 0.42)`); g.addColorStop(1, `rgba(${c}, 0)`);
    ctx.fillStyle = g; ctx.fillRect(nx - nr, ny - nr, nr * 2, nr * 2);
  }
  const rng = makeRng(31);
  for (let i = 0; i < 60; i++) {
    const x = rng() * 400, y = rng() * 250, r = 0.6 + rng() * 1.4, ph = rng() * TAU;
    ctx.globalAlpha = live ? 0.45 + 0.55 * Math.abs(Math.sin(t * 2 + ph)) : 0.4 + 0.6 * Math.abs(Math.sin(ph));
    ell(ctx, x, y, r, r, '#ffffff', null);
  }
  ctx.globalAlpha = 1;
  // a few big twinkles in colour
  for (const [sx, sy, sr, c, ph] of [[150, 30, 7, '#fff4a8', 0], [260, 110, 6, '#a8e6ff', 1], [40, 130, 5, '#ffc2e8', 2], [380, 150, 6, '#fff4a8', 3], [210, 180, 4, '#ffffff', 4], [120, 200, 5, '#a8e6ff', 5]] as Array<[number, number, number, string, number]>) {
    const k = live ? 0.7 + 0.3 * Math.sin(t * 3 + ph) : 1;
    ctx.save(); ctx.translate(sx, sy); ctx.scale(k, k);
    ctx.fillStyle = c;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? sr * 0.28 : sr; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // a little satellite going round
  const stx = live ? 200 + Math.cos(t * 0.6) * 120 : 300, sty = live ? 130 + Math.sin(t * 0.6) * 30 : 140;
  ctx.save(); ctx.translate(stx, sty); ctx.rotate(0.4);
  rrect(ctx, -22, -5, 14, 10, 1, '#4f8fe0', INK, 1); rrect(ctx, 8, -5, 14, 10, 1, '#4f8fe0', INK, 1);
  rrect(ctx, -7, -7, 14, 14, 3, '#e8e8ef');
  ctx.strokeStyle = '#e8e8ef'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(0, -7); ctx.lineTo(0, -14); ctx.stroke();
  ell(ctx, 0, -15, 2, 2, '#e2483e', null);
  ctx.restore();
  // the earth, far away
  ell(ctx, 72, 62, 30, 30, '#3f8fe0', 'rgba(255,255,255,0.5)');
  ctx.save(); ctx.beginPath(); ctx.arc(72, 62, 29, 0, TAU); ctx.clip();
  for (const [px, py, rx, ry] of [[60, 50, 12, 8], [84, 70, 10, 12], [64, 80, 8, 5], [90, 46, 6, 4]]) ell(ctx, px, py, rx, ry, '#5fc06a', null);
  ell(ctx, 72, 36, 18, 5, '#ffffff', null);
  ctx.restore();
  // a ringed planet
  ell(ctx, 336, 72, 20, 20, '#f2a45a');
  ell(ctx, 336, 72, 36, 8, 'rgba(0,0,0,0)', '#ffd78a', 3, -0.35);
  ctx.save(); ctx.beginPath(); ctx.rect(300, 40, 72, 32); ctx.clip(); ell(ctx, 336, 72, 20, 20, '#f2a45a', null); ctx.restore();
  // a comet
  const cx = live ? ((t * 60) % 600) - 100 : 160, cy = live ? 30 + ((t * 60) % 600) * 0.12 : 40;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx - 30, cy - 4); ctx.stroke();
  ell(ctx, cx, cy, 3, 3, '#ffffff', null);
  // the moon's ground
  land(ctx, 238, 8, 0.012, 1.2, '#d3d4dc', '#a7a9b6');
  for (const [mx, my, r] of [[40, 262, 16], [130, 282, 10], [300, 270, 20], [370, 252, 9], [200, 290, 8]]) {
    ell(ctx, mx, my, r, r * 0.4, '#9a9ca8', 'rgba(60,60,80,0.4)');
    ell(ctx, mx + r * 0.15, my + r * 0.06, r * 0.75, r * 0.26, '#b6b8c4', null);
  }
  // a flag
  ctx.strokeStyle = '#d8d8e0'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(96, 250); ctx.lineTo(96, 206); ctx.stroke();
  const fw = live ? Math.sin(t * 3) * 2 : 0;
  poly(ctx, [96, 206, 124, 208 + fw, 124, 222 + fw, 96, 220], '#ffd84a', INK, 1.2);
  // the rocket: on its pad, then up and away, then back down to land again, every eleven seconds
  let ry = 0, flame = 0, smoke = 0;
  if (live) {
    const c = t % 11;
    if (c < 1) { flame = c; smoke = c; }
    else if (c < 5) { const k = c - 1; ry = -k * k * 26; flame = 1; smoke = Math.max(0, 1 - k * 0.5); }
    else if (c < 7) { ry = -500; }
    else { const k = (c - 7) / 4; ry = -340 * (1 - k) * (1 - k); flame = k > 0.6 ? 0.6 : 0.8; smoke = k > 0.85 ? (k - 0.85) * 6 : 0; }
  }
  for (let i = 0; i < 6; i++) {
    if (smoke <= 0) break;
    const sx = 236 + (i - 2.5) * 14 * (0.6 + smoke), sy = 232 - (i % 2) * 6;
    ell(ctx, sx, sy, 10 * smoke + 4, 7 * smoke + 3, `rgba(240,240,248,${0.8 * Math.min(1, smoke)})`, null);
  }
  rocket(ctx, 236, 196 + ry, flame, t);
}

// ---------------------------------------------------------------- the pictures, by name

const PAINT: Record<SceneId, (ctx: Ctx, t: number) => void> = { meadow, farm, sea, city, savanna, winter, dino, space };

/**
 * One picture, filling (0,0)-(w,h). `live` below zero is the still picture the pieces are cut
 * from; from zero up it is the picture come to life, `live` seconds in.
 */
export function paintScene(ctx: Ctx, id: SceneId, w: number, h: number, live: number): void {
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip();
  ctx.scale(w / 400, h / 300);
  ctx.lineJoin = 'round';
  PAINT[id](ctx, live);
  ctx.restore();
}

/**
 * A strip of frame round the picture, on the levels where edge pieces are the way in: the strip
 * is part of the picture, so the pieces that carry it are exactly the edge pieces, and a child sees
 * which ones go round the outside without being told.
 */
export function paintRim(ctx: Ctx, w: number, h: number): void {
  const b = Math.max(4, Math.min(w, h) * 0.035);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.rect(b, b, w - b * 2, h - b * 2);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#ffe0a3'); g.addColorStop(1, '#f2b25c');
  ctx.fillStyle = g; ctx.fill('evenodd');
  ctx.strokeStyle = 'rgba(150, 90, 30, 0.55)'; ctx.lineWidth = Math.max(1, b * 0.18);
  ctx.strokeRect(b, b, w - b * 2, h - b * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  for (let x = b * 2; x < w - b; x += b * 3) { ctx.beginPath(); ctx.arc(x, b / 2, b * 0.18, 0, TAU); ctx.arc(x, h - b / 2, b * 0.18, 0, TAU); ctx.fill(); }
  for (let y = b * 2; y < h - b; y += b * 3) { ctx.beginPath(); ctx.arc(b / 2, y, b * 0.18, 0, TAU); ctx.arc(w - b / 2, y, b * 0.18, 0, TAU); ctx.fill(); }
  ctx.restore();
}

// ---------------------------------------------------------------- pieces

/** The outline of a piece as a path, with its cell's top-left corner at (ox, oy). */
export function piecePath2D(p: Piece, cw: number, ch: number, knob: number, ox = 0, oy = 0): Path2D {
  const path = new Path2D();
  const { segs } = piecePath(p, cw, ch, knob);
  path.moveTo(ox, oy);
  for (const s of segs) path.bezierCurveTo(ox + s.c1x, oy + s.c1y, ox + s.c2x, oy + s.c2y, ox + s.x, oy + s.y);
  path.closePath();
  return path;
}

export interface Sprite { flat: HTMLCanvasElement; lifted: HTMLCanvasElement; margin: number; liftMargin: number }

/**
 * One piece, cut out of the still picture and finished like a real one: a light edge on the
 * top-left, a shade on the bottom-right, and a thin dark line round it. Two copies: as it lies in
 * the board, and with its own shadow under it for when it lies loose or is held.
 */
export function bakePiece(picture: HTMLCanvasElement, p: Piece, cw: number, ch: number, tab: number, knob: number, dpr: number): Sprite {
  const margin = Math.ceil(tab + 4);
  const W = cw + margin * 2, H = ch + margin * 2;
  const flat = document.createElement('canvas');
  flat.width = Math.max(1, Math.ceil(W * dpr)); flat.height = Math.max(1, Math.ceil(H * dpr));
  const c = flat.getContext('2d')!;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const path = piecePath2D(p, cw, ch, knob, margin, margin);
  c.save();
  c.clip(path);
  // the picture canvas is board-sized at the same dpr; draw it so this cell lands on (margin, margin)
  c.drawImage(picture, margin - p.col * cw, margin - p.row * ch, picture.width / dpr, picture.height / dpr);
  const lw = Math.max(1.5, Math.min(cw, ch) * 0.035);
  c.translate(lw * 0.5, lw * 0.5);
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = lw; c.stroke(path);
  c.translate(-lw, -lw);
  c.strokeStyle = 'rgba(40,25,10,0.32)'; c.lineWidth = lw; c.stroke(path);
  c.restore();
  c.strokeStyle = 'rgba(60,40,20,0.45)'; c.lineWidth = 1; c.stroke(path);

  const sh = Math.ceil(Math.min(cw, ch) * 0.12 + 6);
  const lifted = document.createElement('canvas');
  lifted.width = Math.ceil((W + sh * 2) * dpr); lifted.height = Math.ceil((H + sh * 2) * dpr);
  const d = lifted.getContext('2d')!;
  d.setTransform(dpr, 0, 0, dpr, 0, 0);
  d.shadowColor = 'rgba(20, 30, 50, 0.38)'; d.shadowBlur = sh * 0.7; d.shadowOffsetY = sh * 0.3;
  d.drawImage(flat, sh, sh, W, H);
  return { flat, lifted, margin, liftMargin: margin + sh };
}

// ---------------------------------------------------------------- the board

/**
 * The empty board: a wooden tray, the picture faint in it, and where there are outlines, the place
 * of each piece. Drawn once per puzzle into its own canvas; `x`, `y` is the board's corner.
 */
export function paintBoard(ctx: Ctx, w: number, h: number, picture: HTMLCanvasElement | null, ghost: number, outlines: Path2D[]): void {
  const fr = Math.min(16, Math.max(6, Math.min(w, h) * 0.04));
  ctx.save();
  ctx.shadowColor = 'rgba(30,40,60,0.3)'; ctx.shadowBlur = fr * 2; ctx.shadowOffsetY = fr * 0.6;
  const wood = ctx.createLinearGradient(-fr, -fr, w + fr, h + fr);
  wood.addColorStop(0, '#e9b57a'); wood.addColorStop(1, '#c98a4c');
  ctx.fillStyle = wood;
  roundRectPath(ctx, -fr, -fr, w + fr * 2, h + fr * 2, fr * 1.4);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fbf3e4';
  ctx.fillRect(0, 0, w, h);
  if (picture && ghost > 0) {
    ctx.save();
    ctx.globalAlpha = ghost;
    ctx.drawImage(picture, 0, 0, w, h);
    ctx.restore();
    // a little paper over the picture, so it reads as "where it goes" and not as the puzzle done
    ctx.fillStyle = `rgba(251, 243, 228, ${0.18 * ghost})`;
    ctx.fillRect(0, 0, w, h);
  }
  // the inner edge of the tray, a shade along the top and the left
  const lip = ctx.createLinearGradient(0, 0, 0, fr * 1.2);
  lip.addColorStop(0, 'rgba(90,50,20,0.28)'); lip.addColorStop(1, 'rgba(90,50,20,0)');
  ctx.fillStyle = lip; ctx.fillRect(0, 0, w, fr * 1.2);
  ctx.strokeStyle = 'rgba(120,70,30,0.6)'; ctx.lineWidth = 1.5;
  ctx.strokeRect(0, 0, w, h);
  if (outlines.length) {
    ctx.save();
    ctx.lineJoin = 'round';
    for (const p of outlines) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 3.4; ctx.stroke(p);
      ctx.strokeStyle = 'rgba(90,60,30,0.55)'; ctx.lineWidth = 1.6; ctx.setLineDash([7, 5]); ctx.stroke(p); ctx.setLineDash([]);
    }
    ctx.restore();
  }
}

/** The table the board stands on: a soft play mat with a pattern of dots. */
export function paintTable(ctx: Ctx, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#bfe6d6'); g.addColorStop(1, '#9fd3c4');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  for (let y = 12; y < h; y += 34) for (let x = (Math.floor(y / 34) % 2) * 17 + 8; x < w; x += 34) { ctx.beginPath(); ctx.arc(x, y, 3, 0, TAU); ctx.fill(); }
}

// ---------------------------------------------------------------- pictures on buttons

/** An eye: "show me the picture". */
export function iconEye(ctx: Ctx, x: number, y: number, s: number, open: number): void {
  ctx.save(); ctx.translate(x, y);
  ctx.lineWidth = s * 0.12; ctx.strokeStyle = '#2b3a55'; ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-s, 0); ctx.quadraticCurveTo(0, -s * 0.9 * open - s * 0.05, s, 0); ctx.quadraticCurveTo(0, s * 0.9 * open + s * 0.05, -s, 0);
  ctx.fillStyle = '#ffffff'; ctx.fill(); ctx.stroke();
  if (open > 0.3) {
    ell(ctx, 0, 0, s * 0.38, s * 0.38 * open, '#4f8fe0', null);
    ell(ctx, 0, 0, s * 0.17, s * 0.17 * open, '#1d1a22', null);
    ell(ctx, -s * 0.12, -s * 0.12, s * 0.08, s * 0.08, '#ffffff', null);
  }
  ctx.restore();
}

/** A round arrow: "the same again". */
export function iconRetry(ctx: Ctx, x: number, y: number, s: number, colour: string): void {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = colour; ctx.fillStyle = colour; ctx.lineWidth = s * 0.26; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, 0, s * 0.7, -Math.PI * 0.35, Math.PI * 1.25); ctx.stroke();
  const a = -Math.PI * 0.35, ax = Math.cos(a) * s * 0.7, ay = Math.sin(a) * s * 0.7;
  ctx.beginPath(); ctx.moveTo(ax + s * 0.42, ay - s * 0.05); ctx.lineTo(ax - s * 0.18, ay - s * 0.4); ctx.lineTo(ax - s * 0.08, ay + s * 0.3); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** An arrow to the right: "the next one". */
export function iconNext(ctx: Ctx, x: number, y: number, s: number, colour: string): void {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-s * 0.8, -s * 0.22); ctx.lineTo(s * 0.05, -s * 0.22); ctx.lineTo(s * 0.05, -s * 0.62); ctx.lineTo(s * 0.85, 0);
  ctx.lineTo(s * 0.05, s * 0.62); ctx.lineTo(s * 0.05, s * 0.22); ctx.lineTo(-s * 0.8, s * 0.22); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Four little puzzle cards: "all the puzzles". */
export function iconAll(ctx: Ctx, x: number, y: number, s: number, colour: string): void {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = colour;
  const q = s * 0.36;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { roundRectPath(ctx, dx * (q + s * 0.06) - q, dy * (q + s * 0.06) - q, q * 2, q * 2, q * 0.4); ctx.fill(); }
  ctx.restore();
}

/** A quarter-turn arrow, round a piece, for the hand that shows turning. */
export function iconTurn(ctx: Ctx, x: number, y: number, r: number, k: number, alpha: number): void {
  ctx.save(); ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#ffd86b'; ctx.fillStyle = '#ffd86b'; ctx.lineWidth = Math.max(3, r * 0.12); ctx.lineCap = 'round';
  const a0 = -Math.PI * 0.75, a1 = a0 + (Math.PI / 2) * Math.max(0.15, k);
  ctx.shadowColor = 'rgba(60,40,0,0.35)'; ctx.shadowBlur = 4;
  ctx.beginPath(); ctx.arc(0, 0, r, a0, a1); ctx.stroke();
  const hx = Math.cos(a1) * r, hy = Math.sin(a1) * r, tx = -Math.sin(a1), ty = Math.cos(a1);
  const s = Math.max(6, r * 0.28);
  ctx.beginPath(); ctx.moveTo(hx + tx * s, hy + ty * s); ctx.lineTo(hx - ty * s * 0.7, hy + tx * s * 0.7); ctx.lineTo(hx + ty * s * 0.7, hy - tx * s * 0.7); ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** A padlock, for a puzzle that opens after the one before it. */
export function iconLock(ctx: Ctx, x: number, y: number, s: number): void {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = 'rgba(20, 12, 40, 0.7)';
  ctx.beginPath(); ctx.arc(0, 0, s * 1.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffe9a8'; ctx.strokeStyle = 'rgba(43,33,64,0.85)'; ctx.lineWidth = s * 0.2;
  ctx.beginPath(); ctx.arc(0, -s * 0.3, s * 0.45, Math.PI, 0); ctx.stroke();
  roundRectPath(ctx, -s * 0.65, -s * 0.3, s * 1.3, s * 1.0, s * 0.2); ctx.fill(); ctx.stroke();
  ctx.restore();
}
