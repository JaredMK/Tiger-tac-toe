// A player's stats page (ui/screens/statspage.js) on their profile: the record (Online, vs Computer, All), the mini-games
// (most played and won, best and worst, the nemesis, every game on a tap), the board heat map with the openers, the highlights; the
// same for my own and for anyone's (their public profile carries the vs Computer record and the numbers now).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const A = await import('../../src/net/accounts.js');
const P = await import('../../src/ui/screens/profile.js');
const SP = await import('../../src/ui/screens/statspage.js');
const { state } = await import('../../src/ui/app.js');

const own = ['X', 'X', 'X', null, 'O', null, null, null, 'O'];
const ps = [1, 2, 3, 4].reduce((s, k) => E.addEntry(s, { at: k, res: k < 4 ? 'win' : 'loss', side: 'X', own, pf: k > 1 ? { o: 4, fw: 0, d: k === 3 ? 2 : 0, m: k === 2 ? 1 : k === 3 ? -1 : 0 } : null }), null);
const user = { username: 'Sam', joined: 1, wins: 3, losses: 1, draws: 0, friend: { wins: 0, losses: 0, draws: 0 }, minis: { ttt: { won: 6, lost: 1 }, c4: { won: 1, lost: 5 }, hilo: { won: 1, lost: 0 } }, local: { wins: 2, losses: 0, draws: 0 }, lminis: { ttt: { won: 2, lost: 0 } }, ps };
Object.assign(state, E.newMatch(E.makeRng('sp'), { games: ['ttt'] }), { screen: 'profile', online: null });

test('someone else\'s stats page: games against people alone, the mini-games picked out, the heat map, the openers, the highlights', () => {
  A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true });
  P.setProf({ uid: 'u2', own: false, user: Object.assign({}, user, { pso: ps }), view: 'all', back: 'menu' });
  const html = P.renderProfile();
  assert.match(html, /<b>3-1-0<\/b>/, 'their record against people, whatever view was left');
  assert.doesNotMatch(html, /class="ptabs"|data-act="pview"|vs Human|vs Computer/, 'no tabs and no mention of vs Human (Jared, December 2026)');
  assert.match(html, /<small>Most played<\/small>.*?<b>Tic-Tac-Toe<\/b><span>7 squares<\/span>/s);
  assert.match(html, /<small>Best<\/small>.*?<b>Tic-Tac-Toe<\/b><span>86% won<\/span>/s);
  assert.match(html, /<small>Worst<\/small>.*?<b>Four in a Row<\/b><span>17% won<\/span>/s);
  assert.match(html, /<small>Most won<\/small>.*?<b>Tic-Tac-Toe<\/b><span>6 won<\/span>/s);
  assert.match(html, /<small>Nemesis<\/small>.*?<b>Four in a Row<\/b><span>5 lost<\/span>/s);
  assert.doesNotMatch(html, /Least played|<span>X and O<\/span>/);
  assert.match(html, /<small>Mini-games won<\/small><b class="stbig">8<\/b><span>squares they claimed/);
  assert.match(html, /<small>Mini-games lost<\/small><b class="stbig">6<\/b><span>squares claimed against them/);
  const order = ['<span>Highlights', 'As X</small>', 'As O</small>', 'Mini-games won</small>', 'Mini-games lost</small>', 'Comebacks</small>', '<span>Mini-games<', '<span>Board<', '<span>Winning lines<'].map(t => html.indexOf(t));
  assert.ok(order[0] > 0); assert.deepEqual(order, order.slice().sort((a, b) => a - b), 'Highlights first, X and O leading it');
  assert.equal((html.match(/class="sthc/g) || []).length, 9, 'nine squares');
  assert.match(html, /aria-label="top left: 4 won, 100% of 4">\s*<b>4<\/b><small>100%<\/small>/, 'the wins counted, the win % under them');
  assert.match(html, /aria-label="centre: 0 won, 0% of 4"[^>]*>[\s\S]*?Opens<\/i>/, 'the centre: always lost here, always opened first');
  assert.doesNotMatch(html, /Win % is squares won/); assert.doesNotMatch(html, /<small>all games<\/small>/); assert.doesNotMatch(html, /<small>4 matches<\/small>/);
  assert.match(html, /Opens with<\/b> centre <small>\(100% of 3 matches\)/);
  assert.match(html, /Wins first<\/b> top left/);
  assert.match(html, /<small>Comebacks<\/small><b class="stbig">1<\/b><span>matches won from match point down<\/span>/);
  assert.match(html, /<small>Match point<\/small><b class="stbig">100%<\/b><span>1 of 1 closed out<\/span>/);
  assert.match(html, /<small>Win streak<\/small><b class="stbig">3<\/b><span>best · now 0<\/span>/);
  assert.match(html, /<small>Shutouts<\/small><b class="stbig">0<\/b><span>won without losing a square<\/span>/, 'O held squares in every match');
  assert.match(html, /Game history and opponents are private/);
});
test('All mini-games ranks current-lineup results by win percentage', async t => {
  const R = await import('../../src/net/releases.js');
  const LU = await import('../../src/ui/lineup.js');
  t.after(() => { SP.resetStatsPage(); R.setReleases({}); });
  const stats = { minis: { ...user.minis, dominoes: { won: 6, lost: 0 }, coins: { won: 1, lost: 2 } } };
  const list = () => SP.statsSections(stats, null, 'You').match(/<div class="stlist">(.*?)<h3/s)?.[1] || '';
  const names = html => [...html.matchAll(/<span class="stn">([^<]*)<\/span>/g)].map(m => m[1]);
  SP.resetStatsPage();
  SP.toggleAllMinis();
  R.setReleases({ c4: false, dominoes: false, soon: { dominoes: true } });
  assert.equal(LU.lineupCanPlay('dominoes'), true, 'Coming Soon can be playtested without joining current-lineup stats');
  const parts = html => html.split('Out of lineup').map(names);
  assert.deepEqual(parts(list()), [['Higher/Lower', 'Tic-Tac-Toe', 'Coin Flip'], ['Dominoes', 'Four in a Row']]);
  assert.match(SP.statsSections(stats, null, 'You'), /All mini-games \(5\)/);
  assert.doesNotMatch(SP.statsSections(stats, null, 'You').split('All mini-games')[0], /Dominoes|Four in a Row/, 'the callouts: the lineup alone');
  assert.doesNotMatch(SP.statsSections(stats, null, 'Riley'), /Out of lineup|Dominoes/, "someone else's page never names a game that was never released");
  R.setReleases({ c4: true, dominoes: false, platform: { web: { hilo: false } } });
  assert.deepEqual(parts(list()), [['Tic-Tac-Toe', 'Coin Flip', 'Four in a Row'], ['Dominoes', 'Higher/Lower']]);
  const retired = SP.statsSections({ minis: { dominoes: { won: 1 } } }, null, 'You');
  assert.match(retired, /All mini-games \(1\)/);
  assert.match(retired, /No finished squares in the current lineup/);
});

test('the board shows the wins in each square, or the win rate by its switch', () => {
  SP.resetStatsPage();
  const wins = SP.statsSections(user, null, 'You', 'all');
  assert.match(wins, /Mini-games won in each square/); assert.match(wins, /aria-pressed="true" data-act="st-heat" data-v="wins"/);
  SP.setHeatBy('rate');
  const rate = SP.statsSections(user, null, 'You', 'all');
  assert.match(rate, /Win rate in each square/); assert.match(rate, /aria-pressed="true" data-act="st-heat" data-v="rate"/);
  assert.match(rate, /<b>\d+%<\/b><small>\d+ of \d+<\/small>/); assert.doesNotMatch(rate, /NaN|Infinity/);
  SP.resetStatsPage();
});

test('First pick: the lineup game opened first most often; Worst and Nemesis side by side on the last row (Jared, December 2026)', async t => {
  const R = await import('../../src/net/releases.js');
  t.after(() => R.setReleases({}));
  R.setReleases({ dominoes: false });
  const picked = { ...ps, og: { dominoes: 9, c4: 4, ttt: 2 }, ogn: 15 };
  const html = SP.statsSections({ ...user, ps: picked }, null, 'You', 'all');
  assert.match(html, /<small>First pick<\/small>.*?<b>Four in a Row<\/b><span>27% of matches<\/span>/s, 'a game out of the lineup is passed over');
  const tiles = html.slice(html.indexOf('<span>Mini-games<')).split('data-act="st-all"')[0];
  assert.deepEqual([...tiles.matchAll(/class="sttile[^"]*"><small>([^<]*)</g)].map(m => m[1]), ['Most played', 'Most won', 'Best', 'First pick', 'Worst', 'Nemesis']);
  assert.match(SP.statsSections(user, null, 'You', 'all'), /class="sttile none"><small>First pick<\/small><b>–<\/b>/, 'nothing counted yet: a dash, the grid the same');
});
test('every eligible mini-game on a tap; nothing played yet says so', () => {
  SP.toggleAllMinis();
  const html = P.renderProfile();
  assert.equal((html.slice(0, html.indexOf('Winning lines')).match(/class="strow"/g) || []).length, 3);
  SP.toggleAllMinis();
  P.setProf({ uid: 'u3', own: false, user: { username: 'New', joined: 1 }, view: 'all', back: 'menu' });
  const fresh = P.renderProfile();
  assert.match(fresh, /No squares finished yet/); assert.match(fresh, /No matches yet/);
  assert.doesNotMatch(fresh, /class="sthm"/);
});
test('my own profile is a hub: Game History with the 3 latest games, Stats with the overall record, Friends with the friend played most', async () => {
  const S = await import('../../src/net/social.js');
  const final = JSON.stringify({ squares: own.map(o => ({ owner: o })) });
  const game = (k, res, name) => ({ id: 'g' + k, date: 1700000000000 + k * 86400000, result: res, side: 'X', how: 'line', mode: k % 2 ? 'local' : 'friend', opponent: { name }, final });
  const hist = [game(5, 'win', 'Riley'), game(4, 'loss', 'Computer'), game(3, 'win', 'Morgan'), game(2, 'draw', 'Computer'), game(1, 'win', 'Riley')];
  const opp = (uid, name, w, l) => ({ uid, name, wins: w, losses: l, draws: 0, games: w + l, last: 1 });
  const oppsAll = [opp('s1', 'Stranger', 9, 9), opp('f2', 'Riley', 7, 4), opp('f1', 'Morgan', 2, 1)];
  S.setSocial({ friends: { f1: { name: 'Morgan' }, f2: { name: 'Riley' }, f3: { name: 'Avery' } }, reqs: { r1: { name: 'Casey', at: 5 } } });
  P.setProf({ uid: 'me', own: true, user: Object.assign({}, user, { local: undefined, lminis: undefined }), local: { wins: 2, losses: 0, draws: 0, minis: { ttt: { won: 2, lost: 0 } } }, hist, opps: oppsAll.slice(0, 3), oppsAll, view: 'all', back: 'menu' });
  A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Sam' }, active: null, ready: true });
  const html = P.renderProfile();
  assert.match(html, /<div class="ttl"><b><span class="prof-title" style="--n:6"><span>Sam<\/span><\/span><\/b><\/div>/, 'the username alone at the top');
  // top to bottom: the three buttons, each with its taste right under it
  const at = t => { const i = html.indexOf(t); assert.ok(i >= 0, t); return i; };
  const order = ['data-act="prof-hist"', 'class="hlist phrecent"', 'data-act="prof-stats"', 'class="pcard rec phrec p4c"', 'data-act="prof-friends"', 'class="popps phfriend"', 'class="acctrow"'].map(at);
  assert.deepEqual(order, order.slice().sort((a, b) => a - b), 'Game History, Stats, Friends, then the account');
  assert.match(html, /<button class="pn y" data-act="prof-hist"[^>]*><b>Game History<\/b><i class="phgo" aria-hidden="true"><svg .*?<\/svg><\/i><\/button>/);
  assert.match(html, /<button class="pn c fr" data-act="prof-stats"[^>]*><b>Stats<\/b><i class="phgo" aria-hidden="true"><svg .*?<\/svg><\/i><\/button>/);
  assert.match(html, /<button class="pn r" data-act="prof-friends"[^>]*><b>Friends<i class="sobadge" aria-label="1 friend request">1<\/i><\/b><i class="phgo" aria-hidden="true"><svg .*?<\/svg><\/i><\/button>/, 'a friend request waiting: counted on Friends');
  assert.deepEqual([...html.matchAll(/data-act="hist-open" data-id="(\w+)"/g)].map(m => m[1]), ['g5', 'g4', 'g3'], 'the 3 most recent games');
  assert.match(html, /<div class="p4 n3"><div class="p4s"><b>4<\/b><small>Games<\/small><\/div><div class="p4s wld"><b>3-1-0<\/b><small>W\/L\/D<\/small><\/div><div class="p4s"><b>75%<\/b><small>Win rate<\/small><\/div><\/div>/, 'games, W/L/D, win rate against people (no rating before the leaderboard launches)');
  assert.match(html, /class="popps phfriend"><button class="popp" data-act="profile" data-uid="f2" data-name="Riley"[^>]*><b class="prk">1<\/b><span class="pnm">Riley<small class="ptagl">most played<\/small><\/span><b class="pr">7-4-0<\/b>/, 'the friend played most first (a stranger played more is not a friend)');
  const hub = html.slice(html.indexOf('class="popps phfriend"'), html.indexOf('class="acctrow"'));
  assert.deepEqual([...hub.matchAll(/data-uid="(\w+)"/g)].map(m => m[1]), ['f2', 'f1', 'f3'], 'the top friends on the hub, most played first, up to five');
  S.setSocial({ friends: Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map(k => ['x' + k, { name: 'N' + k }])), reqs: {} });
  assert.equal(P.topFriends(P.prof).length, 5, 'five at most');
  S.setSocial({ friends: { f1: { name: 'Morgan' }, f2: { name: 'Riley' }, f3: { name: 'Avery' } }, reqs: { r1: { name: 'Casey', at: 5 } } });
  for (const gone of ['class="sthm"', 'Top opponents', 'class="ptabs"', 'Friend requests']) assert.ok(!html.includes(gone), gone + ': on its own page now');
  assert.equal(P.topFriend({ oppsAll: [opp('s1', 'Stranger', 1, 0)] }), null);

  // Stats: everything the old page showed of the record and the stats
  state.screen = 'profstats';
  const st = P.renderProfStats();
  assert.match(st, /<b>Stats<\/b><small>Sam · <span class="pjoin">Joined [^<]+<\/span><\/small>/, 'the joined date by the name at the top'); assert.match(st, /data-act="profile" data-uid="me"[^>]*>.*Profile<\/button>/, 'Back: the profile');
  assert.match(st, /class="ptabs"/); assert.match(st, /<b>5-1-0<\/b>/); assert.match(st, /Joined /);
  assert.match(st, /class="sttiles"/); assert.match(st, /class="sthm"/); assert.match(st, /Highlights/);
  assert.match(st, /As X<\/small>/); assert.match(st, /<span>Winning lines<\/span>/);
  // Friends: the requests, every friend with the record against them (most played first), the Top opponents
  state.screen = 'proffriends';
  const fr = P.renderProfFriends();
  assert.match(fr, /<b>Friends<\/b>/); assert.match(fr, /Friend requests/); assert.match(fr, /data-act="so-fyes" data-uid="r1"/);
  assert.deepEqual([...fr.matchAll(/class="popp" data-act="profile" data-uid="(\w+)"/g)].map(m => m[1]).filter(u => /^f/.test(u)).slice(0, 3), ['f2', 'f1', 'f3'], 'Riley (11 games), Morgan (3), Avery (none yet)');
  // each friend's row carries a Challenge button beside it, so a challenge needs no trip through their profile
  for (const f of ['f2', 'f1', 'f3']) assert.match(fr, new RegExp(`<div class="pfrow"><button class="popp" data-act="profile" data-uid="${f}"[\\s\\S]*?</button><button class="pk sopill go needpick" data-act="so-ch" data-uid="${f}"`), `a Challenge for ${f}`);
  assert.match(fr, /data-uid="f3" data-name="Avery" aria-label="Avery: no games yet\. Open their profile">/);
  assert.match(fr, /Top opponents/); assert.match(fr, /data-act="friend-go"/);
  assert.match(fr, /Top opponents[\s\S]*class="pblk"><button[^>]*data-act="so-blocked"[^>]*>Blocked players · /, 'Blocked players at the foot of Friends');
  // Game history: the whole list
  state.screen = 'profhist';
  assert.equal((P.renderProfHist().match(/data-act="hist-open"/g) || []).length, 5);
  // no friends, no games: said so, the layout the same
  S.setSocial({});
  P.setProf({ uid: 'me', own: true, user: { username: 'Sam', joined: 1 }, local: {}, hist: [], opps: [], oppsAll: [], view: 'all', back: 'menu' });
  state.screen = 'profile';
  const none = P.renderProfile();
  assert.match(none, /No games yet\./); assert.match(none, /<b>0-0-0<\/b>/); assert.match(none, /<div class="popp none">No friends yet<\/div>/);
  assert.doesNotMatch(none, /sobadge/);
  S.setSocial({ friends: { f3: { name: 'Avery' } } });
  assert.match(P.renderProfile(), /class="popps phfriend"><button class="popp" data-act="profile" data-uid="f3"[^>]*><b class="prk">1<\/b>/, 'a friend not played yet still listed');
  S.setSocial({});
});
test('Back from a page under the profile returns to the hub; a game opened from the recent three returns there too', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../../src/ui/input.js', import.meta.url), 'utf8');
  assert.match(src, /act === 'prof-stats' \|\| act === 'prof-friends'/);
  assert.match(src, /hist\.from === 'profile' \? 'profile' : 'profhist'/);
  assert.deepEqual(P.SUB_SCREENS, ['profhist', 'profstats', 'proffriends', 'profgear']);
  for (const s of P.SUB_SCREENS) { state.screen = s; await P.openProfile('me'); assert.equal(state.screen, 'profile', s + ': back to the hub, nothing fetched again'); }
});
test('someone else\'s profile: every section reads their games against people', () => {
  A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true });
  const pso = E.addEntry(null, { at: 1, res: 'win', side: 'X', own: ['X', null, null, null, null, null, null, null, null] });
  P.setProf({ uid: 'u2', own: false, user: Object.assign({}, user, { pso }), back: 'menu' });
  const html = P.renderProfile();
  assert.doesNotMatch(html, /data-act="pview"/);
  assert.match(html, /aria-label="Record"><div class="p4 n3"><div class="p4s"><b>4<\/b>[\s\S]*?<b>3-1-0<\/b><small>W\/L\/D<\/small>/);
  assert.match(html, /<div class="ttl"><b><span class="prof-title"[^>]*><span>[^<]*<\/span><\/span><\/b><small><span class="pjoin">Joined /, 'the joined date under their name at the top');
  assert.doesNotMatch(html, /p4c[^>]*>[\s\S]{0,600}pjoin/, 'not in the record box');
  assert.match(html, /aria-label="top left: 1 won, 100% of 1"/, 'the board: the vs Human matches alone');
  assert.match(html, /<span>7 squares<\/span>/, 'the mini-games: Tic-Tac-Toe vs Human alone (6 won, 1 lost)');
});
test('the score (the leaderboard rating) beside the record and win rate: vs Human only, hidden until the leaderboard launches', async () => {
  const R = await import('../../src/net/releases.js');
  A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true });
  R.setLbLive(false);
  P.setProf({ uid: 'u2', own: false, user, view: 'online', back: 'menu', lb: { elo: 1043, n: 7 } });
  assert.doesNotMatch(P.renderProfile(), /class="pelo"/, 'not launched: no score');
  R.setLbLive(true);
  const html = P.renderProfile();
  assert.match(html, /<b>75%<\/b><small>Win rate<\/small><\/div><div class="p4s pelo"><b>1043<\/b><small>Rating<\/small><\/div><\/div>/, 'the fourth number, after the win rate');
  P.setProf({ uid: 'u2', own: false, user, view: 'all', back: 'menu', lb: { elo: 1043, n: 7 } });
  assert.match(P.renderProfile(), /class="p4s pelo"/, 'All: the rating too');
  P.setProf({ uid: 'u2', own: false, user, view: 'local', back: 'menu', lb: { elo: 1043, n: 7 } });
  assert.doesNotMatch(P.renderProfile(), /class="pelo"/, 'vs Computer: no rating there');
  assert.equal(P.scoreOf({ elo: 1010, n: 4 }), '1010', 'shown from the first game');
  assert.equal(P.scoreOf(null, true), '1000', 'your own before any rated game: the start');
  assert.equal(P.scoreOf(null), '–', 'someone else with no row');
  R.setLbLive(false);
});

test('the rating history follows New York calendar days and is private to My Stats', async () => {
  const { ratingPoints, renderRatingHistory } = await import('../../src/ui/screens/rating-chart.js');
  const R = await import('../../src/net/releases.js');
  const now = Date.parse('2026-12-19T03:00:00Z');   // still Dec 18 in New York
  const h = { '2026-01-01': 1001, '2026-12-17': 1020, '2026-12-19': 999 };
  const recent = ratingPoints(h, null, '30', now), all = ratingPoints(h, null, 'all', now);
  assert.equal(recent.length, 30);
  assert.equal(recent[0].value, 1001, 'prior rating carries forward across idle days');
  assert.equal(recent.at(-1).value, 1020);
  assert.equal(new Date(recent.at(-1).to).toISOString().slice(0, 10), '2026-12-18');
  assert.ok(all.length <= 90 && all[0].from < recent[0].from);
  assert.equal(all.at(-1).value, 1020);
  for (const range of ['30', 'all']) assert.deepEqual(ratingPoints({ '2026-12-14': 1012, '2026-12-17': 1020 }, null, range, now).map(p => p.value), [1012, 1012, 1012, 1020, 1020], 'a short history: the axis is just its own days');
  assert.equal(ratingPoints({}, { n: 8, elo: 1040, at: now }, '30', now).at(-1).value, 1040);
  assert.match(renderRatingHistory(h, null, 'all', now), /aria-pressed="true" data-act="rating-range" data-v="all"/);
  assert.match(renderRatingHistory({}, null, '30', now), /Play a rated match/);
  const chart = renderRatingHistory(h, null, 'all', now);
  assert.match(chart, /<polyline class="rh-path" points="0,[\d.]+ /); assert.match(chart, /started at 1001, now 1020/);
  assert.doesNotMatch(chart, /Latest recorded|rh-bar/);
  const one = renderRatingHistory({ '2026-12-18': 1016 }, null, 'all', now);
  assert.doesNotMatch(one, /<polyline|NaN/); assert.match(one, /rh-dates one" aria-hidden="true"><span>Dec 18<\/span><\/div>/);
  R.setLbLive(true);
  const own = { uid: 'me', own: true, user, view: 'online', ratingHistory: h };
  P.setProf(own);
  assert.match(P.renderProfStats(), /Rating history/);
  assert.match(P.renderProfStats(), /aria-pressed="true" data-act="rating-range" data-v="all"/, 'All time by default');
  own.view = 'local';
  assert.doesNotMatch(P.renderProfStats(), /Rating history/);
  P.setProf({ ...own, uid: 'other', view: 'all' });
  assert.doesNotMatch(P.renderProfStats(), /Rating history/);
  R.setLbLive(false);
  P.setProf({ ...own, view: 'all' });
  assert.doesNotMatch(P.renderProfStats(), /Rating history/);
});

test('the results show the rating change after a game against a person, only while the leaderboard is visible', async () => {
  const R = await import('../../src/net/releases.js');
  const { setRoom } = await import('../../src/net/room.js');
  const { ratingBadge } = await import('../../src/ui/screens/win.js');
  A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true });
  const saved = state.online;
  state.online = { kind: 'mm', game: 'g1', me: 'X', joined: true };
  const pub = rated => ({ players: { X: { uid: 'me', name: 'Jared' }, O: { uid: 'u2', name: 'Sam' } }, result: rated });
  setRoom({ pub: pub({ winner: 'X', rated: { X: { before: 1031, after: 1043, delta: 12, n: 7 }, O: { before: 1000, after: 988, delta: -12, n: 2 } } }) });
  R.setLbLive(false);
  assert.equal(ratingBadge(), '', 'hidden until the leaderboard launches');
  R.setLbLive(true);
  assert.match(ratingBadge(), /Rating <b class="rchg up">\+12<\/b> \(1043\)/);
  state.online.me = 'O';
  assert.match(ratingBadge(), /Rating <b class="rchg down">−12<\/b> \(\d+\)/, 'the change, then the new rating in brackets, from the first game');
  setRoom({ pub: pub({ winner: 'X', unrated: true }) });
  assert.match(ratingBadge(), /weekly limit/);
  setRoom({ pub: pub({ winner: 'X' }) });
  assert.match(ratingBadge(), /class="bbadge w rate ph"/, 'still being rated: an unseen badge keeps its place, so nothing moves when it lands');
  setRoom({ pub: Object.assign(pub({ winner: 'X' }), { players: { X: { uid: 'me', name: 'Jared' }, O: { uid: 'b', name: 'Computer', bot: true } } }) });
  assert.equal(ratingBadge(), '', 'never against the computer');
  state.online = null;
  assert.equal(ratingBadge(), '', 'nor a local game');
  setRoom(null); R.setLbLive(false); state.online = saved;
});

test("someone else's profile: your record against them at the top; X and O and the winning lines (December 2026)", () => {
  const ps = { n: 3, ln: { 0: 2, 6: 1 }, lw: 3 };
  P.setProf({ uid: 'u9', own: false, user: { username: 'Riley', joined: 1, wins: 3, losses: 1, sides: { X: { wins: 2, losses: 1 }, O: { wins: 1 } }, ps, pso: ps }, h2h: { wins: 4, losses: 2, draws: 1 }, view: 'online', back: 'menu' });
  const html = P.renderProfile();
  assert.match(html, /<div class="pcard ph2h"[^>]*><small>You vs Riley<\/small><b>You lead 4–2<\/b><\/div>/);
  assert.doesNotMatch(html, /7 games/);
  assert.ok(html.indexOf('class="pcard ph2h"') < html.indexOf('class="pcard rec'), 'before their record');
  assert.ok(html.indexOf('class="pcard ph2h"') > html.indexOf('class="soprof"'), 'under Challenge and Add/Remove friend');
  assert.match(html, /aria-label="As X: 3 games, 2 won, 1 lost, 0 drawn, 67% won"/);
  assert.match(html, /aria-label="As O: 1 game, 1 won, 0 lost, 0 drawn, 100% won"/);
  assert.doesNotMatch(html, /wins by three in a row/);
  assert.match(html, /1\. Top row<\/span><small>2<\/small>[\s\S]*?<b>67%<\/b>/);
  assert.match(html, /2\. Diagonal ↘<\/span><small>1<\/small>[\s\S]*?<b>33%<\/b>/);
  P.setProf({ uid: 'u9', own: false, user: { username: 'Riley', joined: 1 }, view: 'online', back: 'menu' });
  assert.doesNotMatch(P.renderProfile(), /ph2h/, 'not signed in, or not read yet: no card');
});
