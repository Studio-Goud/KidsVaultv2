import { lang } from '../util/lang';
import { save } from '../util/storage';
import { lineKey } from './voicekey';

/**
 * The app's voice.
 *
 * Fourteen of the sixteen experiences currently explain themselves in writing, to children who
 * mostly cannot read. Fixing that is the largest single piece of work in the product, and the
 * thing that decides how expensive it is, is not the code - it is where the sound comes from.
 *
 * There are three ways to get a Dutch voice, and this module is built so the choice can be made
 * per line rather than once for the whole app:
 *
 *  1. **The device's own voice.** Free, already installed, works offline on iOS and on most
 *     Android phones, and available today. It is also flat, and on a phone without a Dutch voice
 *     it is absent entirely. Good enough to build against, not good enough to be the product.
 *  2. **Clips rendered before the app ships.** An open-source speech model runs on a developer's
 *     machine, once, and the result is an audio file in `public/voice/`. Consistent on every
 *     device, no model on the phone, no runtime cost, works offline, and each line costs nothing
 *     after it is made. This is where the fixed lines should end up.
 *  3. **A person in a room with a microphone.** The warmest, the most expensive, and the hardest
 *     to change. Right for the guide and the handful of lines a child hears every single day.
 *
 * Since 2026-12-02 only the second is used. The owner heard the device's voice as a robot and
 * asked for it to be gone from the whole app, so a line without a recording is now silence, never
 * the machine reading it out. The same day the owner decided that only the stories and the discovery
 * journeys speak at all: a game has to be playable without a voice, partly so a child is not tied
 * to sound and partly because every recorded line costs money. `SPEAKING_PAGES` is that list.
 *
 * Three rules hold everywhere, taken from Letterbos, which is the only part of the app that
 * already speaks:
 *  - nothing is ever waited on. No game state may live behind a voice that might not exist;
 *  - anything new cancels what was still being said. A child who taps four times hears the fourth;
 *  - if there is no voice at all, everything still works. Speech is an addition, never a gate.
 */

export interface Clip {
  /** the line's id, e.g. `moonshot.tapARocket` */
  id: string;
  /** the file, relative to `public/voice/`, e.g. `nl/moonshot-tap.mp3` */
  file: string;
  /** roughly how long it lasts, in seconds, so a screen can wait for it without loading it */
  secs: number;
}

export interface Manifest {
  nl: Clip[];
  en: Clip[];
}

const EMPTY: Manifest = { nl: [], en: [] };
let clips: Manifest = EMPTY;

/**
 * A manifest that has been hand-edited, truncated or written by an older version.
 *
 * Kept pure and exported so it can be tested without a browser: everything else in this file
 * needs a window.
 */
export function cleanManifest(raw: unknown): Manifest {
  const out: Manifest = { nl: [], en: [] };
  if (!raw || typeof raw !== 'object') return out;
  for (const key of ['nl', 'en'] as const) {
    const list = (raw as Record<string, unknown>)[key];
    if (!Array.isArray(list)) continue;
    for (const row of list) {
      if (!row || typeof row !== 'object') continue;
      const { id, file, secs } = row as Record<string, unknown>;
      if (typeof id !== 'string' || !id) continue;
      if (typeof file !== 'string' || !file) continue;
      // a line recorded twice is a mistake upstream; the first one wins so it is at least stable
      if (out[key].some(c => c.id === id)) continue;
      out[key].push({ id, file, secs: typeof secs === 'number' && secs > 0 ? secs : 0 });
    }
  }
  return out;
}

/** The recorded clip for a line, if there is one in this language. */
export function clipFor(m: Manifest, which: 'nl' | 'en', id: string): Clip | null {
  return m[which].find(c => c.id === id) ?? null;
}

/** The key for a line, and the same line with its full stop added or taken away. */
function keysOf(text: string): string[] {
  const t = text.trim();
  const other = /\.$/.test(t) ? t.slice(0, -1) : /[?!]$/.test(t) ? null : `${t}.`;
  return other ? [lineKey(t), lineKey(other)] : [lineKey(t)];
}

/**
 * The recordings that together say this line, in order, or null.
 *
 * First the line as a whole. Failing that, sentence by sentence, because games put lines together
 * at runtime - "Welke komt hierna?" followed by the level's own description - and each half was
 * recorded on its own. A full stop the game adds or leaves off does not stop a match.
 *
 * All or nothing: if one sentence has no recording, the whole line goes to the device's voice. Two
 * voices taking turns inside one line sounds worse than either of them alone.
 */
export function clipsForLine(m: Manifest, which: 'nl' | 'en', text: string): Clip[] | null {
  const one = (t: string): Clip | null => {
    for (const k of keysOf(t)) { const c = clipFor(m, which, k); if (c) return c; }
    return null;
  };
  if (!text.trim()) return null;
  // Layer by layer: a name and its note across a dash ("Lampje — Twaalf ohm ..."), each of those
  // whole or sentence by sentence, and last two pieces glued with no stop between them.
  const sentences = (t: string): Clip[] | null => {
    const whole = one(t);
    if (whole) return [whole];
    const parts = t.split(/(?<=[.?!])\s+/).map(x => x.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const found = parts.map(one);
      if (found.every(Boolean)) return found as Clip[];
    }
    const words = t.trim().split(/\s+/);
    for (let i = 1; i < words.length; i++) {
      const a = one(words.slice(0, i).join(' '));
      if (!a) continue;
      const b = one(words.slice(i).join(' '));
      if (b) return [a, b];
    }
    return null;
  };
  const direct = sentences(text);
  if (direct) return direct;
  const sides = text.split(/\s+[—–-]\s+/).map(x => x.trim()).filter(Boolean);
  if (sides.length < 2) return null;
  const out: Clip[] = [];
  for (const side of sides) {
    const got = sentences(side);
    if (!got) return null;
    out.push(...got);
  }
  return out;
}

/**
 * How far the voice has got, as a number anyone can check.
 *
 * `reads` and `speaks` in the catalogue say which experiences still need this. This says how much
 * of the saying is done with real audio rather than the machine's own voice.
 */
export const recorded = (which: 'nl' | 'en' = 'nl'): number => clips[which].length;

// ---------------------------------------------------------------- who may speak

/**
 * The pages that speak: the discovery journeys, the stories, and the five games that are about
 * words.
 *
 * The owner's decision of 2026-12-02 (`docs/decisions.md`): a game is played with eyes and hands,
 * and a voice belongs to Suri telling a story. Every other page - the games, the front page, the
 * parent screen - stays quiet, whatever it asks for. `STORY_PAGES` is the catalogue's `ontdekreis`
 * and `verhaal` rows; a test holds the two together, so a new story cannot be left out by accident.
 * It is kept here rather than read from the catalogue because the catalogue pulls in the store, and
 * every page loads this file.
 *
 * The same evening every quiet game was played as a child who cannot read, and five of them turned
 * out to be about something that only exists as a sound or a word. The owner then said: let those
 * speak. `SPEAKING_GAMES` is that list, and it is meant to stay short - a game belongs on it only
 * when no picture and no gesture can carry what it practises:
 *
 *  - `rijmbos`: rhyme is heard; without the words it is guessing, or comparing spelling.
 *  - `letters`: a child builds the word they heard; without it they do not know which word is meant.
 *  - `animals`: the name of an animal is the one thing a picture book says that a photo cannot.
 *  - `seasons`: the names of the days and the months are the whole subject, and they are words.
 *  - `clock`: "kwart voor vier" is how a time is said; the Dutch way of saying it is what is practised.
 *
 * Every other game shows what to do with a picture, a gesture or the hand from `coach.ts`.
 */
export const STORY_PAGES: readonly string[] = [
  'reis', 'diepzee', 'dino', 'lichaam',
  'tand', 'lichtje', 'satelliet', 'buikpijn', 'verkeer', 'donker', 'evolutie',
];
export const SPEAKING_GAMES: readonly string[] = ['rijmbos', 'letters', 'animals', 'seasons', 'clock'];
export const SPEAKING_PAGES: readonly string[] = [...STORY_PAGES, ...SPEAKING_GAMES];
/** A story that is being tried out on the web and is not in the app or its catalogue (`vite.config.ts`). */
export const TRIAL_PAGES: readonly string[] = ['noach'];

/** Which page this is: `tand` for `.../tand.html`, `index` for the front page. */
export function pageId(path: string): string {
  const last = path.split(/[?#]/)[0].split('/').pop() ?? '';
  return last.replace(/.html$/, '') || 'index';
}

/** May this page speak at all? */
export function speaksHere(path: string = typeof location !== 'undefined' ? location.pathname : ''): boolean {
  return SPEAKING_PAGES.includes(pageId(path)) || TRIAL_PAGES.includes(pageId(path));
}

/** Whether anything can be said here right now: a speaking page with recordings in this language. */
export const hasVoice = (): boolean => speaksHere() && clips[lang()].length > 0;

export function stopSpeaking(): void {
  said++;
  if (playing) { release(playing); playing = null; }
  if (source) { try { source.onended = null; source.stop(); } catch { /* already stopped */ } source = null; }
  fetching = false;
  queued = [];
}

/**
 * Ruth through the sound engine rather than through an <audio> element.
 *
 * An iPhone lets an <audio> element start only straight after a tap. A story's next line starts
 * when the previous one ends, and a hint starts after a quiet while - neither straight after a tap -
 * so those were refused, and the phone's own voice they fell back to is refused the same way: the
 * owner heard some lines and not others. The sound engine (`src/util/audio.ts`) is unlocked by the
 * first tap and may play at any moment after that, so a recording decoded into it always plays. It
 * also never shows up in the lock screen's media panel. The engine hands itself over through
 * `useAudioContext`, because this file must not import it (it imports this one).
 */
let getContext: (() => AudioContext | null) | null = null;
export function useAudioContext(get: () => AudioContext | null): void { getContext = get; }

let source: AudioBufferSourceNode | null = null;
/** between asking for a recording and it starting: still "speaking", so a story waits for it */
let fetching = false;
const buffers = new Map<string, Promise<AudioBuffer | null>>();

function bufferFor(ac: AudioContext, file: string): Promise<AudioBuffer | null> {
  const hit = buffers.get(file);
  if (hit) return hit;
  // a small cache: a line or two ahead and the ones just said, not the whole app
  if (buffers.size > 60) buffers.delete(buffers.keys().next().value as string);
  // Each step that can fail says so in the log: on the owner's iPhone on 2026-12-04 every file
  // "could not load or decode" while the manifest beside it loaded, and which of the two it was
  // decides the fix.
  const p = fetch(`./voice/${file}`)
    .then(r => {
      if (!r.ok) { voiceNote(`fetch ${file}: status ${r.status}`); return null; }
      return r.arrayBuffer();
    })
    .then(ab => {
      if (!ab) return null;
      if (ab.byteLength < 200) { voiceNote(`fetch ${file}: only ${ab.byteLength} bytes`); return null; }
      return new Promise<AudioBuffer | null>(res => {
        let settled = false;
        const fail = (e: unknown): void => {
          if (settled) return; settled = true;
          voiceNote(`decode ${file} (${ab.byteLength} bytes): ${String((e as Error)?.message ?? e ?? 'error')}`);
          res(null);
        };
        try {
          const r = ac.decodeAudioData(ab, b => { if (!settled) { settled = true; res(b); } }, fail);
          if (r && typeof (r as Promise<AudioBuffer>).catch === 'function') (r as Promise<AudioBuffer>).catch(fail);
        } catch (e) { fail(e); }
      });
    })
    .catch(e => { voiceNote(`fetch ${file} failed: ${String((e as Error)?.message ?? e)}`); return null; });
  buffers.set(file, p);
  return p;
}

let playing: HTMLAudioElement | null = null;

/**
 * Let go of a recording completely, not just pause it.
 *
 * An iPhone treats every <audio> element as music: it puts the page's title and icon in the
 * "now playing" panel on the lock screen and in Control Centre, keeps it there after Suri is closed,
 * and a tap on it opens Safari on whatever tab happens to be in front - for the owner, a different
 * site altogether. A paused element stays in that panel; one with no source left does not. So every
 * line, when it ends or is cut off, loses its source, and the panel is told there is nothing playing.
 */
function release(a: HTMLAudioElement): void {
  try { a.pause(); a.removeAttribute('src'); a.load(); } catch { /* already gone */ }
  clearNowPlaying();
}

/** Tell the system's media panel there is nothing here to show or to press play on. */
export function clearNowPlaying(): void {
  try {
    const ms = (navigator as unknown as { mediaSession?: MediaSession }).mediaSession;
    if (!ms) return;
    ms.metadata = null;
    ms.playbackState = 'none';
    for (const action of ['play', 'pause', 'seekbackward', 'seekforward', 'previoustrack', 'nexttrack', 'stop'] as MediaSessionAction[]) {
      try { ms.setActionHandler(action, null); } catch { /* not supported here */ }
    }
  } catch { /* no media session: nothing to clear */ }
}

/**
 * Whether a line is still being said, recorded or by the device. The story journey waits on this
 * before its next line, so a child hears one sentence finish before the next one starts.
 */
export function isSpeaking(): boolean {
  if (source || fetching) return true;
  if (playing && !playing.paused && !playing.ended) return true;
  return queued.length > 0;
}

/**
 * Say a line.
 *
 * `id` names the line so it can be upgraded to a recording later; `text` is what to fall back to
 * when there is no recording. Passing only text is allowed and means "never worth recording".
 */
export function say(id: string | null, text: string, opts: { rate?: number } = {}): void {
  if (!save.sound || !speaksHere()) return;
  stopSpeaking();
  const mine = ++said;
  // The first line of a page is said while the manifest is still on its way, and used to go to the
  // device's voice for that reason alone. So a line waits for the manifest - briefly, and only if it
  // is still the newest thing asked for when the manifest arrives.
  if (!loaded) {
    Promise.race([ensureManifest(), new Promise(r => setTimeout(r, 1500))])
      .then(() => { if (mine === said) speakNow(id, text, opts.rate ?? 1); });
    return;
  }
  speakNow(id, text, opts.rate ?? 1);
}

/**
 * What the voice did, kept for the parent screen's sound check (`voiceLog()`).
 *
 * In TestFlight on 2026-12-04 the stories were silent on the owner's iPhone while every browser
 * played them. Until 2 December a recording that would not play fell back to the phone's own voice,
 * so a failure there was always hidden; now it is silence, and nothing on a phone says why. Each
 * step - manifest loaded, which way a line was played, a file that would not decode, a play the
 * phone refused - is kept in this tab's sessionStorage only, so a screenshot of the sound check
 * names the cause. Nothing leaves the device (rule 1).
 */
const LOG_KEY = 'suri.voicelog';
export function voiceNote(what: string): void {
  try {
    const page = typeof location !== 'undefined' ? pageId(location.pathname) : '?';
    const list = JSON.parse(sessionStorage.getItem(LOG_KEY) ?? '[]') as string[];
    list.push(`${page}: ${what}`);
    sessionStorage.setItem(LOG_KEY, JSON.stringify(list.slice(-12)));
  } catch { /* no storage: nothing to keep */ }
}
export function voiceLog(): string[] {
  try { return JSON.parse(sessionStorage.getItem(LOG_KEY) ?? '[]') as string[]; } catch { return []; }
}

/** Counts every request, so a line that waited can tell it has been overtaken. */
let said = 0;

function speakNow(id: string | null, text: string, rate: number): void {
  const which = lang();
  // a line with a name of its own is looked up by it; everything else by its words, which is how
  // `scripts/voice.mjs` files what it renders
  const named = id ? clipFor(clips, which, id) : null;
  const list = named ? [named] : clipsForLine(clips, which, text);
  if (list) { playClips(list, text, rate); return; }
  // nobody recorded it: silence, and a note for `npm run voicecheck` to find
  voiceNote(`no recording (${which}, ${clips[which].length} loaded): ${text.slice(0, 40)}`);
  noteMiss(text);
}

/**
 * Every line a speaking page asked for that has no recording, for `npm run voicecheck` to collect.
 * It stays silent; the note is how the missing line gets found and recorded.
 */
export function noteMiss(text: string): void {
  if (!text || typeof window === 'undefined') return;
  const w = window as unknown as { __voiceMisses?: string[] };
  const list = (w.__voiceMisses ??= []);
  if (!list.includes(text) && list.length < 500) list.push(text);
}

/** One recording after another. Anything new stops the lot, through `stopSpeaking()`. */
/** What is still to be played after the recording that is playing now. */
let queued: Clip[] = [];

function playClips(list: Clip[], text: string, rate: number): void {
  const mine = said;
  queued = list.slice();
  const next = (first: boolean): void => {
    if (mine !== said) return;
    const c = queued.shift();
    if (!c) return;
    const ac = getContext?.() ?? null;
    if (first) voiceNote(ac ? `play via engine (${ac.state})` : 'play via <audio>, no engine yet');
    if (ac && ac.state !== 'closed') {
      // 'suspended' after hush(), 'interrupted' on an iPhone after a phone call: both need a resume
      if (ac.state !== 'running') void ac.resume().catch(() => { /* waits for the next tap */ });
      const startBuf = (buf: AudioBuffer): void => {
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(ac.destination);
        const done = (): void => { if (source === src) { source = null; next(false); } };
        src.onended = done;
        source = src;
        src.start();
        // a context that never comes back to 'running' never fires onended: give up after the
        // recording's own length plus a breath, so a story is never stuck on one line
        setTimeout(done, (buf.duration + 2) * 1000);
        // the next piece of the same line, fetched while this one plays, so there is no gap
        if (queued[0]) void bufferFor(ac, queued[0].file);
      };
      fetching = true;
      void bufferFor(ac, c.file).then(buf => {
        if (mine !== said) return;
        fetching = false;
        // a file that will not load: drop the rest of the line with the first piece, so nothing is
        // left queued that nobody will play - a story waits on `isSpeaking()` and would wait forever
        // A file the engine cannot take is not given up on: the phone's own player, which decodes
        // differently, gets the same file. Only if that refuses too is the line dropped.
        if (!buf) { voiceNote(`engine could not take ${c.file}, trying <audio>`); buffers.delete(c.file); viaElement(c, first); return; }
        if (ac.state === 'running') { startBuf(buf); return; }
        // Started into an engine that is not running, a line plays to nobody and is gone. Wait for
        // it to run - the next tap resumes it - four seconds at most, then play regardless.
        voiceNote(`engine ${ac.state}, waiting`);
        fetching = true;
        let went = false;
        const go = (): void => {
          if (went || mine !== said) return;
          if (ac.state !== 'running') return;
          went = true; fetching = false; ac.removeEventListener('statechange', go); startBuf(buf);
        };
        ac.addEventListener('statechange', go);
        setTimeout(() => {
          ac.removeEventListener('statechange', go);
          if (went || mine !== said) return;
          went = true; fetching = false; voiceNote(`engine still ${ac.state}, played anyway`); startBuf(buf);
        }, 4000);
      });
      return;
    }
    viaElement(c, first);
  };
  const viaElement = (c: Clip, first: boolean): void => {
    try {
      const a = new Audio(`./voice/${c.file}`);
      a.addEventListener('ended', () => { release(a); if (playing === a) playing = null; next(false); });
      a.addEventListener('error', () => {
        voiceNote(`<audio> could not play ${c.file}: code ${a.error?.code ?? '?'}`);
        release(a); if (playing === a) playing = null;
        if (mine !== said) return;
        if (first) { queued = []; noteMiss(text); } else next(false);
      });
      // a phone that refuses to play before the first touch stays quiet rather than stall the line
      a.play().catch(e => { voiceNote(`<audio> refused: ${String((e as Error)?.name ?? e)}`); if (playing === a) playing = null; if (first && mine === said) queued = []; });
      playing = a;
    } catch { if (first) queued = []; }
  };
  next(true);
}

/**
 * Say these lines from Ruth's recordings, one after another, or report that it cannot be done.
 *
 * All or nothing, like `clipsForLine`: one missing piece and nothing is said, so a line is never
 * half spoken. True means "handled", which includes a page that does not speak at all.
 *
 * `append` adds to what is playing instead of cutting it off - the sounds after the word.
 */
export function sayRecorded(texts: string[], append = false): boolean {
  if (!save.sound || !speaksHere()) return true;
  if (!loaded) { ensureManifest(); return false; }
  // the app's language first, then Dutch: Letterbos' words and sounds are Dutch in both apps
  const find = (which: 'nl' | 'en'): Clip[] | null => {
    const all: Clip[] = [];
    for (const t of texts) {
      const l = clipsForLine(clips, which, t) ?? (which === 'en' ? clipsForLine(clips, 'nl', t) : null);
      if (!l) return null;
      all.push(...l);
    }
    return all.length ? all : null;
  };
  const all = find(lang());
  if (!all) return false;
  if (append && isSpeaking()) { queued.push(...all); return true; }
  stopSpeaking();
  said++;
  playClips(all, '', 1);
  return true;
}

/**
 * Load the manifest, once, without blocking anything.
 *
 * A missing or broken manifest is not an error: it means nothing has been recorded yet, which is
 * exactly where the app is today.
 */
let lastLine = '';

/**
 * Say a line of instruction, once.
 *
 * Games keep their instruction in one place - a note with a countdown on it - and call it from
 * wherever the instruction changes, sometimes more than once for the same words. This speaks a
 * line when it is new and stays quiet when it is not, so a child hears it rather than a stutter.
 */
export function speakLine(text: string, id: string | null = null): void {
  if (!text || text === lastLine) return;
  lastLine = text;
  say(id, text);
}

/** Forget what was last said, so the same words spoken again are spoken again. */
export function forgetLine(): void { lastLine = ''; }

let loaded = false;
let manifestReady: Promise<void> | null = null;

/** Fetch the manifest once, whoever asks first: a game's opening line often comes before `loadVoice()`. */
function ensureManifest(): Promise<void> {
  if (manifestReady) return manifestReady;
  if (typeof fetch !== 'function') { loaded = true; manifestReady = Promise.resolve(); return manifestReady; }
  manifestReady = fetch('./voice/clips.json')
    .then(r => (r.ok ? r.json() : null))
    .then(j => { if (j) clips = cleanManifest(j); voiceNote(`manifest: ${clips.nl.length} nl, ${clips.en.length} en`); })
    .catch(e => { voiceNote(`manifest failed: ${String((e as Error)?.message ?? e)}`); })
    .finally(() => { loaded = true; });
  return manifestReady;
}

export function loadVoice(): void {
  if (speaksHere()) ensureManifest();
}
