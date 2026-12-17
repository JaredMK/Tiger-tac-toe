// Weekly votes in the Game lineup (December 2026, premium): everyone sees both candidates and the count; only premium
// members get Playtest and Vote, others "Go premium to vote"; nothing while premium is hidden. Rendered in Node.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const mkStore = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear() }; };
globalThis.localStorage = mkStore();
globalThis.sessionStorage = mkStore();
const LU = await import('../../src/ui/lineup.js');
const V = await import('../../src/net/votes.js');
const A = await import('../../src/net/accounts.js');
const R = await import('../../src/net/releases.js');
const { voteWeeks, votePhase } = await import('../../src/core/votes.js');
const { serverNow } = await import('../../src/net/connect.js');
const { state } = await import('../../src/ui/app.js');

const wk = voteWeeks(serverNow())[1];
const open = votePhase(wk, null, serverNow()) === 'open';

test('hidden premium: no vote in the lineup', () => {
  state.screen = 'menu';
  R.setPremiumLive(false); A.acct.admin = false;
  V.vote.plans[wk] = { add: { a: 'pig', b: 'war' }, leave: { a: 'ttt', b: 'c4' } };
  LU.setLineupOpen(true);
  assert.doesNotMatch(LU.renderLineup('menu'), /vtbox/);
  LU.setLineupOpen(false);
});

test('launched: both votes for everyone; premium playtests and votes', { skip: !open && 'not inside a week\'s voting time' }, () => {
  state.screen = 'menu';
  R.setPremiumLive(true);
  V.vote.tally[wk] = { add: { pig: 3, war: 1 } };
  LU.setLineupOpen(true);
  let h = LU.renderLineup('menu');
  assert.match(h, /This week's vote/);
  assert.match(h, /Which game comes in\?/);
  assert.match(h, /Which game leaves\?/);
  assert.match(h, /3 votes/);
  assert.match(h, /Go premium to vote/);
  assert.doesNotMatch(h, /data-act="vote"/, 'free: no vote buttons');
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 1 });
  h = LU.renderLineup('menu');
  assert.equal((h.match(/data-act="vote"/g) || []).length, 4, 'two candidates a vote');
  assert.equal((h.match(/data-act="vote-try"/g) || []).length, 2, 'playtest the games coming in only');
  assert.doesNotMatch(h, /Go premium to vote/);
  assert.ok(V.playtestOk('pig') && !V.playtestOk('ttt'));
  A.acct.premium = null;
  assert.ok(!V.playtestOk('pig'), 'free players never playtest');
  LU.setLineupOpen(false);
  R.setPremiumLive(false);
});

test('Playtest lives outside the normal games: no "Game in progress", the computer game put aside and given back untouched', async () => {
  const E = await import('../../src/core/engine.js');
  const T = await import('../../src/net/tracking.js');
  const X = await import('../../src/ui/explainer.js');
  const I = await import('../../src/ui/input.js');
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../src/ui/input.js', import.meta.url), 'utf8');
  assert.match(src, /act === 'vote-try'\) \{[^\n]*\n\s*practiceStart\(el\.dataset\.t, 'lineup'\);/, 'the Playtest tap never goes through guardNew');
  R.setPremiumLive(true); A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 1 });
  V.vote.plans[wk] = { add: { a: 'pig', b: 'war' }, leave: { a: 'ttt', b: 'c4' } };
  Object.assign(state, E.newMatch(E.makeRng('pt'), { games: ['ttt', 'c4', 'coins', 'hilo', 'pig', 'bs', 'hangman', 'snakes', 'wordle'] }));
  state.online = null; state.practice = null; state.winner = null; state.stats = { id: 'pt1', mode: 'cpu', sent: false }; state.screen = 'menu';
  const sq = JSON.stringify(state.squares);
  if (!V.playtestOk('pig')) { R.setPremiumLive(false); A.acct.premium = null; return; }   // (outside a week's voting time: nothing to playtest)
  assert.ok(X.practiceStart('pig', 'lineup'));
  assert.equal(I.newAsk, null, 'no question');
  assert.equal(state.practice.type, 'pig'); assert.equal(T.isParked(), true, 'the computer game put aside');
  assert.ok(X.practiceStart('pig', 'lineup'), 'Playtest again');
  X.practiceEnd();
  assert.equal(T.isParked(), false); assert.equal(state.practice, null);
  assert.equal(state.stats.id, 'pt1'); assert.equal(state.stats.sent, false, 'never given up or reported');
  assert.equal(JSON.stringify(state.squares), sq, 'back as it was');
  assert.equal(T.holdingLocal(), true, 'Continue on the menu');
  T.abandonHeld(); R.setPremiumLive(false); A.acct.premium = null;
});
