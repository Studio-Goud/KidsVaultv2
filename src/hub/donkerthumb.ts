/**
 * The hub card for Suri en het donker: a dim room with a moon in the window and a small night light.
 * Self contained, like the other thumbnails, so the home page pulls in no story code for a stamp.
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

export function drawDarkThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const oval = (x: number, y: number, rx: number, ry: number, a: number, col: string): void => {
    ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, a, 0, TAU); ctx.fill();
  };
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#2c3670'); g.addColorStop(1, '#6a5a99');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  // moonlight on the wall, in the panes of a window
  ctx.fillStyle = 'rgba(196, 214, 255, 0.2)';
  for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const x = w * 0.55 + i * h * 0.26 - j * h * 0.05, y = h * 0.04 + j * h * 0.3;
    ctx.beginPath(); ctx.moveTo(x + h * 0.045, y); ctx.lineTo(x + h * 0.285, y); ctx.lineTo(x + h * 0.24, y + h * 0.27); ctx.lineTo(x, y + h * 0.27); ctx.closePath(); ctx.fill();
  }
  // the night light, off to the side, and its stars
  const lx = w * 0.9, ly = h * 0.6;
  const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, h * 0.62);
  glow.addColorStop(0, 'rgba(255, 207, 90, 0.75)'); glow.addColorStop(1, 'rgba(255, 207, 90, 0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffe9a8';
  for (const [x, y, r] of [[0.62, 0.16, 0.035], [0.8, 0.3, 0.045], [0.12, 0.14, 0.035], [0.94, 0.12, 0.03]]) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i / 10) * TAU, rr = h * r * (i % 2 ? 0.46 : 1); ctx.lineTo(w * x + Math.cos(a) * rr, h * y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#ffcf5a'; ctx.beginPath(); ctx.arc(lx, ly, h * 0.075, Math.PI, TAU); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#7b5a62'; ctx.fillRect(lx - h * 0.16, ly, h * 0.4, h * 0.5);
  // the head of the bed, and the pillow
  ctx.fillStyle = '#7a5a5c'; ctx.beginPath(); ctx.roundRect(w * 0.03, h * 0.14, w * 0.66, h, h * 0.24); ctx.fill();
  ctx.strokeStyle = '#97767a'; ctx.lineWidth = Math.max(1, h * 0.02); ctx.stroke();
  oval(w * 0.33, h * 0.56, w * 0.27, h * 0.19, -0.06, '#d3d8f0');
  // Suri, looking over the blanket
  const x = w * 0.34, y = h * 0.5, s = h * 0.021;
  for (const d of [-1, 1]) { oval(x + d * 12.5 * s, y - 6 * s, 7 * s, 6 * s, d * 0.5, '#a67d4f'); oval(x + d * 12 * s, y - 6 * s, 4 * s, 3.4 * s, d * 0.5, '#64493a'); }
  oval(x, y - 2 * s, 13 * s, 12 * s, 0, '#cfa26a');
  for (const d of [-1, 1]) {
    oval(x + d * 6 * s, y - 4 * s, 6.1 * s, 4.8 * s, d * 0.22, '#4a3524');
    oval(x + d * 6 * s, y - 4 * s, 3.3 * s, 3.5 * s, 0, '#ffffff');
    oval(x + (d * 6 + 1) * s, y - 4 * s, 2.1 * s, 2.1 * s, 0, '#2e2119');
    oval(x + (d * 6 + 0.3) * s, y - 4.8 * s, 0.75 * s, 0.75 * s, 0, '#ffffff');
    ctx.strokeStyle = '#4a3524'; ctx.lineWidth = 1.7 * s; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + d * 9.6 * s, y - 9.4 * s); ctx.quadraticCurveTo(x + d * 6.4 * s, y - 11.8 * s, x + d * 3.1 * s, y - 12.4 * s); ctx.stroke();
  }
  oval(x, y + 2.9 * s, 2.7 * s, 2 * s, 0, '#2e2119');
  // the quilt, with his paws over the edge
  const top = y + 5 * s, cols = ['#5273b4', '#6b63ac', '#7d95c9', '#46639c'], cw = w * 0.1, ch = h * 0.17;
  ctx.save();
  ctx.beginPath(); ctx.moveTo(0, top + h * 0.03); ctx.quadraticCurveTo(w * 0.4, top - h * 0.05, w * 0.74, top + h * 0.05); ctx.lineTo(w * 0.74, h); ctx.lineTo(0, h); ctx.closePath(); ctx.clip();
  for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) {
    ctx.fillStyle = cols[(i * 3 + j * 5) % 4]; ctx.fillRect(i * cw, top - h * 0.05 + j * ch, cw + 1, ch + 1);
    if ((i + j) % 2 === 0) oval((i + 0.5) * cw, top - h * 0.05 + (j + 0.5) * ch, h * 0.02, h * 0.02, 0, 'rgba(230, 232, 255, 0.4)');
  }
  ctx.restore();
  ctx.strokeStyle = '#e2e4f6'; ctx.lineWidth = h * 0.06; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(0, top + h * 0.045); ctx.quadraticCurveTo(w * 0.4, top - h * 0.035, w * 0.74, top + h * 0.065); ctx.stroke();
  for (const d of [-1, 1]) oval(x + d * 9.6 * s, top + 1.2 * s, 3.7 * s, 3 * s, d * 0.2, '#a67d4f');
}
