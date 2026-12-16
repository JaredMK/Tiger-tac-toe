// Five Letters: the screen, the miniature, the move's words and sounds, and the inputs.
import { arcTally } from '../../ui/progress.js';
import { noticeSeq } from '../../net/moves.js';
import { N, esc, state } from '../../ui/app.js';
import { toon } from '../../ui/art.js';
import { fxAt, fxAttr, startFx } from '../../ui/fx.js';
import { keyboard } from '../../ui/keyboard.js';
import { mySide } from '../../ui/haptics.js';
import { raceBoards, raceMe, raceThumb } from '../../ui/race.js';
import { apply as applyGuess, wordleBest, wordleGuesses, wordleLeft, wordleLimit, wordlePart, wordleTarget } from './rules.js';

// Race mode (core/race.js, `rv: 2`): each player their own word; both players' rows are open, so the square is two
// boards (ui/race.js): this phone's own rows, the row being typed and the keyboard, large; the other player's rows,
// letters and colours, smaller under it, their new row turning there as it lands.
// Each player's guesses left, as Higher/Lower's: hearts (full: left; a crossed-out grey heart: used; `spent`: the one
// this move used up, breaking as it lands) with the count beside them, under a "Guesses left" caption. A square from before the limit: none.
const HEART = '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21 2.6 11.6A5.6 5.6 0 0 1 12 3.9a5.6 5.6 0 0 1 9.4 7.7Z"/></svg>';
const pips = (mini, p, spent) => { const k = wordleLimit(mini), left = wordleLeft(mini, p); return `<i class="hlives ${p}" aria-label="${p}: ${left} guess${left === 1 ? '' : 'es'} left"><i class="hlh">${Array.from({ length: k }, (_, j) => `<i class="${j < left ? 'on' : spent && j === left ? 'use' : 'off'}">${HEART}</i>`).join('')}</i><b class="hlc${left <= 1 ? ' low' : ''}">${left}</b></i>`; };
// A last guess that missed: 'out' (the other plays on alone) or 'tie' (both out: a draw, the square resets).
const OUT = new Set(['out', 'tie']);
// The caption over the guesses left (its one line always there, so nothing moves): this phone's player on the move with
// one guess left is warned; out of guesses, told so (two people on one phone: whoever holds it).
function caption(mini, turn, view, a) {
  const me = !!turn && !view && (mySide() == null || mySide() === turn), left = turn ? wordleLeft(mini, turn) : Infinity;
  if (me && !a && left <= 0) return '<div class="hlcap wwarn">Out of guesses here.</div>';
  if (me && !a && left === 1) return '<div class="hlcap wwarn">Last guess — miss and you\'re out here.</div>';
  return '<div class="hlcap">Guesses left</div>';
}
const MARK = { g: 'green', y: 'blue', x: 'grey' };
// The game's picture away from play (the Game lineup's card, ui/lineup.js gameArt): a fresh square of its own (dealt for the
// picture alone, never a real square) with one example guess, always CHAOS (a fixed word, never one drawn from the
// list), coloured against that throwaway square's word. Real play's miniature shows its own guesses only.
export const PREVIEW_WORD = 'CHAOS';
export function preview(mini, rng) { if (!mini.race) applyGuess(mini, 'X', PREVIEW_WORD, rng); }

// The miniature: the latest guess in its coloured tiles, its letters as large as the board's other text, the guesses
// before it (two, or three without the dots) as thin strips of their colours above it, and each player's guesses left.
// A race: each player's best row so far (most greens, then yellows) as coloured tiles, side by side.
export function miniature(mini, final) {
  const lim = wordleLimit(mini);
  if (mini.race) {
    const row = p => { const b = mini.rv === 2 ? wordleBest(mini, p) : null; return `<span class="twb">${(b ? b.marks : [0, 0, 0, 0, 0]).map(m => `<i${m ? ` class="${m}"` : ''}></i>`).join('')}</span>`; };
    return raceThumb(row, 'tw2', `Race: ${['X', 'O'].map(p => { const b = mini.rv === 2 ? wordleBest(mini, p) : null; return `${p} ${b ? b.marks.map(m => MARK[m]).join(' ') : 'no guess yet'}`; }).join(', ')}`);
  }
  const gs = mini.guesses, last = gs[gs.length - 1], before = gs.slice(lim ? -3 : -4, -1);
  const rows = last
    ? before.map(g => `<div class="twr tws">${g.marks.map(m => `<i class="${m}"></i>`).join('')}</div>`).join('') + `<div class="twr">${last.word.split('').map((ch, k) => `<i class="${last.marks[k]}">${esc(ch)}</i>`).join('')}</div>`
    : `<div class="twr">${'<i></i>'.repeat(5)}</div><div class="twr">${'<i></i>'.repeat(5)}</div>`;
  return `<div class="tw">${rows}${lim ? `<span class="twp">${['X', 'O'].map(p => `<span><b class="${p}">${p}</b>${pips(mini, p)}</span>`).join('')}</span>` : ''}</div>`;
}
const rank = { x: 1, y: 2, g: 3 };
const bestOf = list => { const b = {}; for (const gs of list) gs.word.split('').forEach((ch, k) => { if ((rank[gs.marks[k]] || 0) > (rank[b[ch]] || 0)) b[ch] = gs.marks[k]; }); return b; };
// A list of guessed rows, each with its guesser's mark; `fresh`: the newest turns its tiles, one after the other
// (WT: the timings the stylesheet's .wt.reveal uses), and a row that found the word then hops along its length (.wwin).
export const WT = { step: 180, flip: 420, land: 210, dance: 1160 };   // ms: a tile's start after the one before, its turn, the moment its colour shows, the solved row's hop
const solved = gs => gs.marks.every(m => m === 'g');
const rowsHtml = (list, fresh) => list.map((gs, r) => { const now = fresh && r === list.length - 1; return `<div class="wrow"><span class="wby ${gs.by}">${toon(gs.by)}</span>${gs.word.split('').map((ch, k) =>
  `<i class="wt ${gs.marks[k]}${now ? ' reveal' : ''}${now && solved(gs) ? ' wwin' : ''}"${now ? ` style="--k:${k}"` : ''}>${esc(ch)}</i>`).join('')}</div>`; }).join('');
// A word shown whole once the square is over (a race's targets): its tiles plain, under the rows.
const answer = (w, p) => (typeof w === 'string' ? `<div class="wrow wans" aria-label="The word was ${esc(w)}"><span class="wby ${p}">${toon(p)}</span>${w.split('').map(ch => `<i class="wt">${esc(ch)}</i>`).join('')}</div>` : '');
// This phone's own board: its rows, the row being typed (or, in a finished square, nothing to type) and the keyboard.
// The letter just typed pops into its box, once, from the key's own event (typeLetter, or a replayed key: `typed`),
// never from a redraw: the box is its event's host (ui/fx.js), keyed by the draft as it stood.
export const typed = () => startFx('wkey', state.draft || '');
function board(own, locked, a, view, race, extra, who) {
  const n = own.length, ownFresh = !!a;
  const dr = state.draft || '', tin = dr ? fxAt('wkey', dr) : null;
  const cur = Array.from({ length: 5 }, (_, k) => `<i class="wt${dr[k] ? ' typed' : ''}${tin != null && k === dr.length - 1 ? ' tin' : ''}"${tin != null && k === dr.length - 1 ? fxAttr(tin) : ''}>${esc(dr[k] || '')}</i>`).join('');
  const best = bestOf(own), before = ownFresh ? bestOf(own.slice(0, -1)) : best;   // a key takes its new colour as the tile that gives it lands (.kc.kN: N the tile's place in the row)
  const last = ownFresh ? own[n - 1] : null, tileOf = k => (last ? last.word.split('').findIndex((ch, i) => ch === k && last.marks[i] === best[k]) : -1);
  const rows = rowsHtml(own, ownFresh);
  return `<div class="g-wordle${race ? ' race' : ''}">${extra.left || ''}<div class="wlist" id="wlist">${rows || (n ? '' : `<div class="empty">${view ? 'No guesses were made.' : 'No guesses yet'}</div>`)}${extra.ans || ''}</div>
        ${view ? '' : `<div class="wcur">${state.notice ? `<div class="notice" role="alert"${fxAttr(fxAt('notice', noticeSeq))}>${esc(state.notice)}</div>` : ''}<div class="wrow cur${state.notice ? ' shake' : ''}" aria-label="Your guess"${state.notice ? fxAttr(fxAt('notice', noticeSeq)) : ''}><span class="wby wnext ${who}">${toon(who)}</span>${cur}</div></div>`}
        ${keyboard(k => (best[k] || '') + (best[k] && best[k] !== before[k] ? ` kc k${Math.max(0, tileOf(k))}` : ''), () => locked || dr.length >= 5, { enter: locked || dr.length !== 5, bksp: locked || !dr.length })}</div>`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  if (!mini.race) {
    if (!view && turn && wordleLimit(mini) && wordleLeft(mini, turn) <= 0) locked = true;   // the player on the move has used every guess: can't guess here (rules.js canMove)
    const left = wordleLimit(mini) ? `<div class="hlwrap">${caption(mini, turn, view, a)}<div class="ctals hleft">${['X', 'O'].map(p => arcTally(p, { view, turn }, pips(mini, p, !!a && a.by === p))).join('')}</div></div>` : '';   // each player's guesses left (always there: nothing moves)
    return board(mini.guesses, locked, a, view, false, { left }, turn === 'O' ? 'O' : 'X');   // (the row being typed carries the mark of the player on the move)
  }
  const me = raceMe(), them = me === 'X' ? 'O' : 'X';
  const mine = wordleGuesses(mini, me), theirs = wordleGuesses(mini, them);              // (both parts open; a square from before the rework: what this copy has)
  const mineA = a && a.by === me ? a : null, theirA = a && a.by === them ? a : null;      // the move to animate, on the board of the side that made it
  const opp = `<div class="wopp2"><div class="wol">${rowsHtml(theirs, !!theirA) || '<div class="empty">No guesses yet</div>'}${view ? answer(wordleTarget(mini, them), them) : ''}</div></div>`;
  return raceBoards(board(mine, locked, mineA, view, true, { ans: view ? answer(wordleTarget(mini, me), me) : '' }, me), opp, `${theirs.length} guess${theirs.length === 1 ? '' : 'es'}`, { cls: 'rb-wordle' });
}
export function moveText(f, who) {
  if (f.word === undefined) return `${who} guessed`;            // (a redacted move from before the race rework: nothing to say)
  return OUT.has(f.note) ? `${who} tried ${esc(f.word)} · out of guesses` : `${who} tried ${esc(f.word)}`;
}
export function sounds(f, add, won, mini, last) {
  if (!last && mini && mini.race) { const part = wordlePart(mini, f.by); last = part && part.guesses.length ? part.guesses[part.guesses.length - 1] : null; }   // (a race: the mover's own last guess, open to both)
  const out = OUT.has(f.note);
  if (last) last.marks.forEach((m, k) => add(m === 'g' ? 'tileG' : m === 'y' ? 'tileY' : 'tileX', WT.land + k * WT.step)); if (won && !out) add('solve', WT.dance); if (out) add('thud', 1100); return;   // the last guess gone: that player is out (both out, 'tie': a draw)
}
// Someone else's guess replayed (ui/replay.js): the letters typed into the row as theirs were, then Enter.
function replayInput(act, val) {
  if (act === 'key' && /^k=[A-Z]$/.test(val || '')) { if ((state.draft || '').length < 5) { state.draft = (state.draft || '') + val.slice(2); typed(); } }
  else if (act === 'bksp') state.draft = (state.draft || '').slice(0, -1);
  return false;   // (the key's own sound plays)
}
const replaySynth = m => (typeof m === 'string' ? m.split('').map((ch, k) => [k * 300, 'key', 'k=' + ch]).concat([[m.length * 300 + 200, 'enter']]) : null);
export const replay = { input: replayInput, synth: replaySynth };
