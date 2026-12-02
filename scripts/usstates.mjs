/**
 * The outlines of the fifty states for the English Wereldatlas, made once and checked in.
 *
 * Source: Natural Earth, "Admin 1 - States, Provinces" at 1:50m, the variant with the Great Lakes
 * cut out, which is public domain (naturalearthdata.com). The file is not shipped and not checked
 * in; this script reads it from wherever it was downloaded and writes `src/games/atlas/usstates.ts`.
 *
 *   node scripts/usstates.mjs path/to/ne_50m_admin_1_states_provinces_lakes.geojson
 *
 * What it does to the shapes, and why:
 *  - simplified to about 0.06 degrees (Douglas-Peucker), the same "a shape a child recognises"
 *    detail as the Dutch provinces, and rounded to two decimals;
 *  - islands smaller than a fingertip on a phone are dropped (the Florida Keys stay as Florida's
 *    main shape; the hundreds of Alaskan islands go);
 *  - Alaska and Hawaii are moved into the bottom-left corner, scaled down, the way every school
 *    map of the United States shows them. A child drops them where the map shows them, so the
 *    shapes are stored where they are drawn. The facts say how far away they really are;
 *  - the District of Columbia is left out: it is a city, and it is a pin on the cities level.
 */

import { readFileSync, writeFileSync } from 'node:fs';

const src = process.argv[2];
if (!src) { console.error('usage: node scripts/usstates.mjs <natural-earth admin-1 geojson>'); process.exit(1); }
const geo = JSON.parse(readFileSync(src, 'utf8'));

/** The view of the lower forty-eight in `geo.ts`; the squash of longitude there is 0.8. */
const KX = 0.8;
/** Where the insets go, in that view's longitude and latitude. */
const INSETS = {
  AK: { box: [-125.5, 22.8, -114.5, 29.3], kx: 0.47 },
  HI: { box: [-113.5, 22.8, -107.0, 26.2], kx: 0.94 },
};

const TOL = 0.06;

function perpDist(p, a, b) {
  const [x, y] = p, [x1, y1] = a, [x2, y2] = b;
  const dx = x2 - x1, dy = y2 - y1;
  const len = dx * dx + dy * dy;
  if (len === 0) return Math.hypot(x - x1, y - y1);
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len));
  return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
}

function simplify(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    let best = -1, bestD = 0;
    for (let i = a + 1; i < b; i++) {
      const d = perpDist(pts[i], pts[a], pts[b]);
      if (d > bestD) { bestD = d; best = i; }
    }
    if (bestD > tol && best > 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

const area = ring => {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return Math.abs(a / 2);
};

function boundsOf(rings) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

/** Move a state into its inset: keep its own shape (its own squash), fit it into the box. */
function inset(rings, { box, kx }) {
  const flat = rings.map(r => r.map(([lon, lat]) => [lon * kx, lat]));
  const [x0, y0, x1, y1] = boundsOf(flat);
  const [bx0, by0, bx1, by1] = box;
  const s = Math.min(((bx1 - bx0) * KX) / (x1 - x0), (by1 - by0) / (y1 - y0));
  const ox = bx0 * KX + ((bx1 - bx0) * KX - (x1 - x0) * s) / 2;
  const oy = by0 + ((by1 - by0) - (y1 - y0) * s) / 2;
  return flat.map(r => r.map(([x, y]) => [(ox + (x - x0) * s) / KX, oy + (y - y0) * s]));
}

const out = [];
for (const f of geo.features) {
  const p = f.properties;
  if (p.admin !== 'United States of America' || p.postal === 'DC') continue;
  const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
  // outer rings only: a state's holes are lakes, and the board draws the lakes itself
  let rings = polys.map(poly => poly[0])
    // the Aleutians run past 180 degrees; the few islands on the far side are left out
    .filter(r => !(p.postal === 'AK' && r.some(([lon]) => lon > 0)));
  const biggest = Math.max(...rings.map(area));
  // anything under a twentieth of the state's main shape, or truly tiny, is an island to drop
  const minIsland = p.postal === 'HI' ? 0.02 : Math.max(0.05, biggest * 0.05);
  rings = rings.filter(r => area(r) >= Math.min(minIsland, biggest));
  if (INSETS[p.postal]) rings = inset(rings, INSETS[p.postal]);
  const tol = INSETS[p.postal] ? TOL * 0.6 : TOL;
  rings = rings.map(r => simplify(r.slice(0, -1), tol)).filter(r => r.length >= 4)
    .map(r => r.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]));
  out.push({ postal: p.postal, en: p.name, nl: p.name_nl || p.name, rings });
}
out.sort((a, b) => a.en.localeCompare(b.en));

// A colour each, never the same as a neighbour's: greedy colouring over "shares a border", where a
// border is two outlines coming within a few kilometres of each other. Six colours, the same ones
// as the Dutch provinces, so the two maps look like one atlas.
const TONES = ['#e0803f', '#3f8fbf', '#7a9c46', '#c96a8c', '#d8a83c', '#5e9e6a'];
const touches = (a, b) => a.rings.some(ra => b.rings.some(rb => ra.some(([x, y]) => rb.some(([u, v]) => Math.abs(x - u) < 0.12 && Math.abs(y - v) < 0.12))));
const byDegree = out.map((st, i) => ({ i, n: out.filter((o, j) => j !== i && touches(st, o)).map(o => out.indexOf(o)) }));
byDegree.sort((a, b) => b.n.length - a.n.length);
const tone = new Map();
for (const { i, n } of byDegree) {
  const used = new Set(n.map(j => tone.get(j)));
  tone.set(i, TONES.find(t => !used.has(t)) ?? TONES[i % TONES.length]);
}
out.forEach((st, i) => { st.tone = tone.get(i); });

const ring = r => `P(${r.map(([x, y]) => `[${x}, ${y}]`).join(', ')})`;
const body = out.map(s => `  ${s.postal}: { en: ${JSON.stringify(s.en)}, nl: ${JSON.stringify(s.nl)}, tone: '${s.tone}', rings: [\n    ${s.rings.map(ring).join(',\n    ')},\n  ] },`).join('\n');
const points = out.reduce((a, s) => a + s.rings.reduce((b, r) => b + r.length, 0), 0);

writeFileSync('src/games/atlas/usstates.ts', `/**
 * The fifty states as outlines, generated by \`scripts/usstates.mjs\` from Natural Earth (public
 * domain, 1:50m admin-1 with the lakes cut out). Do not edit by hand: change the script and run it
 * again. Alaska and Hawaii are drawn in the bottom-left corner, scaled down, as on a school map.
 * ${out.length} states, ${points} points.
 */

import type { Pt, Ring } from './geo';

const P = (...pts: Array<[number, number]>): Ring => pts as Pt[];

export const STATE_SHAPES: Record<string, { en: string; nl: string; tone: string; rings: Ring[] }> = {
${body}
};
`);
console.log(`${out.length} states, ${points} points`);
