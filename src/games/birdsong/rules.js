// Bird Song: the rules (games/shared/eye.js holds the scoring). Two birds sing a low note and a high one, `gap` semitones
// apart; the player slides a third bird's note to halfway between. The guess is its pitch in cents over the lowest note
// there is (`BS.base`); off by a share of the gap. One end of the slider (either one) lies well beyond
// its note and the other near it (`lo`, `hi`), so the slider's middle is never the answer. With the sound off the same notes are shades (view.js).
import { eyeRules, round1 } from '../shared/eye.js';
export const BS = { sing: 700, rest: 250 };
const SPEC = {
  type: 'birdsong',
  round(t, r) {
    const gap = 5 + Math.floor(r() * 9), a = 500 + Math.floor(r() * 700), b = a + gap * 100, near = 100 + Math.floor(r() * 150), far = 500 + Math.floor(r() * 400), low = r() < 0.5;
    return { a, b, gap, lo: a - (low ? near : far), hi: b + (low ? far : near), first: r() < 0.5 ? 'a' : 'b' };
  },
  range: q => [q.lo, q.hi], off: (q, v) => round1(Math.abs(v - (q.a + q.b) / 2) / (q.b - q.a) * 100), place: (q, e) => (q.a + q.b) / 2 + e / 100 * (q.b - q.a),
  times: () => ({ peek: 2 * BS.sing + BS.rest + 200, set: 1200, show: 2700, say: 1900 }),
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
