// Safety Net: the rules (games/shared/eye.js holds the scoring). A daredevil is fired from a cannon at the left; the
// first part of the flight is on show, then a bank of cloud hides the rest. The guess is where the net goes along the
// ground, 0 to 1000 across the scene; off by a share of the scene's width. The flight is a plain parabola from the
// cannon's mouth to the landing, both at the net's height.
import { eyeRules, round1 } from '../shared/eye.js';
export const SN = { x0: 110, fly: 1500, cloud: 95 };                 // the mouth's place; ms: a whole flight; the cloud's foot over the ground
// Where he is at share u of the flight: [across, up].
export const snAt = (q, u) => [SN.x0 + (q.land - SN.x0) * u, 4 * q.top * u * (1 - u)];
const SPEC = {
  type: 'safetynet',
  round(t, r) { return { land: Math.round(520 + r() * 420), top: Math.round(230 + r() * 210), seen: (t.seen + (r() * 12 - 6)) / 100 }; },
  range: () => [0, 1000], off: (q, v) => round1(Math.abs(v - q.land) / 10), place: (q, e) => q.land + e * 10,
  times: q => { const peek = Math.round(SN.fly * q.seen) + 350; return { peek, set: 900, show: 1900, say: Math.round(SN.fly * (1 - q.seen)) + 60 }; },
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
