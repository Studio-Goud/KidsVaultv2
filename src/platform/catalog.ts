import { allows, type Child } from './session';
import { owned } from './store';

/**
 * Every experience in Suri, as data rather than as prose.
 *
 * This used to live as paragraphs inside the hub's own file: a title, a sentence and an age label,
 * written for a human to read on one screen. That is fine until something else needs to know. A
 * parent who wants "only space and machines, and nothing my six-year-old has outgrown" needs an
 * age range and a subject, not a sentence. A child who is ready for the next thing needs to be
 * offered it. Neither is possible against prose.
 *
 * So: one row per experience, and the hub, the parent screen and whatever comes next all read the
 * same rows.
 *
 * Two fields in here are about the state of the code rather than the child, and they are the
 * honest kind of metadata: `reads` says the thing still cannot be played without reading, and
 * `speaks` says it talks. Keeping them in the catalogue means nobody has to take my word for it.
 *
 * `speaks` is true for the discovery journeys, the stories and the five games about words (rhyme,
 * letters, the animal book, the year, the clock), since the owner's decisions of 2026-12-02: every
 * other game is played without a voice, and `SPEAKING_PAGES` in `src/platform/voice.ts` keeps it
 * quiet whatever it asks for. A test holds that list and these flags together.
 *
 * **`reads` has not been re-checked since they started speaking**, and today it is probably
 * pessimistic: a game that says its instruction out loud may no longer need to be read at all.
 * Going through them one at a time and proving it is a job of its own, and until it is done these
 * flags mean "was true when it was written", not "is true now". Nothing reads them yet, so the
 * cost of that is only that I would be quoting a stale number. See `docs/decisions.md`.
 */

/** What an experience is about. A thing can be about more than one. */
export type Domain =
  | 'taal' | 'rekenen' | 'tijd' | 'vormen' | 'dieren' | 'dinos'
  | 'ruimte' | 'techniek' | 'natuur' | 'muziek' | 'aardrijkskunde' | 'spel';

/** The three shapes a thing can have; the shelf sorts the journeys and the stories by this. */
export type Kind = 'spel' | 'ontdekreis' | 'verhaal';

/**
 * Why it exists.
 *
 * "Leuke spellen naast dit alles" was a decision, not an afterthought, so a thing that is only
 * fun is a valid row. An app that is all homework does not get opened on a Saturday.
 */
export type Nature = 'leren' | 'spelen' | 'beide';

export interface Entry {
  /** matches the page: `moonshot` is `moonshot.html` and `__moon` on the window */
  id: string;
  /** a game you win or lose, a journey that carries you, or a story you step into */
  kind: Kind;
  /** the name on the card, English and Dutch; the game draws the same name over its own screen */
  title: string;
  titleNl: string;
  line: string;
  lineNl: string;
  practises: string;
  practisesNl: string;
  /** the youngest age this has something to offer, in years */
  from: number;
  /** the oldest age it still has something to offer */
  to: number;
  domains: Domain[];
  nature: Nature;
  /** a typical sitting, in minutes: low and high */
  minutes: [number, number];
  /** cannot currently be played without reading */
  reads: boolean;
  /** speaks its instructions aloud */
  speaks: boolean;
  /**
   * Open without the one purchase. Six of them first, the owner's choice of 2026-12-02: Kiekeboe,
   * Vingerverf, Opgraving, Marktdag, Klokkijken and Suri en de reuzentand, so that every age from
   * two to eight has something that is always open. On 2026-12-04 the owner added one in every
   * kind on the shelf that had none: De grote reis, Rijmbos, Torenbouwer and Doolhof, so that a
   * parent can try every kind before buying. A test holds every kind to at least one free thing.
   * See `open()` and `docs/decisions.md`.
   */
  free: boolean;
}

export const CATALOG: Entry[] = [
  {
    id: 'dig', kind: 'spel', title: 'The Dig', titleNl: 'Opgraving',
    line: 'Brush the dirt away, find the skeleton and name the dinosaur.',
    lineNl: 'Borstel het zand weg, vind het skelet en benoem de dinosaurus.',
    practises: 'Patience, recognizing a whole from its parts',
    practisesNl: 'Geduld, het geheel herkennen aan de delen',
    from: 2, to: 8, domains: ['dinos', 'natuur'], nature: 'beide', minutes: [2, 6],
    reads: true, speaks: false, free: true,
  },
  {
    id: 'rhythm', kind: 'spel', title: 'Chime House', titleNl: 'Klankhuis',
    line: 'Nine chimes you can play, and nine levels of beat, bar and tune.',
    lineNl: 'Negen klankstaven om op te spelen, en negen niveaus van tel, maat en melodie.',
    practises: 'Holding a beat, long against short, hearing high from low',
    practisesNl: 'De tel vasthouden, lang tegen kort, hoog van laag horen',
    from: 2, to: 8, domains: ['muziek'], nature: 'beide', minutes: [2, 8],
    reads: true, speaks: false, free: false,
  },
  {
    id: 'tidepool', kind: 'spel', title: 'Tide Pool', titleNl: 'Getijdenpoel',
    line: 'Sort what the tide brings into the right pools. Then the rule changes.',
    lineNl: 'Sorteer wat het tij brengt in de juiste poelen. Dan verandert de regel.',
    practises: 'Thinking flexibly, switching rule',
    practisesNl: 'Denkflexibiliteit, van regel wisselen',
    from: 2, to: 7, domains: ['vormen', 'natuur'], nature: 'beide', minutes: [3, 6],
    reads: true, speaks: false, free: false,
  },
  {
    id: 'animals', kind: 'spel', title: 'Animal Book', titleNl: 'Dierenboek',
    line: 'Thousands of real animals with real photographs: how big, where they live, what they eat.',
    lineNl: "Duizenden echte dieren met echte foto's: hoe groot, waar ze wonen en wat ze eten.",
    practises: 'Looking closely, comparing sizes, sorting into groups, looking something up',
    practisesNl: 'Goed kijken, groottes vergelijken, in groepen indelen, iets opzoeken',
    from: 2, to: 8, domains: ['dieren', 'natuur'], nature: 'leren', minutes: [2, 15],
    reads: true, speaks: true, free: false,
  },
  {
    id: 'kiekeboe', kind: 'spel', title: 'Peekaboo', titleNl: 'Kiekeboe',
    line: 'Tap a bush, a barrel or a door and see which animal is hiding. Peek-a-boo for the youngest.',
    lineNl: 'Tik op een struik, een ton of een deur en kijk welk dier er zit. Kiekeboe voor de allerkleinsten.',
    practises: 'Pointing and tapping, recognizing animals and their sounds, looking for a named animal',
    practisesNl: 'Aanwijzen en tikken, dieren en hun geluid herkennen, een genoemd dier zoeken',
    from: 2, to: 5, domains: ['dieren', 'spel'], nature: 'spelen', minutes: [2, 5],
    reads: false, speaks: false, free: true,
  },
  {
    id: 'vingerverf', kind: 'spel', title: 'Finger Paint', titleNl: 'Vingerverf',
    line: 'Dip your finger in paint, mix the colors and hang your picture on the wall.',
    lineNl: 'Dip je vinger in de verf, meng de kleuren en hang je schilderij aan de muur.',
    practises: 'Making marks with a finger, trying colors against each other',
    practisesNl: 'Strepen zetten met je vinger, kleuren naast elkaar uitproberen',
    from: 2, to: 6, domains: ['spel', 'vormen'], nature: 'spelen', minutes: [3, 10],
    reads: false, speaks: false, free: true,
  },
  {
    id: 'trommel', kind: 'spel', title: 'Drum Circle', titleNl: 'Trommelkring',
    line: 'Listen to Suri at the campfire, then drum his rhythm back.',
    lineNl: 'Luister naar Suri bij het kampvuur en trommel zijn ritme na.',
    practises: 'Listening to a short rhythm and playing it back, low and high',
    practisesNl: 'Luisteren naar een kort ritme en het naspelen, laag en hoog',
    from: 2, to: 7, domains: ['muziek', 'spel'], nature: 'beide', minutes: [3, 8],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'liedje', kind: 'spel', title: 'Song Maker', titleNl: 'Liedjesmaker',
    line: 'Put singing animals in a row and hear your own tune.',
    lineNl: 'Zet zingende dieren op een rij en hoor je eigen liedje.',
    practises: 'Listening to a row of notes and putting things in an order',
    practisesNl: 'Luisteren naar een rij tonen en dingen op volgorde zetten',
    from: 2, to: 8, domains: ['muziek', 'spel'], nature: 'spelen', minutes: [3, 10],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'legpuzzel', kind: 'spel', title: "Jigsaw", titleNl: "Legpuzzel",
    line: "Drag the pieces into place and watch the picture come to life.",
    lineNl: "Sleep de stukjes op hun plek en kijk hoe het plaatje tot leven komt.",
    practises: "Fitting a part into a whole by its shape and what is on it, and turning a piece in your head",
    practisesNl: "Een deel in een geheel passen op vorm en plaatje, en een stukje in je hoofd draaien",
    from: 2, to: 8, domains: ['vormen'], nature: 'beide', minutes: [4, 15],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'memory', kind: 'spel', title: "Find the Pair", titleNl: "Zoek de twee",
    line: "Turn two cards and find the two that belong together.",
    lineNl: "Draai twee kaartjes om en zoek de twee die bij elkaar horen.",
    practises: "Remembering where you saw something, and seeing what belongs together",
    practisesNl: "Onthouden waar je iets zag, en zien wat bij elkaar hoort",
    from: 2, to: 7, domains: ['dieren', 'vormen'], nature: 'beide', minutes: [3, 10],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'toren', kind: 'spel', title: "Tower Builder", titleNl: "Torenbouwer",
    line: "Stack wooden blocks to the flag, build a bridge and a gate, and see why a tower falls.",
    lineNl: "Stapel houten blokken tot de vlag, bouw een brug en een poort, en zie waarom een toren valt.",
    practises: "Balance: what holds a stack up, and building to a goal",
    practisesNl: "Evenwicht: wat een stapel overeind houdt, en bouwen naar een doel",
    from: 2, to: 8, domains: ['techniek', 'vormen'], nature: 'beide', minutes: [4, 12],
    reads: false, speaks: false, free: true,
  },
  {
    id: 'opruimen', kind: 'spel', title: "Tidy Up", titleNl: "Opruimen",
    line: "Put every toy in the box it belongs in.",
    lineNl: "Leg elk speelgoed in de doos waar het bij hoort.",
    practises: "Sorting by colour, shape, kind and size, and by two of those at once",
    practisesNl: "Sorteren op kleur, vorm, soort en grootte, en op twee dingen tegelijk",
    from: 2, to: 6, domains: ['vormen', 'spel'], nature: 'beide', minutes: [3, 8],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'market', kind: 'spel', title: 'Market Day', titleNl: 'Marktdag',
    line: 'Fill the basket with exactly what they asked for, share fairly, and ring the bell.',
    lineNl: 'Vul de mand met precies wat ze vroegen, deel eerlijk, en bel.',
    practises: 'Counting out, sharing fairly, how many more',
    practisesNl: 'Uittellen, eerlijk delen, hoeveel erbij',
    from: 3, to: 7, domains: ['rekenen'], nature: 'beide', minutes: [3, 7],
    reads: true, speaks: false, free: true,
  },
  {
    id: 'nightwatch', kind: 'spel', title: 'Night Watch', titleNl: 'Nachtwacht',
    line: 'The sky shows a figure in the stars. The lines fade. Draw it back.',
    lineNl: 'De hemel toont een figuur in de sterren. De lijnen vervagen. Teken hem terug.',
    practises: 'Visual working memory',
    practisesNl: 'Visueel werkgeheugen',
    from: 3, to: 8, domains: ['ruimte', 'vormen'], nature: 'beide', minutes: [3, 8],
    reads: true, speaks: false, free: false,
  },
  {
    id: 'postbode', kind: 'spel', title: 'Postman Suri', titleNl: 'Postbode Suri',
    line: 'Suri has letters in his bag. Find the house with the number on the letter.',
    lineNl: 'Suri heeft brieven in zijn tas. Zoek het huis met het nummer van de brief.',
    practises: 'Reading numbers on doors, the order of numbers along a street, odd and even sides, counting on from a neighbor',
    practisesNl: 'Nummers lezen op deuren, de volgorde van nummers in een straat, even en oneven kant, doortellen vanaf de buren',
    from: 3, to: 7, domains: ['rekenen', 'taal'], nature: 'beide', minutes: [3, 6],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'marsrover', kind: 'spel', title: "Mars Rover", titleNl: "Marsrover",
    line: "Drive a little rover to the colored stones and back to its lander.",
    lineNl: "Rijd een kleine rover naar de gekleurde stenen en terug naar de lander.",
    practises: "Thinking ahead, putting steps in order, left and right",
    practisesNl: "Vooruit denken, stappen in volgorde, links en rechts",
    from: 3, to: 8, domains: ['ruimte'], nature: 'beide', minutes: [5, 12],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'patroon', kind: 'spel', title: "Pattern Train", titleNl: "Patroontrein",
    line: "Drive the train on: which piece goes in the empty wagon?",
    lineNl: "Maak de trein af: welk blokje hoort in de lege wagon?",
    practises: "Noticing what repeats and carrying a pattern on: AB, AAB, ABC, then colour and shape together",
    practisesNl: "Zien wat zich herhaalt en een patroon voortzetten: AB, AAB, ABC, daarna kleur en vorm samen",
    from: 3, to: 7, domains: ['rekenen', 'vormen'], nature: 'beide', minutes: [3, 8],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'kralen', kind: 'spel', title: "Bead Patterns", titleNl: "Kralenketting",
    line: "Which bead comes next? Carry the pattern on.",
    lineNl: "Welke kraal komt hierna? Maak het patroon af.",
    practises: "Seeing a pattern and carrying it on: by color, shape and size",
    practisesNl: "Patronen zien en voortzetten: op kleur, vorm en grootte",
    from: 3, to: 7, domains: ['rekenen', 'vormen'], nature: 'beide', minutes: [4, 10],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'vormpuzzel', kind: 'spel', title: "Shape Puzzle", titleNl: "Vormpuzzel",
    line: "Fill a shape with loose pieces, like a tangram.",
    lineNl: "Vul een vorm met losse stukken, zoals een tangram.",
    practises: "Seeing a shape inside a shape, and turning a shape in your mind",
    practisesNl: "Een vorm zien in een vorm, en een vorm in gedachten draaien",
    from: 3, to: 8, domains: ['vormen'], nature: 'beide', minutes: [5, 12],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'weegschaal', kind: 'spel', title: "Balance Scale", titleNl: "Weegschaal",
    line: "Put things on the scales and watch them tip.",
    lineNl: "Leg dingen op de weegschaal en kijk hoe hij kantelt.",
    practises: "Comparing heavier, lighter and the same, and counting with weights",
    practisesNl: "Vergelijken: zwaarder, lichter, even zwaar, en tellen met gewichten",
    from: 3, to: 8, domains: ['rekenen'], nature: 'beide', minutes: [5, 12],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'spiegel', kind: 'spel', title: "Mirror Butterfly", titleNl: "Spiegelvlinder",
    line: "Paint the other half so both sides match.",
    lineNl: "Schilder de andere helft, zodat beide kanten hetzelfde zijn.",
    practises: "Symmetry: seeing and making a mirror image, left to right and top to bottom",
    practisesNl: "Symmetrie: een spiegelbeeld zien en maken, links-rechts en boven-onder",
    from: 3, to: 8, domains: ['vormen'], nature: 'beide', minutes: [5, 10],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'doolhof', kind: 'spel', title: "Maze", titleNl: "Doolhof",
    line: "Draw the way through a maze and help an animal home.",
    lineNl: "Trek de weg door een doolhof en help een dier naar huis.",
    practises: "Looking ahead along a way, finding a route on a map from above",
    practisesNl: "Vooruitkijken langs een weg, een route vinden op een plattegrond van bovenaf",
    from: 3, to: 8, domains: ['aardrijkskunde', 'natuur'], nature: 'beide', minutes: [3, 10],
    reads: false, speaks: false, free: true,
  },
  {
    id: 'stippen', kind: 'spel', title: "Dot to Dot", titleNl: "Stippen verbinden",
    line: "Join the dots in order and the picture comes alive.",
    lineNl: "Verbind de stippen op volgorde en het plaatje komt tot leven.",
    practises: "Counting in order up to five, ten and twenty, recognising numerals",
    practisesNl: "Tellen op volgorde tot vijf, tien en twintig, cijfers herkennen",
    from: 3, to: 7, domains: ['rekenen', 'vormen'], nature: 'beide', minutes: [3, 8],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'schuif', kind: 'spel', title: "Slide Puzzle", titleNl: "Schuifpuzzel",
    line: "Slide the pieces until the picture is whole again.",
    lineNl: "Schuif de stukjes tot het plaatje weer klopt.",
    practises: "Thinking ahead, seeing where a part of a picture belongs",
    practisesNl: "Vooruit denken, zien waar een stukje van een plaatje hoort",
    from: 4, to: 8, domains: ['vormen'], nature: 'beide', minutes: [3, 10],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'rijmbos', kind: 'spel', title: 'Rhyme Wood', titleNl: 'Rijmbos',
    line: 'Animals hold up pictures. Tap the one that rhymes.',
    lineNl: 'Dieren houden plaatjes omhoog. Tik het plaatje dat rijmt.',
    practises: 'Hearing that two whole words end the same way',
    practisesNl: 'Horen dat twee hele woorden op hetzelfde eindigen',
    from: 4, to: 7, domains: ['taal'], nature: 'beide', minutes: [4, 8],
    reads: false, speaks: true, free: true,
  },
  {
    id: 'schaduw', kind: 'spel', title: 'Shadow Play', titleNl: 'Schaduwspel',
    line: 'Turn the thing in front of the lamp until its shadow fits the one on the wall.',
    lineNl: 'Draai het ding voor de lamp tot zijn schaduw past op die van de muur.',
    practises: 'Recognizing a shape from its outline, turning a thing in the mind',
    practisesNl: 'Een vorm herkennen aan zijn omtrek, een ding in gedachten draaien',
    from: 4, to: 8, domains: ['vormen', 'ruimte'], nature: 'beide', minutes: [3, 8],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'mill', kind: 'spel', title: 'Water Mill', titleNl: 'Watermolen',
    line: 'Dig channels and the water finds its own way to the fields and the mill.',
    lineNl: 'Graaf geulen en het water vindt zelf zijn weg naar de akkers en de molen.',
    practises: 'Spatial reasoning, thinking ahead, cause and effect, saving up',
    practisesNl: 'Ruimtelijk inzicht, vooruitdenken, oorzaak en gevolg, sparen',
    from: 4, to: 8, domains: ['techniek', 'natuur'], nature: 'beide', minutes: [4, 10],
    reads: true, speaks: false, free: false,
  },
  {
    id: 'letters', kind: 'spel', title: 'Letter Wood', titleNl: 'Letterbos',
    line: 'Build Dutch words: hear the word, drag the letters, see the picture.',
    lineNl: 'Bouw Nederlandse woorden: hoor het woord, sleep de letters, zie het plaatje.',
    practises: 'Building a word from a word you hear, letters that go together, ei and ij, au and ou',
    practisesNl: 'Een gehoord woord bouwen, letters die samen horen, ei en ij, au en ou',
    from: 4, to: 7, domains: ['taal'], nature: 'leren', minutes: [4, 8],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'reis', kind: 'ontdekreis', title: 'The Big Journey', titleNl: 'De grote reis',
    line: 'Get in, press go, and it takes you from the sun to the edge, stopping at every world.',
    lineNl: 'Stap in, druk op start, en hij brengt je van de zon tot de rand, met een stop bij elke wereld.',
    practises: 'Being read to, how far apart things are, the order of the planets',
    practisesNl: 'Luisteren naar een verhaal, hoe ver dingen uit elkaar liggen, de volgorde van de planeten',
    from: 4, to: 8, domains: ['ruimte'], nature: 'leren', minutes: [5, 12],
    reads: false, speaks: true, free: true,
  },
  {
    id: 'diepzee', kind: 'ontdekreis', title: 'The Deep Sea', titleNl: 'De diepzee',
    line: 'The same again, straight down: from the waves to the deepest place there is.',
    lineNl: 'Hetzelfde maar dan omlaag: van de golven tot de diepste plek die er is.',
    practises: 'Being read to, how deep is deep, what lives where',
    practisesNl: 'Luisteren naar een verhaal, hoe diep diep is, wat waar leeft',
    from: 4, to: 8, domains: ['dieren', 'natuur'], nature: 'leren', minutes: [5, 12],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'tand', kind: 'verhaal', title: 'Suri and the Giant Tooth', titleNl: 'Suri en de reuzentand',
    line: 'A story to step into: whose is the giant tooth from Grandpa’s box? Back in time to the mammoth, the chalk sea and the T. rex.',
    lineNl: 'Een verhaal om in te stappen: van wie is de reuzentand uit opa’s kist? Terug in de tijd naar de mammoet, de oerzee en de T. rex.',
    practises: 'Listening to a story, looking and comparing, older is deeper',
    practisesNl: 'Luisteren naar een verhaal, goed kijken en vergelijken, ouder is dieper',
    from: 4, to: 8, domains: ['dinos', 'natuur'], nature: 'beide', minutes: [8, 15],
    reads: false, speaks: true, free: true,
  },
  {
    id: 'lichtje', kind: 'verhaal', title: 'Suri and the Light in the Deep', titleNl: 'Suri en het lichtje in de diepte',
    line: 'A story to step into: far down in the sea a light is blinking. Down in the submarine, past the reef, the lanternfish and a sperm whale, to see who makes it.',
    lineNl: 'Een verhaal om in te stappen: diep in de zee knippert een lichtje. Met de duikboot langs het rif, de lantaarnvissen en een potvis naar beneden, om te zien wie het maakt.',
    practises: 'Listening to a story, looking carefully, how deep is deep',
    practisesNl: 'Luisteren naar een verhaal, goed kijken, hoe diep diep is',
    from: 4, to: 8, domains: ['dieren', 'natuur'], nature: 'beide', minutes: [8, 15],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'satelliet', kind: 'verhaal', title: 'Suri and the Lost Satellite', titleNl: 'Suri en de verloren satelliet',
    line: 'A story to step into: Suri’s satellite Stip has stopped answering. Up in a rocket, past the space station, the Moon and Mars, and through the rings of Saturn to fetch him.',
    lineNl: 'Een verhaal om in te stappen: Suri’s satelliet Stip antwoordt niet meer. Met de raket langs het ruimtestation, de maan en Mars, en door de ringen van Saturnus om hem op te halen.',
    practises: 'Listening to a story, steering, the order of the planets',
    practisesNl: 'Luisteren naar een verhaal, sturen, de volgorde van de planeten',
    from: 4, to: 8, domains: ['ruimte', 'techniek'], nature: 'beide', minutes: [8, 15],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'buikpijn', kind: 'verhaal', title: 'Suri Has a Tummy Ache', titleNl: 'Suri heeft buikpijn',
    line: 'A story to step into: Suri has a tummy ache. Go in with a bite of apple, through the mouth, the gullet, the stomach and the gut, and help the white blood cells clear up the germs.',
    lineNl: 'Een verhaal om in te stappen: Suri heeft buikpijn. Piepklein mee met een hapje appel, door de mond, de slokdarm, de maag en de darm, en help de witte bloedcellen de bacteriën opruimen.',
    practises: 'Listening to a story, where food goes in your own body',
    practisesNl: 'Luisteren naar een verhaal, waar het eten in je eigen lijf naartoe gaat',
    from: 4, to: 8, domains: ['natuur'], nature: 'beide', minutes: [8, 15],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'verkeer', kind: 'verhaal', title: 'Suri and the Bike Ride', titleNl: 'Suri en de fietstocht',
    line: 'A story to step into: Suri cycles to grandma’s. Helmet and bell, look left, right and left again, the red cycle path, the crosswalk and the traffic light.',
    lineNl: 'Een verhaal om in te stappen: Suri fietst naar oma. Helm en bel, links, rechts en nog eens links kijken, het rode fietspad, het zebrapad en het stoplicht.',
    practises: 'Listening to a story, looking before you cross, what the signs and the lights say',
    practisesNl: 'Luisteren naar een verhaal, kijken voor je oversteekt, wat de borden en de lichten zeggen',
    from: 4, to: 8, domains: ['natuur', 'techniek'], nature: 'beide', minutes: [8, 15],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'donker', kind: 'verhaal', title: 'Suri and the Dark', titleNl: 'Suri en het donker',
    line: 'A story to step into: Suri is scared when the light goes off. Sit with him, find what makes the shadow and the sound, breathe slowly together and pick a night light.',
    lineNl: 'Een verhaal om in te stappen: Suri is bang als het licht uitgaat. Zit bij hem, zoek wat de schaduw en het geluid maakt, adem rustig mee en kies een nachtlampje.',
    practises: 'Listening to a story, giving a feeling a name, what helps when you are scared',
    practisesNl: 'Luisteren naar een verhaal, een gevoel een naam geven, wat helpt als je bang bent',
    from: 4, to: 8, domains: ['natuur'], nature: 'beide', minutes: [8, 15],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'dino', kind: 'ontdekreis', title: 'The Time of the Dinosaurs', titleNl: 'De tijd van de dino’s',
    line: 'Drill down through the ground and back in time, past real fossils from Trix to one of the very first dinosaurs.',
    lineNl: 'Boor door de grond naar beneden en terug in de tijd, langs echte fossielen, van Trix tot een van de allereerste dino’s.',
    practises: 'Being read to, how long ago long ago is, deeper ground is older ground',
    practisesNl: 'Luisteren naar een verhaal, hoe lang geleden lang geleden is, diepere grond is oudere grond',
    from: 4, to: 8, domains: ['dinos', 'natuur'], nature: 'leren', minutes: [5, 12],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'lichaam', kind: 'ontdekreis', title: 'The Human Body', titleNl: 'Het menselijk lichaam',
    line: 'Shrink smaller than a grain of sand and travel from the top of your head to your toes.',
    lineNl: 'Word kleiner dan een zandkorrel en reis van je kruin tot je tenen, langs je hersenen, je hart en je botten.',
    practises: 'Being read to, where things are in your own body, what they are for',
    practisesNl: 'Luisteren naar een verhaal, waar alles in je eigen lijf zit, en waar het voor is',
    from: 4, to: 8, domains: ['natuur'], nature: 'leren', minutes: [5, 12],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'orbit', kind: 'spel', title: 'Planetarium', titleNl: 'Planetarium',
    line: 'Order the planets, explore them in NASA photographs, and launch probes to reach them.',
    lineNl: 'Zet de planeten op volgorde, verken ze in NASA-opnamen en lanceer sondes om ze te bereiken.',
    practises: 'Ordering, comparing sizes, predicting motion, knowing the solar system',
    practisesNl: 'Ordenen, groottes vergelijken, beweging voorspellen, het zonnestelsel kennen',
    from: 4, to: 8, domains: ['ruimte'], nature: 'leren', minutes: [4, 12],
    reads: true, speaks: false, free: false,
  },
  {
    // asked for by the owner: the calendar a child lives in, with a tree that changes under their
    // finger. Four to eight, because a two-year-old has no use for Tuesday
    id: 'seasons', kind: 'spel', title: 'Round the Year', titleNl: 'Het jaar rond',
    line: 'The days of the week, the months and the seasons, in a Dutch landscape that changes with the year and the day.',
    lineNl: 'De dagen van de week, de maanden en de seizoenen, in een Hollands landschap dat meeverandert met het jaar en de dag.',
    practises: 'The days and months in order, yesterday and tomorrow, the seasons, the parts of the day',
    practisesNl: 'De dagen en maanden op volgorde, gisteren en morgen, de seizoenen, de delen van de dag',
    from: 4, to: 8, domains: ['tijd', 'natuur'], nature: 'beide', minutes: [4, 10],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'evolutie', kind: 'verhaal', title: 'From Cell to Human', titleNl: 'Van cel tot mens',
    line: 'The whole story of life, from the first cell to you: drag through time and watch one animal turn into the next.',
    lineNl: 'Het hele verhaal van het leven, van de eerste cel tot jou: sleep door de tijd en zie het ene dier in het volgende veranderen.',
    practises: 'Listening to a story, looking carefully, how change adds up over a long time',
    practisesNl: 'Luisteren naar een verhaal, goed kijken, hoe kleine veranderingen over heel lange tijd optellen',
    from: 5, to: 8, domains: ['dieren', 'natuur'], nature: 'beide', minutes: [10, 20],
    reads: false, speaks: true, free: false,
  },
  {
    id: 'knikkerbaan', kind: 'spel', title: 'Marble Run', titleNl: 'Knikkerbaan',
    line: 'Place wooden planks so the marble rolls into the cup.',
    lineNl: 'Zet houten planken neer, zodat de knikker in het bekertje rolt.',
    practises: 'Thinking ahead about where a rolling thing will go',
    practisesNl: 'Vooruitdenken over waar iets dat rolt heen gaat',
    from: 5, to: 8, domains: ['techniek', 'vormen', 'spel'], nature: 'beide', minutes: [5, 15],
    reads: false, speaks: false, free: false,
  },
  {
    id: 'puffball', kind: 'spel', title: 'Puffball', titleNl: 'Stuifzwam',
    line: 'Put down a puffball, count how far it reaches, and be somewhere else when it pops.',
    lineNl: 'Leg een stuifzwam neer, tel hoe ver hij reikt, en sta ergens anders als hij afgaat.',
    practises: 'Counting squares, comparing two numbers, planning a way out',
    practisesNl: 'Vakjes tellen, twee getallen vergelijken, een uitweg plannen',
    from: 5, to: 8, domains: ['rekenen', 'spel'], nature: 'beide', minutes: [3, 8],
    reads: true, speaks: false, free: false,
  },
  {
    id: 'numbers', kind: 'spel', title: 'Number Land', titleNl: 'Rekenrijk',
    line: 'Every sum is something you can see and move: beads, crates, a ten-frame, a number line.',
    lineNl: 'Elke som is iets wat je kunt zien en verschuiven: kralen, kisten, een tienveld, een getallenlijn.',
    practises: 'Splitting to ten, adding and taking away, over the ten, the tables',
    practisesNl: 'Splitsen tot 10, erbij en eraf, over het tiental, tientallen, de tafels',
    from: 5, to: 8, domains: ['rekenen'], nature: 'leren', minutes: [4, 10],
    reads: true, speaks: false, free: false,
  },
  {
    id: 'clock', kind: 'spel', title: 'Telling Time', titleNl: 'Klokkijken',
    line: 'Read the analogue clock and the digital clock, and say the time out loud.',
    lineNl: 'Lees de analoge en de digitale klok, en zeg de tijd hardop.',
    practises: 'Reading both clocks, saying the time in Dutch, counting on in minutes',
    practisesNl: 'De analoge en digitale klok lezen, de tijd in het Nederlands zeggen, minuten doortellen',
    from: 5, to: 8, domains: ['tijd'], nature: 'leren', minutes: [4, 10],
    reads: true, speaks: true, free: true,
  },
  {
    id: 'circuit', kind: 'spel', title: 'Circuit', titleNl: 'Stroomkring',
    line: 'A bench of real parts and real physics. Close the loop and the lamp lights.',
    lineNl: 'Een werkbank met echte onderdelen en echte natuurkunde. Maak de kring rond en het lampje brandt.',
    practises: 'Cause and effect, reading a circuit, series against parallel, finding your own mistake',
    practisesNl: 'Oorzaak en gevolg, een schakeling lezen, serie tegen parallel, je eigen fout vinden',
    from: 6, to: 8, domains: ['techniek'], nature: 'leren', minutes: [5, 15],
    reads: true, speaks: false, free: false,
  },
  {
    // called Moonshot until 2026-12-03: at least two rocket games in the App Store already carry
    // that name, and a name of our own costs nothing. The id, the page and the save stay `moonshot`.
    id: 'moonshot', kind: 'spel', title: 'Rocket Builder', titleNl: 'Raketbouwer',
    line: 'A workshop with a hundred parts and nothing locked. Build the rocket you want and fly it.',
    lineNl: 'Een werkplaats met honderd onderdelen en niets op slot. Bouw de raket die jij wilt en vlieg ermee.',
    practises: 'Weighing things up, cause and effect, shape against speed',
    practisesNl: 'Afwegen, oorzaak en gevolg, vorm tegen snelheid',
    from: 6, to: 8, domains: ['ruimte', 'techniek'], nature: 'beide', minutes: [5, 20],
    reads: true, speaks: false, free: false,
  },
  {
    id: 'atlas', kind: 'spel', title: 'World Atlas', titleNl: 'Wereldatlas',
    line: 'Drag states, rivers, countries and flags onto a drawn map, from your own state outward.',
    lineNl: 'Sleep provincies, rivieren, landen en vlaggen op een getekende kaart, van je eigen provincie naar buiten.',
    practises: 'Where things are, reading a map, the United States and the world',
    practisesNl: 'Waar dingen liggen, kaartlezen, Nederland, Europa en de wereld',
    from: 6, to: 8, domains: ['aardrijkskunde'], nature: 'leren', minutes: [5, 12],
    reads: true, speaks: false, free: false,
  },
  {
    id: 'cloudhopper', kind: 'spel', title: 'Cloudhopper', titleNl: 'Cloudhopper',
    line: 'Draw a route for every incoming aircraft and bring it safely down.',
    lineNl: 'Teken voor elk binnenkomend toestel een route en breng het veilig aan de grond.',
    practises: 'Dividing attention, planning ahead, holding back',
    practisesNl: 'Aandacht verdelen, vooruit plannen, impuls remmen',
    from: 7, to: 8, domains: ['techniek', 'spel'], nature: 'beide', minutes: [5, 20],
    reads: true, speaks: false, free: false,    // the briefing is spoken since 2026-11-08; the shift itself is the tower's radio
  },
];

export const byId = (id: string): Entry | undefined => CATALOG.find(e => e.id === id);

/**
 * Whether a child may go in: one of the six that are always free, or everything once the one
 * purchase is made. Where there is no shop to buy from (the browser, Android for now) everything is
 * open; `src/platform/store.ts` says why.
 */
export const open = (e: Entry): boolean => e.free || owned();

/** Everything a child of this age has something to do with. */
export const forAge = (years: number): Entry[] =>
  CATALOG.filter(e => years >= e.from && years <= e.to);

/** Everything about one subject. */
export const inDomain = (d: Domain): Entry[] => CATALOG.filter(e => e.domains.includes(d));

/** Every subject that has something in it, in the order the catalogue lists them. */
export function domainsPresent(): Domain[] {
  const seen: Domain[] = [];
  for (const e of CATALOG) for (const d of e.domains) if (!seen.includes(d)) seen.push(d);
  return seen;
}

/**
 * How well an age is served, which is the number that says where to build next.
 *
 * At the time of writing: two things for a two-year-old and sixteen for an eight-year-old. That
 * is the gap the whole roadmap is about, and it is a function rather than a claim so it cannot
 * quietly stop being true.
 */
export const coverage = (years: number): number => forAge(years).length;

/**
 * What the shelf shows one child: the parent's two choices, applied.
 *
 * The subjects a parent switches off are put away, because the parent screen says so ("dan wordt
 * de rest opgeborgen") and a choice that changes nothing is a lie on the screen.
 *
 * The age does not put anything away. A thing that is still too old goes into `later` - "hier
 * groei je nog naartoe" - and a thing the child has outgrown goes into `earlier`, below it. A
 * shelf that loses eight cards on a tenth birthday feels like a punishment, and a card a
 * five-year-old can see but not yet quite play is a reason to come back, not a wall. The age locks
 * nothing either way. What can be locked is set by the purchase, not the age (`open()`), and a
 * closed card stays on the shelf where it was.
 *
 * No profile means everything, in `now`, in catalogue order. Someone who opens the app cold is
 * shown the whole of it.
 */
export interface Shelf {
  now: Entry[];
  later: Entry[];
  earlier: Entry[];
}

export function shelf(c: Pick<Child, 'years' | 'domains'> | null): Shelf {
  if (!c) return { now: CATALOG.slice(), later: [], earlier: [] };
  const on = CATALOG.filter(e => allows(c, e.domains));
  return {
    now: on.filter(e => c.years >= e.from && c.years <= e.to),
    later: on.filter(e => c.years < e.from),
    earlier: on.filter(e => c.years > e.to),
  };
}

/**
 * The shelves on the front page.
 *
 * Thirty-six cards in one list is a wall; the owner called it that on 2026-11-08. A child looks
 * for a kind of thing - animals, music, a story - so the shelf is cut into rows of one kind, each
 * row swiped sideways, and the heading of a row is said out loud when it is tapped. The stories
 * and the journeys are their own rows because they are a different shape of thing; the games are
 * filed under their first subject, which is why the order of `domains` on an entry matters: the
 * Watermolen is techniek first and natuur second.
 */
export type Theme = 'dieren' | 'maken' | 'verhalen' | 'ontdekreizen' | 'taal' | 'rekenen' | 'bouwen' | 'ruimte';

export interface ThemeRow {
  id: Theme;
  name: string;
  nameNl: string;
  /** what Suri says when the heading is tapped */
  say: string;
  sayNl: string;
  /** the games go to the first row whose subjects include their first subject */
  domains: Domain[];
}

export const THEMES: ThemeRow[] = [
  { id: 'dieren', name: 'Animals and nature', nameNl: 'Dieren en natuur', domains: ['dieren', 'dinos', 'natuur'],
    say: 'Animals and nature. Dig, look and find.', sayNl: 'Dieren en natuur. Graven, kijken en zoeken.' },
  { id: 'maken', name: 'Music and making', nameNl: 'Muziek en maken', domains: ['muziek', 'spel'],
    say: 'Music and making. Play, paint and drum.', sayNl: 'Muziek en maken. Spelen, verven en trommelen.' },
  { id: 'verhalen', name: 'Stories', nameNl: 'Verhalen', domains: [],
    say: 'Stories. Come along with Suri.', sayNl: 'Verhalen. Ga mee met Suri.' },
  { id: 'ontdekreizen', name: 'Journeys', nameNl: 'Ontdekreizen', domains: [],
    say: 'Journeys. Press start and off we go.', sayNl: 'Ontdekreizen. Druk op start en we gaan.' },
  { id: 'taal', name: 'Letters and words', nameNl: 'Letters en woorden', domains: ['taal'],
    say: 'Letters and words.', sayNl: 'Letters en woorden.' },
  { id: 'rekenen', name: 'Counting and time', nameNl: 'Tellen en tijd', domains: ['rekenen', 'tijd'],
    say: 'Counting and time.', sayNl: 'Tellen en tijd.' },
  { id: 'bouwen', name: 'Building and shapes', nameNl: 'Bouwen en vormen', domains: ['techniek', 'vormen'],
    say: 'Building and shapes.', sayNl: 'Bouwen en vormen.' },
  { id: 'ruimte', name: 'Space and Earth', nameNl: 'Ruimte en aarde', domains: ['ruimte', 'aardrijkskunde'],
    say: 'Space and Earth.', sayNl: 'Ruimte en aarde.' },
];

/** Which row a thing belongs on. Every entry lands on exactly one; the tests hold it to that. */
export function themeOf(e: Entry): Theme {
  if (e.kind === 'verhaal') return 'verhalen';
  if (e.kind === 'ontdekreis') return 'ontdekreizen';
  const first = e.domains[0];
  return THEMES.find(t => t.domains.includes(first))?.id ?? 'maken';
}

/** The rows for a list of entries, in shelf order, without the empty ones. */
export function shelves(list: Entry[]): Array<{ theme: ThemeRow; entries: Entry[] }> {
  return THEMES
    .map(theme => ({ theme, entries: list.filter(e => themeOf(e) === theme.id) }))
    .filter(r => r.entries.length);
}
