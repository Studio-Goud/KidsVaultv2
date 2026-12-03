/**
 * The hub card for Doolhof: a small green hedge maze from above, a glowing line drawn halfway
 * through it, and a hedgehog at the end of the line looking toward its den. Self contained, like
 * the other thumbnails, so the home page pulls in no game code for a stamp.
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

/** A fixed little maze, 5 x 3, as the cells of the way and the side ways: [x, y] pairs joined in order. */
const WAY: Array<[number, number]> = [[0, 2], [0, 1], [0, 0], [1, 0], [2, 0], [2, 1], [3, 1], [4, 1], [4, 0]];
const SIDE: Array<Array<[number, number]>> = [[[1, 0], [1, 1], [1, 2], [2, 2], [3, 2], [4, 2]], [[3, 1], [3, 0]]];

export function drawMazeThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#a7dcf2'); sky.addColorStop(1, '#eef8e0');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  const cols = 5, rows = 3;
  const cell = Math.min((w - 16) / cols, (h - 14) / rows);
  const bx = (w - cell * cols) / 2, by = (h - cell * rows) / 2 + 2;
  const at = ([x, y]: [number, number]): [number, number] => [bx + (x + 0.5) * cell, by + (y + 0.5) * cell];

  // the hedge
  ctx.fillStyle = '#3c7330';
  ctx.beginPath(); ctx.roundRect(bx - 5, by - 4, cell * cols + 10, cell * rows + 10, 8); ctx.fill();
  ctx.fillStyle = '#4f8f3a';
  ctx.beginPath(); ctx.roundRect(bx - 5, by - 6, cell * cols + 10, cell * rows + 10, 8); ctx.fill();
  ctx.fillStyle = '#6fb04f';
  for (let i = 0; i < 26; i++) {
    ctx.beginPath(); ctx.ellipse(bx + ((i * 37) % 100) / 100 * cell * cols, by + ((i * 61) % 100) / 100 * cell * rows, 3, 1.8, i, 0, TAU); ctx.fill();
  }
  // the ways, as thick pale strokes
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const stroke = (pts: Array<[number, number]>, colour: string, width: number): void => {
    ctx.strokeStyle = colour; ctx.lineWidth = width;
    ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = at(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.stroke();
  };
  for (const pts of [WAY, ...SIDE]) stroke(pts, '#eef3c4', cell * 0.62);
  // the glowing line, drawn halfway
  const drawn = WAY.slice(0, 6);
  stroke(drawn, 'rgba(255, 159, 67, 0.4)', cell * 0.3);
  stroke(drawn, '#ff9f43', cell * 0.12);

  // the den at the end
  const [gx, gy] = at(WAY[WAY.length - 1]);
  ctx.fillStyle = '#8a5a35';
  ctx.beginPath(); ctx.ellipse(gx, gy + cell * 0.15, cell * 0.34, cell * 0.28, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2e1d12';
  ctx.beginPath(); ctx.ellipse(gx, gy + cell * 0.16, cell * 0.17, cell * 0.15, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e0862f';
  ctx.beginPath(); ctx.ellipse(gx - cell * 0.1, gy - cell * 0.12, cell * 0.1, cell * 0.05, -0.4, 0, TAU); ctx.fill();

  // the hedgehog, where the line ends
  const [hx, hy] = at(drawn[drawn.length - 1]);
  const s = cell * 0.8;
  ctx.fillStyle = '#7a5032';
  ctx.beginPath();
  for (let k = 0; k <= 8; k++) {
    const a = Math.PI + k / 8 * Math.PI;
    ctx.lineTo(hx - s * 0.05 + Math.cos(a) * s * 0.3, hy + s * 0.08 + Math.sin(a) * s * 0.3);
    ctx.lineTo(hx - s * 0.05 + Math.cos(a + 0.18) * s * 0.42, hy + s * 0.08 + Math.sin(a + 0.18) * s * 0.42);
  }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f1d6ae';
  ctx.beginPath(); ctx.moveTo(hx + s * 0.05, hy - s * 0.1); ctx.quadraticCurveTo(hx + s * 0.45, hy, hx + s * 0.4, hy + s * 0.1);
  ctx.quadraticCurveTo(hx + s * 0.25, hy + s * 0.22, hx + s * 0.05, hy + s * 0.18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#2a1a12';
  ctx.beginPath(); ctx.arc(hx + s * 0.41, hy + s * 0.08, s * 0.05, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + s * 0.22, hy + s * 0.02, s * 0.05, 0, TAU); ctx.fill();
}
