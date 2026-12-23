/**
 * Suri's voice, rendered once on this machine and shipped as audio files.
 *
 * The owner wants a natural voice instead of whatever the phone happens to have, and has an
 * ElevenLabs account for it: Ruth for the Dutch lines, and since 2026-10-01 a man's voice for the
 * English ones, because Ruth reading English was neither Ruth nor English. The manifest holds one
 * voice id per language, so the two can be changed apart. This script is the whole of that pipeline, and it runs here and
 * never on a phone: every line is sent to ElevenLabs once, the mp3 lands in `public/voice/nl/`,
 * and from then on the app plays a file. Nothing about a child is in any of it - these are the
 * app's own sentences - and the app itself still makes no request anywhere (rule 1 in CLAUDE.md).
 *
 * The key is read from the environment as ELEVENLABS_API_KEY and never written anywhere.
 *
 *   node scripts/voice.mjs voices              the account's own voices, and Dutch women from the library
 *   node scripts/voice.mjs sample <id> [<id>]  five Suri lines per voice, in .cache/voice-samples
 *   node scripts/voice.mjs render <id> [--dry] every line not yet recorded, and the manifest
 *
 * Add `--lang en` to sample or render the English half; the voice id then applies to English only.
 *
 * Which lines: every Dutch string the source holds as a sentence - the second half of each
 * `T(en, nl)` and every `...Nl:` field - found by reading the source with the TypeScript parser.
 * That is more than is ever said out loud, and the extra costs a few credits and nothing else. What
 * it cannot find is a line assembled at runtime ("acht plus vijf is dertien"); those stay on the
 * device's voice. Recordings are filed under `lineKey()` from `src/platform/voicekey.ts`, which the
 * app uses to look them up, so a line whose words change simply falls back until this runs again.
 */

import ts from 'typescript';
import { nlNumbers } from './nlnumbers.mjs';
import { build } from 'esbuild';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const API = 'https://api.elevenlabs.io';
const MANIFEST = 'public/voice/clips.json';
/** which half of the app to record: `--lang en` for the English lines, in their own voice */
const LANG = arg('--lang') === 'en' ? 'en' : 'nl';
const OUT = `public/voice/${LANG}`;
/**
 * The model. Multilingual v2 was the steadiest for long-form Dutch and carried the first twelve
 * thousand lines; on 2026-11-05 the owner listened to both and chose v3, which is the more
 * natural of the two, for both languages. Override with --model.
 */
const MODEL = arg('--model') ?? 'eleven_v3';
/**
 * Mono at 44 kHz; the bitrate is per language. The first recordings were 32 kbit/s at 22 kHz,
 * which a phone speaker barely notices. The owner wanted the voices as good as they can be: the
 * English, the first language, is 64 kbit/s (104 MB for six thousand clips). Both languages at 64
 * would put the voice past the 200 MB Google Play allows for one download, so the Dutch is 32 at
 * 44 kHz, the owner's choice of 2026-11-05. Override with --kbps 32|64|96|128.
 */
const KBPS = Number(arg('--kbps') ?? 64);
const FORMAT = `mp3_44100_${KBPS}`;

const SAMPLES = LANG === 'en' ? [
  'Hi, I am Suri. Shall we do something together?',
  'Tap the chimes. Or run your finger across them.',
  'Push the two crates together and count all the apples.',
  'A great white shark can grow to about six metres. That is longer than a car.',
  'This will be your last game for today. Pick a nice one.',
] : [
  'Hoi, ik ben Suri. Zullen we samen iets gaan doen?',
  'Tik op de klokjes. Of strijk er met je vinger overheen.',
  'Schuif de twee kisten tegen elkaar en tel alle appels.',
  'Een witte haai kan zo’n zes meter lang worden. Dat is langer dan een auto.',
  'Dit wordt je laatste spelletje van vandaag. Kies maar een leuke.',
];

function arg(name) {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

function key() {
  const k = process.env.ELEVENLABS_API_KEY;
  if (!k) {
    console.error('ELEVENLABS_API_KEY is not set. Add it to the environment; never paste it into a file here.');
    process.exit(2);
  }
  return k;
}

async function api(path, opts = {}) {
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(API + path, { ...opts, headers: { 'xi-api-key': key(), ...(opts.headers ?? {}) } });
    // busy is not broken: wait and try again, a few times
    if ((r.status === 429 || r.status >= 500) && attempt < 5) {
      await new Promise(res => setTimeout(res, 1500 * 2 ** attempt));
      continue;
    }
    return r;
  }
}

async function lineKeyFn() {
  const dir = mkdtempSync(join(tmpdir(), 'suri-voice-'));
  const file = join(dir, 'voicekey.mjs');
  await build({ entryPoints: ['src/platform/voicekey.ts'], bundle: true, format: 'esm', outfile: file, logLevel: 'warning' });
  const mod = await import(pathToFileURL(file).href);
  rmSync(dir, { recursive: true, force: true });
  return mod;
}

/**
 * The source files the speaking pages are built from, and nothing else.
 *
 * Since the owner's decision of 2026-12-02 only the discovery journeys and the stories speak
 * (`SPEAKING_PAGES` in `src/platform/voice.ts`); a game is quiet whatever it asks for, so a line
 * that only a game says is credit spent on silence. Each speaking page is bundled once to see which
 * files it pulls in, and only those files are read for lines. That is also why Letterbos' words,
 * the planet rows and the 3737 animal names are no longer on the list: all three belong to games.
 */
async function speakingFiles(trials = false) {
  const dir = mkdtempSync(join(tmpdir(), 'suri-pages-'));
  const file = join(dir, 'voice.mjs');
  await build({ entryPoints: ['src/platform/voice.ts'], bundle: true, format: 'esm', outfile: file, logLevel: 'warning' });
  const { SPEAKING_PAGES, TRIAL_PAGES } = await import(pathToFileURL(file).href);
  const files = new Set();
  for (const page of trials ? TRIAL_PAGES : SPEAKING_PAGES) {
    const html = readFileSync(`${page}.html`, 'utf8');
    const entry = /<script[^>]*src="\/?([^"]+\.ts)"/.exec(html)?.[1];
    if (!entry) throw new Error(`${page}.html has no script entry`);
    const res = await build({ entryPoints: [entry], bundle: true, write: false, metafile: true, format: 'esm', outdir: dir, logLevel: 'silent', loader: { '.woff': 'empty', '.woff2': 'empty', '.css': 'empty' } });
    for (const input of Object.keys(res.metafile.inputs)) if (input.startsWith('src/') && input.endsWith('.ts')) files.add(join(input));
  }
  rmSync(dir, { recursive: true, force: true });
  return files;
}

/**
 * What the speaking games say that is data rather than a sentence in the source, so the parser
 * below never sees it: Letterbos' words, ladders and sentences in each language's own book, and the
 * animal names the Animal Book says as the heading of a page. Each list is only there while its
 * game is on `SPEAKING_GAMES`; take the game off and its words stop being asked for.
 */
async function spokenData() {
  const dir = mkdtempSync(join(tmpdir(), 'suri-data-'));
  const file = join(dir, 'data.mjs');
  await build({
    stdin: { contents: "export * from './src/games/letters/words.ts'; export { SPEAKING_GAMES } from './src/platform/voice.ts'; export { clockLines } from './src/games/clock/model.ts';", resolveDir: process.cwd(), loader: 'ts' },
    bundle: true, format: 'esm', outfile: file, logLevel: 'warning',
  });
  const L = await import(pathToFileURL(file).href);
  rmSync(dir, { recursive: true, force: true });
  const out = [];
  if (L.SPEAKING_GAMES.includes('letters')) {
    const book = LANG === 'en' ? 'en' : 'nl';
    out.push(
      ...L.wordsOf(book).map(w => w.w),
      ...L.laddersOf(book).flat(),
      ...L.sentencesOf(book).map(x => x.nl.join(' ')),
      ...L.sentenceWordsOf(book),
    );
  }
  // Klokkijken says a time in pieces ("Zet de klok op" + "kwart voor vier"), built at runtime from
  // the hour and the minute; clockLines() lists every piece. Every minute, not just the fives:
  // "Losse minuten" asks for them, and the owner wants every game that speaks to be complete.
  if (L.SPEAKING_GAMES.includes('clock')) out.push(...L.clockLines(LANG === 'nl', true));
  // last, so that if the credit runs out it is the animal names that wait
  if (L.SPEAKING_GAMES.includes('animals')) {
    const animals = JSON.parse(readFileSync('public/animals/animals.json', 'utf8')).species;
    out.push(...animals.map(x => (LANG === 'en' ? x.e : x.n)));
  }
  return out;
}

/** Every Dutch sentence in the source. */
function harvest(only, extra = []) {
  const files = [];
  const walk = d => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.ts') && only.has(p)) files.push(p);
    }
  };
  walk('src');
  const lines = new Set();
  const lit = n => ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n);
  for (const f of files) {
    const sf = ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true);
    const visit = n => {
      const half = LANG === 'nl' ? 1 : 0;
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'T'
        && n.arguments.length === 2 && lit(n.arguments[half])) lines.add(n.arguments[half].text);
      if (LANG === 'nl' && ts.isPropertyAssignment(n) && /Nl$/.test(n.name.getText(sf)) && lit(n.initializer)) lines.add(n.initializer.text);
      // English: a field whose Dutch twin sits beside it, `hint` next to `hintNl`
      if (LANG === 'en' && ts.isPropertyAssignment(n) && lit(n.initializer) && ts.isObjectLiteralExpression(n.parent)) {
        const name = n.name.getText(sf);
        if (n.parent.properties.some(pr => pr.name && pr.name.getText(sf) === `${name}Nl`)) lines.add(n.initializer.text);
      }
      // English with an American twin, `U('six meters', 'about twenty feet')` (src/util/units.ts):
      // both halves are said, depending on what the parent chose, so both are recorded
      if (LANG === 'en' && ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'U'
        && n.arguments.length === 2) for (const a of n.arguments) if (lit(a)) lines.add(a.text);
      // `NL() ? 'Dutch' : 'English'`, and the same with a plain `nl` flag
      if (ts.isConditionalExpression(n)
        && ((ts.isCallExpression(n.condition) && n.condition.expression.getText(sf) === 'NL')
          || (ts.isIdentifier(n.condition) && n.condition.text === 'nl'))) {
        const pick = LANG === 'nl' ? n.whenTrue : n.whenFalse;
        if (lit(pick)) lines.add(pick.text);
      }
      // Moonshot says "<mission> - <speed> m/s als de brandstof op is" for every rung of its ladder
      if (f.endsWith(join('moonshot', 'design.ts')) && ts.isObjectLiteralExpression(n)) {
        const get = k => n.properties.find(pr => ts.isPropertyAssignment(pr) && pr.name.getText(sf) === k);
        const sp = get('speed'), nm = get('nameNl');
        const en = get('name');
        if (sp && nm && ts.isNumericLiteral(sp.initializer) && lit(nm.initializer)) {
          if (LANG === 'nl') lines.add(`${nm.initializer.text} - ${sp.initializer.text} m/s als de brandstof op is`);
          else if (en && lit(en.initializer)) lines.add(`${en.initializer.text} - ${sp.initializer.text} m/s when the fuel runs out`);
        }
      }
      // Stroomkring says "<part> gedraaid." when a part with a plus and a minus is turned round
      if (f.endsWith(join('circuit', 'sim.ts')) && ts.isPropertyAssignment(n) && lit(n.initializer)
        && n.name.getText(sf) === (LANG === 'nl' ? 'nameNl' : 'name')) lines.add(`${n.initializer.text} ${LANG === 'nl' ? 'gedraaid' : 'turned'}.`);
      // a row whose Dutch field is simply `nl` (the animal groups), and its `en` twin
      if (ts.isPropertyAssignment(n) && n.name.getText(sf) === LANG && lit(n.initializer)) lines.add(n.initializer.text);
      // a table of names, `const CONTINENT_NL = { eu: 'Europa' }` and `CONTINENT_EN`
      if (ts.isVariableDeclaration(n) && new RegExp(`_${LANG.toUpperCase()}$`).test(n.name.getText(sf)) && n.initializer
        && ts.isObjectLiteralExpression(n.initializer)) {
        for (const pr of n.initializer.properties) if (ts.isPropertyAssignment(pr) && lit(pr.initializer)) lines.add(pr.initializer.text);
      }
      // one half of an old-style dictionary, `const nl = { key: '...' }` (src/i18n.ts)
      if (ts.isVariableDeclaration(n) && n.name.getText(sf) === LANG && n.initializer
        && ts.isObjectLiteralExpression(n.initializer)) {
        for (const pr of n.initializer.properties) if (ts.isPropertyAssignment(pr) && lit(pr.initializer)) lines.add(pr.initializer.text);
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  // Short labels are kept too: the first run left them out as "read, not said", and then the animal
  // book said "Zoeken" and the night sky said "Kijk goed" in the phone's voice. A label costs a few
  // credits; a gap costs a second voice.
  const norm = x => x.replace(/\s+/g, ' ').trim();
  const keep = x => /[a-zà-ÿ]/i.test(x) && !/[<>{}]/.test(x);
  // the source's own lines first, sorted; then the extra lists in their own order, so that what
  // is put last (the animal names) is what waits if the credit runs out
  return [...new Set([...[...lines].map(norm).filter(keep).sort(), ...extra.map(norm).filter(keep)])];
}

/**
 * What the voice is actually given to read. The line is still filed under its own words; only the
 * reading changes, because "m/s" read letter by letter is not what anybody would say to a child.
 */
const readable = text => (LANG === 'nl' ? nlNumbers(text
  .replace(/(\d)\s*m\/s\b/g, '$1 meter per seconde')
  .replace(/(\d)\s*km\/s\b/g, '$1 kilometer per seconde')
  .replace(/(\d)\s*km\/[hu]\b/g, '$1 kilometer per uur')
  .replace(/\bkm\b(?!\/)/g, 'kilometer')
  .replace(/(\d)\s*×/g, '$1 keer')) : text
  .replace(/(\d)\s*m\/s\b/g, '$1 metres per second')
  .replace(/(\d)\s*km\/s\b/g, '$1 kilometres per second')
  .replace(/(\d)\s*km\/h\b/g, '$1 kilometres per hour')
  .replace(/(\d)\s*×/g, '$1 times'));

async function tts(voice, text) {
  const body = {
    text: readable(text),
    model_id: MODEL,
    // steady rather than theatrical: the same line should sound the same every time a child hears
    // it. v3 knows only stability and similarity, and its stability is three steps: 0.5 is "natural"
    voice_settings: MODEL.startsWith('eleven_v3')
      ? { stability: 0.5, similarity_boost: 0.8 }
      : { stability: 0.55, similarity_boost: 0.8, style: 0.15, use_speaker_boost: true },
  };
  if (MODEL !== 'eleven_multilingual_v2') body.language_code = LANG;
  const r = await api(`/v1/text-to-speech/${voice}?output_format=${FORMAT}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 300)}`);
  return Buffer.from(await r.arrayBuffer());
}

async function voices() {
  const own = await (await api('/v1/voices')).json();
  const mine = (own.voices ?? []).map(v => ({
    id: v.voice_id, name: v.name, where: 'eigen', gender: v.labels?.gender ?? '', lang: v.labels?.language ?? v.labels?.accent ?? '',
  }));
  const lib = await (await api('/v1/shared-voices?language=nl&gender=female&page_size=30&sort=usage_character_count_1y')).json();
  const shared = (lib.voices ?? []).map(v => ({
    id: v.voice_id, name: v.name, where: 'bibliotheek', gender: v.gender ?? '', lang: `${v.language ?? ''} ${v.accent ?? ''}`.trim(),
    note: (v.description ?? '').slice(0, 80), owner: v.public_owner_id,
  }));
  for (const v of [...mine, ...shared]) {
    console.log(`${v.id}  ${v.where.padEnd(11)} ${v.gender.padEnd(7)} ${v.lang.padEnd(16)} ${v.name}${v.note ? ` - ${v.note}` : ''}`);
  }
}

async function sample(ids) {
  const dir = '.cache/voice-samples';
  mkdirSync(dir, { recursive: true });
  const rows = [];
  for (const id of ids) {
    for (let i = 0; i < SAMPLES.length; i++) {
      const file = `${id}-${i + 1}.mp3`;
      writeFileSync(join(dir, file), await tts(id, SAMPLES[i]));
      rows.push(`<p><b>${id}</b> ${i + 1}: ${SAMPLES[i]}<br><audio controls src="${file}"></audio></p>`);
      console.log(`${id} ${i + 1}/${SAMPLES.length}`);
    }
  }
  writeFileSync(join(dir, 'index.html'), `<meta charset="utf-8"><title>Suri - stemproef</title>${rows.join('\n')}`);
  console.log(`\n${rows.length} samples in ${dir}`);
}

/**
 * Every line, and which of them only a trial says. Those are filed under `trial/`, so that the build for the
 * phones can leave them out in one go (`vite.config.ts`).
 */
async function allLines() {
  const app = harvest(await speakingFiles(), await spokenData()), has = new Set(app);
  const trial = harvest(await speakingFiles(true)).filter(t => !has.has(t));
  return { all: [...app, ...trial], trial: new Set(trial) };
}

async function render(voice, dry) {
  const { lineKey } = await lineKeyFn();
  const { all, trial } = await allLines();
  const raw = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};
  // before 2026-10-01 the manifest held one voice for both languages, as a string
  const voicesNow = typeof raw._voice === 'object' && raw._voice ? raw._voice : { nl: raw._voice, en: raw._voice };
  // Every clip remembers the voice and model that made it; one from before that was true gets the
  // manifest's old voice and model stamped on. A clip from an earlier voice is not thrown away when
  // the voice changes: it keeps playing until the new voice has said the same line, because a
  // whole language is more than a month of credit and a child should hear George rather than the
  // phone while Matilda is still being recorded.
  const kept = (raw[LANG] ?? [])
    .filter(c => existsSync(join('public/voice', c.file)))
    .map(c => ({ ...c, voice: c.voice ?? voicesNow[LANG], model: c.model ?? raw._model }));
  const current = new Set(kept.filter(c => c.voice === voice && c.model === MODEL).map(c => c.id));
  // --trial: only what the trial says, so trying a story out costs nothing but that story
  const todo = all.filter(t => !current.has(lineKey(t)) && (!process.argv.includes('--trial') || trial.has(t)));
  const chars = todo.reduce((a, t) => a + t.length, 0);
  const earlier = new Set(kept.map(c => c.id));
  const old = todo.filter(t => earlier.has(lineKey(t))).length;
  console.log(`${all.length} lines, ${current.size} already recorded, ${todo.length} to do (${old} of them still in an earlier voice), ${chars} characters`);
  // a dry run also says which lines, so it is clear what the credits would be spent on
  if (dry) for (const t of todo) console.log(`  ${t}`);
  if (dry || !todo.length) return;

  for (const d of [OUT, `public/voice/trial/${LANG}`]) mkdirSync(d, { recursive: true });
  const rows = [...kept];
  const replace = row => { const i = rows.findIndex(c => c.id === row.id); if (i >= 0) rows[i] = row; else rows.push(row); };
  // The other language is written back with its own stamps filled in, because `_model` below is
  // about to change: a Dutch clip without a stamp would otherwise read as made by the new model.
  const other = LANG === 'nl' ? 'en' : 'nl';
  const otherRows = (raw[other] ?? []).map(c => ({ ...c, voice: c.voice ?? voicesNow[other], model: c.model ?? raw._model }));
  const sorted = () => rows.slice().sort((a, b) => a.id.localeCompare(b.id));
  const save = () => writeFileSync(MANIFEST, JSON.stringify({
    _: 'Recorded lines, rendered by scripts/voice.mjs. Filed under lineKey() of their words; a line not in here is not said. See docs/voice.md.',
    _voice: { ...voicesNow, [LANG]: voice }, _model: MODEL,
    nl: LANG === 'nl' ? sorted() : otherRows,
    en: LANG === 'en' ? sorted() : otherRows,
  }, null, 1) + '\n');

  let done = 0, failed = 0;
  const queue = todo.slice();
  const worker = async () => {
    for (let t = queue.shift(); t !== undefined; t = queue.shift()) {
      const id = lineKey(t);
      try {
        const mp3 = await tts(voice, t);
        const file = `${trial.has(t) ? 'trial/' : ''}${LANG}/${id}.mp3`;
        writeFileSync(join('public/voice', file), mp3);
        replace({ id, file, secs: Math.round((mp3.length * 8 / (KBPS * 1000)) * 10) / 10, text: t, voice, model: MODEL });
      } catch (e) {
        failed++;
        console.error(`\n  failed: ${t.slice(0, 60)} - ${String(e.message).slice(0, 160)}`);
        // a key that is wrong or may not speak fails every line the same way: stop at the first
        // one rather than send the other thousand. (Node's fetch ignores HTTPS_PROXY unless
        // NODE_USE_ENV_PROXY=1 is set, which is one way to arrive here with no key at all.)
        if (String(e.message).startsWith('401')) queue.length = 0;
      }
      done++;
      // written as it goes, so a run that is stopped halfway keeps what it paid for
      if (done % 20 === 0) { save(); process.stdout.write(`\r${done}/${todo.length}`); }
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  save();
  console.log(`\r${done - failed} recorded, ${failed} failed`);
}

// the flags that take a value: their value is not a voice id
const [cmd, ...rest] = process.argv.slice(2).filter((a, i, all) => !a.startsWith('--') && !['--model', '--lang', '--kbps'].includes(all[i - 1] ?? ''));
if (cmd === 'voices') await voices();
else if (cmd === 'sample' && rest.length) await sample(rest);
else if (cmd === 'render' && rest[0]) await render(rest[0], process.argv.includes('--dry'));
else if (cmd === 'lines') for (const l of (await allLines()).all) console.log(l);
else {
  console.log('node scripts/voice.mjs voices | sample <voiceId>... | render <voiceId> [--dry] [--trial] | lines');
  process.exit(cmd ? 1 : 0);
}
