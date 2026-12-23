/**
 * The first opening: Suri, big, and three short screens.
 *
 *  1. Suri stands in the sand and asks the grown-up how old the child is.
 *  2. Suri sleeps, and the grown-up says how long a day is. The picture is the promise: this is how
 *     it ends.
 *  3. Suri cheers, the phone goes to the child, and there is one thing to press.
 *
 * It is text for a grown-up, so it is written and not spoken (rule 6: the front page is quiet). The
 * last screen is the child's, and there the picture does the work: one big thing with a play sign.
 *
 * It asks for no name. A name is not needed for anything that happens here, and a parent who wants
 * one gives it on their own screen. The rules are in `src/platform/firststart.ts`.
 */

import { drawGuide, type Pose } from '../platform/guide';
import { AGES, dayChoices, firstChild, firstThing } from '../platform/firststart';
import { limitIsGuidance } from '../platform/session';
import type { Entry } from '../platform/catalog';
import { uiSound } from '../platform/uisfx';
import { NL, T } from '../util/lang';
import { persist, save } from '../util/storage';
import { soundThenGo } from './homebtn';

type Step = 1 | 2 | 3;

/** What Suri does on each screen, and how light it is outside. */
const SCENE: Record<Step, { pose: Pose; night: boolean }> = {
  1: { pose: 'watch', night: false },
  2: { pose: 'sleep', night: true },
  3: { pose: 'cheer', night: false },
};

const SAND = '#e9cb92';
const SAND_NIGHT = '#5a5140';

/** Suri on the top of a dune. The sand runs on in the panel below, so the two read as one place. */
function scene(c: HTMLCanvasElement, step: () => Step): void {
  const ctx = c.getContext('2d');
  if (!ctx) return;
  let t = 0;
  let last = performance.now();
  const paint = (now: number): void => {
    if (!c.isConnected) return;
    t += Math.min(0.1, (now - last) / 1000);
    last = now;
    const w = c.clientWidth, h = c.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    // the size is read every frame: a folding phone changes it while the page is open
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) {
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const { pose, night } = SCENE[step()];
    if (night) {
      ctx.fillStyle = 'rgba(255, 246, 214, 0.85)';
      for (let i = 0; i < 26; i++) {
        const r = 0.8 + ((i * 7) % 5) * 0.28;
        ctx.beginPath(); ctx.arc(((i * 0.7549 + 0.07) % 1) * w, ((i * 0.5698 + 0.05) % 1) * h * 0.7, r, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(255, 236, 170, 0.9)';
      ctx.beginPath(); ctx.arc(w * 0.84, h * 0.2, Math.min(w, h) * 0.075, 0, Math.PI * 2); ctx.fill();
    }
    // the same dune as in the app's icon: he stands on top of it, a little into the sand
    const dune = Math.min(56, h * 0.2);
    ctx.fillStyle = night ? SAND_NIGHT : SAND;
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, h - dune * 0.35);
    ctx.quadraticCurveTo(w / 2, h - dune * 1.65, w, h - dune * 0.35);
    ctx.lineTo(w, h);
    ctx.fill();
    // `size` is written at 100 tall, while he is 72 with his ears and 71 with his paws up; lying
    // down he is as wide as he is high, so the width counts then
    const room = h - dune - 6;
    const size = pose === 'sleep' ? Math.min(room / 0.4, w / 0.85, 460) : Math.min(room / 0.76, w / 0.7, 620);
    const x = pose === 'sleep' ? w / 2 + size * 0.03 : w / 2;
    drawGuide(ctx, x, h - dune * 0.82, size, { pose, t });
    requestAnimationFrame(paint);
  };
  requestAnimationFrame(paint);
}

/**
 * Show it, on top of a shelf that is put away until it is done.
 *
 * `picture` is the shelf's own painter, so the first thing looks here as it does on its card.
 * `from` is for the audit, which opens every screen by itself.
 */
export function showWelcome(shelf: HTMLElement, picture: (box: HTMLElement, e: Entry) => void, from: Step = 1): void {
  let step: Step = from;
  let years = 4;

  const page = document.createElement('main');
  page.id = 'welcome';
  const view = document.createElement('canvas');
  view.className = 'w-view';
  view.setAttribute('aria-hidden', 'true');
  const panel = document.createElement('div');
  panel.className = 'w-panel';
  page.append(view, panel);

  const button = (cls: string, label: string, go: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.innerHTML = label;
    b.addEventListener('click', () => { uiSound('tap'); go(); });
    return b;
  };
  const text = (tag: string, cls: string, words: string): HTMLElement => {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = words;
    return e;
  };
  const goTo = (s: Step): void => {
    step = s;
    draw();
    page.scrollTo(0, 0);
    // a screen reader hears the new screen, instead of being left on a button that is gone
    (panel.querySelector('h1') as HTMLElement | null)?.focus();
  };
  /** Done here for good: the shelf reads the age when it is built, so the page starts again. */
  const toShelf = (): void => { save.welcomed = true; persist(); location.reload(); };

  const askAge = (): void => {
    const row = document.createElement('div');
    row.className = 'w-ages';
    for (const y of AGES) {
      const b = button('w-age', String(y), () => { years = y; goTo(2); });
      b.setAttribute('aria-label', T(`${y} years old`, `${y} jaar`));
      row.appendChild(b);
    }
    panel.append(
      heading(T('Hi, I am Suri', 'Hoi, ik ben Suri')),
      text('p', 'w-lead', T('A question for the grown-up: how old is your child?', 'Een vraag voor de ouder: hoe oud is je kind?')),
      row,
      text('p', 'w-note', T(
        'Suri uses it to put the right games first. It stays on this device.',
        'Zo zet Suri de juiste spelletjes vooraan. Het blijft op dit toestel.')),
      button('w-quiet', T('Skip', 'Overslaan'), toShelf),
    );
  };

  const askTime = (): void => {
    const row = document.createElement('div');
    row.className = 'w-times';
    const [, mid] = dayChoices(years);
    const pick = (minutes: number | null) => (): void => {
      const c = firstChild(`k${Date.now().toString(36)}`, years, minutes);
      save.family.children = [c];
      save.family.playing = c.id;
      save.welcomed = true;
      persist();
      goTo(3);
    };
    for (const m of dayChoices(years)) {
      // rule 5: the number says whose it is, and above six it is ours and nobody's advice
      const whose = m !== mid ? '' : limitIsGuidance(years) ? T('advice', 'advies') : T('our pick', 'onze keuze');
      row.appendChild(button('w-time', `<b>${m} ${T('min', 'min')}</b>${whose ? `<span>${whose}</span>` : ''}`, pick(m)));
    }
    row.appendChild(button('w-time', `<b>${T('No limit', 'Geen limiet')}</b>`, pick(null)));
    panel.append(
      heading(T('When does Suri go to sleep?', 'Wanneer gaat Suri slapen?')),
      text('p', 'w-lead', T(
        'When the time is nearly up, Suri says which game is the last one. Your child finishes it, and Suri goes to sleep. No countdown.',
        'Is de tijd bijna op, dan zegt Suri wat het laatste spelletje is. Je kind speelt het uit en Suri gaat slapen. Zonder aftellen.')),
      row,
      text('p', 'w-note', limitIsGuidance(years)
        ? T('Time per day. The advice is from the Dutch youth institute NJi. You can change it under For grown-ups.',
          'Tijd per dag. Het advies komt van het Nederlands Jeugdinstituut. Aanpassen kan bij Voor ouders.')
        : T('Time per day. Above six we know of no guideline, so our pick is only a start. You can change it under For grown-ups.',
          'Tijd per dag. Boven de zes kennen we geen richtlijn, dus onze keuze is een begin. Aanpassen kan bij Voor ouders.')),
      button('w-quiet', T('Back', 'Terug'), () => goTo(1)),
    );
  };

  const handOver = (): void => {
    const e = firstThing(years);
    const href = `./${e.id}.html`;
    const a = document.createElement('a');
    a.className = 'w-first';
    a.href = href;
    a.innerHTML = '<span class="w-pic"></span><span class="w-play" aria-hidden="true">' +
      '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z"/></svg></span>' +
      `<span class="w-title">${NL() ? e.titleNl : e.title}</span>`;
    a.addEventListener('click', ev => soundThenGo(ev, href, 'open'));
    panel.append(
      heading(T('Now it is your child’s turn', 'Nu mag je kind')),
      a,
      button('w-quiet', T('See everything', 'Alles bekijken'), toShelf),
    );
    picture(a.querySelector('.w-pic') as HTMLElement, e);
  };

  function heading(words: string): HTMLElement {
    const h = text('h1', '', words);
    h.tabIndex = -1;
    return h;
  }

  function draw(): void {
    page.classList.toggle('night', SCENE[step].night);
    page.dataset.step = String(step);
    panel.replaceChildren();
    if (step === 1) askAge(); else if (step === 2) askTime(); else handOver();
  }

  // the shelf is taken off the page rather than covered: nothing behind this can be reached by a
  // keyboard or read out
  shelf.style.display = 'none';
  document.body.appendChild(page);
  draw();
  scene(view, () => step);
}
