// The setup screen: sides, names, the timer and the mini-game checklist.
import { scTypes } from '../../core/chaos.js';
import { SUPER_CHAOS_ENABLED } from '../../core/config.js';
import { premStar } from '../config.js';
import { PICK_MIN, restrictGames, freshGames, clearOut } from '../../core/games.js';
import { CPU_NAME, NAME_MAX, dealable, normCpu, normLocal } from '../../core/match.js';
import { LEVELS, LEVEL_NAME } from '../../core/aiw.js';
import { TPL_NAME_MAX, acct, deleteTemplate, loggedIn, renameTemplate, saveTemplate, templateList, templates } from '../../net/accounts.js';
import { CLOCK_INCS, CLOCK_MINS, TURN_SECS, setupSpec, specParts } from '../../core/timer.js';
import { other } from '../../core/util.js';
import { GAMES, INFO, NO_SAME_PHONE, SC_ONLY, TYPES } from '../../games/index.js';
import { connected } from '../../net/connect.js';
import { noticeSeq } from '../../net/moves.js';
import { chaosBadge, chaosVisible, friendOff, friendOn, friendTypes, isVault, nowReleases, outLineup, releaseAt, scPicked, testBadge, visibleTypes } from '../../net/releases.js';
import { dbSetup, isHost, net, starting } from '../../net/room.js';
import { advOpen, app, esc, save, state } from '../app.js';
import { CHEV, ICONS, gameIcon, toon, toonT } from '../art.js';
import { cap } from '../comic.js';
import { qBtn } from '../explainer.js';
import { burstSvg, fxAt, fxAttr } from '../fx.js';
import { render } from '../render.js';
import { myGear } from '../../net/gear.js';
import { myColor, pairStyle } from '../../net/colors.js';
import { COLORS, START, paint } from '../colors.js';

/* ----- setup screen ----- */
// Super Chaos (simultaneous rounds) is on for the next match: its switch on (a friend room: the room's, set by the
// host), and the mode visible here (admin only until released). Its checklist holds only the Super Chaos games.
export const chaosSetup = () => (isHost() ? !!state.online.chaos && chaosVisible() : state.setup.vs === 'cpu' && scPicked());   // (Play Local: Super Chaos against the computer is always open; a host's room: only where the switch is on)
export const setupTypes = () => (state.screen === 'friend' ? friendTypes(false) : chaosSetup() ? visibleTypes().filter(t => scTypes().includes(t)) : visibleTypes().filter(t => !SC_ONLY.includes(t) && !(samePhone() && NO_SAME_PHONE.includes(t))));   // (a Super Chaos only game: in its checklist only; Dominoes never on one phone)
export const samePhone = () => !isHost() && state.setup.vs === 'same';   // two people on one phone (Play Human's Same phone)
// The friend games' picker (December 2026): Challenge a friend's Mini-games row (every challenge and the code invite) and Same
// phone's checklist read and write the friend set (net/releases.js friendPick: setup.foff, the games turned off), never Play
// Computer's checklist (setup.games); at least PICK_MIN to send or start.
export const friendPicker = () => state.screen === 'friend' || (state.screen === 'setup' && samePhone());
export function gmap() {
  if (!friendPicker()) return state.setup.games;
  const off = friendOff(state.setup), on = friendOn(state.setup);
  return Object.fromEntries(TYPES.map(t => [t, isVault(t) ? on.has(t) : !off.has(t)]));   // (an out-of-lineup game: off until picked)
}
const need = () => (friendPicker() ? PICK_MIN : 1);   // (the fewest a start or a send needs)
// The Mode selector, Super Chaos | Classic (Play Local, the host's room, Find Match): only where Super Chaos is open
// to this player; its "?" explains Super Chaos.
export const modeRow = sc => (!isHost() || chaosVisible() ? `<div class="timerrow scmode" role="group" aria-label="Mode"><span>Mode ${qBtn('mode', 'sm')}</span><button class="seg${sc ? ' on' : ''}" data-act="gmode" data-v="chaos" aria-pressed="${sc}">Super Chaos${isHost() ? chaosBadge() : ''}</button><button class="seg${sc ? '' : ' on'}" data-act="gmode" data-v="classic" aria-pressed="${!sc}">Classic</button></div>` : '');
// The host's timer: no limit or the admin's Timer (Find Match's clock, the default); an admin host any of them, to test:
// a time per turn (30 or 60 s) or a match clock (3, 5 or 10 minutes each, plus 0, 2 or 5 seconds a move).
function timerRows(cur) {
  const seg = (spec, label, on) => `<button class="seg${on ? ' on' : ''}" data-act="clock" data-v="${spec}" aria-pressed="${on}">${label}</button>`;
  const row = (label, body, q) => `<div class="timerrow" role="group" aria-label="${label}" style="--k:${(body.match(/class="seg/g) || []).length}"><span><i class="cap">${label}</i>${q ? qBtn('timer', 'sm') : ''}</span>${body}</div>`;   // (--k: its choices, one equal column each)
  const p = specParts(cur), m = p.kind === 'match' ? p : { mins: 5, inc: 5 };
  // Players (November 2026): the match clock, minutes each with +5 s a move, or no limit; the "?" beside it says so.
  if (!acct.admin) return row('Minutes', [['off', 'No limit'], ...CLOCK_MINS.map(v => [`m${v}+5`, `${v}`])].map(([v, l]) => seg(v, l, cur === v)).join(''), true);
  // The admin (testing): a time per turn too, and the match clock's other increments.
  const t = p.kind === 'turn' ? p.secs : 30;
  return row('Timer', seg('off', 'No limit', p.kind === 'off') + seg(`m${m.mins}+${m.inc}`, 'Clock', p.kind === 'match') + seg('t' + t, 'Per turn', p.kind === 'turn'))   // (short labels: equal cells, none cut at 320)
    + (p.kind === 'turn' ? row('Seconds a turn', TURN_SECS.map(v => seg('t' + v, `${v}s`, t === v)).join('')) : '')
    + (p.kind === 'match' ? row('Minutes', CLOCK_MINS.map(v => seg(`m${v}+${m.inc}`, `${v}`, m.mins === v)).join(''), true) + row('Added a move', CLOCK_INCS.map(v => seg(`m${m.mins}+${v}`, `+${v}s`, m.inc === v)).join('')) : '');
}
export function renderSetup() {
  const s = state.setup;
  if (!isHost() && s.vs !== 'cpu' && s.vs !== 'same') s.vs = 'cpu';   // (Play Computer or Same phone, restored December 2026)
  if (!isHost() && s.vs === 'cpu') freshGames(clearOut(s, nowReleases(), outLineup), visibleTypes().filter(t => !isVault(t)), releaseAt, Date.now());   // (a game released since the checklist last offered it: on)
  const G = gmap(), VT = setupTypes(), on = VT.filter(t => G[t]).length;   // (an admin-only game does not exist here for anyone but the admin)
  const host = isHost();
  const sc = chaosSetup();
  const guest = host ? other(state.online.me) : null;
  // The host's room: the host is Player 1 and the friend Player 2 (X and O are drawn at random when each match starts).
  const field = p => (p === guest
    ? `<div class="field"><span>Player 2 · friend</span><div class="namebox">${state.online.joined ? esc(s.names[p]) : '<i>not joined yet</i>'}</div></div>`
    : `<div class="field"><span>Player 1 · you</span><div class="namebox">${esc((acct.profile && acct.profile.username) || s.names[p] || 'You')}</div></div>`);   // (hosting needs an account: always its username)
  const chk = chkOf(G);
  const timer = host && !sc ? timerRows(setupSpec(s)) : '';
  const room = host ? `<div class="room"><small>Room code</small><b class="code">${esc(state.online.code)}</b>
      <div class="row"><button class="btn" data-act="share">Share invite</button><button class="btn" data-act="copy-invite">Copy invite</button></div>
      ${state.notice ? `<div class="notice" role="status"${fxAttr(fxAt('notice', noticeSeq))}>${esc(state.notice)}</div>` : ''}
      <div class="status${net.status === 'connected' ? ' ok' : net.status === 'error' ? ' bad' : ''}">${net.status === 'connected' ? `<b>${esc(s.names[guest])}</b> joined · starting…` : esc(net.msg || 'Waiting for friend…')}</div>
      ${net.status === 'error' ? '<button class="btn" data-act="host-retry">Try again</button>' : ''}</div>` : '';
  const ready = setupReady();
  const vsCpu = !host && s.vs === 'cpu';
  const title = host ? 'Host game' : vsCpu ? 'Play Computer' : 'Same phone';
  const sub = '';   // (December 2026's copy sweep: the title says it; the screen shows the rest)
  // Same phone: two people on this phone; player 1 picks X, O or Random, player 2 takes the other side. (The computer is
  // Play Computer's, from the main menu: no Human/Computer choice here.)
  const L = host ? null : normLocal(s), s1 = L && L.pick !== 'random' ? L.pick : null, s2 = s1 ? other(s1) : null;
  const face = side => (side ? toonT(side) : '<span class="rtoon" aria-hidden="true">?</span>');
  const slots = () => {
    const pick = v => `<button class="seg${v === 'random' ? '' : ' ' + v}${L.pick === v ? ' on' : ''}" data-act="lside" data-side="${v}" aria-pressed="${L.pick === v}">${v === 'X' ? 'X' : v === 'O' ? 'O' : 'Random'}</button>`;
    return `<div class="slot ${s1 || 'R'} p1">
      <div class="who-p">${face(s1)}</div>
      <div class="sides three lside" role="group" aria-label="Player 1's side">${pick('X')}${pick('O')}${pick('random')}</div>
      <label class="field ${s1 || ''}"><span>Player 1 name</span><input data-ln="n1" value="${esc(L.n1)}" maxlength="${NAME_MAX}" placeholder="${s1 || 'X or O'}" autocomplete="off" autocapitalize="words" aria-label="Player 1 name"></label></div>
    <div class="slot ${s2 || 'R'} p2">
      <div class="who-p">${face(s2)}</div>
      <label class="field ${s2 || ''}"><span>Player 2 name</span><input data-ln="n2" value="${esc(L.n2)}" maxlength="${NAME_MAX}" placeholder="${s2 || 'X or O'}" autocomplete="off" autocapitalize="words" aria-label="Player 2 name"></label></div>`;
  };
  // Play Computer: you (your username, or "You") against the computer; your side X, O or Random, its difficulty.
  const cpuSlots = () => {
    const C = normCpu(s), c1 = C.pick !== 'random' ? C.pick : null, c2 = c1 ? other(c1) : null, you = (loggedIn() && acct.profile.username) || 'You';
    const pick = v => `<button class="seg${v === 'random' ? '' : ' ' + v}${C.pick === v ? ' on' : ''}" data-act="cside" data-side="${v}" aria-pressed="${C.pick === v}">${v === 'random' ? 'Random' : v}</button>`;
    return `<div class="vscpu"><div class="vsme">${face(c1)}<b>${esc(you)}</b></div><i class="vsv" aria-hidden="true">vs</i><div class="vsme">${face(c2)}<b>${CPU_NAME}</b></div></div>
    <div class="timerrow" role="group" aria-label="You play as"><span>You play as:</span>${pick('X')}${pick('O')}${pick('random')}</div>
    <div class="timerrow" role="group" aria-label="Computer difficulty"><span>Computer difficulty</span>${LEVELS.map(v => `<button class="seg${C.level === v ? ' on' : ''}" data-act="clevel" data-v="${v}" aria-pressed="${C.level === v}">${LEVEL_NAME[v]}</button>`).join('')}</div>`;
  };
  // Play Computer in Comic Chaos (comic.css, the calm level): a VS card with the real X and O (the one you will be and
  // the computer's; Random: both, taking turns), your side and the level as skewed panels, the chosen one inverted to
  // ink and yellow, the mini-games, and Start as the one big panel under it all.
  // The code room's lobby (December 2026): the code to share, who is in, and what kind of game it is. No options: a Live
  // room plays 5 minutes each (+5 s a move) and a Daily one 48 hours a move, with every released mini-game; the match starts
  // as the friend joins (functions/index.js autoStart). Start shows only if that start has not come a few seconds after.
  if (host) {
    const o = state.online, daily = o.roomKind === 'daily';
    const late = o.joined && o.joinedAt && Date.now() - o.joinedAt > 4000 && !daily;
    return `<main class="scr setup cc calm hostset">
    <div class="bar"><button class="back" data-act="lobby-back" aria-label="${daily ? 'Back: the code stays open' : 'Close the room and go back to Challenge a friend'}">${CHEV}Back</button>
      <div class="ttl"><b>Invite with a code</b></div></div>
    <div class="setup-box" data-keep-scroll="setup">
    ${room}
    <div class="names">${field(o.me)}${field(guest)}</div>
    <p class="hostkind"><b>${daily ? 'Daily' : 'Live'}</b> ${daily ? '48 hours a move' : '5 minutes each, +5 s a move'} · starts when your friend joins${daily ? '. You can leave this screen: the code stays open for 3 days.' : ''}</p>
    </div>
    ${late || starting() ? `<div class="setup-foot"><button class="pn y big m-start${starting() ? ' busy' : ''}" data-act="start"${connected && !starting() ? '' : ' disabled'}${starting() ? ' aria-busy="true" aria-live="polite"' : ''}>${starting() ? '<i class="spinr" aria-hidden="true"></i>' : ''}<b>${starting() ? 'Starting…' : 'Start!'}</b></button></div>` : ''}</main>`;
  }
  if (vsCpu) {
    const C = normCpu(s), c1 = C.pick !== 'random' ? C.pick : null, c2 = c1 ? other(c1) : null, you = (loggedIn() && acct.profile.username) || 'You';
    const duo = paint('X', myColor(), START);                   // (this player at the left, the computer at the right, whichever side each draws)
    const who = (side, ph, g = null, c = ph ? duo.O : duo.X) => (side ? `<span class="vsface">${toon(side, g, c)}<b class="sr">${esc(side)}</b></span>` : `<span class="vsface rflip${ph ? ' ph' : ''}" aria-label="X or O, drawn every match">${toon('X', g, c)}${toon('O', g, c)}</span>`);
    const opt = (act, attr, v, label, on, k) => `<button class="pn opt${on ? ' on' : ''}${v === 'X' || v === 'O' ? ' g' + v : ''}${k % 2 ? ' fr' : ''}" data-act="${act}" ${attr}="${v}" aria-pressed="${on}" style="--k:${k}"><b>${label}</b></button>`;
    const meter = n => `<i class="lvm" aria-hidden="true">${[1, 2, 3].map(j => `<i class="${j <= n ? 'on' : ''}"></i>`).join('')}</i>`;
    return `<main class="scr setup cc calm cpuset">
    <div class="bar"><button class="back" data-act="menu" aria-label="Back to the main menu">${CHEV}Menu</button>
      <div class="ttl"><b>Play Computer</b></div></div>
    <div class="setup-box" data-keep-scroll="setup">
      <div class="vscard ccpunch" style="${pairStyle(duo)}"><div class="vsme">${who(c1, 0, myGear())}<b>${esc(you)}</b></div><span class="vsv" aria-hidden="true">${burstSvg('VS', 'w', 120, 80, 40)}</span><div class="vsme">${who(c2, 1)}<b>${CPU_NAME}</b></div></div>
      <div class="pickrow" style="--me:${COLORS[duo.X.id].c}" role="group" aria-label="You play as"><span class="cap" style="--k:.5">you play as</span><div class="opts">${['X', 'O', 'random'].map((v, k) => opt('cside', 'data-side', v, v === 'random' ? 'Random' : v, C.pick === v, k + 1)).join('')}</div></div>
      <div class="pickrow" role="group" aria-label="Computer difficulty"><span class="cap" style="--k:3.5">computer difficulty</span><div class="opts">${LEVELS.map((v, k) => opt('clevel', 'data-v', v, `${meter(k + 1)}${LEVEL_NAME[v]}`, C.level === v, k + 4)).join('')}</div></div>
      ${gamesPanel(VT, on, chk)}
    </div>
    <div class="setup-foot"><button class="pn y big m-start" data-act="start"${ready ? '' : ' disabled'} style="--k:8"><i class="ptag" aria-hidden="true">go!</i><b>Start!</b></button>${(w => `<small class="warn${w ? '' : ' info'}" role="status">${w || modeNote || CPU_HINT}</small>`)(setupWarn())}</div></main>`;
  }
  return `<main class="scr setup cc calm ${host ? 'hostset' : 'sameset'}">
    <div class="bar">${host ? `<button class="back" data-act="lobby-back" aria-label="Close the room and go back to Challenge a friend">${CHEV}Back</button>` : vsCpu ? `<button class="back" data-act="menu" aria-label="Back to the main menu">${CHEV}Menu</button>` : `<button class="back" data-act="human-go" aria-label="Back to Start a game">${CHEV}Back</button>`}
      <div class="ttl"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div></div>
    <div class="setup-box" data-keep-scroll="setup">
    ${room}
    ${host ? `<div class="names">${field(state.online.me)}${field(guest)}</div>` : vsCpu ? cpuSlots() : `<div class="slots">${slots()}</div>`}
    ${SUPER_CHAOS_ENABLED ? modeRow(sc) : ''}
    ${timer}
    ${gamesPanel(VT, on, chk)}
  </div>
  <div class="setup-foot">${host && starting() ? '<button class="primary busy" data-act="start" disabled aria-busy="true" aria-live="polite"><i class="spinr" aria-hidden="true"></i>Starting…</button>' : `<button class="primary" data-act="start"${ready ? '' : ' disabled'}>Start match</button>`}${(w => `<small class="warn${w ? '' : modeNote ? ' info' : ''}" role="status">${w || modeNote}</small>`)(setupWarn())}</div></main>`;
}
// A brief note in the setup's foot (its reserved line): Human chosen for player 2 while Super Chaos was on
// switched the mode to Classic.
let modeNote = '', modeNoteTimer = 0;
export function noteMode(text, ms = 3000) {
  modeNote = text; clearTimeout(modeNoteTimer);
  modeNoteTimer = setTimeout(() => { modeNote = ''; if (state.screen === 'setup') render(); }, ms);
}
/* ----- Templates (admin only for now): named mini-game selections saved on the account (net/accounts.js templates) -----
 * A row above the Mini-games section on every setup screen with the checklist (Play Computer, the host's lobby, Same
 * phone), for an admin alone (acct.admin; nobody else sees a trace of it): the account's templates as a list (name · N
 * games), one chosen at a time, and under it a bar of fixed shape: Use (the template's selection goes onto the checklist,
 * never a game this screen may not deal: setGames, which also writes a lobby's setup), Update (the checklist as it stands
 * saved back to the chosen template: editing is Use, tick or untick, Update), Rename, Delete (asks first), and Save as
 * template (a name typed in place: a field with Save and Cancel, never the browser's prompt). The field's text survives a
 * redraw (read back from the page before the screen is drawn again) and keeps the focus (its id, ui/keyboard.js). */
export const tpl = { sel: null, base: null, mode: null, draft: '', confirm: false, note: '' };   // sel: the chosen template's id; mode: null | 'save' | 'rename' (the name field up); confirm: Delete asked
export const tplOn = () => !!acct.admin && !!state.setup;
// The template the checklist matches exactly (its games among those this screen may deal; the chosen one first), or null: "Custom".
export function tplMatch(VT) {
  if (!templates || !state.setup) return null;
  const G = gmap(), mine = VT.filter(t => G[t]);
  if (!mine.length) return null;
  const same = t => { const g = VT.filter(k => t.games[k] === true); return g.length === mine.length && g.every(k => G[k]); };
  const list = templateList(), first = list.find(t => t.id === tpl.base);
  const hit = (first && same(first) ? first : list.find(same));
  return hit ? hit.id : null;
}
// The row's state after the checklist changed in place: the matching template lit, or Custom; the bar's buttons follow.
export function tplSync() {
  if (!tplOn() || !app.querySelectorAll) return;
  tpl.sel = tplMatch(setupTypes());
  const base = tpl.sel ? tpl.sel : tpl.base;
  for (const b of app.querySelectorAll('.tplrow')) { const on = b.dataset.id === tpl.sel; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  const c = app.querySelector('.tplcus'); if (c) c.classList.toggle('off', !!tpl.sel);
  if (tpl.note) { tpl.note = ''; const n = app.querySelector('.tpls .games-h small'); if (n) n.textContent = 'On your account'; }   // (an "applied" note is about the last tap)
  for (const a of ['tpl-update', 'tpl-rename', 'tpl-del']) { const b = app.querySelector(`[data-act="${a}"]`); if (b) b.disabled = !(base && templates && templates[base]); }
}
// More templates than the list shows (December 2026, Jared: three whole rows looked like all there were): the list ends in
// half a row, fades at an edge with more past it, and says how many ("5 more ▾", a tap goes on to them). The cues lie in
// the list itself (sticky), so a drag from one scrolls it; tplCue follows the scroll, in place, never a redraw.
// Challenge a friend's friends list (ui/screens/social.js) is the same kind of list: `.long`, its rows `.sorow`.
export const TPL_ROWS = 3;   // (whole rows on show; styles.css .tpllist)
const cueText = n => `${n} more`;
export const cueHtml = (dir, n, act = 'tpl-more', what = 'templates') => `<div class="tplcue ${dir}${n ? '' : ' off'}"><button data-act="${act}" data-dir="${dir}" aria-label="Show more ${what} ${dir === 'dn' ? 'below' : 'above'}"${n ? '' : ' tabindex="-1"'}><b>${cueText(n)}</b>${CHEV}</button></div>`;
export function tplCue(box = app.querySelector && app.querySelector('.tpllist.long, .frlist.long')) {
  if (!box || !box.getBoundingClientRect) return;
  const v = box.getBoundingClientRect(), n = { up: 0, dn: 0 };
  for (const b of box.querySelectorAll('.tplrow, .sorow')) { const r = b.getBoundingClientRect(); if (r.top < v.top - 6) n.up++; else if (r.bottom > v.bottom + 6) n.dn++; }   // (a row not whole on show counts as more)
  for (const dir of ['up', 'dn']) {
    const c = box.querySelector('.tplcue.' + dir); if (!c) continue;
    c.classList.toggle('off', !n[dir]);
    c.firstElementChild.tabIndex = n[dir] ? 0 : -1;
    if (n[dir]) c.querySelector('b').textContent = cueText(n[dir]);   // (none left: it fades out with the words it had)
  }
}
export function tplMore(el) {
  const box = el && el.closest && el.closest('.tpllist, .frlist'); if (!box) return;
  const by = (box.clientHeight - 30) * (el.dataset.dir === 'up' ? -1 : 1);
  const go = () => box.scrollBy({ top: by, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  requestAnimationFrame(() => requestAnimationFrame(go));   // (after ui/input.js has put a tapped list back where it stood)
}
// The checklist's selection as a template's games: the games on, among those this screen may deal.
const tplSelection = VT => { const G = gmap(); return Object.fromEntries(TYPES.filter(t => G[t] && VT.includes(t)).map(t => [t, true])); };
export function templatesRow(VT) {
  if (!tplOn()) return '';
  const f = app.querySelector && app.querySelector('#tplname');                   // (a redraw while a name is being typed: the text as it stands comes along)
  if (f && typeof f.value === 'string') tpl.draft = f.value;
  const list = templateList();
  if (tpl.base && !(templates && templates[tpl.base])) { tpl.base = null; tpl.confirm = false; if (tpl.mode === 'rename') tpl.mode = null; }
  tpl.sel = tplMatch(VT);                                                          // (lit by the checklist itself: a change to any box makes it Custom, the same games again light it)
  const cur = tpl.sel ? templates[tpl.sel] : tpl.base ? templates[tpl.base] : null;   // (what Update, Rename and Delete act on: the lit one, else the last one chosen)
  const n = t => Object.keys(t.games).filter(k => VT.includes(k)).length;
  const rows = list.length ? list.map(t => `<button class="tplrow${t.id === tpl.sel ? ' on' : ''}" data-act="tpl-pick" data-id="${esc(t.id)}" aria-pressed="${t.id === tpl.sel}"><b>${esc(t.name)}</b><small>${n(t)} game${n(t) === 1 ? '' : 's'}</small></button>`).join('')
    : `<i class="tplnone">${templates ? 'No templates yet' : 'Loading your templates…'}</i>`;
  const long = list.length > TPL_ROWS;
  let bar;
  if (tpl.mode) bar = `<label class="tplfield"><input id="tplname" aria-label="Template name" maxlength="${TPL_NAME_MAX}" value="${esc(tpl.draft)}" placeholder="${tpl.mode === 'rename' ? 'New name' : 'Template name'}" autocomplete="off" autocapitalize="words" enterkeyhint="done"></label>
      <div class="tplbtns"><button class="btn tplb go" data-act="tpl-ok">${tpl.mode === 'rename' ? 'Rename' : 'Save'}</button><button class="btn tplb" data-act="tpl-cancel">Cancel</button></div>`;
  else if (tpl.confirm && cur) bar = `<p class="tplask" role="status">Delete “${esc(cur.name)}”?</p>
      <div class="tplbtns"><button class="btn tplb" data-act="tpl-cancel">No</button><button class="btn tplb go" data-act="tpl-del-yes">Yes, delete</button></div>`;
  else bar = `<div class="tplbtns"><button class="btn tplb" data-act="tpl-update"${cur ? '' : ' disabled'}>Update</button><button class="btn tplb" data-act="tpl-rename"${cur ? '' : ' disabled'}>Rename</button><button class="btn tplb" data-act="tpl-del"${cur ? '' : ' disabled'}>Delete</button></div>
      <div class="tplbtns"><button class="btn tplb wide" data-act="tpl-save">Save as template</button></div>`;
  return `<div class="tpls" role="group" aria-label="Templates"><div class="games-h"><span>Templates</span><small>${tpl.note ? esc(tpl.note) : 'On your account'}</small><em class="tplcus${tpl.sel ? ' off' : ''}">Custom</em></div>
      <div class="tpllist${long ? ' long' : ''}" data-keep-scroll="tpls">${long ? cueHtml('up', 0) : ''}${rows}${long ? cueHtml('dn', list.length - TPL_ROWS) : ''}</div><div class="tplbar">${bar}</div></div>`;
}
// The Templates row's buttons (ui/input.js hands every tpl-* action here).
export function tplAct(act, el) {
  if (!tplOn() || (state.screen !== 'setup' && state.screen !== 'friend')) return;
  if (act === 'tpl-more') { tplMore(el); return; }
  const VT = setupTypes(), cur = templates && templates[tpl.sel || tpl.base];
  tpl.note = '';
  if (act === 'tpl-pick') {                                                        // (choosing a template checks exactly its games, at once)
    const id = el && el.dataset.id in (templates || {}) ? el.dataset.id : null, c = id && templates[id];
    tpl.confirm = false; if (tpl.mode === 'rename') tpl.mode = null;
    if (c) { tpl.base = id; setGames(g => { for (const t of TYPES) g[t] = VT.includes(t) && c.games[t] === true; }); tpl.note = `“${c.name}” applied`; }
  }
  else if (act === 'tpl-update' && cur) { tpl.note = saveTemplate(null, tplSelection(VT), tpl.sel || tpl.base, TYPES) ? `“${cur.name}” updated` : 'Tick at least one mini-game'; }
  else if (act === 'tpl-save') { tpl.mode = 'save'; tpl.draft = ''; tpl.confirm = false; }
  else if (act === 'tpl-rename' && cur) { tpl.mode = 'rename'; tpl.draft = cur.name; tpl.confirm = false; }
  else if (act === 'tpl-ok' && tpl.mode) {
    const f = app.querySelector && app.querySelector('#tplname'), name = (f && typeof f.value === 'string' ? f.value : tpl.draft).replace(/\s+/g, ' ').trim();
    if (!name) { tpl.note = 'Type a name first'; render(); return; }
    if (tpl.mode === 'rename') { if (cur && renameTemplate(tpl.sel || tpl.base, name)) tpl.note = 'Renamed'; }
    else { const id = saveTemplate(name, tplSelection(VT), null, TYPES); if (id) { tpl.base = id; tpl.note = `“${name}” saved`; } else tpl.note = 'Tick at least one mini-game'; }
    tpl.mode = null; tpl.draft = '';
  }
  else if (act === 'tpl-cancel') { tpl.mode = null; tpl.confirm = false; tpl.draft = ''; }
  else if (act === 'tpl-del' && cur) tpl.confirm = true;
  else if (act === 'tpl-del-yes' && cur) { deleteTemplate(tpl.sel || tpl.base); tpl.sel = null; tpl.base = null; tpl.confirm = false; tpl.note = 'Deleted'; }
  render(); tplCue();
  if (tpl.mode) { const f = app.querySelector && app.querySelector('#tplname'); if (f && f.focus) f.focus({ preventScroll: true }); }
}
// A checklist box: the game, ticked from the map in use (gmap: Play Computer's checklist, or the friend set).
const chkOf = G => t => `<label class="chk${G[t] ? '' : ' off'}${dealable(t) ? '' : ' wait'}" title="${dealable(t) ? '' : `Loading its ${t === 'trivia' ? 'questions' : 'physics'}… (needs a connection the first time)`}"><input type="checkbox" data-t="${t}"${G[t] ? ' checked' : ''}>${gameIcon(t)}<span>${INFO[t].name.replace(/\//g, '/<wbr>')}</span>${isVault(t) ? '' : testBadge(t)}${dealable(t) ? '' : '<i class="tst wait">Loading</i>'}${qBtn(t, 'sm')}</label>`;
// Challenge a friend's Mini-games row (ui/screens/social.js): the friend set's summary, its sheet behind it.
export function friendGamesRow() { const G = gmap(), VT = setupTypes(); return gamesPanel(VT, VT.filter(t => G[t]).length, chkOf(G), 'Games to draw from'); }
// How many mini-games are on: "All", or "x/N".
export const gamesCount = (on, n) => (on === n ? 'All' : `${on}/${n}`);
// The summary the setup's Mini-games row shows (December 2026): "All 17", or "5 of 17".
export const gamesSummary = (on, n) => (on === n ? `All ${n}` : `${on} of ${n}`);
// The Mini-games row and its sheet (December 2026): one summary row on the setup screen ("Mini-games  All 17 ›"), so the
// screen fits on one page; a tap opens a sheet that slides up over the dimmed setup screen, drawn outside the screen's
// <main> (renderGameSheet, from ui/render.js beside the explainer: nothing of the screen, its transforms or its clipping
// reaches it, and no Menu inside it): its own title and count, Done (the one way back; a tap on the dimmed screen too:
// the same data-act as the row, setAdvOpen in ui/input.js), the templates at the top (an admin's), Select / Deselect all
// and the checklist below, scrolling within the sheet. It slides up once, as it opens (`sheetAt`, its animations anchored there: ui/fx.js anchorFx), never on a redraw.
let sheetHtml = '', sheetWas = false, sheetAt = 0;
function gamesPanel(VT, on, chk, label = 'Mini-games') {
  const row = `<button class="adv-h gsum" data-act="adv" aria-haspopup="dialog" aria-expanded="${advOpen}"><span>${label}</span><small>${gamesSummary(on, VT.length)}</small><i class="chev">${CHEV}</i></button>`;
  if (advOpen && !sheetWas) sheetAt = performance.now();
  sheetWas = advOpen;
  const kind = state.screen === 'friend' ? 'friend-scr' : isHost() ? 'hostset' : state.setup.vs === 'cpu' ? 'cpuset' : 'sameset';   // (the screen's own classes on the sheet's root, display: contents: the checklist keeps the screen's look)
  sheetHtml = !advOpen ? '' : `<div class="gsheet-root setup cc calm ${kind}"${fxAttr(Math.round(sheetAt))}><div class="gsheet-dim" data-act="adv" aria-hidden="true"></div><div class="gsheet in" role="dialog" aria-modal="true" aria-label="Mini-games"><div class="gsh-bar"><b>Mini-games</b><span class="gsh-c"><small class="gsh-n">${gamesSummary(on, VT.length)}</small>${friendPicker() ? `<i class="gsh-warn" role="status">${on < PICK_MIN ? pickLine : ''}</i>` : ''}</span><button class="pn y gdone" data-act="adv"><b>Done</b></button></div>
      <div class="gsh-body" data-keep-scroll="gsheet">${templatesRow(VT)}<div class="games-top"><button class="btn selall" data-act="games-none"${on === 0 ? ' disabled' : ''}>Deselect all</button><button class="btn selall" data-act="games-all"${on === VT.length ? ' disabled' : ''}>Select all</button></div>${gamesGroups(VT, chk)}</div></div></div>`;
  return `<div class="adv">${row}</div>`;
}
// The checklist: the lineup's games, then (a premium member's, December 2026) the out-of-lineup ones in a group of their own.
function gamesGroups(VT, chk) {
  const out = VT.filter(t => isVault(t)), main = VT.filter(t => !out.includes(t));
  return `<div class="games">${byName(main).map(chk).join('')}</div>` + (out.length ? `<div class="gvhead"><i class="cap">Out of lineup</i>${premStar('vlt')}</div><div class="games gvault">${byName(out).map(chk).join('')}</div>` : '');
}
// The sheet, drawn after the screen (ui/render.js): only while a setup screen with it open is on show.
export function renderGameSheet() { return (state.screen === 'setup' || state.screen === 'friend') && advOpen ? sheetHtml : ''; }
export const pickLine = `Pick at least ${PICK_MIN}`;   // (the friend set under PICK_MIN: said in the reserved line, the send and start controls disabled)
// The Mini-games checklist: one list in alphabetical order (a game's kind, meta.js category, is in its "?").
export const byName = types => types.slice().sort((a, b) => INFO[a].name.localeCompare(INFO[b].name));
// Start opens once at least one mini-game is on (online, also once the friend is in).
const onGames = () => { const G = gmap(); return setupTypes().filter(t => G[t]); };   // the games on, among those this player may see (Super Chaos: its own)
function setupReady() { const on = onGames().length; return isHost() ? !!(on && state.online.joined && connected) : on >= need(); }
const CPU_HINT = '';   // Play Computer's foot with nothing to warn of: nothing (the rules are How to Play's)
function setupWarn() { const on = onGames().length; return !on && !friendPicker() ? 'pick a mini-game or two' : on < need() ? pickLine : ''; }   // (the host waiting: the friend's slot says so)
// Ticking a mini-game (or Select all) changes the screen in place, with no re-render, so the list
// stays exactly where it was scrolled and Mini-games stays open. The choice is saved for the next match.
export function setGames(change) {
  const s = state.setup, VT = setupTypes();
  if (friendPicker()) {                                            // the friend set: kept as the games turned off (a game this screen does not show keeps its own state)
    const m = gmap(), was = friendOff(s);
    change(m);
    const wasOn = friendOn(s);
    s.foff = TYPES.filter(t => (VT.includes(t) && !isVault(t) ? !m[t] : was.has(t)));
    s.fon = TYPES.filter(t => (VT.includes(t) && isVault(t) ? !!m[t] : wasOn.has(t)));   // (out-of-lineup games: kept as the ones picked)
  } else change(s.games);
  save();
  const G = gmap(), on = onGames().length;
  for (const box of app.querySelectorAll('input[data-t]')) {
    const v = !!G[box.dataset.t];
    box.checked = v;
    box.closest('.chk').classList.toggle('off', !v);
  }
  for (const n of app.querySelectorAll('.adv-h small, .gsh-n')) n.textContent = gamesSummary(on, VT.length);
  tplSync();
  const all = app.querySelector('[data-act="games-all"]'); if (all) all.disabled = on === VT.length;
  const none = app.querySelector('[data-act="games-none"]'); if (none) none.disabled = on === 0;
  const start = app.querySelector('[data-act="start"]'); if (start && !start.classList.contains('busy')) start.disabled = !setupReady();
  const ok = on >= need();
  for (const b of app.querySelectorAll('.needpick')) b.disabled = !ok;   // (Challenge a friend: every Challenge and the code invite, PICK_MIN or more)
  for (const n of app.querySelectorAll('.gsh-warn, .pickwarn')) n.textContent = friendPicker() && !ok ? pickLine : '';
  const warn = app.querySelector('.setup-foot .warn'), w = setupWarn();
  if (warn) { warn.textContent = w || modeNote || (app.querySelector('main.cpuset') ? CPU_HINT : ''); warn.classList.toggle('info', !w); }
  if (!friendPicker()) dbSetup({ games: restrictGames(Object.assign({}, s.games), VT) });   // (the room never holds a game its host may not deal)
}
