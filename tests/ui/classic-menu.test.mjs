// Classic only, the new main menu, hosting as Player 1 and 2, the side reveal and the invite:
//   the main menu: Play Computer, Play Human, Active Games (greyed out when none), then How to Play and Settings;
//   Play Computer: its setup (You vs Computer, your side Random by default, Mini-games, difficulty Normal by default), then Start (core/match.js startCpu);
//   Play Human ("Start a game"): Game length (Live, Daily); Play against (Challenge a friend, Random opponent); Join with a code at the foot; no Same phone;
//   the code room's lobby: Player 1 (you) and Player 2 (friend), no options, starts as the friend joins;
//   every match opens with the side reveal ("You are X", or who is which on a shared phone);
//   the invite is one text carrying the room's code and its link (shared with no separate url), and Copy invite copies it;
//   logged-in players play friend games under their username (no name field); against the computer, no waiting band.
// Rendered in Node with the browser's names stubbed (no page needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const MM = await import('../../src/net/matchmaking.js');
const { renderMenu } = await import('../../src/ui/screens/menu.js');
(await import('../../src/ui/onboard.js')).obState.done = true;   // (a returning player's menu: the first visit's is tests/ui/onboard.test.mjs)
const { renderJoin } = await import('../../src/ui/screens/online.js');
const { renderFriend } = await import('../../src/ui/screens/social.js');
const { renderIntro } = await import('../../src/ui/screens/find.js');
const { renderSetup, setupTypes } = await import('../../src/ui/screens/setup.js');
const { NO_SAME_PHONE } = await import('../../src/games/index.js');
const { setRoom, shareRoom, copyInvite } = await import('../../src/net/room.js');
const { waitBand } = await import('../../src/ui/board.js');
const { acct } = await import('../../src/net/accounts.js');
const { SUPER_CHAOS_ENABLED } = await import('../../src/core/config.js');
const { state } = await import('../../src/ui/app.js');

const board = () => E.newMatch(E.makeRng('cm'), { games: ['ttt'] });
test('Super Chaos is off in the code, for everyone', () => assert.equal(SUPER_CHAOS_ENABLED, false));
test('the main menu: Settings on the top row, then New game (Computer, Friend, Random) and How to Play; My games only with something going; no Same phone or mode', () => {
  Object.assign(state, board(), { screen: 'menu', online: null, stats: null });
  MM.setFindOn(true); acct.admin = true;
  const html = renderMenu();
  const acts = [...html.matchAll(/data-act="([^"]+)"/g)].map(m => m[1]);
  const order = acts.filter(a => ['cpu-go', 'human-go', 'rand-go', 'games', 'howto', 'settings'].includes(a));
  assert.deepEqual(order, ['settings', 'cpu-go', 'human-go', 'rand-go', 'howto'], 'Settings at the top, the three ways in, then How to Play');
  for (const a of ['find-go', 'friend-go', 'same-go', 'resume', 'continue', 'play-go']) assert.ok(!acts.includes(a), a + ': not on the menu');
  assert.match(html, /<h2 class="mcap">New game<\/h2>/); assert.match(html, /<b>Computer<\/b>/); assert.match(html, /<b>Friend<\/b>/); assert.match(html, /data-act="rand-go"[^>]*aria-label="Random opponent">.*?<b>Random<\/b>/s); assert.match(html, /<b>How to Play<\/b>/);
  assert.match(html, /<div class="menu-left"><button class="btn mset" data-act="settings" aria-label="Settings">/, 'Settings opposite the account');
  assert.doesNotMatch(html, /My games|data-act="games"|>Help</, 'nothing under way: no My games block at all');
  MM.setFindOn(false); acct.admin = false;
  assert.match(renderMenu(), /class="pn w mtile soon" disabled[^>]*>.*?<b>Random<\/b><i class="ptag">soon<\/i>/s, 'Find Match switched off: a soon tile'); assert.doesNotMatch(renderMenu(), /data-act="rand-go"/);
  MM.setFindOn(true);
  assert.doesNotMatch(html, /Play Local|Play Online|mode-go|online-go|Super Chaos/);
  acct.admin = false;
});
test('Play a friend: Challenge a friend, Same phone under it, a code box at the foot whose Join shows once 5 letters are in; no Random opponent (the main menu\'s), no Live or Daily; back to the menu', async () => {
  const { renderHuman } = await import('../../src/ui/screens/social.js');
  const R = await import('../../src/net/room.js');
  MM.setFindOn(true); MM.setFindAdminOnly(false);
  const html = renderHuman();
  const acts = [...html.matchAll(/data-act="([^"]+)"/g)].map(m => m[1]).filter(a => a !== 'menu');
  assert.deepEqual(acts, ['friend-go', 'same-go', 'join'], 'in that order');
  assert.match(html, /<div class="ttl"><b>Play a friend<\/b>/);
  assert.doesNotMatch(html, /so-kind|Game length|<b>Live<\/b>|5 min each/, 'daily only: no choice of length');
  assert.doesNotMatch(html, /Random opponent|rand-go/); assert.match(html, /<b>Challenge a friend/); assert.doesNotMatch(html, /Play Random|Invite with a code|data-act="host"|join-go/);
  assert.match(html, /<div class="hmjoin">[^]*Friend sent you a code\?[^]*id="jcode"[^]*data-act="join" hidden/, 'the code typed right here, Join hidden until it is whole');
  assert.match(html, /class="back" data-act="menu"/);
  assert.match(html, /<div class="hmways">[^]*data-act="friend-go"[^]*data-act="same-go"[^]*<b>Same phone<\/b>/, 'Same phone, beside Challenge a friend');
  if (R.setJoinCode) { R.setJoinCode('ABCDE'); assert.doesNotMatch(renderHuman(), /data-act="join" hidden/); R.setJoinCode(''); }
  MM.setFindAdminOnly(true);
  // Challenge a friend: logged out, the login; no codes or Same phone here; back to Play Human
  const fr = renderFriend();
  assert.match(fr, /data-act="so-login"/);
  assert.doesNotMatch(fr, /id="sosearch"/, 'no search without an account (usernames are never listed to a guest)');
  assert.doesNotMatch(fr, /data-act="host"|data-act="join-go"|same-go/);
  assert.match(fr, /class="back" data-act="human-go"/);
});
test('Play Computer: you against the computer, your side as picked (Random drawn), its level, the ticked mini-games; the Same phone setup untouched', () => {
  const st = board(), sides = new Set(), rng = E.makeRng('cpu');
  st.setup.games = Object.fromEntries(E.TYPES.map(t => [t, ['ttt', 'c4', 'hilo'].includes(t)]));
  st.setup.local = { pick: 'O', p2: 'human', n1: 'Ann', n2: 'Bo', level: 'easy' };
  assert.deepEqual(E.normCpu(st.setup), { pick: 'random', level: 'normal' }, 'Random and Normal by default');
  for (let k = 0; k < 20; k++) {
    const me = E.startCpu(st, rng, 'Ann');
    assert.ok(me === 'X' || me === 'O'); sides.add(me);
    assert.equal(st.cpu, E.other(me), 'the computer plays the other side'); assert.equal(st.cpuLevel, 'normal');
    assert.deepEqual([st.setup.names[me], st.setup.names[E.other(me)]], ['Ann', 'Computer']);
    assert.equal(st.quick, true); assert.equal(st.sc, null, 'Classic'); assert.equal(st.screen, 'board');
    assert.deepEqual(st.games.slice().sort(), ['c4', 'hilo', 'ttt'], 'the ticked mini-games');
  }
  assert.deepEqual([...sides].sort(), ['O', 'X'], 'Random: either side, drawn');
  st.setup.vsCpu = { pick: 'O', level: 'hard' };
  assert.equal(E.startCpu(st, rng, ''), 'O'); assert.equal(st.cpuLevel, 'hard'); assert.equal(st.setup.names.O, 'You', 'no name: You');
  assert.deepEqual(st.setup.local, { pick: 'O', p2: 'human', n1: 'Ann', n2: 'Bo', level: 'easy' }, "Same phone's choices kept as they were");
  assert.equal(E.startMatch(st, rng), true); assert.equal(st.quick, false, 'a Same phone match is not a Play Computer one');
});
test('Play Computer: its setup screen: You vs Computer, your side (Random), Mini-games (All), difficulty, Start; back to the main menu', () => {
  Object.assign(state, board(), { screen: 'setup', online: null });
  state.setup.vs = 'cpu'; state.setup.vsCpu = null;
  for (const t of E.TYPES) state.setup.games[t] = true;
  const html = renderSetup();
  assert.match(html, /<b>Play Computer<\/b><\/div>/);
  assert.match(html, /data-act="cside" data-side="random" aria-pressed="true"/, 'your side: Random by default');
  assert.match(html, /data-act="cside" data-side="X"/); assert.match(html, /data-act="cside" data-side="O"/);
  assert.match(html, /<b>You<\/b>/); assert.match(html, /<b>Computer<\/b>/, 'You vs Computer');
  assert.match(html, /data-act="clevel" data-v="normal" aria-pressed="true"/, 'Normal by default'); assert.match(html, /data-act="clevel" data-v="easy"/); assert.match(html, /data-act="clevel" data-v="hard"/);
  assert.match(html, /data-act="adv"[^>]*><span>Mini-games<\/span><small>All \d+<\/small>/, 'Mini-games: All, and editable');
  assert.match(html, /data-act="start"/); assert.match(html, /class="back" data-act="menu"/);
  assert.doesNotMatch(html, /data-ln=|data-act="kind"|data-act="gmode"/, 'no name to type, no mode');
  state.setup.vs = 'same';
});
test('Same phone (restored December 2026): two names, player 1\'s side, the friend set\'s mini-games (at least 9), no clock; back to Play Human', () => {
  Object.assign(state, board(), { screen: 'setup', online: null });
  state.setup.vs = 'same'; state.setup.foff = [];
  let html = renderSetup();
  assert.match(html, /<b>Same phone<\/b>/);
  assert.match(html, /data-act="lside" data-side="X"[^]*data-act="lside" data-side="O"[^]*data-act="lside" data-side="random"/, 'player 1: X, O or Random');
  assert.match(html, /data-ln="n1"[^]*data-ln="n2"/, 'the two names');
  assert.doesNotMatch(html, /data-act="clock"|Timer|Minutes/, 'no clock: it is on one phone');
  assert.match(html, /class="back" data-act="human-go"/, 'back to Play Human');
  assert.match(html, /<button class="primary" data-act="start">Start match<\/button>/, 'Start, with the whole set on');
  const VT = setupTypes();
  assert.ok(VT.length >= 9 && NO_SAME_PHONE.every(t => !VT.includes(t)), 'never a game with hidden hands on one phone');
  state.setup.foff = VT.slice(8);                                   // eight left on: under the minimum
  html = renderSetup();
  assert.match(html, /data-act="start" disabled>Start match/, 'Start disabled under 9');
  assert.match(html, /<small class="warn" role="status">Pick at least 9<\/small>/, 'said in the reserved line');
  state.setup.foff = VT.slice(9);
  assert.doesNotMatch(renderSetup(), /data-act="start" disabled|Pick at least/, 'nine: Start');
  // Play Computer's checklist is apart from the friend set
  state.setup.games = Object.fromEntries(E.TYPES.map(t => [t, t === 'ttt'])); state.setup.vs = 'cpu';
  assert.doesNotMatch(renderSetup(), /data-act="start" disabled|Pick at least/, 'Play Computer: one game is enough, its own checklist');
});
test("hosting: the host is Player 1 and the friend Player 2, X and O drawn when the match starts: no side to pick", () => {
  Object.assign(state, board(), { screen: 'setup', online: { role: 'host', code: 'ABCDE', me: 'X', joined: false } });
  state.setup.names = { X: 'Hosty', O: 'O' };
  acct.profile = { username: 'hosty_k' }; acct.user = { uid: 'h' };
  const html = renderSetup();
  assert.match(html, /<span>Player 1 · you<\/span><div class="namebox">hosty_k<\/div>/, 'the host plays under their username');
  assert.doesNotMatch(html, /data-p=|placeholder="Your name"/, 'no name field to edit');
  assert.match(html, /<span>Player 2 · friend<\/span>/);
  assert.doesNotMatch(html, /data-act="side"|You play|X player|O player|goes first/);
  assert.doesNotMatch(html, /data-act="clock"|data-act="adv"|data-act="start"/, 'no options and no Start: the match starts as the friend joins');
  assert.match(html, /<b>Live<\/b> 5 minutes each, \+5 s a move · starts when your friend joins/);
  state.online.roomKind = 'daily';
  assert.match(renderSetup(), /<b>Daily<\/b> 48 hours a move/);
  assert.match(html, /data-act="share">Share invite<\/button><button class="btn" data-act="copy-invite">Copy invite<\/button>/, 'Share invite and Copy invite');
  // the friend's join screen, seated: Player 1 the host, Player 2 them, the sides drawn; no mode
  state.online = { role: 'guest', code: 'ABCDE', me: 'O', joined: true };
  setRoom({ players: { X: { uid: 'h', name: 'Hosty' }, O: { uid: 'g', name: 'Gus' } }, setup: { games: { ttt: true }, timer: 60, hostPick: 'random' }, status: 'lobby' });
  const join = renderJoin();
  assert.match(join, /Joined <b>Hosty<\/b>'s game · starting…/);
  assert.doesNotMatch(join, /Player 1|Player 2|Sides|Timer|Mini-games|Mode|Super Chaos|You play/, 'the join screen: no options (the code carries them)');
  setRoom(null);
  // the join form: a logged-in player joins under their username (no name field); a guest types a name
  state.online = null;
  let form = renderJoin();
  assert.match(form, /You play as<\/span><div class="namebox">hosty_k/); assert.doesNotMatch(form, /id="jname"/); assert.match(form, /id="jcode"/);
  acct.profile = null; acct.user = null;
  form = renderJoin();
  assert.match(form, /id="jname"/, 'a guest enters a name'); assert.match(form, /id="jcode"/);
  // someone with no account is asked to log in or create an account first, playing as a guest the other choice (28 December 2026)
  assert.ok(form.indexOf('data-act="join-acct"') > 0 && form.indexOf('data-act="join-acct"') < form.indexOf('id="jname"'), 'Log in or create account comes first');
  assert.match(form, /<button class="primary jacct" data-act="join-acct">Log in or create account<\/button>/); assert.match(form, /<button class="btn jguest" data-act="join">Play as a guest<\/button>/);
  assert.doesNotMatch(form, /value="Friend"/, 'no name filled in for them');
});
test('the side reveal: "You are X" against the computer or online; on a shared phone, who is which; the computer waits for it', () => {
  Object.assign(state, board(), { screen: 'board', online: null });
  MM.showSides({ X: { name: 'Ann' }, O: { name: 'Computer' } }, 'X');
  let html = renderIntro();
  assert.match(html, /<h2 class="vstitle">You are X<\/h2>/); assert.match(html, /<i>You<\/i>/); assert.match(html, /You go first/);
  assert.doesNotMatch(html, /<small>\d+-\d+-\d+<\/small>/, 'no record outside Find Match');
  MM.showSides({ X: { name: 'Ann' }, O: { name: 'Bo' } }, 'O');
  assert.match(renderIntro(), /You are O[^]*Ann goes first/);
  MM.showSides({ X: { name: 'Ann' }, O: { name: 'Bo' } }, null);
  html = renderIntro();
  assert.match(html, /Ann is X · Bo is O/); assert.doesNotMatch(html, /<i>You<\/i>/);
  let closed = 0; MM.onIntroClosed(() => { closed++; });
  MM.closeIntro();
  assert.equal(MM.mmIntro, null); assert.equal(closed, 1, 'its close lets the computer move');
  assert.equal(renderIntro(), '');
  MM.onIntroClosed(null);
});
test('the invite: one text with the code and the full link, shared with no separate url field (iMessage drops the text when one comes)', async () => {
  const shared = [];
  const nav = globalThis.navigator, loc = globalThis.location;
  globalThis.location = { protocol: 'https:', origin: 'https://tictacchaos.com', pathname: '/' };
  globalThis.navigator = { share: async d => { shared.push(d); } };
  Object.assign(state, board(), { screen: 'setup', online: { role: 'host', code: 'ABCDE', me: 'X', joined: false } });
  await shareRoom();
  assert.equal(shared.length, 1); assert.deepEqual(Object.keys(shared[0]), ['text'], 'the text alone');
  assert.equal(shared[0].text, 'Join my Tic Tac Chaos game! Code: ABCDE https://tictacchaos.com/join/ABCDE');
  const copied = [];
  globalThis.navigator = { clipboard: { writeText: async t => { copied.push(t); } } };
  await copyInvite();
  assert.deepEqual(copied, [shared[0].text], 'Copy invite: the same text');
  globalThis.navigator = nav; globalThis.location = loc; state.online = null;
});
test('against the computer: no waiting band while it plays (its square lights up and its move replays)', () => {
  E.startCpu(Object.assign(state, board()), E.makeRng('band'), 'Ann');
  state.screen = 'board'; state.turn = state.cpu;
  assert.equal(waitBand(null).on, false, 'no band on the computer\'s turn');
  assert.doesNotMatch(waitBand(null).html, /is playing/);
});
