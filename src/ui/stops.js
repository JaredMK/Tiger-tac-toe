// A stop counts from the tap (December 2026). In a game whose move is a few timed stops (Bullseye, Darts Cricket, Target
// Practice, Long Shot, Key Drop, Bowling, King of the Ring), once the first is made the player is held to the square until the move goes in
// (stopPinned: net/room.js pinned), and the stops made are kept on the device, so the menu, another match or a reload never
// gives a fresh try: back in the match the square opens again as it was left (stopSq: ui/render.js).
// The last few matches' stops: { match id: { type, at: the turn it belongs to, sq, v: the game's own values } }; an entry
// counts for nothing once its turn has moved on. Practice never leaves its square: nothing is kept there.
import { app, state } from './app.js';
import { KEY } from './config.js';
import { cpuTurn } from './turns.js';

const KEEP = 12;
let all = null;
function kept() {
  if (!all) { try { all = JSON.parse(localStorage.getItem(KEY + '.stops') || '{}'); } catch (e) { /* none kept */ } if (!all || typeof all !== 'object') all = {}; }
  return all;
}
const turnAt = (sq, mini, p) => `${state.moves || 0}:${sq}:${JSON.stringify(mini.n || 0)}:${p}`;
// The attempt a view's own notes belong to: the match, the turn, the square and the attempt's number.
export const stopKey = (sq, mini, p) => `${state.id || ''}:${turnAt(sq, mini, p)}`;
// The stops made so far in the open square (v: numbers alone).
export function keepStop(v) {
  const q = state.squares && state.squares[state.zoom];
  if (state.practice || !state.id || !q) return;
  const o = kept();
  delete o[state.id]; o[state.id] = { type: q.mini.type, at: turnAt(state.zoom, q.mini, state.turn), sq: state.zoom, v };
  for (const k of Object.keys(o).slice(0, -KEEP)) delete o[k];
  try { localStorage.setItem(KEY + '.stops', JSON.stringify(o)); } catch (e) { /* no storage: this visit's alone */ }
  const b = app && app.querySelector ? app.querySelector('main.mini .back') : null; if (b) b.disabled = true;   // (the Board button greys at once, in place: these games do not redraw at a stop)
}
function now() {
  const h = state.id && !state.practice && !state.winner && !state.sc && !state.flash ? kept()[state.id] : null, q = h && state.squares && state.squares[h.sq];
  return q && !q.owner && q.mini && q.mini.type === h.type && h.v && h.at === turnAt(h.sq, q.mini, state.turn) ? h : null;
}
// The stops already made this turn in square `sq`, or null.
export function stopsIn(sq) { const h = now(); return h && h.sq === sq ? h.v : null; }
// Find the Pair's first card, turned up (state.pick: on the state itself, and online on the record), holds the player the same way.
const cardUp = () => { const q = state.pick != null && !state.practice && !state.winner && !state.sc && !state.flash && !cpuTurn() && (!state.online || state.turn === state.online.me) && state.squares && state.squares[state.pickSq]; return q && !q.owner && q.mini && q.mini.type === 'memory' ? state.pickSq : null; };
export function stopSq() { if (state.done || state.spot) return null; const h = now(); return h ? h.sq : cardUp(); }
export const stopPinned = () => state.screen === 'mini' && state.zoom != null && (stopsIn(state.zoom) != null || cardUp() === state.zoom);
