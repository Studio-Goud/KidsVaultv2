/**
 * Drawing for the Schuifpuzzel. The pictures themselves are the Legpuzzel's (`paintScene` in
 * `../legpuzzel/paint.ts`, imported, not copied): the same meadow and the same train, now cut
 * into square wooden tiles instead of jigsaw pieces. What is here is the tray, a tile, the mark in
 * a tile's corner, and the pictures on the two buttons that are new.
 */

import { TAU } from '../../util/math';
import { roundRectPath, type Ctx } from '../../render/look';

/**
 * The wooden tray: a frame round the board and a dark bed where the tiles slide. `x`, `y` is the
 * board's corner; the frame stands outside it.
 */
export function paintTray(ctx: Ctx, x: number, y: number, w: number, h: number, frame: number): void {
  ctx.save();
  ctx.shadowColor = 'rgba(30,40,60,0.3)'; ctx.shadowBlur = frame * 1.6; ctx.shadowOffsetY = frame * 0.5;
  const wood = ctx.createLinearGradient(x - frame, y - frame, x + w + frame, y + h + frame);
  wood.addColorStop(0, '#e9b57a'); wood.addColorStop(1, '#c98a4c');
  ctx.fillStyle = wood;
  roundRectPath(ctx, x - frame, y - frame, w + frame * 2, h + frame * 2, frame * 1.2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#8a5a30';
  ctx.fillRect(x, y, w, h);
  const lip = ctx.createLinearGradient(0, y, 0, y + frame);
  lip.addColorStop(0, 'rgba(40,20,5,0.4)'); lip.addColorStop(1, 'rgba(40,20,5,0)');
  ctx.fillStyle = lip; ctx.fillRect(x, y, w, frame);
}

/**
 * One tile: its square of the still picture, rounded a little, with a light edge top-left and a
 * shade bottom-right so it reads as a block of wood that can be pushed. `src` is the picture's
 * cell for this tile, in the picture canvas's own pixels.
 */
export function paintTile(
  ctx: Ctx, picture: HTMLCanvasElement, sx: number, sy: number, sw: number, sh: number,
  x: number, y: number, w: number, h: number,
): void {
  const gap = Math.max(1.5, Math.min(w, h) * 0.025);
  const r = Math.min(w, h) * 0.08;
  const ix = x + gap, iy = y + gap, iw = w - gap * 2, ih = h - gap * 2;
  ctx.save();
  roundRectPath(ctx, ix, iy, iw, ih, r);
  ctx.clip();
  ctx.drawImage(picture, sx, sy, sw, sh, ix - gap, iy - gap, w, h);
  const lw = Math.max(2, Math.min(w, h) * 0.035);
  ctx.lineWidth = lw * 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.moveTo(ix, iy + ih); ctx.lineTo(ix, iy); ctx.lineTo(ix + iw, iy); ctx.stroke();
  ctx.strokeStyle = 'rgba(40,25,10,0.3)';
  ctx.beginPath(); ctx.moveTo(ix + iw, iy); ctx.lineTo(ix + iw, iy + ih); ctx.lineTo(ix, iy + ih); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(60,40,20,0.5)'; ctx.lineWidth = 1;
  roundRectPath(ctx, ix, iy, iw, ih, r); ctx.stroke();
}

/** The mark in a tile's top-left corner: a few dots, or a number, on a small white disc. */
export function paintMark(ctx: Ctx, x: number, y: number, s: number, mark: { dots: number } | { text: string }): void {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.strokeStyle = 'rgba(18,48,71,0.55)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(x, y, s, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#123047';
  if ('text' in mark) {
    ctx.font = `900 ${Math.round(s * 1.25)}px Nunito, system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(mark.text, x, y + s * 0.06);
  } else {
    // dice faces, so a count can be seen without counting
    const d = s * 0.42, r = s * 0.17;
    const at: Record<number, Array<[number, number]>> = {
      1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
      5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
    };
    for (const [dx, dy] of at[mark.dots] ?? at[1]) { ctx.beginPath(); ctx.arc(x + dx * d, y + dy * d, r, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
}

/** The empty square, glowing softly: "something can go here". */
export function paintEmptyGlow(ctx: Ctx, x: number, y: number, w: number, h: number, k: number): void {
  ctx.save();
  const g = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, Math.max(w, h) * 0.7);
  g.addColorStop(0, `rgba(255, 240, 170, ${0.8 * k})`); g.addColorStop(1, 'rgba(255, 236, 150, 0)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = `rgba(255, 216, 107, ${0.9 * k})`; ctx.lineWidth = 3;
  roundRectPath(ctx, x + 4, y + 4, w - 8, h - 8, Math.min(w, h) * 0.1); ctx.stroke();
  ctx.restore();
}

/** Two crossing arrows: "shuffle again". */
export function iconShuffle(ctx: Ctx, x: number, y: number, s: number, colour: string): void {
  ctx.save(); ctx.translate(x, y);
  ctx.strokeStyle = colour; ctx.fillStyle = colour; ctx.lineWidth = s * 0.2; ctx.lineCap = 'round';
  const arrow = (flip: number): void => {
    ctx.beginPath();
    ctx.moveTo(-s, -s * 0.5 * flip);
    ctx.bezierCurveTo(-s * 0.1, -s * 0.5 * flip, s * 0.1, s * 0.5 * flip, s * 0.6, s * 0.5 * flip);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(s * 1.05, s * 0.5 * flip); ctx.lineTo(s * 0.55, s * 0.5 * flip - s * 0.35); ctx.lineTo(s * 0.55, s * 0.5 * flip + s * 0.35); ctx.closePath();
    ctx.fill();
  };
  arrow(1); arrow(-1);
  ctx.restore();
}

/** A tile with a mark in its corner: "show the little marks". */
export function iconMarks(ctx: Ctx, x: number, y: number, s: number, on: boolean): void {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = on ? '#ffd86b' : '#cfe3f0'; ctx.strokeStyle = '#2b3a55'; ctx.lineWidth = s * 0.1;
  roundRectPath(ctx, -s * 0.85, -s * 0.85, s * 1.7, s * 1.7, s * 0.25); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(-s * 0.35, -s * 0.35, s * 0.36, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2b3a55';
  for (const [dx, dy] of [[-0.14, -0.14], [0.14, 0.14]]) { ctx.beginPath(); ctx.arc(-s * 0.35 + dx * s, -s * 0.35 + dy * s, s * 0.08, 0, TAU); ctx.fill(); }
  ctx.restore();
}
