// Comic Chaos (December 2026; src/ui/comic.js, comic.css): the game's look.
//   tappable: a skewed panel (.pn) with a thick outline, a hard shadow and a caption tag, pressed it punches in;
//   information: flat (bubbles, captions, burst badges), never a .pn; selected: inverted to ink and yellow (.pn.on);
//   the main menu: a panel for each way to play with its tag and line, Find Match not shown while off;
//   every panel 44 px or more; the fonts embedded.
// Rendered in Node with the browser's names stubbed (no page needed).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  try { Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true }); } catch (e) { /* (kept) */ }
}
const require = createRequire(import.meta.url);
const E = require('../engine.js');
const { acct: ACCT } = await import('../../src/net/accounts.js');
const MM = await import('../../src/net/matchmaking.js');
const { renderMenu } = await import('../../src/ui/screens/menu.js');
(await import('../../src/ui/onboard.js')).obState.done = true;   // (a returning player's menu: the first visit's is tests/ui/onboard.test.mjs)
const { renderWin } = await import('../../src/ui/screens/win.js');
const { renderSetup: renderScreen, renderGameSheet } = await import('../../src/ui/screens/setup.js');
const renderSetup = () => renderScreen() + renderGameSheet();   // (the Mini-games sheet is drawn after the screen, outside its <main>: ui/render.js)
const { state } = await import('../../src/ui/app.js');
const { renderHowTo } = await import('../../src/ui/explainer.js');
const ROOT = new URL('../../', import.meta.url);
const CSS = fs.readFileSync(new URL('src/ui/comic.css', ROOT), 'utf8');
const board = () => E.newMatch(E.makeRng('cc'), { games: ['ttt'] });
export const panels = html => [...html.matchAll(/<button class="pn ([^"]*)" data-act="([^"]+)"/g)].map(m => ({ cls: m[1], act: m[2] }));

test('the stylesheet and the two faces are the page\'s', () => {
  const page = fs.readFileSync(new URL('index.html', ROOT), 'utf8');
  assert.ok(page.indexOf('src/ui/comic.css') > page.indexOf('src/ui/styles.css'));
  const fonts = fs.readFileSync(new URL('src/ui/fonts.css', ROOT), 'utf8');
  for (const f of ["font-family: 'Bangers'", "font-family: 'Comic Neue'"]) assert.ok(fonts.includes(f), f);
  assert.match(fonts, /Open Font License/);
});

test('the main menu: New game\'s three tiles as panels, then the small tiles; Settings a top-row button; My games a flat box of rows', async () => {
  Object.assign(state, board(), { screen: 'menu', online: null, stats: null });
  const html = renderMenu();
  assert.match(html, /<main class="scr menu cc loud hub">/);
  for (const [act, b] of [['cpu-go', 'Computer'], ['human-go', 'Friend']]) assert.match(html, new RegExp(`class="pn [^"]*mtile[^"]*" data-act="${act}"[^>]*><svg[^]*?</svg><b>${b}</b></button>`), b);
  assert.deepEqual(panels(html).map(p => p.act).filter(a => a !== 'rand-go'), ['cpu-go', 'human-go', 'lineup', 'howto']);
  assert.match(html, /<button class="btn mset" data-act="settings"/, 'Settings: the top row');
  assert.doesNotMatch(html, /class="mghub"/, 'nothing going: no My games');
});

test('tappable panels are 44 px or more, skewed, shadowed and press in; information never takes the panel\'s look', () => {
  const rule = sel => { const m = new RegExp(sel.replace(/[.()[\]]/g, '\\$&') + ' \\{([^}]*)\\}').exec(CSS); return m ? m[1] : ''; };
  const pn = rule('.cc .pn');
  assert.match(pn, /min-height: 44px/); assert.match(pn, /min-width: 44px/); assert.match(pn, /skew\(var\(--cc-skew\)\)/); assert.match(pn, /box-shadow: 6px 6px 0/);
  assert.match(rule('.cc .pn:active:not(:disabled)'), /translate\(4px, 4px\)/);
  assert.match(rule('.cc .soon'), /height: 44px/);
  for (const sel of ['.cc .bub', '.cc .cap', '.cc .soon']) { const r = rule(sel); assert.ok(r, sel); assert.doesNotMatch(r, /box-shadow|skew/, `${sel}: flat`); }
  assert.match(CSS, /\.cc \.pn\.on[^{]*\{[^}]*background: var\(--ink\); color: var\(--o\)/, 'selected: ink and yellow');
});

test('no display type under 16 px in the comic stylesheet', () => {
  for (const m of CSS.matchAll(/font: 400 (?:clamp\((\d+)px[^)]*\)|(\d+)px)[^;]*'Bangers'/g)) assert.ok(Number(m[1] || m[2]) >= 16, m[0]);
});

test('the results: Rematch the one big panel, then Board and Share as small panels, home a small icon at the top left; the facts as burst badges; the celebration', () => {
  Object.assign(state, board(), { screen: 'win', online: null, cpu: 'O', winner: 'X', winLine: [0, 4, 8], winReason: 'line' });
  for (const i of [0, 4, 8]) state.squares[i].owner = 'X';
  state.squares[2].owner = 'O';
  const html = renderWin();
  assert.match(html, /<main class="scr win-scr cc loud win">/);
  assert.deepEqual(panels(html).map(p => p.act), ['menu', 'rematch', 'review', 'share-result', 'share-story'], 'home in the corner, Rematch, then the small panels');
  assert.match(html, /<button class="pn w endhome" data-act="menu" aria-label="Main menu"/, 'home: an icon alone, named for a screen reader');
  assert.match(html, /class="pn y big" data-act="rematch"[^>]*><i class="ptag"[^>]*>again\?<\/i><b>Rematch!<\/b>/);
  assert.match(html, /<div class="facts"><span class="bbadge w fsq"[^>]*><span>3 squares to 1<\/span><\/span>/);
  assert.doesNotMatch(html, /Three in a row/, 'no "Three in a row" bubble: the board shows the line');
  assert.match(html, /<div class="cel win"/, 'the confetti'); assert.match(html, /class="ccrays"/, 'the rays');
  assert.doesNotMatch(html, /class="[^"]*\bsq\b/, 'no board-tile class on the results');
  state.winReason = 'resign'; state.cpu = 'X'; state.winner = 'O';
  assert.match(renderWin(), /resigned/, 'a computer\'s name stays markup, never escaped twice');
  assert.doesNotMatch(renderWin(), /&lt;svg/);
});

test('Play Computer: the real X and O on a VS card, one selected style (ink and yellow), Start the one big panel', () => {
  Object.assign(state, board(), { screen: 'setup', online: null });
  state.setup.vs = 'cpu'; state.setup.vsCpu = null;
  for (const t of E.TYPES) state.setup.games[t] = true;
  let html = renderSetup();
  assert.match(html, /<main class="scr setup cc calm cpuset">/);
  assert.match(html, /class="vsface rflip"[^>]*><svg class="pc pX"[^]*?<svg class="pc pO"/, 'Random: both characters, taking turns');
  assert.equal((html.match(/class="pn opt on/g) || []).length, 2, 'one chosen side, one chosen level');
  assert.match(html, /class="pn opt on[^"]*" data-act="cside" data-side="random" aria-pressed="true"/);
  assert.match(html, /class="pn opt on[^"]*" data-act="clevel" data-v="normal" aria-pressed="true"/);
  assert.match(html, /class="pn y big m-start" data-act="start"[^>]*><i class="ptag"[^>]*>go!<\/i><b>Start!<\/b>/);
  state.setup.vsCpu.pick = 'O';
  html = renderSetup();
  assert.match(html, /<div class="vsme"><span class="vsface"><svg class="pc pO"[^]*?<b>You<\/b>/, 'your side: O');
  assert.match(html, /<span class="vsv"[^>]*>[^]*?<\/span><div class="vsme"><span class="vsface"><svg class="pc pX"/, 'the computer: X');
  state.setup.vs = 'same';
});

test('the sound family: a blip for a panel, a pip-pip for an option, a zip going back, the bam for the one big action', async () => {
  const { comicSound, SFX } = await import('../../src/audio/sound.js');
  const el = (...cls) => ({ classList: { contains: c => cls.includes(c) } });
  for (const act of ['start', 'rematch', 'find-again', 'practice', 'test-again']) assert.equal(comicSound(el(), act), 'ccBam', act);
  assert.equal(comicSound(el('back'), 'menu'), 'ccBack');
  assert.equal(comicSound(el(), 'practice-back'), 'ccBack');
  assert.equal(comicSound(el('opt'), 'cside'), 'ccPick');
  assert.equal(comicSound(el(), 'adv'), 'ccPick');
  assert.equal(comicSound(el(), 'cpu-go'), 'ccBlip');
  const doc = fs.readFileSync(new URL('SOUNDS.md', ROOT), 'utf8');
  for (const n of ['ccBlip', 'ccPick', 'ccBack', 'ccBam']) { assert.ok(SFX[n], n); assert.ok(doc.includes('`' + n + '`'), `${n} in SOUNDS.md`); }
  for (const n of ['paperSlap', 'pencilTick', 'peel', 'startSting']) assert.ok(!SFX[n] && !doc.includes('`' + n + '`'), `${n}: gone with the Sticker book`);
});

test('How to Play: the three rules as drawn comic panels (flat), then every mini-game as a tappable tile', () => {
  Object.assign(state, board(), { screen: 'howto', online: null });
  const html = renderHowTo();
  assert.match(html, /<main class="scr setup howto-scr cc calm">/);
  const figs = [...html.matchAll(/<figure class="cpanel [^"]*"[^>]*>([^]*?)<\/figure>/g)];
  assert.equal(figs.length, 3, 'three panels');
  figs.forEach((f, i) => { assert.match(f[1], new RegExp(`<figcaption class="cap">${i + 1}</figcaption>`)); assert.doesNotMatch(f[1], /<button|data-act/, 'a panel is information: nothing to tap'); });
  assert.match(figs[2][1], /Three squares in a row wins the match/);
  const tiles = panels(html).filter(p => p.act === 'explain');
  assert.ok(tiles.length >= 10 && tiles.every(p => /\bgt\b/.test(p.cls)), 'every game a tile');
  assert.match(html, /<div class="games howlist"><button class="pn gt w" data-act="explain" data-t="[a-z0-9]+"[^>]*><i class="gic g-(brain|luck|skill)" aria-hidden="true"><svg/, 'the icon in its disc');
  const names = [...html.matchAll(/<button class="pn gt w" data-act="explain" data-t="[a-z0-9]+"[^>]*>.*?<b>(.*?)<\/b>/g)].map(m => m[1].replace(/<wbr>/g, ''));
  assert.ok(names.length >= 10, 'the names were read');
  assert.deepEqual(names, names.slice().sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })), 'the games listed alphabetically');
  const rule = /\.cc \.cpanel \{([^}]*)\}/.exec(CSS)[1];
  assert.doesNotMatch(rule, /box-shadow|skew/, 'the panels are flat');
});

test('screen changes: a burst wipe into a match and into its results, a panel slide between the menus\' screens (back to one come through before), none where the zoom plays', async () => {
  const { swapKind } = await import('../../src/ui/fx.js');
  assert.deepEqual(swapKind('setup:null', 'board:null'), { kind: 'wipe' });
  assert.deepEqual(swapKind('board:null', 'win:null'), { kind: 'wipe' });
  assert.deepEqual(swapKind('mini:4', 'win:null'), { kind: 'wipe' });
  assert.deepEqual(swapKind('menu:null', 'howto:null'), { kind: 'slide', back: false });
  assert.deepEqual(swapKind('howto:null', 'menu:null'), { kind: 'slide', back: true });
  assert.equal(swapKind('board:null', 'mini:4'), null, 'the zoom');
  assert.equal(swapKind('mini:4', 'board:null'), null);
  assert.deepEqual(swapKind('win:null', 'board:null'), { kind: 'wipe' }, 'a rematch');
  assert.equal(swapKind('win:null', 'review:null'), null, 'the finished board\'s review');
  assert.equal(swapKind('menu:null', 'menu:null'), null, 'the same screen');
});

test('a mini-game\'s icon in the menus: in a white disc tinted by its kind, in the checklists and the explainer too', async () => {
  const { gameIcon } = await import('../../src/ui/art.js');
  assert.match(gameIcon('pig'), /^<i class="gic g-luck" aria-hidden="true"><svg/);
  assert.match(gameIcon('ttt'), /^<i class="gic g-brain"/);
  Object.assign(state, board(), { screen: 'setup', online: null });
  state.setup.vs = 'cpu'; state.setup.vsCpu = null;
  const { setAdvOpen } = await import('../../src/ui/app.js');
  setAdvOpen(true);
  for (const t of E.TYPES) state.setup.games[t] = true;
  const html = renderSetup();
  setAdvOpen(false);
  assert.match(html, /<input type="checkbox" data-t="[a-z0-9]+" checked><i class="gic g-\w+"/, 'the checklist');
  assert.match(CSS, /\.gic > svg \{[^}]*stroke-width: 3px/, 'chunky');
  state.setup.vs = 'same';
});

test('the remaining screens are Comic Chaos (calm); their dialogs and cards are flat, their buttons panels; no inner class takes a panel\'s look', async () => {
  const { renderJoin } = await import('../../src/ui/screens/online.js');
  const { renderFriend } = await import('../../src/ui/screens/social.js');
  const { renderSettings } = await import('../../src/ui/settings.js');
  Object.assign(state, board(), { screen: 'friend', online: null });
  const fr = renderFriend();
  assert.match(fr, /<main class="scr setup friend-scr cc calm">/);
  assert.deepEqual(panels(fr).map(p => p.act), ['so-login'], 'Log in (to find friends) as a panel');
  const { renderHuman } = await import('../../src/ui/screens/social.js');
  MM.setFindOn(true); MM.setFindAdminOnly(false);
  const hu = renderHuman();
  MM.setFindAdminOnly(true);
  assert.match(hu, /<main class="scr setup human-scr cc calm">/);
  assert.deepEqual(panels(hu).map(p => p.act), ['friend-go', 'same-go', 'join'], 'Play a friend: Challenge a friend, Same phone, then the code box\'s Join as panels');
  assert.match(renderJoin(), /<main class="scr setup cc calm join-scr">/);
  assert.match(renderSettings(), /<main class="scr setup settings-scr cc calm">/);
  const { settingsBody } = await import('../../src/ui/settings.js');
  assert.match(renderSettings(), /data-act="news-history"[\s\S]*<div class="sethelp"><button class="setquiet" type="button" data-act="set-report">Report a problem<\/button><a class="setquiet" href="mailto:tictacchaos@gmail\.com\?subject=[^"]*"[^>]*>Contact support<\/a><\/div><\/div>/, 'Settings ends with quiet report and email actions');
  assert.doesNotMatch(settingsBody(), /set-report/, 'the in-game Settings step: its menu has Report a problem already');
  assert.match(settingsBody(), /mailto:tictacchaos@gmail\.com/, 'Contact support in the in-game Settings too');
  assert.match(settingsBody({ report: true, reportAct: 'pause-report' }), /class="setquiet" type="button" data-act="pause-report">Report a problem</);
  state.setup.vs = 'same';
  assert.match(renderSetup(), /<main class="scr setup cc calm sameset">/, 'Same phone (restored): its own calm screen');
  assert.match(CSS, /\.cc \.sameset \.slot \.field input \{ background: transparent; \}/, 'Same phone: each player\'s box one solid colour, the name field included');
  const rule = sel => { const m = new RegExp(sel.replace(/[.()[\]]/g, '\\$&') + '[^{]*\\{([^}]*)\\}').exec(CSS); return m ? m[1] : ''; };
  assert.match(rule('.flash.pause .card, .excard'), /box-shadow: none/, 'a dialog\'s card: flat');
  assert.match(CSS, /\n\.cc \.pcard \{[^}]*box-shadow: none/, 'a stats card: flat');
  const prof = fs.readFileSync(new URL('src/ui/screens/profile.js', ROOT), 'utf8');
  assert.doesNotMatch(prof, /class="(pk|pn)"/, 'never .pn (a panel) or .pk (a setting\'s pick) inside a row');
});

test('Find Match (searching, found) and the account screens in Comic Chaos: a VS card and bubbles as information, the actions as panels; the Google button keeps its own look; the screen titles never clipped; no Speed offer after a match', async () => {
  const { renderFind } = await import('../../src/ui/screens/find.js');
  const { renderLogin, renderUsername } = await import('../../src/ui/screens/account.js');
  ACCT.profile = { username: 'Bartholomew_Longname', wins: 3, losses: 2, draws: 0 }; ACCT.user = null;
  MM.search.on = true; MM.search.found = false; MM.search.since = Date.now();
  let html = renderFind();
  assert.match(html, /<main class="scr setup acct-scr find-scr cc calm">/);
  assert.match(html, /class="fmcard"[\s\S]*Bartholomew_Longname[\s\S]*class="fmface fmq"/, 'this player against a rival still to come');
  assert.match(html, /<h2>Searching…<\/h2>/); assert.match(html, /class="cap fmclock"/);
  assert.deepEqual(panels(html).map(p => p.act), ['search-cancel']);
  MM.search.found = true; html = renderFind();
  assert.match(html, /class="fmcard found"/); assert.match(html, /class="bbadge y fmbang"[^>]*><span>Match found!<\/span>/);
  assert.equal(panels(html).length, 0, 'nothing to tap while the match loads');
  MM.search.on = false; MM.search.found = false;
  ACCT.profile = null;
  for (const [name, h] of [['login', renderLogin()], ['username', renderUsername()]]) {
    assert.match(h, /login-scr cc calm">/, name); assert.match(h, /class="acchead"[^>]*>.*?<span class="bub/, `${name}: a bubble says what it is for`);
  }
  assert.match(renderLogin(), /<button class="sso google"/, 'the Google button: its own guidelines\' look, never a panel');
  assert.match(CSS, /main\.scr\.cc:not\(\.mini\) > \.bar \{ height: auto; min-height: var\(--bar\);/, 'the title bar grows with its title');
  assert.match(CSS, /main\.scr\.cc:not\(\.mini\) > \.bar \.ttl > b \{ line-height: 1\.18;[^}]*overflow: visible;/, 'the title\'s line tall enough for its letters, nothing clipped');
  Object.assign(state, board(), { screen: 'win', winner: 'X', winReason: 'line', online: null });
  assert.doesNotMatch(renderWin(), /Too slow|speed-try|Try Speed/);
});
