// Mole Bonk: the screen, the miniature, the move's words and sounds, and this phone's round.
// The field is a canvas: a lawn with holes in it under a wooden rail (the round's counts and the time bar). Moles
// (original drawings) pop out of the holes: each wears a hard hat in a player's colour with that player's drawn mark
// (the mover's own, or the other player's); a bomb mole is charcoal with a lit bomb on its head (never a player's
// colour). A mole's life, all from the round's own clock: it pops up with a bounce (MOLE.rise), taunts (it sways,
// waggles its paws by its ears, sticks its tongue out, says a word), then gives its tell for the last `tell` ms (wide
// eyes, sweat, a shiver, sinking a little) and drops (MOLE.sink). This phone's round is live from Go (ui/round.js):
// a tap brings the mallet down where it was made; on a mole that is up it squashes flat with stars, a burst word
// (BONK! in the bonker's colour; OOPS! for the other player's; BOOM! for a bomb, which ends the round) and the point
// floating off in its owner's colour; on nothing, a puff of dust and the thud of the grass (no penalty). Anyone
// else's round is never streamed: its result is laid out on a tray, each mole bonked landing in turn.
import { MOLE, moleCfg, moleHoles, moleRound, moleShowMs } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { app, state } from '../../ui/app.js';
import { fxAt } from '../../ui/fx.js';
import { ownMove } from '../../ui/haptics.js';
import { lateAt } from '../../ui/progress.js';
import { makeRound } from '../../ui/round.js';
import { drawTimeBar, runColours, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is a round's result: shown from the flash
export const MOLEV = { mallet: 230, whiff: 320, word: 520, tall: 26, zoneX: 15.5, zoneUp: 30, zoneDown: 8 };   // ms: the mallet's swing, a miss's dust, a burst word; tall: a mole's height out of its hole; zone*: a hole's tap area about its middle (units)
const other = p => (p === 'X' ? 'O' : 'X');
let src = null, hooked = false, outro = null;                      // outro: this phone's round just ended, kept to ease it out under its result
const round = makeRound('moles', {
  mine: () => !!src && src.mine,
  begin: (mini, p) => { const c = moleCfg(mini); return { c, items: moleRound(mini, p), holes: moleHoles(c.holes), hit: new Map(), taps: [], own: 0, gave: 0, from: mini.score[p], ofrom: mini.score[other(p)], boom: null, done: null, up: 0 }; },
  step: (L, ms) => {
    while (L.up < L.items.length && L.items[L.up].t <= ms) { if (L.boom == null && L.done == null) SND.play('mlPop', { rate: L.items[L.up].k === 2 ? 0.7 : 0.95 + (L.up % 4) * 0.07 }); L.up++; }   // each mole's pop, once, as it comes up
    return !(L.boom != null ? ms > L.boom + MOLE.boom : L.done != null ? ms > L.done + MOLE.bonk + 250 : ms > L.c.secs * 1000);
  },
  move: L => { outro = { L, sq: L.sq, end: performance.now() - L.t0 }; return { hit: Array.from(L.hit).sort((a, b) => a[0] - b[0]) }; },
  go: () => go(),
});
// The mole up in a hole at `ms` that can still be bonked (its number), or -1.
function upAt(L, h, ms) { for (let i = 0; i < L.items.length; i++) { const it = L.items[i]; if (it.h === h && !L.hit.has(i) && ms >= it.t && ms <= it.t + it.up) return i; } return -1; }
// A tap on the field: the mallet comes down there; a mole up in that hole is bonked.
function tap(e) {
  const L = round.live, cv = app && app.querySelector ? app.querySelector('canvas.mlcv') : null;
  if (!L || !cv || L.boom != null || L.done != null) return;
  const b = cv.getBoundingClientRect(), x = (e.clientX - b.left) / b.width * MOLE.w, y = (e.clientY - b.top) / b.height * MOLE.h, ms = performance.now() - L.t0;
  let h = -1, best = 1e9;
  L.holes.forEach((q, k) => { const dx = Math.abs(x - q.x), dy = y - q.y; if (dx > MOLEV.zoneX || dy < -MOLEV.zoneUp || dy > MOLEV.zoneDown) return; const d = dx * dx + (dy + 10) * (dy + 10); if (d < best) { best = d; h = k; } });
  const i = h < 0 ? -1 : upAt(L, h, ms);
  L.taps.push({ x, y, t: ms, i, h });
  if (i < 0) { SND.play('mlWhiff'); haptic('tap'); return; }
  const it = L.items[i];
  L.hit.set(i, Math.max(0, Math.min(it.up, Math.round(ms - it.t))));
  if (it.k === 2) { L.boom = ms; SND.play('fsBoom'); haptic('error'); return; }
  if (it.k === 0) { L.own++; SND.play('mlBonk', { rate: 0.92 + Math.min(6, L.own) * 0.05 }); haptic('medium'); if (L.from + L.own >= L.c.target) L.done = ms; }
  else { L.gave++; SND.play('mlOops'); haptic('error'); if (L.ofrom + L.gave >= L.c.target) L.done = ms; }
}
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => { if (round.live && state.screen === 'mini' && runInputAt(e.target) && e.target.closest && e.target.closest('.mlfield')) { ownPress(); tap(e); e.preventDefault(); } }, { passive: false });
}
export const actions = { 'ml-go': () => { ownPress(); if (!round.live) { SND.play('go'); round.start(); } } };

// ---- the drawing (u: a field unit in pixels; a mole is drawn about its hole's middle, y up the screen negative) ----
const FUR = '#9a6a44', BELLY = '#e0bd92', COAL = '#4b4b58', COALB = '#74748a', PINK = '#f08aa0';
const back = u => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2;      // out with a bounce past the end
function mark(c, p, x, y, r, w, ink) {                             // a player's drawn mark: ink under, white over
  c.lineCap = 'round';
  for (const [col, lw] of [[ink, w * 2], ['#fff', w]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); if (p === 'X') { c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); } else c.arc(x, y, r * 1.1, 0, 7); c.stroke(); }
}
function star(c, x, y, r, rot) { c.beginPath(); for (let a = 0; a < 10; a++) { const rr = a % 2 ? r * 0.45 : r, an = rot + a * Math.PI / 5; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } c.closePath(); }
// A mole, its feet at (0, 0): who (a player's mark on its hat; null a bomb mole), mood 'taunt' | 'tell' | 'bonk' | 'still', T its mood's clock (ms), i its number (so no two move alike).
function mole(c, u, P, who, mood, T, i) {
  const bomb = !who, fur = bomb ? COAL : FUR, lw = 0.75 * u, sway = mood === 'taunt' ? Math.sin(T / 95 + i) : mood === 'tell' ? Math.sin(T / 21) * 0.7 : 0;
  c.save(); c.translate(sway * 1.3 * u, 0); c.rotate(mood === 'taunt' ? Math.sin(T / 140 + i) * 0.07 : 0);
  c.lineJoin = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw;
  c.fillStyle = fur; c.beginPath(); c.roundRect(-9.5 * u, -25 * u, 19 * u, 34 * u, 9.5 * u); c.fill(); c.stroke();           // the body
  c.fillStyle = bomb ? COALB : BELLY; c.beginPath(); c.ellipse(0, -5.5 * u, 6 * u, 7.5 * u, 0, 0, 7); c.fill();
  const hands = mood === 'taunt' ? [[-11.2, -15.5 + Math.sin(T / 70 + i) * 1.6], [11.2, -15.5 - Math.sin(T / 70 + i) * 1.6]] : mood === 'bonk' ? [[-12, -9], [12, -9]] : [[-9.6, -2.2], [9.6, -2.2]];   // paws: on the hole's edge, or up by its ears, waggling
  c.fillStyle = bomb ? COALB : '#c98f62'; for (const [hx, hy] of hands) { c.beginPath(); c.ellipse(hx * u, hy * u, 3 * u, 2.4 * u, 0, 0, 7); c.fill(); c.stroke(); }
  if (bomb) {                                                       // the bomb on its head, its fuse lit
    c.fillStyle = '#1c1c22'; c.beginPath(); c.arc(0, -28.5 * u, 5.4 * u, 0, 7); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(-1.8 * u, -30.5 * u, 1.5 * u, 0.9 * u, -0.6, 0, 7); c.fill();
    c.strokeStyle = '#c9a36b'; c.lineWidth = 0.9 * u; c.beginPath(); c.moveTo(1.5 * u, -33.4 * u); c.quadraticCurveTo(4.5 * u, -37 * u, 6.5 * u, -35 * u); c.stroke();
    c.fillStyle = Math.floor(T / 80) % 2 ? '#fff' : '#9fe8ff'; star(c, 6.5 * u, -35 * u, 2.4 * u, T / 60); c.fill();
    c.strokeStyle = P.ink; c.lineWidth = lw;
  } else {                                                          // the hard hat in its player's colour, with their mark
    c.fillStyle = who === 'O' ? P.O : P.X;
    c.beginPath(); c.ellipse(0, -17.2 * u, 10.2 * u, 9.6 * u, 0, Math.PI, 0); c.closePath(); c.fill(); c.stroke();
    c.beginPath(); c.roundRect(-12 * u, -18.2 * u, 24 * u, 2.8 * u, 1.2 * u); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(-4.6 * u, -23.2 * u, 2.6 * u, 1.3 * u, -0.5, 0, 7); c.fill();
    mark(c, who, 0, -21.6 * u, 2.5 * u, 1.05 * u, P.ink);
    c.strokeStyle = P.ink; c.lineWidth = lw;
  }
  const ey = -11.4 * u;                                             // the face
  if (mood === 'bonk') { c.lineWidth = 0.95 * u; c.lineCap = 'round'; for (const ex of [-3.7, 3.7]) { c.beginPath(); c.moveTo((ex - 1.5) * u, ey - 1.5 * u); c.lineTo((ex + 1.5) * u, ey + 1.5 * u); c.moveTo((ex + 1.5) * u, ey - 1.5 * u); c.lineTo((ex - 1.5) * u, ey + 1.5 * u); c.stroke(); } c.lineWidth = lw; }
  else {
    const wide = mood === 'tell', wink = mood === 'taunt' && Math.floor(T / 260 + i) % 3 === 0;
    for (const ex of [-3.7, 3.7]) {
      if (wink && ex > 0) { c.beginPath(); c.moveTo((ex - 1.8) * u, ey); c.quadraticCurveTo(ex * u, ey - 1.6 * u, (ex + 1.8) * u, ey); c.stroke(); continue; }
      c.fillStyle = '#fff'; c.beginPath(); c.arc(ex * u, ey, (wide ? 2.9 : 2.3) * u, 0, 7); c.fill(); c.stroke();
      c.fillStyle = P.ink; c.beginPath(); c.arc(ex * u, ey + (wide ? 1.1 : 0.2) * u, (wide ? 0.8 : 1.15) * u, 0, 7); c.fill();
    }
    if (bomb) { c.lineWidth = 1.1 * u; c.lineCap = 'round'; c.beginPath(); c.moveTo(-6.4 * u, ey - 4.2 * u); c.lineTo(-1.6 * u, ey - 2.4 * u); c.moveTo(6.4 * u, ey - 4.2 * u); c.lineTo(1.6 * u, ey - 2.4 * u); c.stroke(); c.lineWidth = lw; }   // (a scowl)
  }
  c.fillStyle = PINK; c.beginPath(); c.ellipse(0, -7.2 * u, 2.3 * u, 1.6 * u, 0, 0, 7); c.fill(); c.stroke();                 // the nose
  if (mood === 'taunt' && !bomb) {                                  // tongue out, wagging
    c.fillStyle = '#5b2a1c'; c.beginPath(); c.ellipse(0, -3.9 * u, 2.6 * u, 1.5 * u, 0, 0, 7); c.fill();
    c.save(); c.translate(0, -3.9 * u); c.rotate(Math.sin(T / 60 + i) * 0.35); c.fillStyle = '#ff6f8e'; c.beginPath(); c.roundRect(-1.4 * u, 0, 2.8 * u, 4 * u, 1.3 * u); c.fill(); c.stroke(); c.restore();
  } else if (mood === 'tell' || mood === 'bonk') { c.fillStyle = '#5b2a1c'; c.beginPath(); c.ellipse(0, -3.6 * u, (mood === 'bonk' ? 2.4 : 1.6) * u, (mood === 'bonk' ? 1.1 : 1.9) * u, 0, 0, 7); c.fill(); c.stroke(); }   // an "o" of alarm, or a flat grimace
  else { c.fillStyle = '#fff'; for (const tx of [-1.5, 0.1]) { c.beginPath(); c.rect(tx * u, -5.6 * u, 1.4 * u, 2.2 * u); c.fill(); c.stroke(); } }   // its two teeth
  if (mood === 'tell') { c.fillStyle = '#7fd0ff'; for (const [sx, k] of [[-13, 0], [13.5, 1]]) { const f = ((T / 260 + k * 0.5) % 1); c.globalAlpha = 1 - f; c.beginPath(); c.ellipse((sx + (sx < 0 ? -1 : 1) * f * 3) * u, (-20 + f * 6) * u, 1.1 * u, 1.7 * u, 0, 0, 7); c.fill(); c.stroke(); } c.globalAlpha = 1; }   // sweat flying off
  c.restore();
}
function hole(c, u, P, x, y) {                                      // a hole's back: the dark mouth in a ring of earth
  c.fillStyle = '#8a6b3f'; c.strokeStyle = P.ink; c.lineWidth = 0.7 * u; c.beginPath(); c.ellipse(x * u, y * u, 14.4 * u, 6.4 * u, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = '#2b1d12'; c.beginPath(); c.ellipse(x * u, (y - 0.4) * u, 11.6 * u, 4.5 * u, 0, 0, 7); c.fill();
}
function lip(c, u, P, x, y) {                                       // and its front, over whatever is in it
  c.fillStyle = '#a17c4a'; c.strokeStyle = P.ink; c.lineWidth = 0.7 * u;
  c.beginPath(); c.ellipse(x * u, y * u, 14.4 * u, 6.4 * u, 0, 0, Math.PI); c.ellipse(x * u, (y - 0.4) * u, 11.6 * u, 4.5 * u, 0, Math.PI, 0, true); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = '#3f8f34'; c.lineWidth = 0.9 * u; c.lineCap = 'round';
  for (const [gx, gh] of [[-13.6, 3], [-11.4, 4.2], [11.8, 4], [14, 3]]) { c.beginPath(); c.moveTo((x + gx) * u, (y + 5) * u); c.lineTo((x + gx + (gx < 0 ? -0.8 : 0.8)) * u, (y + 5 - gh) * u); c.stroke(); }
}
function burst(c, u, x, y, k, col, P, word, size) {                 // a comic burst with its word; k: 0..1 through its life
  c.save(); c.translate(x * u, y * u); c.rotate(-0.12); c.globalAlpha = k > 0.7 ? Math.max(0, 1 - (k - 0.7) / 0.3) : 1; c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = 0.7 * u; c.lineJoin = 'round';
  const s = (size || 1) * (0.55 + 0.55 * Math.min(1, k * 5) - 0.1 * Math.min(1, Math.max(0, k * 5 - 1)));
  c.beginPath(); for (let a = 0; a < 20; a++) { const rr = (a % 2 ? 8.5 : 14) * u * s, an = a * Math.PI / 10; c.lineTo(Math.cos(an) * rr * 1.25, Math.sin(an) * rr * 0.8); } c.closePath(); c.fill(); c.stroke();
  c.font = `400 ${Math.round(8.2 * u * s)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.ink; c.fillText(word, 0, 0.6 * u);
  c.restore();
}
function mallet(c, u, P, x, y, k, col) {                            // the mallet, its head coming down on (x, y); k: 0..1 through the swing
  const a = k < 0.3 ? -1.25 + 1.35 * (k / 0.3) : 0.1 - 0.5 * ((k - 0.3) / 0.7);
  c.save(); c.translate((x + 13) * u, (y + 3) * u); c.rotate(a); c.globalAlpha = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1; c.strokeStyle = P.ink; c.lineWidth = 0.7 * u; c.lineJoin = 'round';
  c.fillStyle = '#c99a5b'; c.beginPath(); c.roundRect(-13 * u, -1.4 * u, 26 * u, 2.8 * u, 1.2 * u); c.fill(); c.stroke();
  c.fillStyle = col; c.beginPath(); c.roundRect(-18.5 * u, -7.5 * u, 9 * u, 15 * u, 2 * u); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(-17.3 * u, -6.2 * u, 1.6 * u, 12.4 * u);
  c.restore();
}
function lawn(c, W, H, u, P) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#9bd873'); g.addColorStop(1, '#63b24c'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.1)'; for (let k = 0; k < 6; k += 2) c.fillRect(k * W / 6, 0, W / 6, H);       // mown stripes
  c.fillStyle = P.wood; c.fillRect(0, 0, W, 15 * u); c.fillStyle = P.wood2; for (let k = 1; k < 5; k++) c.fillRect(k * W / 5 - 0.3 * u, 0, 0.6 * u, 15 * u);   // the rail along the top: the round's counts, under the time bar
  c.fillStyle = P.ink; c.fillRect(0, 14.6 * u, W, 0.8 * u);
}
// A mole's state at `ms`: null (in its hole), or { e (how far out, 0..1 and a little past), mood, T, sq (its squash, bonked) }.
function stateOf(it, i, ms, hitAt, tell) {
  if (hitAt != null) { const dt = ms - hitAt; if (dt > 380) return null; const e0 = 1, s = Math.sin(Math.min(1, dt / 150) * Math.PI); return { e: e0 * (dt < 150 ? 1 - 0.25 * (dt / 150) : 0.75 * Math.max(0, 1 - (dt - 150) / 230)), mood: 'bonk', T: dt, sq: 0.25 + 0.3 * s }; }
  const dt = ms - it.t;
  if (dt < 0 || dt > it.up + MOLE.sink) return null;
  if (dt < MOLE.rise) return { e: Math.max(0, back(dt / MOLE.rise)), mood: 'still', T: dt, sq: 0 };
  if (dt > it.up) return { e: 0.8 * Math.max(0, 1 - ((dt - it.up) / MOLE.sink) ** 2), mood: 'tell', T: dt, sq: 0 };
  const left = it.up - dt;
  if (left < tell) return { e: 1 - 0.2 * (1 - left / tell), mood: 'tell', T: dt, sq: 0 };
  return { e: 1 + 0.03 * Math.sin(dt / 110 + i), mood: 'taunt', T: dt, sq: 0 };
}
const TAUNTS = ['HA!', 'NYAH!', 'HEY!', 'MISS!'];
function scene(c, u, P, L, ms, by) {                                // a round's lawn at `ms`: the holes, whatever is up, the taps
  const q = other(by);
  L.holes.forEach((h, k) => {
    hole(c, u, P, h.x, h.y);
    for (let i = 0; i < L.items.length; i++) {
      const it = L.items[i]; if (it.h !== k) continue;
      const hitAt = L.hit.has(i) ? it.t + L.hit.get(i) : null, st = stateOf(it, i, ms, hitAt, L.c.tell); if (!st) continue;
      c.save(); c.beginPath(); c.rect((h.x - 22) * u, (h.y - 60) * u, 44 * u, 60.6 * u); c.clip();   // (what is under the hole's middle is in the hole)
      c.translate(h.x * u, (h.y + 2 + (1 - st.e) * MOLEV.tall) * u); if (st.sq) c.scale(1 + st.sq * 0.45, 1 - st.sq);
      mole(c, u, P, it.k === 2 ? null : it.k === 0 ? by : q, st.mood, st.T, i);
      c.restore();
      if (st.mood === 'taunt' && it.k !== 2 && st.T > MOLE.rise + 90 && (i + L.items.length) % 2 === 0) { c.font = `400 ${Math.round(5.4 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.5 * u; c.strokeStyle = P.ink; c.fillStyle = '#fff'; const tx = (h.x + (h.x < 50 ? 13 : -13)) * u, ty = (h.y - 33) * u; c.strokeText(TAUNTS[i % TAUNTS.length], tx, ty); c.fillText(TAUNTS[i % TAUNTS.length], tx, ty); }   // (its taunt, said)
    }
    lip(c, u, P, h.x, h.y);
  });
  for (const t of L.taps) {                                         // each tap: the mallet, and what it met
    const dt = ms - t.t; if (dt < 0 || dt > Math.max(MOLE.bonk, MOLEV.word) + 200) continue;
    const it = t.i >= 0 ? L.items[t.i] : null, h = t.h >= 0 ? L.holes[t.h] : null, x = it ? h.x : t.x, y = it ? h.y - 20 : t.y;
    if (it && dt < MOLE.bonk && it.k !== 2) { c.fillStyle = '#fff'; c.strokeStyle = P.ink; c.lineWidth = 0.5 * u; for (let s = 0; s < 4; s++) { const an = dt / 90 + s * Math.PI / 2; star(c, (h.x + Math.cos(an) * 10) * u, (h.y - 24 + Math.sin(an) * 3 - dt / 60) * u, 2.6 * u, an); c.globalAlpha = Math.max(0, 1 - dt / MOLE.bonk); c.fill(); c.stroke(); } c.globalAlpha = 1; }   // stars round its head
    if (it && dt < MOLEV.word) {
      const who = it.k === 0 ? by : q, col = it.k === 2 ? '#ffb300' : it.k === 0 ? (by === 'O' ? P.O : P.X) : '#fff';
      burst(c, u, h.x, h.y - 31, dt / MOLEV.word, col, P, it.k === 2 ? 'BOOM!' : it.k === 0 ? 'BONK!' : 'OOPS!', it.k === 2 ? 1.5 : 1);
      if (it.k !== 2) { const f = dt / MOLEV.word; c.font = `400 ${Math.round(8 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.8 * u; c.strokeStyle = P.ink; c.fillStyle = who === 'O' ? P.O : P.X; c.globalAlpha = Math.max(0, 1 - f * f); c.strokeText('+1', (h.x + 14) * u, (h.y - 40 - f * 12) * u); c.fillText('+1', (h.x + 14) * u, (h.y - 40 - f * 12) * u); c.globalAlpha = 1; }   // the point, in the colour of whoever it is for
    }
    if (!it && dt < MOLEV.whiff) { const f = dt / MOLEV.whiff; c.fillStyle = `rgba(255,255,255,${(0.7 * (1 - f)).toFixed(2)})`; for (let s = 0; s < 5; s++) { const an = Math.PI + s * Math.PI / 4; c.beginPath(); c.arc((x + Math.cos(an) * (3 + f * 9)) * u, (y + 2 + Math.sin(an) * (1 + f * 4)) * u, (2.4 - f * 1.4) * u, 0, 7); c.fill(); } }   // a miss: a puff of dust off the grass
    if (dt < MOLEV.mallet) mallet(c, u, P, x, y + (it ? 2 : 0), dt / MOLEV.mallet, by === 'O' ? P.O : P.X);
  }
}
function count(c, u, P, x, n, col, align) { c.font = `400 ${Math.round(8 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = align; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.7 * u; c.strokeStyle = P.ink; c.fillStyle = col; c.strokeText(`+${n}`, x * u, 9.6 * u); c.fillText(`+${n}`, x * u, 9.6 * u); }
function head(c, u, P, x, y, who, s, bonked) { c.save(); c.translate(x * u, y * u); c.scale(s, s); c.beginPath(); c.rect(-16 * u, -40 * u, 32 * u, 37 * u); c.clip(); mole(c, u, P, who, bonked ? 'bonk' : 'still', 0, 0); c.restore(); }
const go = stage('canvas.mlcv', (c, W, H, now) => {
  round.tick(now);
  if (!src) return false;
  const P = runColours(), u = W / MOLE.w, L = round.live && round.on(src.zoom) ? round.live : null;
  c.clearRect(0, 0, W, H); lawn(c, W, H, u, P);
  if (L) {                                                          // this phone's round
    const ms = now - L.t0, T = L.c.secs * 1000, q = other(L.p);
    c.save(); if (L.boom != null && ms - L.boom < 260) c.translate(Math.sin(ms / 14) * 1.2 * u * (1 - (ms - L.boom) / 260), Math.cos(ms / 11) * 0.9 * u * (1 - (ms - L.boom) / 260));   // (a bomb: the lawn jumps)
    scene(c, u, P, L, ms, L.p); c.restore();
    count(c, u, P, 5, L.own, L.p === 'O' ? P.O : P.X, 'left'); if (L.gave) count(c, u, P, 95, L.gave, q === 'O' ? P.O : P.X, 'right');
    drawTimeBar(c, W, H, 1 - ms / T, P);
    return true;
  }
  const l = src.show, c0 = src.c;
  if (l) {                                                          // a result on show: the tray of what was bonked
    const at = src.a ? fxAt('move', src.a) : null, t = src.a ? (at == null ? Infinity : now - at) : Infinity, seq = l.seq || [], cols = Math.min(5, Math.max(3, seq.length)), cell = 17, x0 = 50 - (cols - 1) * cell / 2, q = other(l.by);
    const O = src.own && outro && outro.sq === src.zoom ? outro : null, fade = O ? Math.min(1, t / MOLE.pre) : 1;
    if (O && fade < 1) { c.globalAlpha = 1 - fade; scene(c, u, P, O.L, O.end + MOLE.pre * 0.5 * (1 - (1 - fade) * (1 - fade)), O.L.p); c.globalAlpha = 1; }   // this phone's round easing out under its result
    else if (!O || fade >= 1) moleHoles(c0.holes).forEach(h => { hole(c, u, P, h.x, h.y); lip(c, u, P, h.x, h.y); });
    c.globalAlpha = fade; c.fillStyle = 'rgba(255,255,255,.82)'; c.strokeStyle = P.ink; c.lineWidth = 0.8 * u; c.beginPath(); c.roundRect(7 * u, 24 * u, 86 * u, 66 * u, 4 * u); c.fill(); c.stroke(); c.globalAlpha = 1;
    seq.slice(0, 15).forEach((k, n) => {
      const due = MOLE.pre + n * MOLE.show; if (t < due) return;
      const pop = Math.min(1, (t - due) / 150), x = x0 + (n % cols) * cell, y = 54 + Math.floor(n / cols) * 22 + (seq.length <= cols ? 10 : 0);
      if (k === 2) burst(c, u, x, y - 9, Math.min(0.6, (t - due) / MOLE.boom * 0.6), '#ffb300', P, 'BOOM!', 0.8);
      else { head(c, u, P, x, y + (1 - pop) * -7, k === 0 ? l.by : q, 0.52 * (0.6 + 0.4 * back(pop)), true); if (pop >= 1) { c.fillStyle = '#fff'; c.strokeStyle = P.ink; c.lineWidth = 0.4 * u; star(c, (x + 6) * u, (y - 15) * u, 2.2 * u, 0.3); c.fill(); c.stroke(); } }
    });
    if (!seq.length && t >= MOLE.pre) { c.font = `400 ${Math.round(8.5 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(22,18,16,.42)'; c.fillText('NOTHING BONKED', 50 * u, 57 * u); }
    return t < moleShowMs(l) + 200;
  }
  // idle: the cast, half out of their holes: one in the mover's hat, one in the other player's, and a bomb mole when they are on
  const holes = moleHoles(c0.holes), cast = [[0, src.by], [holes.length - 1, other(src.by)]].concat(c0.bombs && c0.w[2] > 0 && holes.length > 2 ? [[Math.floor(holes.length / 2), null]] : []);
  holes.forEach((h, k) => {
    hole(c, u, P, h.x, h.y);
    const m = cast.find(e => e[0] === k);
    if (m) { c.save(); c.beginPath(); c.rect((h.x - 22) * u, (h.y - 60) * u, 44 * u, 60.6 * u); c.clip(); c.translate(h.x * u, (h.y + 2 + 0.25 * MOLEV.tall) * u); mole(c, u, P, m[1], 'still', 0, k); c.restore(); }
    lip(c, u, P, h.x, h.y);
  });
  return false;
});
const words = (l, q) => `${l.own ? `${l.own} bonked!` : 'None bonked'}${l.gave ? ` · <b class="${q}">${q}</b> +${l.gave}` : ''}${l.bomb ? ' · Boom!' : ''}`;
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = moleCfg(mini), s = a && a.ml ? a.ml : null, own = !!s && ownMove(a), o = { view, locked, turn }, on = round.on(state.zoom);
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, by = s ? a.by : rest ? rest.by : turn, mine = !view && !s && !locked && !d, end = s ? moleShowMs(s) : 0;
  const tal = p => ptsTally(p, o, c.target, mini.score[p], s ? (s.by === p ? s.from : s.gave ? s.ofrom : null) : null, end);   // (the other player's tally counts on too when this round gave them points)
  const line = s ? `<p ${lateAt('mlline ' + (s.own ? 'ok' : 'no'), end)} role="status">${words(s, other(s.by))}</p>` : `<p class="mlline${l && !on ? (l.own ? ' ok' : ' no') : ''}">${l && !on ? words(l, other(l.by)) : ''}</p>`;
  src = { mini, c, a: s ? a : null, own, show: on ? null : l, by, mine, zoom: state.zoom };
  const btn = view ? '' : `<button class="big ${turn} mlbtn" data-act="ml-go"${mine && !on ? '' : ' disabled'}>${on ? 'Bonk!' : 'Go'}</button>`;
  go();
  return `<div class="g-ml pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="mlbox"><div class="mlfield${on ? ' live' : ''}"><canvas class="mlcv" aria-label="The lawn: moles pop out of its holes"></canvas></div></div>${line}${btn}</div>`;
}
// The miniature: a mole in a hard hat up out of its hole under a mallet, over each player's points as a bar.
export function miniature(mini, final) {
  const c = moleCfg(mini);
  const art = '<svg class="tml" viewBox="0 0 60 44" aria-hidden="true"><ellipse class="tmle" cx="26" cy="37" rx="19" ry="5.500"/><path class="tmlb" d="M15 37V24a11 11 0 0 1 22 0v13z"/><path class="tmlh" d="M13.500 24a12.500 11 0 0 1 25 0z"/><circle class="tmly" cx="22" cy="28.500" r="1.700"/><circle class="tmly" cx="30" cy="28.500" r="1.700"/><ellipse class="tmln" cx="26" cy="32.500" rx="2.400" ry="1.600"/><path class="tmlm" d="M41 18l12-9"/><rect class="tmlk" x="46" y="1" width="9" height="13" rx="2" transform="rotate(37 50.500 7.500)"/></svg>';
  return thumbArt(art, barRows(mini.score, c.target), 'tmlw col', `Mole Bonk: X ${mini.score.X}, O ${mini.score.O} of ${c.target} points`);
}
export function moveText(f, who) { const s = f.ml; return !s ? `${who} played a round` : `${who} bonked ${s.own}${s.gave ? ` and ${s.gave} of the other player's` : ''}${s.bomb ? ', then a bomb' : ''}`; }
// Someone else's round, as its result is laid out: a bonk for each mole landing on the tray (the mover's own), an
// oops for each of the other player's, the bang if a bomb ended it, then a chime for points or a thud for none. A
// round played here had its bonks live: its tray lands quietly (a soft tick a mole), then the chime or the thud.
export function sounds(f, add, won, mini, last) {
  const s = f.ml; if (!s) return;
  const own = ownMove(f);
  (s.seq || []).forEach((k, n) => { const at = MOLE.pre + n * MOLE.show; if (own) { if (k !== 2) add('rtTick', at, 0.9 + (n % 5) * 0.06); } else add(k === 2 ? 'fsBoom' : k === 0 ? 'mlBonk' : 'mlOops', at, k === 0 ? 0.92 + (n % 6) * 0.05 : undefined); });
  add(s.own ? 'ding' : 'thud', moleShowMs(s));
}
