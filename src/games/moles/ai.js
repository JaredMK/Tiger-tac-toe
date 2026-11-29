// Mole Bonk: the computer's play. It stands in for a hand: each of its own moles is bonked with its level's chance
// (`aiHit`), each of the other player's by mistake with `aiOops`, and each bomb that comes up is struck with `aiBomb`
// (which ends the round there); each bonk lands part way through the mole's time up.
import { moleBag, moleCfg, moleCount, moleRound } from './rules.js';

// What a round is worth to its player at a level, about: its own moles bonked before a bomb ends it.
export function molePer(c, level) {
  const [h, , b] = c.ai[level] || c.ai.normal, bag = moleBag(c, moleCount(c)), pb = b / 100;
  let ev = 0;
  for (let k = 0; k <= bag[2]; k++) ev += (bag[0] / (bag[2] + 1)) * (h / 100) * (1 - pb) ** k;   // (the bombs split the round into stretches; each stretch is played only if every bomb before it was left alone)
  return Math.max(0.4, ev);
}
export function needs(pm, p) { const c = moleCfg(pm), need = c.target - pm.score[p]; return need <= 0 ? 0 : Math.max(1, need / molePer(c, 'normal')); }
export function best(pm, me, rng, style, ctx) {
  const c = moleCfg(pm), level = (ctx && ctx.level) || 'normal', [h, o, b] = c.ai[level] || c.ai.normal, hit = [];
  for (const [i, it] of moleRound(pm, me).entries()) {
    const d = Math.round(it.up * (0.3 + 0.55 * rng()));
    if (it.k === 2) { if (rng() < b / 100) { hit.push([i, d]); break; } } else if (rng() < (it.k === 0 ? h : o) / 100) hit.push([i, d]);
  }
  return { move: { hit }, q: c.target - pm.score[me] <= molePer(c, level) ? 0.5 : 0 };
}
