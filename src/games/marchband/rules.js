// Marching Band: the rules (games/shared/eye.js holds the scoring). The drummer gives `lead` beats, then drops the
// sticks; the player keeps the beat with `taps` taps. The move is the taps, `{ t: [ms, ...] }` from Start; the guess read
// from them is the time between taps on average (tenths of a ms), off by a share of the drummer's. Fewer taps than asked
// (out of time, the square left) score nothing. When the taps came is the phone's word: held out of Find Match.
import { eyeRules, round1 } from '../shared/eye.js';
import { needRng } from '../../core/random.js';
export const MB = { min: 120, over: 2600 };                          // ms: the least between two taps; how long after a tap the band gives up waiting for the next
const SPEC = {
  type: 'marchband',
  round(t, r) { const bpm = Math.min(t.bpmMin, t.bpmMax) + Math.floor(r() * (Math.abs(t.bpmMax - t.bpmMin) + 1)); return { bpm, beat: Math.round(60000 / bpm), lead: t.lead, taps: t.taps }; },
  range: q => [q.beat * 2, q.beat * 40],
  off: (q, v) => round1(Math.abs(v / 10 - q.beat) / q.beat * 100), place: (q, e) => q.beat * (10 + e / 10),
  ok(q, m) { return Array.isArray(m.t) && m.t.length <= q.taps && m.t.every((x, i) => Number.isInteger(x) && x >= (i ? m.t[i - 1] + MB.min : 0) && x <= 120000); },
  read: (q, m) => (m.t.length < q.taps ? null : Math.round((m.t[q.taps - 1] - m.t[0]) / (q.taps - 1) * 10)),
  keep: (q, m) => ({ t: m.t.slice() }),
  // the taps that average v, each a little early or late as a hand is
  make(q, v, rng) {
    const r = needRng(rng), t0 = q.beat * q.lead, iv = Math.max(MB.min + 40, v / 10), wob = Math.min(18, (iv - MB.min) / 4);
    return { t: Array.from({ length: q.taps }, (_, i) => Math.round(t0 + i * iv + (i && i < q.taps - 1 ? (r() * 2 - 1) * wob : 0))) };
  },
  times: (q, l) => ({ peek: 0, set: l.t && l.t.length ? l.t[l.t.length - 1] + 500 : q.beat * q.lead + 600, show: 1700, say: 350 }),
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
