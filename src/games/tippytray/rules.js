// Tippy Tray: the rules (games/shared/eye.js holds the scoring). A tray carries a solid pudding of an odd outline; the
// guess is where along the tray one finger holds it level: under the middle of its weight. The outline is `TT.k` heights
// (0 to 100) at even steps along the tray joined by straight lines; its middle of weight is worked out exactly.
import { eyeRules, round1 } from '../shared/eye.js';
export const TT = { k: 7 };
export function ttMid(h) {                                          // the outline's middle of weight, 0 to 1 along the tray
  let a = 0, m = 0; const w = 1 / (h.length - 1);
  for (let i = 0; i < h.length - 1; i++) { const p = h[i], s = h[i + 1], x = i * w; a += (p + s) / 2 * w; m += w * (x * (p + s) / 2 + w * (p + 2 * s) / 6); }
  return m / a;
}
const SPEC = {
  type: 'tippytray',
  round(t, r) {
    let h = null, mid = 0.5;
    for (let k = 0; k < 80; k++) {
      h = Array.from({ length: TT.k }, (_, i) => Math.round((i === 0 || i === TT.k - 1 ? 8 : 14) + r() * (i === 0 || i === TT.k - 1 ? 60 : 86))); mid = ttMid(h);
      if (Math.abs(mid - 0.5) >= 0.05 && Math.abs(mid - 0.5) <= 0.2) break;
    }
    return { h, mid: Math.round(mid * 1000) };
  },
  range: () => [0, 1000], off: (q, v) => round1(Math.abs(v - q.mid) / 10), place: (q, e) => q.mid + e * 10,
  times: () => ({ peek: 0, set: 1200, show: 1900, say: 1050 }),
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
