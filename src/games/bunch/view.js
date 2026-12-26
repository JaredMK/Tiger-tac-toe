// Bunch Pop's screen: the tallies, the tray of blocks, the line under it. A tap on a block pops its whole bunch (the
// move is that block's cell); the refill is the server's online, so the bunch only shows pressed until the record
// lands. A move plays from its flash (flash.bun = the square's `last`): the bunch pops, the blocks above fall with the
// new ones dropping in over them, and a board with no bunch left is wiped for a fresh one. Timings: rules.js BUNCH.
import { BUNCH, bunchArr, bunchCfg, bunchFrames, bunchOf, bunchTimes } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked, moveWait } from '../../net/room.js';
import { N, REDUCED, app, state } from '../../ui/app.js';
import { arcTally, gaugeBar } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the pop plays from the move, for everyone
export const hold = f => (f.kind === 'again' ? 0 : null);         // taps left this turn: on to the next the moment this one has played
// The blocks: six colors, none a player's red or yellow, each with its own mark so no block is told by color alone.
const KINDS = [
  { name: 'blue', c: '#3f8ff0', d: '#1f5fb8', m: '<circle cx="20" cy="20" r="6.500"/>' },
  { name: 'green', c: '#3fbf62', d: '#23873f', m: '<rect x="13.500" y="13.500" width="13" height="13" rx="2"/>' },
  { name: 'purple', c: '#9a66e6', d: '#6a3bb5', m: '<path d="M20 12.500 27.500 26.500h-15z"/>' },
  { name: 'pink', c: '#f062a6', d: '#bb3877', m: '<path d="M20 12 28 20 20 28 12 20z"/>' },
  { name: 'teal', c: '#18bfb9', d: '#0e8681', m: '<path d="M20 11.500l2.400 5.600 6.100.500-4.600 4 1.400 5.900L20 24.300l-5.300 3.200 1.400-5.900-4.600-4 6.100-.500z"/>' },
  { name: 'gray', c: '#aab2c0', d: '#6f7887', m: '<path d="M13 17.500h14M13 22.500h14" fill="none" stroke-width="3.200" stroke-linecap="round"/>' },
];
const DEFS = `<svg class="bundefs" width="0" height="0" aria-hidden="true"><defs>${KINDS.map((q, k) => `<symbol id="bunk${k}" viewBox="0 0 40 40"><rect x="3" y="5.500" width="34" height="32" rx="7" fill="#161210"/><rect x="3" y="2.500" width="34" height="32" rx="7" fill="${q.c}" stroke="#161210" stroke-width="2.600"/><g transform="translate(0 -1.500)" fill="${q.d}" stroke="${q.d}">${q.m}</g></symbol>`).join('')}</defs></svg>`;
const block = k => `<svg class="bung" viewBox="0 0 40 40" aria-hidden="true"><use href="#bunk${k}"/></svg>`;
const at = (i, n) => `--bc:${i % n};--br:${Math.floor(i / n)}`;
let sent = null;                                                   // { sq, was, cells }: the bunch tapped, on its way
const cur = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'bunch' && !state.flash && !state.done && !blocked() ? m : null; };
function shake(i) {
  if (REDUCED || !app || typeof app.querySelector !== 'function') return;
  const el = app.querySelector(`.bungrid .bunc[data-i="${i}"]`);
  try { if (el && el.animate) el.animate([{ translate: '0 0' }, { translate: '-9% 0' }, { translate: '9% 0' }, { translate: '0 0' }], { duration: 200, easing: 'ease-out' }); } catch (e) { /* (no shake) */ }
}
function tapAct(el) {
  const m = cur(); if (!m) return;
  const i = Number(el.dataset.i); if (!(i >= 0 && i < m.n * m.n)) return;
  const cells = bunchOf(bunchArr(m.b), m.n, i);
  if (cells.length < bunchCfg(m).min) { shake(i); SND.play('bunNo'); haptic('tap'); return; }
  sent = { sq: state.zoom, was: m.b, cells };
  attemptMove(i);
  if (sent) render();
}
export const actions = { 'bunch-cell': el => { ownPress(); tapAct(el); } };
const taps = k => `${k} more ${k === 1 ? 'tap' : 'taps'}`;
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const c = bunchCfg(mini), n = mini.n, s = a && a.bun && a.bun.x ? a.bun : null, o = { view, locked, turn };
  if (s || (sent && sent.was !== mini.b)) sent = null;             // (the pop has landed, or the board has moved on)
  const rest = !s && (view || d) && mini.last ? mini.last : null, by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d;
  const T = s ? bunchTimes(s) : null, cap = v => Math.min(c.target, v);
  const tal = p => {
    const mover = s && a.by === p, to = cap(mover ? s.to : mini.pts[p]), from = mover ? cap(s.from) : to;
    let num = `<b>${to}</b>`, bar = gaugeBar({ goal: c.target, now: to });
    if (mover && to !== from) {
      const t = Math.round(BUNCH.pop / 2);
      num = `<span class="bunn"><b class="bunv" style="--u:${t}ms">${from}</b><b class="bunv fin" style="--f:${t}ms">${to}</b></span>`;
      bar = gaugeBar({ goal: c.target, now: to, was: from, at: t, ms: 300 });
    }
    return arcTally(p, o, `<span class="wtal">${bar}<span class="npts" aria-label="${to} of ${c.target}">${num}<small>/${c.target}</small></span></span>`);
  };
  const still = (arr, cls) => arr.map((k, i) => `<i class="bunc${cls ? cls(i) : ''}" data-i="${i}" style="${at(i, n)}">${block(k)}</i>`).join('');
  let board, line = '';
  if (s) {
    const fr = bunchFrames(s, n), gone = new Set(s.x);
    board = `<div class="bunl" style="--u:${T.fall}ms">${fr.before.map((k, i) => `<i class="bunc${gone.has(i) ? ' pop' : ''}" style="${at(i, n)}">${block(k)}</i>`).join('')}</div>`
      + `<div class="bunl${T.sh == null ? ' fin' : ''}" style="--f:${T.fall}ms${T.sh != null ? `;--u:${T.sh + BUNCH.wipe / 2}ms` : ''}">${fr.after.map((k, i) => `<i class="bunc${fr.d[i] ? ' drop' : ''}${T.sh != null ? ' out' : ''}" style="${at(i, n)}${fr.d[i] ? `;--d:${fr.d[i]}` : ''}">${block(k)}</i>`).join('')}</div>`
      + (T.sh != null ? `<div class="bunl fin in" style="--f:${T.sh + BUNCH.wipe / 2}ms">${still(bunchArr(s.sh))}</div>` : '');
    const say = [[`+${s.n}`, Math.round(BUNCH.pop / 2)]];
    if (T.sh != null) say.push(['New blocks!', T.sh]);
    line = say.map(([w, t], k) => `<span class="bunw${k + 1 < say.length ? '' : ' fin'}" style="--f:${t}ms${k + 1 < say.length ? `;--u:${say[k + 1][1]}ms` : ''}">${w}</span>`).join('');
  } else {
    const arr = bunchArr(mini.b), wait = sent && sent.sq === state.zoom && moveWait && !view ? new Set(sent.cells) : null;
    const size = new Map(), lone = i => { if (!size.has(i)) { const g = bunchOf(arr, n, i); for (const k of g) size.set(k, g.length); } return size.get(i) < c.min; };   // (a block with no bunch cannot be popped: set back, so what can be tapped is plain)
    board = `<div class="bunl still">${arr.map((k, i) => {
      const cls = `bunc${wait && wait.has(i) ? ' pend' : ''}${lone(i) ? ' lone' : ''}`;
      return mine ? `<button class="${cls}" data-act="bunch-cell" data-i="${i}" style="${at(i, n)}" aria-label="${(KINDS[k] || KINDS[0]).name} block, row ${Math.floor(i / n) + 1}, column ${i % n + 1}">${block(k)}</button>` : `<i class="${cls}" data-i="${i}" style="${at(i, n)}">${block(k)}</i>`;
    }).join('')}</div>`;
    const fin = mini.final, ans = fin ? (fin.by === 'X' ? 'O' : 'X') : null, run = mini.run && mini.run.by === turn ? mini.run : null;
    if (rest && rest.n) line = `<span class="bunw fin">+${rest.n}</span>`;
    else if (fin && !view && !(run && fin.by === turn)) line = `<span class="bunw fin note">${turn === ans ? `Beat ${fin.pts} to win` : `${fin.pts} to beat`}</span>`;   // (Equal turns: the answer owed)
    else if (run && !view) line = `<span class="bunw fin note">${taps(run.left)}</span>`;
  }
  return `<div class="g-bun pc-${by}" style="--tp:${BUNCH.pop}ms;--tf:${BUNCH.fall}ms;--tw:${BUNCH.wipe / 2}ms">${DEFS}<div class="ctals two">${tal('X')}${tal('O')}</div><div class="bunbox"><div class="bungrid${mine ? ' live' : ''}" style="--n:${n}" role="group" aria-label="The blocks">${board}</div><p class="bunline" aria-live="polite">${line}</p></div></div>`;
}
export function heldSub(mini, turn, f, a) { return f || !mini.run ? '' : `<b class="${turn}">${N(turn)}</b>: ${taps(mini.run.left)}`; }
export function miniature(mini, final) {
  const c = bunchCfg(mini), n = mini.n, W = n * 10 + 4, arr = bunchArr(mini.b);
  const art = `<svg class="tbun" viewBox="0 0 ${W} ${W}"><rect class="tbunb" x="1" y="1" width="${W - 2}" height="${W - 2}" rx="5"/>${arr.map((k, i) => `<rect class="tbunk" x="${i % n * 10 + 2.6}" y="${Math.floor(i / n) * 10 + 2.6}" width="8.800" height="8.800" rx="2" fill="${(KINDS[k] || KINDS[0]).c}"/>`).join('')}</svg>`;
  return thumbArt(art, barRows(mini.pts, c.target), 'tbunw', `Bunch Pop: X ${Math.min(c.target, mini.pts.X)}, O ${Math.min(c.target, mini.pts.O)} of ${c.target} points`);
}
export function moveText(f, who) { const s = f.bun; return s ? `${who} popped ${s.n}` : `${who} ended the turn`; }
// The pop (deeper for a bigger bunch), the blocks landing, a chime for a big one, the wipe of a fresh board.
export function sounds(f, add, won, mini, last) {
  const s = f.bun; if (!s || !s.x) return;
  const T = bunchTimes(s);
  add('bunPop', 0, Math.max(0.7, 1.3 - s.n * 0.05));
  add('bunLand', T.land - 60);
  if (s.n >= 8) add('sparkle', 120);
  if (T.sh != null) add('bunWipe', T.sh);
}
