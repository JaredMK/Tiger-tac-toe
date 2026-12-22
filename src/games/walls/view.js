// Wall Race: the screen, the miniature, the move's words and sounds.
// The board is a grid of squares with a gap between them for the walls. X's far side is the top (a band in X's colour
// there), O's the bottom. On your turn the squares your pawn can step to carry a dot (a button each), and, while you
// have walls, every gap between two squares is a button. A wall is a draft (December 2026, Jared: one tap placed it, at
// a place hard to foresee): a tap on a gap shows the wall it would make as a ghost in the mover's colour, two squares long
// over that gap and the next one along (back the other way where that will not fit); a tap on the same gap again, or
// Slide, moves it to the other wall covering that gap; Cancel drops it; Place wall sends it. A step is a draft too
// (December 2026, Jared: confirm as in Hex): a tap on a dotted square shows the pawn there as a ghost, a tap on it again
// takes it back, another square or a gap replaces it, Move sends it.
// A gap where no wall may go is not a button. A step: the pawn slides (WALLS.step); a wall drops in (WALLS.wall).
// Pawns may share a square, side by side.
import { WALLS, wallFits, wallGoal, wallSteps } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { mv, state } from '../../ui/app.js';
import { render } from '../../ui/render.js';
import { arcTally } from '../../ui/progress.js';
import { markSvgG } from '../../ui/thumbs.js';
import { tok } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is the step or the wall: shown from the flash
// This phone's move being made: a wall { sq, p, key (the board it was drawn on), o, r, c (the gap tapped), k (its wall's start) }
// or a step { sq, p, key, step: [r, c] }.
let draft = null;
const boardKey = m => JSON.stringify([m.at, m.walls, m.left]);
// The walls that cover a gap, the one running on first: [o, r, c] each, only those that may go down.
export function gapWalls(mini, o, r, c) {
  const n = mini.n, ks = o === 'h' ? [c, c - 1] : [r, r - 1], out = [];
  for (const k of ks) { if (k < 0 || k > n - 2) continue; const w = o === 'h' ? ['h', r, k] : ['v', k, c]; if (wallFits(mini, ...w)) out.push(w); }
  return out;
}
const draftFor = (sq, p, mini) => (draft && draft.sq === sq && draft.p === p && draft.key === boardKey(mini) && (draft.step || mini.left[p] > 0) ? draft : null);
const draftWall = dr => (dr.o === 'h' ? ['h', dr.r, dr.k] : ['v', dr.k, dr.c]);
const live = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'walls' && !state.flash && !state.done && !blocked() ? m : null; };
function gapAct(el) {
  const m = live(); if (!m) return;
  const p = state.turn, o = el.dataset.o === 'v' ? 'v' : 'h', r = Number(el.dataset.r), c = Number(el.dataset.c);
  const ws = gapWalls(m, o, r, c); if (!ws.length) return;
  const dr = draftFor(state.zoom, p, m), ks = ws.map(w => (o === 'h' ? w[2] : w[1]));
  let k = ks[0];
  if (dr && !dr.step && dr.o === o && dr.r === r && dr.c === c) { if (ks.length < 2) return; k = ks[(ks.indexOf(dr.k) + 1) % ks.length]; }   // the same gap again: the other wall over it
  draft = { sq: state.zoom, p, key: boardKey(m), o, r, c, k }; SND.play('wlStep', { rate: 1.4 }); haptic('tap'); render();
}
function stepAct(el) {
  const m = live(); if (!m) return;
  const p = state.turn, r = Number(el.dataset.r), c = Number(el.dataset.c);
  if (!wallSteps(m, p).some(q => q[0] === r && q[1] === c)) return;
  const dr = draftFor(state.zoom, p, m);
  if (dr && dr.step && dr.step[0] === r && dr.step[1] === c) { draft = null; SND.play('wlStep', { rate: 0.8 }); haptic('tap'); render(); return; }   // taken back
  draft = { sq: state.zoom, p, key: boardKey(m), step: [r, c] }; SND.play('wlStep', { rate: 1.2 }); haptic('tap'); render();
}
function slideAct() {
  const m = live(), dr = m && draftFor(state.zoom, state.turn, m); if (!dr || dr.step) return;
  const ks = gapWalls(m, dr.o, dr.r, dr.c).map(w => (dr.o === 'h' ? w[2] : w[1])); if (ks.length < 2) return;
  dr.k = ks[(ks.indexOf(dr.k) + 1) % ks.length]; SND.play('wlStep', { rate: 1.4 }); haptic('tap'); render();
}
function cancelAct() { if (!draft) return; draft = null; SND.play('wlStep', { rate: 0.8 }); render(); }
function placeAct() {
  const m = live(), dr = m && draftFor(state.zoom, state.turn, m); if (!dr) return;
  if (dr.step) { const [r, c] = dr.step; draft = null; if (wallSteps(m, state.turn).some(q => q[0] === r && q[1] === c)) attemptMove({ s: [r, c] }); return; }
  const w = draftWall(dr); draft = null;
  if (wallFits(m, ...w)) attemptMove({ w });
}
export const actions = { 'wl-step': el => { ownPress(); stepAct(el); }, 'wl-gap': el => { ownPress(); gapAct(el); }, 'wl-slide': () => { ownPress(); slideAct(); }, 'wl-cancel': () => { ownPress(); cancelAct(); }, 'wl-place': () => { ownPress(); placeAct(); } };
const SLIDE = o => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${o === 'h' ? '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>' : '<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>'}</svg>`;
const wallPips = (p, n, total) => `<span class="wlpips" aria-label="${n} walls left">${Array.from({ length: total }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span>`;
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const n = mini.n, s = a && a.wr ? a.wr : null, o = { view, locked, turn }, live = !view && !locked;
  const total = Math.max(mini.left.X + mini.walls.length, mini.left.O + mini.walls.length, 1), each = Math.max(mini.left.X, mini.left.O, Math.ceil(mini.walls.length / 2) + Math.min(mini.left.X, mini.left.O));
  const tal = p => arcTally(p, o, wallPips(p, mini.left[p], Math.min(6, Math.max(each, mini.left[p]))));
  const steps = live ? wallSteps(mini, turn) : [], canWall = live && mini.left[turn] > 0, dr = live ? draftFor(state.zoom, turn, mini) : null, ds = dr && dr.step;
  let out = '';
  const gp = (r, c) => `grid-row:${r};grid-column:${c}`;
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const who = ['X', 'O'].filter(p => mini.at[p][0] === r && mini.at[p][1] === c), step = steps.some(q => q[0] === r && q[1] === c);
    const pend = ds && ds[0] === r && ds[1] === c;
    const toks = who.map(p => { const moved = s && !s.wall && a.by === p; return `<i class="wlmv${moved ? ' slide' : ''}"${moved ? ` style="--dx:${s.from[1] - c};--dy:${s.from[0] - r}"` : ''}>${tok(p)}</i>`; }).join('');
    const cls = `wlc${r === 0 ? ' gx' : ''}${r === n - 1 ? ' go' : ''}${who.length > 1 ? ' two' : ''}`;
    out += step ? `<button class="${cls} way ${turn}${pend ? ' pend' : ''}" style="${gp(2 * r + 1, 2 * c + 1)}" data-act="wl-step" data-r="${r}" data-c="${c}" aria-label="Step to row ${r + 1}, column ${c + 1}${pend ? ': tap again to take it back' : ''}">${toks}${pend ? `<i class="wlmv wlghost">${tok(turn)}</i>` : '<i class="wldot"></i>'}</button>` : `<div class="${cls}" style="${gp(2 * r + 1, 2 * c + 1)}">${toks}</div>`;
  }
  // the gaps: a wall goes down from the gap tapped (on along the row or down the column; at the last one, back)
  if (canWall) {
    const gap = (o2, r, c, row, col, label) => { if (!gapWalls(mini, o2, r, c).length) return; const on = dr && !ds && dr.o === o2 && dr.r === r && dr.c === c; out += `<button class="wlg ${o2} ${turn}${on ? ' on' : ''}" style="${gp(row, col)}" data-act="wl-gap" data-o="${o2}" data-r="${r}" data-c="${c}" aria-label="${label}${on ? ': tap again to slide it' : ''}"></button>`; };
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n; c++) gap('h', r, c, 2 * r + 2, 2 * c + 1, `Wall under row ${r + 1}, column ${c + 1}`);
    for (let r = 0; r < n; r++) for (let c = 0; c < n - 1; c++) gap('v', r, c, 2 * r + 1, 2 * c + 2, `Wall right of row ${r + 1}, column ${c + 1}`);
  }
  const ghost = dr && !ds ? draftWall(dr) : null;
  if (ghost) out += `<i class="wlw ghost ${ghost[0]} ${turn}" style="${ghost[0] === 'h' ? `grid-row:${2 * ghost[1] + 2};grid-column:${2 * ghost[2] + 1} / span 3` : `grid-column:${2 * ghost[2] + 2};grid-row:${2 * ghost[1] + 1} / span 3`}"></i>`;
  for (const [o2, r, c] of mini.walls) { const fresh1 = s && s.wall && s.wall[0] === o2 && s.wall[1] === r && s.wall[2] === c; out += `<i class="wlw ${o2}${fresh1 ? ' new' : ''}" style="${o2 === 'h' ? `grid-row:${2 * r + 2};grid-column:${2 * c + 1} / span 3` : `grid-column:${2 * c + 2};grid-row:${2 * r + 1} / span 3`}"></i>`; }
  const line = `<p class="wlline"></p>`;
  // the controls: their room always kept; on the mover's own turn, live while a step or a wall is drafted
  const two = dr && !ds && gapWalls(mini, dr.o, dr.r, dr.c).length > 1, off = d => (d ? '' : ' disabled');
  const go = ds ? 'Move' : dr ? 'Place wall' : canWall ? 'Place' : 'Move';
  const ctl = live ? `<div class="wlctl"><button class="wlbt" data-act="wl-cancel"${off(dr)} aria-label="Cancel">Cancel</button><button class="wlbt sl" data-act="wl-slide"${off(two)} aria-label="Slide the wall">${SLIDE(dr && !ds ? dr.o : 'h')}</button><button class="wlbt go ${turn}" data-act="wl-place"${off(dr)}>${go}</button></div>` : `<div class="wlctl"></div>`;
  return `<div class="g-wl pc-${s ? a.by : turn}" style="--ts:${WALLS.step}ms;--tw:${WALLS.wall}ms"><div class="ctals">${tal('X')}${tal('O')}</div><div class="wlbox"><div class="wlgrid" style="--n:${n}">${out}</div></div>${line}${ctl}</div>`;
}
// Both players started with the same stock. Placed walls stay on the board and leave empty slots in the side racks.
function wallRack(p, left, stock) {
  const colour = p === 'X' ? 'var(--x)' : 'var(--o)', step = Math.min(9, 42 / stock);
  const rack = Array.from({ length: stock }, (_, i) => `<rect x="-5.3" y="${(8 + i * step).toFixed(1)}" width="10.6" height="5.5" rx="1.5" fill="${i < left ? colour : 'none'}" opacity="${i < left ? 1 : 0.35}"/>`).join('');
  return `<g transform="translate(${p === 'X' ? -8 : 68} ${((52 - step * stock) / 2).toFixed(1)})" stroke="var(--ink)" stroke-width="1.25"><g stroke="${colour}">${markSvgG(p, 3.6)}</g>${rack}</g>`;
}
export function miniature(mini, final) {
  const n = mini.n, u = 60 / n; let out = `<rect class="twlb" x="1" y="1" width="58" height="58" rx="5"/><rect class="twlx" x="3" y="3" width="54" height="${(u * 0.3).toFixed(1)}"/><rect class="twlo" x="3" y="${(57 - u * 0.3).toFixed(1)}" width="54" height="${(u * 0.3).toFixed(1)}"/>`;
  for (let k = 1; k < n; k++) out += `<path class="twll" d="M${(k * u).toFixed(1)} 3V57M3 ${(k * u).toFixed(1)}H57"/>`;
  for (const [o, r, c] of mini.walls) out += o === 'h' ? `<path class="twlw" d="M${(c * u + 2).toFixed(1)} ${((r + 1) * u).toFixed(1)}H${((c + 2) * u - 2).toFixed(1)}"/>` : `<path class="twlw" d="M${((c + 1) * u).toFixed(1)} ${(r * u + 2).toFixed(1)}V${((r + 2) * u - 2).toFixed(1)}"/>`;
  const same = mini.at.X[0] === mini.at.O[0] && mini.at.X[1] === mini.at.O[1];
  for (const p of ['X', 'O']) out += `<circle class="twlp ${p}" cx="${((mini.at[p][1] + 0.5) * u + (same ? (p === 'X' ? -u * 0.18 : u * 0.18) : 0)).toFixed(1)}" cy="${((mini.at[p][0] + 0.5) * u).toFixed(1)}" r="${(u * 0.3).toFixed(1)}"/>`;
  const stock = (mini.left.X + mini.left.O + mini.walls.length) / 2;
  if (stock) for (const p of ['X', 'O']) out += wallRack(p, mini.left[p], stock);
  return `<div class="twl"${stock ? ' style="width:90cqw"' : ''} aria-label="Wall Race: X ${mini.at.X[0] - wallGoal(n, 'X')} rows from home, O ${wallGoal(n, 'O') - mini.at.O[0]}. Walls left: X ${mini.left.X}, O ${mini.left.O}"><svg viewBox="${stock ? '-15 0 90 60' : '0 0 60 60'}" aria-hidden="true">${out}</svg></div>`;
}
export function moveText(f, who) { const l = f.wr; return l && l.wall ? `${who} placed a wall` : `${who} stepped`; }
// A step's tap as the pawn lands; a wall's block dropping in.
export function sounds(f, add, won, mini, last) { const l = f.wr; if (!l) return; if (l.wall) add('wlWall', WALLS.wall * 0.6); else add('wlStep', WALLS.step); }
