/**
 * Look at every screen in Suri the way a parent's phone does, and complain in writing.
 *
 * This exists because a screenshot from a real iPhone showed four faults at once - a speed button
 * underneath the way home, a readout drawn under the status bar, a dropped stage floating above
 * the rocket it fell off - on a build that had passed twelve hundred unit tests. Unit tests check
 * what the rules say. They cannot see two things in the same place.
 *
 * So this opens each page at each size a child might hold, with and without a notch, and checks
 * the things a pair of eyes checks:
 *
 *   - nothing you can press is underneath anything else you can press
 *   - nothing you can press is under the notch, the status bar or the home indicator
 *   - nothing you can press is off the edge of the screen, or too small for a finger
 *   - nothing throws in the console
 *
 * It writes a screenshot of every combination, because the checks above cannot see a drawing that
 * is simply wrong, and those still need a person.
 *
 *   npm run audit                every page, every size
 *   npm run audit -- moonshot    one page
 *   npm run audit -- index --locked   as an iPhone without the purchase (`window.__locked`, see
 *                                     src/platform/store.ts): padlocks on the shelf. A closed game
 *                                     page sends itself back to the shelf, so audit the shelf.
 *
 *   npm run audit -- --lang=en   in English, which is the language most phones will open it in
 *   npm run audit -- --play      also press six random buttons on every page and look after each
 *                                one: the first screen of a game is seldom the one it is played on
 *                                (--play=12 for more, --seed=3 for others, --jobs=8 for speed)
 *
 * Needs the dev server up: npm run dev.
 */
import { chromium, executablePath } from './browser.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.env.AUDIT_URL ?? 'http://localhost:5173';
const OUT = process.env.AUDIT_DIR ?? '.cache/audit';

/** Every page, and the handle its game hangs on the window for its own state. */
const PAGES = [
  ['index', null], ['parents', null], ['cloudhopper', '__wh'], ['moonshot', '__moon'], ['nightwatch', '__nw'],
  ['orbit', '__orbit'], ['circuit', '__circuit'], ['mill', '__mill'], ['tidepool', '__tide'],
  ['market', '__market'], ['puffball', '__puff'], ['dig', '__dig'], ['clock', '__clock'], ['seasons', '__seasons'],
  ['atlas', '__atlas'], ['animals', '__animals'], ['letters', '__letters'], ['rhythm', '__rhythm'],
  ['numbers', '__numbers'], ['reis', '__reis'], ['diepzee', '__diepzee'], ['dino', '__dino'], ['lichaam', '__lichaam'], ['tand', '__tand'], ['lichtje', '__lichtje'], ['satelliet', '__satelliet'], ['buikpijn', '__buikpijn'], ['verkeer', '__verkeer'], ['donker', '__donker'], ['noach', '__noach'], ['kiekeboe', '__kiekeboe'], ['vingerverf', '__verf'], ['rijmbos', '__rijm'], ['trommel', '__trommel'], ['liedje', '__liedje'], ['knikkerbaan', '__knikker'], ['schaduw', '__schaduw'], ['postbode', '__post'], ['evolutie', '__evo'], ['patroon', '__patroon'], ['opruimen', '__opruim'], ['stippen', '__stippen'], ['toren', '__toren'], ['doolhof', '__doolhof'], ['spiegel', '__spiegel'], ['schuif', '__schuif'], ['weegschaal', '__weeg'], ['memory', '__memory'], ['legpuzzel', '__legpuzzel'], ['vormpuzzel', '__vormpuzzel'], ['kralen', '__kralen'], ['marsrover', '__rover'],
  // The same pages again as a particular age, through the `__years` hook in src/platform/who.ts.
  // A toddler shape and a split shelf are different screens, and neither is seen without a profile.
  ['index', null, 3], ['index', null, 8], ['dig', '__dig', 2], ['rhythm', '__rhythm', 2], ['tidepool', '__tide', 2], ['animals', '__animals', 2], ['kiekeboe', '__kiekeboe', 2], ['vingerverf', '__verf', 2], ['trommel', '__trommel', 2], ['liedje', '__liedje', 2], ['postbode', '__post', 2], ['patroon', '__patroon', 3], ['opruimen', '__opruim', 2], ['stippen', '__stippen', 3], ['toren', '__toren', 2], ['doolhof', '__doolhof', 2], ['spiegel', '__spiegel', 2], ['schuif', '__schuif', 2], ['weegschaal', '__weeg', 2], ['memory', '__memory', 2], ['legpuzzel', '__legpuzzel', 2], ['vormpuzzel', '__vormpuzzel', 2], ['kralen', '__kralen', 2], ['marsrover', '__rover', 3],
  // The first opening, one screen at a time, through the `__welcome` hook in src/hub/main.ts. Every
  // other visit to the front page has it switched off, so the shelf itself is still looked at.
  ['index', null, undefined, 1], ['index', null, undefined, 2], ['index', null, undefined, 3],
];

/** The shapes a child actually holds, and the one that has a notch in it. */
const SIZES = [
  { name: 'small', w: 320, h: 568, insets: null },
  { name: 'phone', w: 390, h: 844, insets: null },
  { name: 'notch', w: 440, h: 956, insets: { top: 61, bottom: 34, left: 0, right: 0 } },
  { name: 'land', w: 844, h: 390, insets: { top: 0, bottom: 21, left: 59, right: 59 } },
  { name: 'tablet', w: 834, h: 1112, insets: null },
  // iPhone Duo, the folding iPhone of October 2026: its outer display (466 x 678 points, wider and
  // shorter than any other iPhone) and its inner display (669 x 951), upright and on its side.
  // The inner one is drawn at 2007 x 2853 and scaled down to the panel's 1878 x 2670, so its points
  // are not its pixels / 3 (App Store Connect's screenshot size, a real one measured by TestMu AI;
  // until 2026-12-23 this said 626 x 890). The insets are an estimate for the
  // status bar and the corner camera, asymmetric as Apple warns, until we have one in hand.
  { name: 'duo-outer', w: 466, h: 678, insets: { top: 44, bottom: 20, left: 0, right: 0 } },
  { name: 'duo-inner', w: 669, h: 951, insets: { top: 32, bottom: 20, left: 0, right: 0 } },
  { name: 'duo-land', w: 951, h: 669, insets: { top: 0, bottom: 20, left: 32, right: 0 } },
];

/** A finger is about this wide. Anything smaller is a button only an adult can hit. */
const FINGER = 30;

const only = process.argv.slice(2).filter(a => !a.startsWith('-'));
const LOCKED = process.argv.includes('--locked');
const pages = only.length ? PAGES.filter(([n]) => only.includes(n)) : PAGES;
const label = (page, years, start) => (start ? `${page}-start${start}` : years === undefined ? page : `${page}-${years}y`);

const overlap = (a, b) => {
  const x = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const y = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return x > 2 && y > 2 ? Math.round(x) * Math.round(y) : 0;
};

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath,
  args: ['--ignore-certificate-errors'],
});

const faults = [];
const said = new Set();
// a page looked at seven times says the same thing seven times; once is enough
const note = (where, kind, detail) => {
  const key = `${where}|${kind}|${detail.replace(/\d+/g, '#')}`;
  if (said.has(key)) return;
  said.add(key);
  faults.push({ where, kind, detail });
};

const LANG = process.argv.find(a => a.startsWith('--lang='))?.slice(7) ?? 'nl';
const LOCALE = LANG === 'en' ? 'en-US' : 'nl-NL';
const playArg = process.argv.find(a => a === '--play' || a.startsWith('--play='));
const TAPS = playArg ? Number(playArg.split('=')[1] ?? 6) : 0;
const SEED = Number(process.argv.find(a => a.startsWith('--seed='))?.slice(7) ?? 7);
const JOBS = Number(process.argv.find(a => a.startsWith('--jobs='))?.slice(7) ?? 1);

/**
 * Every line the visible canvas wrote in the last moment that ran off the side of it, or that was
 * squeezed so hard to fit its box that it cannot be read. Dutch and English are not the same
 * length, and nothing else here would see a sentence with its end cut off.
 */
const watchText = () => {
  const seen = new Map();
  const real = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y, max) {
    const s = String(text);
    if (this.canvas.isConnected && s.trim().length > 2 && this.globalAlpha > 0.3) {
      const natural = this.measureText(s).width;
      const w = max === undefined ? natural : Math.min(max, natural);
      const left = this.textAlign === 'center' ? x - w / 2 : this.textAlign === 'right' || this.textAlign === 'end' ? x - w : x;
      const m = this.getTransform();
      const a = m.transformPoint(new DOMPoint(left, y)), b = m.transformPoint(new DOMPoint(left + w, y));
      const W = this.canvas.width, H = this.canvas.height, k = W / this.canvas.clientWidth || 1;
      const lo = Math.min(a.x, b.x), hi = Math.max(a.x, b.x);
      if (a.y > 0 && a.y < H) {
        if ((lo < -3 * k && hi > 0) || (hi > W + 3 * k && lo < W)) seen.set(`cut: ${s}`, performance.now());
        const px = Number(/(\d+(?:\.\d+)?)px/.exec(this.font)?.[1] ?? 12) * Math.abs(m.d);
        const mid = this.textBaseline === 'middle';
        window.__textBoxes ??= new Map();
        window.__textBoxes.set(s, { t: performance.now(), x: lo / k, w: (hi - lo) / k, y: (a.y - px * (mid ? 0.35 : 0.7)) / k, h: px * 0.7 / k });
        if (max !== undefined && natural > max * 1.3) seen.set(`squeezed ${Math.round(natural / max * 100)}%: ${s}`, performance.now());
      }
    }
    return max === undefined ? real.call(this, text, x, y) : real.call(this, text, x, y, max);
  };
  window.__textFaults = () => [...seen].filter(([, t]) => performance.now() - t < 200).map(([s]) => s);
};

// `--sizes=duo-outer,duo-inner` audits only those shapes, for a quick look at one device
const sizeArg = process.argv.find(a => a.startsWith('--sizes='));
const sizes = sizeArg ? SIZES.filter(z => sizeArg.slice(8).split(',').includes(z.name)) : SIZES;
// played, the pictures are not for a person to look at, and a quarter of the pixels leaves the
// machine room to look at several pages at once
for (const size of sizes) {
  const ctx = await browser.newContext({
    viewport: { width: size.w, height: size.h }, deviceScaleFactor: TAPS ? 1 : 2,
    locale: LOCALE, ignoreHTTPSErrors: true,
  });
  if (size.insets) await ctx.addInitScript(i => { window.__insets = i; }, size.insets);
  // Suri in the corner is there as soon as a game has said anything; the audit shows him from the
  // start, so a button under his corner is found even on a page that has not spoken yet
  await ctx.addInitScript(() => { window.__guideAlways = true; });
  await ctx.addInitScript(watchText);
  if (LOCKED) await ctx.addInitScript(() => { window.__locked = true; });
  const todo = [...pages];
  const work = async () => { for (let next; (next = todo.shift());) await visit(next); };
  const visit = async ([page, handle, years, start]) => {
    const where = `${label(page, years, start)} @ ${size.name}`;
    const p = await ctx.newPage();
    if (years !== undefined) await p.addInitScript(y => { window.__years = y; }, years);
    await p.addInitScript(s => { window.__welcome = s; }, start ?? 0);
    const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    try {
      await p.goto(`${BASE}/${page}.html`, { waitUntil: 'networkidle', timeout: 20000 });
    } catch (e) {
      note(where, 'load', String(e).split('\n')[0]);
      await p.close();
      return;
    }
    await p.waitForTimeout(TAPS ? 1200 : 1800);
    const url = p.url();
    // the taps are random but the same every run, so a fault found once can be found again
    let seed = [...page].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, SEED);
    const rnd = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

    for (let tap = 0; tap <= TAPS; tap++) {
    if (tap) {
      const bs = await p.evaluate(h => (h && window[h]?.debugState?.().buttons) || [], handle).catch(() => []);
      const vis = bs.filter(b => b.x > 0 && b.y > 0 && b.x < size.w && b.y < size.h);
      const b = vis[Math.floor(rnd() * vis.length)];
      if (!b) break;
      await p.mouse.click(b.x + (size.insets?.left ?? 0), b.y + (size.insets?.top ?? 0)).catch(() => {});
      await p.waitForTimeout(550);
      if (p.url() !== url) break;
    }

    const seen = await p.evaluate(({ handle }) => {
      const g = handle ? window[handle] : null;
      const st = g && g.debugState ? g.debugState() : null;
      // where the canvas sits on the screen, and how far its own drawing is pushed down
      const cv = document.querySelector('canvas');
      const box = cv ? cv.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
      const shift = st && typeof st.safeTop === 'number' ? st.safeTop : 0;
      // everything fixed on top of the canvas that a finger can hit
      const dom = [...document.querySelectorAll('.homebtn, .backbtn, button, a')]
        .filter(el => el.offsetParent !== null || getComputedStyle(el).position === 'fixed')
        .map(el => {
          const r = el.getBoundingClientRect();
          return { id: el.className || el.tagName, x: r.x, y: r.y, w: r.width, h: r.height };
        })
        .filter(r => r.w > 0 && r.h > 0);
      return { st, box, shift, dom, insets: window.__insets ?? null, text: window.__textFaults?.() ?? [],
        words: [...(window.__textBoxes ?? [])].filter(([, b]) => performance.now() - b.t < 200).map(([s, b]) => ({ id: s, ...b })) };
    }, { handle }).catch(() => null);
    // a tap that opened another page: that page is looked at in its own turn
    if (!seen) break;

    if (errs.length) note(where, 'console', errs.slice(0, 3).join(' | '));
    for (const t of seen.text) note(where, 'text', t);
    // words that run in under the round buttons in the corners: a title laid out to the middle of
    // the screen forgets them the moment it is longer in the other language
    for (const w of seen.words) for (const d of seen.dom) {
      // the Animal Book is one long page that scrolls, and its words pass behind Suri on the way
      if (page === 'animals' && d.id === 'guidebtn') continue;
      const wx = seen.box.left + w.x, wy = seen.box.top + w.y;      // canvas to screen, like the button
      const cx = Math.min(wx + w.w, d.x + d.w) - Math.max(wx, d.x);
      const cy = Math.min(wy + w.h, d.y + d.h) - Math.max(wy, d.y);
      if (cx > 5 && cy > 4) note(where, 'text-under-button', `"${w.id}" is under ${d.id}`);
    }

    const st = seen.st;
    const inset = seen.insets ?? { top: 0, bottom: 0, left: 0, right: 0 };
    if (st && Array.isArray(st.buttons)) {
      // debugState gives the middle of each hit box; a size is not always there, so assume a
      // finger's worth around it, which is the smallest thing worth checking anyway
      const canvasBtns = st.buttons.map(b => ({
        id: b.id,
        // debugState reports canvas coordinates, and the game has shifted its own drawing in by
        // the insets, so the same shift has to be undone to land back on the screen
        x: seen.box.left + inset.left + b.x - FINGER / 2,
        // (a card half scrolled out of a list is lower than a finger, and says so itself)
        y: seen.box.top + inset.top + b.y - Math.min(FINGER, b.h ?? FINGER) / 2,
        w: FINGER, h: Math.min(FINGER, b.h ?? FINGER),
      }));

      for (const c of canvasBtns) {
        for (const d of seen.dom) {
          const area = overlap(c, d);
          if (area) note(where, 'under-chrome', `${c.id} is under ${d.id} (${area}px²)`);
        }
        // A hit box wholly below the fold belongs to a list you scroll, and is nobody's fault. What
        // matters is a box you can see part of that reaches into a strip the phone has taken.
        const onScreen = c.y < size.h && c.y + c.h > 0 && c.x < size.w && c.x + c.w > 0;
        if (!onScreen) continue;
        // without a notch there is only the edge of the glass, and a finger may come a hair over it
        if (c.y < (inset.top || -4)) note(where, 'under-notch', `${c.id} at y=${Math.round(c.y)} is above the safe top (${inset.top})`);
        // half a pixel of grace: debugState gives the middle in whole pixels, the height as it is
        if (c.y + c.h > size.h - inset.bottom + 0.5) note(where, 'under-bar', `${c.id} reaches y=${Math.round(c.y + c.h)}, past the safe bottom (${size.h - inset.bottom})`);
        if (c.x < inset.left || c.x + c.w > size.w - inset.right) note(where, 'off-edge', `${c.id} at x=${Math.round(c.x)}`);
      }
    }
    for (let i = 0; i < seen.dom.length; i++) {
      for (let j = i + 1; j < seen.dom.length; j++) {
        const area = overlap(seen.dom[i], seen.dom[j]);
        if (area > 200) note(where, 'chrome-clash', `${seen.dom[i].id} over ${seen.dom[j].id} (${area}px²)`);
      }
    }

    }

    await p.screenshot({ path: `${OUT}/${size.name}-${label(page, years, start)}.png` });
    await p.close();
  };
  await Promise.all(Array.from({ length: Math.max(1, JOBS) }, work));
  await ctx.close();
}
await browser.close();

const byKind = {};
for (const f of faults) (byKind[f.kind] ??= []).push(f);
console.log(`\n${faults.length} fault${faults.length === 1 ? '' : 's'} across ${pages.length} pages x ${sizes.length} sizes`);
for (const [kind, list] of Object.entries(byKind)) {
  console.log(`\n--- ${kind} (${list.length})`);
  for (const f of list.slice(0, 40)) console.log(`  ${f.where.padEnd(24)} ${f.detail}`);
  if (list.length > 40) console.log(`  ... and ${list.length - 40} more`);
}
console.log(`\nscreenshots in ${OUT}`);
writeFileSync(`${OUT}/report.json`, JSON.stringify(faults, null, 2));
process.exit(faults.length ? 1 : 0);
