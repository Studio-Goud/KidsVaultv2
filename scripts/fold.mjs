/**
 * Fold and unfold an iPhone Duo in the middle of every page, and complain in writing.
 *
 * The audit (scripts/audit.mjs) opens each page at one size and looks. An iPhone Duo does not stay
 * one size: a child opens it halfway through a game, or a parent closes it to hand it back, and the
 * page has to redraw itself at the new size there and then. Apple's own words for the Duo are
 * "resizing is a key feature" ("Preparing your app for iPhone Duo", developer.apple.com, 2026).
 *
 * So each page is opened on the outer display, played for a few taps, unfolded to the inner
 * display, played again, turned on its side, and folded shut. After every change it checks what
 * the audit checks for a single size: nothing thrown, something drawn, and no control the page
 * reports (`debugState().buttons`) outside the screen or under the safe-area insets.
 *
 *   npm run fold                  every page
 *   npm run fold -- moonshot dig  only these
 *
 * Needs a server: FOLD_URL or AUDIT_URL (default http://localhost:5173). The browser is the audit's.
 */
import { chromium, executablePath } from './browser.mjs';
import { readFileSync } from 'node:fs';

const BASE = process.env.FOLD_URL ?? process.env.AUDIT_URL ?? 'http://localhost:5173';
// the audit's own list of pages and handles, so the two never drift apart
const auditSrc = readFileSync(new URL('./audit.mjs', import.meta.url), 'utf8');
const PAGES = [...new Map([...auditSrc.matchAll(/\['([a-z]+)', (null|'__[a-z]+')/g)]
  .map(m => [m[1], m[2] === 'null' ? null : m[2].slice(1, -1)])).entries()];

const POSES = [
  { name: 'dicht', w: 466, h: 678, insets: { top: 44, bottom: 20, left: 0, right: 0 } },
  { name: 'open', w: 669, h: 951, insets: { top: 32, bottom: 20, left: 0, right: 0 } },
  { name: 'open-liggend', w: 951, h: 669, insets: { top: 0, bottom: 20, left: 32, right: 0 } },
  { name: 'weer dicht', w: 466, h: 678, insets: { top: 44, bottom: 20, left: 0, right: 0 } },
];
const FINGER = 30;

const only = process.argv.slice(2).filter(a => !a.startsWith('-'));
const pages = only.length ? PAGES.filter(([n]) => only.includes(n)) : PAGES;
// the taps are random but repeatable; --seed=N plays a different game
let seed = Number(process.argv.find(a => a.startsWith('--seed='))?.slice(7) ?? 7);
const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

const browser = await chromium.launch({ executablePath });
const faults = [];
for (const [page, handle] of pages) {
  const ctx = await browser.newContext({ viewport: { width: POSES[0].w, height: POSES[0].h }, deviceScaleFactor: 1, locale: 'en-US', hasTouch: true });
  // the insets are read once per page load by some games and live by others; set them as a getter
  // the test can change, the way a phone's change when it is unfolded
  await ctx.addInitScript(i => { window.__insetsNow = i; Object.defineProperty(window, '__insets', { get: () => window.__insetsNow, configurable: true }); }, POSES[0].insets);
  await ctx.addInitScript(() => { window.__guideAlways = true; window.__welcome = 0; });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/favicon|net::ERR|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  try { await p.goto(`${BASE}/${page}.html`, { waitUntil: 'networkidle', timeout: 30000 }); } catch (e) { faults.push(`${page}: laadt niet (${String(e).split('\n')[0]})`); await ctx.close(); continue; }
  await p.waitForTimeout(1200);
  const url = p.url();
  for (const pose of POSES) {
    await p.evaluate(i => { window.__insetsNow = i; }, pose.insets);
    await p.setViewportSize({ width: pose.w, height: pose.h });
    await p.evaluate(() => window.dispatchEvent(new Event('resize')));
    await p.waitForTimeout(700);
    // a few taps at this size, so the page is mid-play when it next changes
    for (let i = 0; i < 6; i++) {
      if (p.url() !== url) { await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(600); }
      const bs = await p.evaluate(h => (h && window[h]?.debugState?.().buttons) || [], handle).catch(() => []);
      const b = bs[Math.floor(rnd() * bs.length)];
      // debugState gives canvas coordinates; the game drew them shifted in by the insets
      if (b) await p.mouse.click(b.x + pose.insets.left, b.y + pose.insets.top).catch(() => {});
      await p.waitForTimeout(250);
    }
    if (p.url() !== url) { await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(600); }
    // let what the last tap set moving come to rest: the rocket's view glides out over a few
    // hundred ms after a part lands, and a frame of that glide is not where anything stays
    await p.waitForTimeout(1000);
    const seen = await p.evaluate(h => {
      const st = h && window[h]?.debugState ? window[h].debugState() : null;
      const c = document.querySelector('canvas');
      const box = c ? c.getBoundingClientRect() : null;
      return { buttons: st?.buttons ?? [], canvas: box ? { w: Math.round(box.width), h: Math.round(box.height) } : null,
        page: { w: document.documentElement.scrollWidth } };
    }, handle).catch(e => ({ error: String(e) }));
    const where = `${page} @ ${pose.name}`;
    if (seen.error) { faults.push(`${where}: ${seen.error}`); continue; }
    if (seen.canvas && handle && (Math.abs(seen.canvas.w - pose.w) > 2 || Math.abs(seen.canvas.h - pose.h) > 2)) {
      faults.push(`${where}: canvas is ${seen.canvas.w}x${seen.canvas.h}, scherm ${pose.w}x${pose.h} (niet meegegroeid)`);
    }
    if (!handle && seen.page.w > pose.w + 2) faults.push(`${where}: pagina ${seen.page.w} breed op ${pose.w} (zijwaarts scrollen)`);
    const ins = pose.insets;
    for (const b of seen.buttons) {
      const x = b.x + ins.left, y = b.y + ins.top;
      const r = FINGER / 2;
      if (x - r < 0 || x + r > pose.w || y + r > pose.h) faults.push(`${where}: ${b.id} buiten beeld (${Math.round(x)},${Math.round(y)})`);
      else if (y - r < ins.top || y + r > pose.h - ins.bottom || x - r < ins.left || x + r > pose.w - ins.right) faults.push(`${where}: ${b.id} onder de rand van het scherm (${Math.round(x)},${Math.round(y)})`);
    }
  }
  if (errs.length) faults.push(`${page}: fout in de console: ${[...new Set(errs)].slice(0, 2).join(' | ')}`);
  await ctx.close();
}
await browser.close();
for (const f of faults) console.log(f);
console.log(`\n${faults.length} fouten over ${pages.length} pagina's x ${POSES.length} standen`);
process.exitCode = faults.length ? 1 : 0;
