// Paintball: the rules (pure: no page, no clock; the server runs the same code). Reworked December 2026 (v 2: a
// square from before, a blind one-in-three guess with nothing to build on, is dealt again as the record is read:
// `stale`).
// Each player has their own row of `walls` covers and hides behind one of those still STANDING. A move is one shot
// at one of the other player's standing covers: a hit if they are behind it. A miss knocks that cover down (`knock`):
// nobody can hide behind it any more, so every miss narrows the next shot (4 covers: one in 4, then 3, then 2, then a
// sure thing). A player who is hit gets all their covers back (`rebuild`). First to `hits` hits takes the square.
// Where they hide, by the `hiding` setting (kept on the square as `mode`):
//   'pick':   each player picks their own cover. A move is `{ s, h }`: the cover shot at, and the standing cover of
//             the mover's own they duck behind for the other player's NEXT shot. A spot is used for one shot and is
//             shown as that shot lands; a player who has not picked (the first shot of the game, a turn run out) is
//             behind a standing cover drawn at random. The pick is hidden: `spot` is the server's alone
//             (secret/hide), each player's own rides their side's channel (sidePart/sideMerge), and the move never
//             rides the flash (privateMove: core/board.js).
//   'random': the other player's cover is drawn among their standing ones with every shot (the move's rng, the
//             server's online), so nothing is hidden. The move is the cover shot at, `{ s }`.
// Two people on one phone always play 'random' (a pick could not be hidden from the player beside you).
// Public: `up` (each row's covers, 1 standing or 0 down), `hits`, `shots`, `last` (the shot: who, the cover, where the
// other player was, the row as it stood before it, whether the cover fell and whether the row was rebuilt).
import { needRng, randInt } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';

// A shot's moments, ms from the move (view.js and the stylesheet's [paintball] block mirror them): the shooter pops
// up, the ball in the air, its splat on the cover, then what it shows (the other player splattered behind it; or the
// cover falling and the other player peeking out from theirs), a beat, and a hit player's covers going back up.
export const PBT = { pop: 240, fly: 400, splat: 240, show: 640, hold: 320, rise: 320, win: 400 };
export const pbLand = () => PBT.pop + PBT.fly;
const other = p => (p === 'X' ? 'O' : 'X');
const on = (v, def) => (v === 'off' || v === false ? false : v === 'on' || v === true ? true : def);
export const pbCfg = mini => { const t = tune(mini); return { hits: Math.max(1, Math.min(5, Math.round(Number(t.hits)) || 2)), knock: on(t.knock, true), rebuild: on(t.rebuild, true) }; };
export const stale = mini => mini.v !== 2;                        // (a square from before the rework: dealt again, core/records.js)
export function create(type, rng, opts) {
  const t = tuneLive(type), walls = Math.max(2, Math.min(5, Math.round(Number(t.walls)) || 4));
  const row = () => Array.from({ length: walls }, () => 1);
  return { type, v: 2, walls, mode: t.hiding !== 'random' && !(opts && opts.shared) ? 'pick' : 'random', up: { X: row(), O: row() }, spot: { X: null, O: null }, hits: { X: 0, O: 0 }, shots: 0, last: null };
}
// A row's standing covers, as their numbers.
export const pbStanding = (mini, p) => { const r = [], u = (mini.up && mini.up[p]) || []; for (let i = 0; i < mini.walls; i++) if (u[i]) r.push(i); return r; };
const standing = (mini, p, w) => Number.isInteger(w) && w >= 0 && w < mini.walls && !!(mini.up && mini.up[p] && mini.up[p][w]);
export function apply(mini, p, m, rng, idx) {
  if (mini.v !== 2) return { ok: false, reason: 'stale' };
  const q = other(p), c = pbCfg(mini), pick = mini.mode === 'pick';
  if (!m || typeof m !== 'object' || !standing(mini, q, m.s) || (pick ? !standing(mini, p, m.h) : m.h !== undefined)) return { ok: false, reason: 'bad' };
  const spot = mini.spot || (mini.spot = { X: null, O: null }), st = pbStanding(mini, q);
  const at = pick && standing(mini, q, spot[q]) ? spot[q] : st[randInt(needRng(rng), st.length)];   // where the other player is for this shot: their pick, or drawn among their standing covers
  const hit = at === m.s, from = { X: mini.hits.X, O: mini.hits.O }, ub = mini.up[q].slice();
  let down = false, reb = false;
  if (hit) mini.hits[p] += 1;
  else if (c.knock) { mini.up[q][m.s] = 0; down = true; }
  const won = mini.hits[p] >= c.hits;
  if (hit && !won && c.rebuild && ub.some(u => !u)) { mini.up[q] = ub.map(() => 1); reb = true; }
  spot[q] = null;                                                 // (a spot is used once)
  if (pick) spot[p] = m.h;
  mini.shots += 1;
  mini.last = { by: p, s: m.s, at, hit, from, n: mini.shots, ub, down, reb };
  if (won) return { ok: true, outcome: 'win', note: 'won' };
  return { ok: true, outcome: 'continue', note: hit ? 'hit' : 'miss' };
}
export function timeoutClose(mini, p) { return null; }          // (a shot is one tap: nothing is ever under way; no pick made: a cover drawn at random)
// The hidden picks: the server's alone until used; each player's own goes to that player (their side's channel).
export function secret(mini) { return mini.mode === 'pick' && mini.spot && (mini.spot.X != null || mini.spot.O != null) ? { spot: { X: mini.spot.X, O: mini.spot.O } } : null; }
export function hide(m, k, st) { if (m.mode === 'pick') m.spot = { X: null, O: null }; }
export function sidePart(mini, p) { return mini.mode === 'pick' && mini.spot && mini.spot[p] != null ? { spot: mini.spot[p] } : null; }
export function sideMerge(mini, p, part) { if (part && Number.isInteger(part.spot)) mini.spot = Object.assign({ X: null, O: null }, mini.spot, { [p]: part.spot }); }
export const privateMove = (mini, m) => mini.mode === 'pick';   // the move holds the mover's pick: it never rides the flash, nor do the taps that made it
// What a player (or the computer on their side) may see: the other player's pick never.
export function publicView(mini, forSide) {
  const c = JSON.parse(JSON.stringify(mini));
  if (c.mode === 'pick') c.spot = { X: forSide === 'X' && c.spot ? c.spot.X : null, O: forSide === 'O' && c.spot ? c.spot.O : null };
  return c;
}
export function randomMove(mini, p, rng, from, empties) {
  const r = needRng(rng), t = pbStanding(mini, other(p)), o = pbStanding(mini, p), s = t[randInt(r, t.length)];
  return mini.mode === 'pick' ? { s, h: o[randInt(r, o.length)] } : { s };
}
// The shots still to expect before p has the hits they need, by the covers the other player has standing (exact:
// a shot at one of k standing covers hits one time in k).
export function pbShotsLeft(mini, p) {
  const c = pbCfg(mini), W = mini.walls, memo = new Map();
  const E = (k, r) => {
    if (r <= 0) return 0;
    const key = k * 8 + r; if (memo.has(key)) return memo.get(key);
    const kh = c.rebuild ? W : k;
    const v = c.knock && k > 1 ? 1 + E(kh, r - 1) / k + (1 - 1 / k) * E(k - 1, r) : k + E(kh, r - 1);
    memo.set(key, v); return v;
  };
  return E(Math.max(1, pbStanding(mini, other(p)).length), c.hits - mini.hits[p]);
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.pb = JSON.parse(JSON.stringify(mini.last)); }
export function flashMs(f, winLen, won) { const s = f && f.pb; return pbLand() + PBT.splat + PBT.show + PBT.hold + (s && s.reb ? PBT.rise : 0) + (won ? PBT.win : 0); }
