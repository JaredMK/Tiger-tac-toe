// Ramp Up: the rules (games/shared/eye.js holds the scoring). The player is asked for an angle and tilts a skate ramp to
// it with nothing to read it off; the guess is the ramp's angle in tenths of a degree.
import { eyeRules, round1 } from '../shared/eye.js';
export const RU = { roll: 620, air: 760 };
const SPEC = {
  type: 'rampup',
  round(t, r) { let d = 45; while (d % 45 === 0) d = 12 + Math.floor(r() * 64); return { deg: d }; },
  range: () => [0, 850], off: (q, v) => round1(Math.abs(v - q.deg * 10) / 10), place: (q, e) => q.deg * 10 + e * 10,
  times: () => ({ peek: 0, set: 1200, show: 2000, say: RU.roll + RU.air }),
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
