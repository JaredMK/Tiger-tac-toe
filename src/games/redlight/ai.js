// The computer chooses a reaction time on the public view. It learns the actual
// warning only during playback in rules.js, just as a player sees each cue.
import { gaussOf } from '../../core/random.js';
import { redCfg, redWaits } from './rules.js';

export function needs(pm, p) {
  if (redWaits(pm, p)) return 1;
  const c = redCfg(pm);
  return Math.max(1, (c.length - pm.pos[p]) / (c.speed * (c.min + c.max) / 2000));
}
export function best(pm, me, rng, style, ctx) {
  if (redWaits(pm, me)) return { move: 'claim', q: 1 };
  const c = redCfg(pm), level = c.skill === 'match' ? ctx?.level : c.skill;
  const mean = c.ai[level] ?? c.ai.normal;
  const reaction = Math.max(60, Math.min(900, Math.round((mean + gaussOf(rng) * 50) * c.telegraph / 300)));
  const need = (c.length - pm.pos[me]) * 1000 / c.speed;
  const q = Math.max(0, Math.min(1, (c.max + reaction - need) / Math.max(1, c.max - c.min)));
  return { move: { reaction }, q };
}
export function lead(pm) {
  return pm.pos.X > pm.pos.O ? 'X' : pm.pos.O > pm.pos.X ? 'O' : '';
}
