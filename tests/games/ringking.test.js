'use strict';
// King of the Ring: its rules, its computer and its settings (tests/games: `node --test tests/games/ringking.test.js`).
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const R = require('../../src/games/ringking/rules.js');
const A = require('../../src/games/ringking/ai.js');
const M = require('../../src/games/ringking/meta.js');

const T = 'ringking';
const rng = () => E.makeRng('ringking');
const clone = v => JSON.parse(JSON.stringify(v));
const mini = seed => E.newMini(T, E.makeRng('ringking:' + (seed || 0)));
const pick = r => a => a[Math.floor(r() * a.length)];

test('King of the Ring: admin only, its kind and its version', () => {
  assert.deepEqual([M.release, M.category, M.format, M.placeholder, M.superChaos], ['admin', 'skill', 'shared', false, false]);
  assert.equal(M.minVersion, '1.66.0'); assert.ok(E.cmpVersion(M.minVersion, E.CLIENT_VERSION) <= 0);
  assert.ok(M.lineupBlurb.length <= 120 && M.luckSkill >= 1 && M.luckSkill <= 5); assert.ok(M.explainer.play && M.explainer.win);
  assert.ok(!/\b(bet|wager|chip|jackpot|gambl|casino|slot)/i.test(JSON.stringify([M.info, M.explainer, M.lineupBlurb])));
});
test('King of the Ring: the deal is the same from the same square, and nothing is hidden', () => {
  assert.deepEqual(mini('a'), mini('a')); const m = mini('a');
  assert.equal(E.secretOf(m), null); assert.deepEqual(clone(E.publicMini(m)), clone(E.publicMini(m, 'O')));
});
test('King of the Ring: a bad move is refused and changes nothing', () => {
  const m = mini(), was = clone(m);
  for (const bad of ['x', 3, null, { x: 50, a: 900 }, { x: 10, a: 900, p: 50 }, { x: 50, a: 100, p: 50 }, { x: 50, a: 900, p: 0 }, { x: 50.5, a: 900, p: 50 }]) { const r = E.applyMove(m, 'X', bad, rng()); assert.equal(r.ok, false, JSON.stringify(bad)); assert.ok(r.reason); }
  assert.deepEqual(m, was);
});
const fs = require('fs');
test('King of the Ring: the motion is plain arithmetic, the same every time', () => {
  const src = fs.readFileSync(require.resolve('../../src/games/ringking/rules.js'), 'utf8'); assert.ok(!/Math\.(sin|cos|tan|atan|random|pow|exp|log)/.test(src.replace(/\/\/.*$/gm, '')));
  for (let i = 0; i < 40; i++) { const r = E.makeRng('rk' + i), from = a => a[0], a = mini(), b = mini(); let p = 'X'; for (let n = 0; n < 6; n++) { const mv = R.randomMove(a, p, r, from); const x = E.applyMove(a, p, mv, r), y = E.applyMove(b, p, mv, r); assert.deepEqual(x, y); assert.deepEqual(a, b); if (x.outcome !== 'continue') break; p = p === 'X' ? 'O' : 'X'; } }
});
test('King of the Ring: a stone thrown at the ring rests in it, a soft one short of the line is taken off, a hard one leaves the sheet', () => {
  const m = mini(), c = R.rkCfg(m), p = A.rkPowerFor(c, R.RK.cy - R.RK.y0);
  assert.ok(E.applyMove(m, 'X', { x: 50, a: 900, p }, rng()).ok); assert.equal(m.st.length, 1); assert.ok(R.rkIn(c, m.st[0]), JSON.stringify(m.st)); assert.equal(R.rkOwner(m.st[0]), 'X'); assert.deepEqual(m.last.to, { X: 1, O: 0 });
  const soft = mini(); E.applyMove(soft, 'X', { x: 50, a: 900, p: 3 }, rng()); assert.equal(soft.st.length, 0, 'short of the line');
  const hard = mini(); E.applyMove(hard, 'X', { x: 50, a: 900, p: 100 }, rng()); assert.equal(hard.st.length, 0, 'off the far end');
});
test('King of the Ring: the goal in the ring at once wins; knocking theirs in hands it over; a stone can be knocked out', () => {
  const m = mini(), c = R.rkCfg(m), p = A.rkPowerFor(c, R.RK.cy - R.RK.y0); assert.equal(c.goal, 2);
  m.st = [[R.RK.cx - 9, R.RK.cy + 4, 1]]; const w = E.applyMove(m, 'X', { x: 58, a: 900, p }, rng()); assert.equal(w.outcome, 'win'); assert.equal(w.note, 'ring'); assert.equal(w.winner || 'X', 'X');
  const g = mini(); g.st = [[R.RK.cx - 9, R.RK.cy + 4, 2], [R.RK.cx + 9, R.RK.cy + 4, 2]]; const o = E.applyMove(g, 'X', { x: 30, a: 900, p: 20 }, rng()); assert.equal(o.outcome, 'win'); assert.equal(o.winner, 'O'); assert.equal(o.note, 'gift');
  const k = mini(); k.st = [[50, R.RK.cy, 2]]; E.applyMove(k, 'X', { x: 50, a: 900, p: 100 }, rng()); assert.equal(R.rkCount(c, k.st).O, 0, 'knocked out of the ring');
});
test('King of the Ring: at most the stones allowed each, and the throws run out on the count', () => {
  const m = mini(), c = R.rkCfg(m); m.st = [[20, 60, 1], [30, 70, 1], [70, 60, 1], [80, 70, 1], [50, 50, 1]]; assert.equal(m.st.length, c.stones);
  const lift = R.rkLift(c, m.st, 'X'); assert.ok(lift >= 0); E.applyMove(m, 'X', { x: 50, a: 900, p: 3 }, rng()); assert.equal(m.st.length, c.stones - 1, 'the furthest out was lifted for the throw');
  const e = mini(); e.n = { X: c.maxTurns, O: c.maxTurns - 1 }; assert.equal(R.rkLeft(e), 1); e.st = [[R.RK.cx, R.RK.cy, 1]]; const r = E.applyMove(e, 'O', { x: 30, a: 900, p: 3 }, rng()); assert.equal(r.outcome, 'win'); assert.equal(r.winner, 'X'); assert.equal(r.note, 'ahead');
  const t = mini(); t.n = { X: c.maxTurns, O: c.maxTurns - 1 }; const d = E.applyMove(t, 'O', { x: 30, a: 900, p: 3 }, rng()); assert.equal(d.outcome, 'draw'); assert.equal(d.note, 'tie');
});
test('King of the Ring: random squares always end, every move with its flash and its time', () => {
  for (let i = 0; i < 150; i++) {
    const m = mini('r' + i), r = E.makeRng('rr' + i), from = pick(r); let p = 'X', out = null;
    for (let n = 0; n < 400 && !out; n++) {
      const mv = R.randomMove(m, p, r, from), o = E.applyMove(m, p, mv, r); assert.ok(o.ok, JSON.stringify([mv, o]));
      const f = {}; R.moveFlash(mv, p, null, null, m, f); assert.ok(Object.keys(f).length === 1); const ms = R.flashMs(f, 0, o.outcome === 'win'); assert.ok(ms > 0 && ms < 20000, String(ms));
      assert.doesNotThrow(() => JSON.stringify(E.publicMini(m)));
      if (o.outcome !== 'continue') out = o; else if (!o.again) p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(out, 'square ' + i + ' ended');
  }
});
test('King of the Ring: every level plays whole squares to an end with moves the rules take', () => {
  for (const level of ['easy', 'normal', 'hard']) for (let i = 0; i < 4; i++) {
    const m = mini(level + i), r = E.makeRng(level + i); let p = 'X', out = null;
    for (let n = 0; n < 400 && !out; n++) {
      const pm = E.publicMini(m, p); assert.ok(Number.isFinite(A.needs(pm, p)) && A.needs(pm, p) > 0);
      const b = E.localBest(pm, p, r, {}, { level, until: null }), o = E.applyMove(m, p, b.move, r); assert.ok(o.ok, level + ' ' + JSON.stringify([b.move, o]));
      if (o.outcome !== 'continue') out = o; else if (!o.again) p = p === 'X' ? 'O' : 'X';
    }
    assert.ok(out, level + ' ended');
  }
});
test('King of the Ring: a player alone in the square brings it to an end', () => {
  let won = 0; const N = 12;
  for (let i = 0; i < N; i++) {
    const m = mini('solo' + i), r = E.makeRng('solo' + i); let out = null;
    for (let n = 0; n < 300 && !out; n++) { const b = E.localBest(E.publicMini(m, 'X'), 'X', r, {}, { level: 'hard', until: null }), o = E.applyMove(m, 'X', b.move, r); assert.ok(o.ok); if (o.outcome !== 'continue') out = o; }
    assert.ok(out, 'alone, it ended'); if (out.outcome === 'win' && (out.winner || 'X') === 'X') won++;
  }
  assert.ok(won >= 10, 'won alone ' + won + ' of ' + N);
});

test('ringking: the three-tap throw: each sweep covers its range there and back, and every stop makes a move the rules take', () => {
  const R = E.rulesOf('ringking'), per = 1000;
  for (let k = 0; k < 3; k++) {
    const vals = []; for (let ms = 0; ms <= per; ms += 5) vals.push(R.rkTapVal(k, R.rkWave(ms, per)));
    assert.equal(vals[0], vals[vals.length - 1], 'back where it began after a period');
    assert.ok(new Set(vals).size > 30, 'it sweeps');
  }
  assert.equal(R.rkTapVal(0, 0), R.RK.x0); assert.equal(R.rkTapVal(0, 1), R.RK.x1);
  assert.ok(R.rkTapVal(1, 0) > 900 && R.rkTapVal(1, 1) < 900, 'the aim sweeps from the left of straight up to the right');
  for (const u of [0, 0.13, 0.5, 0.77, 1]) for (const v of [0, 0.4, 1]) assert.ok(R.rkOk({ x: R.rkTapVal(0, u), a: R.rkTapVal(1, v), p: R.rkTapVal(2, u) }), 'a legal throw');
  assert.equal(R.rkCfg({ type: 'ringking' }).controls, 'taps'); assert.equal(R.rkCfg({ type: 'ringking', tune: { controls: 'pull' } }).controls, 'pull');
});
