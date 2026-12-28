// Chase Around: the rules (pure: no page, no clock; the server runs the same code).
// One circular track of `spaces` (14) for both players, who start on opposite sides and run the same way round: each is
// chasing the other. ONE deck of cards for both (25 December 2026, Jared, v 2: `deck`, the cards of each kind still in
// it, public; a square from before is dealt again, `stale`): a turn is two moves, as Bingo's: 'draw' turns up two cards
// from the deck (drawn with the move's rng, the server's online: the deck has no order before it, so nothing is hidden;
// the turn is held to the square, `again`), then the card played, 0 or 1 (its place in the pair): it is used up, the
// other goes back into the deck. A deck that cannot make a pair is every card shuffled together again (`last.shuffle`). How far a card moves its player depends on how many
// times that player has played that card in this square: the 1st, 2nd or 3rd time (every time after the 3rd as the 3rd).
// Landing on or passing the other player catches them and takes the square; backing into them hands it over (note
// 'backed', `winner`); the Trap's 3rd play takes it wherever they stand (note 'trap'). Both players see everything: the
// pair, and what each has played (`n`). A turn out of time with a pair drawn puts both cards back ('auto').
// Pass the card (28 December 2026, Jared, v 3, `pass` on by default: "like rummy where the card you don't pick the other
// player gets and they also draw a card"): the card NOT played is not put back: it is handed on (`keep`, public) to
// whoever plays here next, who draws ONE card to go with it and plays one of the two, handing the other on in turn. The
// square's first draw is still two cards. The deck never holds the card handed on. `pass` off: the rule as it was.
// The cards are cards.js's table; every value, the deck's odds and the track are settings (meta.js TUNE).
import { needRng } from '../../core/random.js';
import { tune, tuneLive } from '../../core/tune.js';
import { CHASE_CARDS } from './cards.js';

export const TRAP = 2, CHASE_DRAW = 'draw';
export { CHASE_CARDS };
// A move's moments, ms from the move (view.js puts them on the game for the stylesheet's [chase] block): a draw: the
// first card leaves the deck at once, the second `deal` later, each `fly` long. A play: the card lifts (`go`), its
// runner hops a space every `hop` (a card worth 0: a stumble, `stay`), then the end: a catch (`catch`) or the trap's
// drop (`trap`); the result is held.
export const CHT = { deal: 80, fly: 240, go: 300, hop: 150, stay: 380, catch: 620, trap: 820, hold: 380, drawHold: 40 };   // (28 December 2026, Jared: smoother: a quicker deal, the run one eased glide)
const int = (v, lo, hi, d) => { const x = Math.round(Number(v)); return Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : d; };
export function cfgOf(t) {
  const n = 2 * int(Number(t.spaces) / 2, 4, 15, 7);
  const odds = CHASE_CARDS.map(c => int(t[c.id + 'Odds'], 0, 9, c.odds));
  return {
    n, vals: CHASE_CARDS.map(c => c.vals.map((v, i) => int(t[c.id + (i + 1)], -9, 12, v))),
    odds: odds.filter(Boolean).length >= 2 ? odds : CHASE_CARDS.map(c => c.odds),   // (a deck of fewer than two kinds could not make a pair)
    trapWins: t.trapWins !== 'off', twins: t.twins === 'on', pass: t.pass !== 'off',
  };
}
export const chaseCfg = mini => cfgOf(tune(mini));
export const other = p => (p === 'X' ? 'O' : 'X');
// The spaces player p still has to gain to catch the other (1 to n - 1; the two players' add up to n).
export const chaseGap = (mini, p, n = chaseCfg(mini).n) => ((mini.pos[other(p)] - mini.pos[p]) % n + n) % n;
// What card k does the next time p plays it: its place in the table (0 to 2), the spaces, and whether it wins outright.
export function chaseNext(c, cnt, k) { const i = Math.min(2, cnt); return { i, v: c.vals[k][i], win: k === TRAP && i === 2 && c.trapWins }; }
// A play worked out: { v, end } for a player `gap` short of the other: end 'trap' | 'catch' | 'backed' | null, v the spaces really run (it stops at the other player).
export function chaseMove(c, gap, cnt, k) {
  const x = chaseNext(c, cnt, k);
  if (x.win) return { ...x, v: 0, end: 'trap' };
  if (x.v >= gap) return { ...x, v: gap, end: 'catch' };
  if (-x.v >= c.n - gap) return { ...x, v: gap - c.n, end: 'backed' };
  return { ...x, end: null };
}
// The deck as it stands (the cards of each kind left), and every pair IT can turn up, with its chance: [i, j, p]: two
// cards drawn one after the other, the second of another kind unless `twins`.
export const chaseDeck = (mini, c = chaseCfg(mini)) => (Array.isArray(mini.deck) && mini.deck.length === 5 ? mini.deck : c.odds);
export const chaseLeft = d => d.reduce((s, v) => s + v, 0);
export function deckPairs(c, d) {
  const T = chaseLeft(d), out = [];
  for (let i = 0; i < 5; i++) for (let j = c.twins ? i : i + 1; j < 5; j++) {
    if (!d[i] || !d[j]) continue;
    const p = i === j ? (d[i] > 1 ? d[i] * (d[i] - 1) / (T * (T - 1)) : 0) : c.twins ? 2 * d[i] * d[j] / (T * (T - 1)) : d[i] * d[j] / T * (1 / (T - d[i]) + 1 / (T - d[j]));
    if (p) out.push([i, j, p]);
  }
  return out;
}
// The deck a draw is made from: as it stands, or every card again once it cannot make a pair.
export function chaseDrawFrom(c, d) { const pairs = deckPairs(c, d); return pairs.length ? { deck: d, pairs, shuffle: false } : { deck: c.odds.slice(), pairs: deckPairs(c, c.odds), shuffle: true }; }
// Every pair the whole deck turns up, by its kinds' shares alone (the computer's long view, ai.js solve): [i, j, p].
export function chasePairs(c) {
  const out = []; let z = 0;
  for (let i = 0; i < 5; i++) for (let j = c.twins ? i : i + 1; j < 5; j++) { const p = c.odds[i] * c.odds[j] * (i === j ? 1 : 2); if (p) { out.push([i, j, p]); z += p; } }
  return out.map(([i, j, p]) => [i, j, p / z]);
}
// The card handed on to whoever plays here next (null: none, so the next draw is two cards).
export const chaseKeep = (mini, c = chaseCfg(mini)) => (c.pass && Number.isInteger(mini.keep) && mini.keep >= 0 && mini.keep < 5 ? mini.keep : null);
// The one card drawn to go with the card handed on: { deck, draws: [kind, chance], shuffle }: another kind than `keep`
// unless `twins`; a deck with none to give is every card shuffled together again (but the one handed on).
export function chaseDraws(c, d, keep) {
  const of = dk => { const ok = dk.map((v, i) => (v > 0 && (c.twins || i !== keep) ? v : 0)), T = chaseLeft(ok); return T ? ok.map((v, i) => [i, v / T]).filter(q => q[1]) : null; };
  const now = of(d); if (now) return { deck: d, draws: now, shuffle: false };
  const full = c.odds.map((v, i) => (i === keep ? Math.max(0, v - 1) : v));
  return { deck: full, draws: of(full) || [[keep, 1]], shuffle: true };
}
// The cards in the deck as the screen should count them: the ones turned up and not yet played are out of it.
export function chaseShown(mini, c = chaseCfg(mini)) { const n = chaseLeft(chaseDeck(mini, c)); return Math.max(0, n - (drawn(mini) ? (chaseKeep(mini, c) != null ? 1 : 2) : 0)); }
export function create(type) {
  const c = cfgOf(tuneLive(type));
  return { type, v: 3, pos: { X: 0, O: c.n / 2 }, n: { X: [0, 0, 0, 0, 0], O: [0, 0, 0, 0, 0] }, deck: c.odds.slice(), offer: null, keep: null, last: null };
}
const drawn = mini => Array.isArray(mini.offer) && mini.offer.length === 2;
export function apply(mini, p, m, rng) {
  const c = chaseCfg(mini);
  if (m === CHASE_DRAW) {
    if (drawn(mini)) return { ok: false, reason: 'drawn' };
    const keep = chaseKeep(mini, c);
    if (keep != null) {   // the card handed on, and one drawn to go with it
      const from = chaseDraws(c, chaseDeck(mini, c), keep), r = needRng(rng); let x = r(), at = from.draws[from.draws.length - 1];
      for (const q of from.draws) if ((x -= q[1]) < 0) { at = q; break; }
      mini.deck = from.deck.slice(); mini.offer = [keep, at[0]];
      mini.last = { by: p, draw: true, kept: true, offer: mini.offer.slice(), shuffle: from.shuffle };
      return { ok: true, outcome: 'continue', note: 'draw', again: true };
    }
    const from = chaseDrawFrom(c, chaseDeck(mini, c)), pairs = from.pairs, r = needRng(rng); let x = r(), at = pairs[pairs.length - 1];
    for (const q of pairs) if ((x -= q[2]) < 0) { at = q; break; }
    mini.deck = from.deck.slice();
    mini.offer = r() < 0.5 ? [at[0], at[1]] : [at[1], at[0]];
    mini.last = { by: p, draw: true, offer: mini.offer.slice(), shuffle: from.shuffle };
    return { ok: true, outcome: 'continue', note: 'draw', again: true };
  }
  if (m === 'auto') {   // out of time with a pair drawn: both go back (a card handed on waits for the next player)
    if (!drawn(mini)) return { ok: false, reason: 'bad' };
    mini.last = { by: p, none: true }; mini.offer = null;
    return { ok: true, outcome: 'continue', note: 'none' };
  }
  if (m !== 0 && m !== 1) return { ok: false, reason: 'bad' };
  if (!drawn(mini)) return { ok: false, reason: 'draw' };
  const offer = mini.offer.slice(), k = offer[m], gap = chaseGap(mini, p, c.n), x = chaseMove(c, gap, mini.n[p][k], k), from = mini.pos[p];
  mini.pos[p] = ((from + x.v) % c.n + c.n) % c.n;
  mini.n[p][k]++;
  const keep = chaseKeep(mini, c), j = offer[1 - m], out = !c.pass ? [k] : keep != null ? [offer[1]] : [k, j];   // the cards that leave the deck: the one played; handing on, every card turned up from it
  const deck = chaseDeck(mini, c).slice(); for (const i of out) deck[i] = Math.max(0, deck[i] - 1);
  mini.deck = deck; mini.offer = null; mini.keep = c.pass ? j : null;
  mini.last = { by: p, m, k, offer, i: x.i, v: x.v, from, gap, end: x.end || '' };
  if (c.pass) mini.last.pass = j;
  if (x.end === 'backed') return { ok: true, outcome: 'win', note: 'backed', winner: other(p) };
  if (x.end) return { ok: true, outcome: 'win', note: x.end };
  return { ok: true, outcome: 'continue', note: 'ran' };
}
export const stale = mini => mini.v !== 3;   // (a square from before the card handed on: dealt again as the record is read)
export function timeoutClose(mini, p) { return drawn(mini) ? 'auto' : null; }
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden: a pair is drawn at its own move)
export function randomMove(mini, p, rng, from) { return drawn(mini) ? from([0, 1]) : CHASE_DRAW; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.chs = mini.last ? JSON.parse(JSON.stringify(mini.last)) : null; }
// When the runner has stopped, and when the whole move has played.
export const chaseLand = l => CHT.go + (l.end === 'trap' ? 0 : l.v ? Math.abs(l.v) * CHT.hop : CHT.stay);
export const chaseSay = l => chaseLand(l) + (l.end === 'trap' ? 420 : 0);
export function chaseMs(l) { return !l || l.none ? 0 : l.draw ? (l.kept ? 0 : CHT.deal) + CHT.fly : chaseLand(l) + (l.end === 'trap' ? CHT.trap : l.end ? CHT.catch : 0); }
export function flashMs(f) { return chaseMs(f.chs) + (f.chs && f.chs.draw ? CHT.drawHold : CHT.hold); }
