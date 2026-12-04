/**
 * Opruimen: the rules, with nothing of the screen in them, so a test can deal every room.
 *
 * A playroom floor with toys on it and two to four boxes, each marked by a picture and never by a
 * word. The child puts every toy in the box it belongs in. It practises sorting: putting things
 * together by a colour, a shape, a kind, a size, and in the last room by two of those at once. It
 * makes no claim that a child learns to sort.
 *
 * Decisions this file embodies:
 *  - Every toy fits exactly one box. The boxes of a room are a partition of the one thing being
 *    sorted on (two colours, three shapes ...), so there is never a toy with two right answers
 *    and never one with none. The tests deal hundreds of rooms and check it.
 *  - Every box gets at least one toy when there are enough toys, so no box in the picture is a
 *    decoy and a child never has to wonder whether an empty box is a trick.
 *  - The ladder only ever adds one thing at a time: more boxes, then a new way of telling toys
 *    apart, then two ways at once. Nothing is timed and nothing is counted against the child; a
 *    wrong box is shown by the box shaking its head, and that is all.
 *  - A session is a few rooms and then it ends (`SESSION_ROOMS`, a product decision: rule 2 of
 *    CLAUDE.md says every session ends). Where it starts depends on what has been finished
 *    before, and for the youngest the ladder stops after two levels (`EASY_LEVELS`).
 */

import { makeRng } from '../../util/rng';

// ---------------------------------------------------------------- what a toy is

export type ColourId = 'red' | 'blue' | 'yellow' | 'green';
export type ShapeId = 'circle' | 'square' | 'triangle' | 'star';
export type KindId = 'animal' | 'vehicle' | 'food';

export type ArtId =
  | 'ball' | 'block' | 'roof' | 'star'
  | 'cat' | 'duck' | 'fish'
  | 'car' | 'boat' | 'plane'
  | 'apple' | 'banana' | 'carrot';

export interface Art {
  id: ArtId;
  /** the outline of a toy that is nothing but a shape; null for a toy that is a thing */
  shape: ShapeId | null;
  /** 'toy' is a plain toy (a ball, a block): it is in no kind box */
  kind: KindId | 'toy';
  /** the colour it is painted when colour does not matter, so a banana stays yellow */
  natural: ColourId;
  /** whether the body can be painted any of the four colours and still be itself */
  tint: boolean;
}

export const ARTS: readonly Art[] = [
  { id: 'ball', shape: 'circle', kind: 'toy', natural: 'red', tint: true },
  { id: 'block', shape: 'square', kind: 'toy', natural: 'blue', tint: true },
  { id: 'roof', shape: 'triangle', kind: 'toy', natural: 'yellow', tint: true },
  { id: 'star', shape: 'star', kind: 'toy', natural: 'yellow', tint: true },
  { id: 'cat', shape: null, kind: 'animal', natural: 'yellow', tint: false },
  { id: 'duck', shape: null, kind: 'animal', natural: 'yellow', tint: true },
  { id: 'fish', shape: null, kind: 'animal', natural: 'blue', tint: false },
  { id: 'car', shape: null, kind: 'vehicle', natural: 'red', tint: true },
  { id: 'boat', shape: null, kind: 'vehicle', natural: 'blue', tint: true },
  { id: 'plane', shape: null, kind: 'vehicle', natural: 'green', tint: true },
  { id: 'apple', shape: null, kind: 'food', natural: 'red', tint: false },
  { id: 'banana', shape: null, kind: 'food', natural: 'yellow', tint: false },
  { id: 'carrot', shape: null, kind: 'food', natural: 'yellow', tint: false },
];
export const art = (id: ArtId): Art => ARTS.find(a => a.id === id)!;

export const COLOURS: readonly ColourId[] = ['red', 'blue', 'yellow', 'green'];
/** The paint of each colour; a look. No room has both a red and a green box, for colour-blind eyes. */
export const PAINT: Record<ColourId, string> = { red: '#e0453a', blue: '#3f7fe0', yellow: '#f2c230', green: '#46a85a' };
export const SHAPES: readonly ShapeId[] = ['circle', 'square', 'triangle', 'star'];
export const KINDS: readonly KindId[] = ['animal', 'vehicle', 'food'];

/** How big a small toy is drawn against a big one. Big enough that no child needs to compare closely. */
export const SMALL = 0.56;

export interface Toy {
  /** index in the room, stable for the whole room */
  id: number;
  art: ArtId;
  colour: ColourId;
  big: boolean;
  /** which cell of the floor it starts in, and how far inside it (-1..1), so the floor looks tossed */
  slot: number;
  jx: number;
  jy: number;
}

/** What a box says about the toys that go in it: one mark, or two when the rule is two rules. */
export interface Mark {
  colour?: ColourId;
  shape?: ShapeId;
  kind?: KindId;
  big?: boolean;
}
export interface BoxSpec { marks: Mark }

export function fits(t: Toy, b: BoxSpec): boolean {
  const m = b.marks, a = art(t.art);
  return (m.colour === undefined || m.colour === t.colour)
    && (m.shape === undefined || m.shape === a.shape)
    && (m.kind === undefined || m.kind === a.kind)
    && (m.big === undefined || m.big === t.big);
}

/** What makes a box different from its neighbours, as text: two boxes with the same key would be the same box. */
export const boxKey = (b: BoxSpec): string => JSON.stringify([b.marks.colour ?? '', b.marks.shape ?? '', b.marks.kind ?? '', b.marks.big ?? '']);

// ---------------------------------------------------------------- the ladder

export type Rule = 'colour' | 'shape' | 'kind' | 'size' | 'colour+size';

export interface Level {
  id: number;
  name: string;
  nameNl: string;
  rule: Rule;
  boxes: number;
  toys: number;
}

/** Eight levels, ages two to six. The numbers are a product decision, not research. */
export const LEVELS: readonly Level[] = [
  { id: 1, name: 'Two colours', nameNl: 'Twee kleuren', rule: 'colour', boxes: 2, toys: 4 },
  { id: 2, name: 'Three colours', nameNl: 'Drie kleuren', rule: 'colour', boxes: 3, toys: 5 },
  { id: 3, name: 'Two shapes', nameNl: 'Twee vormen', rule: 'shape', boxes: 2, toys: 5 },
  { id: 4, name: 'Three shapes', nameNl: 'Drie vormen', rule: 'shape', boxes: 3, toys: 6 },
  { id: 5, name: 'Two kinds', nameNl: 'Twee soorten', rule: 'kind', boxes: 2, toys: 6 },
  { id: 6, name: 'Three kinds', nameNl: 'Drie soorten', rule: 'kind', boxes: 3, toys: 6 },
  { id: 7, name: 'Big and small', nameNl: 'Groot en klein', rule: 'size', boxes: 2, toys: 7 },
  { id: 8, name: 'Colour and size', nameNl: 'Kleur en grootte', rule: 'colour+size', boxes: 4, toys: 8 },
];

/** For three and under: the first two levels, with a toy fewer, so there is always a quick finish. */
export const EASY_LEVELS: readonly Level[] = LEVELS.slice(0, 2).map(L => ({ ...L, toys: L.id === 1 ? 3 : 4 }));

/** Rooms in one go, and in one go for the youngest. A product decision: a few minutes, then it ends. */
export const SESSION_ROOMS = 5;
export const EASY_ROOMS = 4;

/** The level of each room of a session that starts at index `start`: two rooms to a level, climbing. */
export function sessionLevels(start: number, easy: boolean): Level[] {
  const ladder = easy ? EASY_LEVELS : LEVELS;
  const rooms = easy ? EASY_ROOMS : SESSION_ROOMS;
  const s = Math.max(0, Math.min(ladder.length - 1, start));
  return Array.from({ length: rooms }, (_, r) => ladder[Math.min(ladder.length - 1, s + Math.floor(r / 2))]);
}

/**
 * Where a session starts: the first level not yet finished, but never so close to the end that
 * the whole session is the last level. `done[i]` says whether level i has been finished before.
 */
export function startLevel(done: readonly boolean[], easy: boolean): number {
  const ladder = easy ? EASY_LEVELS.length : LEVELS.length;
  let first = 0;
  while (first < ladder && done[first]) first++;
  return Math.min(first, Math.max(0, ladder - 3));
}

// ---------------------------------------------------------------- dealing a room

export interface Room {
  level: Level;
  boxes: BoxSpec[];
  toys: Toy[];
}

function shuffled<T>(rng: () => number, a: readonly T[]): T[] {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
const pick = <T>(rng: () => number, a: readonly T[]): T => a[Math.floor(rng() * a.length)];

/** The seed of a room: the same session number and room give the same floor, so a test can replay it. */
export const roomRng = (level: Level, session: number, room: number): (() => number) => makeRng(level.id * 100003 + session * 977 + room * 31 + 7);

function dealBoxes(L: Level, rng: () => number): BoxSpec[] {
  switch (L.rule) {
    case 'colour': {
      // the very first level is always red and blue: the two a child knows first
      const cs = L.id === 1 ? (['red', 'blue'] as ColourId[]) : shuffled<ColourId>(rng, ['red', 'blue', 'yellow']).slice(0, L.boxes);
      return shuffled(rng, cs).map(colour => ({ marks: { colour } }));
    }
    case 'shape': return shuffled(rng, SHAPES).slice(0, L.boxes).map(shape => ({ marks: { shape } }));
    case 'kind': return shuffled(rng, KINDS).slice(0, L.boxes).map(kind => ({ marks: { kind } }));
    case 'size': return shuffled(rng, [true, false]).map(big => ({ marks: { big } }));
    case 'colour+size': {
      const cs = shuffled(rng, ['red', 'blue'] as ColourId[]);
      return shuffled(rng, cs.flatMap(colour => [true, false].map(big => ({ marks: { colour, big } }))));
    }
  }
}

/** The arts a toy for this box may be: a ball for a circle box, an animal for an animal box. */
function artsFor(L: Level, m: Mark): readonly Art[] {
  if (L.rule === 'shape') return ARTS.filter(a => a.shape === m.shape);
  if (L.rule === 'kind') return ARTS.filter(a => a.kind === m.kind);
  // colour and size: anything that can wear any colour, so the paint is the only thing that differs
  return ARTS.filter(a => a.tint);
}

export function makeRoom(L: Level, rng: () => number): Room {
  const boxes = dealBoxes(L, rng);
  // every box gets its share first, then the order is mixed: no box is left empty
  const target = shuffled(rng, Array.from({ length: L.toys }, (_, i) => i % boxes.length));
  const slots = shuffled(rng, Array.from({ length: L.toys }, (_, i) => i));
  const toys: Toy[] = target.map((b, i) => {
    const m = boxes[b].marks;
    const a = pick(rng, artsFor(L, m));
    const colour = m.colour ?? (L.rule === 'kind' ? a.natural : pick(rng, COLOURS));
    const big = m.big ?? true;
    return { id: i, art: a.id, colour, big, slot: slots[i], jx: rng() * 2 - 1, jy: rng() * 2 - 1 };
  });
  return { level: L, boxes, toys };
}

/** The one box that takes toy `i`, or -1 when there is not exactly one (which the tests say never happens). */
export function rightBox(r: Room, i: number): number {
  const ok = r.boxes.map((b, k) => (fits(r.toys[i], b) ? k : -1)).filter(k => k >= 0);
  return ok.length === 1 ? ok[0] : -1;
}

// ---------------------------------------------------------------- the floor

/** Columns of the floor for a screen of this shape: the same count of cells, laid out wide or tall. */
export const floorCols = (n: number, w: number, h: number): number => Math.max(2, Math.min(n, w >= h * 1.2 ? 4 : 3));

/** Where a toy's centre starts, as a share of the floor rectangle (0..1 each way). */
export function floorSpot(t: Toy, n: number, cols: number): { x: number; y: number } {
  const rows = Math.ceil(n / cols);
  const col = t.slot % cols, row = Math.floor(t.slot / cols);
  // jitter stays inside a third of a cell either way, so two toys never touch
  return { x: (col + 0.5 + t.jx * 0.18) / cols, y: (row + 0.5 + t.jy * 0.18) / rows };
}

// ---------------------------------------------------------------- the lines

/** Suri's lines, Dutch first. Nothing a child has to read: this is what the corner bubble shows. */
export const LINES = {
  start: { nl: 'Leg elk speelgoed in de goede doos.', en: 'Put each toy in the box it belongs in.' },
  room: { nl: 'Alles ligt op zijn plek.', en: 'Everything is in its place.' },
  end: { nl: 'De kamer is opgeruimd.', en: 'The room is tidy.' },
} as const;

/** Layout constants shared by game and test: Suri's corner, bottom left, and the way home, top right (CSS px). */
export const GUIDE_CORNER = 62;
export const TOP_KEEP = 64;
