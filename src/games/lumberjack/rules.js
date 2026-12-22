// Lumberjack: the rules (games/shared/eye.js holds the scoring). The player is asked for a share of a log (a fraction or
// a percent) and saws it there; the guess is the cut's place from the log's left end, in thousandths of its length. Every
// log is its own length and lies in its own place, so a cut is never learned by where it is on the screen.
import { eyeRules, round1 } from '../shared/eye.js';
export const LJ = { saw: 900, fall: 380, fr: [[1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [4, 5], [1, 6], [5, 6], [2, 7], [3, 7], [4, 7], [5, 7], [1, 8], [3, 8], [5, 8], [7, 8], [2, 9], [4, 9], [5, 9], [7, 9]] };
const SPEC = {
  type: 'lumberjack',
  round(t, r) {
    let ask, at;
    if (r() < 0.5) { const f = LJ.fr[Math.floor(r() * LJ.fr.length)]; ask = f.join('/'); at = Math.round(f[0] / f[1] * 1000); }
    else { let p = 50; while (Math.abs(p - 50) < 3) p = 12 + Math.floor(r() * 77); ask = p + '%'; at = p * 10; }
    const len = Math.round(620 + r() * 300); return { ask, at, len, x: Math.round(40 + r() * (920 - len)) };
  },
  range: () => [0, 1000], off: (q, v) => round1(Math.abs(v - q.at) / 10), place: (q, e) => q.at + e * 10,
  times: () => ({ peek: 0, set: 1000, show: 2300, say: LJ.saw + LJ.fall }),
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
