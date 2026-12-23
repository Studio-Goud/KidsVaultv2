/**
 * The bedroom of Suri en het donker, drawn in code.
 *
 * The room is meant to be readable in the dark. A child who cannot see anything has nothing to
 * look at and nothing to find, so "night" here is a dim blue-violet with the shapes still there,
 * never black; the lamp and the night light then change the colours of the whole room (`tones`),
 * which is what a child sees happen at bedtime: the same room, warmer. Nothing in it has a face
 * except Suri. The shadow on the wall is drawn from the very same outline as the coat that makes it,
 * only stretched while it is frightening (`scare` 1) and true once the child has looked (`scare` 0):
 * that is the whole point of the chapter, so both come out of one path.
 *
 * Since 2026-12-23 it is drawn richer, for one reason: the story is about a feeling, and a feeling is
 * read off a face. So Suri has brows, eyelids, a gaze and paws that hold the blanket, and the room has
 * depth behind him (moonlight on the wall, a quilt, things on the floor) so that the camera in
 * `donker.ts` can come close without arriving at flat colour.
 *
 * Every function takes a context and pixels. `S` is the size of the room: one unit of furniture
 * scale, chosen by the scene from the screen, and `feetY` is where furniture stands on the floor.
 */

import { hexA, mix, shade } from '../render/look';
import { wrapAngle } from './look';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

// ---------------------------------------------------------------- light

/** How lit the room is: the bedside lamp (0..1), the night light (0..1) and its colour. */
export interface Light { lamp: number; glow: number; tint: string }

export interface Tones {
  wallTop: string; wallLow: string; floor: string; wood: string; sheet: string; pillow: string;
  blanket: string; curtain: string; coat: string; frame: string;
}

const DARK: Tones = {
  wallTop: '#27315f', wallLow: '#42518a', floor: '#372f52', wood: '#5f4a55', sheet: '#b9c1e4', pillow: '#ccd3ee',
  blanket: '#40639f', curtain: '#5b4a8f', coat: '#74504f', frame: '#a5afd6',
};
const LIT: Tones = {
  wallTop: '#dfb97c', wallLow: '#f2d8a4', floor: '#a4774f', wood: '#99643c', sheet: '#fffaf0', pillow: '#fff6e4',
  blanket: '#5f9bd8', curtain: '#c67f92', coat: '#b9573a', frame: '#fffdf6',
};
/** Under a night light it is still night: violet instead of blue, so the coloured pool has a dark to sit in. */
const COSY: Tones = {
  wallTop: '#3a366e', wallLow: '#6a5a99', floor: '#4b3b62', wood: '#7b5a62', sheet: '#d9cfe9', pillow: '#e8def2',
  blanket: '#5273b4', curtain: '#735799', coat: '#8c5c58', frame: '#c0b8e0',
};

/** The colours of the room for this much light: dark, cosy under a night light, or bright under the lamp. */
export function tones(l: Light): Tones {
  const out = {} as Tones;
  for (const k of Object.keys(DARK) as Array<keyof Tones>) {
    const lit = mix(DARK[k], LIT[k], l.lamp);
    out[k] = mix(lit, mix(COSY[k], l.tint, 0.04), l.glow * (1 - l.lamp));
  }
  return out;
}

/** A soft pool of light, for the lamp, the night light and the moon. */
export function drawGlow(ctx: Ctx, x: number, y: number, r: number, colour: string, a: number): void {
  if (a <= 0.005) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, hexA(colour, a)); g.addColorStop(1, hexA(colour, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// ---------------------------------------------------------------- the room

/** A soft shadow where something stands on the floor, which is what stops furniture floating. */
export function drawFoot(ctx: Ctx, x: number, y: number, rx: number, a = 0.3): void {
  ctx.save();
  ctx.translate(x, y); ctx.scale(1, 0.16);
  const g = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
  g.addColorStop(0, `rgba(10, 8, 30, ${a})`); g.addColorStop(1, 'rgba(10, 8, 30, 0)');
  ctx.fillStyle = g; ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

function star(ctx: Ctx, x: number, y: number, r: number, points = 5, turn = 0): void {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn - Math.PI / 2 + (i / (points * 2)) * TAU, rr = i % 2 ? r * 0.46 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}

function moonShape(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0.35, TAU - 0.95);
  ctx.quadraticCurveTo(x - r * 0.28, y - r * 0.05, x + Math.cos(0.35) * r, y + Math.sin(0.35) * r);
  ctx.closePath(); ctx.fill();
}

/**
 * The walls and the floor all the way round: a ceiling where the screen is tall enough to have one,
 * wallpaper of moons, stars and clouds, boards along the bottom of the wall, and floorboards that fan
 * out from it, so turning the camera visibly turns the room.
 */
export function drawRoomBack(ctx: Ctx, w: number, h: number, yaw: number, f: number, wallY: number, S: number, tn: Tones): void {
  const at = (a: number): number => w / 2 + wrapAngle(a - yaw) * f;
  // wider and deeper than the screen: a camera that has come close to the bed looks past its edges
  const X0 = -w * 0.6, WW = w * 2.2;
  const g = ctx.createLinearGradient(0, 0, 0, wallY);
  g.addColorStop(0, tn.wallTop); g.addColorStop(1, tn.wallLow);
  ctx.fillStyle = g; ctx.fillRect(X0, 0, WW, wallY);

  // the wallpaper
  const M = 30;
  for (let k = 0; k < M; k++) {
    const x = at((k / M) * TAU);
    if (x < X0 || x > X0 + WW) continue;
    for (let r = 0; r < 8; r++) {
      const y = wallY - (0.24 + r * 0.17 + (k % 2) * 0.085) * S;
      if (y < -20) break;
      const what = (k * 3 + r * 5) % 4, z = 0.017 * S;
      ctx.fillStyle = hexA(tn.frame, 0.15);
      if (what === 0) moonShape(ctx, x, y, z);
      else if (what === 1) star(ctx, x, y, z * 0.8);
      else if (what === 2) { ctx.beginPath(); ctx.arc(x, y, z * 0.22, 0, TAU); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(x - z * 0.7, y, z * 0.5, 0, TAU); ctx.arc(x, y - z * 0.25, z * 0.7, 0, TAU); ctx.arc(x + z * 0.75, y, z * 0.5, 0, TAU); ctx.fill(); }
    }
  }

  // the ceiling, on a screen tall enough to see it, with a bead of plaster under it
  const ceil = wallY - 0.98 * S;
  if (ceil > 4) {
    const cg = ctx.createLinearGradient(0, 0, 0, ceil);
    cg.addColorStop(0, shade(tn.wallTop, -0.42)); cg.addColorStop(1, shade(tn.wallTop, -0.2));
    ctx.fillStyle = cg; ctx.fillRect(X0, 0, WW, ceil);
    ctx.fillStyle = shade(tn.wallLow, 0.12); ctx.fillRect(X0, ceil, WW, 0.016 * S);
    ctx.fillStyle = 'rgba(8, 8, 30, 0.16)'; ctx.fillRect(X0, ceil + 0.016 * S, WW, 0.012 * S);
  }

  // boards along the foot of the wall
  const top = wallY - 0.17 * S;
  const bg = ctx.createLinearGradient(0, top, 0, wallY);
  const board = mix(tn.wallLow, tn.frame, 0.16);
  bg.addColorStop(0, board); bg.addColorStop(1, shade(board, -0.2));
  ctx.fillStyle = bg; ctx.fillRect(X0, top, WW, wallY - top);
  ctx.strokeStyle = 'rgba(10, 10, 40, 0.13)'; ctx.lineWidth = Math.max(1, 0.004 * S);
  const B = 84;
  for (let k = 0; k < B; k++) {
    const x = at((k / B) * TAU);
    if (x < X0 || x > X0 + WW) continue;
    ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, wallY); ctx.stroke();
  }
  ctx.fillStyle = shade(board, 0.16); ctx.fillRect(X0, top - 0.012 * S, WW, 0.016 * S);
  ctx.fillStyle = 'rgba(10, 10, 40, 0.14)'; ctx.fillRect(X0, top + 0.004 * S, WW, 0.008 * S);
  ctx.fillStyle = shade(board, 0.05); ctx.fillRect(X0, wallY - 0.026 * S, WW, 0.026 * S);

  // the floor
  const fl = ctx.createLinearGradient(0, wallY, 0, h);
  fl.addColorStop(0, shade(tn.floor, -0.28)); fl.addColorStop(0.25, tn.floor); fl.addColorStop(1, shade(tn.floor, -0.22));
  ctx.fillStyle = fl; ctx.fillRect(X0, wallY, WW, h - wallY);
  const N = 44, dy = h - wallY;
  for (let k = 0; k < N; k++) {
    const x = at((k / N) * TAU), x2 = at(((k + 1) / N) * TAU);
    if (Math.abs(x - w / 2) > w * 1.7 || Math.abs(x2 - x) > w) continue;
    const down = (q: number, j: number): number => w / 2 + (q - w / 2) * (1 + 1.3 * j);
    if (k % 3 === 0) {
      ctx.fillStyle = hexA(shade(tn.floor, 0.3), 0.1);
      ctx.beginPath(); ctx.moveTo(x, wallY); ctx.lineTo(x2, wallY); ctx.lineTo(down(x2, 1), h); ctx.lineTo(down(x, 1), h); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(8, 6, 26, 0.2)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, wallY); ctx.lineTo(down(x, 1), h); ctx.stroke();
    const j = ((k * 0.37) % 0.7) + 0.15;                        // where this board ends
    ctx.beginPath(); ctx.moveTo(down(x, j), wallY + dy * j); ctx.lineTo(down(x2, j), wallY + dy * j); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(8, 8, 30, 0.2)'; ctx.fillRect(X0, wallY, WW, 0.012 * S);
}

/**
 * Moonlight through the window, lying on the wall as four slanted panes. The shape on the wall stands
 * in it, because a shadow needs a light, and a child who asks where it comes from gets an answer.
 */
export function drawMoonPatch(ctx: Ctx, x: number, bottom: number, S: number, a: number): void {
  if (a <= 0.01) return;
  const pw = 0.31 * S, ph = 0.33 * S, gap = 0.028 * S, lean = 0.16;
  ctx.save();
  ctx.transform(1, 0, -lean, 1, x, bottom);
  const g = ctx.createLinearGradient(0, -2 * ph - gap, 0, 0);
  g.addColorStop(0, `rgba(196, 214, 255, ${a})`); g.addColorStop(1, `rgba(170, 192, 255, ${a * 0.45})`);
  ctx.fillStyle = g;
  for (const cx of [-1, 1]) for (const cy of [0, 1]) {
    ctx.beginPath(); ctx.roundRect(cx < 0 ? -pw - gap / 2 : gap / 2, -(cy + 1) * ph - cy * gap, pw, ph, 0.008 * S); ctx.fill();
  }
  ctx.restore();
}

/** The stars a night light throws on the wall: soft, slow, and only as bright as the light is on. */
export function drawWallStars(ctx: Ctx, at: (a: number) => number, w: number, wallY: number, S: number, colour: string, k: number, t: number): void {
  if (k < 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 46; i++) {
    const x = at((i / 46) * TAU + Math.sin(t * 0.05) * 0.06);
    if (x < -w * 0.6 || x > w * 1.6) continue;
    const y = wallY - (0.26 + ((i * 0.618) % 1) * 0.68) * S;
    if (y < -20) continue;
    const r = (0.012 + ((i * 0.37) % 1) * 0.02) * S;
    ctx.fillStyle = hexA(colour, k * (0.22 + 0.16 * Math.sin(t * 0.8 + i * 2.1)));
    star(ctx, x, y, r * 1.7, 5, i); ctx.fillStyle = hexA(colour, k * 0.4);
    star(ctx, x, y, r, 5, i);
  }
  ctx.restore();
}

/** A round rug with a pair of slippers on it, in front of the bed. */
export function drawRug(ctx: Ctx, x: number, y: number, S: number, tn: Tones): void {
  ctx.save();
  ctx.translate(x, y); ctx.scale(1, 0.2);
  const a = mix(tn.curtain, tn.floor, 0.25), b = mix(tn.blanket, tn.floor, 0.25), c = mix(tn.sheet, tn.floor, 0.4);
  const ring: Array<[number, string]> = [[0.44, shade(a, -0.15)], [0.41, a], [0.34, c], [0.31, b], [0.2, c], [0.17, a]];
  for (const [r, col] of ring) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, r * S, 0, TAU); ctx.fill(); }
  ctx.restore();
  for (const sd of [0, 1]) {
    const sx = x + (0.1 + sd * 0.085) * S, sy = y - 0.004 * S + sd * 0.012 * S;
    drawFoot(ctx, sx, sy + 0.014 * S, 0.05 * S, 0.3);
    ctx.fillStyle = shade(tn.curtain, -0.2);
    ctx.beginPath(); ctx.ellipse(sx, sy, 0.038 * S, 0.016 * S, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = shade(tn.curtain, 0.18);
    ctx.beginPath(); ctx.ellipse(sx + 0.012 * S, sy - 0.006 * S, 0.026 * S, 0.017 * S, 0, Math.PI, TAU); ctx.fill();
    ctx.fillStyle = tn.pillow;
    ctx.beginPath(); ctx.arc(sx + 0.014 * S, sy - 0.021 * S, 0.007 * S, 0, TAU); ctx.fill();
  }
}

/** Building blocks and an open book on the floor: the day that was, still lying about. */
export function drawFloorToys(ctx: Ctx, x: number, y: number, S: number, tn: Tones): void {
  const b = 0.06 * S, cols = [mix('#e0705a', tn.floor, 0.35), mix('#f0c050', tn.floor, 0.35), mix('#5fae84', tn.floor, 0.35)];
  drawFoot(ctx, x, y, 0.13 * S, 0.35);
  [[-0.65, 0], [0.55, 0], [-0.05, 1]].forEach(([bx, by], i) => {
    const X = x + bx * b - b / 2, Y = y - (by + 1) * b;
    ctx.fillStyle = cols[i]; ctx.beginPath(); ctx.roundRect(X, Y, b, b, b * 0.12); ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)'; ctx.fillRect(X + b * 0.06, Y + b * 0.04, b * 0.88, b * 0.12);
    ctx.fillStyle = 'rgba(10, 8, 30, 0.14)'; ctx.fillRect(X + b * 0.78, Y + b * 0.06, b * 0.2, b * 0.88);
    ctx.fillStyle = hexA('#ffffff', 0.45);
    if (i === 0) star(ctx, X + b * 0.42, Y + b * 0.54, b * 0.24);
    else if (i === 1) { ctx.beginPath(); ctx.arc(X + b * 0.42, Y + b * 0.54, b * 0.2, 0, TAU); ctx.fill(); }
    else moonShape(ctx, X + b * 0.42, Y + b * 0.54, b * 0.23);
  });
}

/** A shelf with books and a small globe, hung on the wall. */
export function drawShelf(ctx: Ctx, x: number, y: number, S: number, tn: Tones): void {
  const sw = 0.3 * S;
  const cols = ['#c86a5a', '#5f8fc4', '#e0b050', '#6ba87e', '#a77bb8'];
  let bx = x - sw * 0.44;
  for (let i = 0; i < 6; i++) {
    const bw = (0.018 + (i % 3) * 0.005) * S, bh = (0.085 + ((i * 7) % 4) * 0.012) * S;
    ctx.fillStyle = mix(cols[i % 5], tn.wallLow, 0.5); ctx.fillRect(bx, y - bh, bw, bh);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)'; ctx.fillRect(bx, y - bh * 0.8, bw, bh * 0.08);
    bx += bw + 0.002 * S;
  }
  const gx = x + sw * 0.3, gy = y - 0.055 * S;
  ctx.fillStyle = mix('#5f9fd0', tn.wallLow, 0.4); ctx.beginPath(); ctx.arc(gx, gy, 0.036 * S, 0, TAU); ctx.fill();
  ctx.fillStyle = mix('#6fb07a', tn.wallLow, 0.4); ctx.beginPath(); ctx.ellipse(gx - 0.01 * S, gy - 0.008 * S, 0.016 * S, 0.011 * S, 0.5, 0, TAU); ctx.ellipse(gx + 0.016 * S, gy + 0.012 * S, 0.01 * S, 0.012 * S, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = tn.wood; ctx.fillRect(gx - 0.018 * S, y - 0.014 * S, 0.036 * S, 0.014 * S);
  ctx.fillStyle = shade(tn.wood, 0.1); ctx.beginPath(); ctx.roundRect(x - sw / 2, y, sw, 0.018 * S, 0.006 * S); ctx.fill();
  ctx.fillStyle = 'rgba(8, 8, 30, 0.16)'; ctx.fillRect(x - sw * 0.47, y + 0.018 * S, sw * 0.94, 0.012 * S);
}

/** A picture on the wall: a small crescent moon in a frame. */
export function drawPicture(ctx: Ctx, x: number, y: number, S: number, tn: Tones): void {
  const pw = 0.17 * S, ph = 0.21 * S;
  ctx.fillStyle = 'rgba(8, 8, 30, 0.18)'; ctx.fillRect(x - pw / 2 + 0.008 * S, y - ph / 2 + 0.012 * S, pw, ph);
  ctx.fillStyle = tn.frame; ctx.fillRect(x - pw / 2, y - ph / 2, pw, ph);
  ctx.fillStyle = mix('#1e2b59', tn.wallTop, 0.25); ctx.fillRect(x - pw / 2 + 0.012 * S, y - ph / 2 + 0.012 * S, pw - 0.024 * S, ph - 0.024 * S);
  ctx.fillStyle = '#f3e7b4';
  moonShape(ctx, x, y, pw * 0.27);
  star(ctx, x + pw * 0.24, y - ph * 0.24, pw * 0.06); star(ctx, x - pw * 0.26, y + ph * 0.24, pw * 0.05);
}

/** A toy box with a teddy sitting in it, which is on its side of the room to be ordinary. */
export function drawToyBox(ctx: Ctx, x: number, feetY: number, S: number, tn: Tones): void {
  const bw = 0.26 * S, bh = 0.14 * S;
  drawFoot(ctx, x, feetY, 0.18 * S);
  // teddy
  ctx.fillStyle = mix('#b98a5c', tn.wallLow, 0.25);
  ctx.beginPath(); ctx.arc(x, feetY - bh - 0.06 * S, 0.06 * S, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(x - 0.05 * S, feetY - bh - 0.105 * S, 0.022 * S, 0, TAU); ctx.arc(x + 0.05 * S, feetY - bh - 0.105 * S, 0.022 * S, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(30, 20, 20, 0.7)';
  ctx.beginPath(); ctx.arc(x - 0.02 * S, feetY - bh - 0.07 * S, 0.008 * S, 0, TAU); ctx.arc(x + 0.02 * S, feetY - bh - 0.07 * S, 0.008 * S, 0, TAU); ctx.fill();
  // box
  const c = mix(tn.wood, '#c86a5a', 0.4);
  const g = ctx.createLinearGradient(0, feetY - bh, 0, feetY);
  g.addColorStop(0, shade(c, 0.08)); g.addColorStop(1, shade(c, -0.2));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(x - bw / 2, feetY - bh, bw, bh, 0.015 * S); ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)'; ctx.fillRect(x - bw / 2, feetY - bh, bw, 0.02 * S);
}

// ---------------------------------------------------------------- Suri

export interface HeadLook {
  /** 0..1: eyebrows up in the middle, ears down, and a wobbly mouth */
  worry: number;
  shut?: boolean;
  /** 0..1: a small smile */
  smile?: number;
  t?: number;
  /** where he looks, -1..1 each way */
  gx?: number; gy?: number;
  /** 0..1: how far the eyelids have come down, for being sleepy */
  lids?: number;
  /** 0..1: how open the mouth is, while he himself is the one talking */
  talk?: number;
  /** 0..1: how much light there is on him; in the dark his fur takes on the blue of the room */
  light?: number;
  /** 0..1: ears up, for a sound */
  perk?: number;
}

/** His colours are the guide's (`platform/guide.ts`), because he has to be the same meerkat. */
function coat(light: number): Record<'fur' | 'furD' | 'belly' | 'mask' | 'nose' | 'ear' | 'white', string> {
  const n = 0.26 * (1 - light), night = '#34407a';
  return {
    fur: mix('#d9a96a', night, n), furD: mix('#b9884a', night, n), belly: mix('#f2dcb4', night, n * 0.8),
    mask: mix('#4a3524', night, n * 0.6), nose: '#2e2119', ear: mix('#6b4d32', night, n), white: mix('#ffffff', '#b9c6f4', n),
  };
}

/**
 * Suri's head seen from the front, at `s` pixels per unit (his face is 26 units wide). The same parts
 * and the same colours as the guide, with what a close-up needs and a thumb-sized guide does not:
 * brows, eyelids, a gaze with a light in it, and light falling on the fur.
 */
export function drawSuriHead(ctx: Ctx, x: number, y: number, s: number, o: HeadLook): void {
  const light = o.light ?? 1, c = coat(light), worry = o.worry, t = o.t ?? 0, sm = o.smile ?? 0;
  const droop = 0.42 * worry * (1 - (o.perk ?? 0)) - 0.16 * (o.perk ?? 0);
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  // ears: down when he is scared, up when he hears something
  for (const d of [-1, 1]) {
    ctx.save();
    ctx.translate(d * 9, -5); ctx.rotate(d * droop);
    ctx.fillStyle = c.furD; ctx.beginPath(); ctx.ellipse(d * 3.8, -2.4, 7, 6, d * 0.35, 0, TAU); ctx.fill();
    ctx.fillStyle = c.ear; ctx.beginPath(); ctx.ellipse(d * 3.4, -2.2, 4.2, 3.6, d * 0.35, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.14)'; ctx.beginPath(); ctx.ellipse(d * 2.6, -1.6, 2.6, 2.4, d * 0.35, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // the face, lit from the upper left
  const fg = ctx.createRadialGradient(-4, -8, 2, 0, -1, 15);
  fg.addColorStop(0, shade(c.fur, 0.14)); fg.addColorStop(0.6, c.fur); fg.addColorStop(1, shade(c.fur, -0.13));
  ctx.fillStyle = fg;
  ctx.beginPath(); ctx.ellipse(0, -2, 13, 12, 0, 0, TAU);
  // tufts on the cheeks and one on top, so the outline is fur and not a ball
  for (const d of [-1, 1]) { ctx.moveTo(d * 12.4, 0.5); ctx.lineTo(d * 14.2, 3.6); ctx.lineTo(d * 11.4, 3.4); ctx.lineTo(d * 12.2, 6.2); ctx.lineTo(d * 8.6, 6); ctx.closePath(); }
  ctx.moveTo(-2.6, -13.4); ctx.lineTo(-1.8, -16); ctx.lineTo(0, -14.2); ctx.lineTo(1.4, -16.4); ctx.lineTo(2.6, -13.4); ctx.closePath();
  ctx.fill();
  // the snout
  ctx.fillStyle = c.fur;
  ctx.beginPath();
  ctx.moveTo(-5, 1); ctx.quadraticCurveTo(0, 2, 5, 1); ctx.quadraticCurveTo(8, 7, 0, 9.4); ctx.quadraticCurveTo(-8, 7, -5, 1);
  ctx.fill();
  ctx.fillStyle = c.belly;
  ctx.beginPath(); ctx.ellipse(0, 5.2, 5.4, 4, 0, 0, TAU); ctx.fill();
  if (sm > 0.1) {
    ctx.fillStyle = `rgba(235, 130, 110, ${0.28 * sm})`;
    ctx.beginPath(); ctx.ellipse(-8.6, 3, 2.6, 1.7, 0, 0, TAU); ctx.ellipse(8.6, 3, 2.6, 1.7, 0, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = c.mask;
  ctx.beginPath(); ctx.ellipse(-6, -4, 6.1, 4.8, -0.22, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(6, -4, 6.1, 4.8, 0.22, 0, TAU); ctx.fill();

  const blink = Math.sin(t * 0.9) > 0.985;
  for (const d of [-1, 1]) {
    const ex = d * 6, ey = -4;
    if (o.shut || blink) {
      ctx.strokeStyle = c.white; ctx.lineWidth = 1.3; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(ex, ey - 0.8, 2.7, 0.35, Math.PI - 0.35); ctx.stroke();
      continue;
    }
    const R = 3.2 + 0.5 * worry;
    ctx.save();
    ctx.beginPath(); ctx.ellipse(ex, ey, R * 0.95, R, 0, 0, TAU); ctx.clip();
    ctx.fillStyle = c.white; ctx.fillRect(ex - 5, ey - 5, 10, 10);
    const px = ex + (o.gx ?? 0) * 1.15, py = ey + 0.2 + (o.gy ?? 0) * 1.05;
    ctx.fillStyle = c.nose; ctx.beginPath(); ctx.arc(px, py, 2.15, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(px - 0.75, py - 0.8, 0.72, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.6; ctx.beginPath(); ctx.arc(px + 0.7, py + 0.75, 0.36, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
    // the lid: level when he is calm, low at the outside when he is worried, half down when sleepy
    const lid = -R + 2 * R * (0.1 + 0.52 * (o.lids ?? 0));
    ctx.fillStyle = c.mask;
    ctx.beginPath();
    ctx.moveTo(ex - 6, ey - 6); ctx.lineTo(ex + 6, ey - 6);
    // a level half-shut lid reads as cross, so a sleepy one is rounded: high in the middle, low at the sides
    ctx.lineTo(ex + 6, ey + lid + (d > 0 ? 1.7 : -1.1) * worry + 2.6 * (o.lids ?? 0));
    ctx.quadraticCurveTo(ex, ey + lid - 2.6 * (o.lids ?? 0), ex - 6, ey + lid + (d > 0 ? -1.1 : 1.7) * worry + 2.6 * (o.lids ?? 0));
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // brows: up towards the middle when he is worried, soft and round when he is not
  ctx.strokeStyle = c.mask; ctx.lineWidth = 1.7; ctx.lineCap = 'round';
  for (const d of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(d * 9.6, -9.6 + 0.5 * worry);
    ctx.quadraticCurveTo(d * 6.4, -11.5 - 0.4 * worry - 0.5 * sm, d * 3.1, -10.6 - 2.6 * worry); ctx.stroke();
  }
  ctx.fillStyle = c.nose;
  ctx.beginPath(); ctx.ellipse(0, 2.9, 2.7, 2.05, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.4)'; ctx.beginPath(); ctx.ellipse(-0.8, 2.2, 0.9, 0.45, -0.3, 0, TAU); ctx.fill();
  ctx.strokeStyle = c.nose; ctx.lineWidth = 1.1; ctx.lineCap = 'round';
  if ((o.talk ?? 0) > 0.05) {
    ctx.fillStyle = '#7a3b34';
    ctx.beginPath(); ctx.ellipse(0, 7.3, 2.1, 0.5 + 1.5 * o.talk!, 0, 0, TAU); ctx.fill();
  } else {
    ctx.beginPath();
    if (sm > 0.1) ctx.arc(0, 5.4, 2.9, Math.PI / 2 - 1.15 * Math.min(1, 0.45 + sm), Math.PI / 2 + 1.15 * Math.min(1, 0.45 + sm));
    else { const q = Math.sin(t * 9) * 0.25 * worry; ctx.moveTo(-2.4, 7.5 + q); ctx.quadraticCurveTo(-1.1, 6.3, 0, 7.2); ctx.quadraticCurveTo(1.1, 8.1, 2.4, 7.1 - q); }
    ctx.stroke();
  }
  // the light of the room catching the top of his head
  ctx.strokeStyle = hexA(light > 0.5 ? '#ffe9bb' : '#c3d2ff', 0.38); ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.ellipse(0, -2, 12.5, 11.5, 0, Math.PI * 1.08, Math.PI * 1.42); ctx.stroke();
  ctx.restore();
}

/** Suri sitting up in bed, legs under the blanket. `air` is 0..1, how full of breath he is. */
function drawSuriSitting(ctx: Ctx, x: number, y: number, s: number, o: HeadLook, air: number): void {
  const c = coat(o.light ?? 1);
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  ctx.save();
  ctx.scale(1 + 0.12 * air, 1 + 0.05 * air);
  const g = ctx.createLinearGradient(-14, 0, 15, 0);
  g.addColorStop(0, shade(c.fur, 0.1)); g.addColorStop(0.55, c.fur); g.addColorStop(1, shade(c.fur, -0.16));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-13, -4); ctx.quadraticCurveTo(-18, -30, -11, -46); ctx.quadraticCurveTo(0, -56, 11, -46);
  ctx.quadraticCurveTo(18, -30, 13, -4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = c.belly; ctx.beginPath(); ctx.ellipse(1, -24, 9.4, 18, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(120, 82, 50, 0.4)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
  for (const by of [-17, -26, -35]) for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 13.4, by); ctx.quadraticCurveTo(d * 11, by - 2, d * 9.4, by - 1); ctx.stroke(); }
  ctx.fillStyle = 'rgba(40, 24, 20, 0.16)'; ctx.beginPath(); ctx.ellipse(0, -43, 11, 5, 0, 0, TAU); ctx.fill();
  // both paws on his tummy, where the feeling is
  ctx.strokeStyle = shade(c.fur, -0.06); ctx.lineWidth = 6;
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 11, -39); ctx.quadraticCurveTo(d * 16, -27, d * 5, -21); ctx.stroke(); }
  ctx.fillStyle = c.furD;
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.ellipse(d * 4.2, -20.6, 4.4, 3.5, d * 0.3, 0, TAU); ctx.fill(); }
  ctx.restore();
  drawSuriHead(ctx, 0, -52 - 3 * air, 1, o);
  ctx.restore();
}

/** The cuddly rabbit that sleeps in the bed. Its eyes are two stitches: it is a toy and stays one. */
function drawRabbit(ctx: Ctx, x: number, y: number, s: number, tn: Tones): void {
  const c = mix('#e9dccb', tn.wallLow, 0.28);
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(0.22);
  ctx.strokeStyle = c; ctx.lineCap = 'round'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-3, -6); ctx.quadraticCurveTo(-7, -17, -11, -9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(3, -6); ctx.quadraticCurveTo(5, -18, 9, -17); ctx.stroke();
  const g = ctx.createRadialGradient(-2, -3, 1, 0, 0, 9);
  g.addColorStop(0, shade(c, 0.2)); g.addColorStop(1, shade(c, -0.12));
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, 8, 7.2, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(60, 40, 50, 0.65)'; ctx.lineWidth = 0.9;
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.arc(d * 3, -0.6, 1.3, 0.3, Math.PI - 0.3); ctx.stroke(); }
  ctx.fillStyle = mix('#e08a90', tn.wallLow, 0.2); ctx.beginPath(); ctx.ellipse(0, 1.6, 1.1, 0.8, 0, 0, TAU); ctx.fill();
  ctx.restore();
}

// ---------------------------------------------------------------- the bed

/** Where things are on a bed of this size: the scenes need it to put Suri and the taps on it. */
export function bedSpots(x: number, feetY: number, S: number): { x0: number; yM: number; w: number; head: { x: number; y: number }; sit: { x: number; y: number }; s: number } {
  const w = 0.54 * S, x0 = x - w / 2, yM = feetY - 0.17 * S;
  return { x0, yM, w, head: { x: x0 + 0.135 * S, y: yM - 0.09 * S }, sit: { x: x0 + 0.27 * S, y: yM + 0.02 * S }, s: 0.0062 * S };
}

export type SuriInBed = 'hide' | 'peek' | 'sit' | 'sleep';

export interface InBed extends HeadLook {
  who: SuriInBed;
  /** 0..1: how high the blanket is pulled; 1 is over his nose */
  tuck: number;
  /** 0..1: how full of breath he is, sitting up */
  air: number;
}

/**
 * The bed with Suri in it. Suri is drawn between the pillow and the blanket so the blanket can come
 * up to his nose, with his paws over the edge holding on to it. Sitting up, he has it over his legs.
 */
export function drawBed(ctx: Ctx, x: number, feetY: number, S: number, tn: Tones, o: InBed): void {
  const b = bedSpots(x, feetY, S), t = o.t ?? 0;
  const { x0, yM, w: BW, s } = b;
  const sit = o.who === 'sit';
  drawFoot(ctx, x, feetY, 0.42 * S, 0.42);

  // the back of the bed: one curved board, high at the pillow and low at the feet, with a moon cut out
  const wg = ctx.createLinearGradient(0, feetY - 0.5 * S, 0, feetY - 0.1 * S);
  wg.addColorStop(0, shade(tn.wood, 0.14)); wg.addColorStop(1, shade(tn.wood, -0.18));
  ctx.fillStyle = wg;
  ctx.beginPath();
  ctx.moveTo(x0, feetY - 0.1 * S); ctx.lineTo(x0, feetY - 0.42 * S);
  ctx.bezierCurveTo(x0 + 0.08 * S, feetY - 0.52 * S, x0 + 0.2 * S, feetY - 0.5 * S, x0 + 0.28 * S, feetY - 0.4 * S);
  ctx.bezierCurveTo(x0 + 0.35 * S, feetY - 0.32 * S, x0 + 0.45 * S, feetY - 0.31 * S, x0 + BW, feetY - 0.31 * S);
  ctx.lineTo(x0 + BW, feetY - 0.1 * S); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = shade(tn.wood, 0.28); ctx.lineWidth = 0.008 * S; ctx.stroke();
  ctx.fillStyle = shade(tn.wood, -0.36); moonShape(ctx, x0 + 0.135 * S, feetY - 0.445 * S, 0.022 * S);

  // posts, rail and mattress
  for (const [px, top] of [[x0 - 0.025 * S, 0.45], [x0 + BW - 0.02 * S, 0.33]] as const) {
    const pg = ctx.createLinearGradient(px, 0, px + 0.045 * S, 0);
    pg.addColorStop(0, shade(tn.wood, 0.18)); pg.addColorStop(1, shade(tn.wood, -0.22));
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.roundRect(px, feetY - top * S, 0.045 * S, top * S, 0.012 * S); ctx.fill();
    ctx.beginPath(); ctx.arc(px + 0.0225 * S, feetY - (top + 0.012) * S, 0.03 * S, 0, TAU); ctx.fill();
  }
  const mg = ctx.createLinearGradient(0, yM, 0, yM + 0.09 * S);
  mg.addColorStop(0, tn.sheet); mg.addColorStop(1, shade(tn.sheet, -0.2));
  ctx.fillStyle = mg; ctx.beginPath(); ctx.roundRect(x0 + 0.01 * S, yM - 0.01 * S, BW - 0.02 * S, 0.1 * S, 0.03 * S); ctx.fill();
  ctx.fillStyle = shade(tn.wood, -0.05); ctx.fillRect(x0, yM + 0.08 * S, BW, 0.05 * S);
  ctx.fillStyle = shade(tn.wood, 0.14); ctx.fillRect(x0, yM + 0.08 * S, BW, 0.007 * S);

  // the pillow, with a dent where a head goes
  ctx.save();
  ctx.translate(x0 + 0.125 * S, yM - 0.055 * S); ctx.rotate(-0.12);
  const pl = ctx.createLinearGradient(0, -0.08 * S, 0, 0.08 * S);
  pl.addColorStop(0, shade(tn.pillow, 0.12)); pl.addColorStop(1, shade(tn.pillow, -0.22));
  ctx.fillStyle = pl;
  ctx.beginPath();
  ctx.moveTo(-0.115 * S, -0.06 * S); ctx.quadraticCurveTo(0, -0.105 * S, 0.115 * S, -0.055 * S);
  ctx.quadraticCurveTo(0.135 * S, 0, 0.112 * S, 0.06 * S); ctx.quadraticCurveTo(0, 0.085 * S, -0.112 * S, 0.06 * S);
  ctx.quadraticCurveTo(-0.135 * S, 0, -0.115 * S, -0.06 * S); ctx.fill();
  ctx.strokeStyle = 'rgba(40, 40, 90, 0.12)'; ctx.lineWidth = 0.004 * S; ctx.lineCap = 'round';
  for (const d of [-1, 1]) { ctx.beginPath(); ctx.moveTo(d * 0.1 * S, -0.045 * S); ctx.quadraticCurveTo(d * 0.08 * S, -0.03 * S, d * 0.075 * S, -0.008 * S); ctx.stroke(); }
  ctx.restore();

  if (!sit) drawRabbit(ctx, x0 + 0.292 * S, yM - 0.125 * S, 0.0046 * S, tn);

  // the outline of the blanket: over him, up at the feet, breathing with him
  const L = x0 + 0.03 * S, R = x0 + BW + 0.012 * S, hem = yM + 0.112 * S;
  const bump = (u: number, at: number, wide: number): number => Math.exp(-(((u - at) / wide) ** 2));
  const breath = sit ? 0 : Math.sin(t * (o.who === 'sleep' ? 1.3 : 2 + o.worry)) * 0.004;
  const topAt = (u: number): number => yM - S * (sit
    ? 0.03 + 0.03 * bump(u, 0.42, 0.24) + 0.035 * bump(u, 0.88, 0.09)
    : 0.052 + (0.045 + breath) * bump(u, 0.5, 0.2) + 0.042 * bump(u, 0.88, 0.09) - 0.02 * bump(u, 1, 0.05));
  const at = (u: number, v: number): [number, number] => {
    const y0 = topAt(u), y1 = hem + Math.sin(u * 19) * 0.006 * S;
    return [L + (R - L) * u, y0 + (y1 - y0) * v];
  };

  const headAt = (): { x: number; y: number } => {
    // a scared Suri shivers a little; a tucked-in one does not
    const shake = o.who === 'hide' ? Math.sin(t * 19) * 0.0013 * S : 0;
    return { x: b.head.x + shake, y: topAt((b.head.x - L) / (R - L)) - (10.2 - 9.8 * o.tuck) * s };
  };
  if (sit) drawSuriSitting(ctx, b.sit.x, b.sit.y, 0.0052 * S, o, o.air);
  else {
    const hd = headAt();
    ctx.fillStyle = 'rgba(20, 20, 60, 0.2)'; ctx.beginPath(); ctx.ellipse(hd.x + 1.5 * s, hd.y + 1.5 * s, 14.5 * s, 12.5 * s, 0, 0, TAU); ctx.fill();
    drawSuriHead(ctx, hd.x, hd.y, s, { ...o, shut: o.who === 'sleep' || o.shut });
  }

  // the quilt: patches that follow the outline, stitched together
  const outline = (): void => {
    ctx.beginPath();
    for (let i = 0; i <= 28; i++) ctx.lineTo(...at(i / 28, 0));
    for (let i = 28; i >= 0; i--) ctx.lineTo(...at(i / 28, 1));
    ctx.closePath();
  };
  ctx.save();
  outline(); ctx.fillStyle = tn.blanket; ctx.fill(); ctx.clip();
  const cols = [tn.blanket, mix(tn.blanket, tn.curtain, 0.55), mix(tn.blanket, tn.sheet, 0.3), shade(tn.blanket, -0.14)];
  const C = 8, W = 3;
  for (let i = 0; i < C; i++) for (let j = 0; j < W; j++) {
    ctx.fillStyle = cols[(i * 3 + j * 5) % 4];
    ctx.beginPath();
    for (let q = 0; q <= 4; q++) ctx.lineTo(...at((i + q / 4) / C, j / W));
    for (let q = 4; q >= 0; q--) ctx.lineTo(...at((i + q / 4) / C, (j + 1) / W));
    ctx.closePath(); ctx.fill();
    if ((i + j) % 2 === 0) {
      const [mx, my] = at((i + 0.5) / C, (j + 0.5) / W);
      ctx.fillStyle = hexA(tn.sheet, 0.34);
      if ((i + j) % 4 === 0) star(ctx, mx, my, 0.014 * S); else moonShape(ctx, mx, my, 0.012 * S);
    }
  }
  ctx.strokeStyle = hexA(tn.sheet, 0.36); ctx.lineWidth = Math.max(0.6, 0.0028 * S); ctx.setLineDash([0.008 * S, 0.006 * S]);
  for (let i = 1; i < C; i++) { ctx.beginPath(); ctx.moveTo(...at(i / C, 0)); ctx.lineTo(...at(i / C, 1)); ctx.stroke(); }
  for (let j = 1; j < W; j++) { ctx.beginPath(); for (let q = 0; q <= 28; q++) ctx.lineTo(...at(q / 28, j / W)); ctx.stroke(); }
  ctx.setLineDash([]);
  // it is lit from above and falls over the side of the bed
  const g = ctx.createLinearGradient(0, yM - 0.12 * S, 0, hem);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.2)'); g.addColorStop(0.4, 'rgba(255, 255, 255, 0)'); g.addColorStop(0.55, 'rgba(10, 10, 50, 0.06)'); g.addColorStop(1, 'rgba(10, 10, 50, 0.34)');
  ctx.fillStyle = g; ctx.fillRect(L, yM - 0.2 * S, R - L, 0.4 * S);
  ctx.strokeStyle = 'rgba(10, 10, 50, 0.13)'; ctx.lineWidth = 0.012 * S; ctx.lineCap = 'round';
  for (const u of [0.3, 0.47, 0.66, 0.8]) { const [ax, ay] = at(u, 0.25), [cx, cy] = at(u + 0.035, 1); ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(ax + 0.022 * S, (ay + cy) / 2, cx, cy); ctx.stroke(); }
  ctx.restore();

  // the sheet, turned down over the edge near his face
  const upto = sit ? 0.16 : 0.44;
  ctx.fillStyle = tn.sheet;
  ctx.beginPath();
  for (let i = 0; i <= 14; i++) { const [px, py] = at((i / 14) * upto, 0); ctx.lineTo(px, py - 0.005 * S); }
  for (let i = 14; i >= 0; i--) { const [px, py] = at((i / 14) * upto, 0); ctx.lineTo(px, py + (0.024 + 0.004 * Math.sin(i * 1.3)) * S); }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(20, 20, 70, 0.16)'; ctx.lineWidth = 0.004 * S;
  ctx.beginPath(); for (let i = 0; i <= 14; i++) { const [px, py] = at((i / 14) * upto, 0); ctx.lineTo(px, py + (0.026 + 0.004 * Math.sin(i * 1.3)) * S); } ctx.stroke();

  // his paws over the edge, holding on tighter the more he needs to; asleep they have let go
  if (!sit && o.who !== 'sleep') {
    const c = coat(o.light ?? 1), hd = headAt();
    for (const d of [-1, 1]) {
      const px = hd.x + d * (10.2 - 1.6 * o.worry) * s, py = topAt((px - L) / (R - L)) + (d > 0 ? 2.2 : 0.8) * s;
      ctx.fillStyle = c.furD; ctx.beginPath(); ctx.ellipse(px, py, 3.7 * s, 3 * s, d * 0.2, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(50, 30, 20, 0.35)'; ctx.lineWidth = 0.6 * s; ctx.lineCap = 'round';
      for (const k of [-1.2, 0.1, 1.4]) { ctx.beginPath(); ctx.moveTo(px + k * s, py + 0.5 * s); ctx.lineTo(px + k * s, py + 2.2 * s); ctx.stroke(); }
    }
  }
}

/**
 * The tight feeling in his tummy, as a knot of light: small loops wound close together when he is
 * scared, fewer and wider as it lets go. A feeling has no outline, so it glows rather than being a thing.
 */
export function drawKnot(ctx: Ctx, x: number, y: number, r: number, tight: number, t: number): void {
  if (tight < 0.05) return;
  drawGlow(ctx, x, y, r * 2.4, '#ffcf7a', 0.3 * tight);
  const loops = 2 + 5 * tight, pulse = 1 + 0.06 * Math.sin(t * (2 + 3 * tight));
  ctx.strokeStyle = `rgba(255, 214, 134, ${0.3 + 0.55 * tight})`; ctx.lineWidth = Math.max(1.2, r * 0.13); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 90; i++) {
    const a = (i / 90) * TAU * loops, q = i / 90, rr = r * pulse * (0.35 + 0.65 * Math.abs(Math.sin(a * 0.31 + 0.6)));
    ctx.lineTo(x + Math.cos(a + t * 0.12) * rr * (1 - 0.15 * q), y + Math.sin(a * 1.13) * rr * 0.8);
  }
  ctx.stroke();
}

// ---------------------------------------------------------------- the nightstand, lamp and night lights

export function nightstandTop(x: number, feetY: number, S: number): { x: number; y: number; w: number } {
  return { x, y: feetY - 0.2 * S, w: 0.17 * S };
}

export function drawNightstand(ctx: Ctx, x: number, feetY: number, S: number, tn: Tones): void {
  const t = nightstandTop(x, feetY, S);
  drawFoot(ctx, x, feetY, 0.15 * S, 0.4);
  const g = ctx.createLinearGradient(t.x - t.w / 2, t.y, t.x + t.w / 2, feetY);
  g.addColorStop(0, shade(tn.wood, 0.12)); g.addColorStop(1, shade(tn.wood, -0.24));
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(t.x - t.w / 2, t.y, t.w, 0.2 * S, 0.012 * S); ctx.fill();
  ctx.strokeStyle = 'rgba(10, 8, 30, 0.16)'; ctx.lineWidth = 0.004 * S;
  ctx.beginPath(); ctx.roundRect(t.x - t.w * 0.4, t.y + 0.07 * S, t.w * 0.8, 0.105 * S, 0.008 * S); ctx.stroke();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)'; ctx.fillRect(t.x - t.w / 2 + 0.012 * S, t.y + 0.05 * S, t.w - 0.024 * S, 0.005 * S);
  ctx.fillStyle = shade(tn.wood, 0.25);
  ctx.beginPath(); ctx.arc(t.x, t.y + 0.1 * S, 0.008 * S, 0, TAU); ctx.fill();
  ctx.fillStyle = shade(tn.wood, 0.12); ctx.fillRect(t.x - t.w / 2 - 0.008 * S, t.y - 0.008 * S, t.w + 0.016 * S, 0.012 * S);
}

/** The bedside lamp, sitting on its table with its foot at (x, y). Returns the middle of the shade. */
export function drawLamp(ctx: Ctx, x: number, y: number, S: number, on: number, tn: Tones): { x: number; y: number } {
  ctx.fillStyle = shade(tn.wood, 0.1);
  ctx.beginPath(); ctx.ellipse(x, y - 0.006 * S, 0.028 * S, 0.01 * S, 0, 0, TAU); ctx.fill();
  ctx.fillRect(x - 0.005 * S, y - 0.07 * S, 0.01 * S, 0.065 * S);
  const sy = y - 0.15 * S;
  const g = ctx.createLinearGradient(x - 0.055 * S, sy, x + 0.055 * S, sy + 0.05 * S);
  g.addColorStop(0, mix('#a58f86', '#fff3bd', on)); g.addColorStop(1, mix('#75646f', '#ffd98a', on));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - 0.03 * S, sy); ctx.quadraticCurveTo(x, sy - 0.008 * S, x + 0.03 * S, sy); ctx.lineTo(x + 0.055 * S, sy + 0.085 * S);
  ctx.quadraticCurveTo(x, sy + 0.1 * S, x - 0.055 * S, sy + 0.085 * S);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = mix('#8d7a7c', '#fffbe6', on); ctx.lineWidth = 0.006 * S;
  ctx.beginPath(); ctx.moveTo(x - 0.054 * S, sy + 0.082 * S); ctx.quadraticCurveTo(x, sy + 0.097 * S, x + 0.054 * S, sy + 0.082 * S); ctx.stroke();
  return { x, y: sy + 0.04 * S };
}

/** A small night light: a low dome on a base. With `on` it glows in its own colour. */
export function drawNightLight(ctx: Ctx, x: number, y: number, size: number, colour: string, on: number): void {
  if (on > 0.01) drawGlow(ctx, x, y - size * 0.4, size * 4.2, colour, 0.55 * on);
  ctx.fillStyle = '#d9d2c4';
  ctx.beginPath(); ctx.roundRect(x - size * 0.5, y - size * 0.18, size, size * 0.18, size * 0.05); ctx.fill();
  ctx.fillStyle = mix(shade(colour, -0.45), colour, 0.25 + 0.75 * on);
  ctx.beginPath(); ctx.arc(x, y - size * 0.18, size * 0.42, Math.PI, TAU); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hexA('#ffffff', 0.25 + 0.3 * on);
  ctx.beginPath(); ctx.ellipse(x - size * 0.15, y - size * 0.42, size * 0.1, size * 0.05, -0.5, 0, TAU); ctx.fill();
}

// ---------------------------------------------------------------- the window

export interface Rect { x: number; y: number; w: number; h: number }

export function windowRect(x: number, feetY: number, S: number): Rect {
  return { x: x - 0.17 * S, y: feetY - 0.78 * S, w: 0.34 * S, h: 0.46 * S };
}

/**
 * A sash window with a curtain either side. `open` is 0 (shut) to 1 (pushed up as far as it goes):
 * the lower pane slides up, the gap shows the night, and the right curtain moves with the wind. The
 * wind is drawn as a few soft curved lines slipping in through the gap, never as anything with a
 * shape to it.
 */
export function drawWindow(ctx: Ctx, x: number, feetY: number, S: number, open: number, tn: Tones, t: number): void {
  const r = windowRect(x, feetY, S);
  const sky = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  sky.addColorStop(0, '#101a44'); sky.addColorStop(1, '#4a5a9c');
  drawGlow(ctx, x, r.y + r.h * 0.45, 0.62 * S, '#a9bdff', 0.22);
  ctx.fillStyle = sky; ctx.fillRect(r.x, r.y, r.w, r.h);
  ctx.save();
  ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
  const mx = r.x + r.w * 0.34, my = r.y + r.h * 0.26;
  drawGlow(ctx, mx, my, r.w * 0.5, '#fff3c8', 0.5);
  ctx.fillStyle = '#fbf3d2'; ctx.beginPath(); ctx.arc(mx, my, r.w * 0.12, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(214, 200, 150, 0.4)';
  ctx.beginPath(); ctx.arc(mx - r.w * 0.04, my - r.w * 0.02, r.w * 0.025, 0, TAU); ctx.arc(mx + r.w * 0.04, my + r.w * 0.04, r.w * 0.035, 0, TAU); ctx.fill();
  // a cloud drifting past, hills, and a round tree that moves with the wind while there is any
  ctx.fillStyle = 'rgba(190, 204, 250, 0.2)';
  const clx = r.x + ((t * 0.012 + 0.55) % 1.6 - 0.3) * r.w;
  ctx.beginPath(); ctx.ellipse(clx, r.y + r.h * 0.4, r.w * 0.22, r.h * 0.03, 0, 0, TAU); ctx.ellipse(clx + r.w * 0.08, r.y + r.h * 0.375, r.w * 0.11, r.h * 0.035, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#2c3a72'; ctx.beginPath(); ctx.ellipse(r.x + r.w * 0.2, r.y + r.h * 1.02, r.w * 0.7, r.h * 0.24, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#222e5e'; ctx.beginPath(); ctx.ellipse(r.x + r.w * 0.95, r.y + r.h * 1.06, r.w * 0.7, r.h * 0.24, 0, 0, TAU); ctx.fill();
  const sway = Math.sin(t * 1.7) * r.w * (0.006 + 0.03 * open);
  ctx.fillStyle = '#1a2450';
  ctx.beginPath(); ctx.moveTo(r.x + r.w * 0.79, r.y + r.h); ctx.quadraticCurveTo(r.x + r.w * 0.81, r.y + r.h * 0.8, r.x + r.w * 0.8 + sway, r.y + r.h * 0.7); ctx.lineTo(r.x + r.w * 0.83 + sway, r.y + r.h * 0.7); ctx.lineTo(r.x + r.w * 0.86, r.y + r.h); ctx.fill();
  ctx.beginPath(); ctx.arc(r.x + r.w * 0.8 + sway, r.y + r.h * 0.62, r.w * 0.14, 0, TAU); ctx.arc(r.x + r.w * 0.92 + sway * 1.2, r.y + r.h * 0.68, r.w * 0.11, 0, TAU); ctx.arc(r.x + r.w * 0.7 + sway, r.y + r.h * 0.69, r.w * 0.1, 0, TAU); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 7; i++) {
    ctx.globalAlpha = 0.4 + 0.5 * Math.abs(Math.sin(t * 1.3 + i * 1.9));
    ctx.fillRect(r.x + ((i * 0.37 + 0.11) % 1) * r.w, r.y + ((i * 0.61 + 0.07) % 1) * r.h * 0.6, 2, 2);
  }
  ctx.globalAlpha = 1;
  // the lower sash, slid up by `open`
  const lift = open * r.h * 0.16;
  const sy = r.y + r.h * 0.5 - lift;
  ctx.fillStyle = 'rgba(190, 210, 255, 0.14)'; ctx.fillRect(r.x, sy, r.w, r.h * 0.5);
  const fw = 0.018 * S;
  ctx.strokeStyle = tn.frame; ctx.lineWidth = fw;
  ctx.strokeRect(r.x, r.y, r.w, r.h);
  ctx.beginPath(); ctx.moveTo(r.x, sy); ctx.lineTo(r.x + r.w, sy); ctx.moveTo(r.x + r.w / 2, r.y); ctx.lineTo(r.x + r.w / 2, r.y + r.h - lift * 0.0); ctx.stroke();
  // a small handle on the sash to take hold of
  ctx.fillStyle = tn.frame;
  ctx.beginPath(); ctx.roundRect(r.x + r.w * 0.38, sy + r.h * 0.44 - 0.0, r.w * 0.24, 0.016 * S, 0.008 * S); ctx.fill();
  // the sill
  ctx.fillStyle = shade(tn.wood, 0.1);
  ctx.fillRect(r.x - 0.03 * S, r.y + r.h, r.w + 0.06 * S, 0.022 * S);
  ctx.fillStyle = 'rgba(8, 8, 30, 0.2)'; ctx.fillRect(r.x - 0.02 * S, r.y + r.h + 0.022 * S, r.w + 0.04 * S, 0.01 * S);
  // the wind: a few lines slipping in through the gap
  if (open > 0.05) {
    ctx.strokeStyle = `rgba(220, 230, 255, ${0.35 * Math.min(1, open * 2)})`; ctx.lineWidth = 0.008 * S; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.45 + i / 3) % 1;
      const yy = r.y + r.h - 0.02 * S - i * 0.03 * S;
      const xx = r.x - 0.08 * S + k * (r.w + 0.12 * S);
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.bezierCurveTo(xx + 0.03 * S, yy - 0.02 * S, xx + 0.05 * S, yy + 0.02 * S, xx + 0.09 * S, yy); ctx.stroke();
    }
  }
  // the curtains; the right one is moved by the wind while the window is open
  const billow = open * Math.sin(t * 1.7) * 0.03 * S + open * 0.018 * S;
  const rod = r.y - 0.03 * S;
  ctx.strokeStyle = shade(tn.wood, 0.2); ctx.lineWidth = 0.008 * S;
  ctx.beginPath(); ctx.moveTo(r.x - 0.07 * S, rod); ctx.lineTo(r.x + r.w + 0.07 * S, rod); ctx.stroke();
  const hem = r.y + r.h + 0.08 * S;
  for (const side of [-1, 1]) {
    const outer = side < 0 ? r.x - 0.05 * S : r.x + r.w + 0.05 * S;
    const inner = side < 0 ? r.x + 0.06 * S : r.x + r.w - 0.06 * S;
    const sway = side > 0 ? billow : 0;
    const cg = ctx.createLinearGradient(outer, 0, inner, 0);
    for (let i = 0; i <= 8; i++) cg.addColorStop(i / 8, shade(tn.curtain, i % 2 ? 0.13 : -0.17));
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(outer, rod);
    ctx.lineTo(inner, rod);
    ctx.bezierCurveTo(inner - sway, r.y + r.h * 0.4, inner - sway * 2, r.y + r.h * 0.8, inner - sway * 1.4, hem);
    ctx.lineTo(outer, hem);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)'; ctx.lineWidth = 0.007 * S;
    for (let i = 1; i < 4; i++) {
      const fx = outer + (inner - outer) * (i / 4);
      ctx.beginPath(); ctx.moveTo(fx, rod); ctx.lineTo(fx - sway * 1.2 * (i / 4), hem); ctx.stroke();
    }
  }
}

// ---------------------------------------------------------------- the chair, the coat and its shadow

export function chairSpot(x: number, feetY: number, S: number): { x: number; y: number } {
  // the middle of the chair and coat, which is where the child looks for it
  return { x, y: feetY - 0.26 * S };
}

/**
 * The coat as one outline, in units of its own height with the origin at the top of the hood: a
 * hood, shoulders, a body, and two sleeves hanging. Used for the coat and for its shadow, so the
 * shadow is always the coat's.
 */
function coatPath(ctx: Ctx): void {
  ctx.beginPath();
  ctx.ellipse(0, 0.09, 0.19, 0.13, 0, 0, TAU);
  ctx.moveTo(-0.17, 0.14);
  ctx.quadraticCurveTo(0, 0.24, 0.17, 0.14);
  ctx.lineTo(0.27, 0.22); ctx.lineTo(0.3, 1); ctx.lineTo(-0.3, 1); ctx.lineTo(-0.27, 0.22);
  ctx.closePath();
}

function sleeves(ctx: Ctx, out: number, up: number): void {
  ctx.lineCap = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 0.26, 0.26);
    ctx.lineTo(s * (0.34 + 0.45 * out), 0.82 - 0.72 * up);
    ctx.stroke();
  }
}

/** A plain wooden chair with a coat hung on the back of it, standing on the floor at `feetY`. */
export function drawChair(ctx: Ctx, x: number, feetY: number, S: number, tn: Tones): void {
  drawFoot(ctx, x, feetY, 0.17 * S, 0.4);
  ctx.fillStyle = tn.wood; ctx.strokeStyle = tn.wood;
  const seatY = feetY - 0.17 * S, hw = 0.1 * S;
  for (const dx of [-hw, hw]) {
    ctx.fillRect(x + dx - 0.007 * S, seatY, 0.014 * S, 0.17 * S);
    ctx.fillRect(x + dx - 0.007 * S, feetY - 0.38 * S, 0.014 * S, 0.21 * S);
  }
  ctx.fillRect(x - hw, feetY - 0.385 * S, hw * 2, 0.03 * S);
  for (const k of [-0.5, 0, 0.5]) ctx.fillRect(x + k * hw - 0.004 * S, feetY - 0.35 * S, 0.008 * S, 0.17 * S);
  ctx.fillStyle = shade(tn.wood, 0.1);
  ctx.beginPath(); ctx.roundRect(x - hw - 0.012 * S, seatY - 0.005 * S, hw * 2 + 0.024 * S, 0.028 * S, 0.008 * S); ctx.fill();
  // the coat, over the back, with its hood above it
  drawCoat(ctx, x, feetY - 0.42 * S, 0.3 * S, tn.coat);
}

export function drawCoat(ctx: Ctx, x: number, topY: number, sz: number, colour: string): void {
  ctx.save();
  ctx.translate(x, topY); ctx.scale(sz, sz);
  const g = ctx.createLinearGradient(-0.35, 0, 0.35, 0.5);
  g.addColorStop(0, shade(colour, 0.16)); g.addColorStop(0.6, colour); g.addColorStop(1, shade(colour, -0.2));
  ctx.fillStyle = g;
  coatPath(ctx); ctx.fill();
  ctx.lineWidth = 0.17; ctx.strokeStyle = shade(colour, -0.3); sleeves(ctx, 0, 0);
  ctx.lineWidth = 0.15; ctx.strokeStyle = shade(colour, 0.02); sleeves(ctx, 0, 0);
  // cuffs, the lining of the hood, pockets, and toggles down the front
  ctx.lineWidth = 0.15; ctx.strokeStyle = shade(colour, 0.28); ctx.lineCap = 'butt';
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 0.332, 0.76); ctx.lineTo(s * 0.34, 0.82); ctx.stroke(); }
  ctx.fillStyle = shade(colour, -0.35); ctx.beginPath(); ctx.ellipse(0, 0.12, 0.12, 0.075, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = shade(colour, 0.2); ctx.beginPath(); ctx.ellipse(0, 0.135, 0.09, 0.045, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = shade(colour, -0.25);
  ctx.fillRect(-0.004, 0.25, 0.008, 0.75);
  ctx.strokeStyle = shade(colour, -0.28); ctx.lineWidth = 0.012;
  for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(s * 0.145 - 0.07, 0.66, 0.14, 0.15, 0.02); ctx.stroke(); }
  for (let i = 0; i < 4; i++) { ctx.fillStyle = '#e6cf9a'; ctx.beginPath(); ctx.roundRect(-0.035, 0.31 + i * 0.13, 0.07, 0.022, 0.011); ctx.fill(); }
  ctx.restore();
}

/**
 * The shadow of the coat on the wall. `scare` 1 is the shape in the dark: too tall, the sleeves
 * thrown out like arms, soft at the edges. `scare` 0 is what it really is: the coat's own outline,
 * and the back of the chair under it. There are no eyes and nothing in it moves by itself; it is
 * unsettling only because it is big and unexplained.
 */
export function drawCoatShadow(ctx: Ctx, x: number, topY: number, sz: number, scare: number, alpha: number): void {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.translate(x, topY);
  ctx.scale(sz * (1 + 0.25 * scare), sz * (1 + 0.55 * scare));
  const c = `rgba(8, 10, 30, ${alpha})`;
  ctx.fillStyle = c; ctx.strokeStyle = c;
  ctx.shadowColor = c; ctx.shadowBlur = sz * (0.03 + 0.05 * scare);
  coatPath(ctx); ctx.fill();
  ctx.lineWidth = 0.15; sleeves(ctx, scare, scare);
  if (scare < 1) {
    // the back of the chair, as a real shadow of it would be, fading as the shape grows
    ctx.globalAlpha = 1 - scare;
    ctx.lineWidth = 0.03;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(s * 0.33, 0.6); ctx.lineTo(s * 0.33, 1.25); ctx.stroke(); }
    ctx.fillRect(-0.33, 0.58, 0.66, 0.06);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- breathing

/**
 * The circle that grows and shrinks. `k` is 0 (smallest) to 1 (biggest). The outer ring always
 * shows how big it will get, so a child can see the end of the in-breath coming; it lights up while a
 * finger is on the circle.
 */
export function drawBreathCircle(ctx: Ctx, x: number, y: number, rMin: number, rMax: number, k: number, held: boolean, t: number): void {
  const r = rMin + (rMax - rMin) * k;
  drawGlow(ctx, x, y, r * 2, '#9fb4ff', 0.35 + 0.2 * k);
  ctx.strokeStyle = held ? 'rgba(255, 255, 255, 0.8)' : 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = Math.max(2, rMax * 0.03); ctx.setLineDash([rMax * 0.08, rMax * 0.07]);
  ctx.beginPath(); ctx.arc(x, y, rMax * 1.08, t * 0.08, TAU + t * 0.08); ctx.stroke();
  ctx.setLineDash([]);
  const g = ctx.createRadialGradient(x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r);
  g.addColorStop(0, '#e4ecff'); g.addColorStop(0.6, '#a9bbff'); g.addColorStop(1, '#7f93e6');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.strokeStyle = held ? '#ffffff' : 'rgba(255, 255, 255, 0.55)'; ctx.lineWidth = Math.max(2, rMax * 0.04);
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
}

/** Three little moons in a row, one filled for each slow breath done. */
export function drawBreathCount(ctx: Ctx, x: number, y: number, r: number, done: number, total: number): void {
  for (let i = 0; i < total; i++) {
    const cx = x + (i - (total - 1) / 2) * r * 2.8;
    ctx.fillStyle = i < done ? '#fff3b0' : 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath(); ctx.arc(cx, y, r, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(cx, y, r, 0, TAU); ctx.stroke();
  }
}
