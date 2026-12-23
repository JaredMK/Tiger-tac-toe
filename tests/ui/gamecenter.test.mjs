// Game Center (December 2026): what each achievement counts, the page's half of the app's plugin with a stand-in for it,
// and the sheet App Store Connect is filled in from. The Swift side is for a real iPhone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
globalThis.localStorage = globalThis.sessionStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const calls = [];
let signedIn = false, broken = false;
const GameCenter = {
  async signIn() { calls.push('signIn'); return { signedIn }; },
  async report({ progress }) { calls.push(progress); if (broken) throw Error('offline'); return { signedIn }; },
  async open() { calls.push('open'); return { signedIn }; },
};
const Plugins = { GameCenter };
globalThis.window = { addEventListener() {}, Capacitor: { getPlatform: () => 'ios', isNativePlatform: () => true, Plugins } };
const { ACHIEVEMENTS, ACH_PREFIX, achievementProgress } = await import('../../src/ui/achievements.js');
const { statsFrom } = await import('../../src/core/playerstats.js');
const A = await import('../../src/net/accounts.js');
const P = await import('../../src/ui/screens/profile.js');
const G = await import('../../src/net/gamecenter.js');
const { sheet, ART } = createRequire(import.meta.url)('../../scripts/make-achievements.js');
const of = d => Object.fromEntries(Object.entries(achievementProgress(d)).map(([k, v]) => [k.slice(ACH_PREFIX.length), v]));

test('the list: Apple\'s limits, permanent IDs once each, a picture each, and the sheet in step', () => {
  assert.equal(ACHIEVEMENTS.length, 15);
  assert.equal(new Set(ACHIEVEMENTS.map(a => a.id)).size, 15);
  assert.ok(ACHIEVEMENTS.every(a => a.points > 0 && a.points <= 100 && /^[a-z_]+$/.test(a.id)));
  assert.equal(ACHIEVEMENTS.reduce((n, a) => n + a.points, 0), 770);
  assert.deepEqual(Object.keys(ART).sort(), ACHIEVEMENTS.map(a => a.id).sort());
  for (const a of ACHIEVEMENTS) {
    const f = new URL(`../../assets/achievements/${a.id}.png`, import.meta.url);
    assert.ok(existsSync(f), a.id);
    const b = readFileSync(f);
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20), b[25]], [1024, 1024, 2], a.id + ': 1024 square, RGB with no transparency');
  }
  assert.equal(readFileSync(new URL('../../docs/game-center.md', import.meta.url), 'utf8'), sheet(), 'run npm run achievements');
});
test('nothing played, nothing earned; no account, nothing', () => {
  assert.deepEqual(of({ user: { username: 'New' } }), {});
  assert.deepEqual(achievementProgress(null), {});
});
test('wins against the computer count; streaks, shutouts, comebacks and lines come from the kept stats', () => {
  const row = ['X', 'X', 'X', null, null, null, null, null, null], e = (at, res, x = {}) => ({ at, res, side: 'X', own: res === 'win' ? row : ['O', 'O', 'O'], ...x });
  const user = { ps: statsFrom([e(1, 'win'), e(2, 'win'), e(3, 'draw'), e(4, 'win', { pf: { o: 0, fw: 0, d: 2, m: -1 } }), e(5, 'win'), e(6, 'win')]) };
  const p = of({ user, local: { wins: 5, losses: 0, draws: 1, sides: { X: { wins: 5 } }, minis: { ttt: { won: 1 }, c4: { won: 2 }, hex: { lost: 3 } } } });
  assert.deepEqual(p, { first_win: 100, on_a_roll: 100, unstoppable: 60, untouchable: 30, shutout: 100, comeback: 100, x_factor: 50, every_which_way: 12, jack_of_all_games: 8, regular: 6, chaos_champion: 10 },
    'a draw breaks the streak; a square only lost is not won; no person beaten, no stranger met');
});
test('against people: Find Match and friends together, different people beaten, a random opponent met', () => {
  const p = of({ user: { wins: 2, losses: 1, draws: 0, friend: { wins: 9, losses: 0, draws: 0 } }, oppsAll: [{ wins: 3 }, { wins: 0, losses: 4 }, { wins: 1 }] });
  assert.deepEqual([p.human_touch, p.rivals, p.stranger_danger, p.chaos_champion], [100, 40, 100, 22]);
  assert.equal(of({ user: { rnd: 1 } }).stranger_danger, 100, 'as the game starts, before it is finished');
});
test('sent once: again after a failure or a missing sign-in, never the same twice', async () => {
  const d = { user: { wins: 1 } }, sent = () => calls.filter(c => typeof c === 'object').length;
  calls.length = 0;
  await G.gcReport(d); await G.gcReport(d); assert.equal(sent(), 2, 'not signed in: offered again');
  signedIn = true; broken = true; await G.gcReport(d); broken = false;
  await G.gcReport(d); assert.equal(sent(), 4);
  await G.gcReport(d); assert.equal(sent(), 4, 'taken: not again');
  await G.gcReport({ user: { wins: 2 } }); assert.equal(sent(), 5, 'further along');
  calls.length = 0; G.gcSignIn(); G.gcSignIn(); assert.deepEqual(calls, ['signIn'], 'asked once a visit');
});
test('the profile\'s Achievements button: in an app that has the plugin, on your own profile; a line when nobody is signed in', async () => {
  A.setAcct({ user: { uid: 'me' }, profile: { username: 'Sam' }, ready: true });
  const show = own => { P.setProf({ uid: own ? 'me' : 'you', own, user: { username: 'Sam', joined: 1 }, hist: [], local: {}, opps: [], view: 'online', back: 'menu' }); return P.renderProfile(); };
  assert.match(show(true), /data-act="gc-open"[^>]*><b>Achievements</);
  assert.doesNotMatch(show(false), /gc-open/);
  let drawn = 0;
  signedIn = false; await G.gcOpen(() => drawn++);
  assert.match(show(true), /Sign in to Game Center in your iPhone's Settings first\./); assert.equal(drawn, 1);
  signedIn = true; await G.gcOpen(() => drawn++);
  assert.doesNotMatch(show(true), /Sign in to Game Center/);
  delete Plugins.GameCenter;
  assert.doesNotMatch(show(true), /gc-open/, 'an app from before it');
  await G.gcReport({ user: { wins: 9 } }); await G.gcOpen(() => drawn++); G.gcSignIn(); assert.equal(drawn, 2);
});
