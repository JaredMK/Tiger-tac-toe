// ABC Tac Toe: the screen, the miniature, the move's words and sounds.
// Tic-tac-toe's own board (its cells, drawn marks and winning line) under three column heads, A, B and C, each in a
// color of its own (never a player's) with a small tile for each of its letters still in the bag. Under the board the
// bag, the place a drawn tile lies, and Draw. A draw plays from its flash (rules.js ABCT): the bag shakes, a blank tile
// comes out of it and turns over to its letter, and that column lights up as the letter shows; its empty cells are then
// the buttons. A mark is drawn as tic-tac-toe's is, and the tile that chose its column goes. Both controls are plain
// moves (data-act="move"), so a replay presses the same ones.
import { ABCT, ABC_COLS, ABC_DRAW, abcLeft, abcOffer, abcShows } from './rules.js';
import { N, NT, mv } from '../../ui/app.js';
import { toonT } from '../../ui/art.js';
import { markSvgG } from '../../ui/thumbs.js';
import { TTT_T, drawnMark, tttLine } from '../ttt/view.js';

export const hold = f => (f.abc && f.abc.draw ? 0 : null);         // a draw: its column is open the moment the tile has turned
const BAG = '<svg viewBox="0 0 64 64" aria-hidden="true"><path class="abcb1" d="M20 20C6 32 4 58 14 60h36c10-2 8-28-6-40z"/><path class="abcb1" d="M19 20 14 7l9 4 9-6 9 6 9-4-5 13z"/><path class="abcb2" d="M18 21q14 6 28 0"/></svg>';
const tile = (c, cls, st) => `<i class="abct abk${c}${cls ? ' ' + cls : ''}"${st || ''} aria-hidden="true"><b>${ABC_COLS[c]}</b></i>`;
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const s = a && a.abc ? a.abc : null, dr = s && s.draw ? s : null, put = s && !s.draw ? s : null;
  const col = dr ? dr.col : view || d ? null : abcOffer(mini), left = abcLeft(mini), n = left[0] + left[1] + left[2];
  const open = !locked && !view, at = abcShows();
  const late = dr ? ` style="--t:${at}ms"` : '', on = c => (c === col ? ` on${dr ? ' late' : ''}` : col != null ? ` off${dr ? ' late' : ''}` : '');
  // (a tile leaves its column's row as its letter shows; until then it is still among them)
  const heads = ABC_COLS.map((L, c) => `<div class="abch abk${c}${on(c)}"${late} role="img" aria-label="Column ${L}: ${left[c]} ${left[c] === 1 ? 'tile' : 'tiles'} left"><b>${L}</b><span>${[0, 1, 2].map(k => `<i class="${k < left[c] ? '' : dr && c === col && k === left[c] ? 'go' : 'no'}"></i>`).join('')}</span></div>`).join('');
  const last = !view && !mini.winCells && Number.isInteger(mini.last) ? mini.last : -1;
  const cells = mini.cells.map((c, i) => {
    const k = i % 3, lit = won(i) && fresh, can = open && !c && k === col, name = `${ABC_COLS[k]}${Math.floor(i / 3) + 1}`;
    const st = lit ? ` style="--k:${wk(i)}"` : late;
    return `<button class="cell abk${k} ${c || ''}${won(i) ? ' win' : ''}${lit ? ' lit' : ''}${c && i === last ? ' last' : ''}${c ? '' : on(k)}"${st} data-act="move" ${mv(i)} aria-label="${name}${c ? ', ' + NT(c) : ''}"${can ? '' : ' disabled'}>${c ? `<span class="mk">${put && put.at === i ? drawnMark(c) : toonT(c)}</span>` : ''}</button>`;
  }).join('');
  const line = mini.winCells ? tttLine(mini.winCells, sq.owner || 'X', !!fresh) : '';
  const slot = dr ? `<span class="abcfly">${tile(col, 'turn')}</span>` : put ? tile(put.col, 'gone') : col != null ? tile(col) : '';
  const foot = `<div class="abcft"><span class="abcbag${dr ? ' shake' : ''}" role="img" aria-label="${n} ${n === 1 ? 'tile' : 'tiles'} in the bag">${BAG}<b>${n}</b></span><span class="abcslot"${col != null && !dr ? ` role="img" aria-label="${ABC_COLS[col]} drawn"` : ''}>${slot}</span>${view ? '<span class="abcdraw none"></span>' : `<button class="abcdraw ${turn}" data-act="move" ${mv(ABC_DRAW)}${open && col == null ? '' : ' disabled'}>Draw</button>`}</div>`;
  return `<div class="g-abc" style="--shake:${ABCT.shake}ms;--out:${ABCT.out}ms;--turn:${ABCT.turn}ms"><div class="abcbox"><div class="abcin"><div class="abchd">${heads}</div><div class="g-ttt abcg t${turn === 'O' ? 'O' : 'X'}${open ? ' open' : ''}">${cells}${line}</div></div></div>${foot}</div>`;
}
// The title bar's line once a tile is out: the letter, while its column waits.
export function heldSub(mini, turn, f, a) { const c = abcOffer(mini); return f || c == null ? '' : `<b class="${turn}">${N(turn)}</b> drew ${ABC_COLS[c]}`; }
// The miniature: the board under its three lettered heads, each played cell filled in its player's color with their drawn
// mark (ui/thumbs.js draws it unstroked: its color is the stylesheet's, .tabm), the column of a tile that is out tinted.
export function miniature(mini, final) {
  const out = final ? null : abcOffer(mini); let g = '';
  ABC_COLS.forEach((L, c) => { g += `<rect class="tabk abk${c}" x="${c * 21 + 1}" y="1" width="19" height="17" rx="4"/><text class="tabl" x="${c * 21 + 10.5}" y="15.500">${L}</text>`; });
  mini.cells.forEach((v, i) => {
    const x = i % 3 * 21 + 1, y = Math.floor(i / 3) * 17 + 21;
    g += `<rect class="tabc${v ? ' ' + v : out === i % 3 ? ' abk' + out : ''}" x="${x}" y="${y}" width="19" height="15" rx="3"/>${v ? `<g class="tabm ${v}" transform="translate(${x + 9.5} ${y + 7.5})">${markSvgG(v, 4.8)}</g>` : ''}`;
  });
  return `<div class="tabcw" aria-label="ABC Tac Toe: ${mini.cells.filter(v => v === 'X').length} X and ${mini.cells.filter(v => v === 'O').length} O marks"><svg viewBox="0 0 63 72" aria-hidden="true">${g}</svg></div>`;
}
export function moveText(f, who) { const s = f.abc; return s && s.draw ? `${who} drew ${ABC_COLS[s.col]}` : s ? `${who} played in ${ABC_COLS[s.col]}` : `${who} placed`; }
export function sounds(f, add, won, mini, last) {
  if (f.abc && f.abc.draw) { add('abcShake', 0); add('abcOut', ABCT.shake); add('abcTurn', abcShows()); return; }
  add('mark', 0); if (f.by === 'X') add('mark', TTT_T.stroke2);    // the pen, as tic-tac-toe's
  if (won) add('swish', TTT_T.line);
}
