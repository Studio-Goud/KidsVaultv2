/**
 * The hub card for Kralenketting: a string sagging between two pins with beads by turns (a yellow
 * round one with a bar, a blue cube with two dots), an empty place at the end, and the two beads
 * waiting under it. Self contained, like the other thumbnails, so the home page pulls in no game
 * code for a stamp.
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

function bead(ctx: CanvasRenderingContext2D, kind: 'a' | 'b', x: number, y: number, r: number): void {
  ctx.fillStyle = kind === 'a' ? '#f6c431' : '#2f6fd6';
  ctx.strokeStyle = kind === 'a' ? '#9a7410' : '#173f80';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  if (kind === 'a') ctx.arc(x, y, r, 0, TAU);
  else ctx.roundRect(x - r * 0.88, y - r * 0.88, r * 1.76, r * 1.76, r * 0.3);
  ctx.fill(); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(x - r * 0.38, y - r * 0.42, r * 0.2, r * 0.12, -0.6, 0, TAU); ctx.fill();
  // the mark each colour wears, so the two read apart without colour
  if (kind === 'a') { ctx.strokeStyle = '#5a3d00'; ctx.lineWidth = r * 0.22; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x - r * 0.32, y); ctx.lineTo(x + r * 0.32, y); ctx.stroke(); }
  else { ctx.fillStyle = '#fff'; for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(x + s * r * 0.25, y, r * 0.17, 0, TAU); ctx.fill(); } }
}

export function drawKralenThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#f6e7cf'); bg.addColorStop(1, '#e8cba4');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

  // the string, a parabola between two pins
  const xL = w * 0.08, xR = w * 0.92, y0 = h * 0.16, sag = h * 0.42;
  const at = (t: number): { x: number; y: number } => ({ x: xL + (xR - xL) * t, y: y0 + sag * 4 * t * (1 - t) });
  ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) { const p = at(i / 40); if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); }
  ctx.stroke();
  ctx.fillStyle = '#c79a3c';
  ctx.beginPath(); ctx.arc(xL, y0, 2.6, 0, TAU); ctx.fill();

  const r = h * 0.075;
  const n = 7;
  for (let i = 0; i < n; i++) {
    const p = at(0.1 + (i / (n - 1)) * 0.78);
    if (i === n - 1) {
      // the empty place, waiting
      ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.strokeStyle = '#e08a1e'; ctx.lineWidth = 1.5;
      ctx.setLineDash([3, 2]);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.setLineDash([]);
    } else bead(ctx, i % 2 ? 'b' : 'a', p.x, p.y, r);
  }

  // the bowl, with the two beads to choose from
  const bx = w * 0.26, bw = w * 0.48, by = h * 0.76, bh = h * 0.2;
  ctx.fillStyle = '#9c6534';
  ctx.beginPath(); ctx.roundRect(bx, by, bw, bh, bh * 0.45); ctx.fill();
  ctx.fillStyle = '#6a3f1c';
  ctx.beginPath(); ctx.roundRect(bx + 3, by + 3, bw - 6, bh - 6, (bh - 6) * 0.45); ctx.fill();
  bead(ctx, 'a', bx + bw * 0.3, by + bh * 0.5, r);
  bead(ctx, 'b', bx + bw * 0.7, by + bh * 0.5, r);
}
