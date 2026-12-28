// Find the Pair: the screen, the miniature, the move's words and sounds, and the inputs.
import { playMove } from '../../core/board.js';
import { SND } from '../../audio/sound.js';
import { attemptMove, dbPick } from '../../net/moves.js';
import { blocked } from '../../net/room.js';
import { RNG, commit, pickKey, state } from '../../ui/app.js';
import { raceSide } from '../../core/race.js';
import { memoryLayout } from './rules.js';
import { mark, raceBoards, raceMe, raceThem, raceThumb } from '../../ui/race.js';
import { fxAt, fxAttr, startFx } from '../../ui/fx.js';
import { repTake } from '../../ui/replay.js';
import { playFlash } from '../../ui/turns.js';

// The shapes' colors are the shared tokens' values (ui/styles.css :root): --green, --sea-2, --purple, --mc1. The rules' second
// color is still called 'yellow' (a card's id, never shown): it is drawn blue, since yellow is player O's alone.
const CARD_COLORS = { green: '#4e9d3a', yellow: '#58a8cf', purple: '#9a7fd1', orange: '#f08a24' };
const SHAPES = {
  circle: '<circle cx="12" cy="12" r="9"/>',
  square: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/>',
  triangle: '<path d="M12 3 21.5 20h-19z"/>',
  diamond: '<path d="M12 2.5 21.5 12 12 21.5 2.5 12z"/>',
};
function shapeSvg(card) { return `<svg viewBox="0 0 24 24" fill="${CARD_COLORS[card.c]}" class="msh" aria-hidden="true">${SHAPES[card.s]}</svg>`; }   // (inked in the stylesheet: .msh)
// A card's back: a paper diamond with a drawn question mark, on the patterned blue of every back (styles.css .mc .bk): never a
// player's color.
const BACK = '<svg class="mbk" viewBox="0 0 24 24" aria-hidden="true"><path class="d" d="M12 1.8 22.2 12 12 22.2 1.8 12z"/><path class="q" d="M9.5 9.9a2.6 2.6 0 1 1 3.8 2.3c-.9.5-1.3 1-1.3 1.8"/><circle class="o" cx="12" cy="16.9" r="1.2"/></svg>';
// Race mode (core/race.js, `rv: 2`): each player their own shuffle of the deck (ui/race.js raceBoards): this phone's own
// cards large, the other player's smaller under it. Both boards turn cards back down once the live flip ends. A
// card's face comes from the flips (its part's `faces`), the first card picked online (`up`), or here, playing the
// computer, the layout itself. A finished square reviewed shows both layouts.
// A small drawn X or O in the corner of a card its player has turned up (race: both boards), so whose flip it was reads at a glance.
const badge = p => `<span class="mbd ${p}">${mark(p, 6)}</span>`;
const cardsOf = mini => (Array.isArray(mini.cards) && mini.cards.length === 9 ? mini.cards : new Array(9).fill(null));   // (a deck this copy has not got: backs)
const faceIn = (mini, p, i) => { const part = raceSide(mini, p), L = memoryLayout(mini, p); return (part && part.faces && part.faces[i]) || (mini.up && mini.up.i === i && state.turn === p ? mini.up : null) || (L && L[i]) || null; };
const picked = p => (state.pick != null && state.pickSq === state.zoom && state.turn === p ? state.pick : null);
// Race: every back stays identical during play, even after seeing both halves of a pair on different turns.
// On review, highlight only the winning flip. The other player might have tried the same positions on their deck.
function memMini(mini, p, final) {
  const part = final && raceSide(mini, p), last = part && part.last;
  const a = last && part.faces && part.faces[last.a], b = last && part.faces && part.faces[last.b];
  const won = a && b && a.s === b.s && a.c === b.c ? mini.winCells || [] : [];
  const cells = Array.from({ length: 9 }, (_, i) => `<rect${won.includes(i) ? ' class="pr"' : ''} x="${(i % 3) * 11 + 1.5}" y="${Math.floor(i / 3) * 11 + 1.5}" width="9" height="9" rx="2"/>`).join('');
  return `<svg class="tmem2 ${p}" viewBox="0 0 34 34" aria-hidden="true">${cells}</svg>`;
}
// The miniature: nine cards face down, the winning pair face up on review.
export function miniature(mini, final) {
  if (mini.race) return raceThumb(p => memMini(mini, p, final), 'tmemr2', final ? 'Find the Pair: winning pair' : 'Find the Pair: two face-down decks');
  const shown = final && mini.winCells ? mini.winCells : [], cards = cardsOf(mini);
  const by = final && shown.length && mini.last && (mini.last.by === 'X' || mini.last.by === 'O') ? mini.last.by : '';   // (the pair's finder: their color round it)
  return `<div class="tg g3 tmem${by ? ` w${by}` : ''}">${cards.map((card, i) => (shown.includes(i) && card ? `<i class="up">${shapeSvg(card)}</i>` : '<i></i>')).join('')}</div>`;
}
// Race: the other player's cards, small and read-only: only their live pick or flip stays face up until review.
function oppCards(mini, p, a, view, sq) {
  const fresh = a && a.by === p && a.reveal ? a.reveal : [], pk = picked(p);
  const winner = sq.owner === p && mini.winCells ? mini.winCells : [];
  return `<div class="mopp" role="img" aria-label="${p}’s cards">${Array.from({ length: 9 }, (_, i) => {
    const face = (view || fresh.includes(i) || pk === i) && faceIn(mini, p, i);
    const k = fresh.indexOf(i);                                // (their two cards turn one after the other, as they were turned)
    return `<i class="${face ? 'up' : 'dn'}${k >= 0 || pk === i ? ' fl' : ''}${winner.includes(i) ? ' win' : ''}${winner.includes(i) && k >= 0 ? ' glow' : ''}"${k > 0 ? ` style="--k:${k}"` : ''}>${face ? shapeSvg(face) + badge(p) : ''}</i>`;
  }).join('')}</div>`;
}
function raceScreen(sq, f, d, mini, view, locked, a, won, fresh) {
  const me = raceMe(), them = raceThem(), mine = a && a.by === me ? a : null, pk = !f && !d ? picked(me) : null;
  const up = new Set();
  if (pk != null) up.add(pk);
  if (mine && mine.reveal) mine.reveal.forEach(k => up.add(k));
  if (view) for (let k = 0; k < 9; k++) up.add(k);
  const flipped = mine && mine.reveal ? mine.reveal : [];
  const back = !f && d && d.by === me && d.reveal && !sq.owner ? d.reveal : [];
  const win = i => sq.owner === me && won(i);
  const grid = `<div class="g-mem pc-${me}${gridCls(sq, flipped, fresh && sq.owner === me, view)}">${Array.from({ length: 9 }, (_, i) => {
      const isUp = up.has(i), picking = pk === i, face = faceIn(mini, me, i);
      const cls = `mc ${isUp ? 'up' : 'down'}${picking ? ' pick' : ''}${win(i) ? ' win' : ''}${win(i) && fresh ? ' glow' : ''}${picking || flipped[1] === i ? ' flipup' : ''}${back.includes(i) ? ' flipdown' : ''}${flipped.includes(i) || back.includes(i) ? ' rv' : ''}`;
      return `<button class="${cls}" data-act="pick" data-i="${i}" aria-label="Card ${i + 1}${isUp ? ', face up' : ''}"${picking ? fxAttr(fxAt('pick', pickKey())) : ''}${locked ? ' disabled' : ''}><span class="in"><span class="bk">${BACK}</span><span class="ft">${(isUp || back.includes(i)) && face ? shapeSvg(face) + badge(me) : ''}</span></span></button>`;
    }).join('')}</div>`;
  const tp = raceSide(mini, them), n = (tp && tp.flips) || 0;
  return raceBoards(`<div class="g-memr2">${grid}</div>`, oppCards(mini, them, a, view, sq), `${n} flip${n === 1 ? '' : 's'}`, { cls: 'mrb' });
}
// The grid's own state for the stylesheet: the square's winner (`own-X`: the pair settles in the finder's color, with their
// mark), a finished square on show (`fin`: the rest of the deck steps back), and the move playing (`hit`: the pair's lift
// and burst as the chime sounds; `miss`: the two cards shake their heads, then stay up for the game's own time).
const gridCls = (sq, flipped, fresh, view) => `${sq.owner ? ` own-${sq.owner}` : ''}${view ? ' fin' : ''}${flipped.length ? (fresh ? ' hit' : ' miss') : ''}`;
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  if (mini.race) return raceScreen(sq, f, d, mini, view, locked, a, won, fresh);
  const cards = cardsOf(mini);
  const up = new Set();
  if (state.pick != null && state.pickSq === state.zoom && !f && !d) up.add(state.pick);
  if (f && f.reveal) f.reveal.forEach(k => up.add(k));
  if (view) cards.forEach((_, k) => up.add(k));           // the whole deck, once the square is won
  const flipped = f && f.reveal ? f.reveal : [];
  const back = !f && d && d.reveal && !sq.owner ? d.reveal : [];   // the two cards just seen, turning face down again
  const by = f && f.reveal ? f.by : back.length ? d.by : turn;     // whose cards are up: the move's player, else the player on the move (their ring's color)
  g = `<div class="g-mem pc-${by}${gridCls(sq, flipped, fresh, view)}">${cards.map((card, i) => {
        const isUp = up.has(i), picking = state.pick === i && state.pickSq === state.zoom && !f && !d;
        const cls = `mc ${isUp ? 'up' : 'down'}${picking ? ' pick' : ''}${won(i) ? ' win' : ''}${won(i) && fresh ? ' glow' : ''}${picking || flipped[1] === i ? ' flipup' : ''}${back.includes(i) ? ' flipdown' : ''}${flipped.includes(i) || back.includes(i) ? ' rv' : ''}`;
        // a card's face is only in the page while it is (or was just) on show
        return `<button class="${cls}" data-act="pick" data-i="${i}" aria-label="Card ${i + 1}${isUp ? ', face up' : ''}"${picking ? fxAttr(fxAt('pick', pickKey())) : ''}${locked ? ' disabled' : ''}><span class="in"><span class="bk">${BACK}</span><span class="ft">${(isUp || back.includes(i)) && card ? shapeSvg(card) + (won(i) && sq.owner ? badge(sq.owner) : '') : ''}</span></span></button>`;
      }).join('')}</div>`;
  return g;
}
export function moveText(f, who) {
  return 'No match';
}
export function sounds(f, add, won, mini, last) {
  add('flipUp', 0); add(won ? 'pair' : 'nopair', 380); return;
}
export function pickAct(el, e, act) {
  const i = Number(el.dataset.i);
  const first = state.pick != null && state.pickSq === state.zoom ? state.pick : null;
  if (state.online) {                          // the first card is turned up in the room, for both to see; two cards make the move
    if (blocked()) return;
    if (first === i) { SND.play('error'); return; }                // (a card turned up stays up: never a free look)
    if (first == null) dbPick(state.zoom, i);
    else attemptMove([first, i]);
    return;
  }
  if (first == null) { state.pick = i; state.pickSq = state.zoom; startFx('pick', pickKey()); SND.play('flipUp'); }   // the card turns up: its own event
  else if (first === i) { SND.play('error'); return; }
  else if (!playMove(state, state.zoom, [first, i], RNG, { rep: repTake(), at: Date.now() }).ok) { state.pick = null; state.pickSq = null; }
  else playFlash();
  commit();
}
// Someone else's move replayed (ui/replay.js): their first card turns up as it did for them; the second is the move.
function replayInput(act, val, r) {
  if (act !== 'pick' || !/^i=\d$/.test(val || '')) return false;
  const i = Number(val.slice(2));
  if (state.pick == null || state.pickSq !== r.sq) { state.pick = i; state.pickSq = r.sq; startFx('pick', pickKey()); SND.play('flipUp'); }
  return true;
}
const replaySynth = m => (Array.isArray(m) && m.length === 2 ? [[0, 'pick', 'i=' + m[0]], [800, 'pick', 'i=' + m[1]]] : null);
export const replay = { input: replayInput, synth: replaySynth };
// Its own controls (data-act): the page's click handler hands them here.
export const actions = { pick: pickAct };
