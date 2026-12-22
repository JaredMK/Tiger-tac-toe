// Drop a Pin: the rules (pure: no page, no clock; the server runs the same code).
// A street-level photo, and a pin dropped on a world map where the player thinks it was taken: the move `{ lat, lon }`,
// each to a tenth of a degree. The two modes (TUNE `mode`, read from the square):
//   radius (the default)  one photo for both players. A guess within `radius` miles of the place takes the square; any
//     other says how far off it was, rounded (gpRound: "6k miles away"), and stays on the map for both (`guesses`).
//     Each player has `guesses` guesses (0: no limit); one who has used them all can't guess here any more (canMove)
//     and the other plays on; both out is a draw, the square resets (Higher/Lower's rule).
//   points  each player their own photos, a new one every turn (gpPhoto: from the square's public seed, never the same
//     for both, none twice), scoring up to `maxPts` by how near the pin is (gpPoints: half of it every `half` miles);
//     first to `target` takes the square.
// Neither is ever decided by who was closest: nobody is made to come back to a square, so each player can win it alone.
// The photo's number is public and its place is in photos.js, which ships with the page (as Letter Hive's words do), so
// a move is the same worked out anywhere and shows at once online; someone who reads the page's code can look it up.
import { makeRng, needRng, randInt, shuffle } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';
import { other } from '../../core/util.js';
import { PHOTOS } from './photos.js';

// A guess on show (ms): the pin falls (drop), then the miles or the points (say), then on a find, a draw or a score the
// place itself (flag); how long it stays.
export const GPT = { drop: 420, say: 820, flag: 1150, hold: 900, end: 1500 };
export const EARTH = 3958.8;                                     // miles
const rad = Math.PI / 180;
export function gpMiles(la1, lo1, la2, lo2) {
  const a = Math.sin((la2 - la1) * rad / 2), b = Math.sin((lo2 - lo1) * rad / 2);
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(a * a + Math.cos(la1 * rad) * Math.cos(la2 * rad) * b * b)));
}
// How far off a guess is said to be: thousands past 3,000 miles, hundreds past 1,000, fifties under it (never 0).
export const gpRound = mi => (mi >= 2950 ? Math.round(mi / 1000) * 1000 : mi >= 975 ? Math.round(mi / 100) * 100 : Math.max(50, Math.round(mi / 50) * 50));
export const gpPlace = ph => { const q = PHOTOS[ph]; return { lat: q[0], lon: q[1], name: q[2] }; };
export const gpRadius = mini => mini.mode !== 'points';
export const gpUsed = (mini, p) => (mini.guesses || []).filter(g => g.by === p).length;
export const gpLeft = (mini, p) => { const n = tune(mini).guesses; return gpRadius(mini) && n ? Math.max(0, n - gpUsed(mini, p)) : Infinity; };
// Points: the photo of p's nth turn. One shuffled pile a square, X's from the even places and O's from the odd.
const piles = new Map();
export function gpPhoto(mini, p, n) {
  if (gpRadius(mini)) return mini.ph;
  let pile = piles.get(mini.seed);
  if (!pile) { pile = shuffle(PHOTOS.map((q, i) => i), makeRng(`geopin:${mini.seed}`)); if (piles.size > 60) piles.clear(); piles.set(mini.seed, pile); }
  return pile[((n == null ? mini.n[p] : n) * 2 + (p === 'O' ? 1 : 0)) % pile.length];
}
export const gpPoints = (c, mi) => Math.round(c.maxPts * Math.pow(2, -Math.max(0, mi - 25) / c.half) / 10) * 10;

export function create(type, rng) {
  needRng(rng);
  const mode = tuneLive(type).mode === 'points' ? 'points' : 'radius';
  return mode === 'points' ? { type, mode, seed: randInt(rng, 1e9), score: { X: 0, O: 0 }, n: { X: 0, O: 0 }, last: null } : { type, mode, ph: randInt(rng, PHOTOS.length), guesses: [], last: null };
}
const deg = (v, m) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= m;
export function apply(mini, p, m, rng, idx) {
  if (!m || typeof m !== 'object' || !deg(m.lat, 90) || !deg(m.lon, 180)) return { ok: false, reason: 'bad' };
  if (gpLeft(mini, p) <= 0) return { ok: false, reason: 'out' };
  const c = tune(mini), lat = Math.round(m.lat * 10) / 10, lon = Math.round(m.lon * 10) / 10, ph = gpPhoto(mini, p), at = gpPlace(ph), off = gpMiles(lat, lon, at.lat, at.lon), mi = gpRound(off);
  if (!gpRadius(mini)) {
    const from = mini.score[p], pts = gpPoints(c, off), to = Math.min(c.target, from + pts);
    mini.score[p] = to; mini.n[p]++;
    mini.last = { by: p, ph, lat, lon, mi, pts, from, to };
    return to >= c.target ? { ok: true, outcome: 'win', note: 'won' } : { ok: true, outcome: 'continue', note: 'scored' };
  }
  mini.guesses.push({ by: p, lat, lon, mi });
  mini.last = { by: p, ph, lat, lon, mi };
  if (off <= c.radius) { mini.last.hit = 1; return { ok: true, outcome: 'win', note: 'found' }; }
  if (gpLeft(mini, p) > 0) return { ok: true, outcome: 'continue', note: 'far' };
  if (gpLeft(mini, other(p)) > 0) return { ok: true, outcome: 'continue', note: 'out' };
  mini.last.tie = 1;
  return { ok: true, outcome: 'draw', note: 'tie' };
}
export function canMove(mini, p) { return gpLeft(mini, p) > 0; }
export function timeoutClose() { return null; }                  // (a pin not yet confirmed is this phone's alone: nothing is played)
export function publicView(mini) {
  const v = { type: mini.type, mode: mini.mode, last: mini.last ? { ...mini.last } : null };
  return gpRadius(mini) ? Object.assign(v, { ph: mini.ph, guesses: (mini.guesses || []).map(g => ({ ...g })) }) : Object.assign(v, { seed: mini.seed, score: { ...mini.score }, n: { ...mini.n } });
}
export function randomMove(mini, p, rng) { const r = needRng(rng); return { lat: Math.round((r() * 110 - 45) * 10) / 10, lon: Math.round((r() * 340 - 165) * 10) / 10 }; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.gp = mini.last ? { ...mini.last } : null; }
// The place is shown once nothing is left to guess there: a find, a draw, every points turn.
export const gpShown = l => !!l && (l.hit || l.tie || l.pts != null);
export function flashMs(f) { return gpShown(f.gp) ? GPT.flag + GPT.end : GPT.say + GPT.hold; }
