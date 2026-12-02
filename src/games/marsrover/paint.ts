/**
 * Marsrover's drawing: a warm Mars, a friendly rover, and the tiles of the row.
 *
 * Mars here is a place you would like to visit: an ochre plain under a pink sky, rocks that look
 * like pebbles in a sandpit, round craters, soft dunes, and a little blue Earth in the sky. Nothing
 * dark, nothing sharp. The rover is seen from above and always faces right in its own drawing;
 * the caller turns it. Its front is unmistakable on purpose (two big eyes on the mast and a yellow
 * lamp), because the last levels are about the rover's own left and right.
 */

import { TAU } from '../../util/math';
import { roundRectPath, shade, type Ctx } from '../../render/look';
import type { Field, Ground, Tile } from './model';

export const MARS = {
  skyTop: '#f2a99b',
  skyLow: '#fbd9bf',
  ground: '#d98f55',
  groundDeep: '#c77a45',
  sand: '#eab27c',
  sandEdge: '#d49461',
  rock: '#a86a4e',
  crater: '#b9744a',
  dune: '#f0c08a',
  ink: '#4a2618',
};

/** The colour of each tile, so a child can tell them apart before reading the arrow. */
export const TILE_TONE: Record<Tile, string> = {
  up: '#5aa9e6', right: '#f2994a', down: '#5cc27a', left: '#b086e0',
  fwd: '#f2c14e', turnL: '#b086e0', turnR: '#f2994a',
  x2: '#ef7f9a', x3: '#e0607e',
};

// ---------------------------------------------------------------- the scene

/** The whole background: a pink sky with a pale sun and the Earth, over an ochre plain. */
export function paintBackdrop(ctx: Ctx, w: number, h: number, horizon: number, t: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, MARS.skyTop); sky.addColorStop(1, MARS.skyLow);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, horizon + 1);
  // a soft sun, and the Earth: a small blue dot, the one cool colour on the screen
  ctx.fillStyle = 'rgba(255, 246, 224, 0.75)';
  ctx.beginPath(); ctx.arc(w * 0.18, horizon * 0.42, Math.max(10, horizon * 0.16), 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255, 246, 224, 0.25)';
  ctx.beginPath(); ctx.arc(w * 0.18, horizon * 0.42, Math.max(16, horizon * 0.26), 0, TAU); ctx.fill();
  const ex = w * 0.58, ey = horizon * 0.3 + Math.sin(t * 0.3) * 1.5, er = Math.max(3, horizon * 0.05);
  ctx.fillStyle = '#5aa0e0'; ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.fill();
  ctx.fillStyle = '#9fd6a0'; ctx.beginPath(); ctx.arc(ex - er * 0.25, ey - er * 0.2, er * 0.45, 0, TAU); ctx.fill();
  // far hills
  ctx.fillStyle = '#e3a37a';
  ctx.beginPath(); ctx.moveTo(0, horizon);
  for (let x = 0; x <= w; x += w / 12) ctx.lineTo(x, horizon - 10 - 8 * Math.sin(x * 0.013 + 1) - 6 * Math.sin(x * 0.031));
  ctx.lineTo(w, horizon); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(0, horizon, 0, h);
  g.addColorStop(0, '#e09a62'); g.addColorStop(1, MARS.groundDeep);
  ctx.fillStyle = g; ctx.fillRect(0, horizon, w, h - horizon);
  // a few pebbles on the plain, always in the same places
  ctx.fillStyle = 'rgba(120, 60, 30, 0.16)';
  for (let i = 0; i < 26; i++) {
    const px = ((i * 137.5) % 100) / 100 * w, py = horizon + (((i * 61.3) % 100) / 100) * (h - horizon);
    ctx.beginPath(); ctx.ellipse(px, py, 3 + (i % 3) * 2, 2 + (i % 2), 0, 0, TAU); ctx.fill();
  }
}

/** The field: a sandy square for each place, and what lies on it. The lander and stones come later. */
export function paintField(ctx: Ctx, f: Field, x0: number, y0: number, cell: number, t: number): void {
  // the field sits on a slightly darker bed, so it reads as one board
  ctx.fillStyle = 'rgba(120, 58, 28, 0.22)';
  roundRectPath(ctx, x0 - cell * 0.12, y0 - cell * 0.1, f.w * cell + cell * 0.24, f.h * cell + cell * 0.24, cell * 0.25);
  ctx.fill();
  for (let y = 0; y < f.h; y++) {
    for (let x = 0; x < f.w; x++) {
      const cx = x0 + (x + 0.5) * cell, cy = y0 + (y + 0.5) * cell;
      paintSquare(ctx, cx, cy, cell, (x + y) % 2 === 0);
      paintGround(ctx, f.ground[y][x], cx, cy, cell, x * 7 + y * 13, t);
    }
  }
}

function paintSquare(ctx: Ctx, cx: number, cy: number, cell: number, light: boolean): void {
  const s = cell * 0.94;
  ctx.fillStyle = MARS.sandEdge;
  roundRectPath(ctx, cx - s / 2, cy - s / 2 + cell * 0.03, s, s, cell * 0.16); ctx.fill();
  ctx.fillStyle = light ? MARS.sand : shade(MARS.sand, -0.035);
  roundRectPath(ctx, cx - s / 2, cy - s / 2, s, s, cell * 0.16); ctx.fill();
}

export function paintGround(ctx: Ctx, g: Ground, cx: number, cy: number, cell: number, seed: number, t: number): void {
  void t;
  if (g === 'rock') {
    const r = cell * 0.36;
    ctx.fillStyle = 'rgba(90, 40, 20, 0.25)';
    ctx.beginPath(); ctx.ellipse(cx + r * 0.12, cy + r * 0.5, r * 1.05, r * 0.45, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = MARS.rock;
    ctx.beginPath();
    for (let i = 0; i <= 9; i++) {
      const a = (i / 9) * TAU, k = 0.86 + 0.14 * Math.sin(a * 3 + seed);
      const px = cx + Math.cos(a) * r * k, py = cy + Math.sin(a) * r * k * 0.86;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(MARS.rock, 0.22);
    ctx.beginPath(); ctx.ellipse(cx - r * 0.25, cy - r * 0.3, r * 0.42, r * 0.24, -0.4, 0, TAU); ctx.fill();
    ctx.fillStyle = shade(MARS.rock, -0.18);
    ctx.beginPath(); ctx.arc(cx + r * 0.35, cy + r * 0.2, r * 0.12, 0, TAU); ctx.fill();
  } else if (g === 'crater') {
    const r = cell * 0.38;
    ctx.fillStyle = shade(MARS.sand, 0.12);
    ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.08, r * 0.98, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = MARS.crater;
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.04, r * 0.84, r * 0.76, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = shade(MARS.crater, -0.14);
    ctx.beginPath(); ctx.ellipse(cx + r * 0.08, cy + r * 0.14, r * 0.62, r * 0.52, 0, 0, TAU); ctx.fill();
  } else if (g === 'dune') {
    const r = cell * 0.4;
    ctx.fillStyle = shade(MARS.dune, -0.1);
    ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.2, r * 1.05, r * 0.72, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = MARS.dune;
    ctx.beginPath(); ctx.ellipse(cx - r * 0.06, cy + r * 0.05, r * 0.95, r * 0.62, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = shade(MARS.dune, -0.16);
    ctx.lineWidth = Math.max(1, cell * 0.03); ctx.lineCap = 'round';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.7, cy + k * r * 0.28);
      ctx.quadraticCurveTo(cx - r * 0.2, cy + k * r * 0.28 - r * 0.18, cx + r * 0.1, cy + k * r * 0.28);
      ctx.quadraticCurveTo(cx + r * 0.4, cy + k * r * 0.28 + r * 0.16, cx + r * 0.72, cy + k * r * 0.28);
      ctx.stroke();
    }
  }
}

/** The lander, from above: a gold body on a round pad, three legs, a dish and a little flag. */
export function paintLander(ctx: Ctx, cx: number, cy: number, cell: number, t: number, glow = 0): void {
  const r = cell * 0.42;
  if (glow > 0) {
    ctx.fillStyle = `rgba(255, 236, 160, ${0.45 * glow})`;
    ctx.beginPath(); ctx.arc(cx, cy, r * (1.25 + 0.08 * Math.sin(t * 5)), 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 250, 235, 0.55)';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = Math.max(1, cell * 0.025);
  ctx.setLineDash([cell * 0.06, cell * 0.05]);
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.9, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = '#8c8f99'; ctx.lineWidth = Math.max(1.5, cell * 0.04); ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = -Math.PI / 2 + (i / 3) * TAU + Math.PI / 3;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r * 0.35, cy + Math.sin(a) * r * 0.35);
    ctx.lineTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82); ctx.stroke();
    ctx.fillStyle = '#b8bbc4';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a) * r * 0.84, cy + Math.sin(a) * r * 0.84, r * 0.1, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#e8b64a';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + Math.PI / 8;
    const px = cx + Math.cos(a) * r * 0.42, py = cy + Math.sin(a) * r * 0.42;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f6d47a';
  ctx.beginPath(); ctx.arc(cx - r * 0.1, cy - r * 0.1, r * 0.2, 0, TAU); ctx.fill();
  // the flag: a little Suri-orange pennant on a pole
  ctx.strokeStyle = '#6b6f7a'; ctx.lineWidth = Math.max(1, cell * 0.02);
  ctx.beginPath(); ctx.moveTo(cx + r * 0.3, cy - r * 0.1); ctx.lineTo(cx + r * 0.3, cy - r * 0.75); ctx.stroke();
  ctx.fillStyle = '#ff8a5c';
  const flap = Math.sin(t * 4) * r * 0.05;
  ctx.beginPath(); ctx.moveTo(cx + r * 0.3, cy - r * 0.75); ctx.lineTo(cx + r * 0.7, cy - r * 0.64 + flap); ctx.lineTo(cx + r * 0.3, cy - r * 0.52); ctx.closePath(); ctx.fill();
}

/** A coloured stone: a rounded gem with a shine, bobbing a little so it looks wanted. */
export function paintStone(ctx: Ctx, cx: number, cy: number, r: number, colour: string, t: number, bob = true): void {
  const dy = bob ? Math.sin(t * 2.4 + cx * 0.05) * r * 0.08 : 0;
  ctx.fillStyle = 'rgba(90, 40, 20, 0.22)';
  ctx.beginPath(); ctx.ellipse(cx, cy + r * 0.75, r * 0.85, r * 0.28, 0, 0, TAU); ctx.fill();
  ctx.save();
  ctx.translate(cx, cy + dy);
  ctx.fillStyle = shade(colour, -0.25);
  ctx.beginPath();
  ctx.moveTo(-r * 0.9, -r * 0.1); ctx.lineTo(-r * 0.45, -r * 0.75); ctx.lineTo(r * 0.45, -r * 0.75);
  ctx.lineTo(r * 0.9, -r * 0.1); ctx.lineTo(0, r * 0.85); ctx.closePath(); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-r * 0.78, -r * 0.12); ctx.lineTo(-r * 0.4, -r * 0.66); ctx.lineTo(r * 0.4, -r * 0.66);
  ctx.lineTo(r * 0.78, -r * 0.12); ctx.lineTo(0, r * 0.7); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.moveTo(-r * 0.4, -r * 0.6); ctx.lineTo(-r * 0.05, -r * 0.6); ctx.lineTo(-r * 0.3, -r * 0.15); ctx.closePath(); ctx.fill();
  ctx.restore();
}

export interface RoverLook {
  /** 0..1, a bump: the rover leans back and its eyes squeeze shut */
  bump?: number;
  /** the colours of the stones it carries, in its basket */
  carrying?: string[];
  /** wheels turning, while it drives */
  rolling?: number;
}

/**
 * The rover from above, facing +x in its own drawing: `angle` turns it. Six wheels, a cream body
 * with a solar panel at the back and a basket in the middle, and at the front the mast head with
 * two big eyes and a yellow lamp, so a child can always see where its front is.
 */
export function paintRover(ctx: Ctx, cx: number, cy: number, cell: number, angle: number, t: number, look: RoverLook = {}): void {
  const s = cell * 0.82;
  const bump = look.bump ?? 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = 'rgba(90, 40, 20, 0.25)';
  ctx.beginPath(); ctx.ellipse(s * 0.04, s * 0.1, s * 0.5, s * 0.44, 0, 0, TAU); ctx.fill();
  ctx.rotate(angle);
  ctx.translate(-bump * s * 0.08, 0);
  // wheels: dark, with a tread that moves while it drives
  const roll = look.rolling ?? 0;
  for (const wx of [-0.3, 0, 0.3]) {
    for (const side of [-1, 1]) {
      const x = wx * s, y = side * s * 0.4;
      ctx.fillStyle = '#4c4a55';
      roundRectPath(ctx, x - s * 0.11, y - s * 0.07, s * 0.22, s * 0.14, s * 0.05); ctx.fill();
      ctx.strokeStyle = '#6e6c7a'; ctx.lineWidth = Math.max(1, s * 0.025);
      for (let k = 0; k < 3; k++) {
        const tx = x - s * 0.09 + (((k / 3) + roll) % 1) * s * 0.18;
        ctx.beginPath(); ctx.moveTo(tx, y - s * 0.06); ctx.lineTo(tx, y + s * 0.06); ctx.stroke();
      }
    }
  }
  // the axles
  ctx.fillStyle = '#9a98a6';
  ctx.fillRect(-s * 0.34, -s * 0.36, s * 0.68, s * 0.04);
  ctx.fillRect(-s * 0.34, s * 0.32, s * 0.68, s * 0.04);
  // the body
  ctx.fillStyle = '#d9cfbd';
  roundRectPath(ctx, -s * 0.38, -s * 0.3, s * 0.7, s * 0.6, s * 0.12); ctx.fill();
  ctx.fillStyle = '#f7f1e4';
  roundRectPath(ctx, -s * 0.38, -s * 0.3, s * 0.7, s * 0.56, s * 0.12); ctx.fill();
  // the solar panel at the back
  ctx.fillStyle = '#4a6fb5';
  roundRectPath(ctx, -s * 0.35, -s * 0.24, s * 0.22, s * 0.48, s * 0.04); ctx.fill();
  ctx.strokeStyle = 'rgba(200, 225, 255, 0.6)'; ctx.lineWidth = Math.max(0.8, s * 0.012);
  for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-s * 0.35, -s * 0.24 + k * s * 0.12); ctx.lineTo(-s * 0.13, -s * 0.24 + k * s * 0.12); ctx.stroke(); }
  ctx.beginPath(); ctx.moveTo(-s * 0.24, -s * 0.24); ctx.lineTo(-s * 0.24, s * 0.24); ctx.stroke();
  // the basket, with what it has picked up
  ctx.fillStyle = '#e6d8bf';
  roundRectPath(ctx, -s * 0.09, -s * 0.2, s * 0.22, s * 0.4, s * 0.06); ctx.fill();
  (look.carrying ?? []).forEach((c, i, all) => {
    const yy = -s * 0.12 + (all.length > 1 ? (i / (all.length - 1)) * s * 0.24 : s * 0.12);
    paintStone(ctx, s * 0.02, yy, s * 0.07, c, t, false);
  });
  // an antenna with a bobble, at the back corner
  ctx.strokeStyle = '#8f8c99'; ctx.lineWidth = Math.max(1, s * 0.02);
  ctx.beginPath(); ctx.moveTo(-s * 0.3, s * 0.22); ctx.lineTo(-s * 0.44, s * 0.34); ctx.stroke();
  ctx.fillStyle = '#ff8a5c';
  ctx.beginPath(); ctx.arc(-s * 0.45, s * 0.35, s * 0.045, 0, TAU); ctx.fill();
  // the front: the mast head with its eyes, and the lamp ahead of it
  ctx.fillStyle = '#fff6c2';
  ctx.beginPath(); ctx.moveTo(s * 0.4, 0); ctx.lineTo(s * 0.62, -s * 0.16); ctx.lineTo(s * 0.62, s * 0.16); ctx.closePath();
  ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath(); ctx.arc(s * 0.4, 0, s * 0.05, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e9e1d2';
  roundRectPath(ctx, s * 0.16, -s * 0.2, s * 0.22, s * 0.4, s * 0.09); ctx.fill();
  for (const side of [-1, 1]) {
    const ex = s * 0.28, ey = side * s * 0.095;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(ex, ey, s * 0.075, s * 0.075 * (1 - bump * 0.8), 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#3b3346'; ctx.lineWidth = Math.max(0.8, s * 0.015); ctx.stroke();
    if (bump < 0.5) {
      // the pupils look forward, the way it is going, and blink now and then
      const blink = (t % 4.2) < 0.12 ? 0.2 : 1;
      ctx.fillStyle = '#2b2236';
      ctx.beginPath(); ctx.ellipse(ex + s * 0.03, ey, s * 0.038, s * 0.038 * blink, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(ex + s * 0.042, ey - s * 0.014, s * 0.012, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();
}

/** Radians for a heading: 0 is up the screen, and the rover's drawing faces right. */
export const angleOf = (heading: number): number => (heading * Math.PI) / 2 - Math.PI / 2;

// ---------------------------------------------------------------- the tiles

/**
 * A tile's picture, centred on (cx, cy) in a box of side s: an arrow for the four directions, the
 * rover's own head with an arrow for forward and a bent arrow for each turn, and a loop with the
 * number for the repeats. The pictures are the whole instruction; there is no word on a tile.
 */
export function paintTileIcon(ctx: Ctx, tile: Tile, cx: number, cy: number, s: number, ink = '#ffffff'): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = ink; ctx.strokeStyle = ink;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (tile === 'up' || tile === 'right' || tile === 'down' || tile === 'left') {
    ctx.rotate(({ up: -Math.PI / 2, right: 0, down: Math.PI / 2, left: Math.PI } as Record<string, number>)[tile]);
    arrow(ctx, s);
  } else if (tile === 'fwd') {
    // the rover's own head, small, with the arrow coming out of its front: "the way it looks"
    ctx.rotate(-Math.PI / 2);
    ctx.translate(-s * 0.12, 0);
    arrow(ctx, s * 0.9);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(-s * 0.2, -s * 0.09, s * 0.06, 0, TAU); ctx.arc(-s * 0.2, s * 0.09, s * 0.06, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2b2236';
    ctx.beginPath(); ctx.arc(-s * 0.18, -s * 0.09, s * 0.03, 0, TAU); ctx.arc(-s * 0.18, s * 0.09, s * 0.03, 0, TAU); ctx.fill();
  } else if (tile === 'turnL' || tile === 'turnR') {
    const k = tile === 'turnL' ? -1 : 1;
    ctx.lineWidth = s * 0.14;
    ctx.beginPath();
    ctx.moveTo(-k * s * 0.05, s * 0.3);
    ctx.lineTo(-k * s * 0.05, -s * 0.02);
    ctx.quadraticCurveTo(-k * s * 0.05, -s * 0.18, k * s * 0.12, -s * 0.18);
    ctx.lineTo(k * s * 0.14, -s * 0.18);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(k * s * 0.34, -s * 0.18);
    ctx.lineTo(k * s * 0.12, -s * 0.36);
    ctx.lineTo(k * s * 0.12, 0);
    ctx.closePath(); ctx.fill();
  } else {
    // a loop of an arrow round the number
    ctx.lineWidth = s * 0.08;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.3, -Math.PI * 0.35, Math.PI * 1.35); ctx.stroke();
    const a = -Math.PI * 0.35;
    const hx = Math.cos(a) * s * 0.3, hy = Math.sin(a) * s * 0.3;
    ctx.beginPath(); ctx.moveTo(hx + s * 0.12, hy - s * 0.02); ctx.lineTo(hx - s * 0.06, hy - s * 0.12); ctx.lineTo(hx - s * 0.02, hy + s * 0.1); ctx.closePath(); ctx.fill();
    ctx.font = `900 ${Math.round(s * 0.34)}px Nunito, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(tile === 'x2' ? '2' : '3', 0, s * 0.02);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();
}

function arrow(ctx: Ctx, s: number): void {
  ctx.beginPath();
  ctx.moveTo(s * 0.34, 0);
  ctx.lineTo(s * 0.02, -s * 0.28);
  ctx.lineTo(s * 0.02, -s * 0.12);
  ctx.lineTo(-s * 0.32, -s * 0.12);
  ctx.lineTo(-s * 0.32, s * 0.12);
  ctx.lineTo(s * 0.02, s * 0.12);
  ctx.lineTo(s * 0.02, s * 0.28);
  ctx.closePath();
  ctx.fill();
}

/** The play button's picture: a triangle. */
export function paintPlayIcon(ctx: Ctx, cx: number, cy: number, s: number, ink = '#ffffff'): void {
  ctx.fillStyle = ink;
  ctx.beginPath(); ctx.moveTo(cx - s * 0.22, cy - s * 0.28); ctx.lineTo(cx + s * 0.3, cy); ctx.lineTo(cx - s * 0.22, cy + s * 0.28); ctx.closePath(); ctx.fill();
}

/** The clear button's picture: the row of boxes being swept empty, drawn as a bin. */
export function paintBinIcon(ctx: Ctx, cx: number, cy: number, s: number, ink: string): void {
  ctx.fillStyle = ink; ctx.strokeStyle = ink; ctx.lineWidth = Math.max(1.5, s * 0.07); ctx.lineCap = 'round';
  roundRectPath(ctx, cx - s * 0.22, cy - s * 0.14, s * 0.44, s * 0.46, s * 0.06); ctx.fill();
  ctx.beginPath(); ctx.moveTo(cx - s * 0.3, cy - s * 0.24); ctx.lineTo(cx + s * 0.3, cy - s * 0.24); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx - s * 0.08, cy - s * 0.32); ctx.lineTo(cx + s * 0.08, cy - s * 0.32); ctx.stroke();
}
