// Marble Toss: the computer's play. It aims somewhere on the table and is off by an error of its level's size (table
// units, a normal spread each way: `aiErr`), on top of the table's own spread. On a square with the roll (`v: 2`,
// rules.js marbleRoll: a marble drops into the first hole it passes slowly enough) it weighs, for each hole, a few aim
// points on the line through the hole's middle, at it and a little past it, by what the roll gives over a fixed set
// of throws with its error (the holes in the way included) and takes the one worth most on average (its points, never
// more than are needed). A square from before (no `v`): the landing point alone, the chance of landing in a hole
// 1 - exp(-r² / 2σ²). Its mistakes (`aiMiss<Level>`, `worse`): another of its candidate throws.
import { gaussOf } from '../../core/random.js';
import { MARB, marbleCfg, marbleFlickAt, marbleRoll } from './rules.js';

const chance = (h, sd) => 1 - Math.exp(-(h.r * h.r) / (2 * sd * sd));
// A fixed set of normal pairs (the same every time: the engine never draws from Math.random), for the weighing.
let NORM_ = null;
const norm = () => NORM_ || (NORM_ = (() => {
  let a = 0x2545f491;
  const u = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return (a + 0.5) / 4294967296; };
  return Array.from({ length: 80 }, () => [gaussOf(u), gaussOf(u)]);
})());
const PAST = [0, 3, 6, 9, 12];
const CACHE = new Map();
function options(pm, me, level) {
  const c = marbleCfg(pm), err = c.ai[level] == null ? c.ai.normal : c.ai[level], sd = Math.hypot(err, c.spread), need = Math.max(1, c.target - pm.score[me]);
  if (pm.v !== 2) return pm.holes.map(h => ({ h, x: h.x, y: h.y, pr: chance(h, sd), ev: chance(h, sd) * Math.min(need, h.v) })).sort((a, b) => b.ev - a.ev);
  const key = JSON.stringify([pm.holes, c.capSpeed, c.capR, Math.round(sd * 100), need]);
  if (CACHE.has(key)) return CACHE.get(key);
  const out = [], NORM = norm();
  for (const h of pm.holes) {
    const dx = h.x - MARB.from[0], dy = h.y - MARB.from[1], L = Math.hypot(dx, dy) || 1;
    for (const past of PAST) {
      const x = h.x + dx / L * past, y = h.y + dy / L * past;
      let pts = 0, inn = 0;
      for (const [gx, gy] of NORM) { const r = marbleRoll(c, pm.holes, x + gx * sd, y + gy * sd); if (r.hole >= 0) { pts += Math.min(need, pm.holes[r.hole].v); if (pm.holes[r.hole] === h) inn++; } }
      out.push({ h, x, y, pr: inn / NORM.length, ev: pts / NORM.length });
    }
  }
  out.sort((a, b) => b.ev - a.ev);
  if (CACHE.size > 400) CACHE.clear();
  CACHE.set(key, out);
  return out;
}
export function needs(pm, p) { const c = marbleCfg(pm), need = c.target - pm.score[p]; return need <= 0 ? 0 : Math.max(1, need / Math.max(0.2, options(pm, p, 'normal')[0].ev * c.marbles)); }
export function best(pm, me, rng, style, ctx) {
  const c = marbleCfg(pm), level = (ctx && ctx.level) || 'normal', err = c.ai[level] == null ? c.ai.normal : c.ai[level], e = options(pm, me, level)[0];
  return { move: marbleFlickAt(e.x + gaussOf(rng) * err, e.y + gaussOf(rng) * err), q: e.h.v >= c.target - pm.score[me] ? e.pr : 0 };
}
// A weaker throw a person might make (the mistake rate, core/ai.js aiSlip): aimed, with the level's error, at another
// hole than the one worth most (a big hole it is unlikely to land in, or a small sure one that scores little).
export function worse(pm, me, rng, ctx) {
  const c = marbleCfg(pm), level = (ctx && (ctx.diff || ctx.level)) || 'normal', err = c.ai[level] == null ? c.ai.normal : c.ai[level], all = options(pm, me, level);
  const opts = all.filter(o => o.h !== all[0].h);
  if (!opts.length) return null;
  const e = opts[Math.floor(rng() * opts.length)];
  return marbleFlickAt(e.x + gaussOf(rng) * err, e.y + gaussOf(rng) * err);
}
