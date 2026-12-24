// Weekly votes (December 2026, premium): their own Vote button under the Game lineup's on the main menu and their own
// screen (ui/votes.js), never inside the lineup. Everyone sees both candidates and the count; only premium members
// Playtest and Vote, others get the same buttons and a Go premium card on a tap (ui/premium.js); nothing while premium is hidden. Rendered in Node.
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
const VS = await import('../../src/ui/votes.js');
const { PRO_TAG } = await import('../../src/net/pro.js');
const P = await import('../../src/ui/premium.js');
const V = await import('../../src/net/votes.js');
const A = await import('../../src/net/accounts.js');
const R = await import('../../src/net/releases.js');
R.setPremiumSale(1);   // (paid Premium is open)
const { voteWeeks, voteTimes, weekAdd } = await import('../../src/core/votes.js');
const { call, serverNow, setCall } = await import('../../src/net/connect.js');
const { state } = await import('../../src/ui/app.js');

const wk = voteWeeks(serverNow())[1];
const plan = { add: { a: 'pig', b: 'war' }, leave: { a: 'ttt', b: 'c4' } };

test('hidden premium: no Vote button and no vote screen', () => {
  state.screen = 'menu';
  R.setPremiumLive(false); A.acct.admin = false;
  V.vote.plans[wk] = plan;
  assert.equal(VS.voteButton(), '');
  VS.setVotesOpen(true);
  assert.equal(VS.renderVotes('menu'), '');
  VS.setVotesOpen(false);
});

test('launched: a Vote button on the menu, both votes on their own screen; premium playtests and votes', async t => {
  t.mock.method(Date, 'now', () => voteTimes(wk, null).open + 60000);
  state.screen = 'menu';
  R.setPremiumLive(true);
  V.vote.plans[wk] = plan;
  V.vote.tally[wk] = { add: { pig: 3, war: 1 } };
  assert.match(VS.voteButton(), /data-act="votes"/);
  assert.doesNotMatch(VS.voteButton(), /vtn/, 'free: no count of votes to cast');
  assert.equal(VS.renderVotes('menu'), '', 'shut until its button is tapped');
  LU.setLineupOpen(true);
  assert.doesNotMatch(LU.renderLineup('menu'), /What game comes in next week\?|data-act="vote/, 'the lineup carries no vote');
  LU.setLineupOpen(false);
  VS.setVotesOpen(true);
  let h = VS.renderVotes('menu');
  function checkEligibility(html) {
    const header = html.slice(0, html.indexOf('<div class="lubody"'));
    assert.ok(header.includes(PRO_TAG), 'the shared Pro badge appears above the voting deadline and ballots');
    assert.match(header.replace(PRO_TAG, '').replace(/<[^>]*>/g, ''), /Only Pro members can vote/);
  }
  checkEligibility(h);
  assert.match(h, /Weekly vote/);
  assert.match(h, /What game comes in next week\?/);
  assert.match(h, /What game leaves next week\?/);
  assert.doesNotMatch(h, /\d+ votes?\b/, 'no vote counts: percentages alone');
  assert.match(h, /75%/);
  assert.match(h, /No votes yet/, 'the leave vote has none');
  // (not a member: the very same screen, its buttons too; a tap opens the Go premium card and casts nothing)
  assert.equal((h.match(/data-act="vote"/g) || []).length, 4, 'free: the same Vote buttons');
  assert.equal((h.match(/data-act="vote-try"/g) || []).length, 4, 'free: the same Playtest buttons');
  assert.doesNotMatch(h, /Go premium/, 'no strip on the screen: the card says it');
  assert.equal(P.renderPremiumAsk('menu'), '', 'no card until a tap');
  P.premiumAsk('vote');
  assert.match(P.renderPremiumAsk('menu'), /<h2>Go premium to vote<\/h2>[\s\S]*data-act="prem-go"[^>]*>Go premium<[\s\S]*data-act="prem-no"/);
  assert.doesNotMatch(P.renderPremiumAsk('menu'), /coming soon/);
  assert.equal(await P.goPremium(), false, 'purchases are in the app');
  assert.match(P.renderPremiumAsk('menu'), /iPhone app/, 'the web explains how to purchase and restore');
  assert.deepEqual(V.vote.ballot[wk] || {}, {}, 'nothing cast');
  P.premiumAskClose();
  assert.equal(P.renderPremiumAsk('menu'), '');
  P.premiumAsk('test');
  assert.match(P.renderPremiumAsk('menu'), /Go premium to playtest/);
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 1 });
  assert.match(VS.voteButton(), /vtn[^>]*>2</, 'two votes still to cast');
  h = VS.renderVotes('menu');
  checkEligibility(h);
  assert.equal(P.renderPremiumAsk('menu'), '', 'a member never sees the card');
  assert.ok(V.playtestOk('pig') && V.playtestOk('ttt') && !V.playtestOk('hilo'));
  function checkPicks(html, selected, muted) {
    const controls = html.match(/<button [^>]*data-act="vote(?:-try)?"[^>]*>/g) || [];
    const game = button => button.match(/data-t="([^"]+)"/)[1];
    assert.deepEqual(controls.map(b => [b.match(/data-act="([^"]+)"/)[1], game(b)]), [
      ['vote-try', 'pig'], ['vote', 'pig'], ['vote-try', 'war'], ['vote', 'war'],
      ['vote-try', 'ttt'], ['vote', 'ttt'], ['vote-try', 'c4'], ['vote', 'c4'],
    ], 'each candidate has its back-face playtest before its vote');
    assert.deepEqual(controls.filter(b => b.includes('aria-checked="true"')).map(game), selected);
    assert.deepEqual(controls.filter(b => /class="[^"]*\bon\b/.test(b)).map(game), selected);
    assert.deepEqual(controls.filter(b => /\bvtother\b/.test(b)).map(game), muted);
    for (const b of controls) {
      assert.doesNotMatch(b, /\sdisabled\b|aria-disabled="true"/, 'even the muted choice stays enabled');
      if (b.includes('data-act="vote-try"')) assert.doesNotMatch(b, /\bvtother\b/);
    }
  }
  checkPicks(h, [], []);
  V.vote.ballot[wk] = { add: 'pig' };
  h = VS.renderVotes('menu');
  assert.match(h, /data-kind="add" data-t="pig"[^>]*aria-checked="true"><i class="vtbox" aria-hidden="true"><svg[\s\S]*?<\/i><b>Voted/);
  assert.match(h, /data-kind="add" data-t="war"[^>]*aria-checked="false"><i class="vtbox" aria-hidden="true"><svg[\s\S]*?<\/i><b>Vote</, 'the other game keeps a box to move the tick (its tick in the page, unseen: a vote changes no element, so the page and its scroll are kept)');
  checkPicks(h, ['pig'], ['war']);
  V.vote.ballot[wk] = { add: 'pig', leave: 'c4' };
  checkPicks(VS.renderVotes('menu'), ['pig', 'c4'], ['war', 'ttt']);
  V.vote.ballot[wk].add = 'war';
  checkPicks(VS.renderVotes('menu'), ['war', 'c4'], ['pig', 'ttt']);
  V.vote.ballot[wk].leave = 'ttt';
  checkPicks(VS.renderVotes('menu'), ['war', 'ttt'], ['pig', 'c4']);
  V.vote.ballot[wk] = {};
  assert.equal(VS.renderVotes('profile'), '', 'only over the menu');
  assert.equal(VS.votesOpen, false, 'and shut by leaving it');
  A.acct.premium = null;
  assert.ok(!V.playtestOk('pig'), 'free players never playtest');
  R.setPremiumLive(false);
});

test('time left reads short', () => {
  assert.equal(VS.leftWords(2 * 864e5 + 4 * 36e5 + 5), '2d 4h left');
  assert.equal(VS.leftWords(5 * 36e5 + 60e3), '5h left');
  assert.equal(VS.leftWords(12 * 60e3), '12 min left');
});

test('Playtest lives outside the normal games: no "Game in progress", the computer game put aside and given back untouched', async t => {
  const E = await import('../../src/core/engine.js');
  const T = await import('../../src/net/tracking.js');
  const X = await import('../../src/ui/explainer.js');
  const I = await import('../../src/ui/input.js');
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../src/ui/input.js', import.meta.url), 'utf8');
  assert.match(src, /act === 'vote-try'\) \{[^\n]*\n\s*const again = [^\n]*\n[^\n]*premiumAsk\('test'\)[^\n]*\n\s*else practiceStart\(el\.dataset\.t, 'vote'\);/, 'the Playtest tap never goes through guardNew');
  t.mock.method(Date, 'now', () => voteTimes(wk, null).open + 60000);
  const originalCall = call;
  t.after(() => setCall(originalCall));
  setCall(async (name, data) => {
    assert.equal(name, 'votePlaytest');
    assert.deepEqual(data, { wk, type: 'pig' });
    return { ok: true };
  });
  R.setPremiumLive(true); A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 1 });
  V.vote.plans[wk] = plan;
  Object.assign(state, E.newMatch(E.makeRng('pt'), { games: ['ttt', 'c4', 'coins', 'hilo', 'pig', 'bs', 'hangman', 'snakes', 'wordle'] }));
  state.online = null; state.practice = null; state.winner = null; state.stats = { id: 'pt1', mode: 'cpu', sent: false }; state.screen = 'menu';
  const sq = JSON.stringify(state.squares);
  VS.setVotesOpen(true);
  assert.ok(await X.practiceStart('pig', 'vote'));
  assert.equal(I.newAsk, null, 'no question');
  assert.equal(state.practice.type, 'pig'); assert.equal(T.isParked(), true, 'the computer game put aside');
  assert.equal(X.explainT, 'pig', 'its card opens with the game');
  X.closeExplain();
  assert.ok(await X.practiceStart('pig', 'vote'), 'Playtest again');
  assert.equal(X.explainT, null, 'once a game on this phone');
  X.practiceEnd();
  assert.equal(T.isParked(), false); assert.equal(state.practice, null);
  assert.equal(state.stats.id, 'pt1'); assert.equal(state.stats.sent, false, 'never given up or reported');
  assert.equal(JSON.stringify(state.squares), sq, 'back as it was');
  assert.equal(T.holdingLocal(), true, 'Continue on the menu');
  T.abandonHeld(); R.setPremiumLive(false); A.acct.premium = null;
});

test('a fast phone clock cannot rotate the lineup or start a future playtest the server refuses', async t => {
  const X = await import('../../src/ui/explainer.js');
  const future = weekAdd(wk, 1), fakeNow = voteTimes(future, null).open + 60000;
  t.mock.method(Date, 'now', () => fakeNow);
  const originalCall = call;
  t.after(() => { setCall(originalCall); R.setReleases({}); VS.setVotesOpen(false); V.vote.msg = ''; delete V.vote.plans[future]; R.setPremiumLive(false); A.acct.premium = null; });
  R.setReleases({ pig: false, ttt: true, soon: { pig: '2020-01-01' }, leaving: { ttt: '2020-01-01' } });
  assert.ok(!R.visibleTypes().includes('pig'));
  assert.ok(R.visibleTypes().includes('ttt'));
  R.setReleases({ pig: true, ttt: false });
  assert.ok(R.visibleTypes().includes('pig'));
  assert.ok(!R.visibleTypes().includes('ttt'));

  R.setReleases({ pig: false });
  R.setPremiumLive(true);
  A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 1 });
  V.vote.plans[future] = { add: { a: 'pig', b: 'war' } };
  state.screen = 'menu';
  VS.setVotesOpen(true);
  assert.equal(V.playtestOk('pig'), true, 'the phone thinks the future vote is open');
  let requested;
  setCall(async (name, data) => { requested = { name, ...data }; return { ok: false, reason: 'closed' }; });
  assert.equal(await X.practiceStart('pig', 'vote'), false);
  assert.deepEqual(requested, { name: 'votePlaytest', wk: future, type: 'pig' });
  assert.equal(state.practice, null);
  assert.match(V.vote.msg, /no longer available/);
});

test('Playtest opens at once: the game starts before the server answers, a refusal ends it, a lost connection leaves it', async t => {
  const X = await import('../../src/ui/explainer.js');
  t.mock.method(Date, 'now', () => voteTimes(wk, null).open + 60000);
  const originalCall = call;
  t.after(() => { setCall(originalCall); VS.setVotesOpen(false); V.vote.msg = ''; R.setPremiumLive(false); A.acct.premium = null; });
  R.setPremiumLive(true); A.acct.premium = A.premiumOf({ on: true, via: 'admin', at: 1 });
  V.vote.plans[wk] = plan;
  const go = async answer => {
    let reply; setCall(() => new Promise((res, rej) => { reply = () => answer instanceof Error ? rej(answer) : res(answer); }));
    state.online = null; state.practice = null; state.screen = 'menu'; VS.setVotesOpen(true);
    const done = X.practiceStart('pig', 'vote');
    await new Promise(r => setTimeout(r, 0));
    assert.equal(state.practice?.type, 'pig', 'playing while the server has not answered');
    reply(); return done;
  };
  assert.equal(await go({ ok: true }), true); assert.equal(state.practice.type, 'pig'); X.practiceEnd();
  assert.equal(await go(new Error('offline')), true); assert.equal(state.practice.type, 'pig', 'no answer: left be'); X.practiceEnd();
  assert.equal(await go({ ok: false, reason: 'premium' }), false);
  assert.equal(state.practice, null); assert.equal(VS.votesOpen, true, 'back on the vote'); assert.match(V.vote.msg, /no longer available/);
  const src = (await import('node:fs')).readFileSync(new URL('../../src/ui/votes.js', import.meta.url), 'utf8');
  assert.match(src, /warm\?\.\(\['votePlaytest', 'voteCast'\]\)/, 'both calls woken as the vote opens');
});

test('the first-time tap hint: a finger over the first card of an open vote until a card is turned or a Playtest started, then never', async t => {
  t.mock.method(Date, 'now', () => voteTimes(wk, null).open + 60000);
  t.after(() => { VS.setVotesOpen(false); R.setPremiumLive(false); });
  state.screen = 'menu';
  R.setPremiumLive(true);
  V.vote.plans[wk] = plan;
  VS.setVotesOpen(true);
  const tips = () => (VS.renderVotes('menu').match(/class="vttip"/g) || []).length;
  assert.equal(VS.voteTipOn(), true);
  assert.equal(tips(), 1, 'one finger, on the first card alone');
  assert.match(VS.renderVotes('menu'), /<i class="vttip" aria-hidden="true">/, 'decoration: hidden from screen readers');
  VS.voteTipDone();
  assert.equal(VS.voteTipOn(), false);
  assert.equal(tips(), 0, 'gone for good');
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../../src/ui/input.js', import.meta.url), 'utf8');
  assert.match(src, /act === 'vote-try'\) \{[^\n]*\n\s*const again = [^\n]*\n\s*voteTipDone\(\);/, 'a Playtest ends the hint');
  assert.match(src, /flipCard\(el\);\n[^\n]*closest\('\.vtpage'\)\) voteTipDone\(\);/, 'a vote card turned ends the hint');
  assert.match(readFileSync(new URL('../../src/ui/comic.css', import.meta.url), 'utf8'), /\.vttip \{[^}]*pointer-events: none/, 'it never takes a tap');
});

test('a turned vote card opens out so Playtest never covers its words', async () => {
  const { readFileSync } = await import('node:fs');
  const css = readFileSync(new URL('../../src/ui/comic.css', import.meta.url), 'utf8');
  assert.match(css, /\.vtc\.a:has\(\.luflip\.on\) \.vtcard \{ margin-right: calc\(-100% - 16px\); \}/);
  assert.match(css, /\.vtc\.b:has\(\.luflip\.on\) \.vtcard \{ margin-left: calc\(-100% - 16px\); \}/);
  assert.match(css, /\.vtc:has\(\.luflip\.on\) \{ z-index: 4;/);
  // (an iPhone 13 mini, 812 tall with its safe areas, takes the Vote row's height too: Jared, December 2026)
  assert.match(css, /@media \(max-height: 860px\) \{ \.vtc:has\(\.luflip\.on\) \.vtcard \{ margin-bottom: -62px; \} \}/);
});
