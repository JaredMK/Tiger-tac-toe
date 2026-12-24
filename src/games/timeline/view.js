// History Line: the screen, the miniature, the move's words and sounds.
// The line runs down the screen as cards: a year on its tag and what happened, earliest at the top, with a slot between
// every two (and one at either end). Under it the mover's hand, two cards across, no years, with Place as the grid's last
// cell. A placement on this phone is a draft: tap one of your cards (it lights and the slots open), tap a slot, or drag
// the card there; the card then stands in the slot with a "?" for its year (a tap on it takes it back), then Place.
// A slot's tap reaches half of the card on either side, so anywhere on the line is a slot. A placement played (rules.js
// TLT): the card is set in the slot chosen (TLT.place), a beat, then its year turns up (TLT.judge): right, it stays with
// a tick; wrong, it shakes, that slot closes and the card opens in its own place (TLT.move), and the new event is dealt
// into the hand (TLT.deal). Every moment is timed from the move's event (--t, --j on the pieces; the stylesheet's
// [timeline] block). A line longer than its room scrolls (.hyscroll): the newest placement is brought into view as it
// plays, a wrong one's own place after it (hyFollow). "↑ Earlier" and "↓ Later" are always on show.
// The miniature: a small line of events with one going in, over each player's events left as pips.
import { EVENTS, yearText } from './events.js';
import { TLT, tlCfg, tlMs } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { dur } from '../../core/timer.js';
import { blocked } from '../../net/room.js';
import { REDUCED, app, mv, state } from '../../ui/app.js';
import { arcTally, lateAt, pips } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // a placement is shown from the flash: the event, the gap, the verdict
let draft = null;                                                  // this phone's placement being made: { sq, n (the square's moves so far), c (the event), at (the gap) }
const draftOf = mini => (draft && draft.sq === state.zoom && draft.n === mini.moves ? draft : null);
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const title = id => esc(EVENTS[id][1]), year = id => yearText(EVENTS[id][0]);
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hyFollow(mini, a && a.hy ? a.hy : null); hook();
  const c = tlCfg(mini), s = a && a.hy ? a.hy : null, o = { view, locked, turn }, by = s ? s.by : turn, T = TLT.place + TLT.judge;
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, mine = !view && !s && !d, dr = mine ? draftOf(mini) : null;
  const left = p => mini.hand[p].length, tal = p => arcTally(p, o, pips(p, Math.max(0, c.hand - left(p)), c.hand, !!(s && s.ok && s.by === p), T));
  // a card of the line: the year's tag ("?" until it is known) and the event
  const card = (id, tag) => `<b class="hyy">${tag}</b><span class="hyt">${title(id)}</span>`, hid = id => `<i class="hyq">?</i><i class="hyv">${year(id)}</i>`;
  // the line: a slot, then an event, a slot... (a slot is a button once one of this phone's events is picked)
  const gap = k => {
    if (s && !s.ok && (s.at <= s.pos ? s.at : s.at + 1) === k) return `<div class="hygap tried" style="--j:${T}ms"><div class="hyrow hytry ${by}">${card(s.c, hid(s.c))}</div></div>`;   // (where a wrong one was tried, in the line as it now stands)
    if (!mine || !dr || dr.c == null) return '<div class="hygap" aria-hidden="true"></div>';
    const on = dr.at === k, dis = locked ? ' disabled' : '';
    return `<button class="hygap live${on ? ' on' : ''}" data-act="hy-gap" data-g="${k}" aria-pressed="${on}" aria-label="Slot ${k + 1} of ${mini.line.length + 1}${on ? ', ' + title(dr.c) : ''}"${dis}>${on ? `<span class="hyrow set ${by}">${card(dr.c, '?')}</span>` : '<i></i>'}</button>`;
  };
  const row = (id, k) => {
    const now = !!(s && s.c === id), was = !!(rest && rest.c === id), cls = `hyrow${now ? ` new ${s.ok ? 'ok' : 'no'} ${s.by}` : ''}${was ? ` last ${rest.ok ? 'ok' : 'no'}` : ''}`;
    return `<div class="${cls}" data-c="${id}"${now ? ` style="--j:${T}ms"` : ''}>${card(id, now && s.ok ? hid(id) : year(id))}</div>`;
  };
  let line = gap(0);
  mini.line.forEach((id, k) => { line += row(id, k) + gap(k + 1); });
  // the hand of the player on the move: buttons on this phone's own turn
  const hand = mini.hand[by].map(id => {
    const sel = !!(dr && dr.c === id), isNew = !!(s && s.drew === id), cls = `hycard ${by}${sel ? ' sel' : ''}${isNew ? ' new' : ''}`, st = isNew ? ` style="--t:${T + TLT.move}ms"` : '';
    return mine ? `<button class="${cls}" data-act="hy-card" data-c="${id}" aria-pressed="${sel}"${locked ? ' disabled' : ''}><span class="hyt">${title(id)}</span></button>` : `<div class="${cls}"${st}><span class="hyt">${title(id)}</span></div>`;
  }).join('');
  const ready = !!(dr && dr.c != null && dr.at != null);
  const btn = view ? '' : `<button class="big ${turn} hybtn" data-act="move" ${ready ? mv({ c: dr.c, at: dr.at }) : ''}${mine && ready && !locked ? '' : ' disabled'}>Place</button>`;
  const words = l ? `${l.ok ? 'Right' : 'Wrong'}: ${year(l.c)}` : '';
  const say = s ? `<p ${lateAt('hysay ' + (s.ok ? 'ok' : 'no'), T)} role="status">${words}</p>` : `<p class="hysay${l ? (l.ok ? ' ok' : ' no') : ''}">${words}</p>`;
  return `<div class="g-hy pc-${by}"><div class="ctals${c.hand > 5 ? ' two' : ''}">${tal('X')}${tal('O')}</div>
    <div class="hybox"><div class="hyboard${s ? ' play' : ''}${dr && dr.c != null ? ' pick' : ''}" style="--rows:${mini.line.length};--pl:${TLT.place}ms;--mv:${TLT.move}ms"><div class="hyend top" aria-hidden="true">↑ Earlier</div><div class="hyscroll" data-hy="sc" data-keep-scroll="history-line"><div class="hylist">${line}</div></div><div class="hyend bot" aria-hidden="true">↓ Later</div></div></div>${say}
    <div class="hyhand${s ? ' play' : ''}" style="--h:${Math.floor(Math.max(c.hand, mini.hand[by].length) / 2) + 1};--dl:${TLT.deal}ms">${hand}${btn}</div></div>`;
}
// A line too long for its room scrolls: the newest placement is brought into view as it plays (a wrong one where it was
// tried, then its own place as it opens there), and on opening the square the last one placed; once per placement, so a
// player's own scrolling is never fought. After the render (the next frame), from the move's event, never from a redraw.
let followed = null;
const scroller = () => document.querySelector('.g-hy [data-hy="sc"]');
function bring(find) {
  const sc = scroller(), el = sc && find(sc);
  if (!el || sc.scrollHeight <= sc.clientHeight + 1) return;
  const a = el.getBoundingClientRect(), b = sc.getBoundingClientRect(), top = sc.scrollTop + a.top - b.top - (sc.clientHeight - a.height) / 2;
  sc.scrollTo({ top: Math.max(0, top), behavior: REDUCED ? 'auto' : 'smooth' });
}
// The slot just chosen opens to a card's height: the line rolls just enough to show all of it.
const showSlot = () => typeof requestAnimationFrame === 'function' && requestAnimationFrame(() => {
  const sc = scroller(), el = sc && sc.querySelector('.hygap.on'); if (!el) return;
  const a = el.getBoundingClientRect(), b = sc.getBoundingClientRect();
  sc.scrollTop += Math.min(0, a.top - b.top) || Math.max(0, a.bottom - b.bottom);
});
function hyFollow(mini, s) {
  const key = `${state.zoom}:${mini.moves}:${s ? 'f' : 'r'}`;
  if (followed === key) return;
  followed = key;
  const id = s ? s.c : mini.last ? mini.last.c : null, own = sc => sc.querySelector(`.hyrow[data-c="${id}"]`);
  if (id == null || typeof requestAnimationFrame !== 'function') return;
  requestAnimationFrame(() => bring(sc => (s && !s.ok && sc.querySelector('.hytry')) || own(sc)));
  if (s && !s.ok) setTimeout(() => { if (followed === key) bring(own); }, dur(TLT.place + TLT.judge + TLT.move * .6, 'move', 'timeline'));
}
// The miniature: a little line of events (bars on a spine) with one going in, over each player's events placed as pips.
export function miniature(mini, final) {
  const c = tlCfg(mini), done = { X: Math.max(0, c.hand - mini.hand.X.length), O: Math.max(0, c.hand - mini.hand.O.length) };
  const art = '<svg class="thy" viewBox="0 0 60 44" aria-hidden="true"><path class="thys" d="M9 3v38"/><circle class="thyd" cx="9" cy="8" r="3.200"/><circle class="thyd" cx="9" cy="22" r="3.200"/><circle class="thyd" cx="9" cy="36" r="3.200"/><rect class="thyr" x="16" y="3.500" width="30" height="9" rx="2"/><rect class="thyr" x="16" y="31.500" width="30" height="9" rx="2"/><rect class="thyn" x="24" y="17.500" width="33" height="9" rx="2"/><path class="thya" d="M22 22h-6m3-3l-3 3 3 3"/></svg>';
  return thumbArt(art, pipRows(done, c.hand), 'thyw col', `History Line: X ${mini.hand.X.length} events left, O ${mini.hand.O.length}; ${mini.line.length} on the line`);
}
export function moveText(f, who) { const s = f.hy; return s ? `${who} placed ${EVENTS[s.c][1]} (${year(s.c)}): ${s.ok ? 'right' : 'wrong'}` : `${who} placed an event`; }
// The card set down; as its year shows, a chime for right or a low note for wrong; a wrong one's slide to its place.
export function sounds(f, add, won, mini, last) {
  const s = f.hy; if (!s) return;
  add('cardSlide', 0);
  add(s.ok ? 'tlRight' : 'tlWrong', TLT.place + TLT.judge);
  if (!s.ok) { add('cardSlide', TLT.place + TLT.judge + 60); if (s.drew != null) add('cardSlide', TLT.place + TLT.judge + TLT.move); }
}
// The draft: this phone's own picks (an event, then a slot), kept until Place sends them.
const live = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'timeline' && !state.flash && !state.done && !blocked() ? m : null; };
export const actions = {
  'hy-card': el => {
    const m = live(), id = Number(el && el.dataset ? el.dataset.c : NaN); if (!m || !m.hand[state.turn].includes(id)) return;
    const dr = draftOf(m); ownPress(); SND.play('pop');
    draft = { sq: state.zoom, n: m.moves, c: dr && dr.c === id ? null : id, at: dr && dr.c !== id ? dr.at : null };
    render();
  },
  'hy-gap': el => {
    const m = live(), k = Number(el && el.dataset ? el.dataset.g : NaN), dr = m ? draftOf(m) : null; if (!m || !dr || dr.c == null || !(k >= 0 && k <= m.line.length)) return;
    ownPress(); SND.play('pop');
    draft = Object.assign({}, dr, { at: dr.at === k ? null : k });
    render(); showSlot();
  },
};
// ---------- A card dragged from the hand onto the line: the same draft, the slot under it lit, Place still to press ----------
const DRAG = { from: 8, lift: 26, edge: 44, roll: 7 };              // px: a drag begins; the card stands above the finger; the line rolls on this near its ends, this much a frame
let hooked = false, drag = null, eat = false;                       // drag: { id, c, x, y, px, py, on }; eat: the click that ends a drag is no tap
const mayDrag = () => !!live() && !(state.cpu && state.cpu.includes(state.turn));
// The slot whose middle is nearest the held card's, none well off the line.
function slotAt(x, y) {
  const sc = scroller(), q = sc && sc.getBoundingClientRect();
  if (!q || x < q.left - 20 || x > q.right + 20 || y < q.top - 30 || y > q.bottom + 10) return null;
  let best = null, d = Infinity;
  for (const el of sc.querySelectorAll('button.hygap')) { const r = el.getBoundingClientRect(), e = Math.abs(r.top + r.height / 2 - y); if (e < d) { d = e; best = el; } }
  return best;
}
// The held card written straight onto the page, every frame of the drag (the line may be rolling under it).
function follow() {
  if (!drag || !drag.on) return;
  const el = app.querySelector(`.g-hy .hycard[data-c="${drag.c}"]`), sc = scroller();
  if (el && sc) {
    const y = drag.py - DRAG.lift, q = sc.getBoundingClientRect(), hand = el.offsetParent.getBoundingClientRect();
    if (y > q.top - 30 && y < q.top + DRAG.edge) sc.scrollTop -= DRAG.roll; else if (y > q.bottom - DRAG.edge && y < q.bottom + 10) sc.scrollTop += DRAG.roll;
    el.classList.add('held');
    el.style.transform = `translate(${Math.round(drag.px - hand.left - el.offsetLeft - el.offsetWidth / 2)}px,${Math.round(y - hand.top - el.offsetTop - el.offsetHeight / 2)}px)`;
    const over = slotAt(drag.px, y);
    for (const g of sc.querySelectorAll('button.hygap')) g.classList.toggle('over', g === over);
  }
  requestAnimationFrame(follow);
}
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    const el = !drag && e.target.closest && e.target.closest('.g-hy button.hycard');
    if (el && !el.disabled && mayDrag()) drag = { id: e.pointerId, c: Number(el.dataset.c), x: e.clientX, y: e.clientY, px: e.clientX, py: e.clientY, on: false };
  }, { passive: true });
  app.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.px = e.clientX; drag.py = e.clientY;
    if (drag.on) return;
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < DRAG.from) return;
    const m = mayDrag() && live();
    if (!m || !m.hand[state.turn].includes(drag.c)) { drag = null; return; }
    drag.on = true;
    try { app.setPointerCapture(e.pointerId); } catch (_) { /* (the pointer is gone already) */ }
    draft = { sq: state.zoom, n: m.moves, c: drag.c, at: null };
    SND.play('select'); render(); follow();
  }, { passive: true });
  const end = drop => e => {
    if (!drag || e.pointerId !== drag.id) return;
    const was = drag; drag = null;
    if (!was.on) return;
    eat = true; setTimeout(() => { eat = false; }, 80);
    const m = live(), dr = m && draftOf(m), g = drop && dr && dr.c === was.c ? slotAt(e.clientX, e.clientY - DRAG.lift) : null;
    if (g) { draft = Object.assign({}, dr, { at: Number(g.dataset.g) }); ownPress(); SND.play('pop'); }
    render(); showSlot();
  };
  app.addEventListener('pointerup', end(true)); app.addEventListener('pointercancel', end(false));
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('click', e => { if (eat) { eat = false; e.stopPropagation(); e.preventDefault(); } }, true);
}
