'use strict';
// The computer's trained judgment (src/core/judge.js, judge-data.js; docs/ai.md): Hard's choice of square. Its numbers
// are of the shape the arithmetic expects, it judges a turned or mirrored board the same, a game it was not trained
// on is judged as the average game, and Hard chooses by it. Plain node --test.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const { JUDGE } = require('../../src/core/judge-data.js');

const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const LINEUP = ['apple', 'bingo', 'bs', 'bullseye', 'candy', 'coins', 'gems', 'hangman', 'hilo', 'hunt', 'pig', 'plinko', 'snakes', 'split', 'takeover', 'wordle'];
const unpack = t => { const raw = Buffer.from(t[3], 'base64'), out = []; for (let i = 0; i < t[0]; i++) out.push(Array.from({ length: t[1] }, (_, j) => raw.readInt16LE(2 * (i * t[1] + j)) * t[2])); return out; };

test('the judgment\'s numbers: every layer of the shape the arithmetic expects, every trained game one the engine has', () => {
  assert.equal(JUDGE.v, 1);
  const { D, H, types, trained, t } = JUDGE, shape = k => [t[k][0], t[k][1]];
  assert.ok(Array.isArray(types) && types.length > 100 && new Set(types).size === types.length);
  assert.ok(trained.length >= 100, `trained on most games (${trained.length})`);
  for (const g of trained) { assert.ok(types.includes(g), g); assert.ok(E.TYPES.includes(g), `${g}: a game the engine has`); }
  for (const g of LINEUP) assert.ok(trained.includes(g), `${g}: trained`);
  assert.deepEqual(shape('emb.weight'), [types.length + 1, D]);
  assert.deepEqual(shape('f.0.weight'), [32, 16 + D]); assert.deepEqual(shape('f.2.weight'), [H, 32]);
  assert.deepEqual(shape('g.0.weight'), [32, 3 * H]); assert.deepEqual(shape('g.2.weight'), [16, 32]);
  assert.deepEqual(shape('head.0.weight'), [32, 32 + 7]); assert.deepEqual(shape('head.2.weight'), [1, 32]);
  for (const k of Object.keys(t)) for (const row of unpack(t[k])) for (const v of row) assert.ok(Number.isFinite(v) && Math.abs(v) < 100, `${k}: a plain number`);
  assert.ok(E.judgeReady());
});

// A made-up decision, straight into the network: who holds what, the needs, the candidates.
function sample(rng) {
  const own = new Int8Array(9), type = new Array(9), a = new Float64Array(9), b = new Float64Array(9), cs = [];
  for (let j = 0; j < 9; j++) {
    const u = rng();
    own[j] = u < 0.15 ? 1 : u < 0.3 ? 2 : 0;
    if (own[j]) continue;
    type[j] = LINEUP[Math.floor(rng() * LINEUP.length)]; a[j] = 0.5 + rng() * 7; b[j] = rng() < 0.1 ? Infinity : 0.5 + rng() * 7;
    cs.push({ square: j, q: rng() * 0.3, ql: 0, kind: 1 + Math.floor(rng() * 4), aa: Math.max(0.5, a[j] - 1), ab: b[j], value: 0.5 + rng() * 8, gain: rng() * 0.4, score: rng() * 2, close: rng() < 0.2 ? 1 : 0, safe: 0 });
  }
  return { own, type, a, b, cs };
}
// The board's eight symmetries, as where each square goes.
const ROT = [2, 5, 8, 1, 4, 7, 0, 3, 6], MIR = [2, 1, 0, 5, 4, 3, 8, 7, 6];
const SYM = (() => { const out = []; let p = [0, 1, 2, 3, 4, 5, 6, 7, 8]; for (let r = 0; r < 4; r++) { out.push(p.slice(), p.map(i => MIR[i])); p = p.map(i => ROT[i]); } return out; })();

test('the judgment: a share of matches for every candidate, the same on a turned or mirrored board, the same every time', () => {
  const rng = lcg(7);
  let seen = 0;
  for (let n = 0; n < 60; n++) {
    const s = sample(rng);
    if (s.cs.length < 2) continue;
    const v = E.judgeCore(s.own, s.type, s.a, s.b, s.cs, 12);
    assert.equal(v.length, s.cs.length); assert.ok(v.every(x => x > 0 && x < 1));
    assert.deepEqual(E.judgeCore(s.own, s.type, s.a, s.b, s.cs, 12), v, 'no chance in it');
    for (const p of SYM) {
      const own = new Int8Array(9), type = new Array(9), a = new Float64Array(9), b = new Float64Array(9);
      for (let j = 0; j < 9; j++) { own[p[j]] = s.own[j]; type[p[j]] = s.type[j]; a[p[j]] = s.a[j]; b[p[j]] = s.b[j]; }
      const w = E.judgeCore(own, type, a, b, s.cs.map(c => Object.assign({}, c, { square: p[c.square] })), 12);
      w.forEach((x, k) => assert.ok(Math.abs(x - v[k]) < 1e-9, `the board turned or mirrored: the same judgment (${x} against ${v[k]})`));
    }
    seen++;
  }
  assert.ok(seen > 40);
});

test('Hard chooses its square by the judgment, a game it was not trained on judged as the average game; the setting off, and it chooses by its playouts', () => {
  const st = E.newMatch(lcg(3), { games: LINEUP.slice(0, 9) });
  E.localForget();
  const m = E.cpuMove(st, lcg(11), null, { level: 'hard' });
  assert.ok(m.judge && !m.mc, 'by the judgment');
  const open = st.squares.map((s, i) => (s.owner ? -1 : i)).filter(i => i >= 0);
  assert.equal(m.judge.p.length, open.length); assert.equal(m.judge.p[open.indexOf(m.square)], Math.max(...m.judge.p), 'the square it rates highest');
  assert.ok(E.playMove(st, m.square, m.move, lcg(2)).ok, 'a legal move');
  assert.ok(!E.cpuMove(E.newMatch(lcg(3), { games: LINEUP.slice(0, 9) }), lcg(11), null, { level: 'normal' }).judge, 'Normal: not by the judgment');
  E.setAiWeights({ hardJudge: 0 });
  try { const off = E.cpuMove(E.newMatch(lcg(3), { games: LINEUP.slice(0, 9) }), lcg(11), null, { level: 'hard' }); assert.ok(off.mc && !off.judge, 'the setting off: its playouts'); }
  finally { E.setAiWeights(null); }
  // a game it was not trained on: judged all the same, as the average game (and exactly as any other game it does not know would be)
  const st2 = E.newMatch(lcg(5), { games: LINEUP.slice(0, 9) }), own = new Int8Array(9), a = Float64Array.from({ length: 9 }, (_, j) => 3 + j / 4), b = Float64Array.from({ length: 9 }, (_, j) => 5 - j / 4);
  const cs = [0, 4, 8].map(j => ({ square: j, q: 0.1, ql: 0, kind: 3, aa: a[j] - 1, ab: b[j], value: 6.5, gain: 0.1, score: 0.65, close: 0, safe: 0 }));
  const types = st2.squares.map(s => s.mini.type), unknown = types.map((t, j) => (j === 4 ? 'no-such-game' : t)), other = types.map((t, j) => (j === 4 ? 'another-unknown' : t));
  assert.equal(E.judgeKnows('no-such-game'), false);
  const vu = E.judgeCore(own, unknown, a, b, cs, 9);
  assert.deepEqual(E.judgeCore(own, other, a, b, cs, 9), vu, 'any game it does not know: the same average game');
  assert.notDeepEqual(E.judgeCore(own, types, a, b, cs, 9), vu, 'a game it knows is judged as itself');
  const not = E.TYPES.find(t => !JUDGE.trained.includes(t) && !E.SC_ONLY.includes(t) && E.dealable(t));
  if (not) {
    const st3 = E.newMatch(lcg(5), { games: LINEUP.slice(0, 8).concat(not) });
    assert.ok(st3.squares.some(s => s.mini.type === not));
    assert.equal(E.judgeReads(st3), true);
    const p = E.cpuMove(st3, lcg(11), null, { level: 'hard' });
    assert.ok(p.judge && !p.mc, `${not} on the board: still by the judgment`);
  }
  // (the training tools can make it leave a board with too many such games to the playouts: `unmet`)
  E.setJudge(Object.assign({}, JUDGE, { trained: LINEUP.slice(0, 8), unmet: 0 }));
  try { E.localForget(); const p = E.cpuMove(E.newMatch(lcg(3), { games: LINEUP.slice(0, 9) }), lcg(11), null, { level: 'hard' }); assert.ok(p.mc && !p.judge, 'unmet 0 and a game outside its list: its playouts'); }
  finally { E.setJudge(null); E.localForget(); }
});
