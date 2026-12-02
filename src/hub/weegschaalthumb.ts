/**
 * The hub card for Weegschaal: a wooden balance tipped over, a watermelon down on one side and a
 * cherry up on the other. Self contained, like the other thumbnails, so the home page pulls in no
 * game code for a stamp.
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

export function drawWeegschaalThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#fbeccd'); bg.addColorStop(1, '#f2d7a8');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#c98c50'; ctx.fillRect(0, h * 0.86, w, h * 0.14);
  const cx = w / 2, py = h * 0.24, beam = w * 0.3, hang = h * 0.3, a = -0.22;
  // post and base
  ctx.fillStyle = '#8a5428'; ctx.fillRect(cx - w * 0.1, h * 0.82, w * 0.2, h * 0.05);
  ctx.fillStyle = '#9a5f2c'; ctx.fillRect(cx - 3, py, 6, h * 0.6);
  const ends = [-1, 1].map(s => ({ x: cx + Math.cos(a) * beam * s, y: py + Math.sin(a) * beam * s }));
  // strings and pans
  ctx.strokeStyle = '#6b4a2a'; ctx.lineWidth = 1.2;
  const pw = beam * 0.85;
  for (const e of ends) {
    ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x - pw / 2, e.y + hang); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + pw / 2, e.y + hang); ctx.stroke();
  }
  ctx.save(); ctx.translate(cx, py); ctx.rotate(a);
  ctx.fillStyle = '#c4874a'; ctx.beginPath(); ctx.roundRect(-beam - 3, -3, beam * 2 + 6, 6, 3); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#5e3815'; ctx.beginPath(); ctx.arc(cx, py, 4, 0, TAU); ctx.fill();
  for (const e of ends) {
    ctx.fillStyle = '#d9a83c';
    ctx.beginPath(); ctx.moveTo(e.x - pw / 2, e.y + hang); ctx.quadraticCurveTo(e.x, e.y + hang + pw * 0.4, e.x + pw / 2, e.y + hang); ctx.closePath(); ctx.fill();
  }
  // the right pan is up (the beam turns anticlockwise), so the cherry sits there
  const r = ends[1], l = ends[0];
  ctx.fillStyle = '#c8202e';
  ctx.beginPath(); ctx.arc(r.x - 4, r.y + hang - 5, 4.5, 0, TAU); ctx.arc(r.x + 5, r.y + hang - 5, 4.5, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#4f8a2e'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(r.x - 4, r.y + hang - 9); ctx.lineTo(r.x, r.y + hang - 17); ctx.lineTo(r.x + 5, r.y + hang - 9); ctx.stroke();
  // the watermelon, down on the left
  ctx.fillStyle = '#2f8a3e';
  ctx.beginPath(); ctx.ellipse(l.x, l.y + hang - pw * 0.26, pw * 0.42, pw * 0.3, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1f6a2c'; ctx.lineWidth = 2;
  for (const k of [0.15, 0.3]) { ctx.beginPath(); ctx.ellipse(l.x, l.y + hang - pw * 0.26, pw * k, pw * 0.3, 0, 0, TAU); ctx.stroke(); }
}
