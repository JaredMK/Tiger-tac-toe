// Maze Paint: the screen, the miniature, the move's words and sounds, and this phone's rolls.
// The maze is a chunky grid: ink walls, a cream floor, the paint in the players' colours (a cell painted over is dry
// and carries a dot: it stays). A roll is a swipe anywhere on the game (its longer way decides: up, right, down or
// left), an arrow key, or one of the four arrow buttons under the maze (an arrow whose way is walled is greyed); the
// roll is the move itself, so there is no draft and nothing is sent but the way. A move plays from the move, for
// everyone (rules.js MPT): the ball rolls a cell every MPT.cell ms and squashes against what stops it, each cell it
// crosses filling with wet paint as it passes (the cells' --t), the counts and the share bar following as it stops.
// Shared: one maze, under a bar of who holds how much with a tick at the half line. Race: the maze of whoever is on
// the move, large, over a strip with both mazes small (public alone).
// The miniature: the maze with its paint (both mazes side by side in a race) over each player's count as a bar.
import { DIRS, MPT, WAYS, mpBoard, mpCfg, mpGoal, mpOpen, mpRoll, mpRollMs } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { N, app, menuOpen, state } from '../../ui/app.js';
import { lateAt } from '../../ui/progress.js';
import { runInputAt } from '../../ui/runner.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally, tok } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // a roll is the move: it plays from the flash
const SWIPE = 16;                                                  // px a swipe must travel
const KEYS = { ArrowUp: 'n', ArrowRight: 'e', ArrowDown: 's', ArrowLeft: 'w', w: 'n', d: 'e', s: 's', a: 'w' };
const NAMES = { n: 'up', e: 'right', s: 'down', w: 'left' };
const other = p => (p === 'X' ? 'O' : 'X');
let live = null;                                                   // the square this phone may roll in now: { sq, p }
let hooked = false, drag = null;
const cur = () => { const sq = state.squares && state.squares[state.zoom], mini = sq && sq.mini; return live && mini && mini.type === 'mpaint' && state.screen === 'mini' && live.sq === state.zoom && live.p === state.turn && !state.flash && !state.done && !blocked() ? mini : null; };
function go(d) {
  const mini = cur(); if (!mini || !DIRS[d]) return false;
  if (mpRoll(mpBoard(mini, live.p), mini.w, mini.h, mini.at[live.p], d).length < 2) { SND.play('mpBonk'); haptic('tap'); return false; }   // a wall right there: a knock, no move
  ownPress(); attemptMove(d);
  return true;
}
export const actions = { 'mp-go': b => { go(b.dataset.d); } };
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    drag = null;
    if (state.screen !== 'mini' || !e.target.closest || !runInputAt(e.target) || !e.target.closest('.g-mp') || e.target.closest('button') || !cur()) return;
    drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY };
  }, { passive: true });
  const up = e => {
    const d = drag; if (!d || e.pointerId !== d.id) return; drag = null;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE) return;
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'e' : 'w') : dy > 0 ? 's' : 'n');
  };
  app.addEventListener('pointerup', up);
  app.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) drag = null; });
  if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('keydown', e => {   // a keyboard, where there is one
    if (menuOpen || e.metaKey || e.ctrlKey || e.altKey || e.repeat || !KEYS[e.key] || !cur()) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    e.preventDefault(); go(KEYS[e.key]);
  });
}
const cls = ch => (ch === '#' ? 'wl' : ch === '.' ? 'fl' : `pt ${ch.toUpperCase()}${ch === 'x' || ch === 'o' ? ' dry' : ''}`);
// A small picture of a maze: walls, floor, paint, the balls on it (`balls`: [[cell, player]]).
function mazeSvg(g, w, h, balls) {
  let out = '';
  for (let i = 0; i < g.length; i++) {
    const ch = g[i], x = i % w, y = Math.floor(i / w);
    if (ch === '#') { out += `<rect class="tmpl" x="${x + 0.06}" y="${y + 0.06}" width=".88" height=".88" rx=".2"/>`; continue; }
    if (ch !== '.') out += `<rect class="tmpp ${ch.toUpperCase()}" x="${x - 0.02}" y="${y - 0.02}" width="1.04" height="1.04"/>`;
  }
  for (const [at, p] of balls || []) out += `<circle class="tmpk ${p}" cx="${(at % w) + 0.5}" cy="${Math.floor(at / w) + 0.5}" r=".34"/>`;
  return `<svg class="tmp" viewBox="-.3 -.3 ${w + 0.6} ${h + 0.6}"><rect class="tmpb" x="-.22" y="-.22" width="${w + 0.44}" height="${h + 0.44}" rx=".5"/><rect class="tmpf" x="0" y="0" width="${w}" height="${h}" rx=".25"/>${out}</svg>`;
}
const ARROW = { n: 'M12 5.500L5 13.500h4.500v5h5v-5H19z', e: 'M18.500 12L10.500 5v4.500h-5v5h5V19z', s: 'M12 18.500L19 10.500h-4.500v-5h-5v5H5z', w: 'M5.500 12L13.500 19v-4.500h5v-5h-5V5z' };
const words = s => { const got = s.to - s.from, took = s.ofrom - s.oto; return got <= 0 ? 'Nothing new' : took > 0 ? `+${got} · ${took} painted over` : `+${got}`; };
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = mpCfg(mini), s = a && a.mp ? a.mp : null, o = { view, locked, turn }, race = mini.boards === 'race';
  const by = s ? s.by : view && sq.owner ? sq.owner : turn, mine = !view && !locked && !s && !d;
  live = mine ? { sq: state.zoom, p: turn } : live && live.sq === state.zoom ? null : live;
  const w = mini.w, h = mini.h, board = mpBoard(mini, by), end = s ? mpRollMs(s) - MPT.thunk : 0;
  const tal = p => { const mover = s && s.by === p, moved = s && !race && !mover; return ptsTally(p, o, mpGoal(mini, p), mini.n[p], mover ? s.from : moved ? s.ofrom : null, end); };
  // the maze: each cell as it was before the move, the ones the roll paints taking their new coat as the ball passes
  const at = new Map(); if (s) s.path.forEach((q, i) => at.set(q, i));
  let cells = '';
  for (let i = 0; i < board.length; i++) {
    const now = board[i], k = at.has(i) ? at.get(i) : -1, was = k >= 0 ? s.was[k] : now;
    cells += k >= 0 && was !== now ? `<i class="mpc ${cls(was)} new n${now.toUpperCase()}${now === 'x' || now === 'o' ? ' ndry' : ''}" style="--t:${k * MPT.cell}ms"></i>` : `<i class="mpc ${cls(now)}"></i>`;
  }
  const ball = (p, top) => {
    const pos = mini.at[p], moving = s && s.by === p, same = !race && mini.at.X === mini.at.O;
    const st = `--mc:${pos % w};--mr:${Math.floor(pos / w)}` + (moving ? `;--mdx:${(s.path[0] % w) - (pos % w)};--mdy:${Math.floor(s.path[0] / w) - Math.floor(pos / w)};--ms:${end}ms` : '');
    return `<i class="mpball ${p}${moving ? ' roll ' + (s.d === 'e' || s.d === 'w' ? 'hz' : 'vt') : ''}${same ? ' both' : ''}${top ? ' top' : ''}" style="${st}"><i></i></i>`;
  };
  const balls = race ? ball(by, true) : ball(other(by), false) + ball(by, true);
  const open = mpOpen(board), label = race ? `${N(by)}'s maze: ${mini.n[by]} of ${open} painted` : `The maze: X ${mini.n.X}, O ${mini.n.O} of ${open}`;
  const maze = `<div class="mpmaze${s ? ' play' : ''}${mine ? ' live' : ''}" style="--mw:${w};--mh:${h};--mcell:${MPT.cell}ms;--mth:${MPT.thunk}ms" role="img" aria-label="${label}"><div class="mpgrid">${cells}</div>${balls}</div>`;
  // over the maze: the share bar with its half line (shared), or both mazes small (a race)
  let top;
  if (race) top = `<div class="mpboth">${['X', 'O'].map(p => `<div class="mpsm ${p}${p === by ? ' on' : ''}">${tok(p)}${mazeSvg(mini.mz[p], w, h, [[mini.at[p], p]])}</div>`).join('')}</div>`;
  else {
    const pc = (n) => (100 * n / open).toFixed(2) + '%';
    const seg = p => { const was = s ? (s.by === p ? s.from : s.ofrom) : mini.n[p]; return `<i class="mpsh ${p}${s && was !== mini.n[p] ? ' mv' : ''}" style="--mto:${pc(mini.n[p])};--mfrom:${pc(was)};--t:${end}ms"></i>`; };
    top = `<div class="mpshare" aria-hidden="true">${seg('X')}${seg('O')}<b class="mphalf"></b></div>`;
  }
  const fin = mini.final && !s ? `<b class="${mini.final.by}">${N(mini.final.by)}</b> done in ${mini.final.k} rolls` : '';
  const txt = s ? words(s) : fin, line = s ? `<p ${lateAt('mpline', end)} role="status">${txt}</p>` : `<p class="mpline">${txt}</p>`;
  const left = s ? s.left : mini.run && mini.run.by === by ? mini.run.left : c.rolls, shown = s && s.left === 0 ? 0 : left;
  let pips = ''; for (let i = 0; i < c.rolls; i++) pips += `<i class="${i < shown ? 'on' : ''}"></i>`;
  const ways = mine ? WAYS.filter(dd => mpRoll(board, w, h, mini.at[by], dd).length > 1) : [];
  const btn = dd => `<button class="mpar ${dd}${mine && !ways.includes(dd) ? ' no' : ''}" data-act="mp-go" data-d="${dd}"${ways.includes(dd) ? '' : ' disabled'} aria-label="Roll ${NAMES[dd]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ARROW[dd]}"/></svg></button>`;
  const ctl = `<div class="mpctl">${btn('w')}${btn('n')}<span class="mprolls" role="img" aria-label="${shown} of ${c.rolls} rolls left" style="--k:${c.rolls}">${pips}</span>${btn('s')}${btn('e')}</div>`;
  return `<div class="g-mp pc-${by}${race ? ' race' : ''}"><div class="ctals">${tal('X')}${tal('O')}</div>${top}<div class="mpwrap">${maze}</div>${line}${ctl}</div>`;
}
// The title bar's line while the turn is held to the square (ui/mini.js heldSub): the rolls the turn has left.
export function heldSub(mini, turn, f, a) { return f || !mini.run ? '' : `<b class="${turn}">${N(turn)}</b>: ${mini.run.left} roll${mini.run.left === 1 ? '' : 's'} left`; }
// The miniature: the maze with its paint and balls (a race: both mazes side by side), over each player's count as a bar.
export function miniature(mini, final) {
  const race = mini.boards === 'race', w = mini.w, h = mini.h;
  const art = race ? `<div class="tmp2">${mazeSvg(mini.mz.X, w, h, [[mini.at.X, 'X']])}${mazeSvg(mini.mz.O, w, h, [[mini.at.O, 'O']])}</div>` : mazeSvg(mini.mz.S, w, h, [[mini.at.X, 'X'], [mini.at.O, 'O']]);
  const gx = mpGoal(mini, 'X'), go = mpGoal(mini, 'O'), goal = Math.max(gx, go);
  return thumbArt(art, barRows({ X: mini.n.X * goal / gx, O: mini.n.O * goal / go }, goal), `tmpw col${race ? ' race' : ''}`, `Maze Paint: X ${mini.n.X} of ${gx}, O ${mini.n.O} of ${go}`);
}
export function moveText(f, who) { const s = f.mp; if (!s) return `${who} rolled`; const got = s.to - s.from; return got > 0 ? `${who} painted ${got}` : `${who} rolled`; }
// The roll's rumble (faster for a short one), a tick for each cell that takes paint, climbing, and the thunk as it stops.
export function sounds(f, add, won, mini, last) {
  const s = f.mp; if (!s) return;
  add('mpRoll', 0, Math.max(0.8, 1.5 - s.path.length * 0.09));
  let n = 0;
  s.path.forEach((q, i) => { if (s.was[i] === '.' || (s.ofrom > s.oto && s.was[i] === other(s.by))) { add('mpTick', i * MPT.cell, 1 + Math.min(n, 9) * 0.07); n++; } });
  add('mpThunk', mpRollMs(s) - MPT.thunk);
}
