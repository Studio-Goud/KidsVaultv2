/**
 * Take out the recordings no page will ever say.
 *
 * Since 2026-12-02 only the stories, the discovery journeys and five games speak
 * (`SPEAKING_PAGES` in `src/platform/voice.ts`). The recordings of the twenty quiet games stayed in
 * `public/voice/` and went into the app unheard, at about 38 MB, while the whole voice folder stood
 * at 198 MB against the 200 MB Google Play allows for one download. This keeps a recording only
 * when its words are on the list `scripts/voice.mjs lines` makes for that language, which is the
 * same list `render` records from, so a line put back on a speaking page is simply recorded again.
 *
 *   node scripts/voiceprune.mjs --dry    what would go, and how much
 *   node scripts/voiceprune.mjs          take it out of the manifest and off the disk
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';

const MANIFEST = 'public/voice/clips.json';
const DRY = process.argv.includes('--dry');
const norm = s => s.replace(/\s+/g, ' ').trim();
const raw = JSON.parse(readFileSync(MANIFEST, 'utf8'));

for (const lang of ['nl', 'en']) {
  const out = execFileSync('node', ['scripts/voice.mjs', 'lines', ...(lang === 'en' ? ['--lang', 'en'] : [])], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const wanted = new Set(out.split('\n').map(norm).filter(Boolean));
  // a list that came back nearly empty means the harvest broke, not that nothing is said
  if (wanted.size < 1000) throw new Error(`only ${wanted.size} ${lang} lines listed; refusing to prune`);
  const keep = [], gone = [];
  for (const c of raw[lang] ?? []) (wanted.has(norm(c.text ?? '')) ? keep : gone).push(c);
  let bytes = 0;
  for (const c of gone) { try { bytes += statSync(`public/voice/${c.file}`).size; } catch { /* already gone */ } }
  console.log(`${lang}: keep ${keep.length}, remove ${gone.length} (${(bytes / 1e6).toFixed(1)} MB)`);
  if (DRY) continue;
  for (const c of gone) rmSync(`public/voice/${c.file}`, { force: true });
  raw[lang] = keep;
}
if (!DRY) writeFileSync(MANIFEST, JSON.stringify(raw, null, 1) + '\n');
