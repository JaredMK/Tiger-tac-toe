// Blocks: the screen, the miniature, the move's words and sounds, and this phone's shape in hand.
// The shared board is a 9 by 9 or 6 by 6 grid in nine boxes, as on a number puzzle: the blocks it was dealt with are
// plain stone, every block a player laid is in that player's colour. Under it the turn's three shapes (a shape with no
// room anywhere is greyed) and Place. The mover taps a shape to pick it up and taps or drags on the board to put its
// ghost where they want it (the marked, filled block is the anchor; the ghost keeps inside the board; over taken cells it is hatched and cannot be placed; the
// rows, columns and boxes it would clear light up); only Place is the move (`{ k, r, c }`), so trying places costs
// nothing and is never sent. A move plays from the move itself, for everyone (rules.js BLOX): the shape pops down
// (BLOX.place), then each line or box it filled flashes and goes, one after the other (BLOX.step apart, BLOX.clear
// each), the mover's pips filling as the last one goes. Everything is timed from the move's event (the cells' --t).
// The miniature: the board as tinted cells beside each player's clears as pips.
import { BLOX, SHAPES, bloxAny, bloxCfg, bloxFits, bloxLine, bloxMs, bloxOffer, bloxTry } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { app, state } from '../../ui/app.js';
import { arcTally, lateAt, pips } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // trying places is never sent: the move plays from the flash

let draft = null;                                                  // the shape and marked cell being positioned on this phone
let hooked = false, drag = null;
const sameDraft = mini => draft && draft.match === state.id && draft.game === state.online?.game && draft.seed === mini.seed && draft.p === state.turn && draft.sq === state.zoom && draft.t === mini.t;
const cur = () => { const sq = state.squares && state.squares[state.zoom], mini = sq && sq.mini; return mini && mini.type === 'blox' && sameDraft(mini) && !state.flash && !state.done ? mini : null; };
function hand(mini, offer) {
  if (!sameDraft(mini)) { const k = offer.findIndex(id => bloxAny(mini.cells, SHAPES[id])); draft = { match: state.id, game: state.online?.game, seed: mini.seed, p: state.turn, sq: state.zoom, t: mini.t, k: k < 0 ? 0 : k, at: null }; drag = null; }
  return draft;
}
// A real block nearest the middle is the anchor, never an L's empty corner.
export function bloxAnchor(s) {
  const r = (s.h - 1) / 2, c = (s.w - 1) / 2;
  return s.cells.reduce((best, cell) => (cell[0] - r) ** 2 + (cell[1] - c) ** 2 < (best[0] - r) ** 2 + (best[1] - c) ** 2 ? cell : best, s.cells[0]);
}
// Edge adjustments keep the whole shape inside; the dot shows its actual anchor.
function ghost(mini, offer, p) {
  if (!draft || draft.at == null) return null;
  const B9 = bloxCfg(mini).n, s = SHAPES[offer[draft.k]], [ar, ac] = bloxAnchor(s);
  const r = Math.max(0, Math.min(B9 - s.h, Math.floor(draft.at / B9) - ar)), c = Math.max(0, Math.min(B9 - s.w, (draft.at % B9) - ac));
  const at = s.cells.map(([dr, dc]) => (r + dr) * B9 + c + dc), ok = bloxFits(mini.cells, s, r, c), will = new Set();
  if (ok) for (const [kind, i] of bloxTry(mini.cells, s, r, c, p).lines) for (const k of bloxLine(kind, i, bloxCfg(mini).n)) will.add(k);
  return { r, c, anchor: (r + ar) * B9 + c + ac, at: new Set(at), ok, will };
}
// The ghost moved without a redraw (a drag: the cells under the finger must stay the ones the press began on).
function paint(mini) {
  const grid = app && app.querySelector ? app.querySelector('.bxgrid.live') : null; if (!grid) return;
  const g = ghost(mini, bloxOffer(mini), state.turn);
  const n = bloxCfg(mini).n;
  for (const el of grid.querySelectorAll('.bxc')) {
    const k = Number(el.dataset.i);
    el.classList.toggle('gh', !!g && g.at.has(k)); el.classList.toggle('bad', !!g && !g.ok && g.at.has(k)); el.classList.toggle('will', !!g && g.will.has(k)); el.classList.toggle('anchor', !!g && g.anchor === k);
    const label = `Row ${Math.floor(k / n) + 1}, column ${(k % n) + 1}${mini.cells[k] ? ': taken' : ''}${g && g.anchor === k ? ', marked block' : ''}`;
    if (el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
  }
  const go = app.querySelector('.bxgo'); if (go) go.disabled = !(g && g.ok);
  const hint = app.querySelector('.bxline.hint'); if (hint) hint.textContent = previewHint(g);
}
function setAt(mini, k, loud) {
  const B9 = bloxCfg(mini).n;
  if (!(k >= 0 && k < B9 * B9) || draft.at === k) return false;
  draft.at = k; if (loud) { SND.play('rtTick'); haptic('tap'); }
  return true;
}
export const actions = {
  'bx-pick': b => { const mini = cur(); if (!mini) return; const k = Number(b.dataset.k); if (!(k >= 0) || draft.k === k) return; draft.k = k; ownPress(); SND.play('pop'); haptic('tap'); render(); },
  'bx-at': b => { const mini = cur(); if (!mini) return; ownPress(); if (setAt(mini, Number(b.dataset.i), true)) render(); },
  'bx-go': () => { const mini = cur(); if (!mini) return; const g = ghost(mini, bloxOffer(mini), state.turn); if (!g || !g.ok) return; ownPress(); attemptMove({ k: draft.k, r: g.r, c: g.c }); },
};
// The drag: a press on the board that moves on carries the ghost with it, cell by cell.
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => { const el = e.target.closest && e.target.closest('.bxgrid.live .bxc[data-i]'); drag = el && cur() ? { id: e.pointerId } : null; }, { passive: true });
  app.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id || typeof document === 'undefined' || !document.elementFromPoint) return;
    const mini = cur(); if (!mini) { drag = null; return; }
    const under = document.elementFromPoint(e.clientX, e.clientY), el = under && under.closest ? under.closest('.bxgrid.live .bxc[data-i]') : null;
    if (el && setAt(mini, Number(el.dataset.i), false)) paint(mini);
  }, { passive: true });
  const end = e => { if (drag && e.pointerId === drag.id) drag = null; };
  app.addEventListener('pointerup', end); app.addEventListener('pointercancel', end);
}
const shapeSvg = s => { const u = 10, x0 = (5 - s.w) * u / 2, y0 = (5 - s.h) * u / 2, [ar, ac] = bloxAnchor(s); return `<svg class="bxs" viewBox="0 0 50 50" aria-hidden="true">${s.cells.map(([r, c]) => `<rect x="${x0 + c * u + 0.7}" y="${y0 + r * u + 0.7}" width="8.6" height="8.6" rx="2"/>`).join('')}<circle class="bxanchor" cx="${x0 + ac * u + 5}" cy="${y0 + ar * u + 5}" r="2.1"/></svg>`; };
const previewHint = gh => !gh ? 'Dot marks the block you position' : gh.ok ? 'Preview · Place to confirm' : 'Blocked · try another spot';
const words = l => (!l || !l.lines.length ? '' : l.lines.length === 1 ? (l.lines[0][0] === 'r' ? 'Row cleared!' : l.lines[0][0] === 'c' ? 'Column cleared!' : 'Box cleared!') : `${l.lines.length} clears!`);
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = bloxCfg(mini), B9 = c.n, s = a && a.bx ? a.bx : null, o = { view, locked, turn }, rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  const by = s ? s.by : turn, mine = !view && !locked && !s && !d, end = s ? bloxMs(s) : 0;
  const tal = p => arcTally(p, o, pips(p, mini.got[p], c.clears, !!(s && s.by === p && s.to > s.from), end - BLOX.clear / 2));
  let cells = mini.cells, clrAt = new Map(), laid = new Set(), offer, gh = null, pickK = -1;
  if (s) {                                                         // the move playing: the board with the shape on it and the lines it filled still there, going one after the other
    cells = mini.cells.slice(); for (const [k, v] of s.gone) cells[k] = v; for (const k of s.at) cells[k] = s.by;
    s.lines.forEach(([kind, i], j) => { for (const k of bloxLine(kind, i, bloxCfg(mini).n)) if (!clrAt.has(k)) clrAt.set(k, BLOX.place + j * BLOX.step); });
    laid = new Set(s.at);
    const before = cells.slice(); for (const k of s.at) before[k] = null;
    offer = bloxOffer(Object.assign({}, mini, { t: s.t, cells: before })); pickK = s.k;
  } else {
    offer = bloxOffer(mini);
    if (mine) { pickK = hand(mini, offer).k; gh = ghost(mini, offer, turn); }
  }
  const cell = k => {
    const v = cells[k], cls = `bxc${v ? ' f ' + v : ''}${laid.has(k) ? ' new' : ''}${clrAt.has(k) ? ' clr' : ''}${rest && rest.at.includes(k) && v ? ' last' : ''}${gh && gh.at.has(k) ? ' gh' + (gh.ok ? '' : ' bad') : ''}${gh && gh.will.has(k) ? ' will' : ''}${gh && gh.anchor === k ? ' anchor' : ''}`;
    const st = clrAt.has(k) ? ` style="--t:${clrAt.get(k)}ms"` : '';
    return mine ? `<button class="${cls}" data-act="bx-at" data-i="${k}" aria-label="Row ${Math.floor(k / B9) + 1}, column ${(k % B9) + 1}${v ? ': taken' : ''}${gh && gh.anchor === k ? ', marked block' : ''}"${st}></button>` : `<i class="${cls}" data-i="${k}"${st}></i>`;
  };
  let boxes = '';
  for (let b = 0; b < 9; b++) boxes += `<div class="bxbox" style="grid-template-columns:repeat(${c.box},minmax(0,1fr));grid-template-rows:repeat(${c.box},minmax(0,1fr))">${bloxLine('b', b, B9).map(cell).join('')}</div>`;
  const tray = offer.map((id, k) => { const fits = s ? true : bloxAny(mini.cells, SHAPES[id]); return `<button class="bxpick${k === pickK ? ' on' : ''}${fits ? '' : ' no'}" data-act="bx-pick" data-k="${k}"${mine && fits ? '' : ' disabled'} aria-label="Shape ${k + 1} of ${offer.length}: ${SHAPES[id].size} block${SHAPES[id].size === 1 ? '' : 's'}${fits ? '' : ', no room'}"${k === pickK ? ' aria-pressed="true"' : ''}>${shapeSvg(SHAPES[id])}</button>`; }).join('');
  const txt = words(l), line = s ? `<p ${lateAt('bxline', BLOX.place)} role="status">${txt}</p>` : `<p class="bxline${mine ? ' hint' : ''}"${mine ? ' role="status"' : ''}>${mine ? previewHint(gh) : txt}</p>`;
  const ctl = `<div class="bxctl" style="--k:${offer.length}">${tray}<button class="big ${turn} bxgo" data-act="bx-go"${mine && gh && gh.ok ? '' : ' disabled'}>Place</button></div>`;
  return `<div class="g-bx pc-${by}"><div class="ctals">${tal('X')}${tal('O')}</div><div class="bxwrap"><div class="bxgrid${mine ? ' live' : ''}${s ? ' play' : ''}" style="--pl:${BLOX.place}ms;--cl:${BLOX.clear}ms"${mine ? '' : ` role="img" aria-label="The board: ${mini.cells.filter(Boolean).length} of ${B9 * B9} cells filled"`}>${boxes}</div></div>${line}${ctl}</div>`;
}
// The miniature: the board as tinted cells (stone for the dealt blocks, each player's own in their colour) in its nine boxes, beside each player's clears as pips.
export function miniature(mini, final) {
  const c = bloxCfg(mini), B9 = c.n, u = 4.6, gap = 0.9, at = i => 1.6 + i * u + Math.floor(i / c.box) * gap;
  let cells = '';
  mini.cells.forEach((v, k) => { cells += `<rect class="tbxc ${v || 'e'}" x="${at(k % B9).toFixed(1)}" y="${at(Math.floor(k / B9)).toFixed(1)}" width="${(u - 0.5).toFixed(1)}" height="${(u - 0.5).toFixed(1)}" rx=".8"/>`; });
  const W = (at(B9 - 1) + u + 1.1).toFixed(1), art = `<svg class="tbx" viewBox="0 0 ${W} ${W}"><rect class="tbxb" x=".7" y=".7" width="${(W - 1.4).toFixed(1)}" height="${(W - 1.4).toFixed(1)}" rx="3"/>${cells}</svg>`;
  return thumbArt(art, pipRows(mini.got, c.clears), 'tbxw', `Blocks: X ${mini.got.X}, O ${mini.got.O} of ${c.clears} clears`);
}
export function moveText(f, who) { const s = f.bx; return s && s.lines.length ? `${who} cleared ${s.lines.length === 1 ? (s.lines[0][0] === 'r' ? 'a row' : s.lines[0][0] === 'c' ? 'a column' : 'a box') : s.lines.length + ' lines'}` : `${who} placed a shape`; }
// The shape set down, then a rising sweep for each line as it goes, a chime as the last one does.
export function sounds(f, add, won, mini, last) {
  const s = f.bx; if (!s) return;
  add('bxPlace', BLOX.place * 0.4);
  s.lines.forEach((_, j) => add('bxClear', BLOX.place + j * BLOX.step + 60, 1 + j * 0.16));
  if (s.lines.length) add('ding', bloxMs(s) - 80);
}
