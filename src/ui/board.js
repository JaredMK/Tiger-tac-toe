// The main board: the nine squares and their miniatures (each game's view.js: miniature).
import { pageTop } from './chat.js';
import { hashSvg } from './hash.js';
import { dailyNext, dailyNextCount, isDailyMatch } from '../net/daily.js';
import { isRace, raceView } from '../core/race.js';
import { playerName } from '../core/match.js';
import { liveSquare } from '../net/live.js';
import { fullState } from '../core/records.js';
import { ANIM, dur, durRate } from '../core/timer.js';
import { INFO, aiOf, viewOf } from '../games/index.js';
import { isMM } from '../net/matchmaking.js';
import { devError } from '../net/tracking.js';
import { lastTurnEntries, parseMatch, presenting, remoteTurn, room } from '../net/room.js';
import { N, NT, cpuPlays, esc, state } from './app.js';
import { tok } from './tok.js';
import { CHEV, CPU_ICON, ICONS, toon, toonFit } from './art.js';
import { scHeld, scHint, scLastPlayed, scRecapStage, scShown, scVerdict } from './chaos.js';
import { clockLeft, fmtClock } from './clock.js';
import { scHuman } from '../core/chaos.js';
import { other, PRACTICE_SQ } from '../core/util.js';
import { BURST_MS, burstPick, burstSvg, drawOld, fxAt, fxAttr, myColorNow, myTurnNow } from './fx.js';
import { REPLAY_ICON, pauseMenu } from './mini.js';
import { coachLine, coachSquare } from './onboard.js';
import { needsOf } from '../core/ai.js';
import { publicMini } from '../core/minis.js';
import { LINES } from '../core/board.js';
import { reviewCtx } from './screens/profile.js';
import { netBar } from './turnbar.js';
import { cpuTurn } from './turns.js';
// A square's title (December 2026): long words carry a soft hyphen where they may break, so a word wider than the narrowest
// square (the middle column at 360 px: Codebreaker, Backgammon) breaks there, hyphenated, rather than being clipped; a
// square wide enough never breaks it. "/" may break after it. The title is then held to two lines (comic.css).
const SOFT = { Shuffleboard: 'Shuffle\u00adboard', Treasure: 'Trea\u00adsure', Codebreaker: 'Code\u00adbreaker', Bullseye: 'Bulls\u00adeye', Takeover: 'Take\u00adover', Districts: 'Dis\u00adtricts',
  Patterns: 'Pat\u00adterns', Dominoes: 'Dom\u00adinoes', Backgammon: 'Backgam\u00admon', Scissors: 'Scis\u00adsors', Headcount: 'Head\u00adcount',
  Snapshot: 'Snap\u00adshot', Standoff: 'Stand\u00adoff', Hexapawn: 'Hexa\u00adpawn', Captain: 'Cap\u00adtain', Lumberjack: 'Lumber\u00adjack' };
export const softName = name => name.split(/(\s+)/).map(w => SOFT[w.replace(/\W+$/, '')] ? SOFT[w.replace(/\W+$/, '')] + w.match(/\W*$/)[0] : w).join('').replace('/', '/<wbr>');

/* ----- main board ----- */
// Whose move it is, at a glance. Waiting (the other phone is on the move; Super Chaos: this side's move is in and the
// other's is not): Classic shows a small bar under the board, in the foot's own room (the other side's character
// bouncing gently, "[name] is playing…" and the turn's countdown where there is one: clock.js keeps it ticking); Super
// Chaos a translucent band across the board's middle ("Waiting for [name]…"), the board dimmed a little. Either fades in
// when the wait starts and out when it ends, timed from that moment so a redraw does not restart it. Super Chaos shows
// the same band over a mini-game where the player waits in their square (a Mini Golf shot or a Bump spin locked in:
// ui/mini.js).
const EYE = '<svg class="weye" viewBox="0 0 24 16" aria-hidden="true"><path d="M2 8c3-5 7-7 10-7s7 2 10 7c-3 5-7 7-10 7S5 13 2 8z" fill="#fff" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="8" r="3.6" fill="currentColor"/></svg>';
let band = null;                                   // { key, side, txt, at, out }: the band on show, or fading out
export function waitBand(spot) {
  const sc = state.sc, live = !state.winner && !state.flash && !state.done;
  let side = null, txt = '';
  if (sc) {
    const st = sc.recap ? scRecapStage() : null, waits = sc.recap ? !st || st === 'wait' : (sc.me && !sc.oppIn) || sc.missed === sc.round || scHeld();   // (until the other player's replay is ready to play: the recap's start; online, the other phone still in its recap)
    if (live && waits) { side = other(scHuman(state)); txt = `Waiting for ${esc(playerName(state, side))}…`; }
  } else if (live && remoteTurn()) { side = state.turn; txt = isDailyMatch() ? `${esc(playerName(state, side))}'s turn` : `${esc(playerName(state, side))} is playing…`; }   // (a daily game: their day to move, Next game beside it)   // (online only; Classic shows it as a small bar under the board, November 2026: never across it; the computer moves at once, shown by its square lighting up and its replay: no band)
  const now = performance.now(), key = side ? `${state.id || 'm'}:${sc ? 'r' + sc.round : state.moves}:${side}` : null;
  if (key && (!band || band.key !== key || band.out)) band = { key, side, txt, at: now, out: false };
  else if (key) band.txt = txt;
  else if (band && !band.out) { band.out = true; band.at = now; }
  if (!band || (band.out && now - band.at > 400)) return { on: false, html: '' };
  const left = !band.out ? clockLeft() : null;
  const lv = !sc && !band.out ? liveSquare() : null;            // (the square they have open: Watch takes this phone there, read-only, net/live.js)
  const nextBtn = n => `<button class="wwatch wnext" data-act="daily-next" aria-label="Your next daily game: ${n} game${n === 1 ? '' : 's'} on your turn">Next game ›<i class="wncnt" aria-hidden="true">${n}</i></button>`;   // (the count: daily games on my turn but this one)
  const html = `<div class="wband ${band.side}${band.out ? ' out' : ''}${lv != null ? ' haswatch' : ''}" role="status" aria-live="polite"${fxAttr(band.at)}><span class="wtoon">${toon(band.side)}</span><span class="wtxt">${band.txt}</span>${left != null ? `<span class="wleft">${fmtClock(left)}</span>` : ''}${lv != null ? `<button class="wwatch" data-act="watch" aria-label="Watch ${esc(playerName(state, band.side))} play">${EYE}Watch</button>` : ''}${isDailyMatch() && !band.out ? (dailyNext() ? nextBtn(dailyNextCount()) : '<button class="wwatch wnext" data-act="daily-back" aria-label="Back to Active Games">Active Games</button>') : ''}</div>`;
  return { on: !band.out, html };
}
// Match drama (December 2026, CL-3): a square that would complete a line for a side (its two partners in a line that
// side's) glows, and "Match point!" pops over it for a moment every few seconds, never staying over the scores (mpPop) in that side's color (both: both); and every open square's
// miniature carries a small pip for the side ahead in it (fewer moves still needed, by its ai.js needs on the public
// view, never a secret; or the game's own ai.js lead where it has one: Castle Smash), none while level. Classic only, never in a review.
// Each side's last square played: state.prev (core/board.js playMove), else, for a match from before it, the last move's alone.
export function lastOf(st) {
  if (st.prev && typeof st.prev === 'object') return st.prev;
  return st.lastBy && Number.isInteger(st.lastSquare) ? { [st.lastBy]: st.lastSquare } : {};
}
export function matchPoint(squares, i) {
  if (squares[i].owner) return '';
  const pts = ['X', 'O'].filter(p => LINES.some(l => l.includes(i) && l.every(k => k === i || squares[k].owner === p)));
  return pts.join('');
}
// "Match point!" on a burst (Jared, December 2026: the caption that stayed at the square's foot covered the scores). It
// shows for about a second, then again every few seconds (comic.css mppop), and nothing is covered between. All of the
// board's pops keep one beat: it starts over when a square newly becomes match point, after the claim's own stamp, and
// runs on through redraws (fxAttr).
const mpBeat = { at: 0, on: '' };
export function mpPopAt(squares, now, wait = 0) {
  const on = squares.map((s, i) => (matchPoint(squares, i) ? i + matchPoint(squares, i) : '')).filter(Boolean);
  if (on.some(k => !mpBeat.on.split(' ').includes(k))) mpBeat.at = Math.round(now + wait);
  mpBeat.on = on.join(' ');
  return mpBeat.at;
}
export function mpPop(mp, i, at) {
  const both = mp === 'XO';
  return `<div class="mppop ${mp}" aria-hidden="true"${fxAttr(at)}>${burstSvg('Match point!', 'mpb', 150, 78, 21).replace('<polygon', `${both ? `<defs><linearGradient id="mpg${i}"><stop offset=".5" stop-color="var(--x)"/><stop offset=".5" stop-color="var(--o)"/></linearGradient></defs>` : ''}<polygon${both ? ` style="fill:url(#mpg${i})"` : ''}`)}</div>`;
}
const leadMemo = new WeakMap();
export function leader(mini) {
  const key = JSON.stringify(mini.last || null) + (mini.moves || '') + (mini.turns || '');   // (a cheap stamp: worked out again when the square changes)
  const m = leadMemo.get(mini);
  if (m && m.key === key) return m.who;
  let who = '';
  try {
    const pm = publicMini(mini, null), own = aiOf(mini.type).lead;   // (a game may say who is ahead itself: Castle Smash)
    if (own) who = own(pm) || '';
    else { const x = needsOf(pm, 'X'), o = needsOf(pm, 'O'); if (Number.isFinite(x) || Number.isFinite(o)) who = x < o ? 'X' : o < x ? 'O' : ''; }
  } catch (e) { who = ''; }
  leadMemo.set(mini, { key, who });
  return who;
}
// The squares as they ended, every secret included (online, the unclaimed squares' secrets come from the room).
export function reviewSquares() {
  if (isMM() && room && room.pub && room.pub.final) { try { return JSON.parse(room.pub.final).squares; } catch (e) { /* not yet: the public board */ } }   // a server game: its final state, everything revealed
  if (state.online && !isMM() && room && room.match) { const rec = parseMatch(room.match); if (rec) return fullState(rec).squares; }
  return state.squares;
}
export const STAMP_MS = 1000;                    // the stamp (.8 s) is over by then
export const BOARD_BURST = [320, 500];           // when the two bursts on the board pop in, in ms after the stamp starts
// A square drawn and reset (state.drawStamp, keyed by state.drawId: drawFx starts it once, back on the board): a
// "Draw" stamp slams down over the old game (to about .38 s) and holds; then the shuffle: the stamp and the old game's
// tile flick away to one side as the new game's label and miniature deal in from the other (DRAW_SHUFFLE), all over by
// DRAW_MS. In base time, like the stamp: it plays at the game's pace (Speed's too). The old game is drawn from the
// move's own record of it (drawOld: the flash's `drawn`); without it (none kept), the stamp and the deal alone.
const HASH_SVG = hashSvg('hash', 7), PULSE_SVG = hashSvg('hpulse', 13);   // (hpulse: the same lines thick, for your turn's pulse: comic.css)   // the board's #: drawn over the spaces, never taking a tap (each space is its whole button)
export const DRAW_MS = 1150;
export const DRAW_SHUFFLE = [620, 760];          // the old game flicks away, the new one deals in (ms after the stamp starts)
// `duo`: this board is one of two panels (ui/duo.js): { at: when it came into view, open: the square open beside it }.
export function renderBoard(review, duo) {
  const spot = review ? null : state.spot, liveAt = review ? null : liveSquare();
  // A fresh claim stamps in once, from the moment it landed on the board (stampFx). A re-render while it
  // plays carries it on from there; after that the owner's mark simply sits there. Nothing replays it.
  const stampAt = !review && state.stamp != null && state.squares[state.stamp] && state.squares[state.stamp].owner ? fxAt('stamp', state.stampId) : null;
  const el = stampAt == null ? Infinity : (performance.now() - stampAt) * durRate('ui');   // (in the stylesheet's base time: the stamp plays at the game's pace)
  const stampOn = el < STAMP_MS;
  const stamped = i => state.stamp === i || state.boomSq === i || (!!state.sc && Array.isArray(state.stamps) && state.stamps.includes(i));   // (boomSq: a bomb that went off as a claiming turn ended stamps in with it: Hot Potato)   // (Super Chaos: both players may claim a square in the same round)
  const drawAt = !review && state.drawStamp != null && state.drawId != null && state.squares[state.drawStamp] && !state.squares[state.drawStamp].owner ? fxAt('draw', state.drawId) : null;
  const drawI = drawAt != null && (performance.now() - drawAt) * durRate('ui') < DRAW_MS ? state.drawStamp : null;   // (after it, the new game simply sits there: nothing replays it)
  const lastP = review ? null : scLastPlayed();                       // Super Chaos: the square each player played last, a badge in their color on it
  const rc = !review && state.sc && state.sc.recap;
  const csq = !review && !spot && (!duo || duo.open == null) && state.guided && state.turn === (state.setup && state.setup.human) ? coachSquare(state) : null;   // the first match: the square to tap (ui/onboard.js)
  const lasts = lastOf(state);
  const mpAt = review || state.sc || state.winner ? null : mpPopAt(state.squares, performance.now(), stampOn ? (STAMP_MS - el) / durRate('ui') : 0);
  const sqs = state.squares.map((sq, i) => {
    const cls = ['sq'];
    if (i === csq) cls.push('coachsq');
    if (duo && duo.open === i) cls.push('opened');
    if (spot && spot.square === i && spot.before) sq = spot.before;     // a move about to be played back: the square as it was until then
    if (!review) sq = scShown(i) || sq;                                  // Super Chaos's recap: both moves in, nothing claimed yet
    const vd = review ? null : scVerdict(i);                          // Super Chaos's results: this square's, now playing
    if (vd) cls.push(...vd.cls);
    const plock = !review && state.practice && i !== PRACTICE_SQ;         // (a practice match: the centre square alone; the other eight greyed, never tapped)
    if (plock) cls.push('plock');
    let lastCap = '', lastBy = [];
    if (sq.owner) cls.push('own-' + sq.owner);
    else if (!lastP && !(spot && spot.square === i)) {             // each side's last square played (December 2026, Jared: yours and theirs), a disc with their character in the label's right strip under the ahead pip, never in the name; the most recent move's square also glows
      if (i === state.lastSquare && state.lastBy) cls.push('last-' + state.lastBy);
      const by = review ? [] : ['X', 'O'].filter(p => lasts[p] === i && !(spot && spot.by === p) && !(duo && duo.open === i && remoteTurn() && presenting()));   // (a move about to be played back: its mover's badge waits for it)
      if (by.length) { lastCap = by.map(p => `<span class="lastcap ${p}" aria-hidden="true">${tok(p)}</span>`).join(''); lastBy = by; }
    }
    if (spot && spot.square === i) cls.push('spot', 'spot-' + spot.by);
    const lvHere = !review && !spot && liveAt === i;                 // the other side has this square open on their turn (net/live.js): it glows in their color, live
    if (lvHere) cls.push('livesq', 'live-' + state.turn);
    const drama = !review && !state.sc && !state.winner && !sq.owner && !plock;
    const mp = drama ? matchPoint(state.squares, i) : '', lead = drama ? leader(sq.mini) : '';
    if (mp) cls.push('mp', 'mp-' + mp);
    if (lead) cls.push('lead-' + lead);                               // the side ahead in it: the square softly shaded in their color (comic.css)
    const info = INFO[sq.mini.type];
    const drew = i === drawI && !sq.owner && !vd && !(spot && spot.square === i);   // just drawn and reset: its Draw stamp and shuffle (not under a glow: the next move's square)
    if (drew) cls.push('drawfx');
    const dn = drew ? ` dnew"${fxAttr(drawAt)}` : '"';
    // a claimed square keeps its label and final state, with the owner's mark laid over them
    const body = `<div class="lab${info.name.length > 14 ? ' long' : ''}${lastCap ? ' haslast' + (lastBy.length > 1 ? ' last2' : '') : ''}${dn}>${ICONS[sq.mini.type]}${lastCap}<span class="lnm">${softName(info.name)}</span>${lead ? `<i class="leadp ${lead}" aria-hidden="true"></i>` : ''}</div><div class="thumb${dn}>${thumb(sq.mini, !!sq.owner)}</div>`
      + (drew ? drawOver(drawAt) : '')
      + (sq.owner ? `<div class="own-ov${stampOn && stamped(i) ? ' stamp' : ''}"${stampOn && stamped(i) ? fxAttr(stampAt) : ''} aria-hidden="true">${toonFit(sq.owner)}<b class="sr">${esc(sq.owner)}</b></div>` : '')   // a fresh claim stamps in
      + (lastP && (lastP.X === i || lastP.O === i) ? `<div class="lpbs" aria-hidden="true">${['X', 'O'].filter(p => lastP[p] === i).map(p => `<i class="lpb ${p}">${p}</i>`).join('')}</div>` : '')   // (both players' badges at once, in a fixed corner: nothing moves)
      + (vd ? vd.html : '')
      + (mp && !lvHere && !(spot && spot.square === i) ? mpPop(mp, i, mpAt) : '')
      + (lvHere ? `<div class="live-lab ${state.turn}" role="status" aria-label="${esc(playerName(state, state.turn))} is playing here"><i class="ldot" aria-hidden="true"></i>Live</div>` : '')
      + (spot && spot.square === i ? `<div class="spot-lab ${spot.by}${spot.html ? ' sc' : ''}" role="status">${spot.html ? spot.html : `${cpuPlays(spot.by) ? CPU_ICON : ''}${esc(spot.label)}`}</div>` : '');
    const lastTxt = (lastP ? ['X', 'O'].filter(p => lastP[p] === i) : lastBy).map(p => `, ${esc(playerName(state, p))} played here last`).join('');
    const label = (sq.owner ? `Square ${i + 1}: ${info.name}, won by ${esc(playerName(state, sq.owner))}. Tap to view` : `Square ${i + 1}: ${info.name}${drew ? ', a draw: a new game' : ''}`) + lastTxt
      + (mp ? `, match point for ${[...mp].map(p => esc(playerName(state, p))).join(' and ')}` : '') + (lead ? `, ${esc(playerName(state, lead))} ahead` : '');
    if (review) return `<button class="${cls.join(' ')}" data-act="${reviewCtx.sq}" data-i="${i}" aria-label="${label}. Tap to see it">${body}</button>`;
    return `<button class="${cls.join(' ')}" data-act="zoom" data-i="${i}" aria-label="${label}"${spot && spot.square === i ? fxAttr(fxAt('spot', spot)) : vd && vd.at != null ? fxAttr(vd.at) : ''}${cpuTurn() || rc || plock ? ' disabled' : ''}${plock ? ' aria-disabled="true"' : ''}>${body}</button>`;
  }).join('');
  if (review) return `<main class="scr board-scr review-scr"${duo ? fxAttr(duo.at) : ''}><div class="revhead"><button class="back" data-act="${reviewCtx.back}" aria-label="${reviewCtx.backAria}">${CHEV}${reviewCtx.backLabel}</button>
      <div class="ttl revvs" aria-label="${NT('X')} as X against ${NT('O')} as O">${['X', 'O'].map(p => { const o = reviewCtx.opp && reviewCtx.opp(); return o && o.side === p ? `<button class="rvp ${p} rvlink" data-act="profile" data-uid="${esc(o.uid)}" data-name="${esc(o.name)}" aria-label="${esc(o.name)}'s profile">${tok(p)}<b>${NT(p)}</b><i class="rvgo" aria-hidden="true">›</i></button>` : `<span class="rvp ${p}">${tok(p)}<b>${NT(p)}</b></span>`; }).join('<i class="rvvs">vs</i>')}</div></div><div class="board">${sqs}${HASH_SVG}</div>
    <div class="foot${reviewCtx.foot && reviewCtx.foot() ? ' hfoot' : ''}">${(reviewCtx.foot && reviewCtx.foot()) || '<span class="hint"></span>'}</div>${duo ? '' : pauseMenu()}</main>`;
  const hint = state.sc && !state.winner ? scHint() : spot ? (cpuPlays(spot.by) ? CPU_ICON : '') + esc(spot.label) : cpuTurn() ? `${N(state.turn)} is thinking…` : remoteTurn() && !isDailyMatch() ? `Waiting for ${N(state.turn)}…`
    : '';   // (your move: the header's bubble says so; the open squares are plain to see)
  const st = el < BOARD_BURST[1] + BURST_MS ? state.stamp : null;    // a fresh claim: two bursts around it, gone after about a second
  const bw = st == null ? null : burstPick('board:' + state.stampId), bend = k => Math.round(stampAt + dur(BOARD_BURST[k] + BURST_MS));
  const pow = st == null ? '' : `<div class="pow-b c${st % 3}" style="grid-row:${Math.floor(st / 3) + 1} / span 1;grid-column:${st % 3 + 1} / span 1"${fxAttr(stampAt)} aria-hidden="true">${el < BOARD_BURST[0] + BURST_MS ? `<span class="b1" data-bend="${bend(0)}">${burstSvg(bw.words[0], 'y', 150, 110, 34)}</span>` : ''}<span class="b2" data-bend="${bend(1)}">${burstSvg(bw.words[1], 'r', 160, 104, 28)}</span></div>`;
  const w = waitBand(spot);
  // Classic: whose move it is as a small bar under the board, in the foot's own room (the hint's place: nothing moves);
  // Super Chaos keeps its band across the board.
  const sc = !!state.sc;
  const rl = !sc && !w.on && !spot && !state.guided && !presenting() ? lastTurnEntries() : null;   // your turn online: the other side's last turn, again (net/room.js replayLast; in place of the waiting bar's fade-out)
  const under = !sc && !rl && w.html;
  const mt = myTurnNow();
  const mc = myColorNow();                                       // your turn: the # in your color the whole turn (black on theirs)                                         // your turn: the # tinted in your color, flashed once as it came round (ui/fx.js myTurnNow)
  const hash = mt ? HASH_SVG.replace('<svg ', `<svg${mt.at != null ? fxAttr(mt.at) : ''} `) + PULSE_SVG.replace('<svg ', `<svg${mt.at != null ? fxAttr(mt.at) : ''} `) : HASH_SVG;   // (your turn: the lines, and over them the thick glowing ones its pulse fades in and out)
  const coach = !under && !spot ? coachLine(state, state.setup && state.setup.human) : '';   // the guided first match's tips (ui/onboard.js): in the hint's room, nothing moves
  const rlBtn = rl ? `<button class="lastrep ${rl[0].by}" data-act="replay-last" aria-label="Replay ${esc(playerName(state, rl[0].by))}'s last move">${REPLAY_ICON}<span>Replay last move</span></button>` : '';
  const key = !sc && !state.guided && !state.practice ? boardKey() : '';   // the key at the foot's left: what the last-move tokens and the lead shading mean
  return `<main class="scr board-scr${sc && w.on ? ' waiting' : ''}"${duo ? fxAttr(duo.at) : ''}>${netBar()}<div class="board${mc ? ` mine mine-${mc}` : ''}${mt ? ` myturn my-${mt.me}` : ''}">${sqs}${hash}${pow}${sc ? w.html : ''}</div>
    <div class="foot${under ? ' fwait' : ''}${rlBtn ? ' frep' : ''}${key ? ' fkey' : ''}">${key}${key ? '<div class="fmain">' : ''}${under ? w.html : coach ? `<p class="coach" role="status">${coach}</p>` : rlBtn || `<span class="hint">${hint}</span>`}${key ? '</div>' : ''}</div>${duo ? '' : pauseMenu()}</main>`;
}
// The board's key (Jared, December 2026): two lines at the foot's left, under the board. The X and O tokens are the
// squares each side played last (.lastcap); the shaded tile with its pip is the side ahead in a square (.lead-X, .leadp).
// Information, never a control: flat, no tap.
export function boardKey() {
  return `<div class="bkey" aria-hidden="true"><span class="bkr"><span class="bksw"><i></i></span><span class="bkt">Leading</span></span>`
    + `<span class="bkr"><span class="bktk">${tok('X')}${tok('O')}</span><span class="bkt">Last moves</span></span></div>`;
}
// After each render: the key hangs under the foot where the screen has room for it (above the home bar), else it sits at
// the foot's left (.kin). Measured from the page, so it holds on every phone and in the app's safe areas.
// The chat button stands level with the key, at the right (Jared, December 2026); no room there, or no key on the screen: in
// its corner at the foot of the screen. Measured on the whole page, never the part a keyboard leaves in sight.
export function fitBoardKey(app) {
  const foot = app.querySelector('main.board-scr:not(.zstay) > .foot.fkey'), key = foot && foot.querySelector('.bkey'), dock = app.querySelector('.rxdock');
  if (dock) dock.style.bottom = '';
  if (!foot || !key) return;
  foot.classList.remove('kin');
  const H = document.documentElement.clientHeight, pb = parseFloat(getComputedStyle(app).paddingBottom) || 0, end = Math.min(H, app.getBoundingClientRect().bottom);   // (Test play's bar makes the page shorter than the window)
  const room = end - pb - foot.getBoundingClientRect().bottom;
  if (room < key.offsetHeight + 2) { foot.classList.add('kin'); return; }
  if (!dock) return;
  const b = H - pageTop(key) - KEY_DROP - dock.offsetHeight;
  if (b > parseFloat(getComputedStyle(dock).bottom)) dock.style.bottom = b + 'px';
}
const KEY_DROP = 4;                                               // (the button's top under the key's: clear of the foot, its count too)
// A drawn square's overlay on the board: the old game's tile (its label and miniature as the draw left them), and the
// Draw stamp over it. Each goes off the page once the shuffle is over (data-bend: sweepBursts), animations or none.
function drawOver(at) {
  const end = Math.round(at + dur(DRAW_MS)), was = drawOld && drawOld.id === state.drawId && INFO[drawOld.type] ? drawOld : null;
  const old = was ? `<div class="drawold"${fxAttr(at)} data-bend="${end}" aria-hidden="true"><div class="lab${INFO[was.type].name.length > 14 ? ' long' : ''}">${ICONS[was.type]}<span>${INFO[was.type].name}</span></div><div class="thumb">${was.mini ? thumb(was.mini, false) : ''}</div></div>` : '';
  return `${old}<div class="drawst"${fxAttr(at)} data-bend="${end}" aria-hidden="true"><b>Draw</b></div>`;
}
// Miniatures: public information only. Hidden words, numbers, cards and the ship never appear here,
// except that a claimed Find the Pair square shows the pair that won it.
const thumbErrs = new Set();
function thumb(mini, final) {
  const game = viewOf(mini.type);
  if (!game.miniature) return '';
  try { return game.miniature(isRace(mini) && !final ? raceView(mini, null) : mini, final); }   // (a race square: both shapes, nobody's guesses)
  catch (e) {                                                                               // a square's drawing failed: the board still stands (its name alone there), the error logged once a game
    if (!thumbErrs.has(mini.type)) { thumbErrs.add(mini.type); devError('miniature', `${mini.type}${final ? ' final' : ''}${isRace(mini) ? ' race' : ''}: ${e && e.message}`); }
    return '';
  }
}
