// Long Shot: the screen, the miniature, the move's words and sounds, and this phone's launch in the making.
// The course is a canvas seen from the side: sky with drifting clouds and far hills, the ground with a distance post
// every 50 m, the checkered finish gate, and on it the spikes, trampolines, powder kegs, sky bombs (each under a
// balloon) and rockets. Each player's cannon stands where their gnome last stopped, the gnome's hat poking out of its
// barrel, in the player's color. A launch is a draft, sent only with Fire: a press or a drag anywhere on the field
// points the barrel at the finger, the further from the cannon the more power (a dotted start of the arc, never the
// landing); the little minus and plus buttons step the angle a degree and the power a point.
// The launch plays from the move for everyone: the fuse, the shot, then the gnome's whole flight flown again by the
// rules' own flight (lsFly with a trace) while the camera follows it down the course: it tumbles, squashes on a
// bounce, and every keg, bomb, rocket, trampoline and spike patch it meets has its own picture, word, sound and buzz
// at its own moment. A strip along the top shows the whole course with both gnomes on it.
import { LS, LST, lsCfg, lsFly, lsTimes, lsWaits } from './rules.js';
import { other } from '../../core/util.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, app, state } from '../../ui/app.js';
import { fxAt } from '../../ui/fx.js';
import { arcTally, gaugeBar, lateAt } from '../../ui/progress.js';
import { mixCol, runColors, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the draft is never sent: the launch plays from the move
// (wide, close: the meters across the picture while aiming and while a gnome flies; back: the cannon's place from the
// left edge while aiming; lead: the flying gnome's place across the picture; ground: the earth under the grass;
// big: the flying gnome drawn this much bigger than it is, to be seen; reach: the drag's length, meters, that is full power; guide: how much of the arc's start is shown, seconds; zoom:
// the picture closing in after the shot; kick: the barrel's recoil; word: a comic word's time on show; stuck: a launch
// sent and never answered is let go; held, again: a stepper held down steps again after `held` ms, then every `again`.)
export const LSV = { wide: 116, close: 98, back: 17, lead: 0.3, ground: 13, reach: 52, guide: 0.5, zoom: 600, big: 1.25, kick: 260, word: 700, stuck: 8000, held: 380, again: 65 };
let draft = null;                                                  // this phone's launch in the making: { sq, k, p, a, pw, sent }
const aimWas = { X: null, O: null };                               // each player's last aim on this phone: the next draft starts from it
const draftKey = mini => `${state.id || ''}|${state.moves || 0}|${mini.n.X},${mini.n.O}|${mini.at.X},${mini.at.O}`;
let src = null, hooked = false, drag = null, hold = null, swallow = 0, cam = null;
const clamp = u => (u <= 0 ? 0 : u >= 1 ? 1 : u), ease = u => { const k = clamp(u); return 1 - (1 - k) * (1 - k); }, back = u => { const k = clamp(u) - 1; return 1 + k * k * (2.6 * k + 1.6); };
const live = () => {
  const sq = state.squares && state.squares[state.zoom], m = sq && sq.mini;
  return draft && !draft.sent && m && m.type === 'longshot' && draft.sq === state.zoom && !state.flash && !state.done && !blocked() && src && src.mine && !lsWaits(m, draft.p) ? m : null;
};
// A launch flown again, kept from frame to frame: its path (x, y a step), what happened, and the step each used-up thing went at.
const memo = (max => { const keys = [], vals = {}; return (k, make) => { if (!(k in vals)) { vals[k] = make(); keys.push(k); if (keys.length > max) delete vals[keys.shift()]; } return vals[k]; }; })(6);
export function lsReplay(c, s) {
  return memo(`${c.len}|${s.from}|${s.a}|${s.p}|${s.n}|${s.to}|${s.it0.length}|${s.it0.map(q => q[1]).join(',')}`, () => {
    const tr = {}, f = lsFly(c, s.it0, s.from, { a: s.a, p: s.p }, tr), goneAt = {}; let k = 0;
    for (const e of tr.ev) if (e[1] === 'k' || e[1] === 'b' || e[1] === 'r') goneAt[f.used[k++]] = e[0];
    return { path: tr.path, ev: tr.ev, goneAt, n: f.n };
  });
}
function show() {                                                  // the draft's numbers follow a drag without a redraw of the screen
  if (!app || !app.querySelector || !draft) return;
  const a = app.querySelector('.lgsang b'), p = app.querySelector('.lgspow b'), bar = app.querySelector('.lgspow i');
  if (a) a.textContent = `${draft.a}°`; if (p) p.textContent = String(draft.pw); if (bar && bar.style) bar.style.setProperty('--w', `${draft.pw}%`);
}
function aimAt(e) {
  const mini = live(); if (!mini || !cam) return;
  const cv = app.querySelector('canvas.lgscv'); if (!cv) return;
  const r = cv.getBoundingClientRect(); if (!(r.width > 2)) return;
  const u = r.width / cam.vw, dx = (e.clientX - r.left) / u + cam.x - mini.at[draft.p], dy = (r.bottom - e.clientY) / u - LSV.ground - LS.cy, len = Math.sqrt(dx * dx + dy * dy);
  if (len < 3) return;
  const a = Math.max(LS.amin, Math.min(LS.amax, dx <= 0 ? LS.amax : Math.round(Math.atan2(Math.max(0, dy), dx) * 180 / Math.PI)));
  const pw = Math.max(LS.pmin, Math.min(LS.pmax, Math.round(len / LSV.reach * 100)));
  if (a === draft.a && pw === draft.pw) return;
  if (Math.abs(a - draft.a) + Math.abs(pw - draft.pw) >= 3 && performance.now() - (draft.tick || 0) > 70) { draft.tick = performance.now(); SND.play('lsTick', { rate: 0.8 + pw / 160 }); }
  draft.a = a; draft.pw = pw; show(); go();
}
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (state.screen !== 'mini' || !runInputAt(e.target) || !e.target.closest || !e.target.closest('.lgsfield.live') || e.target.closest('button') || !live()) return;
    drag = e.pointerId; e.preventDefault(); ownPress(); aimAt(e);
  }, { passive: false });
  app.addEventListener('pointermove', e => { if (drag != null && e.pointerId === drag) aimAt(e); });
  app.addEventListener('pointerdown', e => {                       // a stepper held down steps on and on
    const b = e.target.closest && e.target.closest('.lgsstep'); if (!b || b.disabled || !live() || !actions[b.dataset.act]) return;
    const fn = actions[b.dataset.act]; if (hold) clearTimeout(hold.timer);
    const tick = () => { if (!hold || !live()) return; hold.n++; fn(); hold.timer = setTimeout(tick, LSV.again); };
    hold = { n: 0, timer: setTimeout(tick, LSV.held) };
  });
  const up = e => {
    if (drag != null && (!e || e.pointerId == null || e.pointerId === drag)) drag = null;
    if (hold) { clearTimeout(hold.timer); if (hold.n) swallow = performance.now() + 350; hold = null; }
  };
  if (typeof window !== 'undefined' && window.addEventListener) ['pointerup', 'pointercancel', 'blur'].forEach(ev => window.addEventListener(ev, up));
}
const step = (key, by, lo, hi) => () => { const mini = live(); if (!mini || (!hold && performance.now() < swallow)) return; const v = Math.max(lo, Math.min(hi, draft[key] + by)); if (v === draft[key]) return; draft[key] = v; ownPress(); SND.play('lsTick', { rate: key === 'a' ? 1 : 1.25 }); haptic('tap'); show(); go(); };   // (no redraw of the screen: the button stays under the finger)
export const actions = {
  'longshot-am': step('a', -1, LS.amin, LS.amax), 'longshot-ap': step('a', 1, LS.amin, LS.amax),
  'longshot-pm': step('pw', -1, LS.pmin, LS.pmax), 'longshot-pp': step('pw', 1, LS.pmin, LS.pmax),
  'longshot-fire': () => { const mini = live(); if (!mini) return; const m = { a: draft.a, p: draft.pw }; aimWas[draft.p] = { a: draft.a, pw: draft.pw }; draft.sent = performance.now(); ownPress(); haptic('tap'); attemptMove(m); },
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
// The gnome about its middle: a round coat, a white beard, a nose, and the tall hat in its player's color with their
// drawn mark; `rot` its tumble, `sq` its squash on a bounce (0 none).
function gnome(c, P, x, y, r, p, rot, sq, mood) {
  const col = p === 'O' ? P.O : P.X, lw = Math.max(1.4, r * 0.2);
  c.save(); c.translate(x, y); c.rotate(rot || 0); if (sq) c.scale(1 + 0.3 * sq, 1 - 0.3 * sq);
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw;
  c.fillStyle = P.feltBlue; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); c.stroke();                                     // the coat
  c.fillStyle = P.paper; c.beginPath(); c.moveTo(-r * 0.78, -r * 0.1); c.quadraticCurveTo(0, r * 1.5, r * 0.78, -r * 0.1); c.quadraticCurveTo(0, -r * 0.5, -r * 0.78, -r * 0.1); c.closePath(); c.fill(); c.stroke();   // the beard
  c.fillStyle = P.pink; c.beginPath(); c.arc(0, -r * 0.18, r * 0.26, 0, 7); c.fill(); c.stroke();                            // the nose
  c.fillStyle = P.ink;                                                                                                     // the eyes (crossed out when it hurts)
  if (mood === 'ouch') { c.lineWidth = lw * 0.8; for (const ex of [-0.42, 0.42]) { c.beginPath(); c.moveTo((ex - 0.14) * r, -r * 0.66); c.lineTo((ex + 0.14) * r, -r * 0.4); c.moveTo((ex + 0.14) * r, -r * 0.66); c.lineTo((ex - 0.14) * r, -r * 0.4); c.stroke(); } c.lineWidth = lw; }
  else for (const ex of [-0.42, 0.42]) { c.beginPath(); c.arc(ex * r, -r * 0.52, r * 0.12, 0, 7); c.fill(); }
  c.fillStyle = col; c.beginPath(); c.moveTo(-r * 1.02, -r * 0.62); c.quadraticCurveTo(0, -r * 1.05, r * 1.02, -r * 0.62); c.lineTo(r * 0.16, -r * 2.5); c.closePath(); c.fill(); c.stroke();   // the hat
  c.lineWidth = Math.max(1.1, r * 0.16); const m = r * 0.2, my = -r * 1.22;                                                  // its mark
  c.beginPath(); if (p === 'X') { c.moveTo(-m, my - m); c.lineTo(m, my + m); c.moveTo(m, my - m); c.lineTo(-m, my + m); } else c.arc(0, my, m * 1.05, 0, 7); c.stroke();
  c.restore();
}
// A cannon on the ground at px (gy the ground's line), its barrel at `ang` degrees, `kick` its recoil (1 to 0), with
// the gnome's hat out of the barrel (`load`).
function cannon(c, P, u, px, gy, p, ang, kick, load) {
  const col = p === 'O' ? P.O : P.X, rad = ang * Math.PI / 180, bx = Math.cos(rad), by = -Math.sin(rad), lw = Math.max(1.5, u * 0.5), iron = mixCol(P.ink, P.stone, 0.32);
  const py = gy - LS.cy * u, L = LS.bar * u * (1 - 0.2 * kick), w = 3 * u;
  c.save(); c.translate(px - bx * kick * 1.2 * u, py - by * kick * 1.2 * u); c.lineJoin = 'round'; c.lineCap = 'round';
  if (load) { c.save(); c.translate(bx * (L - 0.6 * u), by * (L - 0.6 * u)); c.rotate(Math.PI / 2 - rad); gnome(c, P, 0, 0, 2.5 * u, p, 0, 0); c.restore(); }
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
// The gnome's place `st` steps into a launch (between two steps: on the line between them).
function placeAt(fl, st) { const n = fl.path.length / 2 - 1, f = Math.max(0, Math.min(n, st)), i = Math.min(n - 1, Math.floor(f)), fr = f - i, p = fl.path; return n < 1 ? [p[0], p[1]] : [p[2 * i] + (p[2 * i + 2] - p[2 * i]) * fr, p[2 * i + 1] + (p[2 * i + 3] - p[2 * i + 1]) * fr]; }
const WORDS = { k: 'BOOM!', b: 'BANG!', r: 'WHOOSH!', t: 'BOING!', s: 'OUCH!' };
const go = stage('canvas.lgscv', (c, W, H, now) => {
  if (!src) return false;
  const { mini, a } = src, P = runColors(), cfg = lsCfg(mini), L = cfg.len;
  const s = a && a.ls && !a.ls.claim ? a.ls : null, at = s ? fxAt('move', a) : null, t = s ? (at == null ? Infinity : now - at) : 0, T = s ? lsTimes(s) : null, fl = s ? lsReplay(cfg, s) : null;
  const by = s ? s.by : src.by, fired = !!s && t >= T.fire, st = fired ? (t - T.fire) / 1000 * LS.hz : 0, landed = !!s && t >= T.land, g = fired ? placeAt(fl, st) : null;
  const posOf = q => (s ? (q === by ? s.from : s.oc) : mini.at[q]);
  // the camera: on the cannon about to fire, then on the gnome
  let tx, tv;
  if (fired) { tv = LSV.wide + (LSV.close - LSV.wide) * ease((t - T.fire) / LSV.zoom); tx = Math.max(s.from - LSV.back, g[0] - LSV.lead * tv); } else { tv = LSV.wide; tx = posOf(by) - LSV.back; }
  const ck = `${src.zoom}|${state.id || ''}`;
  if (!cam || cam.key !== ck || !(Math.abs(cam.x - tx) < 2000)) cam = { key: ck, x: tx, vw: tv, last: now };
  else { const fr = Math.max(0, Math.min(4, (now - cam.last) / 16.7)), k = 1 - Math.pow(1 - (fired ? 0.24 : 0.1), fr); cam.x += (tx - cam.x) * k; cam.vw += (tv - cam.vw) * k; cam.last = now; }
  const u = W / cam.vw, gy = H - LSV.ground * u, X = x => (x - cam.x) * u, Y = y => gy - y * u, lw = Math.max(1.5, u * 0.5);
  // what has happened by now, and the shake of a blast
  const evs = fired ? fl.ev.filter(e => e[0] <= st) : [], since = e => t - (T.fire + e[0] / LS.hz * 1000);
  let shake = 0; for (const e of evs) if (e[1] === 'k' || e[1] === 'b' || e[1] === 's') { const d = since(e); if (d < 260) shake = Math.max(shake, (1 - d / 260) * 1.1 * u); }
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
  // the distance to beat, once a gnome is over the line with the other still to answer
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
  // the cannons (the one not firing first, a step back where the two stand together), each with its gnome aboard
  const order = [other(by), by];
  for (const q of order) {
    const base = posOf(q), near = Math.abs(posOf('X') - posOf('O')) < 7, px = X(base - (near && q !== by ? 7 : 0));
    if (px < -60 || px > W + 60) continue;
    const mineNow = q === by, ang = mineNow ? (s ? s.a : src.mine && draft && draft.p === q ? draft.a : (aimWas[q] || { a: 45 }).a) : 38;
    const kick = mineNow && fired ? Math.max(0, 1 - (t - T.fire) / LSV.kick) : 0, sway = mineNow && s && !fired ? Math.sin(t / 34) * 0.7 : 0;
    cannon(c, P, u, px, gy, q, ang + sway, kick, !(mineNow && fired));
    if (mineNow && s && !fired) spark(c, P, px - Math.cos(ang * Math.PI / 180) * 3.2 * u, gy - LS.cy * u + Math.sin(ang * Math.PI / 180) * 3.2 * u - 3.4 * u, 1.8 * u, now, 1);   // the fuse
    if (mineNow && fired && t - T.fire < 200) { const k = (t - T.fire) / 200, rad = ang * Math.PI / 180, mx = px + Math.cos(rad) * (LS.bar + 1.5) * u, my = gy - LS.cy * u - Math.sin(rad) * (LS.bar + 1.5) * u; c.save(); c.globalAlpha = 1 - k * k; c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = lw; burst(c, mx, my, (3 + 5 * k) * u, 8, 0.55, rad); c.fill(); c.stroke(); c.restore(); }
  }
  // this phone's aim: the dotted start of the arc out of the barrel
  if (!s && src.mine && draft && !draft.sent && !lsWaits(mini, draft.p)) {
    const rad = draft.a * Math.PI / 180, v = cfg.speed * draft.pw / 100, x0 = mini.at[draft.p] + LS.bar * Math.cos(rad), y0 = LS.cy + LS.bar * Math.sin(rad), col = draft.p === 'O' ? P.O : P.X;
    c.strokeStyle = P.ink; c.lineWidth = 1.2;
    for (let k = 1; k <= 8; k++) { const tt = k / 8 * LSV.guide, x = x0 + v * Math.cos(rad) * tt, y = y0 + v * Math.sin(rad) * tt - cfg.gravity * tt * tt / 2; if (y < LS.R) break; c.globalAlpha = 1 - k * 0.09; c.fillStyle = k === 8 ? col : P.paper; c.beginPath(); c.arc(X(x), Y(y), Math.max(2.2, (k === 8 ? 1.1 : 0.7) * u), 0, 7); c.fill(); c.stroke(); }
    c.globalAlpha = 1;
  }
  // the gnome on its way: the puffs behind it, the rocket under it while it rides, its squash on a bounce
  if (fired) {
    const r = LS.R * u * LSV.big, end = st >= fl.n, last = evs[evs.length - 1], riding = evs.reduce((on, e) => (e[1] === 'r' ? true : e[1] === 'ride' ? false : on), false) && !end;
    if (!end) for (let k = 1; k <= 7; k++) { const q = placeAt(fl, st - k * 5); if (st - k * 5 < 0) break; c.globalAlpha = 0.5 - k * 0.06; c.fillStyle = P.paper; c.beginPath(); c.arc(X(q[0]), Y(q[1]), (1.5 - k * 0.14) * u, 0, 7); c.fill(); }
    c.globalAlpha = 1;
    let sq = 0; for (const e of evs) if (e[1] === 'bounce' || e[1] === 't') { const d = since(e); if (d < 170) sq = Math.max(sq, 1 - d / 170); }
    const px = X(g[0]), py = Y(g[1]);
    if (riding) { rocket(c, P, u, px - 1.5 * u, py + 2.6 * u, now, 0, true); gnome(c, P, px, py - 1.4 * u, r, by, 0.25, 0); }
    else if (end && s.end === 'spike') gnome(c, P, px, py - 1.6 * u, r, by, Math.PI + 0.25, 0, 'ouch');
    else if (end) { const hop = s.to >= L ? Math.abs(Math.sin((t - T.land) / 170)) * 3 * u : 0; gnome(c, P, px, py - hop, r, by, 0, Math.max(0, 0.6 - (t - T.land) / 260)); }
    else gnome(c, P, px, py < -r * 3 ? -r * 3 : py, r, by, (g[0] - s.from) / LS.R * 0.3, sq);
    if (!end && py < -r * 2) { c.fillStyle = P.ink; c.beginPath(); c.moveTo(px, 30); c.lineTo(px - 6, 40); c.lineTo(px + 6, 40); c.closePath(); c.fill(); }   // (above the picture: an arrow under where it is)
    // what it met: a burst and a word each, dust at a bounce, stars round a sore head, confetti over the line
    for (const e of evs) {
      const d = since(e), ex = X(e[2]), ey = Y(e[3]);
      if ((e[1] === 'k' || e[1] === 'b') && d < 420) { const k = d / 420; c.save(); c.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4; c.strokeStyle = P.ink; c.lineWidth = lw; c.lineJoin = 'round'; c.fillStyle = P.paper; burst(c, ex, ey, (5 + 10 * ease(k * 1.8)) * u, 11, 0.6, 0.2); c.fill(); c.stroke(); c.fillStyle = P.stone; burst(c, ex, ey, (3 + 5 * ease(k * 1.8)) * u, 9, 0.58, 0.5); c.fill(); c.stroke(); c.restore(); }
      if ((e[1] === 'bounce' && e[4] > 13 || e[1] === 'stop' || e[1] === 'slide') && d < 300) { const k = d / 300; c.globalAlpha = 0.7 * (1 - k); c.fillStyle = P.paper; for (const sx of [-1, 1]) { c.beginPath(); c.arc(ex + sx * (1.5 + 4 * k) * u, gy - (0.8 + 1.5 * k) * u, (1.1 + k) * u, 0, 7); c.fill(); } c.globalAlpha = 1; }
      if (e[1] === 'finish' && d < 1400) { const cols = [P.sea, P.green, P.pink, P.purple, P.paper, P.teal]; for (let k = 0; k < 26; k++) { const an = (k * 2.399) % (Math.PI), v = (16 + (k * 7) % 11) * u, tt = d / 1000, dxp = Math.cos(an) * v * tt * (k % 2 ? 1 : -1) * 0.8, dyp = -Math.sin(an) * v * tt * 1.6 + 30 * u * tt * tt; c.globalAlpha = Math.max(0, 1 - d / 1400); c.fillStyle = cols[k % cols.length]; c.fillRect(X(L) + dxp, gy - 22 * u + dyp, 1.3 * u, 0.9 * u); } c.globalAlpha = 1; }
      if (WORDS[e[1]] && d < LSV.word) word(c, P, WORDS[e[1]], Math.max(46, Math.min(W - 46, ex + 2 * u)), Math.max(56, ey - 9 * u), Math.max(18, 5.4 * u), d / LSV.word, e[0] % 2 ? 0.1 : -0.12);
    }
    if (end && (s.end === 'spike' || s.end === 'stop' && s.to < L)) for (let k = 0; k < 3; k++) { const an = now / 260 + k * 2.094; c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = 1; burst(c, px + Math.cos(an) * 4 * u, py - 5.4 * u + Math.sin(an) * 1.3 * u, 1.1 * u, 5, 0.45, an); c.fill(); c.stroke(); }
  }
  c.restore();
  // over everything, never shaken: the whole course as a strip with both gnomes on it, and this launch's meters
  { const x0 = 14, x1 = W - 14, far = Math.max(L * 1.1, posOf('X'), posOf('O'), g ? g[0] : 0), mx = v => x0 + (x1 - x0) * Math.max(0, Math.min(1, v / far)), y = 15;
    c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = 2; c.beginPath(); c.roundRect(x0 - 5, y - 5, x1 - x0 + 10, 10, 5); c.fill(); c.stroke();
    for (let k = 0; k < 2; k++) for (let r = 0; r < 2; r++) { c.fillStyle = (k + r) % 2 ? P.ink : P.paper; c.fillRect(mx(L) - 3 + k * 3, y - 4 + r * 4, 3, 4); }
    for (const q of order) { const v = fired && q === by ? g[0] : posOf(q), px = mx(v), up = q === 'X'; c.fillStyle = q === 'O' ? P.O : P.X; c.strokeStyle = P.ink; c.lineWidth = 1.6; c.lineJoin = 'round'; c.beginPath(); if (up) { c.moveTo(px, y - 1); c.lineTo(px - 5.5, y - 11); c.lineTo(px + 5.5, y - 11); } else { c.moveTo(px, y + 1); c.lineTo(px - 5.5, y + 11); c.lineTo(px + 5.5, y + 11); } c.closePath(); c.fill(); c.stroke(); }
  }
  if (fired) { const gain = Math.max(0, Math.round((st >= fl.n ? s.to : g[0]) - s.from)), txt = `+${gain} m`, size = Math.round(Math.max(22, 6.5 * u)); c.font = `400 ${size}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.strokeStyle = P.ink; c.lineWidth = 5; c.strokeText(txt, W / 2, 46); c.fillStyle = P.paper; c.fillText(txt, W / 2, 46); }
  return true;
});

// ---- the view's hooks ----
const ARW = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const ICON = { m: ARW('M6 12h12'), p: ARW('M6 12h12M12 6v12') };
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
  if (draft && draft.sent && (s || performance.now() - draft.sent > LSV.stuck)) draft = s ? null : Object.assign(draft, { sent: 0 });
  if (mine && !(draft && draft.sq === state.zoom && draft.k === draftKey(mini) && draft.p === turn)) {
    const w = aimWas[turn];
    draft = { sq: state.zoom, k: draftKey(mini), p: turn, a: w ? w.a : 45, pw: w ? w.pw : 85, sent: 0 };
  }
  const tal = p => {
    const now = meters(mini.at[p]), was = fly && fly.by === p ? meters(fly.from) : now, moved = was !== now;
    return arcTally(p, o, `<span class="wtal">${gaugeBar({ goal: c.len, now: Math.min(c.len, now), was: Math.min(c.len, was), at: T ? T.fire : 0, ms: T ? Math.max(300, T.fly) : 300 })}<span class="npts lgsm" aria-label="${now} of ${c.len} meters">${moved ? `<b class="cnt" data-from="${was}" data-delay="${Math.round(T.land)}">${now}</b>` : `<b>${now}</b>`}<small>m</small></span></span>`);
  };
  const w = l ? lsWords(l, c.len) : null, fin = mini.final;
  const note = !l && !view && !d && fin ? (waits ? 'No answer came. The square is yours.' : `${NT(fin.by)} is over the line. One launch to go farther!`) : '';
  const line = l ? `<p ${fly ? lateAt('lgsline ' + w[0], T.land) : `class="lgsline ${w[0]}"`} role="status">${w[1]}</p>` : `<p class="lgsline${note ? ' note' : ''}"${note ? ' role="status"' : ''}>${note}</p>`;
  src = { mini, a: fly ? a : null, by, mine, zoom: state.zoom };
  let ctl = '';
  if (!view) {
    const on = mine && draft && !draft.sent && !waits, dr = on ? draft : null, was = aimWas[turn];
    const btn = (act, icon, label) => `<button class="btn lgsb lgsstep" data-act="${act}" aria-label="${label}"${on ? '' : ' disabled'}>${icon}</button>`;
    const ang = dr ? dr.a : was ? was.a : 45, pw = dr ? dr.pw : was ? was.pw : 85;
    ctl = `<div class="lgsrow"><span class="lgsset lgsang" aria-label="Angle">${btn('longshot-am', ICON.m, 'Lower the barrel')}<b>${ang}°</b>${btn('longshot-ap', ICON.p, 'Raise the barrel')}</span><span class="lgsset lgspow" aria-label="Power">${btn('longshot-pm', ICON.m, 'Less power')}<span class="lgsbar"><i style="--w:${pw}%"></i><b>${pw}</b></span>${btn('longshot-pp', ICON.p, 'More power')}</span></div>`
      + (waits ? `<button class="big ${turn} lgsfire" data-act="longshot-claim"${mine ? '' : ' disabled'}>Take the square</button>` : `<button class="big ${turn} lgsfire" data-act="longshot-fire"${on ? '' : ' disabled'}>Fire!</button>`);
  }
  go();
  return `<div class="g-lgs pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="lgsbox"><div class="lgsfield${mine && draft && !draft.sent && !waits ? ' live' : ''}"><canvas class="lgscv" aria-label="The course, ${c.len} meters long: X's gnome at ${meters(mini.at.X)} meters, O's at ${meters(mini.at.O)}"></canvas></div></div>${line}${ctl}</div>`;
}
// The miniature: a shot's arc over the ground, the finish flag, each gnome in its hat where it stands, beside each player's bar.
export function miniature(mini, final) {
  const c = lsCfg(mini), far = c.len * 1.06, x = v => 6 + 46 * Math.max(0, Math.min(1, v / far)), fx = x(c.len).toFixed(1), near = Math.abs(x(mini.at.X) - x(mini.at.O)) < 7;
  const hat = (p, dx) => { const px = x(mini.at[p]) + dx; return `<g class="tlgsh ${p}"><circle cx="${px.toFixed(1)}" cy="42" r="4"/><path d="M${(px - 5).toFixed(1)} 40L${px.toFixed(1)} 26L${(px + 5).toFixed(1)} 40Z"/></g>`; };
  const art = `<svg class="tlgs" viewBox="0 0 60 60"><rect class="tlgss" x="2" y="2" width="56" height="56" rx="5"/><path class="tlgsa" d="M8 40Q24 4 44 36"/><path class="tlgsg" d="M2 46H58V53a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5Z"/><path class="tlgsp" d="M${fx} 46V12"/><path class="tlgsf" d="M${fx} 12h8v7h-8z"/>${hat('O', near ? 3.5 : 0)}${hat('X', near ? -3.5 : 0)}</svg>`;
  return thumbArt(art, barRows({ X: Math.min(c.len, mini.at.X), O: Math.min(c.len, mini.at.O) }, c.len), 'tlgsw', `Long Shot: X at ${meters(mini.at.X)} meters, O at ${meters(mini.at.O)} of ${c.len}`);
}
export function moveText(f, who) {
  const l = f.ls; if (!l) return `${who} fired`;
  if (l.claim) return `${who} took the square`;
  return l.end === 'spike' ? `${who}'s gnome landed on spikes` : `${who}'s gnome flew ${Math.max(0, Math.round(l.to - l.from))} meters`;
}
// The fuse, the shot, then each thing the gnome met at its own moment, and how the flight ended.
export function sounds(f, add, won, mini, last) {
  const l = f.ls; if (!l || l.claim || !mini) return;
  const T = lsTimes(l), fl = lsReplay(lsCfg(mini), l), at = e => T.fire + e[0] / LS.hz * 1000; let bounces = 0;
  add('lsFuse', 0); add('lsFire', T.fire, 0.9 + l.p / 500);
  for (const e of fl.ev) {
    const k = e[1];
    if (k === 'bounce') { if (e[4] > 11 && bounces++ < 8) add('lsBounce', at(e), Math.max(0.8, Math.min(1.4, 1.5 - e[4] / 60))); }
    else if (k === 't') add('lsBoing', at(e)); else if (k === 'k') add('lsBoom', at(e)); else if (k === 'b') add('lsBang', at(e)); else if (k === 'r') add('lsRocket', at(e));
    else if (k === 's') add('lsSpike', at(e)); else if (k === 'stop') add('lsStop', at(e)); else if (k === 'finish') add('lsCheer', at(e));
  }
}
