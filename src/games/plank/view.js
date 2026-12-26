// Tippy Plank: the screen, the miniature, the move's words and sounds, and this phone's pick of a thing.
// A seesaw on a pivot: the plank leans by the weights on it (X's side the left end, O's the right), each spot a box
// on the plank holding a crate (its weight on it) or a balloon tied to it (its lift on it). Under it a meter of the
// lean, from X's tip at the left to O's at the right, then the things on show: a tap picks one (the first is picked
// already), a tap on a ringed spot puts it there (that is the move). A move plays from its flash: the thing comes
// down onto its spot (PLKT.drop), the plank swings to its new lean (tilt), a tip-over swings it right down (fall).
import { PLKT, plankFree, plankLean, plankPos } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, mv, state } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { markSvgG } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the pick is this phone's alone: the move plays from its flash
export const PLKV = { max: 11, over: 21 };                         // degrees: the plank's lean at the tipping point, and tipped right over
let sel = null;                                                     // this phone's pick: { sq, key, k }
const keyOf = m => m.items.join(',') + ':' + m.sp.join(',');
const picked = (mini, sq) => (sel && sel.sq === sq && sel.key === keyOf(mini) && sel.k < mini.items.length ? sel.k : 0);
function pickAct(el) {
  const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini;
  if (!m || m.type !== 'plank' || state.flash || state.done || blocked()) return;
  sel = { sq: state.zoom, key: keyOf(m), k: Number(el.dataset.k) || 0 }; SND.play('tpkPick'); haptic('tap'); render();
}
export const actions = { 'tpk-pick': el => { ownPress(); pickAct(el); } };
export const plankAngle = (lean, tip, over) => (over ? Math.sign(lean) * PLKV.over : Math.max(-1, Math.min(1, lean / tip)) * PLKV.max);
const itemName = v => (v > 0 ? `a crate of ${v}` : `a balloon of ${-v}`);
const thing = (v, cls) => (v > 0
  ? `<i class="tpkit crate${cls ? ' ' + cls : ''}" aria-hidden="true"><svg viewBox="0 0 40 40"><rect x="4" y="6" width="32" height="30" rx="4"/><path d="M4 16h32M4 26h32"/></svg><b>${v}</b></i>`
  : `<i class="tpkit balloon${cls ? ' ' + cls : ''}" aria-hidden="true"><svg viewBox="0 0 40 60"><path class="str" d="M20 38q-4 8 0 20"/><ellipse cx="20" cy="20" rx="15" ry="18"/><path class="knot" d="M17 38h6l-3-4z"/></svg><b>${-v}</b></i>`);
const words = s => (s.over ? 'Tipped!' : s.full ? (s.w ? 'Full: it leans!' : 'Dead level') : '');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const s = a && a.plk ? a.plk : null, o = { view, locked, turn }, k = mini.k, open = !view && !locked && !s && !d, by = s ? a.by : turn;
  const free = open ? plankFree(mini) : [], pk = open ? picked(mini, state.zoom) : -1, lean = plankLean(k, mini.sp), T = PLKT.drop;
  const ended = !!(mini.last && (mini.last.over || mini.last.full)), over = ended && mini.last.over;
  const ang = plankAngle(lean, mini.tip, over), from = s ? plankAngle(s.from, mini.tip, false) : ang;
  const tal = p => arcTally(p, o, `<span class="tpkside">${p === 'X' ? '◀ wins on the left' : 'wins on the right ▶'}</span>`);
  const spots = mini.sp.map((v, i) => {
    const pos = plankPos(k, i), fresh1 = s && s.at === i, name = `Spot ${Math.abs(pos)} on ${pos < 0 ? NT('X') : NT('O')}'s side`;
    const inner = `<i class="tpkn">${Math.abs(pos)}</i>${v ? `<span class="tpkon${fresh1 ? ' drop' : ''}"${fresh1 ? ` style="--t:${T}ms"` : ''}>${thing(v)}</span>` : ''}`;
    return free.includes(i) ? `<button class="tpks way ${turn}" data-act="move" ${mv({ k: pk, at: i })} aria-label="Put it on ${name}">${inner}</button>` : `<div class="tpks${v ? '' : ' free'}" role="img" aria-label="${name}: ${v ? itemName(v) : 'empty'}">${inner}</div>`;
  }).join('');
  const mid = `<i class="tpkmid" aria-hidden="true"></i>`;
  const plank = `<div class="tpkplank${s ? ' swing' : ''}" style="--ang:${ang.toFixed(2)}deg;--a0:${from.toFixed(2)}deg;--t:${T}ms;--tilt:${PLKT.tilt + (s && s.over ? PLKT.fall * 0.5 : 0)}ms;--k:${k}">${spots.slice(0)}${mid}</div>`;
  const pct = Math.max(-1, Math.min(1, lean / mini.tip)), was = s ? Math.max(-1, Math.min(1, s.from / mini.tip)) : pct;
  const meter = `<div class="tpkmeter" role="img" aria-label="The lean: ${Math.abs(lean)} of ${mini.tip} towards ${lean < 0 ? NT('X') : lean > 0 ? NT('O') : 'nobody'}"><i class="tpkmx"></i><i class="tpkmo"></i><i class="tpkmk${s ? ' move' : ''}" style="--p:${(50 + pct * 50).toFixed(1)}%;--p0:${(50 + was * 50).toFixed(1)}%;--t:${T}ms;--tilt:${PLKT.tilt}ms"></i><i class="tpkm0"></i></div>`;
  const w = s ? words(s) : '', line = w ? `<p ${lateAt('tpkline ' + (s.w ? 'ok' : 'no'), T + PLKT.tilt)} role="status">${w}</p>` : '<p class="tpkline"></p>';
  const items = s ? (s.next != null ? mini.items : []) : ended ? [] : mini.items;
  const tray = `<div class="tpktray">${items.map((v, j) => {
    const fresh2 = s && s.k === j, body = `${thing(v)}`;
    return open ? `<button class="tpkh ${turn}${pk === j ? ' on' : ''}${fresh2 ? ' new' : ''}" data-act="tpk-pick" data-k="${j}" aria-pressed="${pk === j}" aria-label="Take ${itemName(v)}">${body}</button>` : `<div class="tpkh off${fresh2 ? ' new' : ''}"${fresh2 ? ` style="--t:${T + PLKT.tilt}ms"` : ''} role="img" aria-label="${itemName(v)}">${body}</div>`;
  }).join('')}</div>`;
  return `<div class="g-tpk pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="tpkbox"><div class="tpkscene">${plank}<i class="tpkpivot" aria-hidden="true"></i><i class="tpkfloor" aria-hidden="true"></i></div></div>${meter}${line}${tray}</div>`;
}
// The miniature: the plank at its lean on its pivot, a square a crate and a ring a balloon, each side's mark at its end.
export function miniature(mini, final) {
  const k = mini.k, n = 2 * k, lean = plankLean(k, mini.sp), over = !!(mini.last && mini.last.over), ang = plankAngle(lean, mini.tip, over), u = 52 / n;
  let gx = `<rect class="ttpb" x="4" y="-2" width="52" height="4" rx="2"/>`;
  mini.sp.forEach((v, i) => { const x = 4 + (i + 0.5) * u; if (v > 0) gx += `<rect class="ttpc" x="${(x - u * 0.36).toFixed(1)}" y="${(-2 - u * 0.72 * (0.6 + v * 0.2)).toFixed(1)}" width="${(u * 0.72).toFixed(1)}" height="${(u * 0.72 * (0.6 + v * 0.2)).toFixed(1)}" rx="1"/>`; else if (v < 0) gx += `<path class="ttps" d="M${x.toFixed(1)} -2v-7"/><circle class="ttpl" cx="${x.toFixed(1)}" cy="${(-9 - u * 0.4).toFixed(1)}" r="${(u * 0.4 * (0.8 - v * 0.12)).toFixed(1)}"/>`; });
  const marks = `<g class="ttpm X" transform="translate(7 30)">${markSvgG('X', 3.4)}</g><g class="ttpm O" transform="translate(53 30)">${markSvgG('O', 3.4)}</g>`;
  return `<div class="ttpkw" aria-label="Tippy Plank: leaning ${lean < 0 ? 'X' : lean > 0 ? 'O' : 'nobody'}'s way, ${Math.abs(lean)} of ${mini.tip}"><svg viewBox="0 0 60 40" aria-hidden="true"><path class="ttpv" d="M30 22l-6 12h12z"/><g transform="translate(0 21) rotate(${ang.toFixed(1)} 30 0)">${gx}</g>${marks}</svg></div>`;
}
export function moveText(f, who) { const s = f.plk; return !s ? `${who} placed a thing` : `${who} put ${itemName(s.item)} on the plank${s.over ? ': it tipped' : ''}`; }
export function sounds(f, add, won, mini, last) {
  const s = f.plk; if (!s) return;
  add(s.item > 0 ? 'tpkCrate' : 'tpkBalloon', PLKT.drop * 0.8);
  if (s.lean !== s.from) add('tpkCreak', PLKT.drop);
  if (s.over) add('tpkTip', PLKT.drop + PLKT.tilt * 0.6);
}
