// Hippo Gobble: the screen, the miniature, the move's words and sounds, and this phone's round.
// The field is a canvas: a pond seen from above with the mover's bank along the bottom. The food is discs in the
// players' colors with the drawn mark (the mover's own ringed in light: eat these; the other mark's ringed dark and
// dashed: leave them). The hippo is an original drawing in the mover's color and it never leaves its bank: its body
// sits in the mud, and a tap shoots its head straight out on its neck, jaws wide, to snap shut on everything right in
// front of it (the lane it eats flashes, so what was caught is plain); then it draws back. Food eaten is a gulp, a splash and a
// +1 (with the `gift` setting the other mark's too, a +1 in the other player's color); the other mark bitten is a YUCK! (its eyes crossed out, green about the gills) and the piece put back pops out
// of its mouth with a -1. A faint lane in front of it shows what a lunge takes: its head is as wide as the lane.
// This phone's round is live from Go (ui/round.js), stepped with the engine's own simulation (rules.js: fixed steps,
// each lunge logged at its step), so it goes in as its inputs and the server plays them through again: a tap anywhere
// on the game is only the moment the hippo lunges, always straight ahead.
// The tallies count live as a round plays, this phone's or a replay's: what the round has won so far is striped beyond the
// solid fill (the page's pending look, ui/progress.js) and turns solid as the round goes on the record (tallyTo).
// Someone else's round plays here from its inputs, step for step and twice as fast, then its result; the round this
// phone just played is not replayed to it.
import { HIP, hippoBefore, hippoCfg, hippoLog, hippoMouth, hippoMs, hippoRaw, hippoReady, hippoStart, hippoStep, hippoUnlog } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { REDUCED, app, state } from '../../ui/app.js';
import { shownSq } from '../../ui/chaos.js';
import { fxAt } from '../../ui/fx.js';
import { arcTally, gaugeBar, lateAt } from '../../ui/progress.js';
import { makeRound } from '../../ui/round.js';
import { drawTimeBar, runColors, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';
import { skipFlash } from '../../ui/turns.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is a round: played from its inputs, in the flash
export const HIPV = { gulp: 260, splash: 520, word: 700, snap: 300, early: 8 };   // ms: the gulp, a splash, a burst word, the bite's flash; early: a tap this many steps before the hippo is ready still counts
const other = p => (p === 'X' ? 'O' : 'X');
let src = null, hooked = false, mineKey = null, outro = null;   // mineKey: the round this phone just played { sq, p, try }; outro: its last moment, kept while its result shows
const reps = new WeakMap(), skipped = new WeakSet();
const isOwn = (a, zoom) => !!(a && a.hg && mineKey && mineKey.sq === zoom && a.hg.by === mineKey.p && a.hg.try === mineKey.try);
const notes = () => ({ fx: [], endN: null, endAtMs: null, gulpN: -999, biteN: -999 });
// One step of a round shown here (this phone's own, or a replay's), noting what it did for the drawing and, with
// `loud`, sounding it (buzzing too for this phone's own).
function tick(v, d, loud, own) {
  const sim = v.sim; hippoStep(sim, d);
  let ate = 0, yuck = 0;
  for (const [kind, i] of sim.ev) {
    const b = i >= 0 ? sim.balls[i] : null;
    if (kind === 'lunge') { if (loud) SND.play('hpLunge'); if (own) haptic('tap'); continue; }
    if (kind === 'miss') { v.fx.push({ kind: 'snap', x: 0, y: 0, n: sim.n, hit: false }); if (loud) SND.play('hpSnap'); continue; }
    if (kind !== 'bite' || !yuck) v.fx.push({ kind: kind === 'give' ? 'eat' : kind, x: b.x, y: b.y, n: sim.n, k: b.k });   // (one YUCK! a bite, however many of the other mark were in it)
    if (kind === 'eat') { v.gulpN = sim.n; if (!ate++) { v.fx.push({ kind: 'snap', x: 0, y: 0, n: sim.n, hit: true }); if (loud) SND.play('hpChomp', { rate: 0.9 + Math.min(12, sim.got) * 0.035 }); if (own) haptic('medium'); } }
    else if (kind === 'bite') { if (!yuck++) { v.biteN = sim.n; if (!ate) v.fx.push({ kind: 'snap', x: 0, y: 0, n: sim.n, hit: true }); if (loud) SND.play('hpYuck'); if (own) haptic('error'); } }
    else if (kind === 'spit' && loud) SND.play('hpSpit');
  }
  if (v.fx.length > 40) v.fx.splice(0, v.fx.length - 40);
  if (sim.end && v.endN == null) { v.endN = sim.n; if (sim.end === 'won') { if (loud) SND.play('hpClear'); if (own) haptic('success'); } else if (sim.end === 'gift') { if (loud) SND.play('buzz'); if (own) haptic('error'); } else if (sim.end === 'time' && loud) SND.play('thud'); }
}
const round = makeRound('hippo', {
  mine: () => !!src && src.mine,
  begin: (mini, p) => Object.assign(notes(), { sim: hippoStart(mini, p), pairs: [], pend: null, endAt: null, try: mini.n[p] }),
  step: (L, ms) => {
    const want = Math.floor(ms * HIP.hz / 1000);
    while (L.sim.n < want && !L.sim.end) {
      let d = null;
      if (L.pend != null) {                                         // a tap: a lunge when the hippo is ready (one made a moment early waits for it; earlier than that it is dropped)
        if (hippoReady(L.sim)) { d = L.pend; L.pend = null; L.pairs.push([L.sim.n, d]); } else if (L.sim.cool > HIPV.early) L.pend = null;
      }
      tick(L, d, true, true);
    }
    if (L.sim.end && L.endAt == null) L.endAt = ms;
    return !(L.sim.end && ms > L.endAt + (HIP.end[L.sim.end] || 500));
  },
  move: L => { mineKey = { sq: L.sq, p: L.p, try: L.try }; outro = { L, sq: L.sq }; return { log: hippoLog(L.pairs), steps: L.sim.n, end: L.sim.end || 'stop', got: L.sim.ate }; },
  go: () => go(),
});
function tap() { if (round.live) round.live.pend = 0; }              // a tap, wherever it was: only its moment counts
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  const on = e => !!round.live && state.screen === 'mini' && runInputAt(e.target) && e.target.closest && !!e.target.closest('.g-hgb');
  app.addEventListener('pointerdown', e => { if (!on(e)) return; ownPress(); tap(); e.preventDefault(); }, { passive: false });
  ['touchstart', 'touchmove'].forEach(ev => app.addEventListener(ev, e => { if (round.live && runInputAt(e.target) && e.target.closest && e.target.closest('.g-hgb') && e.cancelable) e.preventDefault(); }, { passive: false }));
}
export const hippoLive = () => round.live;                          // the round under way on this phone, if any (the browser checks play by it)
export const actions = { 'hgb-go': () => { if (!round.live) { ownPress(); SND.play('go'); round.start(); } } };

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
function burst(c, u, x, y, k, col, P, word) {
  c.save(); c.translate(x, y); c.rotate(-0.1); c.globalAlpha = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1; c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.5, u * 0.6); c.lineJoin = 'round';
  const s = 0.6 + 0.5 * Math.min(1, k * 5), len = Math.max(1, word.length / 5);
  c.beginPath(); for (let a = 0; a < 20; a++) { const rr = (a % 2 ? 7.4 : 12) * u * s, an = a * Math.PI / 10; c.lineTo(Math.cos(an) * rr * 1.3 * len, Math.sin(an) * rr * 0.8); } c.closePath(); c.fill(); c.stroke();
  c.font = `400 ${Math.round(7.6 * u * s)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.ink; c.fillText(word, 0, u * 0.5);
  c.restore();
}
function word(c, u, P, txt, x, y, col, alpha) {
  c.font = `400 ${Math.round(6.6 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.5 * u; c.strokeStyle = P.ink; c.fillStyle = col; c.globalAlpha = alpha; c.strokeText(txt, x, y); c.fillText(txt, x, y); c.globalAlpha = 1;
}
// The hippo's head from above, its mouth's middle at (0, 0), facing along +x: ears behind, eyes bulging at its sides
// and a broad snout with two nostril bumps. Its mouth opens forwards: the lower jaw slides out from under the snout,
// showing the dark of its mouth, its tongue and two tusks.
// r: the head's scale (px); open: 0 shut to 1 wide; gulp: 0..1 through a swallow; sick: the other mark just bitten.
function head(c, P, col, r, open, gulp, sick) {
  const lw = Math.max(1.8, r * 0.13), puff = gulp > 0 ? 1 + 0.2 * Math.sin(Math.PI * gulp) : 1, light = 'rgba(255,255,255,.34)';
  const el = (x, y, rx, ry, fill, line) => { c.beginPath(); c.ellipse(x * r, y * r, rx * r, ry * r, 0, 0, 7); if (fill) { c.fillStyle = fill; c.fill(); } if (line !== false) c.stroke(); };
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = lw;
  for (const s of [-1, 1]) { el(-1.25, s * 0.62, 0.32, 0.28, col); el(-1.25, s * 0.62, 0.14, 0.12, P.pink, false); }   // the ears
  if (open > 0.03) {                                                // the lower jaw, out from under the snout
    el(0.5 + 0.95 * open, 0, 0.7, 0.86, col);
    el(0.42 + 0.72 * open, 0, 0.2 + 0.5 * open, 0.68, '#7a1f2b');
    el(0.5 + 0.84 * open, 0, 0.08 + 0.26 * open, 0.38, '#ff7f96', false);
    if (open > 0.3) for (const s of [-1, 1]) { c.fillStyle = '#fff'; c.lineWidth = lw * 0.7; c.beginPath(); c.roundRect((0.8 + 0.95 * open) * r, (s * 0.48 - 0.12) * r, 0.26 * r, 0.24 * r, 0.06 * r); c.fill(); c.stroke(); c.lineWidth = lw; }   // its two tusks
  }
  el(-0.55, 0, 0.8, 0.76 * puff, col);                              // the head
  el(0.4, 0, 0.76, 0.9 * puff, col);                                // the snout, broader than the head
  c.fillStyle = col; c.beginPath(); c.rect(-0.45 * r, -0.62 * r, 0.6 * r, 1.24 * r); c.fill();   // (head and snout as one shape)
  el(0.46, 0, 0.52, 0.64, light, false);
  for (const s of [-1, 1]) { el(0.86, s * 0.4, 0.2, 0.2, col); el(0.9, s * 0.4, 0.07, 0.1, P.ink, false); }   // the nostrils' bumps
  for (const s of [-1, 1]) {                                        // the eyes, bulging at the head's sides
    const ex = -0.5, ey = s * 0.58;
    el(ex, ey, 0.28, 0.28, '#fff');
    if (sick) { c.lineWidth = lw * 0.8; c.beginPath(); c.moveTo((ex - 0.13) * r, (ey - 0.13) * r); c.lineTo((ex + 0.13) * r, (ey + 0.13) * r); c.moveTo((ex + 0.13) * r, (ey - 0.13) * r); c.lineTo((ex - 0.13) * r, (ey + 0.13) * r); c.stroke(); c.lineWidth = lw; }
    else el(ex + 0.1, ey, 0.12, 0.12, P.ink, false);
  }
  if (sick) el(0.1, 0, 0.95, 0.7, 'rgba(120,200,90,.3)', false);   // (green about the gills)
}
const PADS = [[7, 52, 5.6, 0.5], [91, 18, 5.2, 2.2], [9, 12, 4.4, 4], [93, 76, 5.4, 1.2]];   // lily pads by the banks: [x, y, size, turn]
function pond(c, W, H, u, P, now) {
  const F = HIP.floor * u, g = c.createLinearGradient(0, 0, 0, F); g.addColorStop(0, '#6cc7e6'); g.addColorStop(1, '#3a9ccc'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = Math.max(1, 0.5 * u); c.lineCap = 'round';
  for (let k = 0; k < 8; k++) { const x = ((k * 37 + 11) % 90 + 5) * u, y = ((k * 53 + 17) % 84 + 6) * u, w = (4 + (k % 3) * 2) * u, s = REDUCED ? 0 : Math.sin(now / 900 + k) * u; c.beginPath(); c.moveTo(x - w + s, y); c.quadraticCurveTo(x + s, y - 1.2 * u, x + w + s, y); c.stroke(); }   // ripples
  for (const [x, y, s, t] of PADS) {
    c.fillStyle = '#4fae5d'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.2, 0.45 * u); c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x * u, y * u); c.arc(x * u, y * u, s * u, t, t + 5.6); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(22,18,16,.25)'; c.beginPath(); c.moveTo(x * u, y * u); c.lineTo((x + Math.cos(t + 2.8) * s * 0.8) * u, (y + Math.sin(t + 2.8) * s * 0.8) * u); c.stroke();
  }
}
// The mover's bank along the bottom: mud with a wavy edge and reeds at its corners.
function bank(c, W, H, u, P) {
  const F = HIP.floor * u;
  c.fillStyle = '#b98f5c'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.6, 0.6 * u); c.lineJoin = 'round';
  c.beginPath(); c.moveTo(-2 * u, F + 1.5 * u); for (let x = 0; x <= 100; x += 10) c.quadraticCurveTo((x + 5) * u, F + (x % 20 ? -0.6 : 2.6) * u, (x + 10) * u, F + 1.5 * u); c.lineTo(W + 2 * u, H + 2 * u); c.lineTo(-2 * u, H + 2 * u); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgba(22,18,16,.12)'; for (const [x, y, r] of [[14, 104, 2.2], [27, 100.5, 1.3], [78, 103, 1.8], [90, 100, 1.2]]) { c.beginPath(); c.ellipse(x * u, y * u, r * 1.6 * u, r * 0.7 * u, 0, 0, 7); c.fill(); }
  for (const [x, lean] of [[5, -1], [9.5, 0.4], [91, -0.4], [95.5, 1]]) {   // reeds
    c.strokeStyle = P.ink; c.lineWidth = Math.max(3, 1.5 * u); c.lineCap = 'round'; c.beginPath(); c.moveTo(x * u, 109 * u); c.quadraticCurveTo((x + lean) * u, 100 * u, (x + lean * 2) * u, 91 * u); c.stroke();
    c.strokeStyle = '#4fae5d'; c.lineWidth = Math.max(1.4, 0.8 * u); c.stroke();
    c.fillStyle = '#8a5a34'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.2, 0.45 * u); c.beginPath(); c.ellipse((x + lean * 2) * u, 89.5 * u, 1.3 * u, 3 * u, lean * 0.12, 0, 7); c.fill(); c.stroke();
  }
}
// The lane a lunge takes, as a path: from the bank to as far as its jaws close, the far end rounded; grow: units wider all round.
function lanePath(c, u, sim, grow = 0) {
  const Z = sim.lane, Q = HIP.Q, x = (Z.x0 / Q - grow) * u, w = ((Z.x1 - Z.x0) / Q + 2 * grow) * u, y = (Z.y / Q - grow) * u, r = Math.min(w / 2, 9 * u);
  c.beginPath(); c.roundRect(x, y, w, (HIP.floor + 1) * u - y, [r, r, 0, 0]);
}
// A pond at one moment: sim (a round as it stands), frac (how far into its next step), v its notes (the effects), now
// for what breathes.
function scene(c, W, H, P, sim, frac, v, now) {
  const u = W / HIP.W, Q = HIP.Q, by = sim.p, q = other(by), k = u / Q, br = HIP.ball * u, back = sim.end ? 0 : 1 - frac, cfg = sim.c, col = by === 'O' ? P.O : P.X;
  pond(c, W, H, u, P, now);
  lanePath(c, u, sim); c.fillStyle = 'rgba(255,255,255,.17)'; c.fill(); c.setLineDash([0.1, 3.2 * u]); c.lineCap = 'round'; c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = Math.max(1.6, 0.9 * u); c.stroke(); c.setLineDash([]);   // what a lunge takes: right in front of the hippo
  bank(c, W, H, u, P);
  const T = sim.end && v && v.endAtMs != null ? sim.n + (now - v.endAtMs) * HIP.hz / 1000 : sim.n + (sim.end ? 0 : frac), ms = n => (T - n) * 1000 / HIP.hz;   // the round's clock, in steps, running on past its end for the last effects
  const px = HIP.px * u, py = HIP.py * u;
  for (const f of (v ? v.fx : [])) if (f.kind === 'snap') { const s = ms(f.n) / HIPV.snap; if (s >= 0 && s < 1) { c.strokeStyle = P.ink; c.globalAlpha = 1 - s; c.lineWidth = Math.max(4, 1.9 * u); lanePath(c, u, sim, 1.5 * (1 - Math.min(1, s * 3))); if (f.hit) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fill(); } c.stroke(); c.strokeStyle = f.hit ? '#fff' : 'rgba(255,255,255,.75)'; c.lineWidth = Math.max(2, 1.0 * u); c.stroke(); c.globalAlpha = 1; } }   // the bite's flash down its lane, under the food and the hippo
  sim.balls.forEach((b, i) => {
    if (!b.on) return;
    const x = (b.x - b.vx * back) * k, y = (b.y - b.vy * back) * k;
    ball(c, u, P, b.k === 0 ? by : q, x, y, br, b.k === 0, now, i);
    if (b.k === 1) { c.beginPath(); c.arc(x, y, br * 1.36, 0, 7); c.setLineDash([br * 0.42, br * 0.34]); c.strokeStyle = 'rgba(22,18,16,.6)'; c.lineWidth = Math.max(1.3, br * 0.14); c.stroke(); c.setLineDash([]); }
  });
  const st = v || { gulpN: -999, biteN: -999, fx: [] }, L = sim.L, t = L ? sim.n - L.n0 + (sim.end ? 0 : frac) : null, m = hippoMouth(sim, t);
  const hr = Math.max(6, Math.min(13, cfg.bite * 0.5)) * u;         // (its snout and jaws as wide as the lane it eats)
  const gulp = ms(st.gulpN) < HIPV.gulp ? Math.max(0, ms(st.gulpN)) / HIPV.gulp : 0, sick = ms(st.biteN) < 650;
  const ready = hippoReady(sim), open = sim.end === 'won' ? 0.5 + 0.3 * Math.sin(now / 120) : L ? (t < sim.out ? 0.35 + 0.65 * Math.min(1, t / (sim.out * 0.5)) : sick ? 0.5 : Math.max(0, 1 - (t - sim.out) / 3)) : sick ? 0.5 : ready ? 0.3 + (REDUCED ? 0 : 0.06 * Math.sin(now / 260)) : 0.06;
  const wide = Math.max(0, Math.min(1, open)), hx = px, hy = m[1] * k - HIP.lip * u + Math.max(1.18, 1.22 + 0.95 * wide) * hr;   // the tips of its jaws are what reaches the lane's far end
  // its body in the mud, its feet, then its neck out to its head
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.8, hr * 0.13);
  c.fillStyle = 'rgba(22,18,16,.16)'; c.beginPath(); c.ellipse(px, (HIP.py + 1) * u, 26 * u, 12 * u, 0, 0, 7); c.fill();
  c.fillStyle = col; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(px + s * 17 * u, (HIP.py - 6) * u, 4.2 * u, 3.2 * u, s * 0.5, 0, 7); c.fill(); c.stroke(); }
  c.beginPath(); c.ellipse(px, (HIP.py + 4) * u, 21 * u, 12.5 * u, 0, 0, 7); c.fill(); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(px - 10 * u, (HIP.py - 3) * u, 6.5 * u, 2.6 * u, -0.25, 0, 7); c.fill();
  const nx = hx, ny = hy + hr;
  c.strokeStyle = P.ink; c.lineWidth = hr * 0.95 + Math.max(3.6, hr * 0.26); c.beginPath(); c.moveTo(px, py - 2 * u); c.lineTo(nx, ny); c.stroke();
  c.strokeStyle = col; c.lineWidth = hr * 0.95; c.beginPath(); c.moveTo(px, py - 2 * u); c.lineTo(nx, ny); c.stroke();
  if (m[2] > 0.3) { c.strokeStyle = 'rgba(22,18,16,.22)'; c.lineWidth = Math.max(1.2, hr * 0.09); for (const f of [0.3, 0.5, 0.7]) { const wy = py - 2 * u + (ny - py + 2 * u) * f; c.beginPath(); c.moveTo(px - hr * 0.5, wy); c.lineTo(px + hr * 0.5, wy); c.stroke(); } }   // creases on the stretched neck
  c.save(); c.translate(hx, hy); c.rotate(-Math.PI / 2); head(c, P, col, hr, wide, gulp, sick); c.restore();
  for (const f of st.fx) {                                           // what has just happened: a splash and a +1 for a meal, a word for the other mark, a pop and a -1 for a piece put back
    const tt = ms(f.n); if (tt < 0 || tt > HIPV.word) continue;
    const x = f.x * k, y = f.y * k, e = tt / HIPV.splash, fc = (f.k === 0 ? by : q) === 'O' ? P.O : P.X;
    if (f.kind === 'eat') {
      if (e < 1) { c.fillStyle = `rgba(255,255,255,${(0.9 * (1 - e)).toFixed(2)})`; for (let s = 0; s < 6; s++) { const an = s * 1.05 + f.n; c.beginPath(); c.arc(x + Math.cos(an) * (4 + e * 9) * u, y + Math.sin(an) * (4 + e * 9) * u - Math.sin(e * Math.PI) * 2 * u, (1.1 - e * 0.6) * u, 0, 7); c.fill(); } }
      const g = tt / HIPV.word; word(c, u, P, '+1', f.k === 1 ? Math.min(W - 5 * u, x + 19 * u) : x, y - (5 + g * 9) * u, fc, Math.max(0, 1 - g * g));
    } else if (f.kind === 'bite') burst(c, u, Math.max(17 * u, Math.min(W - 17 * u, x)), Math.max(12 * u, y - 10 * u), REDUCED ? 0.4 : tt / HIPV.word, '#fff', P, 'YUCK!');
    else if (f.kind === 'spit') { if (e < 1) { c.strokeStyle = `rgba(255,255,255,${(0.8 * (1 - e)).toFixed(2)})`; c.lineWidth = Math.max(1.5, 0.6 * u); c.beginPath(); c.arc(x, y, (4 + e * 8) * u, 0, 7); c.stroke(); } const g = tt / HIPV.word; word(c, u, P, '-1', x, y + (7 + g * 6) * u, '#fff', Math.max(0, 1 - g * g)); }
  }
  if (sim.end && v && v.endN != null && sim.end !== 'stop') {        // how it ended, over the pond
    const e = Math.min(1, (v.endAtMs != null ? now - v.endAtMs : 0) / 650);
    burst(c, u, W / 2, 46 * u, REDUCED ? 0.4 : e * 0.74, sim.end === 'won' ? col : sim.end === 'gift' ? (q === 'O' ? P.O : P.X) : '#fff', P, sim.end === 'won' ? sim.c.goal < sim.c.balls ? 'GOT THEM!' : 'ALL GONE!' : sim.end === 'gift' ? 'OOPS!' : 'TIME!');
  }
}
// Someone else's round, ready to play from its inputs.
function repOf(f) {
  if (reps.has(f)) return reps.get(f);
  const sq = shownSq(f.square), was = f.drawn || (sq && sq.mini), b = f.hg; let rep = null;   // (a level answer has reset the square by now: the pond it was played in is the flash's)
  if (was && was.type === 'hippo' && was.ate && b && b.steps > 0) { const raw = hippoRaw(b), ms = hippoMs(b); rep = Object.assign(notes(), { p: b.by, mini0: hippoBefore(was, b), log: hippoUnlog(b.log, b.steps) || [], steps: b.steps, ms, speed: ms > 0 ? raw / ms : 1, end: b.end, sim: null, k: 0 }); }
  reps.set(f, rep); return rep;
}
function repTo(rep, T, now) {                                       // the replay stepped on to T seconds into the round
  if (!rep.sim || rep.sim.n > T * HIP.hz + 1) { Object.assign(rep, notes(), { sim: hippoStart(rep.mini0, rep.p), k: 0 }); }
  const want = Math.min(rep.steps, Math.floor(T * HIP.hz + 1e-6));
  while (rep.sim.n < want && !rep.sim.end) { let d = null; if (rep.k < rep.log.length && rep.log[rep.k][0] === rep.sim.n) d = rep.log[rep.k++][1]; tick(rep, d, false, false); }
  if (rep.sim.n >= rep.steps && !rep.sim.end) { rep.sim.end = rep.end === 'stop' ? 'time' : rep.end; rep.endN = rep.sim.n; }
  if (rep.sim.end && rep.endAtMs == null) rep.endAtMs = now;
}
export function hippoPre(f, zoom) { return f && f.hg && f.hg.steps > 0 && !f.timeout && !REDUCED && !isOwn(f, zoom) ? HIP.pre + hippoMs(f.hg) + (HIP.end[f.hg.end] || 0) : 0; }
// The tallies through a round: each player's solid fill up to `base` (what is on the record; less when banked pieces have
// gone back in the pond), the round's own pieces striped beyond it, and the number, written straight onto the page (the
// page is not redrawn while a round plays). done: the round is over, all of it solid.
const share = (n, goal) => (100 * Math.max(0, Math.min(1, n / Math.max(1, goal)))).toFixed(1) + '%';
export const hippoStripe = (base, now, goal) => `--pl:${share(Math.min(base, now), goal)};--pw:${share(Math.max(0, now - base), goal)}`;
const roundTal = (p, o, goal, base, now) => arcTally(p, o, `<span class="wtal hgbtal">${gaugeBar({ goal, now: Math.min(base, now) }).replace('</i></span>', `</i><u class="wpend" style="${hippoStripe(base, now, goal)}"></u></span>`)}<span class="npts"><b>${now}</b><small>/${goal}</small></span></span>`);
function tallyTo(sim, done) {
  if (typeof document === 'undefined' || !document.querySelector) return;
  for (const [p, base, n] of [[sim.p, sim.from, sim.ate], [other(sim.p), sim.theirs0, sim.theirs]]) {
    const el = document.querySelector(`.g-hgb .ctal.${p} .hgbtal`), k = `${n}:${done ? 1 : 0}`;
    if (!el || el.hgk === k) continue;
    el.hgk = k;
    const i = el.querySelector('.wbar i'), u = el.querySelector('.wbar u'), b = el.querySelector('.npts b'), solid = done ? n : Math.min(base, n);
    if (i) i.style.setProperty('--w1', share(solid, sim.c.goal));
    if (u) { u.style.setProperty('--pl', share(solid, sim.c.goal)); u.style.setProperty('--pw', share(n - solid, sim.c.goal)); }
    if (b && b.textContent !== String(n)) b.textContent = String(n);
  }
}
const outroOn = (a, zoom, mini) => (outro && outro.sq === zoom && (a ? isOwn(a, zoom) : mineKey && mini.n[mineKey.p] === mineKey.try) ? outro : null);   // this phone's round, just played: until its result has shown
const go = stage('canvas.hgbcv', (c, W, H, now) => {
  round.tick(now);
  if (!src) return false;
  const P = runColors(), L = round.live && round.on(src.zoom) ? round.live : null;
  c.clearRect(0, 0, W, H);
  if (L) {                                                          // this phone's round
    const ms = now - L.t0; if (L.sim.end && L.endAtMs == null) L.endAtMs = now;
    scene(c, W, H, P, L.sim, ms * HIP.hz / 1000 - Math.floor(ms * HIP.hz / 1000), L, now);
    drawTimeBar(c, W, H, 1 - L.sim.n / L.sim.max, P); tallyTo(L.sim);
    return true;
  }
  const a = src.a, pre = a ? hippoPre(a, src.zoom) : 0, start = a ? fxAt('move', a) : null;
  if (pre && start != null) {                                       // someone else's round, as it played
    const rep = repOf(a);
    if (rep) { const e = Math.max(0, now - start - HIP.pre), T = Math.min(e, rep.ms) * rep.speed / 1000; repTo(rep, T, now); scene(c, W, H, P, rep.sim, rep.sim.end ? 0 : T * HIP.hz - Math.floor(T * HIP.hz), rep, now); drawTimeBar(c, W, H, 1 - rep.sim.n / rep.sim.max, P); tallyTo(rep.sim, now - start >= pre); return e < pre + 1200; }
  }
  const O = outroOn(a, src.zoom, src.mini);
  if (O) { scene(c, W, H, P, O.L.sim, 0, O.L, now); return now - (O.L.endAtMs || now) < 900; }   // this phone's own, just played: its last moment while it goes in and its result shows
  scene(c, W, H, P, hippoStart(src.mini, src.by), 0, null, now);    // at rest: the pond of the player on the move, as their next round will find it
  return false;
});
function words(l, c) {
  if (l.end === 'won') return c.goal < c.balls ? `Got to ${c.goal}!` : 'All gone!';
  const net = l.to - l.from, gave = (l.oa || 0) - (l.ob || 0);
  if (l.end === 'gift') return 'You fed them their last one!';
  if (gave) return `${l.got ? `Ate ${l.got}` : 'None eaten'} · gave ${gave}${l.spat ? ` · ${l.spat} put back` : ''}`;
  return `${l.got ? `Ate ${l.got}` : 'Nothing eaten'}${l.spat ? ` · ${l.spat} put back` : l.bites ? ` · ${l.bites} wrong` : ''}${l.spat && net !== l.got ? ` · ${net > 0 ? '+' : ''}${net}` : ''}`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = hippoCfg(mini), s = a && a.hg ? a.hg : null, o = { view, locked, turn }, on = round.on(state.zoom), own = !!s && isOwn(a, state.zoom), pre = s ? hippoPre(a, state.zoom) : 0;
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, by = s ? s.by : turn, mine = !view && !s && !locked && !d;
  const sent = !s && !on ? outroOn(null, state.zoom, mini) : null, sim = on ? round.live.sim : sent ? sent.L.sim : null, was = p => (!s ? null : s.by === p ? s.from : s.ob);   // sent: this phone's round is on its way to the record: its stripes stand until it lands
  const tal = p => {
    if (sim) return roundTal(p, o, c.goal, p === sim.p ? sim.from : sim.theirs0, p === sim.p ? sim.ate : sim.theirs);
    if (pre && repOf(a)) return roundTal(p, o, c.goal, was(p) == null ? mini.ate[p] : was(p), was(p) == null ? mini.ate[p] : was(p));   // a replay: counted on by the frame loop
    return ptsTally(p, o, c.goal, mini.ate[p], own ? null : was(p), 150);
  };
  const ok = l && l.to > l.from;
  const wait = !l && mini.final && !on ? `<b class="${mini.final.by}">${mini.final.by}</b> got there · one round to answer` : '';
  const line = s ? `<p ${lateAt('hgbline ' + (ok ? 'ok' : 'no'), pre)} role="status">${words(s, c)}</p>` : `<p class="hgbline${l && !on ? (ok ? ' ok' : ' no') : ''}">${l && !on ? words(l, c) : wait}</p>`;
  src = { mini, a: s ? a : null, by, mine, zoom: state.zoom };
  const btn = view ? '' : `<button class="big ${turn} hgbbtn" data-act="hgb-go"${on || (mine && !on) ? '' : ' disabled'}>${on ? 'Chomp!' : 'Go'}</button>`;
  go();
  if (own && typeof queueMicrotask === 'function' && !skipped.has(a)) queueMicrotask(() => { if (state.flash === a && fxAt('move', a) != null && !skipped.has(a)) { skipped.add(a); skipFlash(); } });   // this phone's own round: seen as it was played, so its result comes at once
  return `<div class="g-hgb pc-${by}${on ? ' run' : ''}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="hgbbox"><div class="hgbfield${on ? ' live' : ''}"><canvas class="hgbcv" aria-label="The pond: food of both marks, and the hippo at its bank"></canvas></div></div>${line}${btn}</div>`;
}
// The miniature: the pond with the hippo's head at its bank and a piece of each mark, over each player's pieces eaten as a bar.
export function miniature(mini, final) {
  const c = hippoCfg(mini);
  const art = '<svg class="thgb" viewBox="0 0 60 44" aria-hidden="true"><rect class="thgbw" x="1" y="1" width="58" height="42" rx="9"/><path class="thgbr" d="M7 9q4-2.500 8 0M44 22q4-2.500 8 0"/><path class="thgbm" d="M2 36q7-3 14 0t14 0 14 0 14 0v2a5 5 0 0 1-5 5h-46a5 5 0 0 1-5-5z"/><ellipse class="thgbb" cx="30" cy="41" rx="13" ry="6.500"/><circle class="thgbb" cx="23.800" cy="30.500" r="2.300"/><circle class="thgbb" cx="36.200" cy="30.500" r="2.300"/><ellipse class="thgbb" cx="30" cy="28.500" rx="7.500" ry="7"/><ellipse class="thgbs" cx="30" cy="21.500" rx="8.200" ry="6.400"/><circle class="thgbe" cx="25.800" cy="27.500" r="1.900"/><circle class="thgbe" cx="34.200" cy="27.500" r="1.900"/><circle class="thgbn" cx="27.300" cy="18.600" r=".9"/><circle class="thgbn" cx="32.700" cy="18.600" r=".9"/><circle class="thgbx" cx="12" cy="18" r="5"/><path class="thgbk" d="M10 16l4 4M14 16l-4 4"/><circle class="thgbo" cx="48.500" cy="11.500" r="5"/><circle class="thgbk" cx="48.500" cy="11.500" r="2"/></svg>';
  return thumbArt(art, barRows(mini.ate, c.goal), 'thgbw2 col', `Hippo Gobble: X has eaten ${mini.ate.X}, O ${mini.ate.O} of ${c.goal} pieces`);
}
export function moveText(f, who) { const s = f.hg; return !s ? `${who} played a round` : s.end === 'won' ? `${who} ate the last of their pieces` : s.end === 'gift' ? `${who} fed the other player their last piece` : `${who} ate ${s.got}${s.spat ? ` and had ${s.spat} put back` : ''}`; }
// Someone else's round, as it replays: each lunge, meal and wrong bite at its moment (from the inputs), its end, then
// the result. This phone's own sounded as it was played.
export function sounds(f, add, won, mini, last) {
  const s = f.hg; if (!s || isOwn(f, f.square)) return;
  const pre = hippoPre(f, f.square), rep = pre ? repOf(f) : null;
  if (rep) {
    const sim = hippoStart(rep.mini0, rep.p), at = n => HIP.pre + Math.round(n * 1000 / HIP.hz / rep.speed); let k = 0, n = 0, got = 0;
    add('go', 0);
    while (sim.n < rep.steps && !sim.end) {
      let d = null; if (k < rep.log.length && rep.log[k][0] === sim.n) d = rep.log[k++][1];
      hippoStep(sim, d);
      let ate = 0;
      let yuck = 0;
      for (const [kind] of sim.ev) { if (n++ > 70) break; if (kind === 'give') continue; if (kind === 'eat') { ++got; if (!ate++) add('hpChomp', at(sim.n), 0.9 + Math.min(12, got) * 0.035); } else if (kind === 'bite' && yuck++) continue; else add(kind === 'lunge' ? 'hpLunge' : kind === 'miss' ? 'hpSnap' : kind === 'bite' ? 'hpYuck' : 'hpSpit', at(sim.n)); }
    }
    if (s.end === 'won') add('hpClear', HIP.pre + rep.ms); else if (s.end === 'gift') add('buzz', HIP.pre + rep.ms);
  }
  add(s.to > s.from ? 'ding' : 'thud', pre + 250);
}
