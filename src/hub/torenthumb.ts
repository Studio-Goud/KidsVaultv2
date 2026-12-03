/**
 * The hub card for Torenbouwer: a tower of toy blocks on the grass with a red roof, a flag at its
 * height, and one block tipping off the side. Self contained, like the other thumbnails, so the
 * home page pulls in no game code for a stamp.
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

function block(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tone: string, edge: string): void {
  ctx.fillStyle = tone; ctx.strokeStyle = edge; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y - h, w, h, Math.min(w, h) * 0.12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(x - w / 2 + 2, y - h + 2, w - 4, h * 0.2);
}

export function drawTorenThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#6ec3f2'); sky.addColorStop(1, '#dff3fb');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#fff4c8'; ctx.beginPath(); ctx.arc(w * 0.12, h * 0.2, h * 0.09, 0, TAU); ctx.fill();
  const gy = h * 0.86;
  ctx.fillStyle = '#6cc35a'; ctx.fillRect(0, gy, w, h - gy);
  ctx.fillStyle = '#9bdc82'; ctx.fillRect(0, gy, w, 2);

  const u = h * 0.15, cx = w * 0.42;
  // the flag line and its flag
  const fy = gy - u * 4.55;
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 3]);
  ctx.beginPath(); ctx.moveTo(0, fy); ctx.lineTo(w, fy); ctx.stroke(); ctx.setLineDash([]);
  const px = w * 0.82;
  ctx.strokeStyle = '#8a5428'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px, gy); ctx.lineTo(px, fy); ctx.stroke();
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath(); ctx.moveTo(px, fy); ctx.lineTo(px + u * 0.8, fy + u * 0.25); ctx.lineTo(px, fy + u * 0.5); ctx.closePath(); ctx.fill();

  // the tower: a yellow beam, a red cube, a green column, a blue cube and an orange roof
  block(ctx, cx, gy, u * 2.6, u * 0.7, '#f2b544', '#9a6a14');
  block(ctx, cx, gy - u * 0.7, u, u, '#e2574c', '#8c2a22');
  block(ctx, cx, gy - u * 1.7, u * 0.9, u * 1.4, '#5bb558', '#2e6b2c');
  block(ctx, cx, gy - u * 3.1, u, u * 0.8, '#4a8fd9', '#22508a');
  ctx.fillStyle = '#e8803a'; ctx.strokeStyle = '#8a4415'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(cx - u * 0.7, gy - u * 3.9); ctx.lineTo(cx, gy - u * 4.6); ctx.lineTo(cx + u * 0.7, gy - u * 3.9); ctx.closePath(); ctx.fill(); ctx.stroke();

  // one cube tipping off the beam, with the dot and its line beside the edge
  ctx.save();
  ctx.translate(cx + u * 1.3, gy - u * 0.7);
  ctx.rotate(0.5);
  block(ctx, u * 0.1, 0, u * 0.9, u * 0.9, '#b07ad9', '#5e3a80');
  ctx.restore();
  ctx.fillStyle = '#d23a3a';
  ctx.beginPath(); ctx.arc(cx + u * 1.55, gy - u * 1.05, 2.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#d23a3a'; ctx.lineWidth = 1; ctx.setLineDash([2, 2]);
  ctx.beginPath(); ctx.moveTo(cx + u * 1.55, gy - u * 1.05); ctx.lineTo(cx + u * 1.55, gy); ctx.stroke(); ctx.setLineDash([]);
}
