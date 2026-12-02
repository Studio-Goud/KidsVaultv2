/**
 * The hub card for Vormpuzzel: a cat silhouette on a sheet of paper, half filled with wooden
 * tangram pieces, and the last piece, the parallelogram tail, on its way in.
 * Self contained, like the other thumbnails, so the home page pulls in no game code for a stamp.
 */

// the same few lines as `fit` in thumbs.ts, which does not export it
function fit(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

type P = [number, number];

function poly(ctx: CanvasRenderingContext2D, pts: P[], ox: number, oy: number, s: number): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(ox + x * s, oy + y * s) : ctx.moveTo(ox + x * s, oy + y * s)));
  ctx.closePath();
}

export function drawShapePuzzleThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#bfe3f5'); bg.addColorStop(1, '#eaf5e6');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
  // the sheet of paper
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath(); ctx.roundRect(w * 0.06, h * 0.08, w * 0.6, h * 0.84, 8); ctx.fill();

  // the cat from the first level, in units: head, two ears, body, tail
  const head: P[] = [[0, 1], [2, 1], [2, 3], [0, 3]];
  const earL: P[] = [[0, 1], [1, 1], [0, 0]];
  const earR: P[] = [[1, 1], [2, 1], [2, 0]];
  const body: P[] = [[0, 3], [2, 3], [2, 5], [0, 5]];
  const tail: P[] = [[2, 4], [2, 5], [3, 4], [3, 3]];
  const s = (h * 0.74) / 5;
  const ox = w * 0.36 - 1.5 * s, oy = h * 0.13;
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#4a5670';
  for (const pts of [head, earL, earR, body, tail]) { poly(ctx, pts, ox, oy, s); ctx.fill(); ctx.strokeStyle = '#4a5670'; ctx.lineWidth = 1; ctx.stroke(); }
  // the pieces already in
  const piece = (pts: P[], col: string, dx = 0, dy = 0, k = s): void => {
    poly(ctx, pts, ox + dx, oy + dy, k);
    ctx.fillStyle = col; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.2; ctx.stroke();
  };
  piece(head, '#4fa3e0');
  piece(earL, '#f7c548');
  piece(earR, '#f7c548');
  piece(body, '#4fa3e0');
  // the tail, lifted, on its way in from the right
  ctx.save();
  ctx.shadowColor = 'rgba(20,30,50,0.35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
  piece(tail, '#a77bd8', w * 0.28, -h * 0.12);
  ctx.restore();
  // a little hand bringing it
  const hx = ox + 2.7 * s + w * 0.28, hy = oy + 4.2 * s - h * 0.12;
  ctx.fillStyle = '#ffd9b0'; ctx.strokeStyle = 'rgba(90,50,25,0.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(hx + 4, hy + 10, 6, 7, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.roundRect(hx + 1, hy - 2, 5, 11, 2.5); ctx.fill(); ctx.stroke();
}
