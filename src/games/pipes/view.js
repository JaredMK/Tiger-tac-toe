// Water Works: the screen, the miniature, the move's words and sounds, and this phone's pipe in the making.
// The grid under the tap, a garden under each bottom corner (X's at the left, O's at the right: a bed with a sprout
// that flowers once watered, its owner's token on it). A pipe is drawn from its cell's middle out to each open side;
// one with water in it is blue. The turn is a draft, sent only with Lay: the pipe in hand is on show in the tray; a
// tap on a cell where it may go stands it there as a ghost, a tap on the same cell turns it to the next way round it
// may lie there, another cell moves it. The lay plays from its flash: the pipe drops in (PIPET.lay), the water runs
// on through every pipe it newly reaches, a cell at a time (flow), and a watered garden flowers.
import { PIPET, PIPE_PASS, PIPE_ROT, pipeAt, pipeFlowMs, pipeGarden, pipeMoves, pipeNeed, pipeTap, pipeWet } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, mv, state } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { markSvgG } from '../../ui/thumbs.js';
import { tok } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: (m) => (m === PIPE_PASS ? null : []) };   // a lay plays from its flash; a swap presses its button
const ARM = { 1: 'M20 20V0', 2: 'M20 20H40', 4: 'M20 20V40', 8: 'M20 20H0' };
const pipeSvg = (m, cls) => `<svg class="wwpp${cls ? ' ' + cls : ''}" viewBox="0 0 40 40" aria-hidden="true">${m ? `<path class="o" d="${[1, 2, 4, 8].filter(b => m & b).map(b => ARM[b]).join('')}"/><path class="i" d="${[1, 2, 4, 8].filter(b => m & b).map(b => ARM[b]).join('')}"/><circle class="j" cx="20" cy="20" r="5.500"/>` : ''}</svg>`;
let draft = null;                                                   // { sq, key, c, m }
const keyOf = m => m.cells + ':' + m.offer;
const draftFor = (sq, mini) => (draft && draft.sq === sq && draft.key === keyOf(mini) ? draft : null);
const live = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'pipes' && !state.flash && !state.done && !blocked() ? m : null; };
function cellAct(el) {
  const m = live(); if (!m) return;
  const c = Number(el.dataset.c), ways = pipeMoves(m, state.turn).filter(x => x.c === c).map(x => x.m); if (!ways.length) return;
  const dr = draftFor(state.zoom, m);
  const next = dr && dr.c === c ? ways[(ways.indexOf(dr.m) + 1) % ways.length] : dr && ways.includes(dr.m) ? dr.m : ways[0];
  draft = { sq: state.zoom, key: keyOf(m), c, m: next }; SND.play('wwpTurn'); haptic('tap'); render();
}
function goAct() { const m = live(), dr = m && draftFor(state.zoom, m); if (!dr) return; const move = { c: dr.c, m: dr.m }; draft = null; attemptMove(move); }
function undoAct() { if (!draft) return; draft = null; SND.play('wwpTurn', { rate: 0.8 }); render(); }
export const actions = { 'wwp-cell': el => { ownPress(); cellAct(el); }, 'wwp-go': () => { ownPress(); goAct(); }, 'wwp-undo': () => { ownPress(); undoAct(); } };
const SHAPE = { I: 'a straight pipe', L: 'a bend', T: 'a three-way pipe' };
const garden = (p, wet, t) => `<div class="wwpgar ${p}${wet ? ' wet' : ''}"${t != null ? ` style="--t:${Math.round(t)}ms"` : ''} role="img" aria-label="${NT(p)}'s garden${wet ? ': watered' : ''}">${tok(p)}<svg viewBox="0 0 40 24" aria-hidden="true"><path class="bed" d="M2 22q18-12 36 0z"/><path class="stem" d="M20 18V8"/><path class="leaf" d="M20 13q-6-1-7-6 6 0 7 6zM20 11q6-1 7-6-6 0-7 6z"/><circle class="bloom" cx="20" cy="6" r="4.500"/></svg></div>`;
const need = (mini, p) => { const v = pipeNeed(mini, p); return v === Infinity ? '–' : String(v); };
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const s = a && a.pw && !a.pw.pass ? a.pw : null, pass = a && a.pw && a.pw.pass ? a.pw : null, o = { view, locked, turn }, { w, h } = mini, by = a && a.pw ? a.by : turn;
  const open = !view && !locked && !a && !d, moves = open ? pipeMoves(mini, turn) : [], dr = open ? draftFor(state.zoom, mini) : null;
  const now = pipeWet(mini, mini.cells, true), before = s ? pipeWet(mini, s.was) : now.wet, base = s ? now.dist[s.c] : 0, T = PIPET.lay;
  const flowAt = i => (s && now.wet[i] && !before[i] ? T + Math.max(0, now.dist[i] - base) * PIPET.flow : null), end = s ? T + pipeFlowMs(a) : 0;
  const tal = p => arcTally(p, o, `<span class="wwpneed" aria-label="${need(mini, p)} pipes to go"><b>${need(mini, p)}</b> to go</span>`);
  const cells = Array.from({ length: w * h }, (_, i) => {
    const m = pipeAt(mini, i), wet = now.wet[i], fl = flowAt(i), fresh1 = s && s.c === i, ghost = dr && dr.c === i, can = moves.some(x => x.c === i), at = `row ${Math.floor(i / w) + 1}, column ${i % w + 1}`;
    const pipe = ghost ? pipeSvg(dr.m, 'ghost ' + turn) : pipeSvg(m, (wet ? (fl != null ? 'flow' : 'wet') : 'dry') + (fresh1 ? ' new' : ''));
    const st = fl != null || fresh1 ? ` style="--t:${Math.round(fl != null ? fl : 0)}ms;--lay:${T}ms"` : '';
    return can ? `<button class="wwpc way ${turn}${ghost ? ' pend' : ''}" data-act="wwp-cell" data-c="${i}" aria-label="${ghost ? 'Turn the pipe at' : 'Lay the pipe at'} ${at}"${st}>${pipe}</button>` : `<div class="wwpc${i === pipeTap(mini) ? ' src' : ''}"${st} role="img" aria-label="${at}: ${m ? (wet ? 'a pipe with water' : 'a dry pipe') : 'empty'}">${pipe}</div>`;
  }).join('');
  const watered = p => { const gi = pipeGarden(mini, p); return now.wet[gi] && !!(pipeAt(mini, gi) & 4); };
  const say = s ? (s.w ? 'Watered!' : s.joined ? '' : '') : pass ? 'No spot: swapped' : !a && open && !moves.length ? 'This pipe fits nowhere' : '';
  const line = say ? `<p ${lateAt('wwpline ' + (s && s.w ? 'ok' : 'no'), s ? end : pass ? PIPET.lay : null)} role="status">${say}</p>` : '<p class="wwpline"></p>';
  const shape = a && a.pw ? (a.pw.next || null) : (mini.last && (mini.last.w || mini.last.shut || mini.last.out) ? null : mini.offer);
  const hand = shape ? `<div class="wwphand${a ? ' new' : ''}"${a ? ` style="--t:${Math.round(s ? end : PIPET.lay)}ms"` : ''} role="img" aria-label="In hand: ${SHAPE[shape]}">${pipeSvg(dr ? dr.m : PIPE_ROT[shape][shape === 'I' ? 0 : 1], 'dry')}</div>` : '<div class="wwphand none"></div>';
  let btns = '<span class="wwpbt none"></span>';
  if (open) btns = moves.length ? `<button class="wwpbt" data-act="wwp-undo"${dr ? '' : ' disabled'}>Undo</button><button class="wwpbt go ${turn}" data-act="wwp-go"${dr ? '' : ' disabled'}>Lay</button>` : `<button class="wwpbt go ${turn}" data-act="move" ${mv(PIPE_PASS)}>Swap pipe</button>`;
  return `<div class="g-wwp pc-${by}" style="--flow:${PIPET.flow}ms"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="wwpbox"><div class="wwpin" style="--w:${w};--h:${h}"><div class="wwptap" style="--c:${pipeTap(mini)}" aria-hidden="true"><svg viewBox="0 0 40 30"><path class="t1" d="M10 6h20M20 6v8"/><path class="t2" d="M12 14h16v8h-5v8h-6v-8h-5z"/></svg></div><div class="wwpgrid">${cells}</div><div class="wwpgars">${garden('X', watered('X'), s && s.w === 'X' ? end : null)}${garden('O', watered('O'), s && s.w === 'O' ? end : null)}</div></div></div>${line}<div class="wwptray">${hand}${btns}</div></div>`;
}
// The miniature: the grid's pipes as lines (blue with water, grey dry), the tap over it and a garden under each corner.
export function miniature(mini, final) {
  const { w, h } = mini, u = 60 / w, wet = pipeWet(mini), H = h * u; let gx = `<rect class="twwb" x="0" y="6" width="60" height="${H.toFixed(1)}" rx="3"/>`;
  for (let i = 0; i < w * h; i++) {
    const m = pipeAt(mini, i); if (!m) continue;
    const cx = (i % w + 0.5) * u, cy = 6 + (Math.floor(i / w) + 0.5) * u, hh = u / 2;
    const dd = [[1, 0, -hh], [2, hh, 0], [4, 0, hh], [8, -hh, 0]].filter(q => m & q[0]).map(q => `M${cx.toFixed(1)} ${cy.toFixed(1)}l${q[1].toFixed(1)} ${q[2].toFixed(1)}`).join('');
    gx += `<path class="twwp${wet[i] ? ' wet' : ''}" d="${dd}"/>`;
  }
  const gy = 6 + H + 5, mark = (p, x) => `<g class="twwg ${p}" transform="translate(${x} ${gy.toFixed(1)})"><circle r="4.600"/>${markSvgG(p, 2.300)}</g>`;
  return `<div class="twwpw" aria-label="Water Works: X ${need(mini, 'X')} pipes to go, O ${need(mini, 'O')}"><svg viewBox="-2 0 64 ${(gy + 6).toFixed(1)}" aria-hidden="true"><path class="twwt" d="M${((pipeTap(mini) + 0.5) * u).toFixed(1)} 0v6"/>${gx}${mark('X', (u / 2).toFixed(1))}${mark('O', (60 - u / 2).toFixed(1))}</svg></div>`;
}
export function moveText(f, who) { const s = f.pw; return !s ? `${who} laid a pipe` : s.pass ? `${who} swapped a pipe that fit nowhere` : s.w ? `${who} watered a garden` : `${who} laid ${SHAPE[s.shape] || 'a pipe'}`; }
export function sounds(f, add, won, mini, last) {
  const s = f.pw; if (!s) return;
  if (s.pass) { add('wwpTurn', 0); return; }
  add('wwpLay', PIPET.lay * 0.7);
  const ms = pipeFlowMs(f);
  for (let k = 0, t = PIPET.lay; t < PIPET.lay + ms && k < 8; k++, t += PIPET.flow) add('wwpFlow', t, 1 + k * 0.06);
  if (s.w) add('wwpBloom', PIPET.lay + ms);
}
