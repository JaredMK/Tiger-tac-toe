// Five Letters: the computer's play.
import { randInt } from '../../core/random.js';
import { tune } from '../../core/tune.js';
import { wordleCandidates, wordleGuesses, wordleLeft, wordleMarks } from './rules.js';
import { BAD5, WORDS5 } from './words.js';

// The words the computer may guess: the answer list less the refused ones (a refused guess costs nothing, but the
// computer must never make one: Easy's slips and Hard's probes draw from here).
const GUESS5 = WORDS5.filter(w => !BAD5.has(w.toUpperCase()));

// Never scripted: the opening is drawn from strong starting words, and later guesses from the best few,
// weighted toward the best (WVARY.weights, best first).
export const WVARY = { open: 'SLATE CRANE TRACE CRATE SLANT STARE ROAST RAISE ARISE IRATE LATER ALERT SAINT STALE SNARE SHARE CARET PARSE TRAIN LEAST TEARS STEAL SAUCE HEART PLATE GRATE AROSE SOARE CRONE SALET STORE STONE'.split(' '), weights: [0.5, 0.25, 0.15, 0.1] };
// one of the best few of a list sorted best first (a weighted draw)
export function wordleTop(sorted, rng) {
  const k = Math.min(sorted.length, WVARY.weights.length);
  let tot = 0; for (let i = 0; i < k; i++) tot += WVARY.weights[i];
  let r = rng() * tot;
  for (let i = 0; i < k; i++) { r -= WVARY.weights[i]; if (r < 0) return sorted[i]; }
  return sorted[0];
}
// Race mode (core/race.js, `rv: 2`): each player their own word, no limit: the computer reads its own guesses alone
// (wordleCandidates(pm, me): its own part), and the other side's own rows, open to it, say how near they are (needs).
export function needs(pm, p) {
  const c = wordleCandidates(pm, pm.race ? p : undefined).length, n = c <= 1 ? 1 : Math.min((c + 1) / 2, 1 + Math.log(c) / Math.log(6)), left = wordleLeft(pm, p);
  return n > left + 0.001 ? Math.max(n, left + 2) : n;   // more than its guesses left: a long shot (never in a race: no limit)
}
// With guesses each (the square's limit), the last one is always a candidate (a word that could be it); a miss with it
// only locks the guesser out (the other plays on alone; both out is a draw), so it never gives the square away (qLose 0).
export function best(pm, me, rng, style, ctx) {
  const r = bestWord(pm, me, rng, style, ctx), left = wordleLeft(pm, me);
  if (left === 1) { const cand = wordleCandidates(pm, me); if (cand.length && !cand.includes(r.move)) r.move = cand[0]; r.q = cand.length ? 1 / cand.length : 0; r.qLose = 0; }
  return r;
}
function bestWord(pm, me, rng, style, ctx) {
  const cand = wordleCandidates(pm, me), shared = !pm.race;      // (a race: its own guesses alone, and a miss tells the other side nothing)
  if (!cand.length) return { move: GUESS5[randInt(rng, GUESS5.length)].toUpperCase(), q: 0, shared };
  if (ctx && ctx.level === 'easy' && cand.length > 1 || (ctx && ctx.level === 'easy' && cand.length === 1 && num(tune(pm).aiHeedEasy, 50) < 100)) {   // Easy: from what it remembers alone, even when the clues already give the word away
    const w = loose(pm, me, rng, num(tune(pm).aiHeedEasy, 50), num(tune(pm).aiPoolEasy, 8));
    if (w) return { move: w, q: cand.includes(w) ? 1 / cand.length : 0, shared, loose: true };
  }
  if (cand.length === 1) return { move: cand[0], q: 1, shared };
  const miss = tune(pm).miss;                                   // (the old level-blind rate, for squares dealt with it; the levels' own: aiMiss<Level>, worse below)
  if (miss && rng() * 100 < miss) { const w = GUESS5[randInt(rng, GUESS5.length)].toUpperCase(); return { move: w, q: cand.includes(w) ? 1 / cand.length : 0, shared }; }   // a slip: a word at random, clues ignored
  if (!(pm.race ? wordleGuesses(pm, me) : pm.guesses).length) { const w = WVARY.open[randInt(rng, WVARY.open.length)]; return { move: w, q: cand.includes(w) ? 1 / cand.length : 0, shared }; }   // the opening (Shared: nobody's guess yet; a race: none of its own)
  if (ctx && ctx.level === 'hard') return pm.race ? wordleSolo(pm, cand, ctx, rng) : wordleHard(pm, cand, ctx, rng);
  // Normal: a word that fits every clue, one of the aiPoolNormal with the commonest letters (in a shared race
  // a guess that splits the words best hands the other side the narrowing: Hard's wordleHard weighs that, Normal not).
  { const w = loose(pm, me, rng, 100, num(tune(pm).aiPoolNormal, 2)); if (w) return { move: w, q: cand.includes(w) ? 1 / cand.length : 0, shared }; }
  let scored;
  if (cand.length > 24) {                                      // many left: the guesses with the most common letters
    const freq = {};
    for (const w of cand) for (const ch of new Set(w)) freq[ch] = (freq[ch] || 0) + 1;
    scored = cand.map(w => { let sc = 0; for (const ch of new Set(w)) sc += freq[ch]; return { w, v: sc }; });
  } else {                                                     // few left: the guesses that split them best
    scored = cand.map(g => {
      const groups = new Map();
      for (const w of cand) if (w !== g) { const k = wordleMarks(g, w).join(''); groups.set(k, (groups.get(k) || 0) + 1); }
      let split = 0;
      for (const n of groups.values()) split += n * n;
      return { w: g, v: -split };
    });
  }
  scored.sort((a, b) => b.v - a.v);
  return { move: wordleTop(scored, rng).w, q: 1 / cand.length, shared };
}

// Easy: a word with the commonest letters among those that fit the clues it heeds: each earlier guess's colours are
// kept in mind with the chance `heed` (%), the rest forgotten; one of the `pool` best by common letters, at random.
const num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
function loose(pm, me, rng, heed, pool) {
  const gs = pm.race ? wordleGuesses(pm, me) : pm.guesses, kept = gs.filter(() => rng() * 100 < heed), said = new Set(gs.map(g => g.word));
  const fit = [];
  for (const w of GUESS5) { const W = w.toUpperCase(); if (!said.has(W) && kept.every(g => wordleMarks(g.word, W).join('') === g.marks.join(''))) fit.push(W); }
  if (!fit.length) return null;
  const freq = {};
  for (const w of fit) for (const ch of new Set(w)) freq[ch] = (freq[ch] || 0) + 1;
  const scored = fit.map(w => { let sc = 0; for (const ch of new Set(w)) sc += freq[ch]; return { w, v: sc }; }).sort((a, b) => b.v - a.v);
  return scored[randInt(rng, Math.max(1, Math.min(pool, scored.length)))].w;
}
// A level's mistake (aiMiss<Level>): a word that fits only some of the clues (about half of them heeded), never the
// word it meant.
export function worse(pm, me, rng, ctx) {
  const w = loose(pm, me, rng, 50, 20);
  return w && w !== (ctx && ctx.best) ? w : null;
}

// ---- Hard, Race mode: the word alone ----
// Nothing the computer learns reaches the other side, so the guess is the one that leaves the fewest words still
// possible on average (its groups by colouring: the sum of their squares over n), a candidate's own chance of being the
// word counted in (a group of one it is in costs nothing). The candidates first; with few enough left (WS.probe) the
// other answer words too, as probes, taken only when clearly better (WS.margin). Kept to ctx.until (a check every few
// words), the best so far taken when the time is up.
const WS = { probe: 60, margin: 0.5, near: 0.25 };
function wordleSolo(pm, cand, ctx, rng) {
  const n = cand.length, until = ctx.until;
  const expect = (g, inS) => {                                   // the words still possible after g, on average
    const gr = new Map();
    for (const w of cand) if (w !== g) { const k = wordleMarks(g, w).join(''); gr.set(k, (gr.get(k) || 0) + 1); }
    let v = 0;
    for (const c of gr.values()) v += c * c;
    return v / n + (inS ? 0 : WS.margin);                        // (a probe cannot be the word: it must do clearly better)
  };
  let k = 0, stop = false;
  const tick = () => { if (until && (++k & 7) === 0 && until() <= 0) stop = true; return stop; };
  const vals = [];
  for (const g of cand) { vals.push({ w: g, v: expect(g, true) }); if (tick()) break; }
  vals.sort((a, b) => a.v - b.v);
  let top = vals[0].v, move = wordleTop(vals.filter(x => x.v <= top + WS.near), rng).w;
  if (!stop && n <= WS.probe && n > 2) {
    for (const w of GUESS5) { const W = w.toUpperCase(); if (cand.includes(W)) continue; const v = expect(W, false); if (v < top) { top = v; move = W; } if (tick()) break; }
  }
  return { move, q: cand.includes(move) ? 1 / n : 0, shared: false };
}

// ---- Hard: the race for the word ----
// The word is shared and every guess's colours show both players, so what counts is not how much a guess
// tells but who finds the word first. The value of a set of candidates for the side to move: the chance its
// guess is the word (1/n), else, for each colouring the rest could give, what is left of the other side's
// chances from the group it leaves. Solved over the candidates as guesses (their colourings tabled once per
// move), every set met kept in a memo, deeper as the budget allows (iterative deepening; a set of 10 or fewer
// to the end, a bigger one out of reach worth 0.5). At the root with few left every answer word is weighed
// too: one outside the candidates can leave the other side a set it cannot do much with (one that tells
// nothing is a pass: the other side faces the same set), taken when it beats the best candidate clearly, and
// never twice running (two sides passing would never end). With too many left to table (over 80), the candidate with the fewest common letters: the word that gives
// least away.
const WH = { exact: 10, rootAll: 12, table: 80, work: 1.2e5, depth: 12, margin: 0.02, near: 0.04 };   // near: how far below the best a guess may be and still be drawn
const LEFT = new Uint8Array(26);
function markCode(g, w) {                                        // wordleMarks as a number, base 3 (x 0, y 1, g 2), without the arrays
  LEFT.fill(0);
  for (let i = 0; i < 5; i++) if (g.charCodeAt(i) !== w.charCodeAt(i)) LEFT[w.charCodeAt(i) - 65]++;
  let k = 0;
  for (let i = 0; i < 5; i++) { const c = g.charCodeAt(i); k = k * 3 + (c === w.charCodeAt(i) ? 2 : LEFT[c - 65] > 0 ? (LEFT[c - 65]--, 1) : 0); }
  return k;
}
function wordleHard(pm, cand, ctx, rng) {
  const n = cand.length;
  if (n > WH.table) {
    const freq = {};
    for (const w of cand) for (const ch of new Set(w)) freq[ch] = (freq[ch] || 0) + 1;
    const scored = cand.map(w => { let sc = 0; for (const ch of new Set(w)) sc += freq[ch]; return { w, v: -sc }; }).sort((a, b) => b.v - a.v);
    return { move: wordleTop(scored, rng).w, q: 1 / n, shared: true };
  }
  const mk = new Uint8Array(n * n);                              // the colouring of candidate j guessed as i
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) mk[i * n + j] = i === j ? 242 : markCode(cand[i], cand[j]);
  const until = ctx.until, memo = new Map();
  let nodes = 0, work = 0, stop = false;
  const V = (S, d) => {                                          // the side to move's chance from the set S (indices), d plies deep
    const m = S.length;
    if (m <= 1) return 1;
    if (m > WH.exact && d <= 0) return 0.5;
    if (stop) return 0.5;
    const key = S.join(','), hit = memo.get(key);
    if (hit && (hit.full || hit.d >= d)) return hit.v;
    if (until ? (++nodes & 15) === 0 && until() <= 0 : (work += m * (m + 8)) > WH.work) { stop = true; return 0.5; }
    let top = 0;
    for (const g of S) { const v = split(S, c => mk[g * n + c], d - 1, true); if (stop) return 0.5; if (v > top) top = v; }
    memo.set(key, { d, v: top, full: m <= WH.exact });
    return top;
  };
  const split = (S, markOf, d, inS) => {                         // a guess's worth: the groups each colouring leaves the other side
    const m = S.length, gr = [];
    let own = 0;
    for (const c of S) { const k = markOf(c); if (k === 242) { own++; continue; } (gr[k] || (gr[k] = [])).push(c); }
    let v = own / m, parts = 0;
    for (const grp of gr) if (grp) { parts++; v += grp.length / m * (1 - V(grp, d)); if (stop) return 0; }
    return !inS && parts === 1 && !own && gr.find(x => x).length === m ? -1 : v;   // (-1: a guess that tells nothing)
  };
  const C = cand.map((_, i) => i);
  let move = cand[0], top = 0, depth = 0;
  for (let d = 1; d <= WH.depth && !stop; d++) {                 // the candidates as guesses, deeper and deeper
    const vals = [];
    for (const g of C) { const v = split(C, c => mk[g * n + c], d - 1, true); if (stop) break; vals.push({ w: cand[g], v }); }
    if (stop) break;
    vals.sort((a, b) => b.v - a.v);
    top = vals[0].v; move = wordleTop(vals.filter(x => x.v >= top - WH.near), rng).w; depth = d;   // one of the best few (near the top)
    if (n <= WH.exact) break;
  }
  if (n <= WH.rootAll && depth) {                                // every other answer word, at the depth reached
    stop = false; work = 0;
    const told = !pm.guesses.length || wordleCandidates({ guesses: pm.guesses.slice(0, -1) }).length > n;   // (Shared only: the list is the square's)
    for (const w of GUESS5) { const W = w.toUpperCase(); if (cand.includes(W)) continue; let v = split(C, c => markCode(W, cand[c]), depth - 1, false); if (stop) break; if (v < 0) { if (!told) continue; v = 1 - top; } if (v > top + WH.margin) { top = v; move = W; } }
  }
  return { move, q: cand.includes(move) ? 1 / n : 0, shared: true };
}
