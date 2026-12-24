// Block Drop: the screen, the miniature, the move's words and sounds, and this phone's piece in hand.
// The mover's board is a grid of chunky blocks (original pieces of two, three and four cells in their own colors,
// never a player's). New battle squares put the piece in hand and the next one in a rail, and five controls on one row
// under the board, all the same size (Hold, left, turn, right, Drop), leaving every main-board row playable (saved
// squares retain their spawn space). A tap on a column lines up the landing shadow, Turn rotates it, Drop drops it
// (`{ r, c }`), and Hold stores or swaps it once before that drop. Thus
// lining up costs nothing and is never sent. A move plays from the move itself, for everyone: the piece falls into
// place (BLOCKS.fall), a full row flashes and goes (BLOCKS.clear), the blocks above drop into the gap (BLOCKS.sink, by
// the rows cleared under them). Battle attacks lift the opponent stack and top-outs stay visible.
// Saved line-race squares keep their original shake-and-empty overflow.
import { BLOCKS, KINDS, blockSink, blockSinks, blockCells, blockKind, blockRest, blockWide, blockCanHold, blockTry, blocksCfg } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { N, NT, state } from '../../ui/app.js';
import { arcTally, lateAt, pips } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // lining a piece up is never sent: the move plays from the flash
let draft = null;                                                  // the piece in hand on this phone: { sq, p, k, r, c }
const fit = (mini, kind, r, c) => Math.max(0, Math.min(mini.cols - blockWide(blockCells(kind, r)), c));
function hand(mini, p) {
  const k = mini.k[p], kind = blockKind(mini, p, k);
  if (!draft || draft.match !== state.id || draft.game !== state.online?.game || draft.seed !== mini.seed || draft.sq !== state.zoom || draft.p !== p || draft.k !== k || draft.kind !== kind || draft.held !== mini.holdUsed?.[p]) draft = { match: state.id, game: state.online?.game, seed: mini.seed, sq: state.zoom, p, k, kind, held: mini.holdUsed?.[p], r: 0, c: fit(mini, kind, 0, Math.floor((mini.cols - blockWide(blockCells(kind, 0))) / 2)) };
  return { kind, cells: blockCells(kind, draft.r) };
}
const cur = () => { const sq = state.squares && state.squares[state.zoom], mini = sq && sq.mini; return mini && mini.type === 'blocks' && draft && draft.sq === state.zoom && !state.flash && !state.done ? mini : null; };
function shiftPiece(dir) {
  const mini = cur(); if (!mini) return;
  const kind = blockKind(mini, draft.p, draft.k);
  draft.c = fit(mini, kind, draft.r, draft.c + dir);
  ownPress(); SND.play('rtTick'); haptic('tap'); render();
}
export const actions = {
  'bd-hold': () => { const mini = cur(); if (!mini || !blockCanHold(mini, draft.p)) return; ownPress(); attemptMove('hold'); },
  'bd-left': () => shiftPiece(-1),
  'bd-right': () => shiftPiece(1),
  'bd-end': () => { const mini = cur(); if (!mini || mini.run?.by !== draft.p) return; ownPress(); attemptMove('end'); },

  'bd-col': b => { const mini = cur(); if (!mini) return; const kind = blockKind(mini, draft.p, draft.k), w = blockWide(blockCells(kind, draft.r)); draft.c = fit(mini, kind, draft.r, Number(b.dataset.c) - Math.floor((w - 1) / 2)); ownPress(); SND.play('rtTick'); haptic('tap'); render(); },
  'bd-turn': () => { const mini = cur(); if (!mini) return; const kind = blockKind(mini, draft.p, draft.k); draft.r = (draft.r + 1) % KINDS[kind].rot.length; draft.c = fit(mini, kind, draft.r, draft.c); ownPress(); SND.play('bdTurn'); haptic('tap'); render(); },
  'bd-drop': () => { const mini = cur(); if (!mini) return; ownPress(); attemptMove({ r: draft.r, c: draft.c }); },
};
const cell = (x, y, k, cls, st) => `<i class="bdc k${k}${cls ? ' ' + cls : ''}" style="--x:${x};--y:${y}${st || ''}"></i>`;
// The landing shape is one outline round the whole piece: a cell draws only its sides with no neighbor (e*), a dot
// where the outline turns inward (c*), and stands clear of the board's own frame on the floor and the walls (w*).
function ghostEdges(at, x, y, cols) {
  const has = (dx, dy) => at.some(q => q[0] === x + dx && q[1] === y + dy), out = [];
  for (const [n, dx, dy] of [['t', 0, 1], ['r', 1, 0], ['b', 0, -1], ['l', -1, 0]]) if (!has(dx, dy)) out.push('e' + n);
  for (const [n, dx, dy] of [['tl', -1, 1], ['tr', 1, 1], ['br', 1, -1], ['bl', -1, -1]]) if (has(dx, 0) && has(0, dy) && !has(dx, dy)) out.push('c' + n);
  if (y === 0) out.push('wb');
  if (x === 0) out.push('wl');
  if (x === cols - 1) out.push('wr');
  return out.join(' ');
}
const pieceSvg = (kind, r) => { const cells = blockCells(kind, r == null ? 0 : r), w = blockWide(cells), h = cells.reduce((m, q) => Math.max(m, q[1]), 0) + 1; return `<svg class="bdnext k${kind + 1}" viewBox="0 0 ${w * 10} ${h * 10}" style="--w:${w};--h:${h}" aria-hidden="true">${cells.map(([x, y]) => `<rect x="${x * 10 + 0.8}" y="${(h - 1 - y) * 10 + 0.8}" width="8.4" height="8.4" rx="2"/>`).join('')}</svg>`; };
const battle = mini => mini.v >= 3;
const other = p => p === 'X' ? 'O' : 'X';
const stackHeight = grid => { for (let y = grid.length - 1; y >= 0; y--) if (grid[y].some(Boolean)) return y + 1; return 0; };
const numberAt = (before, after, at) => before === after ? String(after) : `<span class="bdstatnum"><span class="tu" style="--u:${at}ms">${before}</span><span class="tf" style="--f:${at}ms">${after}</span></span>`;
function words(l, c) {
  if (l.hold) return l.heldFrom == null ? 'Piece held' : 'Pieces swapped';
  if (l.battle || c.battle) return l.topped ? `${l.topped} topped out!` : l.junk ? `${l.junk} junk row${l.junk === 1 ? '' : 's'} sent!` : l.cleared.length ? `${l.cleared.length} row${l.cleared.length === 1 ? '' : 's'} cleared!` : '';
  if (l.over) return 'Board full! −1 row';
  if (l.ans) return l.to >= c.lines ? `${l.ans.k} pieces to ${l.ans.fk}` : '';
  if (l.cleared.length) return `${l.cleared.length} row${l.cleared.length === 1 ? '' : 's'}!${l.junk ? ' Junk sent!' : ''}`;
  return '';
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const roomy = mini.v >= 4, c = blocksCfg(mini), s = a && a.bd ? a.bd : null, o = { view, locked, turn }, rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  const by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d, rows = mini.rows, cols = mini.cols, after = BLOCKS.fall;
  const attackAt = after + BLOCKS.clear + (s && blockSinks(s) ? BLOCKS.sink : 0), attackEnd = attackAt + BLOCKS.sink;
  const tal = p => battle(mini) ? arcTally(p, o, `<span class="bdstats"><b>Stack ${numberAt(stackHeight(s ? p === by ? s.was : s.enemyWas || mini.grid[p] : mini.grid[p]), stackHeight(mini.grid[p]), p === by ? attackAt : attackEnd)} high</b><small>${numberAt(s && p === by ? s.sentFrom ?? (mini.sent?.[p] || 0) : mini.sent?.[p] || 0, mini.sent?.[p] || 0, attackEnd)} junk sent</small></span>`) : arcTally(p, o, pips(p, s && a.by === p && s.to < s.from ? s.to : mini.lines[p], c.lines, !!(s && a.by === p && s.to > s.from), after));
  let cells = '', cols2 = '', hov = '', plan = null;   // plan: what a drop here would do (rows filled, junk sent)
  if (s) {                                                        // the move playing: the board as it was, the piece falling in, full rows going
    const sk = after + BLOCKS.clear, how = y => (s.cleared.includes(y) ? 'clr' : s.over ? (battle(mini) ? 'topout' : 'bust') : blockSink(s.cleared, y) ? 'sink' : ''), st = y => `;--t:${after}ms;--n:${blockSink(s.cleared, y)};--ts:${sk}ms`;
    s.was.forEach((row, y) => row.forEach((k, x) => { if (k) cells += cell(x, y, k, how(y), st(y)); }));
    s.at.forEach(([x, y]) => { cells += cell(x, y, s.kind + 1, 'drop' + (how(y) ? ' ' + how(y) : ''), `;--from:${rows + 1 - y}${st(y)}`); });
  } else {
    mini.grid[by].forEach((row, y) => row.forEach((k, x) => { if (k) cells += cell(x, y, k); }));
    if (mine) {
      const h = hand(mini, turn), at = blockRest(mini.grid[turn], h.cells, draft.c) || [], top = h.cells.reduce((m, q) => Math.max(m, q[1]), 0);
      const t = blockTry(mini.grid[turn], h.kind, draft.r, draft.c), full = t && !t.over ? t.cleared : [];
      if (full.length) plan = { rows: full.length, junk: battle(mini) ? full.length * c.attackRows : 0 };
      full.forEach(y => { cells += `<i class="bdfull" style="--y:${y}"></i>`; });
      at.forEach(([x, y]) => { if (y < rows) cells += cell(x, y, h.kind + 1, 'ghost ' + ghostEdges(at, x, y, cols)); });
      if (!roomy) h.cells.forEach(([dx, dy]) => { hov += cell(draft.c + dx, rows + 1 - (top - dy) + (top > 1 ? top - 1 : 0), h.kind + 1, 'hov'); });
      cols2 = Array.from({ length: cols }, (_, x) => `<button class="bdcol" data-act="bd-col" data-c="${x}" style="--x:${x}" aria-label="Column ${x + 1}"></button>`).join('');
    }
  }
  const fin = battle(mini) ? null : mini.final, note = !l && fin ? `${c.lines} rows in ${fin.k} pieces` : '';
  const txt = l ? words(l, { ...c, battle: battle(mini) }) : note, ok = l ? !(l.over || l.hit) : true;
  const resultAt = battle(mini) && s?.junk ? attackEnd : after;
  const many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const promise = plan ? `Clears ${many(plan.rows, 'row')}${plan.junk ? `, sends ${plan.junk} junk` : ''}!` : '';
  const line = s ? `<p ${lateAt('bdline ' + (ok ? 'ok' : 'no'), resultAt)} role="status">${txt}</p>` : `<p class="bdline ${ok ? 'ok' : 'no'}">${promise || txt}</p>`;
  const left = mine ? (mini.run && mini.run.by === turn ? mini.run.left : c.pieces) : 0, nextK = mine ? blockKind(mini, turn, mini.k[turn] + 1) : null;
  const next = mine && left === 1 ? '<span class="bdnx bdlast"><b>Last</b><b>piece</b></span>' : `<span class="bdnx" aria-label="Next piece">${roomy ? '<small>Next</small>' : ''}${nextK != null && left > 1 ? pieceSvg(nextK) : ''}<small>${mine ? `${left} left` : ''}</small></span>`;
  const currentK = s?.hold ? s.currentTo : blockKind(mini, by, mini.k[by]);
  const heldK = s?.hold ? s.heldTo : mini.held?.[by];
  const pocket = roomy ? `<div class="bdpocket${s?.hold ? ' swapped' : ''}"><span class="bdcurrent"><small>In hand</small>${pieceSvg(currentK, mine ? draft.r : 0)}</span></div>` : '';
  const hold = roomy ? `<button class="btn bdhold${s?.hold ? ' swapped' : ''}" data-act="bd-hold"${mine && blockCanHold(mini, turn) ? '' : ' disabled'} aria-label="${heldK == null ? 'Hold piece' : 'Swap held piece'}"><small>Hold</small><span class="bdslot">${heldK == null ? '<i class="bdempty"></i>' : pieceSvg(heldK)}</span></button>` : '';
  const rotate = `<button class="btn bdturn" data-act="bd-turn"${mine ? '' : ' disabled'} aria-label="Turn the piece"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12a7 7 0 1 1-2.500-5.360"/><path d="M19.500 3.500v4.200h-4.200"/></svg></button>`;
  const drop = `<button class="big ${turn} bddrop" data-act="bd-drop"${mine ? '' : ' disabled'}>${fin && fin.by === turn && mine ? 'Take it' : 'Drop'}</button>`;
  const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const shift = (act, way, d) => `<button class="btn bdshift" data-act="${act}" aria-label="Move piece ${way}"${mine ? '' : ' disabled'}>${icon(d)}</button>`;
  const plunge = `<button class="big ${turn} bddrop" data-act="bd-drop"${mine ? '' : ' disabled'}>${icon('M12 4v15M5.500 12.500L12 19l6.500-6.500')}<span>Drop</span></button>`;
  const ctl = view ? '' : battle(mini) ? `<div class="bdctl battle">${hold}${shift('bd-left', 'left', 'M20 12H5M11.500 5.500L5 12l6.500 6.500')}${rotate}${shift('bd-right', 'right', 'M4 12h15M12.500 5.500L19 12l-6.500 6.500')}${plunge}</div>` : `<div class="bdctl">${next}${rotate}${drop}</div>`;

  const field = `<div class="bdgrid of${by}${mini.v >= 2 ? ' v2' : ''}${s && s.over ? ' over' : ''}" style="--c:${cols};--r:${rows}" role="img" aria-label="${NT(by)}'s board: ${battle(mini) ? `stack ${stackHeight(mini.grid[by])} of ${rows} rows high` : `${mini.lines[by]} of ${c.lines} rows cleared`}"><div class="bdsky"></div><div class="bdwell"></div>${cells}${hov}${cols2}</div>`;
  let foe = '';
  if (battle(mini)) {
    const p = other(by), rising = !!(s && s.junk && s.enemyWas), soon = plan ? Math.min(plan.junk, rows) : 0, before = rising ? s.enemyWas : mini.grid[p];
    let blocks = before.map((row, y) => row.map((k, x) => k ? cell(x, y + soon, k, rising ? 'lift' : '', rising ? `;--n:${s.junk};--t:${attackAt}ms` : '') : '').join('')).join('');
    if (rising) blocks += (s.enemyAfter || mini.grid[p]).slice(0, s.junk).map((row, y) => row.map((k, x) => k ? cell(x, y, k, 'junkin', `;--n:${s.junk};--t:${attackAt}ms`) : '').join('')).join('');
    if (soon) blocks += `<i class="bdsoon" style="--n:${soon}"></i>`;   // their stack as it would stand on the junk
    foe = `<aside class="bdopponent" aria-label="${NT(p)}'s stack"><b class="${p}">${N(p)}</b><div class="bdopwell of${p} v2${s?.hit ? ' topped' : ''}" style="--c:${cols};--r:${rows};--t:${attackEnd}ms">${blocks}</div><small>${rising ? `<span class="tf" style="--f:${attackAt}ms">+${s.junk} junk</span>` : soon ? `<b class="bdwarn">+${plan.junk} junk</b>` : 'Opponent'}</small>${pocket}${view ? '' : next}${view ? '' : `<button class="btn bdend" data-act="bd-end"${mine && mini.run?.by === turn ? '' : ' disabled'}>End turn</button>`}</aside>`;
  }
  return `<div class="g-bd pc-${by}${battle(mini) ? ' battle' : ''}${roomy ? ' roomy' : ''}">${roomy ? `<div class="bdsummary"><b class="${by}">${N(by)}</b><span>Stack ${numberAt(stackHeight(s ? s.was : mini.grid[by]), stackHeight(mini.grid[by]), attackAt)}/${rows}</span><span>${numberAt(s?.sentFrom ?? (mini.sent?.[by] || 0), mini.sent?.[by] || 0, attackEnd)} junk sent</span></div>` : `<div class="ctals">${tal('X')}${tal('O')}</div>`}<div class="bdbox${battle(mini) ? ' bdduel' : ''}">${battle(mini) ? `<div class="bdmain">${field}</div>${foe}` : field}</div>${line}${ctl}</div>`;

}
export function heldSub(mini, turn, f, a) { return mini.v >= 4 || f || !mini.run ? '' : `<b class="${turn}">${N(turn)}</b>: ${mini.run.left} piece${mini.run.left === 1 ? '' : 's'} left`; }
// The miniature shows both stacks. Saved line-race squares keep their row-goal pips.
export function miniature(mini, final) {
  const c = blocksCfg(mini), u = 4, W = mini.cols * u, H = mini.rows * u;
  const board = (p, x0) => `<g transform="translate(${x0} 2)"><rect class="tbdb ${p}" x="-1" y="-1" width="${W + 2}" height="${H + 2}" rx="2"/>${mini.grid[p].map((row, y) => row.map((k, x) => (k ? `<rect class="tbdc k${k}" x="${x * u}" y="${(mini.rows - 1 - y) * u}" width="${u}" height="${u}"/>` : '')).join('')).join('')}</g>`;
  const art = `<svg class="tbd${mini.v >= 2 ? ' v2' : ''}" viewBox="0 0 ${W * 2 + 10} ${H + 4}">${board('X', 2)}${board('O', W + 8)}</svg>`;
  if (battle(mini)) return `<div class="tbd-battle" style="--bw:${W * 2 + 10};--bh:${H + 4}" aria-label="Block Drop stacks: X ${stackHeight(mini.grid.X)} high, O ${stackHeight(mini.grid.O)} high">${art}<span class="bdmini-labels"><b class="X">X</b><b class="O">O</b></span></div>`;
  return thumbArt(art, pipRows(mini.lines, c.lines), 'tbdw', `Block Drop: X ${mini.lines.X}, O ${mini.lines.O} of ${c.lines} rows`);
}
export function moveText(f, who) { const s = f.bd; return !s ? `${who} dropped a piece` : s.hold ? `${who} ${s.heldFrom == null ? 'held a piece' : 'swapped their held piece'}` : s.battle && s.topped ? `${s.topped} topped out` : s.over ? `${who} filled the board` : s.cleared.length ? `${who} cleared ${s.cleared.length} row${s.cleared.length === 1 ? '' : 's'}` : `${who} dropped a piece`; }
// The piece's landing, then a rising sweep for each row cleared (a chime with it) and a lower thud as the blocks above
// land in the gap, or the crash of a board that filled.
export function sounds(f, add, won, mini, last) {
  const s = f.bd; if (!s) return;
  if (s.hold) { add('bdTurn', 80); return; }
  add('bdDrop', BLOCKS.fall - 40);
  if (s.over) add('crash', BLOCKS.fall + 40);
  else if (s.cleared.length) { s.cleared.forEach((_, k) => add('bdClear', BLOCKS.fall + 60 + k * 90, 1 + k * 0.15)); add('ding', BLOCKS.fall + BLOCKS.clear); if (blockSinks(s)) add('bdDrop', BLOCKS.fall + BLOCKS.clear + BLOCKS.sink - 40, 0.8); }
  if (s.battle && s.junk) add(s.hit ? 'crash' : 'bdDrop', BLOCKS.fall + BLOCKS.clear + (blockSinks(s) ? BLOCKS.sink : 0) + BLOCKS.sink - 20, 0.8);
}
