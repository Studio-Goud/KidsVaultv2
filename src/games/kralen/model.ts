/**
 * Kralenketting: the rules, with nothing of the screen in them, so a test can play every level.
 *
 * A necklace hangs on a string with beads in a pattern and a few empty places at the end. Under it
 * is a bowl with one bead of each kind (taking one does not empty it). The child drags, or taps and
 * taps, the right bead to the first empty place. It practises seeing a pattern and carrying it on,
 * one of the earliest things in counting and shapes; it makes no claim that a child learns it.
 *
 * Decisions this file embodies:
 *  - Every answer is unambiguous. A generator per level builds the necklace; the visible part
 *    always shows the unit at least twice, so the shortest repeat that explains what is there is
 *    the one meant (`continuation`), and the bowl never holds a second bead that is also right
 *    (beads in the bowl are all different, and every bead that differs does so in a way that
 *    matters to the rule). The tests check both over many seeds.
 *  - Colour never carries a rule alone. Each colour has its own mark (a dot, two dots, a bar, a
 *    cross, a ring), so a child who cannot tell red from green can still tell a dot from a cross,
 *    and on the first three levels the shape changes with the colour as well.
 *  - Nothing is lost. A wrong bead wobbles and goes back to the bowl, and the right one in the bowl
 *    lights up. Stars count necklaces finished without a wrong bead: a product decision, the same
 *    shape as the other games, not research.
 *  - The last level has no answer: the child threads four beads and Suri carries them on. If the
 *    four repeat (AAAA, ABAB, ABCA) he carries that on; if not, he repeats all four, so whatever a
 *    child makes becomes a necklace.
 */

import { makeRng } from '../../util/rng';

export type ColourId = 'red' | 'blue' | 'yellow' | 'green' | 'purple';
export type ShapeId = 'round' | 'cube' | 'star' | 'heart' | 'tri';
export type SizeId = 'big' | 'small';
export type Mark = 'dot' | 'twin' | 'bar' | 'cross' | 'ring';

export interface Bead { colour: ColourId; shape: ShapeId; size: SizeId }

/**
 * The five colours and the mark each one always wears. The marks are chosen so the two pairs
 * that are hardest to tell apart without full colour vision (red and green; blue and purple) wear
 * marks that are nothing alike: a dot against a cross, two dots against a ring.
 */
export const COLOURS: ReadonlyArray<{ id: ColourId; fill: string; mark: Mark }> = [
  { id: 'red', fill: '#e2483f', mark: 'dot' },
  { id: 'blue', fill: '#2f6fd6', mark: 'twin' },
  { id: 'yellow', fill: '#f6c431', mark: 'bar' },
  { id: 'green', fill: '#2fa65a', mark: 'cross' },
  { id: 'purple', fill: '#8e5bd8', mark: 'ring' },
];
export const SHAPES: readonly ShapeId[] = ['round', 'cube', 'star', 'heart', 'tri'];
export const colourInfo = (c: ColourId): { id: ColourId; fill: string; mark: Mark } => COLOURS.find(k => k.id === c)!;
export const markOf = (c: ColourId): Mark => colourInfo(c).mark;

export const beadKey = (b: Bead): string => `${b.colour}/${b.shape}/${b.size}`;
export const sameBead = (a: Bead | null | undefined, b: Bead | null | undefined): boolean => !!a && !!b && beadKey(a) === beadKey(b);

// ---------------------------------------------------------------- levels

export type Kind = 'repeat' | 'grow' | 'fix' | 'make';
/** What tells the beads of a pattern apart: what the rule is made of. */
export type Carry = 'both' | 'colour' | 'shape' | 'size' | 'two';

export interface Level {
  id: number;
  name: string;
  nameNl: string;
  kind: Kind;
  carry: Carry;
  /** the units to choose from, as letters: 'AAB' is two of one bead and one of another */
  units: string[];
  /** empty places at the end of the string (for `make`: the ones the child fills) */
  blanks: number;
  /** extra beads in the bowl that are not in the pattern */
  distract: number;
  /** necklaces in one go */
  rounds: number;
}

export const LEVELS: Level[] = [
  { id: 1, name: 'By turns', nameNl: 'Om en om', kind: 'repeat', carry: 'both', units: ['AB'], blanks: 1, distract: 1, rounds: 4 },
  { id: 2, name: 'Two and one', nameNl: 'Twee en één', kind: 'repeat', carry: 'both', units: ['AAB'], blanks: 2, distract: 1, rounds: 4 },
  { id: 3, name: 'One and two', nameNl: 'Eén en twee', kind: 'repeat', carry: 'both', units: ['ABB'], blanks: 2, distract: 1, rounds: 4 },
  { id: 4, name: 'Three colors', nameNl: 'Drie kleuren', kind: 'repeat', carry: 'colour', units: ['ABC'], blanks: 2, distract: 1, rounds: 4 },
  { id: 5, name: 'Two and two', nameNl: 'Twee en twee', kind: 'repeat', carry: 'colour', units: ['AABB'], blanks: 2, distract: 2, rounds: 4 },
  { id: 6, name: 'Only shapes', nameNl: 'Alleen vormen', kind: 'repeat', carry: 'shape', units: ['AB', 'ABC', 'AAB', 'ABB'], blanks: 2, distract: 1, rounds: 4 },
  { id: 7, name: 'Big and small', nameNl: 'Groot en klein', kind: 'repeat', carry: 'size', units: ['AB', 'AAB', 'ABB'], blanks: 2, distract: 1, rounds: 4 },
  { id: 8, name: 'Color and shape', nameNl: 'Kleur en vorm', kind: 'repeat', carry: 'two', units: ['two'], blanks: 2, distract: 0, rounds: 4 },
  { id: 9, name: 'More and more', nameNl: 'Steeds meer', kind: 'grow', carry: 'both', units: ['grow'], blanks: 2, distract: 1, rounds: 4 },
  { id: 10, name: 'Find the mistake', nameNl: 'Zoek de fout', kind: 'fix', carry: 'both', units: ['AB', 'AAB', 'ABB', 'ABC'], blanks: 0, distract: 1, rounds: 4 },
  { id: 11, name: 'Make your own', nameNl: 'Zelf maken', kind: 'make', carry: 'both', units: [], blanks: 4, distract: 0, rounds: 2 },
];

/**
 * The simple shape, for three and under (`src/platform/who.ts`): two beads that differ in colour
 * and in shape, by turns, one empty place, and a bowl with only those two in it. No stars.
 */
export const SIMPLE_LEVEL: Level = {
  id: 0, name: 'By turns', nameNl: 'Om en om', kind: 'repeat', carry: 'both', units: ['AB'], blanks: 1, distract: 0, rounds: 4,
};

/** How many beads the necklace on the last level gets in all: four from the child, the rest from Suri. */
export const MAKE_TOTAL = 12;

export const rngFor = (level: Level, attempt: number, round: number): (() => number) =>
  makeRng(level.id * 7919 + attempt * 104729 + round * 1299709 + 17);

const shuffle = <T>(rng: () => number, a: T[]): T[] => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
};

/**
 * Pairs that are far apart in every way at once, for the first level and the simple shape: light
 * against dark, and no red with green.
 */
const FAR_COLOURS: Array<[ColourId, ColourId]> = [['yellow', 'blue'], ['red', 'blue'], ['yellow', 'purple'], ['green', 'purple'], ['red', 'yellow'], ['green', 'yellow']];
const FAR_SHAPES: Array<[ShapeId, ShapeId]> = [['round', 'cube'], ['round', 'star'], ['cube', 'heart'], ['star', 'cube'], ['heart', 'tri'], ['round', 'tri']];

/**
 * One bead for each letter of a pattern, then `extra` beads for the bowl that are not in it.
 * Every bead differs from every other in what the level's rule is made of.
 */
export function beadsFor(carry: Carry, letters: number, extra: number, rng: () => number, far = false): Bead[] {
  const n = letters + extra;
  const cols = shuffle(rng, COLOURS.map(c => c.id));
  const shps = shuffle(rng, SHAPES.slice());
  if (far && letters === 2) {
    const fc = FAR_COLOURS[Math.floor(rng() * FAR_COLOURS.length)], fs = FAR_SHAPES[Math.floor(rng() * FAR_SHAPES.length)];
    const flip = rng() < 0.5;
    const rest = (all: string[], used: string[]): string[] => all.filter(x => !used.includes(x));
    const c2 = [...(flip ? [fc[1], fc[0]] : fc), ...shuffle(rng, rest(COLOURS.map(c => c.id), fc))] as ColourId[];
    const s2 = [...fs, ...shuffle(rng, rest(SHAPES.slice(), fs))] as ShapeId[];
    return Array.from({ length: n }, (_, i) => ({ colour: c2[i], shape: s2[i], size: 'big' as SizeId }));
  }
  switch (carry) {
    case 'both': return Array.from({ length: n }, (_, i) => ({ colour: cols[i], shape: shps[i], size: 'big' }));
    case 'colour': return Array.from({ length: n }, (_, i) => ({ colour: cols[i], shape: 'round', size: 'big' }));
    case 'shape': return Array.from({ length: n }, (_, i) => ({ colour: cols[0], shape: shps[i], size: 'big' }));
    case 'size': {
      // A big and a small of one bead; anything else in the bowl is another shape, so it cannot
      // pass for either.
      const out: Bead[] = [{ colour: cols[0], shape: shps[0], size: 'big' }, { colour: cols[0], shape: shps[0], size: 'small' }];
      for (let i = 0; i < extra; i++) out.push({ colour: cols[0], shape: shps[1 + i], size: i % 2 ? 'small' : 'big' });
      return out.slice(0, Math.max(letters, 2) + extra);
    }
    case 'two': {
      // colour by turns, shape by twos: the bowl holds all four mixes, so a bead right in one way
      // and wrong in the other is always there to be passed over
      const c = cols.slice(0, 2), s = shps.slice(0, 2);
      return [{ colour: c[0], shape: s[0], size: 'big' }, { colour: c[1], shape: s[0], size: 'big' },
        { colour: c[0], shape: s[1], size: 'big' }, { colour: c[1], shape: s[1], size: 'big' }];
    }
  }
}

export interface Puzzle {
  kind: Kind;
  /** the whole string, left to right; null where a place is still empty */
  beads: Array<Bead | null>;
  /** the empty places, in the order they are filled */
  empties: number[];
  /** the right bead for each empty place, in the same order (`fix`: the bead the mistake should be) */
  answers: Bead[];
  /** the bowl */
  tray: Bead[];
  /** `fix`: where the wrong bead is; otherwise -1 */
  wrongAt: number;
  /** the length of the repeat, or 0 for a growing pattern and for one the child makes */
  unit: number;
  /** the necklace as it should end up (`make`: empty until the child has threaded four) */
  full: Bead[];
}

/** 'AAB' as letter numbers, [0, 0, 1]. */
export const unitLetters = (u: string): number[] => [...u].map(ch => ch.charCodeAt(0) - 65);

/** A growing pattern: one of the first bead, two of the second, three of the first, and so on. */
export function growSequence(n: number): number[] {
  const out: number[] = [];
  for (let run = 1; out.length < n; run++) for (let k = 0; k < run && out.length < n; k++) out.push((run - 1) % 2);
  return out;
}

/**
 * The shortest repeat that explains `seq`: the smallest p for which every bead equals the bead p
 * places before it. A string with no shorter repeat has p equal to its own length.
 */
export function periodOf<T>(seq: T[], eq: (a: T, b: T) => boolean): number {
  for (let p = 1; p < seq.length; p++) {
    let ok = true;
    for (let i = p; i < seq.length && ok; i++) if (!eq(seq[i], seq[i - p])) ok = false;
    if (ok) return p;
  }
  return seq.length;
}

/**
 * What comes next, read the way a child who sees a repeat reads it: find the shortest repeat in what
 * is there and carry it on for `k` more beads.
 */
export function continuation(shown: Bead[], k: number): Bead[] {
  const p = periodOf(shown, sameBead);
  const out = shown.slice();
  for (let i = 0; i < k; i++) out.push(out[out.length - p]);
  return out.slice(shown.length);
}

/**
 * What comes next in a growing pattern, worked out from what is visible: the first two beads that
 * differ are the two of the pattern, the runs so far must be one, two, three long, and the answer
 * is where that rule goes next. Null when what is visible does not follow the rule.
 */
export function growNext(shown: Bead[], k: number): Bead[] | null {
  const a = shown[0], b = shown.find(x => !sameBead(x, a));
  if (!a || !b) return null;
  const seq = growSequence(shown.length + k).map(l => (l === 0 ? a : b));
  if (!shown.every((x, i) => sameBead(x, seq[i]))) return null;
  return seq.slice(shown.length);
}

/**
 * Every way of putting one bead from the bowl in place of one bead on the string that leaves a
 * repeat shown at least three times over. For a `fix` necklace there must be exactly one. Three,
 * not two: ABBB ABBB is a pattern too, and a necklace of eight where one change makes ABAB ABAB
 * and another makes ABBB ABBB has two answers.
 */
export function fixesOf(beads: Bead[], tray: Bead[]): Array<{ at: number; bead: Bead }> {
  const out: Array<{ at: number; bead: Bead }> = [];
  for (let j = 0; j < beads.length; j++) {
    for (const b of tray) {
      if (sameBead(b, beads[j])) continue;
      const s = beads.slice(); s[j] = b;
      if (periodOf(s, sameBead) * 3 <= s.length) out.push({ at: j, bead: b });
    }
  }
  return out;
}

/** Does `beads` (no gaps) repeat at least twice over? Then it is a pattern. */
export const isPattern = (beads: Bead[]): boolean => periodOf(beads, sameBead) * 2 <= beads.length;

/**
 * Build one necklace for a level. Deterministic for a given rng, so a test plays the same one.
 */
export function makePuzzle(level: Level, rng: () => number): Puzzle {
  const simple = level.id === 0;
  if (level.kind === 'make') {
    const tray = beadsFor('both', 4, 0, rng);
    const beads = Array.from({ length: MAKE_TOTAL }, () => null);
    return { kind: 'make', beads, empties: [0, 1, 2, 3], answers: [], tray, wrongAt: -1, unit: 0, full: [] };
  }
  if (level.kind === 'grow') {
    const set = beadsFor(level.carry, 2, level.distract, rng);
    const shown = 6 + Math.floor(rng() * 3);
    const seq = growSequence(shown + level.blanks).map(l => set[l]);
    const beads: Array<Bead | null> = seq.map((b, i) => (i < shown ? b : null));
    const empties = seq.map((_, i) => i).filter(i => i >= shown);
    return { kind: 'grow', beads, empties, answers: seq.slice(shown), tray: shuffle(rng, set), wrongAt: -1, unit: 0, full: seq };
  }
  const unitName = level.units[Math.floor(rng() * level.units.length)];
  const letters = unitName === 'two' ? [0, 1, 2, 3] : unitLetters(unitName);
  const kinds = Math.max(...letters) + 1;
  const set = beadsFor(level.carry, kinds, level.distract, rng, level.id <= 1);
  const p = letters.length;
  if (level.kind === 'fix') {
    for (let tries = 0; ; tries++) {
      const total = Math.max(3 * p, 8);
      const offset = Math.floor(rng() * p);
      const full = Array.from({ length: total }, (_, i) => set[letters[(offset + i) % p]]);
      // the mistake sits in the middle third, with the pattern plain on both sides of it
      const lo = Math.max(p, Math.floor(total / 3)), hi = Math.min(total - 2, Math.ceil((2 * total) / 3));
      const at = lo + Math.floor(rng() * (hi - lo + 1));
      const others = set.slice(0, kinds).filter(b => !sameBead(b, full[at]));
      const wrong = others[Math.floor(rng() * others.length)];
      const beads = full.slice(); beads[at] = wrong;
      const tray = shuffle(rng, set);
      const fixes = fixesOf(beads, tray);
      // after many tries take what there is; the tests check this never happens
      if ((fixes.length === 1 && fixes[0].at === at) || tries > 400) {
        return { kind: 'fix', beads, empties: [], answers: [full[at]], tray, wrongAt: at, unit: p, full };
      }
    }
  }
  // A repeat. From level four on it may start part way into its unit, so the first bead on the
  // string is not always the first of the pattern.
  const offset = level.id >= 4 ? Math.floor(rng() * p) : 0;
  const shown = Math.max(6, 2 * p + 1);
  const total = shown + level.blanks;
  const full = Array.from({ length: total }, (_, i) => set[letters[(offset + i) % p]]);
  const beads: Array<Bead | null> = full.map((b, i) => (i < shown ? b : null));
  const empties = full.map((_, i) => i).filter(i => i >= shown);
  // the bowl in the simple shape holds only the two beads of the pattern
  const tray = shuffle(rng, simple ? set.slice(0, kinds) : set);
  return { kind: 'repeat', beads, empties, answers: full.slice(shown), tray, wrongAt: -1, unit: p, full };
}

/** Which bead in the bowl is the right one for the next empty place (or for the mistake), or -1. */
export function rightInTray(pz: Puzzle, step: number): number {
  if (pz.kind === 'make') return -1;
  const want = pz.answers[pz.kind === 'fix' ? 0 : step];
  return want ? pz.tray.findIndex(b => sameBead(b, want)) : -1;
}

/**
 * Is this bead right here? `at` is the place on the string it was put on, `step` how many empty
 * places are already filled. On the last level every bead is right in the child's four places.
 */
export function accepts(pz: Puzzle, step: number, at: number, bead: Bead): boolean {
  if (pz.kind === 'make') return at === pz.empties[step];
  if (pz.kind === 'fix') return at === pz.wrongAt && sameBead(bead, pz.answers[0]);
  return at === pz.empties[step] && sameBead(bead, pz.answers[step]);
}

/**
 * Suri carries on what the child made. The shortest repeat in the four beads, if there is one
 * shorter than four; otherwise the four themselves, over and over: a cheerful repeat of whatever
 * was made. `pattern` says which of the two it was, for the line under it.
 */
export function suriContinues(first: Bead[], total = MAKE_TOTAL): { beads: Bead[]; period: number; pattern: boolean } {
  const p = periodOf(first, sameBead);
  const out = first.slice();
  while (out.length < total) out.push(out[out.length - p]);
  return { beads: out, period: p, pattern: p < first.length };
}

/** Stars by necklaces finished without a wrong bead. A product decision, like the other games. */
export function starsFor(clean: number, rounds: number): number {
  if (clean >= rounds) return 3;
  if (clean * 2 >= rounds) return 2;
  return 1;
}

// ---------------------------------------------------------------- layout

export interface Pt { x: number; y: number }
export interface Layout {
  /** centres of the places on the string, left to right */
  spots: Pt[];
  /** radius of a big bead on the string */
  r: number;
  /** the string, as a polyline from the left pin to the right one */
  path: Pt[];
  pinL: Pt;
  pinR: Pt;
  /** centres of the beads in the bowl */
  tray: Pt[];
  trayR: number;
  bowl: { x: number; y: number; w: number; h: number };
}

/** The corner Suri takes at the bottom left, and the corner the way home and back take at the top right. */
export const GUIDE_CORNER = 62;
export const TOP_KEEP = 66;
export const TOP_RIGHT_KEEP = 118;

function parabola(xL: number, xR: number, y0: number, sag: number, n = 160): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    return { x: xL + (xR - xL) * t, y: y0 + sag * 4 * t * (1 - t) };
  });
}

function lengthOf(pts: Pt[]): number {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return L;
}

/** The point `d` along a polyline. */
export function along(pts: Pt[], d: number): Pt {
  let left = d;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= seg || i === pts.length - 1) {
      const k = seg > 0 ? Math.min(1, left / seg) : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    left -= seg;
  }
  return pts[pts.length - 1];
}

/**
 * Where everything goes on a screen `w` x `h` (the safe box, in CSS pixels) at interface scale `u`,
 * for a string of `n` places and a bowl of `trayN` beads.
 *
 * The string hangs between two pins and sags as far as it needs to for every bead to have room:
 * a long necklace on a tall phone hangs in a deep U, a short one on a phone on its side hardly
 * dips. The bowl sits at the foot, clear of Suri's corner: on a tall screen it is lifted over
 * his corner and gets the full width, on a wide one it stays low and starts to the right of him.
 */
export function layout(w: number, h: number, u: number, n: number, trayN: number): Layout {
  const tall = h >= w * 1.15;
  const trayR0 = 30 * u;
  const bowlX = tall ? 12 * u : GUIDE_CORNER + 10;
  const bowlW = w - bowlX - 12 * u;
  const trayR = Math.max(14, Math.min(trayR0, (bowlW - 16 * u) / Math.max(1, trayN) * 0.4));
  const trayY = tall ? h - GUIDE_CORNER - 10 - trayR - 6 * u : h - 14 * u - trayR;
  const bowl = { x: bowlX, y: trayY - trayR - 12 * u, w: bowlW, h: trayR * 2 + 22 * u };
  const tray = Array.from({ length: trayN }, (_, i) => ({ x: bowlX + bowlW * ((i + 0.5) / trayN), y: trayY }));

  const top = Math.max(TOP_KEEP, 70 * u) + 16 * u;
  const bottom = bowl.y - 14 * u;
  const rMax = 30 * u;
  const room = Math.max(40, bottom - top - rMax * 1.15);
  const want = rMax * 2.3 * (n + 1.3);
  const margin = 26 * u;
  let xL = margin, xR = w - margin;
  // first narrow the string when even a flat one is longer than wanted, then let it sag as far
  // as it needs to (never more than there is room for)
  if (xR - xL > want) { const c = w / 2; xL = c - want / 2; xR = c + want / 2; }
  let lo = 0, hi = room;
  for (let k = 0; k < 30; k++) {
    const mid = (lo + hi) / 2;
    if (lengthOf(parabola(xL, xR, top, mid)) < want) lo = mid; else hi = mid;
  }
  const sag = Math.max(Math.min(room, 10 * u), hi);
  const path0 = parabola(xL, xR, top, sag);
  const L = lengthOf(path0);
  const s = L / (n + 1.3);
  const r = Math.min(rMax, s * 0.43);
  // a necklace that does not need all the height hangs lower, between the top and the bowl,
  // rather than pinned to the top with an empty middle
  const lowest = Math.max(...path0.map(p => p.y));
  const dy = Math.max(0, (bottom - (lowest + r)) * 0.45);
  const path = path0.map(p => ({ x: p.x, y: p.y + dy }));
  const spots = Array.from({ length: n }, (_, i) => along(path, s * (i + 0.75)));
  return { spots, r, path, pinL: path[0], pinR: path[path.length - 1], tray, trayR, bowl };
}

// ---------------------------------------------------------------- lines

/** What Suri says, for the card and the bubble. Short, warm, no exclamation marks. */
export const LINES = {
  ask: { en: 'Which bead comes next?', nl: 'Welke kraal komt hierna?' },
  fix: { en: 'One bead is wrong. Put the right one on it.', nl: 'Eén kraal klopt niet. Leg de goede erop.' },
  make: { en: 'Make the start. Suri carries it on.', nl: 'Maak jij het begin. Suri maakt het af.' },
  wrong: { en: 'Not that one. Look at the bowl.', nl: 'Die niet. Kijk eens in het bakje.' },
  pattern: { en: 'I see your pattern. I carry it on.', nl: 'Ik zie jouw patroon. Ik maak het af.' },
  again: { en: 'I repeat your four beads.', nl: 'Ik herhaal jouw vier kralen.' },
  done: { en: 'The necklace is closed.', nl: 'De ketting is dicht.' },
  all: { en: 'All the necklaces are done.', nl: 'Alle kettingen zijn klaar.' },
  levels: { en: 'Pick a necklace. One with a lock opens after the one before it.', nl: 'Kies een ketting. Een met een slotje gaat open na die ervoor.' },
};
