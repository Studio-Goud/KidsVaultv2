/**
 * The hub card for Spiegelvlinder: a butterfly of squares on a meadow sky, its left wing painted in
 * colours with their patterns, its right wing half done, and the dashed mirror line between.
 * Self contained, like the other thumbnails, so the home page pulls in no game code for a stamp.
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

const COL = ['', '#e4524b', '#3b78d8', '#f6c42c'];
const DARK = ['', '#a8302b', '#1f4d96', '#b88a0c'];

// one wing, from the body outwards, top to bottom; 0 is no square
const WING = [
  [1, 1, 2, 0],
  [3, 1, 2, 2],
  [3, 3, 1, 0],
  [2, 3, 0, 0],
];
// which squares of the right wing are painted already
const DONE_RIGHT = [[1, 1, 1, 0], [1, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0]];

export function drawSpiegelThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#bfe6fb'); sky.addColorStop(0.6, '#e4f6f0'); sky.addColorStop(1, '#cdeeb8');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  const s = Math.min(w / 10, h / 5.6);
  const cx = w / 2, top = h / 2 - s * 2 + s * 0.25;
  for (let r = 0; r < 4; r++) {
    for (let k = 0; k < 4; k++) {
      const col = WING[r][k];
      if (!col) continue;
      for (const d of [-1, 1]) {
        const x = d < 0 ? cx - (k + 1) * s : cx + k * s, y = top + r * s;
        const painted = d < 0 || DONE_RIGHT[r][k];
        ctx.beginPath(); ctx.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.18);
        if (painted) {
          ctx.fillStyle = COL[col]; ctx.fill();
          // the pattern, so the thumbnail says what the game does with colours
          ctx.fillStyle = DARK[col]; ctx.strokeStyle = DARK[col]; ctx.lineWidth = Math.max(1, s * 0.09);
          if (col === 1) { ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 0.12, 0, TAU); ctx.fill(); }
          else if (col === 2) { ctx.beginPath(); ctx.moveTo(x + s * 0.2, y + s * 0.8); ctx.lineTo(x + s * 0.8, y + s * 0.2); ctx.stroke(); }
          else { ctx.beginPath(); ctx.moveTo(x + s * 0.15, y + s * 0.65); ctx.lineTo(x + s * 0.4, y + s * 0.35); ctx.lineTo(x + s * 0.6, y + s * 0.65); ctx.lineTo(x + s * 0.85, y + s * 0.35); ctx.stroke(); }
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
          ctx.setLineDash([2, 2]); ctx.strokeStyle = 'rgba(70,60,110,0.5)'; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
        }
      }
    }
  }
  // body and feelers
  ctx.fillStyle = '#3a2f45';
  ctx.beginPath(); ctx.roundRect(cx - s * 0.22, top - s * 0.15, s * 0.44, s * 4.1, s * 0.22); ctx.fill();
  ctx.strokeStyle = '#3a2f45'; ctx.lineWidth = Math.max(1.2, s * 0.08); ctx.lineCap = 'round';
  for (const d of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(cx, top); ctx.quadraticCurveTo(cx + d * s * 0.2, top - s * 0.7, cx + d * s * 0.8, top - s * 0.9); ctx.stroke();
  }
  // the mirror line
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(cx, top - s * 1.1); ctx.lineTo(cx, top + s * 4.4); ctx.stroke();
  ctx.setLineDash([]);
}
