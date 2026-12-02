/**
 * Wereldatlas for an American child: the states, the big rivers and lakes, the cities, and the
 * neighbors. No canvas, no network.
 *
 * Until 2026-12-02 the English atlas began with the twelve Dutch provinces, which is where a Dutch
 * child stands and nowhere near where an American one does. The English ladder now starts here
 * and works outward the same way: home, the water, the cities, the neighbors, then the world.
 *
 * The state outlines are generated from Natural Earth (`usstates.ts`, `scripts/usstates.mjs`).
 * The rivers, the Great Lakes and the cities are traced by hand from their real coordinates at
 * about the same coarse detail, because they only have to land a finger in the right place.
 *
 * The facts are the kind a child can check in any encyclopedia, and where one carries a number it
 * is either part of a name (the Indianapolis 500) or a date. The Dutch fields hold the English
 * text: these levels are only ever dealt in English, and the Dutch atlas keeps its own ladder.
 */

import type { Feature, Pt, Ring, View } from './geo';
import { WORLD_COUNTRIES } from './geo';
import { STATE_SHAPES } from './usstates';

const P = (...pts: Array<[number, number]>): Ring => pts as Pt[];

/**
 * The lower forty-eight, with room in the bottom-left corner for Alaska and Hawaii. At 37 degrees
 * north a degree of longitude is 0.8 of a degree of latitude, which is the squash.
 */
export const US_VIEW: View = { lon0: -126, lat0: 22.3, lon1: -66.5, lat1: 49.8, kx: 0.8 };

/**
 * North America from Mexico to the top of Greenland, for the neighbors: the box round the four
 * shapes the world map has for them, with a margin. Most of it is far north, so the squash is
 * that of 55 degrees.
 */
export const NA_VIEW: View = { lon0: -146, lat0: 11, lon1: -14, lat1: 86, kx: 0.57 };

/** The corners Alaska and Hawaii are drawn in, so the board can put a frame round them. */
export const US_INSETS: Array<{ lon0: number; lat0: number; lon1: number; lat1: number }> = [
  { lon0: -125.8, lat0: 22.5, lon1: -114.2, lat1: 29.6 },
  { lon0: -113.8, lat0: 22.5, lon1: -106.7, lat1: 26.5 },
];

/** [capital, fact], per state. */
const STATE_FACTS: Record<string, [string, string]> = {
  AL: ['Montgomery', 'The rockets that took people to the Moon were built in Huntsville, Alabama.'],
  AK: ['Juneau', 'Alaska is the biggest state, far up in the north. On this map it is drawn small, in the corner.'],
  AZ: ['Phoenix', 'The Grand Canyon is in Arizona. The Colorado River dug it out over millions of years.'],
  AR: ['Little Rock', 'Arkansas has a park where anyone may dig for diamonds and keep what they find.'],
  CA: ['Sacramento', 'More people live in California than in any other state. The tallest trees on Earth, the redwoods, grow here.'],
  CO: ['Denver', 'The Rocky Mountains run right through Colorado. Its capital, Denver, is called the Mile High City.'],
  CT: ['Hartford', 'Connecticut was one of the thirteen colonies that became the first United States.'],
  DE: ['Dover', 'Delaware was the first state: it was the first to sign the Constitution, in 1787.'],
  FL: ['Tallahassee', 'Florida has sea on three sides, and alligators live in its swamps, the Everglades.'],
  GA: ['Atlanta', 'Georgia grows more peanuts than any other state.'],
  HI: ['Honolulu', 'Hawaii is a row of islands made by volcanoes, far out in the Pacific Ocean. On this map it is drawn in the corner.'],
  ID: ['Boise', 'Idaho grows more potatoes than any other state.'],
  IL: ['Springfield', 'Chicago, in Illinois, is where one of the very first skyscrapers was built.'],
  IN: ['Indianapolis', 'Indiana holds the Indianapolis 500, a car race of five hundred miles round one track.'],
  IA: ['Des Moines', 'Iowa is covered in farms and grows more corn than nearly any other state.'],
  KS: ['Topeka', 'Kansas is right in the middle of the country, flat, with fields of wheat as far as you can see.'],
  KY: ['Frankfort', 'Kentucky has Mammoth Cave, the longest cave anyone has found anywhere in the world.'],
  LA: ['Baton Rouge', 'The Mississippi River reaches the sea in Louisiana, past New Orleans, the city where jazz began.'],
  ME: ['Augusta', 'Maine is famous for lobsters, and for its rocky coast full of lighthouses.'],
  MD: ['Annapolis', 'Maryland wraps around Chesapeake Bay, the biggest bay in the country, full of blue crabs.'],
  MA: ['Boston', 'The Pilgrims sailed the Mayflower to Massachusetts, more than four hundred years ago.'],
  MI: ['Lansing', 'Michigan is two pieces of land, and it touches four of the five Great Lakes.'],
  MN: ['Saint Paul', 'Minnesota is called the Land of 10,000 Lakes, and it has even more than that.'],
  MS: ['Jackson', 'Mississippi is named after the river that runs along its whole western side.'],
  MO: ['Jefferson City', 'The Gateway Arch in St. Louis, Missouri, is the tallest arch in the world.'],
  MT: ['Helena', 'The first Tyrannosaurus rex ever found was dug up in Montana.'],
  NE: ['Lincoln', 'Nebraska is prairie and farmland, and huge flocks of cranes rest there every spring.'],
  NV: ['Carson City', 'Nevada is the driest state: much of it is desert.'],
  NH: ['Concord', 'Mount Washington, in New Hampshire, has had some of the strongest winds ever measured.'],
  NJ: ['Trenton', 'Thomas Edison worked on his light bulb in a laboratory in New Jersey.'],
  NM: ['Santa Fe', 'New Mexico has White Sands, a desert of sand as white as snow.'],
  NY: ['Albany', 'New York City is the biggest city in the country, and the Statue of Liberty stands in its harbor.'],
  NC: ['Raleigh', 'The Wright brothers flew the first airplane in North Carolina, over the sand dunes of Kitty Hawk.'],
  ND: ['Bismarck', 'North Dakota grows more sunflowers than any other state.'],
  OH: ['Columbus', 'Neil Armstrong, the first person to walk on the Moon, was born in Ohio.'],
  OK: ['Oklahoma City', 'Oklahoma lies in Tornado Alley, where tornadoes spin across the plains in spring.'],
  OR: ['Salem', 'Crater Lake, in Oregon, fills the hole a volcano left behind. It is the deepest lake in the country.'],
  PA: ['Harrisburg', 'The Declaration of Independence was signed in Philadelphia, Pennsylvania.'],
  RI: ['Providence', 'Rhode Island is the smallest state.'],
  SC: ['Columbia', 'Sea turtles crawl up the beaches of South Carolina at night to lay their eggs.'],
  SD: ['Pierre', 'The faces of four presidents are carved into a mountain in South Dakota: Mount Rushmore.'],
  TN: ['Nashville', 'Tennessee has the Great Smoky Mountains, the most visited national park in the country.'],
  TX: ['Austin', 'Texas is the biggest of the states that touch each other, and it was once a country of its own.'],
  UT: ['Salt Lake City', 'Utah has Arches National Park, where wind and water have made thousands of stone arches.'],
  VT: ['Montpelier', 'Vermont makes more maple syrup than any other state.'],
  VA: ['Richmond', 'Eight presidents were born in Virginia, more than in any other state.'],
  WA: ['Olympia', 'Washington is the only state named after a president: George Washington, the first one.'],
  WV: ['Charleston', 'West Virginia is the only state that lies entirely in the Appalachian Mountains.'],
  WI: ['Madison', 'Wisconsin is the state of cows and cheese: it makes more cheese than any other.'],
  WY: ['Cheyenne', 'Yellowstone, the first national park in the world, is mostly in Wyoming. Its geysers shoot hot water into the air.'],
};

/** The fifty states, as pieces. */
export const US_STATES: Feature[] = Object.entries(STATE_SHAPES).map(([postal, s]) => {
  const [cap, fact] = STATE_FACTS[postal] ?? ['', ''];
  return {
    id: `us_${postal.toLowerCase()}`, nl: s.nl, en: s.en, kind: 'province', tone: s.tone,
    rings: s.rings, capNl: cap, capEn: cap, cont: 'na', factNl: fact, factEn: fact,
  };
});

/** The big rivers and the Great Lakes, which is the water an American classroom map shows. */
export const US_WATERS: Feature[] = [
  {
    id: 'us_mississippi', nl: 'Mississippi', en: 'The Mississippi', kind: 'water', tone: '#2f7fc4',
    path: P([-95.2, 47.2], [-94.4, 46.4], [-93.3, 45.0], [-91.6, 44.0], [-91.2, 42.5], [-90.9, 41.4],
      [-91.4, 40.4], [-90.2, 38.6], [-89.4, 37.0], [-89.6, 35.8], [-90.1, 35.1], [-91.1, 33.8],
      [-91.0, 32.3], [-91.6, 31.0], [-91.2, 30.5], [-90.1, 29.95], [-89.4, 29.2]),
    factNl: '', factEn: 'The Mississippi starts as a stream you can step across in Minnesota and ends as a huge river in the Gulf of Mexico.',
  },
  {
    id: 'us_missouri', nl: 'Missouri', en: 'The Missouri', kind: 'water', tone: '#3a92d6',
    path: P([-111.5, 45.9], [-111.3, 47.5], [-109.0, 47.9], [-106.0, 48.0], [-104.0, 48.0],
      [-102.0, 47.5], [-100.8, 46.8], [-100.4, 44.4], [-98.5, 43.0], [-96.6, 42.5], [-96.0, 41.3],
      [-95.0, 39.7], [-94.6, 39.1], [-92.5, 38.6], [-90.2, 38.8]),
    factNl: '', factEn: 'The Missouri is the longest river in the country. It flows into the Mississippi near St. Louis.',
  },
  {
    id: 'us_ohio', nl: 'Ohio', en: 'The Ohio', kind: 'water', tone: '#2a6fae',
    path: P([-80.0, 40.4], [-80.6, 40.0], [-81.6, 39.0], [-82.6, 38.6], [-84.5, 39.1], [-85.7, 38.3],
      [-86.7, 37.9], [-87.6, 37.9], [-88.1, 37.5], [-89.1, 37.0]),
    factNl: '', factEn: 'The Ohio starts in Pittsburgh, where two rivers meet, and joins the Mississippi at the bottom of Illinois.',
  },
  {
    id: 'us_colorado', nl: 'Colorado', en: 'The Colorado', kind: 'water', tone: '#4aa3d8',
    path: P([-105.8, 40.4], [-107.3, 39.5], [-108.6, 39.1], [-109.6, 38.6], [-110.3, 37.6], [-111.5, 36.9],
      [-112.1, 36.1], [-113.9, 36.0], [-114.5, 35.5], [-114.6, 34.3], [-114.6, 32.7], [-114.9, 31.9]),
    factNl: '', factEn: 'The Colorado River carved the Grand Canyon. So much of its water is used on the way that it hardly reaches the sea.',
  },
  {
    id: 'us_riogrande', nl: 'Rio Grande', en: 'The Rio Grande', kind: 'water', tone: '#3a92d6',
    path: P([-106.9, 37.8], [-106.0, 36.3], [-106.7, 34.8], [-106.9, 33.0], [-106.5, 31.8], [-105.0, 30.7],
      [-104.5, 29.6], [-103.1, 29.0], [-102.4, 29.8], [-101.0, 29.6], [-100.3, 28.3], [-99.5, 27.5],
      [-98.6, 26.3], [-97.2, 25.95]),
    factNl: '', factEn: 'For a long way the Rio Grande is the border: Texas on one bank, Mexico on the other.',
  },
  {
    id: 'us_columbia', nl: 'Columbia', en: 'The Columbia', kind: 'water', tone: '#2f7fc4',
    path: P([-117.6, 49.0], [-118.2, 48.0], [-119.0, 47.9], [-119.9, 47.0], [-119.3, 46.2], [-120.9, 45.7],
      [-122.0, 45.6], [-122.8, 45.9], [-123.4, 46.2], [-124.0, 46.25]),
    factNl: '', factEn: 'The Columbia comes down from Canada and forms the border between Washington and Oregon on its way to the Pacific.',
  },
  {
    id: 'us_superior', nl: 'Bovenmeer', en: 'Lake Superior', kind: 'water', tone: '#5fb5e0',
    rings: [P([-92.0, 46.7], [-90.5, 46.6], [-88.4, 46.9], [-87.4, 46.5], [-85.0, 46.5], [-84.6, 46.6],
      [-84.8, 47.5], [-85.8, 47.9], [-87.5, 48.7], [-88.4, 48.5], [-89.4, 48.0], [-90.8, 47.6])],
    factNl: '', factEn: 'Lake Superior is the biggest of the Great Lakes, so big that it has waves like the sea.',
  },
  {
    id: 'us_michigan', nl: 'Michiganmeer', en: 'Lake Michigan', kind: 'water', tone: '#5fb5e0',
    rings: [P([-87.8, 41.7], [-86.8, 41.8], [-86.2, 42.5], [-86.5, 43.5], [-86.2, 44.5], [-85.6, 45.0],
      [-85.0, 45.8], [-85.6, 46.0], [-86.6, 45.9], [-87.6, 45.2], [-87.7, 44.4], [-87.6, 43.2], [-87.9, 42.5])],
    factNl: '', factEn: 'Lake Michigan is the only Great Lake that lies entirely inside the United States.',
  },
  {
    id: 'us_huron', nl: 'Huronmeer', en: 'Lake Huron', kind: 'water', tone: '#5fb5e0',
    rings: [P([-84.6, 45.9], [-83.5, 46.1], [-82.0, 46.0], [-80.7, 45.9], [-80.0, 45.0], [-81.3, 44.9],
      [-81.7, 44.0], [-82.4, 43.0], [-82.6, 43.6], [-83.4, 44.0], [-83.3, 44.8], [-84.0, 45.5])],
    factNl: '', factEn: 'Lake Huron is shared with Canada and has thousands of islands in it.',
  },
  {
    id: 'us_erie', nl: 'Eriemeer', en: 'Lake Erie', kind: 'water', tone: '#5fb5e0',
    rings: [P([-83.4, 41.7], [-82.5, 41.4], [-81.2, 41.7], [-80.0, 42.1], [-79.0, 42.7], [-79.8, 42.8],
      [-81.0, 42.6], [-82.2, 42.0], [-83.1, 42.0])],
    factNl: '', factEn: 'Lake Erie is the shallowest Great Lake. Its water pours over Niagara Falls on the way to Lake Ontario.',
  },
  {
    id: 'us_ontario', nl: 'Ontariomeer', en: 'Lake Ontario', kind: 'water', tone: '#5fb5e0',
    rings: [P([-79.8, 43.3], [-79.0, 43.25], [-77.5, 43.3], [-76.3, 43.5], [-76.2, 44.1], [-77.0, 44.0],
      [-78.5, 43.9], [-79.4, 43.7])],
    factNl: '', factEn: 'Lake Ontario is the last of the Great Lakes. From here the water flows down the St. Lawrence River to the ocean.',
  },
].map(f => ({ ...f, factNl: f.factEn } as Feature));

const city = (id: string, en: string, at: Pt, fact: string): Feature =>
  ({ id: `us_${id}`, nl: en, en, kind: 'city', at, factNl: fact, factEn: fact, tone: '#d0553c', cont: 'na' });

export const US_CITIES: Feature[] = [
  city('washington', 'Washington, D.C.', [-77.04, 38.9], 'The capital. The President lives and works here, in the White House.'),
  city('newyork', 'New York', [-74.0, 40.71], 'The biggest city in the country. More than eight million people live here.'),
  city('losangeles', 'Los Angeles', [-118.24, 34.05], 'The city where most films are made, in a part of it called Hollywood.'),
  city('chicago', 'Chicago', [-87.63, 41.88], 'Chicago lies on Lake Michigan and is the biggest city in the middle of the country.'),
  city('houston', 'Houston', [-95.37, 29.76], 'Mission Control is in Houston: the people who guide astronauts in space work here.'),
  city('miami', 'Miami', [-80.19, 25.76], 'Miami is near the southern tip of Florida, warm all year round.'),
  city('seattle', 'Seattle', [-122.33, 47.61], 'Seattle is in the far north-west, between the sea and snowy mountains.'),
  city('sanfrancisco', 'San Francisco', [-122.42, 37.77], 'The Golden Gate Bridge crosses the water at the entrance to San Francisco Bay.'),
  city('denver', 'Denver', [-104.99, 39.74], 'Denver is right next to the Rocky Mountains, a mile above the sea.'),
  city('boston', 'Boston', [-71.06, 42.36], 'Boston is one of the oldest cities in the country, on the coast of Massachusetts.'),
  city('neworleans', 'New Orleans', [-90.07, 29.95], 'New Orleans sits on the Mississippi, close to where it reaches the sea.'),
  city('phoenix', 'Phoenix', [-112.07, 33.45], 'Phoenix is a big city in the desert, where it is very hot in summer.'),
];

/**
 * The neighbors, on the map of North America: the same shapes the world map uses, so the two
 * boards agree. The United States is a piece here too: the first thing to find on a map of the
 * neighbors is where you are standing yourself.
 */
const fromWorld = (id: string, fact: string): Feature => {
  const f = WORLD_COUNTRIES.find(c => c.id === id);
  if (!f) throw new Error(`no world country ${id}`);
  return { ...f, id: `na_${id}`, factEn: fact, factNl: fact };
};

export const NA_COUNTRIES: Feature[] = [
  fromWorld('verenigdestaten', 'This is where you live. Fifty states, from the Atlantic to the Pacific, and Alaska and Hawaii further away.'),
  fromWorld('canada', 'Canada is the neighbor to the north, the second biggest country in the world. Its capital is Ottawa.'),
  fromWorld('mexico', 'Mexico is the neighbor to the south. The Aztecs and the Maya built their cities there.'),
  fromWorld('groenland', 'Greenland is the biggest island in the world, almost all of it covered in ice.'),
];
