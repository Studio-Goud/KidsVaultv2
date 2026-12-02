/**
 * Suri, in the corner of every game, for when you did not catch it.
 *
 * The instruction is spoken when it changes. That is not enough on its own: a child who was still
 * looking at the picture, or whose brother said something, has no way back to it. Every game
 * therefore carries the guide in the opposite corner from the way home, and tapping him repeats
 * the last thing he said.
 *
 * It is the same button in every game, in the same place, at the same size - like the way home -
 * so it is learnt once and never again. It is deliberately not a help menu, not a hint system and
 * not a progress marker: it says the line again, and that is all it does.
 *
 * On a page that does not speak - every game, since the owner's decision of 2026-12-02 - "saying it
 * again" is a speech bubble beside him with the line written in it, for a few seconds. A tap that
 * did nothing would be a button that lies (rule 7); a bubble is something a parent can read out.
 */
import { drawGuide } from '../platform/guide';
import { say, speaksHere } from '../platform/voice';
import { NL } from '../util/lang';

export function addGuideButton(opts: { line: () => string }): void {
  const b = document.createElement('button');
  b.className = 'guidebtn';
  b.type = 'button';
  b.setAttribute('aria-label', NL() ? 'Zeg het nog eens' : 'Say that again');
  b.title = NL() ? 'Zeg het nog eens' : 'Say that again';

  const c = document.createElement('canvas');
  b.appendChild(c);
  document.body.appendChild(b);

  const ctx = c.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const SIDE = 46;
  c.width = SIDE * dpr; c.height = SIDE * dpr;

  /** he talks for a moment when tapped, so it is clear the tap did something */
  let talkUntil = 0;

  const bubble = document.createElement('div');
  bubble.className = 'guidebubble';
  bubble.setAttribute('role', 'status');
  document.body.appendChild(bubble);
  let bubbleTimer = 0;
  /** the line the bubble is showing, so it can go the moment the game moves on to another */
  let shown = '';
  const hide = (): void => { bubble.classList.remove('on'); clearTimeout(bubbleTimer); shown = ''; };
  const show = (line: string): void => {
    bubble.textContent = line;
    bubble.classList.add('on');
    shown = line;
    clearTimeout(bubbleTimer);
    // long enough for a grown-up to read it out: about a third of a second a word, five at least
    bubbleTimer = window.setTimeout(hide, Math.max(5000, line.split(' ').length * 330));
  };
  // The bubble sits over the game, and the first version stayed there for its full five seconds:
  // over the answer buttons in Klokkijken, over Launch in Moonshot, and with the old line still in
  // it after the screen had changed. So it goes as soon as the child touches the game again.
  window.addEventListener('pointerdown', e => {
    if (shown && !b.contains(e.target as Node)) hide();
  }, true);

  b.addEventListener('click', e => {
    e.preventDefault();
    const line = opts.line();
    if (!line) return;
    if (speaksHere()) say(null, line);
    else show(line);
    talkUntil = performance.now() + 1400;
  });

  if (ctx) {
    let t = 0;
    const paint = (): void => {
      t += 0.016;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, SIDE, SIDE);
      const talking = performance.now() < talkUntil;
      drawGuide(ctx, SIDE / 2, SIDE - 3, SIDE - 4, { pose: talking ? 'talk' : 'watch', t, saying: t });
      requestAnimationFrame(paint);
    };
    paint();
  }

  // He hides when there is nothing to repeat, rather than sitting there doing nothing when
  // pressed. A button that does nothing teaches a child to stop pressing buttons.
  // the audit sees him always, because the corner he takes is the corner a game must keep free
  // whether or not he has anything to say yet: Stroomkring's undo sat under him for months
  const always = (window as unknown as { __guideAlways?: boolean }).__guideAlways === true;
  const sync = (): void => {
    const line = opts.line();
    b.style.display = always || line ? 'grid' : 'none';
    // a bubble never outlives its line: what it says must be what the game is asking now
    if (shown && line !== shown) hide();
  };
  sync();
  setInterval(sync, 400);
}
