// Tippy Plank: the rules (pure: no page, no clock; the server runs the same code).
// One seesaw for both: a plank on a pivot with `k` spots each side of it (`sp`: 2k numbers, left end first; 0 an
// empty spot, a crate its weight, a balloon its lift as a negative number). X's side is the left, O's the right. Two
// things are on show before every turn (`items`; `choice` 1: one): a crate (1 to `crateMax`) pushes its spot down, a
// balloon (1 to `balloonMax`) lifts it. A move takes one of them and puts it on an empty spot, `{ k, at }`, either
// side: a crate on your own side or a balloon on theirs both tip the plank your way, and every spot holds one thing
// only. The thing left stays on show for whoever plays here next, and a new one is drawn beside it (the move's rng:
// the server's online). The plank's lean is the sum of each thing's weight times its distance from the pivot
// (`plankLean`: below 0 it leans X's way). A lean of `tip` or more tips it over and that side's player takes the
// square, whoever placed the thing; a plank with every spot full belongs to the side it leans to, a level one is a
// draw. Nothing hidden. One player alone can fill every spot.
import { needRng, randInt } from '../../core/random.js';
import { tuneLive } from '../../core/tune.js';

export const PLKT = { drop: 380, tilt: 520, hold: 360, fall: 900 };   // ms: the thing coming down, the plank swinging to its new lean, the result, a tip-over's slide
export function plankCfg(t) {
  const num = (v, d, lo, hi) => { const x = Number(v); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.round(x))) : d; };
  return { out: t.order !== 'any', choice: num(t.choice, 2, 1, 2), k: num(t.spots, 5, 3, 5), tip: num(t.tip, 10, 4, 40), crateMax: num(t.crateMax, 3, 1, 4), balloonMax: num(t.balloonMax, 2, 1, 3), balloons: num(t.balloons, 35, 0, 80) };
}
// A thing drawn: a balloon `balloons`% of the time, each size as likely.
export function plankDraw(c, rng) { return randInt(rng, 100) < c.balloons ? -(1 + randInt(rng, c.balloonMax)) : 1 + randInt(rng, c.crateMax); }
export function create(type, rng) {
  const c = plankCfg(tuneLive(type));
  return { type, v: 1, k: c.k, out: c.out, tip: c.tip, cm: c.crateMax, bm: c.balloonMax, bp: c.balloons, sp: new Array(2 * c.k).fill(0), items: Array.from({ length: c.choice }, () => plankDraw(c, needRng(rng))), roll: 0, last: null };
}
export const plankPos = (k, i) => (i < k ? i - k : i - k + 1);     // a spot's place: -k..-1 on X's side, 1..k on O's
export function plankLean(k, sp) { let s = 0; for (let i = 0; i < sp.length; i++) s += sp[i] * plankPos(k, i); return s; }
export const plankSide = lean => (lean < 0 ? 'X' : lean > 0 ? 'O' : null);
// The spots a thing may go on: every empty one, or (`out`: the plank fills from the pivot outwards) the empty spot
// nearest the pivot on each side.
export function plankFreeOf(k, sp, out) {
  if (!out) return sp.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
  const r = [];
  for (let i = k - 1; i >= 0; i--) if (!sp[i]) { r.push(i); break; }
  for (let i = k; i < 2 * k; i++) if (!sp[i]) { r.push(i); break; }
  return r;
}
export const plankFree = mini => plankFreeOf(mini.k, mini.sp, !!mini.out);
// A move: { k, at }: which of the things on show (0 or 1) and the empty spot it goes on.
export const plankOk = (mini, m) => !!m && typeof m === 'object' && !Array.isArray(m) && Number.isInteger(m.k) && m.k >= 0 && m.k < mini.items.length && Number.isInteger(m.at) && m.at >= 0 && m.at < mini.sp.length && plankFree(mini).includes(m.at);
export function apply(mini, p, m, rng, idx) {
  if (!plankOk(mini, m)) return { ok: false, reason: m && typeof m === 'object' && mini.sp[m.at] ? 'taken' : 'bad' };
  rng = needRng(rng);
  const from = plankLean(mini.k, mini.sp), item = mini.items[m.k];
  mini.sp[m.at] = item;
  const lean = plankLean(mini.k, mini.sp), full = mini.sp.every(v => v), over = Math.abs(lean) >= mini.tip;
  mini.last = { by: p, at: m.at, k: m.k, item, from, lean, over, full };
  mini.roll = randInt(rng, 1e6);                                    // (of no meaning: never the same under two draws, so a phone never takes its own guess at the next thing for the server's)
  if (over || full) {
    const w = plankSide(lean); mini.last.w = w;
    if (!w) return { ok: true, outcome: 'draw', note: 'tie' };
    return w === p ? { ok: true, outcome: 'win', note: over ? 'tipped' : 'leans' } : { ok: true, outcome: 'win', winner: w, note: 'gift' };
  }
  mini.items[m.k] = plankDraw({ crateMax: mini.cm, balloonMax: mini.bm, balloons: mini.bp }, rng);   // the thing not taken stays on show; a new one takes the other's place
  return { ok: true, outcome: 'continue', note: 'put' };
}
export function timeoutClose(mini, p) { return null; }
export function publicView(mini) { return { type: 'plank', v: mini.v, k: mini.k, out: mini.out, tip: mini.tip, cm: mini.cm, bm: mini.bm, bp: mini.bp, sp: mini.sp.slice(), items: mini.items.slice(), roll: mini.roll || 0, last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null }; }
export function randomMove(mini, p, rng, from, empties) { return { k: Math.floor(rng() * mini.items.length), at: from(plankFree(mini)) }; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.plk = Object.assign(JSON.parse(JSON.stringify(mini.last)), { next: mini.last.over || mini.last.full ? null : mini.items[mini.last.k] }); }
export function flashMs(f, winLen, won) { const l = f.plk; return !l ? 300 : PLKT.drop + PLKT.tilt + PLKT.hold + (l.over ? PLKT.fall : 0); }
