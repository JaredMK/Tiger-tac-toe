// Palette Duel: the rules (pure: no page, no clock; the server runs the same code).
// Jared's idea (December 2026), after the daily color of his own Perfect Palette: ONE target color for both players and
// one list of guesses. A move is a recipe, `{ r, y, b, k, w }`: squirts of red, yellow, blue, black and white, 1 to
// `squirts` in all (Paint Mix's paints and its color arithmetic: paintmix/rules.js, whole numbers, the same on every
// phone and the server). The mix's match to the target (0 to 100%) is shown to both, with the recipe, as a guess in
// Wordle is: `mini.g`, every guess in order { by, m: the recipe as five digits (PM_KEYS' order), pct }. The first mix to
// reach `need` (100%) takes the square, so one player guessing alone always gets there. A color already guessed here is
// refused ('tried'), whoever guessed it and whatever recipe makes it, so no turn is spent on an answer already on show.
// The target (`mini.t`, its color alone: the recipe that made it is never kept) is drawn at the deal from the colors a
// day's color comes from in Perfect Palette: 2 to 4 paints, 4 to `hard` squirts, clearly a color (never a gray or a
// mud), and no mix of 3 squirts or fewer makes it. Nothing is hidden and nothing by chance at a move.
import { colorKey, freshest } from '../../core/recentwords.js';
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';
import { PM, PM_KEYS, PMT, paintAll, paintMatch, paintMix, paintRecipe, paintSum, paintTimes } from '../paintmix/rules.js';

export function palCfg(mini, live) {
  const t = live || tune(mini), squirts = Math.max(4, Math.min(PM.max, t.squirts));
  return { squirts, hard: Math.max(4, Math.min(squirts, t.hard)), need: Math.max(50, Math.min(100, t.need)), eye: { easy: t.aiEyeEasy, normal: t.aiEye, hard: t.aiEyeHard } };
}
// A recipe as five digits and back.
export const palCode = m => PM_KEYS.map(k => m[k] || 0).join('');
export const palRecipe = s => { const m = {}; PM_KEYS.forEach((k, i) => { m[k] = Number(s[i]) || 0; }); return m; };
export const palGuesses = mini => mini.g || [];                    // (an empty list does not survive the database)
const sameColor = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
export const palTried = (mini, color) => palGuesses(mini).some(q => sameColor(paintMix(palRecipe(q.m)), color));
// The nearest guess so far (the first of them), or p's own nearest; null before any.
export function palBest(mini, p) { let top = null; for (const q of palGuesses(mini)) if ((!p || q.by === p) && (!top || q.pct > top.pct)) top = q; return top; }
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
// Every recipe a target may be drawn from, worked out once for each difficulty.
const POOL = {};
export function palTargets(hard) {
  if (POOL[hard]) return POOL[hard];
  const small = paintAll(3).map(paintMix);
  return (POOL[hard] = paintAll(hard).filter(m => {
    const q = PM_KEYS.map(k => m[k]).filter(Boolean), c = paintMix(m), hi = Math.max(...c);
    return paintSum(m) >= 4 && q.length >= 2 && q.length <= 4 && q.reduce(gcd) === 1 && m.k <= 1 && hi - Math.min(...c) >= 60 && hi >= 90 && !small.some(s => paintMatch(s, c) === 100);
  }));
}
export function create(type, rng, opts) {
  const mini = { type, t: null, g: [], last: null }, all = palTargets(palCfg(mini, tuneLive('palette')).hard);
  const list = freshest(all, opts && opts.skip && opts.skip.c, m => colorKey(paintMix(m)));   // (the colors these players had lately left out)
  mini.t = paintMix(list[randInt(needRng(rng), list.length)]);
  return mini;
}
export function apply(mini, p, m, rng, idx) {
  const c = palCfg(mini), rec = paintRecipe(m, c.squirts);
  if (!rec) return { ok: false, reason: 'bad' };
  const color = paintMix(rec);
  if (palTried(mini, color)) return { ok: false, reason: 'tried' };
  const pct = paintMatch(color, mini.t), top = palBest(mini);
  mini.g = palGuesses(mini).concat([{ by: p, m: palCode(rec), pct }]);
  mini.last = { by: p, m: rec, c: color, t: mini.t.slice(), pct, n: mini.g.length, was: top ? top.pct : 0 };
  return pct >= c.need ? { ok: true, outcome: 'win', note: 'match' } : { ok: true, outcome: 'continue', note: top && pct > top.pct ? 'closest' : 'mixed' };
}
export function timeoutClose(mini, p) { return null; }           // (a bowl being filled is this phone's alone: nothing is under way on the record)
export function publicView(mini) {
  return { type: 'palette', t: mini.t.slice(), g: palGuesses(mini).map(q => ({ by: q.by, m: q.m, pct: q.pct })), last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null };
}
export function randomMove(mini, p, rng) {
  const all = paintAll(palCfg(mini).squirts), r = needRng(rng);
  for (let k = 0; k < 60; k++) { const m = all[randInt(r, all.length)]; if (!palTried(mini, paintMix(m))) return Object.assign({}, m); }
  return Object.assign({}, all.find(m => !palTried(mini, paintMix(m))));
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.pal = mini.last ? JSON.parse(JSON.stringify(mini.last)) : null; }
// The move plays as Paint Mix's does (its squirts, the swirl, the bowl beside the target, the match counting up:
// paintTimes), then the guess lands in its player's list.
export const PAL = { land: 260, hold: 700 };
export function flashMs(f, winLen, won) { return (f && f.pal ? paintTimes(f.pal).say : PMT.swirl + PMT.slide + PMT.count) + PAL.land + PAL.hold + (won ? 500 : 0); }
