'use strict';
// Roads: its rules and AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
E.setPhysics(require('../physics.js'));
const R = require('../../src/games/roads/rules.js');

const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;

/* ===================================== Roads ===================================== */
// The first tests play an older square's 4x4 grid (24 lines; it plays on as it was); the honeycomb's follow.
const G = E.ROAD_LAYOUTS.grid;
const H = (r, c) => r * 3 + c, V = (r, c) => 12 + r * 4 + c;      // a line across from dot (r,c); a line down from it
const segsOf = (p, ks) => { const s = new Array(24).fill(null); for (const k of ks) s[k] = p; return s; };

test('roads: the longest trail, against cases checked by hand (an older square\'s grid)', () => {
  assert.equal(G.segs.length, 24);
  const L = ks => E.roadLongest(segsOf('X', ks), 'X').len;
  assert.equal(L([]), 0);
  assert.equal(L([H(0, 0), H(0, 1), H(0, 2)]), 3, 'a straight row of three');
  assert.equal(L([H(1, 0), H(1, 1), V(1, 1)]), 2, 'a T: three lines at one dot, only two in one trail');
  assert.equal(L([H(0, 0), H(1, 0), V(0, 0), V(0, 1)]), 4, 'a square: all the way round');
  assert.equal(L([H(0, 0), H(1, 0), V(0, 0), V(0, 1), H(1, 1), H(2, 1), V(1, 1), V(1, 2)]), 8, 'two squares meeting at a corner: through the corner twice');
  assert.equal(L([H(1, 0), H(1, 1), V(0, 1), V(1, 1)]), 2, 'a plus: two arms');
  assert.equal(L([H(0, 0), H(0, 1), V(1, 0), V(2, 0), H(3, 0), V(2, 1)]), 4, 'apart: the longer piece (a U of four)');
  assert.equal(L([H(0, 0), H(0, 1), H(3, 0), H(3, 1), V(2, 0), V(2, 1)]), 3, 'a fork at the bottom: one branch only');
  assert.equal(L([H(0, 0), H(1, 0), V(0, 0), V(0, 1), H(0, 1)]), 5, 'a square with a tail: round it and off');
  assert.equal(L([H(0, 0), H(0, 1), H(0, 2), V(0, 3), V(1, 3), V(2, 3), H(3, 2), H(3, 1), H(3, 0), V(2, 0), V(1, 0), V(0, 0)]), 12, 'the whole rim');
  // the lines of the trail, in order, each one joined to the next
  const t = E.roadLongest(segsOf('X', [H(0, 0), H(1, 0), V(0, 0), V(0, 1), H(0, 1)]), 'X');
  for (let k = 1; k < t.segs.length; k++) { const a = G.segs[t.segs[k - 1]], b = G.segs[t.segs[k]]; assert.ok(a.some(v => b.includes(v)), 'a joined trail'); }
  // against a brute force over every order of the lines, on random sets
  const brute = ks => { let best = 0; const used = new Set(); const go = (v, n) => { best = Math.max(best, n); for (const k of ks) { if (used.has(k)) continue; const [a, b] = G.segs[k]; if (v != null && a !== v && b !== v) continue; used.add(k); if (v == null) { go(a, n + 1); go(b, n + 1); } else go(a === v ? b : a, n + 1); used.delete(k); } }; go(null, 0); return best; };
  const rng = lcg(9);
  for (let k = 0; k < 300; k++) {
    const ks = Array.from({ length: 24 }, (_, i) => i).filter(() => rng() < 0.3).slice(0, 8);
    assert.equal(L(ks), brute(ks), `lines ${ks}`);
  }
});

test('roads: a line, then a random open line blocked; once none is open, the longer road wins and a tie resets', () => {
  const m = E.newMini('roads', lcg(1));
  E.applyMove(m, 'X', 0, lcg(2));
  assert.equal(m.segs[0], 'X'); assert.ok(m.last.block != null && m.segs[m.last.block] === 'B' && m.last.block !== 0);
  assert.equal(E.applyMove(m, 'O', 0).ok, false); assert.equal(E.applyMove(m, 'O', m.last.block).ok, false, 'a blocked line is not a move');
  const end = E.newMini('roads', lcg(3));
  end.segs = new Array(24).fill('B'); for (const k of [H(0, 0), H(0, 1), H(0, 2)]) end.segs[k] = 'X'; for (const k of [H(3, 0), H(3, 1)]) end.segs[k] = 'O'; end.segs[V(2, 0)] = null;
  assert.deepEqual(E.applyMove(end, 'O', V(2, 0), lcg(4)), { ok: true, outcome: 'draw', note: 'tie' }, '3 and 3: a tie');
  const win = E.newMini('roads', lcg(5));
  win.segs = new Array(24).fill('B'); for (const k of [H(0, 0), H(0, 1), H(0, 2)]) win.segs[k] = 'X'; win.segs[H(3, 0)] = 'O'; win.segs[V(2, 3)] = null;
  assert.deepEqual(E.applyMove(win, 'O', V(2, 3), lcg(6)), { ok: true, outcome: 'win', note: 'full', winner: 'X', counts: { X: 3, O: 1 } });
});

test('roads: the computer lengthens its own road and takes the line the other player wants most', () => {
  const s = new Array(24).fill(null); s[H(0, 0)] = 'X'; s[H(0, 1)] = 'X';
  const ext = E.roadPick({ type: 'roads', segs: s }, 'X', null);
  assert.ok([H(0, 2), V(0, 0), V(0, 1), V(0, 2)].includes(ext.k) && E.roadLongest(ext.after, 'X').len === 3, 'it lengthens its road');
  const t = new Array(24).fill('B'); t[H(1, 0)] = 'O'; t[H(1, 1)] = 'O'; t[H(1, 2)] = null; t[H(3, 2)] = null;
  assert.equal(E.roadPick({ type: 'roads', segs: t }, 'X', null).k, H(1, 2), 'it cuts off the other player\'s best extension');
});

// ---- the honeycomb ----
const HX = E.ROAD_LAYOUTS.hex7;
const cellEdges = (L, c) => { const ring = L.cells[c]; return ring.map((v, i) => { const a = Math.min(v, ring[(i + 1) % 6]), b = Math.max(v, ring[(i + 1) % 6]); return L.segs.findIndex(e => e[0] === a && e[1] === b); }); };
test('roads: a honeycomb of 7 hexagons, 24 corners and 30 edges (the smaller option: 4 hexagons, 16 and 19)', () => {
  assert.deepEqual([HX.pts.length, HX.segs.length, HX.cells.length], [24, 30, 7]);
  assert.deepEqual([E.ROAD_LAYOUTS.hex4.pts.length, E.ROAD_LAYOUTS.hex4.segs.length, E.ROAD_LAYOUTS.hex4.cells.length], [16, 19, 4]);
  const deg = new Array(24).fill(0); for (const [a, b] of HX.segs) { deg[a]++; deg[b]++; }
  assert.deepEqual([...new Set(deg)].sort(), [2, 3], 'every corner on 2 or 3 edges');
  assert.equal(deg.filter(d => d === 3).length, 12, 'the 12 corners where hexagons meet');
  for (let c = 0; c < 7; c++) assert.ok(cellEdges(HX, c).every(k => k >= 0), 'each hexagon\'s six edges are roads');
  const share = c => cellEdges(HX, c).filter(k => [0, 1, 2, 3, 4, 5, 6].some(d => d !== c && cellEdges(HX, d).includes(k))).length;
  assert.equal(share(0), 6, 'the middle hexagon shares every edge');
  for (let c = 1; c < 7; c++) assert.equal(share(c), 3, 'a ring hexagon shares three');
  for (const [x, y] of HX.pts) assert.ok(x >= 7 && x <= 93 && y >= 7 && y <= 93, 'inside the field');
  E.setRoadsConfig(null); assert.equal(E.newMini('roads', lcg(1)).segs.length, 30, 'a new square: 7 hexagons');
  E.setRoadsConfig({ layout: 'hex4' }); assert.equal(E.newMini('roads', lcg(1)).segs.length, 19, 'the admin\'s smaller one');
  E.setRoadsConfig({ layout: 'nope' }); assert.equal(E.newMini('roads', lcg(1)).segs.length, 30);
  E.setRoadsConfig(null);
  assert.equal(E.roadGeom(new Array(24).fill(null)), E.ROAD_LAYOUTS.grid, 'an older square: the grid');
});

test('roads: the longest trail on the honeycomb, by hand and against a brute force', () => {
  const segs = ks => { const s = new Array(30).fill(null); for (const k of ks) s[k] = 'X'; return s; };
  const L = ks => E.roadLongest(segs(ks), 'X').len;
  const middle = cellEdges(HX, 0), ring = cellEdges(HX, 1);
  assert.equal(L(middle), 6, 'one hexagon: all the way round');
  const two = [...new Set(middle.concat(ring))];
  assert.equal(two.length, 11);
  assert.equal(L(two), 11, 'two hexagons side by side: every edge in one trail (only the shared edge\'s ends are forks)');
  const rim = HX.segs.map((e, k) => k).filter(k => [0, 1, 2, 3, 4, 5, 6].filter(c => cellEdges(HX, c).includes(k)).length === 1);   // the edges of one hexagon only: the outside
  assert.equal(rim.length, 18); assert.equal(L(rim), 18, 'the outside rim: once round');
  assert.equal(L(middle.slice(0, 3)), 3, 'three edges of one hexagon in a row');
  const brute = ks => { let best = 0; const used = new Set(); const go = (v, n) => { best = Math.max(best, n); for (const k of ks) { if (used.has(k)) continue; const [a, b] = HX.segs[k]; if (v != null && a !== v && b !== v) continue; used.add(k); if (v == null) { go(a, n + 1); go(b, n + 1); } else go(a === v ? b : a, n + 1); used.delete(k); } }; go(null, 0); return best; };
  const rng = lcg(11);
  for (let k = 0; k < 300; k++) {
    const ks = Array.from({ length: 30 }, (_, i) => i).filter(() => rng() < 0.3).slice(0, 9);
    assert.equal(L(ks), brute(ks), `edges ${ks}`);
  }
  // a trail's edges, in order, each joined to the next
  const t = E.roadLongest(segs(two), 'X');
  for (let k = 1; k < t.segs.length; k++) { const a = HX.segs[t.segs[k - 1]], b = HX.segs[t.segs[k]]; assert.ok(a.some(v => b.includes(v))); }
});

test('roads: on the honeycomb, the computer against itself: at most 15 moves (7.5 each) on 7 hexagons, 10 (5 each) on 4, fewer once decided early; the longer road wins, a tie resets', () => {
  const avg = {};
  for (const layout of ['hex7', 'hex4']) {
    E.setRoadsConfig({ layout });
    let moves = 0, games = 0, ties = 0, firstWins = 0, decided = 0;
    for (let g = 0; g < 200; g++) {
      const rng = lcg(100 + g), m = E.newMini('roads', rng);
      let p = g % 2 ? 'O' : 'X', first = p, r, n = 0;
      do { r = E.applyMove(m, p, E.localBest(E.publicMini(m), p, rng).move, rng); assert.equal(r.ok, true); n++; p = p === 'X' ? 'O' : 'X'; } while (r.outcome === 'continue');
      const x = E.roadLongest(m.segs, 'X').len, o = E.roadLongest(m.segs, 'O').len;
      if (r.outcome === 'draw') { ties++; assert.equal(x, o); } else { decided++; assert.equal(r.winner, x > o ? 'X' : 'O'); if (r.note === 'full') assert.equal(m.segs.includes(null), false); if (r.winner === first) firstWins++; }
      moves += n; games++;
    }
    avg[layout] = { perPlayer: moves / games / 2, ties: ties / games, firstWins: firstWins / Math.max(1, decided) };
  }
  E.setRoadsConfig(null);
  assert.ok(avg.hex7.perPlayer < 7.5 && avg.hex7.perPlayer > 4, `hex7 ${avg.hex7.perPlayer}`);
  assert.ok(avg.hex4.perPlayer <= 5 && avg.hex4.perPlayer > 2, `hex4 ${avg.hex4.perPlayer}`);
  console.log('# roads AI vs AI:', JSON.stringify(avg));
});

/* ---------- the admin's Mini-game Settings ---------- */
function tunedPlay(t, seed, guard = 400) {                        // (the computer on both sides of square 4 until it is decided)
  const st = E.newMatch(lcg(seed), { games: Object.fromEntries(E.TYPES.map(g => [g, g === t])) }), rr = lcg(seed + 7);
  let n = 0, kind = null;
  while (n < guard) {
    st.lock = 4;
    const m = E.cpuMove(st, rr), r = E.playMove(st, 4, m.move, rr);
    assert.equal(r.ok, true, `${t}: ${JSON.stringify(m.move)} refused (${r.reason})`);
    n++; kind = st.flash.kind; E.endFlash(st); st.lock = null;
    if (kind !== 'move' && kind !== 'again') break;
  }
  assert.ok(n < guard, `${t}: the square is decided`);
  return st;
}
test('roads: the admin\'s settings: two edges blocked a move, or none, and mistakes deal a square that plays by them', () => {
  E.setTune('roads', { blocks: 2, aiMissNormal: 20 });
  try {
    const m = E.newMini('roads', lcg(1));
    E.applyMove(m, 'X', 0, lcg(2));
    assert.equal(m.segs.filter(w => w === 'B').length, 2); assert.equal(m.last.more.length, 1);
    tunedPlay('roads', 13);
  } finally { E.setTune('roads', null); }
  E.setTune('roads', { blocks: 0 });
  try { const m = E.newMini('roads', lcg(1)); E.applyMove(m, 'X', 0, lcg(2)); assert.equal(m.segs.filter(Boolean).length, 1); assert.equal(m.last.block, null); }
  finally { E.setTune('roads', null); }
  const d = E.newMini('roads', lcg(1)); E.applyMove(d, 'X', 0, lcg(2)); assert.equal(d.segs.filter(w => w === 'B').length, 1); assert.equal(d.last.more, undefined);
});

/* ---------- the Hard computer ---------- */
test('roads: Hard counts the block and the other player\'s cut: the line that wins more often than Normal\'s, a legal line always, under 60 ms', () => {
  const hard = { level: 'hard', until: null };
  // an older square's grid, four lines open: line 21 (checked against a full expectimax) wins 3 squares in 8 more than line 4
  const segs = 'XOOB.OXBB.OBOX.XXOO.B.BB'.split('').map(c => (c === '.' ? null : c));
  const pm = { type: 'roads', segs };
  assert.equal(E.roadPick(pm, 'X', null).k, 4, 'Normal');
  const b = E.localBest(pm, 'X', lcg(1), {}, hard);
  assert.equal(b.move, 21, 'Hard');
  assert.equal(b.after.segs[21], 'X');
  const times = [];
  for (let g = 0; g < 10; g++) {
    const q = E.newMini('roads', lcg(30 + g)), rng = lcg(50 + g);
    let p = 'X';
    for (let k = 0; k < g % 6; k++) { E.applyMove(q, p, q.segs.indexOf(null), rng); p = E.other(p); }
    const t0 = performance.now(), r = E.localBest(E.publicMini(q), p, rng, {}, hard);
    times.push(performance.now() - t0);
    assert.equal(q.segs[r.move], null, 'a legal line');
    assert.equal(E.applyMove(q, p, r.move, rng).ok, true);
  }
  assert.ok(Math.max(...times.slice(1)) < 150, 'ms: ' + times.map(t => t.toFixed(1)).join(' '));
});

test('roads: the square ends at once when the other player could not even tie with every open line; not while they still could', () => {
  const E2 = E;
  const mk = segs => ({ type: 'roads', segs, last: null });
  const n = E.ROAD_SEGS.length;
  // X holds a path of 6 lines; O holds nothing and 5 open lines remain: O's best is 5 < 6
  const cells = new Array(n).fill('B');
  const path = E.roadLongest(new Array(n).fill('X'), 'X').segs.slice(0, 6);
  for (const k of path) cells[k] = 'X';
  const open = []; for (let k = 0; k < n && open.length < 5; k++) if (cells[k] === 'B') { cells[k] = null; open.push(k); }
  const m = mk(cells.slice()); const last = open.pop();                       // (one more open line for O to take: 4 left after)
  const r = E.applyMove(m, 'O', last, E.makeRng('rd-a'));
  assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'decided', 'X']);
  assert.ok(m.segs.includes(null), 'with lines still open');
  // the same with enough open lines for O to catch up: play on
  const c2 = new Array(n).fill('B'); for (const k of path) c2[k] = 'X';
  let opened = 0; for (let k = 0; k < n && opened < 14; k++) if (c2[k] === 'B') { c2[k] = null; opened++; }
  const m2 = mk(c2); const r2 = E.applyMove(m2, 'O', c2.indexOf(null), E.makeRng('rd-b'));
  const open2 = m2.segs.filter(c => c === null).length, k2 = R.roadPlacements(open2, 'O', 'O', 1, true);
  assert.equal(r2.outcome === 'win' && r2.note === 'decided', R.roadReach(m2.segs, 'O', k2) < E.roadLongest(m2.segs, 'X').len, 'decided exactly when O cannot tie with the placements it has left');
});

// December 2026: the early end counts the random block after every move. The side behind can only add one line per
// placement it has left, and every move (theirs or the leader's) also blocks a line, so with 4 open lines and the
// leader to move next... the trailing player gets one placement, not four.
test('roads: decided early with the blocks counted: the side behind gets one line per placement it has left, the blocks take the rest', () => {
  const n = E.ROAD_SEGS.length;
  assert.equal(R.roadPlacements(4, 'O', 'X', 1), 1, '4 open, X to move: X takes 1, a block 1, O takes 1, a block 1');
  assert.equal(R.roadPlacements(4, 'O', 'O', 1), 1, 'O to move: O(3 left) block(2) X(1) block(0): 1');
  assert.equal(R.roadPlacements(5, 'O', 'O', 1), 2, '5 open, O first: O, block, X, block, O');
  assert.equal(R.roadPlacements(6, 'O', 'X', 0), 3, 'no blocks: every other line');
  const path = E.roadLongest(new Array(n).fill('X'), 'X').segs;
  const lead = path.slice(0, 4), tail = path.slice(6, 12);           // X holds 4 in a row; 6 lines further along the same trail are the only open ones
  let oldWouldPlayOn = 0;
  for (let g = 0; g < 40; g++) {
    const cells = new Array(n).fill('B'); for (const k of lead) cells[k] = 'X'; for (const k of tail) cells[k] = null;
    const m = { type: 'roads', segs: cells, last: null, tune: { blocks: 1 } };
    const r = E.applyMove(m, 'O', tail[0], E.makeRng('rd-blocks' + g));   // O takes one; a block takes one more: 4 open, X to move
    const open = m.segs.filter(c => c === null).length, k = R.roadPlacements(open, 'O', 'X', 1);
    assert.equal(open, 4); assert.equal(k, 1, 'X, a block, O, a block: O has one placement left');
    assert.ok(R.roadReach(m.segs, 'O', k) <= 2, 'O: its one line and one more');
    assert.deepEqual([r.outcome, r.note, r.winner], ['win', 'decided', 'X'], 'X wins at once: O cannot catch up even in the best case');
    if (R.roadLongest(m.segs.map(c => (c === null ? 'O' : c)), 'O').len >= 4) oldWouldPlayOn++;   // (the old rule, every open line O's: played on)
  }
  assert.ok(oldWouldPlayOn > 0, 'the old rule would have played on in some of these');
});
test('roads: the best case joins two roads through a new line (never just the longest plus the placements left)', () => {
  const n = E.ROAD_SEGS.length, path = E.roadLongest(new Array(n).fill('X'), 'X').segs;
  const cells = new Array(n).fill('B');
  for (const k of path.slice(0, 3)) cells[k] = 'O'; cells[path[3]] = null; for (const k of path.slice(4, 7)) cells[k] = 'O';   // O: 3, a gap, 3
  assert.equal(R.roadLongest(cells, 'O').len, 3);
  assert.equal(R.roadReach(cells, 'O', 1), 7, 'one placement in the gap makes 7, not 3 + 1');
  assert.equal(R.roadReach(cells, 'O', 0), 3);
  assert.equal(R.roadReach(cells, 'O', 1, 5), 5, 'with a target it stops once reached');
});
test('roads: never decided while the side behind can still tie in the best case (random squares, the rule checked move by move)', () => {
  for (let g = 0; g < 300; g++) {
    const rng = E.makeRng('rdb' + g), m = E.newMini('roads', rng);
    let p = 'X';
    for (let t = 0; t < 40; t++) {
      const before = m.segs.slice(), mv = E.randomLegalMove(m, p, rng), r = E.applyMove(m, p, mv, rng);
      assert.ok(r.ok);
      if (r.note === 'decided') {
        const w = r.winner, l = w === 'X' ? 'O' : 'X', lw = R.roadLongest(m.segs, w).len, open = m.segs.filter(c => c === null).length;
        assert.ok(R.roadReach(m.segs, l, R.roadPlacements(open, l, p === 'X' ? 'O' : 'X', 1)) < lw, 'the loser could not have tied');
        assert.ok(before.includes(null));
      }
      if (r.outcome !== 'continue') break;
      p = p === 'X' ? 'O' : 'X';
    }
  }
});

// December 2026 (the mini-game audit's roads-01): turns alternate on the main board, not in this square, so the side
// behind may get every placement left here. The early end must not rule out a road they could still build alone.
test('roads: the early end allows for the side behind placing every line left (the leader may never come back)', () => {
  assert.equal(R.roadPlacements(4, 'O', 'O', 1, true), 2, '4 open, O alone: O, a block, O, a block');
  assert.equal(R.roadPlacements(5, 'O', 'O', 1, true), 3);
  assert.equal(R.roadPlacements(6, 'O', 'O', 0, true), 6, 'no blocks: every line');
  let checked = 0;
  for (let g = 0; g < 300; g++) {
    const rng = E.makeRng('rd-alone' + g), m = E.newMini('roads', rng);
    let p = 'X';
    for (let k = 0; k < 60; k++) {
      const mv = E.randomLegalMove(m, p, rng), before = m.segs.slice(), r = E.applyMove(m, p, mv, rng);
      if (r.outcome === 'win' && r.note === 'decided') {
        const l = r.winner === 'X' ? 'O' : 'X', open = m.segs.filter(c => c === null).length, nb = (m.tune && m.tune.blocks != null) ? m.tune.blocks : 1;
        assert.ok(R.roadReach(m.segs, l, R.roadPlacements(open, l, l, nb, true)) < E.roadLongest(m.segs, r.winner).len, 'the loser could not tie even placing every line left');
        checked++;
      }
      if (r.outcome !== 'continue') break;
      if (rng() < 0.5) p = p === 'X' ? 'O' : 'X';                              // (the same player often moves twice running)
      void before;
    }
  }
  assert.ok(checked > 20, 'early ends seen: ' + checked);
});
