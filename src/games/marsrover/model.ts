/**
 * Marsrover: the pure rules, with no canvas and no sound, so a test can drive the rover.
 *
 * A rover stands on its lander on a square grid of Mars. Somewhere on the grid lie one or more
 * coloured stones; the rover has to pick them all up and come home. Rocks, craters and dunes are
 * in the way, and so is the edge of the field: driving into one is a soft bump, never a crash.
 *
 * There are three ways to drive it, and the ladder goes through them in order:
 *
 *  - `drag`: the rover follows a finger, one square at a time (the simple shape, for three and
 *    under, `src/platform/who.ts`). A bump is a wobble; nothing is counted.
 *  - `step`: four big arrow buttons, one square per tap. The rover goes where the arrow points.
 *  - `program`: arrows are laid in a row first, then the play button runs the row from the start,
 *    one arrow after the other. A bump stops the run where it went wrong. This is the part that
 *    practises thinking ahead and putting steps in order, as with the floor robots (bee-bots)
 *    in infant classes. Later levels give fewer empty boxes than a plain row would need, so the
 *    repeat tile (x2, x3) earns its place, and the last levels turn the arrows into "turn left,
 *    turn right, forward", so the rover's own front is what counts and not the screen's.
 *
 * Every level is checked by `solve` (a breadth-first search over every row that fits the boxes)
 * in `tests/run.mjs`: a level that cannot be done with the tiles it gives is a level that lies.
 * `run` is deterministic: the same row on the same level always gives the same drive.
 */

// ---------------------------------------------------------------- the grid

/** 0 is up the screen (north), then clockwise. */
export type Dir = 0 | 1 | 2 | 3;
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];

export type Ground = 'sand' | 'rock' | 'crater' | 'dune' | 'lander';

/** A tile in the row. The arrows move in a fixed direction; fwd/left/right are the rover's own. */
export type Tile = 'up' | 'right' | 'down' | 'left' | 'fwd' | 'turnL' | 'turnR' | 'x2' | 'x3';
export const ARROWS: Tile[] = ['up', 'right', 'down', 'left'];
export const TURNS: Tile[] = ['fwd', 'turnL', 'turnR'];
export const isRepeat = (t: Tile): boolean => t === 'x2' || t === 'x3';
export const repeatCount = (t: Tile): number => (t === 'x3' ? 3 : t === 'x2' ? 2 : 1);
export const dirOfArrow = (t: Tile): Dir => ARROWS.indexOf(t) as Dir;

export type Mode = 'drag' | 'step' | 'program';

/** The colours of the stones, by the letter they have in a map ('a', 'b', 'c'). */
export const STONE_COLOURS = ['#4fb3e8', '#7bd06a', '#c18be8'];

export interface Level {
  id: number;
  name: string;
  nameNl: string;
  /** the one line a grown-up can read on the card and in Suri's bubble */
  line: string;
  lineNl: string;
  mode: Mode;
  /** fwd / turn left / turn right instead of the four arrows */
  turning: boolean;
  /** the x2 and x3 tiles are on offer */
  repeat: boolean;
  /** how many boxes the row has; 0 where there is no row */
  slots: number;
  /** the age the level is pitched at, a product decision, shown nowhere but here */
  years: number;
  /** which way the rover faces on the lander */
  heading: Dir;
  /**
   * The field, one string a row: `.` sand, `#` rock, `o` crater, `~` dune, `L` the lander, where
   * the rover starts and has to end, `a`..`c` a stone on sand.
   */
  map: string[];
}

export interface Field {
  w: number;
  h: number;
  ground: Ground[][];
  lander: { x: number; y: number };
  stones: Array<{ x: number; y: number; colour: string }>;
}

export function fieldOf(level: Level): Field {
  const h = level.map.length, w = level.map[0].length;
  const ground: Ground[][] = [];
  let lander = { x: 0, y: 0 };
  const found: Array<{ ch: string; x: number; y: number }> = [];
  for (let y = 0; y < h; y++) {
    const row: Ground[] = [];
    for (let x = 0; x < w; x++) {
      const ch = level.map[y][x] ?? '.';
      if (ch === '#') row.push('rock');
      else if (ch === 'o') row.push('crater');
      else if (ch === '~') row.push('dune');
      else if (ch === 'L') { row.push('lander'); lander = { x, y }; }
      else {
        row.push('sand');
        if (ch >= 'a' && ch <= 'c') found.push({ ch, x, y });
      }
    }
    ground.push(row);
  }
  found.sort((p, q) => p.ch.localeCompare(q.ch));
  const stones = found.map(s => ({ x: s.x, y: s.y, colour: STONE_COLOURS[s.ch.charCodeAt(0) - 97] }));
  return { w, h, ground, lander, stones };
}

export const blocked = (f: Field, x: number, y: number): boolean =>
  x < 0 || y < 0 || x >= f.w || y >= f.h || (f.ground[y][x] !== 'sand' && f.ground[y][x] !== 'lander');

// ---------------------------------------------------------------- the rover

export interface Rover { x: number; y: number; heading: Dir; got: boolean[] }

export const startRover = (level: Level, f: Field = fieldOf(level)): Rover =>
  ({ x: f.lander.x, y: f.lander.y, heading: level.heading, got: f.stones.map(() => false) });

export const isHome = (f: Field, r: Rover): boolean => r.x === f.lander.x && r.y === f.lander.y && r.got.every(Boolean);

export interface MoveResult {
  rover: Rover;
  bumped: boolean;
  /** the stone picked up by this move, or -1 */
  picked: number;
  /** the rover is home with every stone */
  done: boolean;
}

/** One square in `dir`, turning to face it first. A blocked square is a bump: the rover stays. */
export function move(f: Field, r: Rover, dir: Dir): MoveResult {
  const nx = r.x + DX[dir], ny = r.y + DY[dir];
  if (blocked(f, nx, ny)) {
    const rover = { ...r, heading: dir, got: r.got.slice() };
    return { rover, bumped: true, picked: -1, done: false };
  }
  const got = r.got.slice();
  const picked = f.stones.findIndex((s, i) => !got[i] && s.x === nx && s.y === ny);
  if (picked >= 0) got[picked] = true;
  const rover: Rover = { x: nx, y: ny, heading: dir, got };
  return { rover, bumped: false, picked, done: isHome(f, rover) };
}

export const turn = (r: Rover, by: 1 | -1): Rover =>
  ({ ...r, heading: (((r.heading + by) % 4) + 4) % 4 as Dir, got: r.got.slice() });

/** What one non-repeat tile does to the rover. */
export function apply(f: Field, r: Rover, t: Tile): MoveResult {
  if (t === 'turnL') return { rover: turn(r, -1), bumped: false, picked: -1, done: false };
  if (t === 'turnR') return { rover: turn(r, 1), bumped: false, picked: -1, done: false };
  if (t === 'fwd') return move(f, r, r.heading);
  return move(f, r, dirOfArrow(t));
}

// ---------------------------------------------------------------- running a row

export interface RunStep {
  /** the tile that made this step, and the repeat tile in front of it if there is one */
  tile: number;
  rep: number;
  kind: 'move' | 'turn' | 'bump';
  x: number;
  y: number;
  heading: Dir;
  picked: number;
}

export interface RunResult {
  steps: RunStep[];
  /** the tile the rover bumped on, or -1 */
  bumpAt: number;
  done: boolean;
  rover: Rover;
}

/**
 * Run a row from the lander, one tile after the other, the way the play button does.
 *
 * A repeat tile does the tile after it two or three times; a repeat with nothing after it, or
 * with another repeat after it, does nothing (it is a harmless tile, not an error). The run stops
 * at the first bump, and it stops as soon as the rover is home with every stone: tiles left over
 * after that cost nothing, because the drive already did what it was for.
 */
export function run(level: Level, program: Tile[], f: Field = fieldOf(level)): RunResult {
  let r = startRover(level, f);
  const steps: RunStep[] = [];
  let i = 0;
  while (i < program.length) {
    let rep = -1, n = 1, at = i;
    if (isRepeat(program[i])) {
      if (i + 1 >= program.length || isRepeat(program[i + 1])) { i++; continue; }
      rep = i; n = repeatCount(program[i]); at = i + 1;
    }
    for (let k = 0; k < n; k++) {
      const res = apply(f, r, program[at]);
      r = res.rover;
      const kind = res.bumped ? 'bump' : program[at] === 'turnL' || program[at] === 'turnR' ? 'turn' : 'move';
      steps.push({ tile: at, rep, kind, x: r.x, y: r.y, heading: r.heading, picked: res.picked });
      if (res.bumped) return { steps, bumpAt: at, done: false, rover: r };
      if (res.done) return { steps, bumpAt: -1, done: true, rover: r };
    }
    i = at + 1;
  }
  return { steps, bumpAt: -1, done: false, rover: r };
}

// ---------------------------------------------------------------- the search

const keyOf = (r: Rover, turning: boolean): string =>
  `${r.x},${r.y},${turning ? r.heading : 0},${r.got.map(g => (g ? 1 : 0)).join('')}`;

/**
 * The shortest row that brings the rover home with every stone, from `from`, with the tiles the
 * level offers, in no more than `room` boxes; null when there is none.
 *
 * A breadth-first search over (square, heading, stones) by boxes used. A plain tile costs one box;
 * a repeat costs two (the repeat and its tile) and is only taken if none of its steps bumps. The
 * heading only counts where the tiles are turns: with the four arrows the rover turns by itself.
 */
export function searchFrom(level: Level, from: Rover, room: number, opts: { repeat?: boolean; f?: Field } = {}): Tile[] | null {
  const f = opts.f ?? fieldOf(level);
  if (isHome(f, from)) return [];
  const ops = level.turning ? TURNS : ARROWS;
  const reps: Tile[] = (opts.repeat ?? level.repeat) ? ['x2', 'x3'] : [];
  const seen = new Map<string, number>();
  seen.set(keyOf(from, level.turning), 0);
  // buckets by cost, because a repeat costs two
  const buckets: Array<Array<{ r: Rover; path: Tile[] }>> = [[{ r: from, path: [] }]];
  for (let cost = 0; cost <= room; cost++) {
    const here = buckets[cost] ?? [];
    for (const node of here) {
      if ((seen.get(keyOf(node.r, level.turning)) ?? Infinity) < cost) continue;
      for (const op of ops) {
        for (const rep of [null, ...reps] as Array<Tile | null>) {
          const n = rep ? repeatCount(rep) : 1;
          const c = cost + (rep ? 2 : 1);
          if (c > room) continue;
          let r = node.r, ok = true, done = false;
          for (let k = 0; k < n && ok && !done; k++) {
            const res = apply(f, r, op);
            if (res.bumped) ok = false;
            r = res.rover;
            done = res.done;
          }
          // a repeat that is cut short by coming home is still a fine row, but never a shorter one
          if (!ok) continue;
          const path = rep ? [...node.path, rep, op] : [...node.path, op];
          if (done) return path;
          const key = keyOf(r, level.turning);
          if ((seen.get(key) ?? Infinity) <= c) continue;
          seen.set(key, c);
          (buckets[c] ??= []).push({ r, path });
        }
      }
    }
  }
  return null;
}

/** The shortest row for the whole level within its boxes (or any length, for a level without a row). */
export function solve(level: Level, opts: { repeat?: boolean; room?: number } = {}): Tile[] | null {
  const f = fieldOf(level);
  const room = opts.room ?? (level.mode === 'program' ? level.slots : 99);
  return searchFrom(level, startRover(level, f), room, { repeat: opts.repeat, f });
}

/** For the arrow buttons and the finger: which way the next square of a shortest drive is. */
export function nextDir(level: Level, r: Rover): Dir | null {
  const f = fieldOf(level);
  const path = searchFrom({ ...level, turning: false, repeat: false }, r, 99, { repeat: false, f });
  return path && path.length ? dirOfArrow(path[0]) : null;
}

export type Hint =
  | { kind: 'add'; tile: Tile }
  | { kind: 'remove'; index: number }
  | { kind: 'play' };

/**
 * What the helping hand shows for a row, once a child is stuck.
 *
 * The longest start of the row that still leads somewhere is kept: if the whole row does, the hand
 * points at the tile that comes next (or at play, when the row is already right); if not, it
 * points at the first tile that has to go. Deterministic, so the same row always gets the same
 * hint, and it never suggests a tile the level does not offer.
 */
export function programHint(level: Level, program: Tile[]): Hint | null {
  const f = fieldOf(level);
  for (let k = program.length; k >= 0; k--) {
    const prefix = program.slice(0, k);
    const rest = completion(level, prefix, f);
    if (!rest) continue;
    if (k === program.length) return rest.length === 0 ? { kind: 'play' } : { kind: 'add', tile: rest[0] };
    return { kind: 'remove', index: k };
  }
  return null;
}

/** The tiles that finish a row which starts with `prefix`, within the level's boxes; null if none. */
export function completion(level: Level, prefix: Tile[], f: Field = fieldOf(level)): Tile[] | null {
  const room = level.slots - prefix.length;
  if (room < 0) return null;
  const last = prefix[prefix.length - 1];
  // a row that ends in a repeat: the next tile is repeated, so try each one that way
  if (last && isRepeat(last) && !(prefix.length >= 2 && isRepeat(prefix[prefix.length - 2]))) {
    const head = run(level, prefix.slice(0, -1), f);
    if (head.bumpAt >= 0 || head.done) return null;
    const ops = level.turning ? TURNS : ARROWS;
    let best: Tile[] | null = null;
    for (const op of ops) {
      if (room < 1) break;
      let r = head.rover, ok = true, done = false;
      for (let k = 0; k < repeatCount(last) && ok && !done; k++) {
        const res = apply(f, r, op);
        ok = !res.bumped; r = res.rover; done = res.done;
      }
      if (!ok) continue;
      const tail = done ? [] : searchFrom(level, r, room - 1, { f });
      if (tail && (!best || tail.length + 1 < best.length)) best = [op, ...tail];
    }
    return best;
  }
  const head = run(level, prefix, f);
  if (head.bumpAt >= 0) return null;
  if (head.done) return [];
  return searchFrom(level, head.rover, room, { f });
}

// ---------------------------------------------------------------- stars

/**
 * Stars, a product decision and not research: with the arrow buttons, how many bumps on the way
 * (none is three stars); with a row, how many runs ended in a bump. A run that simply stopped short
 * costs nothing, because trying the first half of a row is a sensible way to plan the rest.
 */
export function starsFor(level: Level, bumps: number, bumpedRuns: number): number {
  const n = level.mode === 'step' ? bumps : bumpedRuns;
  if (n === 0) return 3;
  if (n <= (level.mode === 'step' ? 2 : 1)) return 2;
  return 1;
}

// ---------------------------------------------------------------- numbers, and where each comes from

/** Seconds per tile while a row runs: slow enough to follow with a finger, a product decision. */
export const STEP_SECS = 0.5;
/** Seconds the rover takes over one square under a finger or an arrow button. A look, not a rule. */
export const DRIVE_SECS = 0.22;

// ---------------------------------------------------------------- the levels

/**
 * The simple shape, for three and under: drag the rover to the stone and back. Three small fields,
 * played one after the other, no stars and nothing written to the save.
 */
export const SIMPLE_LEVELS: Level[] = [
  {
    id: 101, name: 'Drive', nameNl: 'Rijden', line: 'Drive the rover to the stone, and back.', lineNl: 'Rijd naar de steen en weer terug.',
    mode: 'drag', turning: false, repeat: false, slots: 0, years: 3, heading: 1,
    map: [
      '...#',
      'L..a',
      '....',
    ],
  },
  {
    id: 102, name: 'Drive', nameNl: 'Rijden', line: 'Drive the rover to the stone, and back.', lineNl: 'Rijd naar de steen en weer terug.',
    mode: 'drag', turning: false, repeat: false, slots: 0, years: 3, heading: 2,
    map: [
      '.L..',
      '.o..',
      '...#',
      'a...',
    ],
  },
  {
    id: 103, name: 'Drive', nameNl: 'Rijden', line: 'Drive the rover to the stones, and back.', lineNl: 'Rijd naar de stenen en weer terug.',
    mode: 'drag', turning: false, repeat: false, slots: 0, years: 3, heading: 1,
    map: [
      '....',
      '.a#.',
      '..L.',
      '.o.b',
    ],
  },
];

export const LEVELS: Level[] = [
  {
    id: 1, name: 'Step by step', nameNl: 'Stap voor stap', line: 'Tap an arrow and the rover takes a step.', lineNl: 'Tik op een pijl en de rover zet een stap.',
    mode: 'step', turning: false, repeat: false, slots: 0, years: 4, heading: 1,
    map: [
      '.....',
      '.L.#.',
      '...a.',
      '.o...',
      '.....',
    ],
  },
  {
    id: 2, name: 'The maze', nameNl: 'Het doolhof', line: 'Find the way to both stones and home.', lineNl: 'Zoek de weg naar beide stenen en naar huis.',
    mode: 'step', turning: false, repeat: false, slots: 0, years: 4, heading: 1,
    map: [
      'L..#.',
      '.#.a.',
      '.#o..',
      'b..~.',
      '..#..',
    ],
  },
  {
    id: 3, name: 'Plan ahead', nameNl: 'Vooruit denken', line: 'Lay the arrows in the row, then press play.', lineNl: 'Leg de pijlen in de rij en druk op start.',
    mode: 'program', turning: false, repeat: false, slots: 6, years: 5, heading: 1,
    map: [
      '.....',
      'L.a..',
      '.....',
    ],
  },
  {
    id: 4, name: 'Around the rock', nameNl: 'Om de rots', line: 'Which way around the rock?', lineNl: 'Langs welke kant om de rots?',
    mode: 'program', turning: false, repeat: false, slots: 5, years: 5, heading: 1,
    map: [
      '.....',
      '.L#..',
      '..a..',
      '.....',
    ],
  },
  {
    id: 5, name: 'Two stones', nameNl: 'Twee stenen', line: 'Both stones, then home.', lineNl: 'Twee stenen, en dan naar huis.',
    mode: 'program', turning: false, repeat: false, slots: 9, years: 6, heading: 1,
    map: [
      '.a...',
      '.L.#.',
      '...b.',
      '.....',
    ],
  },
  {
    id: 6, name: 'Just enough', nameNl: 'Precies genoeg', line: 'Just enough boxes. Find the short way.', lineNl: 'Precies genoeg vakjes. Zoek de korte weg.',
    mode: 'program', turning: false, repeat: false, slots: 10, years: 6, heading: 1,
    map: [
      '.a.#.',
      '.o...',
      '.L.b.',
      '.....',
    ],
  },
  {
    id: 7, name: 'Twice, three times', nameNl: 'Twee keer, drie keer', line: 'The x2 and x3 tiles do the next arrow again.', lineNl: 'Met x2 en x3 doet de rover de volgende pijl vaker.',
    mode: 'program', turning: false, repeat: true, slots: 8, years: 7, heading: 1,
    map: [
      '......',
      'L....a',
      '.~..o.',
    ],
  },
  {
    id: 8, name: 'Long way around', nameNl: 'De lange weg', line: 'Far away. Use the repeat tiles.', lineNl: 'Ver weg. Gebruik de herhaal-tegels.',
    mode: 'program', turning: false, repeat: true, slots: 8, years: 7, heading: 1,
    map: [
      '.~.....',
      'a..L..b',
      '..o..#.',
    ],
  },
  {
    id: 9, name: 'Turn and drive', nameNl: 'Draaien en rijden', line: 'Now the rover turns itself. Watch where its front is.', lineNl: 'Nu draait de rover zelf. Kijk waar zijn voorkant is.',
    mode: 'program', turning: true, repeat: false, slots: 10, years: 8, heading: 1,
    map: [
      '.....',
      'L#...',
      '.a...',
    ],
  },
  {
    id: 10, name: 'Mission', nameNl: 'De missie', line: 'Turning and repeating, two stones.', lineNl: 'Draaien en herhalen, twee stenen.',
    mode: 'program', turning: true, repeat: true, slots: 12, years: 8, heading: 1,
    map: [
      '.#...#.',
      'b..L..a',
      '..o.~..',
    ],
  },
];

/** The rows of a level's palette: what may be laid in the row. */
export function paletteOf(level: Level): Tile[] {
  if (level.mode !== 'program') return [];
  return [...(level.turning ? TURNS : ARROWS), ...(level.repeat ? (['x2', 'x3'] as Tile[]) : [])];
}

/** On a locked card: which one to finish first. Only for whoever reads Suri's bubble. */
export function lockedLine(index: number, nl: boolean): string {
  return nl ? `Eerst niveau ${index} afmaken, dan gaat deze open.` : `Finish level ${index} first, then this one opens.`;
}
