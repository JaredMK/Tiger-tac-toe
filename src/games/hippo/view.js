// Hippo Gobble: the screen, the miniature, the move's words and sounds, and this phone's round.
// The field is a canvas: a pond seen from above. The balls are discs in their players' colours with the drawn mark
// (the mover's own ringed in light: eat these; the other colour's ringed dark and dashed: keep away). The hippo is an
// original drawing in the mover's colour: a round body, a head with ears, eyes and a broad snout; its head turns to
// the nearest ball of its own colour and its mouth opens as that ball comes near; a ball eaten is a gulp (the cheeks
// swell), a splash and a +1; a wrong bite is a YUCK! (its eyes crossed out, stars round its head while stunned).
// This phone's round is live from Go (ui/round.js), stepped with the engine's own simulation (rules.js: fixed steps,
// the finger's place logged at its step), so it goes in as its inputs and the server plays them through again: drag
// anywhere on the game, or tap, and the hippo swims there. Someone else's round plays here from its inputs, step for
// step and twice as fast, then its result; the round this phone just played is not replayed to it.
import { HIP, hippoBefore, hippoCell, hippoCfg, hippoLog, hippoMs, hippoRaw, hippoStart, hippoStep, hippoUnlog } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { REDUCED, app, state } from '../../ui/app.js';
import { shownSq } from '../../ui/chaos.js';
import { fxAt } from '../../ui/fx.js';
import { lateAt } from '../../ui/progress.js';
import { makeRound } from '../../ui/round.js';
import { drawTimeBar, runColours, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';
import { skipFlash } from '../../ui/turns.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is a round: played from its inputs, in the flash
export const HIPV = { gulp: 260, splash: 520, word: 700, near: 16 };   // ms: the gulp, a splash, a burst word; near: the mouth starts to open this far from a meal (units)
const other = p => (p === 'X' ? 'O' : 'X');
let src = null, hooked = false, ptr = null, mineKey = null, outro = null;   // mineKey: the round this phone just played { sq, p, try }; outro: its last moment, kept while its result shows
const reps = new WeakMap(), skipped = new WeakSet();
const isOwn = (a, zoom) => !!(a && a.hp && mineKey && mineKey.sq === zoom && a.hp.by === mineKey.p && a.hp.try === mineKey.try);
const notes = () => ({ fx: [], endN: null, endAtMs: null, ang: -Math.PI / 2, gulpN: -999, biteN: -999 });
// One step of a round shown here (this phone's own, or a replay's), noting what it did for the drawing and, with
// `loud`, sounding it (buzzing too for this phone's own).
function tick(v, d, loud, own) {
  const sim = v.sim; hippoStep(sim, d);
  for (const [kind, i] of sim.ev) {
    const b = sim.balls[i]; v.fx.push({ kind, x: b.x, y: b.y, n: sim.n, k: b.k });
    if (kind === 'eat') { v.gulpN = sim.n; if (loud) SND.play('hpChomp', { rate: 0.9 + Math.min(12, sim.got) * 0.035 }); if (own) haptic('medium'); }
    else if (kind === 'bite') { v.biteN = sim.n; if (loud) SND.play('hpYuck'); if (own) haptic('error'); }
    else if (loud) SND.play('hpSpit');
  }
  if (v.fx.length > 30) v.fx.splice(0, v.fx.length - 30);
  if (sim.end && v.endN == null) { v.endN = sim.n; if (sim.end === 'won') { if (loud) SND.play('hpClear'); if (own) haptic('success'); } else if (sim.end === 'time' && loud) SND.play('thud'); }
}
const round = makeRound('hippo', {
  mine: () => !!src && src.mine,
  begin: (mini, p) => Object.assign(notes(), { sim: hippoStart(mini, p), pairs: [], pend: null, cur: null, endAt: null, try: mini.n[p] }),
  step: (L, ms) => {
    const want = Math.floor(ms * HIP.hz / 1000);
    while (L.sim.n < want && !L.sim.end) {
      let d = null;
      if (L.pend != null && L.pend !== L.cur && L.sim.n % HIP.every === 0) { d = L.cur = L.pend; L.pairs.push([L.sim.n, d]); }   // (the finger's place, as it changes: at most every HIP.every steps)
      tick(L, d, true, true);
    }
    if (L.sim.end && L.endAt == null) L.endAt = ms;
    return !(L.sim.end && ms > L.endAt + (HIP.end[L.sim.end] || 500));
  },
  move: L => { mineKey = { sq: L.sq, p: L.p, try: L.try }; outro = { L, sq: L.sq }; return { log: hippoLog(L.pairs), steps: L.sim.n, end: L.sim.end || 'stop', got: L.sim.ate }; },
  go: () => go(),
});
function place(e) {                                                 // the finger's place in the pond
  const L = round.live, cv = app && app.querySelector ? app.querySelector('canvas.hpcv') : null;
  if (!L || !cv) return;
  const b = cv.getBoundingClientRect(); if (b.width < 2) return;
  L.pend = hippoCell((e.clientX - b.left) / b.width * HIP.W, (e.clientY - b.top) / b.height * HIP.H);
}
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  const on = e => !!round.live && state.screen === 'mini' && runInputAt(e.target) && e.target.closest && !!e.target.closest('.g-hp');
  app.addEventListener('pointerdown', e => { if (!on(e)) return; ownPress(); ptr = e.pointerId; place(e); e.preventDefault(); }, { passive: false });
  app.addEventListener('pointermove', e => { if (ptr === e.pointerId && round.live) place(e); });
  const up = e => { if (ptr === e.pointerId) ptr = null; };
  app.addEventListener('pointerup', up); app.addEventListener('pointercancel', up);
  ['touchstart', 'touchmove'].forEach(ev => app.addEventListener(ev, e => { if (round.live && runInputAt(e.target) && e.target.closest && e.target.closest('.g-hp') && e.cancelable) e.preventDefault(); }, { passive: false }));
}
export const hippoLive = () => round.live;                          // the round under way on this phone, if any (the browser checks steer by it)
export const actions = { 'hp-go': () => { ownPress(); if (!round.live) { SND.play('go'); round.start(); } } };

// ---- the drawing (u: a pond unit in pixels) ----
function mark(c, p, x, y, r, w, ink) {
  c.lineCap = 'round';
  for (const [col, lw] of [[ink, w * 2.1], ['#fff', w]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); if (p === 'X') { c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); } else c.arc(x, y, r * 1.1, 0, 7); c.stroke(); }
}
function ball(c, u, P, who, x, y, r, own, now, i) {
  c.fillStyle = 'rgba(8,40,70,.28)'; c.beginPath(); c.ellipse(x + r * 0.18, y + r * 0.3, r, r * 0.92, 0, 0, 7); c.fill();
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = who === 'O' ? P.O : P.X; c.fill(); c.lineWidth = Math.max(1.5, r * 0.2); c.strokeStyle = P.ink; c.stroke();
  c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(x - r * 0.36, y - r * 0.42, r * 0.3, r * 0.17, -0.6, 0, 7); c.fill();
  mark(c, who, x, y, r * 0.36, Math.max(1.1, r * 0.17), P.ink);
  if (own) { c.beginPath(); c.arc(x, y, r * (1.34 + 0.05 * Math.sin(now / 200 + i)), 0, 7); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = Math.max(1.5, r * 0.16); c.stroke(); }
}
function star(c, x, y, r, rot) { c.beginPath(); for (let a = 0; a < 10; a++) { const rr = a % 2 ? r * 0.45 : r, an = rot + a * Math.PI / 5; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } c.closePath(); }
function burst(c, u, x, y, k, col, P, word) {
  c.save(); c.translate(x, y); c.rotate(-0.1); c.globalAlpha = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1; c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.5, u * 0.6); c.lineJoin = 'round';
  const s = 0.6 + 0.5 * Math.min(1, k * 5), len = Math.max(1, word.length / 5);
  c.beginPath(); for (let a = 0; a < 20; a++) { const rr = (a % 2 ? 7.4 : 12) * u * s, an = a * Math.PI / 10; c.lineTo(Math.cos(an) * rr * 1.3 * len, Math.sin(an) * rr * 0.8); } c.closePath(); c.fill(); c.stroke();
  c.font = `400 ${Math.round(7.6 * u * s)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.ink; c.fillText(word, 0, u * 0.5);
  c.restore();
}
// The hippo from above, its mouth's middle at (0, 0), facing along +x: a round body with four feet and a tail, a
// head with ears behind, eyes bulging at its sides and a broad snout with two nostril bumps. Its mouth opens forwards:
// the lower jaw slides out from under the snout, showing the dark of its mouth, its tongue and two tusks.
// r: the mouth's reach (px); open: 0 shut to 1 wide; gulp: 0..1 through a swallow; sick: a wrong bite just made;
// T: a clock for what wobbles (ms); swim: its feet paddle.
function hippo(c, P, col, r, open, gulp, sick, T, swim) {
  const lw = Math.max(1.6, r * 0.13), puff = gulp > 0 ? 1 + 0.18 * Math.sin(Math.PI * gulp) : 1, light = 'rgba(255,255,255,.34)';
  const el = (x, y, rx, ry, fill, line) => { c.beginPath(); c.ellipse(x * r, y * r, rx * r, ry * r, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (line !== false) c.stroke(); };
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw;
  const pad = swim ? Math.sin(T / 90) * 0.14 : 0;
  for (const [fx, fy, s] of [[-3.05, -1.0, 1], [-3.05, 1.0, -1], [-1.75, -1.18, -1], [-1.75, 1.18, 1]]) el(fx + pad * s, fy, 0.42, 0.3, col);   // its feet
  c.beginPath(); c.moveTo(-3.85 * r, 0); c.quadraticCurveTo(-4.3 * r, Math.sin(T / 120) * 0.3 * r, -4.15 * r, -0.38 * r); c.stroke();          // its little tail
  el(-2.4, 0, 1.5, 1.2, col);                                       // the body
  el(-2.75, -0.3, 0.7, 0.4, light, false);
  for (const s of [-1, 1]) { el(-1.2, s * 0.6, 0.3, 0.26, col); el(-1.2, s * 0.6, 0.13, 0.11, P.pink, false); }   // the ears
  if (open > 0.03) {                                                // the lower jaw, out from under the snout
    el(0.5 + 0.8 * open, 0, 0.64, 0.8, col);
    el(0.42 + 0.62 * open, 0, 0.2 + 0.42 * open, 0.62, '#7a1f2b');
    el(0.5 + 0.72 * open, 0, 0.08 + 0.22 * open, 0.34, '#ff7f96', false);
    if (open > 0.3) for (const s of [-1, 1]) { c.fillStyle = '#fff'; c.lineWidth = lw * 0.7; c.beginPath(); c.roundRect((0.74 + 0.8 * open) * r, (s * 0.44 - 0.11) * r, 0.24 * r, 0.22 * r, 0.06 * r); c.fill(); c.stroke(); c.lineWidth = lw; }   // its two tusks
  }
  el(-0.55, 0, 0.78, 0.74 * puff, col);                             // the head
  el(0.4, 0, 0.74, 0.88 * puff, col);                               // the snout, broader than the head
  c.fillStyle = col; c.beginPath(); c.rect(-0.45 * r, -0.6 * r, 0.6 * r, 1.2 * r); c.fill();   // (head and snout as one shape)
  el(0.46, 0, 0.52, 0.64, light, false);
  for (const s of [-1, 1]) { el(0.86, s * 0.4, 0.2, 0.2, col); el(0.9, s * 0.4, 0.07, 0.1, P.ink, false); }   // the nostrils' bumps
  for (const s of [-1, 1]) {                                        // the eyes, bulging at the head's sides
    const ex = -0.5, ey = s * 0.56;
    el(ex, ey, 0.27, 0.27, '#fff');
    if (sick) { c.lineWidth = lw * 0.8; c.beginPath(); c.moveTo((ex - 0.13) * r, (ey - 0.13) * r); c.lineTo((ex + 0.13) * r, (ey + 0.13) * r); c.moveTo((ex + 0.13) * r, (ey - 0.13) * r); c.lineTo((ex - 0.13) * r, (ey + 0.13) * r); c.stroke(); c.lineWidth = lw; }
    else el(ex + 0.1, ey, 0.12, 0.12, P.ink, false);
  }
  if (sick) el(0.1, 0, 0.95, 0.7, 'rgba(110,190,80,.42)', false);   // (green about the gills)
}
const PADS = [[7, 56, 5.6, 0.5], [90, 20, 5.2, 2.2], [13, 97, 5.6, 4], [88, 100, 6.8, 1.2]];   // lily pads by the banks: [x, y, size, turn]
function pond(c, W, H, u, P, now) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6cc7e6'); g.addColorStop(1, '#3a9ccc'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = Math.max(1, 0.5 * u); c.lineCap = 'round';
  for (let k = 0; k < 9; k++) { const x = ((k * 37 + 11) % 90 + 5) * u, y = ((k * 53 + 17) % 100 + 6) * u, w = (4 + (k % 3) * 2) * u, s = REDUCED ? 0 : Math.sin(now / 900 + k) * u; c.beginPath(); c.moveTo(x - w + s, y); c.quadraticCurveTo(x + s, y - 1.2 * u, x + w + s, y); c.stroke(); }   // ripples
  for (const [x, y, s, t] of PADS) {
    c.fillStyle = '#4fae5d'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.2, 0.45 * u); c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x * u, y * u); c.arc(x * u, y * u, s * u, t, t + 5.6); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(22,18,16,.25)'; c.beginPath(); c.moveTo(x * u, y * u); c.lineTo((x + Math.cos(t + 2.8) * s * 0.8) * u, (y + Math.sin(t + 2.8) * s * 0.8) * u); c.stroke();
  }
}
// A pond at one moment: sim (a round as it stands), frac (how far into its next step), v its notes (the effects, the
// head's turn), now for what breathes.
function scene(c, W, H, P, sim, frac, v, now) {
  const u = W / HIP.W, Q = HIP.Q, by = sim.p, q = other(by), k = u / Q, br = HIP.ball * u, back = sim.end ? 0 : 1 - frac;
  pond(c, W, H, u, P, now);
  const T = sim.end && v && v.endAtMs != null ? sim.n + (now - v.endAtMs) * HIP.hz / 1000 : sim.n + (sim.end ? 0 : frac), ms = n => (T - n) * 1000 / HIP.hz;   // the round's clock, in steps, running on past its end for the last effects
  const hx = (sim.px + (sim.hx - sim.px) * (sim.end ? 1 : frac)) * k, hy = (sim.py + (sim.hy - sim.py) * (sim.end ? 1 : frac)) * k;
  let near = null, nd = Infinity;
  sim.balls.forEach((b, i) => {
    if (!b.on) return;
    const x = (b.x - b.vx * back) * k, y = (b.y - b.vy * back) * k;
    if (b.k === 0) { const d = Math.hypot(x - hx, y - hy); if (d < nd) { nd = d; near = [x, y]; } }
    ball(c, u, P, b.k === 0 ? by : q, x, y, br, b.k === 0, now, i);
    if (b.k === 1) { c.beginPath(); c.arc(x, y, br * 1.36, 0, 7); c.setLineDash([br * 0.42, br * 0.34]); c.strokeStyle = 'rgba(22,18,16,.6)'; c.lineWidth = Math.max(1.3, br * 0.14); c.stroke(); c.setLineDash([]); }
  });
  const st = v || { ang: -Math.PI / 2, gulpN: -999, biteN: -999, fx: [] }, moving = sim.hx !== sim.px || sim.hy !== sim.py;
  let want = st.ang;
  if (near && nd < 26 * u) want = Math.atan2(near[1] - hy, near[0] - hx); else if (moving) want = Math.atan2(sim.hy - sim.py, sim.hx - sim.px);
  let da = want - st.ang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  st.ang += da * (REDUCED ? 1 : 0.22);
  const gulp = ms(st.gulpN) < HIPV.gulp ? Math.max(0, ms(st.gulpN)) / HIPV.gulp : 0, sick = ms(st.biteN) < 900 || sim.stun > 0 || sim.end === 'bite';
  const reach = sim.R * k, open = sim.end === 'won' ? 0.5 + 0.3 * Math.sin(now / 120) : sick ? 0.55 : gulp ? 0 : near ? Math.max(0, Math.min(1, 1 - (nd - reach) / (HIPV.near * u))) : 0;
  if (moving && !sim.end) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = Math.max(1, 0.5 * u); for (const w of [1, 2]) { c.beginPath(); c.arc(hx - Math.cos(st.ang) * (11 + w * 4) * u, hy - Math.sin(st.ang) * (11 + w * 4) * u, (2.5 + w * 1.6) * u, st.ang + 1.9, st.ang + 4.4); c.stroke(); } }   // its wake
  c.save(); c.translate(hx, hy); c.rotate(st.ang); c.fillStyle = 'rgba(8,40,70,.22)'; c.beginPath(); c.ellipse(-1.4 * sim.c.mouth * u, 0.5 * u, 2.6 * sim.c.mouth * u, 1.3 * sim.c.mouth * u, 0, 0, 7); c.fill();
  hippo(c, P, by === 'O' ? P.O : P.X, sim.c.mouth * u * 1.15, open, gulp, sick, now, moving && !sim.end); c.restore();
  if (sim.stun > 0) { c.fillStyle = '#fff'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1, 0.4 * u); for (let s = 0; s < 3; s++) { const an = now / 160 + s * 2.09; star(c, hx + Math.cos(an) * 6.5 * u, hy - 1 * u + Math.sin(an) * 3 * u, 1.9 * u, an); c.fill(); c.stroke(); } }
  for (const f of st.fx) {                                           // what has just happened: a splash and a +1 for a meal, a word for a wrong bite, a pop for a ball spat out
    const t = ms(f.n); if (t < 0 || t > HIPV.word) continue;
    const x = f.x * k, y = f.y * k, e = t / HIPV.splash, col = (f.k === 0 ? by : q) === 'O' ? P.O : P.X;
    if (f.kind === 'eat') {
      if (e < 1) { c.strokeStyle = `rgba(255,255,255,${(0.9 * (1 - e)).toFixed(2)})`; c.lineWidth = Math.max(1.5, 0.7 * u * (1 - e)); c.beginPath(); c.arc(x, y, (3 + e * 9) * u, 0, 7); c.stroke(); c.fillStyle = `rgba(255,255,255,${(0.9 * (1 - e)).toFixed(2)})`; for (let s = 0; s < 6; s++) { const an = s * 1.05 + f.n; c.beginPath(); c.arc(x + Math.cos(an) * (4 + e * 9) * u, y + Math.sin(an) * (4 + e * 9) * u - Math.sin(e * Math.PI) * 2 * u, (1.1 - e * 0.6) * u, 0, 7); c.fill(); } }
      const g = t / HIPV.word; c.font = `400 ${Math.round(6.6 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.5 * u; c.strokeStyle = P.ink; c.fillStyle = col; c.globalAlpha = Math.max(0, 1 - g * g); c.strokeText('+1', x, y - (6 + g * 9) * u); c.fillText('+1', x, y - (6 + g * 9) * u); c.globalAlpha = 1;
    } else if (f.kind === 'bite' && sim.end !== 'bite') burst(c, u, Math.max(17 * u, Math.min(W - 17 * u, x)), Math.max(12 * u, y - 9 * u), REDUCED ? 0.4 : t / HIPV.word, '#fff', P, 'YUCK!');
    else if (f.kind === 'spit' && e < 1) { c.strokeStyle = `rgba(255,255,255,${(0.8 * (1 - e)).toFixed(2)})`; c.lineWidth = Math.max(1.5, 0.6 * u); c.beginPath(); c.arc(hx, hy, (5 + e * 8) * u, 0, 7); c.stroke(); }
  }
  if (sim.end && v && v.endN != null && sim.end !== 'stop') {        // how it ended, over the hippo
    const e = Math.min(1, (v.endAtMs != null ? now - v.endAtMs : 0) / 650);
    burst(c, u, Math.max(20 * u, Math.min(W - 20 * u, hx)), Math.max(13 * u, hy - 17 * u), REDUCED ? 0.4 : e * 0.74, sim.end === 'won' ? (by === 'O' ? P.O : P.X) : '#fff', P, sim.end === 'won' ? 'ALL GONE!' : sim.end === 'bite' ? 'YUCK!' : 'TIME!');
  }
  c.font = `400 ${Math.round(7.4 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.6 * u; c.strokeStyle = P.ink; c.fillStyle = by === 'O' ? P.O : P.X;   // the count: eaten of all
  const txt = `${sim.ate}/${sim.c.balls}`; c.strokeText(txt, 3.4 * u, 9.4 * u); c.fillText(txt, 3.4 * u, 9.4 * u);
}
// Someone else's round, ready to play from its inputs.
function repOf(f) {
  if (reps.has(f)) return reps.get(f);
  const sq = shownSq(f.square), b = f.hp; let rep = null;
  if (sq && b && b.steps > 0) { const raw = hippoRaw(b), ms = hippoMs(b); rep = Object.assign(notes(), { p: b.by, mini0: hippoBefore(sq.mini, b), log: hippoUnlog(b.log, b.steps) || [], steps: b.steps, ms, speed: ms > 0 ? raw / ms : 1, end: b.end, sim: null, k: 0 }); }
  reps.set(f, rep); return rep;
}
function repTo(rep, T, now) {                                       // the replay stepped on to T seconds into the round
  if (!rep.sim || rep.sim.n > T * HIP.hz + 1) { Object.assign(rep, notes(), { sim: hippoStart(rep.mini0, rep.p), k: 0 }); }
  const want = Math.min(rep.steps, Math.floor(T * HIP.hz + 1e-6));
  while (rep.sim.n < want && !rep.sim.end) { let d = null; if (rep.k < rep.log.length && rep.log[rep.k][0] === rep.sim.n) d = rep.log[rep.k++][1]; tick(rep, d, false, false); }
  if (rep.sim.n >= rep.steps && !rep.sim.end) { rep.sim.end = rep.end === 'stop' ? 'time' : rep.end; rep.endN = rep.sim.n; }
  if (rep.sim.end && rep.endAtMs == null) rep.endAtMs = now;
}
export function hippoPre(f, zoom) { return f && f.hp && f.hp.steps > 0 && !f.timeout && !REDUCED && !isOwn(f, zoom) ? HIP.pre + hippoMs(f.hp) + (HIP.end[f.hp.end] || 0) : 0; }
const go = stage('canvas.hpcv', (c, W, H, now) => {
  round.tick(now);
  if (!src) return false;
  const P = runColours(), L = round.live && round.on(src.zoom) ? round.live : null;
  c.clearRect(0, 0, W, H);
  if (L) {                                                          // this phone's round
    const ms = now - L.t0; if (L.sim.end && L.endAtMs == null) L.endAtMs = now;
    scene(c, W, H, P, L.sim, ms * HIP.hz / 1000 - Math.floor(ms * HIP.hz / 1000), L, now);
    drawTimeBar(c, W, H, 1 - L.sim.n / L.sim.max, P);
    return true;
  }
  const a = src.a, pre = a ? hippoPre(a, src.zoom) : 0, start = a ? fxAt('move', a) : null;
  if (pre && start != null) {                                       // someone else's round, as it played
    const rep = repOf(a);
    if (rep) { const e = Math.max(0, now - start - HIP.pre), T = Math.min(e, rep.ms) * rep.speed / 1000; repTo(rep, T, now); scene(c, W, H, P, rep.sim, rep.sim.end ? 0 : T * HIP.hz - Math.floor(T * HIP.hz), rep, now); drawTimeBar(c, W, H, 1 - rep.sim.n / rep.sim.max, P); return e < pre + 1200; }
  }
  const O = outro && outro.sq === src.zoom && (a ? isOwn(a, src.zoom) : mineKey && src.mini.n[mineKey.p] === mineKey.try) ? outro : null;
  if (O) { scene(c, W, H, P, O.L.sim, 0, O.L, now); return now - (O.L.endAtMs || now) < 900; }   // this phone's own, just played: its last moment while it goes in and its result shows
  scene(c, W, H, P, hippoStart(src.mini, src.by), 0, null, now);    // at rest: the pond of the player on the move, as their next round will find it
  return false;
});
function words(l, c) {
  if (l.end === 'won') return 'All gone!';
  const ate = l.got ? `Ate ${l.got}` : 'Nothing eaten';
  return `${ate}${l.spat ? ` · spat ${l.spat}` : ''}${l.end === 'bite' ? ' · Yuck!' : l.bites ? ` · ${l.bites} wrong` : ''}`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = hippoCfg(mini), s = a && a.hp ? a.hp : null, o = { view, locked, turn }, on = round.on(state.zoom), own = !!s && isOwn(a, state.zoom), pre = s ? hippoPre(a, state.zoom) : 0;
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, by = s ? s.by : turn, mine = !view && !s && !locked && !d;
  const tal = p => ptsTally(p, o, c.balls, mini.ate[p], s && s.by === p ? s.from : null, pre + 150);
  const ok = l && (l.got > (l.spat || 0));
  const wait = !l && mini.final && !on ? `<b class="${mini.final.by}">${mini.final.by}</b> ate them all · one round to answer` : '';
  const line = s ? `<p ${lateAt('hpline ' + (ok ? 'ok' : 'no'), pre)} role="status">${words(s, c)}</p>` : `<p class="hpline${l && !on ? (ok ? ' ok' : ' no') : ''}">${l && !on ? words(l, c) : wait}</p>`;
  src = { mini, a: s ? a : null, by, mine, zoom: state.zoom };
  const btn = view ? '' : `<button class="big ${turn} hpbtn" data-act="hp-go"${mine && !on ? '' : ' disabled'}>${on ? 'Gobble!' : 'Go'}</button>`;
  go();
  if (own && typeof queueMicrotask === 'function' && !skipped.has(a)) queueMicrotask(() => { if (state.flash === a && fxAt('move', a) != null && !skipped.has(a)) { skipped.add(a); skipFlash(); } });   // this phone's own round: seen as it was played, so its result comes at once
  return `<div class="g-hp pc-${by}${on ? ' run' : ''}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="hpbox"><div class="hpfield${on ? ' live' : ''}"><canvas class="hpcv" aria-label="The pond: balls of both colours and the hippo"></canvas></div></div>${line}${btn}</div>`;
}
// The miniature: the pond with a hippo's head and a ball of each colour, over each player's balls eaten as a bar.
export function miniature(mini, final) {
  const c = hippoCfg(mini);
  const art = '<svg class="thp" viewBox="0 0 60 44" aria-hidden="true"><rect class="thpw" x="1" y="1" width="58" height="42" rx="9"/><path class="thpr" d="M7 9q4-2.500 8 0M42 37q4-2.500 8 0"/><ellipse class="thpb" cx="17" cy="27" rx="11" ry="8.500"/><circle class="thpb" cx="18.500" cy="19.200" r="2.300"/><circle class="thpb" cx="18.500" cy="34.800" r="2.300"/><ellipse class="thpb" cx="28" cy="27" rx="8.500" ry="7.500"/><ellipse class="thps" cx="34" cy="27" rx="6.200" ry="6.600"/><circle class="thpe" cx="27.500" cy="23.600" r="1.900"/><circle class="thpe" cx="27.500" cy="30.400" r="1.900"/><circle class="thpn" cx="37.300" cy="24.800" r=".9"/><circle class="thpn" cx="37.300" cy="29.200" r=".9"/><circle class="thpx" cx="48.500" cy="12" r="5"/><circle class="thpo" cx="50" cy="29.500" r="5"/></svg>';
  return thumbArt(art, barRows(mini.ate, c.balls), 'thpw2 col', `Hippo Gobble: X has eaten ${mini.ate.X}, O ${mini.ate.O} of ${c.balls} balls`);
}
export function moveText(f, who) { const s = f.hp; return !s ? `${who} played a round` : s.end === 'won' ? `${who} ate the last of their balls` : `${who} ate ${s.got}${s.end === 'bite' ? ', then bit the wrong colour' : ''}`; }
// Someone else's round, as it replays: each meal and wrong bite at its moment (from the inputs), its end, then the
// result. This phone's own sounded as it was played.
export function sounds(f, add, won, mini, last) {
  const s = f.hp; if (!s || isOwn(f, f.square)) return;
  const pre = hippoPre(f, f.square), rep = pre ? repOf(f) : null;
  if (rep) {
    const sim = hippoStart(rep.mini0, rep.p), at = n => HIP.pre + Math.round(n * 1000 / HIP.hz / rep.speed); let k = 0, n = 0, got = 0;
    add('go', 0);
    while (sim.n < rep.steps && !sim.end) {
      let d = null; if (k < rep.log.length && rep.log[k][0] === sim.n) d = rep.log[k++][1];
      hippoStep(sim, d);
      for (const [kind] of sim.ev) { if (n++ > 60) break; if (kind === 'eat') add('hpChomp', at(sim.n), 0.9 + Math.min(12, ++got) * 0.035); else add(kind === 'bite' ? 'hpYuck' : 'hpSpit', at(sim.n)); }
    }
    if (s.end === 'won') add('hpClear', HIP.pre + rep.ms);
  }
  add(s.got > (s.spat || 0) ? 'ding' : 'thud', pre + 250);
}
