/**
 * The words Letterbos is built out of, and nothing else.
 *
 * A hundred and forty-one words, every one of them a thing a five year old can point at, because
 * every word in this game has to be a picture before it is a word. No abstractions, no verbs
 * without a scene, nothing that needs a sentence to explain it.
 *
 * The breakdowns are not typed out by hand. Each word is cut into its sounds by `splitWord` from
 * `phonics.ts`, so the list and the sound table cannot drift apart: add a word with a spelling
 * the table has never heard of and the tests say so rather than the game saying "mmm-aa-n-tuh".
 *
 * The bands are the ladder. `kort` is three letters and a short vowel, `lang` is the doubled
 * vowel, `duo` is the two-letter sounds, `ei`/`ij` and `au`/`ou` are the two spelling traps Dutch
 * has, and `cluster` is consonants stacked up against each other.
 */

import { splitWord, type Book } from './phonics';

export type Band = 'kort' | 'lang' | 'duo' | 'ei' | 'ij' | 'au' | 'ou' | 'cluster'
  // the American English ladder, which is its own word list (WORDS_EN below)
  | 'short' | 'digraph' | 'magic' | 'team' | 'pair' | 'blend';

export interface Word {
  /** the word as it is written */
  w: string;
  /** what it is in English, for the English half of the game */
  en: string;
  /** which drawing stands for it */
  pic: string;
  band: Band;
  /** the sounds it is made of, in order */
  parts: string[];
}

/** [word, English, band]. The picture is named after the word, and the sounds are worked out. */
const RAW: Array<[string, string, Band]> = [
  // ---- three letters, one short vowel: the first words anybody reads
  ['bus', 'bus', 'kort'], ['kat', 'cat', 'kort'], ['pen', 'pen', 'kort'], ['vis', 'fish', 'kort'],
  ['zon', 'sun', 'kort'], ['bal', 'ball', 'kort'], ['kip', 'hen', 'kort'], ['mus', 'sparrow', 'kort'],
  ['rok', 'skirt', 'kort'], ['tak', 'branch', 'kort'], ['bos', 'wood', 'kort'], ['pet', 'cap', 'kort'],
  ['jas', 'coat', 'kort'], ['mes', 'knife', 'kort'], ['zak', 'bag', 'kort'], ['kam', 'comb', 'kort'],
  ['bot', 'bone', 'kort'], ['hok', 'hutch', 'kort'], ['net', 'net', 'kort'], ['pot', 'pot', 'kort'],
  ['rat', 'rat', 'kort'], ['zes', 'six', 'kort'], ['bel', 'bell', 'kort'], ['pop', 'doll', 'kort'],
  ['sok', 'sock', 'kort'], ['tas', 'handbag', 'kort'], ['dak', 'roof', 'kort'], ['gat', 'hole', 'kort'],
  ['wol', 'wool', 'kort'], ['kop', 'mug', 'kort'], ['man', 'man', 'kort'], ['mat', 'mat', 'kort'],
  ['kom', 'bowl', 'kort'], ['bok', 'goat', 'kort'], ['hek', 'gate', 'kort'], ['vos', 'fox', 'kort'],

  // ---- the doubled vowel: two letters, one long sound
  ['maan', 'moon', 'lang'], ['boom', 'tree', 'lang'], ['muur', 'wall', 'lang'], ['vuur', 'fire', 'lang'],
  ['been', 'leg', 'lang'], ['boot', 'boat', 'lang'], ['haan', 'cockerel', 'lang'], ['zeep', 'soap', 'lang'],
  ['poot', 'paw', 'lang'], ['kaas', 'cheese', 'lang'], ['raam', 'window', 'lang'], ['teen', 'toe', 'lang'],
  ['noot', 'nut', 'lang'], ['vaas', 'vase', 'lang'], ['mees', 'tit', 'lang'], ['roos', 'rose', 'lang'],
  ['zaag', 'saw', 'lang'], ['haar', 'hair', 'lang'], ['peer', 'pear', 'lang'], ['veer', 'feather', 'lang'],

  // ---- the two-letter sounds: ui, oe, eu, ie, eeuw
  ['huis', 'house', 'duo'], ['muis', 'mouse', 'duo'], ['duim', 'thumb', 'duo'], ['uil', 'owl', 'duo'],
  ['tuin', 'garden', 'duo'], ['buik', 'tummy', 'duo'], ['boek', 'book', 'duo'], ['koe', 'cow', 'duo'],
  ['voet', 'foot', 'duo'], ['hoed', 'hat', 'duo'], ['poes', 'cat', 'duo'], ['deur', 'door', 'duo'],
  ['neus', 'nose', 'duo'], ['reus', 'giant', 'duo'], ['leeuw', 'lion', 'duo'], ['meeuw', 'seagull', 'duo'],
  ['fiets', 'bicycle', 'duo'], ['wiel', 'wheel', 'duo'], ['riem', 'belt', 'duo'], ['dier', 'animal', 'duo'],

  // ---- ei: the short ei
  ['ei', 'egg', 'ei'], ['trein', 'train', 'ei'], ['eiland', 'island', 'ei'], ['geit', 'goat', 'ei'],
  ['zeil', 'sail', 'ei'], ['eik', 'oak', 'ei'], ['reis', 'journey', 'ei'], ['plein', 'square', 'ei'],
  ['dweil', 'mop', 'ei'], ['sein', 'signal', 'ei'],

  // ---- ij: the long ij
  ['ijs', 'ice cream', 'ij'], ['rijst', 'rice', 'ij'], ['vijf', 'five', 'ij'], ['bij', 'bee', 'ij'],
  ['zwijn', 'boar', 'ij'], ['dijk', 'dyke', 'ij'], ['pijl', 'arrow', 'ij'], ['lijm', 'glue', 'ij'],
  ['prijs', 'prize', 'ij'], ['krijt', 'chalk', 'ij'],

  // ---- au
  ['blauw', 'blue', 'au'], ['pauw', 'peacock', 'au'], ['saus', 'sauce', 'au'], ['klauw', 'claw', 'au'],
  ['dauw', 'dew', 'au'], ['augurk', 'gherkin', 'au'],

  // ---- ou
  ['koud', 'cold', 'ou'], ['hout', 'wood', 'ou'], ['goud', 'gold', 'ou'], ['zout', 'salt', 'ou'],
  ['fout', 'mistake', 'ou'], ['touw', 'rope', 'ou'], ['kous', 'stocking', 'ou'], ['mouw', 'sleeve', 'ou'],

  // ---- consonants stacked up
  ['schaap', 'sheep', 'cluster'], ['school', 'school', 'cluster'], ['schip', 'ship', 'cluster'],
  ['schoen', 'shoe', 'cluster'], ['straat', 'street', 'cluster'], ['strand', 'beach', 'cluster'],
  ['stoel', 'chair', 'cluster'], ['ster', 'star', 'cluster'], ['spin', 'spider', 'cluster'],
  ['spons', 'sponge', 'cluster'], ['slang', 'snake', 'cluster'], ['slak', 'snail', 'cluster'],
  ['snoep', 'sweets', 'cluster'], ['sneeuw', 'snow', 'cluster'], ['plank', 'plank', 'cluster'],
  ['plant', 'plant', 'cluster'], ['klomp', 'clog', 'cluster'], ['kraan', 'tap', 'cluster'],
  ['krab', 'crab', 'cluster'], ['trap', 'stairs', 'cluster'], ['trui', 'jumper', 'cluster'],
  ['brood', 'bread', 'cluster'], ['bloem', 'flower', 'cluster'], ['druif', 'grape', 'cluster'],
  ['vlag', 'flag', 'cluster'], ['zwaan', 'swan', 'cluster'], ['angst', 'fear', 'cluster'],
  ['herfst', 'autumn', 'cluster'], ['worst', 'sausage', 'cluster'], ['ring', 'ring', 'cluster'],
  ['bank', 'bench', 'cluster'],
];

export const WORDS: Word[] = RAW.map(([w, en, band]) => ({ w, en, pic: w, band, parts: splitWord(w) }));

const INDEX: Record<string, Word> = Object.fromEntries(WORDS.map(x => [x.w, x]));

export const byWord = (w: string): Word | undefined => INDEX[w];

export const wordsIn = (...bands: Band[]): Word[] => WORDS.filter(x => bands.includes(x.band));

/**
 * The word ladders: change one sound and you have a different word and a different picture.
 *
 * Every step differs from the one before it in exactly one sound in the same place, which is the
 * only way the exercise works - and the tests hold the chains to that, so a chain cannot quietly
 * rot when a word is renamed. `poot` to `pot` is the most valuable rung in the game: nothing else
 * makes the difference between a long and a short vowel that plain.
 */
export const LADDERS: string[][] = [
  ['bus', 'bos', 'bot', 'bok', 'hok', 'hek'],
  ['kat', 'kam', 'kom', 'kop', 'pop', 'pot'],
  ['vis', 'vos', 'bos', 'bok'],
  ['pen', 'pet', 'pot', 'pop'],
  ['maan', 'man', 'mat', 'kat', 'kam'],
  ['boom', 'boot', 'poot', 'pot', 'pet', 'pen'],
];

/** Which sound changed between two words of the same shape, or -1 if they are not one step apart. */
export function stepBetween(a: string[], b: string[]): number {
  if (a.length !== b.length) return -1;
  let at = -1;
  for (let i = 0; i < a.length; i++) {
    if (a[i] === b[i]) continue;
    if (at >= 0) return -1;
    at = i;
  }
  return at;
}

export interface Sentence {
  /** the words, in the order they go */
  nl: string[];
  en: string;
  /** the drawn scene that says the same thing without words */
  scene: string;
}

/**
 * Short sentences, three or four words, and each one has a picture of itself.
 *
 * They are the last level because a sentence is the first place reading stops being a trick with
 * letters and starts being something somebody said. The little words - de, het, een, ik - are the
 * ones a child meets a hundred times a day and never sounds out, so they are here whole.
 */
export const SENTENCES: Sentence[] = [
  { nl: ['de', 'zon', 'schijnt'], en: 'the sun is shining', scene: 'sun' },
  { nl: ['de', 'vis', 'zwemt'], en: 'the fish is swimming', scene: 'fish' },
  { nl: ['de', 'boot', 'vaart'], en: 'the boat is sailing', scene: 'boat' },
  { nl: ['de', 'kat', 'slaapt'], en: 'the cat is asleep', scene: 'cat' },
  { nl: ['de', 'koe', 'eet', 'gras'], en: 'the cow is eating grass', scene: 'cow' },
  { nl: ['ik', 'zie', 'een', 'uil'], en: 'I can see an owl', scene: 'owl' },
  { nl: ['de', 'muis', 'eet', 'kaas'], en: 'the mouse is eating cheese', scene: 'mouse' },
  { nl: ['het', 'schaap', 'loopt', 'weg'], en: 'the sheep is walking away', scene: 'sheep' },
  { nl: ['de', 'trein', 'rijdt', 'hard'], en: 'the train is going fast', scene: 'train' },
  { nl: ['de', 'bij', 'vliegt', 'weg'], en: 'the bee is flying away', scene: 'bee' },
];

/** Every word that turns up in a sentence, so the rack can offer a wrong one that still fits. */
export const SENTENCE_WORDS: string[] = Array.from(new Set(SENTENCES.flatMap(s => s.nl))).sort();

// ---------------------------------------------------------------- the American English book

/**
 * The words the English half of Letterbos is built out of.
 *
 * Until 2026-12-02 an American child playing in English built the Dutch words - *kat*, *maan* -
 * with an English caption over the picture. Now the English half has its own list, spelled the
 * American way and laid out the way an American classroom teaches reading: short vowels, then
 * digraphs, the silent e, vowel teams, and blends.
 *
 * Every word is drawn with a picture that already exists (the second column names it), because
 * the picture is the only prompt a quiet game has. That is also why the list is shorter than the
 * Dutch one: a word only goes in when there is a drawing that can only be that word.
 */
const RAW_EN: Array<[string, string, Band]> = [
  // ---- three letters, one short vowel
  ['bus', 'bus', 'short'], ['cat', 'kat', 'short'], ['pen', 'pen', 'short'], ['sun', 'zon', 'short'],
  ['hen', 'kip', 'short'], ['cap', 'pet', 'short'], ['bag', 'zak', 'short'], ['net', 'net', 'short'],
  ['pot', 'pot', 'short'], ['rat', 'rat', 'short'], ['six', 'zes', 'short'], ['mug', 'kop', 'short'],
  ['man', 'man', 'short'], ['mat', 'mat', 'short'], ['fox', 'vos', 'short'], ['hat', 'hoed', 'short'],
  ['mop', 'dweil', 'short'], ['nut', 'noot', 'short'],

  // ---- two letters, one sound: sh, ch, th, ck, ng, ll, gg
  ['fish', 'vis', 'digraph'], ['ship', 'schip', 'digraph'], ['sock', 'sok', 'digraph'],
  ['bell', 'bel', 'digraph'], ['ring', 'ring', 'digraph'], ['bench', 'bank', 'digraph'],
  ['thumb', 'duim', 'digraph'], ['doll', 'pop', 'digraph'], ['egg', 'ei', 'digraph'],

  // ---- the quiet e at the end, which makes the vowel say its name
  ['bone', 'bot', 'magic'], ['rose', 'roos', 'magic'], ['gate', 'hek', 'magic'], ['five', 'vijf', 'magic'],
  ['nose', 'neus', 'magic'], ['hole', 'gat', 'magic'], ['vase', 'vaas', 'magic'], ['bike', 'fiets', 'magic'],
  ['prize', 'prijs', 'magic'], ['snake', 'slang', 'magic'],

  // ---- vowel teams. The 'pair' words carry ee/ea or oa/ow: one sound, two spellings
  ['sail', 'zeil', 'team'], ['snail', 'slak', 'team'], ['train', 'trein', 'team'], ['moon', 'maan', 'team'],
  ['roof', 'dak', 'team'],
  ['tree', 'boom', 'pair'], ['sheep', 'schaap', 'pair'], ['bee', 'bij', 'pair'], ['cheese', 'kaas', 'pair'],
  ['wheel', 'wiel', 'pair'], ['street', 'straat', 'pair'], ['beach', 'strand', 'pair'], ['peacock', 'pauw', 'pair'],
  ['boat', 'boot', 'pair'], ['goat', 'geit', 'pair'], ['coat', 'jas', 'pair'], ['soap', 'zeep', 'pair'],
  ['snow', 'sneeuw', 'pair'], ['bowl', 'kom', 'pair'],

  // ---- consonants side by side, each still heard
  ['crab', 'krab', 'blend'], ['flag', 'vlag', 'blend'], ['plant', 'plant', 'blend'], ['plank', 'plank', 'blend'],
  ['belt', 'riem', 'blend'], ['twig', 'tak', 'blend'], ['clog', 'klomp', 'blend'],
];

export const WORDS_EN: Word[] = RAW_EN.map(([w, pic, band]) => ({ w, en: w, pic, band, parts: splitWord(w, 'en') }));

const INDEX_EN: Record<string, Word> = Object.fromEntries(WORDS_EN.map(x => [x.w, x]));

/** The word list of this book. */
export const wordsOf = (book: Book): Word[] => (book === 'en' ? WORDS_EN : WORDS);

export const byWordIn = (book: Book, w: string): Word | undefined => (book === 'en' ? INDEX_EN[w] : INDEX[w]);

export const wordsInBook = (book: Book, ...bands: Band[]): Word[] => wordsOf(book).filter(x => bands.includes(x.band));

/** One sound changes, and it is a different word with a different picture: the same idea in English. */
export const LADDERS_EN: string[][] = [
  ['man', 'mat', 'hat', 'cat', 'cap'],
  ['rat', 'mat', 'man'],
  ['pen', 'hen'],
  ['net', 'nut'],
];

export const laddersOf = (book: Book): string[][] => (book === 'en' ? LADDERS_EN : LADDERS);

/**
 * The English sentences, on the same ten scenes as the Dutch ones. Short, and made of words a
 * first grader meets every day; `nl` holds the words in order, as it does for the Dutch rows, so
 * the game handles both the same way.
 */
export const SENTENCES_EN: Sentence[] = [
  { nl: ['the', 'sun', 'is', 'hot'], en: 'the sun is hot', scene: 'sun' },
  { nl: ['a', 'fish', 'can', 'swim'], en: 'a fish can swim', scene: 'fish' },
  { nl: ['the', 'boat', 'can', 'float'], en: 'the boat can float', scene: 'boat' },
  { nl: ['the', 'cat', 'naps'], en: 'the cat naps', scene: 'cat' },
  { nl: ['the', 'cow', 'eats', 'grass'], en: 'the cow eats grass', scene: 'cow' },
  { nl: ['I', 'see', 'an', 'owl'], en: 'I see an owl', scene: 'owl' },
  { nl: ['the', 'mouse', 'eats', 'cheese'], en: 'the mouse eats cheese', scene: 'mouse' },
  { nl: ['the', 'sheep', 'walks', 'off'], en: 'the sheep walks off', scene: 'sheep' },
  { nl: ['the', 'train', 'is', 'fast'], en: 'the train is fast', scene: 'train' },
  { nl: ['the', 'bee', 'can', 'fly'], en: 'the bee can fly', scene: 'bee' },
];

export const SENTENCE_WORDS_EN: string[] = Array.from(new Set(SENTENCES_EN.flatMap(s => s.nl))).sort();

export const sentencesOf = (book: Book): Sentence[] => (book === 'en' ? SENTENCES_EN : SENTENCES);
export const sentenceWordsOf = (book: Book): string[] => (book === 'en' ? SENTENCE_WORDS_EN : SENTENCE_WORDS);
