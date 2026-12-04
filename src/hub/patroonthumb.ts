/**
 * The hub card for Patroontrein: a small blue engine pulling four wagons that carry red, blue,
 * red, blue, and then one empty wagon with a dashed edge, on rails over a meadow sky. Self
 * contained, like the other thumbnails, so the home page pulls in no game code for a stamp.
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

export function drawPatroonThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#bfe6fb'); sky.addColorStop(0.6, '#e4f6f0'); sky.addColorStop(1, '#cdeeb8');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  const s = Math.min(w / 7.2, h / 3.2);
  const y = h / 2 - s * 0.55, x0 = (w - s * 6.4) / 2;
  ctx.fillStyle = '#9ed17f'; ctx.fillRect(0, y + s * 1.2, w, h);
  ctx.fillStyle = '#6d7480'; ctx.fillRect(0, y + s * 1.12, w, Math.max(1.5, s * 0.06));
  const cols = ['#e4524b', '#3b78d8', '#e4524b', '#3b78d8'];
  for (let i = 0; i < 5; i++) {
    const x = x0 + i * s * 1.1;
    ctx.fillStyle = '#fff6df';
    ctx.beginPath(); ctx.roundRect(x, y, s, s * 0.9, s * 0.12); ctx.fill();
    if (i < 4) {
      ctx.fillStyle = cols[i]; ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1;
      if (i % 2) { ctx.beginPath(); ctx.arc(x + s / 2, y + s * 0.45, s * 0.27, 0, TAU); ctx.fill(); }
      else { ctx.beginPath(); ctx.roundRect(x + s * 0.24, y + s * 0.19, s * 0.52, s * 0.52, s * 0.08); ctx.fill(); }
    } else {
      ctx.setLineDash([3, 2]); ctx.strokeStyle = 'rgba(123,79,176,0.85)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(x + s * 0.14, y + s * 0.14, s * 0.72, s * 0.62, s * 0.08); ctx.stroke(); ctx.setLineDash([]);
    }
    ctx.fillStyle = '#4a4f5c';
    for (const dx of [0.24, 0.76]) { ctx.beginPath(); ctx.arc(x + s * dx, y + s * 0.95, s * 0.13, 0, TAU); ctx.fill(); }
  }
  // the engine
  const ex = x0 + 5 * s * 1.1;
  ctx.fillStyle = '#3b78d8'; ctx.beginPath(); ctx.roundRect(ex + s * 0.3, y + s * 0.2, s * 0.85, s * 0.7, s * 0.1); ctx.fill();
  ctx.fillStyle = '#25508f'; ctx.beginPath(); ctx.roundRect(ex, y, s * 0.45, s * 0.9, s * 0.08); ctx.fill();
  ctx.fillStyle = '#2b2140'; ctx.fillRect(ex + s * 0.85, y - s * 0.12, s * 0.2, s * 0.3);
  ctx.fillStyle = '#4a4f5c';
  for (const dx of [0.2, 0.62, 0.95]) { ctx.beginPath(); ctx.arc(ex + s * dx, y + s * 0.95, s * 0.13, 0, TAU); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  for (const [dx, dy, r] of [[0.95, -0.3, 0.13], [1.12, -0.55, 0.17]]) { ctx.beginPath(); ctx.arc(ex + s * dx, y + s * dy, s * r, 0, TAU); ctx.fill(); }
}
