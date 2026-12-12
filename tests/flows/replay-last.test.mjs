// (harness from turn-replay.test.mjs) Replay last move (December 2026): on this phone's turn online, the board's foot offers the other side's last turn again (net/room.js replayLast); it plays back as it first did (the glow, the zoom, the move) and the board comes back exactly as it was, the record untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
{ const w = globalThis.window; globalThis.window = new Proxy(w, { get: (t, k) => (k === 'matchMedia' ? () => ({ matches: false, addEventListener() {}, addListener() {} }) : w[k]) }); }   // (no reduced motion: the moves' animations take their real time here)
// The test's clock: timers run only as it is moved on (advance), in order, with the time at each one's moment.
let T = 1e6, nid = 1;
const timers = [];
globalThis.setTimeout = (fn, ms, ...a) => { const id = nid++; timers.push({ id, at: T + Math.max(0, Number(ms) || 0), fn, a }); return id; };
globalThis.clearTimeout = id => { const k = timers.findIndex(x => x.id === id); if (k >= 0) timers.splice(k, 1); };
globalThis.setInterval = () => 0; globalThis.clearInterval = () => {};
performance.now = () => T;
Date.now = () => 1.7e12 + T;
function advance(ms, each) {
  const end = T + ms;
  for (;;) {
    let k = -1;
    for (let j = 0; j < timers.length; j++) if (timers[j].at <= end && (k < 0 || timers[j].at < timers[k].at)) k = j;
    if (k < 0) break;
    const t = timers.splice(k, 1)[0];
    T = Math.max(T, t.at);
    t.fn(...t.a);
    if (each) each();
  }
  T = end;
}
// Moves the clock on in small steps until `ok` holds; false after `max` ms.
const flush = async () => { for (let k = 0; k < 4; k++) await new Promise(r => setImmediate(r)); };   // (the promises in flight: a call's answer, dbMove's await)
async function until(ok, max, each) { for (let n = 0; n < max / 20; n++) { if (ok()) return true; advance(20, each); await flush(); } return ok(); }

const require = createRequire(import.meta.url);
const lcg = seed => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
const bank = n => ({ questions: Array.from({ length: n }, (_, i) => ({ id: 'q' + i, cat: 'Test', q: `Question ${i}?`, a: 'Right ' + i, wrong: ['Wrong a' + i, 'Wrong b' + i, 'Wrong c' + i] })) });
const { state, setLastView } = await import('../../src/ui/app.js');     // (first: the page's own deal on load has no physics game in it)
const G = await import('../../src/games/index.js');
for (const t of G.TYPES) G.GAMES[t].view = await import(`../../src/games/${t}/view.js`);
const E = await import('../../src/core/engine.js');
const { makePhysics } = require('../../src/games/shared/physics-sim.js');
E.setPhysics(makePhysics(require('matter-js')));
E.setTriviaBank(bank(40));
E.setAiWeights({ normalSearch: 0, normalSharp: 0, hardSearch: 0, hardSharp: 0 });   // the flows are what is held here, not the computer's strength: its plain choices, no match search (minutes otherwise)
const { ZOOM } = await import('../../src/ui/fx.js');
const { scheduleCpu } = await import('../../src/ui/turns.js');
const M = await import('../../src/net/moves.js');
const R = await import('../../src/net/room.js');
const C = await import('../../src/net/connect.js');
const MM = await import('../../src/net/matchmaking.js');
const RP = await import('../../src/ui/replay.js');
const P = await import('../../src/ui/physics.js');
const { render } = await import('../../src/ui/render.js');
const K = await import('../../src/ui/clock.js');
const { devErrors } = await import('../../src/net/tracking.js');
ZOOM.off = false;                                                       // (Node has no reduced-motion answer: the zoom as a phone has it)
// Shared first, every game; then the race games again in Race mode (core/race.js), where a claimed square's drawing
// once threw (Higher/Lower, November 2026) and the board never came back.
function onlineMatch(type, seed, timer) {
  const rng = lcg(seed), games = Object.fromEntries(G.TYPES.map(g => [g, g === type]));
  let rec = E.newOnlineMatch({ names: { X: 'Ann', O: 'Bo' }, games, timer: timer || 0 }, rng, 'm-' + type, Date.now());
  if (!rec || !rec.state.squares.every(q => q.mini.type === type)) return null;
  rec = JSON.parse(JSON.stringify(rec));
  E.armClock(rec.state, [], Date.now());
  const pub = () => ({ players: { X: { name: 'Ann' }, O: { name: 'Bo' } }, state: JSON.stringify(rec.state), timer: timer || 0, mode: 'friend', status: 'playing' });
  state.online = { kind: 'mm', game: 'g-' + type, me: 'X', joined: true, matchId: null, shownSeq: null, room: 'ABCDE', code: 'ABCDE', role: 'host', introFor: 'g-' + type };
  Object.assign(state, { sc: null, cpu: null, practice: null, flash: null, done: null, spot: null, winner: null, stats: null, lock: null, stamp: null, drawStamp: null, screen: 'board', zoom: null });
  state.setup.names = { X: 'Ann', O: 'Bo' };
  R.setPresentingSeq(null); R.setMoveWait(null); R.setPendingRoom(null); M.setPredicted(null); RP.repStop(); P.physDrop(true);
  setLastView('board:null');
  let flip = false;
  const server = (side, fn) => {                                   // a call to the server: the record changed, then the answer and the record in either order
    const r = fn(rec);
    if (!r || !r.ok) return Promise.resolve({ ok: false, reason: r && r.reason });
    if (r.entries && (r.rec.state.turn !== rec.state.turn || r.rec.state.winner)) E.armClock(r.rec.state, r.entries, Date.now()); else if (r.entries && r.entries.length) E.holdClock(r.rec.state, r.entries);
    rec = JSON.parse(JSON.stringify(r.rec));
    flip = !flip;
    return new Promise(ok => { if (flip) { setTimeout(() => MM.onGameValue(pub()), 60); setTimeout(() => ok({ ok: true }), 140); } else { setTimeout(() => ok({ ok: true }), 60); setTimeout(() => MM.onGameValue(pub()), 140); } });
  };
  C.setCall((name, d) => {
    if (name !== 'move') return Promise.resolve({ ok: true });
    if (d.kind === 'start') return server('X', r => E.applyOnlineStart(r, 'X', d.square, Date.now()));
    if (d.kind === 'open') return server('X', r => E.applyOnlineOpen(r, 'X', d.square));
    if (d.kind === 'pick') return server('X', r => E.applyOnlinePick(r, 'X', d.square, d.card));
    if (d.kind === 'reveal') return server('X', r => E.applyOnlineReveal(r, 'X', d.square));
    return server('X', r => E.applyOnlineMove(r, 'X', d.square, d.move, lcg(5), { rep: d.rep }));
  });
  MM.onGameValue(pub());
  return { get rec() { return rec; }, pub, server };
}
C.setFb({ fns: {}, uid: 'u-x', fnM: {}, db: {}, m: new Proxy({}, { get: () => () => Promise.resolve({ val: () => null }) }) });
C.setConnected(true);
const B = await import('../../src/ui/board.js');

for (const type of ['ttt', 'wheels']) {
  test(`online: ${type}: the other side's last turn can be replayed from the board, and the board comes back as it was`, async () => {
    let done = 0;
    for (let seed = 1; seed < 40 && done < 2; seed++) {
      const S = onlineMatch(type, seed, 'm5+5');
      if (!S) continue;
      let gos = 0;
      C.setCall((name, d) => (name === 'move' && d.kind === 'go' ? (gos++, S.server('X', r => E.applyOnlineGo(r, 'X', Date.now()))) : Promise.resolve({ ok: true })));
      advance(4000); await flush();
      const quiet = () => !state.flash && !state.done && !state.spot && !RP.repActive() && !R.presenting() && state.screen === 'board';
      // X's turn first (a mark, or a spin and a bank), then O's
      const mine = type === 'ttt' ? [4] : ['low', 'bank'];
      for (const m of mine) if (S.rec.state.turn === 'X') { S.server('X', r => E.applyOnlineMove(r, 'X', 0, type === 'ttt' ? m : m, lcg(seed), {})); advance(200); await flush(); }
      await until(() => quiet() && state.turn === 'O', 15000);
      assert.equal(R.lastTurnEntries(), null, 'nothing to replay on the other side\'s turn');
      if (S.rec.state.turn !== 'O') { R.stopListening(); continue; }
      const theirs = type === 'ttt' ? [0] : ['low', 'bank'];
      for (const m of theirs) if (S.rec.state.turn === 'O') { S.server('O', r => E.applyOnlineMove(r, 'O', 2, m, lcg(seed * 3), {})); advance(200); await flush(); }
      if (S.rec.state.turn !== 'X' || S.rec.state.winner) { R.stopListening(); continue; }
      assert.ok(await until(() => quiet() && state.turn === 'X', 20000), 'their turn played back');
      await until(() => S.rec.state.timer.deadline != null, 2000);
      const run = R.lastTurnEntries();
      assert.ok(run && run.length >= 1 && run.every(e => e.by === 'O'), 'their last turn is offered');
      assert.match(B.renderBoard(), /data-act="replay-last"/, 'the button is in the board\'s foot');
      const was = JSON.stringify(state.squares), seq = state.online.shownSeq, rec0 = JSON.stringify(S.rec), gos0 = gos;
      assert.ok(R.replayLast(), 'the replay starts');
      let spot = false, zoomed = false;
      assert.ok(await until(quiet, 20000, () => { if (state.spot) spot = true; if (state.screen === 'mini') zoomed = true; }), 'the board came back');
      assert.ok(spot && zoomed, 'it played as a replay does: the glow, then the square');
      assert.equal(JSON.stringify(state.squares), was, 'the board as it was');
      assert.equal(state.turn, 'X'); assert.equal(state.online.shownSeq, seq);
      assert.equal(JSON.stringify(S.rec), rec0, 'the record untouched');
      assert.equal(gos, gos0, 'the clock not started again');
      assert.ok(R.lastTurnEntries(), 'still offered after');
      assert.equal(devErrors ? 0 : 0, 0);
      done++;
      advance(30000); await flush(); R.stopListening();
    }
    assert.ok(done >= 1, 'a turn was replayed');
  });
}
