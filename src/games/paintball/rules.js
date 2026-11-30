// Paintball: the rules (pure: no page, no clock; the server runs the same code).
// Each player hides behind one of `walls` walls. A move is one shot at one of the OTHER player's walls: a hit if they
// are behind it. First to `hits` hits takes the square. Where they hide, by the `hiding` setting (kept on the square
// as `mode`):
//   'random': the other player's wall is drawn afresh with every shot (the move's rng, the server's online), so
//             nothing is hidden and nothing is known before the shot lands. The move is the wall shot at, `{ s }`.
//   'pick':   each player picks their own wall. A move is `{ s, h }`: the wall shot at, and the wall the mover hides
//             behind for the other player's NEXT shot. A spot is used for one shot and is shown as that shot lands; a
//             player who has not picked yet (the first shot of the game) is behind a wall drawn at random.
//             The pick is hidden: `spot` is the server's alone (secret/hide), each player's own rides their side's
//             channel (sidePart/sideMerge), and the move never rides the flash (privateMove: core/board.js).
// Two people on one phone always play 'random' (a pick could not be hidden from the player beside you).
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

// A shot's moments, ms from the move (view.js and the stylesheet's [paintball] block mirror them): the ball in the
// air, its splat on the wall, then the other player shown where they were (splattered, or peeking out safe).
export const PBT = { fly: 380, splat: 260, show: 520, hold: 300, win: 400 };
export const pbLand = () => PBT.fly;
const other = p => (p === 'X' ? 'O' : 'X');
export const pbCfg = mini => { const t = tune(mini); return { hits: Math.max(1, Math.min(5, Math.round(Number(t.hits)) || 2)) }; };
export function create(type, rng, opts) {
  const t = tuneLive(type), walls = Math.max(2, Math.min(5, Math.round(Number(t.walls)) || 3));
  return { type, v: 1, walls, mode: t.hiding === 'pick' && !(opts && opts.shared) ? 'pick' : 'random', spot: { X: null, O: null }, hits: { X: 0, O: 0 }, shots: 0, last: null };
}
const wallOk = (mini, w) => Number.isInteger(w) && w >= 0 && w < mini.walls;
export function apply(mini, p, m, rng, idx) {
  const q = other(p), c = pbCfg(mini), pick = mini.mode === 'pick';
  if (!m || typeof m !== 'object' || !wallOk(mini, m.s) || (pick ? !wallOk(mini, m.h) : m.h !== undefined)) return { ok: false, reason: 'bad' };
  const spot = mini.spot || (mini.spot = { X: null, O: null });
  const at = pick && wallOk(mini, spot[q]) ? spot[q] : randInt(needRng(rng), mini.walls);   // where the other player is for this shot: their pick, or drawn
  const hit = at === m.s, from = { X: mini.hits.X, O: mini.hits.O };
  if (hit) mini.hits[p] += 1;
  spot[q] = null;                                                 // (a spot is used once)
  if (pick) spot[p] = m.h;
  mini.shots += 1;
  mini.last = { by: p, s: m.s, at, hit, from, n: mini.shots };
  if (mini.hits[p] >= c.hits) return { ok: true, outcome: 'win', note: 'won' };
  return { ok: true, outcome: 'continue', note: hit ? 'hit' : 'miss' };
}
export function timeoutClose(mini, p) { return null; }          // (a shot is one tap: nothing is ever under way)
// The hidden picks: the server's alone until used; each player's own goes to that player (their side's channel).
export function secret(mini) { return mini.mode === 'pick' && mini.spot ? { spot: { X: mini.spot.X, O: mini.spot.O } } : null; }
export function hide(m, k, st) { if (m.mode === 'pick') m.spot = { X: null, O: null }; }
export function sidePart(mini, p) { return mini.mode === 'pick' && mini.spot && mini.spot[p] != null ? { spot: mini.spot[p] } : null; }
export function sideMerge(mini, p, part) { if (part && Number.isInteger(part.spot)) mini.spot = Object.assign({ X: null, O: null }, mini.spot, { [p]: part.spot }); }
export const privateMove = (mini, m) => mini.mode === 'pick';   // the move holds the mover's pick: it never rides the flash, nor do the taps that made it
// What a player (or the computer on their side) may see: the other player's pick never.
export function publicView(mini, forSide) {
  const c = JSON.parse(JSON.stringify(mini));
  if (c.mode === 'pick') c.spot = { X: forSide === 'X' ? c.spot.X : null, O: forSide === 'O' ? c.spot.O : null };
  return c;
}
export function randomMove(mini, p, rng, from, empties) { const r = needRng(rng), s = randInt(r, mini.walls); return mini.mode === 'pick' ? { s, h: randInt(r, mini.walls) } : { s }; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.pb = JSON.parse(JSON.stringify(mini.last)); }
export function flashMs(f, winLen, won) { return PBT.fly + PBT.splat + PBT.show + PBT.hold + (won ? PBT.win : 0); }
