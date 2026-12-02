/**
 * The voice, in Letterbos.
 *
 * Letterbos used to keep a device voice of its own for the words nobody had recorded. Since
 * 2026-12-02 the owner wants no device voice anywhere in the app, so a word without a recording is
 * silence. Letterbos is one of the five games that may speak (`SPEAKING_GAMES` in
 * `src/platform/voice.ts`): a child builds the word they heard, and without hearing it they do
 * not know which word is meant. Nothing here is ever waited on and no state the game needs lives
 * behind it; where there is no recording the game offers no "hear it" button.
 */

import {
  cleanManifest, clipsForLine, hasVoice as platformHasVoice, say as platformSay, speaksHere,
  stopSpeaking as stopRecorded, type Manifest,
} from '../../platform/voice';
import { lang } from '../../util/lang';

/**
 * The list of recordings, read once more here so the game can ask about one word before offering
 * to say it. The English book is new (2026-12-02) and its words are recorded later than they were
 * written; until then a speaker on the picture would be a button that says nothing (rule 7). The
 * platform keeps its own copy to play from and has no question to ask it with; the browser serves
 * this second request from its cache.
 */
let own: Manifest | null = null;

export function initVoice(): void {
  if (own || !speaksHere() || typeof fetch !== 'function') return;
  fetch('./voice/clips.json').then(r => (r.ok ? r.json() : null)).then(raw => { own = cleanManifest(raw); })
    .catch(() => { /* no list: nothing is offered, and nothing is said */ });
}

/** Can anything be heard here at all? */
export const hasVoice = (): boolean => platformHasVoice();

/** Is there a recording of exactly this, in the language the game is played in? */
export const canSay = (text: string): boolean => !!own && !!text && !!clipsForLine(own, lang(), text);

/**
 * Say something from the recordings, if this page may speak and the line was recorded.
 *
 * Through the platform's `say`, which looks in the app's own language only. The older call fell
 * back to the Dutch recording of the same letters, which was right when the English game built
 * Dutch words and is wrong now: "bus", "pen" and "rat" are English words too, and Ruth said them
 * in Dutch.
 */
export function say(text: string): void {
  if (!text) return;
  platformSay(null, text);
}

export function stopSpeaking(): void { stopRecorded(); }

/** The whole word. */
export const sayWord = (word: string): void => say(word);
