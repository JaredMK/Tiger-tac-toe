// Thin Ice: the screen, the miniature, the move's words and sounds, and this phone's turn in the making.
// The sheet from above: square ice tiles on dark water (a tile gone is open water), a penguin each (an original
// drawing: a round black bird with a white belly, a scarf in its player's color and their drawn mark on the belly).
// A turn is a draft, sent only with Smash!: first the step (the tiles the penguin can slide to carry a dot; a tap
// stands a ghost penguin there, a tap on it takes it back), then the tile to smash (any tile with no penguin on it; a
// tap marks it with a crack, another tile moves the mark). The move plays from its flash for everyone: the penguin
// slides (ICET.step), the tile cracks and sinks (crack, sink), a trapped penguin shakes.
import { ICET, iceBreaks, iceSteps, iceStepsOf } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, state } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { markSvgG } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is the step and the tile: shown from the flash
const penguin = (p, cls) => `<i class="icep ${p}${cls ? ' ' + cls : ''}" aria-hidden="true"><svg viewBox="0 0 40 40"><ellipse class="icesh" cx="20" cy="36" rx="11" ry="2.600"/><path class="icebd" d="M20 4c8 0 12 7 12 16s-4 15-12 15S8 29 8 20 12 4 20 4z"/><path class="icefl" d="M8.500 18c-4 2-5 7-4 10 2-1 4-3 5-5zM31.500 18c4 2 5 7 4 10-2-1-4-3-5-5z"/><ellipse class="icebl" cx="20" cy="23" rx="7.600" ry="9.500"/><circle class="iceey" cx="16" cy="11.500" r="1.700"/><circle class="iceey" cx="24" cy="11.500" r="1.700"/><path class="icebk" d="M17.500 14.500h5L20 18z"/><path class="icesc" d="M10.500 17.500q9.500 4 19 0v3.600q-9.500 4-19 0z"/><g transform="translate(20 26)">${markSvgG(p, 3.300)}</g><path class="iceft" d="M13 34.500h5.500M21.500 34.500H27"/></svg></i>`;
let draft = null;                                                   // this phone's turn in the making: { sq, p, key, s (the step, or null), b (the tile, or null) }
const keyOf = m => m.tiles + ':' + m.at.X + ':' + m.at.O;
const draftFor = (sq, p, mini) => (draft && draft.sq === sq && draft.p === p && draft.key === keyOf(mini) ? draft : null);
const live = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'thinice' && !state.flash && !state.done && !blocked() ? m : null; };
function cellAct(el) {
  const m = live(); if (!m) return;
  const p = state.turn, i = Number(el.dataset.c), dr = draftFor(state.zoom, p, m);
  if (!dr || dr.s == null) {
    if (!iceSteps(m, p).includes(i)) return;
    draft = { sq: state.zoom, p, key: keyOf(m), s: i, b: null }; SND.play('iceStep'); haptic('tap'); render(); return;
  }
  if (i === dr.s) { draft = null; SND.play('iceStep', { rate: 0.8 }); haptic('tap'); render(); return; }   // the step taken back
  if (!iceBreaks(m, p, dr.s).includes(i)) return;
  dr.b = dr.b === i ? null : i; SND.play('iceMark'); haptic('tap'); render();
}
function undoAct() { if (!draft) return; if (draft.b != null) draft.b = null; else draft = null; SND.play('iceStep', { rate: 0.8 }); render(); }
function goAct() {
  const m = live(), dr = m && draftFor(state.zoom, state.turn, m); if (!dr || dr.s == null) return;
  const can = iceBreaks(m, state.turn, dr.s); if (can.length && dr.b == null) return;
  const move = { s: dr.s, b: can.length ? dr.b : -1 }; draft = null; attemptMove(move);
}
export const actions = { 'ice-cell': el => { ownPress(); cellAct(el); }, 'ice-undo': () => { ownPress(); undoAct(); }, 'ice-go': () => { ownPress(); goAct(); } };
const pips = (p, n) => `<span class="icefree${n <= 1 ? ' low' : ''}" aria-label="${n} ${n === 1 ? 'step' : 'steps'} open"><b>${n}</b> ${n === 1 ? 'step open' : 'steps open'}</span>`;   // (words, not pips: a row of pips read as a score)
const words = l => (l.w === l.by ? 'Trapped!' : l.w ? 'Stuck yourself!' : '');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const n = mini.n, s = a && a.ice ? a.ice : null, o = { view, locked, turn }, open = !view && !locked && !s && !d;
  const dr = open ? draftFor(state.zoom, turn, mini) : null, steps = open && !(dr && dr.s != null) ? iceSteps(mini, turn) : [], brk = dr && dr.s != null ? iceBreaks(mini, turn, dr.s) : [];
  const by = s ? a.by : turn, T = ICET.step, gone = s ? [s.b].concat(s.melt ? [s.from] : []).filter(i => i >= 0) : [];
  const free = p => iceStepsOf(n, mini.king !== false, mini.tiles, mini.at[p], mini.at[p === 'X' ? 'O' : 'X']).length;
  const tal = p => arcTally(p, o, pips(p, free(p)));
  const cells = Array.from({ length: n * n }, (_, i) => {
    const r = Math.floor(i / n), c = i % n, on = mini.tiles[i] === '1', sink = gone.includes(i), who = ['X', 'O'].find(p => mini.at[p] === i && !(dr && dr.s != null && p === turn));
    const at = `row ${r + 1}, column ${c + 1}`, ghost = dr && dr.s === i, mark = dr && dr.b === i;
    let inner = '';
    if (who) { const moved = s && s.by === who, lost = s && s.w && s.w !== who; inner += `<i class="icemv${moved ? ' slide' : ''}${lost ? ' shake' : ''}"${moved ? ` style="--dx:${s.from % n - c};--dy:${Math.floor(s.from / n) - r};--t:${T}ms"` : lost ? ` style="--t:${T + (s.b >= 0 ? ICET.crack + ICET.sink : 0)}ms"` : ''}>${penguin(who)}</i>`; }
    if (ghost) inner += `<i class="icemv">${penguin(turn, 'ghost')}</i>`;
    if (dr && dr.s != null && mini.at[turn] === i) inner += `<i class="icemv">${penguin(turn, 'left')}</i>`;
    if (mark) inner += '<svg class="icecrk" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 8l9 9-4 6 9 3-3 8M20 26l10-6 4 5M15 17l8-9"/></svg>';
    const tile = on || sink ? `<i class="icet${sink ? ' sink' : ''}"${sink ? ` style="--t:${T}ms;--c:${ICET.crack}ms;--s:${ICET.sink}ms"` : ''}></i>` : '';
    const cls = `icec${on ? '' : ' gone'}`;
    if (steps.includes(i)) return `<button class="${cls} way ${turn}" data-act="ice-cell" data-c="${i}" aria-label="Slide to ${at}">${tile}<i class="icedot"></i>${inner}</button>`;
    if (ghost) return `<button class="${cls} pend ${turn}" data-act="ice-cell" data-c="${i}" aria-label="${at}: tap to take the step back">${tile}${inner}</button>`;
    if (brk.includes(i)) return `<button class="${cls} brk${mark ? ' on' : ''}" data-act="ice-cell" data-c="${i}" aria-label="${mark ? 'Marked to smash' : 'Smash'} ${at}">${tile}${inner}</button>`;
    return `<div class="${cls}" role="img" aria-label="${at}: ${who ? NT(who) + "'s penguin" : on ? 'ice' : 'water'}">${tile}${inner}</div>`;
  }).join('');
  const w = s ? words(s) : '', hint = !s && dr && dr.s != null && dr.b == null && brk.length ? 'Now pick a tile to smash' : '';
  const line = w ? `<p ${lateAt('iceline ' + (s.w === s.by ? 'ok' : 'no'), T + (s.b >= 0 ? ICET.crack + ICET.sink : 0))} role="status">${w}</p>` : `<p class="iceline hint">${hint}</p>`;
  const ready = dr && dr.s != null && (dr.b != null || !brk.length);
  const ctl = open ? `<div class="icectl"><button class="icebt" data-act="ice-undo"${dr ? '' : ' disabled'}>Undo</button><button class="icebt go ${turn}" data-act="ice-go"${ready ? '' : ' disabled'}>Smash!</button></div>` : '<div class="icectl"></div>';
  return `<div class="g-ice pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="icebox"><div class="icegrid" style="--n:${n}">${cells}</div></div>${line}${ctl}</div>`;
}
// The miniature: the sheet's tiles and open water, each penguin a disc in its player's color with their mark.
export function miniature(mini, final) {
  const n = mini.n, u = 60 / n; let gx = '<rect class="ticw" x="0" y="0" width="60" height="60" rx="5"/>';
  for (let i = 0; i < n * n; i++) if (mini.tiles[i] === '1') gx += `<rect class="tict" x="${(i % n * u + 1).toFixed(1)}" y="${(Math.floor(i / n) * u + 1).toFixed(1)}" width="${(u - 2).toFixed(1)}" height="${(u - 2).toFixed(1)}" rx="2.400"/>`;
  for (const p of ['X', 'O']) { const i = mini.at[p]; gx += `<g class="ticp ${p}" transform="translate(${((i % n + 0.5) * u).toFixed(1)} ${((Math.floor(i / n) + 0.5) * u).toFixed(1)})"><circle r="${(u * 0.36).toFixed(1)}"/>${markSvgG(p, u * 0.17)}</g>`; }
  const left = [...mini.tiles].filter(c => c === '1').length;
  return `<div class="ticew" aria-label="Thin Ice: ${left} tiles left"><svg viewBox="0 0 60 60" aria-hidden="true">${gx}</svg></div>`;
}
export function moveText(f, who) { const l = f.ice; return !l ? `${who} moved` : l.w === l.by ? `${who} trapped the other penguin` : l.w ? `${who} got stuck` : `${who} slid and smashed a tile`; }
export function sounds(f, add, won, mini, last) {
  const l = f.ice; if (!l) return;
  add('iceSlide', 0);
  if (l.b >= 0) { add('iceCrack', ICET.step); add('iceSplash', ICET.step + ICET.crack); }
  if (l.w) add('iceTrap', ICET.step + (l.b >= 0 ? ICET.crack + ICET.sink : 0));
}
