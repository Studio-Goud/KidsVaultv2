/**
 * The hub card for Opruimen: a red box and a blue box on a wooden floor, a red ball dropping into
 * the red one and a blue block waiting beside. Self contained, like the other thumbnails, so the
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

export function drawOpruimenThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#f1cf9a'); bg.addColorStop(1, '#e2b676');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(120,70,20,0.14)'; ctx.lineWidth = 1.5;
  for (let y = h * 0.2; y < h; y += h * 0.25) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  // the two boxes, each marked by its own colour
  const bw = w * 0.34, bh = h * 0.36, by = h * 0.58;
  const box = (x: number, col: string, dark: string): void => {
    ctx.fillStyle = dark; ctx.beginPath(); ctx.roundRect(x, by, bw, bh * 0.5, 4); ctx.fill();
    ctx.fillStyle = '#3a1f12'; ctx.beginPath(); ctx.ellipse(x + bw / 2, by + bh * 0.3, bw * 0.42, bh * 0.2, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, by + bh * 0.3, bw, bh * 0.7, 5); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x + 3, by + bh * 0.36, bw - 6, bh * 0.1);
    ctx.fillStyle = '#fffaf0'; ctx.beginPath(); ctx.arc(x + bw / 2, by + bh * 0.68, bh * 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + bw / 2, by + bh * 0.68, bh * 0.13, 0, TAU); ctx.fill();
  };
  box(w * 0.12, '#e0453a', '#a42f27');
  box(w * 0.54, '#3f7fe0', '#2c5aa6');
  // a red ball on its way into the red box
  const r = h * 0.12, bx = w * 0.29, byy = h * 0.3;
  ctx.fillStyle = 'rgba(80,40,10,0.18)'; ctx.beginPath(); ctx.ellipse(bx, byy + r * 1.7, r * 0.9, r * 0.25, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e0453a'; ctx.strokeStyle = '#7a1f19'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(bx, byy, r, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(bx, byy, r * 0.7, -0.4, 1.9); ctx.stroke();
  // a blue block waiting on the floor
  const k = h * 0.1, kx = w * 0.78, ky = h * 0.34;
  ctx.fillStyle = '#3f7fe0'; ctx.strokeStyle = '#1f3f78'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.roundRect(kx - k, ky - k, k * 2, k * 2, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const [dx, dy] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) { ctx.beginPath(); ctx.arc(kx + dx * k, ky + dy * k, k * 0.14, 0, TAU); ctx.fill(); }
}
