/**
 * The App Store screenshots, made from the real app in a browser.
 *
 * Six per device class (iPhone with Dynamic Island, medium display, at 1206 x 2622, which App Store Connect asked for in December 2026; iPad 13" at 2064 x 2752), in English and Dutch,
 * into docs/store/appstore/. A screenshot that no longer matches the app is what a review turns
 * down, so this is a script and not a one-off: run it again after the front page or a shown game
 * changes. Needs the dev server (npm run dev). ONLY=<page> remakes one page.
 *
 *   node scripts/storeshots.mjs
 */
import { chromium, executablePath } from './browser.mjs';
const OUT = 'docs/store/appstore';
const BASE = process.env.AUDIT_URL ?? 'http://localhost:5173';
const DEV = { iphone: { w: 402, h: 874, s: 3 }, ipad: { w: 1032, h: 1376, s: 2 } };
// every save field a fresh phone would have, plus a few levels open so a card shows progress
const SAVE = { taught: ['legpuzzel','marsrover','kralen','vormpuzzel','memory','dig','orbit','rhythm','kiekeboe'], sound: true };
const tapBtn = async (p, h, re) => { const b = (await p.evaluate(h => window[h].debugState().buttons, h)).find(x => re.test(x.id)); if (b) await p.mouse.click(b.x, b.y); return !!b; };
const SHOTS = [
  ['01-hub', 'index', null, async () => {}],
  ['02-legpuzzel', 'legpuzzel', '__legpuzzel', async (p) => { await tapBtn(p, '__legpuzzel', /^level:0$/); await p.waitForTimeout(2500); await p.evaluate(() => { for (const i of [0,2]) window.__legpuzzel.debugPlace(i); }); }],
  ['03-kiekeboe', 'kiekeboe', '__kiekeboe', async (p) => { await tapBtn(p, '__kiekeboe', /./); await p.waitForTimeout(1200); for (const k of [0,2,5]) { const bs = await p.evaluate(() => window.__kiekeboe.debugState().buttons); const b = bs.filter(x=>/spot|hide/.test(x.id))[k]; if (b) await p.mouse.click(b.x,b.y); await p.waitForTimeout(500);} }],
  ['04-marsrover', 'marsrover', '__rover', async (p) => { await tapBtn(p, '__rover', /^level:0$/); await p.waitForTimeout(4000); }],
  ['05-kralen', 'kralen', '__kralen', async (p) => { await tapBtn(p, '__kralen', /^level:0$/); await p.waitForTimeout(4000); }],
  ['06-orbit', 'orbit', '__orbit', async (p) => { await p.waitForTimeout(500); }],
];
const b = await chromium.launch({ executablePath });
for (const lang of ['en', 'nl']) for (const [dev, d] of Object.entries(DEV)) {
  const ctx = await b.newContext({ viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.s, locale: lang === 'en' ? 'en-US' : 'nl-NL', hasTouch: false });
  await ctx.addInitScript(s => { const k='cloudhopper.save.v1'; const old = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify({ ...old, ...s })); window.__years = 6; }, SAVE);
  for (const [name, page, h, setup] of SHOTS.filter(x => !process.env.ONLY || x[1] === process.env.ONLY)) {
    const p = await ctx.newPage();
    if (page === 'index') await p.addInitScript(() => { delete window.__years; });
    await p.goto(`${BASE}/${page}.html`); await p.waitForTimeout(1800);
    try { await setup(p); } catch (e) { console.log(name, 'setup', e.message); }
    await p.waitForTimeout(1500);
    await p.screenshot({ path: `${OUT}/${lang}-${dev}-${name}.jpg`, type: 'jpeg', quality: 90 });
    await p.close();
  }
  await ctx.close();
}
await b.close();
console.log('done');
