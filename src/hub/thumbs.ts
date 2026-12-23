/**
 * Small bespoke thumbnails for the things that have no photograph to show.
 *
 * Deliberately self contained: the home page must not pull a whole game's bundle in just to draw a
 * picture the size of a stamp. The one thing borrowed from elsewhere is the drawing of the craft
 * on the two journey cards, because a card that shows a different rocket than the journey does is
 * worse than no card.
 */

import { T } from '../util/lang';
import { drawStip } from '../story/spaceart';
import { drawGerm, drawRedCell, drawWhiteCell } from '../story/buikart';
import { drawBody as drawEvoBody, extent as evoExtent } from '../evo/body';
import { STOPS as EVO_STOPS } from '../evo/data';
import { drawAnglerfish, drawLureGlow, lurePoint } from '../story/seaart';
import { drawCraft } from '../journey/craft';

const TAU = Math.PI * 2;

function fit(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** An aeroplane over sea and an island, in Cloudhopper's own palette. */
export function drawPlaneThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#2f97dc'); sky.addColorStop(1, '#1d6fc2');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  // an island in the lower corner
  ctx.fillStyle = '#6fd3ee';
  ctx.beginPath(); ctx.ellipse(w * 0.62, h * 1.02, w * 0.46, h * 0.34, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8d6a8';
  ctx.beginPath(); ctx.ellipse(w * 0.62, h * 1.04, w * 0.40, h * 0.28, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#86c765';
  ctx.beginPath(); ctx.ellipse(w * 0.62, h * 1.06, w * 0.34, h * 0.24, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3b4250';
  ctx.fillRect(w * 0.54, h * 0.80, w * 0.06, h * 0.26);

  // the route, drawn the way a player draws it
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.setLineDash([4, 5]);
  ctx.beginPath();
  ctx.moveTo(w * 0.12, h * 0.26);
  ctx.quadraticCurveTo(w * 0.42, h * 0.30, w * 0.57, h * 0.72);
  ctx.stroke();
  ctx.setLineDash([]);

  // the aircraft
  ctx.save();
  ctx.translate(w * 0.30, h * 0.30); ctx.rotate(0.5);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(0, 0, w * 0.10, h * 0.035, 0, 0, TAU); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w * 0.01, 0); ctx.lineTo(-w * 0.03, -h * 0.14); ctx.lineTo(-w * 0.055, -h * 0.13);
  ctx.lineTo(-w * 0.035, 0); ctx.lineTo(-w * 0.055, h * 0.13); ctx.lineTo(-w * 0.03, h * 0.14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff6a48';
  ctx.beginPath(); ctx.ellipse(w * 0.055, 0, w * 0.035, h * 0.028, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

/** A constellation on a night sky, in Nachtwacht's palette. */
export function drawStarsThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#070f2b'); sky.addColorStop(1, '#152a5e');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 26; i++) {
    const x = ((i * 73) % 100) / 100 * w, y = ((i * 37) % 100) / 100 * h;
    ctx.globalAlpha = 0.25 + ((i * 13) % 7) / 12;
    ctx.fillStyle = '#cfe0ff';
    ctx.beginPath(); ctx.arc(x, y, 0.8, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;

  const pts: Array<[number, number]> = [[0.50, 0.16], [0.76, 0.44], [0.50, 0.74], [0.24, 0.44]];
  ctx.strokeStyle = '#bcd8ff'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(150,200,255,0.8)'; ctx.shadowBlur = 8;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * w, y * h) : ctx.moveTo(x * w, y * h)));
  ctx.closePath(); ctx.stroke();
  ctx.shadowBlur = 0;
  for (const [x, y] of pts) {
    const g = ctx.createRadialGradient(x * w, y * h, 0, x * w, y * h, 9);
    g.addColorStop(0, 'rgba(210,240,255,0.9)'); g.addColorStop(1, 'rgba(120,160,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x * w, y * h, 9, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x * w, y * h, 2.2, 0, TAU); ctx.fill();
  }
}

/** A green valley with a stream cut through it and a wheel, in Watermolen's palette. */
/**
 * Watermolen: the spring at the top, a channel cut down the slope, a field and the mill.
 * Drawn in the game's own light - sun from the top left, a shadow under everything.
 */
export function drawValleyThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;

  // the slope, lighter where it is high and dry, darker in the hollow the water runs down
  const land = ctx.createLinearGradient(0, 0, 0, h);
  land.addColorStop(0, '#9dbc63');
  land.addColorStop(0.45, '#6fae4c');
  land.addColorStop(1, '#4a8c3e');
  ctx.fillStyle = land;
  ctx.fillRect(0, 0, w, h);
  // a few darker patches, the way grass is never one green
  ctx.fillStyle = 'rgba(46, 96, 44, 0.16)';
  for (const [px, py, pr] of [[0.18, 0.3, 0.3], [0.78, 0.22, 0.26], [0.62, 0.78, 0.3]] as const) {
    ctx.beginPath();
    ctx.ellipse(w * px, h * py, w * pr, h * pr * 0.9, 0, 0, TAU);
    ctx.fill();
  }

  // the channel, dug from the spring down towards the field
  const path = (k: number): { x: number; y: number } => ({
    x: w * (0.22 + k * 0.22 + Math.sin(k * 3.6) * 0.035),
    y: h * (0.2 + k * 0.48),
  });
  const trace = (): void => {
    ctx.beginPath();
    const a = path(0);
    ctx.moveTo(a.x, a.y);
    for (let i = 1; i <= 12; i++) { const q = path(i / 12); ctx.lineTo(q.x, q.y); }
  };
  ctx.strokeStyle = 'rgba(78, 54, 30, 0.45)';
  ctx.lineWidth = h * 0.1;
  ctx.lineCap = 'round';
  trace(); ctx.stroke();
  const water = ctx.createLinearGradient(0, h * 0.2, 0, h * 0.7);
  water.addColorStop(0, '#8fdcf4');
  water.addColorStop(1, '#2e86c4');
  ctx.strokeStyle = water;
  ctx.lineWidth = h * 0.055;
  trace(); ctx.stroke();

  // the spring, welling up between stones
  const sx0 = w * 0.22, sy0 = h * 0.2;
  ctx.fillStyle = 'rgba(24, 38, 30, 0.25)';
  ctx.beginPath(); ctx.ellipse(sx0, sy0 + h * 0.04, w * 0.09, h * 0.05, 0, 0, TAU); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + (i / 4) * Math.PI;
    const sg = ctx.createLinearGradient(0, sy0 - h * 0.06, 0, sy0 + h * 0.06);
    sg.addColorStop(0, '#cbc4bb');
    sg.addColorStop(1, '#7d766f');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.ellipse(sx0 + Math.cos(a) * w * 0.07, sy0 + Math.sin(a) * h * 0.05, w * 0.028, h * 0.026, 0, 0, TAU);
    ctx.fill();
  }
  const spring = ctx.createRadialGradient(sx0, sy0 - h * 0.01, 0, sx0, sy0, w * 0.055);
  spring.addColorStop(0, '#eafaff');
  spring.addColorStop(1, '#2b8fc9');
  ctx.fillStyle = spring;
  ctx.beginPath(); ctx.ellipse(sx0, sy0, w * 0.05, h * 0.04, 0, 0, TAU); ctx.fill();

  // the field the water runs into
  const fx = w * 0.46, fy = h * 0.74;
  ctx.fillStyle = 'rgba(24, 38, 30, 0.28)';
  ctx.beginPath(); ctx.ellipse(fx, fy + h * 0.14, w * 0.2, h * 0.06, 0, 0, TAU); ctx.fill();
  const soil = ctx.createLinearGradient(0, fy - h * 0.12, 0, fy + h * 0.14);
  soil.addColorStop(0, '#7a5837');
  soil.addColorStop(1, '#4a2d16');
  ctx.fillStyle = soil;
  ctx.beginPath();
  ctx.roundRect(fx - w * 0.18, fy - h * 0.12, w * 0.36, h * 0.26, h * 0.04);
  ctx.fill();
  ctx.fillStyle = 'rgba(70, 150, 200, 0.4)';
  ctx.beginPath();
  ctx.ellipse(fx - w * 0.04, fy - h * 0.07, w * 0.14, h * 0.035, 0, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#7fae4a';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  for (let i = 0; i < 8; i++) {
    const px = fx - w * 0.15 + i * w * 0.043;
    const hh = h * (0.1 + (i % 3) * 0.014);
    ctx.beginPath();
    ctx.moveTo(px, fy + h * 0.11);
    ctx.quadraticCurveTo(px + w * 0.004, fy + h * 0.11 - hh * 0.6, px + w * 0.012, fy + h * 0.11 - hh);
    ctx.stroke();
  }

  // the mill: a house with a red roof and a wheel on its flank
  const mx = w * 0.72, my = h * 0.5;
  ctx.fillStyle = 'rgba(24, 38, 30, 0.3)';
  ctx.beginPath(); ctx.ellipse(mx + w * 0.02, my + h * 0.19, w * 0.15, h * 0.06, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e6d8c0';
  ctx.fillRect(mx - w * 0.02, my - h * 0.1, w * 0.16, h * 0.28);
  ctx.fillStyle = '#c0674f';
  ctx.beginPath();
  ctx.moveTo(mx - w * 0.05, my - h * 0.09);
  ctx.lineTo(mx + w * 0.06, my - h * 0.28);
  ctx.lineTo(mx + w * 0.17, my - h * 0.09);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd88a';
  ctx.fillRect(mx + w * 0.03, my + h * 0.01, w * 0.05, h * 0.08);
  ctx.strokeStyle = '#7a5130';
  ctx.lineWidth = Math.max(2, w * 0.018);
  const wr = h * 0.17;
  ctx.beginPath(); ctx.arc(mx - w * 0.05, my + h * 0.04, wr, 0, TAU); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ctx.beginPath();
    ctx.moveTo(mx - w * 0.05, my + h * 0.04);
    ctx.lineTo(mx - w * 0.05 + Math.cos(a) * wr, my + h * 0.04 + Math.sin(a) * wr);
    ctx.stroke();
  }
}

/** Getijdenpoel: the tide above, the sand below, and a crab on its way to a pool. */
export function drawTideThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const shore = h * 0.6;
  const sea = ctx.createLinearGradient(0, 0, 0, shore);
  sea.addColorStop(0, '#1064a6');
  sea.addColorStop(0.5, '#2b90cf');
  sea.addColorStop(1, '#69c9e6');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, w, shore);
  ctx.strokeStyle = 'rgba(255,255,255,0.3)';
  ctx.lineWidth = 1.4;
  for (let k = 1; k <= 3; k++) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += 6) ctx.lineTo(x, shore * (k / 4) + Math.sin(x * 0.06 + k) * 2.4);
    ctx.stroke();
  }
  const sand = ctx.createLinearGradient(0, shore, 0, h);
  sand.addColorStop(0, '#dcc18d');
  sand.addColorStop(1, '#f3e3bd');
  ctx.fillStyle = sand;
  ctx.fillRect(0, shore - 1, w, h - shore + 1);
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  for (let x = 0; x <= w; x += 5) ctx.lineTo(x, shore + Math.sin(x * 0.07) * 2.6);
  ctx.stroke();

  // two pools in the rock, one green and one red
  const pool = (px: number, colour: string): void => {
    ctx.fillStyle = 'rgba(24, 38, 30, 0.25)';
    ctx.beginPath(); ctx.ellipse(px, h * 0.87, w * 0.14, h * 0.07, 0, 0, TAU); ctx.fill();
    const rim = ctx.createLinearGradient(px - w * 0.13, 0, px + w * 0.13, 0);
    rim.addColorStop(0, '#e2d2b2');
    rim.addColorStop(1, '#8d7a63');
    ctx.fillStyle = rim;
    ctx.beginPath(); ctx.ellipse(px, h * 0.83, w * 0.14, h * 0.1, 0, 0, TAU); ctx.fill();
    const wg = ctx.createRadialGradient(px - w * 0.03, h * 0.8, 0, px, h * 0.83, w * 0.11);
    wg.addColorStop(0, '#a8ecfa');
    wg.addColorStop(1, '#2585bb');
    ctx.fillStyle = wg;
    ctx.beginPath(); ctx.ellipse(px, h * 0.83, w * 0.11, h * 0.075, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.arc(px, h * 0.82, w * 0.045, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  };
  pool(w * 0.28, '#5fae6a');
  pool(w * 0.72, '#e0574a');

  // a crab drifting in on the tide
  const cx = w * 0.52, cy = h * 0.3, r = h * 0.15;
  ctx.fillStyle = 'rgba(10, 40, 70, 0.28)';
  ctx.beginPath(); ctx.ellipse(cx + r * 0.2, cy + r * 0.8, r * 1.1, r * 0.4, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#b8402f';
  ctx.lineWidth = Math.max(1.4, r * 0.18);
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const a = 0.3 + i * 0.42;
      ctx.beginPath();
      ctx.moveTo(cx + side * r * 0.5, cy + r * 0.1);
      ctx.lineTo(cx + side * Math.cos(a) * r * 1.5, cy + Math.sin(a) * r * 1.1);
      ctx.stroke();
    }
    ctx.fillStyle = '#e0574a';
    ctx.beginPath(); ctx.arc(cx + side * r * 1.1, cy - r * 0.5, r * 0.34, 0, TAU); ctx.fill();
  }
  const body = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  body.addColorStop(0, '#f08a7a');
  body.addColorStop(1, '#c14634');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.76, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx - r * 0.34, cy - r * 0.78, r * 0.2, 0, TAU); ctx.arc(cx + r * 0.34, cy - r * 0.78, r * 0.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1a2a3d';
  ctx.beginPath(); ctx.arc(cx - r * 0.3, cy - r * 0.76, r * 0.1, 0, TAU); ctx.arc(cx + r * 0.38, cy - r * 0.76, r * 0.1, 0, TAU); ctx.fill();
}

/** Marktdag: the awning, the counter, a basket and three apples on an order card. */
export function drawMarketThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#bfe4f6');
  sky.addColorStop(1, '#f0e3c4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // the awning, with a scalloped edge
  const ah = h * 0.2;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, ah);
  for (let i = 8; i > 0; i--) {
    const x0 = (i / 8) * w, x1 = ((i - 1) / 8) * w;
    ctx.quadraticCurveTo((x0 + x1) / 2, ah + h * 0.05, x1, ah);
  }
  ctx.closePath();
  ctx.clip();
  for (let i = 0; i * (w / 8) < w; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#e0574a' : '#fff6ea';
    ctx.fillRect(i * (w / 8), 0, w / 8, ah + h * 0.06);
  }
  ctx.restore();

  // the counter
  const cy = h * 0.72;
  const front = ctx.createLinearGradient(0, cy, 0, h);
  front.addColorStop(0, '#a9783f');
  front.addColorStop(1, '#8a6033');
  ctx.fillStyle = front;
  ctx.fillRect(0, cy, w, h - cy);
  ctx.fillStyle = '#e7c08a';
  ctx.fillRect(0, cy - h * 0.03, w, h * 0.05);

  // an apple, drawn the way the game draws it
  const apple = (ax: number, ay: number, ar: number): void => {
    ctx.fillStyle = 'rgba(24, 38, 30, 0.22)';
    ctx.beginPath(); ctx.ellipse(ax, ay + ar, ar * 0.8, ar * 0.28, 0, 0, TAU); ctx.fill();
    const g = ctx.createRadialGradient(ax - ar * 0.3, ay - ar * 0.35, ar * 0.1, ax, ay, ar * 1.15);
    g.addColorStop(0, '#f08a7a');
    g.addColorStop(0.45, '#e0503f');
    g.addColorStop(1, '#a5301f');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ax, ay - ar * 0.7);
    ctx.bezierCurveTo(ax + ar * 1.15, ay - ar, ax + ar * 1.1, ay + ar * 0.75, ax, ay + ar * 0.95);
    ctx.bezierCurveTo(ax - ar * 1.1, ay + ar * 0.75, ax - ar * 1.15, ay - ar, ax, ay - ar * 0.7);
    ctx.fill();
    ctx.fillStyle = '#5fae5a';
    ctx.beginPath(); ctx.ellipse(ax + ar * 0.4, ay - ar * 1.05, ar * 0.36, ar * 0.18, -0.5, 0, TAU); ctx.fill();
  };

  // the basket on the counter
  const bx = w * 0.32, bw = w * 0.3, bt = h * 0.42;
  ctx.fillStyle = 'rgba(24, 38, 30, 0.25)';
  ctx.beginPath(); ctx.ellipse(bx + bw / 2, cy + h * 0.02, bw * 0.5, h * 0.04, 0, 0, TAU); ctx.fill();
  const body = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  body.addColorStop(0, '#c79457');
  body.addColorStop(0.35, '#e3b97c');
  body.addColorStop(1, '#a9773f');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(bx, bt);
  ctx.lineTo(bx + bw, bt);
  ctx.lineTo(bx + bw * 0.86, cy + h * 0.01);
  ctx.lineTo(bx + bw * 0.14, cy + h * 0.01);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(96,58,24,0.28)';
  ctx.lineWidth = 1;
  for (let y = bt + h * 0.05; y < cy; y += h * 0.05) {
    ctx.beginPath(); ctx.moveTo(bx + bw * 0.06, y); ctx.lineTo(bx + bw * 0.94, y); ctx.stroke();
  }
  ctx.fillStyle = '#e8c089';
  ctx.beginPath(); ctx.roundRect(bx - bw * 0.03, bt - h * 0.05, bw * 1.06, h * 0.07, h * 0.035); ctx.fill();
  apple(bx + bw * 0.34, cy - h * 0.06, w * 0.05);
  apple(bx + bw * 0.68, cy - h * 0.06, w * 0.05);

  // the order card: a numeral and that many apples
  const cardX = w * 0.66, cardY = h * 0.3, cardW = w * 0.3, cardH = h * 0.22;
  ctx.fillStyle = 'rgba(30, 20, 10, 0.2)';
  ctx.beginPath(); ctx.roundRect(cardX + 2, cardY + 3, cardW, cardH, h * 0.04); ctx.fill();
  ctx.fillStyle = '#fffdf4';
  ctx.beginPath(); ctx.roundRect(cardX, cardY, cardW, cardH, h * 0.04); ctx.fill();
  ctx.fillStyle = '#2d1f10';
  ctx.font = `900 ${Math.round(h * 0.16)}px Nunito, system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('2', cardX + cardW * 0.12, cardY + cardH * 0.7);
  apple(cardX + cardW * 0.52, cardY + cardH * 0.48, w * 0.032);
  apple(cardX + cardW * 0.78, cardY + cardH * 0.48, w * 0.032);
}

/** Opgraving: the trench, half the rock brushed off, and a bone coming clear. */
export function drawDigThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sand = ctx.createLinearGradient(0, 0, 0, h);
  sand.addColorStop(0, '#e7cd9f');
  sand.addColorStop(1, '#cfae7e');
  ctx.fillStyle = sand;
  ctx.fillRect(0, 0, w, h);

  // the trench, cut into the ground
  const t = { x: w * 0.1, y: h * 0.16, w: w * 0.8, h: h * 0.68 };
  ctx.fillStyle = '#c3a274';
  ctx.beginPath(); ctx.roundRect(t.x - w * 0.03, t.y - h * 0.04, t.w + w * 0.06, t.h + h * 0.08, h * 0.08); ctx.fill();
  const floor = ctx.createLinearGradient(0, t.y, 0, t.y + t.h);
  floor.addColorStop(0, '#6d5c48');
  floor.addColorStop(1, '#4f4234');
  ctx.fillStyle = floor;
  ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, h * 0.06); ctx.fill();

  ctx.save();
  ctx.beginPath(); ctx.roundRect(t.x, t.y, t.w, t.h, h * 0.06); ctx.clip();
  // a bone, part of it still under the rock
  ctx.fillStyle = '#e8ddc4';
  ctx.save();
  ctx.translate(t.x + t.w * 0.5, t.y + t.h * 0.5);
  ctx.rotate(-0.35);
  ctx.beginPath(); ctx.roundRect(-t.w * 0.3, -t.h * 0.07, t.w * 0.6, t.h * 0.14, t.h * 0.07); ctx.fill();
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.arc(sx * t.w * 0.32, -t.h * 0.08, t.h * 0.09, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(sx * t.w * 0.32, t.h * 0.08, t.h * 0.09, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // the rock still covering the right half
  const rock = ctx.createLinearGradient(t.x + t.w * 0.35, 0, t.x + t.w, 0);
  rock.addColorStop(0, 'rgba(164, 142, 112, 0)');
  rock.addColorStop(0.18, 'rgba(164, 142, 112, 0.97)');
  rock.addColorStop(1, 'rgba(142, 122, 96, 1)');
  ctx.fillStyle = rock;
  ctx.fillRect(t.x + t.w * 0.35, t.y, t.w * 0.65, t.h);
  ctx.fillStyle = 'rgba(74, 58, 40, 0.18)';
  for (let i = 0; i < 26; i++) {
    const rx = t.x + t.w * (0.4 + Math.random() * 0.58);
    const ry = t.y + t.h * (0.06 + Math.random() * 0.88);
    ctx.beginPath(); ctx.arc(rx, ry, h * 0.012, 0, TAU); ctx.fill();
  }
  ctx.restore();

  // the brush that took the rest off
  ctx.save();
  ctx.translate(t.x + t.w * 0.3, t.y + t.h * 0.8);
  ctx.rotate(-0.7);
  ctx.fillStyle = '#b08a58';
  ctx.beginPath(); ctx.roundRect(-w * 0.012, 0, w * 0.024, h * 0.26, w * 0.012); ctx.fill();
  ctx.fillStyle = '#9aa3ad';
  ctx.beginPath(); ctx.roundRect(-w * 0.016, -h * 0.07, w * 0.032, h * 0.08, w * 0.008); ctx.fill();
  ctx.strokeStyle = '#f0dcb4';
  ctx.lineWidth = Math.max(1, w * 0.008);
  ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * w * 0.005, -h * 0.07);
    ctx.lineTo(i * w * 0.011, -h * 0.17);
    ctx.stroke();
  }
  ctx.restore();
}

/** Stuifzwam: a puffball about to go off, the squares it will reach marked, and a pot in the way. */
export function drawPuffThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const cell = h / 3.4;
  // moss, with stone pillars on the even squares
  const moss = ctx.createLinearGradient(0, 0, 0, h);
  moss.addColorStop(0, '#5f9147');
  moss.addColorStop(1, '#3d6632');
  ctx.fillStyle = moss;
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y * cell < h + cell; y++) {
    for (let x = 0; x * cell < w + cell; x++) {
      if (x % 2 === 1 || y % 2 === 1) continue;
      const px = x * cell, py = y * cell;
      ctx.fillStyle = 'rgba(24, 38, 30, 0.3)';
      ctx.beginPath();
      ctx.ellipse(px + cell * 0.55, py + cell * 0.9, cell * 0.42, cell * 0.14, 0, 0, TAU);
      ctx.fill();
      const face = ctx.createLinearGradient(px, py + cell * 0.3, px, py + cell);
      face.addColorStop(0, '#6a6156');
      face.addColorStop(1, '#443e36');
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.roundRect(px + cell * 0.06, py + cell * 0.3, cell * 0.88, cell * 0.64, cell * 0.1);
      ctx.fill();
      const top = ctx.createLinearGradient(px, py, px + cell, py + cell);
      top.addColorStop(0, '#a79d8c');
      top.addColorStop(1, '#7b7265');
      ctx.fillStyle = top;
      ctx.beginPath();
      ctx.roundRect(px + cell * 0.06, py + cell * 0.08, cell * 0.88, cell * 0.48, cell * 0.1);
      ctx.fill();
      ctx.fillStyle = 'rgba(96, 142, 74, 0.5)';
      ctx.beginPath();
      ctx.ellipse(px + cell * 0.4, py + cell * 0.5, cell * 0.16, cell * 0.08, 0, 0, TAU);
      ctx.fill();
    }
  }

  // the squares the puffball will reach, counted out in dots
  const bx = cell * 1.0, by = cell * 1.0;
  for (const [dx, dy, n] of [[0, 0, 0], [1, 0, 1], [2, 0, 2], [0, 1, 1]] as const) {
    const px = bx + dx * cell, py = by + dy * cell;
    ctx.fillStyle = 'rgba(255, 206, 96, 0.5)';
    ctx.fillRect(px, py, cell, cell);
    ctx.strokeStyle = 'rgba(255, 234, 170, 0.85)';
    ctx.lineWidth = Math.max(1.2, cell * 0.05);
    ctx.strokeRect(px + cell * 0.06, py + cell * 0.06, cell * 0.88, cell * 0.88);
    for (let i = 0; i < n; i++) {
      const ox = (i - (n - 1) / 2) * cell * 0.2;
      ctx.fillStyle = 'rgba(92, 56, 20, 0.45)';
      ctx.beginPath(); ctx.arc(px + cell / 2 + ox, py + cell / 2 + cell * 0.02, cell * 0.085, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fffaea';
      ctx.beginPath(); ctx.arc(px + cell / 2 + ox, py + cell / 2, cell * 0.08, 0, TAU); ctx.fill();
    }
  }

  // a pot standing in the way
  const potX = bx + cell * 2.5, potY = by + cell * 0.56;
  ctx.fillStyle = 'rgba(24, 38, 30, 0.3)';
  ctx.beginPath(); ctx.ellipse(potX, potY + cell * 0.3, cell * 0.3, cell * 0.1, 0, 0, TAU); ctx.fill();
  const pot = ctx.createLinearGradient(potX - cell * 0.3, potY - cell * 0.3, potX + cell * 0.3, potY + cell * 0.3);
  pot.addColorStop(0, '#d79a6a');
  pot.addColorStop(1, '#8d5836');
  ctx.fillStyle = pot;
  ctx.beginPath();
  ctx.moveTo(potX - cell * 0.28, potY - cell * 0.18);
  ctx.quadraticCurveTo(potX - cell * 0.34, potY + cell * 0.16, potX - cell * 0.16, potY + cell * 0.3);
  ctx.lineTo(potX + cell * 0.16, potY + cell * 0.3);
  ctx.quadraticCurveTo(potX + cell * 0.34, potY + cell * 0.16, potX + cell * 0.28, potY - cell * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e0a878';
  ctx.beginPath(); ctx.ellipse(potX, potY - cell * 0.18, cell * 0.3, cell * 0.09, 0, 0, TAU); ctx.fill();

  // the puffball, with how far it reaches on its cap
  const px2 = bx + cell * 0.5, py2 = by + cell * 0.58;
  const r = cell * 0.34;
  ctx.fillStyle = 'rgba(24, 38, 30, 0.3)';
  ctx.beginPath(); ctx.ellipse(px2, py2 + r * 0.85, r * 1.1, r * 0.3, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#efe2c6';
  ctx.beginPath(); ctx.roundRect(px2 - r * 0.26, py2 - r * 0.1, r * 0.52, r * 0.95, r * 0.2); ctx.fill();
  const cap = ctx.createRadialGradient(px2 - r * 0.3, py2 - r * 0.4, r * 0.1, px2, py2, r * 1.2);
  cap.addColorStop(0, '#fff6ee');
  cap.addColorStop(0.55, '#f2b7a6');
  cap.addColorStop(1, '#d97a66');
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.ellipse(px2, py2 - r * 0.1, r, r * 0.86, 0, Math.PI, 0);
  ctx.ellipse(px2, py2 - r * 0.1, r, r * 0.5, 0, 0, Math.PI);
  ctx.fill();
  ctx.fillStyle = '#5a3326';
  ctx.font = `900 ${Math.round(cell * 0.3)}px Nunito, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText('2', px2, py2 - r * 0.18);
  ctx.textAlign = 'left';
}

/** A rocket leaving the pad, with the Moon waiting at the top of the card. */
export function drawMoonThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;

  // the sky the rocket is climbing out of: blue at the bottom, space at the top
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#0a1330');
  sky.addColorStop(0.45, '#2a4f8d');
  sky.addColorStop(1, '#79b4e6');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 18; i++) {
    const x = ((i * 61) % 100) / 100 * w, y = ((i * 29) % 100) / 100 * h * 0.5;
    ctx.globalAlpha = 0.5 - y / h;
    ctx.fillStyle = '#dce8ff';
    ctx.beginPath(); ctx.arc(x, y, 0.8, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // the Moon, which is what the whole game is aiming at
  const mx = w * 0.78, my = h * 0.2, mr = Math.min(w, h) * 0.13;
  const moon = ctx.createRadialGradient(mx - mr * 0.35, my - mr * 0.35, mr * 0.15, mx, my, mr);
  moon.addColorStop(0, '#fdfbf3');
  moon.addColorStop(1, '#c8c2b2');
  ctx.fillStyle = moon;
  ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(150, 144, 130, 0.5)';
  for (const [dx, dy, r] of [[-0.3, 0.1, 0.22], [0.25, -0.2, 0.16], [0.1, 0.4, 0.13]] as const) {
    ctx.beginPath(); ctx.arc(mx + dx * mr, my + dy * mr, r * mr, 0, TAU); ctx.fill();
  }

  // the ground it has just left, far enough below to leave room for the flame
  ctx.fillStyle = '#6b6a5c';
  ctx.beginPath(); ctx.ellipse(w * 0.5, h * 1.18, w * 0.8, h * 0.22, 0, 0, TAU); ctx.fill();

  // the rocket, the same stack the game starts you with: engine, tank, capsule
  const rx = w * 0.36, ry = h * 0.54;
  const u = Math.min(w, h) * 0.10;
  const tube = (y: number, tall: number, a: string, b: string): void => {
    const g = ctx.createLinearGradient(rx - u, 0, rx + u, 0);
    g.addColorStop(0, b); g.addColorStop(0.35, a); g.addColorStop(1, b);
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(rx - u, y, u * 2, tall, u * 0.18); ctx.fill();
  };
  ctx.save();
  ctx.translate(0, 0);
  ctx.rotate(0);
  // exhaust
  const fl = ctx.createLinearGradient(0, ry + u * 2.6, 0, ry + u * 6);
  fl.addColorStop(0, 'rgba(255,244,214,0.95)');
  fl.addColorStop(0.5, 'rgba(255,170,60,0.8)');
  fl.addColorStop(1, 'rgba(255,110,40,0)');
  ctx.fillStyle = fl;
  ctx.beginPath();
  ctx.moveTo(rx - u * 0.6, ry + u * 2.6);
  ctx.quadraticCurveTo(rx, ry + u * 6.4, rx + u * 0.6, ry + u * 2.6);
  ctx.closePath(); ctx.fill();

  tube(ry - u * 2.6, u * 4.6, '#f4f6f8', '#b9c2cc');      // tank
  ctx.fillStyle = '#e0483a';
  ctx.fillRect(rx - u, ry - u * 1.1, u * 2, u * 0.3);      // the stripe
  ctx.fillStyle = '#2f3a47';                               // engine bell
  ctx.beginPath();
  ctx.moveTo(rx - u * 0.42, ry + u * 2);
  ctx.lineTo(rx + u * 0.42, ry + u * 2);
  ctx.lineTo(rx + u * 0.78, ry + u * 2.7);
  ctx.lineTo(rx - u * 0.78, ry + u * 2.7);
  ctx.closePath(); ctx.fill();
  const nose = ctx.createLinearGradient(rx - u, 0, rx + u, 0);
  nose.addColorStop(0, '#e8ecf1'); nose.addColorStop(0.35, '#ffffff'); nose.addColorStop(1, '#aeb8c4');
  ctx.fillStyle = nose;
  ctx.beginPath();
  ctx.moveTo(rx, ry - u * 4.6);
  ctx.quadraticCurveTo(rx + u * 0.95, ry - u * 3.1, rx + u * 0.95, ry - u * 2.5);
  ctx.lineTo(rx - u * 0.95, ry - u * 2.5);
  ctx.quadraticCurveTo(rx - u * 0.95, ry - u * 3.1, rx, ry - u * 4.6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6ec6ef';
  ctx.beginPath(); ctx.arc(rx, ry - u * 3.1, u * 0.3, 0, TAU); ctx.fill();
  ctx.restore();
}

/**
 * A schoolroom clock at twenty past three, with the digital time beside it.
 *
 * Twenty past is deliberate: the short hand is a third of the way from the three to the four, so
 * the card shows at a glance the thing the game is about - the hour hand does not sit on a number.
 */
export function drawClockThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;

  // the wall: warm above, panelling below, the same room the game is played in
  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#b6dcef');
  wall.addColorStop(0.5, '#e3eff4');
  wall.addColorStop(0.68, '#f2e3c6');
  wall.addColorStop(1, '#ddc296');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(146, 106, 58, 0.35)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, h * 0.68); ctx.lineTo(w, h * 0.68); ctx.stroke();

  const cx = w * 0.38, cy = h * 0.46, r = Math.min(w * 0.3, h * 0.38);
  const dr = r * 0.86;

  ctx.save();
  ctx.shadowColor = 'rgba(20, 45, 70, 0.3)'; ctx.shadowBlur = r * 0.3; ctx.shadowOffsetY = r * 0.12;
  const rim = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  rim.addColorStop(0, '#fbdc9a'); rim.addColorStop(0.45, '#f6c96a'); rim.addColorStop(1, '#c98a2c');
  ctx.fillStyle = rim;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.restore();

  const dial = ctx.createRadialGradient(cx - dr * 0.4, cy - dr * 0.4, dr * 0.1, cx, cy, dr);
  dial.addColorStop(0, '#ffffff'); dial.addColorStop(1, '#eee3ce');
  ctx.fillStyle = dial;
  ctx.beginPath(); ctx.arc(cx, cy, dr, 0, TAU); ctx.fill();

  // the twelve heavy ticks, which is what makes it read as a clock at stamp size
  ctx.strokeStyle = 'rgba(32, 65, 92, 0.85)'; ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU - Math.PI / 2;
    ctx.lineWidth = Math.max(1, dr * 0.075);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * dr * 0.78, cy + Math.sin(a) * dr * 0.78);
    ctx.lineTo(cx + Math.cos(a) * dr * 0.93, cy + Math.sin(a) * dr * 0.93);
    ctx.stroke();
  }

  // twenty past three: the hour hand a third of the way on, not parked on the numeral
  const hand = (len: number, turns: number, width: number, tone: string): void => {
    const a = turns * TAU - Math.PI / 2;
    ctx.strokeStyle = tone; ctx.lineWidth = width; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(a) * dr * 0.1, cy - Math.sin(a) * dr * 0.1);
    ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
    ctx.stroke();
  };
  hand(dr * 0.5, (3 + 20 / 60) / 12, Math.max(2, dr * 0.14), '#20415c');
  hand(dr * 0.78, 20 / 60, Math.max(1.5, dr * 0.09), '#2f6d94');
  ctx.fillStyle = '#c98a2c';
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.5, dr * 0.09), 0, TAU); ctx.fill();

  // the digital clock it has to be turned into
  const bw = w * 0.32, bh = bw * 0.44, bx = w * 0.73, by = h * 0.52;
  ctx.fillStyle = '#1b3b52';
  ctx.beginPath(); ctx.roundRect(bx - bw / 2, by - bh / 2, bw, bh, bh * 0.24); ctx.fill();
  ctx.fillStyle = '#123040';
  ctx.beginPath(); ctx.roundRect(bx - bw * 0.43, by - bh * 0.31, bw * 0.86, bh * 0.62, bh * 0.14); ctx.fill();
  ctx.fillStyle = '#7ef0c8';
  ctx.font = `900 ${Math.round(bh * 0.42)}px Nunito, system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('3:20', bx, by + bh * 0.02);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

/** A page of the animal book: four cards of animals on a warm paper ground. */
export function drawAnimalsThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const paper = ctx.createLinearGradient(0, 0, 0, h);
  paper.addColorStop(0, '#f7f2e4'); paper.addColorStop(1, '#e7ddc6');
  ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h);

  // the fold down the middle of an open book
  ctx.fillStyle = 'rgba(120, 100, 70, 0.10)';
  ctx.fillRect(w * 0.495, 0, w * 0.014, h);

  // four little animals, one to a card, drawn in a hundred by hundred box apiece
  const beast: Array<(g: CanvasRenderingContext2D) => void> = [
    g => {                                     // a four legged animal
      for (const x of [34, 45, 62, 73]) { g.beginPath(); g.roundRect(x - 4, 52, 8, 34, 4); g.fill(); }
      g.beginPath(); g.ellipse(52, 47, 27, 16, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(28, 43); g.quadraticCurveTo(12, 34, 7, 20);
      g.quadraticCurveTo(19, 30, 32, 40); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(63, 35); g.quadraticCurveTo(75, 34, 80, 22);
      g.lineTo(90, 26); g.quadraticCurveTo(84, 43, 70, 52); g.closePath(); g.fill();
      g.beginPath(); g.ellipse(84, 27, 10, 8, -0.2, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(79, 17, 3, 6, -0.4, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(87, 15, 3, 6, -0.1, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(88, 21); g.quadraticCurveTo(99, 23, 98, 30);
      g.quadraticCurveTo(92, 34, 86, 33); g.closePath(); g.fill();
    },
    g => {                                     // a bird
      g.beginPath(); g.moveTo(30, 52); g.lineTo(5, 70); g.lineTo(11, 74);
      g.lineTo(34, 62); g.closePath(); g.fill();
      for (const x of [52, 61]) { g.beginPath(); g.roundRect(x - 2, 66, 4, 22, 2); g.fill(); }
      g.beginPath(); g.ellipse(54, 50, 25, 18, -0.22, 0, TAU); g.fill();
      g.beginPath(); g.arc(76, 29, 11, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(85, 24); g.lineTo(99, 30); g.lineTo(85, 35); g.closePath(); g.fill();
    },
    g => {                                     // a butterfly
      for (const s of [-1, 1]) {
        g.save(); g.translate(50, 50); g.scale(s, 1);
        g.beginPath(); g.moveTo(2, -8); g.quadraticCurveTo(22, -44, 43, -36);
        g.quadraticCurveTo(50, -19, 31, 0); g.quadraticCurveTo(15, 4, 2, -8); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(3, 2); g.quadraticCurveTo(27, 2, 35, 17);
        g.quadraticCurveTo(39, 34, 21, 36); g.quadraticCurveTo(6, 32, 3, 11); g.closePath(); g.fill();
        g.restore();
      }
      g.beginPath(); g.ellipse(50, 50, 5, 25, 0, 0, TAU); g.fill();
      g.beginPath(); g.arc(50, 29, 6, 0, TAU); g.fill();
    },
    g => {                                     // a fish
      g.beginPath(); g.moveTo(20, 50); g.lineTo(3, 31); g.lineTo(7, 50);
      g.lineTo(3, 70); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(16, 50); g.quadraticCurveTo(40, 24, 73, 35);
      g.quadraticCurveTo(93, 43, 96, 52); g.quadraticCurveTo(87, 67, 61, 69);
      g.quadraticCurveTo(34, 71, 16, 50); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(44, 29); g.lineTo(52, 9); g.lineTo(67, 33); g.closePath(); g.fill();
    },
  ];

  const pad = w * 0.055, cw = (w - pad * 3) / 2, ch = (h - pad * 3) / 2;
  const tones = ['#c98a50', '#4fa8dd', '#e08bb4', '#2f8fa0'];
  for (let i = 0; i < 4; i++) {
    const x = pad + (i % 2) * (cw + pad), y = pad + Math.floor(i / 2) * (ch + pad);
    ctx.save();
    ctx.shadowColor = 'rgba(70, 55, 30, 0.22)'; ctx.shadowBlur = w * 0.03; ctx.shadowOffsetY = w * 0.012;
    ctx.fillStyle = '#fffdf7';
    ctx.beginPath(); ctx.roundRect(x, y, cw, ch, w * 0.035); ctx.fill();
    ctx.restore();
    const ph = ch * 0.74;
    const g = ctx.createLinearGradient(0, y, 0, y + ph);
    g.addColorStop(0, `${tones[i]}e8`); g.addColorStop(1, tones[i]);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x, y, cw, ph, w * 0.035); ctx.clip();
    ctx.fillStyle = g; ctx.fillRect(x, y, cw, ph);
    const s = Math.min(cw * 0.78, ph * 0.86);
    ctx.translate(x + cw / 2 - s / 2, y + ph / 2 - s / 2);
    ctx.scale(s / 100, s / 100);
    ctx.fillStyle = 'rgba(255,255,255,0.93)';
    beast[i](ctx);
    ctx.restore();
    // the name, as a bar of type too small to read, which is what a thumbnail of a card looks like
    ctx.fillStyle = 'rgba(60, 46, 26, 0.35)';
    ctx.beginPath(); ctx.roundRect(x + cw * 0.09, y + ch * 0.83, cw * 0.58, ch * 0.08, ch * 0.04); ctx.fill();
  }
}

/**
 * Rekenrijk: a ten-frame two short of full, with the three that are left over waiting beside it.
 *
 * That one picture is the whole game - the sum is a thing on a table, and the step over the ten is
 * something you can see happening rather than a rule you are told.
 */
export function drawNumbersThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#8fd0ef');
  sky.addColorStop(0.42, '#d4ebe2');
  sky.addColorStop(0.52, '#cfe0b4');
  sky.addColorStop(0.56, '#c8955c');
  sky.addColorStop(1, '#a9793f');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  // apple trees along the horizon
  ctx.fillStyle = 'rgba(104, 150, 88, 0.6)';
  for (let x = -10; x < w + 20; x += w * 0.2) {
    ctx.beginPath(); ctx.arc(x, h * 0.48, w * 0.1, 0, TAU); ctx.fill();
  }

  const apple = (x: number, y: number, r: number, tone: string): void => {
    ctx.fillStyle = tone;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.7);
    ctx.bezierCurveTo(x - r * 1.16, y - r, x - r * 1.1, y + r * 0.95, x, y + r);
    ctx.bezierCurveTo(x + r * 1.1, y + r * 0.95, x + r * 1.16, y - r, x, y - r * 0.7);
    ctx.fill();
    ctx.fillStyle = '#6fae54';
    ctx.beginPath(); ctx.ellipse(x + r * 0.4, y - r, r * 0.36, r * 0.18, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.beginPath(); ctx.ellipse(x - r * 0.33, y - r * 0.28, r * 0.2, r * 0.3, -0.5, 0, TAU); ctx.fill();
  };

  // the frame: five across, two down, eight red and two green make it full
  const cell = Math.min(w * 0.135, h * 0.2);
  const fx = w * 0.09, fy = h * 0.4;
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath(); ctx.roundRect(fx, fy, cell * 5, cell * 2, cell * 0.16); ctx.fill();
  ctx.strokeStyle = '#3f9d61'; ctx.lineWidth = Math.max(1.6, cell * 0.09);
  ctx.beginPath(); ctx.roundRect(fx, fy, cell * 5, cell * 2, cell * 0.16); ctx.stroke();
  ctx.strokeStyle = 'rgba(18,48,71,0.3)'; ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) {
    ctx.beginPath(); ctx.moveTo(fx + cell * i, fy); ctx.lineTo(fx + cell * i, fy + cell * 2); ctx.stroke();
  }
  ctx.beginPath(); ctx.moveTo(fx, fy + cell); ctx.lineTo(fx + cell * 5, fy + cell); ctx.stroke();
  for (let i = 0; i < 10; i++) {
    const x = fx + cell * ((i % 5) + 0.5), y = fy + cell * (Math.floor(i / 5) + 0.5);
    // the last two are the ones that were just moved in, which is what filled the ten
    apple(x, y, cell * 0.32, i < 8 ? '#e0553f' : '#cf6f3c');
  }

  // the three that would not fit, waiting outside
  for (let i = 0; i < 3; i++) apple(w * 0.855, fy + cell * (i * 0.72 + 0.34), cell * 0.28, '#cf6f3c');

  ctx.fillStyle = 'rgba(18,48,71,0.8)';
  ctx.font = `900 ${Math.round(h * 0.16)}px Nunito, system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText('8 + 5', fx + 1, h * 0.32);
}

/**
 * Klankhuis: five chime bars in a warm room, one of them just struck.
 *
 * The bars are coloured the way real chime bars are - red for C, orange for D, and so on - and the
 * low one is the long one, because on a xylophone the pitch is the length of the bar. The stamp
 * says what the instrument is before a word is read.
 */
export function drawRhythmThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;

  const wall = ctx.createLinearGradient(0, 0, 0, h);
  wall.addColorStop(0, '#2c4a63');
  wall.addColorStop(0.45, '#42708c');
  wall.addColorStop(0.66, '#a9825a');
  wall.addColorStop(1, '#6f5134');
  ctx.fillStyle = wall; ctx.fillRect(0, 0, w, h);

  const lamp = ctx.createRadialGradient(w * 0.28, -h * 0.1, 0, w * 0.28, h * 0.15, h * 1.4);
  lamp.addColorStop(0, 'rgba(255, 238, 200, 0.34)');
  lamp.addColorStop(1, 'rgba(255, 238, 200, 0)');
  ctx.fillStyle = lamp; ctx.fillRect(0, 0, w, h);

  const colours = ['#e05a4b', '#ef8f3f', '#f0c73c', '#6fbe5a', '#38b6ad'];
  const n = colours.length;
  const gap = w * 0.028;
  const bw = (w * 0.76 - gap * (n - 1)) / n;
  const x0 = w * 0.12;
  const top = h * 0.24;
  // the third bar is the one that has just been hit
  const struck = 2;
  for (let i = 0; i < n; i++) {
    const bh = h * 0.56 * (1 - (i / (n - 1)) * 0.34);
    const x = x0 + i * (bw + gap);
    ctx.fillStyle = 'rgba(24, 14, 6, 0.4)';
    ctx.beginPath(); ctx.roundRect(x + bw * 0.1, top + h * 0.02, bw * 0.8, bh, bw * 0.28); ctx.fill();
    const lit = i === struck;
    const g = ctx.createLinearGradient(x, top, x + bw, top + bh);
    g.addColorStop(0, lit ? '#fff6dd' : shadeHex(colours[i], 0.34));
    g.addColorStop(1, shadeHex(colours[i], -0.2));
    if (lit) { ctx.save(); ctx.shadowColor = colours[i]; ctx.shadowBlur = bw * 0.9; }
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(x, top, bw, bh, bw * 0.28); ctx.fill();
    if (lit) ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.roundRect(x + bw * 0.12, top + bh * 0.08, bw * 0.76, bh * 0.22, bw * 0.2); ctx.fill();
  }

  // the ring of sound coming off the struck bar
  const sx = x0 + struck * (bw + gap) + bw / 2, sy = top + h * 0.12;
  ctx.strokeStyle = 'rgba(255, 246, 214, 0.65)';
  for (let k = 1; k <= 2; k++) {
    ctx.lineWidth = Math.max(1, w * 0.012 / k);
    ctx.beginPath(); ctx.arc(sx, sy, bw * (0.7 + k * 0.5), -Math.PI * 0.9, -Math.PI * 0.1); ctx.stroke();
  }

  // a quaver in the corner, so the card says "music" at stamp size
  ctx.fillStyle = '#fff2d8';
  const qx = w * 0.88, qy = h * 0.3, s = h * 0.15;
  ctx.beginPath(); ctx.ellipse(qx - s * 0.3, qy + s * 0.75, s * 0.42, s * 0.3, -0.35, 0, TAU); ctx.fill();
  ctx.fillRect(qx + s * 0.02, qy - s * 0.9, s * 0.15, s * 1.7);
  ctx.beginPath();
  ctx.moveTo(qx + s * 0.17, qy - s * 0.9);
  ctx.quadraticCurveTo(qx + s * 0.95, qy - s * 0.5, qx + s * 0.5, qy + s * 0.2);
  ctx.quadraticCurveTo(qx + s * 0.68, qy - s * 0.38, qx + s * 0.17, qy - s * 0.5);
  ctx.closePath(); ctx.fill();
}

/** Lighten or darken a hex colour, for the thumbnail that must not import the game's own look. */
function shadeHex(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const f = (c: number): number => Math.max(0, Math.min(255, Math.round(c + (amt > 0 ? (255 - c) * amt : c * amt))));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/**
 * A map of the Netherlands with a province being carried onto it.
 *
 * The outlines are the same longitude and latitude the game itself draws from, squashed by the
 * same 0.62 - a degree of longitude at 52 north - so the shape on the card is the shape in the
 * game rather than a sketch of one.
 */
export function drawAtlasThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const paper = ctx.createLinearGradient(0, 0, 0, h);
  paper.addColorStop(0, '#f6efdd'); paper.addColorStop(1, '#e5dbc2');
  ctx.fillStyle = paper; ctx.fillRect(0, 0, w, h);

  // the window onto the country, and where a point in it lands on the card
  const LON0 = 3.2, LON1 = 7.4, LAT0 = 50.7, LAT1 = 53.6, KX = 0.62;
  const s = Math.min((w * 0.62) / ((LON1 - LON0) * KX), (h * 0.9) / (LAT1 - LAT0));
  const ox = w * 0.1, oy = (h - (LAT1 - LAT0) * s) / 2;
  const px = (lon: number): number => ox + (lon - LON0) * KX * s;
  const py = (lat: number): number => oy + (LAT1 - lat) * s;
  const shape = (pts: number[][], fill: string, edge = 'rgba(255,255,255,0.85)'): void => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(px(p[0]), py(p[1])) : ctx.moveTo(px(p[0]), py(p[1]))));
    ctx.closePath();
    ctx.fillStyle = fill; ctx.fill();
    ctx.strokeStyle = edge; ctx.lineWidth = 1; ctx.stroke();
  };

  // the sea it stands in
  ctx.fillStyle = '#bfe0ee';
  ctx.beginPath(); ctx.roundRect(ox - w * 0.06, oy - h * 0.04, w * 0.72, h * 1.02, 6); ctx.fill();

  // the country, as one quiet outline with the holes waiting in it
  shape([[3.4, 51.45], [4.1, 51.95], [4.6, 52.45], [4.75, 52.98], [5.42, 53.07], [6.2, 53.42],
    [7.2, 53.22], [7.05, 52.6], [6.8, 52.1], [6.2, 51.85], [6.02, 50.75], [5.65, 50.78],
    [5.52, 51.35], [4.55, 51.42], [3.38, 51.3]], '#d9cfae');
  ctx.save();
  ctx.setLineDash([3, 3]);
  ctx.strokeStyle = 'rgba(30, 70, 95, 0.35)'; ctx.lineWidth = 1;
  [[[6.18, 53.41], [7.22, 53.22], [7.05, 52.96], [6.25, 53.03], [6.02, 53.25]],
    [[5.2, 52.28], [5.9, 52.4], [6.83, 52.12], [6.4, 51.86], [5.82, 51.72], [5.27, 51.94]]]
    .forEach(r => {
      ctx.beginPath();
      r.forEach((p, i) => (i ? ctx.lineTo(px(p[0]), py(p[1])) : ctx.moveTo(px(p[0]), py(p[1]))));
      ctx.closePath(); ctx.stroke();
    });
  ctx.restore();

  // two that are already home
  shape([[3.42, 51.53], [3.82, 51.72], [4.3, 51.73], [4.3, 51.5], [3.72, 51.44], [3.55, 51.48]], '#4f9fa8');
  shape([[6.2, 52.92], [6.75, 52.99], [7.05, 52.96], [7.05, 52.83], [6.8, 52.62], [6.35, 52.62],
    [6.13, 52.8]], '#7a9c46');

  // and one on its way, lifted off the page with a shadow under it
  ctx.save();
  ctx.translate(w * 0.5, -h * 0.04);
  ctx.shadowColor = 'rgba(20, 44, 64, 0.4)';
  ctx.shadowBlur = 8; ctx.shadowOffsetY = 5;
  shape([[5.42, 53.07], [5.35, 53.2], [5.88, 53.4], [6.18, 53.41], [6.25, 53.03], [6.2, 52.92],
    [5.8, 52.83], [5.48, 52.95]], '#3f8fbf', '#ffffff');
  ctx.restore();
}

/** Letterbos: a moon in a frame, and the three tiles that spell it, with the aa tied together. */
export function drawLettersThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;

  const air = ctx.createLinearGradient(0, 0, 0, h);
  air.addColorStop(0, '#cfe8d6'); air.addColorStop(0.6, '#e2f0dc'); air.addColorStop(1, '#a8cb84');
  ctx.fillStyle = air; ctx.fillRect(0, 0, w, h);
  // trees standing back from the clearing
  ctx.fillStyle = 'rgba(110, 150, 84, 0.55)';
  for (const [fx, s] of [[0.06, 1], [0.94, 0.92], [0.2, 0.6], [0.8, 0.66]] as Array<[number, number]>) {
    ctx.beginPath(); ctx.arc(fx * w, h * (0.18 - 0.05 * s), h * 0.3 * s, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(122, 92, 58, 0.45)';
    ctx.fillRect(fx * w - w * 0.016, h * 0.1, w * 0.032, h * 0.55);
    ctx.fillStyle = 'rgba(110, 150, 84, 0.55)';
  }

  // the picture card: a moon on a night square
  const cw = w * 0.3, cx = w * 0.2, cy = h * 0.14;
  ctx.save();
  ctx.shadowColor = 'rgba(30,50,24,0.3)'; ctx.shadowBlur = w * 0.03; ctx.shadowOffsetY = w * 0.012;
  ctx.fillStyle = '#fffdf4';
  ctx.beginPath(); ctx.roundRect(cx, cy, cw, cw, w * 0.03); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#1e3a5c';
  ctx.beginPath(); ctx.roundRect(cx + cw * 0.08, cy + cw * 0.08, cw * 0.84, cw * 0.84, w * 0.02); ctx.fill();
  ctx.fillStyle = '#f6e8a8';
  ctx.beginPath();
  ctx.arc(cx + cw * 0.56, cy + cw * 0.5, cw * 0.3, 0, TAU);
  ctx.arc(cx + cw * 0.42, cy + cw * 0.44, cw * 0.26, 0, TAU, true);
  ctx.fill();

  // the three tiles: m, aa, n under the moon - the aa one tile with a tie under it; in English the
  // same moon is m, oo, n, because a Dutch word on the letters tile reads as a spelling mistake
  const gap = w * 0.018;
  // 2.66 is the three widths below added up: on a square-ish tile the height alone made them wider
  // than the room beside the moon, and `n` fell off the edge
  const th = Math.min(h * 0.3, (w * 0.54 - gap * 2) / 2.66), ty = h * 0.55;
  const units = ['m', T('oo', 'aa'), 'n'];
  const widths = units.map(u => th * (u.length === 1 ? 0.8 : 1.06));
  const wide = widths.reduce((a, b) => a + b, 0) + gap * (units.length - 1);
  let x = w - wide - w * 0.04;
  units.forEach((u, i) => {
    const tw = widths[i];
    ctx.fillStyle = u.length > 1 ? '#d69a3e' : '#7fa8c0';
    ctx.beginPath(); ctx.roundRect(x, ty + th * 0.07, tw, th, th * 0.22); ctx.fill();
    ctx.fillStyle = u.length > 1 ? '#f0b45e' : '#9fc3d8';
    ctx.beginPath(); ctx.roundRect(x, ty, tw, th, th * 0.22); ctx.fill();
    ctx.fillStyle = '#2d3e2a';
    const fs = Math.round(Math.min(th * (u.length > 1 ? 0.5 : 0.6), (tw * 0.8) / (u.length * 0.6)));
    ctx.font = `900 ${fs}px Nunito, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(u, x + tw / 2, ty + th * 0.5 + fs * (u.length > 1 ? 0.24 : 0.36));
    if (u.length > 1) {
      const mw = ctx.measureText(u).width;
      ctx.strokeStyle = '#2d3e2a'; ctx.lineWidth = Math.max(1, fs * 0.08); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + tw / 2 - mw / 2, ty + th * 0.5 + fs * 0.46);
      ctx.quadraticCurveTo(x + tw / 2, ty + th * 0.5 + fs * 0.66, x + tw / 2 + mw / 2, ty + th * 0.5 + fs * 0.46);
      ctx.stroke();
    }
    x += tw + gap;
  });
  ctx.textAlign = 'left';
}

/**
 * Stroomkring: a battery, a lit bulb, and the loop of copper that joins them.
 *
 * The loop is closed and the bulb is on, because the card has to say in one glance what the game
 * is about - and a dark bulb on a dark bench says nothing at all.
 */
export function drawCircuitThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;

  // the bench top, with its grid of holes
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#16273a');
  bg.addColorStop(1, '#22394b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(160, 200, 240, 0.14)';
  const step = Math.max(9, Math.min(w, h) / 7);
  for (let x = step / 2; x < w; x += step) {
    for (let y = step / 2; y < h; y += step) {
      ctx.beginPath(); ctx.arc(x, y, 1, 0, TAU); ctx.fill();
    }
  }

  const left = w * 0.22, right = w * 0.74, top = h * 0.3, bot = h * 0.74;

  // the loop of wire, drawn first so the parts sit on it
  ctx.strokeStyle = '#d98a4a';
  ctx.lineWidth = Math.max(2.4, h * 0.05);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(left, top);
  ctx.lineTo(right, top);
  ctx.lineTo(right, bot);
  ctx.lineTo(left, bot);
  ctx.closePath();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(246, 189, 130, 0.55)';
  ctx.lineWidth = Math.max(0.8, h * 0.016);
  ctx.stroke();

  // three beads of current, which is the one thing on the card that is not a part
  ctx.fillStyle = '#ffe8a8';
  for (const [x, y] of [[left + (right - left) * 0.3, top], [right, top + (bot - top) * 0.6],
    [left + (right - left) * 0.5, bot]] as const) {
    ctx.beginPath(); ctx.arc(x, y, Math.max(1.4, h * 0.022), 0, TAU); ctx.fill();
  }

  // the battery, lying along the bottom rail
  const bw = w * 0.2, bh = h * 0.15, bx = left + (right - left) * 0.16, by = bot;
  const bgr = ctx.createLinearGradient(0, by - bh / 2, 0, by + bh / 2);
  bgr.addColorStop(0, '#4a6a92'); bgr.addColorStop(1, '#22374f');
  ctx.fillStyle = bgr;
  ctx.beginPath(); ctx.roundRect(bx - bw / 2, by - bh / 2, bw, bh, bh * 0.28); ctx.fill();
  ctx.fillStyle = '#8ee8ad';
  ctx.fillRect(bx - bw / 2 + bw * 0.08, by + bh * 0.1, bw * 0.6, bh * 0.2);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.font = `900 ${Math.round(bh * 0.7)}px Nunito, system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('+', bx - bw * 0.3, by - bh * 0.15);

  // and the bulb, lit
  const lx = right, ly = top + (bot - top) * 0.22, r = Math.min(w, h) * 0.12;
  const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, r * 3.4);
  halo.addColorStop(0, 'rgba(255, 207, 107, 0.7)');
  halo.addColorStop(0.45, 'rgba(255, 190, 90, 0.22)');
  halo.addColorStop(1, 'rgba(255, 180, 70, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(lx, ly, r * 3.4, 0, TAU); ctx.fill();
  ctx.fillStyle = '#bac7d7';
  ctx.beginPath(); ctx.roundRect(lx - r * 0.5, ly + r * 0.55, r, r * 0.8, r * 0.12); ctx.fill();
  const glass = ctx.createRadialGradient(lx - r * 0.35, ly - r * 0.4, r * 0.1, lx, ly, r);
  glass.addColorStop(0, 'rgba(255, 246, 216, 0.96)');
  glass.addColorStop(1, 'rgba(255, 207, 107, 0.7)');
  ctx.fillStyle = glass;
  ctx.beginPath(); ctx.arc(lx, ly, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 241, 196, 0.8)';
  ctx.lineWidth = Math.max(0.8, r * 0.09);
  ctx.stroke();
  ctx.strokeStyle = '#fffbe8';
  ctx.lineWidth = Math.max(1, r * 0.14);
  ctx.beginPath();
  ctx.moveTo(lx - r * 0.34, ly + r * 0.2);
  ctx.lineTo(lx - r * 0.1, ly - r * 0.26);
  ctx.lineTo(lx + r * 0.12, ly + r * 0.18);
  ctx.lineTo(lx + r * 0.34, ly - r * 0.2);
  ctx.stroke();
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
}

/**
 * The route out to the planets, with the rocket a third of the way along it.
 *
 * The craft itself is the journey engine's own drawing rather than a second one kept in step by
 * hand: what a child sees on the card is exactly what they will be riding.
 */
export function drawTripThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#080c1c'); sky.addColorStop(1, '#3a2740');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 26; i++) {
    const x = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const y = ((Math.sin(i * 78.233) * 43758.5453) % 1 + 1) % 1;
    ctx.globalAlpha = 0.2 + 0.5 * y;
    ctx.beginPath(); ctx.arc(x * w, y * h, 0.8 + x * 1.1, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;

  // the sun on the left edge, then the worlds getting smaller as they get further out
  const g = ctx.createRadialGradient(0, h * 0.5, 0, 0, h * 0.5, w * 0.34);
  g.addColorStop(0, '#ffd27a'); g.addColorStop(0.5, '#f0842c'); g.addColorStop(1, 'rgba(240,132,44,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, h * 0.5, w * 0.34, 0, TAU); ctx.fill();

  const worlds: Array<[number, number, string]> = [
    [0.42, 0.055, '#9c8f86'], [0.58, 0.075, '#3f7fb5'], [0.76, 0.06, '#b4623c'], [0.93, 0.1, '#c89a6a'],
  ];
  for (const [x, r, col] of worlds) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.arc(w * x, h * (0.34 + x * 0.34), w * r, 0, TAU); ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 1.4; ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.62); ctx.quadraticCurveTo(w * 0.5, h * 0.4, w * 0.95, h * 0.7);
  ctx.stroke();
  ctx.setLineDash([]);
  drawCraft(ctx, 'rocket', w * 0.3, h * 0.5, Math.min(w, h) * 0.34, 1.2, 1);
}

/** Going down, with the light running out. */
export function drawDiveThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sea = ctx.createLinearGradient(0, 0, 0, h);
  sea.addColorStop(0, '#7fd0e8'); sea.addColorStop(0.45, '#2a87ad'); sea.addColorStop(1, '#04121f');
  ctx.fillStyle = sea; ctx.fillRect(0, 0, w, h);

  // sunlight coming down in shafts through the top of the water
  ctx.save();
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = '#ffffff';
  for (const x of [0.18, 0.46, 0.78]) {
    ctx.beginPath();
    ctx.moveTo(w * x, 0); ctx.lineTo(w * (x + 0.06), 0);
    ctx.lineTo(w * (x + 0.16), h * 0.62); ctx.lineTo(w * (x + 0.02), h * 0.62);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 16; i++) {
    const x = ((Math.sin(i * 45.233) * 43758.5453) % 1 + 1) % 1;
    const y = ((Math.sin(i * 91.7) * 43758.5453) % 1 + 1) % 1;
    ctx.globalAlpha = 0.15 + 0.35 * (1 - y);
    ctx.beginPath(); ctx.arc(x * w, y * h, 1 + x * 1.4, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;

  drawCraft(ctx, 'sub', w * 0.5, h * 0.44, Math.min(w, h) * 0.5, Math.PI, 1);
}

/**
 * Het jaar rond: one tree through the four seasons at once. The sky behind it is split in four,
 * spring to winter clockwise, and the crown in front takes the colour of whichever quarter it is
 * in - blossom, full green, orange, bare with snow - so the card says "seasons" without a word.
 */
export function drawSeasonsThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const cx = w / 2, cy = h * 0.46;
  const skies = ['#cdeccf', '#bfe3fb', '#f7d9a8', '#dfe8f0'];
  const quarter = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
  quarter.forEach(([qx, qy], i) => { ctx.fillStyle = skies[i]; ctx.fillRect(qx * cx, qy * cy, cx, qy ? h - cy : cy); });

  // the ground, green going to white on the winter side
  const ground = ctx.createLinearGradient(0, 0, w, 0);
  ground.addColorStop(0, '#8fcf7a'); ground.addColorStop(0.5, '#a6d56b'); ground.addColorStop(0.75, '#d9b36a'); ground.addColorStop(1, '#f4f7fb');
  ctx.fillStyle = ground;
  ctx.fillRect(0, h * 0.8, w, h * 0.2);

  // the trunk
  const s = Math.min(w, h);
  ctx.fillStyle = '#7a5433';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.05, h * 0.82); ctx.lineTo(cx - s * 0.03, cy); ctx.lineTo(cx + s * 0.03, cy); ctx.lineTo(cx + s * 0.05, h * 0.82);
  ctx.closePath(); ctx.fill();

  // the crown in four quarters
  const r = s * 0.3;
  const crowns = ['#f4a7c4', '#4caf50', '#e8892f', '#b8c6d2'];
  for (let i = 0; i < 4; i++) {
    const a0 = -Math.PI + i * (Math.PI / 2);
    ctx.fillStyle = crowns[i];
    ctx.beginPath(); ctx.moveTo(cx, cy - r * 0.2);
    ctx.arc(cx, cy - r * 0.2, r, a0, a0 + Math.PI / 2);
    ctx.closePath(); ctx.fill();
  }
  // a little life in each quarter: blossom dots, the sun, a falling leaf, snowflakes
  ctx.fillStyle = '#ffffff';
  for (const [dx, dy] of [[-0.55, -0.45], [-0.3, -0.7], [-0.7, -0.15]]) { ctx.beginPath(); ctx.arc(cx + dx * r, cy - r * 0.2 + dy * r, s * 0.018, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#ffd54a';
  ctx.beginPath(); ctx.arc(w * 0.86, h * 0.14, s * 0.07, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e07a2a';
  ctx.beginPath(); ctx.ellipse(w * 0.78, h * 0.66, s * 0.035, s * 0.018, 0.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (const [x, y] of [[0.12, 0.62], [0.2, 0.72], [0.08, 0.76], [0.28, 0.6]]) { ctx.beginPath(); ctx.arc(w * x, h * y, s * 0.014, 0, TAU); ctx.fill(); }
}

/** The dino journey: layers of rock going down into the dark, with the drill boring through them. */
export function drawDinoThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const bands = ['#b9d3dc', '#8a6a4a', '#b59d68', '#7e5a3a', '#a0643a', '#5a3a2a', '#2a1a14'];
  bands.forEach((col, i) => {
    ctx.fillStyle = col;
    const y0 = (i / bands.length) * h, y1 = ((i + 1) / bands.length) * h;
    ctx.beginPath();
    ctx.moveTo(0, y0 + Math.sin(i * 1.7) * 3);
    ctx.quadraticCurveTo(w * 0.5, y0 + Math.sin(i * 2.3) * 6, w, y0 + Math.cos(i) * 3);
    ctx.lineTo(w, y1 + 3); ctx.lineTo(0, y1 + 3);
    ctx.closePath(); ctx.fill();
  });
  // a fossil in the rock: a curl of bone on the left
  ctx.strokeStyle = 'rgba(245, 232, 205, 0.8)';
  ctx.lineWidth = Math.max(1.5, w * 0.02);
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(w * 0.22, h * 0.72, h * 0.1, Math.PI * 0.2, Math.PI * 1.7); ctx.stroke();
  for (let k = 0; k < 4; k++) {
    const a = Math.PI * (0.4 + k * 0.32);
    ctx.beginPath();
    ctx.moveTo(w * 0.22 + Math.cos(a) * h * 0.1, h * 0.72 + Math.sin(a) * h * 0.1);
    ctx.lineTo(w * 0.22 + Math.cos(a) * h * 0.16, h * 0.72 + Math.sin(a) * h * 0.16);
    ctx.stroke();
  }
  // the shaft it has bored, and the drill at the bottom of it
  ctx.fillStyle = 'rgba(20, 14, 10, 0.35)';
  ctx.fillRect(w * 0.6 - h * 0.1, 0, h * 0.2, h * 0.5);
  drawCraft(ctx, 'drill', w * 0.6, h * 0.58, Math.min(w, h) * 0.5, Math.PI, 1);
}

/** The body journey: a warm pink inside, a heart beating in it, and the pod on its way down. */
export function drawBodyThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#e7a3b3'); g.addColorStop(0.55, '#b8485a'); g.addColorStop(1, '#5a1a26');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // a few blood cells drifting past
  for (let i = 0; i < 9; i++) {
    const x = ((Math.sin(i * 45.233) * 43758.5453) % 1 + 1) % 1;
    const y = ((Math.sin(i * 91.7) * 43758.5453) % 1 + 1) % 1;
    const r = Math.min(w, h) * (0.04 + x * 0.03);
    ctx.fillStyle = 'rgba(200, 40, 60, 0.75)';
    ctx.beginPath(); ctx.ellipse(x * w, y * h, r, r * 0.7, x * 3, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(120, 20, 35, 0.5)';
    ctx.beginPath(); ctx.ellipse(x * w, y * h, r * 0.45, r * 0.3, x * 3, 0, TAU); ctx.fill();
  }
  // a heart on the left
  const hx = w * 0.26, hy = h * 0.58, s = Math.min(w, h) * 0.2;
  ctx.fillStyle = '#e04a5e';
  ctx.beginPath();
  ctx.moveTo(hx, hy + s * 0.9);
  ctx.bezierCurveTo(hx - s * 1.2, hy + s * 0.1, hx - s * 0.6, hy - s * 0.8, hx, hy - s * 0.2);
  ctx.bezierCurveTo(hx + s * 0.6, hy - s * 0.8, hx + s * 1.2, hy + s * 0.1, hx, hy + s * 0.9);
  ctx.fill();
  drawCraft(ctx, 'pod', w * 0.64, h * 0.44, Math.min(w, h) * 0.5, Math.PI, 1);
}

/** The story: a T. rex head in the forest, looking at the giant tooth. */
export function drawToothThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#7fb4d4'); g.addColorStop(0.55, '#f2e2b8'); g.addColorStop(0.56, '#6f8a44'); g.addColorStop(1, '#4f6a2a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // a fern or two, and the head coming in from the right
  ctx.strokeStyle = '#3f6a2a'; ctx.lineWidth = Math.max(1.5, w * 0.015);
  for (const fx of [0.12, 0.3]) {
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + (i - 2) * 0.35;
      ctx.beginPath(); ctx.moveTo(w * fx, h * 0.95); ctx.lineTo(w * fx + Math.cos(a) * h * 0.3, h * 0.95 + Math.sin(a) * h * 0.3); ctx.stroke();
    }
  }
  const s = h / 90;
  ctx.save();
  ctx.translate(w * 0.62, h * 0.18);
  ctx.scale(s, s);
  ctx.fillStyle = '#6d7446';
  ctx.beginPath(); ctx.moveTo(0, 20); ctx.quadraticCurveTo(20, 0, 55, 8); ctx.quadraticCurveTo(66, 16, 62, 30); ctx.lineTo(8, 36); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b6a57a';
  ctx.beginPath(); ctx.moveTo(10, 36); ctx.lineTo(58, 34); ctx.quadraticCurveTo(58, 44, 48, 46); ctx.lineTo(12, 46); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f2ead2';
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(18 + i * 7, 32); ctx.lineTo(21 + i * 7, 38); ctx.lineTo(24 + i * 7, 32); ctx.fill(); }
  ctx.fillStyle = '#2a2016'; ctx.beginPath(); ctx.arc(22, 16, 3, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8c048'; ctx.beginPath(); ctx.arc(22.6, 15.4, 1.2, 0, TAU); ctx.fill();
  ctx.fillStyle = '#6d7446'; ctx.fillRect(-4, 22, 16, 60);
  ctx.restore();
  // the tooth, glowing on the ground
  const tx = w * 0.3, ty = h * 0.72;
  const gl = ctx.createRadialGradient(tx, ty, 0, tx, ty, h * 0.25);
  gl.addColorStop(0, 'rgba(255,250,210,0.9)'); gl.addColorStop(1, 'rgba(255,250,210,0)');
  ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(tx, ty, h * 0.25, 0, TAU); ctx.fill();
  ctx.fillStyle = '#efe2c2';
  ctx.beginPath(); ctx.moveTo(tx - h * 0.05, ty + h * 0.05); ctx.quadraticCurveTo(tx - h * 0.05, ty - h * 0.1, tx + h * 0.03, ty - h * 0.15); ctx.quadraticCurveTo(tx + h * 0.01, ty - h * 0.05, tx + h * 0.05, ty + h * 0.05); ctx.closePath(); ctx.fill();
}

/** The second story: the anglerfish in the dark, her lamp lit, and the snow of the deep. */
export function drawLightThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#0a2b47'); g.addColorStop(1, '#01050b');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(230, 240, 235, 0.45)';
  for (let i = 0; i < 26; i++) { ctx.beginPath(); ctx.arc(((i * 37.7) % 1) * w + ((i * 53) % w), ((i * 0.618) % 1) * h, Math.max(0.8, h * 0.008), 0, TAU); ctx.fill(); }
  // a few lanternfish, just their lights
  ctx.fillStyle = 'rgba(120, 220, 255, 0.85)';
  for (const [fx, fy] of [[0.15, 0.25], [0.22, 0.3], [0.85, 0.2], [0.9, 0.75]]) {
    for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(w * fx + k * h * 0.02, h * fy, Math.max(0.8, h * 0.01), 0, TAU); ctx.fill(); }
  }
  const s = h * 4.2, x = w * 0.52, y = h * 0.6;
  const look = { facing: -1 as const, phase: 0.2, t: 1 };
  drawAnglerfish(ctx, x, y, s, look, 1);
  const lp = lurePoint(x, y, s, look);
  drawLureGlow(ctx, lp.x, lp.y, h * 0.3, 0.95);
}

/** Suri en de verloren satelliet: Stip, blinking, in front of Saturn's rings. */
export function drawSatThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  ctx.fillStyle = '#030611'; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  for (let i = 0; i < 30; i++) { ctx.beginPath(); ctx.arc(((i * 0.371) % 1) * w, ((i * 0.618) % 1) * h, Math.max(0.6, h * 0.007), 0, TAU); ctx.fill(); }
  // Saturn, low on the left, with its rings tilted open
  const sx = w * 0.3, sy = h * 0.62, r = h * 0.3;
  ctx.save();
  ctx.translate(sx, sy); ctx.rotate(-0.25);
  ctx.strokeStyle = 'rgba(220, 200, 160, 0.9)'; ctx.lineWidth = h * 0.05;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 2, r * 0.5, 0, Math.PI, TAU); ctx.stroke();
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#ecd9a8'); g.addColorStop(0.5, '#cfae74'); g.addColorStop(1, '#a8834e');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(235, 215, 175, 0.95)';
  ctx.beginPath(); ctx.ellipse(0, 0, r * 2, r * 0.5, 0, 0, Math.PI); ctx.stroke();
  ctx.restore();
  drawStip(ctx, w * 0.7, h * 0.36, h * 0.3, 0.1, 0, -0.2);
}

/** Suri heeft buikpijn: a white blood cell among red ones, closing in on a germ. */
export function drawTummyThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.7);
  g.addColorStop(0, '#4a0810'); g.addColorStop(1, '#b0343c');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const reds: Array<[number, number, number, number]> = [[0.12, 0.25, 0.1, 0.3], [0.3, 0.8, 0.12, 0.7], [0.85, 0.2, 0.11, 0.1], [0.9, 0.78, 0.13, 0.5], [0.55, 0.12, 0.08, 0.8], [0.68, 0.88, 0.09, 0.2]];
  for (const [fx, fy, fr, tilt] of reds) drawRedCell(ctx, w * fx, h * fy, h * fr * 1.3, tilt, fx * 5);
  drawWhiteCell(ctx, w * 0.42, h * 0.52, h * 0.24, 1, 2);
  drawGerm(ctx, w * 0.74, h * 0.46, h * 0.13, 0.4, 1, 1);
}

/** Van cel tot mens: a fish, a small mammal and a person in a row, the same body three times over. */
export function drawEvoThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#2f7fa8'); g.addColorStop(0.45, '#6aa88a'); g.addColorStop(1, '#e8c890');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(40, 30, 20, 0.25)'; ctx.fillRect(0, h * 0.84, w, h * 0.16);
  const pick = (id: string) => EVO_STOPS.find(s => s.id === id)!.body!;
  const row: Array<[string, number, number]> = [['jaws', 0.17, 0.42], ['mammal', 0.5, 0.34], ['sapiens', 0.84, 0.92]];
  for (const [id, fx, hk] of row) {
    const b = pick(id);
    const e = evoExtent(b);
    const s = Math.min((w * 0.3) / (e.right - e.left), (h * hk) / -e.top);
    drawEvoBody(ctx, w * fx - ((e.left + e.right) / 2) * s, id === 'jaws' ? h * 0.62 : h * 0.86, s, b, { t: 1, phase: 0.2, xray: 0, facing: 1, move: 0 });
  }
}
