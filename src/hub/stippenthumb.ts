/**
 * The hub card for Stippen verbinden: a pale sheet with a fish's outline of numbered dots, the
 * line drawn up to the seventh dot, the rest still waiting, and a few pips of colour peeking
 * from the first part. Self contained, like the other thumbnails, so the home page pulls in no
 * game code for a stamp. The dots are the fish's (`fish` in the game's model), copied here.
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

const FISH: Array<[number, number]> = [[6, 50], [28, 28], [52, 22], [74, 40], [94, 22], [86, 50], [94, 78], [74, 60], [52, 78], [28, 72]];

export function drawStippenThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#bfe6fb'); sky.addColorStop(1, '#fdf1d3');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);

  const side = Math.min(w - 20, h - 12);
  const bx = (w - side) / 2, by = (h - side) / 2 + 1;
  const at = ([x, y]: [number, number]): [number, number] => [bx + x / 100 * side, by + y / 100 * side];
  ctx.fillStyle = 'rgba(255, 253, 246, 0.92)';
  ctx.beginPath(); ctx.roundRect(bx - 6, by - 4, side + 12, side + 8, 10); ctx.fill();

  const joined = 7;
  const pts = FISH.map(at);
  // the line so far, and a hint of the colour that is coming
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(255, 159, 67, 0.22)';
  ctx.beginPath(); pts.slice(0, joined).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ff8a3d'; ctx.lineWidth = Math.max(2, side * 0.03);
  ctx.beginPath(); pts.slice(0, joined).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();

  const r = Math.max(5, side * 0.075);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 ${Math.round(r * 1.15)}px Nunito, system-ui, sans-serif`;
  pts.forEach(([x, y], i) => {
    const done = i < joined;
    ctx.fillStyle = done ? '#ff9f43' : '#ffffff';
    ctx.strokeStyle = done ? '#c0641a' : '#2a3a5c'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = done ? '#ffffff' : '#2a3a5c';
    ctx.fillText(String(i + 1), x, y + 0.5);
  });
}
