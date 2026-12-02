import { numberWord } from '../games/numbers/numberwords';
import { lang } from './lang';
import { save } from './storage';

/**
 * Which measurements the app speaks in, and the few functions that turn a metric figure into the
 * one a child in that system would hear.
 *
 * Everything in Suri is measured in metres, kilograms and degrees Celsius, because that is what the
 * sources give and what the Dutch half speaks. An American child hears "six meters" and has no
 * picture of it; "about twenty feet" is a picture. So the English half can speak US measurements,
 * the owner's decision of 2026-12-02. It is a choice for the English only: Dutch is always metric,
 * whatever was chosen, because no Dutch child measures in feet.
 *
 * The default (product decision, not research): US measurements when the app speaks English and
 * the phone is set to the United States (`navigator.language` or one of `navigator.languages`
 * ends in `-US`), metric everywhere else - an English phone in London or Sydney is metric. A parent
 * can change it on the parents' screen; that choice is `save.units`.
 *
 * What stays metric even in US mode is not decided here but where it is drawn: the rocket counts
 * in m/s, kilometres and metric tons because that is how NASA counts and it is the game's own
 * physics; Cloudhopper already counts in feet and knots, as aviation does.
 *
 * Conversion factors: 1 m = 3.28084 ft, 1 km = 0.621371 mi, 1 kg = 2.20462 lb, 1 in = 2.54 cm,
 * °F = °C × 9/5 + 32, a US ton is 2000 lb. These are definitions, not measurements.
 *
 * ## How a figure is rounded (product decision)
 *
 * Out loud, a figure is rounded the way you would say it to a child, and the rounding is said:
 * "about twenty feet", never "19.7 feet". The steps are a judgement about what a child can hold
 * in one breath, not a measurement:
 *
 * - under 1: to the nearest quarter ("a quarter of an inch")
 * - 1 to 10: to the nearest half ("four and a half feet")
 * - 10 to 20: to the nearest whole number
 * - 20 to 100: to the nearest five ("about twenty feet", "about forty degrees")
 * - 100 and up: to two significant figures ("three hundred and seventy", "twelve thousand")
 *
 * "about" is said whenever the rounded figure is not the real one, which after a conversion is
 * nearly always. A figure that is not said in words but written on a label
 * keeps its digits: whole numbers, one decimal below ten, thousands with a comma ("12,467 ft").
 *
 * In US measurements a length under two feet is said in inches and a mass under a pound in
 * ounces; a mass of a ton or more is in US tons. In metric a length under a metre is in
 * centimetres, under a centimetre in millimetres; a mass of a thousand kilograms or more is in
 * metric tons, so that an American reading the English never takes it for his own lighter ton.
 */

export type Units = 'metric' | 'us';

/** The default for a language and a phone's list of locales: US only for English on a US phone. */
export function defaultUnits(appLang: 'nl' | 'en', locales: readonly string[]): Units {
  if (appLang !== 'en') return 'metric';
  return locales.some(l => typeof l === 'string' && /-us$/i.test(l)) ? 'us' : 'metric';
}

/**
 * What a language, a saved choice and the phone add up to. Dutch is metric whatever was chosen:
 * the choice is for the English half only.
 */
export function unitsFor(appLang: 'nl' | 'en', chosen: unknown, locales: readonly string[]): Units {
  if (appLang === 'nl') return 'metric';
  if (chosen === 'metric' || chosen === 'us') return chosen;
  return defaultUnits(appLang, locales);
}

/** The phone's locales, as far as the browser tells us. */
export function phoneLocales(): string[] {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const list = [nav?.language, ...(nav?.languages ?? [])];
  return list.filter((x): x is string => typeof x === 'string');
}

/** Which measurements the app is speaking now. */
export function units(): Units {
  return unitsFor(lang(), save.units, phoneLocales());
}

/** US measurements or not, for the pairs below. */
export const US = (): boolean => units() === 'us';

/**
 * One of two English strings: the metric one, or its American twin. Only ever around English;
 * the Dutch beside it is metric by definition. `scripts/voice.mjs` harvests both halves, so the
 * twin gets a recording of its own.
 */
export const U = (metric: string, us: string): string => (US() ? us : metric);

// ---------------------------------------------------------------- rounding

/** A figure rounded the way it is said to a child; see the opening comment for the steps. */
export function kidRound(x: number): number {
  const a = Math.abs(x);
  let r: number;
  if (a < 1) r = Math.round(a * 4) / 4;
  else if (a < 10) r = Math.round(a * 2) / 2;
  else if (a < 20) r = Math.round(a);
  else if (a < 100) r = Math.round(a / 5) * 5;
  else {
    const step = 10 ** (Math.floor(Math.log10(a)) - 1);
    r = Math.round(a / step) * step;
  }
  return x < 0 ? -r : r;
}

/** A whole number in English words, into the hundreds of millions. */
export function wholeWords(n: number): string {
  const k = Math.round(Math.abs(n));
  if (k < 1000) return numberWord(k, false);
  if (k < 1_000_000) {
    const th = Math.floor(k / 1000), rest = k % 1000;
    return `${numberWord(th, false)} thousand${rest ? ` ${numberWord(rest, false)}` : ''}`;
  }
  const mil = Math.floor(k / 1_000_000), rest = k % 1_000_000;
  return `${wholeWords(mil)} million${rest ? ` ${wholeWords(rest)}` : ''}`;
}

/**
 * A rounded figure with its unit: "four and a half feet", "one mile", "a quarter of an inch".
 * `one` and `many` are the unit's singular and plural.
 */
function counted(r: number, one: string, many: string): string {
  const whole = Math.floor(r), half = r - whole >= 0.25;
  if (whole === 0) {
    const a = `${/^[aeiou]/.test(one) ? 'an' : 'a'} ${one}`;
    return r < 0.375 ? `a quarter of ${a}` : r < 0.625 ? `half ${a}` : `three quarters of ${a}`;
  }
  if (whole === 1 && !half) return `one ${one}`;
  return `${wholeWords(whole)}${half ? ' and a half' : ''} ${many}`;
}

/** "about " when rounding moved the figure, nothing when it did not. */
const hedge = (x: number, r: number): string => (Math.abs(r - x) > Math.abs(x) * 0.001 ? 'about ' : '');

/** A figure said in words: rounded, hedged, and with a floor of a quarter for anything there at all. */
function said(x: number, one: string, many: string, withHedge: boolean): string {
  const r = Math.max(kidRound(x), x > 0 ? 0.25 : 0);
  return `${withHedge ? hedge(x, r) : ''}${counted(r, one, many)}`;
}

// ---------------------------------------------------------------- labels

/** Digits for a label: one decimal below ten, whole above, thousands with a comma. */
export function digits(x: number): string {
  const a = Math.abs(x);
  const v = a < 10 ? Math.round(a * 10) / 10 : Math.round(a);
  const s = a < 10 ? String(v) : v.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return x < 0 && v !== 0 ? `-${s}` : s;
}

export const M_TO_FT = 3.28084;
export const KM_TO_MI = 0.621371;
export const KG_TO_LB = 2.20462;
export const CM_PER_IN = 2.54;
export const toF = (c: number): number => c * 9 / 5 + 32;

/** A length, for a label: "7 mm", "12 cm", "2.5 m" or "0.3 in", "18 in", "8.2 ft". */
export function lengthLabel(m: number, u: Units): string {
  if (u === 'us') {
    const inches = (m * 100) / CM_PER_IN;
    if (inches < 24) return `${digits(inches)} in`;
    return `${digits(m * M_TO_FT)} ft`;
  }
  const cm = m * 100;
  if (cm < 1) return `${Math.round(cm * 10)} mm`;
  if (cm < 100) return `${digits(cm)} cm`;
  return `${digits(m)} m`;
}

/** A distance, for a label: "1,230 km" or "764 mi". */
export function distanceLabel(km: number, u: Units): string {
  return u === 'us' ? `${digits(km * KM_TO_MI)} mi` : `${digits(km)} km`;
}

/** A depth or a height, for a label: always whole, "3,800 m" or "12,467 ft". */
export function depthLabel(m: number, u: Units): string {
  const v = Math.round(u === 'us' ? m * M_TO_FT : m);
  return `${digits(v)} ${u === 'us' ? 'ft' : 'm'}`;
}

/** A mass, for a label: "450 g", "12 kg", "5.5 t" or "16 oz", "26 lb", "6.1 tons". */
export function massLabel(kg: number, u: Units): string {
  if (u === 'us') {
    const lb = kg * KG_TO_LB;
    if (lb < 1) return `${digits(lb * 16)} oz`;
    if (lb < 2000) return `${digits(lb)} lb`;
    return `${digits(lb / 2000)} tons`;
  }
  if (kg < 1) return `${digits(kg * 1000)} g`;
  if (kg < 1000) return `${digits(kg)} kg`;
  return `${digits(kg / 1000)} t`;
}

/** A temperature, for a label: whole degrees, "15 °C" or "59 °F". */
export function tempLabel(c: number, u: Units): string {
  const v = Math.round(u === 'us' ? toF(c) : c);
  return `${v} °${u === 'us' ? 'F' : 'C'}`;
}

// ---------------------------------------------------------------- said out loud

/** A length in words: "about twenty feet", "about six inches", "about six meters". */
export function lengthSaid(m: number, u: Units, withHedge = true): string {
  if (u === 'us') {
    const inches = (m * 100) / CM_PER_IN;
    if (kidRound(inches) < 24) return said(inches, 'inch', 'inches', withHedge);
    return said(m * M_TO_FT, 'foot', 'feet', withHedge);
  }
  if (m < 0.01) return said(m * 1000, 'millimeter', 'millimeters', withHedge);
  if (kidRound(m * 100) < 100) return said(m * 100, 'centimeter', 'centimeters', withHedge);
  return said(m, 'meter', 'meters', withHedge);
}

/** A distance in words: "about seven hundred and sixty miles". */
export function distanceSaid(km: number, u: Units, withHedge = true): string {
  return u === 'us' ? said(km * KM_TO_MI, 'mile', 'miles', withHedge) : said(km, 'kilometer', 'kilometers', withHedge);
}

/** A depth in words: "about six hundred and fifty feet", never inches. */
export function depthSaid(m: number, u: Units, withHedge = true): string {
  return u === 'us' ? said(m * M_TO_FT, 'foot', 'feet', withHedge) : said(m, 'meter', 'meters', withHedge);
}

/** A mass in words: "about twenty-five pounds", "about six tons", "about five metric tons". */
export function massSaid(kg: number, u: Units, withHedge = true): string {
  if (u === 'us') {
    const lb = kg * KG_TO_LB;
    if (kidRound(lb) < 1) return said(lb * 16, 'ounce', 'ounces', withHedge);
    if (kidRound(lb) < 2000) return said(lb, 'pound', 'pounds', withHedge);
    return said(lb / 2000, 'ton', 'tons', withHedge);
  }
  if (kidRound(kg) < 1) return said(kg * 1000, 'gram', 'grams', withHedge);
  if (kidRound(kg) < 1000) return said(kg, 'kilogram', 'kilograms', withHedge);
  return said(kg / 1000, 'metric ton', 'metric tons', withHedge);
}

/**
 * A temperature in words: "about sixty degrees", "about eighty-five degrees below zero". The scale
 * is not named: an American child's degrees are Fahrenheit, everybody else's Celsius.
 */
export function tempSaid(c: number, u: Units, withHedge = true): string {
  const x = u === 'us' ? toF(c) : c;
  const r = Math.abs(x) < 10 ? Math.round(x) : kidRound(x);
  const body = Math.abs(r) === 1 ? 'one degree' : `${wholeWords(Math.abs(r))} degrees`;
  // halves are not said for temperatures: nobody tells a child it is "four and a half degrees"
  return `${withHedge ? hedge(x, r) : ''}${body}${r < 0 ? ' below zero' : ''}`;
}
