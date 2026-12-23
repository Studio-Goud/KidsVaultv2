import { byId, type Entry } from './catalog';
import { limitsForAge, type Child, type Limits } from './session';

/**
 * The rules of the very first opening, with no page in them, so the tests can read them.
 *
 * The app keeps one promise nobody else in the shop makes: it stops by itself, without a countdown.
 * But the clock does nothing until a parent has written a child down (`clock.ts`), and the only
 * place to do that was behind a button, a new code and another button. So nearly every family got
 * an app that never stops. The first opening now asks for the two things the promise needs, an age
 * and a time, and then hands the phone over with one thing to play.
 */

/** The ages that can be picked: the range of the app (docs/decisions.md, 2026-09-30). */
export const AGES = [2, 3, 4, 5, 6, 7, 8] as const;

/**
 * Whether this opening is the first one.
 *
 * A family that already has a child is past it, and so is a parent who skipped it: it is asked
 * once, and never again.
 */
export const isFirstStart = (s: { welcomed?: boolean; family: { children: unknown[] } }): boolean =>
  s.welcomed !== true && s.family.children.length === 0;

/**
 * How long a day can be, as three buttons around the number for this age.
 *
 * The middle one is `limitsForAge`: advice up to six and our own number above it, as `session.ts`
 * says. A step less and a step more are only there so a parent who knows their own child has
 * somewhere to go; they are a product decision. The exact minutes can be set on the parent screen.
 */
export function dayChoices(years: number): number[] {
  const mid = limitsForAge(years).perDay;
  const step = mid <= 30 ? 15 : 30;
  return [mid - step, mid, mid + step];
}

/**
 * The child as the first opening writes it down.
 *
 * `minutes` is one of `dayChoices`, or null for no limit. The number for the age is stored as "no
 * limits of its own", so it grows along on a birthday, the way it does on the parent screen.
 *
 * A sitting is at most a third of the day. The last game is announced when under two sittings are
 * left (`isLastGo`), so a day of fifteen minutes with sittings of ten began with "this is your last
 * one", before anything had been played.
 */
export function firstChild(id: string, years: number, minutes: number | null): Child {
  const own = limitsForAge(years);
  const limits: Limits | null = minutes === null || minutes === own.perDay
    ? null : { perDay: minutes, perSitting: Math.min(own.perSitting, Math.floor(minutes / 3)) };
  const c: Child = { id, name: '', years, domains: [], limits, warn: false };
  return minutes === null ? { ...c, unlimited: true } : c;
}

/**
 * The first thing a child is handed. One thing, not a shelf, because the first minute is for
 * meeting Suri and not for choosing.
 *
 * All three are free for good, start without reading, and fit the age in the catalogue; the tests
 * hold them to that. Which one is really the best opening is a guess until children have played it.
 */
export function firstThing(years: number): Entry {
  return byId(years <= 3 ? 'kiekeboe' : years <= 5 ? 'dig' : 'tand')!;
}
