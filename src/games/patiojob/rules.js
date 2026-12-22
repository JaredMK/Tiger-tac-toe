// Patio Job: the rules (games/shared/eye.js holds the scoring). A patio of an odd outline and one tile are on show; the
// guess is how many tiles cover it. The outline is a union of rectangles on a grid of half tiles (`PJ.w` by `PJ.h`), all
// in one piece, its area a whole number of tiles. Off by a share of the answer.
import { eyeRules, round1 } from '../shared/eye.js';
export const PJ = { w: 26, h: 16 };
function whole(m) {                                                 // one piece?
  const st = [m.indexOf(1)], seen = new Set(st);
  while (st.length) { const i = st.pop(), x = i % PJ.w; for (const j of [x ? i - 1 : -1, x < PJ.w - 1 ? i + 1 : -1, i - PJ.w, i + PJ.w]) if (j >= 0 && m[j] && !seen.has(j)) { seen.add(j); st.push(j); } }
  return seen.size === m.reduce((a, b) => a + b, 0);
}
const SPEC = {
  type: 'patiojob',
  round(t, r) {
    let m = null, n = 0;
    for (let k = 0; k < 400; k++) {
      m = new Array(PJ.w * PJ.h).fill(0);
      for (let j = 2 + Math.floor(r() * 3); j > 0; j--) {
        const w = 5 + Math.floor(r() * 13), h = 4 + Math.floor(r() * 9), x = Math.floor(r() * (PJ.w - w + 1)), y = Math.floor(r() * (PJ.h - h + 1));
        for (let a = y; a < y + h; a++) for (let b = x; b < x + w; b++) m[a * PJ.w + b] = 1;
      }
      n = m.reduce((a, b) => a + b, 0) / 4;
      if (Number.isInteger(n) && n >= 14 && n <= 70 && whole(m)) break;
      m = null;
    }
    if (!m) { m = new Array(PJ.w * PJ.h).fill(0); for (let a = 2; a < 10; a++) for (let b = 4; b < 16; b++) m[a * PJ.w + b] = 1; n = 24; }
    return { n, m };
  },
  range: () => [1, 104], off: (q, v) => round1(Math.abs(v - q.n) / q.n * 100), place: (q, e) => q.n * (1 + e / 100),
  times: () => ({ peek: 0, set: 1200, show: 2300, say: 1500 }),
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
