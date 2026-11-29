// Brick Break's screen (src/games/bricks/view.js): each player's target bricks broken as a bar with how many are left,
// the field, a line of words in reserved room and Start (always there, hidden while it can't be used); someone else's
// go plays from the flash (its inputs, never mini.last) and its result follows; the miniature is the shared wall with
// each player's targets (or a wall each), public information only. Rendered in Node with the browser's names stubbed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const win = new Proxy(function () {}, { get: (t, k) => (k === 'matchMedia' ? () => ({ matches: false, addEventListener() {} }) : k === Symbol.toPrimitive ? () => '' : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true });   // (no reduced motion here: the replays play, as on a phone)
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const R = require('../../src/games/bricks/rules.js');
const { GAMES } = await import('../../src/games/index.js');
const V = await import('../../src/games/bricks/view.js');
const { state } = await import('../../src/ui/app.js');
state.setup = Object.assign({}, state.setup, { names: { X: 'Xena', O: 'Olaf' } });
const clone = v => JSON.parse(JSON.stringify(v));
const square = seed => E.newMini('bricks', E.makeRng('bv' + (seed || '')));
const separate = () => { E.setTune('bricks', { boards: 'separate' }); try { return square(); } finally { E.setTune('bricks', null); } };
function play(mini, p, level) {   // a go by the computer's hand: the square after it and the move's flash (what a replay carries)
  const m = clone(mini), r = R.brkAi(m, p, E.makeRng('pl' + p), typeof level === 'object' ? level : R.brkHand(m, level || 'normal')), res = E.applyMove(m, p, r.move, E.makeRng('x'));
  assert.equal(res.ok, true);
  const flash = { kind: res.outcome === 'win' ? 'claim' : 'move', by: p, next: p, square: 0, type: 'bricks', note: res.note || null, pass: null, timeout: false };
  GAMES.bricks.rules.moveFlash(r.move, p, null, 0, m, flash);
  return { mini: m, flash, move: r.move };
}
const still = (mini, turn) => V.screen({ owner: null, mini }, null, null, mini, false, false, null, null, false, () => -1, false, turn || 'X', '');
const replay = (shown, flash) => V.screen({ owner: null, mini: shown }, flash, null, shown, false, true, flash, null, false, () => -1, false, flash.by, '');
const count = (html, re) => (html.match(re) || []).length;

test('a fresh square: both walls whole, the field, the words line and Start for the player on the move', () => {
  Object.assign(state, { screen: 'mini', zoom: 0, online: null, cpu: null, sc: null, turn: 'X', flash: null, done: null, winner: null });
  const m = square(); state.squares = [{ owner: null, mini: m }];
  const html = still(m);
  assert.match(html, /class="rprog brkp X now"/); assert.match(html, /class="rprog brkp O"/);
  assert.equal(count(html, /<small>5 left<\/small>/g), 2, 'five target bricks each, none broken yet');
  assert.match(html, /<canvas data-brk="cv"><\/canvas>/); assert.match(html, /class="rhud brkhud" data-brk="hud"><\/div>/);
  assert.match(html, /<p class="atwords brkwords"><span><\/span><\/p>/, 'the words line reserved, empty');
  assert.match(html, /<div class="cbtns one"><button class="big X" data-act="brk-start">Start<\/button>/);
  assert.ok(!/brkw run/.test(html));
  const o = still(m, 'O');
  assert.match(o, /class="rprog brkp O now"/); assert.match(o, /button class="big O" data-act="brk-start"/);
});
test('someone else\'s go: the replay plays its length, then their bar grows and the words say how many of their targets it broke and how many are left; Start hidden, in its room', () => {
  let r = null;
  for (let k = 0; k < 20 && !(r && r.flash.brk.to > 0 && r.flash.kind === 'move'); k++) r = play(square(k), 'O');
  const got = r.flash.brk.to, html = replay(r.mini, r.flash), pre = R.brkMs(r.flash.brk) + R.BRK.end[r.flash.brk.end];
  assert.ok(got > 0);
  assert.equal(V.brkPre(r.flash, 0), pre, 'the go as it was, then its end');
  assert.match(html, new RegExp(`<span class="tu" style="--u:${pre}ms"><b class="O">Olaf</b> is having a go…</span>`));
  assert.match(html, new RegExp(`class="arcres ok appear" style="--t:${pre}ms" role="status"><b class="O">Olaf</b> broke ${got} target${got === 1 ? '' : 's'} · ${5 - got} left</span>`));
  const bar = html.split('class="rprog brkp O')[1].split('</small>')[0];
  assert.match(bar, new RegExp(`<i class="grow" style="--w0:0.0%;--w1:${(100 * got / 5).toFixed(1)}%;--d:900ms;--t:${pre}ms"`), 'O\'s bar grows to the new count at the replay\'s end');
  assert.match(bar, new RegExp(`<span class="tu" style="--u:${pre}ms">5 left</span><span class="tf" style="--f:${pre}ms">${5 - got} left</span>`));
  assert.match(html.split('class="rprog brkp X')[1].split('</small>')[0], /<i class="" style="--w0:0.0%;--w1:0.0%;--d:900ms"><\/i><\/div><small>5 left$/, 'X\'s bar stays: O\'s ball breaks none of X\'s');
  assert.match(html, /class="rhud brkhud" data-brk="hud">\+0</, 'the count starts from nothing as the replay begins');
  assert.match(html, /<div class="cbtns one hold"><button class="big O" data-act="brk-start" disabled/);
  assert.equal(V.moveText(r.flash, '<b>Olaf</b>'), `<b>Olaf</b> broke ${got} target${got === 1 ? '' : 's'} · ${5 - got} left`);
  const none = { by: 'X', from: 2, to: 2, ofrom: 0, oto: 0, try: 1, end: 'miss', broke: [3], n: 1 };
  assert.equal(V.moveText({ brk: Object.assign({ total: 5 }, none) }, 'X'), 'X broke no targets · 3 left');
});
test('the replay\'s sounds come from the flash\'s inputs: Start, the serve, each bounce and brick in turn, its end, then the result', () => {
  const m = square(), r = play(m, 'O'), got = [];
  V.sounds(r.flash, (n, at) => got.push([n, at]));
  assert.deepEqual(got[0], ['go', 0]); assert.equal(got[1][0], 'pop');
  assert.equal(got.filter(([n]) => n === 'brkBrick').length + got.filter(([n]) => n === 'brkStar').length, Math.min(r.move.n, 220), 'a crack a brick, a ring for each of its own targets');
  assert.equal(got.filter(([n]) => n === 'brkStar').length, r.flash.brk.to, 'the mover\'s own targets ring'); assert.equal(got.filter(([n]) => n === 'brkOops').length, 0);
  assert.ok(got.some(([n]) => n === 'brkPaddle'));
  for (let k = 1; k < got.length; k++) assert.ok(got[k][1] >= got[k - 1][1], 'in order');
  const pre = V.brkPre(r.flash, 0);
  assert.deepEqual(got[got.length - 2], [r.flash.brk.end === 'clear' ? 'sparkle' : 'thud', R.brkMs(r.flash.brk)]);
  assert.deepEqual(got[got.length - 1], [r.flash.brk.to > 0 ? 'ding' : 'thud', pre + 250]);
  const none = []; V.sounds({ type: 'bricks', by: 'X', square: 0, timeout: true, brk: { auto: true, by: 'X', from: 3, to: 3, try: 1 } }, (n, at) => none.push([n, at]));
  assert.deepEqual(none, [['thud', 250]], 'a timed-out go: the thud alone');
});
test('the last target: the words say so and the move\'s text too; the other side\'s last one broken (theirs: break) says that', () => {
  const m = square(), keep = m.tg.X[m.tg.X.length - 1];
  for (const k of m.tg.X) if (k !== keep) m.wall.S[k] = 0;
  for (let i = Math.floor(keep / 7) + 1; i < 5; i++) m.wall.S[i * 7 + (keep % 7)] = 0;
  let r = null;
  for (let s = 0; s < 30 && !(r && r.flash.kind === 'claim'); s++) { const mm = clone(m); mm.seed = { X: 900 + s, O: 900 + s }; r = play(mm, 'X', 'hard'); }
  assert.equal(r.flash.kind, 'claim');
  assert.match(replay(r.mini, r.flash), /<b class="X">Xena<\/b> broke the last one!/);
  assert.equal(V.moveText(r.flash, 'X'), 'X broke the last one');
  assert.equal(V.moveText({ brk: { total: 5, by: 'X', from: 1, to: 1, ofrom: 4, oto: 5, won: 'O', end: 'clear', broke: [1], n: 1 } }, 'X'), "X broke the other side's last one");
  assert.equal(V.moveText({ brk: { total: 5, by: 'X', from: 1, to: 2, ofrom: 2, oto: 3, end: 'miss', broke: [1, 2], n: 2 } }, 'X'), "X broke 1 target · 1 of the other side's · 3 left");
});
test('the miniature: the shared wall (plain bricks set back, each player\'s targets standing in their colour, a broken one a dashed outline), each player\'s targets broken as pips; a wall each: two fields; public information only', () => {
  const m = square(), fresh = V.miniature(m, false);
  assert.match(fresh, /^<div class="tart tbrk tbrks" aria-label="Brick Break: X 0 of 5 target bricks broken, O 0 of 5">/);
  assert.equal(count(fresh, /class="tbrkn"/g), 1, 'the plain bricks, one path'); assert.equal(count(fresh.split('class="tbrkn" d="')[1].split('"')[0], /M/g), 25, '25 plain bricks');
  for (const p of ['X', 'O']) assert.equal(count(fresh.split(`class="tbrkb ${p}" d="`)[1].split('"')[0], /M/g), 5, `${p}'s five targets standing`);
  assert.equal(count(fresh, /class="tbrkg /g), 0, 'none broken'); assert.equal(count(fresh, /class="tr X"/g), 1); assert.equal(count(fresh, /class="psq on"/g), 0); assert.equal(count(fresh, /class="psq"/g), 10);
  let r = null;
  for (let k = 0; k < 20 && !(r && r.flash.brk.to > 0 && r.flash.kind === 'move'); k++) r = play(square(k), 'X');
  const part = V.miniature(r.mini, false), got = r.flash.brk.to;
  assert.match(part, new RegExp(`aria-label="Brick Break: X ${got} of 5 target bricks broken, O 0 of 5"`));
  assert.equal(count(part.split('class="tbrkg X" d="')[1].split('"')[0], /M/g), got, 'X\'s broken targets dashed'); assert.equal(count(part, /class="psq on"/g), got);
  assert.equal(V.miniature(E.publicMini(r.mini), false), part, 'the same from the square as the other phone has it');
  assert.ok(!/\.back|class="sq|class="btn|class="seg"|class="chip"/.test(part), 'no interface class');
  const two = V.miniature(separate(), false);
  assert.match(two, /^<div class="tbrk" aria-label="Brick Break: X 0 of 5 target bricks broken, O 0 of 5"><svg viewBox="0 0 100 62"/);
  assert.equal(count(two, /<g class="tbrkw X">/g), 1); assert.equal(count(two, /<g class="tbrkw O">/g), 1); assert.equal(count(two, /class="tbrkb X"/g), 1); assert.equal(count(two, /class="tbrkb O"/g), 1);
  assert.equal(count(two, /class="tbrkp X"/g), 1); assert.equal(count(two, /class="tbrkp O"/g), 1); assert.equal(count(two, /class="tbrko"/g), 2);
  assert.match(two.split('<g class="tbrkw O">')[0], /class="tbrkp X"/, 'X\'s paddle in X\'s half');
  const old = V.miniature({ type: 'bricks', seed: { X: 1, O: 1 }, wall: { X: Array(35).fill(1), O: Array(35).fill(1) }, tries: { X: 0, O: 0 }, last: null }, false);
  assert.equal(count(old, /class="tbrkn own"/g), 2, 'a square from before: each wall whole in its player\'s colour');
});
// The polish sweep (November 2026): a go's sounds come from one voice, live and in a replay; the bricks of one flight
// crack higher and higher; the miniature's walls are each in their player's colour.
test('a go\'s voice: every brick, bounce and the serve sound once; the bricks of one flight climb, the paddle starts the scale again', () => {
  // (a sharp hand: the Hard of before the levels pass, whose go breaks bricks in flights)
  const m = square(), r = play(m, 'X', { react: [0.072, 0.12], aim: 0.165, lapse: 0, steer: true }), log = R.brkUnlog(r.move.log, r.move.steps), sim = R.brkStart(m, 'X'), voice = V.brkVoice(), heard = [];
  let k = 0, run = 0, climbed = 0;
  while (sim.n < r.move.steps && !sim.end) {
    let tx = null;
    if (k < log.length && log[k][0] === sim.n) tx = log[k++][1] / R.BRK.q;
    R.brkStep(sim, tx);
    if (!sim.last) continue;
    const s = voice(sim);
    assert.ok(s, `a sound for ${sim.last}`);
    if (sim.last === 'pad') { assert.deepEqual(s, ['brkPaddle', undefined]); run = 0; }
    else if (sim.last === 'block') assert.deepEqual(s, ['clink', undefined]);
    else if (sim.last === 'brick' && sim.hitOwn) { assert.equal(s[0], sim.hitOwn === 'X' ? 'brkStar' : 'brkOops'); }
    else if (sim.last === 'brick') { run++; assert.equal(s[0], 'brkBrick'); if (run === 1) assert.equal(s[1], undefined, 'the first of a flight as it comes'); else { assert.equal(s[1], Math.min(1.6, 1 + 0.075 * (run - 1))); climbed++; } }
    else assert.equal(s[0], sim.last === 'serve' ? 'pop' : 'brkWall');
    heard.push(s[0]);
  }
  assert.ok(climbed > 0, 'a flight broke more than one brick');
  const got = []; V.sounds(Object.assign({}, r.flash, { by: 'X' }), (n, at, rate) => got.push([n, at, rate]));
  assert.deepEqual(got.slice(1, -2).map(g => g[0]), heard.slice(0, 221), 'the replay sounds the same voice, from the move\'s inputs');
  assert.ok(got.some(([n, , rate]) => n === 'brkBrick' && rate > 1), 'and carries the climbing rate');
});
