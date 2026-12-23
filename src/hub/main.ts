/**
 * Suri, the front door.
 *
 * One page that holds every game in the world, says in a line what each one practises, and carries
 * the promise the whole thing rests on: no advertising, no tracking, and a session that ends.
 */

import '../style.css';
import { drawSeasonsThumb, drawAnimalsThumb, drawAtlasThumb, drawCircuitThumb, drawClockThumb, drawLettersThumb, drawDigThumb, drawMarketThumb, drawMoonThumb, drawNumbersThumb, drawPuffThumb, drawPlaneThumb, drawRhythmThumb, drawStarsThumb, drawTideThumb, drawTripThumb, drawDiveThumb, drawDinoThumb, drawBodyThumb, drawToothThumb, drawLightThumb, drawSatThumb, drawTummyThumb, drawEvoThumb, drawValleyThumb } from './thumbs';
import { drawTrafficThumb } from './verkeerthumb';
import { drawDarkThumb } from './donkerthumb';
import { drawPeekThumb } from './kiekeboethumb';
import { drawPatroonThumb } from './patroonthumb';
import { drawOpruimenThumb } from './opruimenthumb';
import { drawStippenThumb } from './stippenthumb';
import { drawTorenThumb } from './torenthumb';
import { drawMazeThumb } from './doolhofthumb';
import { drawSpiegelThumb } from './spiegelthumb';
import { drawSlideThumb } from './schuifthumb';
import { drawWeegschaalThumb } from './weegschaalthumb';
import { drawMemoryThumb } from './memorythumb';
import { drawJigsawThumb } from './legpuzzelthumb';
import { drawShapePuzzleThumb } from './vormpuzzelthumb';
import { drawKralenThumb } from './kralenthumb';
import { drawMarsRoverThumb } from './marsroverthumb';
import { drawPaintThumb } from './vingerverfthumb';
import { drawRhymeThumb } from './rijmbosthumb';
import { drawDrumThumb } from './trommelthumb';
import { drawSongThumb } from './liedjethumb';
import { drawMarbleThumb } from './knikkerbaanthumb';
import { drawShadowThumb } from './schaduwthumb';
import { drawPostThumb } from './postbodethumb';
import { NL, T } from '../util/lang';
import { open, shelf, shelves, themeOf, type Entry, type Theme } from '../platform/catalog';
import { refresh, whenOwnedChanges } from '../platform/store';
import { uiSound } from '../platform/uisfx';
import { lastGoNow, startClock } from '../platform/clock';
import { drawGuide } from '../platform/guide';
import { loadVoice, speakLine } from '../platform/voice';
import { playingChild, yearsNow } from '../platform/who';
import { persist, save } from '../util/storage';
import { cleanChild } from '../platform/session';
import { soundThenGo } from './homebtn';
import { isFirstStart } from '../platform/firststart';
import { showWelcome } from './welcome';

// the file says `lang="nl"`; the app may be speaking English, and a screen reader goes by this
document.documentElement.lang = NL() ? 'nl' : 'en';



/**
 * What each entry looks like on the shelf. The words live in the catalogue; this is only the
 * picture, because a thumbnail is presentation and belongs with the page that shows it.
 */
const ART: Record<string, { img?: string; tint?: string; paint?: (c: HTMLCanvasElement) => void }> = {
  cloudhopper: { paint: drawPlaneThumb },
  nightwatch: { paint: drawStarsThumb },
  orbit: { img: './img/planets/saturn.jpg' },
  moonshot: { paint: drawMoonThumb },
  circuit: { paint: drawCircuitThumb },
  mill: { paint: drawValleyThumb },
  tidepool: { paint: drawTideThumb },
  market: { paint: drawMarketThumb },
  puffball: { paint: drawPuffThumb },
  dig: { paint: drawDigThumb },
  clock: { paint: drawClockThumb },
  atlas: { paint: drawAtlasThumb },
  animals: { paint: drawAnimalsThumb },
  letters: { paint: drawLettersThumb },
  rhythm: { paint: drawRhythmThumb },
  numbers: { paint: drawNumbersThumb },
  reis: { paint: drawTripThumb },
  seasons: { paint: drawSeasonsThumb },
  diepzee: { paint: drawDiveThumb },
  dino: { paint: drawDinoThumb },
  lichaam: { paint: drawBodyThumb },
  tand: { paint: drawToothThumb },
  lichtje: { paint: drawLightThumb },
  satelliet: { paint: drawSatThumb },
  buikpijn: { paint: drawTummyThumb },
  verkeer: { paint: drawTrafficThumb },
  donker: { paint: drawDarkThumb },
  kiekeboe: { paint: drawPeekThumb },
  vingerverf: { paint: drawPaintThumb },
  rijmbos: { paint: drawRhymeThumb },
  trommel: { paint: drawDrumThumb },
  liedje: { paint: drawSongThumb },
  knikkerbaan: { paint: drawMarbleThumb },
  schaduw: { paint: drawShadowThumb },
  postbode: { paint: drawPostThumb },
  evolutie: { paint: drawEvoThumb },
  patroon: { paint: drawPatroonThumb },
  opruimen: { paint: drawOpruimenThumb },
  stippen: { paint: drawStippenThumb },
  toren: { paint: drawTorenThumb },
  doolhof: { paint: drawMazeThumb },
  spiegel: { paint: drawSpiegelThumb },
  schuif: { paint: drawSlideThumb },
  weegschaal: { paint: drawWeegschaalThumb },
  memory: { paint: drawMemoryThumb },
  legpuzzel: { paint: drawJigsawThumb },
  vormpuzzel: { paint: drawShapePuzzleThumb },
  kralen: { paint: drawKralenThumb },
  marsrover: { paint: drawMarsRoverThumb },
};

/**
 * What Suri says when a closed card is tapped (rule 6: a child who cannot read is told, not shown).
 *
 * It says what is true and where to go instead, and nothing else. No "ask your mum or dad", no
 * price, no way to the shop: a child sent to nag a parent about a purchase is the manipulation rule
 * 2 forbids, and Apple forbids it in a children's app as well (guideline 1.3). The buying is on the
 * parent screen, behind the code, where a child who wanders in finds nothing to press.
 */
const CLOSED_LINE = (): string =>
  T('This one is still closed. Pick one without a lock.', 'Deze staat nog dicht. Kies er een zonder slotje.');

/** A small padlock, drawn in the same stroke style as the house button. */
const LOCK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" ' +
  'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  '<rect x="5" y="10.5" width="14" height="10" rx="2.4"/><path d="M8.2 10.5V7.6a3.8 3.8 0 0 1 7.6 0v2.9"/></svg>';

function card(g: Entry): HTMLElement {
  const art = ART[g.id] ?? {};
  const a = document.createElement('a');
  const closed = !open(g);
  a.className = closed ? 'gamecard closed' : 'gamecard';
  if (closed) {
    // no href: nothing to open, and nothing to long-press into a new tab either
    a.setAttribute('role', 'button');
    a.tabIndex = 0;
    // not aria-disabled: a tap does something, it says why the card is closed
    a.setAttribute('aria-label', `${NL() ? g.titleNl : g.title}. ${CLOSED_LINE()}`);
    a.dataset.closed = g.id;
    a.addEventListener('click', e => { e.preventDefault(); uiSound('tap'); speakLine(CLOSED_LINE()); });
    a.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); a.click(); } });
  } else {
    a.href = `./${g.id}.html`;
    a.addEventListener('click', e => soundThenGo(e, a.href, 'open'));
  }
  // the age is a span now rather than a floor: the app runs from two to eight and a thing a child
  // has outgrown should say so
  a.innerHTML = `
    <div class="gamethumb"></div>
    <div class="gamebody">
      <div class="gamehead"><h3>${NL() ? g.titleNl : g.title}</h3><span class="agepill">${g.from}-${g.to}</span></div>
      <div class="practises">${NL() ? g.practisesNl : g.practises}</div>
    </div>`;
  picture(a.querySelector('.gamethumb') as HTMLElement, art);
  if (closed) {
    const lock = document.createElement('span');
    lock.className = 'cardlock';
    lock.innerHTML = LOCK_SVG;
    (a.querySelector('.gamethumb') as HTMLElement).appendChild(lock);
  }
  return a;
}

/** The picture of one entry, into a box: a photograph shown whole, or a canvas painted to size. */
function picture(box: HTMLElement, art: { img?: string; tint?: string; paint?: (c: HTMLCanvasElement) => void }): void {
  if (art.img) {
    const im = document.createElement('img');
    im.src = art.img; im.alt = '';
    im.loading = 'lazy';
    box.appendChild(im);
    if (art.tint) box.style.background = art.tint;
  } else if (art.paint) {
    const c = document.createElement('canvas');
    box.appendChild(c);
    // the canvas needs its laid out size before it can be painted at the right resolution
    requestAnimationFrame(() => art.paint!(c));
    window.addEventListener('resize', () => art.paint!(c));
  }
}

/**
 * The card that is addressed to a parent, and the way in to their own screen.
 *
 * The link lives here and not in a corner of the shelf, because this is the paragraph a grown-up
 * who has picked up the phone is already reading. Before it existed the only way into the parent
 * screen was the closing overlay at the end of a day - which needs a child profile, which can only
 * be made in the parent screen. There was no door.
 *
 * It is not hidden from the child either. It does not need to be: what is behind it is behind a
 * code, and a shelf of games is more interesting than a settings page to everyone under ten.
 */
function promise(): HTMLElement {
  const d = document.createElement('div');
  d.className = 'card promise';
  d.innerHTML = `
    <div class="sub">${T('What we promise parents', 'Wat we ouders beloven')}</div>
    <ul class="skills">
      <li><b>${T('No advertising', 'Geen advertenties')}</b><span>${T(
        'Nothing interrupts a game, and nothing is sold to your child.',
        'Niets onderbreekt een spel, en er wordt niets aan je kind verkocht.')}</span></li>
      <li><b>${T('No tracking, no account', 'Geen volgsoftware, geen account')}</b><span>${T(
        'Progress stays on the device. Nothing about your child leaves it.',
        'De voortgang blijft op het toestel. Er gaat niets over je kind weg.')}</span></li>
      <li><b>${T('Sessions end', 'Sessies eindigen')}</b><span>${T(
        'Every game has a last round. No endless loop, no daily reward pulling anyone back.',
        'Elk spel heeft een laatste ronde. Geen oneindige lus, geen dagelijkse beloning die terugtrekt.')}</span></li>
      <li><b>${T('We say what we do not know', 'We zeggen wat we niet weten')}</b><span>${T(
        'Each game states what it practices, and where the evidence stops.',
        'Elk spel vertelt wat het oefent, en waar het bewijs ophoudt.')}</span></li>
    </ul>
    <a class="parentlink" href="./parents.html">${T(
      'For grown-ups: time limits, subjects, and the questions parents ask',
      'Voor ouders: tijdslimiet, onderwerpen, en de vragen die ouders stellen')}</a>`;
  return d;
}

const root = document.getElementById('hub')!;

/**
 * The top of the shelf: who this is, and the way out to the grown-ups.
 *
 * It used to be the app's name in white type on the pale sky, which needed a dark wash painted
 * behind it to be readable at all - and that wash read as a smudge. Dark type on a pale sky needs
 * nothing behind it, so the wash is gone and the name is ink.
 *
 * The way into the parent screen lives here rather than at the foot of the page. A parent opening
 * this app for the first time is looking for their own settings, and asking them to scroll past
 * eighteen game cards to find them was the wrong way round.
 */
const head = document.createElement('header');
head.className = 'hubtop';
head.innerHTML = `
  <button type="button" class="mark" aria-label="Suri"><canvas></canvas></button>
  <div class="name">
    <div class="word">Suri</div>
    <div class="tag">${T('Games that practice something real', 'Spellen die iets echts oefenen')}</div>
  </div>
  <a class="grownups" href="./parents.html">${T('For grown-ups', 'Voor ouders')}</a>`;
root.appendChild(head);
/**
 * Suri himself, standing at the top of the shelf, where his picture used to be a flat icon. He is
 * who the app is named after, and on the page a child sees most he did not move. A tap makes him
 * cheer, and that is all it does.
 */
{
  const b = head.querySelector('.mark') as HTMLButtonElement;
  const c = b.querySelector('canvas') as HTMLCanvasElement;
  const ctx = c.getContext('2d');
  let glad = 0, t = 0, last = performance.now();
  b.addEventListener('click', () => { uiSound('tap'); glad = 1.4; });
  const paint = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now; t += dt; glad = Math.max(0, glad - dt);
    const w = c.clientWidth, h = c.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (ctx && w) {
      if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      const hop = glad > 0 ? Math.abs(Math.sin(t * 9)) * h * 0.05 : 0;
      drawGuide(ctx, w * 0.54, h * 0.97 - hop, h * 1.2, { pose: glad > 0 ? 'cheer' : 'watch', t });
    }
    requestAnimationFrame(paint);
  };
  requestAnimationFrame(paint);
}
const grown = head.querySelector('.grownups') as HTMLAnchorElement;
grown.addEventListener('click', e => soundThenGo(e, grown.href, 'tap'));

/**
 * Who is playing, as a row of names.
 *
 * With two children in a family, switching used to mean the parent screen, the code and three
 * taps, every time the phone changed hands. Now the names are here, and a tap is enough. The cost
 * is that a child can pick a sibling's name and use their day; the parent decides whether that is
 * a problem in their house and can take the row away on their screen (`family.picker`). One child,
 * or none: nothing to choose, nothing shown.
 */
const family = (save.family.children ?? []).map(c => cleanChild(c)).filter((c): c is NonNullable<typeof c> => !!c && !!c.name);
if (family.length > 1 && save.family.picker !== false) {
  const row = document.createElement('div');
  row.className = 'whoplays';
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', T('Who is playing', 'Wie speelt er'));
  for (const c of family) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'whoplays-name' + (c.id === save.family.playing ? ' on' : '');
    b.textContent = c.name;
    b.addEventListener('click', () => {
      if (c.id === save.family.playing) return;
      save.family.playing = c.id;
      persist();
      location.reload();
    });
    row.appendChild(b);
  }
  root.appendChild(row);
}

/**
 * The shelf, for the child who is playing.
 *
 * What the parent chose on their own screen is applied here, and nowhere else: subjects switched
 * off are not on the shelf, and the age splits it into what fits now, what is still to grow into,
 * and what the child has outgrown. `shelf()` says why nothing disappears on a birthday.
 *
 * `yearsNow()` rather than the child's own age, so the audit's `__years` hook shows each shelf.
 */
/**
 * The shelf: eight tiles for the eight kinds of thing, and under them the things of the one chosen.
 *
 * On 2026-11-08 the shelf became rows that slide sideways. The owner found, on a phone, that
 * nobody could tell there was more to the right: a half card at the edge is a hint for an adult
 * who knows the pattern, and nothing for a four-year-old. So nothing on this page is out of sight
 * any more. The kinds are tiles with a picture, all of them on the screen at once, and the things
 * of the chosen kind are an ordinary grid that grows downward. A tile says its name when it is
 * tapped (rule 6), and the choice is kept for the rest of the visit, so coming back from a game
 * lands on the same kind.
 */
const TILE_ART: Record<Theme, string> = {
  dieren: 'kiekeboe', maken: 'vingerverf', verhalen: 'tand', ontdekreizen: 'reis',
  taal: 'letters', rekenen: 'market', bouwen: 'moonshot', ruimte: 'orbit',
};

function grid(list: Entry[]): HTMLElement {
  const g = document.createElement('div');
  g.className = 'gamegrid';
  for (const e of list) g.appendChild(card(e));
  return g;
}

function subhead(text: string): HTMLElement {
  const h = document.createElement('h2');
  h.className = 'shelfhead';
  h.textContent = text;
  return h;
}

const kid = playingChild();
const years = yearsNow();
const rows = shelf(years === null ? null : { years, domains: kid?.domains ?? [] });
const everything = [...rows.now, ...rows.later, ...rows.earlier];
// a kind is offered when it has something on the shelf at all; the ones that fit now come first
const fitsNow = (id: Theme): number => (rows.now.some(e => themeOf(e) === id) ? 0 : 1);
const kinds = shelves(everything).map(r => r.theme).sort((x, y) => fitsNow(x.id) - fitsNow(y.id));

const KEPT = 'suri.hub.theme';
const remembered = (): Theme | null => { try { return sessionStorage.getItem(KEPT) as Theme | null; } catch { return null; } };
let chosen: Theme = kinds.find(k => k.id === remembered())?.id ?? kinds[0]?.id ?? 'dieren';

const tiles = document.createElement('div');
tiles.className = 'kinds';
tiles.setAttribute('role', 'tablist');
tiles.setAttribute('aria-label', T('What do you feel like?', 'Waar heb je zin in?'));
const things = document.createElement('div');
things.className = 'things';

function showKind(id: Theme): void {
  chosen = id;
  try { sessionStorage.setItem(KEPT, id); } catch { /* private mode: the choice lasts this page */ }
  for (const t of tiles.querySelectorAll<HTMLButtonElement>('.kind')) {
    const on = t.dataset.kind === id;
    t.classList.toggle('on', on);
    t.setAttribute('aria-selected', String(on));
  }
  things.replaceChildren();
  const now = rows.now.filter(e => themeOf(e) === id);
  const later = rows.later.filter(e => themeOf(e) === id);
  const earlier = rows.earlier.filter(e => themeOf(e) === id);
  if (now.length) things.appendChild(grid(now));
  if (later.length) { things.appendChild(subhead(T('Still to grow into', 'Hier groei je nog naartoe'))); things.appendChild(grid(later)); }
  if (earlier.length) { things.appendChild(subhead(T('From when you were smaller', 'Van toen je kleiner was'))); things.appendChild(grid(earlier)); }
}

for (const k of kinds) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'kind';
  b.dataset.kind = k.id;
  b.setAttribute('role', 'tab');
  b.setAttribute('aria-label', NL() ? k.sayNl : k.say);
  b.innerHTML = `<span class="kindpic"></span><span class="kindname">${NL() ? k.nameNl : k.name}</span>`;
  picture(b.querySelector('.kindpic') as HTMLElement, ART[TILE_ART[k.id]] ?? {});
  b.addEventListener('click', () => {
    speakLine(NL() ? k.sayNl : k.say);
    if (k.id === chosen) return;
    showKind(k.id);
    // on a phone the grid starts below the fold of the tiles; bring its top into view
    const top = things.getBoundingClientRect().top;
    if (top > window.innerHeight * 0.75) things.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  tiles.appendChild(b);
}
root.appendChild(tiles);
root.appendChild(things);
showKind(chosen);
const card0 = promise();
const plink = card0.querySelector('.parentlink') as HTMLAnchorElement;
plink.addEventListener('click', e => soundThenGo(e, plink.href, 'tap'));
root.appendChild(card0);

/**
 * "This is your last one today."
 *
 * Announced here, on the shelf, where a child is choosing - not in the middle of a game, and not
 * as a clock counting down. It is the whole of the researched ending: a last go that is known to
 * be the last, played to its own end.
 */
if (lastGoNow()) {
  const say = document.createElement('div');
  say.className = 'card lastgo';
  const line = T('This is your last one today. Pick a good one.', 'Dit wordt je laatste spelletje van vandaag. Kies maar een leuke.');
  say.innerHTML = `<canvas width="120" height="120"></canvas><p>${line}</p>`;
  // rule 6: said, not only written; the first tap on the page lets it through
  speakLine(line);
  root.insertBefore(say, root.firstChild?.nextSibling ?? null);
  const c = say.querySelector('canvas') as HTMLCanvasElement;
  const ctx = c.getContext('2d');
  if (ctx) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = 120 * dpr; c.height = 120 * dpr;
    let t = 0;
    const paint = (): void => {
      t += 0.016;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, 120, 120);
      drawGuide(ctx, 60, 112, 104, { pose: 'watch', t });
      requestAnimationFrame(paint);
    };
    paint();
  }
}

loadVoice();
startClock();
// what the App Store says is owned, which may differ from the save (bought on another phone in the
// family, refunded); the cards are drawn again only when the answer changed
whenOwnedChanges(() => showKind(chosen));
void refresh();

// the first opening comes before the shelf. `__welcome` is a debug hook like `__years`: 0 keeps it
// away, 1 to 3 opens one of its screens
const forcedStep = (window as unknown as { __welcome?: number }).__welcome;
if (forcedStep === undefined ? years === null && isFirstStart(save) : forcedStep > 0) {
  showWelcome(root, (box, e) => picture(box, ART[e.id] ?? {}), forcedStep === 2 || forcedStep === 3 ? forcedStep : 1);
}
