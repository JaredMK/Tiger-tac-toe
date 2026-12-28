// Locked accessories (27 December 2026: src/ui/gearlocks.js): every piece has a challenge counted from stats that only
// grow; a piece worn, earned or kept for good is never locked; Your look says what unlocks one and
// puts nothing on. Rendered in Node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const mem = new Map();
globalThis.localStorage = globalThis.sessionStorage = { getItem: k => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
const { GEAR_ITEMS } = await import('../../src/ui/gear.js');
const L = await import('../../src/ui/gearlocks.js');
const { INFO, TYPES } = await import('../../src/games/index.js');
const NG = await import('../../src/net/gear.js');
const A = await import('../../src/net/accounts.js');
const R = await import('../../src/net/releases.js');
const P = await import('../../src/ui/screens/profile.js');
const K = await import('../../src/ui/perks.js');
const { state } = await import('../../src/ui/app.js');

const nobody = { user: {}, local: null, oppsAll: [] };
const rec = n => ({ wins: n, losses: n, draws: 0 });
const minis = Object.fromEntries(['ttt', 'c4', 'pig', 'war', 'rps', 'hangman', 'hilo', 'bump', 'candy', 'coins', 'claw', 'wordle', 'mastermind', 'plinko', 'snakes', 'pool', 'golf', 'bj', 'gems', 'bingo', 'takeover', 'rl', 'bullseye', 'bs'].map(t => [t, { won: 60, lost: 1 }]));
const veteran = { user: { ...rec(400), sides: { X: rec(100), O: rec(100) }, rnd: 60, draws: 20, minis, inv: { a: true, b: true, c: true, d: true, e: true }, voted: { '2026-W01': true, '2026-W02': true, '2026-W03': true, '2026-W04': true, '2026-W05': true },
  ps: { n: 400, sb: 12, so: 12, cb: 12, ln: Array(8).fill(10), lw: 80, o: Array(9).fill(4), h: Array.from({ length: 9 }, () => ({ w: 60, l: 1 })), mp: { n: 40, w: 30 } }, pso: { so: 4, sb: 6 } }, local: null, oppsAll: Array.from({ length: 20 }, () => ({ wins: 10, losses: 1 })) };

test('every piece has its own challenge, in words, none met at the start and all of them within reach', () => {
  assert.deepEqual(Object.keys(L.GEAR_CHALLENGES).sort(), Object.keys(GEAR_ITEMS).sort());
  const seen = new Set();
  for (const [id, [, goal]] of Object.entries(L.GEAR_CHALLENGES)) {
    const t = L.challengeText(id);
    assert.ok(t.length > 8 && t.length < 64 && !/#|undefined|NaN/.test(t), `${id}: ${t}`);
    assert.ok(!seen.has(t), `${t} twice`); seen.add(t);
    assert.equal(L.challengeCount(id, nobody), 0, id);
    assert.equal(L.challengeCount(id, veteran), goal, id);
    assert.equal(L.challengeCount(id, { user: null }), null, `${id}: stats not in`);
  }
});

test('Jared\'s own challenges, as he gave them', () => {
  const t = Object.fromEntries(['snapback', 'chef', 'fedora', 'wizard', 'pompadour', 'bucket', 'glasses', 'shades'].map(id => [id, L.challengeText(id)]));
  assert.deepEqual(t, { snapback: 'Win on all 8 lines of the board', chef: 'Win 20 different mini-games', fedora: 'Win 5 times after your opponent reaches match point first', wizard: 'Win 100 matches',
    pompadour: 'Win 5 matches in a row', bucket: 'Win 100 matches as O', glasses: 'Finish 100 matches', shades: 'Beat 10 different players' });
});

test('the ones asked for: shutting out, voting and inviting, and few alike', () => {
  const kinds = Object.values(L.GEAR_CHALLENGES).map(c => c[0]), n = k => kinds.filter(x => x === k).length;
  for (const k of ['shutout', 'shutPeople', 'vote', 'invite']) assert.ok(n(k), k);
  for (const k of new Set(kinds)) assert.ok(n(k) <= 3, `${k}: ${n(k)}`);
  const d = u => ({ user: u, local: null, oppsAll: [{ wins: 4, losses: 0 }, { wins: 2, losses: 3 }] });
  assert.equal(L.challengeText('gloves'), 'Win 100 luck mini-games');
  assert.equal(L.challengeCount('gloves', { ...d({ minis: { rps: { won: 4 }, bullseye: { won: 9 } } }), local: { minis: { rps: { won: 3 }, war: { won: 2 } } } }), 9, 'every luck one, against people and the computer');
  assert.equal(L.challengeText('visor'), 'Win 10 matches with the top row');
  assert.equal(L.challengeCount('mitts', d({ minis: { rps: { won: 4 }, bullseye: { won: 9 } } })), 9);
  assert.equal(L.challengeCount('browline', d({})), 2);
  assert.equal(L.challengeCount('necktie', d({ voted: { '2026-W52': true } })), 1);
  assert.equal(L.challengeCount('platforms', d({ inv: { x: true, y: true } })), 2);
  assert.equal(L.challengeCount('bandana', d({})), 4);
  assert.equal(L.challengeCount('mic', d({})), 1);
  assert.equal(L.challengeCount('slims', d({ ps: { h: [{ w: 9 }, { w: 9 }] } })), 0, 'every square');
});

test('no challenge names a mini-game: one can be voted out of the lineup', () => {
  for (const id of Object.keys(L.GEAR_CHALLENGES)) for (const t of TYPES) assert.ok(!L.challengeText(id).toLowerCase().includes(INFO[t].name.toLowerCase()), `${id}: ${INFO[t].name}`);
});

test('a piece earned by a challenge that went, or worn, is kept for the member', () => {
  const { keepOld } = createRequire(import.meta.url)('../../scripts/backfill-gearkeep.js');
  const on = { on: true }, minis = { rps: { won: 20 }, war: { won: 24 } };
  assert.deepEqual(keepOld({ c: { hands: 'mitts', head: 'wizard' } }, { a: on, b: { on: false }, gone: on }, { a: { minis }, b: { minis: { rps: { won: 90 } } }, c: {} }, { a: { minis: { rps: { won: 5 } } } }),
    { 'gearKeep/a/gloves': true, 'gearKeep/c/mitts': true });
  assert.deepEqual(keepOld(null, null, null, null), {});
});

test('the votes cast before are noted, for the accounts there are', () => {
  const { votedOf } = createRequire(import.meta.url)('../../scripts/backfill-voted.js');
  assert.deepEqual(votedOf({ '2026-W52': { a: { add: 'pig' }, gone: { add: 'war' } } }, u => u === 'a'), { 'users/a/voted/2026-W52': true });
});

test('every piece asks for its challenge, but never once worn, kept for good or earned', () => {
  for (const id of Object.keys(GEAR_ITEMS)) { assert.ok(L.lockOn(id, null, nobody, null), id); assert.equal(L.lockOn(id, null, veteran, null), null, id); }
  assert.deepEqual(L.lockOn('wizard', null, { user: { wins: 3, friend: { wins: 1 } }, local: { wins: 2 } }), { text: 'Win 100 matches', n: 6, goal: 100 });
  assert.equal(L.lockOn('wizard', { head: 'wizard' }, nobody), null, 'on already: theirs');
  assert.equal(L.lockOn('wizard', { head: 'tophat' }, nobody, { wizard: true }), null, 'kept for good, off or on');
  assert.ok(L.lockOn('tophat', null, nobody, { wizard: true }), 'and only that one');
  assert.equal(L.lockOn('wizard', null, { user: null }).n, null, 'stats not in: still locked, no figure');
});

test('what players wear as the challenges arrive is kept for them, and nothing else', () => {
  const { keepOf } = createRequire(import.meta.url)('../../scripts/backfill-gearkeep.js');
  assert.deepEqual(keepOf({ a: { head: 'wizard', feet: 'boots' }, b: { neck: 'scarf' }, c: { head: 'x/y' }, d: null }), { 'gearKeep/a/wizard': true, 'gearKeep/a/boots': true, 'gearKeep/b/scarf': true });
  assert.deepEqual(keepOf(null), {});
});

test('Your look: a locked piece shows a padlock, a tap says what unlocks it and puts nothing on; a kept one goes on', () => {
  R.setPremiumLive(true); A.acct.user = { uid: 'me1' }; A.acct.premium = { via: 'early', at: 1, until: null };
  NG.setMyGear(null); NG.setGearKeep({ fedora: true }); state.screen = 'profgear'; P.setGearTab('head');
  P.setProf({ uid: 'me1', own: true, user: { username: 'sam', wins: 3 }, hist: [], local: null, oppsAll: [] });
  let h = P.renderProfGear();
  assert.equal((h.match(/class="glpad"/g) || []).length, 9, 'ten hats, one kept');
  assert.match(h, /data-item="wizard"[^>]*aria-label="Wizard hat, locked: Win 100 matches, 3 of 100"/i);
  assert.match(h, /<p class="glhow" role="status"><\/p>/, 'no words until one is tapped');
  assert.equal(P.gearLocked('wizard'), true);
  h = P.renderProfGear();
  assert.match(h, /<p class="glhow" role="status"><span>Win 100 matches \(3 of 100\)<\/span><\/p>/, 'the challenge alone, no name');
  assert.equal(NG.gearMine.look, null);
  assert.equal(P.gearLocked('fedora'), false);
  assert.doesNotMatch(P.renderProfGear(), /3 of 100\)/, 'another tap: the words go');
  NG.setMyGear({ head: 'wizard' });
  assert.equal(P.gearLocked('wizard'), false, 'worn: a tap takes it off as ever');
  assert.match(K.PERKS[0].text, /by playing/);
  NG.gearReset();
  assert.equal(NG.gearMine.keep, null);
});

test('a challenge just done says so once, with what it took; old ones, kept ones and worn ones never do', async () => {
  const U = await import('../../src/ui/unlocked.js');
  const at = n => ({ user: rec(n), local: null, oppsAll: [] });       // (n wins, n losses)
  const { acct } = A, was = { user: acct.user, profile: acct.profile, premium: acct.premium };
  U._unlockReset();
  acct.user = { uid: 'u1' }; acct.profile = { username: 'Sam' }; acct.premium = { on: true, via: 'early' };
  R.setPremiumLive(true);
  try {
    assert.equal(R.premiumVisible() && A.isPremium(), true, 'a member who sees Premium');
    assert.equal(U.noteUnlocks('u1', at(50)), false, 'the first look only takes note');
    assert.equal(U.renderUnlocked('win', false), '');
    assert.equal(U.noteUnlocks('u1', at(51)), false, 'nothing new');
    assert.equal(U.noteUnlocks('u1', at(100)), true);
    const h = U.renderUnlocked('win', false);
    for (const t of ['Wizard hat', 'Win 100 matches', 'Sneakers', 'Finish 200 matches', 'New outfits', 'Wear them']) assert.ok(h.includes(t), t);
    assert.ok(!h.includes('Glasses'), 'earned before: never announced');
    assert.equal(U.renderUnlocked('win', true), '', 'never over another card');
    assert.equal(U.renderUnlocked('board', false), '', 'never in a match');
    assert.ok(U.renderUnlocked('menu', false), 'left for the menu first: there');
    U.unlockDone(false);
    assert.equal(U.renderUnlocked('win', false), '', 'once');
    assert.equal(U.noteUnlocks('u1', at(100)), false);
    U._unlockReset();
    assert.equal(U.noteUnlocks('u1', at(100)), false, 'nor after a reload');
    NG.setGearKeep({ chain: true });
    assert.equal(U.noteUnlocks('u1', at(200)), false, 'kept for good: theirs already');
    const plus = (n, u) => ({ ...at(n), user: { ...rec(n), ...u } }), v1 = { voted: { '2026-W52': true } }, v2 = { voted: { '2026-W51': true, '2026-W52': true } };
    assert.equal(U.noteUnlocks('u1', plus(200, v1)), true);
    const one = U.renderUnlocked('win', false);
    assert.ok(one.includes('Bow tie') && one.includes('Wear it') && one.includes('New outfit<'), one);
    U.unlockDone(false);
    acct.premium = null;
    assert.equal(U.noteUnlocks('u1', plus(200, v2)), false, 'no Premium: taken note of alone');
    acct.premium = { on: true, via: 'early' };
    assert.equal(U.noteUnlocks('u1', plus(200, v2)), false);
    assert.equal(U.noteUnlocks('u2', at(400)), false, 'another account starts its own');
  } finally { Object.assign(acct, { user: was.user, profile: was.profile, premium: was.premium }); NG.setGearKeep(null); U._unlockReset(); }
});

test('staging: a ?unlock= link shows the card on demand; never on production', async () => {
  const U = await import('../../src/ui/unlocked.js'), had = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { value: {}, configurable: true, writable: true });   // (the stub takes no values)
  try {
    window.TTC_ENV = { staging: false };
    assert.equal(U.previewUnlock('https://tictacchaos.com/?unlock=fedora'), false);
    assert.equal(U.renderUnlocked('menu', false), '');
    window.TTC_ENV = { staging: true };
    assert.equal(U.previewUnlock('https://staging.tictacchaos.com/'), false);
    assert.equal(U.previewUnlock('https://staging.tictacchaos.com/?unlock=glasses,nope'), true);
    const h = U.renderUnlocked('menu', false);
    assert.ok(h.includes('Finish 100 matches') && !h.includes('nope'));
    U.unlockDone(false);
    assert.equal(U.renderUnlocked('menu', false), '');
    U.previewUnlock('https://staging.tictacchaos.com/?unlock');
    assert.ok(U.renderUnlocked('menu', false).includes('Fedora'));
  } finally { U._unlockReset(); Object.defineProperty(globalThis, 'window', had); }
});
