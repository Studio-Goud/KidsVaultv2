# Suri — standing rules

Read this first. It is the part that does not change between sessions. The brief for the work
itself is `docs/prompt.md`; the reasoning behind every big choice is `docs/decisions.md`.

## What this is

A hub of small things for children of two to eight, sold to parents as one purchase of €4,99
($4.99), once, everything open for good, something in every kind always free (the owner's decisions of
2026-12-02 and 2026-12-04; `docs/appstore.md` says how it maps onto the stores). English (US) is the first
language of the stores and the default on a phone that is not Dutch; the app speaks both, and in
code the Dutch is still written first, because the voice pipeline and every spoken line start
from it.
Forty-nine entries: thirty-eight games, four discovery journeys and seven story journeys. One guide, a meerkat called Suri, who
is also the app. English and Dutch throughout, Dutch written first.

## The rules that are not negotiable

1. **No advertising, no third-party tracking, no account.** Nothing about a child leaves the
   device. The only outbound requests are photographs from Wikimedia Commons, and the App Store
   asked by the phone itself (StoreKit) whether the one purchase was made.
2. **No manipulative mechanism.** No streak, no daily reward, no timer inside a thing, no
   currency that can be topped up, nothing that gets easier if you pay. Every session ends.
3. **"Oefent" mag, "leert" niet.** Say what a thing practises, never what a child will learn.
   Practising is a claim about what happens on the screen; learning is a claim that needs
   measuring, and nobody has measured this.
4. **Never write "pedagogisch goedgekeurd"** anywhere, in any language. No pedagogue has seen it.
   `docs/claims.md` is the list of everything that would need checking.
5. **Every number says where it comes from.** Where a figure is research, name the source; where
   it is a product decision, say so in the same breath. `src/platform/session.ts` is the model.
6. **Games work without a voice; the stories speak, and so do the five games about words.** The
   owner's decisions of 2026-12-02: no device voice anywhere, and the discovery journeys and the
   stories speak in recorded voices. After every quiet game was played as a child who cannot
   read, five games were let back in because what they practise is a word or a sound: Rijmbos,
   Letterbos, the Dierenboek, Het jaar rond and Klokkijken (`SPEAKING_GAMES` in
   `src/platform/voice.ts`). Keep that list short. Every other game has to be playable by a child
   who cannot read and hears nothing: show it with pictures, gestures and the hand from
   `src/platform/coach.ts`, not with a sentence. Tapping Suri in the corner of a quiet game shows
   the line in a bubble.
7. **A setting a parent changes must change something.** A control that writes a value nothing
   reads is a lie on the screen, and this project has shipped two of those already.

## How it is built

TypeScript + Vite, **canvas 2D only**, no engine and no UI framework. One bundle per page, wired
in `vite.config.ts`. Capacitor 7 wraps it for iOS and Android. One runtime dependency
(`@fontsource/nunito`). Everything is drawn in code: no sprite sheets. Sound is synthesised in
code first; since 2026-09-23 the voice (since 2026-12-02 only on the speaking pages) (Ruth in Dutch; in English George until 2026-11-05 and Matilda since, both on ElevenLabs' v3 model) and every sound effect in `src/platform/sfxspec.ts` are also rendered once by
ElevenLabs on the build machine and shipped as files (`npm run voice`, `npm run sfx`), with the
device voice and the synthesised sound underneath as the fallback. The phone never calls ElevenLabs.
Change a Dutch line or an effect's prompt and run the script again, or it falls back.

- Shared house style: `src/render/look.ts`. Use `chunkyButton`, `glassPanel`, `heading`,
  `Particles`, `bleedEdges` rather than rolling your own.
- Safe area: `safeArea()` and `uiScale()` in `src/util/ui.ts`. Every canvas game translates by
  its own `st`/`sl` and calls `bleedEdges` at the end of the frame.
- One save object in `localStorage` under `cloudhopper.save.v1`, merged slice by slice in
  `loadSave()`. Never widen a slice without a cleaner that survives a corrupt file.
- Every game hangs a debug handle on `window` (`__dig`, `__reis`, …) exposing `debugState()`
  with a `buttons` array. The audit depends on it; keep it working.

## How work is checked

Three gates, all of which must be green before a commit claims to be finished:

```
npx tsc --noEmit        # types
npm test                # about 2100 checks, no browser, tests/run.mjs
npm run audit           # every page x 8 screen shapes in a real browser, 0 faults
```

`npm run audit` is the one that catches what unit tests cannot: two things drawn in the same
place, a button under the notch, a control off the edge. It takes about ten minutes. Run it
before claiming a screen works. `npm run contact` lays its screenshots out for a human to look at.
It opens a page in Dutch and looks once; `npm run audit -- --lang=en --play --jobs=8` plays each page
for a few taps in English and also finds text that is cut off, pressed flat or under a corner button.
Run that one too: most faults of 2026-12-22 were only in the other language or a screen further in.
Three of the eight shapes are the iPhone Duo (folded, unfolded, unfolded on its side); `npm run fold`
opens every page folded, plays it, unfolds, turns and folds it again, because that phone changes size
in the middle of a game.

Beyond the gates: **open the thing in a browser and drive it** before saying it works. Most of
the faults in this project's history were visible in one screenshot and invisible to every test.

None of this starts the app itself, and Apple rejected build 114 because it crashed on launch. The iOS
build does (`scripts/ios-launch.sh`, an iPad and an iPhone simulator on iOS 27) before it uploads; never
submit a build nobody has opened on a real device.

Test naming: `test_[system]_[scenario]_[expected_result]`, per `.claude/rules/test-standards.md`.

## Writing

Comments explain **why**, not what. A file's opening comment says what the thing is for and which
decision it embodies. Code reads like the code around it.

User-facing Dutch is warm, short and concrete. No exclamation marks, no baby talk, no jargon.

## Git

Commit messages are Dutch, plain, and say what changed and why — including what was checked and
what is still not right. No bullet-point lists of files. End every commit with:

```
Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>
```

Do not open a pull request unless asked.
