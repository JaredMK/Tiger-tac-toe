// The admin dashboard's script (admin.html loads it: a file of its own, so the page's Content-Security-Policy needs no inline script).
'use strict';
const FIREBASE_VERSION = '11.10.0';
const FIREBASE_CONFIG = window.TTC_ENV.config;   // production or staging, by the page's address (src/env.js)
const STAGING = window.TTC_ENV.staging;
const MODES = [['local', 'Two players'], ['cpu', 'vs Computer'], ['chaos', 'Super Chaos'], ['cvc', 'Computer vs Computer (old)'], ['friend', 'Friend code'], ['match', 'Find Match'], ['bot', 'Find Match vs a bot'], ['casual', 'Casual (old)'], ['ranked', 'Ranked (old)']];
const MODE_COLORS = { local: 'var(--o)', cpu: 'var(--sky)', chaos: '#d9622b', cvc: 'var(--stone)', friend: 'var(--plum)', match: 'var(--green)', bot: '#2f7f6f', casual: '#8fbf7a', ranked: 'var(--x)' };
const GAMES = { ttt: 'Tic-tac-toe', palette: 'Palette Duel', longshot: 'Long Shot', bunch: 'Bunch Pop', rollfour: 'Roll Four', tripleup: 'Triple Up', thinice: 'Thin Ice', plank: 'Tippy Plank', ringking: 'King of the Ring', pipes: 'Water Works', knockout: 'Knockout', abctac: 'ABC Tac Toe', tallorder: 'Tall Order', balloon: 'Balloon Launch', c4: 'Four in a Row', bs: 'Sea Battle', wordle: 'Five Letters', hangman: 'Hangman', hex: 'Hex', hilo: 'Higher/Lower', snakes: 'Snakes and Ladders', memory: 'Find the Pair', candy: 'Candy Race', bump: 'Bump', coins: 'Coin Flip', pig: 'Risky Rolls', hunt: 'Treasure Hunt', mastermind: 'Codebreaker', bj: '21', bus: 'Ride the Bus', rl: 'Little Wheel', bullseye: 'Bullseye', echo: 'Echo', plinko: 'Peg Drop', pong: 'Cup Pong', trivia: 'Trivia', oddone: 'Odd One Out', dash: 'Dash', lane: 'Lane Rush', golf: 'Mini Golf', pool: 'Pool', bowling: 'Bowling', craps: 'Krabs', takeover: 'Takeover', flood: 'Flood', seating: 'Seating', districts: 'Districts', shelves: 'Shelves', roads: 'Roads', flap: 'Flap', chopper: 'Chopper', patterns: 'Patterns', wheels: 'Risky Spins', apple: 'Apple Pick', sniff: 'Sniff', clash: 'Standoff Grid', headcount: 'Headcount', flash: 'Flash', snapshot: 'Snapshot', shell: 'Shell Game', skyhop: 'Sky Hop', scoop: 'Scoop Stack', pinball: 'Pinball', muncher: 'Muncher', swarm: 'Star Swarm', bricks: 'Brick Break', snake: 'Snake', dominoes: 'Dominoes', war: 'War', shut: 'Shut the Box', combo: 'Dice Combo', bglite: 'Backgammon Lite', scc: 'Ship, Captain & Crew', rps: 'Rock Paper Scissors', poker: 'Poker Hands', t31: 'Thirty-One', rummy: 'Rummy Lite', claw: 'Claw Machine', duck: 'Hook-a-Duck', pusher: 'Coin Pusher', wtiles: 'Word Tiles', scratch: 'Scratch & Match', bingo: 'Bingo', piggy: 'Pig', bridge: 'Glass Bridge', reels: 'Fruit Reels', homer: 'Home Run Heroes', stopwatch: 'Stop Watch', pageturn: 'Page Turner', redlight: 'Red Light Green Light', minusone: 'Minus One', treasure: 'Treasure Keys', chase: 'Chase Around', safetynet: 'Safety Net', crocbite: 'Croc Bite', fullhouse: 'Full House', tippytray: 'Tippy Tray', rampup: 'Ramp Up', lumberjack: 'Lumberjack', leftover: 'Leftover Pizza', patiojob: 'Patio Job', marchband: 'Marching Band', birdsong: 'Bird Song', strail: 'Stack Trail', pizza: 'Pizza Chef', geopin: 'Drop a Pin', squads: 'Squad Up', beams: 'Beam Down', maze: 'Maze Runner', split: 'Shape Split', faces: 'Mystery Face', mahjong: 'Mahjong', pegs: 'Peg Jump Race', twist: 'Twist Four', mancala: 'Mancala Race', walls: 'Wall Race', target: 'Target Practice', heads: 'Heads or Tails', proll: 'Point Roll', marble: 'Marble Toss', shuffle: 'Shuffleboard', toss: 'Bin Shot', cricket: 'Darts Cricket', slice: 'Fruit Slice', rhythm: 'Rhythm Tap', rally: 'Road Race', blocks: 'Block Drop', numbers: 'Number Shuffle', trail: 'Trail Race', keydrop: 'Key Drop', pint: 'Split It', gems: 'Gem Swap', castle: 'Castle Smash', tanks: 'Tank Duel', jigsaw: 'Puzzle Build', hive: 'Letter Hive', barrel: 'Barrel Launch', doors: 'Door Drop', 'hot-potato': 'Hot Potato', 'hibachi-chef': 'Hibachi Chef', moles: 'Mole Bonk', reversi: 'Reversi', paintball: 'Paintball', timeline: 'History Line', roadhop: 'Road Hop', coinrace: 'Coin Flip Race', colorwars: 'Color Wars', blox: 'Blocks', gumball: 'Gumball Guess', mtiles: 'Merge Tiles', paintmix: 'Paint Mix', fmerge: 'Fruit Merge', hippo: 'Hippo Gobble', shark: 'Shark Snack', psoccer: 'Pool Soccer', mpaint: 'Maze Paint', frenzy: 'Fish Frenzy', topcup: 'Top Cup' };   // the games in the pool (Hexapawn and the Dice race are gone; their numbers stay in the database)
const app = document.getElementById('app');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let BAL = null;                                                            // src/admin/balance.js: a game's version card (its saves)
let P = null, PS = null;                                                   // src/admin/pages.js (the pages, the metrics layer P.X, the table P.T); src/ui/pstats.js (an account's own record)
let fb = null, user = null, flagged = null, view = { status: 'loading', error: '' };
let ctl = { config: {}, secretsSet: {}, bots: {}, botStats: {}, alertLog: [], alertStats: {} }, testResult = null, keyMsg = '';
const CHAT_EMOJI_PATH = 'config/chatEmojis';
const CHAT_EMOJI_CATALOG = 'config/chatEmojiCatalog';
let CHAT = null, chatEmojiEditor = {};
// The defaults the server uses for anything not set (functions/bots.js).
const DEF = { lb: { cap: 0 }, premium: { early: false }, bots: { enabled: false, waitMin: 40, waitMax: 70, countInRecords: true, level: 'normal' }, alerts: { enabled: false, sms: false, email: true, phone: '', to: '', after: 5, cooldownMin: 30, gapMin: 3, dailyCap: 20 } };
const cfgGet = (sec, k) => { const v = ((ctl.config || {})[sec] || {})[k]; return v === undefined || v === null || v === '' ? DEF[sec][k] : v; };
// ---------- the dashboard's data and its one set of filters (December 2026) ----------
// Everything the pages count is read once as rows (raw: matches mfacts/, Find Match searches finds/, devices/ and devlog/,
// users/, reports/, the match logs' index) and joined into the model (src/admin/metrics.js build); a page asks its numbers
// of the model under the filters (scope). The filters are the same on every page and kept in this browser.
let raw = null, model = null, accts = null, templates = null;
let devmeta = {}, ownerToken = null, devEdit = null, devMsg = '';
let past = {};                                                              // the past online matches' two moves down, read from their logs: { downs, note, busy }
let mlEvents = {};                                                          // the match logs read so far (matchLogs/{key})
const FILTER_KEY = 'ttc.admin.filters';
let filters = (() => { try { return JSON.parse(localStorage.getItem(FILTER_KEY) || '{}') || {}; } catch (e) { return {}; } })();
const tstates = new Map(), drills = new Map();                             // each table's state (sort, search, filters); the row sets a number's link opens
let scopeNow = null;                                                        // the model under the filters, kept until either changes
function rebuild() { model = P && raw ? P.X.build(raw, Date.now()) : null; scopeNow = null; }
function scopeOf() { if (!scopeNow && model) { filters = P.X.normFilters(filters); scopeNow = P.X.scope(model, filters); } return scopeNow; }
function setFilter(k, v) {
  filters = Object.assign({}, filters, { [k]: v });
  if (P) filters = P.X.normFilters(filters);
  try { localStorage.setItem(FILTER_KEY, JSON.stringify(filters)); } catch (e) { /* this visit only */ }
  scopeNow = null;
  if (k === 'mine' && route()[0] === 'votes') rateDraw(); else render();   // (Schedule & votes: the ratings alone, so an unsaved vote's picks stay)
}
const tstate = (id, def) => { if (!tstates.has(id)) tstates.set(id, P.T.newState(def)); return tstates.get(id); };
let playerReports = {};                                    // playerReports/{id}: a player reported by another (functions/index.js reportPlayer), the latest 500
const ctxOf = () => ({ S: scopeOf(), names: GAMES, released: isReleased, versions: ctl.versions || {}, ts: tstate, drills, logs: mlEvents, past, devEdit, devMsg, PS, accounts: accts, playerReports, alertLog: ctl.alertLog || [], alertStats: ctl.alertStats || {} });
const META_KEY = /^[0-9a-f]{6,20}$/;
const metaKey = v => { const k = String(v == null ? '' : v).trim().toLowerCase().replace(/[^0-9a-f]/g, ''); return META_KEY.test(k) ? k : null; };

// ---------- small helpers ----------
const n = v => (Number.isFinite(v) ? v : 0);
const ratio = (a, b) => (b ? a / b : null);
const pct = v => (v == null ? '–' : `${Math.round(v * 100)}%`);
const num = (v, d = 1) => (v == null ? '–' : (Math.round(v * 10 ** d) / 10 ** d).toLocaleString());
const pad = x => String(x).padStart(2, '0');

// ---------- the page ----------
function render() { draw(); foldNotes(); showNote(); if (ENVS && env.data) envSync(); }
// A card's long explanations folded under one "How this works" at its foot, so its controls are what is seen; left open
// where it was opened (a card by its heading).
const notesOpen = new Set();
function foldNotes() {
  if (!app.firstElementChild) return;
  for (const card of app.querySelectorAll('.page .card.ctl')) {
    const long = [...card.children].filter(x => x.matches('p.note') && x.textContent.length > 140 && !x.textContent.includes('Now: '));
    if (!long.length) continue;
    const d = document.createElement('details'), key = (card.querySelector('h2, h3') || card).textContent;
    d.className = 'how'; d.open = notesOpen.has(key);
    d.innerHTML = '<summary>How this works</summary>'; d.append(...long); card.append(d);
    d.addEventListener('toggle', () => (d.open ? notesOpen.add(key) : notesOpen.delete(key)));
  }
}
function draw() {
  const [where, sub, historyTab] = route(), historyPage = where === 'votes' && sub === 'lineup';
  const ballotPage = historyPage && historyTab === 'ballots';
  if (vt.active && (view.status !== 'ready' || where !== 'votes' || historyPage)) vtStop();
  if (lh.load && (view.status !== 'ready' || !historyPage)) lhStop();
  if (view.status === 'loading') { app.innerHTML = '<div class="card msg"><h1>Tic Tac Chaos Stats</h1><p>Loading…</p></div>'; return; }
  if (view.status === 'signin') {
    app.innerHTML = `<div class="card msg"><h1>Tic Tac Chaos Stats</h1><p>For the game's admin only. Log in with your game account.</p>
      <div class="signin"><button class="btn go" data-act="google">Continue with Google</button>
      <input id="em" type="email" placeholder="Email" autocomplete="email"><input id="pw" type="password" placeholder="Password" autocomplete="current-password">
      <button class="btn" data-act="email">Log in with email</button>${view.error ? `<div class="err" role="alert">${esc(view.error)}</div>` : ''}</div></div>`;
    return;
  }
  if (view.status === 'denied') {
    app.innerHTML = `<div class="card msg"><h1>Not for this account</h1><p>This page is for the game's admin only. ${view.error ? esc(view.error) : ''}</p><button class="btn" data-act="signout">Sign out</button></div>`;
    return;
  }
  if (!P || !model) { app.innerHTML = '<div class="card msg"><h1>Tic Tac Chaos Admin</h1><p>Loading…</p></div>'; if (!P) loadMetas().then(() => { rebuild(); render(); }).catch(() => {}); return; }
  const ctx = ctxOf();
  const game = where === 'games' && sub && GAMES[sub];
  const pages = {
    overview: () => P.overview(ctx),
    players: () => (sub ? P.profile(ctx, decodeURIComponent(sub)) : P.players(ctx) + flaggedCard()),
    matches: () => (sub ? P.match(ctx, decodeURIComponent(sub)) : P.matches(ctx)),
    games: () => (game ? withJump(gamePage(sub) + P.gameStats(ctx, sub)) : gamesIndex()),
    gamestats: () => P.filterBar(ctx, { version: true, quality: true }) + P.gamesQuality(ctx) + P.gamesCompare(ctx),
    growth: () => P.growth(ctx),
    health: () => P.health(ctx),
    ...CONTROL_PAGES,
    envs: () => envsView(),
    votes: () => historyPage ? lineupHistoryView(ballotPage) : upcomingCard() + retireCard() + votesView(),
    text: () => textView(),
    drill: () => P.drill(ctx, location.hash.replace(/^#\/?drill\//, '')),
  };
  const title = game ? `${gameIcon(sub)}${esc(GAMES[sub])}` : ballotPage ? 'Ballot history' : historyPage ? 'Lineup history' : where === 'players' && sub ? 'Player' : where === 'matches' && sub ? 'Match' : where === 'drill' ? 'The rows behind a number' : (NAV.find(x => x[0] === where) || NAV[0])[1];
  const back = game ? ['#games', 'All games'] : historyPage ? ['#votes', 'Schedule & votes'] : where === 'players' && sub ? ['#players', 'Players'] : where === 'matches' && sub ? ['#matches', 'Matches'] : where === 'drill' ? ['back', 'Back'] : null;
  const nav = `<nav class="nav" id="adminNav" aria-label="Sections">${NAV_GROUPS.map(([g, list]) => `<h3>${g}</h3><div class="navg">${list.map(([k, l]) => `<a href="#${k}"${k === where ? ' aria-current="page"' : ''}>${l}</a>`).join('')}</div>`).join('')}
    <div class="navfoot"><span class="who">${esc(user.email || 'admin')}</span><button class="btn sm" data-act="signout">Sign out</button></div></nav>`;
  app.innerHTML = `<div class="top"><button class="btn sm navbtn" data-act="nav" aria-controls="adminNav" aria-expanded="${navOpen}">Menu</button><h1>Admin${STAGING ? ' <span class="badge adm">staging</span>' : ''}</h1><span id="srchSlot"></span><span class="sp"></span><button class="btn sm" data-act="refresh">Refresh</button></div>
    <div class="shell${navOpen ? ' navopen' : ''}">${nav}<div class="page"><div class="sechead">${back ? (back[0] === 'back' ? '<button class="btn back" data-act="goback">‹ Back</button>' : `<a class="btn back" href="${back[0]}" aria-label="Back to ${esc(back[1])}">‹ ${esc(back[1])}</a>`) : ''}<h2>${title}</h2></div>${(pages[where] || pages.overview)()}</div></div>`;
  srchPlace();
  if (where === 'matches' && sub) { const m = model.matches.find(x => x.id === decodeURIComponent(sub)); if (m && mlEvents[m.logKey] === undefined) mlLoad(m.logKey); }
}
// ---------- the sections (December 2026): one menu on every page, in four groups (a side menu; on a phone, behind the Menu
// button); a game's page is #games/<type>, a person #players/<id>, a match #matches/<id>, the rows behind a number
// #drill/<metric>. Numbers holds what is only read; the other three what is changed. ----------
const NAV_GROUPS = [
  ['Numbers', [['overview', 'Overview'], ['players', 'Players'], ['matches', 'Matches'], ['gamestats', 'Game stats'], ['growth', 'Growth'], ['health', 'Health']]],
  ['Games', [['games', 'All games'], ['votes', 'Schedule & votes'], ['text', 'Game text']]],
  ['Community', [['news', "What's new"], ['chat', 'Chat'], ['leaderboard', 'Leaderboard'], ['premium', 'Premium']]],
  ['Setup', [['rules', 'Match rules'], ['computer', 'Computer'], ['alerts', 'Alerts'], ['access', 'Access & devices'], ['envs', 'Staging vs production']]],
];
const NAV = NAV_GROUPS.flatMap(g => g[1]);
let navOpen = false;                                       // the menu on a phone
function setNav(on) {                                      // (in place: an edit on the page is never redrawn away)
  navOpen = on;
  const shell = app.querySelector('.shell'), b = app.querySelector('.navbtn');
  if (shell) shell.classList.toggle('navopen', on);
  if (b) b.setAttribute('aria-expanded', String(on));
  if (on) window.scrollTo(0, 0);
}
// A game's page is long: links to its cards at its top, those it has.
const GAME_CARDS = [['relCard', 'Release'], ['lineupCard', 'Lineup card'], ['modeCard', 'Mode'], ['tuneCard', 'Settings'], ['versionCard', 'Versions'], ['gameStats', 'Numbers']];
const withJump = html => `<nav class="jump" aria-label="On this page">${GAME_CARDS.filter(([id]) => html.includes(`id="${id}"`)).map(([id, l]) => `<a href="#${id}" data-jump="${id}">${l}</a>`).join('')}</nav>${html}`;
// ---------- the search box (December 2026, Jared's ask; the matching in src/admin/search.js): in the top bar on every
// section, "/" or Ctrl+K to it. It finds a section, a card or a control on any section, a game, any game's setting or words,
// a player or guest (username, nickname, device ID), or a match by its ID, and opens it at the thing found, lit for a moment.
// The box is one element kept across redraws (moved into each new top bar, its text and focus kept). ----------
let SRCH = null, srchIdx = null, srchFor = null, srchHits = [], srchAt = 0;
const srch = { box: null, inp: null, list: null };
function srchEl() {
  if (srch.box) return srch.box;
  const w = document.createElement('div');
  w.className = 'srch'; w.setAttribute('role', 'search');
  w.innerHTML = '<input id="srchIn" type="search" placeholder="Search everything" autocomplete="off" spellcheck="false" aria-label="Search the admin page" role="combobox" aria-autocomplete="list" aria-controls="srchList" aria-expanded="false"><div class="srchlist" id="srchList" role="listbox" hidden></div>';
  const inp = w.querySelector('input'), list = w.querySelector('.srchlist');
  Object.assign(srch, { box: w, inp, list });
  for (const ev of ['input', 'keydown', 'click', 'change', 'focusin', 'focusout']) w.addEventListener(ev, e => e.stopPropagation());   // (never the page's own handlers: an edit mark, a table's search)
  inp.addEventListener('input', srchRun);
  inp.addEventListener('focus', srchRun);
  inp.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== inp) srchShow(false); }, 120));
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (srchHits.length) { srchAt = (srchAt + (e.key === 'ArrowDown' ? 1 : -1) + srchHits.length) % srchHits.length; srchDraw(); } }
    else if (e.key === 'Enter') { e.preventDefault(); if (srchHits[srchAt]) srchGo(srchHits[srchAt]); }
    else if (e.key === 'Escape') { if (inp.value) { inp.value = ''; srchRun(); } else inp.blur(); }
  });
  list.addEventListener('mousedown', e => e.preventDefault());   // (the box keeps its focus while a result is tapped)
  list.addEventListener('click', e => { const o = e.target.closest('[data-srch]'); if (o && srchHits[+o.dataset.srch]) srchGo(srchHits[+o.dataset.srch]); });
  return w;
}
function srchPlace() {
  const slot = app.querySelector('#srchSlot'); if (!slot) return;
  const box = srchEl(), had = document.activeElement === srch.inp, at = srch.inp.selectionStart;
  slot.replaceWith(box);
  if (had) { srch.inp.focus({ preventScroll: true }); try { srch.inp.setSelectionRange(at, at); } catch (x) { /* (no caret) */ } }
}
// The entries: built when the box is used, again once the numbers or the settings were read again.
function srchHead(h) { const c = h.cloneNode(true); c.querySelectorAll('button, label, .badge, [data-tip], .tip, select, input').forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').replace(/\s*\?$/, '').trim(); }
const srchPages = ctx => [['overview', () => P.overview(ctx)], ['players', () => P.players(ctx) + flaggedCard()], ['matches', () => P.matches(ctx)], ['gamestats', () => P.gamesQuality(ctx) + P.gamesCompare(ctx)], ['growth', () => P.growth(ctx)], ['health', () => P.health(ctx)],
  ['votes', () => upcomingCard() + retireCard()], ...Object.entries(CONTROL_PAGES)];
// How to find a control again once its page is open: its id, else its first data attribute.
function srchSel(el) {
  if (el.id) return '#' + CSS.escape(el.id);
  const a = [...el.attributes].find(x => x.name.startsWith('data-'));
  return a ? `[${a.name}="${CSS.escape(a.value)}"]` : null;
}
// The controls in a drawn page, each by its label (a table's by its row and column).
function srchControls(div, h, page) {
  const out = [];
  for (const el of div.querySelectorAll('.card input, .card select, .card textarea')) {
    if (el.closest('.fbar, .tb') || el.type === 'radio') continue;
    const card = el.closest('.card'), lab = el.closest('label'), td = el.closest('td'), find = srchSel(el);
    if (!find) continue;
    let name = '';
    if (lab) { const c = lab.cloneNode(true); c.querySelectorAll('input, select, textarea, small, .set, .unset, .badge').forEach(x => x.remove()); name = c.textContent; }
    else if (td) { const tr = td.closest('tr'), th = td.closest('table').querySelectorAll('thead th')[td.cellIndex]; name = `${tr.cells[0].textContent}: ${th ? th.textContent : ''}`; }
    else name = el.getAttribute('aria-label') || '';
    name = name.replace(/\s+/g, ' ').trim();
    const head = card.querySelector('h2') ? srchHead(card.querySelector('h2')) : '';
    if (!name || SRCH.STATES.has(name.toLowerCase())) continue;   // (a switch that only says On: its card's heading finds it)
    out.push({ t: name, sub: head && head !== page ? `${page} › ${head}` : page, h, sel: find });
  }
  return out;
}
function srchCards() {
  const cards = [], controls = [], div = document.createElement('div');
  for (const [where, html] of srchPages(ctxOf())) {
    try { div.innerHTML = html(); } catch (e) { continue; }
    const page = (NAV.find(x => x[0] === where) || [])[1] || where;
    for (const h of div.querySelectorAll('h2, h3')) {
      const card = h.closest('.card'), head = srchHead(h); if (!head) continue;
      const top = card && h.tagName === 'H3' && card.querySelector('h2') ? srchHead(card.querySelector('h2')) : '';
      const text = h.tagName === 'H2' && card ? [...card.querySelectorAll('label > span, label > b, th, h3')].map(x => x.textContent).join(' ').slice(0, 600) : '';
      cards.push({ where, page, head, in: top || undefined, id: h.tagName === 'H2' && card && card.id ? card.id : undefined, text });
    }
    controls.push(...srchControls(div, '#' + where, page));
  }
  for (const t of Object.keys(GAMES)) {                    // (a game's own tuning card: its fields are not in its TUNE)
    const html = legacyCard(t); if (!html) continue;
    div.innerHTML = html;
    controls.push(...srchControls(div, '#games/' + t, GAMES[t]));
  }
  return { cards, controls };
}
// Every game's words (the Game text page), by what they say now.
function srchTexts() {
  return Object.keys(GAMES).filter(t => META[t]).flatMap(t => {
    const stored = txStored(t);
    return txFields(t).map(f => ({ t, k: f.k, name: GAMES[t], label: f.label, text: TX.fieldState(f, stored, txt.drafts[t]).now }));
  });
}
function srchPeople() {
  return [...model.people.values()].map(p => ({ id: p.id, name: p.name, guest: p.kind !== 'account', nick: p.username ? p.nick : '', ids: [p.uid, ...p.devices.map(d => d.h)].filter(Boolean).join(' ') }));
}
function srchMatches() {
  return model.matches.map(m => ({ id: m.id, day: m.day, room: m.room, key: m.logKey, who: m.who.map(w => (w.bot ? 'Computer' : (model.people.get(w.pid) || {}).name || '')).filter(Boolean).join(' v ') }));
}
async function srchIndex() {
  if (!SRCH) SRCH = await import('./src/admin/search.js');
  await txLoad();
  if (srchIdx && srchFor && srchFor[0] === model && srchFor[1] === ctl) return srchIdx;
  if (!P || !model) return [];
  const fields = [];
  for (const t of Object.keys(GAMES)) for (const f of tuneList(t)) fields.push({ t, k: f.k, label: f.label || f.k, group: f.group, name: GAMES[t] });
  srchIdx = SRCH.buildIndex({ nav: NAV, ...srchCards(), games: Object.entries(GAMES), fields, texts: srchTexts(), people: srchPeople(), matches: srchMatches() });
  srchFor = [model, ctl];
  return srchIdx;
}
async function srchRun() {
  const q = srch.inp.value;
  if (!q.trim()) { srchHits = []; srchShow(false); return; }
  const idx = await srchIndex();
  if (srch.inp.value !== q) return;   // (typed on meanwhile: its own run draws)
  srchHits = SRCH.find(idx, q, 20); srchAt = 0; srchDraw();
}
function srchShow(on) { srch.list.hidden = !on; srch.inp.setAttribute('aria-expanded', on ? 'true' : 'false'); }
function srchDraw() {
  srch.list.innerHTML = srchHits.length ? srchHits.map((e, i) => `<div class="srchopt${i === srchAt ? ' on' : ''}" role="option" id="srchO${i}" data-srch="${i}" aria-selected="${i === srchAt}"><b>${esc(e.t)}</b><small>${esc(e.sub)}</small></div>`).join('') : '<p class="srchnone">Nothing found</p>';
  srch.inp.setAttribute('aria-activedescendant', srchHits.length ? 'srchO' + srchAt : '');
  srchShow(true);
  const on = srch.list.querySelector('.on'); if (on) on.scrollIntoView({ block: 'nearest' });
}
function srchTarget(f) {
  if (f.sel) return app.querySelector(f.sel);
  return [...app.querySelectorAll('h2, h3')].find(h => srchHead(h) === f.head) || null;
}
function srchGo(e) {
  srchShow(false); srch.inp.value = ''; srchHits = []; srch.inp.blur(); setNav(false);
  if (e.h === '#text' && txt.query) { txt.query = ''; if (location.hash === '#text') render(); }   // (its own search would hide the game)
  if (location.hash !== e.h) location.hash = e.h; else if (!e.find) window.scrollTo(0, 0);
  if (!e.find) return;
  let k = 0;
  const look = () => {                                       // (the page's modules or its data may still be coming)
    const el = srchTarget(e.find);
    if (!el) { if (++k < 40) setTimeout(look, 100); return; }
    const lit = el.matches('input, select, textarea') ? el.closest('label') || el : el.closest('.card') || el;
    lit.scrollIntoView({ block: 'center' });   // (at once: Game text is a very long page)
    lit.classList.add('srchhit'); setTimeout(() => lit.classList.remove('srchhit'), 2200);
    if (el.matches('input, select, textarea')) el.focus({ preventScroll: true });
  };
  setTimeout(look, 60);
}
document.addEventListener('keydown', e => {
  const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  if (!srch.inp || !srch.inp.isConnected) return;
  if ((e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K'))) { e.preventDefault(); srch.inp.focus(); srch.inp.select(); }
});
// The pages from before (bookmarks): each opens where its content went.
const ALIAS = { playtest: 'players', devices: 'access', stats: 'gamestats', balance: 'gamestats', bots: 'computer', settings: 'rules', releases: 'games' };
function route() {
  const parts = (location.hash || '').replace(/^#\/?/, '').split('/');
  let to = null;
  if (!parts[0]) parts[0] = 'overview';
  if (parts[0] === 'settings' && parts[1] && GAMES[parts[1]]) to = ['games', parts[1]];   // (a game's old settings page)
  else if (ALIAS[parts[0]]) to = [ALIAS[parts[0]]];
  if (to) { parts.length = 0; parts.push(...to); const h = '#' + to.join('/'); try { history.replaceState(null, '', h); } catch (e) { /* (drawn as the new page anyway) */ } }
  if (!NAV.some(x => x[0] === parts[0]) && parts[0] !== 'drill') parts[0] = 'overview';
  return parts;
}
// ---------- Compare environments (November 2026; bulk apply December 2026): staging's and production's admin settings ----------
// (src/admin/envs.js draws it; the server reads both projects, functions/index.js envCompare, and applies the checked ones
// together, envApply). The checks are this page's alone: a Set of paths, kept through Show all and every Read again (the
// ones that no longer differ dropped), toggled with no network and no redraw (envSync patches the boxes and the bar).
let ENVS = null;
const env = { data: null, err: null, all: false, msg: '', busy: false, at: 0, sel: new Set(), to: 'production', confirm: false, applying: false, result: null, diffs: new Set() };
function envsView() {
  if (!ENVS) { import('./src/admin/envs.js').then(m => { ENVS = m; render(); }); return '<div class="card"><p>Loading…</p></div>'; }
  if (!env.data && !env.err && !env.busy) envLoad();
  return ENVS.envsPage({ data: env.data, err: env.err, all: env.all, msg: env.msg, busy: env.busy, names: GAMES, gameIcon, label: envLabel, sel: env.sel, to: env.to, confirm: env.confirm, applying: env.applying, result: env.result });
}
// ---------- Weekly votes (December 2026, premium: src/admin/votes.js draws it; src/core/votes.js the rules; the server's
// minute sweep closes each week and puts the winners live, functions/index.js applyVotes) ----------
const vt = { data: null, active: null, clock: null, msg: {} };
const LINEUP_HISTORY_LINK = '<div class="lhlinks"><a href="#votes/lineup">Lineup history</a><a href="#votes/lineup/ballots">Ballot history</a></div>';
function votesView() {
  if (!VOTES) { import('./src/admin/votes.js').then(m => { VOTES = m; if (route()[0] === 'votes' && route()[1] !== 'lineup') render(); }); return LINEUP_HISTORY_LINK + '<div class="card"><p>Loading…</p></div>'; }
  if (!vt.active && fb) vtLoad();
  if (vt.msg.loadFailed) return LINEUP_HISTORY_LINK + '<div class="card">Couldn’t load the vote schedule. Select Refresh to retry.</div>';
  if (!vt.data) return LINEUP_HISTORY_LINK + '<div class="card"><p>Loading…</p></div>';
  return LINEUP_HISTORY_LINK + VOTES.votesPage(vt.data, votesOpts());
}
// Who gave a rating, as the admin's Players knows them: an account, or a guest by their device (the account since signed in on it, if any).
function raterOf(n) {
  if (!model) return null;
  const d = n.g && n.h && model.devs.get(n.h);
  return model.people.get(n.g ? (d ? d.pid : 'd:' + n.h) : 'u:' + n.uid) || null;
}
const votesOpts = () => ({ person: raterOf, now: Date.now(), names: GAMES, mine: filters.mine === true, released: isReleased, depri: depriOf, status: statusOf, msg: vt.msg, here: protHere, icon: gameIcon, statusBadge: t => badge(...STATUS_BADGE[statusOf(t)]) });
// Protected (29 December 2026, Jared): the last three votes brought it in or kept it, so it is not to be put up to leave.
const protHere = t => ['released', 'ready'].includes(statusOf(t));
const protBadge = t => {
  const x = VOTES && protHere(t) && VOTES.protectedGames({ done: ctl.voteDone }, Date.now())[t];
  return x ? `<span class="badge prot" title="${esc(VOTES.protectWhy(x))}">Protected</span>` : '';
};
// Each week's notes and the games considered for it: admin/voteNotes/{wk}. Typing saves by itself (VN_AUTO after it
// stops); what is not confirmed yet stays in vn.wait, laid over the next read, and the browser asks before the page goes.
const VN_AUTO = 800, vn = { wait: {}, timer: null };
window.addEventListener('beforeunload', e => { if (Object.keys(vn.wait).length) { vnFlush(); e.preventDefault(); e.returnValue = ''; } });
function vnLay(notes, path, val) {
  const [wk, what, t] = path.split('/'), w = notes[wk] = notes[wk] || {};
  if (what === 'text') w.text = val;
  else { w.games = { ...w.games }; if (val) w.games[t] = val; else delete w.games[t]; }
}
function vnSay(wk, text, bad) { const el = app.querySelector(`[data-vnsaid="${wk}"]`); if (el) { el.textContent = text; el.className = 'note' + (bad ? ' bad' : ''); } }
function vnPut(path, val, now) {
  if (vt.data?.notes) vnLay(vt.data.notes, path, val);
  vn.wait[path] = val;
  vnSay(path.split('/')[0], 'Saving…');
  clearTimeout(vn.timer);
  if (now) vnFlush(); else vn.timer = setTimeout(vnFlush, VN_AUTO);
}
async function vnFlush() {
  clearTimeout(vn.timer);
  const sent = { ...vn.wait }, paths = Object.keys(sent);
  if (!paths.length) return;
  let err = null;
  try { await fb.dbM.update(fb.dbM.ref(fb.db), Object.fromEntries(paths.map(p => ['admin/voteNotes/' + p, sent[p] || null]))); } catch (e) { err = e; }
  if (!err) for (const p of paths) if (vn.wait[p] === sent[p]) delete vn.wait[p];
  for (const wk of new Set(paths.map(p => p.split('/')[0]))) if (err || !Object.keys(vn.wait).some(p => p.startsWith(wk))) vnSay(wk, err ? failed(err) : 'Saved', !!err);
}
const vtProt = wk => VOTES.protectedGames(vt.data, Date.now(), wk);
// One week's box alone is drawn again, so a pick not saved yet is kept.
function vnDraw(wk) {
  const box = app.querySelector(`[data-vplan="${wk}"]`);
  if (box) box.innerHTML = VOTES.planBox(wk, vt.data, votesOpts(), vtProt(wk), ['closed', 'live'].includes(VOTES.adminVotePhase(wk, vt.data, Date.now())));
}
function vtWarn(wk) {
  const el = app.querySelector(`[data-vwarn="${wk}"]`); if (!el) return;
  const html = VOTES.protectedWarning(['a', 'b'].map(x => document.getElementById(`v-leave${x}-${wk}`).value), vtProt(wk), GAMES);
  el.innerHTML = html; el.hidden = !html;
}
// A considered game into the first empty slot of its vote: a pick like any other, kept by Save week.
function vtUse(t, wk) {
  const k = isReleased(t) ? 'leave' : 'add', lab = k === 'add' ? 'Coming in' : 'Leaving', els = ['a', 'b'].map(x => document.getElementById(`v-${k}${x}-${wk}`));
  if (els.some(el => el.value === t)) { vnSay(wk, `${GAMES[t]} is already picked under ${lab}.`); return; }
  const el = els.find(x => !x.value);
  if (!el) { vnSay(wk, `Both ${lab} games are picked. Set one to — first.`, true); return; }
  el.value = t; vtWarn(wk);
  vnSay(wk, `${GAMES[t]} is picked under ${lab}. Select Save week to keep it.`);
}
const lh = { load: null, sources: null, page: null, error: false };
function lineupHistoryView(ballots) {
  if (!lh.load) lhLoad();
  const nav = `<nav class="lhlinks" aria-label="History views"><a href="#votes/lineup"${ballots ? '' : ' aria-current="page"'}>Lineup history</a><a href="#votes/lineup/ballots"${ballots ? ' aria-current="page"' : ''}>Ballot history</a></nav>`;
  if (lh.error || (!ballots && lh.sources && lh.sources.releases === undefined)) {
    return nav + `<div class="card"><p class="note">${ballots ? 'Ballot' : 'Lineup'} history is unavailable. Refresh to try again.</p></div>`;
  }
  if (!lh.sources) return nav + `<div class="card"><p role="status">Loading ${ballots ? 'ballot' : 'lineup'} history…</p></div>`;
  const page = ballots ? lh.page.ballotHistoryPage : lh.page.lineupHistoryPage;
  return nav + page(lh.sources, GAMES, Date.now());
}
function lhStop() {
  lh.load = null;
  lh.sources = null;
  lh.error = false;
}
async function lhLoad() {
  const load = lh.load = {}, M = fb.dbM;
  const get = path => M.get(M.ref(fb.db, path)).then(s => s.val()).catch(() => undefined);
  const paths = {
    releases: 'releases', releaseAt: 'releaseAt', scheduleLog: 'admin/scheduleLog',
    releaseLog: 'admin/lineupHistory', ballotHistory: 'admin/lineupVoteHistory', plans: 'votes', done: 'voteDone',
    voteSchedule: 'config/votes', voteLog: 'admin/voteLog',
  };
  try {
    const [page, entries] = await Promise.all([
      import('./src/admin/lineup-history.js'),
      Promise.all(Object.entries(paths).map(async ([key, path]) => [key, await get(path)])),
    ]);
    if (lh.load !== load) return;
    lh.page = page;
    lh.sources = Object.fromEntries(entries);
  } catch {
    if (lh.load !== load) return;
    lh.error = true;
  }
  render();
}
function vtStop() {
  const active = vt.active;
  clearTimeout(vt.clock);
  if (active) vnFlush();
  vt.active = null; vt.data = null; vt.msg = {};
  if (active) for (const off of active) off();
}
async function vtLoad() {
  const active = vt.active = [], M = fb.dbM;
  const g = p => M.get(M.ref(fb.db, p)).then(s => s.val());
  let sched, plans, done, notes, rates;
  try { [sched, plans, done, notes, rates] = await Promise.all([g('config/votes'), g('votes'), g('voteDone'), g('admin/voteNotes').then(v => v || {}).catch(() => undefined), g('gameRates').then(v => v || {}).catch(() => undefined)]); }
  catch {
    if (vt.active === active) { vt.msg.loadFailed = true; render(); }
    return;
  }
  if (vt.active !== active) return; // left or refreshed during the read
  if (notes) for (const p of Object.keys(vn.wait)) vnLay(notes, p, vn.wait[p]);
  ctl.voteDone = done || {};
  vtWatch({ sched, plans: plans || {}, tallies: {}, done: { ...done }, ballots: {}, voters: {}, notes, rates, raters: {} });
  vtRaters(vt.data);
}
// One wake-up at the close, then at the start of the next New York week. Re-arm after a schedule change.
function vtClock() {
  const { active, data } = vt, { weeks, wake } = VOTES.voteWindow(Date.now(), data.sched);
  clearTimeout(vt.clock);
  vt.clock = setTimeout(() => {
    if (vt.active !== active) return;
    const now = Date.now();
    if (weeks[1] === VOTES.voteWindow(now, data.sched).weeks[1]) {
      VOTES.syncVoteResults(app, weeks[1], data, GAMES, now);
      vtClock();
      return;
    }
    // A New York Monday changes the visible weeks. Restore edits and focus on the rows that remain.
    const edits = [...app.querySelectorAll('select, textarea')].map(el => [el.id, el.value, document.activeElement === el]);
    vtStop();
    vtWatch(data);
    for (const [id, value, focused] of edits) {
      const el = document.getElementById(id);
      if (el && !el.disabled) { el.value = value; if (focused) el.focus({ preventScroll: true }); }
    }
  }, Math.max(1, wake - Date.now()));
  return weeks;
}
function vtWatch(data) {
  const active = vt.active = [], M = fb.dbM;
  vt.data = data;
  render();
  if (vt.active !== active) return;
  const weeks = vtClock();
  // The first snapshots supply the initial counts too. Patch results only: the selects may have unsaved edits.
  for (const wk of weeks) {
    const watch = (path, into) => {
      const update = value => {
        if (vt.active !== active) return;
        into[wk] = value;
        if (into === data.ballots) vtNames(data, wk);
        if (into === data.done && value) {
          ctl.voteDone = { ...ctl.voteDone, [wk]: value };
          const card = app.querySelector('#protCard'); if (card) card.innerHTML = VOTES.protectedCard(VOTES.protectedGames(data, Date.now()), GAMES, protHere);
        }
        VOTES.syncVoteResults(app, wk, data, GAMES, Date.now());
      };
      active.push(M.onValue(M.ref(fb.db, `${path}/${wk}`), snap => update(snap.val() || {}), () => update(null)));
    };
    watch('voteTally', data.tallies);
    watch('voteDone', data.done);
    watch('voteBallot', data.ballots);
  }
}
// The voters' names, each account read once: names stay out of the ballots, and only the voters' are read.
async function vtNames(data, wk) {
  const M = fb.dbM, fresh = Object.keys(data.ballots[wk] || {}).filter(uid => !(uid in data.voters));
  if (!fresh.length) return;
  for (const uid of fresh) data.voters[uid] = undefined;
  await Promise.all(fresh.map(async uid => {
    data.voters[uid] = await M.get(M.ref(fb.db, `users/${uid}/username`)).then(s => s.val(), () => null);
  }));
  if (vt.data !== data) return;
  for (const w of Object.keys(data.ballots)) VOTES.syncVoteResults(app, w, data, GAMES, Date.now());   // (a voter of both weeks is read once)
}
// Who rated each game (gameRates, core/ratings.js): the accounts' usernames, each read once.
async function vtRaters(data) {
  const M = fb.dbM, uids = VOTES.raterIds(data && data.rates);
  if (!uids.length) return;
  await Promise.all(uids.map(async uid => { data.raters[uid] = await M.get(M.ref(fb.db, `users/${uid}/username`)).then(s => s.val(), () => null); }));
  if (vt.data === data) rateDraw();
}
function rateDraw() {
  const card = app.querySelector('#rateCard'), open = card ? [...card.querySelectorAll('details[open]')].map(d => d.dataset.rt) : [];
  if (!card || !vt.data) return;
  const focus = document.activeElement && document.activeElement.id === 'rateMine';
  card.innerHTML = VOTES.ratingsCard(vt.data, votesOpts());
  if (focus) card.querySelector('#rateMine')?.focus({ preventScroll: true });
  for (const d of card.querySelectorAll('details')) d.open = open.includes(d.dataset.rt);
}
async function vtSched() {
  const data = vt.data; if (!data) return;
  const n = id => Number((document.getElementById(id) || {}).value);
  const v = { close: { d: n('vsCd'), h: n('vsCh') }, live: { d: n('vsLd'), h: n('vsLh') } };
  try { await fb.dbM.set(fb.dbM.ref(fb.db, 'config/votes'), v); if (vt.data !== data) return; data.sched = v; vtClock(); vt.msg = { sched: { ok: true, text: 'Saved' } }; }
  catch (e) { if (vt.data !== data) return; vt.msg = { sched: { ok: false, text: failed(e) } }; }
  render();
}
async function vtSave(wk, clear) {
  const data = vt.data; if (!data) return;
  const now = Date.now();
  if (['closed', 'live'].includes(VOTES.adminVotePhase(wk, data, now))) {
    VOTES.syncVoteResults(app, wk, data, GAMES, now);
    return;
  }
  const v = id => (document.getElementById(id) || {}).value || '';
  const pick = { add: [v(`v-adda-${wk}`), v(`v-addb-${wk}`)], leave: [v(`v-leavea-${wk}`), v(`v-leaveb-${wk}`)] };
  if (!clear) { const why = VOTES.planProblem(pick, isReleased); if (why) { vt.msg = { [wk]: { ok: false, text: why } }; render(); return; } }
  const val = clear ? null : {};
  if (!clear) for (const k of ['add', 'leave']) if (pick[k][0]) val[k] = { a: pick[k][0], b: pick[k][1] };
  try { await fb.dbM.set(fb.dbM.ref(fb.db, `votes/${wk}`), val); if (vt.data !== data) return; if (clear) delete data.plans[wk]; else data.plans[wk] = val; vt.msg = { [wk]: { ok: true, text: clear ? 'Cleared' : 'Saved' } }; }
  catch (e) { if (vt.data !== data) return; vt.msg = { [wk]: { ok: false, text: failed(e) } }; }
  render();
}
const envLabel = (t, k) => { const f = tuneList(t).find(x => x.k === k); return f ? `${f.label} (${k})` : null; };
async function envLoad() {
  env.busy = true; env.err = null; render();
  try {
    env.data = (await fb.fnM.httpsCallable(fb.fns, 'envCompare')({})).data; env.at = Date.now();
    env.diffs = new Set(ENVS.envRows(env.data, GAMES).filter(r => r.diff).map(r => r.path));
    for (const p of Array.from(env.sel)) if (!env.diffs.has(p)) env.sel.delete(p);   // (applied, or the same now: no longer a difference to check)
  } catch (e) { env.err = { message: e.message, details: e.details || null }; env.data = null; }
  env.busy = false; render();
}
// The boxes and the bar as the Set has them, on the page as drawn (no redraw: a check is instant at any size).
function envSync() {
  for (const cb of app.querySelectorAll('input[data-envsel]')) { const on = env.sel.has(cb.dataset.envsel); cb.checked = on; const tr = cb.closest('tr'); if (tr) tr.classList.toggle('envon', on); }
  const tri = (box, boxes) => { const n = boxes.filter(b => b.checked).length; box.checked = boxes.length > 0 && n === boxes.length; box.indeterminate = n > 0 && n < boxes.length; };
  for (const sec of app.querySelectorAll('input[data-envsec]')) { const card = sec.closest('[data-envgroup]'); if (card) tri(sec, Array.from(card.querySelectorAll('input[data-envsel]'))); }
  const all = app.querySelector('input[data-envselall]'), n = Array.from(env.sel).filter(p => env.diffs.has(p)).length;
  if (all) { all.checked = env.diffs.size > 0 && n === env.diffs.size; all.indeterminate = n > 0 && n < env.diffs.size; }
  const cnt = app.querySelector('[data-envcount]'), btn = app.querySelector('[data-envapply]'), dir = app.querySelector('.envbar .dim');
  if (cnt) cnt.textContent = `${n} selected`;
  if (btn) { btn.disabled = !n; btn.textContent = `Apply ${n} change${n === 1 ? '' : 's'}`; }
  if (dir) dir.textContent = env.to === 'staging' ? 'production → staging' : 'staging → production';
}
function envCheck(el) {
  const d = el.dataset;
  if (d.envsel !== undefined) { if (el.checked) env.sel.add(d.envsel); else env.sel.delete(d.envsel); }
  else if (d.envsec !== undefined) {                             // a section's box: all of it on, unless all of it was on already (a part-checked box turns all on)
    const card = el.closest('[data-envgroup]'), paths = card ? Array.from(card.querySelectorAll('input[data-envsel]'), cb => cb.dataset.envsel) : [];
    const on = !paths.every(p => env.sel.has(p));
    for (const p of paths) { if (on) env.sel.add(p); else env.sel.delete(p); }
  }
  else if (d.envselall !== undefined) { const on = !Array.from(env.diffs).every(p => env.sel.has(p)); if (on) for (const p of env.diffs) env.sel.add(p); else env.sel.clear(); }   // (the page's: the same)
  else if (d.envdir !== undefined) env.to = d.envdir === 'staging' ? 'staging' : 'production';
  env.result = null;
  envSync();
}
async function envApply() {
  if (env.applying || !env.data) return;
  const items = ENVS.envPicked(env.data, GAMES, env.sel, env.to);
  if (!items.length) { env.confirm = false; render(); return; }
  env.applying = true; render();
  const to = env.to;
  try {
    const r = (await fb.fnM.httpsCallable(fb.fns, 'envApply')({ to: env.data.here.env === to ? 'here' : 'peer', items: items.map(i => ({ path: i.path, from: i.from === undefined ? null : i.from, was: i.was === undefined ? null : i.was })) })).data;
    env.result = Object.assign({ to }, r);
    if (r.ok) for (const i of items) env.sel.delete(i.path);
  } catch (e) { env.result = { ok: false, error: e.message, to }; }
  env.applying = false; env.confirm = false; env.msg = '';
  await envLoad();
  window.scrollTo(0, 0);
}
// ---------- Push one game to production (December 2026, a game's page, staging only): that game's settings alone, by the same two
// server calls (envCompare, envApply). Drawn in place (pushDraw), never by a redraw, so nothing typed on the page is lost. ----------
let push = null;                                                 // { t, busy, err, data, applying, result }: the game's page it belongs to
const pushHtml = t => (push && push.t === t && ENVS ? ENVS.pushCard(Object.assign({ names: GAMES, label: envLabel }, push)) : '');
function pushDraw() { const h = document.getElementById('pushBox'); if (h && push && h.dataset.game === push.t) h.innerHTML = pushHtml(push.t); }
async function pushOpen(t, btn) {
  if (!STAGING || (push && (push.busy || push.applying))) return;
  const page = document.getElementById('gamePage');
  if (page && page.classList.contains('dirty')) { said(btn, false, 'Save first: only saved settings are pushed'); return; }
  const mine = push = { t, busy: true };
  try {
    if (!ENVS) ENVS = await import('./src/admin/envs.js');
    pushDraw();
    mine.data = (await fb.fnM.httpsCallable(fb.fns, 'envCompare')({})).data;
  } catch (e) { mine.err = { message: e.message, details: e.details || null }; }
  mine.busy = false;
  if (push === mine) pushDraw();
}
async function pushGo() {
  const mine = push;
  if (!STAGING || !mine || !mine.data || mine.applying || mine.data.peer.env !== 'production') return;
  const items = ENVS.envPicked(mine.data, GAMES, ENVS.gamePaths(mine.data, GAMES, mine.t), 'production');
  if (!items.length) return;
  mine.applying = true; pushDraw();
  try {
    const r = (await fb.fnM.httpsCallable(fb.fns, 'envApply')({ to: 'peer', items: items.map(i => ({ path: i.path, from: i.from === undefined ? null : i.from, was: i.was === undefined ? null : i.was })) })).data;
    mine.result = Object.assign({ to: 'production' }, r);
    if (r.ok) env.data = null;                                   // (the Staging vs production page reads both again when next opened)
  } catch (e) { mine.result = { ok: false, error: e.message, to: 'production' }; }
  mine.applying = false; mine.data = null;
  if (push === mine) pushDraw();
}
// ---------- Game text (December 2026): every game's words, edited here and read by the game as it starts ----------
// (src/admin/gametext.js draws it from core/gametext.js's fields). The drafts are the page's (txt.drafts: game -> field ->
// value); typing patches the field, its count and the game's marks in place (no redraw) and saves that game a moment
// after the typing stops (TX_AUTO); Save all saves every game with a change now. A save is one multi-path update: each
// changed field's override (or null for one back at its default: config/text/{t}/{k}, the lineup back at
// config/lineup/{t}/blurb) and its log line (admin/textLog: at, uid, email, game, field, old, new), all or none.
let TX = null, TXC = null;
const TX_AUTO = 1500;
if (typeof window !== 'undefined') window.addEventListener('beforeunload', e => { if (Object.values(txt.drafts).some(d => d && Object.keys(d).length)) { e.preventDefault(); e.returnValue = ''; } });   // (an edit not yet saved: the browser asks first)
const txt = { drafts: {}, query: '', msg: '', busy: false, timers: {} };
async function txLoad() { if (!TX || !TXC) [TX, TXC] = await Promise.all([import('./src/admin/gametext.js'), import('./src/core/gametext.js')]); }
function textView() {
  if (!TX || !TXC) { txLoad().then(render); return '<div class="card"><p>Loading…</p></div>'; }
  const types = Object.keys(GAMES).filter(t => META[t]).sort((a, b) => GAMES[a].localeCompare(GAMES[b], undefined, { numeric: true, sensitivity: 'base' }));
  return TX.textPage({ types, names: GAMES, meta: META, text: ctl.text || {}, lineup: ctl.lineup || {}, drafts: txt.drafts, query: txt.query, msg: txt.msg, busy: txt.busy, gameIcon });
}
const txFields = t => TXC.gameTextFields(t, META[t]);
const txStored = t => TX.storedText(t, ctl.text || {}, ctl.lineup || {});
// One game's card as its drafts now say (the counts, the marks, the errors), patched in place.
function txPatch(t) {
  const card = app.querySelector(`[data-txg="${t}"]`); if (!card) return;
  const stored = txStored(t), fs = txFields(t).map(f => TX.fieldState(f, stored, txt.drafts[t]));
  for (const f of fs) {
    const el = card.querySelector(`[data-txf="${t}:${f.k}"]`); if (!el) continue;
    el.classList.toggle('dirty', f.dirty); el.classList.toggle('bad', !!f.bad); el.classList.toggle('over', f.over);
    el.querySelector('[data-txn]').textContent = `${f.value.length} / ${f.max}`;
    el.querySelector('[data-txerr]').textContent = f.bad || '';
    el.querySelector('[data-txph]').textContent = f.ph ? `Placeholders ${f.ph.lost.length ? 'missing: ' + f.ph.lost.join(' ') : ''}${f.ph.lost.length && f.ph.added.length ? '; ' : ''}${f.ph.added.length ? 'not known: ' + f.ph.added.join(' ') : ''} (the game fills {…} in from its settings)` : '';
    const rs = el.querySelector('[data-txreset]'); if (rs) rs.hidden = !f.over && !f.dirty;
  }
  card.classList.toggle('dirty', fs.some(f => f.dirty));
  const dirty = app.querySelectorAll('.tx-g.dirty').length, d = app.querySelector('[data-txdirty]'); if (d) d.textContent = String(dirty);
}
function txInput(el) {
  const [t, k] = el.dataset.tx.split(':');
  (txt.drafts[t] = txt.drafts[t] || {})[k] = el.value;
  txPatch(t);
  clearTimeout(txt.timers[t]); txt.timers[t] = setTimeout(() => txSave([t], false), TX_AUTO);
}
function txReset(a) {
  const [t, k] = a.dataset.txreset.split(':'), f = txFields(t).find(x => x.k === k); if (!f) return;
  (txt.drafts[t] = txt.drafts[t] || {})[k] = f.def;
  const box = app.querySelector(`[data-tx="${t}:${k}"]`); if (box) box.value = f.def;
  txPatch(t); clearTimeout(txt.timers[t]); txt.timers[t] = setTimeout(() => txSave([t], false), 300);
}
// Save these games' drafts: one update for all of them. all: Save all (its summary at the top); else a game's autosave (said on its card).
async function txSave(ts, all) {
  const up = {}, done = [], skipped = [], now = Date.now(), email = (user && user.email) || null, uid = (user && user.uid) || null, logs = [];
  for (const t of ts) {
    clearTimeout(txt.timers[t]);
    const d = txt.drafts[t]; if (!d) continue;
    const stored = txStored(t);
    for (const f of txFields(t)) {
      if (typeof d[f.k] !== 'string') continue;
      const v = TXC.textValue(f, d[f.k]);
      if (v === null) { skipped.push(`${GAMES[t]}: ${f.label}`); continue; }
      const was = typeof stored[f.k] === 'string' ? stored[f.k] : f.def;
      if (v === was) { delete d[f.k]; continue; }
      const val = v === f.def ? null : v;
      up[f.k === 'blurb' ? `config/lineup/${t}/blurb` : `config/text/${t}/${f.k}`] = val;
      logs.push({ at: now, uid, email, game: t, field: f.k, old: typeof stored[f.k] === 'string' ? stored[f.k] : null, new: val });
      done.push([t, f.k, val]);
    }
  }
  if (!done.length) { if (all) { txt.msg = skipped.length ? `Nothing saved: ${skipped.length} field${skipped.length === 1 ? '' : 's'} can't be saved as written (${skipped.slice(0, 3).join('; ')}${skipped.length > 3 ? '…' : ''}).` : 'Nothing to save.'; render(); } else for (const t of ts) txPatch(t); return; }
  for (const l of logs) up[`admin/textLog/${fb.dbM.push(fb.dbM.ref(fb.db, 'admin/textLog')).key}`] = l;
  if (all) { txt.busy = true; render(); }
  for (const t of ts) { const st = app.querySelector(`[data-txst="${t}"]`); if (st) st.textContent = 'Saving…'; }
  try {
    await fb.dbM.update(fb.dbM.ref(fb.db), up);
    for (const [t, k, val] of done) {
      if (k === 'blurb') { const l = Object.assign({}, (ctl.lineup || {})[t]); if (val === null) delete l.blurb; else l.blurb = val; ctl.lineup = Object.assign({}, ctl.lineup, { [t]: l }); if (!Object.keys(l).length) delete ctl.lineup[t]; }
      else { const x = Object.assign({}, (ctl.text || {})[t]); if (val === null) delete x[k]; else x[k] = val; ctl.text = Object.assign({}, ctl.text, { [t]: x }); if (!Object.keys(x).length) delete ctl.text[t]; }
      if (txt.drafts[t]) { const box = app.querySelector(`[data-tx="${t}:${k}"]`); if (!box || TXC.textValue(txFields(t).find(f => f.k === k), box.value) === (val === null ? txFields(t).find(f => f.k === k).def : val)) delete txt.drafts[t][k]; }   // (typed on since: kept as a draft)
    }
    const games = new Set(done.map(x => x[0]));
    txt.msg = all ? `Saved ${done.length} change${done.length === 1 ? '' : 's'} in ${games.size} game${games.size === 1 ? '' : 's'}, live now.${skipped.length ? ` Not saved: ${skipped.join('; ')}.` : ''}` : txt.msg;
    if (all) { txt.busy = false; render(); }
    else for (const t of games) { const card = app.querySelector(`[data-txg="${t}"]`); if (card) { card.classList.toggle('over', txFields(t).some(f => typeof txStored(t)[f.k] === 'string')); } txPatch(t); const st = app.querySelector(`[data-txst="${t}"]`); if (st) { st.textContent = `Saved ${new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`; } }
    const ov = app.querySelector('[data-txover]'); if (ov) ov.textContent = String(Object.keys(GAMES).filter(t => META[t] && txFields(t).some(f => typeof txStored(t)[f.k] === 'string')).length);
  } catch (e) {
    txt.busy = false;
    if (all) { txt.msg = `Not saved: ${failed(e)}`; render(); }
    else for (const t of ts) { const st = app.querySelector(`[data-txst="${t}"]`); if (st) st.textContent = `Not saved: ${failed(e)}`; }
  }
}
function txSearch(el) {
  txt.query = el.value; const q = el.value.trim().toLowerCase();
  for (const c of app.querySelectorAll('[data-txg]')) c.hidden = !!q && !String(c.dataset.hay || '').includes(q);
}
// The pages of Community and Setup: each a few cards, drawn from ctl alone (the search reads them too).
const CONTROL_PAGES = {
  news: () => newsCard(),
  chat: () => chatCard() + chatEmojiCard(),
  leaderboard: () => lbCard(),
  premium: () => premiumCard() + gearCard(),
  rules: () => timerCard() + findCard() + animCard() + templatesCard() + superChaosCard(),
  computer: () => aiCard() + botsCard(),
  alerts: () => alertsCard(),
  access: () => ownerCard() + liveCard() + clientsCard() + (STAGING ? accessCard() : ''),
};
// Chat reactions: only Save publishes the selection and registers new emoji for reaction history.
function chatEmojiCatalog() {
  return { ...ctl.chatEmojiCatalog, ...chatEmojiEditor.added };
}
function chatEmojiState() {
  const saved = CHAT.enabledChatEmojiIds(ctl.chatEmojis, ctl.chatEmojiCatalog), { draft, busy, message, error } = chatEmojiEditor;
  const ids = draft || new Set(saved);
  const changed = ids.size !== saved.length || saved.some(id => !ids.has(id));
  return { ids, busy, canSave: !busy && changed && ids.size > 0, canReset: !busy && (changed || ctl.chatEmojis != null),
    message: busy ? 'Saving…' : error ? message : ids.size ? message || '' : 'Keep at least one emoji selected.' };
}
function chatEmojiOptions(ids) {
  const catalog = chatEmojiCatalog();
  const options = [...CHAT.CHAT_EMOJIS.keys(), ...Object.keys(catalog)];
  return options.map(id => {
    const option = CHAT.chatEmoji(id, catalog);
    if (!option) return '';
    const [emoji, name] = option;
    const custom = typeof id === 'string';
    return `<label><input type="checkbox" data-chat-emoji="${esc(id)}"${ids.has(id) ? ' checked' : ''}${custom ? ` aria-label="${esc(name)}"` : ''}><span aria-hidden="true">${esc(emoji)}</span>${custom ? '' : `<span>${esc(name)}</span>`}</label>`;
  }).join('');
}
// The match chat's switch (features/textChat, read by the game: net/releases.js textChat, and by the server: chatSend).
function chatCard() {
  const on = !!(ctl.features && ctl.features.textChat === true);
  return `<div class="card ctl" id="chatCard"><div class="row"><h2>Match chat</h2><label class="sw"><input type="checkbox" data-feat="textChat"${on ? ' checked' : ''}><span>${on ? 'Text messages' : 'Emojis only'}</span></label></div>
    <p class="note">On: players type messages to each other in online matches; a guest, or a match with one, has the emojis instead. Off: emojis only. Both players need a username. Swear words, links and phone numbers are refused. A report made in a match carries its last 10 messages (Players, Player reports).</p></div>`;
}
function chatEmojiCard() {
  const { ids, busy, canSave, canReset, message } = chatEmojiState();
  return `<div class="card ctl" id="chatEmojiCard"><h2 id="chatEmojiTitle">Chat emojis</h2>
    <p class="note">Choose which emojis players can send in online matches.</p>
    <fieldset class="fields chat-emoji-options" aria-labelledby="chatEmojiTitle"${busy ? ' disabled' : ''}>${chatEmojiOptions(ids)}</fieldset>
    <form class="fields chat-emoji-add" id="chatEmojiAdd"><label for="chatEmojiInput">Add a custom emoji</label>
      <input id="chatEmojiInput" type="text" placeholder="Paste one emoji" autocomplete="off" spellcheck="false" value="${esc(chatEmojiEditor.text || '')}"${busy ? ' disabled' : ''}>
      <button class="btn" type="submit"${busy ? ' disabled' : ''}>Add</button></form>
    <div class="row"><button class="btn go" data-act="chat-emoji-save"${canSave ? '' : ' disabled'}>Save</button><button class="btn" data-act="chat-emoji-reset"${canReset ? '' : ' disabled'}>Restore defaults</button><span class="chat-emoji-note${chatEmojiEditor.error ? ' bad' : ''}" role="status">${esc(message)}</span></div></div>`;
}
const chatEmojiInputId = input => /^\d+$/.test(input.dataset.chatEmoji) ? Number(input.dataset.chatEmoji) : input.dataset.chatEmoji;
function syncChatEmojiCard(refreshOptions = false) {
  const card = document.getElementById('chatEmojiCard');
  if (!card) return;
  const { ids, busy, canSave, canReset, message } = chatEmojiState();
  const fieldset = card.querySelector('fieldset');
  fieldset.disabled = !!busy;
  if (refreshOptions) fieldset.innerHTML = chatEmojiOptions(ids);
  else for (const input of fieldset.querySelectorAll('[data-chat-emoji]')) input.checked = ids.has(chatEmojiInputId(input));
  const emojiInput = card.querySelector('#chatEmojiInput'), text = chatEmojiEditor.text || '';
  if (emojiInput.value !== text) emojiInput.value = text;
  emojiInput.disabled = !!busy;
  card.querySelector('#chatEmojiAdd button').disabled = !!busy;
  card.querySelector('[data-act="chat-emoji-save"]').disabled = !canSave;
  card.querySelector('[data-act="chat-emoji-reset"]').disabled = !canReset;
  const status = card.querySelector('.chat-emoji-note');
  status.textContent = message;
  status.classList.toggle('bad', !!chatEmojiEditor.error);
}
function changeChatEmoji(input) {
  const id = chatEmojiInputId(input);
  if (chatEmojiEditor.busy || !CHAT.chatEmoji(id, chatEmojiCatalog())) return;
  const { ids } = chatEmojiState();
  if (input.checked) ids.add(id); else ids.delete(id);
  Object.assign(chatEmojiEditor, { draft: ids, message: '', error: false });
  syncChatEmojiCard();
}
function addChatEmoji() {
  const editor = chatEmojiEditor;
  if (editor.busy) return;
  const custom = CHAT.customChatEmoji(editor.text);
  if (!custom) {
    Object.assign(editor, { message: 'Enter one emoji at a time.', error: true });
    syncChatEmojiCard();
    return;
  }
  const { ids } = chatEmojiState();
  const glyph = custom.emoji.replaceAll('\uFE0F', '');
  const preset = CHAT.CHAT_EMOJIS.findIndex(([emoji]) => emoji.replaceAll('\uFE0F', '') === glyph);
  const id = preset >= 0 ? preset : custom.id;
  const alreadySelected = ids.has(id);
  if (preset < 0 && !Object.hasOwn(ctl.chatEmojiCatalog || {}, id)) editor.added = { ...editor.added, [id]: custom.emoji };
  ids.add(id);
  Object.assign(editor, { draft: ids, text: '', message: alreadySelected ? 'That emoji is already selected.' : 'Emoji selected. Save to publish.', error: false });
  syncChatEmojiCard(true);
}
async function saveChatEmojis(reset) {
  const { ids, canSave, canReset } = chatEmojiState(), editor = chatEmojiEditor;
  if (reset ? !canReset : !canSave) return;
  const value = reset ? null : Object.fromEntries(Array.from(ids, id => [typeof id === 'number' ? `e${id}` : id, true]));
  const added = reset ? [] : Object.entries(editor.added || {}).filter(([id]) => ids.has(id));
  editor.busy = true;
  editor.error = false;
  syncChatEmojiCard();
  try {
    const { db, dbM } = fb;
    if (added.length) {
      const updates = Object.fromEntries(added.map(([id, glyph]) => [`${CHAT_EMOJI_CATALOG}/${id}`, glyph]));
      await dbM.update(dbM.ref(db), { [CHAT_EMOJI_PATH]: value, ...updates });
    } else await dbM.set(dbM.ref(db, CHAT_EMOJI_PATH), value);
    if (editor !== chatEmojiEditor) return;
    ctl.chatEmojis = value;
    ctl.chatEmojiCatalog = { ...ctl.chatEmojiCatalog, ...Object.fromEntries(added) };
    Object.assign(editor, { draft: null, added: null, message: reset ? 'Default emojis restored.' : 'Chat emojis saved.' });
  } catch (e) {
    editor.message = failed(e);
    editor.error = true;
  } finally {
    editor.busy = false;
    if (editor === chatEmojiEditor) syncChatEmojiCard(true);
  }
}
// My game templates (templates/{uid}: made and used on the game's own setup screens): listed here, each can be deleted.
function templatesCard() {
  const list = Object.entries(templates || {}).map(([id, t]) => ({ id, name: (t && t.name) || '', games: Object.keys((t && t.games) || {}).filter(g => GAMES[g]) })).sort((a, b) => a.name.localeCompare(b.name));
  return `<div class="card ctl" id="templatesCard"><h2>Game templates</h2>
    <p class="note">Your sets of mini-games. Make, rename and update them in the game itself: the Mini-games sheet on Play Computer, a friend room or Same phone.</p>
    ${list.length ? `<div class="tbl"><table><thead><tr><th>Template</th><th>Games</th><th style="text-align:left">Mini-games</th><th></th></tr></thead><tbody>${list.map(t => `<tr><td>${esc(t.name)}</td><td>${t.games.length}</td><td style="text-align:left;white-space:normal">${esc(t.games.map(g => GAMES[g]).sort().join(', '))}</td><td><button class="btn sm" data-tpldel="${esc(t.id)}">Delete</button></td></tr>`).join('')}</tbody></table></div>` : '<p class="dim">No templates yet.</p>'}</div>`;
}
async function tplDelete(b) {
  if (!confirm('Delete this template?')) return;
  try { await fb.dbM.set(fb.dbM.ref(fb.db, `templates/${user.uid}/${b.dataset.tpldel}`), null); if (templates) delete templates[b.dataset.tpldel]; } catch (e) { /* (kept) */ }
  render();
}
// The Games list keeps its place (November 2026): leaving it for a game's page remembers the scroll position and the game opened,
// and coming back (the page's Games link or the browser's Back) puts the list back where it was and flashes that game's row.
let gamesMemo = null;       // { y, t }: the list's scroll and the game last opened from it
let lastHash = location.hash;
const onGamesList = h => /^#games\/?$/.test(h);
window.addEventListener('hashchange', e => {
  if (view.status !== 'ready') { lastHash = location.hash; return; }
  const from = lastHash, to = location.hash;
  lastHash = to; navOpen = false; srchIdx = null; push = null;           // (the search reads the page's values afresh)
  if (onGamesList(from)) {                                  // leaving the list: its scroll stays, with the game opened (the hash's)
    const m = /^#games\/([\w-]+)/.exec(to);
    if (m) gamesMemo = { y: gamesMemo && gamesMemo.live != null ? gamesMemo.live : window.scrollY, t: m[1] };
  }
  const game = /^#games\/([\w-]+)/.exec(from), back = onGamesList(to);
  render();
  if (back && gamesMemo) {                                  // back at the list: where it was, the edited game lit up
    const { y, t } = gamesMemo, t2 = game ? game[1] : t;
    window.scrollTo(0, y);
    const row = app.querySelector(`.glist a[href="#games/${t2}"]`);
    if (row) { row.classList.add('glit'); setTimeout(() => row.classList.remove('glit'), 2200); }
  } else window.scrollTo(0, 0);
});
// The list's scroll as it is now (a tap on a row changes the hash before the page moves: this has the number from just before).
window.addEventListener('scroll', () => { if (onGamesList(location.hash)) gamesMemo = Object.assign(gamesMemo || {}, { live: window.scrollY }); }, { passive: true });

// ---------- a match's event log (matchLogs/{key}; functions/matchLogRules.js): read when its match is opened, and exported as JSON ----------
async function mlLoad(key) {
  if (mlEvents[key] && mlEvents[key] !== 'error') return;
  try { const v = (await fb.dbM.get(fb.dbM.ref(fb.db, `matchLogs/${key}`))).val() || {}; mlEvents[key] = Object.entries(v).map(([id, e]) => Object.assign({}, e, { id })).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)).map(e => { delete e.id; return e; }); }
  catch (e) { mlEvents[key] = 'error'; }
  render();
}
// "Export for analysis" (Matches, Why matches end early): every match in the filters as one row (src/admin/metrics.js
// abandonRows: its mode, status, how it ended, its quit facts, the games played and dealt; no names, accounts or devices),
// for scripts/abandon-report.js.
function abExport() {
  const rows = P.X.abandonRows(scopeOf()), blob = new Blob([JSON.stringify({ kind: 'ttc-abandon', exported: new Date().toISOString(), env: STAGING ? 'staging' : 'production', filters, rows }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `abandon-${STAGING ? 'staging' : 'production'}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// Game quality's Comeback %, for the online matches played before a match's row noted it: every match log kept (30 days), worked
// out here (src/admin/metrics.js downsFromLog); nothing is written.
async function pastDowns() {
  if (past.busy) return;
  past = Object.assign({}, past, { busy: true }); render();
  try {
    const all = (await fb.dbM.get(fb.dbM.ref(fb.db, 'matchLogs'))).val() || {}, downs = {};
    for (const [key, ev] of Object.entries(all)) { const plays = P.X.downsFromLog(Object.values(ev || {})); if (plays.length) downs[key] = plays; }
    const n = Object.keys(downs).length;
    past = { downs, note: `Added what ${n} online match log${n === 1 ? '' : 's'} from the last 30 days could tell. The filters above still apply.` };
    raw.downs = downs; rebuild();
  } catch (e) { past = { downs: past.downs, note: 'Could not read the past matches. Try again.' }; }
  render();
}
async function mlExport(key) {
  await mlLoad(key);
  const blob = new Blob([JSON.stringify({ key, exported: new Date().toISOString(), summary: ((raw || {}).logIndex || {})[key] || null, events: Array.isArray(mlEvents[key]) ? mlEvents[key] : [] }, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `match-log-${key}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ---------- a save's outcome, beside what was saved: "Saved" (green) or why it was not (red). It stays until
// the next save, an edit, or another page; a refused value keeps what was typed (nothing re-drawn). ----------
let note = null;   // { page, sel, ok, msg }
function said(el, ok, msg) {
  const k = Object.keys(el.dataset)[0];
  note = { page: location.hash, sel: k ? `[data-${k}="${CSS.escape(el.dataset[k])}"]` : null, ok, msg };
  if (!ok && el.tagName === 'BUTTON') el.disabled = false;
  showNote();
}
function showNote() {
  for (const x of app.querySelectorAll('.savemsg')) x.remove();
  if (!note || note.page !== location.hash || !note.sel) return;
  const el = app.querySelector(note.sel);
  if (!el) return;
  const m = document.createElement('span');
  m.className = 'savemsg ' + (note.ok ? 'good' : 'bad'); m.setAttribute('role', note.ok ? 'status' : 'alert'); m.textContent = note.msg;
  (el.closest('label') || el).insertAdjacentElement('afterend', m);
}
const failed = e => 'Not saved: ' + ((e && e.message) || 'the database refused it');
// ---------- staging access: the emails allowed into staging (admin/staging/allow/{key}: { email }; staging only) ----------
// An account with an email on the list gets in (functions/index.js stagingAccess, on its first visit); one taken off is
// signed out within the hour. The admin is always in.
const allowKey = email => String(email || '').trim().toLowerCase().replace(/[.#$[\]/]/g, ',');   // (functions/index.js allowKey)
// Open or Allowlist (config/staging/mode, read by the page as it starts, net/accounts.js, by the server within seconds,
// functions/index.js stagingOpen, and by staging's rules, scripts/staging-rules.js OPEN): Open lets anyone with the link play,
// logged in or not, as on production; Allowlist is the list below. The admin page and the admin's powers stay the admin's
// either way.
function accessCard() {
  const rows = Object.entries(ctl.allow || {}).map(([k, v]) => [k, (v && v.email) || k]).sort((a, b) => a[1].localeCompare(b[1]));
  const open = ctl.stagingMode === 'open';
  return `<div class="card ctl" id="modeCard"><h2>Staging access</h2>
    <div class="tabs seg" role="group" aria-label="Staging access"><button data-stmode="open" aria-pressed="${open}">Open</button><button data-stmode="allowlist" aria-pressed="${!open}">Allowlist</button></div>
    <p class="note">${open ? 'Open: anyone with the link can play staging, locally without logging in, and log in or sign up for online play. The list below is kept for switching back.' : 'Allowlist: only the accounts below (and you) get past the gate.'} New sessions follow a change at once; the admin page and Admin only games stay yours either way.</p></div>
    <div class="card ctl" id="accessCard"><h2>Who can use staging</h2>
    <p class="note">${open ? 'Used while access is Allowlist. ' : ''}Only these accounts can open staging.tictacchaos.com (and you, the admin). A new tester logs in with Google or Apple, or creates an account with this email.</p>
    <ul class="rels">${rows.map(([k, e]) => `<li><span class="rn">${esc(e)}</span><button class="btn" data-allowdel="${esc(k)}">Remove</button></li>`).join('') || '<li><span class="rn">Nobody yet</span></li>'}</ul>
    <div class="tbar"><input id="allowAdd" type="email" placeholder="email@example.com" autocomplete="off" style="min-width:min(100%,260px)"><button class="btn" data-act="allowadd">Add</button></div></div>`;
}
async function setStagingMode(el, mode) {
  if (!['open', 'allowlist'].includes(mode) || ctl.stagingMode === mode) return;
  try { await fb.dbM.set(fb.dbM.ref(fb.db, 'config/staging/mode'), mode); ctl.stagingMode = mode; }
  catch (e) { said(el, false, failed(e)); return; }
  render(); const c = document.getElementById('modeCard'); if (c) said(c.querySelector('.seg') || c, true, mode === 'open' ? 'Staging is open' : 'Staging is allowlist only');
}
async function allowEdit(el, email, on) {
  email = String(email || '').trim().toLowerCase();
  if (on && !/^[^@\s]+@[^@\s]+$/.test(email)) { said(el, false, 'Not an email address'); return; }
  const key = on ? allowKey(email) : email;   // (removing: the key itself)
  try {
    await fb.dbM.set(fb.dbM.ref(fb.db, `admin/staging/allow/${key}`), on ? { email, by: 'admin', at: Date.now() } : null);
    const a = Object.assign({}, ctl.allow); if (on) a[key] = { email }; else delete a[key]; ctl.allow = a;
  } catch (e) { said(el, false, failed(e)); return; }
  render(); const c = document.getElementById('accessCard'); if (c) said(c.querySelector('[data-act="allowadd"]') || c, true, on ? 'Added' : 'Removed');
}

// ---------- game releases: Released or Admin only, per mini-game (releases/{type}, read by the game and the server) ----------
// A game not in the database is as the code has it (TEST_TYPES in src/games/index.js, from each game's meta.js: admin only until released here).
const TEST_TYPES = ['palette', 'longshot', 'bunch', 'rollfour', 'tripleup', 'thinice', 'plank', 'ringking', 'pipes', 'knockout', 'tallorder', 'balloon', 'abctac', 'strail', 'topcup', 'birdsong', 'marchband', 'patiojob', 'leftover', 'lumberjack', 'rampup', 'tippytray', 'fullhouse', 'crocbite', 'safetynet', 'pizza', 'geopin', 'beams', 'squads', 'chase', 'treasure', 'minusone', 'redlight', 'pageturn', 'stopwatch', 'frenzy', 'mpaint', 'psoccer', 'hippo', 'shark', 'fmerge', 'paintmix', 'mtiles', 'gumball', 'blox', 'colorwars', 'coinrace', 'roadhop', 'timeline', 'paintball', 'reversi', 'moles', 'hibachi-chef', 'hot-potato', 'barrel', 'doors', 'pint', 'gems', 'castle', 'tanks', 'jigsaw', 'hive', 'keydrop', 'trail', 'numbers', 'blocks', 'rally', 'rhythm', 'slice', 'cricket', 'toss', 'shuffle', 'marble', 'proll', 'heads', 'target', 'walls', 'mancala', 'twist', 'pegs', 'mahjong', 'faces', 'split', 'maze', 'homer', 'reels', 'bridge', 'piggy', 'shell', 'wtiles', 'claw', 'duck', 'pusher', 'poker', 't31', 'rummy', 'rps', 'shut', 'combo', 'bglite', 'scc', 'bullseye', 'echo', 'plinko', 'pong', 'trivia', 'oddone', 'dash', 'lane', 'golf', 'pool', 'bowling', 'craps', 'takeover', 'flood', 'seating', 'districts', 'shelves', 'roads', 'flap', 'chopper', 'patterns', 'wheels', 'sniff', 'headcount', 'flash', 'snapshot', 'skyhop', 'scoop', 'pinball', 'clash', 'hex', 'apple', 'muncher', 'swarm', 'bricks', 'snake', 'dominoes', 'war', 'scratch', 'bingo'];   // (as engine.js has them; the switches cover every game the stats know)
const isReleased = t => (ctl.releases && typeof ctl.releases[t] === 'boolean' ? ctl.releases[t] : !TEST_TYPES.includes(t));
// Per platform (src/core/client.js): a released game can be switched off on iOS alone (releases/platform/ios/{type} false);
// on means as released. The web has no switch of its own: a game is off there by un-releasing it.
const iosOff = t => !!(ctl.releases && ctl.releases.platform && ctl.releases.platform.ios && ctl.releases.platform.ios[t] === false);
// A game's status (src/core/games.js gameStatus), one of five (24 December 2026, Jared), each worked out from the switches:
// In lineup (released), Deprioritized (releases/depri/{type}: dealt to nobody, the admin included), Ready for release
// (releases/ready/{type}, or Coming soon, so a game voted in is ready by itself; dealt as a Testing game is), Out of
// lineup (outLineup/{type}: was released and left; premium members play it), else Testing (admin only).
const depriOf = t => !isReleased(t) && !!(ctl.releases && ctl.releases.depri && ctl.releases.depri[t] === true);
const flagOn = (node, t) => !!(ctl.releases && ctl.releases[node] && ctl.releases[node][t] === true);
const statusOf = t => (isReleased(t) ? 'released' : depriOf(t) ? 'depri' : flagOn('ready', t) || soonSet(t) ? 'ready' : outShown(t) ? 'out' : 'testing');
const STATUS = [['released', 'In lineup'], ['out', 'Out of lineup'], ['ready', 'Ready for release'], ['testing', 'Testing'], ['depri', 'Deprioritized']];
const STATUS_BADGE = { released: ['rel', 'In lineup'], out: ['out', 'Out of lineup'], ready: ['rdy', 'Ready'], testing: ['adm', 'Testing'], depri: ['dep', 'Deprioritized'] };
// Leaving soon (releases/leaving/{type}: true, or a plain date; src/core/games.js leavingOn): a banner across the game's
// card in the Game lineup's In rotation list, on each platform where it is released. A leaving date also takes it out on
// that New York day (inRotation, and the server's minute sweep sets it to Testing: scheduleDue), as a release date
// releases it; with no date it deals nothing differently. With no date of its own the banner names the removal day,
// where one is set. Only for a released game; un-releasing it clears the flag.
const leaveRaw = t => (ctl.releases && ctl.releases.leaving ? ctl.releases.leaving[t] : undefined);
// Coming soon (releases/soon/{type} true: the main menu's Game lineup, src/core/games.js soonOn): shown on a platform only
// where the game is not released there, so a game is never Released and Coming soon on one platform. Released everywhere
// (web, and iOS on): the switch is off and can't be set; released on the web with iOS off: coming soon on iOS alone.
const soonRaw = t => (ctl.releases && ctl.releases.soon ? ctl.releases.soon[t] : undefined);
const SOON_RE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const soonSet = t => soonRaw(t) === true || (typeof soonRaw(t) === 'string' && SOON_RE.test(soonRaw(t)));
const soonDateOf = t => (typeof soonRaw(t) === 'string' && SOON_RE.test(soonRaw(t)) ? soonRaw(t) : '');   // the release date (a plain date, display only)
const todayLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const soonLate = t => soonShown(t) && !!soonDateOf(t) && soonDateOf(t) <= nyDayAdmin();   // its date (New York's) has come and the switch is not written yet: the server's minute sweep releases it
const soonWhere = t => (depriOf(t) ? '' : !isReleased(t) ? 'web, iOS' : iosOff(t) ? 'iOS' : '');   // the platforms it may be coming soon on (never a deprioritized game)
const soonShown = t => soonSet(t) && !!soonWhere(t);
const leaveSet = t => leaveRaw(t) === true || (typeof leaveRaw(t) === 'string' && SOON_RE.test(leaveRaw(t)));
const leaveDateOf = t => (typeof leaveRaw(t) === 'string' && SOON_RE.test(leaveRaw(t)) ? leaveRaw(t) : '');
const leaveShown = t => leaveSet(t) && isReleased(t);
// Remove from rotation (src/core/games.js inRotation: releases/retire/all/{type} everywhere, releases/retire/ios/{type} on iOS
// alone, as release is): a plain day, New York's as the numbers are; from that day the game is dealt to no new match there
// (as if un-released: off everywhere, or off on iOS), while a match already dealt keeps it. Cleared: as before.
const RET_PLATS = [['all', 'Everywhere'], ['ios', 'iOS']];
const retRaw = (p, t) => { const r = ctl.releases && ctl.releases.retire && ctl.releases.retire[p]; const v = r ? r[t] : undefined; return typeof v === 'string' && SOON_RE.test(v) ? v : ''; };
const nyDayAdmin = () => { try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); } catch (e) { return todayLocal(); } };
const retGone = (p, t) => !!retRaw(p, t) && nyDayAdmin() >= retRaw(p, t);
const shortDay = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
const retBadges = t => RET_PLATS.map(([p, lab]) => retRaw(p, t) ? badge('ret', `${retGone(p, t) ? 'Retired' : 'Leaves ' + esc(shortDay(retRaw(p, t)))}${p === 'ios' ? ' on iOS' : ''}`) : '').join('');
function retireList() {
  const out = [], r = (ctl.releases && ctl.releases.retire) || {};
  for (const [p] of RET_PLATS) for (const t of Object.keys(r[p] || {})) if (retRaw(p, t) && GAMES[t]) out.push({ t, p, date: retRaw(p, t) });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : GAMES[a.t].localeCompare(GAMES[b.t])));
}
// What changes by itself, soonest first: release dates and leaving dates (the removals have their own card, with Clear).
function upcomingCard() {
  const rows = Object.keys(GAMES).flatMap(t => [soonShown(t) && soonDateOf(t) ? [soonDateOf(t), t, 'Released', soonWhere(t)] : null, leaveShown(t) && leaveDateOf(t) ? [leaveDateOf(t), t, 'Leaves the lineup', 'Everywhere'] : null]).filter(Boolean)
    .sort((a, b) => a[0].localeCompare(b[0]) || GAMES[a[1]].localeCompare(GAMES[b[1]]));
  return `<div class="card" id="upcomingCard"><h2>Coming up</h2>${rows.length ? `<div class="tw"><table class="tbl"><thead><tr><th>Game</th><th>Day (New York)</th><th>What happens</th><th>Where</th></tr></thead><tbody>${rows.map(([d, t, what, on]) => `<tr><td><a href="#games/${t}">${esc(GAMES[t])}</a></td><td>${esc(d)}</td><td>${what}</td><td>${esc(on)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="note">No release or leaving dates set. Set one on a game\'s page, under Release.</p>'}</div>`;
}
function retireCard() {
  const list = retireList();
  if (!list.length) return '';
  const row = x => `<tr><td><a href="#games/${x.t}">${esc(GAMES[x.t])}</a></td><td>${x.p === 'ios' ? 'iOS' : 'Everywhere'}</td><td>${esc(x.date)}</td><td>${retGone(x.p, x.t) ? badge('ret', 'Out of rotation') : badge('soon', 'Scheduled')}</td><td><button class="btn sm" data-retclear="${x.t}" data-p="${x.p}">Clear</button></td></tr>`;
  return `<div class="card" id="retireCard"><div class="row"><h2>Scheduled removals</h2><span class="note" style="margin:0">${list.length}</span></div>
    <div class="tw"><table class="tbl"><thead><tr><th>Game</th><th>Where</th><th>From (New York day)</th><th>Status</th><th></th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>
    <p class="note">From its day a game is dealt to no new match there (the Mini-games checklists, Find Match, friend rooms, the Game lineup); matches already under way keep it. Clear puts it back as its release switches say.</p></div>`;
}
// What players get today, as the game and the server read the switches (core/games.js inRotation, New York's day: release
// dates reached are released, removal days reached are off), with what is scheduled next.
function effectiveLine(t) {
  if (!GCORE) return '';
  const eff = GCORE.inRotation(ctl.releases || {}, nyDayAdmin()), w = GCORE.releasedOn(t, eff, 'web'), i = GCORE.releasedOn(t, eff, 'ios');
  const now = w && i ? 'released on web and iOS' : w ? 'released on the web, not on iOS' : i ? 'released on iOS, not on the web' : depriOf(t) ? 'deprioritized: dealt to nobody' : statusOf(t) === 'out' ? 'out of lineup: premium members only' : statusOf(t) === 'ready' ? 'not released yet (admin only until it is)' : 'not released (admin only)';
  const next = [soonDateOf(t) && soonDateOf(t) > nyDayAdmin() ? `releases ${shortDay(soonDateOf(t))}` : '', leaveShown(t) && leaveDateOf(t) && leaveDateOf(t) > nyDayAdmin() ? `leaves ${shortDay(leaveDateOf(t))}` : '', ...RET_PLATS.map(([p, lab]) => (retRaw(p, t) && !retGone(p, t) ? `leaves ${p === 'ios' ? 'iOS ' : ''}${shortDay(retRaw(p, t))}` : ''))].filter(Boolean);
  return `<p class="note eff" id="effLine"><b>Players now:</b> ${esc(now)}${next.length ? ` · scheduled: ${esc(next.join(', '))} (New York day; applied within a minute, no page needed)` : ''}</p>`;
}
// A game's release switches, at the top of its page (#games/<type>): the web's (Released or Admin only) and iOS's (on, or off for a released game).
function releaseCard(t) {
  const on = isReleased(t), ios = !iosOff(t), m = META[t] || {};
  const from = m.minVersion && m.minVersion !== '1.0.0' ? ` · <span class="mv">from client ${esc(m.minVersion)}</span>` : '';
  return `<div class="card ctl" id="relCard"><div class="row"><h2>Release</h2>${protBadge(t)}
      <span class="relst" role="radiogroup" aria-label="Status">${STATUS.map(([k, lab]) => `<label class="stopt st-${k}"><input type="radio" name="relst" value="${k}" data-rel="${t}"${statusOf(t) === k ? ' checked' : ''}><b>${lab}</b></label>`).join('')}</span>
      <label class="sw ios"><input type="checkbox" data-relios="${t}"${ios ? ' checked' : ''}><span class="${ios ? 'good' : ''}">${ios ? 'iOS on' : 'iOS off'}</span></label>
      <label class="sw soon"><input type="checkbox" data-soon="${t}"${soonShown(t) ? ' checked' : ''}${soonWhere(t) ? '' : ' disabled'}><span class="${soonShown(t) ? 'good' : ''}">${soonShown(t) ? 'Coming soon' + (soonWhere(t) === 'iOS' ? ' on iOS' : '') : soonWhere(t) ? 'Not coming soon' : depriOf(t) ? 'Coming soon: deprioritized' : 'Coming soon: released'}</span></label>
      <label class="rf soondate"><span>Release date</span><input type="date" data-soondate="${t}" value="${esc(soonDateOf(t))}"${soonShown(t) ? '' : ' disabled'}></label></div>
    <div class="row leaverow"><label class="sw leave"><input type="checkbox" data-leaving="${t}"${leaveShown(t) ? ' checked' : ''}${on ? '' : ' disabled'}><span class="${leaveShown(t) ? 'good' : ''}">${leaveShown(t) ? 'Leaving soon' : on ? 'Not leaving' : 'Leaving soon: not released'}</span></label>
      <label class="rf leavedate"><span>Leaving date</span><input type="date" data-leavedate="${t}" value="${esc(leaveDateOf(t))}"${leaveShown(t) ? '' : ' disabled'}></label>${leaveShown(t) && !leaveDateOf(t) && retRaw('all', t) ? `<span class="note" style="margin:0">Banner: the removal day, ${esc(shortDay(retRaw('all', t)))}</span>` : ''}</div>
    <div class="row retrow"><h3>Remove from rotation</h3>${RET_PLATS.map(([p, lab]) => `<label class="rf"><span>${lab}${retGone(p, t) ? ' (out)' : ''}</span><input type="date" data-retire="${p}" data-rt="${t}" value="${esc(retRaw(p, t))}"></label>${retRaw(p, t) ? `<button class="btn sm" data-retclear="${t}" data-p="${p}">Clear</button>` : ''}`).join('')}</div>
    ${effectiveLine(t)}${soonLate(t) ? `<p class="note warn" id="soonLate">The release date (${esc(soonDateOf(t))}) has come: the game goes live within a minute (the server's sweep releases it).</p>` : ''}
    <p class="note">${esc(catName(t))} · ${esc((m.info && m.info.hint) || '')}${from}</p>
    <p class="note">A tap releases or un-releases at once, for new matches; matches under way are not affected. Admin only: the game exists for nobody but you (not in the Advanced checklist, How to Play, random draws, Find Match or anyone else's rooms); you play it in local matches and friend games you host, and your guest plays it in that match only. Find Match deals released games only, even for you; squares of admin-only games are counted under "Admin-only games (testing)" in the stats. iOS off keeps a released game out of the iOS app (its local matches, and any online match with an iOS player in it) while the web still has it: it only ever takes a released game away from iOS, never gives iOS one the web lacks.</p>
    <p class="note">Coming soon lists the game first in the main menu's Game lineup, on each platform where it is not released (never Released and Coming soon on one platform), with a sticker from its release date as each player's own day has it ("Out today!", "Coming tomorrow", "Coming Wednesday", "Coming Dec 3"; no date, or a date passed: "Coming soon"). On its release date (New York's day) the game is released by itself, everywhere it was coming soon, within a minute (the server's minute sweep writes the switches; no page needs to be open). Releasing it everywhere takes it off Coming soon.</p>
    <p class="note">Status: In lineup (released, everyone), Out of lineup (was in the lineup and left: premium members still play it; a game that leaves by a vote or a Leaving date lands here by itself), Ready for release (done, not released yet: you alone play it; a game voted in or marked Coming soon lands here by itself, and a vote's list shows these first), Testing (admin only) or Deprioritized (dealt to nobody, you included; its page and numbers stay here). A game has one status: picking one clears the others, and only a game Ready for release or off on iOS can be Coming soon.</p>
    <p class="note">Leaving soon puts a banner across the game's card in the Game lineup's In rotation list, with its day as each player's own day has it ("Leaving today", "Leaving tomorrow", "Leaving Friday", "Leaving Dec 3"; no date, or a date passed: "Leaving soon"; no date of its own: its Remove from rotation day, where one is set). With a Leaving date the game also leaves on that day by itself (New York's day, within a minute, no page needed: it is set to Testing everywhere and the flag cleared), as a Release date releases it; matches already under way keep it. With no date it is a banner alone. Un-releasing it clears the flag.</p>
    <p class="note">Remove from rotation: from that day (New York's) the game is dealt to no new match, everywhere or on iOS alone, as if un-released there (the server's minute sweep then switches it off and clears the date); matches already under way keep it. Clear: back to what the switches above say. Scheduled removals are listed on Schedule & votes.</p></div>`;
}
// A game's Game lineup card (the main menu's lineup, src/ui/lineup.js): where it sits from luck (1) to skill (5) and race or
// head-to-head. Its meta.js gives the defaults (luckSkill, format); Save keeps only what differs from them at
// config/lineup/{type} (public read, admin write: database.rules.json), which every page reads as it starts; Reset to
// defaults clears them. The card's words (the back's line, config/lineup/{type}/blurb) are edited on Game text alone
// (#text, src/admin/gametext.js): shown here, kept as they are by Save and Reset. Display, not a rule: no settings
// version (bumpVersion is for what a square is dealt with), and saved on its own, apart from the page's Save.
const luDef = t => { const m = META[t] || {}; return { blurb: m.lineupBlurb || '', luckSkill: m.luckSkill || 3, format: m.format === 'race' ? 'race' : 'shared' }; };
const luSaved = t => ((ctl.lineup || {})[t]) || {};
const luNow = t => Object.assign(luDef(t), luSaved(t));
const LU_LS = [[1, 'Pure luck'], [2, 'Mostly luck'], [3, 'Half and half'], [4, 'Mostly skill'], [5, 'Pure skill']];
function lineupCard(t) {
  const v = luNow(t), d = luDef(t), sv = luSaved(t), ch = sv.luckSkill !== undefined || sv.format !== undefined;
  return `<div class="card ctl" id="lineupCard"><div class="row"><h2>Lineup card</h2>${ch ? badge('chg', 'changed') : ''}</div>
    <div class="rform luform">
      <div class="rf lublurb"><span>Back of the card</span><p class="lushow">${esc(v.blurb)}</p><small><a href="#text" data-txjump="${t}">Edit on Game text</a>${sv.blurb !== undefined ? ' · overridden there' : ''}</small></div>
      <label class="rf${sv.luckSkill !== undefined ? ' chg' : ''}"><span>Luck or skill</span><select data-luls="${t}">${LU_LS.map(([k, lab]) => `<option value="${k}"${k === v.luckSkill ? ' selected' : ''}>${k} · ${lab}</option>`).join('')}</select><small>Default ${d.luckSkill}</small></label>
      <label class="rf${sv.format !== undefined ? ' chg' : ''}"><span>Format</span><select data-lufmt="${t}">${[['race', 'Race (each their own board)'], ['shared', 'Head-to-head (one shared board)']].map(([k, lab]) => `<option value="${k}"${k === v.format ? ' selected' : ''}>${lab}</option>`).join('')}</select><small>Default ${d.format === 'race' ? 'Race' : 'Head-to-head'}</small></label>
    </div>
    <div class="tbar"><button class="btn go" data-lusave="${t}">Save card</button><button class="btn" data-lureset="${t}"${ch ? '' : ' disabled'}>Reset to defaults</button></div>
    <p class="note">The back of this game's card in the main menu's Game lineup: its words (edited on Game text), a luck-to-skill meter (five pips, this one filled) and a Race or Head-to-head tag. Saved on its own (not with the settings below, and no new settings version); every player's page reads it as it starts. Reset to defaults: the meter and the tag back to the game's meta.js (the words stay as Game text has them).</p></div>`;
}
async function saveLineup(t, btn, reset) {
  const ls = app.querySelector(`[data-luls="${t}"]`), fm = app.querySelector(`[data-lufmt="${t}"]`), d = luDef(t), sv = luSaved(t);
  const out = typeof sv.blurb === 'string' ? { blurb: sv.blurb } : {};   // (the words are Game text's: kept as they are)
  if (!reset) {
    const k = ls ? Number(ls.value) : d.luckSkill, f = fm ? fm.value : d.format;
    if (Number.isInteger(k) && k >= 1 && k <= 5 && k !== d.luckSkill) out.luckSkill = k;
    if ((f === 'race' || f === 'shared') && f !== d.format) out.format = f;
  }
  btn.disabled = true;
  try {
    await fb.dbM.set(fb.dbM.ref(fb.db, `config/lineup/${t}`), Object.keys(out).length ? out : null);
    const all = Object.assign({}, ctl.lineup); if (Object.keys(out).length) all[t] = out; else delete all[t];
    ctl.lineup = all;
  } catch (e) { said(btn, false, failed(e)); return; }
  render(); said(app.querySelector(`[data-lusave="${t}"]`) || btn, true, reset ? 'Back to the defaults' : 'Saved');
}
// ---------- Platforms (the top of the Games page): the clients' minimum versions and the Super Chaos switch, neither a game's own ----------
function superChaosCard() {
  const sc = !!(ctl.releases && ctl.releases.superchaos === true);   // the Super Chaos mode: admin only until released here (releases/superchaos)
  return `<div class="card ctl" id="scCard"><div class="row"><h2>Super Chaos mode</h2><label class="sw"><input type="checkbox" data-rel="superchaos"${sc ? ' checked' : ''}><span class="${sc ? 'good' : ''}">${sc ? 'Released' : 'Admin only'}</span></label></div>
    <p class="note">Super Chaos is switched off in the code for everyone, you included (src/core/config.js SUPER_CHAOS_ENABLED): every match is Classic, Find Match too, and no Mode selector shows, whatever this switch says. Its code and settings are kept; once the code switch is back on, this switch decides again (off: Classic only; on: the Mode selector for everyone).</p></div>`;
}
async function saveRelIos(el) {
  const t = el.dataset.relios, on = el.checked, lab = el.nextElementSibling;
  if (lab) { lab.textContent = on ? 'iOS on' : 'iOS off'; lab.className = on ? 'good' : ''; }
  try {
    await fb.dbM.set(fb.dbM.ref(fb.db, `releases/platform/ios/${t}`), on ? null : false);   // (on: nothing stored, as released)
    const pl = Object.assign({}, ctl.releases.platform), io = Object.assign({}, pl.ios);
    if (on) delete io[t]; else io[t] = false;
    pl.ios = io; ctl.releases = Object.assign({}, ctl.releases, { platform: pl });
    await clearSoonIfEverywhere(t);
  } catch (e) { render(); said(el, false, failed(e)); return; }
  render(); said(app.querySelector(`[data-relios="${t}"]`) || el, true, 'Saved');
}
// ---------- clients: the oldest version still allowed to play, per platform (config/clients { web, ios }) ----------
// A client below its platform's minimum shows "Please update" instead of the game, and the server refuses it a new match.
// The web page always runs the code's own version (it is served from the latest deploy), so its minimum can never be
// above that; the app runs the version it was built with until the player updates it.
// Two of them: config/online for playing other people alone (the computer, Same phone and games under way stay open), and
// config/clients for everything.
function clientsCard() {
  const cur = CLIENT ? CLIENT.CLIENT_VERSION : '?', at = { online: ctl.online || {}, clients: ctl.clients || {} };
  const f = (node, p, label) => `<label class="rf"><span>${label}</span><input type="text" inputmode="decimal" placeholder="none" data-clientnode="${node}" data-clientmin="${p}" value="${esc(at[node][p] || '')}"></label>`;
  const form = node => `<div class="rform">${f(node, 'web', 'Web: minimum')}${f(node, 'ios', 'iOS: minimum')}<button class="btn" data-clientsave="${node}">Save</button></div>`;
  return `<div class="card ctl" id="clientsCard"><h2>Minimum app version</h2>
    <p class="note"><b>Set an iOS minimum only once that version can be downloaded from the App Store.</b> Before that, nobody can update to it. Empty means no minimum.</p>
    <h3>To play other people</h3>
    <p class="note">Older versions can't start a game against a person. They can still play the computer and finish the games they have going.</p>${form('online')}
    <h3>To play at all</h3>
    <p class="note">Older versions show only "Please update", the computer included. Keep this for emergencies.</p>${form('clients')}
    <p class="note">This code is version <b>${esc(cur)}</b> (src/core/client.js CLIENT_VERSION), the most the web's minimum can be. A new game in the lineup needs no minimum: online matches deal only games both players' versions have. Use one when a change would not work between an old version and a new one.</p></div>`;
}
async function saveClients(btn) {
  const out = {}, node = btn.dataset.clientsave === 'online' ? 'online' : 'clients';
  for (const el of app.querySelectorAll(`input[data-clientnode="${node}"]`)) {
    const p = el.dataset.clientmin, v = el.value.trim();
    if (!v) continue;
    if (!CLIENT.versionOk(v)) { said(btn, false, `${p}: a version such as 1.2.0`); return; }
    if (p === 'web' && CLIENT.cmpVersion(v, CLIENT.CLIENT_VERSION) > 0) { said(btn, false, `Web: at most ${CLIENT.CLIENT_VERSION}, the version it runs`); return; }
    out[p] = v;
  }
  btn.disabled = true;
  try { await fb.dbM.set(fb.dbM.ref(fb.db, `config/${node}`), Object.keys(out).length ? out : null); ctl[node] = out; } catch (e) { btn.disabled = false; said(btn, false, failed(e)); return; }
  render(); said(app.querySelector(`[data-clientsave="${node}"]`) || btn, true, 'Saved');
}
// ---------- live updates: the iOS app takes the site's newer game by itself (config/live { ios: false } stops it; src/net/liveupdate.js) ----------
function liveCard() {
  const on = !(ctl.live && ctl.live.ios === false);
  return `<div class="card ctl" id="liveCard"><h2>Live app updates</h2>
    <p>Now: <b>${on ? 'On' : 'Off'}</b></p>
    <div class="rform"><button class="btn" data-livesave="${on ? 'off' : 'on'}">${on ? 'Turn off' : 'Turn on'}</button></div>
    <p class="note">On, the iPhone app downloads each new ${STAGING ? 'staging deploy' : 'release'} by itself and changes over when it is next opened, or once it is put away from the main menu. Never during a match. Off, phones stay on the version they have.</p>
    <p class="note">Turning it off does not undo an update a phone already has. To take back a bad one, undo the change and ${STAGING ? 'deploy' : 'release'} again. New Apple features (such as a new kind of purchase or notification) still need the App Store.</p></div>`;
}
async function saveLive(btn) {
  const live = { ios: btn.dataset.livesave === 'on' };
  btn.disabled = true;
  try { await fb.dbM.set(fb.dbM.ref(fb.db, 'config/live'), live); ctl.live = live; } catch (e) { btn.disabled = false; said(btn, false, failed(e)); return; }
  render(); said(app.querySelector('[data-livesave]') || btn, true, 'Saved');
}
// Released on every platform now: the Coming soon flag goes (a game is never both on one platform).
async function clearSoonIfEverywhere(t) {
  if (!soonSet(t) || soonWhere(t)) return;
  await fb.dbM.set(fb.dbM.ref(fb.db, `releases/soon/${t}`), null);
  const so = Object.assign({}, ctl.releases.soon); delete so[t];
  ctl.releases = Object.assign({}, ctl.releases, { soon: so });
}
async function saveSoon(el) {
  const t = el.dataset.soon || el.dataset.soondate, dateEl = app.querySelector(`[data-soondate="${t}"]`), date = dateEl && SOON_RE.test(dateEl.value) ? dateEl.value : '';
  const on = (el.dataset.soon ? el.checked : soonSet(t)) && !!soonWhere(t);
  try {
    await fb.dbM.set(fb.dbM.ref(fb.db, `releases/soon/${t}`), on ? (date || true) : null);   // (true: coming soon with no date; a date: its sticker)
    const so = Object.assign({}, ctl.releases && ctl.releases.soon);
    if (on) so[t] = date || true; else delete so[t];
    ctl.releases = Object.assign({}, ctl.releases, { soon: so });
  } catch (e) { render(); said(el, false, failed(e)); return; }
  render(); said(app.querySelector(`[data-soon="${t}"]`) || el, true, 'Saved');
}
// Out of lineup (December 2026, Jared): a game that was in the lineup and left it (outLineup/{type}, ms; the server stamps it
// as the game is un-released and clears it as it is released): shown on everyone's Game lineup, played by premium members.
// 0: un-released here as Testing or Ready for release, never out of lineup (the server's stamp leaves a 0 alone).
const outShown = t => Number(ctl.outLineup && ctl.outLineup[t]) > 0;
async function saveLeaving(el) {
  const t = el.dataset.leaving || el.dataset.leavedate, dateEl = app.querySelector(`[data-leavedate="${t}"]`), date = dateEl && SOON_RE.test(dateEl.value) ? dateEl.value : '';
  if (!GAMES[t]) return;
  const on = (el.dataset.leaving ? el.checked : leaveSet(t)) && isReleased(t);
  try {
    await fb.dbM.set(fb.dbM.ref(fb.db, `releases/leaving/${t}`), on ? (date || true) : null);   // (true: leaving with no date of its own; a date: its banner)
    const lv = Object.assign({}, ctl.releases && ctl.releases.leaving);
    if (on) lv[t] = date || true; else delete lv[t];
    ctl.releases = Object.assign({}, ctl.releases, { leaving: lv });
  } catch (e) { render(); said(el, false, failed(e)); return; }
  render(); said(app.querySelector(`[data-leaving="${t}"]`) || el, true, 'Saved');
}
async function saveRetire(el, clear) {
  const t = el.dataset.rt || el.dataset.retclear, p = el.dataset.retire || el.dataset.p, date = clear ? '' : (SOON_RE.test(el.value) ? el.value : '');
  if (!GAMES[t] || !['all', 'ios'].includes(p)) return;
  if (!clear && !date) { said(el, false, 'Pick a day'); return; }
  try {
    await fb.dbM.set(fb.dbM.ref(fb.db, `releases/retire/${p}/${t}`), date || null);
    const r = JSON.parse(JSON.stringify((ctl.releases && ctl.releases.retire) || {}));
    r[p] = r[p] || {}; if (date) r[p][t] = date; else delete r[p][t];
    ctl.releases = Object.assign({}, ctl.releases, { retire: r });
  } catch (e) { render(); said(el, false, failed(e)); return; }
  render(); said(app.querySelector(`[data-retire="${p}"][data-rt="${t}"]`) || el, true, date ? 'Scheduled' : 'Cleared');
}
async function saveRelease(el) {
  const t = el.dataset.rel, radio = el.type === 'radio', st = radio ? el.value : (el.checked ? 'released' : 'testing'), on = st === 'released', lab = radio ? null : el.nextElementSibling;   // (no confirmation: a tap releases or un-releases at once)
  if (radio && !STATUS.some(([k]) => k === st)) return;
  if (lab) { lab.textContent = on ? 'Released' : 'Admin only'; lab.className = on ? 'good' : ''; }
  const put = (path, v) => fb.dbM.set(fb.dbM.ref(fb.db, path), v);
  const drop = (node, k) => { const o = Object.assign({}, ctl.releases[node]); delete o[k]; ctl.releases = Object.assign({}, ctl.releases, { [node]: o }); };
  try {
    if (radio && !on) {   // (before the switch: the server stamps a game out of lineup as it is un-released, but for one marked 0)
      const at = st === 'out' ? (outShown(t) ? null : Date.now()) : isReleased(t) || (outShown(t) && st !== 'depri') ? 0 : null;
      if (at !== null) { await put(`outLineup/${t}`, at); ctl.outLineup = Object.assign({}, ctl.outLineup, { [t]: at }); }
    }
    await put(`releases/${t}`, on);
    ctl.releases = Object.assign({}, ctl.releases, { [t]: on });
    if (radio) {
      if (on) { const o = Object.assign({}, ctl.outLineup); delete o[t]; ctl.outLineup = o; }   // (as the server's outLineupSync will have it)
      for (const node of ['depri', 'ready']) {   // each a flag on a game not released, the status picked its own alone
        const want = st === node, had = flagOn(node, t);
        if (want === had) continue;
        await put(`releases/${node}/${t}`, want ? true : null);
        if (want) ctl.releases = Object.assign({}, ctl.releases, { [node]: Object.assign({}, ctl.releases[node], { [t]: true }) }); else drop(node, t);
      }
      if (!on && st !== 'ready' && soonSet(t)) { await put(`releases/soon/${t}`, null); drop('soon', t); }   // (Coming soon is a game ready for release)
    }
    if (!on && leaveSet(t)) { await fb.dbM.set(fb.dbM.ref(fb.db, `releases/leaving/${t}`), null); drop('leaving', t); }   // (leaving is for a released game)
    await clearSoonIfEverywhere(t);
  } catch (e) { render(); said(el, false, failed(e)); return; }
  render(); said(el, true, 'Saved');
}
// ---------- the runners' tuning: Dash and Lane Rush (config/run, read by the game and the server) ----------
// The difficulty of each runner lives here; a change applies to squares dealt from then on (a square
// under way keeps the values it was dealt with). The tracker shows what the squares played so far say:
// how many runs a finish takes, how far a run goes, and where the crashes cluster.
const RUN_TYPES = ['dash', 'lane', 'flap', 'chopper'];
const RUN_DEFAULTS = { dash: { target: 550, v0: 13, ramp: 3, gapMin: 18, gapMax: 32, mix: { rock: 30, crate: 20, spike: 20, flyer: 20, pair: 10 } }, lane: { target: 1000, v0: 27, ramp: 2.7, gapMin: 10, gapMax: 18, mix: { one: 50, two: 50 } }, flap: { target: 450, v0: 6, ramp: 1.5, gapMin: 9, gapMax: 12, mix: { wide: 10, mid: 40, narrow: 50 } }, chopper: { target: 1000, v0: 14.4, ramp: 1.6, gapMin: 22, gapMax: 40, mix: { none: 10, small: 50, big: 40 }, cave0: 5.6, cave1: 3.4 } };   // (as the game's meta.js has them)
const RUN_FIELDS = [['target', 'Target distance (m)', 200, 5000], ['v0', 'Starting speed (m/s)', 3, 30], ['ramp', 'Speed ramp (m/s more per 100 m)', 0, 10], ['gapMin', 'Obstacle spacing, min (m)', 8, 200], ['gapMax', 'Obstacle spacing, max (m)', 10, 400]];
const RUN_MIX = { dash: [['rock', 'Rocks'], ['crate', 'Crates'], ['spike', 'Spikes'], ['flyer', 'Low flyers'], ['pair', 'Pairs']], lane: [['one', 'Rows with one car'], ['two', 'Rows with two cars']], flap: [['wide', 'Wide gaps'], ['mid', 'Middle gaps'], ['narrow', 'Narrow gaps']], chopper: [['none', 'No block'], ['small', 'Small blocks'], ['big', 'Big blocks']] };
const RUN_EXTRA = { chopper: [['cave0', 'Cave height at the start (sky is 10)', 3, 9.5], ['cave1', 'Cave height at the finish (sky is 10)', 2.5, 9.5]] };   // a runner's own settings
const RUN_BIN = 50;
function runCfg(t) {
  const raw = (ctl.runCfg && ctl.runCfg[t]) || {}, d = RUN_DEFAULTS[t], out = { mix: {} };
  for (const [k] of RUN_FIELDS.concat(RUN_EXTRA[t] || [])) out[k] = Number.isFinite(Number(raw[k])) && raw[k] !== null && raw[k] !== '' ? Number(raw[k]) : d[k];
  for (const [k] of RUN_MIX[t]) out.mix[k] = raw.mix && Number.isFinite(Number(raw.mix[k])) ? Number(raw.mix[k]) : d.mix[k];
  return out;
}
const runSums = t => (P && model ? P.X.runStats(scopeOf(), t, RUN_BIN) : { runs: 0, distSum: 0, finishes: 0, finishRuns: 0, crash: {} });   // the squares under the page's filters (src/admin/metrics.js)
function runnerCard(t) {   // one runner's card, on its page (#games/<type>): its numbers so far and its config/run fields (saved by the page's Save)
  const kpi = (label, big, sub) => `<div class="card kpi"><small>${label}</small><b>${big}</b>${sub ? `<span>${sub}</span>` : ''}</div>`;   // (as the dashboard's own, which lives inside render)
  {
    const c = runCfg(t), s = runSums(t), name = GAMES[t];
    const fields = RUN_FIELDS.concat(RUN_EXTRA[t] || []).map(([k, l, lo, hi]) => `<label class="rf"><span>${l}</span><input type="number" step="any" min="${lo}" max="${hi}" data-runcfg="${t}:${k}" value="${c[k]}"></label>`).join('');
    const mix = RUN_MIX[t].map(([k, l]) => `<label class="rf"><span>${l}</span><input type="number" step="1" min="0" max="1000" data-runcfg="${t}:mix.${k}" value="${c.mix[k]}"></label>`).join('');
    const bins = []; for (let b = 0; b < c.target; b += RUN_BIN) bins.push([b, n(s.crash[b])]);
    const max = Math.max(1, ...bins.map(x => x[1])), crashes = bins.reduce((a, x) => a + x[1], 0);
    const chart = crashes ? `<div class="rbins" aria-label="Crashes per ${RUN_BIN} m">${bins.map(([b, k]) => `<div class="rbin" title="${b}-${b + RUN_BIN} m: ${k} crash${k === 1 ? '' : 'es'}"><i style="height:${Math.round(100 * k / max)}%"></i>${b % 200 === 0 ? `<small>${b}</small>` : ''}</div>`).join('')}</div>` : '<p class="dim">No crashes recorded yet.</p>';
    return `<div class="card ctl" id="runCard"><h2>${esc(name)} tuning</h2>
      <p class="note">A race to the target distance, one run a move. Obstacle spacing is the posts' spacing in Flap and the blocks' in Chopper (the mix decides each one's gap, or the block's size, or none). Everything here goes to the game and the server at once and applies to squares dealt from then on (a square under way keeps its values). The mix numbers are weights (any scale). Aim: an average player finishes in 3-6 runs, most runs lasting 10-25 seconds; the crash chart (every ${RUN_BIN} m, every mode together) shows where the course bites.</p>
      <div class="rkpis">${kpi('Runs to finish', num(ratio(s.finishRuns, s.finishes)), `${s.finishes} square${s.finishes === 1 ? '' : 's'} finished`)}${kpi('Avg distance per run', s.runs ? Math.round(s.distSum / s.runs) + ' m' : '—', `${s.runs} run${s.runs === 1 ? '' : 's'}`)}${kpi('Crashes', crashes, 'where they cluster, below')}</div>
      ${chart}
      <div class="rform">${fields}${mix}</div></div>`;
  }
}
// The page's values for config/run/<type>: { value } to save, or { err } (every save and Test play reads the page this way).
function readRunCfg(t) {
  const out = { mix: {} };
  for (const el of app.querySelectorAll(`input[data-runcfg^="${t}:"]`)) {
    const k = el.dataset.runcfg.split(':')[1], v = Number(el.value);
    if (!Number.isFinite(v) || v < Number(el.min) || v > Number(el.max)) return { err: `${k}: a number from ${el.min} to ${el.max}` };
    if (k.startsWith('mix.')) out.mix[k.slice(4)] = Math.round(v); else out[k] = v;
  }
  if (out.gapMax < out.gapMin) return { err: 'The maximum spacing must be at least the minimum.' };
  if (!Object.values(out.mix).some(v => v > 0)) return { err: 'Give at least one obstacle kind a weight.' };
  return { value: out };
}
// ---------- Bullseye's tuning (config/bulls, read by the game and the server) ----------
// The board's three rings, their radii in wall units (the wall is 100 across): the whole board, its inner
// ring and the bullseye; how long a line takes to sweep across the wall at the start, and how much faster a
// player's lines get with each throw of theirs that scores. A change applies to squares dealt from then on.
// (The points and the computer's rates are the game's settings above.)
const BULL_DEFAULTS = { board: 32, mid: 17.5, bull: 6.5, sweep: 700, ramp: 1.15 };   // (as the game's meta.js has them)
const BULL_FIELDS = [['board', 'Board radius (wall is 100 across)', 16, 35, 'any'], ['mid', 'Inner ring radius', 5, 28, 'any'], ['bull', 'Bullseye radius', 1, 14, 'any'], ['sweep', 'Sweep across at the start (ms)', 400, 5000, '10'], ['ramp', 'Speed-up per scoring throw (x)', 1, 2, 'any']];
function bullsCard() {
  const stored = ctl.bullsCfg || {}, c = {};
  for (const [k] of BULL_FIELDS) {
    const raw = stored.mid == null && !['sweep', 'ramp'].includes(k) ? null : stored[k];   // (a stored config without the inner ring is the small moving board's: its radii are not this board's)
    c[k] = raw != null && raw !== '' && Number.isFinite(Number(raw)) ? Number(raw) : BULL_DEFAULTS[k];
  }
  const fields = BULL_FIELDS.map(([k, l, lo, hi, st]) => `<label class="rf"><span>${l}</span><input type="number" step="${st}" min="${lo}" max="${hi}" data-bullcfg="${k}" value="${c[k]}"></label>`).join('');
  return `<div class="card ctl" id="bullsCard"><h2>Bullseye tuning</h2>
    <p class="note">Bullseye: a dartboard on a wall 100 units across; a throw stops a sideways line, then an up-down line, and the dart lands where they cross. The bullseye scores 3, the inner ring 2, the outer ring 1; first to 7. Everything here goes to the game and the server at once and applies to squares dealt from then on. Aim: about 4-6 throws to win. Bigger rings or a slower sweep make it easier; the speed-up makes each scoring throw harder than the last.</p>
    <div class="rform">${fields}</div></div>`;
}
function readBullsCfg() {
  const out = {};
  for (const el of app.querySelectorAll('input[data-bullcfg]')) {
    const k = el.dataset.bullcfg, v = Number(el.value);
    if (!Number.isFinite(v) || v < Number(el.min) || v > Number(el.max)) return { err: `${k}: a number from ${el.min} to ${el.max}` };
    out[k] = v;
  }
  if (out.mid >= out.board) return { err: 'The inner ring must be smaller than the board.' };
  if (out.bull >= out.mid) return { err: 'The bullseye must be smaller than the inner ring.' };
  return { value: out };
}
// ---------- Peg Drop's target (config/plinko, read by the game and the server) ----------
const PLINKO_DEFAULTS = { target: 12 };   // (as the game's meta.js has it)
function plinkoCard() {
  const raw = ctl.plinkoCfg || {}, v = raw.target != null && Number.isFinite(Number(raw.target)) ? Number(raw.target) : PLINKO_DEFAULTS.target;
  return `<div class="card ctl" id="plinkoCard"><h2>Peg Drop tuning</h2>
    <p class="note">Peg Drop: the bins are worth 5, 3, 3, 2, 2, 1 and 1 points (the order drawn per square), the bonus peg 2; each player's points add up and the first to the target wins. Default 12. Applies to squares dealt from then on.</p>
    <div class="rform"><label class="rf"><span>Target (points to win)</span><input type="number" step="1" min="4" max="40" data-plinkocfg="target" value="${v}"></label></div></div>`;
}
function readPlinkoCfg() {
  const el = app.querySelector('input[data-plinkocfg="target"]'), v = Number(el && el.value);
  if (!Number.isInteger(v) || v < 4 || v > 40) return { err: 'Target: a whole number from 4 to 40' };
  return { value: { target: v } };
}
// ---------- Risky Rolls' die and target (config/pig, read by the game and the server) ----------
const PIG_DEFAULTS = { sides: 8, target: 51 };   // (as the game's meta.js has them)
function pigCard() {
  const raw = ctl.pigCfg || {}, sides = raw.sides === 6 || raw.sides === 8 ? raw.sides : PIG_DEFAULTS.sides, t = raw.target != null && Number.isFinite(Number(raw.target)) ? Number(raw.target) : PIG_DEFAULTS.target;
  return `<div class="card ctl" id="pigCard"><h2>Risky Rolls tuning</h2>
    <p class="note">Risky Rolls: roll as often as you dare, then bank; a number already rolled this turn loses the turn's points. The die (6 or 8 sides) and the score to bank to win. Default: 8 sides, 51. Applies to squares dealt from then on.</p>
    <div class="rform"><label class="rf"><span>Die</span><select data-pigcfg="sides">${[6, 8].map(n => `<option value="${n}"${n === sides ? ' selected' : ''}>${n} sides</option>`).join('')}</select></label><label class="rf"><span>Target (points to win)</span><input type="number" step="1" min="10" max="200" data-pigcfg="target" value="${t}"></label></div></div>`;
}
function readPigCfg() {
  const q = sel => { const el = app.querySelector(sel); return Number(el && el.value); }, sides = q('[data-pigcfg="sides"]'), t = q('[data-pigcfg="target"]');
  if (sides !== 6 && sides !== 8) return { err: 'Die: 6 or 8 sides' };
  if (!Number.isInteger(t) || t < 10 || t > 200) return { err: 'Target: a whole number from 10 to 200' };
  return { value: { sides, target: t } };
}
// ---------- Roads' honeycomb (config/roads, read by the game and the server) ----------
const ROADS_DEFAULTS = { layout: 'hex7' };   // (as the game's meta.js has it)
function roadsCard() {
  const raw = ctl.roadsCfg || {}, lay = raw.layout === 'hex4' || raw.layout === 'hex7' ? raw.layout : ROADS_DEFAULTS.layout;
  return `<div class="card ctl" id="roadsCard"><h2>Roads tuning</h2>
    <p class="note">Roads: claim an edge, then a random edge is blocked; the longest road wins. Every move uses two edges, so the honeycomb sets the length: 7 hexagons (30 edges) is about 7 to 8 moves each; the smaller 4 (19 edges) about 5 each. Default 7. Applies to squares dealt from then on.</p>
    <div class="rform"><label class="rf"><span>Honeycomb</span><select data-roadscfg="layout">${[['hex7', '7 hexagons (30 edges)'], ['hex4', '4 hexagons (19 edges)']].map(([v, l]) => `<option value="${v}"${v === lay ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div></div>`;
}
function readRoadsCfg() {
  const el = app.querySelector('[data-roadscfg="layout"]'), layout = el && el.value;
  if (layout !== 'hex7' && layout !== 'hex4') return { err: 'Honeycomb: 7 or 4 hexagons' };
  return { value: { layout } };
}
// ---------- the attention games' difficulty (config/headcount, config/flash, config/snapshot, read by the game and the server) ----------
const HEAD_DEFAULTS = { n1lo: 14, n1hi: 20, d1lo: 4, d1hi: 7, cross1: 1800, gap1: 430, n2lo: 18, n2hi: 25, d2lo: 7, d2hi: 11, cross2: 1800, gap2: 330, n3lo: 22, n3hi: 30, d3lo: 8, d3hi: 12, cross3: 2000, gap3: 300 };   // (as the game's meta.js has them)
const FLASH_DEFAULTS = { n1: 6, n2: 7, n3: 8, ms1: 500, ms2: 500, ms3: 500 };
const SNAP_DEFAULTS = { c1: 4, r1: 5, k1: 7, c2: 5, r2: 5, k2: 9, c3: 5, r3: 6, k3: 11, show: 5000, wait: 5000 };
const ATT_CARDS = [
  { id: 'headcount', title: 'Headcount tuning', defaults: HEAD_DEFAULTS, rows: [['n{L}lo', 'Creatures to count: fewest', 1, 30, 1], ['n{L}hi', 'Creatures to count: most', 1, 30, 1], ['d{L}lo', 'Decoys: fewest', 0, 15, 1], ['d{L}hi', 'Decoys: most', 0, 15, 1], ['cross{L}', 'Time to cross the field, moving (ms)', 600, 8000, 10], ['gap{L}', 'Time between starts, about (ms)', 120, 3000, 10]], extra: [],
    note: 'Creatures cross the field and the player counts the ones asked for. Level 1: decoys of another kind, left and right, uneven with bunches. Level 2: more of both, in all four directions at widely varying speeds, crossing paths often. Level 3: decoys that look like them (the same creature in a near color), four directions, stopping and starting, in bunches. The computer gets 45%, 30% and 20% right.' },
  { id: 'flash', title: 'Flash tuning', defaults: FLASH_DEFAULTS, rows: [['n{L}', 'Cards in a round', 4, 12, 1], ['ms{L}', 'Time per card (ms)', 150, 3000, 10]], extra: [],
    note: 'Cards flash one at a time, then one question with four options: how many of a shape, or how many of a color. The computer gets 80%, 70% and 60% right.' },
  { id: 'snapshot', title: 'Snapshot tuning', defaults: SNAP_DEFAULTS, rows: [['c{L}', 'Columns', 3, 7, 1], ['r{L}', 'Rows', 3, 7, 1], ['k{L}', 'Filled cells', 2, 30, 1]], extra: [['show', 'Time the pattern shows (ms)', 1000, 15000, 100], ['wait', 'Countdown on the blank grid (ms)', 0, 15000, 100]],
    note: 'A pattern shows, then the grid stays blank for a countdown, then the player taps it back in. The computer gets 65%, 50% and 35% right. Never a full row or column, a straight run of 4, one solid rectangle or a symmetric shape.' },
];
function attCard(c) {
  const raw = (ctl.attCfg || {})[c.id] || {}, num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  const inp = (k, lo, hi, step) => `<input type="number" step="${step}" min="${lo}" max="${hi}" data-attcfg="${c.id}" data-k="${k}" value="${num(raw[k], c.defaults[k])}">`;
  const rows = c.rows.map(([k, label, lo, hi, step]) => `<tr><th>${label}</th>${[1, 2, 3].map(L => `<td>${inp(k.replace('{L}', L), lo, hi, step)}</td>`).join('')}</tr>`).join('');
  return `<div class="card ctl" id="${c.id}Card"><h2>${c.title}</h2>
    <p class="note">${c.note} Aimed at a typical player getting about 85% of rounds right at level 1, 65% at level 2 and 45% at level 3 (the computer gets them right that often). Applies to rounds dealt from then on.</p>
    <div class="tbl"><table class="atttab"><tr><th></th><th>Level 1</th><th>Level 2</th><th>Level 3</th></tr>${rows}</table></div>
    ${c.extra.length ? `<div class="rform">${c.extra.map(([k, label, lo, hi, step]) => `<label class="rf"><span>${label}</span>${inp(k, lo, hi, step)}</label>`).join('')}</div>` : ''}</div>`;
}
function readAttCfg(c) {
  const out = {};
  for (const el of app.querySelectorAll(`input[data-attcfg="${c.id}"]`)) {
    const v = Number(el.value), lo = Number(el.min), hi = Number(el.max);
    if (!Number.isFinite(v) || v < lo || v > hi) return { err: `${c.title.replace(' tuning', '')}: ${el.dataset.k} must be from ${lo} to ${hi}` };
    out[el.dataset.k] = v;
  }
  return { value: out };
}
// ---------- the finger games' difficulty (config/skyhop, config/scoop, config/pinball, read by the game and the server) ----------
const HOP_DEFAULTS = { target: 150, bounce: 22, gap0: 3, gap1: 4.5, wide0: 1.5, wide1: 1.1, moveAt: 10, move: 65, moveV: 2.2, breakAt: 8, brk0: 25, brk: 60, hazAt: 15, hazGap: 25, fill0: 0.4, fill1: 0.2 };   // (as the game's meta.js has them)
const SCOOP_DEFAULTS = { target: 25, v0: 5, v1: 8.5, gap0: 0.9, gap1: 0.6, haz0: 18, haz1: 38, sway: 1, cone: 12 };
const PINB_DEFAULTS = { size: 1.3, save: 3, maxBall: 120, g: 1, bump: 1, spin: 1 };
const BOWL_CARDS = [];   // (Bowling had a card of its own, the two taps' speeds, config/bowling: gone with the taps, November 2026; its flick's settings are in its TUNE)
const FING_CARDS = [
  { id: 'skyhop', title: 'Sky Hop tuning', defaults: HOP_DEFAULTS, fields: [['target', 'Target height (m)', 50, 3000, 10], ['bounce', 'Bounce speed (m/s; 22 rises 5.5 m)', 12, 30, 0.1], ['gap0', 'Gap between platforms at the bottom (m)', 0.6, 6, 0.05], ['gap1', 'Gap at the top (m)', 0.6, 6, 0.05], ['wide0', 'Platform width at the bottom (m; the sky is 9 wide)', 0.8, 6, 0.05], ['wide1', 'Platform width at the top (m)', 0.8, 6, 0.05], ['fill0', 'Extra platforms per gap at the bottom', 0, 4, 0.05], ['fill1', 'Extra platforms per gap at the top', 0, 4, 0.05], ['moveAt', 'Moving platforms from (m)', 0, 3000, 1], ['move', 'Moving platforms by the top (%)', 0, 90, 1], ['moveV', 'Moving platform speed (m/s)', 0.2, 4, 0.05], ['breakAt', 'Breaking platforms from (m)', 0, 3000, 1], ['brk0', 'Breaking platforms at that height (%)', 0, 90, 1], ['brk', 'Breaking platforms by the top (%)', 0, 90, 1], ['hazAt', 'Burrs from (m)', 0, 3000, 1], ['hazGap', 'About one burr every (m)', 5, 500, 1]],
    note: 'The hopper bounces up off platforms; a drag steers it and the sky wraps at the sides. Falling off the bottom ends the attempt and the highest point is kept. Higher up: wider gaps, narrower platforms, more that move or break after one bounce, and burrs to avoid (never across the way up). Every gap can be made: the course always has a chain of platforms within a bounce. Default 150 m: a strong run reaches the top in about 28 s; tuned so an average player needs about 3 to 6 attempts (the computer: about 4.5).' },
  { id: 'scoop', title: 'Scoop Stack tuning', defaults: SCOOP_DEFAULTS, fields: [['target', 'Target (scoops)', 5, 200, 1], ['v0', 'Falling speed at the start (units/s; the screen is 10 wide)', 1, 15, 0.1], ['v1', 'Falling speed at the target', 1, 15, 0.1], ['gap0', 'Time between items at the start (s)', 0.3, 4, 0.05], ['gap1', 'Time between items at the target (s)', 0.3, 4, 0.05], ['haz0', 'Hazards at the start (% of items)', 0, 70, 1], ['haz1', 'Hazards at the target (%)', 0, 70, 1], ['cone', 'Cone speed (units/s)', 5, 40, 0.5], ['sway', 'Sway of the stack (1 = normal, 0 = none)', 0, 3, 0.05]],
    note: 'Scoops and hazards (pebbles, burnt scoops) fall to the top of the stack; the cone follows the finger. A hazard on the stack, or 3 missed scoops, ends the attempt; the stack is kept. Speed and hazards rise with the stack. Every attempt is checked to be catchable at 72% of the cone speed. Default 25 scoops; tuned so an average player needs about 3 to 6 attempts (the computer: about 4.5).' },
  { id: 'pinball', title: 'Pinball tuning', defaults: PINB_DEFAULTS, fields: [['size', 'Target size (1 = the drawn size; up to 2)', 0.6, 2, 0.05], ['save', 'Ball save after launch (s)', 0, 10, 0.5], ['maxBall', 'Longest ball (s)', 20, 300, 5], ['g', 'Table slope (gravity, 1 = normal)', 0.5, 2, 0.05], ['bump', 'Bumper kick (1 = normal)', 0.5, 2, 0.05], ['spin', 'Moving target speed (1 = normal, 0 = still)', 0, 3, 0.05]],
    note: 'One ball per turn; each player lights their own 7 targets, which stay lit. Bigger targets are easier. Default size 1.3: about 4 balls for the computer (median 4), which plays like an average player.' },
];
function fingCard(c) {
  const raw = (ctl.fingCfg || {})[c.id] || {}, num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  return `<div class="card ctl" id="${c.id}Card"><h2>${c.title}</h2>
    <p class="note">${c.note} Applies to squares dealt from then on.</p>
    <div class="rform">${c.fields.map(([k, label, lo, hi, step]) => `<label class="rf"><span>${label}</span><input type="number" step="${step}" min="${lo}" max="${hi}" data-fingcfg="${c.id}" data-k="${k}" value="${num(raw[k], c.defaults[k])}"></label>`).join('')}</div></div>`;
}
function readFingCfg(c) {
  const out = {};
  for (const el of app.querySelectorAll(`input[data-fingcfg="${c.id}"]`)) {
    const v = Number(el.value), f = c.fields.find(x => x[0] === el.dataset.k);
    if (!f) continue;
    if (!Number.isFinite(v) || v < f[2] || v > f[3]) return { err: `${f[1]}: a number from ${f[2]} to ${f[3]}` };
    out[el.dataset.k] = v;
  }
  return { value: out };
}
// ---------- Odd One Out's shade differences (config/oddone, read by the game and the server) ----------
const ODD_DEFAULTS = { d1: 4, d2: 2.8, d3: 2 };   // (as the game's meta.js has it)
const ODD_FIELDS = [['d1', 'Level 1 (3x3)'], ['d2', 'Level 2 (4x4)'], ['d3', 'Level 3 (5x5)']];
function oddCard() {
  const raw = ctl.oddCfg || {}, num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  return `<div class="card ctl" id="oddCard"><h2>Odd One Out tuning</h2>
    <p class="note">How different the odd tile is at each level, in perceptual units (ΔE 2000: about 1 is the smallest difference most people can see side by side; the same on every color). Smaller is harder. Meant for a typical player to miss about 25% at level 1, 40% at level 2 and 55% at level 3 within the 5 seconds. Defaults: 4, 2.8, 2. Applies to grids dealt from then on.</p>
    <div class="rform">${ODD_FIELDS.map(([k, label]) => `<label class="rf"><span>${label}</span><input type="number" step="0.1" min="0.5" max="25" data-oddcfg="${k}" value="${num(raw[k], ODD_DEFAULTS[k])}"></label>`).join('')}</div></div>`;
}
function readOddCfg() {
  const out = {};
  for (const [k, label] of ODD_FIELDS) { const el = app.querySelector(`input[data-oddcfg="${k}"]`), v = Number(el && el.value); if (!Number.isFinite(v) || v < 0.5 || v > 25) return { err: `${label}: a number from 0.5 to 25` }; out[k] = Math.round(v * 10) / 10; }
  return { value: out };
}
// ---------- Risky Spins' tuning (config/wheels, read by the game and the server) ----------
// The target, and the ranges each square's two wheels are drawn from (ten equal segments each). A
// change applies to squares dealt from then on. (Until November 2026 a square had a medium wheel too: its settings midSkulls,
// midLo and midHi are gone; a stored config that still has them is read without them, and saving this card drops them.)
const WHEEL_DEFAULTS = { target: 30, lowSkulls: 2, highSkulls: 5, lowLo: 1, lowHi: 4, highLo: 6, tensMin: 1, tensMax: 1, gap: 0.4, evSpread: 10 };   // (as the game's meta.js has them)
const WHEEL_FIELDS = [['target', 'Target (points to win)', 10, 100, 1], ['lowSkulls', 'Low: skulls (of 10)', 0, 4, 1], ['highSkulls', 'High: skulls (of 10)', 1, 7, 1], ['lowLo', 'Low: lowest value', 1, 3, 1], ['lowHi', 'Low: highest value', 2, 6, 1], ['highLo', 'High: lowest value', 1, 8, 1], ['tensMin', 'High: fewest 10s', 1, 3, 1], ['tensMax', 'High: most 10s', 1, 3, 1], ['gap', 'High\'s average at least this far above Low\'s', 0, 2, 0.1], ['evSpread', 'Turns worth the same: the two within this % of each other', 1, 100, 1]];
function wheelsCard() {
  const raw = ctl.wheelsCfg || {}, num = (v, d) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : d);
  return `<div class="card ctl" id="wheelsCard"><h2>Risky Spins tuning</h2>
    <p class="note">Risky Spins (push your luck): each square deals two wheels of ten equal segments, drawn again until every rule holds. A spin's points go into the turn's pot; a skull loses the pot; Bank adds it to the score. Low: the safe wheel, fewer skulls, values in its range, at least two different. High: the risky wheel, more skulls, values from its lowest to 10, the only wheel with 10s; its average is at least the gap above Low's. And the two are worth about the same: each wheel's best turn on it alone (spun until the next spin would risk more than it adds, then banked) banks on average within the given percent of the other, so the choice is the risk, not a better wheel; if the ranges never allow that, the closest set is dealt. Defaults: first to 30; skulls 2 and 5; Low 1-4, High 6-10 with one 10; averages 0.4 apart; turns within 10% (about 4.1 points each). A square already dealt with three wheels plays on with them. Applies to squares dealt from then on.</p>
    <div class="rform">${WHEEL_FIELDS.map(([k, label, lo, hi, step]) => `<label class="rf"><span>${label}</span><input type="number" step="${step}" min="${lo}" max="${hi}" data-wheelcfg="${k}" value="${num(raw[k], WHEEL_DEFAULTS[k])}"></label>`).join('')}</div>
</div>`;
}
function readWheelsCfg() {
  const out = {};
  for (const el of app.querySelectorAll('input[data-wheelcfg]')) {
    const k = el.dataset.wheelcfg, v = Number(el.value), f = WHEEL_FIELDS.find(x => x[0] === k);
    if (!f) continue;
    if (!Number.isFinite(v) || v < f[2] || v > f[3] || (f[4] === 1 && !Number.isInteger(v))) return { err: `${f[1]}: ${f[4] === 1 ? 'a whole number' : 'a number'} from ${f[2]} to ${f[3]}` };
    out[k] = v;
  }
  if (out.tensMax < out.tensMin) return { err: 'High: the most 10s must be at least the fewest.' };
  if (out.lowHi <= out.lowLo) return { err: 'Low: the highest value must be above the lowest.' };
  if (!(out.lowSkulls < out.highSkulls)) return { err: 'Skulls: Low fewer than High.' };
  if (out.highSkulls + out.tensMax > 10) return { err: 'High: its skulls and 10s must fit on 10 segments.' };
  return { value: out };
}
// ---------- Test play: a game alone in a new tab, with its card's settings as the editor has them (saved or
// not; checked by nothing here: the game takes what it can). The live settings are never touched: the
// settings ride in the address (?sandbox=<game>&cfg=<base64url JSON>) and the game, which checks the
// admin's sign-in, keeps them in that tab only (src/ui/sandbox.js). ----------
// root: where the fields are; from any page but the game's own, its page is drawn aside with the saved settings.
function editorCfg(t, root = app) {
  const tn = Object.fromEntries([...root.querySelectorAll(`[data-tune="${t}"]`)].filter(el => el.type !== 'radio' || el.checked).map(el => [el.dataset.k, el.value]));
  return Object.assign(legacyCfg(t, root), Object.keys(tn).length ? { tune: tn } : {});
}
function legacyCfg(t, root = app) {
  const q = sel => [...root.querySelectorAll(sel)];
  const val = el => (el.tagName === 'SELECT' && !Number.isFinite(Number(el.value)) ? el.value : Number(el.value));
  if (RUN_TYPES.includes(t)) {
    const out = { mix: {} };
    for (const el of q(`input[data-runcfg^="${t}:"]`)) { const k = el.dataset.runcfg.split(':')[1]; if (k.startsWith('mix.')) out.mix[k.slice(4)] = val(el); else out[k] = val(el); }
    return out;
  }
  const one = { bullseye: 'bullcfg', plinko: 'plinkocfg', pig: 'pigcfg', roads: 'roadscfg', oddone: 'oddcfg', wheels: 'wheelcfg' }[t];
  if (one) return Object.fromEntries(q(`[data-${one}]`).map(el => [el.dataset[one], val(el)]));
  return Object.fromEntries(q(`[data-attcfg="${t}"], [data-fingcfg="${t}"]`).map(el => [el.dataset.k, val(el)]));
}
const b64url = s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
function testPlay(t) {
  const u = new URL('index.html', location.href);
  u.searchParams.set('sandbox', t);
  let root = app;
  if (route()[0] !== 'games') { root = document.createElement('div'); root.innerHTML = gamePage(t); }
  u.searchParams.set('cfg', b64url(JSON.stringify(editorCfg(t, root))));
  window.open(u.href, '_blank', 'noopener');
}
// ---------- Games (#games): every mini-game in one list, each with its own page (#games/<type>): its release switches
// (releases/{type}, releases/platform/ios/{type}), its Mode where it is a race game (the TUNE 'mode' setting, core/race.js),
// its settings from its meta.js (TUNE: src/core/tune.js) saved to config/tune/<type> (only the values that differ from
// the defaults), read by the game and the server and dealt into each new square, and, where the game has one, its own
// tuning card (config/<name>: the runners, Risky Spins, Risky Rolls, ...; the same paths and shapes as ever, which the
// server and the copy to production read). One Save and one Reset to defaults cover the whole page; Test play opens the
// game alone in a new tab with the page's values, saved or not. (This took over Mini-game Settings and Releases, November 2026.) ----------
const CATS = [['luck', 'Luck'], ['skill', 'Skill'], ['brain', 'Brain']];
const TGROUPS = ['Board', 'Rules', 'Timing', 'Visual', 'Legacy squares', 'Computer', 'Computer: Easy', 'Computer: Normal', 'Computer: Hard'];   // (core/tune.js TUNE_GROUPS: a game's own groups, e.g. Shell Game's Level 1-5, come after Timing; then Computer, what the levels share, and the per-level groups in Easy, Normal, Hard order)
let META = {}, TUNE = null, CLIENT = null, RACE = null;      // each game's meta.js; core/tune.js (tuneValue, tuneNorm); core/client.js (versions); core/race.js (RACE_TYPES)
let GCORE = null;
let VOTES = null;
async function loadMetas() {
  if (TUNE) return;
  const reg = await import('./src/games/index.js'), ts = Object.keys(GAMES), ms = ts.map(t => (reg.GAMES[t] && reg.GAMES[t].meta) || {});   // (the registry: each game's meta, in the order the game loads them)
  META = Object.fromEntries(ts.map((t, i) => [t, ms[i]]));
  TUNE = await import('./src/core/tune.js');   // (the registry has registered every game's settings)
  CLIENT = await import('./src/core/client.js');
  GCORE = await import('./src/core/games.js');   // (the release switches as they stand today: inRotation, the game's and the server's own)
  RACE = await import('./src/core/race.js');   // (after the registry: the metas import its MODE_TUNE)
  CHAT = await import('./src/core/chat-emojis.js');
  VOTES = await import('./src/admin/votes.js');   // the weekly votes' page, and which games they protect
  BAL = await import('./src/admin/balance.js');   // a game's version card (its saves)
  NEWS_VISUAL = await import('./src/ui/news-visual.js');
  P = await import('./src/admin/pages.js');       // the pages, with the metrics layer (P.X) and the table (P.T)
}
const tuneList = t => (TUNE && TUNE.tuneFields(t).length ? TUNE.tuneFields(t) : META[t] && Array.isArray(META[t].TUNE) ? META[t].TUNE : []);   // (as registered: the game's TUNE with its per-level computer settings, core/tune.js levelTune)
const catName = t => { const c = CATS.find(x => META[t] && x[0] === META[t].category); return c ? c[1] : ''; };
const gameIcon = t => (META[t] && META[t].icon ? `<span class="gico" aria-hidden="true">${META[t].icon}</span>` : '');
const isRaceGame = t => !!(RACE && RACE.RACE_TYPES.includes(t));
const raceOn = t => isRaceGame(t) && (((ctl.tune || {})[t] || {}).mode === 'race');   // (the saved setting: a race is dealt while it says so)
// The games with a tuning card of their own (config/<name>): its card, its values read from the page, where ctl keeps them, its defaults.
const attOf = t => ATT_CARDS.find(x => x.id === t), fingOf = t => FING_CARDS.find(x => x.id === t) || BOWL_CARDS.find(x => x.id === t);
const ONE_CARD = { bullseye: ['bullsCfg', () => bullsCard(), readBullsCfg, BULL_DEFAULTS], plinko: ['plinkoCfg', () => plinkoCard(), readPlinkoCfg, PLINKO_DEFAULTS], pig: ['pigCfg', () => pigCard(), readPigCfg, PIG_DEFAULTS], roads: ['roadsCfg', () => roadsCard(), readRoadsCfg, ROADS_DEFAULTS], oddone: ['oddCfg', () => oddCard(), readOddCfg, ODD_DEFAULTS], wheels: ['wheelsCfg', () => wheelsCard(), readWheelsCfg, WHEEL_DEFAULTS] };
function legacyCard(t) {
  if (RUN_TYPES.includes(t)) return runnerCard(t);
  if (ONE_CARD[t]) return ONE_CARD[t][1]();
  const a = attOf(t), f = fingOf(t);
  return a ? attCard(a) : f ? fingCard(f) : '';
}
function legacyRead(t) {                       // { value } to save at legacyPath(t), or { err }; null for a game without a card
  if (RUN_TYPES.includes(t)) return readRunCfg(t);
  if (ONE_CARD[t]) return ONE_CARD[t][2]();
  const a = attOf(t), f = fingOf(t);
  return a ? readAttCfg(a) : f ? readFingCfg(f) : null;
}
const legacyPath = t => (RUN_TYPES.includes(t) ? `config/run/${t}` : t === 'bullseye' ? 'config/bulls' : ['plinko', 'pig', 'roads', 'oddone', 'wheels', 'headcount', 'flash', 'snapshot', 'skyhop', 'scoop', 'pinball'].includes(t) ? `config/${t}` : null);
const legacyStored = t => (RUN_TYPES.includes(t) ? (ctl.runCfg || {})[t] : ONE_CARD[t] ? ctl[ONE_CARD[t][0]] : attOf(t) ? (ctl.attCfg || {})[t] : fingOf(t) ? (ctl.fingCfg || {})[t] : null) || null;
const legacyDefaults = t => (RUN_TYPES.includes(t) ? RUN_DEFAULTS[t] : ONE_CARD[t] ? ONE_CARD[t][3] : (attOf(t) || fingOf(t) || {}).defaults || null);
function legacyKeep(t, v) {                    // what was saved, kept here as loadCtl would read it back
  if (RUN_TYPES.includes(t)) ctl.runCfg = Object.assign({}, ctl.runCfg, { [t]: v });
  else if (ONE_CARD[t]) ctl[ONE_CARD[t][0]] = v;
  else if (attOf(t)) ctl.attCfg = Object.assign({}, ctl.attCfg, { [t]: v });
  else if (fingOf(t)) ctl.fingCfg = Object.assign({}, ctl.fingCfg, { [t]: v });
}
const legacyCount = t => (RUN_TYPES.includes(t) ? RUN_FIELDS.length + (RUN_EXTRA[t] || []).length + RUN_MIX[t].length : Object.keys(legacyDefaults(t) || {}).length);
// Saved with a value other than the code's default (the list's "changed" marker, the tile's count): the TUNE settings kept
// in config/tune/<type> are only such values; a tuning card's stored config counts where any value differs from its default.
const changedOf = t => Object.keys((ctl.tune && ctl.tune[t]) || {}).length;
function legacyChanged(t) {
  const d = legacyDefaults(t), st = legacyStored(t);
  if (!d || !st || typeof st !== 'object') return false;
  const diff = (a, b) => Object.keys(a).some(k => (a[k] && typeof a[k] === 'object' ? diff(a[k], (b && b[k]) || {}) : String(a[k]) !== String(b ? b[k] : undefined)));
  return diff(st, d);
}
const gameChanged = t => changedOf(t) > 0 || legacyChanged(t);
const canon = v => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(y => [y, x[y]])) : x));   // (the same values in any key order)
// ---------- Animation (config/anim): speed, everyone's pace (read by the game and the server); fast and fx, the players'
// Speed setting's multiplier and effects intensity (the game's alone: a player's Animation choice) ----------
const ANIM_FIELDS = [['speed', 'Animation speed, everyone (1.0 = as designed)', 0.5, 2], ['fast', 'Speed mode: speed multiplier (2.0 = default)', 1, 4], ['fx', 'Speed mode: effects intensity (1.0 = default)', 0, 2]];
const ANIM_DEF = { speed: 1, fast: 2, fx: 1 };
function animCard() {
  const num = k => (ctl.anim && Number.isFinite(Number(ctl.anim[k])) ? Number(ctl.anim[k]) : ANIM_DEF[k]);
  const same = ANIM_FIELDS.every(([k]) => num(k) === ANIM_DEF[k]);
  return `<div class="card ctl" id="animCard"><h2>Pace</h2>
    <p class="note"><b>Animation speed, everyone</b>: one multiplier for the whole game's pace, every player's: every move's animation, its result's hold, the board's glow before a zoom and the computer's pauses (0.5 to 2.0; 1.0 as designed). The server's turn clock and the bots pace by it too.</p>
    <p class="note"><b>Speed mode</b> is a player's own Animation setting (Normal or Speed, in the main menu and the in-game menu; on their screen only, never the rules, the timers or what the other player sees). Its <b>speed multiplier</b> runs everything that many times as fast again (1.0 to 4.0; 2.0 halves every animation, hold and transition; replays at least 1.5×; runs, physics shots and the games' own timed waits stay in real time). Its <b>effects intensity</b> scales the punch: the screen shake on claims and big moments, the confetti, the pops under a tap (0 to 2.0; 0 turns them off). Players' phones pick these up when the page loads (or comes back after a minute away).</p>
    <div class="rform">${ANIM_FIELDS.map(([k, label, lo, hi]) => `<label class="rf"><span>${label}</span><input type="number" step="0.1" min="${lo}" max="${hi}" data-animcfg="${k}" value="${num(k)}"></label>`).join('')}<button class="btn" data-animsave="1">Save</button><button class="btn" data-animreset="1"${same ? ' disabled' : ''}>Reset to defaults</button></div></div>`;
}
async function saveAnimCfg(btn, reset) {
  const val = {};
  for (const [k, label, lo, hi] of ANIM_FIELDS) {
    const el = app.querySelector(`input[data-animcfg="${k}"]`), v = reset ? ANIM_DEF[k] : Math.round(Number(el.value) * 100) / 100;
    if (!Number.isFinite(v) || v < lo || v > hi) { said(btn, false, `${label.split(' (')[0]}: from ${lo} to ${hi}`); return; }
    if (v !== ANIM_DEF[k]) val[k] = v;
  }
  btn.disabled = true;
  try { await fb.dbM.set(fb.dbM.ref(fb.db, 'config/anim'), Object.keys(val).length ? val : null); ctl.anim = val; } catch (e) { said(btn, false, failed(e)); return; }
  render(); said(app.querySelector('[data-animsave]') || btn, true, 'Saved');
}
const badge = (cls, text) => `<span class="badge ${cls}">${text}</span>`;
let gamesShow = 'all';                                     // the list's status filter
const HIDE_DEP_KEY = 'ttc.admin.hideDepri';                // Hide deprioritized, this browser's: on until switched off
let hideDepri = (() => { try { return localStorage.getItem(HIDE_DEP_KEY) !== '0'; } catch (e) { return true; } })();
function gamesIndex() {
  const ts = Object.keys(GAMES).sort((a, b) => GAMES[a].localeCompare(GAMES[b]));   // alphabetical by the shown name
  const row = t => {
    const k = tuneList(t).length + legacyCount(t);
    return `<li><a class="grow" href="#games/${t}">${gameIcon(t)}<span class="gnm"><b>${esc(GAMES[t])}</b><small>${esc(catName(t))} · ${k} setting${k === 1 ? '' : 's'}</small></span><span class="gbadges">${badge(...STATUS_BADGE[statusOf(t)])}${protBadge(t)}${leaveShown(t) ? badge('ret', leaveDateOf(t) ? 'Leaving ' + esc(shortDay(leaveDateOf(t))) : 'Leaving soon') : ''}${iosOff(t) ? badge('ios', 'iOS off') : ''}${soonShown(t) ? badge('soon', soonDateOf(t) ? (soonLate(t) ? 'Releasing now' : 'Releases ' + esc(shortDay(soonDateOf(t)))) : 'Coming soon') : ''}${retBadges(t)}${raceOn(t) ? badge('race', 'Race') : ''}${gameChanged(t) ? badge('chg', 'changed') : ''}</span></a></li>`;
  };
  // A group a status, each alphabetical; the deprioritized ones left out of All while Hide deprioritized is ticked.
  const of = k => ts.filter(t => statusOf(t) === k), nDep = of('depri').length;
  const shown = k => (gamesShow === 'all' ? !(k === 'depri' && hideDepri) : gamesShow === k);
  const rows = STATUS.filter(([k]) => shown(k)).map(([k, lab]) => { const g = of(k); return g.length ? `<h3 class="ggrp" id="ggrp-${k}">${lab} <small>${g.length}</small></h3><ul class="glist">${g.map(row).join('')}</ul>` : gamesShow === k ? `<p class="note">No games are ${esc(lab.toLowerCase())}.</p>` : ''; }).join('');
  const chip = ([k, lab]) => `<button data-gshow="${k}" aria-pressed="${gamesShow === k}">${lab}</button>`;
  return `<div class="card" id="gamesCard"><div class="row"><h2>Mini-games</h2><span class="note" style="margin:0">${ts.length} games · ${ts.filter(isReleased).length} in lineup</span></div>
    <div class="tabs seg" role="group" aria-label="Show">${[['all', 'All'], ...STATUS].map(chip).join('')}</div>
    <label class="sw hidedep"><input type="checkbox" data-hidedep="1"${hideDepri ? ' checked' : ''}><span>Hide deprioritized${nDep ? ` (${nDep})` : ''}</span></label>
    ${rows}
    <p class="note">Each game's page: its release switches (its status; iOS on or off), its Mode where it has one (Shared or Race), every setting and, where it has one, its tuning card, then Save, Reset to defaults and Test play. A change applies to squares dealt from then on (a square under way keeps the values it was dealt with). "changed": a setting saved with a value other than the code's default.</p></div>`;
}
// The Mode switch of a race game (core/race.js RACE_TYPES): the TUNE 'mode' setting, shown as a switch of its own at the top
// of the page, saved with the rest by Save (a square under way keeps its mode; two people on one phone always play Shared).
function modeCard(t) {
  const f = tuneList(t).find(x => x.k === 'mode');
  if (!f || !isRaceGame(t)) return '';
  const v = raceOn(t) ? 'race' : 'shared';
  const opt = (o, label, line) => `<label class="modeopt"><input type="radio" name="mode" value="${o}" data-tune="${t}" data-k="mode"${v === o ? ' checked' : ''}><b>${label}</b><small>${line}</small></label>`;
  return `<div class="card ctl" id="modeCard"><div class="row"><h2>Mode</h2>${v === 'race' ? badge('race', 'Race') : badge('shared', 'Shared')}</div>
    <div class="modesw" role="radiogroup" aria-label="Mode">${opt('shared', 'Shared', 'One board: both players see every guess and clue.')}${opt('race', 'Race', 'The same target, private guesses: each sees only a shape of the other\'s progress.')}</div>
    <p class="note">Saved with the settings below (Save); dealt into squares from then on. Default: Shared.</p></div>`;
}
function gamePage(t) {
  const fields = tuneList(t).filter(f => f.k !== 'mode' || !isRaceGame(t)), saved = (ctl.tune && ctl.tune[t]) || {}, own = legacyCard(t);
  const inp = f => {
    const v = saved[f.k] !== undefined ? saved[f.k] : f.def, ch = saved[f.k] !== undefined && saved[f.k] !== f.def;
    const box = f.list ? `<input type="text" inputmode="numeric" data-tune="${t}" data-k="${f.k}" value="${esc(v)}" placeholder="${esc(f.def)}">` : f.opts ? `<select data-tune="${t}" data-k="${f.k}">${f.opts.map(o => `<option value="${esc(o)}"${String(o) === String(v) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
      : `<input type="number" inputmode="decimal" data-tune="${t}" data-k="${f.k}" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${esc(v)}">`;
    return `<label class="rf${ch ? ' chg' : ''}"><span>${esc(f.label)}</span>${box}<small>Default ${esc(f.def)}${f.list ? ` · up to ${f.list}, each ${f.min}–${f.max}, commas between` : f.opts ? '' : ` · ${f.min}–${f.max}`}</small></label>`;
  };
  const groups = TGROUPS.slice(0, 3).concat([...new Set(fields.map(f => f.group).filter(g => !TGROUPS.includes(g)))], TGROUPS.slice(3)).map(g => [g, fields.filter(f => (f.group || 'Rules') === g)]).filter(([, fs]) => fs.length);
  const body = fields.length ? groups.map(([g, fs]) => `<h3>${esc(g)}</h3><div class="rform tform">${fs.map(inp).join('')}</div>`).join('') : `<p class="note">${own ? 'No settings beyond its tuning above.' : 'No settings.'}</p>`;
  const any = fields.length || own || isRaceGame(t);
  const ver = BAL ? BAL.versionCard(t, ctl.versions, ctl.versionLog, k => { const f = tuneList(t).find(x => x.k === k); return f ? f.label : k; }) : '';
  return `<div class="gpage" id="gamePage" data-game="${t}">${releaseCard(t)}${lineupCard(t)}${modeCard(t)}${own}
    <div class="card ctl" id="tuneCard"><h2>Settings</h2>${presetRow(t)}${body}
      <div class="tbar"><button class="btn go" data-gamesave="${t}"${any ? '' : ' disabled'}>Save</button><button class="btn" data-tunereset="${t}">Reset to defaults</button><button class="btn tplay" data-testplay="${t}" title="Opens the game alone in a new tab with this page's values, saved or not (the live settings are not touched)">Test play</button>${STAGING ? `<button class="btn" data-gamepush="${t}" title="Copies this game's saved settings to production, after showing what would change">Push to production</button>` : ''}<span class="unsaved" role="status"></span></div>
      ${STAGING ? `<div id="pushBox" data-game="${t}">${pushHtml(t)}</div>` : ''}
      <p class="note">Save (a new settings version): every value on this page${own ? ' (the tuning card\'s too)' : ''}${isRaceGame(t) ? ', the Mode included,' : ''} to the game and the server at once, for squares dealt from then on; only what differs from the defaults is kept. Reset to defaults: every value on this page back to the code's${own ? ' (the tuning card\'s too)' : ''}. Test play: a game of it alone against the computer ${['redlight', 'minusone'].includes(t) ? 'at the selected skill (match uses the last Test play level)' : 'on Hard'}, in a new tab, with the values as they are here, saved or not; back here when it ends.${STAGING ? ' Push to production: copies this game\'s saved settings, card and words to the live game, after showing you what would change. It never releases a game or takes one out.' : ''}</p></div>${ver}</div>`;
}
// A game's presets (its meta.js PRESETS: { name: { k: value, ... } }, e.g. Shell Game's Gentle, Normal, Brutal): a button
// each, which fills those settings' fields on the page (marked unsaved, as any edit: nothing is saved until Save, and
// each value can be changed by hand after); the one whose values the page holds now is lit.
function presetRow(t) {
  const ps = META[t] && META[t].PRESETS;
  if (!ps) return '';
  const saved = (ctl.tune && ctl.tune[t]) || {}, now = Object.assign(TUNE.tuneDefaults(t), saved);
  const is = n => Object.keys(ps[n]).every(k => String(now[k]) === String(ps[n][k]));
  return `<div class="presets" role="group" aria-label="Difficulty presets"><span>Difficulty presets</span>${Object.keys(ps).map(n => `<button class="btn${is(n) ? ' on' : ''}" data-preset="${esc(n)}" data-pgame="${t}" aria-pressed="${is(n)}">${esc(n)}</button>`).join('')}<small>${esc((META[t] && META[t].PRESET_NOTE) || 'Fills the fields below; change any by hand, then Save.')}</small></div>`;
}
function applyPreset(t, name, btn) {
  const p = META[t] && META[t].PRESETS && META[t].PRESETS[name];
  if (!p) return;
  for (const el of app.querySelectorAll(`[data-tune="${t}"]`)) {
    const v = p[el.dataset.k];
    if (v === undefined || String(el.value) === String(v)) continue;
    el.value = String(v); dirtyMark(el);
  }
  for (const b of app.querySelectorAll('[data-preset]')) { const on = b === btn; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
}
// ---------- my devices (Settings; December 2026): an owner device (devmeta/{key}: functions/statsRules.js metaFor, a whole
// hash or a prefix of one) and every match with it in are left out of every number until Include my devices. Each device's
// nickname and Excluded switch are on its person's page (Players); here: exclude one by its ID before it is seen, the owner
// link (admin/ownerToken: /?owner=<token> marks whichever device opens it, functions/index.js markDevice), and the list. ----------
const devWhy = { set: 'set by a deploy', admin: 'signed in as admin', self: 'marked in Settings', link: 'opened the owner link', manual: 'added here' };
function ownerCard() {
  const site = location.origin && /^https?:/.test(location.origin) ? location.origin : (STAGING ? 'https://staging.tictacchaos.com' : 'https://tictacchaos.com');
  const link = ownerToken ? `${site}/?owner=${ownerToken}` : '', devs = model ? [...model.devs.values()] : [];
  const rows = Object.entries(devmeta || {}).filter(([, v]) => v && v.ex === true).map(([k, v]) => { const hit = devs.filter(d => d.h.startsWith(k)); return { k, v, hit }; }).sort((a, b) => String(a.v.nick || '').localeCompare(String(b.v.nick || '')));
  return `<div class="card ctl" id="ownerCard"><h2>My devices</h2>
    <p class="note">A device of mine, and any match with it in, is left out of every number until <b>Include my devices</b> is ticked in a page's filters. A device that signs in to an admin account is excluded by itself, for good. Every other device's nickname and switch are on its player's page (Players).</p>
    <h3>Exclude a device</h3><div class="row exrow"><input id="exId" placeholder="Device ID, e.g. 0200d915" maxlength="40" aria-label="Device ID"><input id="exNick" placeholder="Nickname" maxlength="40" aria-label="Nickname"><button class="btn" data-act="exadd">Exclude</button></div>
    ${devMsg ? `<p class="note">${esc(devMsg)}</p>` : ''}<p class="note">The ID is the one the game's Settings shows (or more of it).</p>
    <h3>Owner link</h3><div class="row">${link ? `<code class="olink">${esc(link)}</code><button class="btn sm" data-act="ownercopy">Copy</button>` : '<span class="dim">No link yet.</span>'}<button class="btn sm" data-act="ownertok">${link ? 'Make a new link' : 'Make the link'}</button></div>
    <p class="note">Open it on a device of yours to exclude it without logging in. Anyone with it can exclude their own device, so keep it to yourself; a new link stops the old one.</p>
    <h3>Excluded now</h3><div class="tbl"><table><thead><tr><th style="text-align:left">Nickname</th><th>Device ID</th><th>Why</th><th>Seen as</th><th></th></tr></thead><tbody>${rows.map(r => `<tr><td style="text-align:left">${esc(r.v.nick || '')}</td><td><code>${esc(r.k.slice(0, 8))}</code></td><td>${esc(devWhy[r.v.why] || r.v.why || '')}</td>
      <td>${r.hit.length ? r.hit.map(d => `<a href="#players/${encodeURIComponent(d.pid)}">${esc((model.people.get(d.pid) || {}).name || d.short)}</a>`).join(', ') : '<span class="dim">not seen yet</span>'}</td><td><label class="sw"><input type="checkbox" data-devex="${esc(r.k)}" checked aria-label="Excluded"> <span>Excluded</span></label></td></tr>`).join('') || '<tr><td colspan="5" class="dim">None</td></tr>'}</tbody></table></div></div>`;
}
// A device's entry written whole (devmeta/{key}: the rules want ex with it): the nickname and switch kept from the entry that
// named it (a prefix's), written to the device's own hash so a prefix's other devices are untouched.
async function metaPut(key, patch) {
  const cur = devmeta[key] || (P && P.X.metaFor(devmeta, key)) || {}, next = { ex: !!cur.ex, at: cur.at || Date.now() };
  if (cur.nick) next.nick = cur.nick;
  if (cur.why) next.why = cur.why;
  Object.assign(next, patch);
  if (!next.nick) delete next.nick;
  await fb.dbM.set(fb.dbM.ref(fb.db, `devmeta/${key}`), next);
  devmeta = Object.assign({}, devmeta, { [key]: next });
  if (raw) { raw.meta = devmeta; rebuild(); }
}
async function nickSave(b) {
  const key = b.dataset.key, i = document.getElementById('nickIn'), v = i ? i.value.trim().slice(0, 40) : '';
  b.disabled = true;
  try { await metaPut(key, { nick: v }); devEdit = null; devMsg = ''; } catch (e) { devMsg = 'Could not save the nickname.'; }
  render();
}
async function devExclude(key, on, el) {
  el.disabled = true;
  try { await metaPut(key, Object.assign({ ex: !!on }, on && !(devmeta[key] && devmeta[key].why) ? { why: 'manual' } : {})); devMsg = ''; } catch (e) { devMsg = 'Could not change it.'; }
  render();
}
async function exAdd(b) {
  const idIn = document.getElementById('exId'), nkIn = document.getElementById('exNick');
  let key = metaKey(idIn && idIn.value);
  if (!key) { devMsg = 'A device ID is 6 to 20 letters and numbers (0-9, a-f), as Settings shows it.'; render(); return; }
  const hits = Object.keys((raw || {}).devices || {}).filter(h => h.startsWith(key));
  if (hits.length === 1) key = hits[0];                          // (one device answers to it: its own hash)
  b.disabled = true;
  try {
    await metaPut(key, { ex: true, why: 'manual', at: Date.now(), nick: (nkIn && nkIn.value.trim().slice(0, 40)) || (devmeta[key] && devmeta[key].nick) || '' });
    devMsg = `${key.slice(0, 8)} excluded${hits.length > 1 ? ` (${hits.length} devices start with it)` : hits.length ? '' : ' (no device seen with it yet: it is excluded once it shows up)'}.`;
  } catch (e) { devMsg = 'Could not save it.'; }
  render();
}
async function ownerTok(b) {
  if (ownerToken && !confirm('Make a new link? The old one stops working.')) return;
  const tok = Array.from(crypto.getRandomValues(new Uint8Array(18)), x => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[x & 63]).join('');
  b.disabled = true;
  try { await fb.dbM.set(fb.dbM.ref(fb.db, 'admin/ownerToken'), tok); ownerToken = tok; devMsg = ''; } catch (e) { devMsg = 'Could not make the link.'; }
  render();
}
async function ownerCopy(b) {
  const el = app.querySelector('.olink');
  try { await navigator.clipboard.writeText(el ? el.textContent : ''); b.textContent = 'Copied'; } catch (e) { b.textContent = 'Copy failed'; }
}
// Settings versions (December 2026): every Save or Reset of a game's settings makes a new version (config/versions/<type>,
// its number; config/versionLog/<type>/v<n>: when, by whom, what changed), so the squares dealt from then on are filed under
// it (core/tune.js; the game's numbers are shown by version). The first Save makes version 2: v1 is everything before.
async function bumpVersion(t, ch, note) {
  const ref = fb.dbM.ref(fb.db, `config/versions/${t}`);
  const r = await fb.dbM.runTransaction(ref, cur => (Number.isInteger(cur) && cur >= 1 ? cur : 1) + 1);
  const n = r.snapshot.val(), clean = {};
  for (const [k, c] of Object.entries(ch || {})) clean[k] = { from: typeof c.from === 'number' ? c.from : String(c.from), to: typeof c.to === 'number' ? c.to : String(c.to) };
  const entry = Object.assign({ at: Date.now(), by: String((user && user.email) || 'admin').slice(0, 80), ch: clean }, note ? { note: String(note).slice(0, 200) } : {});
  await fb.dbM.set(fb.dbM.ref(fb.db, `config/versionLog/${t}/v${n}`), entry);
  ctl.versions = Object.assign({}, ctl.versions, { [t]: n });
  ctl.versionLog = Object.assign({}, ctl.versionLog, { [t]: Object.assign({}, (ctl.versionLog || {})[t], { ['v' + n]: entry }) });
  return n;
}
// A tuning card's change, as the log puts it: each top-level value that differs (an object as its JSON, cut short).
function cardChanges(before, after) {
  const a = before && typeof before === 'object' ? before : {}, b = after && typeof after === 'object' ? after : {}, out = {};
  const show = v => (v === undefined ? 'default' : typeof v === 'number' || typeof v === 'string' ? v : JSON.stringify(v).slice(0, 60));
  for (const k of new Set(Object.keys(a).concat(Object.keys(b)))) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out['card.' + k] = { from: show(a[k]), to: show(b[k]) };
  return out;
}
// Save: the page's TUNE values (config/tune/<type>, the values that differ from the defaults alone) and its tuning card's
// (config/<name>, the card's own shape), each written only where it changed; the mode rides the TUNE values.
async function saveGame(t, btn) {
  const out = {};
  for (const el of app.querySelectorAll(`[data-tune="${t}"]`)) {
    if (el.type === 'radio' && !el.checked) continue;
    const f = tuneList(t).find(x => x.k === el.dataset.k), v = f && TUNE.tuneValue(f, el.value);
    if (!f) continue;
    if (v === null || (!f.opts && !f.list && Number(el.value) !== v)) { said(btn, false, `${f.label}: ${f.list ? `up to ${f.list} whole numbers from ${f.min} to ${f.max}, with commas between` : f.opts ? 'one of ' + f.opts.join(', ') : `a number from ${f.min} to ${f.max}${f.step && f.step !== 1 ? ` in steps of ${f.step}` : ''}`}`); return; }
    out[f.k] = v;
  }
  const bad = META[t] && typeof META[t].tuneCheck === 'function' && META[t].tuneCheck(Object.assign(TUNE.tuneDefaults(t), out));   // (the game's own check of its values together)
  if (bad) { said(btn, false, bad); return; }
  const norm = TUNE.tuneNorm(t, out), own = legacyRead(t);
  if (own && own.err) { said(btn, false, own.err); return; }
  const tuneDiff = canon(norm) !== canon((ctl.tune && ctl.tune[t]) || {}), ownDiff = !!own && canon(own.value) !== canon(legacyStored(t) || {});
  if (!tuneDiff && !ownDiff) { said(btn, true, 'Nothing to save'); return; }
  btn.disabled = true;
  const changes = Object.assign(tuneDiff ? TUNE.tuneChanges(t, (ctl.tune && ctl.tune[t]) || {}, norm) : {}, ownDiff ? cardChanges(legacyStored(t), own.value) : {});
  try {
    if (tuneDiff) {
      await fb.dbM.set(fb.dbM.ref(fb.db, `config/tune/${t}`), Object.keys(norm).length ? norm : null);
      const back = (await fb.dbM.get(fb.dbM.ref(fb.db, `config/tune/${t}`))).val() || {};   // (read back: what the game and the server will deal with)
      if (canon(TUNE.tuneNorm(t, back)) !== canon(norm)) throw new Error('the database kept different values; reload and try again');
      ctl.tune = Object.assign({}, ctl.tune, { [t]: norm });
      if (!Object.keys(norm).length) delete ctl.tune[t];
    }
    if (ownDiff) { await fb.dbM.set(fb.dbM.ref(fb.db, legacyPath(t)), own.value); legacyKeep(t, own.value); }
    await bumpVersion(t, changes);                                   // (a new settings version: the squares dealt from now on are filed under it)
  } catch (e) { said(btn, false, failed(e)); return; }
  render(); said(app.querySelector(`[data-gamesave="${t}"]`) || btn, true, 'Saved');
}
// Reset to defaults: the game's config/tune/<type> and its tuning card's node go (the code's defaults then apply), after a confirm.
async function resetGame(t, btn) {
  if (!confirm(`Put every ${GAMES[t]} setting back to its default? Squares dealt from then on use the defaults.`)) return;
  btn.disabled = true;
  try {
    const changes = Object.assign(TUNE.tuneChanges(t, (ctl.tune && ctl.tune[t]) || {}, {}), legacyPath(t) ? cardChanges(legacyStored(t), null) : {});
    await fb.dbM.set(fb.dbM.ref(fb.db, `config/tune/${t}`), null);
    if (legacyPath(t)) await fb.dbM.set(fb.dbM.ref(fb.db, legacyPath(t)), null);
    await bumpVersion(t, changes, 'Reset to defaults');
    await loadCtl();
  } catch (e) { said(btn, false, 'Not reset: ' + ((e && e.message) || 'the database refused it')); return; }
  render(); said(app.querySelector(`[data-tunereset="${t}"]`) || btn, true, 'Back to the defaults');
}
// An edit on a game's page: the field and the page are marked until Save or Reset redraws it.
const EDIT_SEL = '[data-tune], [data-runcfg], [data-bullcfg], [data-plinkocfg], [data-pigcfg], [data-roadscfg], [data-oddcfg], [data-wheelcfg], [data-attcfg], [data-fingcfg]';
function dirtyMark(el) {
  if (!el || !el.closest || !el.matches || !el.matches(EDIT_SEL)) return;
  const page = el.closest('#gamePage');
  if (!page) return;
  const lab = el.closest('label'); if (lab) lab.classList.add('dirty');
  page.classList.add('dirty');
  const u = page.querySelector('.unsaved'); if (u) u.textContent = 'Unsaved changes';
}
// ---------- the timer (config/timer/spec, read by the server and the game): Find Match's timer and the friend-game default.
// A code: 't30', 't60' (seconds a turn), 'm5+2' (minutes each, seconds added a move: a match clock); core/timer.js timerSpec ----------
const TIMER_DEF = 'm5+5';   // (core/timer.js TIMER_DEFAULT: none set)
function timerParts(v) {
  const m = /^m(\d+)\+(\d+)$/.exec(String(v || '')), t = /^t(\d+)$/.exec(String(v || ''));
  return m ? { kind: 'match', mins: +m[1], inc: +m[2] } : t ? { kind: 'turn', secs: +t[1] } : { kind: 'off' };
}
function timerName(v) {
  const p = timerParts(v);
  return p.kind === 'match' ? `Match clock ${p.mins} min${p.inc ? ` + ${p.inc}s/move` : ''}` : p.kind === 'turn' ? `${p.secs}s/turn` : 'No limit';
}
function timerCard() {
  const cur = (ctl.timer && /^(t30|t60|m(3|5|10)\+(0|2|5))$/.test(ctl.timer.spec)) ? ctl.timer.spec : TIMER_DEF, p = timerParts(cur);
  const sel = (id, opts, v) => `<select id="${id}">${opts.map(([o, l]) => `<option value="${o}"${String(o) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="card ctl" id="timerCard"><h2>Timer</h2>
    <p class="note">Find Match's timer, and the one a friend game starts with. Players choose only a match clock of 3, 5 or 10 minutes (+5 s a move) or No limit: a friend game starts with this one when it is one of those, else 5 minutes. A time per turn and the other increments are for testing (here and in your own lobby). <b>Per turn</b>: each turn has this long (a game that needs longer gets 60 s); two missed turns in a row lose the match. <b>Match clock</b>: chess style, each player has this many minutes for the whole match; only the clock of the player on the move runs, and only once they can act (never during a replay or an animation); the increment is added after every move; a player whose clock reaches zero loses ("[name] ran out of time"). Applies to matches started from now on. As admin you can also pick any timer in your own friend room's lobby.</p>
    <div class="fields"><label>Type ${sel('tmKind', [['turn', 'Per turn'], ['match', 'Match clock']], p.kind)}</label>
      ${p.kind === 'match' ? `<label>Minutes each ${sel('tmMins', [[3, '3'], [5, '5'], [10, '10']], p.mins)}</label><label>Increment ${sel('tmInc', [[0, '+0 s'], [2, '+2 s'], [5, '+5 s']], p.inc)}</label>`
        : `<label>Seconds a turn ${sel('tmSecs', [[30, '30'], [60, '60']], p.secs)}</label>`}</div>
    <p class="note">Now: <b>${esc(timerName(cur))}</b>${cur === TIMER_DEF ? ' (the default)' : ''}.</p></div>`;
}
async function saveTimer() {
  const kind = (document.getElementById('tmKind') || {}).value, val = id => Number((document.getElementById(id) || {}).value);
  const was = timerParts((ctl.timer && ctl.timer.spec) || TIMER_DEF);
  const spec = kind === 'match' ? `m${was.kind === 'match' && document.getElementById('tmMins') ? val('tmMins') : 5}+${was.kind === 'match' && document.getElementById('tmInc') ? val('tmInc') : 5}`
    : `t${was.kind === 'turn' && document.getElementById('tmSecs') ? val('tmSecs') : 30}`;
  const el = document.getElementById('tmKind');
  try { await fb.dbM.set(fb.dbM.ref(fb.db, 'config/timer'), spec === TIMER_DEF ? null : { spec }); ctl.timer = spec === TIMER_DEF ? {} : { spec }; } catch (e) { render(); said(el, false, failed(e)); return; }
  render(); said(document.getElementById('tmKind') || el, true, 'Saved: ' + timerName(spec));
}
// ---------- matchmaking controls: Find Match on or off (features/findMatch, read by the game and the server) ----------
function findCard() {
  const on = !!(ctl.features && ctl.features.findMatch === true);
  return `<div class="card ctl" id="findCard"><div class="row"><h2>Find Match</h2><label class="sw"><input type="checkbox" data-feat="findMatch"${on ? ' checked' : ''}><span>${on ? 'On' : 'Off'}</span></label></div>
    <p class="note">Off: the Find a Match button in the game is greyed out and says "Not available at this time", nobody new joins the queue, and anyone searching is sent back to Play Online. Matches already under way carry on. Play a Friend is not affected.</p></div>`;
}
// ---------- What's new (config/news, written by the server's newsPublish; shown by the game: src/ui/news.js) ----------
const blankNewsDraft = () => ({ title: '', body: '', push: false, layout: 'text', game: '', previewFor: 'standard' });
let NEWS_VISUAL, newsDraft = blankNewsDraft(), newsEdit = null, newsEditNotice = '';
function newsGameName(id) {
  return Object.hasOwn(GAMES, id) && !META[id]?.scOnly && !META[id]?.retired ? GAMES[id] : '';
}
function newsDraftVisual() {
  if (newsDraft.layout === 'premium-gift') return { kind: 'premium-gift' };
  if (newsDraft.layout === 'game' && newsGameName(newsDraft.game)) return { kind: 'game', game: newsDraft.game };
  return null;
}
function newsLayoutFields() {
  if (newsDraft.layout === 'game') {
    const games = Object.keys(GAMES).filter(newsGameName).sort((a, b) => GAMES[a].localeCompare(GAMES[b]));
    return `<label>Mini-game <select id="newsGame"><option value="">Choose a game</option>${games.map(id =>
      `<option value="${esc(id)}"${id === newsDraft.game ? ' selected' : ''}>${esc(GAMES[id])}</option>`).join('')}</select></label>`;
  }
  if (newsDraft.layout === 'premium-gift') return `<button class="btn sm" type="button" data-act="news-starter">Use starter copy</button>
    <label>Preview for <select id="newsPreviewFor">
      <option value="standard">Standard account</option>
      <option value="early"${newsDraft.previewFor === 'early' ? ' selected' : ''}>Founding member</option>
    </select></label>`;
  return '';
}
function newsPreview() {
  const title = newsDraft.title.trim(), body = newsDraft.body.trim(), visual = newsDraftVisual();
  const art = NEWS_VISUAL?.renderNewsVisual(visual, { gameName: newsGameName, gameArt: gameIcon, early: newsDraft.previewFor === 'early' }) || '';
  if (!title && !body && !art) return '<p class="note">Add a title and message to preview your update.</p>';
  return `${title ? `<h4>${esc(title)}</h4>` : ''}${art}${body ? `<p>${esc(body)}</p>` : ''}`;
}
function newsUpdatePreview() {
  const preview = document.getElementById('newsPreview');
  if (preview) preview.innerHTML = newsPreview();
}
function newsUseStarter() {
  if (newsDraft.layout !== 'premium-gift' || !NEWS_VISUAL) return;
  const { title, body } = NEWS_VISUAL.PREMIUM_GIFT_DRAFT;
  if ((newsDraft.title.trim() && newsDraft.title.trim() !== title || newsDraft.body.trim() && newsDraft.body.trim() !== body)
      && !confirm('Replace the draft title and message with the Premium gift starter copy?')) return;
  newsDraft.title = title;
  newsDraft.body = body;
  document.getElementById('newsTitle').value = title;
  document.getElementById('newsBody').value = body;
  newsUpdatePreview();
}
function newsCard() {
  const cur = ctl.news && ctl.news.title ? ctl.news : null;
  const when = cur ? new Date(cur.at || cur.id).toLocaleString() : '';
  return `<div class="card ctl" id="newsCard"><div class="row"><h2>What's new</h2></div>
    <p class="note">Publish a message to show it once over the main menu. Players can read the last 30 days in Settings → What's New. Titles can use up to 60 characters and messages up to 600. Blank lines are kept.</p>
    ${cur ? `<div class="newscur" style="border:1px solid #ccc;border-radius:8px;padding:8px 10px;margin:6px 0"><b>Live now</b> <span class="note">(published ${esc(when)})</span><div style="margin-top:4px"><b>${esc(cur.title)}</b></div><div style="white-space:pre-line">${esc(cur.body)}</div><div class="row" style="margin-top:6px"><button class="btn" data-newsedit="${esc(cur.id)}"${newsEdit ? ' disabled' : ''}>Edit current update</button><button class="btn" data-act="news-clear">Take it down</button></div></div>` : '<p class="note"><b>Nothing live.</b></p>'}
    <div class="fields news-compose">
      <div class="news-layout">
        <label>Layout <select id="newsLayout">
          <option value="text">Plain text</option>
          <option value="game"${newsDraft.layout === 'game' ? ' selected' : ''}>Game card</option>
          <option value="premium-gift"${newsDraft.layout === 'premium-gift' ? ' selected' : ''}>Premium gift</option>
        </select></label>
        <div class="news-layout" id="newsLayoutFields">${newsLayoutFields()}</div>
      </div>
      <label>Title <input id="newsTitle" maxlength="60" value="${esc(newsDraft.title)}" placeholder="New: Mole Bonk!"></label>
      <label>Message <textarea id="newsBody" maxlength="600" rows="5" placeholder="What changed, in a sentence or two.">${esc(newsDraft.body)}</textarea></label>
      <div class="news-preview"><h3 id="newsPreviewLabel">Draft preview</h3><div id="newsPreview" role="region" aria-labelledby="newsPreviewLabel">${newsPreview()}</div></div>
      <label class="sw"><input type="checkbox" id="newsPush"${newsDraft.push ? ' checked' : ''}><span>Also send it as a push notification (iOS app)</span></label></div>
    <p class="note">The push goes to every iPhone with notifications on, except players who switched What's new off in Settings, Notifications. Use it sparingly.</p>
    <div class="row"><button class="btn go" data-act="news-publish">Publish</button></div>${newsHistory()}</div>`;
}
// Every publish and take-down, newest first (admin/newsLog: at, email, title, body, push; a push's sent / tried devices).
let newsPushOnly = false;
function newsHistory() {
  const all = ctl.newsLog || [];
  const rows = newsPushOnly ? all.filter(e => e.push) : all;
  const pushes = all.filter(e => e.push).length;
  const row = e => {
    const when = esc(new Date(e.at).toLocaleString());
    if (e.clear) return `<tr><td>${when}</td><td colspan="2"><i>Taken down</i></td><td></td><td>${esc(e.email || '')}</td></tr>`;
    const push = !e.push ? 'No' : e.tried == null ? 'Sent' : `Sent to ${e.sent}${e.tried !== e.sent ? ` of ${e.tried}` : ''} device${e.tried === 1 ? '' : 's'}`;
    return `<tr><td>${when}</td><td><b>${esc(e.title || '')}</b><br><button class="btn sm" data-newsedit="${esc(e.id || e.at)}"${newsEdit ? ' disabled' : ''}>Edit</button></td><td style="white-space:pre-line;max-width:320px">${esc(e.body || '')}</td><td>${push}</td><td>${esc(e.email || '')}</td></tr>`;
  };
  return `<h3 style="margin-top:14px">History <small>${all.length} · ${pushes} push${pushes === 1 ? '' : 'es'}</small></h3>
    ${newsEditor()}
    <label class="sw"><input type="checkbox" data-newspush${newsPushOnly ? ' checked' : ''}><span>Pushes only</span></label>
    ${rows.length ? `<div style="overflow-x:auto"><table class="tbl" id="newsHist"><thead><tr><th>When</th><th>Title</th><th>Message</th><th>Push</th><th>By</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table></div>` : `<p class="note">${newsPushOnly ? 'No pushes sent yet.' : 'Nothing published yet.'}</p>`}`;
}
function newsEditor() {
  if (!newsEdit) return newsEditNotice ? `<p class="note" role="status">${esc(newsEditNotice)}</p>` : '';
  const { at, title, body, busy, error } = newsEdit, disabled = busy ? ' disabled' : '';
  return `<div class="newscur" style="border:1px solid #ccc;border-radius:8px;padding:8px 10px;margin:6px 0">
    <h4>Edit update from ${esc(new Date(at).toLocaleString())}</h4>
    <div class="fields" style="display:grid;gap:6px">
      <label>Title <input id="newsEditTitle" maxlength="60" value="${esc(title)}"${disabled}></label>
      <label>Message <textarea id="newsEditBody" maxlength="600" rows="5"${disabled}>${esc(body)}</textarea></label>
    </div>
    ${error ? `<p class="note" role="alert">${esc(error)}</p>` : ''}
    <div class="row"><button class="btn go" data-act="news-edit-save"${disabled}>${busy ? 'Saving…' : 'Save without notifying'}</button><button class="btn" data-act="news-edit-cancel"${disabled}>Cancel</button></div>
  </div>`;
}
function newsEditOpen(id) {
  if (newsEdit) return;
  const e = [ctl.news, ...(ctl.newsLog || [])].find(e => e && !e.clear && String(e.id || e.at) === id);
  if (!e) return;
  newsEditNotice = '';
  newsEdit = { id: Number(id), at: e.at, title: e.title, body: e.body };
  render();
  document.getElementById('newsEditTitle')?.focus();
}
async function newsEditSave() {
  if (!newsEdit || newsEdit.busy) return;
  const edit = newsEdit;
  const title = edit.title.trim(), body = edit.body.trim();
  if (!title || !body || /[<>]/.test(title + body)) {
    edit.error = 'Enter a title and a message in plain text.';
    render();
    return;
  }
  edit.busy = true;
  edit.error = '';
  render();
  try {
    const { data } = await fb.fnM.httpsCallable(fb.fns, 'newsEdit')({ id: edit.id, title, body });
    if (!data?.ok || !data.news) throw new Error('The update could not be edited.');
    const corrected = data.news;
    ctl.newsLog = (ctl.newsLog || []).map(e => !e.clear && Number(e.id || e.at) === corrected.id ? { ...e, title: corrected.title, body: corrected.body } : e);
    if (Number(ctl.news?.id) === corrected.id) ctl.news = { ...ctl.news, ...corrected };
    newsEdit = null;
    newsEditNotice = 'Saved without notifying players.';
  } catch (e) {
    edit.busy = false;
    edit.error = failed(e);
  }
  render();
}
async function newsPublish(b, clear) {
  const v = id => (document.getElementById(id) || {}).value || '';
  const title = v('newsTitle').trim(), body = v('newsBody').trim(), push = !!(document.getElementById('newsPush') || {}).checked;
  const visual = clear ? null : newsDraftVisual(), attachment = visual ? { visual } : {};
  if (!clear) {
    Object.assign(newsDraft, { title, body, push });
    if (!title || !body) { said(b, false, 'Write a title and a message first.'); return; }
    if (/[<>]/.test(title + body)) { said(b, false, 'Plain text only: no < or >.'); return; }
    if (newsDraft.layout === 'game' && !visual) { said(b, false, 'Choose a mini-game for the game card.'); return; }
    if (push && !confirm(`Publish and send a push notification to every player's iPhone?\n\n${title}\n${body}`)) return;
  } else if (!confirm("Remove this update from the pop-up and the players' What's New list?")) return;
  b.disabled = true;
  let r;
  try {
    r = (await fb.fnM.httpsCallable(fb.fns, 'newsPublish')(clear ? { clear: true } : { title, body, push, ...attachment })).data;
    if (!r?.ok) throw new Error('The update could not be saved.');
  }
  catch (e) { said(b, false, failed(e)); return; }
  if (!clear) newsDraft = blankNewsDraft();
  const at = r.at || r.id;
  ctl.news = clear ? null : { id: r.id, at, title, body, ...attachment };
  const me = (fb.auth && fb.auth.currentUser && fb.auth.currentUser.email) || null;
  ctl.newsLog = [clear ? { at: Date.now(), email: me, clear: true } : { ...ctl.news, email: me, push, sent: r.sent, tried: r.tried }].concat(ctl.newsLog || []);
  render(); said(b, true, clear ? 'Taken down' : push ? `Published · push sent to ${r.sent} device${r.sent === 1 ? '' : 's'}` : 'Published');
}
// ---------- the leaderboard's launch switch (features/leaderboard, read by the game: net/releases.js lbVisible) ----------
function lbCard() {
  if (!lbAsked && fb) setTimeout(lbList, 0);   // (the hidden players, read once its page is drawn)
  const on = !!(ctl.features && ctl.features.leaderboard === true);
  return `<div class="card ctl" id="lbCard"><div class="row"><h2>Leaderboard</h2><label class="sw"><input type="checkbox" data-feat="leaderboard"${on ? ' checked' : ''}><span>${on ? 'Launched' : 'Hidden'}</span></label></div>
    <p class="note">Hidden: players see no trophy on the main menu, no leaderboard screen and no Leaderboard row in Settings; admins still see all of it, to test. Either way the server keeps recording every game against a person (ratings, this week's wins), so the boards are full the day you launch it. Takes effect at once on every open phone, the iOS app included (one with the leaderboard built in).</p>
    <div class="fields"><label>Games a week against the same opponent that count ${numIn('lb', 'cap', 0, 50)}</label></div>
    <p class="note">0 = no limit: every game against a person moves the rating and this week's wins (the default). A number stops two players pushing each other up by playing over and over: past it, games between those two that week leave the rating alone and the results say "weekly limit". Applies to games that finish from now on.</p>
    <h3>Hidden players</h3>${lbHidden === null ? '<p class="note dim">Loading…</p>' : lbHidden.length ? `<ul class="lbhid">${lbHidden.map(h => `<li>${esc(h.name || h.uid)} <button class="btn sm" data-lbshow="${esc(h.uid)}">Show again</button></li>`).join('')}</ul>` : '<p class="note dim">Nobody is hidden.</p>'}
    <div class="fields"><label>Hide a player by username <input id="lbHideIn" type="text" autocomplete="off" spellcheck="false" placeholder="tester1"></label><button class="btn" data-act="lbhide">Hide</button></div>
    ${lbMsg ? `<p class="note">${esc(lbMsg)}</p>` : ''}<p class="note">The same as the player's own Settings → Leaderboard → Hide me: off both boards at once; their games still move their rating. For accounts you can't log in to (test accounts). Players who hid themselves are listed too.</p></div>`;
}
let lbHidden = null, lbMsg = '', lbAsked = false;
async function lbList() {
  lbAsked = true;
  try { lbHidden = (await fb.fnM.httpsCallable(fb.fns, 'lbHide')({ list: true })).data.hidden || []; } catch (e) { lbHidden = []; lbMsg = 'Could not read the hidden players.'; }
  render();
}
async function lbHideAct(b, uid) {
  const i = document.getElementById('lbHideIn'), name = uid ? null : (i && i.value || '').trim();
  if (!uid && !name) return;
  b.disabled = true;
  try {
    const r = (await fb.fnM.httpsCallable(fb.fns, 'lbHide')(uid ? { uid, on: true } : { name, on: false })).data;
    lbMsg = !r.ok ? `No player called ${name}.` : r.on ? `${r.name || 'They'} can be on the leaderboard again.` : `${r.name || name} is hidden from the leaderboard.`;
  } catch (e) { lbMsg = 'Could not change it.'; }
  await lbList();
}
// ---------- premium's launch switch (features/premium, read by the game: net/releases.js premiumVisible) and test grants ----------
function premiumCard() {
  if (!premAsked && fb) setTimeout(premList, 0);
  const on = !!(ctl.features && ctl.features.premium === true);
  return `<div class="card ctl" id="premCard"><div class="row"><h2>Premium</h2><label class="sw"><input type="checkbox" data-feat="premium"${on ? ' checked' : ''}><span>${on ? 'Launched' : 'Hidden'}</span></label></div>
    <p class="note">While Hidden, only admins see Premium. Admin grants are independent of early-account access and Apple purchases.</p>
    <div class="row"><h3>Free Premium for founding members</h3><label class="sw">${chk('premium', 'early')}<span>${cfgGet('premium', 'early') ? 'Giving' : 'Held'}</span></label></div>
    <p class="note dim">Every account made before Paid Premium opens is a founding member and gets Premium for life while this is on (at sign-up, sign-in and the next deploy's back-fill). Held: nothing new is granted; grants already made stay. While Premium is Launched and this is Giving, players without an account are asked on the main menu to make one.</p>
    <div class="row"><h3>Paid Premium</h3><label class="sw"><input type="checkbox" data-sale${ctl.premiumSale ? ' checked' : ''}><span>${ctl.premiumSale ? 'Selling' : 'Not selling'}</span></label></div>
    <p class="note dim">Not selling: no price or purchase button shows anywhere, except to a purchase test account. Selling: the prices show in the iPhone app, and accounts made from that moment on no longer get Premium free. Turn it on only once the App Store version with the purchases is live.</p>
    <div class="row"><h3>Members</h3><button class="btn sm" data-act="premrefresh">Refresh members</button></div>
    <label>Find a member <input type="search" id="premSearch" value="${esc(premSearch)}" autocomplete="off"></label>
    <p class="note dim">Suspend PRO pauses all perks until you lift it. Apple subscriptions keep billing. Removing an admin grant only removes that grant.</p>
    <div id="premResults">${premResults()}</div>
    <div class="fields"><label>Give premium by username <input id="premIn" type="text" autocomplete="off" spellcheck="false" placeholder="tester1"></label><button class="btn" data-act="premgive">Give</button></div>
    ${premMsg ? `<p class="note">${esc(premMsg)}</p>` : ''}</div>`;
}
const premSource = { early: 'Founding member', apple: 'Apple purchase', admin: 'Admin grant' };
let premSearch = '';
function premResults() {
  if (premMembers === null) return '<p class="note dim">Loading…</p>';
  const q = premSearch.trim().toLowerCase();
  const rows = premMembers.filter(m => (m.name || m.uid).toLowerCase().includes(q));
  return rows.length ? `<ul class="lbhid" style="max-height:45vh;overflow:auto;padding:0">${rows.map(premRow).join('')}</ul>`
    : '<p class="note dim">No members found.</p>';
}
function premRow(m) {
  const uid = esc(m.uid);
  // Only show suspension actions when the deployed callable supports them.
  const action = typeof m.suspended === 'boolean' ? `<button class="btn sm" data-premhold="${uid}">${m.suspended ? 'Lift suspension' : 'Suspend PRO'}</button>` : '';
  return `<li class="row"><strong>${esc(m.name || m.uid)}</strong>
    <span class="dim">${m.suspended ? 'Suspended · ' : ''}${esc(premSource[m.via] || m.via || 'No active grant')}</span>
    ${action}${m.admin ? `<button class="btn sm" data-premoff="${uid}">Remove admin grant</button>` : ''}</li>`;
}
let premMembers = null, premMsg = '', premAsked = false;
async function premList() {
  premAsked = true;
  try { premMembers = (await fb.fnM.httpsCallable(fb.fns, 'premiumGrant')({ list: true })).data.members || []; } catch (e) { premMembers = []; premMsg = 'Could not read the members.'; }
  render();
}
async function premAct(b, uid) {
  const i = document.getElementById('premIn'), name = uid ? null : (i && i.value || '').trim();
  if (!uid && !name) return;
  const member = uid && premMembers?.find(m => m.uid === uid);
  const hold = !!b.dataset.premhold;
  const player = member?.name || uid;
  if (hold && (!member || !confirm(member.suspended
    ? `Lift the PRO suspension for ${player}? Only active grants will return.`
    : `Suspend PRO for ${player}? This blocks all perks, including paid access. It does not cancel or refund Apple subscriptions.`))) return;
  const request = hold ? { uid, suspended: !member.suspended } : uid ? { uid, on: false } : { name, on: true };
  b.disabled = true;
  try {
    const r = (await fb.fnM.httpsCallable(fb.fns, 'premiumGrant')(request)).data;
    premMsg = !r.ok ? 'Player not found.' : hold ? (r.suspended ? `PRO suspended for ${player}.` : `Suspension lifted for ${player}. PRO is ${r.on ? 'active' : 'inactive'}.`)
      : uid ? 'Admin grant removed.' : `Admin grant added for ${r.name || name}.`;
  } catch (e) { premMsg = 'Could not change it.'; }
  await premList();
}
// ---------- Outfit challenges (28 December 2026: the server's gearCount; the pieces and their challenges, src/ui/gearlocks.js) ----------
let gearNow = null, gearErr = '', gearAsked = false, GEAR = null, GLOCK = null;
async function gearCount() {
  gearAsked = true;
  try {
    if (!GEAR) [GEAR, GLOCK] = await Promise.all([import('./src/ui/gear.js'), import('./src/ui/gearlocks.js')]);
    gearNow = (await fb.fnM.httpsCallable(fb.fns, 'gearCount')({})).data; gearErr = '';
  } catch (e) {
    const d = e.details || {};
    gearErr = d.setup ? `Production can't be read from here. Give ${d.account || "staging's functions account"} the role Firebase Realtime Database Admin on ${d.peer}, as on Staging vs production.` : 'Could not count the outfits.';
  }
  render();
}
function gearCard() {
  if (!gearAsked && fb) setTimeout(gearCount, 0);
  let body = `<p class="note">${gearErr ? esc(gearErr) : 'Counting…'}</p>`;
  if (gearNow && !gearErr) {
    const counts = gearNow.counts || {}, all = Object.keys(GEAR.GEAR_ITEMS), free = all.filter(id => !counts[id]);
    const row = id => `<tr><td style="white-space:normal"><b>${esc(GEAR.GEAR_ITEMS[id].name)}</b><br><small>${esc(GLOCK.challengeText(id))}</small></td><td>${counts[id] || 0}</td></tr>`;
    body = `<p><b>Now: ${free.length} of ${all.length} pieces are worn by nobody in production.</b> ${gearNow.players} player${gearNow.players === 1 ? '' : 's'} there wear${gearNow.players === 1 ? 's' : ''} something.</p>
    <div class="row"><button class="btn sm" data-act="gearcount">Count again</button></div>
    ${GEAR.GEAR_SPOTS.map(s => `<h3>${GEAR.SPOT_NAMES[s]}</h3><div style="overflow-x:auto"><table class="t"><thead><tr><th>Piece and challenge</th><th>Worn</th></tr></thead><tbody>${GEAR.gearIds(s).map(row).join('')}</tbody></table></div>`).join('')}`;
  }
  return `<div class="card ctl" id="gearCard"><h2>Outfit challenges</h2>
    <p class="note">Every piece shows a padlock on Your look until the player has done its challenge. Games already played count. What a player was wearing when the challenges arrived is theirs for good. The counts are always production's.</p>${body}</div>`;
}
// Paid Premium (config/premiumSale: the moment it opened; none: nothing for sale). Each environment's own, never copied.
async function saveSale(el) {
  if (el.checked && !confirm('Open Paid Premium? From now on new accounts no longer get Premium free, and the app shows the prices.')) { render(); return; }
  const at = el.checked ? Date.now() : null;
  try { await fb.dbM.set(fb.dbM.ref(fb.db, 'config/premiumSale'), at); ctl.premiumSale = at; } catch (e) { render(); said(app.querySelector('[data-sale]'), false, failed(e)); return; }
  render(); said(app.querySelector('[data-sale]'), true, 'Saved');
}
async function saveFeat(el) {
  const k = el.dataset.feat;
  try {
    await fb.dbM.set(fb.dbM.ref(fb.db, `features/${k}`), el.checked);
    ctl.features = Object.assign({}, ctl.features, { [k]: el.checked });
  } catch (e) { render(); said(el, false, failed(e)); return; }
  render(); said(el, true, 'Saved');
}
// ---------- the bots and the empty-queue alert (admin/config, read by the server) ----------
const chk = (sec, k) => `<input type="checkbox" data-cfg="${sec}.${k}"${cfgGet(sec, k) ? ' checked' : ''}>`;
const numIn = (sec, k, min, max) => `<input type="number" inputmode="numeric" data-cfg="${sec}.${k}" min="${min}" max="${max}" value="${esc(cfgGet(sec, k))}">`;
function botsCard() {
  const list = Object.values(ctl.bots || {}).sort((x, y) => String(x.key).localeCompare(String(y.key)));
  return `<div class="card ctl" id="botsCard"><div class="row"><h2>Bots</h2></div>
    <p class="note">When someone has searched Find Match alone for about 20 seconds, the search screen offers them the computer. If they take it, a bot plays them, shown as "Computer", and the results say they played the computer; it never counts on their Find Match record. Nobody is paired with a bot unasked (December 2026: the hidden bots, their waits and the record switch are gone).</p>
    <div class="fields">
      <label>Bots play at <select data-cfg="bots.level">${[['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([v, l]) => `<option value="${v}"${cfgGet('bots', 'level') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label></div>
    <p class="note">The computer's levels, as in Play Local: Easy is Normal with a careless move now and then; Normal the computer as it has always played, each bot with its own style; Hard searches inside the mini-games and picks its square with its trained judgment, within about 0.3 s a move. The default for new bot matches; a match under way keeps its level.</p>
    <p class="note">How often the computer is taken, and how those matches end: <a href="#health">Health</a>, Find Match.</p>
    ${list.length ? `<div class="tbl" style="margin-top:8px"><table><thead><tr><th>Bot account</th><th style="text-align:left">Plays like</th></tr></thead><tbody>${list.map(x => `<tr><td>${esc(x.username)}</td><td style="text-align:left;white-space:normal">${esc(x.about || '')}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="note">The five bot accounts are made the first time a bot is needed. Their styles and pace are set in functions/bots.js.</p>'}</div>`;
}
// ---------- the computer's difficulty (config/ai): each level's settings and the search's, read by the game and the server (src/core/aiw.js; docs/ai.md) ----------
// (its own copy of the defaults and limits: tests/core/admin-sync.test.js holds it to AI_DEFAULTS and AI_LIMITS)
const AI_LEVELS = [['hard', 'Hard'], ['normal', 'Normal'], ['easy', 'Easy']];
const AI_LV = [['Search', 'Search (playouts a square)', 0, 4000, 10], ['Sharp', 'Sharpness (%)', 0, 100, 1], ['Mistake', 'Mistakes (%)', 0, 80, 1], ['Risk', 'Risk appetite', -6, 8, 1], ['Judge', 'Trained judgment (1 on, 0 off)', 0, 1, 1]];
const AI_DEF = { attack: 1, defend: 1, explore: 0.25, prog: 0.8, fresh: 3.5, drop: 2.5, margin: 2, budget: 300, hardSearch: 1200, hardSharp: 100, hardMistake: 0, hardRisk: 0, hardJudge: 1, normalSearch: 300, normalSharp: 0, normalMistake: 0, normalRisk: 0, normalJudge: 0, easySearch: 0, easySharp: 0, easyMistake: 30, easyRisk: 0, easyJudge: 0 };
const AI_W = [['attack', 'Line value (own lines)', 0.2, 3, 0.05], ['defend', 'Defence priority', 0.2, 3, 0.05], ['explore', 'Playout exploring', 0, 0.8, 0.05], ['prog', 'Playout progress chance', 0.3, 1, 0.05], ['fresh', 'Turns needed in a reset square', 1.5, 6, 0.25], ['drop', 'Search: let go of a square (standard errors)', 0, 6, 0.25], ['margin', 'Tempo play: safe lead (turns)', 1, 5, 0.5], ['budget', 'Time a decision (ms)', 50, 1000, 10]];
const aiFields = () => AI_LEVELS.flatMap(([l]) => AI_LV.map(([k, , lo, hi, step]) => [l + k, lo, hi, step])).concat(AI_W.map(([k, , lo, hi, step]) => [k, lo, hi, step]));
function aiCard() {
  const w = ctl.ai || {}, set = Object.keys(w).filter(k => k in AI_DEF).length, val = k => (w[k] != null ? w[k] : AI_DEF[k]);
  const inp = (k, lo, hi, step) => `<input type="number" data-aik="${k}" min="${lo}" max="${hi}" step="${step}" value="${esc(val(k))}" aria-label="${k}"${w[k] != null && w[k] !== AI_DEF[k] ? ' class="chg"' : ''}>`;
  const lvRows = AI_LEVELS.map(([l, name]) => `<tr><td style="text-align:left"><b>${name}</b></td>${AI_LV.map(([k, , lo, hi, step]) => `<td>${inp(l + k, lo, hi, step)}</td>`).join('')}</tr>`).join('');
  return `<div class="card ctl" id="aiCard"><div class="row"><h2>Computer difficulty</h2><span class="note" style="margin:0">${set ? `${set} changed${w.tuned ? ` · tuned ${P.when(w.tuned)}` : ''}` : 'the code\'s defaults'}</span></div>
    <p class="note">One engine plays all three levels (and the bots, at their level). <b>Search</b>: playouts of the rest of the match for each open square when it chooses where to play (0: it weighs the squares one step ahead, no search). <b>Sharpness</b>: how often it plays a square with its strongest tactics (its tables and searches) rather than the plain ones. <b>Mistakes</b>: how often it makes a careless move (any legal move, anywhere). <b>Risk appetite</b>: points added to what it banks at in the push-your-luck games (bolder above zero). <b>Trained judgment</b>: on (1), it picks its square with the judgment trained on thousands of practice matches, the strongest way it has (December 2026: Hard), and Search is not used; off (0), it picks by Search.</p>
    <div class="tbl"><table><thead><tr><th style="text-align:left">Level</th>${AI_LV.map(x => `<th>${x[1]}</th>`).join('')}</tr></thead><tbody>${lvRows}</tbody></table></div>
    <h3>The search</h3><p class="note">Shared by every level that searches. Time a decision: the most a decision may take on a phone or the server (it stops searching then). Tempo play: a square it leads by more than this many turns can wait while it plays elsewhere; it comes back once the lead is down to the margin.</p>
    <div class="rform">${AI_W.map(([k, label, lo, hi, step]) => `<label class="rf"><span>${label}</span>${inp(k, lo, hi, step)}<small>Default ${AI_DEF[k]} · ${lo}–${hi}</small></label>`).join('')}</div>
    <div class="rform"><button class="btn" data-aisave="1">Save</button><button class="btn" data-airesets="1"${set ? '' : ' disabled'}>Reset to defaults</button></div></div>`;
}
async function saveAi(btn) {
  const next = {};
  for (const [k, lo, hi, step] of aiFields()) {
    const el = app.querySelector(`input[data-aik="${k}"]`); if (!el) continue;
    const v = Number((Math.round(Number(el.value) / step) * step).toFixed(4));
    if (el.value === '' || !Number.isFinite(v) || v < lo || v > hi) { said(btn, false, `${k}: from ${lo} to ${hi}`); return; }
    if (v !== AI_DEF[k]) next[k] = v;
  }
  for (const k of ['tuned', 'matches']) if (ctl.ai && ctl.ai[k] != null) next[k] = ctl.ai[k];
  btn.disabled = true;
  try { await fb.dbM.set(fb.dbM.ref(fb.db, 'config/ai'), Object.keys(next).length ? next : null); ctl.ai = next; } catch (e) { said(btn, false, failed(e)); return; }
  render(); said(app.querySelector('[data-aisave]') || btn, true, 'Saved');
}
async function resetAi(btn) {
  if (!confirm('Put the computer\'s difficulty settings back to the code\'s defaults?')) return;
  btn.disabled = true;
  try { await fb.dbM.set(fb.dbM.ref(fb.db, 'config/ai'), null); ctl.ai = {}; } catch (e) { said(btn, false, 'Not reset: ' + ((e && e.message) || 'the database refused it')); return; }
  render(); said(btn, true, 'Back to the defaults');
}
function alertsCard() {
  const set = k => (ctl.secretsSet && ctl.secretsSet[k] ? '<span class="set">saved</span>' : '<span class="unset">not set</span>');
  const sec = (k, label, type = 'password') => `<label>${label} <input type="${type}" data-secret="${k}" autocomplete="off" placeholder="${ctl.secretsSet && ctl.secretsSet[k] ? 'saved: type to replace' : ''}"> ${set(k)}</label>`;
  const log = (ctl.alertLog || []).slice(0, 8), st = ctl.alertStats || {};
  const out = v => (!v || v === 'off' ? '<span class="dim">–</span>' : v === 'sent' ? '<span class="good">sent</span>' : `<span class="bad">${esc(v)}</span>`);
  const tr = testResult ? `<p class="res">Test: text ${out(testResult.sms)} · email ${out(testResult.email)}</p>` : '';
  const phoneOk = !cfgGet('alerts', 'phone') || /^\+?[\d\s().-]{10,18}$/.test(cfgGet('alerts', 'phone'));
  return `<div class="card ctl" id="alertsCard"><div class="row"><h2>Empty-queue alerts</h2><label class="sw">${chk('alerts', 'enabled')}<span>${cfgGet('alerts', 'enabled') ? 'On' : 'Off'}</span></label></div>
    <p class="note">When someone has searched for this many seconds and nobody else is searching, you get a text and/or an email with a link straight into Find Match. It comes before the computer is offered to them (about 20 s in), so you have until then to join. Your own searches never alert you.</p>
    <div class="fields"><label>${chk('alerts', 'sms')} Text (SMS)</label><label>${chk('alerts', 'email')} Email</label>
      <label>Phone <input type="tel" data-cfg="alerts.phone" value="${esc(cfgGet('alerts', 'phone'))}" placeholder="914-555-0100"></label>${phoneOk ? '' : '<span class="bad">not a phone number</span>'}
      <label>Email <input type="email" data-cfg="alerts.to" value="${esc(cfgGet('alerts', 'to'))}" placeholder="you@example.com"></label>
      <h3>When and how often</h3>
      <label>Alert after ${numIn('alerts', 'after', 0, 600)} s alone</label><label>One per player every ${numIn('alerts', 'cooldownMin', 0, 1440)} min</label>
      <label>At least ${numIn('alerts', 'gapMin', 0, 1440)} min apart</label><label>At most ${numIn('alerts', 'dailyCap', 1, 500)} a day</label>
      <h3>Keys (kept where only the server can read them)</h3>
      ${sec('twilioSid', 'Twilio Account SID', 'text')}${sec('twilioToken', 'Twilio Auth Token')}${sec('twilioFrom', 'Twilio number', 'tel')}
      ${sec('resendKey', 'Resend API key')}${sec('emailFrom', 'From (optional)', 'text')}
      <button class="btn" data-act="save-keys">Save keys</button>${keyMsg ? `<span class="res">${esc(keyMsg)}</span>` : ''}
      <button class="btn go" data-act="test-alert">Send a test alert</button></div>${tr}
    <p class="note">Sent ${n(st.sent)} · held back by the limits ${n(st.held)}</p>
    ${log.length ? `<div class="tbl"><table><thead><tr><th>When (UTC)</th><th>Player</th><th>Text</th><th>Email</th></tr></thead><tbody>${log.map(a => `<tr><td>${new Date(a.at).toISOString().slice(0, 16).replace('T', ' ')}</td><td>${a.test ? '<i>test</i>' : esc(a.username || '')}</td><td>${out(a.channels && a.channels.sms)}</td><td>${out(a.channels && a.channels.email)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
}
async function saveCfg(el) {
  const [sec, k] = el.dataset.cfg.split('.');
  let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value.trim();
  if (el.type === 'number' && (!Number.isFinite(v) || (el.min !== '' && v < Number(el.min)) || (el.max !== '' && v > Number(el.max)))) { said(el, false, `A number from ${el.min} to ${el.max}`); return; }
  try {
    await fb.dbM.set(fb.dbM.ref(fb.db, `admin/config/${sec}/${k}`), v);
    ctl.config = ctl.config || {}; ctl.config[sec] = Object.assign({}, ctl.config[sec], { [k]: v });
  } catch (e) { said(el, false, failed(e)); return; }
  if (el.type === 'checkbox' || el.tagName === 'SELECT') render();   // (a typed field keeps the page as it is: the focus may have moved on)
  said(el, true, 'Saved');
}
async function saveKeys() {
  const ins = [...app.querySelectorAll('input[data-secret]')].filter(i => i.value.trim());
  if (!ins.length) { keyMsg = 'Nothing to save.'; render(); return; }
  try {
    for (const i of ins) {
      await fb.dbM.set(fb.dbM.ref(fb.db, `admin/secrets/${i.dataset.secret}`), i.value.trim());
      await fb.dbM.set(fb.dbM.ref(fb.db, `admin/secretsSet/${i.dataset.secret}`), true);
      ctl.secretsSet[i.dataset.secret] = true;
    }
    keyMsg = `Saved ${ins.length}.`;
  } catch (e) { keyMsg = 'Could not save: ' + (e && e.message); }
  render();
}
async function testAlert(b) {
  b.disabled = true; testResult = null;
  try { testResult = await fb.fnM.httpsCallable(fb.fns, 'testAlert')({}).then(r => r.data); }
  catch (e) { testResult = { sms: 'error: ' + (e && e.message), email: 'error: ' + (e && e.message) }; }
  await loadCtl(); render();
}

// Existing usernames the username rules (the word list) would refuse today: listed for a look, never changed.
function flaggedCard() {
  const f = flagged;
  if (!f) return '<div class="card"><h2>Usernames to review</h2><p class="note">Not checked yet: the check runs after the next deploy.</p></div>';
  const list = Object.entries(f.names || {}).sort((a, b) => a[1].username.localeCompare(b[1].username));
  const when = new Date(f.at).toISOString().slice(0, 16).replace('T', ' ');
  return `<div class="card"><h2>Usernames to review</h2><p class="note">${n(f.checked)} existing usernames checked against the word list on ${when} UTC: ${list.length ? `${list.length} would be refused today. Nothing was changed.` : 'none would be refused.'}</p>${list.length ? `<div class="tbl"><table><thead><tr><th>Username</th><th>Matched</th><th>Account id</th></tr></thead><tbody>${list.map(([uid, v]) =>
    `<tr><td>${esc(v.username)}</td><td>${esc(v.word || v.why || '')}</td><td class="dim">${esc(uid)}</td></tr>`).join('')}</tbody></table></div>` : ''}</div>`;
}

// ---------- Firebase ----------
async function boot() {
  const hook = window.TTT_FIREBASE || null;                      // the tests: the local emulators
  const base = (hook && hook.cdn) || `https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/`;
  const [appM, authM, dbM, fnM] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-database.js'), import(base + 'firebase-functions.js')]);
  const fapp = appM.initializeApp((hook && hook.config) || FIREBASE_CONFIG);
  const auth = authM.getAuth(fapp), db = dbM.getDatabase(fapp), fns = fnM.getFunctions(fapp, 'us-central1');
  if (hook && hook.auth) authM.connectAuthEmulator(auth, hook.auth, { disableWarnings: true });
  if (hook && hook.emulator) dbM.connectDatabaseEmulator(db, hook.emulator.host, hook.emulator.port);
  if (hook && hook.functions) fnM.connectFunctionsEmulator(fns, hook.functions.host, hook.functions.port);
  fb = { authM, dbM, fnM, auth, db, fns, hook };
  let pending = false;
  try { pending = Object.keys(sessionStorage).some(k => k.startsWith('firebase:pendingRedirect')); } catch (e) { /* no storage */ }
  if (pending) { try { await authM.getRedirectResult(auth); } catch (e) { view.error = 'Could not log in. Try again.'; } }   // back from Google's sign-in page
  authM.onAuthStateChanged(auth, u => onUser(u));
}
async function onUser(u) {
  user = u && !u.isAnonymous ? u : null;
  raw = null; model = null;
  chatEmojiEditor = {};
  if (!user) { view.status = 'signin'; render(); return; }
  view = { status: 'loading', error: '' }; render();
  const tok = await fb.authM.getIdTokenResult(user, true).catch(() => null);   // fresh: a flag given a moment ago counts
  if (!tok || tok.claims.admin !== true) { view = { status: 'denied', error: '' }; render(); return; }
  await load();
}
// Everything the pages count, read once as rows (each part on its own: one refused or missing leaves the rest): the matches
// and Find Match searches of the last 90 days (mfacts/{day}, finds/{day}: the server keeps no more), the devices and their
// events, the accounts, the problem reports, the match logs' index (the latest 500 and every reported one), my devices.
const ROW_DAYS = 92;
async function load() {
  try {
    const M = fb.dbM, g = p => M.get(M.ref(fb.db, p)).then(x => x.val()).catch(() => null);
    const since = new Date(Date.now() - ROW_DAYS * 864e5).toISOString().slice(0, 10);
    const days = p => M.get(M.query(M.ref(fb.db, p), M.orderByKey(), M.startAt(since))).then(x => x.val()).catch(() => null);
    const ix = (ord, lim) => M.get(M.query(M.ref(fb.db, 'matchLogIndex'), M.orderByChild(ord), ...lim)).then(x => x.val()).catch(() => null);
    const probe = await M.get(M.ref(fb.db, 'devmeta'));      // (the admin's alone: refused = not the admin yet)
    await loadMetas();
    if (!PS) PS = await import('./src/ui/pstats.js').catch(() => null);
    const [mf, fi, devices, logs, users, local, seen, reports, mlRecent, mlRep, fl, tok, tpl] = await Promise.all([days('mfacts'), days('finds'), g('devices'), g('devlog'), g('users'), g('localStats'), g('lastSeen'), g('reports'),
      ix('last', [M.limitToLast(500)]), ix('reported', [M.startAt(1), M.limitToLast(200)]), g('review/flaggedNames'), g('admin/ownerToken'), g(`templates/${user.uid}`)]);
    playerReports = (await M.get(M.query(M.ref(fb.db, 'playerReports'), M.orderByChild('at'), M.limitToLast(500))).then(x => x.val()).catch(() => null)) || {};   // (players reporting players: their own list on Players, apart from the problem reports)
    await loadCtl();
    devmeta = probe.val() || {}; ownerToken = typeof tok === 'string' ? tok : null; flagged = fl; templates = tpl || {}; mlEvents = {};
    setRaw({ matches: mf || {}, finds: fi || {}, devices: devices || {}, logs: logs || {}, users: users || {}, local: local || {}, seen: seen || {}, reports: reports || {}, logIndex: Object.assign({}, mlRecent || {}, mlRep || {}) });
    view = { status: 'ready', error: '' };
  } catch (e) {
    view = { status: 'denied', error: /permission/i.test(String(e && (e.code || e.message))) ? 'The database refused: the admin flag is not on this account yet.' : 'Could not load the dashboard.' };
  }
  render();
}
function setRaw(d) {
  raw = Object.assign({ matches: {}, finds: {}, devices: {}, logs: {}, users: {}, local: {}, seen: {}, reports: {}, logIndex: {} }, d, { meta: devmeta, bots: ctl.bots || {}, downs: past.downs });
  accts = { users: raw.users, local: raw.local, seen: raw.seen };
  rebuild();
}
async function loadCtl() {
  const g = p => fb.dbM.get(fb.dbM.ref(fb.db, p)).then(s => s.val()).catch(() => null);
  const [config, secretsSet, bots, botStats, alertStats, features, log, releases, runCfg, bullsCfg, wheelsCfg, plinkoCfg, oddCfg, headCfg, flashCfg, snapCfg, hopCfg, scoopCfg, pinCfg, pigCfg, roadsCfg, bowlCfg, chatEmojis, chatEmojiCatalog] = await Promise.all([g('admin/config'), g('admin/secretsSet'), g('bots'), g('botStats'), g('alertStats'), g('features'),
    fb.dbM.get(fb.dbM.query(fb.dbM.ref(fb.db, 'alertLog'), fb.dbM.orderByChild('at'), fb.dbM.limitToLast(8))).then(s => s.val()).catch(() => null), g('releases'), g('config/run'), g('config/bulls'), g('config/wheels'), g('config/plinko'), g('config/oddone'), g('config/headcount'), g('config/flash'), g('config/snapshot'), g('config/skyhop'), g('config/scoop'), g('config/pinball'), g('config/pig'), g('config/roads'), g('config/bowling'), g(CHAT_EMOJI_PATH), g(CHAT_EMOJI_CATALOG), loadMetas()]);
  ctl = { config: config || {}, secretsSet: secretsSet || {}, bots: bots || {}, botStats: botStats || {}, alertStats: alertStats || {}, features: features || {}, releases: releases || {}, runCfg: runCfg || {}, bullsCfg: bullsCfg || {}, wheelsCfg: wheelsCfg || {}, plinkoCfg: plinkoCfg || {}, pigCfg: pigCfg || {}, roadsCfg: roadsCfg || {}, oddCfg: oddCfg || {}, chatEmojis, chatEmojiCatalog, attCfg: { headcount: headCfg || {}, flash: flashCfg || {}, snapshot: snapCfg || {} }, fingCfg: { skyhop: hopCfg || {}, scoop: scoopCfg || {}, bowling: bowlCfg || {}, pinball: pinCfg || {} },
    alertLog: Object.values(log || {}).sort((a, b) => b.at - a.at), tune: (await g('config/tune')) || {}, outLineup: (await g('outLineup')) || {}, voteDone: (await g('voteDone')) || {}, lineup: (await g('config/lineup')) || {}, text: (await g('config/text')) || {}, versions: (await g('config/versions')) || {}, versionLog: (await g('config/versionLog')) || {}, ai: (await g('config/ai')) || {}, anim: (await g('config/anim')) || {}, timer: (await g('config/timer')) || {}, clients: (await g('config/clients')) || {}, online: (await g('config/online')) || {}, premiumSale: (await g('config/premiumSale')) || null, live: (await g('config/live')) || {}, allow: STAGING ? ((await g('admin/staging/allow')) || {}) : {}, stagingMode: STAGING ? ((await g('config/staging/mode')) === 'open' ? 'open' : 'allowlist') : 'allowlist', news: await g('config/news'), newsLog: Object.values((await g('admin/newsLog')) || {}).sort((a, b) => b.at - a.at) };
}
async function signIn(how) {
  view.error = '';
  try {
    const A = fb.authM;
    if (how === 'google') {
      const popup = (fb.hook && fb.hook.popup) || A.signInWithPopup;
      try { await popup(fb.auth, new A.GoogleAuthProvider()); }
      catch (e) { if (/popup-blocked|operation-not-supported/.test(String(e && e.code))) await A.signInWithRedirect(fb.auth, new A.GoogleAuthProvider()); else throw e; }
    } else await A.signInWithEmailAndPassword(fb.auth, document.getElementById('em').value.trim(), document.getElementById('pw').value);
  } catch (e) {
    if (!/popup-closed|cancelled-popup/.test(String(e && e.code))) { view.error = 'Could not log in. Check the details and try again.'; render(); }
  }
}
// A table's controls (src/admin/table.js): its state is the page's (tstates), so a redraw keeps the sort, search and filters.
function tableAct(b) {
  const d = b.dataset, id = d.tsort || d.tfilt || d.tclear || d.tall || d.tcsv;
  if (!id || !P) return false;
  const st = tstate(id);
  if (d.tsort) P.T.sortBy(st, P.T.colsOf(id), d.k);
  else if (d.tfilt) st.open = !st.open;
  else if (d.tclear) { st.q = ''; st.filt = {}; }
  else if (d.tall) st.all = true;
  else if (d.tcsv) { download(`${id.replace(/[^\w-]+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`, P.T.csvOf(id), 'text/csv'); return true; }
  render();
  return true;
}
function download(name, text, type) {
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' }));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}
// A definition's "?" (data-tip): its one line beside it while the pointer or the focus is on it, or after a tap.
let tipEl = null;
function tipShow(i) {
  if (!tipEl) { tipEl = document.createElement('div'); tipEl.id = 'tip'; tipEl.setAttribute('role', 'tooltip'); document.body.appendChild(tipEl); }
  tipEl.textContent = i.dataset.tip; tipEl.hidden = false;
  const r = i.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight, vw = document.documentElement.clientWidth;
  tipEl.style.left = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  tipEl.style.top = (r.top - h - 8 < 4 ? r.bottom + 8 : r.top - h - 8) + 'px';
}
const tipHide = () => { if (tipEl) tipEl.hidden = true; };
const tipOf = e => (e.target.closest ? e.target.closest('[data-tip]') : null);
app.addEventListener('mouseover', e => { const i = tipOf(e); if (i) tipShow(i); });
app.addEventListener('mouseout', e => { if (tipOf(e)) tipHide(); });
app.addEventListener('focusin', e => { const i = tipOf(e); if (i) tipShow(i); });
app.addEventListener('focusout', tipHide);
window.addEventListener('scroll', tipHide, { passive: true });
app.addEventListener('click', e => {
  const tip = tipOf(e);
  if (tip) { tipShow(tip); return; }
  tipHide();
  const txj = e.target.closest && e.target.closest('a[data-txjump]');
  if (txj) { e.preventDefault(); const t = txj.dataset.txjump; location.hash = '#text'; let k = 0; const go = () => { const c = app.querySelector(`[data-txg="${t}"]`); if (c) c.scrollIntoView({ block: 'start' }); else if (++k < 30) setTimeout(go, 100); }; setTimeout(go, 60); return; }   // (the page's modules may still be loading)
  const txr = e.target.closest && e.target.closest('a[data-txreset]');
  if (txr) { e.preventDefault(); txReset(txr); return; }
  if (navOpen && e.target.closest('.nav a')) setNav(false);
  const b = e.target.closest('button'), jump = !b && e.target.closest('a[data-jump]');
  if (jump) { e.preventDefault(); const el = document.getElementById(jump.dataset.jump); if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); return; }   // (a card on the page)
  if (!b) {                                                  // a row that opens something (a person, a match): anywhere on it but a link or a control
    const tr = e.target.closest('tr[data-go]');
    if (tr && !e.target.closest('a, input, select, label, button')) location.hash = tr.dataset.go;
    return;
  }
  if (b.dataset.act === 'nav') { setNav(!navOpen); return; }
  if (b.dataset.gshow) { gamesShow = b.dataset.gshow; render(); return; }
  if (!fb) return;
  if (tableAct(b)) return;
  if (b.dataset.nick) { devEdit = b.dataset.nick; devMsg = ''; render(); const i = document.getElementById('nickIn'); if (i) { i.focus(); i.select(); } return; }
  if (b.dataset.act === 'nicksave') { nickSave(b); return; }
  if (b.dataset.act === 'nickcancel') { devEdit = null; render(); return; }
  if (b.dataset.act === 'gearcount') { b.disabled = true; gearCount(); return; }
  if (b.dataset.act === 'lbhide') { lbHideAct(b, null); return; }
  if (b.dataset.lbshow) { lbHideAct(b, b.dataset.lbshow); return; }
  if (b.dataset.act === 'vsched') { vtSched(); return; }
  if (b.dataset.vsave) { vtSave(b.dataset.vsave, false); return; }
  if (b.dataset.vuse) { vtUse(b.dataset.vuse, b.dataset.wk); return; }
  if (b.dataset.vcdel) { const wk = b.dataset.wk; vnPut(`${wk}/games/${b.dataset.vcdel}`, null, true); vnDraw(wk); vnSay(wk, 'Saving…'); return; }
  if (b.dataset.vclear) { vtSave(b.dataset.vclear, true); return; }
  if (b.dataset.act === 'premrefresh') { b.disabled = true; premMsg = ''; premList(); return; }
  if (b.dataset.act === 'premgive') { premAct(b, null); return; }
  if (b.dataset.premhold) { premAct(b, b.dataset.premhold); return; }
  if (b.dataset.premoff) { premAct(b, b.dataset.premoff); return; }
  if (b.dataset.act === 'exadd') { exAdd(b); return; }
  if (b.dataset.act === 'ownertok') { ownerTok(b); return; }
  if (b.dataset.act === 'ownercopy') { ownerCopy(b); return; }
  if (b.dataset.act === 'goback') { history.back(); return; }
  if (b.dataset.tpldel) { tplDelete(b); return; }
  if (b.dataset.allowdel) { allowEdit(b, b.dataset.allowdel, false); return; }
  if (b.dataset.stmode) { setStagingMode(b, b.dataset.stmode); return; }
  if (b.dataset.act === 'allowadd') { const i = document.getElementById('allowAdd'); allowEdit(b, i && i.value, true); return; }
  if (b.dataset.pastdowns !== undefined) { pastDowns(); return; }
  if (b.dataset.mlexport) { mlExport(b.dataset.mlexport); return; }
  if (b.dataset.retclear) { saveRetire(b, true); return; }
  if (b.dataset.abexport) { abExport(); return; }
  if (b.dataset.txsaveall !== undefined) { txSave(Object.keys(txt.drafts), true); return; }
  if (b.dataset.envapply !== undefined) { if (env.sel.size) { env.confirm = true; render(); } return; }
  if (b.dataset.gamepush) { pushOpen(b.dataset.gamepush, b); return; }
  if (push && b.closest('#pushBox') && (b.dataset.envgo !== undefined || b.dataset.envno !== undefined)) {
    if (b.dataset.envgo !== undefined) pushGo(); else if (!push.applying) { push.data = null; pushDraw(); }
    return;
  }
  if (b.dataset.envgo !== undefined) { envApply(); return; }
  if (b.dataset.envno !== undefined) { if (!env.applying) { env.confirm = false; render(); } return; }
  if (b.dataset.envload !== undefined) { env.msg = ''; envLoad(); return; }
  if (b.dataset.act === 'google') signIn('google');
  else if (b.dataset.act === 'email') signIn('email');
  else if (b.dataset.act === 'signout') fb.authM.signOut(fb.auth);
  else if (b.dataset.act === 'refresh') { b.disabled = true; vtStop(); lhStop(); load(); }
  else if (b.dataset.act === 'save-keys') saveKeys();
  else if (b.dataset.act === 'chat-emoji-save' || b.dataset.act === 'chat-emoji-reset') saveChatEmojis(b.dataset.act === 'chat-emoji-reset');
  else if (b.dataset.testplay) testPlay(b.dataset.testplay);
  else if (b.dataset.gamesave) saveGame(b.dataset.gamesave, b);
  else if (b.dataset.lusave) saveLineup(b.dataset.lusave, b, false);
  else if (b.dataset.lureset) saveLineup(b.dataset.lureset, b, true);
  else if (b.dataset.preset) applyPreset(b.dataset.pgame, b.dataset.preset, b);
  else if (b.dataset.tunereset) resetGame(b.dataset.tunereset, b);
  else if (b.dataset.airesets) resetAi(b);
  else if (b.dataset.animsave) saveAnimCfg(b, false);
  else if (b.dataset.aisave) saveAi(b);
  else if (b.dataset.clientsave) saveClients(b);
  else if (b.dataset.livesave) saveLive(b);
  else if (b.dataset.animreset) saveAnimCfg(b, true);
  else if (b.dataset.act === 'test-alert') testAlert(b);
  else if (b.dataset.act === 'news-starter') newsUseStarter();
  else if (b.dataset.act === 'news-publish') newsPublish(b, false);
  else if (b.dataset.act === 'news-clear') newsPublish(b, true);
  else if (b.dataset.newsedit !== undefined) newsEditOpen(b.dataset.newsedit);
  else if (b.dataset.act === 'news-edit-save') newsEditSave();
  else if (b.dataset.act === 'news-edit-cancel' && !newsEdit?.busy) { newsEdit = null; render(); }
});
app.addEventListener('submit', e => {
  if (e.target.id !== 'chatEmojiAdd') return;
  e.preventDefault();
  addChatEmoji();
});
app.addEventListener('input', e => {
  const v = e.target.dataset || {};
  if (v.vnote) { vnPut(`${v.vnote}/text`, e.target.value); return; }
  if (v.vcn) { vnPut(`${v.wk}/games/${v.vcn}`, { at: vt.data.notes[v.wk].games[v.vcn].at, n: e.target.value }); return; }
  if (e.target.id === 'premSearch') {
    premSearch = e.target.value;
    document.getElementById('premResults').innerHTML = premResults();
    return;
  }
  if (e.target.id === 'chatEmojiInput') {
    Object.assign(chatEmojiEditor, { text: e.target.value, message: '', error: false });
    syncChatEmojiCard();
    return;
  }
  if (e.target.id === 'lineupGameFilter' && lh.page) {
    lh.page.filterLineupHistory(app, e.target.value);
    return;
  }
  if (e.target.id === 'newsTitle') { newsDraft.title = e.target.value; newsUpdatePreview(); }
  if (e.target.id === 'newsBody') { newsDraft.body = e.target.value; newsUpdatePreview(); }
  if (newsEdit && e.target.id === 'newsEditTitle') newsEdit.title = e.target.value;
  if (newsEdit && e.target.id === 'newsEditBody') newsEdit.body = e.target.value;
  if (e.target.dataset && e.target.dataset.tx) { txInput(e.target); return; }
  if (e.target.dataset && e.target.dataset.txq !== undefined) { txSearch(e.target); return; }
  const d = e.target.dataset || {}, id = d.tq || d.tf;
  if (id && P) {                                             // a table's search or a column's filter: as it is typed, the caret kept
    const st = tstate(id), at = e.target.selectionStart, sel = d.tq ? `input[data-tq="${CSS.escape(id)}"]` : `input[data-tf="${CSS.escape(id)}"][data-k="${CSS.escape(d.k)}"]`;
    if (d.tq) st.q = e.target.value; else st.filt[d.k] = e.target.value;
    render();
    const i = app.querySelector(sel); if (i) { i.focus(); try { i.setSelectionRange(at, at); } catch (x) { /* (a type without a caret) */ } }
    return;
  }
  if (d.gf) return;                                          // (a filter: on its change)
  if (note) { note = null; showNote(); } dirtyMark(e.target);   // (an edit after a save: its note goes; on a game's page the edit is marked unsaved)
});
app.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'nickIn') { e.preventDefault(); const b = app.querySelector('[data-act="nicksave"]'); if (b) b.click(); } else if (e.key === 'Escape' && e.target.id === 'nickIn') { devEdit = null; render(); } });
app.addEventListener('change', e => {
  const d = e.target.dataset || {};
  if (d.chatEmoji !== undefined) { changeChatEmoji(e.target); return; }
  if (d.gf) { setFilter(d.gf, e.target.type === 'checkbox' ? e.target.checked : e.target.value); return; }   // the page's filters: every page's, kept in this browser
  if (d.tq || d.tf) return;
  if (d.vnote || d.vcn) { vnFlush(); return; }
  if (d.vcadd) { const t = e.target.value; if (!t) return; vnPut(`${d.vcadd}/games/${t}`, { at: Date.now(), n: '' }, true); vnDraw(d.vcadd); vnSay(d.vcadd, 'Saving…'); return; }
  if (/^v-leave[ab]-/.test(e.target.id)) { vtWarn(e.target.id.slice(9)); return; }
  if (d.envall !== undefined) { env.all = e.target.checked; render(); return; }
  if (e.target.id === 'newsLayout') {
    newsDraft.layout = e.target.value;
    document.getElementById('newsLayoutFields').innerHTML = newsLayoutFields();
    newsUpdatePreview();
    return;
  }
  if (e.target.id === 'newsGame') { newsDraft.game = e.target.value; newsUpdatePreview(); return; }
  if (e.target.id === 'newsPreviewFor') { newsDraft.previewFor = e.target.value; newsUpdatePreview(); return; }
  if (e.target.id === 'newsPush') { newsDraft.push = e.target.checked; return; }
  if (d.newspush !== undefined) { newsPushOnly = e.target.checked; render(); return; }
  if (d.envsel !== undefined || d.envsec !== undefined || d.envselall !== undefined || d.envdir !== undefined) { envCheck(e.target); return; }
  if (d.devex) { devExclude(d.devex, e.target.checked, e.target); return; }
  if (['tmKind', 'tmMins', 'tmInc', 'tmSecs'].includes(e.target.id)) saveTimer();
  else if (d.cfg) saveCfg(e.target);
  else if (d.feat) saveFeat(e.target);
  else if (d.sale !== undefined) saveSale(e.target);
  else if (d.rel) saveRelease(e.target);
  else if (d.hidedep) { hideDepri = e.target.checked; try { localStorage.setItem(HIDE_DEP_KEY, hideDepri ? '1' : '0'); } catch (err) { /* this visit only */ } render(); }
  else if (d.relios) saveRelIos(e.target);
  else if (d.soon || d.soondate) saveSoon(e.target);
  else if (d.leaving || d.leavedate) saveLeaving(e.target);
  else if (d.retire) saveRetire(e.target, false);
  else dirtyMark(e.target);   // (a select or the Mode switch on a game's page)
});
if (window.TTT_FIREBASE && window.TTT_FIREBASE.offline) {   // the tests (tests/ui/admin-games.test.mjs): the page's parts without Firebase, the database stood in for
  window.TTC_ADMIN = { get ctl() { return ctl; }, set ctl(v) { ctl = v; }, set fb(v) { fb = v; }, get devmeta() { return devmeta; }, get model() { return model; }, get filters() { return filters; }, get scope() { return scopeOf(); },
    seed(o) { devmeta = o.devmeta || {}; ownerToken = o.token || null; templates = o.templates || {}; flagged = o.flagged || null; setRaw(o); },   // the rows a page counts (src/admin/metrics.js build's data)
    ready() { user = { email: 'test', uid: 'admin' }; view = { status: 'ready', error: '' }; if (!raw) setRaw({}); },
    set hideDepri(v) { hideDepri = v; }, set gamesShow(v) { gamesShow = v; },
    setFilter, tstate, metaPut, exAdd, loadMetas, loadCtl, draw, render, route, gamesIndex, gamePage, saveGame, resetGame, legacyPath, isReleased, iosOff, gameChanged, raceOn, TEST_TYPES, saveRetire, retireList, saveLineup, saveRelease, saveLeaving, statusOf };
} else boot().catch(() => { app.innerHTML = '<div class="card msg"><h1>Tic Tac Chaos Stats</h1><p>Could not load. Check the connection and reload.</p></div>'; });
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false }); document.addEventListener('gesturechange', e => e.preventDefault(), { passive: false });   // (iPhone's pinch)
