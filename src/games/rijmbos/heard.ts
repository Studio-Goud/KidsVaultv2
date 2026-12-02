/**
 * Which of Rijmbos' sentences can actually be heard.
 *
 * A question is put together from pieces that were each recorded on their own: the level's
 * instruction, the word, the question, a word per card. The platform says a line whole or not at
 * all, which is right where a line is one thought, but here it meant one card without a recording
 * silenced the question, the prompt and every other card with it - and for a while most of the
 * words had none (see the note above the word list in model.ts). So the game keeps the sentences
 * that have a recording in the language being played and hands only those on.
 *
 * It reads the list of recordings a second time for that, because the platform keeps its own copy
 * to play from and has no question to ask it with; the browser serves this from its cache.
 */
import { cleanManifest, clipsForLine, say, speaksHere, stopSpeaking, type Manifest } from '../../platform/voice';
import { lang } from '../../util/lang';

let own: Manifest | null = null;
let asked = false;

/** Fetch the list once. Until it is here nothing is said, which is also what the platform does. */
export function loadHeard(): void {
  if (asked || !speaksHere() || typeof fetch !== 'function') return;
  asked = true;
  fetch('./voice/clips.json').then(r => (r.ok ? r.json() : null)).then(raw => { own = cleanManifest(raw); })
    .catch(() => { /* no list: nothing is said */ });
}

/** The sentences of a line, in order. */
export const sentencesOf = (text: string): string[] => text.split(/(?<=[.?!])\s+/).map(x => x.trim()).filter(Boolean);

/** The part of a line that has recordings, sentence by sentence; pure, so it can be tested. */
export function heardPart(m: Manifest, which: 'nl' | 'en', text: string): string {
  return sentencesOf(text).filter(s => !!clipsForLine(m, which, s)).join(' ');
}

/**
 * Say what can be said of a line. Anything already being said is cut off, as everywhere. True when
 * something is said, so Suri only moves his mouth when there is a voice coming out of it.
 */
export function sayHeard(text: string): boolean {
  stopSpeaking();
  if (!own) return false;
  const part = heardPart(own, lang(), text);
  if (part) say(null, part);
  return !!part;
}
