// History Line: the screen, the miniature, the move's words and sounds.
// The line runs down the screen: one row an event, its year and what happened, earliest at the top, with a gap
// between every two (and one at either end). Under it the mover's hand: one row an event, no year. A placement on
// this phone is a draft: tap one of your events (it lights), tap the gap where it belongs (it lights), then Place.
// A placement played (rules.js TLT): the event is set in the gap chosen (TLT.place), a beat, then its year shows
// (TLT.judge): right, it stays there with a tick; wrong, a cross marks the gap tried and the event lands in its own
// place (TLT.move), and the new event is dealt into the hand (TLT.deal). Every moment is timed from the move's event
// (--t on the pieces; the stylesheet's [timeline] block). The rows share the room there is, down to a readable floor
// (26px rows, 14px type: --txt-min); a longer line scrolls (.hyscroll), and the newest placement is scrolled into view
// as it plays (hyFollow). "↑ Earlier" over the line and "↓ Later" under it are always on show.
// The miniature: a small line of events with one going in, over each player's events left as pips.
import { EVENTS, yearText } from './events.js';
import { TLT, tlCfg, tlMs } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { blocked } from '../../net/room.js';
import { REDUCED, mv, state } from '../../ui/app.js';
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
  hyFollow(mini, a && a.hy ? a.hy : null);
  const c = tlCfg(mini), s = a && a.hy ? a.hy : null, o = { view, locked, turn }, by = s ? s.by : turn, T = TLT.place + TLT.judge;
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, mine = !view && !s && !d, dr = mine ? draftOf(mini) : null;
  const left = p => mini.hand[p].length, tal = p => arcTally(p, o, pips(p, Math.max(0, c.hand - left(p)), c.hand, !!(s && s.ok && s.by === p), T));
  // the line: a gap, then an event, a gap... (a gap is a button once one of this phone's events is picked)
  const gap = k => {
    const tried = !!(s && !s.ok && (s.at <= s.pos ? s.at : s.at + 1) === k), on = !!(dr && dr.at === k);   // (where a wrong one was tried, in the line as it now stands)
    const cls = `hygap${on ? ' on' : ''}${tried ? ' bad' : ''}`;
    if (mine && dr && dr.c != null) return `<button class="${cls} live" data-act="hy-gap" data-g="${k}" aria-label="Gap ${k + 1} of ${mini.line.length + 1}: here"${locked ? ' disabled' : ''}><i></i></button>`;
    return `<div class="${cls}"${tried ? ` style="--t:${T}ms"` : ''} aria-hidden="true"><i></i></div>`;
  };
  const row = (id, k) => {
    const fresh2 = !!(s && s.c === id), cls = `hyrow${fresh2 ? ` new ${s.ok ? 'ok' : 'no'} ${s.by}` : ''}${rest && rest.c === id ? ` last ${rest.ok ? 'ok' : 'no'}` : ''}`;
    const st = fresh2 ? ` style="--t:${s.ok ? 0 : T}ms;--j:${T}ms"` : '';
    return `<div class="${cls}" data-c="${id}"${st}><b class="hyy">${year(id)}</b><span class="hyt">${title(id)}</span></div>`;
  };
  let line = gap(0);
  mini.line.forEach((id, k) => { line += row(id, k) + gap(k + 1); });
  // a wrong one, on its way: shown where it was tried until its year is out
  const tried = s && !s.ok ? `<div class="hytry ${s.by}" style="--at:${s.at};--n:${mini.line.length};--j:${T}ms"><b class="hyy">?</b><span class="hyt">${title(s.c)}</span></div>` : '';
  // the hand of the player on the move: buttons on this phone's own turn
  const hand = mini.hand[by].map(id => {
    const sel = !!(dr && dr.c === id), isNew = !!(s && s.drew === id), cls = `hycard ${by}${sel ? ' sel' : ''}${isNew ? ' new' : ''}`, st = isNew ? ` style="--t:${T + TLT.move}ms"` : '';
    return mine ? `<button class="${cls}" data-act="hy-card" data-c="${id}"${locked ? ' disabled' : ''}><span class="hyt">${title(id)}</span></button>` : `<div class="${cls}"${st}><span class="hyt">${title(id)}</span></div>`;
  }).join('');
  const ready = !!(dr && dr.c != null && dr.at != null);
  const btn = view ? '' : `<button class="big ${turn} hybtn" data-act="move" ${ready ? mv({ c: dr.c, at: dr.at }) : ''}${mine && ready && !locked ? '' : ' disabled'}>Place</button>`;
  const words = l ? `${l.ok ? 'Right' : 'Wrong'}: ${year(l.c)}` : '';
  const say = s ? `<p ${lateAt('hysay ' + (s.ok ? 'ok' : 'no'), T)} role="status">${words}</p>` : `<p class="hysay${l ? (l.ok ? ' ok' : ' no') : ''}">${words}</p>`;
  return `<div class="g-hy pc-${by}"><div class="ctals${c.hand > 5 ? ' two' : ''}">${tal('X')}${tal('O')}</div>
    <div class="hybox"><div class="hyboard${s ? ' play' : ''}${dr && dr.c != null ? ' pick' : ''}" style="--rows:${mini.line.length};--pl:${TLT.place}ms;--mv:${TLT.move}ms;--dl:${TLT.deal}ms"><div class="hyend top" aria-hidden="true">↑ Earlier</div><div class="hyscroll" data-hy="sc"><div class="hylist">${line}${tried}</div></div><div class="hyend bot" aria-hidden="true">↓ Later</div></div></div>${say}
    <div class="hyhand${s ? ' play' : ''}" style="--h:${Math.max(c.hand, mini.hand[by].length)};--dl:${TLT.deal}ms">${hand}</div>${btn}</div>`;
}
// A line too long for its room scrolls: the newest placement is brought into view as it plays (the event set down, or a
// wrong one where it was tried), and on opening the square the last one placed; once per placement, so a player's own
// scrolling is never fought. After the render (the next frame), from the move's event, never from a redraw alone.
let followed = null;
function hyFollow(mini, s) {
  const key = `${state.zoom}:${mini.moves}:${s ? 'f' : 'r'}`;
  if (followed === key) return;
  followed = key;
  const id = s ? s.c : mini.last ? mini.last.c : null;
  if (id == null || typeof requestAnimationFrame !== 'function') return;
  requestAnimationFrame(() => {
    const sc = document.querySelector('[data-hy="sc"]');
    if (!sc || sc.scrollHeight <= sc.clientHeight + 1) return;
    const el = (s && !s.ok && sc.querySelector('.hytry')) || sc.querySelector(`.hyrow[data-c="${id}"]`);
    if (!el) return;
    const top = el.offsetTop - (sc.clientHeight - el.offsetHeight) / 2;
    sc.scrollTo({ top: Math.max(0, top), behavior: REDUCED ? 'auto' : 'smooth' });
  });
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
// The draft: this phone's own picks (an event, then a gap), kept until Place sends them.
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
    render();
  },
};
