/**
 * Zoek de twee: the pure rules of the memory game, with no canvas and no sound, so a test can deal,
 * turn and count without a browser.
 *
 * Cards lie face down in a grid. Turn one, turn a second: if they belong together they stay, hug
 * and go to the row at the top; if not they turn back by themselves. Nothing is lost and there is
 * no clock (rule 2). Early levels are pairs of the same picture; later ones are pairs that belong
 * together without being the same (a mother and her young, an animal and what it eats), and those
 * levels show one example pair above the cards so the kind of pair is visible without a word.
 *
 * For two and three (`SIMPLE_UPTO` in src/platform/who.ts) there is first a round with every card
 * face up, where two of the same are brought together, and then one round of two pairs face down.
 * Stars elsewhere count tries (two cards looked at), generously (`starsFor`).
 */

import { makeRng } from '../../util/rng';

// ---------------------------------------------------------------- the pictures

/** The eight animals are the ones drawn for Kiekeboe (`kiekeboe/critters.ts`), reused as they are. */
export const ANIMALS = ['cow', 'cat', 'dog', 'duck', 'sheep', 'frog', 'owl', 'pig'] as const;
export const FRUITS = ['apple', 'banana', 'pear', 'cherry', 'strawberry', 'orange'] as const;
export const VEHICLES = ['car', 'bus', 'boat', 'plane', 'train', 'bike'] as const;
export const FOODS = ['fish', 'bone', 'fly', 'mouse', 'grass', 'bread'] as const;

export type Animal = typeof ANIMALS[number];
/**
 * One picture on a card, as `kind:name`: `a:` an animal, `b:` its young (the same animal, small),
 * `f:` a fruit, `v:` a vehicle, `e:` something an animal eats.
 */
export type Face = string;

export const faceKind = (f: Face): string => f.split(':')[0];
export const faceName = (f: Face): string => f.split(':')[1];

/** Which animal eats what. Each food belongs to one animal only, so a card has one partner. */
export const EATS: Array<[Animal, Face]> = [
  ['cat', 'e:fish'], ['dog', 'e:bone'], ['frog', 'e:fly'], ['owl', 'e:mouse'], ['cow', 'e:grass'], ['duck', 'e:bread'], ['pig', 'f:apple'],
];

// ---------------------------------------------------------------- the ladder

export type PairKind = 'same' | 'young' | 'food';

export interface Level {
  id: number;
  name: string;
  nameNl: string;
  pairs: number;
  kind: PairKind;
  /** for `same`: the pictures this level may use */
  pool: Face[];
  /** everything face up (the first round of the simple shape) */
  open?: boolean;
}

const A = ANIMALS.map(a => `a:${a}`);
const F = FRUITS.map(f => `f:${f}`);
const V = VEHICLES.map(v => `v:${v}`);

/**
 * Product decision: 2, 3, 4, 6, 8, 10 and 12 pairs, as the brief asks, with one level of pairs that
 * belong together slipped in at six (an animal and what it eats) and the eight being a mother and
 * her young. Ten and twelve are the same picture again, from every set at once: more cards to keep
 * in mind is hard enough at that size. Nobody has measured where a child of six or eight stops.
 */
export const LEVELS: Level[] = [
  { id: 1, name: 'Two pairs', nameNl: 'Twee paren', pairs: 2, kind: 'same', pool: A },
  { id: 2, name: 'Three pairs', nameNl: 'Drie paren', pairs: 3, kind: 'same', pool: A },
  { id: 3, name: 'Fruit', nameNl: 'Fruit', pairs: 4, kind: 'same', pool: F },
  { id: 4, name: 'On the road', nameNl: 'Op weg', pairs: 6, kind: 'same', pool: V },
  { id: 5, name: 'Who eats what', nameNl: 'Wie eet wat', pairs: 6, kind: 'food', pool: [] },
  { id: 6, name: 'Mother and young', nameNl: 'Moeder en jong', pairs: 8, kind: 'young', pool: [] },
  { id: 7, name: 'Ten pairs', nameNl: 'Tien paren', pairs: 10, kind: 'same', pool: [...A, ...F, ...V] },
  { id: 8, name: 'Twelve pairs', nameNl: 'Twaalf paren', pairs: 12, kind: 'same', pool: [...A, ...F, ...V] },
];

/** The simple shape: three pairs face up, then two face down. Animals only. */
export const SIMPLE_ROUNDS: Level[] = [
  { id: 0, name: 'Find the pair', nameNl: 'Zoek de twee', pairs: 3, kind: 'same', pool: A, open: true },
  { id: 0, name: 'Find the pair', nameNl: 'Zoek de twee', pairs: 2, kind: 'same', pool: A },
];

export const LINES = {
  levels: { en: 'Find the two that belong together.', nl: 'Zoek de twee die bij elkaar horen.' },
  ask: { en: 'Turn two cards.', nl: 'Draai twee kaartjes om.' },
  open: { en: 'Bring two the same together.', nl: 'Breng twee dezelfde bij elkaar.' },
  young: { en: 'Find the mother and her young.', nl: 'Zoek de moeder en haar jong.' },
  food: { en: 'Find the animal and what it eats.', nl: 'Zoek het dier en wat het eet.' },
  pair: { en: 'Those two belong together.', nl: 'Die twee horen bij elkaar.' },
  miss: { en: 'Not those two. They turn back.', nl: 'Die twee niet. Ze draaien terug.' },
  done: { en: 'You found them all.', nl: 'Je hebt ze allemaal gevonden.' },
};

// ---------------------------------------------------------------- numbers, and where each comes from

/** Product decision: how long two cards that do not belong together stay up before turning back. */
export const SHOW_MISS = 1.1;
/** Product decision: how long a found pair hugs before it goes to the row at the top. */
export const HUG_SECS = 1.0;

/**
 * Stars by tries (two cards looked at). A player with a perfect memory needs on average about 1.6
 * tries a pair (the known result for solitaire memory, e.g. Velleman & Warrington 2013, "What to
 * expect in a game of memory", Amer. Math. Monthly 120(9)); the bars here are a product decision
 * and deliberately generous: three stars up to twice the pairs plus two, two stars up to three
 * times plus two, and one star always.
 */
export function starsFor(tries: number, pairs: number): number {
  if (tries <= pairs * 2 + 2) return 3;
  if (tries <= pairs * 3 + 2) return 2;
  return 1;
}

// ---------------------------------------------------------------- dealing

export interface Pair { a: Face; b: Face }
export interface Card { face: Face; pair: number }
export interface Deal { level: Level; pairs: Pair[]; cards: Card[]; example: Pair | null }

export const rngFor = (level: Level, attempt: number): (() => number) => makeRng(level.id * 7919 + attempt * 104729 + 31);

export function shuffle<T>(rng: () => number, a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

/** All the pairs a level could be dealt from. */
export function pairsOf(level: Level): Pair[] {
  if (level.kind === 'young') return ANIMALS.map(a => ({ a: `a:${a}`, b: `b:${a}` }));
  if (level.kind === 'food') return EATS.map(([a, f]) => ({ a: `a:${a}`, b: f }));
  return level.pool.map(f => ({ a: f, b: f }));
}

/**
 * Deal a level: pick its pairs, lay both cards of each pair, shuffle. On the levels of pairs that
 * belong together the example at the top is a pair that is not in the game where one is left over,
 * so it shows the kind without giving one away.
 */
export function deal(level: Level, rng: () => number): Deal {
  const all = shuffle(rng, pairsOf(level));
  const pairs = all.slice(0, level.pairs);
  const example = level.kind === 'same' ? null : all[level.pairs] ?? pairs[0];
  const cards = shuffle(rng, pairs.flatMap((p, i) => [{ face: p.a, pair: i }, { face: p.b, pair: i }]));
  return { level, pairs, cards, example };
}

/** Do the two cards at i and j belong together? */
export const belong = (d: Deal, i: number, j: number): boolean => i !== j && d.cards[i].pair === d.cards[j].pair;

/** The other card of the pair the card at i is in. */
export const twinOf = (d: Deal, i: number): number => d.cards.findIndex((c, k) => k !== i && c.pair === d.cards[i].pair);

// ---------------------------------------------------------------- turning

export interface Board {
  deal: Deal;
  /** cards face up and not yet found, in the order they were turned (at most two) */
  up: number[];
  found: boolean[];
  /** cards that have been seen face up at least once */
  seen: boolean[];
  tries: number;
  flips: number;
  pairsFound: number;
}

export const newBoard = (d: Deal): Board => ({
  deal: d, up: [], found: d.cards.map(() => false), seen: d.cards.map(() => false), tries: 0, flips: 0, pairsFound: 0,
});

export type TurnResult =
  | { kind: 'ignored' }
  | { kind: 'up' }
  | { kind: 'match'; a: number; b: number; complete: boolean }
  | { kind: 'miss'; a: number; b: number };

/**
 * Turn the card at i. Two cards that missed stay up until `settle` (the game waits SHOW_MISS
 * first); a tap on a third card settles them at once, so a quick child is never held up.
 */
export function turn(b: Board, i: number): TurnResult {
  if (i < 0 || i >= b.deal.cards.length || b.found[i] || b.up.includes(i)) return { kind: 'ignored' };
  if (b.up.length >= 2) settle(b);
  b.up.push(i);
  b.seen[i] = true;
  b.flips++;
  if (b.up.length < 2) return { kind: 'up' };
  const [x, y] = b.up;
  b.tries++;
  if (belong(b.deal, x, y)) {
    b.found[x] = b.found[y] = true;
    b.up = [];
    b.pairsFound++;
    return { kind: 'match', a: x, b: y, complete: isComplete(b) };
  }
  return { kind: 'miss', a: x, b: y };
}

/** The two cards that missed turn back. */
export function settle(b: Board): void { if (b.up.length >= 2) b.up = []; }

/**
 * Bring two cards together on the open board (simple shape): a match is found, anything else is
 * not a try and not a mistake, it just goes back.
 */
export function bring(b: Board, i: number, j: number): boolean {
  if (i === j || b.found[i] || b.found[j] || !belong(b.deal, i, j)) return false;
  b.found[i] = b.found[j] = true;
  b.pairsFound++;
  b.tries++;
  return true;
}

export const isComplete = (b: Board): boolean => b.found.every(Boolean);

/**
 * Where the hand points when a child is stuck: with one card up, its twin; else a pair of which
 * both cards have been seen (the memory was there); else any card still down.
 */
export function hintFor(b: Board): number[] {
  const open = b.found.map((f, i) => (f ? -1 : i)).filter(i => i >= 0);
  if (!open.length) return [];
  if (b.up.length === 1) return [b.up[0], twinOf(b.deal, b.up[0])];
  for (const i of open) { const t = twinOf(b.deal, i); if (b.seen[i] && b.seen[t]) return [i, t]; }
  const down = open.filter(i => !b.seen[i]);
  return [(down.length ? down : open)[0]];
}

// ---------------------------------------------------------------- the screen

export interface Rect { x: number; y: number; w: number; h: number }

/** Suri's corner, bottom left, and the way home and back, top right (CSS px, as in the other games). */
export const GUIDE_CORNER = 62;
export const TOP_KEEP = 66;
export const TOP_RIGHT_KEEP = 118;
/** a card is a little taller than wide, like a playing card */
export const CARD_ASPECT = 0.8;

export interface Grid { cols: number; rows: number; cw: number; ch: number; cards: Rect[]; area: Rect }

/**
 * The cards in as big a grid as fits: below the band at the top (the row of found pairs and the
 * example), and clear of Suri's corner, either by leaving the bottom strip free or the left one,
 * whichever leaves the bigger cards. Every column count is tried and the biggest card wins.
 */
export function grid(n: number, w: number, h: number, u: number): Grid {
  const top = Math.max(TOP_KEEP, 64 * u) + 4;
  const pad = 8;
  const options: Rect[] = [
    { x: pad, y: top, w: w - pad * 2, h: h - top - GUIDE_CORNER - 6 },
    { x: GUIDE_CORNER + 6, y: top, w: w - GUIDE_CORNER - 6 - pad, h: h - top - pad },
  ];
  let best: Grid | null = null;
  let bestScore = 0;
  for (const area of options) {
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const gap = Math.max(5, 9 * u);
      const cellW = (area.w - gap * (cols - 1)) / cols, cellH = (area.h - gap * (rows - 1)) / rows;
      const cw = Math.min(cellW, cellH * CARD_ASPECT, 150 * u), ch = cw / CARD_ASPECT;
      if (cw <= 0) continue;
      // a full last row looks calmer than a lone card under the rest, worth a card a little smaller
      const score = cw * (n % cols === 0 ? 1 : 0.92);
      if (best && score <= bestScore) continue;
      bestScore = score;
      const gw = cols * cw + (cols - 1) * gap, gh = rows * ch + (rows - 1) * gap;
      const x0 = area.x + (area.w - gw) / 2, y0 = area.y + (area.h - gh) / 2;
      const cards: Rect[] = [];
      for (let k = 0; k < n; k++) {
        const r = Math.floor(k / cols), c = k % cols;
        // a short last row sits in the middle
        const inRow = r === rows - 1 ? n - r * cols : cols;
        const xr = x0 + (gw - (inRow * cw + (inRow - 1) * gap)) / 2;
        cards.push({ x: xr + c * (cw + gap), y: y0 + r * (ch + gap), w: cw, h: ch });
      }
      best = { cols, rows, cw, ch, cards, area };
    }
  }
  return best!;
}

export const rectsOverlap = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
