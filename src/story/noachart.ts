/**
 * Noah, his family, the animals and the ark, drawn in code.
 *
 * Drawn in the manner tried first on Suri en het donker: faces you can read (a gaze, lids, brows),
 * light from one side, things in front of and behind each other. People here are drawn as people from
 * the Middle East, where the story is set, and no figure or colour is taken from anyone else's Noah.
 *
 * People and animals are in their own units with the feet at (0, 0) and up is negative; `s` is pixels
 * per unit. A person is about 104 units tall, a giraffe 118. The ark is drawn from its width.
 */

import { hexA, mix, shade } from '../render/look';
import type { Kind } from './noachscript';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, turn: number, fill: string | CanvasGradient): void => {
  ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, turn, 0, TAU); ctx.fill();
};
/** Lit from the upper left, like everything in the app. */
const lit = (ctx: Ctx, x: number, y: number, r: number, c: string, k = 0.16): CanvasGradient => {
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.5, r * 0.1, x, y, r * 1.15);
  g.addColorStop(0, shade(c, k)); g.addColorStop(0.55, c); g.addColorStop(1, shade(c, -k));
  return g;
};
export function shadowOn(ctx: Ctx, x: number, y: number, rx: number, a = 0.28): void {
  ctx.save(); ctx.translate(x, y); ctx.scale(1, 0.2);
  const g = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
  g.addColorStop(0, `rgba(30, 20, 30, ${a})`); g.addColorStop(1, 'rgba(30, 20, 30, 0)');
  ctx.fillStyle = g; ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

// ---------------------------------------------------------------- faces

export interface Gaze {
  /** where the eyes point, -1..1 */
  gx?: number; gy?: number;
  /** 0 wide open, 1 nearly shut; `shut` is asleep or praying */
  lids?: number; shut?: boolean;
  worry?: number; smile?: number; talk?: number;
  t?: number;
  /** keeps two animals from blinking together */
  seed?: number;
}

function eye(ctx: Ctx, x: number, y: number, R: number, side: number, o: Gaze, lid: string, iris: string): void {
  const blink = Math.sin((o.t ?? 0) * 0.9 + (o.seed ?? 0) * 2.1) > 0.985;
  if (o.shut || blink) {
    ctx.strokeStyle = '#2b2026'; ctx.lineWidth = R * 0.36; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(x, y - R * 0.3, R * 0.85, 0.3, Math.PI - 0.3); ctx.stroke();
    return;
  }
  const w = o.worry ?? 0, q = o.lids ?? 0;
  ctx.save();
  ctx.beginPath(); ctx.ellipse(x, y, R * 0.94, R, 0, 0, TAU); ctx.clip();
  ctx.fillStyle = '#fffdf8'; ctx.fillRect(x - R * 2, y - R * 2, R * 4, R * 4);
  const px = x + (o.gx ?? 0) * R * 0.34, py = y + R * 0.06 + (o.gy ?? 0) * R * 0.32;
  oval(ctx, px, py, R * 0.7, R * 0.7, 0, iris);
  oval(ctx, px, py, R * 0.44, R * 0.44, 0, '#1d1519');
  oval(ctx, px - R * 0.24, py - R * 0.28, R * 0.24, R * 0.24, 0, '#ffffff');
  oval(ctx, px + R * 0.24, py + R * 0.26, R * 0.1, R * 0.1, 0, 'rgba(255, 255, 255, 0.7)');
  // the lid: rounded when sleepy, low at the outside when worried
  const top = y - R + 2 * R * (0.06 + 0.55 * q);
  ctx.fillStyle = lid;
  ctx.beginPath(); ctx.moveTo(x - R * 2, y - R * 2); ctx.lineTo(x + R * 2, y - R * 2);
  ctx.lineTo(x + R * 2, top + (side > 0 ? 0.5 : -0.35) * w * R + q * R * 0.8);
  ctx.quadraticCurveTo(x, top - q * R * 0.8, x - R * 2, top + (side > 0 ? -0.35 : 0.5) * w * R + q * R * 0.8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** A mouth: open while talking, a smile, or a small unsure line. */
function mouth(ctx: Ctx, x: number, y: number, r: number, o: Gaze, ink: string): void {
  if ((o.talk ?? 0) > 0.05) { oval(ctx, x, y, r * 0.8, r * (0.2 + 0.6 * o.talk!), 0, '#7a3430'); return; }
  const sm = o.smile ?? 0;
  ctx.strokeStyle = ink; ctx.lineWidth = r * 0.34; ctx.lineCap = 'round';
  ctx.beginPath();
  if (sm > 0.08) { const a = 0.5 + 0.65 * Math.min(1, sm); ctx.arc(x, y - r * 0.8, r * 1.15, Math.PI / 2 - a, Math.PI / 2 + a); }
  else { ctx.moveTo(x - r * 0.7, y + r * 0.15); ctx.quadraticCurveTo(x, y - r * 0.35 * (0.4 + (o.worry ?? 0)), x + r * 0.7, y + r * 0.15); }
  ctx.stroke();
}

// ---------------------------------------------------------------- people

export interface Folk {
  robe: string; mantle: string; sash: string; skin: string; hair: string;
  /** 0 none, 1 a short beard, 2 Noah's */
  beard: 0 | 1 | 2;
  /** a scarf over the hair, or none */
  scarf?: string;
  tall: number;
}

const F = (robe: string, mantle: string, sash: string, skin: string, hair: string, beard: 0 | 1 | 2, tall: number, scarf?: string): Folk => ({ robe, mantle, sash, skin, hair, beard, tall, scarf });
export const NOAH = F('#efe2c4', '#2f7f86', '#c96a3b', '#b97f55', '#e9e4da', 2, 1);
/** His wife first, then three sons with their wives. */
export const FAMILY: Folk[] = [
  F('#d98c5f', '#f0d9b0', '#7a4a7f', '#b97f55', '#8d8580', 0, 0.92, '#8a5a8f'),
  F('#c9b04f', '#7a5a3a', '#5a3a2a', '#a56d45', '#33241f', 1, 0.98),
  F('#7fa86a', '#e8d9b8', '#c96a3b', '#c08a60', '#3a2620', 0, 0.9, '#d9a441'),
  F('#6f8fc0', '#3f4f7f', '#e0b04a', '#b27a50', '#2b1d1a', 1, 0.95),
  F('#c9657a', '#f0d9b0', '#5a7f6a', '#a56d45', '#33241f', 0, 0.88, '#4f8f8a'),
  F('#a3604a', '#d9c090', '#3f5f5a', '#c08a60', '#4a2f24', 1, 0.93),
  F('#8f79b8', '#efe2c4', '#c96a3b', '#b27a50', '#2b1d1a', 0, 0.87, '#c9657a'),
];

export type Pose = 'rest' | 'wave' | 'listen' | 'work' | 'thank' | 'hold';
export interface Standing extends Gaze { pose?: Pose; /** steps walked, for the feet and the sway */ walk?: number }

/** Where a person's head is, for the camera and for taps. */
export const headOf = (x: number, feetY: number, s: number): { x: number; y: number } => ({ x, y: feetY - 82 * s });

export function drawFolk(ctx: Ctx, x: number, feetY: number, size: number, who: Folk, o: Standing = {}): void {
  const s = size * who.tall, t = o.t ?? 0, pose = o.pose ?? 'rest', walk = o.walk ?? 0;
  const step = Math.sin(walk * TAU), air = Math.sin(t * 1.6 + (o.seed ?? 0)) * 0.6;
  shadowOn(ctx, x, feetY, 30 * s);
  ctx.save();
  ctx.translate(x, feetY); ctx.scale(s, s); ctx.rotate(step * 0.025);
  // sandals
  for (const d of [-1, 1]) {
    oval(ctx, d * 8 + step * d * 3, -2.4, 6.6, 3.2, 0, who.skin);
    ctx.strokeStyle = '#6b4226'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(d * 8 + step * d * 3 - 4, -3.4); ctx.lineTo(d * 8 + step * d * 3 + 4, -3.4); ctx.stroke();
  }
  // the arm behind
  const arm = (d: number, ex: number, ey: number, hx: number, hy: number, sleeve: string): void => {
    ctx.strokeStyle = sleeve; ctx.lineWidth = 9.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(d * 13, -60); ctx.quadraticCurveTo(ex, ey, hx, hy); ctx.stroke();
    oval(ctx, hx + (hx - ex) * 0.16, hy + (hy - ey) * 0.16, 4.5, 4.5, 0, who.skin);
  };
  // the robe
  const g = ctx.createLinearGradient(-20, 0, 21, 0);
  g.addColorStop(0, shade(who.robe, 0.12)); g.addColorStop(0.5, who.robe); g.addColorStop(1, shade(who.robe, -0.2));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(-11, -67); ctx.quadraticCurveTo(-19, -36, -20, -5); ctx.quadraticCurveTo(-10, -1.5, 0, -4 + step);
  ctx.quadraticCurveTo(10, -1.5, 20, -5); ctx.quadraticCurveTo(19, -36, 11, -67); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70, 40, 30, 0.16)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
  for (const fx of [-9, -2, 6]) { ctx.beginPath(); ctx.moveTo(fx * 0.7, -38); ctx.quadraticCurveTo(fx, -22, fx * 1.3 + step, -6); ctx.stroke(); }
  // the mantle: open at the front, striped
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.beginPath(); ctx.moveTo(d * 5, -69); ctx.quadraticCurveTo(d * 17, -70, d * 17.5, -58); ctx.quadraticCurveTo(d * 23, -30, d * 23, -9);
    ctx.quadraticCurveTo(d * 17, -6, d * 12, -8); ctx.quadraticCurveTo(d * 11, -40, d * 5, -69); ctx.closePath();
    ctx.fillStyle = d < 0 ? shade(who.mantle, 0.08) : shade(who.mantle, -0.12); ctx.fill(); ctx.clip();
    ctx.strokeStyle = hexA(shade(who.mantle, 0.5), 0.55); ctx.lineWidth = 1.4;
    for (const k of [15, 18.6]) { ctx.beginPath(); ctx.moveTo(d * (k - 6), -69); ctx.quadraticCurveTo(d * k, -36, d * k, -6); ctx.stroke(); }
    ctx.fillStyle = hexA(shade(who.mantle, 0.5), 0.5); ctx.fillRect(-26, -15, 52, 2);
    ctx.restore();
  }
  ctx.fillStyle = who.sash; ctx.beginPath(); ctx.roundRect(-13.4, -43, 26.8, 6, 2.4); ctx.fill();
  ctx.fillStyle = shade(who.sash, -0.18); ctx.beginPath(); ctx.roundRect(3, -40, 4.4, 16, 2); ctx.fill();

  const sleeve = shade(who.robe, -0.06), sleeve2 = shade(who.robe, -0.14);
  const sway = Math.sin(t * 7);
  if (pose === 'wave') { arm(-1, -20, -48, -17, -34, sleeve); arm(1, 27, -58, 28 + sway * 3, -82, sleeve2); }
  else if (pose === 'thank') { arm(-1, -30, -62, -29 - air, -88, sleeve); arm(1, 30, -62, 29 + air, -88, sleeve2); }
  else if (pose === 'work') { arm(-1, -20, -48, -14, -36, sleeve); arm(1, 27, -56, 27 + sway * 2, -66 + sway * 9, sleeve2); }
  else if (pose === 'hold') { arm(-1, -20, -46, -13, -35, sleeve); arm(1, 24, -44, 33, -52, sleeve2); }
  else if (pose === 'rest') { arm(-1, -21, -46, -18 - step * 3, -32, sleeve); arm(1, 21, -46, 18 - step * 3, -32, sleeve2); }
  if (pose === 'work') {
    const hx = 29 + sway * 2, hy = -69 + sway * 9;
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(0.5 + sway * 0.35);
    ctx.fillStyle = '#8a5a34'; ctx.fillRect(-1.4, -17, 2.8, 22);
    ctx.fillStyle = '#6a6f7a'; ctx.beginPath(); ctx.roundRect(-7, -22, 14, 7, 2); ctx.fill();
    ctx.restore();
  }

  // the head
  ctx.save();
  ctx.translate(0, -82 + air * 0.4); ctx.rotate((o.gx ?? 0) * 0.05);
  const skin = who.skin, hair = who.hair, ink = '#3a2620';
  if (who.scarf) {
    oval(ctx, 0, -1, 18.6, 20, 0, lit(ctx, 0, -2, 20, who.scarf));
    ctx.fillStyle = who.scarf; ctx.beginPath(); ctx.moveTo(-17, 2); ctx.quadraticCurveTo(-20, 18, -12, 23); ctx.lineTo(12, 23); ctx.quadraticCurveTo(20, 18, 17, 2); ctx.fill();
  } else {
    // hair in loose curls round the back of the head
    for (let i = 0; i < 11; i++) { const a = Math.PI * (0.96 + i * 0.108); oval(ctx, Math.cos(a) * 15.6, -2 + Math.sin(a) * 15.4, 5.4, 5.4, 0, shade(hair, i < 5 ? 0.06 : -0.08)); }
    for (const d of [-1, 1]) oval(ctx, d * 15.4, 5, 4.4, 5.6, 0, shade(hair, -0.1));
  }
  for (const d of [-1, 1]) if (!who.scarf) { oval(ctx, d * 15.8, 0.6, 3.2, 4.4, 0, shade(skin, -0.1)); }
  oval(ctx, 0, 0, who.scarf ? 14.4 : 15.4, 16, 0, lit(ctx, 0, 0, 16, skin, 0.14));
  if (!who.scarf) {
    ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(-14.6, -5.4); ctx.quadraticCurveTo(-13, -17.4, 0, -17.4); ctx.quadraticCurveTo(13, -17.4, 14.6, -5.4);
    ctx.quadraticCurveTo(9, -12.6, 0, -12.2); ctx.quadraticCurveTo(-9, -12.6, -14.6, -5.4); ctx.fill();
  }
  const blush = 0.2 + 0.2 * (o.smile ?? 0);
  for (const d of [-1, 1]) oval(ctx, d * 9.6, 4.4, 3.4, 2.3, 0, `rgba(214, 96, 70, ${blush})`);
  if (who.beard === 2) {
    // a long beard in locks, over his chest
    const bg = ctx.createLinearGradient(-14, 0, 14, 0);
    bg.addColorStop(0, shade(hair, 0.3)); bg.addColorStop(0.6, hair); bg.addColorStop(1, shade(hair, -0.14));
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(-15.2, 0); ctx.quadraticCurveTo(-17.6, 14, -11.6, 21); ctx.quadraticCurveTo(-10.4, 27, -6, 26.6);
    ctx.quadraticCurveTo(-3, 32, 0, 30.4); ctx.quadraticCurveTo(3, 32, 6, 26.6); ctx.quadraticCurveTo(10.4, 27, 11.6, 21); ctx.quadraticCurveTo(17.6, 14, 15.2, 0);
    ctx.quadraticCurveTo(11.4, 8.4, 6, 7.4); ctx.quadraticCurveTo(0, 5.4, -6, 7.4); ctx.quadraticCurveTo(-11.4, 8.4, -15.2, 0); ctx.fill();
    ctx.strokeStyle = hexA(shade(hair, -0.35), 0.4); ctx.lineWidth = 0.9; ctx.lineCap = 'round';
    for (const [a, b, c, e] of [[-10, 11, -8, 21], [-5, 15, -4.4, 25], [0, 16, 0, 28], [5, 15, 4.4, 25], [10, 11, 8, 21]]) { ctx.beginPath(); ctx.moveTo(a, b); ctx.quadraticCurveTo(a - 1.6, (b + e) / 2, c, e); ctx.stroke(); }
    mouth(ctx, 0, 11.4, 3, o, ink);
    // the moustache, in two sweeps
    ctx.fillStyle = shade(hair, 0.16);
    for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(0, 6.4); ctx.quadraticCurveTo(d * 6, 4.2, d * 11, 10.4); ctx.quadraticCurveTo(d * 5, 11.4, 0, 8.8); ctx.fill(); }
  } else {
    if (who.beard === 1) {
      ctx.fillStyle = hair; ctx.beginPath(); ctx.moveTo(-14.6, 1); ctx.quadraticCurveTo(-14, 17, 0, 18.4); ctx.quadraticCurveTo(14, 17, 14.6, 1);
      ctx.quadraticCurveTo(10, 8, 5, 6.8); ctx.quadraticCurveTo(0, 5.6, -5, 6.8); ctx.quadraticCurveTo(-10, 8, -14.6, 1); ctx.fill();
    }
    mouth(ctx, 0, 9.6, 2.7, o, who.beard ? shade(skin, 0.3) : ink);
  }
  for (const d of [-1, 1]) eye(ctx, d * 5.7, -1.6, 3.7 + 0.4 * (o.worry ?? 0), d, o, shade(skin, -0.07), '#6b4324');
  // laughter lines, and brows that carry the feeling
  if (who.beard === 2) {
    ctx.strokeStyle = hexA(shade(skin, -0.4), 0.45); ctx.lineWidth = 0.8;
    for (const d of [-1, 1]) for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 10.6, -1.4 + k); ctx.lineTo(d * 12.8, -1.8 + k * 2.2); ctx.stroke(); }
  }
  const w = o.worry ?? 0, up = 0.9 * (o.smile ?? 0) + 1.6 * Math.max(0, -(o.gy ?? 0));
  ctx.strokeStyle = who.beard === 2 ? shade(hair, -0.04) : shade(hair, -0.1); ctx.lineWidth = who.beard === 2 ? 2.9 : 2; ctx.lineCap = 'round';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 10, -6.6 + 0.8 * w - up * 0.5); ctx.quadraticCurveTo(d * 6.6, -9.2 - up, d * 2.9, -7.4 - 2.2 * w - up * 0.6); ctx.stroke(); }
  // the nose last, over the moustache
  ctx.fillStyle = shade(skin, -0.05); ctx.beginPath(); ctx.moveTo(-1.4, -2); ctx.quadraticCurveTo(-4.4, 5.4, 0, 6); ctx.quadraticCurveTo(4.4, 5.4, 1.4, -2); ctx.fill();
  oval(ctx, -0.9, 2.6, 1, 1.5, 0.2, 'rgba(255, 235, 210, 0.45)');
  ctx.restore();

  if (pose === 'listen') { arm(-1, -21, -44, -5, -49, sleeve); arm(1, 21, -44, 5, -47, sleeve2); }
  ctx.restore();
}

// ---------------------------------------------------------------- animals

export interface Beastly extends Gaze { dir?: 1 | -1; walk?: number }
/** How wide and tall an animal is in units, for laying out rows and for taps. */
export const SIZE: Record<Kind | 'tortoise', { w: number; h: number }> = {
  elephant: { w: 80, h: 68 }, giraffe: { w: 54, h: 118 }, lion: { w: 68, h: 64 }, sheep: { w: 56, h: 52 }, tortoise: { w: 48, h: 26 },
};

function legs(ctx: Ctx, xs: number[], h: number, w: number, c: string, walk: number, hoof?: string): void {
  xs.forEach((lx, i) => {
    const q = Math.sin(walk * TAU + (i % 2 ? Math.PI : 0) + (i > 1 ? 0.6 : 0));
    ctx.save(); ctx.translate(lx, -h); ctx.rotate(q * 0.2);
    // the two far legs are darker, which is what puts them behind
    ctx.fillStyle = i % 2 ? shade(c, -0.2) : c;
    ctx.beginPath(); ctx.roundRect(-w / 2, -4, w, h + 4 - Math.max(0, q) * 1.5, w * 0.4); ctx.fill();
    if (hoof) { ctx.fillStyle = hoof; ctx.beginPath(); ctx.roundRect(-w / 2, h - 4 - Math.max(0, q) * 1.5, w, 4, w * 0.25); ctx.fill(); }
    ctx.restore();
  });
}

export function drawAnimal(ctx: Ctx, kind: Kind | 'tortoise', x: number, feetY: number, s: number, o: Beastly = {}): void {
  const t = o.t ?? 0, walk = o.walk ?? 0, w = o.worry ?? 0, sd = o.seed ?? 0;
  const bob = Math.abs(Math.sin(walk * TAU)) * 1.6 + Math.sin(t * 1.7 + sd) * 0.5;
  shadowOn(ctx, x, feetY, SIZE[kind].w * 0.56 * s);
  ctx.save();
  ctx.translate(x, feetY); ctx.scale(s * (o.dir ?? 1), s);
  const look: Gaze = { ...o, gx: (o.gx ?? 0) * (o.dir ?? 1) };
  const swing = Math.sin(t * 2.2 + sd);
  if (kind === 'elephant') {
    const c = '#8f9bb0', d = shade(c, -0.2);
    legs(ctx, [-27, -17, 4, 14], 22, 12, c, walk, '#c9cfda');
    ctx.translate(0, -bob);
    ctx.strokeStyle = d; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-37, -40); ctx.quadraticCurveTo(-43, -30, -40 + swing * 2, -22); ctx.stroke();
    oval(ctx, -8, -36, 31, 22, 0, lit(ctx, -8, -36, 31, c));
    const flap = 1 + 0.06 * swing - 0.16 * w;
    oval(ctx, 34, -47, 12 * flap, 17, 0.12, d);
    oval(ctx, 33, -46, 8 * flap, 12.5, 0.12, '#c99aa6');
    oval(ctx, 21, -47, 17, 17, 0, lit(ctx, 21, -47, 17, c));
    oval(ctx, 5, -46, 13 * flap, 18, -0.14, lit(ctx, 5, -46, 18, shade(c, -0.05)));
    oval(ctx, 6, -45, 8.6 * flap, 13, -0.14, '#dba9b4');
    // the trunk, thick to thin, with its rings
    ctx.lineCap = 'round'; ctx.strokeStyle = shade(c, 0.05);
    const tip = { x: 38 + swing * 1.5, y: -15 - 4 * (o.smile ?? 0) };
    for (const [k, lw] of [[0, 11], [1, 8.4]] as const) { ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(24, -41 + k * 8); ctx.quadraticCurveTo(24, -14, tip.x, tip.y); ctx.stroke(); }
    ctx.strokeStyle = hexA(d, 0.7); ctx.lineWidth = 1;
    for (const k of [0, 1, 2]) { ctx.beginPath(); ctx.arc(24.6 + k * 0.6, -37 + k * 5, 4.4, 0.4, Math.PI - 0.4); ctx.stroke(); }
    for (const e of [-1, 1]) { oval(ctx, 23.5 + e * 9, -34, 1.7, 4.4, -e * 0.4, '#fff8e6'); eye(ctx, 23 + e * 7, -49, 3.4, e, look, shade(c, -0.08), '#5a4030'); }
    brows(ctx, 23, -55, 7, d, w);
    if ((o.smile ?? 0) > 0.2) for (const e of [-1, 1]) oval(ctx, 23 + e * 11, -43, 2.4, 1.6, 0, 'rgba(235, 120, 130, 0.4)');
  } else if (kind === 'giraffe') {
    const c = '#f0bd5c', p = '#b9722f';
    legs(ctx, [-17, -11, 7, 13], 42, 5.4, c, walk, '#6b4226');
    ctx.translate(0, -bob);
    ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-22, -52); ctx.quadraticCurveTo(-28, -44, -26 + swing, -34); ctx.stroke();
    oval(ctx, -26 + swing, -32, 2, 3.4, 0, p);
    ctx.save();
    ctx.beginPath(); ctx.ellipse(-3, -51, 21, 13, -0.08, 0, TAU);
    ctx.moveTo(4, -52); ctx.quadraticCurveTo(13, -70, 15, -98); ctx.lineTo(25, -98); ctx.quadraticCurveTo(24, -66, 18, -46); ctx.closePath();
    ctx.fillStyle = lit(ctx, 0, -58, 34, c); ctx.fill(); ctx.clip();
    ctx.fillStyle = p;
    for (const [bx, by, r] of [[-17, -54, 4.6], [-9, -47, 4.4], [-7, -58, 4.4], [1, -51, 4.6], [9, -57, 3.8], [10, -46, 3.6], [14, -67, 3.6], [20, -74, 3], [15, -80, 3], [21, -86, 2.8], [17, -92, 2.6], [-18, -44, 3]]) {
      ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + bx, rr = r * (1 + 0.16 * Math.sin(i * 5 + by)); ctx.lineTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr); } ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = c; ctx.lineWidth = 2.4;
    for (const e of [-1, 1]) { ctx.beginPath(); ctx.moveTo(21 + e * 3.4, -110); ctx.lineTo(21 + e * 4.4, -117); ctx.stroke(); oval(ctx, 21 + e * 4.6, -118, 2.2, 2.2, 0, p); }
    for (const e of [-1, 1]) oval(ctx, 21 + e * 12.4, -107 + 2 * w, 5, 2.6, e * (0.3 + 0.4 * w), shade(c, -0.06));
    oval(ctx, 21, -103, 10, 10.4, 0, lit(ctx, 21, -103, 10, c));
    oval(ctx, 22, -95.6, 8.4, 6.4, 0, '#f9e3b4');
    for (const e of [-1, 1]) { oval(ctx, 22 + e * 3, -97.4, 0.9, 1.2, 0, '#7a4a2a'); eye(ctx, 21 + e * 5, -105, 3.1, e, look, shade(c, -0.1), '#5a3a20'); }
    brows(ctx, 21, -110, 5.2, p, w);
    mouth(ctx, 22, -92.6, 2.4, look, '#7a4a2a');
  } else if (kind === 'lion') {
    const c = '#e8a94f', m = '#a8582a';
    legs(ctx, [-24, -15, 4, 13], 18, 8.4, c, walk);
    ctx.translate(0, -bob);
    ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-28, -30); ctx.quadraticCurveTo(-42, -30, -38 + swing * 2, -46); ctx.stroke();
    oval(ctx, -38 + swing * 2, -48, 4, 5, 0.2, m);
    oval(ctx, -6, -29, 25, 14.4, 0, lit(ctx, -6, -29, 25, c));
    // the mane in two rounds of tufts
    for (const [r, n, q] of [[19, 13, -0.12], [15.4, 11, 0.08]] as const) for (let i = 0; i < n; i++) { const a = i / n * TAU + r; oval(ctx, 17 + Math.cos(a) * r, -40 + Math.sin(a) * r * (0.98 + 0.03 * swing), 6.6, 5.2, a, shade(m, q)); }
    for (const e of [-1, 1]) { oval(ctx, 17 + e * 11.6, -53 + 3 * w, 4.8, 4.8, 0, c); oval(ctx, 17 + e * 11.6, -52.6 + 3 * w, 2.7, 2.7, 0, '#c97f63'); }
    oval(ctx, 17, -40, 13.6, 13, 0, lit(ctx, 17, -40, 13, c));
    for (const e of [-1, 1]) oval(ctx, 17 + e * 3.6, -33.6, 4.8, 4, 0, '#fbe3b8');
    ctx.fillStyle = '#6b3426'; ctx.beginPath(); ctx.moveTo(13.6, -38.4); ctx.quadraticCurveTo(17, -39.8, 20.4, -38.4); ctx.quadraticCurveTo(19, -34.8, 17, -34.6); ctx.quadraticCurveTo(15, -34.8, 13.6, -38.4); ctx.fill();
    for (const e of [-1, 1]) eye(ctx, 17 + e * 6, -43, 3.3, e, look, shade(c, -0.08), '#8a5a1c');
    brows(ctx, 17, -48.6, 6, m, w);
    mouth(ctx, 17, -30.4, 2.6, look, '#6b3426');
  } else if (kind === 'sheep') {
    const c = '#fbf4e6', f = '#5b4a4a';
    legs(ctx, [-18, -11, 5, 12], 14, 5, f, walk);
    ctx.translate(0, -bob);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; oval(ctx, -4 + Math.cos(a) * 18, -27 + Math.sin(a) * 11.4, 7.4, 7, 0, shade(c, Math.sin(a) > 0.2 ? -0.12 : -0.02)); }
    oval(ctx, -4, -28, 20, 13, 0, c);
    ctx.strokeStyle = 'rgba(150, 130, 120, 0.35)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    for (const [bx, by] of [[-15, -30], [-6, -34], [-9, -23], [3, -28], [-18, -22]]) { ctx.beginPath(); ctx.arc(bx, by, 3, 0.2, 2.6); ctx.stroke(); }
    for (const e of [-1, 1]) oval(ctx, 18 + e * 11, -37 + 2.6 * w, 5.4, 2.9, e * (0.35 + 0.5 * w), shade(f, 0.08));
    oval(ctx, 18, -34, 9.4, 11.4, 0, lit(ctx, 18, -34, 11, f));
    for (const [bx, by, r] of [[11, -44, 4.6], [16, -47, 5.4], [22, -46.6, 5], [26, -43, 4]]) oval(ctx, bx, by, r, r, 0, c);
    for (const e of [-1, 1]) eye(ctx, 18 + e * 4.6, -36.6, 3.1, e, look, shade(f, -0.12), '#3a2a24');
    ctx.fillStyle = '#e59aa2'; ctx.beginPath(); ctx.ellipse(18, -29.4, 2.2, 1.5, 0, 0, TAU); ctx.fill();
    mouth(ctx, 18, -26, 2, look, '#e8cfc8');
  } else {
    const c = '#9db56a', sh = '#8a6a3f';
    legs(ctx, [-13, -8, 8, 12], 6, 6.4, c, walk);
    ctx.translate(0, -bob * 0.4);
    ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(12, -10); ctx.quadraticCurveTo(20, -9, 21, -17); ctx.lineTo(27, -13); ctx.quadraticCurveTo(24, -4, 12, -4); ctx.fill();
    ctx.fillStyle = lit(ctx, -1, -12, 19, sh); ctx.beginPath(); ctx.moveTo(-20, -6); ctx.quadraticCurveTo(-18, -25, 0, -25); ctx.quadraticCurveTo(18, -25, 18, -6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(sh, 0.24);
    for (const [bx, by, r] of [[-10, -13, 4], [-1, -17, 4.8], [9, -13, 4]]) { ctx.beginPath(); for (let i = 0; i < 6; i++) ctx.lineTo(bx + Math.cos(i / 6 * TAU) * r, by + Math.sin(i / 6 * TAU) * r * 0.86); ctx.fill(); }
    ctx.fillStyle = shade(sh, -0.24); ctx.beginPath(); ctx.roundRect(-21, -8, 40, 3.6, 1.8); ctx.fill();
    oval(ctx, 25, -18, 7, 6.4, 0, lit(ctx, 25, -18, 7, c));
    for (const e of [-1, 1]) eye(ctx, 25 + e * 3, -20, 2.2, e, look, shade(c, -0.1), '#3a2a24');
    mouth(ctx, 25.4, -14.8, 1.8, { ...look, smile: Math.max(0.6, o.smile ?? 0) }, '#4a5a2a');
  }
  ctx.restore();
}

function brows(ctx: Ctx, x: number, y: number, d: number, c: string, w: number): void {
  ctx.strokeStyle = c; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
  for (const e of [-1, 1]) { ctx.beginPath(); ctx.moveTo(x + e * (d + 2.6), y + 0.6 + 1.2 * w); ctx.quadraticCurveTo(x + e * d, y - 1.6, x + e * (d - 3), y - 0.6 - 2.2 * w); ctx.stroke(); }
}

/** The dove, sitting or flying (`wing` runs on while she flies), with or without her leaf. */
export function drawDove(ctx: Ctx, x: number, y: number, s: number, o: { dir: 1 | -1; fly: number; wing: number; leaf: boolean; t: number }): void {
  ctx.save();
  ctx.translate(x, y); ctx.scale(s * o.dir, s);
  const c = '#ffffff', sh = '#d5deec', beat = Math.sin(o.wing);
  const wing = (d: number, col: string): void => {
    ctx.save(); ctx.translate(-1, -11);
    const up = o.fly > 0.05 ? beat * 1.05 * d - 0.35 : 0.95;
    ctx.rotate(o.fly > 0.05 ? -0.2 : 0.16);
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(5, 0);
    if (o.fly > 0.05) { ctx.quadraticCurveTo(0, -20 * -up - 8, -14, -24 * -up - 2); ctx.quadraticCurveTo(-12, -8 * -up, -8, 3); }
    else { ctx.quadraticCurveTo(-4, -7, -16, 3); ctx.quadraticCurveTo(-7, 8, 5, 5); }
    ctx.closePath(); ctx.fill(); ctx.restore();
  };
  if (o.fly > 0.05) wing(-1, sh);
  ctx.fillStyle = sh; ctx.beginPath(); ctx.moveTo(-10, -8); ctx.lineTo(-25, -7); ctx.lineTo(-23, -2); ctx.lineTo(-9, -3); ctx.fill();
  if (o.fly <= 0.05) { ctx.strokeStyle = '#d98a6a'; ctx.lineWidth = 1.4; for (const q of [-1, 3]) { ctx.beginPath(); ctx.moveTo(q, -3); ctx.lineTo(q + 0.6, 1); ctx.stroke(); } }
  const g = ctx.createLinearGradient(0, -18, 0, 0); g.addColorStop(0, c); g.addColorStop(1, sh);
  oval(ctx, 0, -9, 13, 8.4, -0.24, g);
  oval(ctx, 11, -18, 6.8, 6.8, 0, g);
  ctx.fillStyle = '#e8a05f'; ctx.beginPath(); ctx.moveTo(17, -19.4); ctx.lineTo(22.4, -17.4); ctx.lineTo(17, -15.8); ctx.fill();
  eye(ctx, 13, -19, 2.3, 1, { t: o.t, gx: 0.4 }, c, '#5a4030');
  wing(1, shade('#eef2fa', -0.03));
  if (o.leaf) {
    ctx.strokeStyle = '#5f8a3f'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(20, -17); ctx.quadraticCurveTo(26, -13, 30, -15); ctx.stroke();
    for (const [lx, ly, a] of [[24, -18, -0.9], [27, -11, 0.7], [31, -17, -0.4]]) oval(ctx, lx, ly, 4.4, 2, a, lx === 27 ? '#6fa64a' : '#83bb58');
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the ark

export interface ArkLook {
  /** rows of planks so far, 0..6; the sixth is the roof. The fraction is the row now going on. */
  planks: number;
  /** 0 shut, 1 open with the ramp down */
  door: number;
  /** light in the window, 0..1 */
  lamp?: number;
  /** 0..1: the next row is being pointed at */
  hint?: number;
  /** false while it floats: no trestles and no shadow */
  ground?: boolean;
}
/** Units: the ark is 208 wide and 122 tall, keel at (0, 0). */
export const ARK = { w: 208, h: 122, door: { x: -6, y: -9 }, rampX: -30, rampY: 21 };

const hull = (ctx: Ctx): void => {
  ctx.beginPath(); ctx.moveTo(-104, -74); ctx.quadraticCurveTo(-96, -8, -58, 0); ctx.lineTo(58, 0); ctx.quadraticCurveTo(96, -8, 104, -74);
  ctx.quadraticCurveTo(64, -56, 0, -56); ctx.quadraticCurveTo(-64, -56, -104, -74); ctx.closePath();
};

export function drawArk(ctx: Ctx, x: number, keelY: number, k: number, o: ArkLook): void {
  const wood = '#b57a45', dark = '#7a4c2b', n = Math.floor(o.planks), part = o.planks - n;
  ctx.save(); ctx.translate(x, keelY); ctx.scale(k, k);
  if (o.ground !== false) {
    shadowOn(ctx, 0, 1, 104, 0.4);
    ctx.fillStyle = shade(dark, -0.1);
    for (const d of [-1, 1]) for (const q of [28, 62]) { ctx.beginPath(); ctx.moveTo(d * q - 3, -6); ctx.lineTo(d * q + 3, -6); ctx.lineTo(d * (q + 8) + 3, 7); ctx.lineTo(d * (q + 8) - 3, 7); ctx.fill(); }
  }
  // the frame: what a child fills in
  if (o.planks < 6) {
    ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.fillStyle = 'rgba(90, 55, 30, 0.22)'; hull(ctx); ctx.fill(); ctx.stroke();
    for (const q of [-78, -52, -26, 0, 26, 52, 78]) { ctx.beginPath(); ctx.moveTo(q, -57 - Math.abs(q) * 0.09); ctx.quadraticCurveTo(q * 0.94, -20, q * 0.7, -1); ctx.stroke(); }
    for (const q of [-50, 0, 50]) { ctx.beginPath(); ctx.moveTo(q, -58); ctx.lineTo(q, -92); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-58, -92); ctx.lineTo(58, -92); ctx.stroke();
  }
  // the planks, from the keel up
  ctx.save(); hull(ctx); ctx.clip();
  for (let i = 0; i < 5; i++) {
    const show = i < n ? 1 : i === n ? part : 0, y = -15 * (i + 1);
    if (show > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(1, show * 1.6);
      ctx.translate(0, -(1 - show) * 16);
      const g = ctx.createLinearGradient(-104, 0, 104, 0), c = shade(wood, (i % 2 ? 0.06 : -0.03));
      g.addColorStop(0, shade(c, 0.14)); g.addColorStop(0.5, c); g.addColorStop(1, shade(c, -0.26));
      ctx.fillStyle = g;
      // a row of planks bends with the hull: higher at both ends
      ctx.beginPath(); ctx.moveTo(-110, y - 13); ctx.quadraticCurveTo(0, y + 9, 110, y - 13); ctx.lineTo(110, y + 4); ctx.quadraticCurveTo(0, y + 26, -110, y + 4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(70, 38, 18, 0.55)'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(-110, y - 13); ctx.quadraticCurveTo(0, y + 9, 110, y - 13); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 226, 176, 0.3)'; ctx.beginPath(); ctx.moveTo(-110, y - 11.6); ctx.quadraticCurveTo(0, y + 10.4, 110, y - 11.6); ctx.stroke();
      ctx.fillStyle = 'rgba(60, 32, 16, 0.6)';
      for (let q = -84 + (i % 2) * 20; q < 100; q += 40) { const yy = y + 4 - (q / 110) ** 2 * 11 + 1; ctx.fillRect(q, yy - 6, 0.9, 13); ctx.beginPath(); ctx.arc(q - 4, yy, 1.1, 0, TAU); ctx.arc(q + 5, yy, 1.1, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  }
  if (n >= 5) { const g = ctx.createLinearGradient(0, -20, 0, 2); g.addColorStop(0, 'rgba(50, 24, 20, 0)'); g.addColorStop(1, 'rgba(50, 24, 20, 0.4)'); ctx.fillStyle = g; ctx.fillRect(-104, -22, 208, 24); }
  ctx.restore();
  if (n >= 5) {
    // the house on top, with the roof as the last piece
    const g = ctx.createLinearGradient(-58, 0, 58, 0); g.addColorStop(0, shade('#cf9a5e', 0.1)); g.addColorStop(1, shade('#cf9a5e', -0.22));
    ctx.fillStyle = g; ctx.fillRect(-58, -94, 116, 39);
    ctx.strokeStyle = 'rgba(80, 44, 20, 0.4)'; ctx.lineWidth = 1; for (let q = -46; q < 58; q += 12) { ctx.beginPath(); ctx.moveTo(q, -94); ctx.lineTo(q, -57); ctx.stroke(); }
    const lamp = o.lamp ?? 0;
    for (const q of [-32, 0, 32]) {
      ctx.fillStyle = dark; ctx.beginPath(); ctx.roundRect(q - 9, -86, 18, 16, 3); ctx.fill();
      ctx.fillStyle = mix('#3a2a3a', '#ffd67a', lamp); ctx.beginPath(); ctx.roundRect(q - 6.6, -83.6, 13.2, 11.2, 2); ctx.fill();
    }
    ctx.strokeStyle = shade(wood, -0.2); ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-104, -74); ctx.quadraticCurveTo(-64, -56, 0, -56); ctx.quadraticCurveTo(64, -56, 104, -74); ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 226, 176, 0.35)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-104, -75.6); ctx.quadraticCurveTo(-64, -57.6, 0, -57.6); ctx.stroke();
    const roof = n >= 6 ? 1 : part;
    if (roof > 0) {
      ctx.save(); ctx.globalAlpha = Math.min(1, roof * 1.6); ctx.translate(0, -(1 - roof) * 18);
      const rg = ctx.createLinearGradient(-68, 0, 68, 0); rg.addColorStop(0, '#a9553a'); rg.addColorStop(1, '#713326');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.moveTo(-70, -92); ctx.lineTo(-50, -119); ctx.lineTo(50, -119); ctx.lineTo(70, -92); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(50, 18, 14, 0.4)'; ctx.lineWidth = 1.1;
      for (const y of [-112, -105, -98]) { const e = 50 + (y + 119) * 0.74; ctx.beginPath(); ctx.moveTo(-e, y); ctx.lineTo(e, y); ctx.stroke(); }
      ctx.fillStyle = '#8a4430'; ctx.beginPath(); ctx.roundRect(-53, -122, 106, 5, 2.4); ctx.fill();
      ctx.restore();
    }
    // the door in the side
    const dx = ARK.door.x;
    if (o.door > 0.02) {
      ctx.fillStyle = '#3a2220'; ctx.beginPath(); ctx.roundRect(dx - 19, -50, 38, 42, [14, 14, 0, 0]); ctx.fill();
      const ig = ctx.createRadialGradient(dx, -28, 2, dx, -28, 24); ig.addColorStop(0, 'rgba(255, 205, 110, 0.85)'); ig.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = ig; ctx.fillRect(dx - 19, -50, 38, 42);
      // the door itself is the ramp
      const q = o.door, rx = dx + (ARK.rampX - dx) * q, ry = -50 + (ARK.rampY + 50) * q;
      ctx.fillStyle = '#a0683a'; ctx.beginPath(); ctx.moveTo(dx - 19, -8); ctx.lineTo(dx + 19, -8); ctx.lineTo(rx + 22, ry); ctx.lineTo(rx - 22, ry); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(60, 32, 16, 0.55)'; ctx.lineWidth = 1.4;
      for (let i = 1; i < 6; i++) { const f = i / 6, a = dx + (rx - dx) * f, b = -8 + (ry + 8) * f, e = 19 + 3 * f; ctx.beginPath(); ctx.moveTo(a - e, b); ctx.lineTo(a + e, b); ctx.stroke(); }
    } else {
      ctx.fillStyle = shade(wood, -0.16); ctx.beginPath(); ctx.roundRect(dx - 19, -50, 38, 42, [14, 14, 0, 0]); ctx.fill();
      ctx.strokeStyle = dark; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.lineWidth = 1.2; for (const q of [-9, 0, 9]) { ctx.beginPath(); ctx.moveTo(dx + q, -48); ctx.lineTo(dx + q, -9); ctx.stroke(); }
      ctx.fillStyle = '#5a5f6a'; ctx.fillRect(dx - 18, -40, 13, 3); ctx.fillRect(dx - 18, -20, 13, 3);
    }
  }
  if (o.hint) {
    ctx.strokeStyle = `rgba(255, 244, 190, ${o.hint})`; ctx.lineWidth = 3; ctx.setLineDash([9, 7]);
    if (n < 5) { ctx.save(); hull(ctx); ctx.clip(); const y = -15 * (n + 1) - 13; ctx.beginPath(); ctx.moveTo(-104, y); ctx.quadraticCurveTo(0, y + 22, 104, y); ctx.stroke(); ctx.restore(); }
    else { ctx.beginPath(); ctx.moveTo(-70, -92); ctx.lineTo(-50, -119); ctx.lineTo(50, -119); ctx.lineTo(70, -92); ctx.closePath(); ctx.stroke(); }
    ctx.setLineDash([]);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- places

export interface Air { top: string; low: string; far: string; near: string; ground: string; cloud: string }
export const AIRS: Record<'evening' | 'day' | 'gather' | 'rain' | 'clear' | 'after', Air> = {
  evening: { top: '#5a7fc0', low: '#ffd9a0', far: '#c08a8a', near: '#b0a45c', ground: '#dcb56c', cloud: '#fff0dc' },
  day: { top: '#4f9fdc', low: '#d9f0f4', far: '#8fb0a8', near: '#93bd62', ground: '#a9c26a', cloud: '#ffffff' },
  gather: { top: '#5f7fa8', low: '#d3dcdc', far: '#86a09c', near: '#86ab5e', ground: '#a3b665', cloud: '#dfe5ec' },
  rain: { top: '#3a4a68', low: '#7f93a8', far: '#66788c', near: '#5c7080', ground: '#5c7080', cloud: '#56657f' },
  clear: { top: '#6fa9dc', low: '#fbe6c4', far: '#a8c0cc', near: '#8fb0b8', ground: '#8fb0b8', cloud: '#ffffff' },
  after: { top: '#5fb0e8', low: '#e4f6ef', far: '#93b8b0', near: '#86bb66', ground: '#86b858', cloud: '#ffffff' },
};
export const mixAir = (a: Air, b: Air, k: number): Air => {
  const o = {} as Air;
  for (const q of Object.keys(a) as Array<keyof Air>) o[q] = mix(a[q], b[q], Math.max(0, Math.min(1, k)));
  return o;
};

export function cloud(ctx: Ctx, x: number, y: number, r: number, c: string, a = 0.9): void {
  // one outline filled once: five see-through ovals over each other showed as five ovals
  const g = ctx.createLinearGradient(0, y - r * 0.8, 0, y + r * 0.7); g.addColorStop(0, hexA(c, a)); g.addColorStop(1, hexA(shade(c, -0.1), a * 0.8));
  ctx.fillStyle = g; ctx.beginPath();
  for (const [dx, dy, q] of [[-1.15, 0.3, 0.52], [-0.5, -0.06, 0.8], [0.45, 0.02, 0.74], [1.15, 0.32, 0.48], [0, 0.34, 0.6]]) { ctx.moveTo(x + (dx + q) * r, y + dy * r); ctx.ellipse(x + dx * r, y + dy * r, q * r, q * r * 0.74, 0, 0, TAU); }
  ctx.fill();
}

/** The sky, clouds drifting across it, and a sun if there is one. */
export function drawSky(ctx: Ctx, w: number, horizon: number, a: Air, t: number, o: { sun?: { x: number; y: number }; clouds: number; low?: number }): void {
  const g = ctx.createLinearGradient(0, 0, 0, horizon); g.addColorStop(0, a.top); g.addColorStop(1, a.low);
  ctx.fillStyle = g; ctx.fillRect(-2, -2, w + 4, horizon + 4);
  const R = Math.min(w, horizon * 1.4);
  if (o.sun) {
    const { x, y } = o.sun, sg = ctx.createRadialGradient(x, y, R * 0.03, x, y, R * 0.6);
    sg.addColorStop(0, 'rgba(255, 246, 214, 0.9)'); sg.addColorStop(0.12, 'rgba(255, 236, 180, 0.6)'); sg.addColorStop(1, 'rgba(255, 226, 170, 0)');
    ctx.fillStyle = sg; ctx.fillRect(-2, -2, w + 4, horizon + 4);
    oval(ctx, x, y, R * 0.06, R * 0.06, 0, '#fff8e0');
  }
  for (let i = 0; i < o.clouds; i++) {
    const r = R * (0.07 + 0.035 * ((i * 7) % 3)), span = w + r * 5;
    cloud(ctx, ((i * 0.37 + 0.1) * span + t * (2 + i % 3)) % span - r * 2.5, horizon * ((o.low ?? 0.16) + 0.1 * ((i * 5) % 4)), r, a.cloud, 0.7 + 0.12 * (i % 3));
  }
}

/** Far hills, near hills with olive trees, and the ground in front down to the bottom. */
export function drawLand(ctx: Ctx, w: number, h: number, horizon: number, a: Air, S: number): void {
  const ridge = (y: number, amp: number, f: number, p: number, c: string): void => {
    const g = ctx.createLinearGradient(0, y - amp * 2, 0, y + amp * 3); g.addColorStop(0, shade(c, 0.12)); g.addColorStop(1, shade(c, -0.08));
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-4, h + 4);
    for (let i = 0; i <= 24; i++) { const x = -4 + (w + 8) * i / 24, q = x / S; ctx.lineTo(x, y - amp * (Math.sin(q * f + p) + 0.5 * Math.sin(q * f * 2.3 + p * 2))); }
    ctx.lineTo(w + 4, h + 4); ctx.closePath(); ctx.fill();
  };
  ridge(horizon - 0.05 * S, 0.07 * S, 3.1, 0.6, mix(a.far, a.low, 0.35));
  ridge(horizon, 0.045 * S, 4.2, 2.2, a.far);
  ridge(horizon + 0.07 * S, 0.028 * S, 3.2, 4, a.near);
  const g = ctx.createLinearGradient(0, horizon + 0.1 * S, 0, h); g.addColorStop(0, a.ground); g.addColorStop(1, shade(a.ground, -0.16));
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-4, h + 4); ctx.lineTo(-4, horizon + 0.15 * S); ctx.quadraticCurveTo(w * 0.4, horizon + 0.1 * S, w + 4, horizon + 0.17 * S); ctx.lineTo(w + 4, h + 4); ctx.fill();
}

export function drawOlive(ctx: Ctx, x: number, y: number, s: number, a: Air, t: number): void {
  shadowOn(ctx, x, y, 34 * s);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.strokeStyle = '#7f6650'; ctx.lineCap = 'round'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(-7, -20, 2, -38); ctx.stroke();
  ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, -30); ctx.quadraticCurveTo(12, -40, 18, -52); ctx.moveTo(1, -34); ctx.quadraticCurveTo(-12, -44, -16, -54); ctx.stroke();
  const c = mix('#8fa86a', a.near, 0.3), q = Math.sin(t * 0.9) * 1.2;
  for (const [dx, dy, r, sh] of [[-20, -54, 15, -0.14], [21, -55, 15, -0.2], [0, -50, 17, -0.18], [-10, -68, 16, 0.04], [11, -70, 15, 0], [0, -60, 16, 0.1]]) oval(ctx, dx + q, dy, r, r * 0.86, 0, shade(c, sh));
  ctx.fillStyle = hexA('#dfe8bb', 0.5); for (let i = 0; i < 16; i++) { ctx.beginPath(); ctx.ellipse(-24 + (i * 29) % 50 + q, -78 + (i * 17) % 34, 2.6, 1.1, i, 0, TAU); ctx.fill(); }
  ctx.restore();
}

/** A clay house with a flat roof, where Noah lives. */
export function drawHouse(ctx: Ctx, x: number, y: number, s: number): void {
  shadowOn(ctx, x, y, 62 * s, 0.24);
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const g = ctx.createLinearGradient(-46, 0, 46, 0); g.addColorStop(0, '#f2d9ac'); g.addColorStop(1, '#c99f6c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(-46, -58, 92, 58, 5); ctx.fill();
  ctx.fillStyle = '#d9b27c'; ctx.beginPath(); ctx.roundRect(-50, -64, 100, 10, 4); ctx.fill();
  ctx.fillStyle = '#8a5a34'; for (const q of [-36, -18, 0, 18, 36]) oval(ctx, q, -52, 2.6, 2.6, 0, '#8a5a34');
  ctx.fillStyle = '#5b3a2c'; ctx.beginPath(); ctx.roundRect(8, -36, 22, 36, [11, 11, 0, 0]); ctx.fill();
  ctx.fillStyle = '#c96a3b'; ctx.beginPath(); ctx.moveTo(8, -26); ctx.quadraticCurveTo(14, -36, 19, -36); ctx.quadraticCurveTo(14, -18, 10, 0); ctx.lineTo(8, 0); ctx.fill();
  ctx.fillStyle = '#6b4530'; ctx.beginPath(); ctx.roundRect(-30, -38, 15, 13, 5); ctx.fill();
  oval(ctx, -38, -7, 7, 8, 0, '#b8653f'); ctx.fillStyle = '#9a4f30'; ctx.fillRect(-42, -17, 8, 4);
  ctx.restore();
}

/** Grass and flowers right in front of the camera, which is what gives a scene its depth. */
export function drawFront(ctx: Ctx, w: number, y: number, S: number, c: string, t: number, flowers: boolean): void {
  const n = Math.ceil(w / (0.11 * S));
  for (let i = 0; i <= n; i++) {
    const x = (i + 0.35 * Math.sin(i * 7)) * 0.11 * S, h = (0.035 + 0.022 * ((i * 5) % 3)) * S, q = Math.sin(t * 1.2 + i) * 0.006 * S, yy = y + ((i * 13) % 5) * 0.012 * S;
    ctx.strokeStyle = shade(c, i % 2 ? -0.26 : -0.12); ctx.lineWidth = 0.006 * S; ctx.lineCap = 'round';
    for (const d of [-1, 0, 1]) { ctx.beginPath(); ctx.moveTo(x, yy); ctx.quadraticCurveTo(x + d * 0.008 * S, yy - h * 0.6, x + d * 0.02 * S + q, yy - h); ctx.stroke(); }
    if (flowers && i % 3 === 1) { const f = ['#fff3d0', '#f3a0a8', '#f6d060'][i % 9 % 3]; for (let k = 0; k < 5; k++) oval(ctx, x + q + Math.cos(k / 5 * TAU) * 0.008 * S, yy - h + Math.sin(k / 5 * TAU) * 0.008 * S, 0.006 * S, 0.006 * S, 0, f); oval(ctx, x + q, yy - h, 0.005 * S, 0.005 * S, 0, '#e8a33f'); }
  }
}

/** The sea: rows of waves from `y` down, rougher when `rough` is up. */
export function drawSea(ctx: Ctx, w: number, h: number, y: number, S: number, a: Air, t: number, rough: number, rows = 6, from = 0): void {
  const c = mix('#2f7f9f', a.top, 0.35);
  for (let i = from; i < rows; i++) {
    const q = i / Math.max(1, rows - 1), yy = y + (h - y) * q * q * 0.9 + q * 0.02 * S, amp = (0.006 + 0.022 * q) * S * (0.6 + rough), len = (0.16 + 0.3 * q) * S;
    const g = ctx.createLinearGradient(0, yy - amp, 0, yy + 0.16 * S), cc = mix(mix(c, a.low, 0.5 * (1 - q)), '#1f5f86', 0.25 * q);
    g.addColorStop(0, shade(cc, 0.16)); g.addColorStop(1, cc);
    const wave = (x: number): number => yy + Math.sin(x / len * TAU + t * (0.8 + 0.3 * i) * (i % 2 ? 1 : -1) + i * 1.7) * amp;
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-4, h + 4);
    for (let x = -4; x <= w + 12; x += 10) ctx.lineTo(x, wave(x));
    ctx.lineTo(w + 12, h + 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'; ctx.lineWidth = (0.002 + 0.004 * q) * S; ctx.beginPath();
    for (let x = -4; x <= w + 12; x += 10) ctx.lineTo(x, wave(x)); ctx.stroke();
  }
}

export function drawRain(ctx: Ctx, w: number, h: number, S: number, t: number, k: number): void {
  if (k < 0.02) return;
  ctx.strokeStyle = `rgba(215, 230, 255, ${0.42 * k})`; ctx.lineWidth = 0.0045 * S; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 90; i++) { const v = 1 + (i % 4) * 0.2, y = ((i * 0.618 + t * 0.95 * v) % 1) * (h * 1.1) - h * 0.05, x = ((i * 0.377) % 1) * (w * 1.15) - y * 0.1, l = (0.035 + 0.012 * (i % 3)) * S; ctx.moveTo(x, y); ctx.lineTo(x - l * 0.16, y + l); }
  ctx.stroke();
}

/** Inside the ark: ribs, a lantern, straw, and a window high up with the weather in it. */
export function drawInside(ctx: Ctx, w: number, h: number, floor: number, S: number, t: number): { x: number; y: number } {
  const g = ctx.createLinearGradient(0, 0, 0, floor); g.addColorStop(0, '#4a2f2a'); g.addColorStop(1, '#8a5a3c');
  ctx.fillStyle = g; ctx.fillRect(-2, -2, w + 4, h + 4);
  const row = 0.1 * S;
  for (let i = 0; i * row < floor; i++) {
    ctx.fillStyle = i % 2 ? 'rgba(255, 210, 150, 0.035)' : 'rgba(30, 10, 10, 0.06)'; ctx.fillRect(-2, i * row, w + 4, row);
    ctx.strokeStyle = 'rgba(40, 18, 14, 0.4)'; ctx.lineWidth = 0.004 * S; ctx.beginPath(); ctx.moveTo(0, i * row); ctx.lineTo(w, i * row); ctx.stroke();
  }
  const n = Math.max(3, Math.round(w / (0.42 * S)));
  for (let i = 0; i <= n; i++) { const x = w * i / n; const bg = ctx.createLinearGradient(x - 0.04 * S, 0, x + 0.04 * S, 0); bg.addColorStop(0, '#8f5f3d'); bg.addColorStop(1, '#5a372a'); ctx.fillStyle = bg; ctx.fillRect(x - 0.035 * S, -2, 0.07 * S, floor); }
  ctx.fillStyle = '#5f3b2c'; ctx.fillRect(-2, 0.17 * h, w + 4, 0.05 * S);
  // the window: grey light and rain, outside
  const wx = w * 0.76, wy = h * 0.3, r = 0.115 * S;
  oval(ctx, wx, wy, r * 1.22, r * 1.22, 0, '#4a2c22');
  ctx.save(); ctx.beginPath(); ctx.arc(wx, wy, r, 0, TAU); ctx.clip();
  ctx.fillStyle = '#7288a4'; ctx.fillRect(wx - r, wy - r, r * 2, r * 2);
  ctx.translate(wx - r, wy - r); drawRain(ctx, r * 2, r * 2, S, t, 0.9); ctx.restore();
  ctx.strokeStyle = '#6b4230'; ctx.lineWidth = 0.02 * S; ctx.beginPath(); ctx.moveTo(wx - r, wy); ctx.lineTo(wx + r, wy); ctx.moveTo(wx, wy - r); ctx.lineTo(wx, wy + r); ctx.stroke();
  // the floor, under straw
  const fg = ctx.createLinearGradient(0, floor, 0, h); fg.addColorStop(0, '#a8743f'); fg.addColorStop(1, '#6b4428');
  ctx.fillStyle = fg; ctx.fillRect(-2, floor, w + 4, h - floor + 4);
  ctx.lineCap = 'round'; ctx.lineWidth = 0.007 * S;
  for (let i = 0; i < 90; i++) { const x = ((i * 0.618) % 1) * w, y = floor + ((i * 0.377) % 1) ** 0.8 * (h - floor), a = i * 1.7; ctx.strokeStyle = ['#e3b865', '#cf9f4c', '#f0cf86'][i % 3]; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * 0.05 * S, y + Math.sin(a) * 0.014 * S); ctx.stroke(); }
  // the lantern swings with the sea
  const lx = w * 0.34, sw = Math.sin(t * 1.1) * 0.1, ly = 0.17 * h + 0.05 * S;
  ctx.save(); ctx.translate(lx, ly); ctx.rotate(sw);
  ctx.strokeStyle = '#3a2420'; ctx.lineWidth = 0.007 * S; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 0.08 * S); ctx.stroke();
  ctx.fillStyle = '#c98a3f'; ctx.beginPath(); ctx.roundRect(-0.035 * S, 0.08 * S, 0.07 * S, 0.085 * S, 0.02 * S); ctx.fill();
  oval(ctx, 0, 0.125 * S, 0.02 * S, 0.028 * S, 0, '#fff3c4');
  ctx.restore();
  return { x: lx - Math.sin(sw) * 0.125 * S, y: ly + 0.125 * S };
}

export const BOW = ['#e8584f', '#f39a3f', '#f7d64e', '#66b85c', '#4a93d9', '#6a68c0', '#a066b8'];

/** The part of the rainbow that has been drawn: `have(k)` is how much of it there is at 0..1 along the arc. */
export function drawBow(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, band: number, have: (k: number) => number, glow: number): void {
  ctx.save(); ctx.lineCap = 'butt';
  // Solid, pale colours rather than see-through ones, and every stretch that is finished as one stroke:
  // see-through bands that touch show a seam at every join.
  const N = 48, full = (i: number): boolean => i < N && have((i + 0.5) / N) > 0.97;
  const stretch = (i0: number, i1: number, a: number): void => {
    ctx.globalAlpha = a;
    [...BOW].reverse().forEach((c, q) => {
      const j = BOW.length - 1 - q; ctx.strokeStyle = mix(c, '#fffdf0', 0.24 - 0.12 * glow); ctx.lineWidth = band * (j ? 1.35 : 1);
      ctx.beginPath(); ctx.ellipse(cx, cy, rx - (j - (j ? 0.17 : 0)) * band, ry - (j - (j ? 0.17 : 0)) * band, 0, Math.PI * (1 + i0 / N), Math.PI * (1 + i1 / N)); ctx.stroke();
    });
  };
  for (let i = 0; i < N; i++) {
    if (full(i)) { const i0 = i; while (full(i + 1)) i++; stretch(i0, i + 1, 1); } else { const a = have((i + 0.5) / N); if (a > 0.02) stretch(i, i + 1, a); }
  }
  ctx.restore();
}
