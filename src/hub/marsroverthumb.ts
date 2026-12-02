/**
 * The hub card for Marsrover: a pink sky, an ochre plain, the lander with its flag, a blue stone
 * and the little rover on its way to it, looking where it goes. Self contained, like the other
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

export function drawMarsRoverThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.42);
  sky.addColorStop(0, '#f2a99b'); sky.addColorStop(1, '#fbd9bf');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,246,224,0.8)'; ctx.beginPath(); ctx.arc(w * 0.18, h * 0.16, h * 0.08, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5aa0e0'; ctx.beginPath(); ctx.arc(w * 0.62, h * 0.12, h * 0.03, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e3a37a';
  ctx.beginPath(); ctx.moveTo(0, h * 0.42);
  for (let x = 0; x <= w; x += w / 10) ctx.lineTo(x, h * 0.38 - Math.sin(x * 0.08) * h * 0.03);
  ctx.lineTo(w, h * 0.42); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(0, h * 0.4, 0, h);
  g.addColorStop(0, '#e09a62'); g.addColorStop(1, '#c77a45');
  ctx.fillStyle = g; ctx.fillRect(0, h * 0.4, w, h * 0.6);

  // a rock and a crater on the plain
  ctx.fillStyle = '#a86a4e'; ctx.beginPath(); ctx.ellipse(w * 0.86, h * 0.56, w * 0.07, h * 0.06, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#b9744a'; ctx.beginPath(); ctx.ellipse(w * 0.2, h * 0.86, w * 0.08, h * 0.045, 0, 0, TAU); ctx.fill();

  // the lander: gold body on three legs, and a flag
  const lx = w * 0.2, ly = h * 0.56;
  ctx.strokeStyle = '#8c8f99'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(lx - w * 0.07, ly + h * 0.1); ctx.lineTo(lx - w * 0.03, ly); ctx.moveTo(lx + w * 0.07, ly + h * 0.1); ctx.lineTo(lx + w * 0.03, ly); ctx.stroke();
  ctx.fillStyle = '#e8b64a'; ctx.beginPath(); ctx.roundRect(lx - w * 0.06, ly - h * 0.08, w * 0.12, h * 0.1, 3); ctx.fill();
  ctx.strokeStyle = '#6b6f7a'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(lx + w * 0.03, ly - h * 0.08); ctx.lineTo(lx + w * 0.03, ly - h * 0.2); ctx.stroke();
  ctx.fillStyle = '#ff8a5c'; ctx.beginPath(); ctx.moveTo(lx + w * 0.03, ly - h * 0.2); ctx.lineTo(lx + w * 0.09, ly - h * 0.17); ctx.lineTo(lx + w * 0.03, ly - h * 0.14); ctx.fill();

  // the stone it is going for
  const sx = w * 0.84, sy = h * 0.76, sr = h * 0.07;
  ctx.fillStyle = '#3d8fc2';
  ctx.beginPath(); ctx.moveTo(sx - sr, sy - sr * 0.1); ctx.lineTo(sx - sr * 0.5, sy - sr * 0.8); ctx.lineTo(sx + sr * 0.5, sy - sr * 0.8); ctx.lineTo(sx + sr, sy - sr * 0.1); ctx.lineTo(sx, sy + sr); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4fb3e8';
  ctx.beginPath(); ctx.moveTo(sx - sr * 0.8, sy - sr * 0.12); ctx.lineTo(sx - sr * 0.4, sy - sr * 0.68); ctx.lineTo(sx + sr * 0.4, sy - sr * 0.68); ctx.lineTo(sx + sr * 0.8, sy - sr * 0.12); ctx.lineTo(sx, sy + sr * 0.75); ctx.closePath(); ctx.fill();

  // the rover, side on: six wheels, a cream body, a solar panel and the mast with two eyes
  const rx = w * 0.54, ry = h * 0.74, s = h * 0.3;
  ctx.fillStyle = 'rgba(90,40,20,0.25)'; ctx.beginPath(); ctx.ellipse(rx, ry + s * 0.34, s * 0.75, s * 0.1, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#4c4a55';
  for (const k of [-0.45, 0, 0.45]) { ctx.beginPath(); ctx.arc(rx + k * s, ry + s * 0.22, s * 0.13, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#9a98a6';
  for (const k of [-0.45, 0, 0.45]) { ctx.beginPath(); ctx.arc(rx + k * s, ry + s * 0.22, s * 0.05, 0, TAU); ctx.fill(); }
  ctx.fillStyle = '#f7f1e4'; ctx.beginPath(); ctx.roundRect(rx - s * 0.6, ry - s * 0.12, s * 1.2, s * 0.26, s * 0.08); ctx.fill();
  ctx.fillStyle = '#4a6fb5'; ctx.beginPath(); ctx.roundRect(rx - s * 0.62, ry - s * 0.2, s * 0.7, s * 0.08, 2); ctx.fill();
  ctx.strokeStyle = '#8f8c99'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(rx + s * 0.35, ry - s * 0.12); ctx.lineTo(rx + s * 0.35, ry - s * 0.42); ctx.stroke();
  ctx.fillStyle = '#e9e1d2'; ctx.beginPath(); ctx.roundRect(rx + s * 0.2, ry - s * 0.62, s * 0.36, s * 0.22, s * 0.07); ctx.fill();
  for (const k of [0.3, 0.46]) {
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(rx + k * s, ry - s * 0.51, s * 0.07, 0, TAU); ctx.fill();
    ctx.fillStyle = '#2b2236'; ctx.beginPath(); ctx.arc(rx + k * s + s * 0.025, ry - s * 0.51, s * 0.035, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = '#ff8a5c'; ctx.beginPath(); ctx.arc(rx - s * 0.5, ry - s * 0.34, s * 0.04, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#8f8c99'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(rx - s * 0.5, ry - s * 0.2); ctx.lineTo(rx - s * 0.5, ry - s * 0.32); ctx.stroke();
}
