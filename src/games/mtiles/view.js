// Merge Tiles: the screen, the miniature, the move's words and sounds, and this phone's swipe.
// The board is an ink tray of n by n wells; a tile is a rounded block tinted by its value (cool colors of the game's
// own, mint through teal and blue to plum: never a player's red or yellow), its number in Bangers. A swipe anywhere on
// the board, or one of the four arrow buttons under it, is the move (the arrows are the move's controls: a replay
// presses the one that was used). A move (rules.js MT), all from its flash: every tile slides from where it was
// (MT.slide; the board before, the direction and each tile's way ride the flash), two that merged vanish under the new
// tile as it pops (MT.pop) while a "+N" flies to the mover's tally and the tally counts on, then the next tile appears
// (MT.spawn); a board with no swipe left wipes and is dealt afresh (MT.wipe). The tile that last appeared is ringed.
// A board each (race): the big board is the mover's, the other player's stands small beside the arrows.
// The miniature: the board with its tinted tiles over each player's points as a bar.
import { MT, mtBoard, mtKey, mtLeft, mtMs, mtSlide } from './rules.js';
import { movesPerTurn } from '../../core/tune.js';
import { SND } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { blocked } from '../../net/room.js';
import { N, app, isYou, mv, state } from '../../ui/app.js';
import { lateAt } from '../../ui/progress.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally, tok } from '../../ui/tok.js';

export const ownLine = true;
export const hold = f => (f.kind === 'again' ? 0 : null);         // (several swipes per turn: on to the next the moment one has played)
const other = p => (p === 'X' ? 'O' : 'X');
const DIR_NAME = { u: 'up', d: 'down', l: 'left', r: 'right' };
const ARROW = { u: 'M12 19V6M6 11l6-6 6 6', d: 'M12 5v13M6 13l6 6 6-6', l: 'M19 12H6M11 6l-6 6 6 6', r: 'M5 12h13M13 6l6 6-6 6' };
// A tile's tint: its step up the scale (2 is 1, 4 is 2 ... capped at the last color).
export const mtStep = v => Math.max(1, Math.min(9, Math.round(Math.log2(Math.max(2, v)))));
// ---- this phone's swipe: anywhere on a live board ----
let drag = null, hooked = false;
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (state.screen !== 'mini' || !e.target.closest || !e.target.closest('.mtboard.live')) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });
  app.addEventListener('pointerup', e => {
    const g = drag; if (!g || e.pointerId !== g.id) return;
    drag = null;
    const dx = e.clientX - g.x, dy = e.clientY - g.y, ax = Math.abs(dx), ay = Math.abs(dy);
    if (Math.max(ax, ay) < 18 || Math.min(ax, ay) > Math.max(ax, ay) * 0.7) return;   // too short, or neither way clearly
    swipe(ax > ay ? (dx > 0 ? 'r' : 'l') : dy > 0 ? 'd' : 'u');
  });
  app.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) drag = null; });
}
function swipe(dir) {
  const sq = state.squares && state.squares[state.zoom], mini = sq && sq.mini;
  if (!mini || mini.type !== 'mtiles' || state.flash || state.done || blocked() || !document.querySelector('.mtboard.live')) return;
  const turn = state.online ? state.online.me : state.turn;
  if (!mtSlide(mtBoard(mini, turn).cells, mini.n, dir).moved) { SND.play('error'); return; }   // nothing would move: no move
  attemptMove(dir);
}
const tile = (k, v, n, cls, style) => `<i class="mtt s${mtStep(v)}${v > 99 ? ' wide' : ''}${cls ? ' ' + cls : ''}" style="--c:${k % n};--r:${Math.floor(k / n)}${style || ''}"><b>${v}</b></i>`;
// The tiles of a move as it plays: each slides in from where it was; a merged pair goes as the new tile pops; then the
// next tile. `after`: the ms from which a board dealt afresh takes over (the old tiles fade then).
function playTiles(s, n) {
  const made = new Set(s.moves.filter(m => m[3]).map(m => m[1])), out = [];
  for (const [f, t, v] of s.moves) out.push(tile(t, v, n, 'sl' + (made.has(t) ? ' gone' : ''), `;--dc:${(f % n) - (t % n)};--dr:${Math.floor(f / n) - Math.floor(t / n)}`));
  for (const t of made) { const v = s.moves.find(m => m[1] === t)[2] * 2; out.push(tile(t, v, n, 'pop', `;--t:${MT.slide}ms`)); }
  if (s.sp) out.push(tile(s.sp[0], s.sp[1], n, 'spn', `;--t:${MT.slide + (s.gain ? MT.pop : 0)}ms`));
  return out.join('');
}
const restTiles = (b, n, ring) => b.cells.map((v, k) => (v ? tile(k, v, n, ring && k === b.nx ? 'nx' : '') : '')).join('');
const wells = n => Array.from({ length: n * n }, (_, k) => `<i class="mtw" style="--c:${k % n};--r:${Math.floor(k / n)}"></i>`).join('');
// A small board (the other player's in a race; the miniature's picture): an SVG of tinted blocks.
function smallBoard(cells, n, cls) {
  const c = 40 / n;
  let t = '';
  cells.forEach((v, k) => { t += `<rect class="${v ? 'tmtt s' + mtStep(v) : 'tmte'}" x="${(2 + (k % n) * c + c * 0.08).toFixed(1)}" y="${(2 + Math.floor(k / n) * c + c * 0.08).toFixed(1)}" width="${(c * 0.84).toFixed(1)}" height="${(c * 0.84).toFixed(1)}" rx="${(c * 0.2).toFixed(1)}"/>`; });
  return `<svg class="${cls}" viewBox="0 0 44 44" aria-hidden="true"><rect class="tmtb" x="1" y="1" width="42" height="42" rx="5"/>${t}</svg>`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const n = mini.n, s = a && a.mt ? a.mt : null, o = { view, locked, turn }, race = !mini.bd.S;
  const rest = !s && mini.last ? mini.last : null, by = s ? s.by : turn, key = s ? s.key : mtKey(mini, turn), b = mini.bd[key];
  const mine = !view && !locked && !s && !d, end = s ? mtMs(s) : 0, scoreAt = MT.slide + MT.pop;
  const tal = p => ptsTally(p, o, mini.target, mini.score[p], s && s.by === p && s.gain ? s.from : null, scoreAt);
  const can = mine ? new Set(['u', 'd', 'l', 'r'].filter(dir => mtSlide(b.cells, n, dir).moved)) : new Set();
  let tiles;
  if (s && s.fresh) { const at = end - MT.wipe; tiles = `<div class="mtlay old" style="--t:${at}ms">${playTiles(s, n)}</div><div class="mtlay new">${s.fresh.cells.map((v, k) => (v ? tile(k, v, n, 'spn', `;--t:${at + MT.wipe / 2}ms`) : '')).join('')}</div>`; }
  else if (s) tiles = `<div class="mtlay">${playTiles(s, n)}</div>`;
  else tiles = `<div class="mtlay">${restTiles(b, n, !d)}</div>`;
  const label = `${race ? `${key}'s board` : 'The board'}: ${Array.from({ length: n }, (_, r) => b.cells.slice(r * n, r * n + n).map(v => v || 'empty').join(' ')).join('; ')}`;
  const fly = s && s.gain ? `<b class="mtfly f${s.by}" style="--t:${MT.slide}ms" aria-hidden="true">+${s.gain}</b>` : '';
  const btn = dir => `<button class="mtarw ${dir}" data-act="move" ${mv(dir)} aria-label="Swipe ${DIR_NAME[dir]}"${can.has(dir) ? '' : ' disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ARROW[dir]}"/></svg></button>`;
  const W = p => `<b class="${p}">${N(p)}</b>`, l = s || rest, fin = race && mini.final ? mini.final.by : null;
  const moves = movesPerTurn(mini), k = mtLeft(mini, turn), left = moves > 1 && !view && !d ? `${k} swipe${k === 1 ? '' : 's'} left` : '';
  const words = !l ? '' : l.fresh ? 'No swipe left: new board!' : fin && l.by === fin && !d ? `${W(other(fin))} gets one ${moves > 1 ? 'turn' : 'swipe'} to answer` : s && s.gain ? `+${s.gain}` : '';
  const line = s ? `<p ${lateAt('mtline', l.fresh ? end - MT.wipe : MT.slide)} role="status">${words}</p>` : `<p class="mtline">${(l && (l.fresh || fin) && words) || left}</p>`;
  const opp = race ? `<div class="mtopp ${other(key)}" role="img" aria-label="${other(key)}'s board">${tok(other(key), 'mtot')}${smallBoard(mini.bd[other(key)].cells, n, 'mtos')}</div>` : '';
  return `<div class="g-mt pc-${by}${race ? ' race' : ''}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="mtbox"><div class="mtboard${s ? ' play' : ''}${mine ? ' live' : ''}" style="--n:${n};--sl:${MT.slide}ms;--pp:${MT.pop}ms;--sp:${MT.spawn}ms;--wp:${MT.wipe}ms" role="img" aria-label="${label}"><div class="mtin">${wells(n)}${tiles}</div></div>${fly}</div><div class="mtpad">${btn('l')}${btn('u')}${btn('d')}${btn('r')}${opp}</div>${line}</div>`;
}
// The miniature: the board (a board each: both, side by side) with its tinted tiles, over each player's points.
export function miniature(mini, final) {
  const n = mini.n, race = !mini.bd.S;
  const art = race ? `<span class="tmtr">${smallBoard(mini.bd.X.cells, n, 'tmts')}${smallBoard(mini.bd.O.cells, n, 'tmts')}</span>` : smallBoard(mini.bd.S.cells, n, 'tmts');
  return thumbArt(art, barRows(mini.score, mini.target), 'tmtw0 col' + (race ? ' race' : ''), `Merge Tiles: X ${mini.score.X} points, O ${mini.score.O}, of ${mini.target}`);
}
// The line under the game's name while a turn of several swipes goes on (ui/mini.js heldSub; the line under the board counts them).
export function heldSub(mini, turn, f, a) { return f ? '' : isYou(turn) ? `<b class="${turn}">Your</b> turn` : `<b class="${turn}">${N(turn)}</b>'s turn`; }
export function moveText(f, who) { const s = f.mt; return s ? `${who} swiped ${DIR_NAME[s.dir] || ''}${s.gain ? ` and scored ${s.gain}` : ''}` : `${who} ran out of time`; }
// The slide's whoosh, a pop for each tile made (higher for a bigger one) and its points' chime, the new tile's tick.
export function sounds(f, add, won, mini, last) {
  const s = f.mt; if (!s) return;
  add('mtSlide', 0);
  s.moves.filter(m => m[3]).forEach((m, i) => add('mtMerge', MT.slide + i * 40, Math.min(1.8, 0.8 + mtStep(m[2] * 2) * 0.12)));
  if (s.sp) add('mtNew', MT.slide + (s.gain ? MT.pop : 0));
  if (s.fresh) add('mtWipe', mtMs(s) - MT.wipe);
}
