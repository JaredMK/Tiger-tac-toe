// Gem Swap: the screen, the miniature, the move's words and sounds, and the picking and dragging of gems.
// The board is a tray of gems, one button a cell, sized from the room it has. Six original gems, each its own SHAPE as
// well as its own color (a round one, a square-cut one, a triangle, a hexagon, a star and a teardrop: never told apart
// by color alone, and none in a player's red or yellow). A tap picks a gem (a ring in the mover's color), a tap on a
// neighbour swaps the two; a dragged gem moves with the finger, its neighbour the other way, and part of a cell on the
// swap is made. A swap that makes no line is not sent: the two gems lean towards each other and come back with a soft "no".
// This phone's own swap starts in the very moment it is made (December 2026, Jared: it was janky): the two gems slide on
// from where the finger has them, on the page as it stands (`sent`, `slide`), and nothing is redrawn until they are in
// place. Then the move is made and its flash takes over at the burst (`begin`: `f.lead`, how long after the flash's start
// the first burst comes, gemsTimes). Online the move goes to the server as the slide starts, and the gems the swap lines
// up burst here without waiting (the board on show says which); the record joins wherever that has got to. Refused: all back.
// A move plays from the move itself (its flash), for everyone: the two gems change places (GEMS.swap), then each step
// of the cascade: its gems burst (GEMS.pop), the rest fall and the new ones drop in from the top (GEMS.fall), the
// mover's points counting on with each burst ("+3", then "+7 Combo!" in the line under the board), and a shuffle's
// swirl at the end where the board was left with no swap (GEMS.shuffle: the line says "Shuffle!"). Every moment comes from `gemsTimes`. The board
// is drawn as one layer a moment (the board as it was, then before each step, then as it ends), each on show only in
// its own time (`--f` to `--u`), so a gem's whole way down is plain stylesheet animation and a redraw mid-move carries on.
import { GEMS, gemsArr, gemsCfg, gemsFrames, gemsLeft, gemsLines, gemsMoves, gemsNear, gemsTimes, gemsValid } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { dur } from '../../core/timer.js';
import { attemptMove, setTapEl } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked, cantMove, moveWait } from '../../net/room.js';
import { N, REDUCED, app, isYou, state } from '../../ui/app.js';
import { fxAttr } from '../../ui/fx.js';
import { arcTally, gaugeBar } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // a pick is never sent: the swap plays from the move, for everyone
export const hold = f => (f.kind === 'again' ? 0 : null);         // a swap that keeps the turn (more swaps in it, or "Go again" on): on to the next the moment it has played
// A drag follows the finger from `slop` px and swaps at `drag` of a cell (a quick flick let go at `flick` of one, within
// `flickMs`, too); a swap refused leans `lean` of a cell and is back in `nudge` ms; a drag let go short is back in `back`
// ms; `wait`: a swap the server never answers is put back after this.
export const GEMSV = { slop: 4, drag: 0.38, flick: 0.18, flickMs: 220, nudge: 240, lean: 0.42, back: 130, wait: 8000 };
// The gems (40 by 40): the cut stone's outline, its table (the lighter facet), its colors, and its name for a screen reader.
const KINDS = [
  { name: 'round blue gem', o: 'M5.5 20a14.5 14.5 0 1 0 29 0a14.5 14.5 0 1 0-29 0z', i: 'M11.5 20a8.5 8.5 0 1 0 17 0a8.5 8.5 0 1 0-17 0z', c: '#3f8ff0', l: '#a9d0ff' },
  { name: 'square green gem', o: 'M11 5.5h18l5.5 5.5v18l-5.5 5.5H11L5.500 29V11z', i: 'M12.5 12.5h15v15h-15z', c: '#3fbf62', l: '#a8ecb6' },
  { name: 'pink triangle gem', o: 'M20 4.500 36.500 33.500h-33z', i: 'M20 14.500 28 28.500H12z', c: '#f062a6', l: '#ffc0dc' },
  { name: 'purple hexagon gem', o: 'M20 3.500 34.300 11.750v16.500L20 36.500 5.700 28.250v-16.500z', i: 'M20 11 27.800 15.500v9L20 29l-7.800-4.500v-9z', c: '#9a66e6', l: '#d6c0ff' },
  { name: 'white star gem', o: 'M20 3.500 24.300 14.600 36.200 15.200 26.900 22.700 30 34.200 20 27.700 10 34.200 13.100 22.700 3.800 15.200 15.700 14.600z', i: 'M20 13.500 22.600 18.200 27.400 19 23.900 22.600 24.600 27.500 20 25.300 15.400 27.500 16.100 22.600 12.600 19 17.400 18.200z', c: '#f1f5ff', l: '#bccdf2' },
  { name: 'teal teardrop gem', o: 'M20 3.500C25.500 11 32 17.500 32 24.500a12 12 0 0 1-24 0C8 17.500 14.500 11 20 3.500z', i: 'M13.500 24.500a6.500 6.500 0 1 0 13 0a6.500 6.500 0 1 0-13 0z', c: '#18bfb9', l: '#a6f0ec' },
];
// Each gem a picture of its own (one a kind, drawn once and kept by the browser), never five shapes a cell: a long
// cascade is hundreds of gems on the page, and building them as drawings froze a phone just as the swap began.
const art = q => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="${q.o}" transform="translate(0 2.2)" fill="rgba(0,0,0,.4)" stroke="rgba(0,0,0,.4)" stroke-width="2.6" stroke-linejoin="round"/><path d="${q.o}" fill="${q.c}" stroke="#161210" stroke-width="2.6" stroke-linejoin="round"/><path d="${q.i}" fill="${q.l}"/><path d="M12.500 14.500l3-3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity=".85"/></svg>`;
export const gemStyles = () => KINDS.map((q, k) => `.gsk${k}{background-image:url("data:image/svg+xml,${encodeURIComponent(art(q))}")}`).join('');
let styled = false;
function style() {                                                 // (once a page)
  if (styled || typeof document === 'undefined' || !document.head) return;
  styled = true;
  const el = document.createElement('style'); el.textContent = gemStyles(); document.head.appendChild(el);
}
const gem = k => `<span class="gsg gsk${k}" aria-hidden="true"></span>`;
const at = (i, n) => `--gc:${i % n};--gr:${Math.floor(i / n)}`;
// ---- this phone's pick, its swap under way, and the drag ----
// pick: { sq, i, b }; sent: { sq, a, b, was, at, ms, o, lines, go, popped }: the swap made here at `at` (performance.now()),
// its gems in place `ms` later, from `o` of a cell on (where the finger had them); `lines` the cells it lines up; back: the
// same swap taken back, from `at`; hint: { sq, b, a, c }: one valid swap's two gems, lit by Hint (this phone only, never sent)
let pick = null, sent = null, back = null, drag = null, eat = false, hooked = false, hint = null;
const now = () => performance.now();
const cur = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'gems' && !sent && !state.flash && !state.done && !blocked() ? m : null; };
const picked = mini => (pick && pick.sq === state.zoom && pick.b === mini.b ? pick.i : -1);
const cell = i => (app && typeof app.querySelector === 'function' ? app.querySelector(`.gsgrid .gsc[data-i="${i}"]`) : null);
const way = (a, b, n) => [(b % n) - (a % n), Math.floor(b / n) - Math.floor(a / n)];
// The two gems written part way to each other (o of a cell), or let go of, on the page as it stands.
function shift(a, b, n, o) {
  const [dx, dy] = way(a, b, n);
  for (const [i, s] of [[a, o], [b, -o]]) { const el = cell(i); if (!el || !el.style) continue; el.style.translate = o ? `${dx * s * 100}% ${dy * s * 100}%` : ''; el.classList.toggle('held', !!o && i === a); }
}
// The two gems from part way (o of a cell) back home, first on to `lean` where a swap was refused.
function home(a, b, n, o, lean) {
  shift(a, b, n, 0);
  if (REDUCED) return;
  const [dx, dy] = way(a, b, n), p = v => `${dx * v * 100}% ${dy * v * 100}%`;
  for (const [i, s] of [[a, 1], [b, -1]]) {
    const el = cell(i);
    try { if (el && el.animate) el.animate([{ translate: p(o * s) }, ...(lean ? [{ translate: p(Math.max(o, GEMSV.lean) * s), offset: 0.35 }] : []), { translate: '0 0' }], { duration: dur(lean ? GEMSV.nudge : GEMSV.back), easing: 'ease-out' }); } catch (e) { /* (no individual transforms: simply back) */ }
  }
}
// The pick's and the hint's rings as they now are, on the page as it stands (a redraw of the whole screen for a ring is
// what a tap used to wait on).
function rings(m) {
  if (!app || typeof app.querySelectorAll !== 'function') return;
  const pk = picked(m), hl = hint && hint.sq === state.zoom && hint.b === m.b ? hint : null;
  for (const el of app.querySelectorAll('.gsgrid.live .gsc[data-i]')) {
    const i = Number(el.dataset.i), on = i === pk;
    el.classList.toggle('pick', on); el.classList.toggle('hint', !on && !!hl && (hl.a === i || hl.c === i));
    if (el.getAttribute('aria-pressed') !== String(on)) el.setAttribute('aria-pressed', String(on));
  }
}
// ---- this phone's own swap: the slide at once, the move behind it ----
const slideCss = (s, n, i) => { const [dx, dy] = way(s.a, s.b, n), k = i === s.a ? 1 : -1; return `;--sx:${+(dx * s.o * k).toFixed(3)};--sy:${+(dy * s.o * k).toFixed(3)};--dx:${dx * k};--dy:${dy * k};--ts:${s.ms}ms`; };
function trySwap(m, a, b, o = 0) {                                 // o: how much of the way the finger has already taken them
  const n = m.n, g = gemsArr(m.b);
  pick = null; hint = null; rings(m);
  if (!gemsValid(g, n, a, b)) { home(a, b, n, o, true); SND.play('gsNo'); haptic('tap'); return; }
  if (REDUCED) { sent = { sq: state.zoom, a, b, was: m.b, at: now(), ms: 0, o: 0, lines: [] }; send(sent); return; }
  const g2 = g.slice(); g2[a] = g[b]; g2[b] = g[a];
  const s = sent = { sq: state.zoom, a, b, was: m.b, at: now(), ms: Math.round(dur(GEMS.swap * (1 - 0.5 * o), 'move', 'gems')), o, lines: gemsLines(g2, n) };
  SND.play('gsSwap'); haptic('tap');
  shift(a, b, n, 0);
  const grid = app && typeof app.querySelector === 'function' ? app.querySelector('.gsgrid') : null; if (grid) grid.classList.remove('live');
  for (const i of [a, b]) { const el = cell(i); if (el) { el.style.cssText += slideCss(s, n, i); el.classList.add('slide'); } }
  // Online the server is asked once the slide is under way; here the move is made as the gems reach their places (the
  // screen the move draws is the heavy one: it comes while nothing moves).
  if (state.online) { setTimeout(() => send(s), 20); setTimeout(() => popHere(s), s.ms); }
  else setTimeout(() => send(s), s.ms);
}
function send(s) {
  if (sent !== s) return;
  const sq = state.squares && state.squares[s.sq];
  if (state.zoom !== s.sq || !sq || !sq.mini || sq.mini.b !== s.was || state.flash || cantMove()) { sent = null; render(); return; }   // (the square left, or the turn gone, in the moment between)
  setTapEl(cell(s.a));                                             // (online: the press is on show already, nothing to redraw for it)
  attemptMove({ a: s.a, b: s.b });
  setTapEl(null);
  if (sent === s && !state.flash && !moveWait) refused();
  else if (sent === s && state.online) unanswered(s);
}
// (as long as the move is still going out, net/sendmove.js, the gems stay where they were put)
function unanswered(s) { setTimeout(() => { if (sent !== s) return; if (moveWait) unanswered(s); else refused(); }, GEMSV.wait); }
// Online, the gems in place and no record yet: the line they make bursts here (its cells are in plain view).
const popMs = () => dur(GEMS.pop, 'move', 'gems');
const popCell = (s, i) => cell(i === s.a ? s.b : i === s.b ? s.a : i);   // (the swapped gems' own elements stand in each other's places)
function popHere(s) {
  if (sent !== s || state.zoom !== s.sq || state.flash) return;
  s.popped = now();
  SND.play('gsPop'); haptic('medium');
  for (const i of s.lines) { const el = popCell(s, i); if (el) { el.style.setProperty('--tp', popMs() + 'ms'); el.classList.add('pop'); } }
}
// The slide still under way here: a promise of its end (net/room.js: a quick server's record waits for it), else null.
export function settling() {
  const left = sent ? sent.at + sent.ms - now() : 0;
  return left > 0 ? new Promise(ok => setTimeout(ok, left + 10)) : null;
}
// The server would not have it (net/moves.js), or never answered: the two gems go back.
export function refused() {
  if (!sent) return;
  back = REDUCED ? null : { sq: sent.sq, a: sent.a, b: sent.b, was: sent.was, at: now(), o: 1, ms: Math.round(dur(GEMS.swap)) };
  sent = null; render();
  const b = back; if (b) setTimeout(() => { if (back === b) { back = null; render(); } }, b.ms + 20);
}
// The move's flash is about to play (ui/turns.js playFlash; rate: the move's own): this phone's own swap is already in
// place, or nearly, so its first burst comes `lead` after the flash's start (less than nothing: it has begun here).
export function begin(f, rate) {
  const s = sent;
  if (!s || !f.gs || f.square !== s.sq || f.gs.a !== s.a || f.gs.b !== s.b || f.gs.was !== s.was) return;
  sent = null;
  if (REDUCED) return;
  const t = now();
  f.lead = Math.round((s.popped ? -Math.min(popMs(), t - s.popped) : Math.max(0, s.at + s.ms - t)) * rate);
  f.own = s;                                                      // (the slide, for the moments of it still to come)
}
function tapAct(el) {
  const m = cur(); if (!m) return;
  const i = Number(el.dataset.i); if (!(i >= 0 && i < m.n * m.n)) return;
  const pk = picked(m);
  if (pk === i) { pick = null; SND.play('gsPick', { rate: 0.8 }); rings(m); return; }   // put down
  if (pk >= 0 && gemsNear(m.n, pk, i)) { trySwap(m, pk, i); return; }
  pick = { sq: state.zoom, i, b: m.b }; SND.play('gsPick'); haptic('tap'); rings(m);
}
// Hint (December 2026): one valid swap picked at random from those on the board (gemsMoves; Math.random is fine here:
// it is this phone's own help, never a move, never sent or replayed) and its two gems ringed until the board changes.
function hintAct() {
  const m = cur(); if (!m) return;
  const all = gemsMoves(gemsArr(m.b), m.n); if (!all.length) return;
  const [a, c] = all[Math.floor(Math.random() * all.length)];
  hint = { sq: state.zoom, b: m.b, a, c }; pick = null; SND.play('gsPick', { rate: 1.3 }); haptic('tap'); rings(m);
}
export const actions = { 'gems-cell': el => { ownPress(); hint = null; tapAct(el); }, 'gems-hint': () => { ownPress(); hintAct(); } };
// The drag: the gem pressed moves with the finger along the row or column it sets off in, the neighbour it heads for the
// other way; past `drag` of a cell the swap is made and the two slide on by themselves; let go before, they go back (the
// click that ends a drag is swallowed: it would be read as a tap).
function hook() {
  style();
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    const el = e.target.closest && e.target.closest('.gsgrid.live .gsc[data-i]');
    if (drag) letGo();
    drag = el && cur() ? { id: e.pointerId, i: Number(el.dataset.i), x: e.clientX, y: e.clientY, u: el.getBoundingClientRect().width || 40, at: now(), b: -1, o: 0 } : null;
  }, { passive: true });
  app.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag, dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (d.b < 0 && Math.max(Math.abs(dx), Math.abs(dy)) < GEMSV.slop) return;
    const m = cur(); if (!m) { drag = null; return; }
    const n = m.n, across = Math.abs(dx) > Math.abs(dy), r = Math.floor(d.i / n) + (across ? 0 : Math.sign(dy)), c = d.i % n + (across ? Math.sign(dx) : 0);
    const to = r < 0 || r >= n || c < 0 || c >= n ? -1 : r * n + c;
    if (to !== d.b) { if (d.b >= 0) shift(d.i, d.b, n, 0); d.b = to; }
    if (!eat) { eat = true; ownPress(); }
    if (to < 0) return;
    d.n = n; d.o = Math.min(1, Math.max(Math.abs(dx), Math.abs(dy)) / d.u);
    if (d.o >= GEMSV.drag) { drag = null; trySwap(m, d.i, to, d.o); } else shift(d.i, to, n, d.o);
  }, { passive: true });
  const end = (e, off) => {
    if (drag && e.pointerId === drag.id) {
      const d = drag, m = cur();
      if (!off && m && d.b >= 0 && d.o >= GEMSV.flick && now() - d.at <= GEMSV.flickMs) { drag = null; trySwap(m, d.i, d.b, d.o); }
      else letGo();
    }
    if (eat) setTimeout(() => { eat = false; }, 80);
  };
  app.addEventListener('pointerup', e => end(e)); app.addEventListener('pointercancel', e => end(e, true));
  if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') window.addEventListener('click', e => { if (eat) { eat = false; e.stopPropagation(); e.preventDefault(); } }, true);
}
function letGo() { const d = drag; drag = null; if (d && d.b >= 0 && d.o > 0) home(d.i, d.b, d.n, d.o); }
// What the line says once step k of a cascade has burst: the swap's points so far, and the cascade's count.
const words = (tot, k) => `+${tot}${k >= 2 ? ` Combo x${k + 1}!` : k === 1 ? ' Combo!' : ''}`;
// A move as layers: the board as it was (the two gems changing places), the board before each step (its gems bursting,
// the rest falling, the new ones dropping in), the board at the end (after a shuffle's swirl, the board laid out again).
function layers(s, n, T, own) {
  const fr = gemsFrames(s, n), K = s.steps.length, out = [];
  const layer = (cls, f, u, cells) => `<div class="gsl${cls}" style="--f:${Math.round(f)}ms${u != null ? `;--u:${Math.round(u)}ms` : ''}">${cells}</div>`;
  const dc = (s.b % n) - (s.a % n), dr = Math.floor(s.b / n) - Math.floor(s.a / n);
  const first = K ? T.steps[0].pop : T.casc;
  // (this phone's own swap: the rest of its slide, from its own moment; none left, no layer for it)
  if (own) { if (first > 0) out.push(layer('', 0, first, fr[0].map((k, i) => (i === s.a || i === s.b ? `<i class="gsc slide"${fxAttr(own.at, 'rt')} style="${at(i, n)}${slideCss(own, n, i)}">${gem(k)}</i>` : `<i class="gsc" style="${at(i, n)}">${gem(k)}</i>`)).join(''))); }
  else out.push(layer('', 0, first, fr[0].map((k, i) => `<i class="gsc${i === s.a || i === s.b ? ' swap' : ''}" style="${at(i, n)}${i === s.a ? `;--dx:${dc};--dy:${dr}` : i === s.b ? `;--dx:${-dc};--dy:${-dr}` : ''}">${gem(k)}</i>`).join('')));
  s.steps.forEach((st, k) => {
    const g = fr[k + 1], after = fr[k + 2], t = T.steps[k], gone = new Set(st.x), col = new Array(n).fill(0); let cells = '';
    for (const i of st.x) col[i % n]++;
    for (let i = 0; i < n * n; i++) {
      if (gone.has(i)) { cells += `<i class="gsc pop" style="${at(i, n)};--t:${t.pop}ms">${gem(g[i])}</i>`; continue; }
      let d = 0; for (let j = i + n; j < n * n; j += n) if (gone.has(j)) d++;
      cells += `<i class="gsc${d ? ' fall' : ''}" style="${at(i, n)}${d ? `;--d:${d};--t:${t.fall}ms` : ''}">${gem(g[i])}</i>`;
    }
    for (let c = 0; c < n; c++) for (let r = 0; r < col[c]; r++) cells += `<i class="gsc drop" style="${at(r * n + c, n)};--d:${col[c]};--t:${t.fall}ms">${gem(after[r * n + c])}</i>`;
    out.push(layer('', t.pop, k + 1 < K ? T.steps[k + 1].pop : T.casc, cells));
  });
  const still = g => g.map((k, i) => `<i class="gsc" style="${at(i, n)}">${gem(k)}</i>`).join('');
  if (T.sh != null) { const half = T.sh + GEMS.shuffle / 2; out.push(layer(' swirl', T.sh, half, still(fr[K + 1]))); out.push(layer(' fin unswirl', half, null, still(gemsArr(s.sh)))); }
  else out.push(layer(' fin', T.casc, null, still(fr[K + 1])));
  return out.join('');
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = gemsCfg(mini), n = mini.n, s = a && a.gs && a.gs.steps ? a.gs : null, o = { view, locked, turn };
  if (s || (sent && sent.was !== mini.b)) sent = null;             // (the swap has landed, or the board has moved on)
  if (back && (s || back.was !== mini.b || now() - back.at > back.ms)) back = null;
  const rest = !s && (view || d) && mini.last ? mini.last : null, by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d;
  const T = s ? gemsTimes(s, a.lead) : null, own = s ? a.own : null, cap = v => Math.min(c.target, v);
  // each player's points: the mover's count on burst by burst (a stack of figures, each on show from its burst to the next)
  const tal = p => {
    const mover = s && a.by === p, to = cap(mover ? s.to : mini.pts[p]), from = mover ? cap(s.from) : to;
    let num = `<b>${to}</b>`, bar = gaugeBar({ goal: c.target, now: to });
    if (mover && to !== from) {
      const vals = [[from, 0]]; let acc = s.from;
      s.steps.forEach((st, k) => { acc += st.x.length; vals.push([cap(acc), Math.max(1, T.steps[k].pop + GEMS.pop / 2)]); });
      num = `<span class="gsn">${vals.map(([v, t], k) => `<b class="gsv${k + 1 < vals.length ? '' : ' fin'}" style="--f:${Math.round(t)}ms${k + 1 < vals.length ? `;--u:${Math.round(vals[k + 1][1])}ms` : ''}">${v}</b>`).join('')}</span>`;
      bar = gaugeBar({ goal: c.target, now: to, was: from, at: vals[1][1], ms: vals[vals.length - 1][1] - vals[1][1] + 300 });
    }
    return arcTally(p, o, `<span class="wtal">${bar}<span class="npts" aria-label="${to} of ${c.target}">${num}<small>/${c.target}</small></span></span>`);
  };
  let board, line = '';
  if (s) {
    board = layers(s, n, T, own);
    let acc = 0; const say = s.steps.map((st, k) => { acc += st.x.length; return [words(acc, k), Math.max(0, T.steps[k].pop + GEMS.pop / 2)]; });
    if (T.sh != null) say.push(['Shuffle!', T.sh]);              // (short: on a small phone the line shares its height with a replay's Skip and the reactions' button in the corners)
    line = say.map(([w, t], k) => `<span class="gsw${k + 1 < say.length ? '' : ' fin'}" style="--f:${Math.round(t)}ms${k + 1 < say.length ? `;--u:${Math.round(say[k + 1][1])}ms` : ''}">${w}</span>`).join('');
  } else {
    const arr = gemsArr(mini.b), pk = mine ? picked(mini) : -1, mv = !view && sent && sent.sq === state.zoom ? sent : null, bk = !view && back && back.sq === state.zoom ? back : null, sl = mv || bk;
    const hl = mine && hint && hint.sq === state.zoom && hint.b === mini.b ? hint : null;
    board = `<div class="gsl still">${arr.map((k, i) => {
      const on = pk === i;
      let cls = `gsc${on ? ' pick' : ''}${hl && !on && (hl.a === i || hl.c === i) ? ' hint' : ''}`;
      if (sl) {                                                      // (a redraw while this phone's swap is under way, or on its way back: each carries on from its own moment)
        const to = i === sl.a ? sl.b : i === sl.b ? sl.a : i, pop = mv && mv.popped && mv.lines.includes(to), css = `${to !== i ? slideCss(sl, n, i) : ''}${pop ? `;--tp:${popMs()}ms;--t:${Math.round(mv.popped - mv.at)}ms` : ''}`;
        if (to !== i) cls += bk ? ' unslide' : ' slide';
        return `<i class="${cls}${pop ? ' pop' : ''}" data-i="${i}"${css ? fxAttr(sl.at, 'rt') : ''} style="${at(i, n)}${css}">${gem(k)}</i>`;
      }
      return mine ? `<button class="${cls}" data-act="gems-cell" data-i="${i}" style="${at(i, n)}" aria-pressed="${on}" aria-label="${KINDS[k].name}, row ${Math.floor(i / n) + 1}, column ${i % n + 1}">${gem(k)}</button>` : `<i class="${cls}" data-i="${i}" style="${at(i, n)}">${gem(k)}</i>`;
    }).join('')}</div>`;
    const fin = mini.final, left = c.moves > 1 ? swapsLeft(gemsLeft(mini, turn)) : '', ans = fin ? (fin.by === 'X' ? 'O' : 'X') : null;
    if (rest && rest.steps) line = `<span class="gsw fin">${words(rest.n, rest.steps.length - 1)}</span>`;
    else if (fin && !view) line = `<span class="gsw fin note">${left ? `Beat ${fin.pts}` : turn === ans ? `Beat ${fin.pts} to take it` : `${fin.pts} to beat`}${left ? ` · ${left}` : ''}</span>`;   // (Equal turns: the answer owed; the tally stops at the target, so the total to beat is said here)
    else if (left && !view && !d) line = `<span class="gsw fin note">${left}</span>`;   // (several swaps per turn: how many are left)
  }
  return `<div class="g-gs pc-${by}" style="--ts:${GEMS.swap}ms;--tp:${GEMS.pop}ms;--tf:${GEMS.fall}ms;--th:${GEMS.shuffle / 2}ms"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="gsbox"><div class="gsgrid${mine && !sent && !back ? ' live' : ''}" style="--n:${n}" role="group" aria-label="The gems">${board}</div><p class="gsline" role="status">${line}</p>${mine ? `<button class="gshint" data-act="gems-hint" aria-label="Hint: show one swap that works">Hint</button>` : ''}</div></div>`;
}
const swapsLeft = k => `${k} swap${k === 1 ? '' : 's'} left`;
// The line under the game's name while the turn goes on (ui/mini.js heldSub): a turn of several swaps (the line under
// the board counts them), or a big swap that keeps it ("Go again on success" on).
export function heldSub(mini, turn, f, a) { return f ? '' : gemsCfg(mini).moves > 1 ? (isYou(turn) ? `<b class="${turn}">Your</b> turn` : `<b class="${turn}">${N(turn)}</b>'s turn`) : `<b class="${turn}">${N(turn)}</b> burst a big bunch · goes again`; }
// The miniature: the tray of gems as it stands (each a small shape in its color), beside each player's points as a bar.
const q = v => +v.toFixed(1);
const MINI = [
  (x, y) => `<circle cx="${x}" cy="${y}" r="3.7"/>`,
  (x, y) => `<rect x="${q(x - 3.4)}" y="${q(y - 3.4)}" width="6.8" height="6.8" rx="1.2"/>`,
  (x, y) => `<path d="M${x} ${q(y - 4)}l4.2 7.4h-8.4z"/>`,
  (x, y) => `<path d="M${x} ${q(y - 4.2)}l3.7 2.1v4.2l-3.7 2.1-3.7-2.1v-4.2z"/>`,
  (x, y) => `<path d="M${x} ${q(y - 4.4)}l1.3 3 3.2.2-2.5 2 .9 3.2-2.9-1.800-2.9 1.800.9-3.200-2.500-2 3.200-.200z"/>`,
  (x, y) => `<path d="M${x} ${q(y - 4.4)}c1.5 2 3.3 3.6 3.3 5.500a3.300 3.300 0 0 1-6.600 0c0-1.900 1.800-3.500 3.300-5.500z"/>`,
];
export function miniature(mini, final) {
  const c = gemsCfg(mini), n = mini.n, W = n * 10 + 4, arr = gemsArr(mini.b);
  const art = `<svg class="tgs" viewBox="0 0 ${W} ${W}"><rect class="tgsb" x="1" y="1" width="${W - 2}" height="${W - 2}" rx="5"/>${arr.map((k, i) => `<g class="tgsk" fill="${(KINDS[k] || KINDS[0]).c}">${(MINI[k] || MINI[0])(i % n * 10 + 7, Math.floor(i / n) * 10 + 7)}</g>`).join('')}</svg>`;
  return thumbArt(art, barRows(mini.pts, c.target), 'tgsw', `Gem Swap: X ${Math.min(c.target, mini.pts.X)}, O ${Math.min(c.target, mini.pts.O)} of ${c.target} points`);
}
export function moveText(f, who) { const s = f.gs; return s ? `${who} swapped for ${s.n}${s.steps.length > 1 ? ' with a combo' : ''}` : `${who} ran out of time`; }
// The two gems sliding past each other; then each step's burst, a note higher with every step of the cascade, and the
// gems landing; a chime where the cascade ran three steps or more; the rattle of a shuffle.
export function sounds(f, add, won, mini, last) {
  const s = f.gs; if (!s || !s.steps) return;
  const T = gemsTimes(s, f.lead), own = f.own;                     // (own: this phone's swap, its slide heard as it was made, and online its first burst)
  if (!own) add('gsSwap', 0);
  T.steps.slice(0, 12).forEach((t, k) => { if (k || !own || !own.popped) add('gsPop', Math.max(0, t.pop), 1 + Math.min(k, 8) * 0.12); add('gsLand', t.land - 50, 1 + Math.min(k, 8) * 0.04); });
  if (T.steps.length >= 3) add('sparkle', T.steps[2].pop + 90);
  if (T.sh != null) add('gsShuffle', T.sh);
}
