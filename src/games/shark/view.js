// Shark Snack: the screen, the miniature, the move's words and sounds, and this phone's round.
// The field is a canvas: a patch of sea seen from above. The fish are little fish in their players' colors, each
// kind its own shape with the drawn mark on its side (X's are pointed with a forked tail, O's round with a fan tail;
// the mover's own ringed in light: eat these; the other color's ringed dark and dashed: keep away), nose first the
// way they swim. The shark is an original drawing: a grey torpedo with side fins, its back fin and tail in the
// mover's color, eyes at the sides of its head; it turns to the nearest fish of its own color and its jaw opens,
// teeth out, as that fish comes near; a fish eaten is a gulp, a splash and a +1; a wrong bite is a YUCK! (its eyes
// crossed out, stars round its head while stunned) and one of its own swims back out.
// This phone's round is live from Go (ui/round.js), stepped with the engine's own simulation (rules.js: fixed steps,
// the finger's place logged at its step), so it goes in as its inputs and the server plays them through again: drag
// anywhere on the game, or tap, and the shark swims there. Someone else's round plays here from its inputs, step for
// step and twice as fast, then its result; the round this phone just played is not replayed to it.
import { SHK, sharkBefore, sharkCell, sharkCfg, sharkLog, sharkMs, sharkRaw, sharkStart, sharkStep, sharkUnlog } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { REDUCED, app, state } from '../../ui/app.js';
import { shownSq } from '../../ui/chaos.js';
import { fxAt } from '../../ui/fx.js';
import { lateAt } from '../../ui/progress.js';
import { makeRound } from '../../ui/round.js';
import { drawTimeBar, runColors, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';
import { skipFlash } from '../../ui/turns.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is a round: played from its inputs, in the flash
export const SHKV = { gulp: 260, splash: 520, word: 700, near: 16 };   // ms: the gulp, a splash, a burst word; near: the mouth starts to open this far from a meal (units)
const other = p => (p === 'X' ? 'O' : 'X');
let src = null, hooked = false, ptr = null, mineKey = null, outro = null;   // mineKey: the round this phone just played { sq, p, try }; outro: its last moment, kept while its result shows
const reps = new WeakMap(), skipped = new WeakSet();
const isOwn = (a, zoom) => !!(a && a.sk && mineKey && mineKey.sq === zoom && a.sk.by === mineKey.p && a.sk.try === mineKey.try);
const notes = () => ({ fx: [], endN: null, endAtMs: null, ang: -Math.PI / 2, gulpN: -999, biteN: -999 });
// One step of a round shown here (this phone's own, or a replay's), noting what it did for the drawing and, with
// `loud`, sounding it (buzzing too for this phone's own).
function tick(v, d, loud, own) {
  const sim = v.sim; sharkStep(sim, d);
  for (const [kind, i] of sim.ev) {
    const b = sim.balls[i]; v.fx.push({ kind, x: b.x, y: b.y, n: sim.n, k: b.k });
    if (kind === 'eat') { v.gulpN = sim.n; if (loud) SND.play('skChomp', { rate: 0.9 + Math.min(12, sim.got) * 0.035 }); if (own) haptic('medium'); }
    else if (kind === 'bite') { v.biteN = sim.n; if (loud) SND.play('skYuck'); if (own) haptic('error'); }
    else if (loud) SND.play('skSpit');
  }
  if (v.fx.length > 30) v.fx.splice(0, v.fx.length - 30);
  if (sim.end && v.endN == null) { v.endN = sim.n; if (sim.end === 'won') { if (loud) SND.play('skClear'); if (own) haptic('success'); } else if (sim.end === 'time' && loud) SND.play('thud'); }
}
const round = makeRound('shark', {
  mine: () => !!src && src.mine,
  begin: (mini, p) => Object.assign(notes(), { sim: sharkStart(mini, p), pairs: [], pend: null, cur: null, endAt: null, try: mini.n[p] }),
  step: (L, ms) => {
    const want = Math.floor(ms * SHK.hz / 1000);
    while (L.sim.n < want && !L.sim.end) {
      let d = null;
      if (L.pend != null && L.pend !== L.cur && L.sim.n % SHK.every === 0) { d = L.cur = L.pend; L.pairs.push([L.sim.n, d]); }   // (the finger's place, as it changes: at most every SHK.every steps)
      tick(L, d, true, true);
    }
    if (L.sim.end && L.endAt == null) L.endAt = ms;
    return !(L.sim.end && ms > L.endAt + (SHK.end[L.sim.end] || 500));
  },
  move: L => { mineKey = { sq: L.sq, p: L.p, try: L.try }; outro = { L, sq: L.sq }; return { log: sharkLog(L.pairs), steps: L.sim.n, end: L.sim.end || 'stop', got: L.sim.ate }; },
  go: () => go(),
});
function place(e) {                                                 // the finger's place in the sea
  const L = round.live, cv = app && app.querySelector ? app.querySelector('canvas.shkcv') : null;
  if (!L || !cv) return;
  const b = cv.getBoundingClientRect(); if (b.width < 2) return;
  L.pend = sharkCell((e.clientX - b.left) / b.width * SHK.W, (e.clientY - b.top) / b.height * SHK.H);
}
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  const on = e => !!round.live && state.screen === 'mini' && runInputAt(e.target) && e.target.closest && !!e.target.closest('.g-shk');
  app.addEventListener('pointerdown', e => { if (!on(e)) return; ownPress(); ptr = e.pointerId; place(e); e.preventDefault(); }, { passive: false });
  app.addEventListener('pointermove', e => { if (ptr === e.pointerId && round.live) place(e); });
  const up = e => { if (ptr === e.pointerId) ptr = null; };
  app.addEventListener('pointerup', up); app.addEventListener('pointercancel', up);
  ['touchstart', 'touchmove'].forEach(ev => app.addEventListener(ev, e => { if (round.live && runInputAt(e.target) && e.target.closest && e.target.closest('.g-shk') && e.cancelable) e.preventDefault(); }, { passive: false }));
}
export const sharkLive = () => round.live;                          // the round under way on this phone, if any (the browser checks steer by it)
export const actions = { 'shk-go': () => { ownPress(); if (!round.live) { SND.play('go'); round.start(); } } };

// ---- the drawing (u: a sea unit in pixels) ----
function mark(c, p, x, y, r, w, ink) {
  c.lineCap = 'round';
  for (const [col, lw] of [[ink, w * 2.1], ['#fff', w]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); if (p === 'X') { c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); } else c.arc(x, y, r * 1.1, 0, 7); c.stroke(); }
}
// A little fish at (x, y), nose along `ang`: X's is pointed with a forked tail, O's round with a fan tail (so the
// color is never the only cue); its mark upright on its side; its tail beats.
function fish(c, u, P, who, x, y, r, own, now, i, ang) {
  const tw = REDUCED ? 0 : Math.sin(now / 95 + i * 1.7) * 0.3, lw = Math.max(1.5, r * 0.2);
  c.fillStyle = 'rgba(6,30,60,.26)'; c.beginPath(); c.ellipse(x + r * 0.18, y + r * 0.32, r * 1.1, r * 0.8, ang, 0, 7); c.fill();
  c.save(); c.translate(x, y); c.rotate(ang); c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw; c.fillStyle = who === 'O' ? P.O : P.X;
  if (who === 'X') {
    c.beginPath(); c.moveTo(-0.75 * r, 0); c.lineTo(-1.75 * r, (-0.85 + tw) * r); c.lineTo(-1.3 * r, tw * r); c.lineTo(-1.75 * r, (0.85 + tw) * r); c.closePath(); c.fill(); c.stroke();   // a forked tail
    c.beginPath(); c.moveTo(1.3 * r, 0); c.quadraticCurveTo(0.2 * r, -1.05 * r, -0.95 * r, 0); c.quadraticCurveTo(0.2 * r, 1.05 * r, 1.3 * r, 0); c.closePath(); c.fill(); c.stroke();        // a pointed body
  } else {
    c.beginPath(); c.moveTo(-0.6 * r, 0); c.lineTo(-1.65 * r, (-0.62 + tw) * r); c.quadraticCurveTo(-1.35 * r, tw * r, -1.65 * r, (0.62 + tw) * r); c.closePath(); c.fill(); c.stroke();   // a fan tail
    c.beginPath(); c.ellipse(0.12 * r, 0, 0.98 * r, 0.9 * r, 0, 0, 7); c.fill(); c.stroke();                                                                                            // a round body
  }
  c.fillStyle = '#fff'; c.beginPath(); c.arc(0.72 * r, -0.2 * r, 0.2 * r, 0, 7); c.fill(); c.fillStyle = P.ink; c.beginPath(); c.arc(0.78 * r, -0.2 * r, 0.1 * r, 0, 7); c.fill();   // its eye
  c.restore();
  mark(c, who, x - Math.cos(ang) * r * 0.05, y - Math.sin(ang) * r * 0.05, r * 0.3, Math.max(1.1, r * 0.15), P.ink);
  if (own) { c.beginPath(); c.arc(x, y, r * (1.62 + 0.05 * Math.sin(now / 200 + i)), 0, 7); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = Math.max(1.5, r * 0.16); c.stroke(); }
}
function star(c, x, y, r, rot) { c.beginPath(); for (let a = 0; a < 10; a++) { const rr = a % 2 ? r * 0.45 : r, an = rot + a * Math.PI / 5; c.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } c.closePath(); }
function burst(c, u, x, y, k, col, P, word) {
  c.save(); c.translate(x, y); c.rotate(-0.1); c.globalAlpha = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1; c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.5, u * 0.6); c.lineJoin = 'round';
  const s = 0.6 + 0.5 * Math.min(1, k * 5), len = Math.max(1, word.length / 5);
  c.beginPath(); for (let a = 0; a < 20; a++) { const rr = (a % 2 ? 7.4 : 12) * u * s, an = a * Math.PI / 10; c.lineTo(Math.cos(an) * rr * 1.3 * len, Math.sin(an) * rr * 0.8); } c.closePath(); c.fill(); c.stroke();
  c.font = `400 ${Math.round(7.6 * u * s)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.ink; c.fillText(word, 0, u * 0.5);
  c.restore();
}
// The shark from above, its mouth's middle at (0, 0), facing along +x: a grey torpedo with two side fins, its back
// fin and its tail in the mover's color (col), gills, and eyes at the sides of its head. Its mouth opens forwards:
// the lower jaw slides out from under the snout, showing the dark of its mouth and a row of teeth.
// r: the mouth's reach (px); open: 0 shut to 1 wide; gulp: 0..1 through a swallow; sick: a wrong bite just made;
// T: a clock for what moves (ms); swim: its tail beats.
const SHARK_GREY = '#8da1b5', SHARK_DARK = '#6f8499';
function shark(c, P, col, r, open, gulp, sick, T, swim) {
  const lw = Math.max(1.6, r * 0.13), puff = gulp > 0 ? 1 + 0.16 * Math.sin(Math.PI * gulp) : 1, sw = REDUCED ? 0 : Math.sin(T / (swim ? 85 : 320)) * (swim ? 0.34 : 0.12);
  const el = (x, y, rx, ry, fill, line) => { c.beginPath(); c.ellipse(x * r, y * r, rx * r, ry * r, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (line !== false) c.stroke(); };
  const poly = (pts, fill) => { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x * r, y * r) : c.moveTo(x * r, y * r))); c.closePath(); c.fillStyle = fill; c.fill(); c.stroke(); };
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw;
  c.fillStyle = col; c.beginPath(); c.moveTo(-3.7 * r, 0); c.lineTo(-5.3 * r, (-1.25 + sw) * r); c.quadraticCurveTo(-4.5 * r, sw * r, -5.3 * r, (1.25 + sw) * r); c.closePath(); c.fill(); c.stroke();   // its tail, a crescent
  for (const s of [-1, 1]) poly([[-1.35, s * 0.8], [-2.75, s * 2.05], [-2.55, s * 0.85]], SHARK_DARK);   // the side fins
  if (open > 0.03) {                                                // the lower jaw, out from under the snout
    el(0.3 + 0.75 * open, 0, 0.62, 0.78, SHARK_GREY);
    el(0.26 + 0.6 * open, 0, 0.2 + 0.4 * open, 0.6, '#7a1f2b');
    if (open > 0.25) { c.fillStyle = '#fff'; c.lineWidth = lw * 0.6; for (const ty of [-0.42, -0.14, 0.14, 0.42]) { const tx = 0.84 + 0.75 * open - Math.abs(ty) * 0.5; c.beginPath(); c.moveTo(tx * r, (ty - 0.13) * r); c.lineTo((tx - 0.3) * r, ty * r); c.lineTo(tx * r, (ty + 0.13) * r); c.closePath(); c.fill(); c.stroke(); } c.lineWidth = lw; }   // its teeth
  }
  c.fillStyle = SHARK_GREY; c.beginPath(); c.moveTo(1.0 * r, 0);   // the body: a pointed snout, widest behind the head, tapering to the tail
  c.bezierCurveTo(0.7 * r, -0.75 * puff * r, -0.6 * r, -1.2 * puff * r, -1.7 * r, -1.08 * r); c.quadraticCurveTo(-3.2 * r, -0.75 * r, -4.0 * r, (sw * 0.3) * r);
  c.quadraticCurveTo(-3.2 * r, 0.75 * r, -1.7 * r, 1.08 * r); c.bezierCurveTo(-0.6 * r, 1.2 * puff * r, 0.7 * r, 0.75 * puff * r, 1.0 * r, 0); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(-0.1 * r, -0.28 * r, 0.75 * r, 0.3 * r, -0.12, 0, 7); c.fill();
  c.lineWidth = lw * 0.75; for (const s of [-1, 1]) for (const gx of [-0.95, -1.25, -1.55]) { c.beginPath(); c.moveTo(gx * r, s * 0.62 * r); c.quadraticCurveTo((gx - 0.16) * r, s * 0.85 * r, gx * r, s * 1.0 * r); c.stroke(); }   // gills
  c.lineWidth = lw;
  c.fillStyle = col; c.beginPath(); c.moveTo(-1.5 * r, 0); c.quadraticCurveTo(-2.3 * r, -0.42 * r, -3.2 * r, 0); c.quadraticCurveTo(-2.3 * r, 0.42 * r, -1.5 * r, 0); c.closePath(); c.fill(); c.stroke();   // the back fin, from above
  for (const s of [-1, 1]) {                                        // the eyes, at the head's sides
    const ex = 0.0, ey = s * 0.7;
    el(ex, ey, 0.25, 0.25, '#fff');
    if (sick) { c.lineWidth = lw * 0.8; c.beginPath(); c.moveTo((ex - 0.12) * r, (ey - 0.12) * r); c.lineTo((ex + 0.12) * r, (ey + 0.12) * r); c.moveTo((ex + 0.12) * r, (ey - 0.12) * r); c.lineTo((ex - 0.12) * r, (ey + 0.12) * r); c.stroke(); c.lineWidth = lw; }
    else el(ex + 0.1, ey, 0.11, 0.11, P.ink, false);
  }
  for (const s of [-1, 1]) el(0.72, s * 0.16, 0.05, 0.07, P.ink, false);   // nostrils
  if (sick) el(-0.2, 0, 1.0, 0.8, 'rgba(110,190,80,.4)', false);    // (green about the gills)
}
const ROCKS = [[8, 58, 5.2, 0.5], [91, 22, 4.8, 2.2], [13, 99, 5.4, 4], [89, 101, 6.2, 1.2]];   // rocks with weed by the edges: [x, y, size, phase]
function sea(c, W, H, u, P, now) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#4fb4dc'); g.addColorStop(1, '#2a79b8'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,255,255,.2)'; c.lineWidth = Math.max(1, 0.5 * u); c.lineCap = 'round';
  for (let k = 0; k < 9; k++) { const x = ((k * 37 + 11) % 90 + 5) * u, y = ((k * 53 + 17) % 100 + 6) * u, w = (4 + (k % 3) * 2) * u, s = REDUCED ? 0 : Math.sin(now / 900 + k) * u; c.beginPath(); c.moveTo(x - w + s, y); c.quadraticCurveTo(x + s, y - 1.2 * u, x + w + s, y); c.stroke(); }   // ripples
  c.fillStyle = 'rgba(255,255,255,.3)'; for (let k = 0; k < 6; k++) { const bx = ((k * 29 + 20) % 84 + 8) * u, by = (((k * 41 + 9) % 100) + 110 - ((REDUCED ? 0 : now / 60) + k * 31) % 110) % 110 * u; c.beginPath(); c.arc(bx, by, (0.7 + (k % 3) * 0.35) * u, 0, 7); c.fill(); }   // bubbles
  for (const [x, y, s, t] of ROCKS) {
    c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink;
    for (const d of [-0.55, 0.1, 0.6]) { const wv = REDUCED ? 0 : Math.sin(now / 700 + t + d * 3) * 0.5; c.lineWidth = Math.max(3, 1.5 * u); c.strokeStyle = P.ink; c.beginPath(); c.moveTo((x + d * s) * u, y * u); c.quadraticCurveTo((x + d * s + wv) * u, (y - s * 0.9) * u, (x + d * s - wv) * u, (y - s * 1.7) * u); c.stroke(); c.lineWidth = Math.max(1.4, 0.8 * u); c.strokeStyle = '#59c06b'; c.stroke(); }
    c.strokeStyle = P.ink; c.lineWidth = Math.max(1.2, 0.45 * u); c.fillStyle = '#8f96a6'; c.beginPath(); c.ellipse(x * u, y * u, s * u, s * 0.62 * u, 0, 0, 7); c.fill(); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.28)'; c.beginPath(); c.ellipse((x - s * 0.3) * u, (y - s * 0.2) * u, s * 0.4 * u, s * 0.16 * u, -0.3, 0, 7); c.fill();
  }
}
// A sea at one moment: sim (a round as it stands), frac (how far into its next step), v its notes (the effects, the
// head's turn), now for what breathes.
function scene(c, W, H, P, sim, frac, v, now) {
  const u = W / SHK.W, Q = SHK.Q, by = sim.p, q = other(by), k = u / Q, br = SHK.ball * u, back = sim.end ? 0 : 1 - frac;
  sea(c, W, H, u, P, now);
  const T = sim.end && v && v.endAtMs != null ? sim.n + (now - v.endAtMs) * SHK.hz / 1000 : sim.n + (sim.end ? 0 : frac), ms = n => (T - n) * 1000 / SHK.hz;   // the round's clock, in steps, running on past its end for the last effects
  const hx = (sim.px + (sim.hx - sim.px) * (sim.end ? 1 : frac)) * k, hy = (sim.py + (sim.hy - sim.py) * (sim.end ? 1 : frac)) * k;
  let near = null, nd = Infinity;
  sim.balls.forEach((b, i) => {
    if (!b.on) return;
    const x = (b.x - b.vx * back) * k, y = (b.y - b.vy * back) * k;
    if (b.k === 0) { const d = Math.hypot(x - hx, y - hy); if (d < nd) { nd = d; near = [x, y]; } }
    fish(c, u, P, b.k === 0 ? by : q, x, y, br * 0.82, b.k === 0, now, i, Math.atan2(b.vy, b.vx));
    if (b.k === 1) { c.beginPath(); c.arc(x, y, br * 1.36, 0, 7); c.setLineDash([br * 0.42, br * 0.34]); c.strokeStyle = 'rgba(22,18,16,.6)'; c.lineWidth = Math.max(1.3, br * 0.14); c.stroke(); c.setLineDash([]); }
  });
  const st = v || { ang: -Math.PI / 2, gulpN: -999, biteN: -999, fx: [] }, moving = sim.hx !== sim.px || sim.hy !== sim.py;
  let want = st.ang;
  if (near && nd < 26 * u) want = Math.atan2(near[1] - hy, near[0] - hx); else if (moving) want = Math.atan2(sim.hy - sim.py, sim.hx - sim.px);
  let da = want - st.ang; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  st.ang += da * (REDUCED ? 1 : 0.22);
  const gulp = ms(st.gulpN) < SHKV.gulp ? Math.max(0, ms(st.gulpN)) / SHKV.gulp : 0, sick = ms(st.biteN) < 700 || sim.stun > 0;
  const reach = sim.R * k, open = sim.end === 'won' ? 0.5 + 0.3 * Math.sin(now / 120) : sick ? 0.55 : gulp ? 0 : near ? Math.max(0, Math.min(1, 1 - (nd - reach) / (SHKV.near * u))) : 0;
  if (moving && !sim.end) { c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = Math.max(1, 0.5 * u); for (const w of [1, 2]) { c.beginPath(); c.arc(hx - Math.cos(st.ang) * (11 + w * 4) * u, hy - Math.sin(st.ang) * (11 + w * 4) * u, (2.5 + w * 1.6) * u, st.ang + 1.9, st.ang + 4.4); c.stroke(); } }   // its wake
  c.save(); c.translate(hx, hy); c.rotate(st.ang); c.fillStyle = 'rgba(8,40,70,.22)'; c.beginPath(); c.ellipse(-1.9 * sim.c.mouth * u, 0.6 * u, 3.3 * sim.c.mouth * u, 1.3 * sim.c.mouth * u, 0, 0, 7); c.fill();
  shark(c, P, by === 'O' ? P.O : P.X, sim.c.mouth * u * 1.15, open, gulp, sick, now, moving && !sim.end); c.restore();
  if (sim.stun > 0) { c.fillStyle = '#fff'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1, 0.4 * u); for (let s = 0; s < 3; s++) { const an = now / 160 + s * 2.09; star(c, hx + Math.cos(an) * 6.5 * u, hy - 1 * u + Math.sin(an) * 3 * u, 1.9 * u, an); c.fill(); c.stroke(); } }
  for (const f of st.fx) {                                           // what has just happened: a splash and a +1 for a meal, a word for a wrong bite, a pop for a ball spat out
    const t = ms(f.n); if (t < 0 || t > SHKV.word) continue;
    const x = f.x * k, y = f.y * k, e = t / SHKV.splash, col = (f.k === 0 ? by : q) === 'O' ? P.O : P.X;
    if (f.kind === 'eat') {
      if (e < 1) { c.strokeStyle = `rgba(255,255,255,${(0.9 * (1 - e)).toFixed(2)})`; c.lineWidth = Math.max(1.5, 0.7 * u * (1 - e)); c.beginPath(); c.arc(x, y, (3 + e * 9) * u, 0, 7); c.stroke(); c.fillStyle = `rgba(255,255,255,${(0.9 * (1 - e)).toFixed(2)})`; for (let s = 0; s < 6; s++) { const an = s * 1.05 + f.n; c.beginPath(); c.arc(x + Math.cos(an) * (4 + e * 9) * u, y + Math.sin(an) * (4 + e * 9) * u - Math.sin(e * Math.PI) * 2 * u, (1.1 - e * 0.6) * u, 0, 7); c.fill(); } }
      const g = t / SHKV.word; c.font = `400 ${Math.round(6.6 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.5 * u; c.strokeStyle = P.ink; c.fillStyle = col; c.globalAlpha = Math.max(0, 1 - g * g); c.strokeText('+1', x, y - (6 + g * 9) * u); c.fillText('+1', x, y - (6 + g * 9) * u); c.globalAlpha = 1;
    } else if (f.kind === 'bite') burst(c, u, Math.max(17 * u, Math.min(W - 17 * u, x)), Math.max(12 * u, y - 9 * u), REDUCED ? 0.4 : t / SHKV.word, '#fff', P, 'YUCK!');
    else if (f.kind === 'spit' && e < 1) { c.strokeStyle = `rgba(255,255,255,${(0.8 * (1 - e)).toFixed(2)})`; c.lineWidth = Math.max(1.5, 0.6 * u); c.beginPath(); c.arc(hx, hy, (5 + e * 8) * u, 0, 7); c.stroke(); }
  }
  if (sim.end && v && v.endN != null && sim.end !== 'stop') {        // how it ended, over the shark
    const e = Math.min(1, (v.endAtMs != null ? now - v.endAtMs : 0) / 650);
    burst(c, u, Math.max(20 * u, Math.min(W - 20 * u, hx)), Math.max(13 * u, hy - 17 * u), REDUCED ? 0.4 : e * 0.74, sim.end === 'won' ? (by === 'O' ? P.O : P.X) : '#fff', P, sim.end === 'won' ? 'ALL GONE!' : 'TIME!');
  }
  c.font = `400 ${Math.round(7.4 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.6 * u; c.strokeStyle = P.ink; c.fillStyle = by === 'O' ? P.O : P.X;   // the count: eaten of all
  const txt = `${sim.ate}/${sim.c.balls}`; c.strokeText(txt, 3.4 * u, 9.4 * u); c.fillText(txt, 3.4 * u, 9.4 * u);
}
// Someone else's round, ready to play from its inputs.
function repOf(f) {
  if (reps.has(f)) return reps.get(f);
  const sq = shownSq(f.square), was = f.drawn || (sq && sq.mini), b = f.sk; let rep = null;   // (a level answer has reset the square by now: the round was played in the flash's)
  if (was && was.type === 'shark' && b && b.steps > 0) { const raw = sharkRaw(b), ms = sharkMs(b); rep = Object.assign(notes(), { p: b.by, mini0: sharkBefore(was, b), log: sharkUnlog(b.log, b.steps) || [], steps: b.steps, ms, speed: ms > 0 ? raw / ms : 1, end: b.end, sim: null, k: 0 }); }
  reps.set(f, rep); return rep;
}
function repTo(rep, T, now) {                                       // the replay stepped on to T seconds into the round
  if (!rep.sim || rep.sim.n > T * SHK.hz + 1) { Object.assign(rep, notes(), { sim: sharkStart(rep.mini0, rep.p), k: 0 }); }
  const want = Math.min(rep.steps, Math.floor(T * SHK.hz + 1e-6));
  while (rep.sim.n < want && !rep.sim.end) { let d = null; if (rep.k < rep.log.length && rep.log[rep.k][0] === rep.sim.n) d = rep.log[rep.k++][1]; tick(rep, d, false, false); }
  if (rep.sim.n >= rep.steps && !rep.sim.end) { rep.sim.end = rep.end === 'stop' ? 'time' : rep.end; rep.endN = rep.sim.n; }
  if (rep.sim.end && rep.endAtMs == null) rep.endAtMs = now;
}
export function sharkPre(f, zoom) { return f && f.sk && f.sk.steps > 0 && !f.timeout && !REDUCED && !isOwn(f, zoom) ? SHK.pre + sharkMs(f.sk) + (SHK.end[f.sk.end] || 0) : 0; }
const go = stage('canvas.shkcv', (c, W, H, now) => {
  round.tick(now);
  if (!src) return false;
  const P = runColors(), L = round.live && round.on(src.zoom) ? round.live : null;
  c.clearRect(0, 0, W, H);
  if (L) {                                                          // this phone's round
    const ms = now - L.t0; if (L.sim.end && L.endAtMs == null) L.endAtMs = now;
    scene(c, W, H, P, L.sim, ms * SHK.hz / 1000 - Math.floor(ms * SHK.hz / 1000), L, now);
    drawTimeBar(c, W, H, 1 - L.sim.n / L.sim.max, P);
    return true;
  }
  const a = src.a, pre = a ? sharkPre(a, src.zoom) : 0, start = a ? fxAt('move', a) : null;
  if (pre && start != null) {                                       // someone else's round, as it played
    const rep = repOf(a);
    if (rep) { const e = Math.max(0, now - start - SHK.pre), T = Math.min(e, rep.ms) * rep.speed / 1000; repTo(rep, T, now); scene(c, W, H, P, rep.sim, rep.sim.end ? 0 : T * SHK.hz - Math.floor(T * SHK.hz), rep, now); drawTimeBar(c, W, H, 1 - rep.sim.n / rep.sim.max, P); return e < pre + 1200; }
  }
  const O = outro && outro.sq === src.zoom && (a ? isOwn(a, src.zoom) : mineKey && src.mini.n[mineKey.p] === mineKey.try) ? outro : null;
  if (O) { scene(c, W, H, P, O.L.sim, 0, O.L, now); return now - (O.L.endAtMs || now) < 900; }   // this phone's own, just played: its last moment while it goes in and its result shows
  scene(c, W, H, P, sharkStart(src.mini, src.by), 0, null, now);    // at rest: the sea of the player on the move, as their next round will find it
  return false;
});
function words(l, c) {
  if (l.end === 'won') return 'All gone!';
  const ate = l.got ? `Ate ${l.got}` : 'Nothing eaten';
  return `${ate}${l.spat ? ` · ${l.spat} got away` : l.bites ? ` · ${l.bites} wrong` : ''}`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = sharkCfg(mini), s = a && a.sk ? a.sk : null, o = { view, locked, turn }, on = round.on(state.zoom), own = !!s && isOwn(a, state.zoom), pre = s ? sharkPre(a, state.zoom) : 0;
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, by = s ? s.by : turn, mine = !view && !s && !locked && !d;
  const tal = p => ptsTally(p, o, c.balls, mini.ate[p], s && s.by === p ? s.from : null, pre + 150);
  const ok = l && (l.to > l.from);
  const wait = !l && mini.final && !on ? `<b class="${mini.final.by}">${mini.final.by}</b> ate them all · one round to answer` : '';
  const line = s ? `<p ${lateAt('shkline ' + (ok ? 'ok' : 'no'), pre)} role="status">${words(s, c)}</p>` : `<p class="shkline${l && !on ? (ok ? ' ok' : ' no') : ''}">${l && !on ? words(l, c) : wait}</p>`;
  src = { mini, a: s ? a : null, by, mine, zoom: state.zoom };
  const btn = view ? '' : `<button class="big ${turn} shkbtn" data-act="shk-go"${mine && !on ? '' : ' disabled'}>${on ? 'Snack!' : 'Go'}</button>`;
  go();
  if (own && typeof queueMicrotask === 'function' && !skipped.has(a)) queueMicrotask(() => { if (state.flash === a && fxAt('move', a) != null && !skipped.has(a)) { skipped.add(a); skipFlash(); } });   // this phone's own round: seen as it was played, so its result comes at once
  return `<div class="g-shk pc-${by}${on ? ' run' : ''}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="shkbox"><div class="shkfield${on ? ' live' : ''}"><canvas class="shkcv" aria-label="The sea: fish of both colors and the shark"></canvas></div></div>${line}${btn}</div>`;
}
// The miniature: the sea with the shark and a little fish of each color, over each player's fish eaten as a bar.
export function miniature(mini, final) {
  const c = sharkCfg(mini);
  const art = '<svg class="tshk" viewBox="0 0 60 44" aria-hidden="true"><rect class="tshkw" x="1" y="1" width="58" height="42" rx="9"/><path class="tshkr" d="M7 9q4-2.500 8 0M40 38q4-2.500 8 0"/><path class="tshkf" d="M12 25l-8-7.500q2.500 7.500 0 15z"/><path class="tshkf" d="M22 18l4-8.500 5 8z"/><path class="tshkb" d="M10 25c6-7 16-9 25-6 3 1 5.500 3 7 6-2 3.500-5 5.500-9 6.500-8 2-17 0-23-6.500z"/><path class="tshkm" d="M41.500 26.500l-7 1.200 1.500 1.800 1.200-1.300 1.200 1 1.200-1.200z"/><circle class="tshke" cx="34.500" cy="22.300" r="1.700"/><circle class="tshkn" cx="35" cy="22.300" r=".8"/><path class="tshkg" d="M26.500 21.500v5M28.800 21v5.500"/><path class="tshkx" d="M54.500 11q-4-4.500-8 0l-3-2.500v5l3-2.500q4 4.500 8 0z"/><g class="tshko"><path d="M46 33l-3.500-2.800v5.600z"/><circle cx="50.500" cy="33" r="4.300"/></g></svg>';
  return thumbArt(art, barRows(mini.ate, c.balls), 'tshkw2 col', `Shark Snack: X has eaten ${mini.ate.X}, O ${mini.ate.O} of ${c.balls} fish`);
}
export function moveText(f, who) { const s = f.sk; return !s ? `${who} played a round` : s.end === 'won' ? `${who} ate the last of their fish` : `${who} ate ${s.got}${s.spat ? `, and ${s.spat} got away` : ''}`; }
// Someone else's round, as it replays: each meal and wrong bite at its moment (from the inputs), its end, then the
// result. This phone's own sounded as it was played.
export function sounds(f, add, won, mini, last) {
  const s = f.sk; if (!s || isOwn(f, f.square)) return;
  const pre = sharkPre(f, f.square), rep = pre ? repOf(f) : null;
  if (rep) {
    const sim = sharkStart(rep.mini0, rep.p), at = n => SHK.pre + Math.round(n * 1000 / SHK.hz / rep.speed); let k = 0, n = 0, got = 0;
    add('go', 0);
    while (sim.n < rep.steps && !sim.end) {
      let d = null; if (k < rep.log.length && rep.log[k][0] === sim.n) d = rep.log[k++][1];
      sharkStep(sim, d);
      for (const [kind] of sim.ev) { if (n++ > 60) break; if (kind === 'eat') add('skChomp', at(sim.n), 0.9 + Math.min(12, ++got) * 0.035); else add(kind === 'bite' ? 'skYuck' : 'skSpit', at(sim.n)); }
    }
    if (s.end === 'won') add('skClear', SHK.pre + rep.ms);
  }
  add(s.to > s.from ? 'ding' : 'thud', pre + 250);
}
