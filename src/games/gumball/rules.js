// Gumball Guess: the rules (pure: no page, no clock; the server runs the same code).
// One gumball machine for both players: `balls` (20) gumballs in `colors` (4) of the five candy colours (GUM_COLORS:
// pink, blue, green, purple, white; never the players' red and yellow), the mix drawn per square and uneven on
// purpose (about 8/6/4/2), so counting what is left matters. A move is a guess, the colour's number (0 to 4, one still
// in the machine); then one gumball comes out, drawn evenly from those left with the move's rng (the server's online:
// nothing is drawn before the move, so nothing needs hiding) and is gone for both. A right guess is a point for the
// mover; first to `goal` (2) right guesses takes the square. A machine run empty fills again with a new mix. "Go again
// on success" (off by default): a right guess keeps the turn.
// `mini.balls` are the gumballs left, each its colour, in the order they lie in the globe (the view's spots, from the
// bottom up): the one that comes out is cut from the list and those after it settle one place down.
import { needRng } from '../../core/random.js';
import { goAgain, tune, tuneLive } from '../../core/tune.js';

export const GUM_COLORS = ['pink', 'blue', 'green', 'purple', 'white'];   // (no orange: too near the players' red and yellow)
// A guess's moments, ms from the move (view.js and the stylesheet's [gumball] block mirror them): the quarter drops
// into the slot (until `coin`), the crank turns (`crank` to `out`: the gumball leaves the globe and the rest settle),
// it rolls down the chute and out into the tray (`out` to `tray`), the verdict (`tray`); a right guess: the kid cheers
// (`cheer`), chews (`chew`), blows a bubble (`blow`) that pops (`pop`); a wrong one: a shrug (`shrug`); a refill pours
// in (`fill`); then the result is held.
export const GUMT = { coin: 380, crank: 420, out: 1000, tray: 1550, cheer: 380, chew: 620, blow: 720, pop: 240, shrug: 650, fill: 600, hold: 480, win: 500 };
const cfgOf = t => ({ n: Math.max(6, Math.min(30, Math.round(Number(t.balls) || 20))), k: Math.max(2, Math.min(5, Math.round(Number(t.colors) || 4))), goal: Math.max(1, Math.round(Number(t.goal) || 2)) });
export const gumCfg = mini => cfgOf(tune(mini));
// A machine's fill: n gumballs in k of the five colours, the shares a ramp (k : k-1 : ... : 1, each jittered two fifths of
// a step either way), every colour at least one, which colour gets which share and where each gumball lies by chance.
export function gumFill(n, k, rng) {
  const r = needRng(rng), w = Array.from({ length: k }, (_, i) => k - i + (r() - 0.5) * 0.8), sum = w.reduce((a, b) => a + b, 0);
  const raw = w.map(v => v * n / sum), cnt = raw.map(v => Math.floor(v));
  let rest = n - cnt.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let j = 0; rest > 0; j++, rest--) cnt[order[j % k][1]]++;
  for (let i = 0; i < k; i++) if (!cnt[i]) { cnt[i] = 1; cnt[cnt.indexOf(Math.max(...cnt))]--; }   // (every colour of the mix is in the machine)
  const ids = [0, 1, 2, 3, 4]; for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  const pal = ids.slice(0, k), balls = [];
  cnt.forEach((c, i) => { for (let j = 0; j < c; j++) balls.push(pal[i]); });
  for (let i = balls.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [balls[i], balls[j]] = [balls[j], balls[i]]; }
  return { pal: pal.sort((a, b) => a - b), balls };
}
// How many of each colour are left ([pink, blue, green, purple, white]).
export const gumLeft = mini => { const c = [0, 0, 0, 0, 0]; for (const b of mini.balls) c[b]++; return c; };
export function create(type, rng) {
  const c = cfgOf(tuneLive(type)), f = gumFill(c.n, c.k, rng);
  return { type, v: 1, pal: f.pal, balls: f.balls, got: { X: 0, O: 0 }, fills: 1, last: null };
}
export function apply(mini, p, m, rng, idx) {
  if (!Number.isInteger(m) || m < 0 || m > 4) return { ok: false, reason: 'bad' };
  if (!mini.balls.includes(m)) return { ok: false, reason: 'none' };   // (a colour with none left cannot be guessed)
  const c = gumCfg(mini), r = needRng(rng), n = mini.balls.length, k = Math.min(n - 1, Math.floor(r() * n)), out = mini.balls[k], hit = out === m, from = mini.got[p];
  mini.balls.splice(k, 1);
  if (hit) mini.got[p] = from + 1;
  const won = mini.got[p] >= c.goal, last = { by: p, guess: m, out, k, n, hit, from, to: mini.got[p] };
  if (!mini.balls.length && !won) { const f = gumFill(c.n, c.k, r); mini.pal = f.pal; mini.balls = f.balls; mini.fills = (mini.fills || 1) + 1; last.refill = true; }
  mini.last = last;
  if (won) return { ok: true, outcome: 'win', note: 'won' };
  if (hit && goAgain(mini)) return { ok: true, outcome: 'continue', note: 'right', again: true };
  return { ok: true, outcome: 'continue', note: hit ? 'right' : 'wrong' };
}
export function timeoutClose(mini, p) { return null; }          // (a move is one tap: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden: the gumball is drawn at the move)
export function randomMove(mini, p, rng, from, empties) { const left = gumLeft(mini); return from([0, 1, 2, 3, 4].filter(c => left[c] > 0)); }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.gum = mini.last ? JSON.parse(JSON.stringify(mini.last)) : null; }
// A guess, played: the verdict and what the kid does with it (a refill pours in beside it).
export const gumMs = l => (!l ? 0 : GUMT.tray + Math.max(l.hit ? GUMT.cheer + GUMT.chew + GUMT.blow + GUMT.pop : GUMT.shrug, l.refill ? GUMT.fill : 0));
export function flashMs(f, winLen, won) { return gumMs(f.gum) + GUMT.hold + (won ? GUMT.win : 0); }
