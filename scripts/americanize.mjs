// British -> American English in the strings of the source, never in identifiers or keys.
//
//   node scripts/americanize.mjs            what it would change
//   node scripts/americanize.mjs --write    change it
//
// English (US) is the first language of the stores since 2026-11-04, and the English was written
// in British spelling. Run it again after writing new English; a changed line needs `npm run voice`.
// A string literal is touched only if it is text: it has a space in it, or starts with a capital.
// A bare lowercase word like 'colour' is a key some code compares against, and is left alone.
import ts from 'typescript';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
const WRITE = process.argv.includes('--write');
const PAIRS = [
  ['colourful', 'colorful'], ['colouring', 'coloring'], ['coloured', 'colored'], ['colours', 'colors'], ['colour', 'color'],
  ['favourites', 'favorites'], ['favourite', 'favorite'],
  ['centimetres', 'centimeters'], ['centimetre', 'centimeter'], ['millimetres', 'millimeters'], ['millimetre', 'millimeter'],
  ['kilometres', 'kilometers'], ['kilometre', 'kilometer'], ['metres', 'meters'], ['metre', 'meter'],
  ['centred', 'centered'], ['centres', 'centers'], ['centre', 'center'],
  ['greyish', 'grayish'], ['greys', 'grays'], ['grey', 'gray'],
  ['neighbourhood', 'neighborhood'], ['neighbours', 'neighbors'], ['neighbour', 'neighbor'],
  ['practises', 'practices'], ['practised', 'practiced'], ['practising', 'practicing'], ['practise', 'practice'],
  ['behaviours', 'behaviors'], ['behaviour', 'behavior'], ['maths', 'math'], ['programme', 'program'],
  ['recognising', 'recognizing'], ['recognised', 'recognized'], ['recognises', 'recognizes'], ['recognise', 'recognize'],
  ['organising', 'organizing'], ['organised', 'organized'], ['organise', 'organize'],
  ['realising', 'realizing'], ['realised', 'realized'], ['realise', 'realize'],
  ['memorising', 'memorizing'], ['memorise', 'memorize'], ['apologise', 'apologize'], ['summarise', 'summarize'],
  ['travelling', 'traveling'], ['travelled', 'traveled'], ['traveller', 'traveler'],
  ['labelled', 'labeled'], ['modelling', 'modeling'], ['cancelled', 'canceled'],
  ['aluminium', 'aluminum'], ['jewellery', 'jewelry'], ['aeroplanes', 'airplanes'], ['aeroplane', 'airplane'],
  ['tyres', 'tires'], ['tyre', 'tire'], ['moulds', 'molds'], ['mould', 'mold'], ['analyse', 'analyze'],
  ['defence', 'defense'], ['licence', 'license'], ['catalogue', 'catalog'], ['dialogue', 'dialog'],
  ['mum', 'mom'], ['mummy', 'mommy'],
  ['pavement', 'sidewalk'], ['zebra crossing', 'crosswalk'], ['rubbish', 'trash'],
];
const re = new RegExp(`\\b(${PAIRS.map(p => p[0]).join('|')})\\b`, 'gi');
const map = new Map(PAIRS);
const keep = (from, to) => from[0] === from[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to;
// Markup inside a template literal (class="practises") is code, not text: words directly after an
// attribute's opening quote are left alone, which is how a CSS class lost its style on 2026-12-02.
const fix = text => text.replace(re, (m, _w, at, all) => (/[a-z-]+="[^"]*$/.test(all.slice(0, at)) ? m : keep(m, map.get(m.toLowerCase()))));
const isText = t => /\s/.test(t) || /^[A-Z]/.test(t);
const files = [];
const walk = d => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts')) files.push(p); } };
walk('src');
// sound prompts are not shown to anyone, and changing one throws away its rendered sound
// and Cloudhopper's radio says runways the way its recordings say them (src/util/audio.ts)
for (let i = files.length - 1; i >= 0; i--) if (files[i].endsWith('sfxspec.ts') || files[i].endsWith('util/audio.ts')) files.splice(i, 1);
const seen = new Map(); let lits = 0;
for (const file of files) {
  const src = readFileSync(file, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true);
  const edits = [];
  const visit = n => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
      const start = n.getStart(sf), end = n.getEnd();
      const raw = src.slice(start, end);
      const text = n.text ?? '';
      if (isText(text) && re.test(raw)) {
        re.lastIndex = 0;
        const fixed = fix(raw);
        if (fixed !== raw) {
          edits.push([start, end, fixed]); lits++;
          for (const m of raw.match(re) ?? []) seen.set(m.toLowerCase(), (seen.get(m.toLowerCase()) ?? 0) + 1);
        }
      }
      re.lastIndex = 0;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  if (edits.length && WRITE) {
    let out = src;
    for (const [s, e, t] of edits.sort((a, b) => b[0] - a[0])) out = out.slice(0, s) + t + out.slice(e);
    writeFileSync(file, out);
  }
}
console.log(WRITE ? 'geschreven' : 'droog', lits, 'teksten');
console.log([...seen].sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w}:${n}`).join(' '));
