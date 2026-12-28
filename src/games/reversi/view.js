// Reversi: the screen, the miniature, the move's words and sounds.
// The board is a green felt of n by n squares; each disc is the player's own token (ui/tok.js: their color and drawn
// mark). The mover's legal squares carry a dot and are the buttons. A move (rules.js REV): the disc pops down
// (REV.place), then every disc it trapped turns over one after the other, nearest first (REV.step apart, REV.flip each:
// the old face narrows away, the new one opens), and both counts change as the last one lands. A pass says so in the
// reserved line. Everything is timed from the move's event (the cells' --t; the stylesheet's [reversi] block).
// The miniature: the board itself with its discs, over each player's share of the squares as a bar.
import { REV, revCount, revMoves, revMs } from './rules.js';
import { N, mv } from '../../ui/app.js';
import { lateAt } from '../../ui/progress.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally, tok } from '../../ui/tok.js';

export const ownLine = true;
const other = p => (p === 'X' ? 'O' : 'X');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const n = mini.n, s = a && a.rv ? a.rv : null, o = { view, locked, turn }, total = n * n, end = s ? revMs(s) : 0;
  const rest = !s && mini.last ? mini.last : null, by = s ? s.by : turn, flipAt = new Map((s ? s.flips : []).map((k, i) => [k, REV.place + i * REV.step]));
  const can = !view && !s && !d ? new Set(revMoves(mini.cells, n, turn)) : new Set();
  const cx = revCount(mini.cells, 'X'), co = revCount(mini.cells, 'O'), now = { X: cx, O: co };
  const tal = p => ptsTally(p, o, total, now[p], s ? s.from[p] : null, end);
  const cell = (v, k) => {
    const label = `Row ${Math.floor(k / n) + 1}, column ${(k % n) + 1}`;
    if (s && k === s.at) return `<div class="rvc has new" role="img" aria-label="${label}: ${v}">${tok(v, 'rvd')}</div>`;
    if (flipAt.has(k)) return `<div class="rvc has flip" style="--t:${flipAt.get(k)}ms" role="img" aria-label="${label}: ${v}">${tok(other(v), 'rvd old')}${tok(v, 'rvd nw')}</div>`;
    if (v) return `<div class="rvc has${rest && rest.at === k ? ' last' : ''}" role="img" aria-label="${label}: ${v}">${tok(v, 'rvd')}</div>`;
    if (can.has(k)) return `<button class="rvc can ${turn}" data-act="move" ${mv(k)} aria-label="${label}: place a disc here"${locked ? ' disabled' : ''}><i class="rvi"></i></button>`;
    return `<div class="rvc" role="img" aria-label="${label}: empty"></div>`;
  };
  const l = s || ((view || d) ? rest : rest && rest.pass ? rest : null), W = p => `<b class="${p}">${N(p)}</b>`;
  const words = !l ? '' : l.pass ? `${W(other(l.by))} has no move: ${W(l.by)} goes again` : `+${l.flips.length + 1}`;
  const line = s ? `<p ${lateAt('rvline', end)} role="status">${words}</p>` : `<p class="rvline">${l && l.pass ? words : ''}</p>`;
  return `<div class="g-rv pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="rvbox"><div class="rvboard${s ? ' play' : ''}" style="--n:${n};--pl:${REV.place}ms;--fl:${REV.flip}ms">${mini.cells.map(cell).join('')}</div></div>${line}</div>`;
}
// The miniature: the board with its discs (each a disc in its player's color), over each player's share of the squares.
export function miniature(mini, final) {
  const n = mini.n, c = 40 / n, cx = revCount(mini.cells, 'X'), co = revCount(mini.cells, 'O');
  let lines = '', discs = '';
  for (let i = 1; i < n; i++) lines += `M${(2 + i * c).toFixed(1)} 2v40M2 ${(2 + i * c).toFixed(1)}h40`;
  mini.cells.forEach((v, k) => { if (v) discs += `<circle class="trvd ${v}" cx="${(2 + (k % n + 0.5) * c).toFixed(1)}" cy="${(2 + (Math.floor(k / n) + 0.5) * c).toFixed(1)}" r="${(c * 0.36).toFixed(1)}"/>`; });
  const art = `<svg class="trvs" viewBox="0 0 44 44" aria-hidden="true"><rect class="trvb" x="2" y="2" width="40" height="40" rx="3"/><path class="trvl" d="${lines}"/>${discs}</svg>`;
  return thumbArt(art, barRows({ X: cx, O: co }, n * n), 'trvw col', `Reversi: X ${cx} discs, O ${co}, of ${n * n} squares`);
}
export function moveText(f, who) { const s = f.rv; return s ? `${who} flipped ${s.flips.length}${s.pass ? ' and goes again' : ''}` : `${who} placed a disc`; }
// The disc set down, then a tick for each disc as it turns (climbing), a chime as the last lands.
export function sounds(f, add, won, mini, last) {
  const s = f.rv; if (!s) return;
  add('rvPlace', 0);
  s.flips.forEach((k, i) => add('rvFlip', REV.place + i * REV.step + REV.flip / 2, Math.min(1.7, 1 + i * 0.08)));
}
