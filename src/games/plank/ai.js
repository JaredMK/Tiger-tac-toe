// Tippy Plank: the computer's play. The thing in hand is known; the things to come are chance. Every level takes a
// spot that tips the plank its way and never one that tips it the other way while another spot will do. Easy is Normal with
// its mistakes (`aiMissEasy`: either thing on any empty spot).
import { other } from '../../core/util.js';
import { plankFree, plankFreeOf, plankLean } from './rules.js';

const sign = p => (p === 'X' ? -1 : 1);
// Every thing that can be drawn with its chance: [[item, chance]].
export function plankItems(pm) {
  const out = [], pb = (pm.bp || 0) / 100;
  for (let w = 1; w <= pm.cm; w++) out.push([w, (1 - pb) / pm.cm]);
  for (let w = 1; w <= pm.bm; w++) if (pb > 0) out.push([-w, pb / pm.bm]);
  return out;
}
// What a plank is worth to `me` once a thing is on it (lean and spots as given): a win, a loss or its lean.
function settled(pm, sp, me) {
  const lean = plankLean(pm.k, sp) * sign(me), full = sp.every(v => v);
  if (lean >= pm.tip || (full && lean > 0)) return 1000;
  if (-lean >= pm.tip || (full && lean < 0)) return -1000;
  return full ? 0 : null;
}
// What `p` can best make of the things on show (`items`) on these spots: its lean after (a tip its way 1000).
function reply(pm, sp, items, p) {
  let best = -Infinity;
  for (const it of items) for (const i of plankFreeOf(pm.k, sp, !!pm.out)) {
    sp[i] = it; let v = settled(pm, sp, p); if (v == null) v = plankLean(pm.k, sp) * sign(p); sp[i] = 0;
    if (v > best) best = v;
  }
  return best === -Infinity ? 0 : best;
}
export function needs(pm, p) {
  const lean = plankLean(pm.k, pm.sp) * sign(p), free = plankFree(pm).length;
  return Math.max(1, Math.min(Math.ceil(free / 2) + 0.5, (pm.tip - lean) / (pm.k * 1.4)));
}
// Normal: the thing and spot that leave the plank leaning furthest its way. Hard: less what the other side should
// expect to make of the thing left and the one drawn beside it (exact over the draw).
export function best(pm, me, rng, style, ctx) {
  const hard = ctx && ctx.level === 'hard', free = plankFree(pm), o = other(me), sp = pm.sp.slice(), scored = [];
  pm.items.forEach((item, k) => {
    for (const i of free) {
      sp[i] = item;
      let v = settled(pm, sp, me);
      if (v == null) {
        v = plankLean(pm.k, sp) * sign(me);
        if (hard) { const rest = pm.items.filter((x, j) => j !== k); let e = 0; for (const [it, ch] of plankItems(pm)) e += ch * reply(pm, sp, rest.concat([it]), o); v = v - 0.9 * (e + v); }
      }
      sp[i] = 0; scored.push({ m: { k, at: i }, v });
    }
  });
  const top = Math.max(...scored.map(x => x.v)), tops = scored.filter(x => x.v >= top - 1e-9);
  return { move: tops[Math.floor(rng() * tops.length)].m, q: top >= 1000 ? 1 : 0.1 };
}
