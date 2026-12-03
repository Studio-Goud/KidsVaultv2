/**
 * Doolhof's drawing: five small worlds, each with its own animal, its own walls and its own end.
 *
 * An ant in sandy tunnels under the grass, going for a sugar cube; a hedgehog between green
 * hedges, going home to its den; a clownfish between pink coral, going to its anemone; a mouse
 * inside a cheese, going to its hole; a penguin between blocks of snow, going to its egg. The
 * walls are thick and the ways are pale, so the way is the brightest thing on the screen and the
 * animal sits on it in a strong colour. Everything is drawn in code, as in every game here.
 */

import { TAU } from '../../util/math';
import { roundRectPath, type Ctx } from '../../render/look';
import { BIT, xyOf, type Dir, type Maze, type WorldId } from './model';

export interface World {
  skyTop: string;
  skyLow: string;
  ground: string;
  wall: string;
  wallDeep: string;
  speck: string;
  path: string;
  pathEdge: string;
  /** the glowing line and the trail */
  glow: string;
  ink: string;
}

export const WORLD: Record<WorldId, World> = {
  ant: { skyTop: '#8fd3f4', skyLow: '#d8f1fb', ground: '#7a4c2c', wall: '#9a6438', wallDeep: '#7d4e2b', speck: '#b98557', path: '#f0d3a6', pathEdge: '#c99a68', glow: '#ffd23f', ink: '#4a2c16' },
  hedgehog: { skyTop: '#a7dcf2', skyLow: '#eef8e0', ground: '#7fbf5a', wall: '#4f8f3a', wallDeep: '#3c7330', speck: '#6fb04f', path: '#eef3c4', pathEdge: '#b9c98a', glow: '#ff9f43', ink: '#2e4a1f' },
  fish: { skyTop: '#2f9fd0', skyLow: '#7fd0ea', ground: '#f2dca8', wall: '#e27aa8', wallDeep: '#c25e8c', speck: '#f4a3c6', path: '#b9ecf7', pathEdge: '#7cc8df', glow: '#fff36b', ink: '#123a52' },
  mouse: { skyTop: '#f7e3c0', skyLow: '#fff6e4', ground: '#d9b27a', wall: '#f6c43d', wallDeep: '#dfa41f', speck: '#e3a524', path: '#fff4cf', pathEdge: '#e9c770', glow: '#ff7f6b', ink: '#5a3a10' },
  penguin: { skyTop: '#9cc9ee', skyLow: '#e8f5ff', ground: '#f4fbff', wall: '#fbfdff', wallDeep: '#b7d2e8', speck: '#d9e9f6', path: '#9fd3ef', pathEdge: '#5ea9d6', glow: '#ff8fb1', ink: '#1d3c5a' },
};

// ---------------------------------------------------------------- the backdrop

export function paintBackdrop(ctx: Ctx, world: WorldId, w: number, h: number, t: number): void {
  const p = WORLD[world];
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, p.skyTop); g.addColorStop(1, p.skyLow);
  ctx.fillStyle = g; ctx.fillRect(-200, -200, w + 400, h + 400);
  if (world === 'fish') {
    // light from above, and bubbles rising slowly
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    for (let i = 0; i < 5; i++) {
      const x = (i + 0.5) * w / 5 + Math.sin(t * 0.4 + i) * 12;
      ctx.beginPath(); ctx.moveTo(x - 20, 0); ctx.lineTo(x + 20, 0); ctx.lineTo(x + 70, h); ctx.lineTo(x - 10, h); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 9; i++) {
      const x = (i * 97 % 100) / 100 * w, y = h - ((t * 20 + i * 131) % (h + 40));
      ctx.beginPath(); ctx.arc(x + Math.sin(t + i) * 6, y, 2 + (i % 3), 0, TAU); ctx.fill();
    }
  } else if (world === 'penguin') {
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 18; i++) {
      const x = ((i * 53) % 100) / 100 * w + Math.sin(t * 0.7 + i) * 10, y = ((t * 14 + i * 97) % (h + 20)) - 10;
      ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3) * 0.8, 0, TAU); ctx.fill();
    }
  } else if (world === 'mouse') {
    // a kitchen wall: a soft tiled pattern
    ctx.strokeStyle = 'rgba(160, 110, 50, 0.08)'; ctx.lineWidth = 2;
    for (let x = 0; x < w; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  } else {
    // a sun and the edge of the grass
    ctx.fillStyle = 'rgba(255, 246, 200, 0.85)';
    ctx.beginPath(); ctx.arc(w * 0.82, 30, 18, 0, TAU); ctx.fill();
    ctx.fillStyle = world === 'ant' ? '#7cc35a' : '#8fcf66';
    ctx.fillRect(-200, h * 0.06 + 40, w + 400, 14);
    ctx.fillStyle = WORLD[world].ground;
    ctx.fillRect(-200, h * 0.06 + 52, w + 400, h + 200);
  }
}

// ---------------------------------------------------------------- the maze

/** The share of a cell that is wall on each side; the youngest shape gets wide corridors. */
export const wallShare = (simple: boolean): number => (simple ? 0.1 : 0.17);

export function paintMaze(ctx: Ctx, m: Maze, world: WorldId, bx: number, by: number, cell: number, simple: boolean): void {
  const p = WORLD[world];
  const pad = cell * 0.12;
  const W = m.w * cell, H = m.h * cell;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.22)'; ctx.shadowBlur = cell * 0.2; ctx.shadowOffsetY = cell * 0.06;
  ctx.fillStyle = p.wallDeep;
  roundRectPath(ctx, bx - pad, by - pad, W + pad * 2, H + pad * 2, cell * 0.28); ctx.fill();
  ctx.restore();
  ctx.fillStyle = p.wall;
  roundRectPath(ctx, bx - pad, by - pad - cell * 0.04, W + pad * 2, H + pad * 2, cell * 0.28); ctx.fill();
  // the texture of the wall, always in the same places
  ctx.save();
  roundRectPath(ctx, bx - pad, by - pad, W + pad * 2, H + pad * 2, cell * 0.28); ctx.clip();
  paintTexture(ctx, world, bx - pad, by - pad, W + pad * 2, H + pad * 2, cell);
  ctx.restore();

  const g = cell * wallShare(simple);
  const rad = cell * 0.22;
  const cellRect = (i: number, grow: number): void => {
    const { x, y } = xyOf(m, i);
    ctx.roundRect(bx + x * cell + g - grow, by + y * cell + g - grow, cell - 2 * g + grow * 2, cell - 2 * g + grow * 2, rad + grow);
  };
  const links = (i: number, grow: number): void => {
    const { x, y } = xyOf(m, i);
    if (m.open[i] & BIT[1]) ctx.rect(bx + x * cell + cell - g - rad, by + y * cell + g - grow, 2 * g + 2 * rad, cell - 2 * g + grow * 2);
    if (m.open[i] & BIT[2]) ctx.rect(bx + x * cell + g - grow, by + y * cell + cell - g - rad, cell - 2 * g + grow * 2, 2 * g + 2 * rad);
  };
  for (const [colour, grow] of [[p.pathEdge, cell * 0.035], [p.path, 0]] as Array<[string, number]>) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let i = 0; i < m.w * m.h; i++) if (m.live[i]) { cellRect(i, grow); links(i, grow); }
    ctx.fill();
  }
}

function paintTexture(ctx: Ctx, world: WorldId, x0: number, y0: number, w: number, h: number, cell: number): void {
  const p = WORLD[world];
  const n = Math.round(w * h / (cell * cell) * 2.2);
  for (let i = 0; i < n; i++) {
    const x = x0 + ((i * 7919) % 1000) / 1000 * w, y = y0 + ((i * 104729 + 333) % 1000) / 1000 * h;
    const r = cell * (0.04 + ((i * 31) % 7) / 7 * 0.06);
    if (world === 'mouse') {
      ctx.fillStyle = p.speck;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 1.2, 0, 0, TAU); ctx.fill();
    } else if (world === 'hedgehog') {
      ctx.fillStyle = i % 2 ? p.speck : p.wallDeep;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.6, r * 0.9, i, 0, TAU); ctx.fill();
    } else if (world === 'fish') {
      ctx.fillStyle = i % 3 ? p.speck : '#f6c36a';
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    } else if (world === 'penguin') {
      ctx.strokeStyle = p.wallDeep; ctx.lineWidth = Math.max(1, cell * 0.02);
      ctx.beginPath(); ctx.moveTo(x - r * 2, y); ctx.lineTo(x + r * 2, y + r * 0.6); ctx.stroke();
    } else {
      ctx.fillStyle = i % 2 ? p.speck : p.wallDeep;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.2, r, i, 0, TAU); ctx.fill();
    }
  }
}

/** A one-way passage: a row of chevrons pointing the way it may be walked. */
export function paintArrow(ctx: Ctx, x: number, y: number, d: Dir, cell: number, t: number): void {
  ctx.save();
  ctx.translate(x, y); ctx.rotate(d * Math.PI / 2);
  const s = cell * 0.16;
  const drift = ((t * 0.8) % 1) * s * 0.6;
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath(); ctx.arc(0, 0, s * 1.9, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#e8614a'; ctx.lineWidth = s * 0.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const k of [-0.5, 0.5]) {
    const yy = k * s * 1.2 + s * 0.3 - drift;
    ctx.beginPath(); ctx.moveTo(-s * 0.9, yy + s * 0.6); ctx.lineTo(0, yy - s * 0.3); ctx.lineTo(s * 0.9, yy + s * 0.6); ctx.stroke();
  }
  ctx.restore();
}

/** The door across a passage: wooden planks with a keyhole, sliding away as `open` goes to 1. */
export function paintDoor(ctx: Ctx, x: number, y: number, across: boolean, cell: number, open: number): void {
  if (open >= 1) return;
  ctx.save();
  ctx.translate(x, y);
  if (!across) ctx.rotate(Math.PI / 2);
  ctx.globalAlpha = 1 - open;
  const L = cell * 0.82, T = cell * 0.22;
  ctx.translate(0, -open * cell * 0.4);
  ctx.fillStyle = '#a0623a'; ctx.strokeStyle = '#5e3420'; ctx.lineWidth = Math.max(1.5, cell * 0.03);
  roundRectPath(ctx, -T / 2, -L / 2, T, L, T * 0.3); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(94, 52, 32, 0.6)';
  for (const k of [-0.25, 0.25]) { ctx.beginPath(); ctx.moveTo(-T / 2, L * k); ctx.lineTo(T / 2, L * k); ctx.stroke(); }
  // the keyhole, gold, so it matches the key
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.arc(0, 0, T * 0.42, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3a2214';
  ctx.beginPath(); ctx.arc(0, -T * 0.08, T * 0.13, 0, TAU); ctx.fill();
  ctx.fillRect(-T * 0.06, -T * 0.05, T * 0.12, T * 0.25);
  ctx.restore();
}

export function paintKey(ctx: Ctx, x: number, y: number, s: number, t: number, ghost = false): void {
  ctx.save();
  ctx.translate(x, y + (ghost ? 0 : Math.sin(t * 3) * s * 0.06));
  ctx.rotate(-0.6);
  if (ghost) {
    ctx.strokeStyle = 'rgba(160, 120, 20, 0.8)'; ctx.lineWidth = s * 0.07; ctx.setLineDash([s * 0.12, s * 0.09]);
  } else {
    ctx.fillStyle = 'rgba(255, 236, 140, 0.45)';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.62, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffcf33'; ctx.strokeStyle = '#a77a12'; ctx.lineWidth = s * 0.05;
  }
  ctx.beginPath(); ctx.arc(-s * 0.22, 0, s * 0.2, 0, TAU);
  if (!ghost) ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.rect(-s * 0.04, -s * 0.06, s * 0.46, s * 0.12);
  ctx.rect(s * 0.26, s * 0.04, s * 0.08, s * 0.14);
  ctx.rect(s * 0.36, s * 0.04, s * 0.06, s * 0.1);
  if (!ghost) ctx.fill();
  ctx.stroke();
  if (!ghost) { ctx.fillStyle = '#7a5410'; ctx.beginPath(); ctx.arc(-s * 0.22, 0, s * 0.07, 0, TAU); ctx.fill(); }
  ctx.restore();
}

const CANDY = ['#ff6f91', '#5ec8f2', '#8ee07a'];

/** A sweet in a twisted wrapper; `k` picks its colour so the three are told apart. */
export function paintCandy(ctx: Ctx, x: number, y: number, s: number, k: number, t: number, ghost = false): void {
  ctx.save();
  ctx.translate(x, y + (ghost ? 0 : Math.sin(t * 3 + k) * s * 0.05));
  ctx.rotate(-0.35);
  const c = CANDY[k % CANDY.length];
  if (ghost) {
    ctx.strokeStyle = c; ctx.lineWidth = s * 0.07; ctx.setLineDash([s * 0.12, s * 0.09]);
    ctx.beginPath(); ctx.ellipse(0, 0, s * 0.28, s * 0.22, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.fillStyle = c; ctx.strokeStyle = 'rgba(0,0,0,0.2)'; ctx.lineWidth = s * 0.03;
  for (const sx of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(sx * s * 0.22, 0); ctx.lineTo(sx * s * 0.5, -s * 0.18); ctx.lineTo(sx * s * 0.5, s * 0.18); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.28, s * 0.22, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = s * 0.06;
  ctx.beginPath(); ctx.moveTo(-s * 0.12, -s * 0.18); ctx.lineTo(s * 0.04, s * 0.2); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath(); ctx.arc(-s * 0.1, -s * 0.08, s * 0.05, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- the animals

export interface AnimalPose {
  /** 1 looking right, -1 looking left */
  face: number;
  /** 0..1 through a step, for legs and wiggles */
  walk: number;
  /** 0..1, a little hop of joy at the end */
  hop: number;
  t: number;
}

/** One of the five animals, about `s` across, standing on (x, y). */
export function paintAnimal(ctx: Ctx, world: WorldId, x: number, y: number, s: number, pose: AnimalPose): void {
  ctx.save();
  const hop = Math.sin(Math.min(1, pose.hop) * Math.PI) * s * 0.35;
  ctx.translate(x, y - hop);
  // a soft shadow under it, so it reads as standing on the way
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.32 + hop, s * 0.34, s * 0.09, 0, 0, TAU); ctx.fill();
  ctx.scale(pose.face, 1);
  const wob = Math.sin(pose.walk * TAU);
  if (world === 'ant') paintAnt(ctx, s, wob);
  else if (world === 'hedgehog') paintHedgehog(ctx, s, wob);
  else if (world === 'fish') paintFish(ctx, s, wob, pose.t);
  else if (world === 'mouse') paintMouse(ctx, s, wob, pose.t);
  else paintPenguin(ctx, s, wob);
  ctx.restore();
}

function eye(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1b1b24'; ctx.beginPath(); ctx.arc(x + r * 0.25, y + r * 0.05, r * 0.6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + r * 0.4, y - r * 0.25, r * 0.22, 0, TAU); ctx.fill();
}

function paintAnt(ctx: Ctx, s: number, wob: number): void {
  ctx.strokeStyle = '#5a1f14'; ctx.lineWidth = s * 0.05; ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const lx = -s * 0.12 + k * s * 0.12, sw = (k % 2 ? wob : -wob) * s * 0.06;
    ctx.beginPath(); ctx.moveTo(lx, s * 0.05); ctx.lineTo(lx - s * 0.08 + sw, s * 0.3); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(lx, s * 0.05); ctx.lineTo(lx + s * 0.08 - sw, s * 0.3); ctx.stroke();
  }
  ctx.fillStyle = '#c2452f';
  ctx.beginPath(); ctx.ellipse(-s * 0.26, 0, s * 0.2, s * 0.16, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, s * 0.02, s * 0.11, s * 0.1, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(s * 0.22, -s * 0.08, s * 0.17, s * 0.16, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(s * 0.26, -s * 0.22); ctx.quadraticCurveTo(s * 0.3, -s * 0.42, s * 0.44, -s * 0.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 0.18, -s * 0.22); ctx.quadraticCurveTo(s * 0.16, -s * 0.44, s * 0.3, -s * 0.46); ctx.stroke();
  eye(ctx, s * 0.27, -s * 0.11, s * 0.07);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(-s * 0.3, -s * 0.07, s * 0.07, s * 0.04, -0.4, 0, TAU); ctx.fill();
}

function paintHedgehog(ctx: Ctx, s: number, wob: number): void {
  ctx.fillStyle = '#5b3a22';
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * s * 0.14 + wob * k * s * 0.04, s * 0.26, s * 0.06, s * 0.05, 0, 0, TAU); ctx.fill(); }
  // the spines: a fan of triangles
  ctx.fillStyle = '#7a5032';
  ctx.beginPath();
  for (let k = 0; k <= 10; k++) {
    const a = Math.PI + k / 10 * Math.PI * 0.95;
    const r1 = s * 0.34, r2 = s * 0.46;
    ctx.lineTo(-s * 0.05 + Math.cos(a) * r1, s * 0.08 + Math.sin(a) * r1);
    ctx.lineTo(-s * 0.05 + Math.cos(a + 0.15) * r2, s * 0.08 + Math.sin(a + 0.15) * r2);
  }
  ctx.lineTo(s * 0.2, s * 0.22); ctx.lineTo(-s * 0.4, s * 0.22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#9b6a43';
  ctx.beginPath(); ctx.ellipse(-s * 0.06, s * 0.08, s * 0.3, s * 0.2, 0, 0, TAU); ctx.fill();
  // the face, pale and pointed
  ctx.fillStyle = '#f1d6ae';
  ctx.beginPath(); ctx.moveTo(s * 0.05, -s * 0.1); ctx.quadraticCurveTo(s * 0.45, -s * 0.02, s * 0.42, s * 0.08);
  ctx.quadraticCurveTo(s * 0.3, s * 0.24, s * 0.06, s * 0.2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2a1a12'; ctx.beginPath(); ctx.arc(s * 0.43, s * 0.06, s * 0.045, 0, TAU); ctx.fill();
  eye(ctx, s * 0.22, s * 0.02, s * 0.055);
  ctx.fillStyle = 'rgba(240, 130, 130, 0.5)'; ctx.beginPath(); ctx.arc(s * 0.2, s * 0.13, s * 0.04, 0, TAU); ctx.fill();
}

function paintFish(ctx: Ctx, s: number, wob: number, t: number): void {
  const sw = Math.sin(t * 8) * 0.25 + wob * 0.2;
  ctx.fillStyle = '#ff8a2a';
  ctx.save(); ctx.translate(-s * 0.3, 0); ctx.rotate(sw);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-s * 0.18, -s * 0.18); ctx.quadraticCurveTo(-s * 0.12, 0, -s * 0.18, s * 0.18); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.34, s * 0.22, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.18); ctx.quadraticCurveTo(0, -s * 0.36, s * 0.12, -s * 0.18); ctx.fill();
  // white stripes with dark edges, a clownfish
  ctx.save();
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.34, s * 0.22, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = s * 0.02;
  for (const sx of [-0.14, 0.12]) { ctx.beginPath(); ctx.ellipse(s * sx, 0, s * 0.045, s * 0.24, 0, 0, TAU); ctx.fill(); ctx.stroke(); }
  ctx.restore();
  eye(ctx, s * 0.22, -s * 0.04, s * 0.06);
  ctx.strokeStyle = '#a3471a'; ctx.lineWidth = s * 0.025; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(s * 0.27, s * 0.07, s * 0.04, 0.2, 1.8); ctx.stroke();
}

function paintMouse(ctx: Ctx, s: number, wob: number, t: number): void {
  ctx.strokeStyle = '#e79aa8'; ctx.lineWidth = s * 0.035; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-s * 0.3, s * 0.12);
  ctx.bezierCurveTo(-s * 0.5, s * 0.1, -s * 0.48, -s * 0.15 + Math.sin(t * 4) * s * 0.04, -s * 0.36, -s * 0.2); ctx.stroke();
  ctx.fillStyle = '#9a9aa6';
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * s * 0.12 + wob * k * s * 0.04, s * 0.24, s * 0.06, s * 0.04, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#b3b3bf';
  ctx.beginPath(); ctx.ellipse(-s * 0.05, s * 0.06, s * 0.3, s * 0.2, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(s * 0.1, -s * 0.1); ctx.quadraticCurveTo(s * 0.45, -s * 0.02, s * 0.42, s * 0.06); ctx.quadraticCurveTo(s * 0.3, s * 0.2, s * 0.1, s * 0.16); ctx.closePath(); ctx.fill();
  // big round ears
  ctx.fillStyle = '#b3b3bf'; ctx.beginPath(); ctx.arc(s * 0.12, -s * 0.16, s * 0.13, 0, TAU); ctx.fill();
  ctx.fillStyle = '#f2b6c3'; ctx.beginPath(); ctx.arc(s * 0.12, -s * 0.16, s * 0.08, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e46c86'; ctx.beginPath(); ctx.arc(s * 0.43, s * 0.05, s * 0.04, 0, TAU); ctx.fill();
  eye(ctx, s * 0.25, -s * 0.01, s * 0.05);
  ctx.strokeStyle = 'rgba(70,70,80,0.6)'; ctx.lineWidth = s * 0.012;
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 0.38, s * 0.07); ctx.lineTo(s * 0.52, s * 0.07 + k * s * 0.05); ctx.stroke(); }
}

function paintPenguin(ctx: Ctx, s: number, wob: number): void {
  ctx.rotate(wob * 0.12);
  ctx.fillStyle = '#ff9f2e';
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * s * 0.1, s * 0.3, s * 0.08, s * 0.04, 0, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#26324a';
  ctx.beginPath(); ctx.ellipse(0, s * 0.02, s * 0.22, s * 0.3, 0, 0, TAU); ctx.fill();
  for (const k of [-1, 1]) { ctx.beginPath(); ctx.ellipse(k * s * 0.22, s * 0.06, s * 0.05, s * 0.15, k * 0.3, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.ellipse(s * 0.02, s * 0.08, s * 0.15, s * 0.22, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(s * 0.04, -s * 0.12, s * 0.13, s * 0.1, 0, 0, TAU); ctx.fill();
  eye(ctx, s * 0.0, -s * 0.13, s * 0.045);
  eye(ctx, s * 0.11, -s * 0.13, s * 0.045);
  ctx.fillStyle = '#ff9f2e';
  ctx.beginPath(); ctx.moveTo(s * 0.03, -s * 0.07); ctx.lineTo(s * 0.17, -s * 0.05); ctx.lineTo(s * 0.05, -s * 0.01); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255, 150, 160, 0.55)';
  ctx.beginPath(); ctx.arc(-s * 0.05, -s * 0.05, s * 0.03, 0, TAU); ctx.fill();
}

// ---------------------------------------------------------------- the ends

/**
 * Where the animal is going. `ready` is 0 while sweets are still out (the end waits, a little
 * faded), 1 once it may be entered; `arrive` runs 0..1 once the animal is there, and the end does
 * its small thing: the sugar sparkles, the den rustles, the anemone waves, the hole lights, the
 * egg hatches.
 */
export function paintGoal(ctx: Ctx, world: WorldId, x: number, y: number, s: number, t: number, ready: number, arrive: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.55 + 0.45 * ready;
  const bob = arrive > 0 ? Math.sin(arrive * Math.PI * 3) * s * 0.06 * (1 - arrive) : 0;
  ctx.translate(0, -bob);
  if (ready >= 1 && arrive <= 0) {
    ctx.fillStyle = `rgba(255, 245, 190, ${0.25 + 0.15 * Math.sin(t * 3)})`;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.5, 0, TAU); ctx.fill();
  }
  if (world === 'ant') {
    // a sugar cube
    const c = s * 0.26;
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#c9c3b8'; ctx.lineWidth = s * 0.025;
    ctx.beginPath(); ctx.moveTo(-c, -c * 0.4); ctx.lineTo(0, -c * 0.9); ctx.lineTo(c, -c * 0.4); ctx.lineTo(c, c * 0.7); ctx.lineTo(0, c * 1.1); ctx.lineTo(-c, c * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#eeeae2'; ctx.beginPath(); ctx.moveTo(0, c * 0.1); ctx.lineTo(c, -c * 0.4); ctx.lineTo(c, c * 0.7); ctx.lineTo(0, c * 1.1); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-c, -c * 0.4); ctx.lineTo(0, c * 0.1); ctx.lineTo(c, -c * 0.4); ctx.moveTo(0, c * 0.1); ctx.lineTo(0, c * 1.1); ctx.stroke();
    const twinkle = arrive > 0 ? 1 : 0.4 + 0.4 * Math.sin(t * 4);
    sparkle(ctx, c * 0.7, -c * 0.9, s * 0.08 * twinkle);
    if (arrive > 0) { sparkle(ctx, -c * 0.9, -c * 0.2, s * 0.1 * Math.sin(arrive * Math.PI)); sparkle(ctx, c * 1.1, c * 0.5, s * 0.09 * Math.sin(arrive * Math.PI)); }
  } else if (world === 'hedgehog') {
    // a den under a mound, with a leaf on top that lifts when it comes home
    ctx.fillStyle = '#8a5a35';
    ctx.beginPath(); ctx.ellipse(0, s * 0.08, s * 0.4, s * 0.3, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#2e1d12';
    ctx.beginPath(); ctx.ellipse(0, s * 0.1, s * 0.2, s * 0.16, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
    const lift = arrive > 0 ? Math.sin(arrive * Math.PI) * s * 0.2 : 0;
    for (const [lx, c, a] of [[-0.18, '#e0862f', -0.5], [0.12, '#c9542a', 0.4], [0, '#f2b43c', 0]] as Array<[number, string, number]>) {
      ctx.save(); ctx.translate(s * lx, -s * 0.2 - lift * (1 + lx)); ctx.rotate(a + (arrive > 0 ? Math.sin(t * 10) * 0.3 : 0));
      ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.12, s * 0.06, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  } else if (world === 'fish') {
    // an anemone: soft pink tentacles that wave, and wave wider when the fish is home
    ctx.fillStyle = '#b84b7a';
    ctx.beginPath(); ctx.ellipse(0, s * 0.2, s * 0.28, s * 0.1, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#ff9cc4'; ctx.lineWidth = s * 0.07; ctx.lineCap = 'round';
    const wide = 1 + arrive * 1.5;
    for (let k = 0; k < 7; k++) {
      const bx = (k - 3) * s * 0.08;
      const sway = Math.sin(t * 2.2 + k) * s * 0.06 * wide;
      ctx.beginPath(); ctx.moveTo(bx, s * 0.18); ctx.quadraticCurveTo(bx + sway, -s * 0.05, bx + sway * 1.6, -s * 0.28 + Math.abs(k - 3) * s * 0.04); ctx.stroke();
    }
    ctx.fillStyle = '#ffd1e3';
    for (let k = 0; k < 7; k++) {
      const bx = (k - 3) * s * 0.08 + Math.sin(t * 2.2 + k) * s * 0.06 * wide * 1.6;
      ctx.beginPath(); ctx.arc(bx, -s * 0.28 + Math.abs(k - 3) * s * 0.04, s * 0.04, 0, TAU); ctx.fill();
    }
  } else if (world === 'mouse') {
    // a mouse hole: a dark arch with a warm light that comes on
    ctx.fillStyle = '#c98a1f';
    ctx.beginPath(); ctx.ellipse(0, s * 0.12, s * 0.34, s * 0.4, 0, Math.PI, 0); ctx.lineTo(s * 0.34, s * 0.22); ctx.lineTo(-s * 0.34, s * 0.22); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a2410';
    ctx.beginPath(); ctx.ellipse(0, s * 0.14, s * 0.24, s * 0.3, 0, Math.PI, 0); ctx.lineTo(s * 0.24, s * 0.22); ctx.lineTo(-s * 0.24, s * 0.22); ctx.closePath(); ctx.fill();
    const glow = arrive > 0 ? Math.min(1, arrive * 2) : 0.15;
    ctx.fillStyle = `rgba(255, 200, 90, ${glow * 0.8})`;
    ctx.beginPath(); ctx.ellipse(0, s * 0.14, s * 0.18, s * 0.22, 0, Math.PI, 0); ctx.lineTo(s * 0.18, s * 0.22); ctx.lineTo(-s * 0.18, s * 0.22); ctx.closePath(); ctx.fill();
    if (arrive > 0.3) {
      ctx.fillStyle = '#e8546e';
      heart(ctx, 0, -s * 0.3 - arrive * s * 0.2, s * 0.12 * Math.min(1, (arrive - 0.3) * 3));
    }
  } else {
    // a nest of pebbles with an egg; at the end the egg cracks and a chick looks out
    ctx.fillStyle = '#9fb3c6';
    for (let k = 0; k < 7; k++) { const a = Math.PI * (0.05 + k / 6 * 0.9); ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.3, s * 0.12 + Math.sin(a) * s * 0.08, s * 0.08, 0, TAU); ctx.fill(); }
    const hatch = arrive > 0.15 ? Math.min(1, (arrive - 0.15) * 2.5) : 0;
    ctx.fillStyle = '#fffdf4'; ctx.strokeStyle = '#c9c2a8'; ctx.lineWidth = s * 0.02;
    const wob = Math.sin(t * (arrive > 0 ? 18 : 2)) * (arrive > 0 ? 0.15 : 0.04);
    ctx.save(); ctx.translate(0, s * 0.06); ctx.rotate(wob);
    if (hatch > 0) {
      // the chick, grey and fluffy
      ctx.fillStyle = '#8f9aa8'; ctx.beginPath(); ctx.arc(0, -s * 0.12 - hatch * s * 0.08, s * 0.13, 0, TAU); ctx.fill();
      eye(ctx, -s * 0.04, -s * 0.15 - hatch * s * 0.08, s * 0.03); eye(ctx, s * 0.05, -s * 0.15 - hatch * s * 0.08, s * 0.03);
      ctx.fillStyle = '#ff9f2e'; ctx.beginPath(); ctx.moveTo(0, -s * 0.1 - hatch * s * 0.08); ctx.lineTo(s * 0.06, -s * 0.08 - hatch * s * 0.08); ctx.lineTo(0, -s * 0.06 - hatch * s * 0.08); ctx.fill();
      ctx.fillStyle = '#fffdf4';
      ctx.beginPath(); ctx.moveTo(-s * 0.16, -s * 0.02);
      for (let k = 0; k <= 6; k++) ctx.lineTo(-s * 0.16 + k * s * 0.053, -s * 0.02 - (k % 2 ? s * 0.05 : 0));
      ctx.lineTo(s * 0.16, s * 0.06); ctx.ellipse(0, s * 0.04, s * 0.16, s * 0.12, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(0, -s * 0.02, s * 0.15, s * 0.2, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#d6e9f7'; ctx.beginPath(); ctx.arc(-s * 0.05, -s * 0.08, s * 0.03, 0, TAU); ctx.arc(s * 0.06, s * 0.04, s * 0.025, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
  ctx.restore();
}

function sparkle(ctx: Ctx, x: number, y: number, r: number): void {
  if (r <= 0) return;
  ctx.fillStyle = '#fff6b8';
  ctx.beginPath();
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, rr = k % 2 ? r * 0.35 : r; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  ctx.closePath(); ctx.fill();
}

function heart(ctx: Ctx, x: number, y: number, r: number): void {
  if (r <= 0) return;
  ctx.beginPath();
  ctx.moveTo(x, y + r);
  ctx.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.4, x, y - r * 0.4);
  ctx.bezierCurveTo(x + r * 0.6, y - r * 1.4, x + r * 1.6, y - r * 0.2, x, y + r);
  ctx.fill();
}

/** The particle colours each end throws when the animal arrives. */
export const ARRIVE_BURST: Record<WorldId, { kind: 'spark' | 'leaf' | 'bubble' | 'heart'; colour: string }> = {
  ant: { kind: 'spark', colour: '#fff3a8' },
  hedgehog: { kind: 'leaf', colour: '#e8862f' },
  fish: { kind: 'bubble', colour: '#e8fbff' },
  mouse: { kind: 'heart', colour: '#ef6f8a' },
  penguin: { kind: 'spark', colour: '#ffffff' },
};
