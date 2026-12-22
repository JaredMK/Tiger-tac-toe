// Leftover Pizza: the rules (games/shared/eye.js holds the scoring). A box opens for `look` ms on what is left of a
// pizza: one to three pieces (`cut`: [from, to] in tenths of a percent round the crust); the guess is the percent left.
import { eyeRules } from '../shared/eye.js';
export const LP = { open: 260 };
const SPEC = {
  type: 'leftover',
  round(t, r) {
    let left = 50; while (left % 25 === 0) left = 11 + Math.floor(r() * 79);
    const k = 1 + Math.floor(r() * 3), share = tot => { const w = Array.from({ length: k }, () => 0.35 + r()), s = w.reduce((a, b) => a + b, 0), o = w.map(x => Math.floor(x / s * tot)); o[0] += tot - o.reduce((a, b) => a + b, 0); return o; };
    const on = share(left * 10), gap = share(1000 - left * 10), cut = []; let a = Math.floor(r() * 1000);
    for (let i = 0; i < k; i++) { cut.push([a, a + on[i]]); a += on[i] + gap[i]; }
    return { left, cut, look: t.look };
  },
  range: () => [1, 99], off: (q, v) => Math.abs(v - q.left), place: (q, e) => q.left + e,
  times: q => ({ peek: q.look + 2 * LP.open + 150, set: 900, show: 1900, say: 800 }),
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
