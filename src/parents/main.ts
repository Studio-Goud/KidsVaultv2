import '../style.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import { CATALOG, byId, domainsPresent, open, shelf, type Domain } from '../platform/catalog';
import {
  cleanLog, weekOf,
  cleanChild, cleanUsed, dayKey, finished, FRESH_USED, leftToday, limitIsGuidance, limitsFor,
  limitsForAge, useToday, type Child, type Used,
} from '../platform/session';
import { cleanGate, needsSetup, setPin, tryPin, waitingFor, type GateState } from '../platform/gate';
import { QUESTIONS, domainsWithCounts } from './faq';
import { NL, T } from '../util/lang';
import { phoneLocales, unitsFor } from '../util/units';
import { eraseAll, persist, save } from '../util/storage';
import { uiSound } from '../platform/uisfx';
import { audioContext, audioState, unlockAudio } from '../util/audio';
import { forgetLine, speakLine, voiceLog } from '../platform/voice';
import { buy, canBuy, owned, price, refresh, restore, whenOwnedChanges } from '../platform/store';

// the file says `lang="nl"`; the app may be speaking English, and a screen reader goes by this
document.documentElement.lang = NL() ? 'nl' : 'en';

/**
 * The parent's half of the app.
 *
 * Everything here is for somebody who can read, standing in a kitchen, probably once a month.
 * So it is a plain page rather than a canvas: big rows, real form controls, no animation, and
 * nothing that has to be learnt. The child's half is the one that gets the craft.
 *
 * It is also the half that earns the purchase. A parent does not pay for sixteen games; they
 * pay to be able to hand over a phone without thinking about it. So the three things on this
 * page are the three things that buys: how long, what is on offer, and what happened.
 */

const root = document.getElementById('parents')!;

// Every press on this screen is heard, the same small sounds as everywhere else in Suri: a switch
// for anything that turns something on or off, a tap for the rest. One listener rather than one per
// button, because this screen builds its buttons afresh every time it changes.
root.addEventListener('pointerdown', e => {
  const hit = (e.target as HTMLElement | null)?.closest('button, a, input, summary, label');
  if (!hit) return;
  uiSound(hit.classList.contains('chip') || (hit as HTMLInputElement).type === 'checkbox' ? 'toggle' : 'tap');
});

// ---------------------------------------------------------------- the save, as this page sees it

const gate = (): GateState => cleanGate(save.family.gate);
const children = (): Child[] =>
  (save.family.children ?? []).map(cleanChild).filter((c): c is Child => c !== null);
const usedBy = (id: string): Used => cleanUsed(save.family.used?.[id]);

function writeGate(g: GateState): void { save.family.gate = g; persist(); }
function writeChildren(list: Child[]): void {
  save.family.children = list.map(c => ({ ...c, domains: c.domains.slice() }));
  persist();
}

const nowSecs = (): number => Math.floor(Date.now() / 1000);
const today = (): string => dayKey(new Date());

// ---------------------------------------------------------------- small builders

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, cls = '', html = '',
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}

function panel(title: string, ...kids: HTMLElement[]): HTMLElement {
  const p = el('div', 'panel');
  if (title) p.appendChild(el('h2', '', title));
  for (const k of kids) p.appendChild(k);
  return p;
}

function button(label: string, cls: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', `btn ${cls}`);
  b.type = 'button';
  b.textContent = label;
  b.addEventListener('click', onClick);
  return b;
}

function show(...kids: HTMLElement[]): void {
  root.textContent = '';
  const sheet = el('div', 'sheet');
  for (const k of kids) sheet.appendChild(k);
  root.appendChild(sheet);
}

// ---------------------------------------------------------------- the door

/**
 * The code, as four boxes.
 *
 * Four separate inputs rather than one, because on a phone that gives four big targets and a
 * numeric keyboard, and because a parent can see at a glance how far they have got.
 */
function pinBoxes(onFull: (pin: string) => void): HTMLElement {
  const wrap = el('div', 'pin');
  const boxes: HTMLInputElement[] = [];
  for (let i = 0; i < 4; i++) {
    const b = el('input');
    b.type = 'tel';
    b.inputMode = 'numeric';
    b.maxLength = 1;
    b.autocomplete = 'off';
    b.addEventListener('input', () => {
      b.value = b.value.replace(/\D/g, '').slice(0, 1);
      if (b.value && i < 3) boxes[i + 1].focus();
      const all = boxes.map(x => x.value).join('');
      if (all.length === 4) onFull(all);
    });
    b.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !b.value && i > 0) boxes[i - 1].focus();
    });
    boxes.push(b);
    wrap.appendChild(b);
  }
  requestAnimationFrame(() => boxes[0].focus());
  (wrap as HTMLElement & { clear?: () => void }).clear = () => {
    for (const b of boxes) b.value = '';
    boxes[0].focus();
  };
  return wrap;
}

function askForCode(): void {
  const g = gate();
  const wait = waitingFor(g, nowSecs());
  const bad = el('p', 'bad');

  if (wait > 0) {
    show(panel(T('Just a moment', 'Even wachten'),
      el('p', 'note', T(
        `Five wrong codes. Try again in ${wait} seconds.`,
        `Vijf keer een verkeerde code. Probeer het over ${wait} seconden nog eens.`)),
    ), homeLink());
    setTimeout(askForCode, 1000);
    return;
  }

  const boxes = pinBoxes(pin => {
    const a = tryPin(gate(), pin, nowSecs());
    writeGate(a.state);
    if (a.ok) { overview(); return; }
    (boxes as HTMLElement & { clear?: () => void }).clear?.();
    bad.textContent = a.why === 'waiting'
      ? T('Too many tries. Wait a minute.', 'Te vaak geprobeerd. Wacht even een minuutje.')
      : T('That is not it. Try again.', 'Dat is hem niet. Probeer het nog eens.');
    // said as well as written: the boxes empty themselves the moment the fourth digit goes in, and
    // a line under them is easy to miss when your eyes are on the keyboard
    forgetLine();
    speakLine(bad.textContent);
  });

  show(
    panel(T('For grown-ups', 'Voor ouders'),
      el('p', 'note', T('Type the four-digit code you chose.', 'Typ de code van vier cijfers die je hebt gekozen.')),
      boxes, bad,
      button(T('Forgot the code?', 'Code vergeten?'), 'quiet', () => forgotCode())),
    faqLink(askForCode),
    homeLink(),
  );
}

/**
 * A grown-up who forgot the code.
 *
 * Before this there was no way back in: the code is on this phone only, so nobody can send a new
 * one, and a parent locked out of their own settings could only delete the app. Instead a sum that
 * a child of two to eight cannot do in their head and has to read to know about: a two-digit number
 * times a one-digit one. That is the same kind of question Apple's own parental gates ask, and it
 * guards what the code guards, no more: the code is "not a safe", the panel below it says so. Right
 * answer: choose a new code. Wrong answer: a new sum, with no count of tries to game.
 */
function forgotCode(): void {
  const a = 12 + Math.floor(Math.random() * 78);
  const b = 3 + Math.floor(Math.random() * 7);
  const input = el('input', 'sum');
  input.type = 'text';
  input.inputMode = 'numeric';
  input.autocomplete = 'off';
  input.setAttribute('aria-label', T('Answer', 'Antwoord'));
  const bad = el('p', 'bad');
  const check = (): void => {
    if (Number(input.value.trim()) === a * b) { chooseCode(); return; }
    bad.textContent = T('That is not it. Here is another one.', 'Dat klopt niet. Hier is een andere.');
    setTimeout(forgotCode, 1200);
  };
  input.addEventListener('keydown', e => { if (e.key === 'Enter') check(); });
  show(
    panel(T('Forgot the code?', 'Code vergeten?'),
      el('p', 'note', T(
        'Then choose a new one. First a sum, so that it is a grown-up doing it:',
        'Kies dan een nieuwe. Eerst een som, zodat het een volwassene is die dat doet:')),
      el('p', 'sumq', `${a} × ${b} =`),
      input, bad,
      button(T('Next', 'Verder'), 'mint', check)),
    homeLink(),
  );
  requestAnimationFrame(() => input.focus());
}

/**
 * Everything gone, after asking twice. The second screen exists because the button sits among the
 * everyday settings and a thumb can land on it; the words on it say exactly what is lost.
 */
function erasePanel(): HTMLElement {
  return panel(T('Erase everything', 'Alles wissen'),
    el('p', 'note quiet', T(
      'Removes the children, their times, all progress and the code from this phone. The purchase stays: it is kept by Apple and comes back by itself.',
      'Haalt de kinderen, hun tijden, alle voortgang en de code van deze telefoon. De aankoop blijft: die bewaart Apple, en hij komt vanzelf terug.')),
    button(T('Erase everything', 'Alles wissen'), 'secondary', () => {
      show(
        panel(T('Erase everything?', 'Alles wissen?'),
          el('p', 'note', T(
            'The children, their times, all progress and the code. This cannot be undone.',
            'De kinderen, hun tijden, alle voortgang en de code. Dit kan niet ongedaan worden gemaakt.')),
          button(T('Yes, erase everything', 'Ja, alles wissen'), 'danger', () => {
            eraseAll();
            location.href = './index.html';
          }),
          button(T('No, go back', 'Nee, terug'), 'secondary', () => overview())),
      );
    }));
}

function chooseCode(): void {
  const bad = el('p', 'bad');
  let first = '';
  let boxes: HTMLElement;

  const ask = (): void => {
    boxes = pinBoxes(pin => {
      if (!first) {
        const r = setPin(gate(), pin);
        if (!r.ok) {
          bad.textContent = r.why === 'tooEasy'
            ? T('Pick something less obvious than that.', 'Kies iets minder voor de hand liggends dan dat.')
            : T('Four digits, please.', 'Vier cijfers graag.');
          (boxes as HTMLElement & { clear?: () => void }).clear?.();
          return;
        }
        first = pin;
        bad.textContent = '';
        draw(T('Once more, to be sure.', 'Nog een keer, voor de zekerheid.'));
        return;
      }
      if (pin !== first) {
        first = '';
        bad.textContent = T('Those were not the same. Start again.', 'Die waren niet hetzelfde. Begin opnieuw.');
        draw(T('Choose a code of four digits.', 'Kies een code van vier cijfers.'));
        return;
      }
      const r = setPin(gate(), pin);
      if (r.ok) { writeGate(r.state); overview(); }
    });
    return;
  };

  const draw = (line: string): void => {
    ask();
    show(
      panel(T('Choose a code', 'Kies een code'),
        el('p', 'note', line),
        el('p', 'note quiet', T(
          'This keeps your child out of the settings. Nothing here is sent anywhere; the code stays on this device.',
          'Hiermee houd je je kind uit de instellingen. Er gaat niets weg van dit toestel; de code blijft hier.')),
        boxes, bad),
      faqLink(() => draw(line)),
      homeLink(),
    );
  };

  draw(T('Choose a code of four digits.', 'Kies een code van vier cijfers.'));
}

// ---------------------------------------------------------------- who is playing

function overview(): void {
  const list = children();
  const kids = el('div', 'stack');

  for (const c of list) {
    const u = useToday(usedBy(c.id), today());
    const lim = limitsFor(c);
    const left = leftToday(u, c, today());
    const b = el('button', `kid${save.family.playing === c.id ? ' on' : ''}`);
    b.type = 'button';
    b.innerHTML = `<div class="who"><b>${c.name || T('Without a name', 'Zonder naam')}</b>
      <span>${c.years} ${T('years', 'jaar')} &middot; ${T('today', 'vandaag')} ${u.minutes} ${c.unlimited ? '' : `${T('of', 'van')} ${lim.perDay} `}${T('min', 'min')}</span></div>`;
    b.addEventListener('click', () => childScreen(c.id));
    kids.appendChild(b);
    // a bar that fills up says there is an end; without a limit there is none to show
    if (c.unlimited) continue;
    const bar = el('div', 'bar');
    bar.appendChild(el('i')).setAttribute('style', `width:${Math.round(100 - (left / lim.perDay) * 100)}%`);
    kids.appendChild(bar);
  }

  if (!list.length) {
    kids.appendChild(el('p', 'note', T(
      'Nobody yet. Add your child and the app knows how long they may play and what to offer.',
      'Nog niemand. Voeg je kind toe, dan weet de app hoe lang het mag spelen en wat het te zien krijgt.')));
  }

  show(
    el('h1', '', T('For grown-ups', 'Voor ouders')),
    panel(T('Who plays here', 'Wie spelen hier'), kids,
      button(T('Add a child', 'Kind toevoegen'), 'mint', () => addChild())),
    promisePanel(),
    purchasePanel(),
    pickerPanel(),
    feelPanel(),
    langPanel(),
    ...unitsPanel(),
    panel(T('The code', 'De code'),
      el('p', 'note quiet', T(
        'A code stops the everyday thing: a child wandering in here and turning off their own time limit. It is not a safe. A determined ten-year-old on a desktop computer can get past it.',
        'Een code houdt het alledaagse tegen: een kind dat hier binnenloopt en zijn eigen tijdslimiet uitzet. Het is geen kluis. Een vastberaden tienjarige op een computer komt erlangs.')),
      // the old code stays until the new one is chosen: wiping it first left the door open to
      // whoever picked up the phone next
      button(T('Change the code', 'Code wijzigen'), 'secondary', () => chooseCode())),
    erasePanel(),
    faqLink(overview),
    homeLink(),
  );
}

/**
 * Sound and vibration, for the whole app. Both switches were only inside Cloudhopper's own settings,
 * where no parent would look; they write the same two values every game reads.
 */
/**
 * "Test the sound": three chimes and one recorded sentence, through the same engine the games and
 * stories use, and a line underneath that says what the engine is doing.
 *
 * The owner heard nothing at all in TestFlight on 2026-12-04, while the browser played everything,
 * and from a screenshot nobody can tell a phone on silent from an engine iOS kept closed. The line
 * says which (running or suspended, the session type, the setting), so the next report names the
 * cause instead of the symptom. It is also simply useful to a parent who wonders if it is the phone.
 */
function soundCheck(): HTMLElement {
  const out = el('p', 'note quiet');
  const b = button(T('Test the sound', 'Geluid testen'), 'secondary', () => {
    unlockAudio();
    uiSound('surprise');
    const ac = audioContext();
    // one recorded line, played straight from its file, so the voice path is tested too
    if (ac) {
      void fetch('./voice/clips.json').then(r => r.json()).then((m: { en?: { file: string }[]; nl?: { file: string }[] }) => {
        const list = (NL() ? m.nl : m.en) ?? [];
        const clip = list[0];
        if (!clip) return null;
        return fetch(`./voice/${clip.file}`).then(r => r.arrayBuffer()).then(ab => ac.decodeAudioData(ab)).then(buf => {
          const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start();
        });
      }).catch(() => { out.textContent = `${audioState()} / voice failed`; });
    }
    setTimeout(() => {
      if (!/failed/.test(out.textContent ?? '')) out.textContent = audioState();
      // what the voice did in the stories of this visit, newest last, for a screenshot
      log.textContent = voiceLog().slice(-6).join('\n');
    }, 700);
  });
  const log = el('p', 'note quiet');
  log.style.whiteSpace = 'pre-wrap';
  log.style.fontSize = '12px';
  const box = el('div');
  box.append(b, out, log);
  return box;
}

function feelPanel(): HTMLElement {
  const line = (label: string, key: 'sound' | 'haptics'): HTMLElement => {
    const box = el('input') as HTMLInputElement;
    box.type = 'checkbox';
    box.checked = save[key] !== false;
    box.addEventListener('change', () => { save[key] = box.checked; persist(); });
    const row = el('div', 'line');
    const l = el('label');
    l.textContent = label;
    row.append(l, box);
    return row;
  };
  return panel(T('Sound and vibration', 'Geluid en trillen'),
    line(T('Sound', 'Geluid'), 'sound'),
    soundCheck(),
    line(T('Vibration', 'Trillen'), 'haptics'),
    el('p', 'note quiet', T(
      'A short tap you can feel on buttons, right answers and finished games. On an iPhone in the browser it only works while a finger is on the screen; in the app it always does.',
      'Een kort tikje dat je voelt bij knoppen, goede antwoorden en afgemaakte spelletjes. Op een iPhone in de browser werkt het alleen zolang er een vinger op het scherm is; in de app altijd.')));
}

/**
 * The language, for the whole app. The only switch used to sit inside Cloudhopper's own settings,
 * where no parent looks; a Dutch family with an English phone got English and could not find why.
 */
/**
 * The row of names on the front page. On by default, because with two children it saves the parent
 * screen at every handover; off for a family where one child would happily use the other's day.
 */
function pickerPanel(): HTMLElement {
  const box = el('input') as HTMLInputElement;
  box.type = 'checkbox';
  box.id = 'picker';
  box.checked = save.family.picker !== false;
  box.addEventListener('change', () => { save.family.picker = box.checked; persist(); });
  const line = el('div', 'line');
  const label = el('label');
  label.htmlFor = 'picker';
  label.textContent = T('Names on the front page', 'Namen op de voorpagina');
  line.append(label, box);
  return panel(T('Who is playing', 'Wie speelt er'), line,
    el('p', 'note quiet', T(
      'With more than one child, their names are on the front page and a tap says who is playing. A child can tap a brother or sister and use their time; switch it off if that matters in your house, and choose here instead.',
      'Met meer dan één kind staan de namen op de voorpagina en zegt een tik wie er speelt. Een kind kan op een broer of zus tikken en diens tijd gebruiken; zet het uit als dat bij jullie uitmaakt, en kies dan hier.')));
}

function langPanel(): HTMLElement {
  const row = el('div', 'line');
  const label = el('label');
  label.textContent = T('Language', 'Taal');
  const sel = el('select') as HTMLSelectElement;
  sel.id = 'lang';
  for (const [v, en, nl] of [['auto', 'Same as the phone', 'Zoals de telefoon'], ['nl', 'Nederlands', 'Nederlands'], ['en', 'English', 'English']] as Array<[string, string, string]>) {
    const o = el('option') as HTMLOptionElement;
    o.value = v; o.textContent = T(en, nl); o.selected = save.lang === v;
    sel.appendChild(o);
  }
  sel.addEventListener('change', () => { save.lang = sel.value as 'auto' | 'nl' | 'en'; persist(); location.reload(); });
  row.append(label, sel);
  return panel(T('Language', 'Taal'), row,
    el('p', 'note quiet', T('Everything Suri says and shows, in one language. Ruth speaks both.', 'Alles wat Suri zegt en laat zien, in één taal. Ruth spreekt ze allebei.')));
}

/**
 * Metric or US measurements: "six meters" or "about twenty feet". Only there when the app speaks
 * English, because Dutch is always metric and a switch that changes nothing is not shown
 * (rule 7 of CLAUDE.md). 'auto' follows the phone: US on an American one. No reload: nothing on
 * this page is a measurement, and every game reads the choice when it opens.
 */
function unitsPanel(): HTMLElement[] {
  // English only, so the words are English only: a Dutch half would be text nobody ever sees
  if (NL()) return [];
  const row = el('div', 'line');
  const label = el('label');
  label.textContent = 'Measurements';
  label.htmlFor = 'units';
  const sel = el('select') as HTMLSelectElement;
  sel.id = 'units';
  // the phone's own answer is named, so a parent can see what "the same as the phone" means here
  const phone = unitsFor('en', 'auto', phoneLocales()) === 'us' ? 'US' : 'metric';
  for (const [v, text] of [['auto', `Same as the phone (${phone})`], ['metric', 'Metric (meters, kilograms, °C)'], ['us', 'US (feet, pounds, °F)']]) {
    const o = el('option') as HTMLOptionElement;
    o.value = v; o.textContent = text; o.selected = save.units === v;
    sel.appendChild(o);
  }
  sel.addEventListener('change', () => { save.units = sel.value as 'auto' | 'metric' | 'us'; persist(); });
  row.append(label, sel);
  return [panel('Measurements', row,
    el('p', 'note quiet',
      'How Suri says how big, how far and how warm: "six meters" or "about twenty feet". The rocket game keeps meters per second and kilometers, the way NASA counts.'))];
}

/**
 * This week: what was played and what it practises, from the log the clock keeps. The thing a
 * parent is promised on the front page, and until now only a number.
 */
function weekPanel(id: string): HTMLElement {
  const week = weekOf(cleanLog(save.family.log?.[id], today()), today());
  const kids: HTMLElement[] = [];
  if (!week.length) {
    kids.push(el('p', 'note', T('Nothing yet this week.', 'Deze week nog niets.')));
  } else {
    const ul = el('ul', 'skills');
    for (const w of week) {
      const e = byId(w.id);
      const title = e ? (NL() ? e.titleNl : e.title) : w.id;
      const what = e ? (NL() ? e.practisesNl : e.practises) : '';
      const li = el('li');
      li.innerHTML = `<b>${title} &middot; ${w.minutes} ${T('min', 'min')}</b><span>${what}</span>`;
      ul.appendChild(li);
    }
    kids.push(ul);
  }
  kids.push(el('p', 'note quiet', T(
    'The last seven days, on this device only. "Practices" says what happens on the screen; nobody has measured what a child takes from it.',
    'De laatste zeven dagen, alleen op dit toestel. "Oefent" zegt wat er op het scherm gebeurt; niemand heeft gemeten wat een kind ervan meeneemt.')));
  return panel(T('This week', 'Deze week'), ...kids);
}

function addChild(): void {
  const list = children();
  const id = `k${Date.now().toString(36)}`;
  list.push({ id, name: '', years: 5, domains: [], limits: null, warn: false });
  writeChildren(list);
  if (!save.family.playing) { save.family.playing = id; persist(); }
  childScreen(id);
}

// ---------------------------------------------------------------- one child

function childScreen(id: string): void {
  const list = children();
  const c = list.find(x => x.id === id);
  if (!c) { overview(); return; }
  const write = (): void => writeChildren(list);

  // ---- name and age
  const name = el('input');
  name.type = 'text';
  name.value = c.name;
  name.placeholder = T('Name', 'Naam');
  name.addEventListener('input', () => { c.name = name.value.slice(0, 24); write(); });

  const years = el('select');
  for (let y = 2; y <= 8; y++) {
    const o = el('option');
    o.value = String(y);
    o.textContent = `${y} ${T('years', 'jaar')}`;
    if (y === c.years) o.selected = true;
    years.appendChild(o);
  }
  years.addEventListener('change', () => {
    c.years = Number(years.value);
    c.limits = null;                                  // a new age means the guidance again
    write();
    childScreen(id);
  });

  const whoLine = el('div', 'line');
  whoLine.append(name, years);

  // ---- how long
  const lim = limitsFor(c);
  const dayOut = el('b', '', `${lim.perDay} ${T('min', 'min')}`);
  const day = el('input');
  day.type = 'range';
  day.min = '10'; day.max = '120'; day.step = '5';
  day.value = String(lim.perDay);
  day.addEventListener('input', () => {
    const perDay = Number(day.value);
    c.limits = { perDay, perSitting: Math.min(limitsFor(c).perSitting, perDay) };
    dayOut.textContent = `${perDay} ${T('min', 'min')}`;
    write();
  });
  const dayLine = el('div', 'line');
  dayLine.append(el('label', '', T('Per day', 'Per dag')), day, dayOut);

  const none = el('input');
  none.type = 'checkbox';
  none.id = 'unlimited';
  none.checked = c.unlimited === true;
  none.addEventListener('change', () => {
    if (none.checked) c.unlimited = true; else delete c.unlimited;
    write();
    childScreen(id);
  });
  const noneLine = el('div', 'line');
  const noneLabel = el('label');
  noneLabel.htmlFor = 'unlimited';
  noneLabel.textContent = T('No limit', 'Geen limiet');
  noneLine.append(noneLabel, none);

  const advice = limitIsGuidance(c.years)
    ? T(
      `The Nederlands Jeugdinstituut advises ${limitsForAge(c.years).perDay} minutes a day at this age.`,
      `Het Nederlands Jeugdinstituut adviseert op deze leeftijd ${limitsForAge(c.years).perDay} minuten per dag.`)
    : T(
      'Above six there is no Dutch guideline we can point at, so this number is ours and you should treat it as a starting point, not as advice.',
      'Boven de zes is er geen Nederlandse richtlijn om naar te wijzen, dus dit getal is van ons. Zie het als een beginpunt, niet als advies.');

  // ---- the ending
  const warn = el('input');
  warn.type = 'checkbox';
  warn.checked = c.warn;
  warn.addEventListener('change', () => { c.warn = warn.checked; write(); });
  const warnLine = el('div', 'line');
  const warnLabel = el('label');
  warnLabel.textContent = T('Warn before the end', 'Waarschuwen voor het einde');
  warnLine.append(warnLabel, warn);

  // ---- what is on offer
  const chips = el('div', 'chips');
  for (const d of domainsPresent()) {
    const chip = el('button', `chip${c.domains.includes(d) ? ' on' : ''}`);
    chip.type = 'button';
    chip.textContent = domainName(d);
    chip.addEventListener('click', () => {
      c.domains = c.domains.includes(d) ? c.domains.filter(x => x !== d) : [...c.domains, d];
      write();
      childScreen(id);
    });
    chips.appendChild(chip);
  }

  // the same rows the child's shelf is built from, so this count cannot drift away from it
  const fits = shelf(c).now;

  // ---- what happened
  const u = useToday(usedBy(c.id), today());

  show(
    el('h1', '', c.name || T('This child', 'Dit kind')),
    panel(T('Who', 'Wie'), whoLine),
    // without a limit there is no number to set and no end to warn for, so neither is shown
    panel(T('How long', 'Hoe lang'), ...(c.unlimited ? [noneLine, el('p', 'note quiet', T(
      'Suri does not go to sleep by himself now. Switch this off and there is a time per day again.',
      'Suri gaat nu niet vanzelf slapen. Zet dit uit, dan is er weer een tijd per dag.'))] : [dayLine,
      el('p', 'note quiet', advice),
      noneLine,
      warnLine,
      el('p', 'note quiet', T(
        'Off is the researched setting (Hiniker and others, CHI 2016): a warning before the end made the handover harder, not easier; a last game that finishes properly works better. On, Suri says "two more minutes" once, out loud.',
        'Uit is de onderzochte stand (Hiniker e.a., CHI 2016): een waarschuwing vooraf bleek het stoppen juist moeilijker te maken; een laatste spelletje dat netjes afloopt werkt beter. Aan betekent dat Suri één keer hardop "nog twee minuten" zegt.'))])),
    panel(T('What is on offer', 'Wat er te doen is'),
      el('p', 'note', T(
        'Nothing chosen means everything. Choose one or more and the rest is put away.',
        'Niets gekozen betekent alles. Kies er een of meer, dan wordt de rest opgeborgen.')),
      chips,
      el('p', 'note quiet', `${fits.length} ${T('of', 'van de')} ${CATALOG.length} ${T('things fit this child right now.', 'dingen passen nu bij dit kind.')} ${T(
        'The age puts nothing away: what is still too old, or already outgrown, stays on the shelf in a row of its own.',
        'De leeftijd bergt niets op: wat nog te oud is, of al ontgroeid, blijft op de plank staan in een eigen rij.')}`)),
    panel(T('Today', 'Vandaag'),
      el('p', 'note', `${Math.round(u.minutes)} ${T('minutes', 'minuten')} &middot; ${u.finished} ${u.finished === 1 ? T('thing finished', 'ding afgemaakt') : T('things finished', 'dingen afgemaakt')}`),
      el('p', 'note quiet', T(
        'We do not compare your child with anybody else, and there is no league table. This is what happened, nothing more.',
        'We vergelijken je kind met niemand, en er is geen ranglijst. Dit is wat er gebeurd is, meer niet.'))),
    weekPanel(id),
    panel('',
      button(T('This one is playing', 'Deze speelt nu'), 'mint', () => {
        save.family.playing = id; persist(); overview();
        // a different screen, so it opens at its top: kept at the child page's scroll position it
        // used to land the parent halfway down the promises, with the child they chose out of sight
        window.scrollTo(0, 0);
      }),
      button(T('Remove this child', 'Dit kind verwijderen'), 'quiet', () => {
        const rest = list.filter(x => x.id !== id);
        writeChildren(rest);
        // the next child takes over, so the limit and the shelf do not silently switch off
        if (save.family.playing === id) { save.family.playing = rest[0]?.id ?? ''; persist(); }
        overview();
      })),
    button(T('Back', 'Terug'), 'secondary', () => overview()),
  );
}

function domainName(d: Domain): string {
  const names: Record<Domain, [string, string]> = {
    taal: ['Language', 'Taal'], rekenen: ['Numbers', 'Rekenen'], tijd: ['Time', 'Tijd'],
    vormen: ['Shapes', 'Vormen'], dieren: ['Animals', 'Dieren'], dinos: ['Dinosaurs', 'Dinosaurussen'],
    ruimte: ['Space', 'Ruimte'], techniek: ['Machines', 'Techniek'], natuur: ['Nature', 'Natuur'],
    muziek: ['Music', 'Muziek'], aardrijkskunde: ['Geography', 'Aardrijkskunde'], spel: ['Just for fun', 'Gewoon leuk'],
  };
  const n = names[d];
  return NL() ? n[1] : n[0];
}

// ---------------------------------------------------------------- the standing promises

function promisePanel(): HTMLElement {
  const lines: Array<[string, string]> = NL()
    ? [
      ['Geen advertenties', 'Niets onderbreekt een spel, en er wordt niets aan je kind verkocht.'],
      ['Geen volgsoftware', 'De voortgang blijft op dit toestel. Er gaat niets over je kind weg.'],
      ['Sessies eindigen', 'Elk spel heeft een laatste ronde, en met een tijdslimiet ook elke dag.'],
      ['We zeggen wat we niet weten', 'Waar een advies van ons komt in plaats van van onderzoek, staat dat erbij.'],
    ]
    : [
      ['No advertising', 'Nothing interrupts a game, and nothing is sold to your child.'],
      ['No tracking', 'Progress stays on this device. Nothing about your child leaves it.'],
      ['Sessions end', 'Every game has a last round, and with a limit set, so does every day.'],
      ['We say what we do not know', 'Where a number is ours rather than research, it says so.'],
    ];
  const ul = el('ul', 'skills');
  for (const [b, s] of lines) ul.appendChild(el('li', '', `<b>${b}</b><span>${s}</span>`));
  // the same promises, written out in full for Google Play; behind the code, so a child never lands on it
  const policy = el('a', 'btn quiet');
  policy.href = './privacy.html';
  policy.textContent = T('The privacy policy in full', 'De hele privacyverklaring');
  // what the app is, who answers for what, and where every photo, map and tune comes from
  const terms = el('a', 'btn quiet');
  terms.href = './terms.html';
  terms.textContent = T('Terms and sources', 'Voorwaarden en bronnen');
  return panel(T('What we promise', 'Wat we beloven'), ul, policy, terms);
}

/**
 * The one purchase (`src/platform/store.ts`), and the only place in Suri where anything can be bought.
 *
 * It is behind the code, which is the parental gate Apple asks of a children's app (guideline
 * 1.3); the child's half has a padlock on some cards and nothing else. The price on the button is
 * the App Store's own, in the parent's own currency, never a number typed in here. Where there is
 * no shop (a browser, Android until Google Play Billing is built) the panel explains and says where
 * buying is possible, and everything is open meanwhile.
 */
/**
 * What the purchase opens, named, for the parent deciding whether to buy.
 *
 * The owner asked on 2026-12-04 how to tempt people into buying everything. Not through the child:
 * a child is never shown a price or told to ask for one (rule 2, and Apple's guideline 1.3 for
 * children's apps). The honest place is here, behind the code, where the parent is: every game,
 * journey and story that is still closed, by name, so the €4,99 has something visible to weigh
 * against. Nothing about it is urgent, discounted or counting down. Gone once everything is open.
 */
function stillClosed(): HTMLElement {
  const closed = CATALOG.filter(e => !open(e));
  const box = el('div', 'stillclosed');
  if (!closed.length) return box;
  const names = closed.map(e => (NL() ? e.titleNl : e.title));
  box.append(
    el('p', 'note', `<b>${T(`${closed.length} more to open`, `Nog ${closed.length} om open te zetten`)}</b>`),
    el('p', 'note quiet', names.join(' · ')),
  );
  return box;
}

function purchasePanel(): HTMLElement {
  const box = el('div');
  const p = panel(T('Everything in Suri', 'Alles in Suri'),
    // No price in this sentence: the button carries the App Store's own, in the parent's currency.
    // A number written here was "$4.99 (€4.99)" while App Store Connect turned $4.99 into €5.99,
    // and a price in the app that differs from the store is a reason for review to refuse it.
    el('p', 'note', T(
      'One purchase, once. Something in every kind is always free; this opens everything, for good, for the whole family.',
      'Eén aankoop, één keer. In elke soort is iets altijd gratis; hiermee gaat alles open, voor altijd, voor het hele gezin.')),
    stillClosed(),
    box);
  p.classList.add('purchase');

  /** a line under the buttons, for what just happened */
  let said = '';
  let busy = false;
  // undefined while the App Store is still being asked, null when it could not be asked, and
  // 'missing' when it answered without the product
  const fill = (shown: string | 'missing' | null | undefined): void => {
    box.replaceChildren();
    if (!canBuy()) {
      box.appendChild(el('p', 'note quiet', T(
        'You can buy it in the app on an iPhone or iPad.',
        'Kopen kan in de app op een iPhone of iPad.')));
      return;
    }
    if (owned()) {
      box.appendChild(el('p', 'note', `<b>${T('Everything is open. Thank you.', 'Alles is open. Dank je wel.')}</b>`));
      return;
    }
    const act = async (job: () => Promise<string>): Promise<void> => {
      if (busy) return;
      busy = true;
      for (const b of box.querySelectorAll('button')) b.disabled = true;
      said = await job();
      busy = false;
      fill(shown);
    };
    if (shown === 'missing') {
      box.appendChild(el('p', 'note quiet', T(
        'Buying is not possible yet: the App Store does not offer this purchase at the moment. Please try again later.',
        'Kopen kan nog niet: de App Store biedt deze aankoop op dit moment niet aan. Probeer het later nog eens.')));
    } else if (shown) {
      box.appendChild(button(T(`Open everything for ${shown}`, `Alles openen voor ${shown}`), 'gold', () => void act(async () => {
        const r = await buy();
        if (r === 'pending') return T('Waiting for approval. Once it is given, everything opens by itself.', 'Wacht op goedkeuring. Zodra die er is, gaat alles vanzelf open.');
        if (r === 'failed') return T('That did not work. Please try again later.', 'Dat lukte niet. Probeer het later nog eens.');
        return '';
      })));
    } else if (shown === null) {
      box.appendChild(el('p', 'note quiet', T(
        'The App Store cannot be reached just now. Check the internet connection and try again.',
        'De App Store is nu niet te bereiken. Kijk of er internet is en probeer het nog eens.')));
    }
    box.appendChild(button(T('Restore purchase', 'Aankoop herstellen'), 'secondary', () => void act(async () =>
      (await restore()) ? '' : T('No purchase was found for this Apple ID.', 'Op deze Apple ID is geen aankoop gevonden.'))));
    if (said) box.appendChild(el('p', 'note quiet', said));
  };

  fill(undefined);
  if (canBuy()) {
    let shown: string | 'missing' | null | undefined;
    void price().then(pr => { shown = pr; if (!busy) fill(shown); });
    redrawPurchase = () => { if (!busy && p.isConnected) fill(shown); };
  }
  return p;
}

/** The purchase panel on the screen now; this screen is rebuilt often, the listener is added once. */
let redrawPurchase: (() => void) | null = null;
whenOwnedChanges(() => redrawPurchase?.());

/**
 * The questions page.
 *
 * It sits in front of the code rather than behind it, because it is the page a parent who has not
 * decided about this app yet needs to read, and asking them for a code they have not chosen would
 * be a strange way to answer "what is this for".
 */
function faqScreen(back: () => void): void {
  const kids: HTMLElement[] = [
    panel(T('Questions', 'Vragen'),
      el('p', 'note', T(
        'Everything below is as it really is. Where something is not built yet or not known, it says so.',
        'Alles hieronder staat er zoals het werkelijk is. Waar iets nog niet gebouwd of niet bekend is, staat dat erbij.'))),
  ];

  for (const q of QUESTIONS) {
    const d = el('details', 'q');
    const sum = el('summary');
    sum.textContent = NL() ? q.qNl : q.q;
    d.appendChild(sum);
    const body = el('div', 'body');
    for (const para of (NL() ? q.aNl : q.a)) body.appendChild(el('p', 'note', '')).textContent = para;
    d.appendChild(body);
    kids.push(d);
  }

  // the subjects, built from the catalogue rather than typed out again, so this cannot drift
  const subjects = el('details', 'q');
  const sum = el('summary');
  sum.textContent = T('Which subjects are in here, and what each one is for',
    'Welke onderwerpen erin zitten, en waar elk voor is');
  subjects.appendChild(sum);
  const ul = el('ul', 'skills');
  for (const row of domainsWithCounts()) {
    const li = el('li');
    const b = el('b'); b.textContent = `${row.name} · ${row.n}`;
    const sp = el('span'); sp.textContent = row.note;
    li.appendChild(b); li.appendChild(sp);
    ul.appendChild(li);
  }
  const body = el('div', 'body');
  body.appendChild(ul);
  subjects.appendChild(body);
  kids.push(subjects);

  kids.push(button(T('Back', 'Terug'), 'quiet', back));
  show(...kids, homeLink());
}

/** The link to the questions, which every door on this screen carries. */
function faqLink(back: () => void): HTMLElement {
  return button(T('Why does this app exist?', 'Waarom bestaat deze app?'), 'quiet',
    () => faqScreen(back));
}

function homeLink(): HTMLElement {
  const a = el('a', 'btn quiet');
  a.href = './';
  a.textContent = T('Back to Suri', 'Terug naar Suri');
  return a;
}

// ---------------------------------------------------------------- go

if (needsSetup(gate())) chooseCode(); else askForCode();
void refresh();
