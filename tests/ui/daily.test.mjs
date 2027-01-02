// Daily games on the page (net/daily.js, ui/screens/games.js): Your games (Your turn by deadline, Their turn by the last
// move, Recent with Rematch), the Play screen's section and the counts, the chooser a Challenge opens (Live or Daily), a
// daily challenge's 3 days in hours, the in-game menu (Your games, Resign), the line under the board (Next game).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
(await import('../../src/ui/onboard.js')).obState.done = true;
const A = await import('../../src/net/accounts.js');
const D = await import('../../src/net/daily.js');
const S = await import('../../src/net/social.js');
const G = await import('../../src/ui/screens/games.js');
const V = await import('../../src/ui/screens/social.js');
const { renderMenu } = await import('../../src/ui/screens/menu.js');
const { fmtClock } = await import('../../src/ui/clock.js');
const app = await import('../../src/ui/app.js');
const { pauseMenu } = await import('../../src/ui/mini.js');
const { state } = app;
const T = Date.now(), H = 3600000;
A.setAcct({ user: { uid: 'me', email: '' }, profile: { username: 'Jared' }, active: null, ready: true });
D.setDaily({
  a: { opp: 'u1', oppName: 'Sam', side: 'X', turn: 'me', dl: T + 5 * H, sq: 'X........', upd: T - H, seq: 3 },
  b: { opp: 'u2', oppName: 'Tom', side: 'O', turn: 'me', dl: T + H, sq: '.........', upd: T - 20 * H, seq: 2, miss: 1 },
  c: { opp: 'u3', oppName: 'May', side: 'X', turn: 'them', dl: T + 20 * H, sq: 'XO.......', upd: T - 2 * H, seq: 5 },
  d: { opp: 'u4', oppName: 'Bea', side: 'X', turn: null, sq: 'XXXOO....', upd: T - 30 * H, seq: 9, seen: 9, over: { res: 'win', how: 'line', at: T - 30 * H } },
  e: { opp: 'u5', oppName: 'Old', side: 'O', turn: null, sq: '.........', upd: T - 20 * 86400000, over: { res: 'loss', at: T - 20 * 86400000 } },
});
Object.assign(state, E.newMatch(E.makeRng('dg'), { games: ['ttt'] }), { screen: 'games', online: null });

test('the groups: my turn soonest deadline first, theirs latest move first, finished in 14 days; the count', () => {
  const g = D.dailyGroups(T);
  assert.deepEqual(g.mine.map(x => x.id), ['b', 'a']); assert.deepEqual(g.theirs.map(x => x.id), ['c']); assert.deepEqual(g.done.map(x => x.id), ['d']);
  assert.equal(D.dailyWaiting(), 2);
  assert.equal(D.leftText(5 * H + 1000), '5h left'); assert.equal(D.leftText(50 * H), '2d left'); assert.equal(D.leftText(40 * 60000), '40m left');
  assert.equal(fmtClock(23 * H + 59 * 60000), '23h 59m'); assert.equal(fmtClock(90000), '1:30');
});
test('Active Games: the rows, the urgency and the miss warning, Rematch on a finished one; the menu\'s count', () => {
  const html = G.renderGames();
  assert.match(html, /Your turn<\/span><b class="dgnum" aria-label="2">2<\/b><\/h3>/); assert.match(html, /Their turn<\/span><b class="dgnum w" aria-label="1">1<\/b><\/h3>/); assert.match(html, /Recent<\/span><\/h3>/);   // (the counts on bursts by the headings: December 2026)
  assert.ok(html.indexOf('vs Tom') < html.indexOf('vs Sam'), 'soonest deadline first');
  assert.match(html, /class="dgurg low">Your turn · (1h|59m) left/); assert.match(html, /1 miss: miss again and you lose/);
  assert.match(html, /Their turn · moved 2h ago/); assert.match(html, /You won/);
  assert.match(html, /data-act="so-rematch" data-uid="u4" data-name="Bea"[^>]*>Rematch/);
  assert.doesNotMatch(html, /vs Old/, 'past 14 days: gone');
  { const m = renderMenu();
    assert.equal((m.match(/class="mgrow mgturn" data-act="pause-jump"/g) || []).length, 2, 'My games: the two games on my turn, one tap from their boards');
    assert.ok(m.indexOf('vs Tom') < m.indexOf('vs Sam'), 'nearest its deadline first');
    assert.ok(m.indexOf('class="mgames"') > 0 && m.indexOf('class="mgames"') < m.indexOf('class="mnew"'), 'something waits on me: My games leads the menu');
    assert.match(m, /data-act="games"[^>]*>.*?<b>All games<i class="sobadge" aria-label="1 waiting">1<\/i><\/b>/s, 'All games counts what waits on me beyond those rows: the finished one not yet seen'); }
  assert.match(html, /data-act="daily-ack" data-id="[^"]+"[^>]*>×/, 'a finished game can be dismissed');
});
test('daily only: no Live or Daily on Play Human, Challenge a friend sends a daily challenge; a daily challenge reads its days in hours', () => {
  S.setSocial({ friends: { u1: { name: 'Sam' } } });
  assert.equal(S.challengeKind, 'daily');
  const h = V.renderHuman();
  assert.doesNotMatch(h, /so-kind|<b>Live<\/b>/);
  const f = V.renderFriend();
  assert.doesNotMatch(f, /48 hours a move|starts when your friend joins/, 'the terms are said once the challenge is sent');
  assert.match(f, /Games to draw from[\s\S]*>Friends<\/h3>[\s\S]*Sam[\s\S]*id="sosearch"[\s\S]*Invite someone new/, 'the games, friends, the search, then the invite');
  assert.doesNotMatch(f, /5 minutes/);
  assert.match(f, /data-act="so-ch"[^>]*>Challenge</);
  S.setSocial({ chIn: { x: { from: 'u9', name: 'Kim', at: T, exp: T + 70 * H, kind: 'daily' } } });
  state.screen = 'menu';
  assert.match(V.renderChallengeBanner(), /Kim<\/b> challenges you to a daily game! <b class="sotime long" data-exp="\d+">(70h 00m|69h 5\dm)/);
  S.setSocial({});
});
test('in a daily game: the menu leaves it for Active Games (Resign apart); the line under the board offers Next game', () => {
  Object.assign(state, { screen: 'board', online: { kind: 'mm', mode: 'daily', game: 'c', me: 'X', joined: true }, winner: null });
  app.setMenuOpen(true); app.setMenuStep('main');
  const m = pauseMenu();
  assert.doesNotMatch(m, /48 hours a move/); assert.match(m, /data-act="pause-games">Go home/); assert.match(m, /class="pmfoot">.*data-act="pause-settings".*data-act="pause-main">.*Resign/, 'Resign is under the rule, beside Settings');
  assert.match(m, /class="pmjump" data-act="pause-jump" data-id="[^"]+">.*Your turn in 2 games.*Play ›/, 'the other games waiting on me: a button straight into one');
  assert.match(m, /data-act="pause-settings"/); assert.doesNotMatch(m, /pause-report|react-mute/, 'Report and Mute live under Settings');
  app.setMenuStep('settings');
  const st = pauseMenu();
  assert.match(st, /data-act="pause-report"/); assert.match(st, /data-act="react-mute"/);
  app.setMenuStep('confirm');
  assert.match(pauseMenu(), /Resign\?/); assert.match(pauseMenu(), /count as a loss/);
  app.setMenuOpen(false); app.setMenuStep('main');
  assert.equal(D.dailyNext().id, 'b', 'the next game waiting on me, not this one');
  assert.equal(D.dailyNextCount(), 2, 'Next game counts the daily games on my turn but this one');
  state.online.game = 'a';
  assert.equal(D.dailyNextCount(), 1, 'the game on screen is never counted');
  state.online.game = 'c';
  state.online = null;
});
// The online audit's fixes (December 2026, docs/online-audit.md).
test('a daily game never says "Waiting for": its lines say whose turn; a live match still waits', () => {
  Object.assign(state, { screen: 'mini', turn: 'O', winner: null, online: { kind: 'mm', mode: 'daily', game: 'c', me: 'X', joined: true } });
  assert.equal(app.waitLine('O'), '', 'no waiting line in a daily game');
  state.online.mode = 'friend';
  assert.match(app.waitLine('O'), /Waiting for/);
  state.online = null;
});
test('a finished daily game: Rematch and Back to Active Games, never a live search; two missed turns are not a resignation', async () => {
  const { renderWin } = await import('../../src/ui/screens/win.js');
  Object.assign(state, { screen: 'win', winner: 'X', winReason: 'timeout', winLine: null, online: { kind: 'mm', mode: 'daily', game: 'c', me: 'X', joined: true } });
  let w = renderWin();
  assert.match(w, /data-act="rematch"[^>]*>.*?Rematch!/s); assert.match(w, /data-act="leave"[^>]*>.*?Back to Active Games/s);
  assert.doesNotMatch(w, /find-again|Find Match|Find opponent|Random opponent/, 'no live search from a daily result');
  assert.match(w, /missed two turns/); assert.doesNotMatch(w, /resigned/);
  S.setSocial({ chOut: { c9: { to: 'u3', name: 'May', exp: Date.now() + H, status: 'pending', kind: 'daily' } } });
  w = renderWin();
  assert.match(w, /challenge waiting/); assert.match(w, /data-act="rematch"/, 'a waiting outgoing challenge still leaves Rematch: theirs may have come since');
  S.setSocial({ chIn: { c8: { from: 'u3', name: 'May', exp: Date.now() + H, kind: 'daily' } } });
  assert.match(renderWin(), /they want one too/, 'they asked first: the tap starts it');
  S.setSocial({}); state.online = null; state.winner = null; state.screen = 'games';
});
test('Active Games: the computer game is always the last game under way, on either side\'s turn', async () => {
  const { quitOnBoot, abandonHeld } = await import('../../src/net/tracking.js');
  const was = D.daily, kept = { ...state };
  D.setDaily({
    a: { opp: 'u2', oppName: 'Sam', side: 'X', turn: 'me', sq: '.........', dl: T + 9 * H, upd: T - H },
    c: { opp: 'u3', oppName: 'May', side: 'X', turn: 'them', sq: '.........', dl: T + 9 * H, upd: T - H },
    d: { opp: 'u4', oppName: 'Bea', side: 'X', turn: null, sq: 'XXXOO....', upd: T - H, over: { res: 'win', at: T - H } },
  });
  for (const turn of ['X', 'O']) {
    Object.assign(state, E.newMatch(E.makeRng('cl'), { games: ['ttt'] }), { screen: 'menu', online: null, practice: null, winner: null, stats: { id: 'cl' + turn, mode: 'cpu', sent: false }, turn });
    quitOnBoot('reload'); state.screen = 'games';
    const html = G.renderGames(), at = x => { const i = html.indexOf(x); assert.ok(i >= 0, x); return i; };
    const cpu = at('data-act="continue"');
    assert.ok(at('vs Sam') < cpu && at('vs May') < cpu, turn + ': under every game against a person');
    assert.ok(cpu < at('>Recent<'), 'above the finished ones');
    abandonHeld();
  }
  Object.assign(state, kept); D.setDaily(was);
});
test('Recent keeps a finished game until it is seen or dismissed; the menu opens Active Games for it', async () => {
  D.setDaily({ d: { opp: 'u4', oppName: 'Bea', side: 'X', turn: null, sq: 'XXXOO....', seq: 9, over: { res: 'loss', how: 'timeout', at: T - H } } });
  assert.match(G.renderGames(), /Recent<\/span><\/h3>/);
  assert.match(renderMenu(), /data-act="games"[^>]*>.*?<small>1 finished<\/small>/s, 'shown, and says so');
  assert.match(G.renderGames(), /data-act="games-hist">See all recent games in Game History/, 'the link to Game History under Recent');
  assert.match(renderMenu(), /data-act="games"/);
  D.setDaily({ d: { opp: 'u4', oppName: 'Bea', side: 'X', turn: null, sq: 'XXXOO....', seq: 9, ack: true, over: { res: 'loss', how: 'timeout', at: T - H } } });
  assert.doesNotMatch(G.renderGames(), /Recent/, 'seen or dismissed: gone');
  assert.match(G.renderGames(), /data-act="games-hist"/, 'the link stays: every finished game is in Game History');
  { const P = await import('../../src/ui/screens/profile.js');
    P.setProf({ uid: 'u1', own: true, user: { username: 'me' }, hist: [], home: 'games' });
    assert.match(P.renderProfHist(), /data-act="games"[^>]*>.*Active Games/s, 'opened from Active Games: Back returns there');
    P.setProf({ uid: 'u1', own: true, user: { username: 'me' }, hist: [] });
    assert.match(P.renderProfHist(), /data-act="profile"/); P.setProf(null); }
  assert.doesNotMatch(renderMenu(), /data-act="games"/);
});
test('"N going" counts only games under way: a challenge sent, a search or a code waiting is pending', () => {
  D.setDaily({ g1: { opp: 'u4', oppName: 'Bea', side: 'X', turn: 'O', sq: '.........', seq: 1, dl: T + 9 * H } });
  S.setSocial({ chOut: { c9: { to: 'u3', name: 'May', exp: Date.now() + H, status: 'pending', kind: 'daily' } } });
  D.setSeeking({ at: T });
  assert.match(renderMenu(), /data-act="games"[^>]*>.*?<small>1 going · 2 pending<\/small>/s, 'the game alone, not the challenge or the search');
  D.setDaily({});
  assert.match(renderMenu(), /data-act="games"[^>]*>.*?<small>2 pending<\/small>/s, 'nothing under way: still opens, says pending');
  assert.match(renderMenu(), /data-act="games"/);
  S.setSocial({}); D.setSeeking(null);
  assert.doesNotMatch(renderMenu(), /data-act="games"/);
});

test("the other side's last move ended a game: under Your turn (Watch, nothing of the result) until it is watched; then Recent, not off the list", () => {
  const was = D.daily;
  D.setDaily(Object.assign({}, was, {
    f: { opp: 'u6', oppName: 'Zed', side: 'X', turn: null, sq: 'OOOXX....', upd: T - H, seq: 12, seen: 11, over: { res: 'loss', how: 'line', at: T - H } },
    r: { opp: 'u7', oppName: 'Quit', side: 'X', turn: null, sq: 'X........', upd: T - H, seq: 4, seen: 3, over: { res: 'win', how: 'resign', at: T - H } },
  }));
  let g = D.dailyGroups(T);
  assert.equal(g.mine[0].id, 'f', 'first under Your turn');
  assert.ok(g.done.some(x => x.id === 'r') && !g.mine.some(x => x.id === 'r'), 'a resignation has nothing to watch: Recent');
  assert.ok(!g.done.some(x => x.id === 'f'));
  const row = G.gameRow(D.daily.f, T);
  assert.match(row, /They moved · game over/); assert.match(row, /Watch/);
  assert.doesNotMatch(row, /You lost|Rematch|daily-ack|class="O"/, 'no result, no final board, no Rematch yet');
  D.daily.f.seen = 12;                                             // watched (net/room.js showLatest writes it)
  g = D.dailyGroups(T);
  assert.ok(g.done.some(x => x.id === 'f') && !g.mine.some(x => x.id === 'f'), 'watched: Recent');
  assert.match(G.gameRow(D.daily.f, T), /You lost[^]*Rematch/);
  D.setDaily(was);
});

// A guest in a daily game (December 2026: an invited friend plays before signing up; net/accounts.js guestDailySync).
test('a guest with a daily game: it is on Active Games and the menu with one line into the sign-up; an account never sees the line', () => {
  const was = A.acct, list = D.daily;
  A.setAcct({ user: null, profile: null, active: null, ready: true });
  D.setDaily({ g1: { opp: 'h1', oppName: 'Jared', side: 'O', turn: 'me', dl: T + 20 * H, sq: '.........', upd: T - H, seq: 1 } });
  state.screen = 'games';
  assert.equal(G.guestPlaying(), true);
  const html = G.renderGames();
  assert.match(html, /vs Jared/); assert.match(html, /class="acctask guestkeep"/); assert.match(html, /data-act="guest-acct"/);
  assert.ok(html.includes(G.GUEST_KEEP));
  assert.equal(G.activeCount() >= 1, true); assert.equal(G.activeWaiting() >= 1, true);
  D.setDaily({}); assert.equal(G.guestPlaying(), false, 'no game: no line');
  A.setAcct(was); D.setDaily(list);
  assert.equal(G.guestPlaying(), false); assert.doesNotMatch(G.renderGames(), /guestkeep/);
});
