/**
 * Every sound effect that may be played from a recording instead of being synthesised.
 *
 * Until 2026-09-23 every sound in Suri was made in code. The owner asked for real sound effects
 * from ElevenLabs, for every game, and this is the list: one row per effect, keyed `game.method`
 * after the sfx object it replaces. `scripts/sfx.mjs` reads the prompts and renders the files;
 * `src/platform/samples.ts` reads the rest and plays them. The synthesised version stays in the
 * code underneath and is what plays whenever a recording is missing or not yet decoded, so nothing
 * here can make a game go silent.
 *
 * Left out on purpose, and still synthesised: Klankhuis' chimes, count-in and drum, which are
 * notes on a clock and have to be exactly in tune and in time; the engines and hums that run
 * continuously and follow the game (Moonshot's engine, Stroomkring's motor, Cloudhopper's
 * aircraft); and anything that is a switch rather than a sound.
 *
 * The house sound, for every prompt: soft, warm, wooden and rounded, for small children - no harsh
 * buzzers, nothing that startles. A mistake is a shrug, never a punishment (see the comments in the
 * sfx files, which say the same thing about the synthesised versions).
 */

export interface SfxRow {
  /** what ElevenLabs is asked for */
  prompt: string;
  /** how long the generation is, in seconds (the API's floor is half a second) */
  secs: number;
  /** how much of it is played, from the first sound onwards; shorter than `secs` for taps */
  max: number;
  /** semitones higher per step, for an effect that climbs with a streak or a count */
  step?: number;
  /** the least time between two plays, in ms, for effects fired many times a second */
  gap?: number;
  /** relative loudness, 1 is the house level */
  gain?: number;
  /** a background that runs on its own and repeats, rather than a one-shot */
  loop?: boolean;
}

const SOFT_CALL = 'soft, warm, gentle, for a calm children\'s game, clean studio recording, no music, no other sounds';
const SOFT = 'soft, warm, gentle, for a calm children\'s game, clean studio recording, no music, no voice';
const tap = (what = 'a small soft wooden tap, like a fingertip on a wooden toy'): SfxRow =>
  ({ prompt: `${what}, very short, ${SOFT}`, secs: 0.5, max: 0.18, gain: 0.7 });
const done = (what: string): SfxRow => ({ prompt: `${what}, ${SOFT}`, secs: 2.5, max: 2.5 });
const right = (what = 'a bright soft wooden marimba double note going up, a small happy success'): SfxRow =>
  ({ prompt: `${what}, ${SOFT}`, secs: 0.8, max: 0.7, step: 1 });
const wrong = (what = 'two soft low wooden knocks, a gentle shrug, not a buzzer, friendly'): SfxRow =>
  ({ prompt: `${what}, ${SOFT}`, secs: 0.6, max: 0.5, gain: 0.8 });

export const SFX: Record<string, SfxRow> = {
  // ---- Wereldatlas
  'atlas.tap': tap('a fingertip tapping lightly on a thick paper map lying on a table'),
  'atlas.lift': { prompt: `a small wooden puzzle piece being lifted off a wooden table, ${SOFT}`, secs: 0.5, max: 0.3 },
  'atlas.snap': { prompt: `a wooden jigsaw puzzle piece clicking neatly into place, satisfying, ${SOFT}`, secs: 0.6, max: 0.45, step: 1 },
  'atlas.miss': wrong('a soft rustle of a paper map being put back, a gentle shrug, friendly'),
  'atlas.slide': { prompt: `a wooden puzzle piece sliding softly across a wooden table, ${SOFT}`, secs: 0.6, max: 0.5 },
  'atlas.flood': { prompt: `water gently rushing in over a low dyke and spreading out, a small wave, ${SOFT}`, secs: 2, max: 2 },
  'atlas.drain': { prompt: `water gently draining away and gurgling out, ${SOFT}`, secs: 1.5, max: 1.5 },
  'atlas.complete': done('a warm little celebration: soft wooden chimes rising, finishing a map puzzle'),

  // ---- Stroomkring
  'circuit.clunk': { prompt: `a small electronic component set down firmly on a wooden workbench, ${SOFT}`, secs: 0.5, max: 0.3 },
  'circuit.tap': tap('a soft click of a small plastic electronics part being touched'),
  'circuit.blocked': wrong('a soft muted plastic bump, cannot go there, gentle'),
  'circuit.click': { prompt: `a small toggle switch flicking over with a crisp click, ${SOFT}`, secs: 0.5, max: 0.15 },
  'circuit.draw': { prompt: `a tiny soft click of a wire being laid down, ${SOFT}`, secs: 0.5, max: 0.08, gap: 60, gain: 0.5, step: 0.3 },
  'circuit.glow': { prompt: `a small light bulb switching on with a soft warm electric hum rising, ${SOFT}`, secs: 1, max: 0.8 },
  'circuit.blow': { prompt: `a tiny fuse popping with a small soft snap and a fizz, not scary, ${SOFT}`, secs: 0.8, max: 0.6 },
  'circuit.crackle': { prompt: `a short soft electric crackle and sizzle along a wire, not scary, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.7 },
  'circuit.flat': { prompt: `a toy battery running down, a soft electric hum sliding down in pitch and stopping, ${SOFT}`, secs: 1.2, max: 1 },
  'circuit.solved': done('a cheerful soft electronic chime, a circuit working, a small success'),
  'circuit.hush': { prompt: `a soft whoosh of everything going quiet, ${SOFT}`, secs: 0.6, max: 0.4, gain: 0.6 },

  // ---- Klokkijken
  'clock.tick': { prompt: `a single small clock tick, ${SOFT}`, secs: 0.5, max: 0.06, gap: 45, gain: 0.5 },
  'clock.tock': { prompt: `a single deeper wooden clock tock, ${SOFT}`, secs: 0.5, max: 0.12, gain: 0.7 },
  'clock.tap': tap('one soft tick of an old wooden clock'),
  'clock.pick': { prompt: `a small wooden clock gear clicking one notch, ${SOFT}`, secs: 0.5, max: 0.18, gain: 0.8 },
  'clock.right': right('a warm little two note chime of a wooden cuckoo clock, going up, a small happy success'),
  'clock.wrong': wrong('two soft low wooden clock tocks, a gentle not quite, friendly'),
  'clock.complete': done('a soft small clock chiming the hour, warm and gentle, three chimes'),

  // Het jaar rond: the week train, the year wheel, and what each season sounds like outside
  'seasons.tap': tap('a single dry autumn leaf being touched, a tiny soft rustle'),
  'seasons.pick': { prompt: `picking up a small acorn from a bed of leaves, a soft rustle and click, ${SOFT}`, secs: 0.5, max: 0.25, gain: 0.8 },
  'seasons.right': right('a soft bright two note birdsong going up, a small happy success'),
  'seasons.wrong': wrong('a soft short puff of wind through leaves, a gentle not yet, friendly'),
  'seasons.complete': done('a warm little celebration of four soft chimes, one for each season'),
  'seasons.turn': { prompt: `a single soft ratchet click of a wooden wheel turning one notch, ${SOFT}`, secs: 0.5, max: 0.1, gap: 90, gain: 0.55 },
  'seasons.wagon': { prompt: `a small toy train, one soft toot of its whistle and a gentle clack of the wheels, ${SOFT}`, secs: 0.8, max: 0.6 },
  'seasons.leaves': { prompt: `a gust of wind rustling dry autumn leaves, a few leaves falling, ${SOFT}`, secs: 1.5, max: 1.3, gain: 0.5 },
  'seasons.snow': { prompt: `quiet winter hush, soft wind and snowflakes, a very gentle crunch of snow, ${SOFT}`, secs: 1.5, max: 1.3, gain: 0.45 },
  'seasons.bird': { prompt: `a single blackbird singing a short sweet phrase in a spring garden, ${SOFT}`, secs: 1.2, max: 1.1, gain: 0.5 },

  // ---- Opgraving
  'dig.brush': { prompt: `a soft bristle brush sweeping sand off a rock, one short stroke, ${SOFT}`, secs: 0.5, max: 0.2, gap: 90, gain: 0.6 },
  'dig.chisel': { prompt: `a small metal chisel tapping stone once, a light tink, ${SOFT}`, secs: 0.5, max: 0.15, gap: 120, gain: 0.7 },
  'dig.hammer': { prompt: `a small rock hammer knocking on stone once, a dull thud, ${SOFT}`, secs: 0.5, max: 0.2, gap: 150, gain: 0.8 },
  'dig.scribe': { prompt: `a fine metal pick scratching stone, one short scratch, ${SOFT}`, secs: 0.5, max: 0.12, gap: 70, gain: 0.5 },
  'dig.crack': { prompt: `an old dry bone cracking, a short crack, an oops moment but not gross, ${SOFT}`, secs: 0.6, max: 0.4 },
  'dig.uncover': { prompt: `a small magical twinkle, discovering a piece of fossil, ${SOFT}`, secs: 0.6, max: 0.5 },
  'dig.correct': right('a bright soft marimba arpeggio going up, right answer'),
  'dig.wrong': wrong('two soft dull taps on rock, nothing there, a gentle shrug'),
  'dig.complete': done('a warm triumphant little fanfare on soft marimba, a whole dinosaur skeleton found'),
  'dig.tired': { prompt: `a soft sleepy descending tone, the sun going down, ${SOFT}`, secs: 1, max: 0.8 },
  'dig.tap': tap('a small soft tap of a wooden brush handle on sandstone'),

  // ---- Letterbos
  'letters.lift': { prompt: `a small wooden letter tile being picked up off a wooden rack, ${SOFT}`, secs: 0.5, max: 0.25 },
  'letters.land': { prompt: `a wooden letter tile set down neatly into a slot, a soft clack, ${SOFT}`, secs: 0.5, max: 0.25 },
  'letters.bounce': { prompt: `a wooden tile bouncing softly back, a gentle boing, ${SOFT}`, secs: 0.5, max: 0.4, gain: 0.8 },
  'letters.tap': tap('a fingertip tapping a small wooden letter tile in a forest, soft and woody'),
  'letters.word': right('a bright soft wooden three note rising chime, a word completed'),
  'letters.chop': { prompt: `a small wooden block being split in two with a soft chop, ${SOFT}`, secs: 0.5, max: 0.25 },
  'letters.complete': done('a warm little celebration of soft chimes and birdsong in a forest'),

  // ---- Marktdag
  'market.drop': { prompt: `a piece of fruit dropped softly into a wicker basket, ${SOFT}`, secs: 0.5, max: 0.3, step: 0.5 },
  'market.take': { prompt: `a piece of fruit lifted out of a wicker basket, ${SOFT}`, secs: 0.5, max: 0.3 },
  'market.bell': { prompt: `a small brass shop counter bell, one ding, ${SOFT}`, secs: 1, max: 0.9 },
  'market.coins': { prompt: `a few coins dropped into a hand, a soft jingle, ${SOFT}`, secs: 0.8, max: 0.6 },
  'market.happy': { prompt: `a short soft happy musical flourish, a satisfied customer, ${SOFT}`, secs: 0.8, max: 0.7 },
  'market.puzzled': { prompt: `a short soft questioning musical wobble, hmm, ${SOFT}`, secs: 0.6, max: 0.5 },
  'market.leaves': { prompt: `soft footsteps walking away on cobblestones, ${SOFT}`, secs: 1, max: 0.8, gain: 0.7 },
  'market.arrives': { prompt: `soft footsteps arriving on cobblestones and a tiny door chime, ${SOFT}`, secs: 1, max: 0.9, gain: 0.7 },
  'market.complete': done('a warm cheerful little market celebration, soft bells and chimes'),
  'market.fail': wrong('a soft descending two note wooden sound, never mind, gentle'),
  'market.tap': tap('a soft tap on a woven wicker basket'),

  // ---- Watermolen
  'mill.dig': { prompt: `a small spade digging into wet soil once, ${SOFT}`, secs: 0.5, max: 0.25, gap: 80, gain: 0.7 },
  'mill.blocked': wrong('a soft thud of a spade hitting a stone, gentle'),
  'mill.creak': { prompt: `a slow wooden water wheel creaking once as it turns, ${SOFT}`, secs: 1, max: 0.9, gain: 0.6 },
  'mill.fieldFull': { prompt: `a soft happy water splash and a little rising chime, a field watered, ${SOFT}`, secs: 1, max: 0.9 },
  'mill.wheelDone': { prompt: `a wooden water mill turning happily with a warm chime, ${SOFT}`, secs: 1.5, max: 1.4 },
  'mill.flood': { prompt: `water spilling over and splashing too much, a small oops, ${SOFT}`, secs: 1.2, max: 1 },
  'mill.spring': { prompt: `a small spring of water bubbling up out of the ground, ${SOFT}`, secs: 1.2, max: 1 },
  'mill.complete': done('a warm celebration by a river, soft chimes and a happy splash'),
  'mill.dry': { prompt: `a soft dry sad descending tone, water drying up, gentle, ${SOFT}`, secs: 1, max: 0.8 },
  'mill.tap': tap('a fingertip touching the surface of still water, a tiny soft blip'),

  // ---- Moonshot
  'moonshot.clunk': { prompt: `a metal rocket part clicking firmly onto another part, ${SOFT}`, secs: 0.5, max: 0.3 },
  'moonshot.tap': tap('a soft muted tap on a small metal panel of a toy rocket'),
  'moonshot.blocked': wrong('a soft muted metallic bump, it does not fit, gentle'),
  'moonshot.tick': { prompt: `a single soft countdown beep, ${SOFT}`, secs: 0.5, max: 0.15, gain: 0.6 },
  'moonshot.ignite': { prompt: `a toy rocket engine igniting with a warm rumbling whoosh, exciting but not loud, ${SOFT}`, secs: 2, max: 1.8 },
  'moonshot.stage': { prompt: `a rocket stage separating with a soft clunk and a puff of air, ${SOFT}`, secs: 0.8, max: 0.7 },
  'moonshot.burnout': { prompt: `a rocket engine sputtering out softly and going quiet, ${SOFT}`, secs: 1.2, max: 1 },
  'moonshot.land': { prompt: `a gentle soft landing thump and a small whoosh settling, ${SOFT}`, secs: 1, max: 0.9 },
  'moonshot.record': done('a bright triumphant little space fanfare with sparkles, a new record'),

  // ---- Nachtwacht
  'nightwatch.hold': { prompt: `a tiny soft twinkle of a star being touched, ${SOFT}`, secs: 0.5, max: 0.35, gain: 0.7 },
  'nightwatch.line': { prompt: `a soft glassy chime, a line drawn between two stars, ${SOFT}`, secs: 0.6, max: 0.5, step: 1 },
  'nightwatch.lock': { prompt: `a soft sparkling chime settling into place, ${SOFT}`, secs: 0.6, max: 0.5, step: 1 },
  'nightwatch.turn': { prompt: `a slow soft airy whoosh like the night sky turning, ${SOFT}`, secs: 1.5, max: 1.3, gain: 0.7 },
  'nightwatch.undo': { prompt: `a tiny soft reversed twinkle, taking something back, ${SOFT}`, secs: 0.5, max: 0.35, gain: 0.7 },
  'nightwatch.show': { prompt: `a soft shimmering reveal of stars lighting up, ${SOFT}`, secs: 1.2, max: 1 },
  'nightwatch.solved': done('a soft magical glockenspiel sparkle, a constellation completed'),
  'nightwatch.wrong': wrong('a soft falling glassy note, a gentle miss, not a buzzer'),
  'nightwatch.peek': { prompt: `a soft curious shimmer, taking a second look, ${SOFT}`, secs: 0.8, max: 0.6 },
  'nightwatch.tap': tap('a tiny soft glass chime, like touching a star in the night sky'),
  'nightwatch.complete': done('a dreamy warm celebration under the night sky, soft chimes'),

  // ---- Rekenrijk
  'numbers.bead': { prompt: `a wooden abacus bead sliding and clicking against the next one, ${SOFT}`, secs: 0.5, max: 0.15, gap: 50, gain: 0.7 },
  'numbers.lift': { prompt: `a small wooden block being picked up off a table, ${SOFT}`, secs: 0.5, max: 0.25 },
  'numbers.drop': { prompt: `an apple set down softly into a wooden crate, ${SOFT}`, secs: 0.5, max: 0.3, step: 0.5 },
  'numbers.hop': { prompt: `a small wooden peg hopping once along a board, a soft boop, ${SOFT}`, secs: 0.5, max: 0.2, step: 0.3, gap: 60 },
  'numbers.tenFull': { prompt: `a soft satisfying chime, a box of ten filled up, ${SOFT}`, secs: 0.8, max: 0.7 },
  'numbers.tap': tap('a single wooden abacus bead clicking softly'),
  'numbers.pick': { prompt: `a wooden bead sliding along a wire and stopping, ${SOFT}`, secs: 0.5, max: 0.25, gain: 0.8 },
  'numbers.right': right('a soft wooden xylophone two notes going up with a tiny sparkle, a small happy success'),
  'numbers.wrong': wrong('two soft low wooden abacus beads clacking together, a gentle try again'),
  'numbers.complete': done('a warm cheerful little celebration on soft marimba, sums finished'),

  // ---- Planetarium
  'orbit.pick': { prompt: `a soft airy space whoosh, a planet picked up, ${SOFT}`, secs: 0.5, max: 0.35 },
  'orbit.place': { prompt: `a soft glassy space chime, a planet placed in orbit, ${SOFT}`, secs: 0.6, max: 0.5, step: 1 },
  'orbit.wrong': wrong('a soft wobbly descending space tone, try again, gentle'),
  'orbit.roundDone': done('a soft shimmering cosmic celebration, all the planets in order'),
  'orbit.tab': tap('a soft click, turning a page'),
  'orbit.turn': { prompt: `a soft airy whoosh, turning to the next planet, ${SOFT}`, secs: 0.6, max: 0.5, gain: 0.7 },
  'orbit.moon': { prompt: `a tiny soft space twinkle, a moon appearing, ${SOFT}`, secs: 0.6, max: 0.5 },
  'orbit.tap': tap('a soft round low pop in space, like touching a floating bubble'),

  // ---- Stuifzwam
  'puffball.place': { prompt: `a soft squishy mushroom being set down on moss, ${SOFT}`, secs: 0.5, max: 0.3 },
  'puffball.tick': { prompt: `a tiny soft rising bloop of something swelling up, ${SOFT}`, secs: 0.5, max: 0.15, step: 1, gain: 0.6 },
  'puffball.pop': { prompt: `a soft puffball mushroom popping with a gentle poof of spores, funny, not loud, ${SOFT}`, secs: 0.8, max: 0.6 },
  'puffball.pot': { prompt: `a small clay pot breaking with a soft crack, ${SOFT}`, secs: 0.6, max: 0.5 },
  'puffball.pickup': { prompt: `a soft sparkly pickup chime, finding something good, ${SOFT}`, secs: 0.6, max: 0.5 },
  'puffball.knocked': { prompt: `a soft cartoon bonk and a little dizzy wobble, funny, ${SOFT}`, secs: 0.8, max: 0.6 },
  'puffball.mole': { prompt: `a little mole popping out of the ground with soft digging, cute, ${SOFT}`, secs: 0.8, max: 0.6 },
  'puffball.step': { prompt: `a tiny soft footstep on moss, ${SOFT}`, secs: 0.5, max: 0.12, gap: 90, gain: 0.5 },
  'puffball.tap': tap('a tiny soft puff of air from a small mushroom'),
  'puffball.blocked': wrong('a soft muted bump into a tree stump, gentle'),
  'puffball.complete': done('a warm happy forest celebration, soft chimes and birdsong'),
  'puffball.fail': wrong('a soft descending woodwind tone, oh well, gentle'),

  // ---- Klankhuis: only the interface, never the notes
  'rhythm.uiTap': tap('a small dry wooden knock, not a musical note'),
  'rhythm.cheer': right('a bright soft rising chime, well played'),
  'rhythm.nudge': wrong('two soft low wooden notes a step apart, a shrug'),
  'rhythm.fanfare': done('soft chimes running up a scale, a little celebration'),

  // ---- Getijdenpoel
  'tidepool.pick': { prompt: `a small wet sea creature picked up out of water, a soft drip, ${SOFT}`, secs: 0.5, max: 0.3 },
  'tidepool.right': { prompt: `a clean soft water plop into a rock pool, ${SOFT}`, secs: 0.5, max: 0.35, step: 1 },
  'tidepool.wrong': wrong('a soft dull splash, the wrong pool, gentle'),
  'tidepool.missed': { prompt: `a small wave washing up the shore softly, ${SOFT}`, secs: 1, max: 0.9, gain: 0.7 },
  'tidepool.switchRule': { prompt: `three soft rising bubbly chimes, something has changed, ${SOFT}`, secs: 1, max: 0.9 },
  'tidepool.shellLost': { prompt: `a small shell rolling away into the sea with a soft splash, ${SOFT}`, secs: 0.8, max: 0.6 },
  'tidepool.complete': done('a warm happy seaside celebration, soft chimes and gentle waves'),
  'tidepool.fail': wrong('a soft descending bubbly tone, the tide went out, gentle'),
  'tidepool.tap': tap('a small soft splash of a finger dipping into a rock pool'),

  // ---- everywhere: the front page, the round buttons, the parent screen, the Animal Book
  'ui.tap': tap('one small soft round water droplet falling into a calm pond, a tiny natural plip'),
  'ui.open': { prompt: `a soft friendly pop with a tiny rising whoosh, opening something, ${SOFT}`, secs: 0.5, max: 0.35 },
  'ui.home': { prompt: `a soft warm descending two note wooden chime, going home, ${SOFT}`, secs: 0.6, max: 0.5 },
  'ui.back': { prompt: `a soft short reversed whoosh, going back one step, ${SOFT}`, secs: 0.5, max: 0.25, gain: 0.8 },
  'ui.toggle': { prompt: `a small soft switch click, like a light switch on a toy, ${SOFT}`, secs: 0.5, max: 0.12, gain: 0.8 },
  'ui.key': { prompt: `a single soft wooden keyboard key press, ${SOFT}`, secs: 0.5, max: 0.08, gap: 40, gain: 0.6 },
  'ui.page': { prompt: `a single page of a thick book being turned, soft paper, ${SOFT}`, secs: 0.6, max: 0.45 },
  'ui.surprise': { prompt: `a short magical sparkle and shimmer, a surprise, ${SOFT}`, secs: 0.8, max: 0.7 },
  'ui.stepper': { prompt: `a tiny soft ratchet click, one notch, ${SOFT}`, secs: 0.5, max: 0.1, gain: 0.7 },

  // ---- De grote reis: in a rocket from the sun to the edge
  'reis.go': { prompt: `a friendly rocket lifting off, a warm rumble rising into a whoosh, exciting but not loud, ${SOFT}`, secs: 2.5, max: 2.3 },
  'reis.arrive': { prompt: `a soft glassy space chime, arriving at a planet, ${SOFT}`, secs: 1, max: 0.9 },
  'reis.more': { prompt: `a soft curious twinkle, there is more to tell, ${SOFT}`, secs: 0.6, max: 0.5 },
  'reis.on': { prompt: `a rocket engine starting again with a soft whoosh, moving on, ${SOFT}`, secs: 1.2, max: 1 },
  'reis.index': tap('a soft glassy space blip, opening a star map'),
  'reis.done': done('a warm dreamy celebration in space, soft chimes, the journey is complete'),
  'reis.bed': { prompt: `a calm steady low hum of a spaceship travelling through space, gentle, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.35 },

  // ---- De diepzee: in a submarine from the waves to the deepest place there is
  'diepzee.go': { prompt: `a small submarine hatch closing and diving under water with a splash and bubbles, ${SOFT}`, secs: 2.5, max: 2.3 },
  'diepzee.arrive': { prompt: `a soft submarine sonar ping under water, arriving somewhere, ${SOFT}`, secs: 1.2, max: 1.1 },
  'diepzee.more': { prompt: `a few soft bubbles rising, there is more to see, ${SOFT}`, secs: 0.6, max: 0.5 },
  'diepzee.on': { prompt: `a small submarine propeller starting again under water, soft bubbles, ${SOFT}`, secs: 1.2, max: 1 },
  'diepzee.index': tap('a soft bubble pop under water, opening a map'),
  'diepzee.done': done('a warm gentle celebration under the sea, soft chimes and bubbles'),
  // ---- Suri en de reuzentand: the story journey
  'tand.brush': { prompt: `a soft brush sweeping dry sand off something, ${SOFT}`, secs: 0.5, max: 0.3, gap: 110, gain: 0.6 },
  'tand.shine': { prompt: `a soft magical sparkle, a treasure found, ${SOFT}`, secs: 1.2, max: 1 },
  'tand.lever': { prompt: `a heavy metal lever being pulled down with a clunk, then a machine starting, ${SOFT}`, secs: 1.5, max: 1.3 },
  'tand.arrive': { prompt: `a drilling machine slowing down and stopping with a soft hiss, ${SOFT}`, secs: 1.5, max: 1.3 },
  'tand.step': { prompt: `one very heavy dinosaur footstep, a deep thud on earth, the ground shaking a little, not scary, ${SOFT}`, secs: 1, max: 0.8, gap: 250 },
  'tand.roar': { prompt: `a deep rumbling dinosaur growl far away, impressive but not frightening for small children, ${SOFT}`, secs: 2, max: 1.8 },
  'tand.sniff': { prompt: `a large animal sniffing the air loudly through its nose, ${SOFT}`, secs: 1, max: 0.8, gap: 700 },
  'tand.trumpet': { prompt: `a woolly mammoth trumpeting softly in the distance, ${SOFT}`, secs: 1.5, max: 1.3 },
  'tand.splash': { prompt: `a huge sea creature swishing past under water, a deep whoosh and bubbles, ${SOFT}`, secs: 1.5, max: 1.3 },
  'tand.munch': { prompt: `a big plant eating dinosaur munching crunchy leaves, funny, ${SOFT}`, secs: 1, max: 0.9 },
  'tand.wrong': wrong('a soft two note wooden shrug, that does not fit, friendly'),
  'tand.match': done('a warm magical click and sparkle, two pieces fitting together perfectly'),
  'tand.pick': tap('a soft pick up sound of a small hard object'),
  'tand.done': done('a warm gentle story ending, soft chimes and a happy flourish'),
  'tand.gardenBed': { prompt: `a quiet garden in the afternoon, birds singing softly, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'tand.drillBed': { prompt: `the steady low rumble of a drilling machine boring through rock, heard inside a small cabin, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'tand.windBed': { prompt: `cold ice age wind blowing over snow, soft and steady, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'tand.seaBed': { prompt: `calm deep underwater ambience in a warm sea, soft bubbles, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'tand.forestBed': { prompt: `a warm prehistoric forest, insects buzzing softly, distant strange bird calls, leaves rustling, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },

  // ---- Suri en het lichtje in de diepte: the second story journey
  'lichtje.spotted': { prompt: `a soft curious electronic blip on a ship's monitor, two gentle notes, ${SOFT}`, secs: 0.8, max: 0.7 },
  'lichtje.splash': { prompt: `a small submarine slipping under the waves, a soft splash and then bubbles rising, ${SOFT}`, secs: 2, max: 1.8 },
  'lichtje.swish': { prompt: `a school of small fish darting away under water, a quick soft swirl of bubbles, ${SOFT}`, secs: 0.8, max: 0.6 },
  'lichtje.clicks': { prompt: `a sperm whale clicking far away under water, a slow series of deep hollow clicks, ${SOFT}`, secs: 2, max: 1.8 },
  'lichtje.lamp': { prompt: `a heavy switch turning submarine floodlights on with a soft click and a low electric hum, ${SOFT}`, secs: 0.8, max: 0.6 },
  'lichtje.reveal': { prompt: `a soft mysterious magical shimmer under water, something wonderful discovered, ${SOFT}`, secs: 1.5, max: 1.3 },
  'lichtje.arrive': { prompt: `a small submarine breaking the surface with a soft splash, waves lapping, ${SOFT}`, secs: 1.5, max: 1.3 },
  'lichtje.done': done('a warm gentle story ending under the stars, soft chimes and a happy flourish'),
  'lichtje.surfaceBed': { prompt: `calm evening sea, small waves lapping against the hull of a ship, a soft breeze, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'lichtje.reefBed': { prompt: `bright shallow underwater ambience on a coral reef, soft bubbles and gentle crackling of the reef, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'lichtje.deepBed': { prompt: `the deep sea in total darkness, a very low calm hum of water pressure, far away soft creaks, peaceful not scary, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'lichtje.motorBed': { prompt: `the soft steady whirr of a small submarine's electric propellers heard from inside, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },

  // ---- Suri en de verloren satelliet: the space story
  'satelliet.spotted': { prompt: `a small satellite's faint radio blip found on a screen, two soft rising notes, ${SOFT}`, secs: 0.8, max: 0.7 },
  'satelliet.hatch': { prompt: `a heavy spacecraft hatch swinging shut and locking with a soft clunk and a hiss of air, ${SOFT}`, secs: 1.2, max: 1 },
  'satelliet.ignite': { prompt: `rocket engines lighting far below a capsule, a deep soft rumble swelling up, heard from inside, ${SOFT}`, secs: 2.5, max: 2.2 },
  'satelliet.separate': { prompt: `a rocket stage coming loose with a muffled thud and a short metallic clank felt through the capsule, ${SOFT}`, secs: 1, max: 0.8 },
  'satelliet.boost': { prompt: `a spacecraft engine pushing harder, a smooth rising whoosh heard from inside the cabin, ${SOFT}`, secs: 1.5, max: 1.3 },
  'satelliet.radio': { prompt: `a short crackle of a space radio followed by two friendly beeps from mission control, ${SOFT}`, secs: 1, max: 0.8 },
  'satelliet.thrusters': { prompt: `small spacecraft thrusters puffing in short soft bursts, heard from inside, ${SOFT}`, secs: 1.2, max: 1 },
  'satelliet.whir': { prompt: `a robot arm motor whirring smoothly as it reaches out, ${SOFT}`, secs: 0.8, max: 0.6 },
  'satelliet.grab': { prompt: `a robot claw closing gently around a small metal tube, a soft click and a happy blip, ${SOFT}`, secs: 0.8, max: 0.6 },
  'satelliet.bump': { prompt: `a chunk of ice softly bumping against a spacecraft hull, a muffled knock with a little crunch of frost, ${SOFT}`, secs: 0.8, max: 0.6 },
  'satelliet.caught': { prompt: `a small lost satellite answering again, a cheerful little sequence of electronic beeps, ${SOFT}`, secs: 1, max: 0.9 },
  'satelliet.chutes': { prompt: `three big parachutes opening above a capsule with a soft deep whump and fabric filling with air, ${SOFT}`, secs: 1.5, max: 1.3 },
  'satelliet.splash': { prompt: `a space capsule splashing down gently into the sea, a big soft splash and water settling, ${SOFT}`, secs: 1.5, max: 1.3 },
  'satelliet.done': done('a warm hopeful ending after a long journey home, soft chimes rising and a happy little flourish'),
  'satelliet.padBed': { prompt: `early morning at a rocket launch pad by the coast, soft sea breeze, a few distant birds, a faint hum of pumps, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'satelliet.engineBed': { prompt: `the deep steady rumble of rocket engines heard from inside a capsule, powerful but soft, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'satelliet.cabinBed': { prompt: `the quiet inside of a spacecraft cabin, a gentle steady hum of fans and electronics, peaceful, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },
  'satelliet.marsBed': { prompt: `thin gentle wind on the surface of Mars, a soft low whisper of dust, very calm, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'satelliet.seaBed': { prompt: `a calm sea at sunrise, small waves lapping against a floating capsule, a soft breeze, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },

  // ---- Suri heeft buikpijn: the body story
  'buikpijn.shrink': { prompt: `a soft magical shimmer going down in pitch, something becoming very tiny, ${SOFT}`, secs: 1.2, max: 1 },
  'buikpijn.grow': { prompt: `a soft magical shimmer going up in pitch, something growing big again, ${SOFT}`, secs: 1.2, max: 1 },
  'buikpijn.chew': { prompt: `one crisp bite into a fresh apple, heard close up, ${SOFT}`, secs: 0.6, max: 0.5 },
  'buikpijn.swallow': { prompt: `a gentle gulp of swallowing, soft and a little funny, ${SOFT}`, secs: 0.8, max: 0.6 },
  'buikpijn.squeeze': { prompt: `a soft wet squelch of a muscle squeezing, gentle and cosy, ${SOFT}`, secs: 0.8, max: 0.6 },
  'buikpijn.splash': { prompt: `a small soft plop into thick liquid, a little splash and a bubble, ${SOFT}`, secs: 1, max: 0.8 },
  'buikpijn.knead': { prompt: `a friendly tummy gurgle, soft bubbling and rumbling, ${SOFT}`, secs: 1, max: 0.8 },
  'buikpijn.found': { prompt: `two soft low notes that say uh-oh, found something that should not be there, gentle not scary, ${SOFT}`, secs: 0.8, max: 0.7 },
  'buikpijn.dive': { prompt: `a soft whoosh of sliding into a flowing stream, gentle, ${SOFT}`, secs: 1, max: 0.8 },
  'buikpijn.gulp': { prompt: `a tiny soft cartoon gulp and pop, a blob swallowing something small, ${SOFT}`, secs: 0.6, max: 0.5 },
  'buikpijn.done': done('a warm cosy ending on a sunny morning, soft chimes and a happy little flourish'),
  'buikpijn.roomBed': { prompt: `a quiet child's bedroom at night, a soft distant clock ticking slowly, calm, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },
  'buikpijn.mouthBed': { prompt: `the soft wet cosy ambience inside a mouth, gentle breathing and a little saliva, not gross, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },
  'buikpijn.bellyBed': { prompt: `the inside of a tummy, soft gentle gurgles and a far away slow heartbeat, cosy and calm, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'buikpijn.bloodBed': { prompt: `inside a blood vessel, a soft steady heartbeat with a gentle whoosh of flowing blood, calm, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'buikpijn.morningBed': { prompt: `a bright calm morning in a child's bedroom, birds singing softly outside the window, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },

  // ---- Suri en de fietstocht: the traffic story
  'verkeer.helmet': { prompt: `a small plastic click of a bicycle helmet buckle closing, ${SOFT}`, secs: 0.6, max: 0.4 },
  'verkeer.bell': { prompt: `a bright friendly bicycle bell, two quick rings, tring tring, ${SOFT}`, secs: 1.2, max: 1 },
  'verkeer.pedal': tap('a soft bicycle chain tick and a pedal turning, one gentle click'),
  'verkeer.carPass': { prompt: `a small quiet car driving past on a street, a soft whoosh from left to right, ${SOFT}`, secs: 2.5, max: 2.2, gain: 0.7 },
  'verkeer.carStop': { prompt: `a small quiet car slowing down and stopping, a soft hush of tyres and one gentle brake sigh, ${SOFT}`, secs: 2, max: 1.8, gain: 0.7 },
  'verkeer.lightClick': tap('a traffic light switching over, one soft mechanical click'),
  'verkeer.green': { prompt: `a gentle two note chime going up, a friendly signal that it is fine to go, ${SOFT}`, secs: 0.9, max: 0.8 },
  'verkeer.found': right('a bright soft wooden marimba double note going up, finding something you looked for'),
  'verkeer.arrive': { prompt: `a bicycle rolling to a stop on a garden path, a soft tyre crunch and a brake squeak, ${SOFT}`, secs: 1.5, max: 1.3 },
  'verkeer.door': { prompt: `a wooden front door opening, a soft creak and a cheerful little greeting chime, ${SOFT}`, secs: 1.5, max: 1.3 },
  'verkeer.done': done('a warm cosy ending at grandma\'s house, soft chimes and a happy little flourish'),
  'verkeer.homeBed': { prompt: `a quiet sunny morning in front of a house, a few birds singing softly far away, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },
  'verkeer.streetBed': { prompt: `a calm quiet residential street in the daytime, distant birds and very faint far away traffic, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },
  'verkeer.pathBed': { prompt: `cycling along a cycle path on a breezy day, soft wind, leaves rustling and birds, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },
  'verkeer.omaBed': { prompt: `a cosy village garden in the afternoon, soft birdsong and a faint wind chime, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },

  // ---- Suri en het donker: the story about being scared at bedtime
  'donker.sit': { prompt: `a soft warm low two-note hum, like a gentle hug, someone sitting down next to you, ${SOFT}`, secs: 1.2, max: 1 },
  'donker.found': { prompt: `two soft rising notes that say aha, found it, calm and friendly, ${SOFT}`, secs: 0.8, max: 0.7 },
  'donker.lamp': { prompt: `a small soft click of a bedside lamp switch, then a faint warm glow hum, ${SOFT}`, secs: 0.8, max: 0.6 },
  'donker.creak': { prompt: `one slow soft creak of an old wooden window frame moving in the wind, gentle, not scary, ${SOFT}`, secs: 1.5, max: 1.3 },
  'donker.close': { prompt: `a wooden window sliding shut with a soft thud and a small latch click, then quiet, ${SOFT}`, secs: 1, max: 0.9 },
  'donker.breathIn': { prompt: `one slow calm breath in through the nose, soft and airy, a child's bedroom, ${SOFT}`, secs: 3.5, max: 3.5 },
  'donker.breathOut': { prompt: `one slow calm breath out, soft and airy, relaxing, ${SOFT}`, secs: 4.5, max: 4.5 },
  'donker.glow': { prompt: `a small night light switching on with a soft click and a warm gentle chime, cosy, ${SOFT}`, secs: 1.2, max: 1 },
  'donker.goodnight': done('a soft lullaby-like set of chimes settling down, a music box winding to a gentle stop, goodnight'),
  'donker.roomBed': { prompt: `a quiet child's bedroom at night, a very soft distant clock ticking slowly and a faint hush of air, calm, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },
  'donker.windBed': { prompt: `a soft gentle wind outside a window at night with a faint slow creak now and then, calm not scary, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },
  'donker.cosyBed': { prompt: `a cosy quiet bedroom with a night light on, very soft warm room tone and a faint slow music box, sleepy, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.25 },

  // ---- Kiekeboe
  'kiekeboe.tap': tap('a soft wooden tap on a toy picture book'),
  'kiekeboe.open': { prompt: `a soft rustle of leaves and a small gentle creak, a hiding place being opened, ${SOFT}`, secs: 0.8, max: 0.6 },
  'kiekeboe.close': { prompt: `a soft padded thump, something being closed gently, ${SOFT}`, secs: 0.5, max: 0.3, gain: 0.8 },
  'kiekeboe.complete': done('a warm little celebration: soft wooden chimes rising, a game of hide and seek finished'),
  'kiekeboe.cow': { prompt: `a friendly cow mooing once, gentle and not too loud, ${SOFT_CALL}`, secs: 2, max: 1.6 },
  'kiekeboe.cat': { prompt: `a friendly cat meowing once, small and gentle, ${SOFT_CALL}`, secs: 1.2, max: 1 },
  'kiekeboe.dog': { prompt: `a friendly small dog barking twice, soft and playful, ${SOFT_CALL}`, secs: 1.2, max: 1 },
  'kiekeboe.duck': { prompt: `a duck quacking twice, soft and funny, ${SOFT_CALL}`, secs: 1.2, max: 1 },
  'kiekeboe.sheep': { prompt: `a sheep bleating once, soft and wobbly, ${SOFT_CALL}`, secs: 1.5, max: 1.3 },
  'kiekeboe.frog': { prompt: `a small frog croaking three times, soft and round, ${SOFT_CALL}`, secs: 1.2, max: 1 },
  'kiekeboe.owl': { prompt: `an owl hooting softly twice, calm and warm, ${SOFT_CALL}`, secs: 1.8, max: 1.5 },
  'kiekeboe.pig': { prompt: `a friendly pig oinking twice, soft and snuffly, ${SOFT_CALL}`, secs: 1.2, max: 1 },

  // ---- Vingerverf
  'vingerverf.tap': tap('a small soft wooden tap, like a fingertip on a wooden toy'),
  'vingerverf.pot': { prompt: `a fingertip dipping into thick soft paint with a tiny wet squelch, ${SOFT}`, secs: 0.5, max: 0.3, gain: 0.8 },
  'vingerverf.swish': { prompt: `a soft wet paintbrush swish across paper, very short, ${SOFT}`, secs: 0.6, max: 0.35, gap: 380, gain: 0.5 },
  'vingerverf.empty': { prompt: `a dry paintbrush scratching softly on paper, once, ${SOFT}`, secs: 0.6, max: 0.4, gain: 0.6 },
  'vingerverf.wipe': { prompt: `a big sheet of paper being slid away across a wooden table, ${SOFT}`, secs: 1, max: 0.7 },
  'vingerverf.done': done('a soft warm marimba and glockenspiel flourish, a gentle small celebration'),

  // ---- Rijmbos
  'rijmbos.tap': tap('a soft wooden tap on a picture card laid on moss'),
  'rijmbos.right': right('a bright soft wooden marimba double note going up, with a light rustle of leaves'),
  'rijmbos.wrong': wrong('two soft low wooden knocks, a gentle shrug, not a buzzer, friendly'),
  'rijmbos.cheer': { prompt: `a small happy woodland flourish, a few soft birdsong notes and a light leaf rustle, ${SOFT}`, secs: 1.5, max: 1.3 },
  'rijmbos.complete': done('a warm little celebration: soft wooden chimes rising, finishing a round in a forest'),

  // ---- Trommelkring
  'trommel.boem': { prompt: `a single deep warm hand-drum bass hit, round and soft, like the low tone of a djembe, ${SOFT}`, secs: 1, max: 0.8, gap: 60 },
  'trommel.tik': { prompt: `a single high light hand-drum slap near the rim, short and clean, like the high tone of a djembe, ${SOFT}`, secs: 0.5, max: 0.3, gap: 60 },
  'trommel.tap': tap('a soft knock on the wooden frame of a drum'),
  'trommel.right': right('two warm soft marimba notes going up, a small contented answer'),
  'trommel.complete': done('a gentle quiet drum roll that settles into three warm soft marimba notes going up, a calm ending by a campfire'),

  // ---- Liedjesmaker
  'liedje.tap': tap(),
  'liedje.drop': tap('a small soft wooden block set down on a wooden shelf'),
  'liedje.lift': { prompt: `a small wooden toy being lifted and popped off a shelf, ${SOFT}`, secs: 0.5, max: 0.3 },
  'liedje.done': done('a gentle little music box phrase ending on a warm closing note, a cosy goodnight'),

  // ---- Knikkerbaan
  'knikkerbaan.tap': tap(),
  'knikkerbaan.pick': tap('a small wooden plank being lifted off a wooden tray'),
  'knikkerbaan.place': { prompt: `a wooden plank set down onto a wooden pegboard, one soft knock, ${SOFT}`, secs: 0.6, max: 0.35 },
  'knikkerbaan.remove': { prompt: `a wooden plank sliding back into a wooden tray, ${SOFT}`, secs: 0.6, max: 0.4 },
  'knikkerbaan.turn': { prompt: `a tiny wooden click, like a small wooden ratchet turning one notch, very short, ${SOFT}`, secs: 0.5, max: 0.12, gap: 60, gain: 0.7 },
  'knikkerbaan.go': { prompt: `a glass marble starting to roll on a wooden board, ${SOFT}`, secs: 1.2, max: 0.9 },
  'knikkerbaan.bonk': { prompt: `a glass marble tapping a wooden peg, a single soft click, very short, ${SOFT}`, secs: 0.5, max: 0.15, gap: 90, gain: 0.6 },
  'knikkerbaan.landed': { prompt: `a glass marble dropping into a small ceramic cup with one bright soft plink, ${SOFT}`, secs: 1.2, max: 1.0 },
  'knikkerbaan.shrug': wrong('a glass marble rolling off a wooden plank and two soft low wooden knocks, a gentle shrug, not a buzzer'),
  'knikkerbaan.jingle': done('a short happy wooden xylophone run going up, ending on a bright note'),

  // ---- Schaduwspel
  'schaduw.grab': tap('a finger resting on a small wooden turntable, a faint wooden creak'),
  'schaduw.turn': { prompt: `a very small soft wooden ratchet tick of a toy turntable passing a notch, very short, ${SOFT}`, secs: 0.5, max: 0.12, gap: 110, gain: 0.5 },
  'schaduw.click': { prompt: `a soft wooden click like a puzzle piece fitting into place, followed by one warm little chime, ${SOFT}`, secs: 1, max: 0.9 },
  'schaduw.hint': { prompt: `one soft questioning marimba note going gently up, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
  'schaduw.complete': done('a warm soft celebration of marimba and a small wooden music box, a lamp being switched on gently'),
  'schaduw.tap': tap('a small soft wooden tap, like a fingertip on a wooden toy'),

  // ---- Postbode Suri
  'postbode.tap': tap('a fingertip tapping lightly on a wooden front door'),
  'postbode.knock': { prompt: `two soft wooden knocks on a door, a gentle shrug, friendly, ${SOFT}`, secs: 0.6, max: 0.5, gain: 0.8 },
  'postbode.slot': { prompt: `a letter dropping through a brass letterbox flap with a small clack, ${SOFT}`, secs: 0.8, max: 0.7 },
  'postbode.door': { prompt: `a wooden front door opening with a soft creak and a tiny cheerful jingle, ${SOFT}`, secs: 1.5, max: 1.2 },
  'postbode.bell': { prompt: `a soft two-tone doorbell, ding dong, ${SOFT}`, secs: 1.5, max: 1.2 },
  'postbode.right': right('a bright soft wooden marimba double note going up, a small happy success'),
  'postbode.complete': done('a warm gentle marimba and glockenspiel flourish, a small celebration'),
  // ---- Patroontrein
  'patroon.tap': tap('a light tap on a wooden toy tray'),
  'patroon.pick': { prompt: `a small wooden toy block being picked up from a table, a soft light clack, ${SOFT}`, secs: 0.5, max: 0.3 },
  'patroon.click': { prompt: `a small wooden block clicking into place in a toy train wagon, a satisfying soft click, ${SOFT}`, secs: 0.5, max: 0.35 },
  'patroon.back': { prompt: `a small wooden block bouncing softly back on a table, two gentle padded knocks, friendly and calm, ${SOFT}`, secs: 0.6, max: 0.5, gain: 0.7 },
  'patroon.toot': { prompt: `a small toy steam train whistle, two friendly toots, then a soft chuff as it pulls away, ${SOFT}`, secs: 2.0, max: 1.8 },
  'patroon.chug': { prompt: `a small toy steam train rolling in slowly, soft chuff chuff chuff on wooden rails, gentle, ${SOFT}`, secs: 1.5, max: 1.4, gain: 0.7 },
  'patroon.complete': done('a warm gentle glockenspiel and marimba flourish rising, a little train arriving at its station'),
'opruimen.tap': tap('a soft wooden tap on a toy box'),
'opruimen.pick': { prompt: `a small soft toy lifted off a wooden floor, a light rustle and knock, ${SOFT}`, secs: 0.5, max: 0.3 },
'opruimen.drop': { prompt: `a soft toy dropping into a wooden toy box with a gentle thud and a small bounce, ${SOFT}`, secs: 0.6, max: 0.45 },
'opruimen.nope': wrong('two soft low wooden wobbles, a toy box gently shaking its head, friendly'),
'opruimen.sparkle': { prompt: `a soft shimmer of tiny glass chimes, a room tidied up, ${SOFT}`, secs: 1.2, max: 1.1 },
'opruimen.complete': done('a warm gentle marimba and glockenspiel flourish, a playroom all tidy'),
  // ---- Stippen verbinden
  'stippen.tap': tap('a soft wooden tap on a toy'),
  'stippen.join': { prompt: `one small soft wooden pop, a bead clicking gently into place, ${SOFT}`, secs: 0.5, max: 0.2, gain: 0.7 },
  'stippen.wobble': { prompt: `a very soft rubbery boing, a small shy wobble, ${SOFT}`, secs: 0.5, max: 0.3, gain: 0.6 },
  'stippen.close': { prompt: `a soft pencil line sweeping quickly across paper, ${SOFT}`, secs: 0.6, max: 0.5 },
  'stippen.fill': { prompt: `a warm bright shimmer, colour spreading, a soft glockenspiel glissando rising, ${SOFT}`, secs: 1.0, max: 0.9 },
  'stippen.alive': { prompt: `a gentle friendly whoosh with a tiny sparkle, a drawing coming to life, ${SOFT}`, secs: 1.0, max: 0.9 },
  'stippen.complete': done('a warm calm little flourish, soft marimba notes rising and settling, a picture book closing'),
  'toren.tap': tap('a light tap on a wooden toy box'),
  'toren.pick': { prompt: `a wooden toy block lifted out of a box, a soft knock, ${SOFT}`, secs: 0.5, max: 0.3 },
  'toren.clack': { prompt: `a wooden toy block set down on another wooden block, one soft hollow clack, ${SOFT}`, secs: 0.5, max: 0.35 },
  'toren.creak': { prompt: `a stack of wooden toy blocks starting to lean, a short soft wooden creak, ${SOFT}`, secs: 0.7, max: 0.6 },
  'toren.tumble': { prompt: `a few wooden toy blocks tumbling softly onto grass, gentle and playful, ${SOFT}`, secs: 1.2, max: 1.0 },
  'toren.splash': { prompt: `a small wooden block dropping into a stream, a soft little splash, ${SOFT}`, secs: 0.8, max: 0.7 },
  'toren.bell': { prompt: `one small clear bell, a single gentle ding, ${SOFT}`, secs: 1.0, max: 0.9 },
  'toren.clap': { prompt: `a small child's hands clapping a few times, warm and happy, ${SOFT}`, secs: 1.2, max: 1.0 },
  'toren.quack': { prompt: `one soft friendly duck quack, ${SOFT}`, secs: 0.5, max: 0.4 },
  'toren.complete': done('a warm gentle marimba and glockenspiel flourish, a tower built'),
  // ---- Doolhof
  'doolhof.tap': tap('a soft wooden tap on a toy'),
  'doolhof.step': { prompt: `one tiny soft footstep of a small animal on sand, ${SOFT}`, secs: 0.5, max: 0.15, gain: 0.6 },
  'doolhof.bump': { prompt: `a very soft padded bump against a cushion, ${SOFT}`, secs: 0.5, max: 0.25, gain: 0.7 },
  'doolhof.pick': { prompt: `a small bright glass chime, picking up a sweet, ${SOFT}`, secs: 0.6, max: 0.5 },
  'doolhof.key': { prompt: `a small bunch of keys jingling once, light and bright, ${SOFT}`, secs: 0.7, max: 0.6 },
  'doolhof.door': { prompt: `a small wooden door creaking open gently, friendly, ${SOFT}`, secs: 0.9, max: 0.8 },
  'doolhof.complete': done('a warm little celebration: soft marimba notes rising, a small animal arriving home'),
  'spiegel.tap': tap('a light tap on a wooden toy tray'),
  'spiegel.pick': { prompt: `a small glass paint pot being picked up from a table, a soft clink, ${SOFT}`, secs: 0.5, max: 0.35 },
  'spiegel.dab': { prompt: `a soft wet dab of a paintbrush on paper, short and gentle, ${SOFT}`, secs: 0.5, max: 0.3 },
  'spiegel.hint': { prompt: `a soft warm hum, a gentle glow appearing, friendly and calm, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
  'spiegel.brush': { prompt: `a soft paintbrush stroke on paper, a light swish, ${SOFT}`, secs: 0.5, max: 0.3, gain: 0.7 },
  'spiegel.flap': { prompt: `the soft fluttering of butterfly wings taking off, light and airy, ${SOFT}`, secs: 1.5, max: 1.2 },
  'spiegel.complete': done('a warm gentle glockenspiel flourish rising, a butterfly flying away into the sky'),
  // ---- Schuifpuzzel
  'schuif.tap': tap('a soft wooden tap on a toy puzzle box'),
  'schuif.slide': { prompt: `a small wooden tile sliding one step in a wooden sliding puzzle tray, short and smooth, ${SOFT}`, secs: 0.5, max: 0.25 },
  'schuif.stuck': { prompt: `a very soft muffled wooden knock, a toy tile that does not move, ${SOFT}`, secs: 0.5, max: 0.2, gain: 0.6 },
  'schuif.shuffle': { prompt: `a quick soft rattle of small wooden tiles being shuffled in a tray, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
  'schuif.eye': { prompt: `a soft airy shimmer, a picture appearing for a moment, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
  'schuif.marks': { prompt: `a tiny soft wooden tick, ${SOFT}`, secs: 0.5, max: 0.15 },
  'schuif.drop': { prompt: `a wooden puzzle tile dropping into place with a small satisfying click, ${SOFT}`, secs: 0.5, max: 0.35 },
  'schuif.complete': done('a warm little celebration: soft wooden chimes rising, a sliding puzzle finished'),
  'weegschaal.tap': tap('a light tap on a wooden toy tray'),
  'weegschaal.pick': { prompt: `a small wooden toy block lifted off a table, a soft knock, ${SOFT}`, secs: 0.5, max: 0.3 },
  'weegschaal.thunk': { prompt: `a small wooden block set down on a brass pan of a toy balance, a soft metallic thunk, ${SOFT}`, secs: 0.5, max: 0.35 },
  'weegschaal.creak': { prompt: `the wooden beam of a toy balance scale tipping over, a short soft creak, ${SOFT}`, secs: 0.7, max: 0.6 },
  'weegschaal.pin': { prompt: `a small wooden peg pulled out of a hole, a light pop, ${SOFT}`, secs: 0.5, max: 0.3 },
  'weegschaal.bell': { prompt: `one small clear brass bell, a single gentle ding, ${SOFT}`, secs: 1.0, max: 0.9 },
  'weegschaal.wobble': { prompt: `a soft wooden wobble, gentle and friendly, ${SOFT}`, secs: 0.7, max: 0.6, gain: 0.8 },
  'weegschaal.complete': done('a warm gentle marimba and glockenspiel flourish, everything weighed'),
  'memory.tap': tap('a light tap on a cardboard card on a table'),
  'memory.flip': { prompt: `one small cardboard playing card flipped over on a felt table, a soft quick flick, ${SOFT}`, secs: 0.5, max: 0.3 },
  'memory.back': { prompt: `two small cardboard cards turned softly face down on felt, gentle and calm, ${SOFT}`, secs: 0.5, max: 0.45, gain: 0.8 },
  'memory.pair': { prompt: `a happy little two-note chirp, like a small friendly animal calling, cartoon, ${SOFT}`, secs: 0.7, max: 0.6 },
  'memory.away': { prompt: `a soft airy whoosh of two cards sliding up across a table, ${SOFT}`, secs: 0.5, max: 0.45 },
  'memory.complete': done('a warm gentle marimba and glockenspiel flourish, every pair found'),
  // ---- Legpuzzel
  'legpuzzel.tap': tap('a soft wooden tap on a toy puzzle box'),
  'legpuzzel.pick': { prompt: `a light cardboard jigsaw piece being picked up off a wooden table, a soft brush, ${SOFT}`, secs: 0.5, max: 0.3 },
  'legpuzzel.back': { prompt: `a cardboard jigsaw piece sliding softly across a wooden table, ${SOFT}`, secs: 0.6, max: 0.4, gain: 0.8 },
  'legpuzzel.snap': { prompt: `a small satisfying click of a cardboard jigsaw piece fitting into place, dry and crisp, ${SOFT}`, secs: 0.5, max: 0.3 },
  'legpuzzel.turn': { prompt: `a quick soft swish of a small card being turned on a table, ${SOFT}`, secs: 0.5, max: 0.25 },
  'legpuzzel.eye': { prompt: `a soft airy shimmer, a picture appearing for a moment, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
  'legpuzzel.complete': done('a warm little celebration: soft wooden chimes rising, a jigsaw puzzle finished'),
  'legpuzzel.meadow': { prompt: `a friendly cow mooing once, gentle and not too loud, ${SOFT_CALL}`, secs: 2, max: 1.6 },
  'legpuzzel.farm': { prompt: `a friendly pig oinking twice and a hen clucking softly, ${SOFT_CALL}`, secs: 1.6, max: 1.4 },
  'legpuzzel.sea': { prompt: `soft underwater bubbles rising, round and gentle, ${SOFT}`, secs: 1.6, max: 1.4 },
  'legpuzzel.city': { prompt: `a small toy steam train whistle tooting twice, then soft chugging, ${SOFT}`, secs: 2, max: 1.8 },
  'legpuzzel.savanna': { prompt: `a friendly baby elephant trumpeting once, soft and not loud, ${SOFT_CALL}`, secs: 1.6, max: 1.4 },
  'legpuzzel.winter': { prompt: `soft sleigh bells jingling briefly, ${SOFT}`, secs: 1.6, max: 1.4 },
  'legpuzzel.dino': { prompt: `a gentle deep rumble of a cartoon volcano and a soft friendly puff, ${SOFT}`, secs: 1.8, max: 1.6 },
  'legpuzzel.space': { prompt: `a toy rocket taking off, a soft rising whoosh, ${SOFT}`, secs: 2.4, max: 2.2 },
  'vormpuzzel.pick': tap('a small wooden puzzle piece lifted off a wooden table, a soft knock'),
  'vormpuzzel.turn': { prompt: `a very short soft wooden tick, a wooden shape turned a little on a table, ${SOFT}`, secs: 0.5, max: 0.15, gain: 0.6 },
  'vormpuzzel.flip': { prompt: `a short soft swish of a small wooden shape being flipped over, ${SOFT}`, secs: 0.6, max: 0.35, gain: 0.7 },
  'vormpuzzel.snap': { prompt: `a soft wooden click of a puzzle piece dropping into its place, followed by one tiny warm chime, ${SOFT}`, secs: 0.8, max: 0.7 },
  'vormpuzzel.back': { prompt: `a soft wooden slide, a small wooden shape sliding gently across a table, ${SOFT}`, secs: 0.6, max: 0.4, gain: 0.6 },
  'vormpuzzel.hint': { prompt: `one soft questioning marimba note going gently up, ${SOFT}`, secs: 0.8, max: 0.6, gain: 0.8 },
  'vormpuzzel.alive': { prompt: `a short happy little marimba phrase, a picture coming to life, ${SOFT}`, secs: 1.5, max: 1.3 },
  'vormpuzzel.complete': done('a warm soft celebration of marimba and wooden blocks, a puzzle finished'),
  'vormpuzzel.tap': tap('a small soft wooden tap, like a fingertip on a wooden toy'),
  'kralen.tap': tap('a light tap on a wooden toy tray'),
  'kralen.pick': { prompt: `a few small wooden beads rattling softly in a bowl as one is picked up, ${SOFT}`, secs: 0.5, max: 0.4 },
  'kralen.click': { prompt: `one wooden bead sliding down a cord and clicking softly against another bead, ${SOFT}`, secs: 0.5, max: 0.35 },
  'kralen.wobble': { prompt: `a soft wooden wobble, a bead rocking and rolling back into a bowl, gentle and friendly, ${SOFT}`, secs: 0.7, max: 0.6, gain: 0.8 },
  'kralen.close': { prompt: `a cord being pulled shut through a row of wooden beads, a soft rattle ending in a little knot, ${SOFT}`, secs: 1.2, max: 1 },
  'kralen.complete': done('a warm gentle marimba and glockenspiel flourish, a necklace finished'),
  // ---- Marsrover
  'marsrover.tap': tap('a soft plastic tap on a toy control panel'),
  'marsrover.place': { prompt: `a small wooden tile clicking into a slot in a wooden tray, ${SOFT}`, secs: 0.5, max: 0.25, step: 1 },
  'marsrover.remove': { prompt: `a small wooden tile lifted out of a wooden tray, a soft pop, ${SOFT}`, secs: 0.5, max: 0.25, gain: 0.8 },
  'marsrover.drive': { prompt: `a tiny toy rover driving one short step over sand, a soft electric whirr and crunch of small wheels, ${SOFT}`, secs: 0.6, max: 0.35, gap: 120, gain: 0.7 },
  'marsrover.turn': { prompt: `a tiny toy robot turning on the spot, a short soft rising servo whirr, ${SOFT}`, secs: 0.5, max: 0.3, gap: 120, gain: 0.7 },
  'marsrover.bump': wrong('a toy rover gently bumping into a soft rock, a padded thump and a little wobble, friendly, not a crash'),
  'marsrover.pick': right('a small bright crystal chime, a shiny stone being picked up'),
  'marsrover.go': { prompt: `a friendly little toy robot starting up, two soft rising beeps, ${SOFT}`, secs: 0.6, max: 0.5 },
  'marsrover.complete': done('a warm little celebration: a soft puff of dust settling and gentle chimes rising, a toy rover home on its lander'),


  // ---- Van cel tot mens
  'evo.arrive': { prompt: `a soft warm two note chime, arriving somewhere new, ${SOFT}`, secs: 0.8, max: 0.7 },
  'evo.divide': { prompt: `a soft wet bubbly pop, a tiny living cell splitting in two, ${SOFT}`, secs: 0.6, max: 0.5 },
  'evo.stick': { prompt: `a soft squishy sound of little jelly balls pressing together, ${SOFT}`, secs: 0.6, max: 0.5 },
  'evo.xray': { prompt: `a soft futuristic scanner hum switching on, an x-ray machine, ${SOFT}`, secs: 0.8, max: 0.6 },
  'evo.bite': { prompt: `a small fish snapping its jaws shut under water, a quick soft snap, ${SOFT}`, secs: 0.5, max: 0.3 },
  'evo.hatch': { prompt: `a small egg shell cracking open and a tiny reptile peeping, ${SOFT}`, secs: 1, max: 0.9 },
  'evo.sniff': { prompt: `a tiny animal sniffing quickly, little nose twitching sniffs, ${SOFT}`, secs: 0.6, max: 0.5 },
  'evo.leap': { prompt: `a small monkey leaping between branches, leaves rustling, ${SOFT}`, secs: 0.8, max: 0.6 },
  'evo.step': { prompt: `one soft bare footstep on dry earth, ${SOFT}`, secs: 0.5, max: 0.25, gap: 200 },
  'evo.knap': { prompt: `two stones knocked together, a sharp flake breaking off, stone age tool making, ${SOFT}`, secs: 0.5, max: 0.35 },
  'evo.fire': { prompt: `a small campfire catching and starting to crackle, ${SOFT}`, secs: 1.5, max: 1.3 },
  'evo.hand': { prompt: `a soft puff of blown powder paint, ${SOFT}`, secs: 0.6, max: 0.5 },
  'evo.impact': { prompt: `an asteroid rushing through the sky and a huge deep boom far away, dramatic but not frightening for small children, ${SOFT}`, secs: 3, max: 2.8 },
  'evo.flutter': { prompt: `a small moth fluttering away, quick soft wing beats, ${SOFT}`, secs: 0.5, max: 0.4 },
  'evo.tick': { prompt: `a single soft clock tick, ${SOFT}`, secs: 0.5, max: 0.1 },
  'evo.done': done('a warm wondrous story ending, soft chimes rising, the whole of life'),
  'evo.waterBed': { prompt: `calm underwater ambience, soft bubbles and a gentle deep hum, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'evo.landBed': { prompt: `a calm wild landscape, soft wind, distant birds and insects, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'evo.nightBed': { prompt: `a warm prehistoric night, crickets and soft distant calls, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'evo.caveBed': { prompt: `inside a quiet cave, water dripping softly and a torch crackling, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },

  // ---- De tijd van de dino's: in a drill, down through the rock and back in time
  'dino.go': { prompt: `a small drilling machine starting up and boring down into rock and earth, rumbling, ${SOFT}`, secs: 2.5, max: 2.3 },
  'dino.arrive': { prompt: `a drill winding down and stopping, then a soft deep dinosaur rumble far away, ${SOFT}`, secs: 1.5, max: 1.3 },
  'dino.more': { prompt: `a little trickle of sand and small pebbles, ${SOFT}`, secs: 0.6, max: 0.5 },
  'dino.on': { prompt: `a small drill starting again and grinding into rock, ${SOFT}`, secs: 1.2, max: 1 },
  'dino.index': tap('a soft rustle of an old paper field map being unfolded'),
  'dino.done': done('a warm gentle celebration with soft marimba and a friendly distant dinosaur call'),
  'dino.bed': { prompt: `a steady low rumble of a drill boring slowly through rock, muffled inside a cabin, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  // ---- Het menselijk lichaam: a tiny pod from the top of the head to the toes
  'lichaam.go': { prompt: `a tiny magical shrinking sound followed by a soft whoosh into something warm, ${SOFT}`, secs: 2, max: 1.8 },
  'lichaam.arrive': { prompt: `a soft slow heartbeat, two gentle thumps, ${SOFT}`, secs: 1.2, max: 1.1 },
  'lichaam.more': { prompt: `a soft gentle bubbly gurgle, ${SOFT}`, secs: 0.6, max: 0.5 },
  'lichaam.on': { prompt: `a tiny pod whooshing off again through something soft, ${SOFT}`, secs: 1.2, max: 1 },
  'lichaam.index': tap('a soft warm thump like a tiny heartbeat, opening a map'),
  'lichaam.done': done('a warm gentle celebration with soft chimes and a calm heartbeat underneath'),
  'lichaam.bed': { prompt: `calm muffled sound inside a body, a slow steady heartbeat and soft flowing blood, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.3 },
  'diepzee.bed': { prompt: `calm deep underwater ambience inside a small submarine, soft hum and distant bubbles, seamless loop, ${SOFT}`, secs: 10, max: 10, loop: true, gain: 0.35 },

  // ---- Cloudhopper
  'cloudhopper.landed': done('a soft airport chime, a plane landed safely'),
  'cloudhopper.touchdown': { prompt: `airplane tyres touching down on a runway with a soft chirp and a rumble, ${SOFT}`, secs: 1.2, max: 1 },
  'cloudhopper.pathStart': tap('a soft click, starting to draw a line'),
  'cloudhopper.pathLock': { prompt: `a soft confirming chime, a flight path set, ${SOFT}`, secs: 0.5, max: 0.35 },
  'cloudhopper.warn': { prompt: `a soft gentle two tone alert chime, attention please, not alarming, ${SOFT}`, secs: 0.8, max: 0.7 },
  'cloudhopper.goAround': { prompt: `a small airplane engine revving up and climbing away, ${SOFT}`, secs: 1.5, max: 1.3 },
  'cloudhopper.crash': { prompt: `a soft cartoon bump and a puff, two toy planes bumping, not scary, ${SOFT}`, secs: 0.8, max: 0.7 },
  'cloudhopper.tap': tap('a soft click of a button in an aeroplane cockpit'),
  'cloudhopper.coin': { prompt: `a soft bright coin pickup chime, ${SOFT}`, secs: 0.5, max: 0.35, step: 1 },
  'cloudhopper.fanfare': done('a bright cheerful little aviation fanfare, a level completed'),
};
