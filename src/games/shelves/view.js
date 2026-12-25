// Shelves: the screen, the miniature, the move's words and sounds, and the inputs.
import { SHELFT, shelfAt, shelfCfg, shelfFaces, shelfNeed, shelfOn, shelfTimes } from './rules.js';
import { mv, state, waitLine } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { markSvgG } from '../../ui/thumbs.js';

// Shelves: a bookcase of shelves. A tap on a shelf with room is the move: the wheel over the case runs and lands on
// 1, 2 or 3, and that many of the mover's books drop onto the shelf from its left. A shelf is whoever's has more than half
// its books (its tag at the shelf's end); by each name, the shelves held of the number that wins.
const mk = p => `<svg class="shmk ${p}" viewBox="-10 -10 20 20" aria-hidden="true">${markSvgG(p, p === 'O' ? 7.2 : 6)}</svg>`;
// A book: a spine in its player's color, two bands and their drawn mark; its height by its place, so a shelf reads as books.
const block = (w, i) => `<span class="shb ${w} b${(i * 7 + (i / 5 | 0) * 3) % 4}">${mk(w)}</span>`;
function shelfTable(mini, a, o) {
  const sh = a && a.shelf ? a.shelf : null, turn = o.turn === 'O' ? 'O' : 'X', c = mini.cells, cfg = shelfCfg(mini), per = cfg.per, nS = c.length / per, need = shelfNeed(nS);
  const T = shelfTimes(sh), by = sh ? a.by : null, wheel = Math.max(1, cfg.wheel);
  const on = p => shelfOn(c, p, per), bump = p => !!sh && sh.took === p;
  const tal = p => arcTally(p, o, `<span class="shsc${bump(p) ? ' bump' : ''}" style="--t:${T.boxes}ms" aria-label="${on(p)} of ${need} shelves">${bump(p) ? `<b class="cnt" data-from="${on(p) - 1}" data-delay="${T.boxes}" data-ms="120">${on(p)}</b>` : `<b>${on(p)}</b>`}<small>/${need}</small></span>`);
  // The spinner: a real wheel, a wedge a face (1 to `wheel`, and its blanks), a pointer at the top. It rests on the last
  // roll and, as a move plays, turns round to the face that came up.
  const faces = shelfFaces(cfg), seg = 360 / faces.length, lastFace = sh ? sh.face : mini.last && mini.last.face != null ? mini.last.face : null;
  const rot = lastFace == null || lastFace < 0 || lastFace >= faces.length ? -seg / 2 : -(lastFace + 0.5) * seg;
  const pt = (deg, r) => { const t = (deg - 90) * Math.PI / 180; return `${(Math.cos(t) * r).toFixed(2)} ${(Math.sin(t) * r).toFixed(2)}`; };
  const wedges = faces.map((v, k) => `<path class="shwg ${v ? 'k' + (k % 2) : 'blank'}" d="M0 0L${pt(k * seg, 46)}A46 46 0 0 1 ${pt((k + 1) * seg, 46)}Z"/><text class="shwt${v ? '' : ' blank'}" transform="translate(${pt((k + 0.5) * seg, 29)}) rotate(${((k + 0.5) * seg).toFixed(1)})" text-anchor="middle" dominant-baseline="central">${v || '–'}</text>`).join('');
  const spinner = `<div class="shw${sh ? ' go' : ''}" style="--rot:${rot.toFixed(1)}deg;--spin:${SHELFT.spin}ms" aria-label="${sh ? (sh.roll ? 'Spun ' + sh.roll : 'Spun a blank') : 'Spinner: 1 to ' + wheel + (faces.includes(0) ? ' or a blank' : '')}"><svg class="shwheel" viewBox="-50 -50 100 100" aria-hidden="true"><g class="shwturn"><circle r="48" class="shwrim"/>${wedges}<circle r="7" class="shwhub"/></g></svg><i class="shwptr" aria-hidden="true"></i></div>`;
  const rows = Array.from({ length: nS }, (_, s) => {
    const st = shelfAt(c, s, per), ids = Array.from({ length: per }, (_, k) => s * per + k);
    const spots = ids.map(i => {
      const w = c[i], j = sh && sh.s === s && sh.from != null ? i - sh.from : -1, fresh = j >= 0 && j < sh.put;
      return `<span class="shs${w ? ' ' + w : ''}${fresh ? ' drop' : ''}"${fresh ? ` style="--t:${SHELFT.spin + j * SHELFT.box}ms"` : ''}>${w ? block(w, i) : ''}</span>`;
    }).join('');
    const took = sh && sh.s === s && sh.took, can = st.room > 0 && !o.locked;
    const tag = `<i class="${st.own ? 'on ' + st.own : ''}${took ? ' fillin' : ''}"${took ? ` style="--t:${T.boxes}ms"` : ''}>${st.own ? mk(st.own) : ''}</i>`;
    return `<button class="shrow${st.room ? '' : ' full'}${st.own ? ' won-' + st.own + (took ? ' wonnow' : '') : ''}${sh && sh.s === s ? ' now' : ''}" data-act="move" ${mv(s)}${took ? ` style="--t:${T.boxes}ms"` : ''} aria-label="Shelf ${s + 1}: X ${st.X}, O ${st.O}, room for ${st.room}"${can ? '' : ' disabled'}><span class="shspots" style="grid-template-columns:repeat(${per},1fr)">${spots}</span><span class="shon">${tag}</span></button>`;
  }).join('');
  const word = !sh ? '' : !sh.roll ? 'Blank: no books' : sh.took ? (sh.took === by ? `${sh.put} on · shelf won!` : `${sh.put} on · shelf lost`) : sh.put < sh.roll ? `Room for ${sh.put}` : `${sh.put} on`;
  const res = sh ? `<p ${lateAt('arcres ' + (!sh.roll || (sh.took && sh.took !== by) ? 'no' : 'ok'), Math.max(SHELFT.spin, T.boxes - SHELFT.box))} role="status">${word}</p>`
    : `<p class="arcnote">${o.view ? '' : o.locked ? waitLine(turn) : ''}</p>`;
  return `<div class="g-arc g-shf t${by || turn}"><div class="ctals">${tal('X')}${tal('O')}</div><div class="shelves" style="--n:${nS}">${spinner}<div class="shcase">${rows}</div>${res}</div></div>`;
}
// The miniature: the bookcase in small, each book in its color, and at each full shelf's end whose it is (a dot).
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
// The wheel's ticks as it runs, a wooden thunk a book as each lands, then a rising note for a shelf won (a thud for
// one that went to the other player).
export function sounds(f, add, won, mini, last) {
  const sh = f.shelf; if (!sh) return;
  for (let t = 0, gap = 70; t < SHELFT.spin - 60; t += gap, gap *= 1.22) add('tickSoft', t);
  if (!sh.roll) add('thud', SHELFT.spin + 40);
  for (let j = 0; j < sh.put; j++) add('c4drop', SHELFT.spin + j * SHELFT.box + 250);
  if (sh.took) add(sh.took === f.by ? 'point' : 'thud', shelfTimes(sh).boxes + 60);
}
