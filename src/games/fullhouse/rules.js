// Full House: the rules (games/shared/eye.js holds the scoring). A theater of `FH.rows` by `FH.cols` seats; the curtain
// opens for `look` ms on a crowd of n in seats drawn at random; the guess is how many. Off by a share of the crowd.
import { eyeRules, round1 } from '../shared/eye.js';
export const FH = { rows: 8, cols: 13, open: 260 };
const SPEC = {
  type: 'fullhouse',
  round(t, r) {
    const lo = Math.min(t.nMin, t.nMax), hi = Math.max(t.nMin, t.nMax), n = lo + Math.floor(r() * (hi - lo + 1)), all = Array.from({ length: FH.rows * FH.cols }, (_, i) => i);
    for (let i = 0; i < n; i++) { const j = i + Math.floor(r() * (all.length - i)); [all[i], all[j]] = [all[j], all[i]]; }
    return { n, seats: all.slice(0, n), look: t.look };
  },
  range: () => [1, FH.rows * FH.cols], off: (q, v) => round1(Math.abs(v - q.n) / q.n * 100), place: (q, e) => q.n * (1 + e / 100),
  times: q => ({ peek: q.look + 2 * FH.open + 150, set: 900, show: 2100, say: 1300 }),
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
