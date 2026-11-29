// Mole Bonk: the rules (pure: no page, no clock; the server runs the same code).
// Each player their own score. A move is one round of `secs` seconds played on the mover's phone: moles pop up out
// of the holes, taunt for a moment and drop back. Every mole wears a player's mark: the MOVER'S OWN (k 0), the OTHER
// PLAYER'S (k 1), or, with bombs on, a BOMB mole (k 2). A tap on a mole while it is up bonks it: one of your own is a
// point for you; one of the other player's is a point for THEM (a careless swing helps them: take them to the target
// and the square is theirs, note 'gift'); a bomb ends the round there (the points made stand). First to the target
// takes the square, the round ending on the bonk that reaches it.
// THE SPAWNS, AND WHY THEY ARE FAIR (moleRound): a round has a fixed number of moles (its time over the spawn
// interval) and its kinds come out of a BAG, never a roll a mole: the bag holds exactly the settings' shares of own,
// other and bomb moles (largest remainders: moleBag), so every round of every player, whoever plays it, has the very
// same number of their own moles, of the other player's and of bombs. Only the order, the holes and the small
// variations in timing differ (drawn from the square's public seed, the player and the number of their round, the
// same wherever it is worked out), and the first mole up is never a bomb. The ratios are the MOVER'S own / the other
// player's / bombs, so they are the same for X and for O by construction.
// The move is what was bonked and when: `{ hit: [[the mole's number, ms after it came up], ...] }`. What a finger did
// is the phone's word (the server cannot watch one), so the game is held out of Find Match (core/games.js FIND_MATCH_HOLD).
import { makeRng, needRng } from '../../core/random.js';
import { tune } from '../../core/tune.js';

// rise, sink: a mole's way up and down (ms; it can be bonked from the moment it starts up until it starts down);
// lead, tail: the quiet at a round's start and end; clear: a hole stays empty this long between moles; bonk: a bonked
// mole's stars; boom: a bomb's bang before the round goes in; show, pre, hold: the result's tray (each mole landing).
export const MOLE = { w: 100, h: 112, rise: 130, sink: 170, lead: 650, tail: 350, clear: 220, bonk: 430, boom: 750, show: 130, pre: 350, hold: 650 };
const other = p => (p === 'X' ? 'O' : 'X');
export function moleCfg(mini) {
  const t = tune(mini), bombs = t.bombs === 'on';
  return { holes: t.holes, target: t.target, secs: t.secs, gap: t.gap, jitter: t.jitter / 100, up: t.up, upJitter: t.upJitter / 100, tell: Math.min(t.tell, t.up), w: [Math.max(0, t.wOwn), Math.max(0, t.wOpp), bombs ? Math.max(0, t.wBomb) : 0], bombs,
    ai: { easy: [t.aiHitEasy, t.aiOopsEasy, t.aiBombEasy], normal: [t.aiHit, t.aiOops, t.aiBomb], hard: [t.aiHitHard, t.aiOopsHard, t.aiBombHard] } };
}
export function create(type, rng) { return { type, seed: Math.floor(needRng(rng)() * 1e9), score: { X: 0, O: 0 }, n: { X: 0, O: 0 }, last: null }; }
// How many moles a round has.
export function moleCount(c) { return Math.max(3, Math.floor((c.secs * 1000 - MOLE.lead - MOLE.tail - c.up) / Math.max(100, c.gap)) + 1); }
// The bag: of n moles, how many are the mover's own, the other player's and bombs: the weights' exact shares, the
// spare moles going to the largest remainders (own first on a tie); at least one of the mover's own.
export function moleBag(c, n) {
  const sum = c.w[0] + c.w[1] + c.w[2];
  if (sum <= 0) return [n, 0, 0];
  const exact = c.w.map(w => n * w / sum), out = exact.map(Math.floor);
  const order = [0, 1, 2].sort((a, b) => (exact[b] - out[b]) - (exact[a] - out[a]) || a - b);
  for (let k = 0, left = n - out[0] - out[1] - out[2]; left > 0; k++, left--) out[order[k % 3]] += 1;
  if (!out[0] && c.w[0] > 0) { const from = out[1] >= out[2] ? 1 : 2; out[from] -= 1; out[0] += 1; }
  return out;
}
// A round's moles, in the order they come up: { t (ms from the round's start), up (ms it stays up), h (its hole),
// k (0 the mover's own, 1 the other player's, 2 a bomb) }.
export function moleRound(mini, p) {
  const c = moleCfg(mini), r = makeRng(`moles:${mini.seed}:${p}:${mini.n[p]}`), n = moleCount(c), bag = moleBag(c, n), T = c.secs * 1000;
  const kinds = []; bag.forEach((m, k) => { for (let i = 0; i < m; i++) kinds.push(k); });
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]]; }
  if (kinds[0] === 2) { const j = kinds.findIndex(k => k !== 2); if (j > 0) [kinds[0], kinds[j]] = [kinds[j], kinds[0]]; }   // (the first mole up is never a bomb)
  const busy = Array(c.holes).fill(0), items = [];
  let prev = -1;
  for (let i = 0; i < n; i++) {
    const up = Math.max(250, Math.round(c.up * (1 + (r() - 0.5) * c.upJitter)));
    let t = Math.round(MOLE.lead + i * c.gap + (r() - 0.5) * c.jitter * c.gap);
    t = Math.max(MOLE.lead * 0.5, Math.min(t, T - up - 200));
    let free = []; for (let h = 0; h < c.holes; h++) if (busy[h] <= t) free.push(h);
    if (!free.length) { let h0 = 0; for (let h = 1; h < c.holes; h++) if (busy[h] < busy[h0]) h0 = h; t = busy[h0]; free = [h0]; }   // (every hole taken: it waits for the first to empty)
    if (free.length > 1 && prev >= 0) free = free.filter(h => h !== prev);   // (never the same hole twice running, where there is another)
    const h = free[Math.floor(r() * free.length)];
    busy[h] = t + up + MOLE.sink + MOLE.clear; prev = h;
    items.push({ t, up, h, k: kinds[i] });
  }
  return items.sort((a, b) => a.t - b.t);
}
// Where the holes are on the field (100 wide; y down from its top): rows of up to three.
export function moleHoles(n) {
  const cols = n <= 4 ? 2 : 3, rows = Math.ceil(n / cols), out = [];
  for (let h = 0; h < n; h++) {
    const row = Math.floor(h / cols), inRow = Math.min(cols, n - row * cols), j = h - row * cols;
    out.push({ x: 50 + (j - (inRow - 1) / 2) * (cols === 2 ? 40 : 31), y: rows === 1 ? 76 : rows === 2 ? 57 + row * 39 : 52 + row * 23 });
  }
  return out;
}
// What a round's bonks come to, in the order they were made: the mover's own, the other player's, and where it ended:
// 'bomb', 'won' (the mover reached the target), 'gift' (the other player did) or null (the time). from, ofrom: the
// scores before. seq: the kinds bonked, in order (for the result's tray).
export function moleScore(c, items, hit, from, ofrom) {
  const order = hit.map(([i, d]) => [items[i].t + d, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), seq = [];
  let own = 0, gave = 0, end = null;
  for (const [, i] of order) {
    const k = items[i].k; seq.push(k);
    if (k === 2) { end = 'bomb'; break; }
    if (k === 0) { own += 1; if (from + own >= c.target) { end = 'won'; break; } } else { gave += 1; if (ofrom + gave >= c.target) { end = 'gift'; break; } }
  }
  return { own, gave, end, seq };
}
export function moleValid(items, m) {
  if (!m || typeof m !== 'object' || !Array.isArray(m.hit) || m.hit.length > items.length) return false;
  const seen = new Set();
  for (const e of m.hit) {
    if (!Array.isArray(e) || e.length !== 2 || !Number.isInteger(e[0]) || !Number.isInteger(e[1]) || e[0] < 0 || e[0] >= items.length || seen.has(e[0])) return false;
    if (e[1] < 0 || e[1] > items[e[0]].up) return false;           // (bonked while it was up, no sooner and no later)
    seen.add(e[0]);
  }
  return true;
}
export function apply(mini, p, m, rng, idx) {
  const c = moleCfg(mini), items = moleRound(mini, p), q = other(p);
  if (!moleValid(items, m)) return { ok: false, reason: 'bad' };
  const from = mini.score[p], ofrom = mini.score[q], s = moleScore(c, items, m.hit, from, ofrom);
  mini.score[p] = Math.min(c.target, from + s.own); mini.score[q] = Math.min(c.target, ofrom + s.gave); mini.n[p]++;
  mini.last = { by: p, own: s.own, gave: s.gave, bomb: s.end === 'bomb', end: s.end, seq: s.seq, of: moleBag(c, items.length), from, to: mini.score[p], ofrom, oto: mini.score[q] };
  if (s.end === 'won') return { ok: true, outcome: 'win', note: 'won' };
  if (s.end === 'gift') return { ok: true, outcome: 'win', winner: q, note: 'gift' };   // (the other player's moles took them to the target: the square is theirs)
  return { ok: true, outcome: 'continue', note: s.end === 'bomb' ? 'bomb' : s.own ? 'round' : 'none' };
}
export function timeoutClose(mini, p) { return null; }
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }
// A careless round (the tests' random play): half its own moles, a quarter of the other player's, a bomb in five.
export function randomMove(mini, p, rng, from, empties) {
  const r = needRng(rng), hit = [];
  for (const [i, it] of moleRound(mini, p).entries()) if (r() < (it.k === 0 ? 0.5 : it.k === 1 ? 0.25 : 0.2)) hit.push([i, Math.round(it.up * (0.3 + 0.5 * r()))]);
  return { hit };
}
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.ml = JSON.parse(JSON.stringify(mini.last)); }
export const moleShowMs = l => MOLE.pre + (l.seq ? l.seq.length : 0) * MOLE.show + (l.bomb ? MOLE.boom * 0.6 : 0) + 250;   // a round's result, as it is laid out on the tray
export function flashMs(f, winLen, won) { return f.ml ? moleShowMs(f.ml) + MOLE.hold + (won ? 500 : 0) : 0; }
