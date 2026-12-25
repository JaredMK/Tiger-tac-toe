// Triple Up: the screen, the miniature, the move's words and sounds.
// One tray of numbered tiles for both players, each tile a button on this phone's turn (a raised block that presses
// in), tinted by its number on the game's own cool scale (mint to plum: never a player's red or yellow). Under the
// tray the result's line ("+3", "+7 Chain!") and the turn's taps as pips, in the color of whoever is tapping: a pip
// empties with each tap.
// A move plays from the move itself (its flash), for everyone: the tapped tile goes up one (TUP.bump), then each step
// of the chain: the group's tiles slide into the one that stays, which goes up one (TUP.join), the tiles above fall and
// new ones drop in from the top (TUP.fall), the tapper's points counting on with each step. Every moment comes from
// `tupTimes`; the board is one layer a moment (`--f` to `--u`), so a redraw mid-move carries on.
// Online the new tiles are the server's draw: until its record lands the tapped tile only shows pressed.
import { TUP, tupArr, tupCfg, tupFrames, tupLeft, tupTimes } from './rules.js';
import { ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { blocked, moveWait } from '../../net/room.js';
import { N, state } from '../../ui/app.js';
import { arcTally, gaugeBar } from '../../ui/progress.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // (the tap plays from the move itself)
export const hold = f => (f && f.tup && f.tup.left > 0 ? 0 : null);   // (taps left: no wait between them)
const shade = v => Math.max(1, Math.min(10, v));
const at = (i, n) => `--gc:${i % n};--gr:${Math.floor(i / n)}`;
const tile = (v, i, n, cls = '', extra = '') => `<i class="tuc v${shade(v)}${cls}" style="${at(i, n)}${extra}"><b>${v}</b></i>`;
const words = (tot, k) => `+${tot}${k >= 1 ? ' Chain!' : ''}`;
let sent = null;                                                   // { sq, c, was }: this phone's tap on its way to the server
const cur = () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; return m && m.type === 'tripleup' && !state.flash && !state.done && !blocked() ? m : null; };
export const actions = {
  'tup-cell': el => {
    ownPress();
    const m = cur(); if (!m) return;
    const i = Number(el.dataset.i), g = tupArr(m.b); if (!(i >= 0 && i < g.length) || g[i] >= TUP.cap) return;
    sent = { sq: state.zoom, c: i, was: m.b };
    attemptMove(i);
  },
};
// A move as layers: the board with the tapped tile gone up; each step's group sliding together, then the fall; the end.
function layers(s, n, T) {
  const fr = tupFrames(s, n), K = fr.steps.length, out = [];
  const layer = (cls, f, u, cells) => `<div class="tul${cls}" style="--f:${Math.round(f)}ms${u != null ? `;--u:${Math.round(u)}ms` : ''}">${cells}</div>`;
  out.push(layer(K ? '' : ' fin', 0, K ? T.steps[0].join : null, fr.start.map((v, i) => tile(v, i, n, i === s.c ? ' bump' : '')).join('')));
  fr.steps.forEach((st, k) => {
    const t = T.steps[k], to = new Map(), made = new Map(); let cells = '';
    for (const [a, v, grp] of st.m) { made.set(a, v + 1); for (const c of grp) if (c !== a) to.set(c, a); }
    st.g.forEach((v, i) => {
      if (to.has(i)) { const a = to.get(i); cells += tile(v, i, n, ' join', `;--dx:${(a % n) - (i % n)};--dy:${Math.floor(a / n) - Math.floor(i / n)};--t:${t.join}ms`); }
      else cells += tile(v, i, n);
    });
    for (const [a, v] of made) cells += tile(v, a, n, ' made', `;--t:${Math.round(t.join + TUP.join * 0.6)}ms`);
    out.push(layer('', t.join, t.fall, cells));
    const last = k + 1 === K;
    out.push(layer(last ? ' fin' : '', t.fall, last ? null : T.steps[k + 1].join, st.after.map((v, i) => tile(v, i, n, st.fallen[i] ? ' drop' : '', st.fallen[i] ? `;--d:${st.fallen[i]};--t:${t.fall}ms` : '')).join('')));
  });
  return out.join('');
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const c = tupCfg(mini), n = mini.n, s = a && a.tup && a.tup.was ? a.tup : null, o = { view, locked, turn };
  if (s || (sent && sent.was !== mini.b)) sent = null;             // (the tap has landed, or the board has moved on)
  const rest = !s && (view || d) && mini.last ? mini.last : null, by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d;
  const T = s ? tupTimes(s) : null, cap = v => Math.min(c.target, v);
  const tal = p => {
    const mover = s && a.by === p, to = cap(mover ? s.to : mini.pts[p]), from = mover ? cap(s.from) : to;
    let num = `<b>${to}</b>`, bar = gaugeBar({ goal: c.target, now: to });
    if (mover && to !== from) {
      const vals = [[from, 0]]; let acc = s.from;
      s.steps.forEach((st, k) => { for (const m of st.m) acc += m[2].length; vals.push([cap(acc), T.steps[k].join + TUP.join * 0.6]); });
      num = `<span class="tun">${vals.map(([v, t], k) => `<b class="tuv${k + 1 < vals.length ? '' : ' fin'}" style="--f:${Math.round(t)}ms${k + 1 < vals.length ? `;--u:${Math.round(vals[k + 1][1])}ms` : ''}">${v}</b>`).join('')}</span>`;
      bar = gaugeBar({ goal: c.target, now: to, was: from, at: vals[1][1], ms: vals[vals.length - 1][1] - vals[1][1] + 300 });
    }
    return arcTally(p, o, `<span class="wtal">${bar}<span class="npts" aria-label="${to} of ${c.target}">${num}<small>/${c.target}</small></span></span>`);
  };
  let board, line = '', of = c.taps, left, spent = false;
  if (s) {
    board = layers(s, n, T); of = s.of || c.taps; left = s.left; spent = true;
    let acc = 0; const say = s.steps.map((st, k) => { for (const m of st.m) acc += m[2].length; return [words(acc, k), T.steps[k].join + TUP.join * 0.6]; });
    line = say.map(([w, t], k) => `<span class="tuw${k + 1 < say.length ? '' : ' fin'}" style="--f:${Math.round(t)}ms${k + 1 < say.length ? `;--u:${Math.round(say[k + 1][1])}ms` : ''}">${w}</span>`).join('');
  } else {
    const arr = tupArr(mini.b), wait = sent && sent.sq === state.zoom && moveWait && !view ? sent : null;
    board = `<div class="tul still">${arr.map((v, i) => {
      const cls = `tuc v${shade(v)}${wait && wait.c === i ? ' pend' : ''}`;
      return mine && v < TUP.cap ? `<button class="${cls}" data-act="tup-cell" data-i="${i}" style="${at(i, n)}" aria-label="${v}, row ${Math.floor(i / n) + 1}, column ${i % n + 1}"><b>${v}</b></button>` : `<i class="${cls}" data-i="${i}" style="${at(i, n)}"><b>${v}</b></i>`;
    }).join('')}</div>`;
    left = rest ? rest.left : tupLeft(mini); if (rest) of = rest.of || c.taps;
    const fin = mini.final, ans = fin ? (fin.by === 'X' ? 'O' : 'X') : null;
    if (rest && rest.n) line = `<span class="tuw fin">${words(rest.n, rest.steps.length - 1)}</span>`;
    else if (fin && !view) line = `<span class="tuw fin note">${turn === ans ? `Beat ${fin.pts} to win` : `${fin.pts} to beat`}</span>`;
  }
  const pips = Array.from({ length: of }, (_, k) => `<i class="${k < left ? 'on' : spent && k === left ? 'on out' : ''}"></i>`).join('');
  return `<div class="g-tup pc-${by}" style="--tb:${TUP.bump}ms;--tj:${TUP.join}ms;--tf:${TUP.fall}ms"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="tubox"><div class="tugrid${mine ? ' live' : ''}" style="--n:${n}" role="group" aria-label="The tiles">${board}</div><p class="tuline" role="status">${line}</p><p class="tutaps" aria-label="${left} of ${of} taps left"><span>Taps left</span><span class="tupips">${pips}</span></p></div></div>`;
}
// The line under the game's name while the turn's taps are not all made (ui/mini.js heldSub).
export function heldSub(mini, turn, f, a) { const k = tupLeft(mini); return f ? '' : `<b class="${turn}">${N(turn)}</b> · ${k} ${k === 1 ? 'tap' : 'taps'} left`; }
// The miniature: the tray as tinted blocks (no numbers: they would be too small to read), beside each player's points.
export function miniature(mini, final) {
  const c = tupCfg(mini), n = mini.n, W = n * 10 + 4, arr = tupArr(mini.b);
  const art = `<svg class="ttu" viewBox="0 0 ${W} ${W}"><rect class="ttub" x="1" y="1" width="${W - 2}" height="${W - 2}" rx="4"/>${arr.map((v, i) => `<rect class="ttuc v${shade(v)}" x="${i % n * 10 + 3}" y="${Math.floor(i / n) * 10 + 3}" width="8" height="8" rx="1.8"/>`).join('')}</svg>`;
  return thumbArt(art, barRows(mini.pts, c.target), 'ttuw', `Triple Up: X ${Math.min(c.target, mini.pts.X)}, O ${Math.min(c.target, mini.pts.O)} of ${c.target} points`);
}
export function moveText(f, who) { const s = f.tup; return s && s.n ? `${who} tapped for ${s.n}${s.steps.length > 1 ? ' with a chain' : ''}` : `${who} tapped a tile`; }
// The tap; then each step's tiles clicking together, a note higher with every step of a chain, and the tiles landing;
// a chime where the chain ran three steps or more.
export function sounds(f, add, won, mini, last) {
  const s = f.tup; if (!s || !s.was) return;
  const T = tupTimes(s);
  add('tupTap', 0);
  T.steps.slice(0, 12).forEach((t, k) => { add('tupJoin', t.join + TUP.join * 0.5, 1 + Math.min(k, 8) * 0.12); add('tupLand', t.land - 50, 1 + Math.min(k, 8) * 0.04); });
  if (T.steps.length >= 3) add('sparkle', T.steps[2].join + 90);
}
