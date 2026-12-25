// Water Works: the computer's play. The pipe in hand is known; the pipes to come are chance. A grid is scored by the
// pipes each side still needs for water to reach its garden (rules.js pipeNeed): the other side's count less its own
// (`score`; a garden that can no longer be reached counts as far away). Every level waters its own garden when it can. Normal lays the pipe that leaves the best grid. Hard
// takes from that what the other side should expect from its best answer over the three shapes it could be handed
// (`reply`). Easy is Normal with its mistakes (`aiMissEasy`: any lay).
import { other } from '../../core/util.js';
import { PIPE_SHAPES, pipeMoves, pipeNeed, pipeTry } from './rules.js';

const FAR = 9;
const need = (pm, p, cells) => { const v = pipeNeed(pm, p, cells); return v === Infinity ? FAR : v; };
export function score(pm, cells, me) { const a = need(pm, me, cells), b = need(pm, other(me), cells); return (b - a) + 0.15 * (FAR - a); }
const chance = (pm, s) => (s === 'I' ? pm.wI : s === 'L' ? pm.wL : 100 - pm.wI - pm.wL) / 100;
// The other side's expected best answer to a grid (its score from its own side), over the shape it is handed.
function reply(pm, cells, o) {
  let v = 0;
  for (const s of PIPE_SHAPES) {
    const ch = chance(pm, s); if (!(ch > 0)) continue;
    const pos = Object.assign({}, pm, { cells, offer: s }); let best = -Infinity;
    for (const m of pipeMoves(pos, o)) { const r = pipeTry(pos, o, m); if (!r) continue; const x = r.w === o ? 50 : score(pm, r.cells, o); if (x > best) best = x; }
    v += ch * (best === -Infinity ? score(pm, cells, o) : best);
  }
  return v;
}
export function needs(pm, p) { const v = pipeNeed(pm, p); return v === Infinity ? 12 : Math.max(1, v * 1.3); }
export function best(pm, me, rng, style, ctx) {
  const hard = ctx && ctx.level === 'hard', o = other(me), scored = [];
  for (const m of pipeMoves(pm, me)) {
    const r = pipeTry(pm, me, m); if (!r) continue;
    let v = r.w === me ? 1000 : score(pm, r.cells, me);
    if (!r.w && hard) v -= 0.7 * reply(pm, r.cells, o);
    scored.push({ m, v, w: r.w });
  }
  if (!scored.length) return { move: 'pass', q: 0 };
  const top = Math.max(...scored.map(x => x.v)), tops = scored.filter(x => x.v >= top - 1e-9);
  return { move: tops[Math.floor(rng() * tops.length)].m, q: top >= 1000 ? 1 : 0.1 };
}
