// The end of a match: the win, loss and draw screens.
import { hashSvg } from '../hash.js';
import { normCpu, playerName } from '../../core/match.js';
import { other } from '../../core/util.js';
import { connected } from '../../net/connect.js';
import { findVisible, isMM } from '../../net/matchmaking.js';
import { daily, dailyAck, isDailyMatch } from '../../net/daily.js';
import { dailyAsked, dailyPending } from '../../net/social.js';
import { lobby, room } from '../../net/room.js';
import { N, esc, save, state, isYou } from '../app.js';
import { toonFit, toonT } from '../art.js';
import { RATINGS_ENABLED } from '../config.js';
import { record, signed } from './profile.js';
import { netBar } from '../turnbar.js';
import { shareBtn, shareLine, storyBtn } from '../sharecard.js';
import { CICON, bubble, burstBadge, panel, rays, smallPanel } from '../comic.js';
import { matchesDone } from '../onboard.js';
import { askHtml, endKey } from '../acctask.js';
import { DEMO, storeLink } from '../demo.js';
import { getAppLink } from '../getapp.js';
import { h2hLine, seriesView } from '../series.js';
import { headToHead } from '../../net/statscache.js';
import { fxAttr } from '../fx.js';
import { acct } from '../../net/accounts.js';
import { lbVisible } from '../../net/releases.js';

/* ----- win screen ----- */
// The match-end message: one picked at random per match, from the winner's, the loser's or the tie list,
// as this phone sees it; kept in the state so it does not change while the screen is up.
const END_MSGS = {
  win: ['KAPOW!', 'WINNER!', 'CHAMPION!', 'UNSTOPPABLE!', 'TOTAL DOMINATION!', 'MASTER OF CHAOS!'],
  loss: ['OOF!', 'SO CLOSE…', 'OUTPLAYED!', 'NEXT TIME!', 'CHAOS WON THIS ONE', 'REMATCH?'],
  tie: ["IT'S A TIE!", 'DEAD EVEN!', 'STALEMATE!', 'NOBODY BLINKS!', 'EVENLY MATCHED!', 'CALL IT A DRAW'],
};
export function endKind() {                                         // { list, name }: whose perspective, and whether to name the winner
  const w = state.winner;
  if (w !== 'X' && w !== 'O') return { list: 'tie', name: null };
  if (state.online) return { list: w === state.online.me ? 'win' : 'loss', name: null };
  if (state.cpu && state.cpu.length === 1) return { list: state.cpu === w ? 'loss' : 'win', name: null };   // a person against the computer
  return { list: 'win', name: playerName(state, w) };      // two people on one phone, or the computer against itself: name the winner
}
function endMessage() {
  const k = endKind(), msgs = END_MSGS[k.list];
  if (!(state.endPick && state.endPick.list === k.list && Number.isInteger(state.endPick.i) && state.endPick.i < msgs.length)) {
    state.endPick = { list: k.list, i: Math.floor(Math.random() * msgs.length) };
    save();
  }
  return { list: k.list, text: msgs[state.endPick.i], name: k.name };
}
// The message in a burst: a line for the name, the message wrapped to short lines, the type sized to fit.
function endBurst(m) {
  const words = m.text.split(' '), lines = [];
  for (const wd of words) { const last = lines[lines.length - 1]; if (last && (last + ' ' + wd).length <= 11) lines[lines.length - 1] = last + ' ' + wd; else lines.push(wd); }
  if (m.name) lines.unshift(m.name.toUpperCase() + ' —');
  const W = 300, H = 150 + (lines.length - 1) * 34;
  const longest = Math.max(...lines.map(l => l.length));
  const size = Math.round(Math.min(50, (W * 0.6) / (longest * 0.62), (H * 0.6) / (lines.length * 1.05)));
  let seed = m.text.length * 31 + lines.length;
  const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const pts = [];
  for (let k = 0; k < 28; k++) {
    const a = k * Math.PI / 14 - Math.PI / 2, f = k % 2 === 0 ? 0.88 + r() * 0.12 : 0.66 + r() * 0.08;
    pts.push(`${(W / 2 + Math.cos(a) * (W / 2 - 3) * f).toFixed(1)},${(H / 2 + Math.sin(a) * (H / 2 - 3) * f).toFixed(1)}`);
  }
  const top = H / 2 - (lines.length - 1) * size * 0.525 + size * 0.36;
  const cls = m.list === 'loss' ? 's' : m.list === 'tie' ? 'r' : 'y';
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(lines.join(' '))}"><polygon class="bst ${cls}" points="${pts.join(' ')}"/><text class="bursttxt" font-size="${size}" text-anchor="middle">${lines.map((l, i) => `<tspan x="${W / 2}" y="${(top + i * size * 1.05).toFixed(1)}">${esc(l)}</tspan>`).join('')}</text></svg>`;
}
// A matchmaking game's results, as fact badges (information): both records after the game (the rating change too,
// with ratings on); the opponent's profile is a small panel (tappable).
function mmResult() {
  if (!isMM() || state.online.room || !room || !room.pub || isDailyMatch()) return '';   // (a daily game counts as a friend game: the head-to-head shows instead)   // (a friend room's match: the friends record is on the profile, not here)
  const pub = room.pub, me = state.online.me, opp = pub.players[other(me)];
  if (opp && opp.bot) return burstBadge('You played the computer', 'w vsbot', 8);   // (asked for after a search alone: said so, and kept off the record)
  const recs = pub.result && pub.result.records;
  let r = '';
  if (RATINGS_ENABLED && pub.mode === 'ranked') {
    const x = pub.result && pub.result.ratings && pub.result.ratings[me];
    r = x ? burstBadge(`<b class="rchg ${x.delta >= 0 ? 'up' : 'down'}">${signed(x.delta)}</b> rating ${x.after}`, 'w', 7) : burstBadge('updating ratings…', 'w wait', 7);
  }
  const mine = recs ? burstBadge(`you're ${record(recs[me])}`, 'w rrec', 8) : pub.recorded && pub.recorded.done ? '' : burstBadge('updating records…', 'w wait', 8);   // (a game that ended before records: nothing to wait for)
  return `${r}${mine}<span class="endvs">${smallPanel('profile', '', `vs ${esc(opp.name)}`, { cls: 'w fr opp', k: 9, attrs: ` data-uid="${esc(opp.uid)}"`, aria: `${opp.name}'s profile` })}${recs ? `<small class="orec">${record(recs[other(me)])}</small>` : ''}</span>`;
}
// The best-of-3 as this phone sees it (ui/series.js), with the names: this phone's player and the other.
function series() {
  if (DEMO) return null;                                       // (the offline demo: no best-of-3, just Play again)
  const opp = state.online && room && room.pub && room.pub.players ? room.pub.players[other(state.online.me)] : null;
  const v = seriesView(state, lobby, acct.user && acct.user.uid, opp && opp.uid);
  if (!v) return null;
  const one = state.setup && state.setup.human;
  const meName = state.online || (state.cpu && state.cpu.length === 1) ? 'You' : esc(playerName(state, one));
  const themName = state.online ? esc(opp.name) : esc(playerName(state, other(one)));
  return Object.assign(v, { meName, themName, decider: !v.over && v.me === 1 && v.them === 1 });
}
function seriesBadge(v) {
  if (v.over) { const a = v.me > v.them, n = a ? v.meName : v.themName; return burstBadge(`${n} win${n === 'You' ? '' : 's'} the series ${Math.max(v.me, v.them)}–${Math.min(v.me, v.them)}`, 'y series', 6); }
  return burstBadge(`Best of 3 · ${v.me}–${v.them}`, 'w series', 6);
}
// The rating change (December 2026, Jared's ask): a finished online game between two people with accounts moves the
// leaderboard rating (functions/index.js rateGame, put on the match's result as rated[side]); shown only while the
// leaderboard is visible (lbVisible). Never against the computer, a bot or on one phone (no rating moves). Past the weekly
// cap between the same two (result.unrated): said so.
export function ratingBadge() {
  if (!lbVisible() || !isMM() || !room || !room.pub || !room.pub.result) return '';
  const res = room.pub.result, me = state.online.me, opp = room.pub.players && room.pub.players[other(me)];
  const ps = room.pub.players ? Object.values(room.pub.players) : [];
  if (!opp || ps.some(p => !p || p.bot || !p.uid)) return '';   // (a bot or a guest in it: never rated)
  if (res.unrated) return burstBadge('Rating unchanged · weekly limit vs them', 'w rate', 4);
  const r = res.rated && res.rated[me];
  if (!r || !Number.isFinite(r.delta)) return ph('rate', 4);    // (the server's still rating it: its place kept, so nothing moves when it lands)
  const chg = `<b class="rchg ${r.delta >= 0 ? 'up' : 'down'}">${signed(r.delta)}</b>`;
  return burstBadge(`Rating ${chg} (${r.after})`, 'w rate', 4);   // "Rating −17 (1023)": the change, then the new rating (Jared, December 2026)
}
// The head-to-head (online, an opponent with an account): "You lead Sam 7–4" (net/statscache.js headToHead).
function h2hBadge() {
  if (!state.online || !room || !room.pub || !room.pub.players) return '';
  const opp = room.pub.players[other(state.online.me)];
  const line = opp && opp.uid ? h2hLine(esc(opp.name), headToHead(opp.uid, String(room.pub.created || '') + ':' + opp.uid, myRes())) : '';
  return line ? burstBadge(line.replace(/\d+–\d+$/, '<span class="nb">$&</span>'), 'w h2h', 5) : opp && opp.uid && acct.user && opp.uid !== acct.user.uid ? ph('h2h', 5) : '';
}
// A fact still on its way (the rating, the head-to-head): an unseen badge holding its place (December 2026, Jared: the late
// one popped in and the others shuffled round it), filled in where it stands once it arrives.
// This phone's result of the match, for the head-to-head added up on the phone.
const myRes = () => { const w = state.winner; return w !== 'X' && w !== 'O' ? 'draw' : w === state.online.me ? 'win' : 'loss'; };
const ph = (cls, k) => burstBadge('&nbsp;', `w ${cls} ph`, k);
const bigSub = v => (!v ? 'same again?' : v.over ? 'new series' : v.decider ? 'winner takes it' : 'best of 3');
// The one big action (Comic Chaos's results: Rematch dominant): Find Match again after a matchmaking game; a friend
// room's Rematch, which both players have to tap (the requester waits, and can cancel); a local match's Rematch.
const BIG = (act, b, sm, extra = '') => panel(act, b, { tag: 'again?', sub: sm, cls: `y big${extra}`, k: 6 });
function againBtns() {
  if (isDailyMatch()) {                                             // a daily game: Rematch is a new daily challenge to the same player (never a live search), then back to Active Games
    const g = daily[state.online.game], asked = g && g.opp && dailyAsked(g.opp), sent = g && g.opp && dailyPending(g.opp);   // (asked: they tapped Rematch first, so this tap starts it)
    const big = !g || !g.opp ? '' : BIG('rematch', 'Rematch!', asked ? 'they want one too' : sent ? 'challenge waiting' : !acct.user ? 'needs an account' : 'daily game');   // (a guest: Rematch goes to the sign-up)
    return `${big}${panel('leave', 'Back to Active Games', { cls: 'w dgback', k: 7 })}`;
  }
  if (isMM() && !state.online.room) return findAgainBtn();
  const v = series();
  if (!state.online) return DEMO ? BIG('rematch', 'Play again!', 'new match') : BIG('rematch', v && v.decider ? 'Decider!' : 'Rematch!', bigSub(v));
  if (!lobby || lobby.status === 'over' || lobby.left) return '';   // the room closed (a forfeit), or the other player left: no rematch
  const me = state.online.me, rm = lobby.rematch || {};
  if (rm[me]) return `<span class="rmwrap"><button class="pn y big rmbtn" disabled style="--k:6"><b>Waiting for ${esc(N(other(me)))}…</b></button></span>`;   // (the same size as Rematch: .rmbtn)
  return `<span class="rmwrap">${panel('rematch', v && v.decider ? 'Decider!' : 'Rematch!', { tag: v ? bigSub(v) : 'again?', cls: 'y big rmbtn', k: 6, attrs: !connected ? ' disabled' : '' })}</span>`;
}
// Under the big action, in a friend room, a line always there (so nothing moves): Cancel while this side waits, or the
// other side's request in a speech bubble.
function rematchNote() {
  if (!state.online || !state.online.room || !lobby || lobby.status === 'over' || lobby.left) return '';
  const me = state.online.me, rm = lobby.rematch || {};
  const inner = rm[me] ? smallPanel('rematch-cancel', '', 'Cancel', { cls: 'w rmcancel' })
    : rm[other(me)] ? `<span class="rmbub" aria-live="polite">${bubble(`${esc(N(other(me)))} wants a rematch!`, 'l')}</span>` : '';
  return `<div class="rmline">${inner}</div>`;
}
// A Find Match game's next: another one (Find Match switched off meanwhile: the main menu).
function findAgainBtn() { return findVisible() ? BIG('find-again', 'Random opponent', 'another rival') : BIG('menu', 'Main menu', 'play again'); }
// The main menu, a home icon alone in the top left corner (December 2026, Jared), as Settings on the main menu. None on a
// daily game's result: its way out is Back to Active Games.
const homeBtn = () => (isDailyMatch() ? '' : `<button class="pn w endhome" data-act="${state.online ? 'leave' : 'menu'}" aria-label="Main menu" style="--k:0">${CICON.home}</button>`);
// The small panels under the big action, sharing its width: the board, Share result.
function smallRow() {
  return `<div class="ccsmall endsmall three">${smallPanel('review', CICON.board, 'Board', { k: 7, aria: 'View board' })}${shareBtn()}${storyBtn()}</div>${shareLine()}`;
}
// The celebration, never still while the screen is up (each loop endless, in real time): the rays turning and, for a
// win or a draw, confetti falling behind everything (CSS alone: comic.css .cel).
function celebrate(list) {
  const bits = list === 'loss' ? '' : Array.from({ length: 16 }, (_, k) => `<i class="bit c${k % 4}" style="left:${(k * 6.7 + 2) % 100}%;animation-delay:${(-k * 0.47).toFixed(2)}s;animation-duration:${(3.6 + (k % 5) * 0.5).toFixed(2)}s"></i>`).join('');
  return `${rays()}<div class="cel ${list}" aria-hidden="true">${bits}</div>`;
}
// The board as it ended, on a flat white card (information), the line it was won by lit.
function boardCard(lineCells) {
  const final = state.squares.map((s, i) => `<i class="${s.owner || ''}${lineCells && lineCells.includes(i) ? ' hl' : ''}">${s.owner ? `${toonFit(s.owner)}<b class="sr">${esc(s.owner)}</b>` : ''}</i>`).join('');
  return `<div class="endboard ccpunch"><div class="final" aria-hidden="true">${final}${hashSvg('hash', 10)}</div></div>`;
}
// How many squares each side ended with, from the winner's side (a draw: X first).
function squaresFact(w) {
  const n = p => state.squares.filter(s => s.owner === p).length, a = w === 'O' ? 'O' : 'X', b = other(a);
  const sq = k => `${k} square${k === 1 ? '' : 's'}`;
  return n(a) === n(b) ? `${sq(n(a))} each` : `${sq(n(a))} to ${n(b)}`;
}
// The results screen (Comic Chaos at full volume): the burst with the winner beside it, the headline in a speech bubble,
// the board beside the match's facts as burst badges, then the one big action and the small panels. `acts` replaces
// the actions (Practice's, Test play's). `why` is markup (a name from N(): already escaped, the computer's icon included).
// A shut-out (CL-40: this phone's player lost without a square): Rematch leads as ever, the headline is one encouraging
// line, and in a player's first matches on this phone (SHUTOUT_EASY) a match against the computer quietly goes back to
// Easy for the rematch and the next Play Computer (setup.vsCpu.level).
export const SHUTOUT_EASY = 5;
const LINE_WHY = 'Three in a row';
const CHEER = 'Tough one! The next one could be yours.';
export function shutOut() {
  const w = state.winner, k = endKind();
  if (w !== 'X' && w !== 'O' || k.list !== 'loss' || state.practice) return false;
  return !state.squares.some(q => q.owner === other(w));
}
function shutOutEasy() {
  if (state.online || !state.cpu || state.cpu.length !== 1 || matchesDone() > SHUTOUT_EASY) return;
  const v = normCpu(state.setup);
  if (v.level !== 'easy') { v.level = 'easy'; save(); }
}
function endScreen(w, title, why, acts) {
  if (isDailyMatch()) dailyAck(state.online.game);   // (a daily game's result seen: it leaves Active Games for good, Recent too, and lives on in Game History; December 2026, Jared's ask)
  const shut = acts == null && shutOut();
  if (shut) { title = CHEER; shutOutEasy(); }
  const m = endMessage(), hero = w === 'draw' ? `<span class="big-g both">${toonT('X')}${toonT('O')}</span>` : `<span class="big-g ${w}">${toonT(w)}</span>`;
  const sv = acts == null ? series() : null;
  // The facts, top to bottom (December 2026, Jared): the rating change, the record against them, the squares (a series
  // running: its score in their place). No "Three in a row" bubble: the board shows the line; other reasons stay.
  const facts = `${why && why !== LINE_WHY ? burstBadge(why, 'y why', 3) : ''}${ratingBadge()}${mmResult() || h2hBadge()}${sv ? seriesBadge(sv) : burstBadge(squaresFact(w), 'w fsq', 6)}`;
  return `<main class="scr win-scr cc loud ${m.list}">${netBar()}${celebrate(m.list)}${acts == null ? homeBtn() : ''}<div class="win-card${isMM() ? ' mm' : ''}">
    <div class="endhero"><div class="winburst ccpunch">${endBurst(m)}</div>${hero}</div>
    <h1 class="endttl${shut ? ' cheer' : ''}">${bubble(title, '', 'ccpunch')}</h1>
    <div class="endmid">${boardCard(w === 'draw' ? null : state.winLine)}${factsBox(facts)}</div>
    ${acts == null ? `<div class="endgo">${againBtns()}</div>${DEMO ? storeLink('c', 7) : ''}${rematchNote()}${askHtml(endKey(state))}${smallRow()}${getAppLink('results', 9)}` : acts}</div></main>`;   // (a guest's "Create an account", under Rematch: ui/acctask.js)
}
// The facts come in together (December 2026, Jared: the head-to-head still landed a second after the others): while
// any is still on its way (a placeholder: the rating, the record against them) the whole box waits unseen, then all
// pop in on the stagger from the moment the last arrived (its animations timed from that moment, fxAttr), or after
// FACTS_WAIT_MS whatever has come.
const FACTS_WAIT_MS = 2500;
let factsAt = { key: null, t0: 0, at: null, timer: null };
function factsBox(facts) {
  const key = endKey(state), now = performance.now();
  if (factsAt.key !== key) { clearTimeout(factsAt.timer); factsAt = { key, t0: now, at: null, timer: null }; }
  if (factsAt.at == null) {
    const waiting = / ph"/.test(facts) && now - factsAt.t0 < FACTS_WAIT_MS;
    if (waiting) {
      if (!factsAt.timer) factsAt.timer = setTimeout(() => { factsAt.timer = null; import('../render.js').then(m => m.render()); }, FACTS_WAIT_MS - (now - factsAt.t0) + 20);
      return `<div class="facts fwait">${facts}</div>`;
    }
    clearTimeout(factsAt.timer); factsAt.timer = null;
    factsAt.at = now - factsAt.t0 < 150 ? null : now;   // (ready on the screen's first draw: timed from the screen as ever)
    if (factsAt.at == null) factsAt.at = 0;
  }
  return `<div class="facts"${factsAt.at ? fxAttr(factsAt.at) : ''}>${facts}</div>`;
}
export function renderWin(acts) {
  const w = state.winner;
  if (w === 'draw') return renderDraw(acts);
  // The match's result, one line (November 2026): three in a row, the other ran out of time, or the other resigned
  // (leaving through the menu, two missed turns, or 2 minutes disconnected all resign).
  const why = state.winReason === 'line' ? LINE_WHY
    : state.winReason === 'practice' ? (state.practice && state.practice.test ? 'Won the test game' : 'Won the practice game')
    : state.winReason === 'clock' ? `${N(other(w))} ran out of time`
    : state.winReason === 'timeout' && isDailyMatch() ? `${N(other(w))} missed two turns`   // (a daily game: two turns missed is not a resignation)
    : state.winReason === 'resign' || state.winReason === 'timeout' ? `${N(other(w))} resigned`
    : 'Most squares';
  return endScreen(w, `${isYou(w) ? 'You win' : `${N(w)} wins`} the match!`, why, acts);
}
// A draw: once neither player could still make three in a row, the match ended there.
function renderDraw(acts) {
  const why = state.winReason === 'both' ? 'Two lines at once' : state.winReason === 'timeout' ? 'Both sat out twice' : 'No line left';
  return endScreen('draw', "It's a draw!", why, acts);
}
// The results always fit (30 December 2026, Jared: a rated daily draw, four facts beside the board and Back to Active
// Games under Rematch, stood taller than the phone, and the burst at the top was cut off under the status bar). As the
// main menu does (menu.js fitMenu): measured on every draw and on a resize, tightened a step at a time (data-fit 1 to 5,
// comic.css: the facts, the gaps and the burst smaller; then the facts two by two in the small board's place, which Board
// still shows; last, the web's app link gone) until the card fits the screen less its safe areas.
const END_FIT_MAX = 5;
export function fitEnd(root) {
  const m = root && root.querySelector && root.querySelector('main.win-scr'), card = m && m.querySelector('.win-card');
  if (!card) return 0;
  const over = () => { const cs = getComputedStyle(m); return card.offsetHeight > m.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0) + 1; };   // (offsetHeight: a transform mid-entrance never counts)
  let k = 0;
  m.removeAttribute('data-fit');
  while (over() && k < END_FIT_MAX) m.dataset.fit = String(++k);
  return k;
}
if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('resize', () => { try { fitEnd(document.getElementById('app')); } catch (e) { /* (a nicety) */ } });
