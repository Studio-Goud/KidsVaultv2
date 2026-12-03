/**
 * The hub card for the Schuifpuzzel: a small meadow picture cut into a wooden three by three tray,
 * the bottom-right square empty and the tile beside it halfway into the gap. Self contained, like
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

/** The little picture the tiles are cut from: sky, sun, a hill, a tree and a red flower. */
function picture(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
  sky.addColorStop(0, '#6ec3f2'); sky.addColorStop(1, '#d7f1fb');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#ffd94a'; ctx.beginPath(); ctx.arc(w * 0.78, h * 0.22, h * 0.12, 0, TAU); ctx.fill();
  ctx.fillStyle = '#82d06b';
  ctx.beginPath(); ctx.moveTo(0, h * 0.62); ctx.quadraticCurveTo(w * 0.4, h * 0.42, w, h * 0.6); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a5a30'; ctx.fillRect(w * 0.24, h * 0.36, w * 0.05, h * 0.24);
  ctx.fillStyle = '#4fae4f'; ctx.beginPath(); ctx.arc(w * 0.265, h * 0.32, h * 0.15, 0, TAU); ctx.fill();
  ctx.fillStyle = '#e8504f'; ctx.beginPath(); ctx.arc(w * 0.6, h * 0.78, h * 0.06, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd94a'; ctx.beginPath(); ctx.arc(w * 0.6, h * 0.78, h * 0.025, 0, TAU); ctx.fill();
}

export function drawSlideThumb(c: HTMLCanvasElement): void {
  const ctx = fit(c);
  const w = c.clientWidth || 120, h = c.clientHeight || 90;
  ctx.fillStyle = '#bfe6d6'; ctx.fillRect(0, 0, w, h);
  // the tray
  const bh = h * 0.8, bw = bh * 4 / 3;
  const bx = (w - bw) / 2, by = (h - bh) / 2;
  const fr = h * 0.05;
  ctx.fillStyle = '#d9a05e';
  ctx.beginPath(); ctx.roundRect(bx - fr, by - fr, bw + fr * 2, bh + fr * 2, fr * 1.2); ctx.fill();
  ctx.fillStyle = '#8a5a30'; ctx.fillRect(bx, by, bw, bh);
  const pic = document.createElement('canvas');
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
  pic.width = Math.round(bw * dpr); pic.height = Math.round(bh * dpr);
  const pc = pic.getContext('2d')!;
  pc.setTransform(dpr, 0, 0, dpr, 0, 0);
  picture(pc, bw, bh);
  const cw = bw / 3, ch = bh / 3;
  const tile = (col: number, row: number, x: number, y: number): void => {
    const g = 1.2;
    ctx.save();
    ctx.beginPath(); ctx.roundRect(x + g, y + g, cw - g * 2, ch - g * 2, 3); ctx.clip();
    ctx.drawImage(pic, col * cw * dpr, row * ch * dpr, cw * dpr, ch * dpr, x, y, cw, ch);
    ctx.restore();
    ctx.strokeStyle = 'rgba(60,40,20,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x + g, y + g, cw - g * 2, ch - g * 2, 3); ctx.stroke();
  };
  for (let r = 0; r < 3; r++) {
    for (let k = 0; k < 3; k++) {
      if (r === 2 && k >= 1) continue;
      tile(k, r, bx + k * cw, by + r * ch);
    }
  }
  // the tile sliding into the gap, and an arrow showing where it goes
  tile(1, 2, bx + cw * 1.3, by + ch * 2);
  ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  const ay = by + ch * 2.5, ax = bx + cw * 2.36;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + cw * 0.4, ay); ctx.stroke();
  ctx.fillStyle = '#ffd86b';
  ctx.beginPath(); ctx.moveTo(ax + cw * 0.56, ay); ctx.lineTo(ax + cw * 0.38, ay - 5); ctx.lineTo(ax + cw * 0.38, ay + 5); ctx.closePath(); ctx.fill();
}
