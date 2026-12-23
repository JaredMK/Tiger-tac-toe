// Stack Trail: the screen, the miniature, the move's words and sounds.
// A teal tray of n by n spots; a stack is drawn as its chips one on another, bottom first (a plain stone grey, a
// player's chip in their colour, the top one with their drawn mark), its height beside it. A turn is a draft on this
// phone: a tap on a stack (`strail-pick`) puts the mover's chip on it and lifts it (the spot is left empty, the chips
// in hand show under the tray in the order they will be left, the next one ringed), then a tap on a ringed spot
// (`strail-go`) leaves the bottom chip there, and so on; Undo takes a step back, and Place sends the whole walk once
// the last chip is down. Only Place is sent, so a replay plays the move from its flash (`replay.synth` gives none):
// the chip set on the stack (SKT.place), the stack lifted (SKT.lift), then a step a spot (SKT.step each), the stack in
// hand sliding over and a chip staying behind as it lands. A spot's looks over the move are layers, one on show at a
// time (from --a to --b ms), all timed from the move's event (the stylesheet's [strail] block), nothing from a render.
// The miniature: the tray with each stack's top as a disc, over each player's best line as a bar.
import { SKT, sktLines, sktMs, sktNext, sktPathOk, sktPlay, sktTop } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { mv, state } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { markSvgG, thumbArt } from '../../ui/thumbs.js';
import { barRows } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is its stack and its walk: shown from the flash
let draft = null;                                                  // this phone's walk so far: { sq, p, n, c, path }
const draftFor = (sq, p, mini) => (draft && draft.sq === sq && draft.p === p && draft.n === mini.moves && mini.st[draft.c] ? draft : null);
const live = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'strail' && !state.flash && !state.done && !blocked() ? m : null; };
function pickAct(el) {
  const m = live(); if (!m) return;
  const p = state.turn, c = Number(el.dataset.k);
  if (!(c >= 0 && c < m.st.length) || !m.st[c] || !(m.left[p] > 0)) return;
  const dr = draftFor(state.zoom, p, m);
  if (dr && dr.path.length) return;
  if (dr && dr.c === c) { draft = null; SND.play('skLift', { rate: 0.8 }); render(); return; }   // put back
  draft = { sq: state.zoom, p, n: m.moves, c, path: [] }; SND.play('skPlace'); haptic('tap'); render();
}
function goAct(el) {
  const m = live(), dr = m && draftFor(state.zoom, state.turn, m); if (!dr) return;
  const k = Number(el.dataset.k), len = m.st[dr.c].length + 1;
  if (dr.path.length >= len || !sktNext(m.n, dr.c, dr.path).includes(k)) return;
  dr.path.push(k); SND.play('skDrop', { rate: Math.min(1.8, 1 + (dr.path.length - 1) * 0.09) }); haptic('tap'); render();
}
function undoAct() {
  const m = live(), dr = m && draftFor(state.zoom, state.turn, m); if (!dr) return;
  if (dr.path.length) dr.path.pop(); else draft = null;
  SND.play('skLift', { rate: 0.8 }); render();
}
export const actions = { 'strail-pick': el => { ownPress(); pickAct(el); }, 'strail-go': el => { ownPress(); goAct(el); }, 'strail-undo': () => { ownPress(); undoAct(); } };

// A stack, drawn: its chips one on another from the spot's foot, thinner the taller it is; the top one carries its mark.
const KIND = { N: 'n', X: 'x', O: 'o' };
export function stackSvg(str, cls) {
  const h = str.length; if (!h) return '';
  const th = Math.min(6, 25 / h), edge = Math.min(3, th * 0.72);
  let out = '';
  for (let i = 0; i < h; i++) {
    const cy = (35 - i * th).toFixed(2), k = KIND[str[i]] || 'n';
    out += `<ellipse class="ske ${k}" cx="20" cy="${(35 - i * th + edge).toFixed(2)}" rx="14.5" ry="6"/><ellipse class="skf ${k}" cx="20" cy="${cy}" rx="14.5" ry="6"/>`;
  }
  const top = str[h - 1], ty = (35 - (h - 1) * th).toFixed(2);
  if (top !== 'N') out += `<g class="skm ${KIND[top]}" transform="translate(20 ${ty}) scale(1 .42)">${markSvgG(top, 7)}</g>`;
  return `<svg class="skst${cls ? ' ' + cls : ''}" viewBox="0 0 40 44" aria-hidden="true">${out}</svg>`;
}
const count = str => (str.length > 1 ? `<b class="skn">${str.length}</b>` : '');
const WHO = { N: 'a plain stone', X: 'X', O: 'O' };
const sayStack = str => (str ? `${str.length} high, ${WHO[sktTop(str)]} on top` : 'empty');
// A chip in the hand strip under the tray (seen from above).
const chip = (ch, cls) => `<i class="skh ${KIND[ch] || 'n'}${cls ? ' ' + cls : ''}">${ch === 'N' ? '' : `<svg viewBox="-10 -10 20 20" aria-hidden="true">${markSvgG(ch, 5)}</svg>`}</i>`;
// A move's looks, spot by spot: [{ a: from (ms), str }] in order, and the stack in hand's flights [{ a, from, to, str }].
export function sktLayers(s, n) {
  const cur = s.pre.slice(), all = s.pre[s.c] + s.by, t0 = SKT.place + SKT.lift;
  const lay = cur.map((str, k) => [{ a: 0, str: k === s.c ? all : str, tap: k === s.c }]);
  lay[s.c].push({ a: SKT.place, str: '' }); cur[s.c] = '';
  const fly = [];
  s.path.forEach((k, i) => {
    fly.push({ a: t0 + i * SKT.step, from: i ? s.path[i - 1] : s.c, to: k, str: all.slice(i) });
    cur[k] += all[i];
    lay[k].push({ a: t0 + (i + 1) * SKT.step, str: cur[k], land: true });
  });
  return { lay, fly, all };
}
// Each player's most tops in a run that the other has none in (the miniature's bars, the tallies' pips).
export function sktBest(st, n, L) {
  const out = { X: 0, O: 0 };
  for (const w of sktLines(n, L)) { let x = 0, o = 0; for (const k of w) { const t = sktTop(st[k]); if (t === 'X') x++; else if (t === 'O') o++; } if (!o) out.X = Math.max(out.X, x); if (!x) out.O = Math.max(out.O, o); }
  return out;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const n = mini.n, s = a && a.sk ? a.sk : null, o = { view, locked, turn }, on = !view && !locked && !s && !d, end = s ? sktMs(s) : 0;
  const by = s ? s.by : turn, dr = on ? draftFor(state.zoom, turn, mini) : null;
  const left = p => (s && s.by === p ? `<b class="cnt" data-from="${s.left[p] + 1}" data-delay="0">${s.left[p]}</b>` : `<b>${mini.left[p]}</b>`);
  const tal = p => arcTally(p, o, `<span class="sktal" aria-label="${mini.left[p]} discs left">${chip(p)}<span class="npts">${left(p)}</span></span>`);
  const cellAt = k => `style="grid-area:${Math.floor(k / n) + 1}/${(k % n) + 1}"`, where = k => `Row ${Math.floor(k / n) + 1}, column ${(k % n) + 1}`;
  const win = new Set((s ? s.win : mini.winCells) || []);
  let cells = '', over = '', hand = '', ready = false;
  if (s) {
    const { lay, fly } = sktLayers(s, n);
    cells = lay.map((L, k) => {
      const last = L[L.length - 1];
      const layers = L.map((l, i) => {
        if (!l.str) return '';
        const b = i < L.length - 1 ? L[i + 1].a : null;
        return `<i class="skl${l.tap ? ' tap' : l.land ? ' in' : ''}${b != null ? ' out' : ''}" style="--a:${l.a}ms${b != null ? `;--b:${b}ms` : ''}">${stackSvg(l.str)}${count(l.str)}</i>`;
      }).join('');
      return `<div class="skc${win.has(k) ? ' win late' : ''}" ${cellAt(k)} role="img" aria-label="${where(k)}: ${sayStack(last.str)}">${layers}</div>`;
    }).join('');
    over = `<i class="skfly lift ${s.by}" style="grid-area:${Math.floor(s.c / n) + 1}/${(s.c % n) + 1};--a:${SKT.place}ms">${stackSvg(s.pre[s.c] + s.by)}</i>`;
    for (const fl of fly) over += `<i class="skfly ${s.by}" style="grid-area:${Math.floor(fl.from / n) + 1}/${(fl.from % n) + 1};--a:${fl.a}ms;--dc:${(fl.to % n) - (fl.from % n)};--dr:${Math.floor(fl.to / n) - Math.floor(fl.from / n)}">${stackSvg(fl.str)}</i>`;
  } else {
    const rest = mini.last, can = on && mini.left[turn] > 0;
    const st = dr ? sktPlay(mini.st, turn, dr.c, dr.path) : mini.st, all = dr ? mini.st[dr.c] + turn : '';
    const at = dr ? (dr.path.length ? dr.path[dr.path.length - 1] : dr.c) : -1, done = dr ? dr.path.length >= all.length : false;
    const next = dr && !done ? new Set(sktNext(n, dr.c, dr.path)) : new Set();
    ready = !!dr && done && sktPathOk(mini.st, n, dr.c, dr.path);
    cells = st.map((str, k) => {
      const inner = str ? `<i class="skl">${stackSvg(str)}${count(str)}</i>` : '';
      const mark = `${win.has(k) ? ' win' : ''}${!dr && rest && rest.path && rest.path[rest.path.length - 1] === k ? ' last' : ''}${k === at ? ' at' : ''}${dr && k === dr.c ? ' from' : ''}`;
      if (next.has(k)) return `<button class="skc to ${turn}${mark}" ${cellAt(k)} data-act="strail-go" data-k="${k}" aria-label="${where(k)}: ${sayStack(str)}. Leave a disc here">${inner}</button>`;
      if (can && !dr && str) return `<button class="skc can${mark}" ${cellAt(k)} data-act="strail-pick" data-k="${k}" aria-label="${where(k)}: ${sayStack(str)}. Put your disc on it and lift it">${inner}</button>`;
      if (dr && k === dr.c && !dr.path.length) return `<button class="skc${mark}" ${cellAt(k)} data-act="strail-pick" data-k="${k}" aria-label="${where(k)}: put the stack back">${inner}</button>`;
      return `<div class="skc${mark}" ${cellAt(k)} role="img" aria-label="${where(k)}: ${sayStack(str)}">${inner}</div>`;
    }).join('');
    const inHand = dr ? all.slice(dr.path.length) : can ? turn : '';
    hand = [...inHand].map((ch, i) => chip(ch, dr && !i ? 'nx' : '')).join('');
  }
  const l = s || ((view || d) ? mini.last : null), words = !l || !l.win || !l.win.length ? '' : `${mini.L} in a row!`;
  const line = s ? `<p ${lateAt('skline', end)} role="status">${words}</p>` : `<p class="skline">${words}</p>`;
  const ctl = view ? '' : `<div class="skctl"><button class="skbtn skundo" data-act="strail-undo" aria-label="Undo"${dr ? '' : ' disabled'}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7 4 12l5 5M4.500 12H14a5.500 5.500 0 0 1 0 11h-3" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -3)"/></svg></button><div class="skhand" role="img" aria-label="${dr ? 'Discs in hand' : 'Your disc'}">${hand}</div><button class="skgo big ${turn}" data-act="move" ${ready ? mv({ c: dr.c, path: dr.path.slice() }) : ''}${ready ? '' : ' disabled'}>Place</button></div>`;
  return `<div class="g-skt pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="skbox"><div class="skboard${s ? ' play' : ''}" style="--n:${n};--pl:${SKT.place}ms;--lf:${SKT.lift}ms;--sp:${SKT.step}ms;--end:${end}ms">${cells}${over}</div></div>${line}${ctl}</div>`;
}
// The miniature: the tray with each stack's top as a disc (a taller stack a thicker foot), over each player's best line as a bar.
export function miniature(mini, final) {
  const n = mini.n, c = 40 / n, best = sktBest(mini.st, n, mini.L);
  let spots = '';
  mini.st.forEach((str, k) => {
    const x = 2 + (k % n + 0.5) * c, y = 2 + (Math.floor(k / n) + 0.5) * c, r = c * 0.36;
    spots += `<circle class="tskw" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(c * 0.42).toFixed(1)}"/>`;
    if (str) { const t = KIND[sktTop(str)], up = Math.min(2.2, (str.length - 1) * 0.7); spots += `${up ? `<circle class="tske" cx="${x.toFixed(1)}" cy="${(y + up * 0.5).toFixed(1)}" r="${r.toFixed(1)}"/>` : ''}<circle class="tskd ${t}" cx="${x.toFixed(1)}" cy="${(y - up * 0.5).toFixed(1)}" r="${r.toFixed(1)}"/>`; }
  });
  const art = `<svg class="tsks" viewBox="0 0 44 44" aria-hidden="true"><rect class="tskb" x="1" y="1" width="42" height="42" rx="5"/>${spots}</svg>`;
  return thumbArt(art, barRows(best, mini.L), 'tskv col', `Stack Trail: X ${best.X} in a row, O ${best.O}, ${mini.L} to win`);
}
export function moveText(f, who) { const s = f.sk; return s ? `${who} walked a stack of ${s.path.length} over the tray${s.win && s.win.length ? ' and a line is made' : ''}` : `${who} moved`; }
// The chip set down, the stack lifted, then a tick as each chip is left (climbing), and a chime for a line.
export function sounds(f, add, won, mini, last) {
  const s = f.sk; if (!s) return;
  add('skPlace', 0); add('skLift', SKT.place);
  s.path.forEach((k, i) => add('skDrop', SKT.place + SKT.lift + (i + 1) * SKT.step, Math.min(1.8, 1 + i * 0.09)));
  if (s.win && s.win.length) add('skLine', sktMs(s));
}
