// Drop a Pin: the rules (pure: no page, no clock; the server runs the same code).
// A street-level photo, and a pin dropped on a world map where the player thinks it was taken: the move `{ lat, lon }`,
// each to a tenth of a degree. **Every guess has a photo of its own** (December 2026, Jared; `v: 2`): the one on show
// (`ph`) is guessed at once, by whoever guesses next; then its place is shown to both and the next photo comes up, drawn
// with the move's rng (the server's online). The two modes (TUNE `mode`, read from the square):
//   radius (the default)  a guess within `radius` miles of its photo's place takes the square. `guesses` guesses each
//     (0, the default: no limit); one who has used them all can't guess here any more (canMove) and the other plays on;
//     both out is a draw, the square resets.
//   points  a guess scores up to `maxPts` by how near the pin is (gpPoints: half of it every `half` miles); first to
//     `target` takes the square.
// Neither is ever decided by who was closest: nobody is made to come back to a square, so each player can win it alone.
// No photo twice: none in the square (`used`), and none either player has had before (gpDraw's `seen`: core/recentwords.js'
// list `p`, kept on the phone and by the server for each player) until they have had every one; then the ones they had
// longest ago come round first.
// The photo's number is public and its place is in photos.js, which ships with the page (as Letter Hive's words do);
// someone who reads the page's code can look it up.
// A square from before (one photo for the whole square, or a pile by its seed) plays on by these rules (gpUp).
import { needRng, randInt } from '../../core/random.js';
import { freshest } from '../../core/recentwords.js';
import { tune, tuneLive } from '../../core/tune.js';
import { other } from '../../core/util.js';
import { PHOTOS } from './photos.js';

// A guess on show (ms): the pin falls (drop), then the miles or the points (say), then the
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
export const gpUsed = (mini, p) => (mini.n && mini.n[p]) || 0;     // (the guesses p has made here)
export const gpLeft = (mini, p) => { const n = tune(mini).guesses; return gpRadius(mini) && n ? Math.max(0, n - gpUsed(mini, p)) : Infinity; };
export const PINS = 12;                                           // how many of the last pins a square keeps (the miniature's)
// The photos this phone can show: all of them, but in the iOS app with no connection the ones inside it alone (ui/words.js sets it).
let reach = () => PHOTOS.length;
export function setPhotoReach(f) { reach = f; }
// The next photo's number: none of the square's own, none of `seen` (the latest first) while there are others, else one of the tenth seen longest ago.
export function gpDraw(rng, seen, used = []) {
  const n = Math.max(1, Math.min(PHOTOS.length, reach())), all = Array.from({ length: n }, (q, i) => i), open = all.filter(i => !used.includes(i)), pool = freshest(open.length ? open : all, seen, i => i, 0.1);
  return pool[randInt(needRng(rng), pool.length)];
}
// A square dealt before `v: 2`: its pins cleared, its points and its guesses kept, the photo it was on (or one by its seed) up next.
export function gpUp(mini) {
  if (mini.v === 2) return;
  const old = Array.isArray(mini.guesses) ? mini.guesses : [], left = p => old.filter(g => g.by === p).length;
  if (!Number.isInteger(mini.ph) || !PHOTOS[mini.ph]) mini.ph = (Number(mini.seed) || 0) % PHOTOS.length;
  if (gpRadius(mini)) mini.n = { X: left('X'), O: left('O') };
  delete mini.seed;
  Object.assign(mini, { v: 2, used: [mini.ph], guesses: [], last: mini.last && Number.isInteger(mini.last.ph) ? mini.last : null });
}
export const gpPoints = (c, mi) => Math.round(c.maxPts * Math.pow(2, -Math.max(0, mi - 25) / c.half) / 10) * 10;

export function create(type, rng, opts) {
  const mode = tuneLive(type).mode === 'points' ? 'points' : 'radius', ph = gpDraw(rng, opts && opts.skip && opts.skip.p);
  return Object.assign({ type, v: 2, mode, ph, used: [ph], n: { X: 0, O: 0 }, guesses: [], last: null }, mode === 'points' ? { score: { X: 0, O: 0 } } : {});
}
const deg = (v, m) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= m;
export function apply(mini, p, m, rng, idx, x, skip) {
  if (!m || typeof m !== 'object' || !deg(m.lat, 90) || !deg(m.lon, 180)) return { ok: false, reason: 'bad' };
  gpUp(mini);
  if (gpLeft(mini, p) <= 0) return { ok: false, reason: 'out' };
  const c = tune(mini), lat = Math.round(m.lat * 10) / 10, lon = Math.round(m.lon * 10) / 10, ph = mini.ph, at = gpPlace(ph), off = gpMiles(lat, lon, at.lat, at.lon), mi = gpRound(off);
  const next = r => { mini.ph = gpDraw(rng, skip && skip.p, mini.used); mini.used.unshift(mini.ph); return r; };   // (the photo for the guess after this one; the latest first)
  mini.n[p]++;
  mini.guesses = mini.guesses.concat({ by: p, lat, lon, mi }).slice(-PINS);
  mini.last = { by: p, ph, lat, lon, mi };
  if (!gpRadius(mini)) {
    const from = mini.score[p], pts = gpPoints(c, off), to = Math.min(c.target, from + pts);
    mini.score[p] = to; Object.assign(mini.last, { pts, from, to });
    return to >= c.target ? { ok: true, outcome: 'win', note: 'won' } : next({ ok: true, outcome: 'continue', note: 'scored' });
  }
  if (off <= c.radius) { mini.last.hit = 1; return { ok: true, outcome: 'win', note: 'found' }; }
  if (gpLeft(mini, p) > 0) return next({ ok: true, outcome: 'continue', note: 'far' });
  if (gpLeft(mini, other(p)) > 0) return next({ ok: true, outcome: 'continue', note: 'out' });
  mini.last.tie = 1;
  return { ok: true, outcome: 'draw', note: 'tie' };
}
export function canMove(mini, p) { return gpLeft(mini, p) > 0; }
export function timeoutClose() { return null; }                  // (a pin not yet confirmed is this phone's alone: nothing is played)
export function publicView(mini) {
  return Object.assign({ type: mini.type, v: mini.v, mode: mini.mode, ph: mini.ph, n: { ...mini.n }, guesses: (mini.guesses || []).map(g => ({ ...g })), last: mini.last ? { ...mini.last } : null }, mini.score ? { score: { ...mini.score } } : {});
}
export function randomMove(mini, p, rng) { const r = needRng(rng); return { lat: Math.round((r() * 110 - 45) * 10) / 10, lon: Math.round((r() * 340 - 165) * 10) / 10 }; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.gp = mini.last ? { ...mini.last } : null; }
export function flashMs(f) { return f.gp ? GPT.flag + GPT.end : 0; }
