// A zoomed mini-game: its screen (each game's view.js: screen), the pause menu, the result card.
import { playerName } from '../core/match.js';
import { dailyGroups, isDailyMatch } from '../net/daily.js';
import { ATT_TYPES } from '../games/shared/attention.js';
import { FINGER_TYPES } from '../games/shared/finger.js';
import { TIMED_RUN_TYPES } from '../core/verify.js';
import { INFO, viewOf } from '../games/index.js';
import { settingsBody } from './settings.js';
import { isMM } from '../net/matchmaking.js';
import { chatOn } from '../net/chat.js';
import { rx } from '../net/reactions.js';
import { blocked, leaveLoses, lockMine, mySide, pinned, remoteTurn } from '../net/room.js';
import { N, esc, isYou, menuOpen, menuStep, state, waitsOn , viewer } from './app.js';
import { toon } from './art.js';
import { hashD } from './hash.js';
import { attPinned } from './attention.js';
import { scJointFrame, scWaiting } from './chaos.js';
import { waitBand } from './board.js';
import { qBtn } from './explainer.js';
import { fingPinned } from './finger.js';
import { animMs, fxAt, fxAttr, myColorNow } from './fx.js';
import { rep, repActive, repSkipBtn } from './replay.js';
import { isRace, raceFlashHide, raceView } from '../core/race.js';
// A move's flash as this phone may see it: another side's move in a race square is redacted (core/race.js raceFlashHide).
function raceSeen(f, sq) { return f && sq && isRace(sq.mini) && f.by !== viewer() ? raceFlashHide(f, sq.mini) : f; }
import { reviewCtx } from './screens/profile.js';
import { netBar } from './turnbar.js';
import { cpuTurn } from './turns.js';

// `popup`: Super Chaos's recap replaying the computer's move, as a card over the board (ui/chaos.js).
// `duo`: one of two panels (ui/duo.js): the connection's bar and the menu are drawn once, with the board.
export function renderMini(sq, review, popup, duo) {
  const f = raceSeen(state.flash, sq);                              // (a race square: the other side's move as this phone may see it, core/race.js)                            // the move just made: its animation and result are playing
  const d = raceSeen(state.done, sq);               // the move made here, on show until the player heads back to the board
  const view0 = (!!sq.owner || !!review) && !f;
  const mini = d && d.drawn ? d.drawn : isRace(sq.mini) && !view0 ? raceView(sq.mini, viewer()) : sq.mini;   // after a draw, keep showing the full board that drew; a race square still open: this side's own part and both shapes, never the other side's part
  const info = INFO[mini.type];
  const view = (!!sq.owner || !!review) && !f;     // a claimed square (or any square once the match is over and being reviewed): final state, read-only, secrets revealed
  const locked = !!f || !!d || view || (blocked() && !repActive());   // no input while the result plays, once the move is made, when just looking, or while it is not this phone's move (an opponent's inputs replaying: the screen as the mover had it, its controls open; the page takes no tap meanwhile, ui/input.js)
  const a = f && f.type === mini.type ? f : null;   // the move to animate (only while its result is fresh)
  const anim = a ? (Number.isInteger(mini.last) ? mini.last : null) : null;   // the cell just played, for grid games
  const won = i => !!(mini.winCells && mini.winCells.includes(i));
  const wk = i => (mini.winCells ? mini.winCells.indexOf(i) : -1);           // place in the winning run, for staggered highlights
  const fresh = a && (a.kind === 'claim' || a.kind === 'match');             // the square was just won
  const joint = popup ? scJointFrame() : null;   // (both moved in this square: the recap plays both, framed as the opponent's replay)
  const turn = joint || (popup && rep ? rep.by : state.turn);   // (the pop-up: the computer's move, so its screen is the computer's)
  let g = '';
  const game = viewOf(mini.type);
  if (game.screen) g = noOwnWait(game.screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g));
  const lock = state.lock != null && mini.type !== 'trivia' && mini.type !== 'bingo' && mini.type !== 'dominoes' && !ATT_TYPES.includes(mini.type) && !FINGER_TYPES.includes(mini.type) && !TIMED_RUN_TYPES.includes(mini.type);   // a bonus move (a Trivia reveal, an attention game's or a finger game's Start holds the player too, and a timed run's square opened online: not a bonus; Bingo's call after its draw: its own status line says whose call it is)
  let sub = lock ? (game.heldSub ? game.heldSub(mini, turn, f, a)   // (a game's own words for a turn held to its square: its view's heldSub, e.g. Shut the Box's roll waiting for tiles)
    : mini.type === 'pig' || mini.type === 'wheels' ? (isYou(turn) ? `<b class="${turn}">Your</b> turn in progress` : `<b class="${turn}">${N(turn)}</b>'s turn in progress`)   // (turn info only: how to play is in the ? explainer)
    : mini.type === 'bj' ? (mini.hand || f ? `<b class="${turn}">${N(turn)}</b>'s hand` : `<b class="${turn}">${N(turn)}</b> won the hand · goes again`)   // (a hand won, a hot streak: said once its result has played, never ahead of it)
    : mini.type === 'craps' || mini.type === 'rl' ? (f ? '' : `<b class="${turn}">${N(turn)}</b> ${mini.type === 'rl' ? 'hit' : 'won the round'} · goes again`)   // (Krabs, Little Wheel: a hot streak, once the result has played)
    : mini.type === 'bus' ? (a ? '' : `<b class="${turn}">${N(turn)}</b>'s run`) : mini.type === 'bs' ? `<b class="${turn}">${N(turn)}</b> hit · goes again` : mini.type === 'pool' ? `<b class="${turn}">${N(turn)}</b> sank one · goes again` : `<b class="${turn}">${N(turn)}</b> guessed right · goes again`) : '';
  if (popup) sub = joint ? 'Both moves' : '2× speed';
  else if (f && f.scr) sub = 'Both moves together';   // Super Chaos's round end: what both moves add up to here (a Bump knock, the Roulette spin)
  else if (!view && !f && !d && remoteTurn()) sub = isDailyMatch() ? `<b class="${turn}">${N(turn)}</b>'s turn` : `Waiting for <b class="${turn}">${N(turn)}</b>…`;
  else if (!view && !f && !d && scWaiting() && state.sc.online && state.sc.fail) sub = '<span class="scfail">Move not saved · trying again…</span>';   // Super Chaos in a friend room: the record would not take the move yet
  else if (!view && !f && !d && scWaiting()) sub = '';            // Super Chaos: the move is in, the other's not ready to play yet: the waiting band says so (below)
  if (view) sub = sq.owner ? wonBy(sq.owner) : 'Not won by anyone';   // (a finished square: who won it, nothing more)
  if (d && !f) {                                    // the result held a moment longer (Find the Pair's cards turning back): the board follows by itself
    if (d.kind === 'claim' || d.kind === 'match' || d.kind === 'draw') sub = squareEnd(d);
    else {
      const next = d.pass ? `<b class="${d.pass}">${N(d.pass)}</b> has no move · <b class="${d.next}">${N(d.next)}</b> again` : `<b class="${d.next}">${N(d.next)}</b> next`;
      sub = `${summary(d)} · ${next}`;
    }
  }
  const repl = !popup && !review && !view && rep && rep.sq === state.zoom && (rep.by === 'X' || rep.by === 'O') ? rep.by : null;   // someone else's move replaying here (Classic): framed in their color, a REPLAY tag in the title (December 2026)
  if (repl) sub = `<span class="repltag ${repl}">${REPLAY_ICON}Replay</span>${sub && !/Waiting for/.test(sub) ? ' ' + sub : ''}`;   // (whose move it is: the turn bubble over it says so)
  const back = popup ? `<span class="back rtag ${turn}" aria-hidden="true">${REPLAY_ICON}</span>`
    : review ? `<button class="back" data-act="${reviewCtx.mback}" aria-label="Back to the final board">${boardBack()}</button>`
    : `<button class="back${state.practice || (!f && !d && ((mini.type === 'trivia' && lockMine()) || attPinned() || fingPinned() || (FINGER_TYPES.includes(mini.type) && lockMine()))) ? ' gone' : ''}" data-act="back" aria-label="Back to the board"${f || d || lockMine() || cpuTurn() || pinned() || repActive() ? ' disabled' : ''}>${boardBack()}</button>`;
  const wb = state.sc && !popup && !review && !view && !f && !d ? waitBand(null) : { on: false, html: '' };   // Super Chaos: waiting in the square (a shot or a spin locked in), the board's own band over the game
  const mine = !popup && !review && !view && !repl ? myColorNow(true) : null;   // your turn: the game's page framed in your color
  const banner = popup ? `<div class="repban ${turn}" role="status">${REPLAY_ICON}<span>${joint ? 'Both moves' : `<b>${N(turn)}</b>'s move`} — replay</span></div>` : '';   // Super Chaos's replay: whose move it is, in their color, on the pop-up's edge (the whole pop-up: a tap skips to its end)
  return `<main class="scr mini${popup ? ` screplay rep-${turn}` : ''}${repl ? ` repl rep-${repl}` : ''}${scrMarks(g)}"${popup ? ` role="dialog" aria-label="${esc(playerName(state, turn))}'s move — replay"` : ''}>${popup ? banner : duo ? '' : netBar()}
    <div class="bar${view && sq.owner ? ' won won-' + sq.owner : ''}" role="${view ? 'status' : 'presentation'}">${back}
      <div class="ttl" style="--n:${info.name.replace(/&\w+;/g, '&').length}"><b>${info.name}</b><small${view ? ' class="won"' : ''}>${sub}</small></div>${qBtn(mini.type)}</div>
    <div class="gwrap${mine ? ` mine mine-${mine}` : ''}"${f ? fxAttr(fxAt('move', f), 'm') : fxAttr(d ? fxAt('back', d) : null)}>${g}</div>${wb.html}${f ? renderFlash(f) : ''}${repSkipBtn() || (joint ? '<button class="rskip late" data-act="rep-skip" aria-label="Skip the replay">Skip</button>' : '')}${popup || duo ? '' : pauseMenu()}</main>`;   // the move's animations count from the move
}
// What a game's own markup asks of its whole screen, as classes on the screen itself (styles.css `main.scr.mini.allhold`,
// `.inrun`): `allhold`, the whole screen is the controller (a runner, a finger game, Brick Break, Red Light Green Light, and
// Road Hop, Hippo Gobble, Shark Snack and Fish Frenzy while a go is on: no scrolling or selecting anywhere on it); `inrun`,
// a go under way (no Board button until it is in). Read from the markup as it is drawn, never by `main.scr.mini:has(…)`
// in the stylesheet: a :has() that high, with every element under it as its subject, made Chromium restyle the whole
// screen whenever an element was put on it or a text changed (December 2026; tests/ui/css-has.test.mjs).
const HOLD_ALL = /class="(?:[^"]* )?(?:runner|fing|brkw|g-redlight)(?: [^"]*)?"/, IN_RUN = /class="(?:[^"]* )?(?:g-rh|g-hgb|g-shk|g-ff|g-redlight|brkw)(?: [^"]*)? run(?: [^"]*)?"/, RUN_HOLD = /class="(?:[^"]* )?(?:g-rh|g-hgb|g-shk|g-ff)(?: [^"]*)? run(?: [^"]*)?"/;
export const scrMarks = g => (g ? `${HOLD_ALL.test(g) || RUN_HOLD.test(g) ? ' allhold' : ''}${IN_RUN.test(g) ? ' inrun' : ''}` : '');
// Classic online never waits on this phone's own move: from the tap, through its play here (a physics shot's local
// simulation, a run, an attempt), until the server's record of it lands, nothing says "Waiting for" this phone's own
// side or "Sending your move" (the header neither: the pressed control shows the press, ui/input.js). The views say who
// is awaited through waitLine (ui/app.js: the other side alone); a view that still words it itself is held to it here.
const OWN_WAIT = /Waiting for <b class="([XO])">(?:(?!<\/b>)[\s\S])*<\/b>…|Sending your (?:move|run|go|attempt)…/g;
export const noOwnWait = html => (html ? html.replace(OWN_WAIT, (m, p) => (p && waitsOn(p) && !isDailyMatch() ? m : '')) : html);
// Back to the board: the back arrow beside a small # board with a mark of each player's (no word: the title is the big text of this bar).
export const boardBack = () => `<span class="bback" aria-hidden="true"><svg class="bba" viewBox="0 0 20 24" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M18 12H3M9.5 5 2.8 12l6.7 7"/></svg><svg class="bbh" viewBox="0 0 300 300" fill="none" stroke="currentColor" stroke-linecap="round"><path d="${hashD()}" stroke-width="24"/><path d="M128 128l44 44M172 128l-44 44" stroke-width="26"/><circle cx="248" cy="52" r="25" stroke-width="22"/></svg></span>`;
export const REPLAY_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.6-5.9"/><path d="M4 4v5h5"/></svg>';
// The in-game menu (December 2026 layout): Resume, Back to active games (the match left as it is: a daily game, the
// computer game, a live match held for Active Games), Resign in red (asks first); under them, set apart, Settings, which
// holds the sound and pace settings, Report a problem and Mute opponent's reactions. A note on top when it is this
// player's turn in another (daily) game (otherTurns).
export function otherTurns() {
  const here = state.online && state.online.game;
  try { return dailyGroups().mine.filter(g => g.id !== here); } catch (e) { return []; }
}
export const canHoldMatch = () => !state.winner && !state.practice && !state.sc && (!state.online || isMM());
const SET_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg>';
const FLAG_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 21.5V3M6 4h12.5l-3 4.5 3 4.5H6"/></svg>';
export function pauseMenu() {
  if (!menuOpen) return '';
  if (menuStep === 'confirm') {
    if (state.winner) return `<div class="flash pause" role="dialog" aria-label="Leave this match?"${fxAttr(fxAt('menu', menuStep))}><div class="card"><h2>Leave this match?</h2><p>The match is over.</p>
      <div class="row"><button class="btn" data-act="pause-back">No</button><button class="btn go" data-act="pause-leave">Yes</button></div></div></div>`;
    const text = isDailyMatch() || leaveLoses() ? '<b>It will count as a loss.</b>' : 'The match ends here.';
    const later = canHoldMatch() ? ' To leave it for later, go back to Active Games instead.' : '';
    return `<div class="flash pause" role="dialog" aria-label="Resign?"${fxAttr(fxAt('menu', menuStep))}><div class="card"><h2>Resign?</h2><p>${text}${later}</p>
      <div class="row"><button class="btn" data-act="pause-back">No</button><button class="btn pmres" data-act="pause-leave">Resign</button></div></div></div>`;
  }
  if (menuStep === 'settings') {
    const mute = state.online && mySide() ? `<button class="pmsub react-mute" data-act="react-mute" aria-pressed="${rx.mute}">${rx.mute ? 'Unmute' : 'Mute'} opponent's ${chatOn() ? 'chat' : 'reactions'}</button>` : '';
    return `<div class="flash pause" role="dialog" aria-label="Settings"${fxAttr(fxAt('menu', menuStep))}><div class="card"><h2>Settings</h2>${settingsBody({ report: true, reportAct: 'pause-report' })}${mute ? `<div class="pmsubs">${mute}</div>` : ''}
    <div class="row"><button class="btn go" data-act="pause-back">Back</button></div></div></div>`;
  }
  const dly = isDailyMatch() && !state.winner, hold = canHoldMatch(), others = otherTurns(), jump = others.find(g => !g.over) || others[0];
  const lead = dly ? '' : state.online && state.timer.limit && !state.winner ? 'Your clock keeps running.' : state.cpu && !state.winner ? 'The computer waits.' : '';
  const turnNote = others.length ? `<div class="pmlist pmtop"><button class="pmjump" data-act="pause-jump" data-id="${esc(jump.id)}"><i class="pmdot" aria-hidden="true"></i><span>${others.length === 1 ? `Your turn vs <b>${esc(jump.oppName || 'your opponent')}</b>` : `Your turn in ${others.length} games`}</span><em>Play ›</em></button></div>` : '';
  const badge = others.length ? ` <i class="pmcount" aria-label="${others.length} waiting">${others.length}</i>` : '';
  return `<div class="flash pause" role="dialog" aria-label="Menu"${fxAttr(fxAt('menu', menuStep))}><div class="card pmcardw"><h2>Menu</h2>${turnNote}${lead ? `<p>${lead}</p>` : ''}
    <div class="pmlist"><button class="btn go" data-act="pause-resume">Resume</button>${hold ? `<button class="btn" data-act="pause-games">Go home${badge}</button>` : '<button class="btn" data-act="pause-main">Main menu</button>'}</div>
    <div class="pmfoot"><button class="pmset" data-act="pause-settings">${SET_ICON}<span>Settings</span></button>${state.winner ? '' : `<button class="pmset pmquit" data-act="pause-main">${FLAG_ICON}<span>Resign</span></button>`}</div></div></div>`;
}
// The end of a square in words, wherever it is said (the result line live and in replays, the held result, a
// finished square's review): "Won by" and the winner's mark, or "Draw". Nothing more (no word, no score, no reset).
export const wonBy = p => `<span class="wonby">Won by <i class="wbm" aria-hidden="true">${toon(p)}</i><b class="sr">${p === 'X' ? 'X' : 'O'}</b></span>`;
export const squareEnd = f => (f.kind === 'draw' ? 'Draw' : wonBy(f.winner || f.by));
// One line about a move, for the result toast and the handoff bar.
function summary(f) {
  const who = `<b class="${f.by}">${N(f.by)}</b>`;
  const game = viewOf(f.type);
  if (game.moveText) return game.moveText(f, who);
  return `${who} placed`;
}
// The move's result: the game's own animation on its screen, and its words (if any) in the header's turn line, the
// reserved place every game screen has (flashLine): nothing is laid over the game. The overlay is clear, a tap
// on it dismisses the result.
function renderFlash(f) {
  const at = fxAt('move', f);
  const open = `<div class="flash lite late" style="--late:${animMs(f)}ms"${fxAttr(at, 'm')} data-act="dismiss">`;
  return `${f.type === 'memory' && f.kind === 'move' ? open.replace(' data-act="dismiss"', '') : open}</div>`;   // (Find the Pair: the two cards stay up for the full 2 seconds)
}
const LINE_TYPES = ['wtiles', 'claw', 'duck', 'pusher', 'poker', 't31', 'rummy', 'rps', 'shut', 'combo', 'bglite', 'scc', 'bj', 'bus', 'rl', 'bullseye', 'echo', 'plinko', 'pong', 'trivia', 'oddone', 'dash', 'lane', 'golf', 'pool', 'bowling', 'craps', 'takeover', 'flood', 'seating', 'districts', 'shelves', 'roads', 'flap', 'chopper', 'patterns', 'wheels', 'sniff', 'clash', 'headcount', 'flash', 'snapshot', 'skyhop', 'scoop', 'pinball', 'apple', 'muncher', 'swarm', 'bricks', 'snake', 'dominoes', 'war', 'bingo', 'scratch'];   // (Scratch & Match: its result line sits beside the other player's card)
// The result's words for the header line (HTML): a square's end ("Won by" and the mark, or "Draw": squareEnd); else
// '' where the game's own screen says it all (the games with their own reserved result line, a Risky Rolls roll or bank).
export function flashLine(f) {
  if (!f) return '';
  f = raceSeen(f, f.square != null && state.squares ? state.squares[f.square] : null);   // (a race square: the other side's move as this phone may see it, wherever the line is drawn: the turn bar too)
  const who = `<b class="${f.by}">${N(f.by)}</b>`;
  if (f.kind === 'claim' || f.kind === 'match' || f.kind === 'draw') return squareEnd(f);   // the square's end: "Won by" and the mark, or "Draw"
  const note = f.timeout ? `${who} ran out of time` : '';
  let say = '';
  if (LINE_TYPES.includes(f.type) || f.type === 'pig' || viewOf(f.type).ownLine) say = '';   // (Risky Rolls: a roll, a bank and a bust are said in its own line, under the tray)
  else if (f.kind === 'again') say = f.type === 'bs' ? `${who} hit! · fire again` : `${who} found ${f.letter ? esc(f.letter) : 'a letter'} · guess again`;
  else say = summary(f);
  return [note, say].filter(Boolean).join(' · ');
}
