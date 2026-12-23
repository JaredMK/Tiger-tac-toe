// Marble Toss: the computer's play (the roll, `v: 3`: rules.js marbleRun). For every hole it tries setting the marble
// down at places along the strip on each side of the table and rolling it at the hole's middle at
// a few speeds (to die at the hole, a little past it, well past it); each such toss is weighed by what the real roll
// gives over a fixed set of tosses with its level's hand error (the angle off by `aiAng` thousandths of a turn of a
// radian, the speed by `aiPow` %), the points never more than are needed, and it makes the one worth most on average,
// with that error. Its mistakes (`aiMiss<Level>`, `worse`): its best toss at another hole.
import { gaussOf } from '../../core/random.js';
import { MARB, marbleCfg, marbleShot, marbleRun } from './rules.js';

// A fixed set of normal pairs (the same every time: the engine never draws from Math.random), for the weighing.
let NORM_ = null;
const norm = () => NORM_ || (NORM_ = (() => {
  let a = 0x2545f491;
  const u = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return (a + 0.5) / 4294967296; };
  return Array.from({ length: 28 }, () => [gaussOf(u), gaussOf(u)]);
})());
const PAST = [0, 0.5, 1];   // (how fast the marble still is at the hole's middle, as a share of the speed it drops at)
// A toss off by an angle (radians) and a share of its speed.
function bent(c, m, da, dp) {
  const cs = Math.cos(da), sn = Math.sin(da), k = 1 + dp;
  let dx = (m.dx * cs - m.dy * sn) * k, dy = (m.dx * sn + m.dy * cs) * k;
  const s = Math.hypot(dx, dy), t = Math.max(c.vmin, Math.min(c.vmax, s));
  if (s > 0 && t !== s) { dx *= t / s; dy *= t / s; }
  return { x: m.x, y: m.y, dx: Math.round(dx * 10) / 10, dy: Math.round(dy * 10) / 10 };
}
const errOf = (c, level) => c.ai[level] || c.ai.normal;
const CACHE = new Map();
const SPOTS = [0.12, 0.31, 0.5, 0.69, 0.88];   // (places along each wall's strip a toss is tried from)
// Every toss it weighs, each with what the fixed set of unsteady tosses scored (`got`: a hole's number or -1 a toss).
function tosses(pm, level) {
  const c = marbleCfg(pm), [ea, ep] = errOf(c, level);
  const key = JSON.stringify([pm.holes, c.rim, c.vmin, c.vmax, c.mu, c.e, c.drop, c.pull, ea, ep]);
  if (CACHE.has(key)) return CACHE.get(key);
  const out = [], NORM = norm(), W = MARB.w, H = MARB.h, starts = [];
  for (const f of SPOTS) starts.push([c.rim, H * f], [W - c.rim, H * f], [W * f, c.rim], [W * f, H - c.rim]);
  pm.holes.forEach((h, j) => {
    for (const [sx, sy] of starts) {
      const d = Math.hypot(h.x - sx, h.y - sy);
      for (const q of PAST) {
        const v0 = c.drop * q, sp = Math.sqrt(2 * c.mu * d + v0 * v0);
        if (sp < c.vmin * 1.15 || sp > c.vmax) continue;                 // (too near to roll to rest there, or out of reach)
        const m = marbleShot(c, sx, sy, h.x, h.y, sp);
        if (!m) continue;
        const got = NORM.map(([ga, gp]) => { const b = bent(c, m, ga * ea / 1000, gp * ep / 100); return marbleRun(c, pm.holes, b.x, b.y, b.dx, b.dy).hole; });
        out.push({ j, m, got, pr: got.filter(g => g === j).length / got.length });
      }
    }
  });
  if (!out.length) { const h = pm.holes[0]; out.push({ j: 0, m: marbleShot(c, c.rim, MARB.h / 2, h.x, h.y, c.vmin), got: [-1], pr: 0 }); }
  if (CACHE.size > 60) CACHE.clear();
  CACHE.set(key, out);
  return out;
}
function options(pm, me, level) {
  const c = marbleCfg(pm), need = Math.max(1, c.target - pm.score[me]);
  return tosses(pm, level).map(o => ({ j: o.j, m: o.m, pr: o.pr, ev: o.got.reduce((s, g) => s + (g >= 0 ? Math.min(need, pm.holes[g].v) : 0), 0) / o.got.length })).sort((a, b) => b.ev - a.ev);
}
export function needs(pm, p) { const c = marbleCfg(pm), need = c.target - pm.score[p]; if (need <= 0) return 0; const o = options(pm, p, 'normal')[0]; return Math.max(1, need / Math.max(0.2, (o ? o.ev : 0) * c.marbles)); }
function toss(pm, e, level, rng) { const c = marbleCfg(pm), [ea, ep] = errOf(c, level); return bent(c, e.m, gaussOf(rng) * ea / 1000, gaussOf(rng) * ep / 100); }
export function best(pm, me, rng, style, ctx) {
  const c = marbleCfg(pm), level = (ctx && ctx.level) || 'normal', e = options(pm, me, level)[0];
  return { move: toss(pm, e, level, rng), q: pm.holes[e.j].v >= c.target - pm.score[me] ? e.pr : 0 };
}
// A weaker toss a person might make (the mistake rate, core/ai.js aiSlip): its best toss at another hole than the one
// worth most, with the level's error.
export function worse(pm, me, rng, ctx) {
  const level = (ctx && (ctx.diff || ctx.level)) || 'normal', all = options(pm, me, level), seen = new Set([all[0].j]), opts = [];
  for (const o of all) if (!seen.has(o.j)) { seen.add(o.j); opts.push(o); }
  if (!opts.length) return null;
  return toss(pm, opts[Math.floor(rng() * opts.length)], level, rng);
}
