/**
 * The hub card for Zoek de twee: green felt, a row of blue card backs, and two cards turned up
 * that are the same apple, with a small heart between them. Self contained, like the other
 * thumbnails, so the home page pulls in no game code for a stamp.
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

function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, up: boolean, tilt: number): void {
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2); ctx.rotate(tilt);
  ctx.shadowColor = 'rgba(20,50,30,0.3)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
  ctx.fillStyle = up ? '#fffaf0' : '#4f8fd8';
  ctx.beginPath(); ctx.roundRect(-w / 2, -h / 2, w, h, w * 0.14); ctx.fill();
  ctx.shadowColor = 'transparent';
  if (up) {
    // an apple
    const r = w * 0.2;
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = Math.max(1, w * 0.05);
    ctx.beginPath(); ctx.moveTo(0, -r * 0.9); ctx.lineTo(r * 0.2, -r * 1.5); ctx.stroke();
    ctx.fillStyle = '#5fb84e'; ctx.beginPath(); ctx.ellipse(r * 0.55, -r * 1.3, r * 0.4, r * 0.18, -0.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#e4463d';
    ctx.beginPath(); ctx.ellipse(-r * 0.4, 0, r * 0.85, r, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(r * 0.4, 0, r * 0.85, r, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(-r * 0.6, -r * 0.35, r * 0.2, r * 0.32, 0.4, 0, TAU); ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = Math.max(1, w * 0.04);
    ctx.beginPath(); ctx.roundRect(-w / 2 + w * 0.1, -h / 2 + w * 0.1, w * 0.8, h - w * 0.2, w * 0.08); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(0, 0, w * 0.09, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

export function drawMemoryThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const g = ctx.createRadialGradient(w / 2, h * 0.45, h * 0.1, w / 2, h / 2, w * 0.8);
  g.addColorStop(0, '#9ed99a'); g.addColorStop(1, '#5aa96a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  const cw = Math.min(w * 0.17, h * 0.3), ch = cw * 1.25;
  const gap = cw * 0.22;
  const x0 = (w - (4 * cw + 3 * gap)) / 2;
  // the back row
  for (let i = 0; i < 4; i++) card(ctx, x0 + i * (cw + gap), h * 0.1, cw, ch, false, 0);
  // the pair, hugging, in front
  const py = h * 0.1 + ch + gap * 0.8;
  card(ctx, w / 2 - cw * 1.05, py, cw, ch, true, -0.12);
  card(ctx, w / 2 + cw * 0.05, py, cw, ch, true, 0.12);
  // a small heart above them
  const hx = w / 2, hy = py - gap * 0.1, s = cw * 0.16;
  ctx.fillStyle = '#ff6f8a';
  ctx.beginPath();
  ctx.moveTo(hx, hy + s * 0.9);
  ctx.bezierCurveTo(hx - s * 1.6, hy - s * 0.2, hx - s * 0.6, hy - s * 1.4, hx, hy - s * 0.4);
  ctx.bezierCurveTo(hx + s * 0.6, hy - s * 1.4, hx + s * 1.6, hy - s * 0.2, hx, hy + s * 0.9);
  ctx.fill();
}
