/**
 * Opening the trial story about Noah. It has no way home and no Suri: it stands on its own page on the
 * web, and a child who opens it gets this story and nothing else. The button in the corner that says the
 * line again is in its usual place, with the dove in it.
 */
import '../style.css';
import { applyForcedInsets } from '../hub/homebtn';
import { loadVoice, say } from '../platform/voice';
import { NL } from '../util/lang';
import { Noach } from './noach';
import { drawDove } from './noachart';

const story = new Noach(document.getElementById('noach') as HTMLCanvasElement);
applyForcedInsets();
loadVoice();
if (NL()) { document.title = 'Noach en de ark'; document.documentElement.lang = 'nl'; }

const b = document.createElement('button');
b.className = 'guidebtn'; b.type = 'button';
b.setAttribute('aria-label', NL() ? 'Zeg het nog eens' : 'Say that again');
b.title = NL() ? 'Zeg het nog eens' : 'Say that again';
const c = document.createElement('canvas'), SIDE = 46, dpr = Math.min(window.devicePixelRatio || 1, 2);
c.width = SIDE * dpr; c.height = SIDE * dpr;
b.appendChild(c); document.body.appendChild(b);
let t = 0, flap = 0;
b.addEventListener('click', e => { e.preventDefault(); flap = 1; say(null, story.spoken()); });
const paint = (): void => {
  t += 0.016; flap = Math.max(0, flap - 0.014);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, SIDE, SIDE);
  ctx.fillStyle = '#bcdcf2'; ctx.beginPath(); ctx.arc(SIDE / 2, SIDE / 2, SIDE / 2 - 2, 0, Math.PI * 2); ctx.fill();
  drawDove(ctx, SIDE / 2, SIDE * 0.72, 0.8, { dir: 1, fly: flap, wing: t * 14, leaf: true, t });
  requestAnimationFrame(paint);
};
paint();
