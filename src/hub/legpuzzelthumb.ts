/**
 * The hub card for Legpuzzel: a sunny meadow in a wooden frame, cut into pieces, with one piece
 * lifted out and lying beside its hole. Self contained, like the other thumbnails, so the home
 * page pulls in no game code for a stamp.
 */

const TAU = Math.PI * 2;

// the same few lines as `fit` in thumbs.ts, which does not export it
function fit(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

/** One side of a piece from (x0,y0) to (x1,y1), with a knob bulging to the side `out` (+1 / -1 / 0). */
function side(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, out: number): void {
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  const ux = dx / len, uy = dy / len, nx = -uy * Math.sign(out), ny = ux * Math.sign(out);
  const p = (a: number, o: number): [number, number] => [x0 + ux * a * len + nx * o * len, y0 + uy * a * len + ny * o * len];
  if (!out) { ctx.lineTo(x1, y1); return; }
  const pts: Array<[number, number, number, number, number, number]> = [
    [0.30, 0, 0.45, -0.01, 0.44, 0.06], [0.43, 0.10, 0.36, 0.13, 0.38, 0.19], [0.40, 0.30, 0.60, 0.30, 0.62, 0.19],
    [0.64, 0.13, 0.57, 0.10, 0.56, 0.06], [0.55, -0.01, 0.70, 0, 1, 0],
  ];
  for (const [a, b, c, d, e, f] of pts) { const [p1, p2] = p(a, b), [p3, p4] = p(c, d), [p5, p6] = p(e, f); ctx.bezierCurveTo(p1, p2, p3, p4, p5, p6); }
}

function meadow(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, y, 0, y + h * 0.6);
  sky.addColorStop(0, '#6cc4f2'); sky.addColorStop(1, '#dcf3fb');
  ctx.fillStyle = sky; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#ffd94a'; ctx.beginPath(); ctx.arc(x + w * 0.84, y + h * 0.2, h * 0.1, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (const [dx, r] of [[-0.05, 0.07], [0, 0.09], [0.06, 0.07]]) { ctx.beginPath(); ctx.arc(x + w * (0.28 + dx), y + h * 0.2, h * r, 0, TAU); ctx.fill(); }
  const g = ctx.createLinearGradient(0, y + h * 0.55, 0, y + h);
  g.addColorStop(0, '#86d066'); g.addColorStop(1, '#5fb64f');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.moveTo(x, y + h);
  for (let k = 0; k <= 20; k++) ctx.lineTo(x + (w * k) / 20, y + h * 0.58 + Math.sin(k * 0.6) * h * 0.03);
  ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
  // a cow
  const cx = x + w * 0.42, cy = y + h * 0.7, r = h * 0.13;
  ctx.fillStyle = '#4a3a30';
  for (const lx of [-0.7, -0.35, 0.35, 0.7]) ctx.fillRect(cx + lx * r - 1.5, cy + r * 0.3, 3, r * 0.7);
  ctx.fillStyle = '#fbf8f1'; ctx.strokeStyle = 'rgba(40,32,24,0.55)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(cx, cy, r * 1.1, r * 0.6, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2f2b2c';
  ctx.beginPath(); ctx.ellipse(cx - r * 0.55, cy - r * 0.05, r * 0.32, r * 0.24, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + r * 0.3, cy + r * 0.2, r * 0.22, r * 0.16, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fbf8f1';
  ctx.beginPath(); ctx.ellipse(cx + r * 1.15, cy - r * 0.4, r * 0.38, r * 0.42, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#f4b4c4'; ctx.beginPath(); ctx.ellipse(cx + r * 1.2, cy - r * 0.18, r * 0.3, r * 0.2, 0, 0, TAU); ctx.fill();
  // a tree
  ctx.fillStyle = '#8a5a34'; ctx.fillRect(x + w * 0.12 - 2, y + h * 0.45, 4, h * 0.2);
  ctx.fillStyle = '#4caa4c';
  for (const [dx, dy, rr] of [[-0.04, 0.42, 0.1], [0.04, 0.42, 0.1], [0, 0.34, 0.11]]) { ctx.beginPath(); ctx.arc(x + w * (0.12 + dx), y + h * dy, h * rr, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#e8503e';
  for (const [dx, dy] of [[-0.03, 0.4], [0.03, 0.33], [0.05, 0.44]]) { ctx.beginPath(); ctx.arc(x + w * (0.12 + dx), y + h * dy, 1.8, 0, TAU); ctx.fill(); }
}

export function drawJigsawThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#bfe6d6'); bg.addColorStop(1, '#9fd3c4');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

  // the board, in its frame
  const bh = h * 0.72, bw = bh * 4 / 3;
  const bx = w * 0.06, by = (h - bh) / 2;
  const fr = Math.max(3, bh * 0.05);
  ctx.save();
  ctx.shadowColor = 'rgba(30,40,60,0.3)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
  ctx.fillStyle = '#d99c5c';
  ctx.beginPath(); ctx.roundRect(bx - fr, by - fr, bw + fr * 2, bh + fr * 2, fr * 1.4); ctx.fill();
  ctx.restore();
  meadow(ctx, bx, by, bw, bh);
  // the cut
  const cw = bw / 3, ch = bh / 2;
  const signs = [1, -1, 1, -1, 1, -1, 1];
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.6;
  for (let k = 1; k < 3; k++) for (let r = 0; r < 2; r++) {
    ctx.beginPath(); ctx.moveTo(bx + k * cw, by + r * ch); side(ctx, bx + k * cw, by + r * ch, bx + k * cw, by + (r + 1) * ch, signs[k + r]); ctx.stroke();
  }
  for (let k = 0; k < 3; k++) {
    ctx.beginPath(); ctx.moveTo(bx + k * cw, by + ch); side(ctx, bx + k * cw, by + ch, bx + (k + 1) * cw, by + ch, signs[k + 3]); ctx.stroke();
  }
  // the hole where the top-right piece was, and the piece itself, lifted beside the board
  const hx = bx + 2 * cw, hy = by;
  const piece = (ox: number, oy: number): void => {
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + cw, oy);
    ctx.lineTo(ox + cw, oy + ch);
    side(ctx, ox + cw, oy + ch, ox, oy + ch, -signs[5]);
    side(ctx, ox, oy + ch, ox, oy, -signs[2]);
    ctx.closePath();
  };
  piece(hx, hy);
  ctx.fillStyle = '#fbf3e4'; ctx.fill();
  ctx.strokeStyle = 'rgba(120,70,30,0.5)'; ctx.lineWidth = 1; ctx.stroke();

  const px = w - cw - w * 0.05, py = h * 0.42;
  ctx.save();
  ctx.translate(px + cw / 2, py + ch / 2); ctx.rotate(0.18); ctx.translate(-(px + cw / 2), -(py + ch / 2));
  ctx.save();
  ctx.shadowColor = 'rgba(20,30,50,0.4)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 4;
  piece(px, py); ctx.fillStyle = '#86d066'; ctx.fill();
  ctx.restore();
  piece(px, py);
  ctx.save(); ctx.clip();
  meadow(ctx, px - 2 * cw, py, bw, bh);
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.restore();
}
