// Drop a Pin: the computer. It never reads the photo. It stands in for a player: it takes the photo's place, puts it out
// by the error a person of its level makes from the picture alone (the hunch; its own first pin from then
// on), then judges the miles each pin on the map was told (both players') with an error of its own, and drops
// its pin on the place on land that fits them all best. Every pin of its is on land where people live (land.js), a far-off speck of an
// island only once a pin was told it is within \`CLOSE\` miles. So it closes in on a place as a person does with a map,
// Easy loosely, Hard tightly, and never finds one it has no reason to.
import { gaussOf, makeRng } from '../../core/random.js';
import { tune } from '../../core/tune.js';
import { LAND, SPECKS } from './land.js';
import { gpLeft, gpMiles, gpPhoto, gpPlace, gpPoints, gpRadius } from './rules.js';

const CLOSE = 1500, LV = { easy: 'Easy', normal: '', hard: 'Hard' }, r1 = v => Math.round(v * 10) / 10;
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
const miss = (typical, rng) => typical * Math.exp(0.8 * gaussOf(rng));   // (the miles off from the picture alone: usually near `typical`, now and then a wild one)
export function needs(pm, p) {
  const c = tune(pm);
  if (!gpRadius(pm)) return Math.max(1, (c.target - pm.score[p]) / Math.max(50, gpPoints(c, c.aiFar)));
  return gpLeft(pm, p) <= 0 ? 9 : Math.max(1, 3.5 - 0.4 * pm.guesses.length);
}
export function best(pm, me, rng, style, ctx) {
  const c = tune(pm), level = ctx && ctx.level ? ctx.level : 'normal', off = knob(c, gpRadius(pm) ? 'aiOff' : 'aiFar', level), ph = gpPhoto(pm, me), at = gpPlace(ph);
  if (!gpRadius(pm)) { const mi = miss(off, rng); return { move: landAt(at, mi, rng), q: pm.score[me] + gpPoints(c, off) >= c.target ? 0.5 : 0 }; }
  const first = pm.guesses.find(g => g.by === me), hunch = first || landAt(at, miss(off, rng), rng), key = `geopin:${ph}:${me}`, read = knob(c, 'aiRead', level) / (100 + 40 * Math.max(0, pm.guesses.length - 6));   // (once it has dropped a pin of its own, that was its hunch; with many pins down it takes more care, so it always gets there)
  const facts = pm.guesses.map((g, i) => { const r = makeRng(`${key}:${i}:${g.lat}:${g.lon}`); return { g, mi: g.mi * Math.max(0.2, 1 + read * gaussOf(r)), s: Math.max(120, read * g.mi, g.mi >= 3000 ? 400 : 0) }; });
  let pick = hunch, low = Infinity;
  if (facts.length) for (const [lat, lon] of facts.some(f => f.g.mi <= CLOSE) ? [...LAND, ...SPECKS] : LAND) {
    let s = gpMiles(lat, lon, hunch.lat, hunch.lon) / off; s = s * s * 0.5;
    for (const f of facts) { const d = gpMiles(lat, lon, f.g.lat, f.g.lon), e = (d - f.mi) / f.s; s += Math.min(30, e * e) + (d < Math.min(c.radius * 0.8, 400) ? 40 : 0); if (s > low) break; }
    if (s < low) { low = s; pick = { lat, lon }; }
  }
  return { move: { lat: r1(pick.lat), lon: r1(pick.lon) }, q: Math.min(0.6, 0.12 + 0.12 * pm.guesses.length) };
}
