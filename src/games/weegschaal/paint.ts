/**
 * Weegschaal: everything drawn, in code. A wooden balance on a table in a warm room, the things
 * that go on it, and the blocks and weights. Shapes only: no picture files (CLAUDE.md).
 */

import { roundRectPath, shade } from '../../render/look';
import type { Layout, Piece, Pt, ThingId } from './model';
import { panAt } from './model';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function paintRoom(ctx: Ctx, w: number, h: number, floorY: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#fbeccd'); g.addColorStop(1, '#f2d7a8');
  ctx.fillStyle = g; ctx.fillRect(-200, -200, w + 400, h + 400);
  // the table top the balance stands on
  const t = ctx.createLinearGradient(0, floorY, 0, h);
  t.addColorStop(0, '#d9a066'); t.addColorStop(1, '#b97c44');
  ctx.fillStyle = t; ctx.fillRect(-200, floorY, w + 400, h - floorY + 200);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-200, floorY, w + 400, 3);
}

/** The post, the beam, the strings and the pans. `pin` 0..1 is the pin through the beam, 1 = in. */
export function paintBalance(ctx: Ctx, L: Layout, angle: number, pin: number, level: number): { left: Pt; right: Pt } {
  const { pivot, beam, pan } = L;
  const k = beam / 100;
  // the base and the post
  ctx.save();
  ctx.fillStyle = 'rgba(70,40,10,0.22)';
  ctx.beginPath(); ctx.ellipse(pivot.x, L.floor, 40 * k, 7 * k, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#8a5428';
  roundRectPath(ctx, pivot.x - 36 * k, L.floor - 12 * k, 72 * k, 14 * k, 5 * k); ctx.fill();
  const post = ctx.createLinearGradient(pivot.x - 8 * k, 0, pivot.x + 8 * k, 0);
  post.addColorStop(0, '#b0743c'); post.addColorStop(1, '#7d4a20');
  ctx.fillStyle = post;
  ctx.fillRect(pivot.x - 7 * k, pivot.y, 14 * k, L.floor - 10 * k - pivot.y);
  ctx.restore();

  const lp = panAt(L, 'left', angle), rp = panAt(L, 'right', angle);
  // strings from the beam's ends to the pan's rim
  ctx.save();
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = Math.max(1.5, 2 * k);
  for (const p of [lp, rp]) {
    const top = { x: p.x, y: p.y - L.hang };
    ctx.beginPath();
    ctx.moveTo(top.x, top.y); ctx.lineTo(p.x - pan / 2, p.y);
    ctx.moveTo(top.x, top.y); ctx.lineTo(p.x + pan / 2, p.y);
    ctx.stroke();
  }
  ctx.restore();

  // the beam
  ctx.save();
  ctx.translate(pivot.x, pivot.y);
  ctx.rotate(angle);
  const bg = ctx.createLinearGradient(0, -8 * k, 0, 8 * k);
  bg.addColorStop(0, '#d79a5c'); bg.addColorStop(1, '#9a5f2c');
  ctx.fillStyle = bg;
  roundRectPath(ctx, -beam - 6 * k, -6 * k, beam * 2 + 12 * k, 12 * k, 6 * k); ctx.fill();
  ctx.fillStyle = '#7a4a1e';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(s * beam, 0, 4 * k, 0, TAU); ctx.fill(); }
  // the pointer: straight up when level, and it turns gold then
  ctx.strokeStyle = level > 0 ? '#e9b330' : '#7a4a1e'; ctx.lineWidth = 4 * k; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -30 * k); ctx.stroke();
  ctx.restore();
  // the scale behind the pointer, fixed to the post: a little arc with a mark in the middle
  ctx.save();
  ctx.strokeStyle = 'rgba(90,55,20,0.45)'; ctx.lineWidth = 2 * k;
  ctx.beginPath(); ctx.arc(pivot.x, pivot.y, 36 * k, -Math.PI / 2 - 0.4, -Math.PI / 2 + 0.4); ctx.stroke();
  ctx.fillStyle = level > 0 ? '#e9b330' : 'rgba(90,55,20,0.6)';
  ctx.beginPath(); ctx.arc(pivot.x, pivot.y - 40 * k, (3 + level * 3) * k, 0, TAU); ctx.fill();
  ctx.restore();
  // the hub
  ctx.fillStyle = '#5e3815';
  ctx.beginPath(); ctx.arc(pivot.x, pivot.y, 8 * k, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e9c27a';
  ctx.beginPath(); ctx.arc(pivot.x, pivot.y, 3.5 * k, 0, TAU); ctx.fill();

  // the pin: a red peg with a ring, through the post and the beam; when it comes out it lifts away
  if (pin > 0.01) {
    const out = 1 - pin;
    ctx.save();
    ctx.globalAlpha = Math.min(1, pin * 1.5);
    ctx.translate(pivot.x + 26 * k + out * 40 * k, pivot.y - 4 * k - out * 50 * k);
    ctx.rotate(out * 0.9);
    ctx.fillStyle = '#d8453a';
    roundRectPath(ctx, -4 * k, -4 * k, 26 * k, 8 * k, 4 * k); ctx.fill();
    ctx.strokeStyle = '#d8453a'; ctx.lineWidth = 3.5 * k;
    ctx.beginPath(); ctx.arc(28 * k, 0, 7 * k, 0, TAU); ctx.stroke();
    ctx.restore();
  }

  for (const p of [lp, rp]) paintPan(ctx, p, pan);
  return { left: lp, right: rp };
}

function paintPan(ctx: Ctx, p: Pt, w: number): void {
  const d = w * 0.22;
  const g = ctx.createLinearGradient(0, p.y, 0, p.y + d);
  g.addColorStop(0, '#f1c75a'); g.addColorStop(1, '#b8862a');
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(p.x - w / 2, p.y);
  ctx.quadraticCurveTo(p.x, p.y + d * 2, p.x + w / 2, p.y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe49a';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, w / 2, w * 0.05, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

/** One block (n = 1) or a weight of n blocks joined, standing on its bottom middle at (x, y). */
export function paintPiece(ctx: Ctx, n: Piece | number, x: number, y: number, b: number, lift = 0): void {
  const col = n === 5 ? '#3f8fd8' : n === 2 ? '#47a96a' : '#e8803a';
  ctx.save();
  if (lift) { ctx.shadowColor = 'rgba(60,30,0,0.3)'; ctx.shadowBlur = 10 * lift; ctx.shadowOffsetY = 5 * lift; }
  for (let i = 0; i < n; i++) {
    const by = y - (i + 1) * b;
    ctx.fillStyle = col;
    roundRectPath(ctx, x - b / 2, by, b, b, b * 0.18); ctx.fill();
    if (i === 0) ctx.shadowColor = 'transparent';
    ctx.fillStyle = shade(col, 0.25);
    roundRectPath(ctx, x - b / 2 + b * 0.1, by + b * 0.1, b * 0.8, b * 0.25, b * 0.1); ctx.fill();
    ctx.strokeStyle = shade(col, -0.3); ctx.lineWidth = Math.max(1, b * 0.06);
    roundRectPath(ctx, x - b / 2, by, b, b, b * 0.18); ctx.stroke();
  }
  // a band round a weight, so a five reads as one thing and not five loose blocks
  if (n > 1) {
    ctx.strokeStyle = shade(col, -0.4); ctx.lineWidth = Math.max(1.5, b * 0.1);
    roundRectPath(ctx, x - b / 2 - b * 0.06, y - n * b - b * 0.06, b * 1.12, n * b + b * 0.12, b * 0.22); ctx.stroke();
  }
  ctx.restore();
}

/** A small number in a round tag: what a thing weighs, once it has been weighed. */
export function paintTag(ctx: Ctx, n: number, x: number, y: number, s: number): void {
  ctx.save();
  ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = '#e8803a'; ctx.lineWidth = Math.max(1.5, s * 0.12);
  ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#5a3210'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(s * 1.25)}px Nunito, system-ui, sans-serif`;
  ctx.fillText(String(n), x, y + s * 0.06);
  ctx.restore();
}

/** A thing, standing with its bottom middle at (x, y), `s` tall at full size. */
export function paintThing(ctx: Ctx, id: ThingId, x: number, y: number, s: number, t = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 100, s / 100);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const ell = (cx: number, cy: number, rx: number, ry: number, fill: string, rot = 0): void => {
    ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, rot, 0, TAU); ctx.fill();
  };
  const eye = (cx: number, cy: number, r = 3.2): void => { ell(cx, cy, r, r, '#2a1a10'); ell(cx + r * 0.35, cy - r * 0.35, r * 0.35, r * 0.35, '#fff'); };
  switch (id) {
    case 'feather': {
      ctx.rotate(-0.5 + Math.sin(t * 2) * 0.04);
      ctx.fillStyle = '#f6f2ff';
      ctx.beginPath(); ctx.moveTo(0, -6); ctx.bezierCurveTo(26, -30, 18, -80, 0, -96); ctx.bezierCurveTo(-18, -80, -26, -30, 0, -6); ctx.fill();
      ctx.strokeStyle = '#b8a8d8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 4); ctx.lineTo(0, -92); ctx.stroke();
      ctx.lineWidth = 1.6;
      for (let i = 1; i < 7; i++) { const yy = -10 - i * 12; ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(-12, yy - 8); ctx.moveTo(0, yy); ctx.lineTo(12, yy - 8); ctx.stroke(); }
      break;
    }
    case 'cherry': {
      ctx.strokeStyle = '#4f8a2e'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(-14, -34); ctx.quadraticCurveTo(-6, -80, 8, -92); ctx.moveTo(16, -34); ctx.quadraticCurveTo(14, -70, 8, -92); ctx.stroke();
      ell(18, -86, 12, 6, '#5fae3a', -0.4);
      for (const cx of [-14, 16]) { ell(cx, -20, 19, 19, '#c8202e'); ell(cx - 6, -27, 5, 4, 'rgba(255,255,255,0.55)'); }
      break;
    }
    case 'mouse': {
      ctx.strokeStyle = '#b48a8a'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(30, -10); ctx.quadraticCurveTo(58, -6, 50, -32); ctx.stroke();
      ell(0, -26, 34, 26, '#a9a3b0');
      ell(-28, -40, 20, 16, '#b8b2bf');
      ell(-30, -62, 12, 12, '#a9a3b0'); ell(-30, -62, 7, 7, '#f2b8c4');
      ell(-46, -38, 4, 4, '#e47a92');
      eye(-34, -44);
      break;
    }
    case 'apple': {
      ell(0, -40, 40, 38, '#d93a32');
      ell(-14, -54, 10, 8, 'rgba(255,255,255,0.4)', -0.5);
      ctx.strokeStyle = '#6a3e1c'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(0, -74); ctx.lineTo(4, -92); ctx.stroke();
      ell(18, -86, 14, 7, '#4f9a32', -0.4);
      break;
    }
    case 'cat': {
      ctx.strokeStyle = '#e09040'; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(30, -14); ctx.quadraticCurveTo(62, -20, 48, -60); ctx.stroke();
      ell(4, -32, 36, 30, '#f0a24a');
      ell(-14, -70, 28, 24, '#f4ad58');
      ctx.fillStyle = '#f0a24a';
      ctx.beginPath(); ctx.moveTo(-38, -80); ctx.lineTo(-34, -106); ctx.lineTo(-20, -90); ctx.fill();
      ctx.beginPath(); ctx.moveTo(-8, -92); ctx.lineTo(6, -106); ctx.lineTo(8, -80); ctx.fill();
      ctx.strokeStyle = '#c9762a'; ctx.lineWidth = 4;
      for (const yy of [-40, -26]) { ctx.beginPath(); ctx.moveTo(18, yy - 8); ctx.lineTo(32, yy); ctx.stroke(); }
      eye(-24, -72); eye(-4, -72);
      ell(-14, -62, 3.5, 2.5, '#d05a6a');
      break;
    }
    case 'stone': {
      ctx.fillStyle = '#8f9497';
      ctx.beginPath(); ctx.moveTo(-44, -6); ctx.bezierCurveTo(-52, -40, -24, -66, 4, -64); ctx.bezierCurveTo(36, -62, 52, -34, 44, -6); ctx.closePath(); ctx.fill();
      ell(-10, -44, 14, 8, 'rgba(255,255,255,0.25)', -0.3);
      ell(16, -22, 6, 4, 'rgba(40,40,40,0.25)');
      break;
    }
    case 'dog': {
      ell(6, -30, 40, 28, '#b9814a');
      ctx.fillStyle = '#b9814a';
      for (const lx of [-22, 26]) { roundRectPath(ctx, lx - 7, -24, 14, 24, 6); ctx.fill(); }
      ctx.strokeStyle = '#b9814a'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(40, -40); ctx.quadraticCurveTo(56, -58, 50, -70); ctx.stroke();
      ell(-26, -66, 26, 24, '#c48c55');
      ell(-44, -58, 14, 10, '#e2bb8a');
      ell(-54, -62, 6, 5, '#2a1a10');
      ell(-8, -70, 9, 20, '#7c4f26', -0.3);
      eye(-30, -74);
      break;
    }
    case 'melon': {
      ell(0, -42, 54, 42, '#2f8a3e');
      ctx.strokeStyle = '#1f6a2c'; ctx.lineWidth = 6;
      for (const dx of [-30, -10, 10, 30]) { ctx.beginPath(); ctx.ellipse(0, -42, Math.abs(dx) + 4, 42, 0, -Math.PI / 2, Math.PI / 2, dx < 0); ctx.stroke(); }
      ell(-20, -64, 14, 7, 'rgba(255,255,255,0.25)', -0.4);
      break;
    }
    case 'elephant': {
      ell(8, -46, 52, 38, '#9aa7b6');
      ctx.fillStyle = '#9aa7b6';
      for (const lx of [-26, -6, 24, 44]) { roundRectPath(ctx, lx - 9, -30, 18, 30, 6); ctx.fill(); }
      ell(-40, -66, 28, 28, '#a7b3c1');
      ell(-26, -66, 20, 24, '#8d9aaa');
      ctx.strokeStyle = '#a7b3c1'; ctx.lineWidth = 12;
      ctx.beginPath(); ctx.moveTo(-60, -60); ctx.quadraticCurveTo(-76, -30, -64, -10); ctx.stroke();
      eye(-50, -74);
      break;
    }
  }
  ctx.restore();
}

/** Icons for the end card's buttons. */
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

/** A wooden shelf slot: a plank with a mark under it, small to big, for light to heavy. */
export function paintSlot(ctx: Ctx, x: number, y: number, w: number, h: number, i: number, glow: number): void {
  ctx.save();
  ctx.fillStyle = glow ? `rgba(255,226,138,${0.35 * glow})` : 'rgba(255,255,255,0.22)';
  roundRectPath(ctx, x, y, w, h, 10); ctx.fill();
  ctx.fillStyle = '#9a5f2c';
  roundRectPath(ctx, x - 2, y + h - 12, w + 4, 10, 4); ctx.fill();
  // the mark: a block hanging under the plank, one, two or three high, so light to heavy reads
  // without a word
  const b = Math.min(w, h) * 0.09;
  for (let k = 0; k <= i; k++) {
    ctx.fillStyle = 'rgba(232,128,58,0.75)';
    roundRectPath(ctx, x + w / 2 - b / 2 + (k - i / 2) * b * 1.2, y + h - 2 + 2, b, b, b * 0.2); ctx.fill();
  }
  ctx.restore();
}
