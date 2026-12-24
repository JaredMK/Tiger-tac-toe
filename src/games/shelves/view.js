// Shelves: the screen, the miniature, the move's words and sounds, and the inputs.
import { SHELFT, shelfAt, shelfCfg, shelfNeed, shelfOn, shelfTimes } from './rules.js';
import { mv, state, waitLine } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { markSvgG } from '../../ui/thumbs.js';

// Shelves: a bookcase of shelves. A tap on a shelf with room is the move: the wheel over the case runs and lands on
// 1, 2 or 3, and that many of the mover's boxes drop onto the shelf from its left. A full shelf is whoever's has more
// boxes on it (its tag at the shelf's end); by each name, the shelves held of the number that wins.
const mk = p => `<svg class="shmk ${p}" viewBox="-10 -10 20 20" aria-hidden="true">${markSvgG(p, p === 'O' ? 7.2 : 6)}</svg>`;
const block = w => `<span class="shb ${w}">${mk(w)}</span>`;
function shelfTable(mini, a, o) {
  const sh = a && a.shelf ? a.shelf : null, turn = o.turn === 'O' ? 'O' : 'X', c = mini.cells, cfg = shelfCfg(mini), per = cfg.per, nS = c.length / per, need = shelfNeed(nS);
  const T = shelfTimes(sh), by = sh ? a.by : null, wheel = Math.max(1, cfg.wheel);
  const on = p => shelfOn(c, p, per), bump = p => !!sh && sh.took === p;
  const tal = p => arcTally(p, o, `<span class="shsc${bump(p) ? ' bump' : ''}" style="--t:${T.boxes}ms" aria-label="${on(p)} of ${need} shelves">${bump(p) ? `<b class="cnt" data-from="${on(p) - 1}" data-delay="${T.boxes}" data-ms="120">${on(p)}</b>` : `<b>${on(p)}</b>`}<small>/${need}</small></span>`);
  const chips = Array.from({ length: wheel }, (_, k) => `<i class="${sh ? 'run' + (sh.roll === k + 1 ? ' hit' : '') : ''}" style="--k:${k};--t:${SHELFT.spin - 40}ms">${k + 1}</i>`).join('');
  const rows = Array.from({ length: nS }, (_, s) => {
    const st = shelfAt(c, s, per), ids = Array.from({ length: per }, (_, k) => s * per + k);
    const spots = ids.map(i => {
      const w = c[i], j = sh && sh.s === s && sh.from != null ? i - sh.from : -1, fresh = j >= 0 && j < sh.put;
      return `<span class="shs${w ? ' ' + w : ''}${fresh ? ' drop' : ''}"${fresh ? ` style="--t:${SHELFT.spin + j * SHELFT.box}ms"` : ''}>${w ? block(w) : ''}</span>`;
    }).join('');
    const took = sh && sh.s === s && sh.took, can = st.room > 0 && !o.locked;
    const tag = `<i class="${st.own ? 'on ' + st.own : ''}${took ? ' fillin' : ''}"${took ? ` style="--t:${T.boxes}ms"` : ''}>${st.own ? mk(st.own) : ''}</i>`;
    return `<button class="shrow${st.room ? '' : ' full'}${sh && sh.s === s ? ' now' : ''}" data-act="move" ${mv(s)} aria-label="Shelf ${s + 1}: X ${st.X}, O ${st.O}, room for ${st.room}"${can ? '' : ' disabled'}><span class="shspots" style="grid-template-columns:repeat(${per},1fr)">${spots}</span><span class="shon">${tag}</span></button>`;
  }).join('');
  const word = !sh ? '' : sh.took ? (sh.took === by ? `${sh.put} on · shelf won!` : `${sh.put} on · shelf lost`) : sh.put < sh.roll ? `Room for ${sh.put}` : `${sh.put} on`;
  const res = sh ? `<p ${lateAt('arcres ' + (sh.took && sh.took !== by ? 'no' : 'ok'), T.boxes - SHELFT.box)} role="status">${word}</p>`
    : `<p class="arcnote">${o.view ? '' : o.locked ? waitLine(turn) : ''}</p>`;
  return `<div class="g-arc g-shf t${by || turn}"><div class="ctals">${tal('X')}${tal('O')}</div><div class="shelves" style="--n:${nS}"><div class="shw${sh ? ' go' : ''}" aria-label="${sh ? 'Rolled ' + sh.roll : 'Wheel: 1 to ' + wheel}">${chips}</div><div class="shcase">${rows}</div>${res}</div></div>`;
}
// The miniature: the bookcase in small, each box in its color, and at each full shelf's end whose it is (a dot).
export function miniature(mini, final) {
  const per = shelfCfg(mini).per, nS = mini.cells.length / per, row = r => mini.cells.slice(r * per, r * per + per);
  return `<div class="tshelf" aria-label="Shelves: X holds ${shelfOn(mini.cells, 'X', per)}, O holds ${shelfOn(mini.cells, 'O', per)}; ${shelfNeed(nS)} wins">${Array.from({ length: nS }, (_, r) => `<span style="grid-template-columns:repeat(${per},1fr) auto">${row(r).map(w => `<i class="${w || ''}"></i>`).join('')}<u class="${shelfAt(mini.cells, r, per).own || ''}"></u></span>`).join('')}</div>`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  g = shelfTable(mini, a, { view, locked, turn, fresh: !!fresh, zoom: state.zoom, done: !!d }); return g;
}
export function moveText(f, who) {
  return `${who} stocked a shelf`;
}
export const ownLine = true;
// The wheel's ticks as it runs, a wooden thunk a box as each lands, then a rising note for a shelf won (a thud for
// one that went to the other player).
export function sounds(f, add, won, mini, last) {
  const sh = f.shelf; if (!sh) return;
  for (let t = 0; t < SHELFT.spin - 100; t += 130) add('tickSoft', t);
  for (let j = 0; j < sh.put; j++) add('c4drop', SHELFT.spin + j * SHELFT.box + 250);
  if (sh.took) add(sh.took === f.by ? 'point' : 'thud', shelfTimes(sh).boxes + 60);
}
