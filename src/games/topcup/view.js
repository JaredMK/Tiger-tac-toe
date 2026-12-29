// Top Cup: the screen, the miniature, the move's words and sounds, and the pick of a cup.
// A wooden tray of nine spots. A spot shows only its top cup (an upturned cup in its owner's color with their drawn
// mark, bigger by size); what it covers is not drawn unless the square's `peek` is on (a row of small cups in the
// spot's corner). Under the tray the mover's cups still in hand, one button a size with how many are left. A tap picks
// a cup (from the hand, or one of the mover's own top cups on the tray when cups may be moved) and every spot it may
// go to is ringed; a tap on one is the move. The move plays from its flash (`tc`): a new cup comes down from above
// (TCT.drop), a moved one is carried across from its spot (TCT.slide) and whatever it stood over is on show from the
// start; the covered cup stays under it until it lands; a line's three cups hop.
import { TCT, tcMoves, tcTop } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, mv, state } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { markSvgG } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is its cup and spot: shown from the flash
const NAMES = { 2: ['small', 'large'], 3: ['small', 'medium', 'large'], 4: ['small', 'medium', 'large', 'giant'] };
const sizeName = (s, n) => (NAMES[n] || NAMES[3])[s - 1] || 'large';
const scale = (s, n) => (n > 1 ? 0.5 + 0.46 * (s - 1) / (n - 1) : 0.9);
// An upturned cup of size s (of n sizes) in p's color, their mark on its side.
const cup = (p, s, n, cls) => `<i class="tcuc ${p}${cls ? ' ' + cls : ''}" style="--k:${scale(s, n).toFixed(2)}" aria-hidden="true"><svg viewBox="0 0 100 100"><path class="tcub" d="M27 20Q50 11 73 20L87 80Q50 94 13 80Z"/><path class="tcur" d="M16.5 66Q50 79 83.5 66L87 80Q50 94 13 80Z"/><g transform="translate(50 44)">${markSvgG(p, 12)}</g></svg></i>`;
let sel = null;                                                    // this phone's pick: { sq, p, sig, key } (key 's2' a cup from the hand, 'f4' the top cup of spot 4)
const sig = (mini, p) => mini.cells.join('') + mini.hand[p].join('');
const keyOf = m => (m.f != null ? 'f' + m.f : 's' + m.s);
const picked = (mini, sq, p) => (sel && sel.sq === sq && sel.p === p && sel.sig === sig(mini, p) ? sel.key : null);
function pickAct(el) {
  const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini;
  if (!m || m.type !== 'topcup' || state.flash || state.done || blocked()) return;
  const p = state.turn, key = el.dataset.s ? 's' + Number(el.dataset.s) : 'f' + Number(el.dataset.f);
  if (!tcMoves(m, p).some(x => keyOf(x) === key)) return;
  sel = picked(m, state.zoom, p) === key ? null : { sq: state.zoom, p, sig: sig(m, p), key };
  SND.play('tcuPick'); haptic('tap'); render();
}
export const actions = { 'tcu-pick': el => { ownPress(); pickAct(el); } };
const under = cell => { const out = []; for (let i = 0; i + 2 < cell.length; i += 2) out.push({ p: cell[i], s: Number(cell[i + 1]) }); return out; };
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const s = a && a.tc && !a.tc.pass ? a.tc : null, o = { view, locked, turn }, n = mini.sizes;
  const live = !view && !locked, all = live ? tcMoves(mini, turn) : [], pk = live ? picked(mini, state.zoom, turn) : null, ways = pk ? all.filter(x => keyOf(x) === pk) : [];
  const T = s ? (s.f != null ? TCT.slide : TCT.drop) : 0, who = s ? s.by : turn;
  const left = p => `<span class="tculeft" role="img" aria-label="${mini.hand[p].map((c, k) => `${c} ${sizeName(k + 1, n)}`).join(', ')} left">${mini.hand[p].map((c, k) => `<span class="tcun${c ? '' : ' none'}">${cup(p, k + 1, n)}<b>${c}</b></span>`).join('')}</span>`;
  const spot = i => {
    const top = tcTop(mini.cells[i]), way = ways.find(x => x.to === i), r = Math.floor(i / 3), c = i % 3, at = `row ${r + 1}, column ${c + 1}`;
    let inner = '';
    if (s && s.to === i && s.cov) inner += `<i class="tcumv">${cup(s.cov[0], Number(s.cov[1]), n)}</i>`;   // what the cup comes down over, until it lands
    if (top) {
      const moved = s && s.to === i, lit = s && s.line && s.line.includes(i) && top.p === s.w;
      const st = moved ? ` style="--dx:${s.f != null ? (s.f % 3) - c : 0};--dy:${s.f != null ? Math.floor(s.f / 3) - r : 0};--t:${T}ms"` : lit ? ` style="--t:${T + s.line.indexOf(i) * 70}ms"` : '';
      inner += `<i class="tcumv${moved ? (s.f != null ? ' slide' : ' drop') : ''}${lit && !moved ? ' hop' : ''}${pk === 'f' + i ? ' up' : ''}"${st}>${cup(top.p, top.s, n)}</i>`;
    }
    if (mini.peek && mini.cells[i].length > 2) inner += `<span class="tcuund" aria-hidden="true">${under(mini.cells[i]).map(u => cup(u.p, u.s, n)).join('')}</span>`;
    const what = top ? `${NT(top.p)}'s ${sizeName(top.s, n)} cup` : 'empty';
    if (way) return `<button class="tcus way ${turn}" data-act="move" ${mv(way.f != null ? { f: way.f, to: i } : { s: way.s, to: i })} aria-label="${top ? 'Cover' : 'Place at'} ${at}${top ? ': ' + what : ''}">${inner}</button>`;
    if (live && top && top.p === turn && all.some(x => x.f === i)) return `<button class="tcus can ${turn}" data-act="tcu-pick" data-f="${i}" aria-pressed="${pk === 'f' + i}" aria-label="Your ${sizeName(top.s, n)} cup at ${at}">${inner}</button>`;
    return `<div class="tcus" role="img" aria-label="${at}: ${what}">${inner}</div>`;
  };
  const tray = mini.hand[who].map((c, k) => {
    const sz = k + 1, can = live && all.some(x => x.s === sz), body = `${cup(who, sz, n)}<b class="tcux">${c}</b>`;
    return can ? `<button class="tcuh ${who}${pk === 's' + sz ? ' on' : ''}" data-act="tcu-pick" data-s="${sz}" aria-pressed="${pk === 's' + sz}" aria-label="${sizeName(sz, n)} cup, ${c} left">${body}</button>` : `<div class="tcuh ${who} off${c ? '' : ' none'}" role="img" aria-label="${sizeName(sz, n)} cup, ${c} left">${body}</div>`;
  }).join('');
  const say = s ? (s.w && s.w !== s.by ? ['Uncovered a line!', 'no'] : s.cov && s.cov[0] !== s.by ? ['Covered!', 'ok'] : null) : null;
  const stuck = live && !s && !all.length;                         // (none of the mover's cups fits: rules.js canMove)
  const line = stuck ? '<p class="tculine" role="status">None of your cups fit here</p>' : say ? `<p ${lateAt('tculine ' + say[1], T)} role="status">${say[0]}</p>` : '<p class="tculine"></p>';
  return `<div class="g-tcu pc-${who}"><div class="ctals two">${arcTally('X', o, left('X'))}${arcTally('O', o, left('O'))}</div><div class="tcubox"><div class="tcugrid">${Array.from({ length: 9 }, (_, i) => spot(i)).join('')}</div></div>${line}<div class="tcutray" style="--n:${n}">${tray}</div></div>`;
}
// The miniature: the tray from above, each spot's top cup a disc in its owner's color, bigger by size, with their mark.
export function miniature(mini, final) {
  const n = mini.sizes, u = 20; let out = '<rect class="ttcb" x="1" y="1" width="58" height="58" rx="6"/><path class="ttcl" d="M20 4v52M40 4v52M4 20h52M4 40h52"/>', X = 0, O = 0;
  mini.cells.forEach((cell, i) => {
    const t = tcTop(cell); if (!t) return;
    if (t.p === 'X') X++; else O++;
    const r = u * (0.18 + 0.28 * (n > 1 ? (t.s - 1) / (n - 1) : 1));
    out += `<g class="ttcc ${t.p}" transform="translate(${(i % 3 + 0.5) * u} ${(Math.floor(i / 3) + 0.5) * u})"><circle r="${r.toFixed(1)}"/>${markSvgG(t.p, r * 0.5)}</g>`;
  });
  return `<div class="ttcw" aria-label="Top Cup: ${X} X and ${O} O cups on top"><svg viewBox="0 0 60 60" aria-hidden="true">${out}</svg></div>`;
}
export function moveText(f, who) { const l = f.tc; return !l || l.pass ? `${who} had no move` : l.w && l.w !== l.by ? `${who} uncovered a line for the other side` : l.cov ? `${who} covered a cup` : l.f != null ? `${who} moved a cup` : `${who} placed a cup`; }
// A moved cup's lift as it leaves; then the cup coming down: a hollow clonk over another cup, a knock on the tray.
export function sounds(f, add, won, mini, last) {
  const l = f.tc; if (!l || l.pass) return;
  if (l.f != null) add('tcuLift', 0);
  add(l.cov ? 'tcuCover' : 'tcuPut', (l.f != null ? TCT.slide : TCT.drop) * 0.8);
}
