/**
 * The voice, in Letterbos.
 *
 * Letterbos used to keep a device voice of its own for the words nobody had recorded. Since
 * 2026-12-02 the owner wants no device voice anywhere in the app, and only the stories and the
 * discovery journeys speak at all (`SPEAKING_PAGES` in `src/platform/voice.ts`), so Letterbos is
 * played with the picture and the tiles. These calls stay so the game reads the same and so a
 * recording would play if the owner ever puts the game back on that list; on this page they are
 * quiet. Nothing here is ever waited on and no state the game needs lives behind it.
 */

import { hasVoice as platformHasVoice, sayRecorded, stopSpeaking as stopRecorded } from '../../platform/voice';

/** Kept for the game's start-up; there is no device voice left to look for. */
export function initVoice(): void { /* nothing to find */ }

/** Can anything be heard here? On a quiet page, no, and the game offers no "hear it" button. */
export const hasVoice = (): boolean => platformHasVoice();

/** Say something from the recordings, if this page may speak and the line was recorded. */
export function say(text: string, _rate = 1, _pitch = 1, queue = false): void {
  if (!text) return;
  sayRecorded([text], queue);
}

export function stopSpeaking(): void { stopRecorded(); }

/** The whole word. */
export const sayWord = (word: string): void => say(word, 0.85);
