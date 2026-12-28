// Long Shot: the screen, the miniature, the move's words and sounds, and this phone's launch in the making.
// The course is a canvas seen from the side: sky with drifting clouds and far hills, the ground with a distance post
// every 50 m, the checkered finish gate, and on it the spikes, trampolines, powder kegs, sky bombs (each under a
// balloon) and rockets. Each player's cannon stands where their cat last stopped, the cat peeking out of its barrel
// in a flying cap and cape of the player's color. A launch is two taps (26 December 2026, Jared: both moving, launch
// on the second click): the barrel swings up and down and the power meter runs up and down, both at once, in real
// time (rules.js lsSweep); the first tap anywhere on the field (or on the button) stops the angle, the second stops
// the power and fires. Each tap is taken on the press, at its own moment (ui/press.js). Only the move { a, p } is sent.
// The launch plays from the move for everyone: the fuse (someone else's barrel and meter run to where they stopped
// them), the shot, then the cat's whole flight flown again by the rules' own flight (lsFly with a trace) while the
// camera follows it down the course, drawing back when it soars: it tumbles and stretches, squashes on a bounce, and
// every keg, bomb, rocket, trampoline and spike patch it meets has its own picture, word, sound and buzz at its own
// moment. A strip along the top shows the whole course with both cats on it.
import { LS, LST, lsCfg, lsFly, lsSweep, lsTimes, lsWaits } from './rules.js';
import { other } from '../../core/util.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, app, state } from '../../ui/app.js';
import { fxAt } from '../../ui/fx.js';
import { pressTaken, pressTime, pressTook } from '../../ui/press.js';
import { arcTally, gaugeBar, lateAt } from '../../ui/progress.js';
import { mixCol, runColors, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows } from '../../ui/tok.js';
import { keepStop, stopKey, stopsIn } from '../../ui/stops.js';
import { underWay } from '../../ui/underway.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the two stops are never played as inputs: the launch plays from the move
// (wide, close: the meters across the picture while aiming and while a cat flies; far: the most it draws back for a
// cat high up; top: the sky kept over a flying cat, meters; back: the cannon's place from the left edge while aiming;
// lead: the flying cat's place across the picture; ground: the earth under the grass; big: the flying cat drawn this
// much bigger than it is, to be seen; zoom: the picture closing in after the shot; kick: the barrel's recoil; word: a
// comic word's time on show; stuck: a launch sent and never answered is let go; gap: a second tap this soon after the
// first is the same tap; dial: the angle dial's radius, meters; run: someone else's barrel and meter take this long to
// reach where they were stopped; pop: a stopped sweep's pop.)
export const LSV = { wide: 70, close: 60, far: 230, top: 20, back: 15, lead: 0.3, ground: 13, zoom: 600, big: 1.55, kick: 260, word: 760, stuck: 8000, gap: 140, dial: 17, run: 420, pop: 260 };
let aim = null;                                                    // this phone's launch in the making: { sq, key (ui/stops.js), pr (its practice), p, t0 (the sweeps began), a (the angle once stopped, else null), t1 (when), pw, sent }
const aimWas = { X: null, O: null };                               // each player's last launch made on this phone: its replay shows it as it was stopped
let src = null, hooked = false, cam = null;
const clamp = u => (u <= 0 ? 0 : u >= 1 ? 1 : u), ease = u => { const k = clamp(u); return 1 - (1 - k) * (1 - k); }, back = u => { const k = clamp(u) - 1; return 1 + k * k * (2.6 * k + 1.6); };
const live = () => {
  const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini;
  return aim && !aim.sent && m && m.type === 'longshot' && aim.sq === state.zoom && !state.flash && !state.done && !blocked() && src && src.mine && !lsWaits(m, aim.p) ? m : null;
};
underWay(() => (aim && aim.a != null && live() ? aim.sq : null));    // (the angle stopped, the power still running: an attempt under way)
// A launch flown again, kept from frame to frame: its path (x, y a step), what happened, and the step each used-up thing went at.
const memo = (max => { const keys = [], vals = {}; return (k, make) => { if (!(k in vals)) { vals[k] = make(); keys.push(k); if (keys.length > max) delete vals[keys.shift()]; } return vals[k]; }; })(6);
export function lsReplay(c, s) {
  return memo(`${c.len}|${s.from}|${s.a}|${s.p}|${s.n}|${s.to}|${s.it0.length}|${s.it0.map(q => q[1]).join(',')}`, () => {
    const tr = {}, f = lsFly(c, s.it0, s.from, { a: s.a, p: s.p }, tr), goneAt = {}; let k = 0;
    for (const e of tr.ev) if (e[1] === 'k' || e[1] === 'b' || e[1] === 'r') goneAt[f.used[k++]] = e[0];
    return { path: tr.path, ev: tr.ev, goneAt, n: f.n };
  });
}
const TAP_WORDS = ['Stop the angle', 'Launch!'];
function label() {                                                 // the button's word follows the taps without a redraw of the screen
  if (!app || !app.querySelector || !aim) return;
  const b = app.querySelector('.lgsfire[data-act="longshot-tap"]'); if (b) b.textContent = TAP_WORDS[aim.a == null ? 0 : 1];
}
// A tap: the sweep still running is stopped where it stood as the finger came down (`e` the press; none: now).
function tap(e) {
  const mini = live(); if (!mini) return;
  const t = e ? pressTime(e) : performance.now(), sw = lsSweep(lsCfg(mini), t - aim.t0);
  if (aim.a == null) { aim.a = sw.a; aim.t1 = t; keepStop({ a: aim.a }); ownPress(); SND.play('lsTick', { rate: 0.9 }); haptic('tap'); label(); go(); return; }
  if (t - aim.t1 < LSV.gap) return;
  aim.pw = sw.p; aim.t2 = t; aim.sent = performance.now(); aimWas[aim.p] = { a: aim.a, pw: aim.pw };
  ownPress(); SND.play('lsTick', { rate: 1.3 }); haptic('medium'); go();
  attemptMove({ a: aim.a, p: aim.pw });
}
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (state.screen !== 'mini' || !e.target.closest) return;
    const b = e.target.closest('.lgsfire[data-act="longshot-tap"]');
    if (b) { if (!b.disabled && live()) { pressTook('longshot-tap'); tap(e); } return; }
    if (!runInputAt(e.target) || !e.target.closest('.lgsfield.live') || e.target.closest('button') || !live()) return;
    e.preventDefault(); tap(e);
  }, { passive: false });
}
export const actions = {
  'longshot-tap': () => { if (pressTaken('longshot-tap')) return; tap(null); },   // (a click with no press before it: a keyboard's, a screen reader's)
  'longshot-claim': () => { const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini; if (!m || m.type !== 'longshot' || !src || !src.mine || state.flash || state.done || blocked() || !lsWaits(m, src.by)) return; ownPress(); haptic('tap'); attemptMove('claim'); },
};

// ---- the drawing ----
const FONT = "'Luckiest Guy', 'Bangers', sans-serif";
function burst(c, x, y, r, n, inner, rot) { c.beginPath(); for (let k = 0; k < n * 2; k++) { const rr = k % 2 ? r * inner : r, an = (rot || 0) + k * Math.PI / n; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } c.closePath(); }
function cloud(c, x, y, s, P) {                                 // three puffs on a flat base, outlined
  const parts = [[-0.9, 0, 0.5], [-0.25, -0.4, 0.64], [0.55, -0.22, 0.56], [1.1, 0.08, 0.4]], lw = Math.max(1.4, s * 0.1);
  for (const [col, g] of [[P.ink, lw], [P.paper, 0]]) {
    c.fillStyle = col;
    for (const [dx, dy, r] of parts) { c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s + g, 0, 7); c.fill(); }
    c.beginPath(); c.roundRect(x - 1.3 * s - g, y - 0.05 * s - g, 2.75 * s + 2 * g, 0.52 * s + 2 * g, 0.26 * s + g); c.fill();
  }
}
// A comic word on a burst, popping in and fading (g: 0 to 1 of its time on show).
function word(c, P, text, x, y, size, g, tilt) {
  const k = back(g * 3.2), al = g < 0.7 ? 1 : 1 - (g - 0.7) / 0.3;
  c.save(); c.globalAlpha = al; c.translate(x, y); c.rotate(tilt || -0.12); c.scale(k, k);
  c.font = `400 ${Math.round(size)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  const w = c.measureText(text).width;
  c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = 2.5; c.lineJoin = 'round'; burst(c, 0, 0, w * 0.78, 12, 0.72, 0.1); c.fill(); c.stroke();
  c.fillStyle = P.ink; c.fillText(text, 0, size * 0.06);
  c.restore();
}
// The cat about its middle (an original drawing): a round slate-gray cat with a white muzzle, pink ears and nose,
// whiskers and a curled tail, in a flying cap and a cape of its player's color, the cap with their drawn mark. `rot`
// its tumble, `sq` its squash on a bounce (0 none), `mood`: 'fly' (wide eyes, mouth open), 'ouch' (crossed-out eyes),
// 'glad' (eyes shut in a smile), else looking ahead; `va`, `st`: the way it is going and how much it stretches that way.
function cat(c, P, x, y, r, p, rot, sq, mood, va, st) {
  const col = p === 'O' ? P.O : P.X, lw = Math.max(1.4, r * 0.15), fur = mixCol(P.glass, P.ink, 0.4), dark = mixCol(P.glass, P.ink, 0.58);
  c.save(); c.translate(x, y);
  if (st) { c.rotate(va); c.scale(1 + st, 1 - st * 0.7); c.rotate(-va); }
  c.rotate(rot || 0); if (sq) c.scale(1 + 0.3 * sq, 1 - 0.3 * sq);
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw;
  c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.5, -r * 0.3); c.lineTo(-r * 1.5, r * 1.05); c.quadraticCurveTo(-r * 0.95, r * 0.9, -r * 0.75, r * 1.4); c.quadraticCurveTo(0, r * 1.05, r * 0.75, r * 1.4); c.quadraticCurveTo(r * 0.95, r * 0.9, r * 1.5, r * 1.05); c.lineTo(r * 0.5, -r * 0.3); c.closePath(); c.fill(); c.stroke();   // the cape
  for (const [w, colr] of [[r * 0.46, P.ink], [r * 0.46 - 2 * lw, fur]]) { c.strokeStyle = colr; c.lineWidth = Math.max(1, w); c.beginPath(); c.moveTo(-r * 0.6, r * 0.62); c.bezierCurveTo(-r * 1.5, r * 1.0, -r * 1.95, r * 0.1, -r * 1.45, -r * 0.55); c.stroke(); }   // the tail
  c.strokeStyle = P.ink; c.lineWidth = lw; c.fillStyle = fur;
  for (const [px, py] of [[-0.56, 0.95], [0.56, 0.95], [-1.02, 0.28], [1.02, 0.28]]) { c.beginPath(); c.ellipse(px * r, py * r, r * 0.27, r * 0.22, 0, 0, 7); c.fill(); c.stroke(); }   // the paws
  for (const sx of [-1, 1]) {                                                                                                // the ears
    c.fillStyle = fur; c.beginPath(); c.moveTo(sx * r * 0.34, -r * 0.84); c.lineTo(sx * r * 0.86, -r * 1.42); c.lineTo(sx * r * 0.98, -r * 0.42); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = P.pink; c.beginPath(); c.moveTo(sx * r * 0.52, -r * 0.84); c.lineTo(sx * r * 0.8, -r * 1.16); c.lineTo(sx * r * 0.88, -r * 0.62); c.closePath(); c.fill();
  }
  c.fillStyle = fur; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke();                                              // the head
  c.fillStyle = col; c.beginPath(); c.arc(0, 0, r, Math.PI * 1.13, Math.PI * 1.87); c.quadraticCurveTo(0, -r * 0.2, -r * 0.918, -r * 0.397); c.closePath(); c.fill(); c.stroke();   // the cap
  c.lineWidth = Math.max(1.1, r * 0.13); const m = r * 0.16, my = -r * 0.66;                                                 // its mark
  c.beginPath(); if (p === 'X') { c.moveTo(-m, my - m); c.lineTo(m, my + m); c.moveTo(m, my - m); c.lineTo(-m, my + m); } else c.arc(0, my, m * 1.05, 0, 7); c.stroke();
  c.fillStyle = P.paper; c.beginPath(); c.ellipse(0, r * 0.4, r * 0.46, r * 0.32, 0, 0, 7); c.fill();                        // the muzzle
  c.strokeStyle = dark; c.lineWidth = Math.max(1, lw * 0.6);                                                                 // the whiskers
  for (const sx of [-1, 1]) for (const dy of [-0.08, 0.14]) { c.beginPath(); c.moveTo(sx * r * 0.5, r * 0.38); c.lineTo(sx * r * 1.22, r * (0.34 + dy)); c.stroke(); }
  c.strokeStyle = P.ink; c.lineWidth = lw * 0.8; c.fillStyle = P.ink;
  for (const ex of [-0.4, 0.4]) {                                                                                           // the eyes
    const cx = ex * r, cy = -r * 0.04;
    if (mood === 'ouch') { c.beginPath(); c.moveTo(cx - r * 0.15, cy - r * 0.15); c.lineTo(cx + r * 0.15, cy + r * 0.15); c.moveTo(cx + r * 0.15, cy - r * 0.15); c.lineTo(cx - r * 0.15, cy + r * 0.15); c.stroke(); }
    else if (mood === 'glad') { c.beginPath(); c.arc(cx, cy + r * 0.08, r * 0.17, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
    else if (mood === 'fly') { c.fillStyle = P.paper; c.beginPath(); c.arc(cx, cy, r * 0.25, 0, 7); c.fill(); c.stroke(); c.fillStyle = P.ink; c.beginPath(); c.arc(cx + r * 0.05, cy, r * 0.09, 0, 7); c.fill(); }
    else { c.beginPath(); c.ellipse(cx, cy, r * 0.1, r * 0.17, 0, 0, 7); c.fill(); }
  }
  c.fillStyle = P.pink; c.beginPath(); c.moveTo(-r * 0.11, r * 0.24); c.lineTo(r * 0.11, r * 0.24); c.lineTo(0, r * 0.37); c.closePath(); c.fill(); c.stroke();   // the nose
  if (mood === 'fly') { c.fillStyle = P.ink; c.beginPath(); c.ellipse(0, r * 0.58, r * 0.15, r * 0.17, 0, 0, 7); c.fill(); }   // the mouth
  else if (mood === 'ouch') { c.beginPath(); c.moveTo(-r * 0.2, r * 0.6); c.quadraticCurveTo(-r * 0.1, r * 0.5, 0, r * 0.6); c.quadraticCurveTo(r * 0.1, r * 0.7, r * 0.2, r * 0.6); c.stroke(); }
  else { c.beginPath(); c.moveTo(-r * 0.18, r * 0.5); c.quadraticCurveTo(-r * 0.09, r * 0.62, 0, r * 0.48); c.quadraticCurveTo(r * 0.09, r * 0.62, r * 0.18, r * 0.5); c.stroke(); }
  c.restore();
}
// A cannon on the ground at px (gy the ground's line), its barrel at `ang` degrees, `kick` its recoil (1 to 0), with
// the cat peeking out of the barrel (`load`).
function cannon(c, P, u, px, gy, p, ang, kick, load) {
  const col = p === 'O' ? P.O : P.X, rad = ang * Math.PI / 180, bx = Math.cos(rad), by = -Math.sin(rad), lw = Math.max(1.5, u * 0.5), iron = mixCol(P.ink, P.stone, 0.32);
  const py = gy - LS.cy * u, L = LS.bar * u * (1 - 0.2 * kick), w = 3 * u;
  c.save(); c.translate(px - bx * kick * 1.2 * u, py - by * kick * 1.2 * u); c.lineJoin = 'round'; c.lineCap = 'round';
  if (load) { c.save(); c.translate(bx * (L - 0.6 * u), by * (L - 0.6 * u)); c.rotate(Math.PI / 2 - rad); cat(c, P, 0, 0.4 * u, 2.6 * u, p, 0, 0); c.restore(); }
  c.save(); c.rotate(-rad);
  c.fillStyle = iron; c.strokeStyle = P.ink; c.lineWidth = lw;
  c.beginPath(); c.roundRect(-3 * u, -w, L + 3 * u, 2 * w, [w, 0.5 * u, 0.5 * u, w]); c.fill(); c.stroke();                  // the barrel
  c.fillStyle = col; c.beginPath(); c.rect(0.6 * u, -w, 2.4 * u, 2 * w); c.fill(); c.stroke();                               // its band, the player's color
  c.fillStyle = iron; c.beginPath(); c.roundRect(L - 1.6 * u, -w - 0.6 * u, 1.9 * u, 2 * w + 1.2 * u, 0.6 * u); c.fill(); c.stroke();   // the muzzle's ring
  c.restore();
  c.restore();
  c.fillStyle = P.wood; c.strokeStyle = P.ink; c.lineWidth = lw; c.beginPath(); c.arc(px, gy - 3.4 * u, 3.4 * u, 0, 7); c.fill(); c.stroke();   // the wheel
  c.lineWidth = lw * 0.7; for (let k = 0; k < 4; k++) { const an = k * Math.PI / 4; c.beginPath(); c.moveTo(px - Math.cos(an) * 3.2 * u, gy - 3.4 * u - Math.sin(an) * 3.2 * u); c.lineTo(px + Math.cos(an) * 3.2 * u, gy - 3.4 * u + Math.sin(an) * 3.2 * u); c.stroke(); }
  c.fillStyle = P.wood2; c.lineWidth = lw; c.beginPath(); c.arc(px, gy - 3.4 * u, 1.1 * u, 0, 7); c.fill(); c.stroke();
}
// The things on the course, each about its own place (px across, gy the ground's line, py its height where it floats).
function spikes(c, P, u, px, gy) {
  const w = LS.sw * u, lw = Math.max(1.3, u * 0.42), steel = mixCol(P.glass, P.ink, 0.38);
  c.lineJoin = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw; c.fillStyle = steel;
  for (let k = 0; k < 5; k++) { const x0 = px - w + k * w * 0.4; c.beginPath(); c.moveTo(x0, gy); c.lineTo(x0 + w * 0.2, gy - 4.6 * u); c.lineTo(x0 + w * 0.4, gy); c.closePath(); c.fill(); c.stroke(); }
  c.fillStyle = mixCol(P.ink, P.stone, 0.25); c.beginPath(); c.roundRect(px - w - 0.4 * u, gy - 0.9 * u, 2 * w + 0.8 * u, 1.5 * u, 0.5 * u); c.fill(); c.stroke();
}
function tramp(c, P, u, px, gy, dip) {
  const w = LS.tw * u, top = gy - 3.6 * u, lw = Math.max(1.4, u * 0.45);
  c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw * 1.5;
  c.beginPath(); c.moveTo(px - w * 0.78, top); c.lineTo(px - w * 0.95, gy); c.moveTo(px + w * 0.78, top); c.lineTo(px + w * 0.95, gy); c.stroke();
  c.lineWidth = 1.5 * u + 2 * lw; c.beginPath(); c.moveTo(px - w, top); c.quadraticCurveTo(px, top + dip * 4.4 * u, px + w, top); c.stroke();
  c.strokeStyle = P.sea; c.lineWidth = 1.5 * u; c.beginPath(); c.moveTo(px - w, top); c.quadraticCurveTo(px, top + dip * 4.4 * u, px + w, top); c.stroke();
  c.strokeStyle = P.paper; c.lineWidth = 0.45 * u; c.beginPath(); c.moveTo(px - w * 0.5, top + dip * 1.6 * u); c.quadraticCurveTo(px, top + dip * 3.3 * u, px + w * 0.5, top + dip * 1.6 * u); c.stroke();
}
function spark(c, P, x, y, r, now, seed) { const f = 0.75 + 0.25 * Math.sin(now / 70 + seed); c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = 1; burst(c, x, y, r * f, 5, 0.45, now / 300 + seed); c.fill(); c.stroke(); }
function keg(c, P, u, px, gy, now, seed) {
  const r = LS.kr * u, lw = Math.max(1.4, u * 0.45);
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw; c.fillStyle = P.wood;
  c.beginPath(); c.roundRect(px - r * 0.86, gy - 2 * r, r * 1.72, 2 * r, r * 0.45); c.fill(); c.stroke();
  c.fillStyle = P.teal; c.beginPath(); c.rect(px - r * 0.86, gy - r * 1.42, r * 1.72, r * 0.84); c.fill(); c.stroke();
  c.fillStyle = P.paper; burst(c, px, gy - r, r * 0.42, 6, 0.5, 0.3); c.fill(); c.lineWidth = lw * 0.6; c.stroke();
  c.lineWidth = lw * 0.8; c.beginPath(); c.moveTo(px + r * 0.2, gy - 2 * r); c.quadraticCurveTo(px + r * 0.7, gy - 2.7 * r, px + r * 0.3, gy - 3 * r); c.stroke();
  spark(c, P, px + r * 0.3, gy - 3 * r, r * 0.5, now, seed);
}
function bomb(c, P, u, px, py, now, seed) {
  const r = LS.br * 0.78 * u, lw = Math.max(1.4, u * 0.45), bob = Math.sin(now / 520 + seed) * 0.45 * u, y = py + bob;
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink;
  c.lineWidth = lw * 0.7; c.beginPath(); c.moveTo(px, y - r); c.lineTo(px, y - r - 4.2 * u); c.stroke();                      // the string
  c.lineWidth = lw; c.fillStyle = P.teal; c.beginPath(); c.ellipse(px, y - r - 7.4 * u, 3.1 * u, 3.7 * u, 0, 0, 7); c.fill(); c.stroke();   // the balloon
  c.fillStyle = P.paper; c.beginPath(); c.ellipse(px - 1.1 * u, y - r - 8.6 * u, 0.6 * u, 1 * u, 0.5, 0, 7); c.fill();
  c.fillStyle = mixCol(P.ink, P.cabinet, 0.28); c.beginPath(); c.arc(px, y, r, 0, 7); c.fill(); c.stroke();                  // the bomb
  c.fillStyle = P.paper; c.beginPath(); c.arc(px - r * 0.38, y - r * 0.38, r * 0.2, 0, 7); c.fill();
  spark(c, P, px + r * 0.75, y - r * 0.95, r * 0.42, now, seed);
}
function rocket(c, P, u, px, py, now, seed, flame) {
  const lw = Math.max(1.4, u * 0.45), bob = flame ? 0 : Math.sin(now / 600 + seed) * 0.4 * u, y = py + bob, L = 5.2 * u, h = 1.9 * u;
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw;
  if (flame) { const f = 0.8 + 0.2 * Math.sin(now / 40); c.fillStyle = P.sea; c.beginPath(); c.moveTo(px - L, y - h * 0.8); c.lineTo(px - L - 6.5 * u * f, y); c.lineTo(px - L, y + h * 0.8); c.closePath(); c.fill(); c.stroke(); c.fillStyle = P.paper; c.beginPath(); c.moveTo(px - L, y - h * 0.4); c.lineTo(px - L - 3.2 * u * f, y); c.lineTo(px - L, y + h * 0.4); c.closePath(); c.fill(); }
  c.fillStyle = P.teal; c.beginPath(); c.moveTo(px - L, y - h * 1.9); c.lineTo(px - L * 0.45, y - h); c.lineTo(px - L, y - h); c.closePath(); c.fill(); c.stroke();   // the fins
  c.beginPath(); c.moveTo(px - L, y + h * 1.9); c.lineTo(px - L * 0.45, y + h); c.lineTo(px - L, y + h); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = P.purple; c.beginPath(); c.roundRect(px - L, y - h, L * 1.5, 2 * h, 0.5 * u); c.fill(); c.stroke();          // the body
  c.fillStyle = P.paper; c.beginPath(); c.moveTo(px + L * 0.5, y - h); c.quadraticCurveTo(px + L * 1.25, y, px + L * 0.5, y + h); c.closePath(); c.fill(); c.stroke();   // the nose
  c.fillStyle = P.glass; c.beginPath(); c.arc(px - L * 0.1, y, h * 0.5, 0, 7); c.fill(); c.stroke();
}
function thing(c, P, u, q, X, Y, gy, now, dip) {
  const k = q[0], px = X(q[1]);
  if (k === 's') spikes(c, P, u, px, gy); else if (k === 't') tramp(c, P, u, px, gy, dip || 0); else if (k === 'k') keg(c, P, u, px, gy, now, q[1]);
  else if (k === 'b') bomb(c, P, u, px, Y(q[2]), now, q[1]); else rocket(c, P, u, px, Y(q[2]), now, q[1], false);
}
// The cat's place `st` steps into a launch (between two steps: on the line between them).
function placeAt(fl, st) { const n = fl.path.length / 2 - 1, f = Math.max(0, Math.min(n, st)), i = Math.min(n - 1, Math.floor(f)), fr = f - i, p = fl.path; return n < 1 ? [p[0], p[1]] : [p[2 * i] + (p[2 * i + 2] - p[2 * i]) * fr, p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * fr]; }
const WORDS = { k: 'BOOM!', b: 'BANG!', r: 'WHOOSH!', t: 'BOING!', s: 'OUCH!', fire: 'MEOW!' };
const lerp = (a, b, u) => a + (b - a) * u;
const go = stage('canvas.lgscv', (c, W, H, now) => {
  if (!src) return false;
  const { mini, a } = src, P = runColors(), cfg = lsCfg(mini), L = cfg.len;
  const s = a && a.ls && !a.ls.claim ? a.ls : null, at = s ? fxAt('move', a) : null, t = s ? (at == null ? Infinity : now - at) : 0, T = s ? lsTimes(s) : null, fl = s ? lsReplay(cfg, s) : null;
  const by = s ? s.by : src.by, fired = !!s && t >= T.fire, st = fired ? (t - T.fire) / 1000 * LS.hz : 0, landed = !!s && t >= T.land, g = fired ? placeAt(fl, st) : null;
  const posOf = q => (s ? (q === by ? s.from : s.oc) : mini.at[q]);
  // the launch in the making: this phone's two sweeps (each where it stands now, or where it was stopped); before a
  // shot plays, the angle and the power it was made with (someone else's run to them from the middle)
  const mk = !s && src.mine && aim && aim.p === by && aim.sq === src.zoom && !lsWaits(mini, by) ? aim : null, sw = mk ? lsSweep(cfg, now - mk.t0) : null;
  const seen = s && aimWas[by] && aimWas[by].a === s.a && aimWas[by].pw === s.p, run = s ? (seen ? 1 : ease(t / LSV.run)) : 0;
  const angNow = mk ? (mk.a != null ? mk.a : sw.a) : s ? lerp(45, s.a, run) : null, powNow = mk ? (mk.sent ? mk.pw : sw.p) : s ? lerp(LS.pmin, s.p, seen ? 1 : ease((t - 120) / LSV.run)) : null;
  // the camera: on the cannon about to fire, then on the cat, drawing back when it soars
  let tx, tv;
  if (fired) { tv = Math.min(LSV.far, Math.max(LSV.wide + (LSV.close - LSV.wide) * ease((t - T.fire) / LSV.zoom), (g[1] + LSV.top + LSV.ground) * W / H)); tx = Math.max(s.from - LSV.back, g[0] - LSV.lead * tv); } else { tv = LSV.wide; tx = posOf(by) - LSV.back; }
  const ck = `${src.zoom}|${state.id || ''}`;
  if (!cam || cam.key !== ck || !(Math.abs(cam.x - tx) < 2000)) cam = { key: ck, x: tx, vw: tv, last: now };
  else { const fr = Math.max(0, Math.min(4, (now - cam.last) / 16.7)), k = 1 - Math.pow(1 - (fired ? 0.24 : 0.1), fr); cam.x += (tx - cam.x) * k; cam.vw += (tv - cam.vw) * k; cam.last = now; }
  const u = W / cam.vw, gy = H - LSV.ground * u, X = x => (x - cam.x) * u, Y = y => gy - y * u, lw = Math.max(1.5, u * 0.5);
  // what has happened by now, and the shake of a blast
  const evs = fired ? fl.ev.filter(e => e[0] <= st) : [], since = e => t - (T.fire + e[0] / LS.hz * 1000);
  let shake = 0, flashA = 0; for (const e of evs) { const big = e[1] === 'k' || e[1] === 'b', amt = big ? 2.4 : e[1] === 's' ? 1.8 : e[1] === 't' ? 0.9 : e[1] === 'bounce' && e[4] > 20 ? 0.7 : 0; if (!amt) continue; const d = since(e); if (d < 300) shake = Math.max(shake, (1 - d / 300) * amt * u); if (big && d < 110) flashA = Math.max(flashA, 0.5 * (1 - d / 110)); }
  if (fired && t - T.fire < 220) shake = Math.max(shake, (1 - (t - T.fire) / 220) * 1.6 * u);
  c.save(); c.clearRect(0, 0, W, H);
  // the sky, its clouds, the far hills
  const sky = c.createLinearGradient(0, 0, 0, gy); sky.addColorStop(0, P.sky); sky.addColorStop(1, P.glass); c.fillStyle = sky; c.fillRect(0, 0, W, H);
  for (let k = 0; k < 4; k++) { const span = W + 160, x0 = (((k * 0.31 * span - cam.x * u * 0.12 + now / 1000 * (3 + k)) % span) + span) % span - 80; cloud(c, x0, 46 + k * 27 + (k % 2) * 16, 13 + k * 3, P); }
  { const sp = 118 * u, par = 0.06, off = (((-cam.x * u * par) % sp) + sp) % sp, far = mixCol(P.sea, P.glass, 0.62), edge = mixCol(P.ink, P.glass, 0.7);   // far peaks, snow on their tips
    for (let x0 = off - sp * 2; x0 < W + sp; x0 += sp) { const k = ((Math.round((x0 + cam.x * u * par) / sp) * 3) % 4 + 4) % 4, hh = Math.min(gy * 0.62, (50 + k * 9) * u), mx = x0 + sp * (0.42 + k * 0.05);
      c.fillStyle = far; c.strokeStyle = edge; c.lineWidth = 1.5; c.lineJoin = 'round'; c.beginPath(); c.moveTo(x0 - sp * 0.2, gy); c.lineTo(mx, gy - hh); c.lineTo(x0 + sp * 1.1, gy); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = P.paper; c.beginPath(); c.moveTo(mx, gy - hh); c.lineTo(mx - (mx - x0 + sp * 0.2) * 0.24, gy - hh * 0.76); c.lineTo(mx - sp * 0.03, gy - hh * 0.82); c.lineTo(mx + sp * 0.05, gy - hh * 0.74); c.lineTo(mx + (x0 + sp * 1.1 - mx) * 0.24, gy - hh * 0.76); c.closePath(); c.fill(); c.stroke(); } }
  c.fillStyle = mixCol(P.green, P.glass, 0.78); c.strokeStyle = mixCol(P.ink, P.glass, 0.62); c.lineWidth = 1.5;
  { const sp = 74 * u, par = 0.14, off = (((-cam.x * u * par) % sp) + sp) % sp; c.beginPath(); c.moveTo(-sp, gy); for (let x0 = off - sp * 2; x0 < W + sp; x0 += sp) { const hh = (24 + ((Math.round((x0 + cam.x * u * par) / sp) * 5) % 4 + 4) % 4 * 4) * u; c.quadraticCurveTo(x0 + sp / 2, gy - hh * 2, x0 + sp, gy); } c.lineTo(W + sp, gy); c.closePath(); c.fill(); c.stroke(); }
  c.fillStyle = mixCol(P.green, P.glass, 0.5); c.strokeStyle = mixCol(P.ink, P.glass, 0.45);
  { const sp = 46 * u, off = (((-cam.x * u * 0.3) % sp) + sp) % sp; c.beginPath(); c.moveTo(-sp, gy); for (let x0 = off - sp * 2; x0 < W + sp; x0 += sp) { const hh = (9 + ((Math.round((x0 + cam.x * u * 0.3) / sp) * 7) % 5 + 5) % 5 * 1.6) * u; c.quadraticCurveTo(x0 + sp / 2, gy - hh * 2, x0 + sp, gy); } c.lineTo(W + sp, gy); c.closePath(); c.fill(); c.stroke(); }
  if (shake) c.translate(Math.sin(now / 17) * shake, Math.cos(now / 13) * shake * 0.7);
  // the ground: earth, a grass edge, a post every 50 m, the finish gate
  c.fillStyle = P.wood; c.fillRect(-8, gy, W + 16, H - gy + 8);
  c.fillStyle = 'rgba(70,40,18,.2)'; { const sp = 11, off = (((-cam.x * u) % sp) + sp) % sp; for (let yy = gy + 2.6 * u + 5; yy < H; yy += 9) for (let xx = off + (Math.round((yy - gy) / 9) % 2 ? 2 : 7) - sp; xx < W; xx += sp) { c.beginPath(); c.arc(xx, yy, 1.1, 0, 7); c.fill(); } }
  c.fillStyle = P.green; c.strokeStyle = P.ink; c.lineWidth = lw; c.beginPath(); c.rect(-8, gy, W + 16, 2.2 * u); c.fill(); c.stroke();
  const fs = Math.round(Math.max(14, 4.4 * u));
  c.font = `400 ${fs}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let m = Math.max(50, Math.ceil(cam.x / 50) * 50); m < cam.x + cam.vw + 10; m += 50) {
    if (Math.abs(m - L) < 1) continue;
    const px = X(m), tw = c.measureText(String(m)).width + 10;
    c.strokeStyle = P.ink; c.lineWidth = lw; c.beginPath(); c.moveTo(px, gy + 2.2 * u); c.lineTo(px, gy + 3.6 * u); c.stroke();
    c.fillStyle = P.paper; c.beginPath(); c.roundRect(px - tw / 2, gy + 3.4 * u, tw, fs + 5, 4); c.fill(); c.stroke();
    c.fillStyle = P.ink; c.fillText(String(m), px, gy + 3.4 * u + (fs + 5) / 2 + 1);
  }
  { const px = X(L); if (px > -80 && px < W + 80) {                 // the finish: a checkered strip down the ground, a pole and its flag
    const sq = 1.6 * u; for (let r = 0; r * sq < H - gy; r++) for (let k = 0; k < 2; k++) { c.fillStyle = (r + k) % 2 ? P.ink : P.paper; c.fillRect(px - sq + k * sq, gy + r * sq, sq, sq); }
    c.strokeStyle = P.ink; c.lineWidth = lw * 1.6; c.beginPath(); c.moveTo(px, gy); c.lineTo(px, gy - 34 * u); c.stroke();
    const fw = 13 * u, fh = 8 * u, fy = gy - 34 * u, n = 5, cw = fw / n, ch = fh / 3;
    for (let r = 0; r < 3; r++) for (let k = 0; k < n; k++) { c.fillStyle = (r + k) % 2 ? P.ink : P.paper; c.fillRect(px + k * cw, fy + r * ch, cw + 0.5, ch + 0.5); }
    c.lineWidth = lw; c.strokeRect(px, fy, fw, fh);
  } }
  // the distance to beat, once a cat is over the line with the other still to answer
  const mark = s && s.ans != null ? s.ans : !s && mini.final ? mini.final.x : null, mby = s && s.ans != null ? other(by) : mini.final ? mini.final.by : null;
  if (mark != null) { const px = X(mark); c.strokeStyle = P.ink; c.lineWidth = lw; c.beginPath(); c.moveTo(px, gy); c.lineTo(px, gy - 12 * u); c.stroke(); c.fillStyle = mby === 'O' ? P.O : P.X; c.beginPath(); c.moveTo(px, gy - 12 * u); c.lineTo(px + 6 * u, gy - 10 * u); c.lineTo(px, gy - 8 * u); c.closePath(); c.fill(); c.stroke(); }
  // the things: as they stood before the launch until each is used up; after it, the course as it is now (the new ones popping in)
  const before = s && !landed ? s.it0 : null, list = before || mini.it, fresh = s && landed ? mini.it.filter(q => !s.it0.some(o => o[0] === q[0] && o[1] === q[1] && o[2] === q[2])) : [];
  for (let i = 0; i < list.length; i++) {
    const q = list[i]; if (X(q[1]) < -40 || X(q[1]) > W + 40) continue;
    if (before && fl.goneAt[i] != null && fl.goneAt[i] <= st) continue;
    let dip = 0; if (q[0] === 't') for (const e of evs) if (e[1] === 't' && Math.abs(e[2] - q[1]) <= LS.tw + 0.5) { const d = since(e); if (d < 420) dip = Math.sin(d / 420 * Math.PI * 3) * (1 - d / 420); }
    if (fresh.includes(q)) { const k = back((t - T.land) / 320); c.save(); c.translate(X(q[1]), q[0] === 'k' ? gy : Y(q[2])); c.scale(k, k); c.translate(-X(q[1]), -(q[0] === 'k' ? gy : Y(q[2]))); thing(c, P, u, q, X, Y, gy, now, dip); c.restore(); }
    else thing(c, P, u, q, X, Y, gy, now, dip);
  }
  // the cannons (the one not firing first, a step back where the two stand together), each with its cat aboard
  const order = [other(by), by];
  for (const q of order) {
    const base = posOf(q), near = Math.abs(posOf('X') - posOf('O')) < 7, px = X(base - (near && q !== by ? 7 : 0));
    if (px < -60 || px > W + 60) continue;
    const mineNow = q === by, ang = mineNow && angNow != null ? angNow : mineNow ? (aimWas[q] || { a: 45 }).a : 38;
    const kick = mineNow && fired ? Math.max(0, 1 - (t - T.fire) / LSV.kick) : 0, sway = mineNow && s && !fired ? Math.sin(t / 34) * 0.7 : 0;
    cannon(c, P, u, px, gy, q, ang + sway, kick, !(mineNow && fired));
    if (mineNow && s && !fired) spark(c, P, px - Math.cos(ang * Math.PI / 180) * 3.2 * u, gy - LS.cy * u + Math.sin(ang * Math.PI / 180) * 3.2 * u - 3.4 * u, 1.8 * u, now, 1);   // the fuse
    if (mineNow && fired && t - T.fire < 320) { const k = (t - T.fire) / 320, rad = ang * Math.PI / 180, mx = px + Math.cos(rad) * (LS.bar + 1.5) * u, my = gy - LS.cy * u - Math.sin(rad) * (LS.bar + 1.5) * u; c.save(); c.globalAlpha = 1 - k * k; c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = lw; burst(c, mx, my, (5 + 9 * k) * u, 10, 0.55, rad); c.fill(); c.stroke(); c.fillStyle = P.pink; burst(c, mx, my, (2.5 + 4 * k) * u, 8, 0.55, rad + 0.4); c.fill(); c.stroke(); c.restore(); }
  }
  // the launch in the making, on the field: the dial the barrel swings over with its pointer, the angle beside it
  if (angNow != null && !fired) {
    const col = by === 'O' ? P.O : P.X, px = X(posOf(by)), py = gy - LS.cy * u, R = LSV.dial * u, rad = angNow * Math.PI / 180, set = mk ? mk.a != null : true;
    const pop = mk && mk.a != null ? Math.max(0, 1 - (now - mk.t1) / LSV.pop) : 0;
    c.save(); c.lineCap = 'round';
    c.strokeStyle = P.ink; c.lineWidth = Math.max(5, 1.5 * u); c.beginPath(); c.arc(px, py, R, -LS.amax * Math.PI / 180, -LS.amin * Math.PI / 180); c.stroke();
    c.strokeStyle = P.paper; c.lineWidth = Math.max(2.5, 0.8 * u); c.beginPath(); c.arc(px, py, R, -LS.amax * Math.PI / 180, -LS.amin * Math.PI / 180); c.stroke();
    c.strokeStyle = P.ink; c.lineWidth = Math.max(1.5, 0.4 * u);
    for (let d = LS.amin; d <= LS.amax; d += 10) { const k = d * Math.PI / 180; c.beginPath(); c.moveTo(px + Math.cos(k) * (R - 1.4 * u), py - Math.sin(k) * (R - 1.4 * u)); c.lineTo(px + Math.cos(k) * (R + 1.4 * u), py - Math.sin(k) * (R + 1.4 * u)); c.stroke(); }
    const hx = px + Math.cos(rad) * R, hy = py - Math.sin(rad) * R, hr = (2.3 + 1.6 * pop) * u;
    c.setLineDash([Math.max(3, u), Math.max(4, 1.4 * u)]); c.lineWidth = Math.max(2, 0.6 * u); c.beginPath(); c.moveTo(px + Math.cos(rad) * (LS.bar + 2) * u, py - Math.sin(rad) * (LS.bar + 2) * u); c.lineTo(hx, hy); c.stroke(); c.setLineDash([]);
    c.fillStyle = set ? col : P.paper; c.lineWidth = Math.max(2, 0.55 * u); c.beginPath(); c.arc(hx, hy, hr, 0, 7); c.fill(); c.stroke();
    const fs = Math.round(Math.max(18, 5.2 * u) * (1 + 0.25 * pop)), tx2 = px + Math.cos(rad) * (R + 8 * u), ty2 = py - Math.sin(rad) * (R + 7 * u);
    c.font = `400 ${fs}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = P.ink; c.lineWidth = 5; c.strokeText(`${Math.round(angNow)}°`, tx2, ty2); c.fillStyle = P.paper; c.fillText(`${Math.round(angNow)}°`, tx2, ty2);
    c.restore();
  }
  // the cat on its way: speed lines when it is fast, the puffs behind it, the rocket under it while it rides, its squash on a bounce
  if (fired) {
    const r = LS.R * u * LSV.big, end = st >= fl.n, last = evs[evs.length - 1], riding = evs.reduce((on, e) => (e[1] === 'r' ? true : e[1] === 'ride' ? false : on), false) && !end;
    const g2 = placeAt(fl, st + 2), vx = (g2[0] - g[0]) * LS.hz / 2, vy = (g2[1] - g[1]) * LS.hz / 2, sp = Math.sqrt(vx * vx + vy * vy), air = g[1] > LS.R + 0.3;
    if (!end && sp > 34) { const k = Math.min(1, (sp - 34) / 22); c.save(); c.strokeStyle = P.paper; c.lineCap = 'round'; for (let i = 0; i < 9; i++) { const ph = ((now / (260 - i * 9) + i * 0.37) % 1), ly = ((i * 0.618 + 0.11) % 1) * (gy - 26) + 34, len = (22 + (i % 3) * 16) * (0.6 + k), lx = W + len - ph * (W + 2 * len); c.globalAlpha = 0.5 * k; c.lineWidth = 2 + (i % 2); c.beginPath(); c.moveTo(lx, ly); c.lineTo(lx + len, ly); c.stroke(); } c.restore(); }
    if (!end) for (let k = 1; k <= 9; k++) { const q = placeAt(fl, st - k * 4); if (st - k * 4 < 0) break; c.globalAlpha = 0.55 - k * 0.055; c.fillStyle = k % 2 ? P.paper : (by === 'O' ? P.O : P.X); c.beginPath(); c.arc(X(q[0]), Y(q[1]), (1.9 - k * 0.15) * u, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    let sq = 0; for (const e of evs) if (e[1] === 'bounce' || e[1] === 't') { const d = since(e); if (d < 170) sq = Math.max(sq, 1 - d / 170); }
    const px = X(g[0]), py = Y(g[1]), va = Math.atan2(-vy, vx), stretch = air ? Math.min(0.22, sp / 280) : 0, hurt = last && (last[1] === 'k' || last[1] === 'b') && since(last) < 380;
    if (air && !end && g[1] > 7) { const k = Math.min(1, (g[1] - 7) / 30); c.globalAlpha = 0.28 * (1 - k * 0.6); c.fillStyle = P.ink; c.beginPath(); c.ellipse(px, gy + 0.6 * u, r * (1 - k * 0.5), r * 0.22 * (1 - k * 0.5), 0, 0, 7); c.fill(); c.globalAlpha = 1; }   // its shadow on the ground
    if (riding) { rocket(c, P, u * 1.25, px - 1.5 * u, py + 3.4 * u, now, 0, true); cat(c, P, px, py - 1.8 * u, r, by, 0.2 + Math.sin(now / 60) * 0.05, 0, 'glad'); }
    else if (end && s.end === 'spike') cat(c, P, px, py - 1.6 * u, r, by, Math.PI + 0.25, 0, 'ouch');
    else if (end) { const over = s.to >= L, hop = over ? Math.abs(Math.sin((t - T.land) / 170)) * 3 * u : 0; cat(c, P, px, py - hop - 0.6 * u, r, by, 0, Math.max(0, 0.6 - (t - T.land) / 260), over || t - T.land > 650 ? 'glad' : 'ouch'); }
    else cat(c, P, px, py < -r * 3 ? -r * 3 : py, r, by, air ? (g[0] - s.from) / LS.R * 0.2 : (g[0] - s.from) / LS.R * 0.45, sq, hurt ? 'ouch' : 'fly', va, stretch);
    if (!end && py < -r * 2) { c.fillStyle = P.ink; c.beginPath(); c.moveTo(px, 30); c.lineTo(px - 6, 40); c.lineTo(px + 6, 40); c.closePath(); c.fill(); }   // (above the picture: an arrow under where it is)
    // what it met: a burst and a word each, dust at a bounce, stars round a sore head, confetti over the line
    for (const e of evs) {
      const d = since(e), ex = X(e[2]), ey = Y(e[3]);
      if ((e[1] === 'k' || e[1] === 'b') && d < 560) {
        const k = d / 560, gk = ease(k * 1.8); c.save(); c.globalAlpha = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45; c.strokeStyle = P.ink; c.lineWidth = lw; c.lineJoin = 'round';
        c.fillStyle = P.paper; burst(c, ex, ey, (7 + 14 * gk) * u, 13, 0.6, 0.2 + k); c.fill(); c.stroke(); c.fillStyle = P.pink; burst(c, ex, ey, (4.5 + 8 * gk) * u, 10, 0.58, 0.5 - k); c.fill(); c.stroke(); c.fillStyle = P.purple; burst(c, ex, ey, (2 + 4 * gk) * u, 8, 0.55, 0.9); c.fill(); c.stroke();
        c.fillStyle = e[1] === 'k' ? P.wood : P.teal; const tt = d / 1000;                                             // the bits it throws out
        for (let i = 0; i < 9; i++) { const an = i * 0.698 + e[0], v = (20 + (i * 7) % 13) * u, bx = ex + Math.cos(an) * v * tt, by2 = ey - Math.sin(an) * v * tt - 8 * u * tt + 60 * u * tt * tt; c.save(); c.translate(bx, by2); c.rotate(an + tt * 9); c.beginPath(); c.rect(-1.3 * u, -0.5 * u, 2.6 * u, 1 * u); c.fill(); c.stroke(); c.restore(); }
        c.restore();
      }
      if (e[1] === 't' && d < 380) { const k = d / 380; c.save(); c.globalAlpha = 1 - k; c.strokeStyle = P.paper; c.lineWidth = Math.max(2, 0.7 * u); for (const rr of [5 + 9 * k, 2 + 6 * k]) { c.beginPath(); c.ellipse(ex, gy - 3.6 * u, rr * u, rr * 0.3 * u, 0, 0, 7); c.stroke(); } c.restore(); }
      if (e[1] === 's' && d < 520) { const k = d / 520, tt = d / 1000; c.save(); c.globalAlpha = 1 - k; c.fillStyle = mixCol(P.glass, P.ink, 0.4); c.strokeStyle = P.ink; c.lineWidth = 1; for (let i = 0; i < 7; i++) { const an = 0.5 + i * 0.36, v = (12 + (i * 5) % 9) * u; c.beginPath(); c.ellipse(ex + Math.cos(an) * v * tt, ey - Math.sin(an) * v * tt + 40 * u * tt * tt, 0.9 * u, 0.5 * u, an, 0, 7); c.fill(); c.stroke(); } c.restore(); }   // tufts of fur
      if ((e[1] === 'bounce' && e[4] > 13 || e[1] === 'stop' || e[1] === 'slide') && d < 300) { const k = d / 300; c.globalAlpha = 0.7 * (1 - k); c.fillStyle = P.paper; for (const sx of [-1, 1]) { c.beginPath(); c.arc(ex + sx * (1.5 + 4 * k) * u, gy - (0.8 + 1.5 * k) * u, (1.1 + k) * u, 0, 7); c.fill(); } c.globalAlpha = 1; }
      if (e[1] === 'finish' && d < 1400) { const cols = [P.sea, P.green, P.pink, P.purple, P.paper, P.teal]; for (let k = 0; k < 26; k++) { const an = (k * 2.399) % (Math.PI), v = (16 + (k * 7) % 11) * u, tt = d / 1000, dxp = Math.cos(an) * v * tt * (k % 2 ? 1 : -1) * 0.8, dyp = -Math.sin(an) * v * tt * 1.6 + 30 * u * tt * tt; c.globalAlpha = Math.max(0, 1 - d / 1400); c.fillStyle = cols[k % cols.length]; c.fillRect(X(L) + dxp, gy - 22 * u + dyp, 1.3 * u, 0.9 * u); } c.globalAlpha = 1; }
      if (WORDS[e[1]] && d < LSV.word) word(c, P, WORDS[e[1]], Math.max(54, Math.min(W - 54, ex - 3 * u)), Math.max(70, ey - 15 * u), Math.max(18, 4.4 * u), d / LSV.word, e[0] % 2 ? 0.1 : -0.12);
    }
    if (t - T.fire < LSV.word) word(c, P, WORDS.fire, Math.max(60, Math.min(W - 60, X(s.from) + 16 * u)), Math.max(60, gy - 30 * u), Math.max(20, 6 * u), (t - T.fire) / LSV.word, -0.14);
    if (end && (s.end === 'spike' || s.end === 'stop' && s.to < L && t - T.land < 650)) for (let k = 0; k < 3; k++) { const an = now / 260 + k * 2.094; c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = 1; burst(c, px + Math.cos(an) * 4 * u, py - 5.4 * u + Math.sin(an) * 1.3 * u, 1.1 * u, 5, 0.45, an); c.fill(); c.stroke(); }
  }
  c.restore();
  if (flashA) { c.fillStyle = P.paper; c.globalAlpha = flashA; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }   // a blast's flash
  // the power meter up the right side while a launch is in the making: it fills from the bottom, its number over it
  if (powNow != null && !fired) {
    const col = by === 'O' ? P.O : P.X, mw = 26, mh = Math.max(90, Math.min(230, gy - 120)), x0 = W - mw - 16, y1 = gy - 16, y0 = y1 - mh, f = (powNow - LS.pmin) / (LS.pmax - LS.pmin), done = mk ? !!mk.sent : true;
    const pop = mk && mk.sent ? Math.max(0, 1 - (now - mk.sent) / LSV.pop) : 0;
    c.save(); c.lineJoin = 'round'; c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = 3; c.beginPath(); c.roundRect(x0, y0, mw, mh, 8); c.fill(); c.stroke();
    c.save(); c.beginPath(); c.roundRect(x0 + 1.5, y0 + 1.5, mw - 3, mh - 3, 6.5); c.clip(); c.fillStyle = done ? col : mixCol(P.teal, P.purple, f); c.fillRect(x0, y1 - mh * f, mw, mh * f); c.restore();
    c.lineWidth = 1.5; for (let k = 1; k < 5; k++) { const yy = y1 - mh * k / 5; c.beginPath(); c.moveTo(x0, yy); c.lineTo(x0 + 8, yy); c.stroke(); }
    c.lineWidth = 3; c.beginPath(); c.moveTo(x0 - 5, y1 - mh * f); c.lineTo(x0 + mw + 5, y1 - mh * f); c.stroke();
    const fs = Math.round(22 * (1 + 0.25 * pop)); c.font = `400 ${fs}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = P.ink; c.lineWidth = 5; c.strokeText(String(Math.round(powNow)), x0 + mw / 2, y0 - 16); c.fillStyle = P.paper; c.fillText(String(Math.round(powNow)), x0 + mw / 2, y0 - 16);
    c.font = `400 14px ${FONT}`; c.lineWidth = 4; c.strokeText('POWER', x0 + mw / 2, y0 - 36); c.fillText('POWER', x0 + mw / 2, y0 - 36);
    c.restore();
  }
  // over everything, never shaken: the whole course as a strip with both cats on it, and this launch's meters
  { const x0 = 14, x1 = W - 14, far = Math.max(L * 1.1, posOf('X'), posOf('O'), g ? g[0] : 0), mx = v => x0 + (x1 - x0) * Math.max(0, Math.min(1, v / far)), y = 15;
    c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = 2; c.beginPath(); c.roundRect(x0 - 5, y - 5, x1 - x0 + 10, 10, 5); c.fill(); c.stroke();
    for (let k = 0; k < 2; k++) for (let r = 0; r < 2; r++) { c.fillStyle = (k + r) % 2 ? P.ink : P.paper; c.fillRect(mx(L) - 3 + k * 3, y - 4 + r * 4, 3, 4); }
    for (const q of order) { const v = fired && q === by ? g[0] : posOf(q), px = mx(v), up = q === 'X'; c.fillStyle = q === 'O' ? P.O : P.X; c.strokeStyle = P.ink; c.lineWidth = 1.6; c.lineJoin = 'round'; c.beginPath(); if (up) { c.moveTo(px, y - 1); c.lineTo(px - 5.5, y - 11); c.lineTo(px + 5.5, y - 11); } else { c.moveTo(px, y + 1); c.lineTo(px - 5.5, y + 11); c.lineTo(px + 5.5, y + 11); } c.closePath(); c.fill(); c.stroke(); }
  }
  if (fired) { const gain = Math.max(0, Math.round((st >= fl.n ? s.to : g[0]) - s.from)), txt = `+${gain} m`, size = Math.round(Math.max(22, 6.5 * u)); c.font = `400 ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = P.ink; c.lineWidth = 5; c.strokeText(txt, W / 2, 46); c.fillStyle = P.paper; c.fillText(txt, W / 2, 46); }
  return true;
});

// ---- the view's hooks ----
const meters = v => Math.floor(v + 1e-9);
// The move's words: how far the launch went and what it met, in the reserved line.
export function lsWords(l, len) {
  if (l.claim) return ['ok', 'No answer came'];
  const gain = Math.max(0, Math.round(l.to - l.from)), h = l.hits || {};
  if (l.ans != null) return l.to > l.ans ? ['ok', `Farther! ${meters(l.to)} m beats ${meters(l.ans)} m`] : ['no', `Not far enough: ${meters(l.to)} m`];
  if (l.reached) return ['ok', `Over the line! +${gain} m`];
  if (l.to >= len) return ['ok', 'Over the finish line!'];
  if (l.end === 'spike') return ['no', `Ouch, spikes! +${gain} m`];
  if (h.k || h.b) return ['ok', `Boom! +${gain} m`];
  if (h.r) return ['ok', `Whoosh! +${gain} m`];
  if (h.t) return ['ok', `Boing! +${gain} m`];
  return ['near', `+${gain} m`];
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = lsCfg(mini), s = a && a.ls ? a.ls : null, fly = s && !s.claim ? s : null, o = { view, locked, turn }, rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  const by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d, T = fly ? lsTimes(fly) : null, waits = lsWaits(mini, turn);
  if (aim && aim.sent && (s || performance.now() - aim.sent > LSV.stuck)) aim = null;
  const key = stopKey(state.zoom, mini, turn);
  if (mine && !waits && !(aim && aim.key === key && aim.pr === state.practice && !aim.sent)) {   // a new launch, or one begun before (a launch the server refused too): its angle where it was stopped
    const was = stopsIn(state.zoom);
    aim = { sq: state.zoom, key, pr: state.practice, p: turn, t0: performance.now(), a: was ? was.a : null, t1: 0, pw: 0, sent: 0 };
  }
  const tal = p => {
    const now = meters(mini.at[p]), was = fly && fly.by === p ? meters(fly.from) : now, moved = was !== now;
    return arcTally(p, o, `<span class="wtal">${gaugeBar({ goal: c.len, now: Math.min(c.len, now), was: Math.min(c.len, was), at: T ? T.fire : 0, ms: T ? Math.max(300, T.fly) : 300 })}<span class="npts lgsm" aria-label="${now} of ${c.len} meters">${moved ? `<b class="cnt" data-from="${was}" data-delay="${Math.round(T.land)}">${now}</b>` : `<b>${now}</b>`}<small>m</small></span></span>`);
  };
  const w = l ? lsWords(l, c.len) : null, fin = mini.final;
  const note = !l && !view && !d && fin ? (waits ? 'No answer came. The square is yours.' : `${NT(fin.by)} is over the line. One launch to go farther!`) : '';
  const line = l ? `<p ${fly ? lateAt('lgsline ' + w[0], T.land) : `class="lgsline ${w[0]}"`} role="status">${w[1]}</p>` : `<p class="lgsline${note ? ' note' : ''}"${note ? ' role="status"' : ''}>${note}</p>`;
  src = { mini, a: fly ? a : null, by, mine, zoom: state.zoom };
  const on = mine && !waits && !!aim && !aim.sent && aim.sq === state.zoom;
  const ctl = view ? '' : waits ? `<button class="big ${turn} lgsfire" data-act="longshot-claim"${mine ? '' : ' disabled'}>Take the square</button>`
    : `<button class="big ${turn} lgsfire" data-act="longshot-tap"${on ? '' : ' disabled'}>${TAP_WORDS[on && aim.a == null ? 0 : 1]}</button>`;
  go();
  return `<div class="g-lgs pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="lgsbox"><div class="lgsfield${on ? ' live' : ''}"><canvas class="lgscv" aria-label="The course, ${c.len} meters long: X's cat at ${meters(mini.at.X)} meters, O's at ${meters(mini.at.O)}"></canvas></div></div>${line}${ctl}</div>`;
}
// The miniature: a shot's arc over the ground, the finish flag, each cat's head where it stands, beside each player's bar.
export function miniature(mini, final) {
  const c = lsCfg(mini), far = c.len * 1.06, x = v => 6 + 46 * Math.max(0, Math.min(1, v / far)), fx = x(c.len).toFixed(1), near = Math.abs(x(mini.at.X) - x(mini.at.O)) < 7;
  const hat = (p, dx) => { const px = x(mini.at[p]) + dx; const e = sx => `M${(px + sx * 1.2).toFixed(1)} 36.4L${(px + sx * 4.2).toFixed(1)} 31.6L${(px + sx * 4.9).toFixed(1)} 39.2Z`; return `<g class="tlgsh ${p}"><path d="${e(-1)}${e(1)}"/><circle cx="${px.toFixed(1)}" cy="40.5" r="5"/></g>`; };
  const art = `<svg class="tlgs" viewBox="0 0 60 60"><rect class="tlgss" x="2" y="2" width="56" height="56" rx="5"/><path class="tlgsa" d="M8 40Q24 4 44 36"/><path class="tlgsg" d="M2 46H58V53a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5Z"/><path class="tlgsp" d="M${fx} 46V12"/><path class="tlgsf" d="M${fx} 12h8v7h-8z"/>${hat('O', near ? 3.5 : 0)}${hat('X', near ? -3.5 : 0)}</svg>`;
  return thumbArt(art, barRows({ X: Math.min(c.len, mini.at.X), O: Math.min(c.len, mini.at.O) }, c.len), 'tlgsw', `Long Shot: X at ${meters(mini.at.X)} meters, O at ${meters(mini.at.O)} of ${c.len}`);
}
export function moveText(f, who) {
  const l = f.ls; if (!l) return `${who} fired`;
  if (l.claim) return `${who} took the square`;
  return l.end === 'spike' ? `${who}'s cat landed on spikes` : `${who}'s cat flew ${Math.max(0, Math.round(l.to - l.from))} meters`;
}
// The fuse, the shot and the cat's yowl, then each thing it met at its own moment, and how the flight ended.
export function sounds(f, add, won, mini, last) {
  const l = f.ls; if (!l || l.claim || !mini) return;
  const T = lsTimes(l), fl = lsReplay(lsCfg(mini), l), at = e => T.fire + e[0] / LS.hz * 1000; let bounces = 0;
  add('lsFuse', 0); add('lsFire', T.fire, 0.9 + l.p / 500); add('lsMeow', T.fire + 90, 0.9 + l.p / 400);
  for (const e of fl.ev) {
    const k = e[1];
    if (k === 'bounce') { if (e[4] > 11 && bounces++ < 8) add('lsBounce', at(e), Math.max(0.8, Math.min(1.4, 1.5 - e[4] / 60))); }
    else if (k === 't') add('lsBoing', at(e)); else if (k === 'k') add('lsBoom', at(e)); else if (k === 'b') add('lsBang', at(e)); else if (k === 'r') add('lsRocket', at(e));
    else if (k === 's') add('lsSpike', at(e)); else if (k === 'stop') add('lsStop', at(e)); else if (k === 'finish') add('lsCheer', at(e));
  }
}
