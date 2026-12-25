// Drop a Pin: the computer. It never reads the photo. It stands in for a player: it takes the photo's place, puts it out
// by the error a person of its level makes from the picture alone, and drops its pin on a place on land where people live
// (land.js) about that far away. Every photo is a new one, so no guess tells it anything about the next.
import { gaussOf } from '../../core/random.js';
import { tune } from '../../core/tune.js';
import { LAND } from './land.js';
import { gpLeft, gpMiles, gpPlace, gpPoints, gpRadius } from './rules.js';

const SPREAD = 0.8, LV = { easy: 'Easy', normal: '', hard: 'Hard' };
const knob = (c, k, level) => c[k + (LV[level] || '')];
// A place on land about `mi` miles from a point: one of the places there (land.js), oftener one with a climate like it
// (as far from the equator: snow is never taken for the tropics); none at that distance, the one nearest to it.
function landAt(at, mi, rng) {
  const near = 150 + 0.15 * mi; let sum = 0, alt = null, low = Infinity; const pool = [];
  for (const [lat, lon] of LAND) {
    const e = Math.abs(gpMiles(at.lat, at.lon, lat, lon) - mi), d = (Math.abs(lat) - Math.abs(at.lat)) / 12;
    if (e < low) { low = e; alt = { lat, lon }; }
    if (e <= near) pool.push([sum += 0.05 + Math.exp(-d * d), lat, lon]);
  }
  const r = rng() * sum, hit = pool.find(q => r < q[0]);
  return hit ? { lat: hit[1], lon: hit[2] } : alt;
}
const miss = (typical, rng) => typical * Math.exp(SPREAD * gaussOf(rng));   // (the miles off from the picture alone: usually near `typical`, now and then a wild one)
// The chance that a guess usually `off` miles out lands within `r` (the normal curve, as near as a play needs it).
const hit = (off, r) => 1 / (1 + Math.exp(-1.7 * Math.log(Math.max(1, r) / off) / SPREAD));
export function needs(pm, p) {
  const c = tune(pm);
  if (!gpRadius(pm)) return Math.max(1, (c.target - pm.score[p]) / Math.max(50, gpPoints(c, c.aiFar)));
  return gpLeft(pm, p) <= 0 ? 9 : Math.max(1, Math.min(8, 0.7 / hit(c.aiOff, c.radius)));
}
export function best(pm, me, rng, style, ctx) {
  const c = tune(pm), off = knob(c, gpRadius(pm) ? 'aiOff' : 'aiFar', ctx && ctx.level ? ctx.level : 'normal');
  return { move: landAt(gpPlace(pm.ph), miss(off, rng), rng), q: gpRadius(pm) ? hit(off, c.radius) : pm.score[me] + gpPoints(c, off) >= c.target ? 0.5 : 0 };
}
