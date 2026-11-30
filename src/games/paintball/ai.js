// Paintball: the computer's play. Nothing tells it where the other player is (a wall drawn afresh, or a pick it never
// sees), so every wall is as good a shot as another, and with picks it hides behind a wall drawn at random: any
// pattern would be one to read. The same at every level.
import { pbCfg } from './rules.js';

export function needs(pm, p) { const c = pbCfg(pm); return Math.max(1, (c.hits - pm.hits[p]) * pm.walls); }   // (a shot in `walls` hits)
export function best(pm, me, rng, style, ctx) {
  const s = Math.floor(rng() * pm.walls), c = pbCfg(pm);
  return { move: pm.mode === 'pick' ? { s, h: Math.floor(rng() * pm.walls) } : { s }, q: c.hits - pm.hits[me] <= 1 ? 1 / pm.walls : 0 };
}
