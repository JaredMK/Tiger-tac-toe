// Road Hop: the screen, the miniature, the move's words and sounds, and this phone's attempt.
// The field is a canvas, seen from above: the near kerb at the bottom, the lanes of the mover's own road, the far
// kerb at the top. Cars (never a player's color) run along their lanes; tokens lie on the road, each a disc in its
// owner's color with their drawn mark: the mover's own ringed in light (pick these up), the other player's ringed
// dark and dashed (never touch). The hopper is the mover's own disc: it hops a square at a time, in an arc with a
// shadow, the tokens it carries stacked on its back. This phone's attempt is live from Go (ui/round.js), stepped with
// the engine's own simulation (rules.js: fixed steps, each hop logged at its step), so it goes in as its inputs and the
// server plays them through again: the arrow buttons under the road (the default), or a swipe (Settings' Road Hop
// row: ui/hopctl.js), or the arrow keys. It ends on the far kerb (BANKED!), under a car (SPLAT!), on the other
// player's token (OOPS!) or out of time. Someone else's attempt plays here from its inputs, step for step, then its
// result; the attempt this phone just played is not replayed to it.
import { RH, rhBefore, rhCarX, rhCfg, rhLog, rhMs, rhRaw, rhStart, rhStep, rhUnlog } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { haptic } from '../../net/platform.js';
import { REDUCED, app, state } from '../../ui/app.js';
import { shownSq } from '../../ui/chaos.js';
import { fxAt } from '../../ui/fx.js';
import { swipeMove, swipeStart, swipeTap } from '../../ui/hopctl.js';
import { tune } from '../../core/tune.js';
// The controls are the admin's (December 2026: its TUNE `controls`, 'pad' the arrow buttons, the default, or 'swipe'), never the player's.
const hopMode = mini => tune(mini).controls === 'pad' ? 'pad' : 'swipe';   // tap and swipe unless the admin chose the buttons
import { arcTally, lateAt, pips } from '../../ui/progress.js';
import { makeRound } from '../../ui/round.js';
import { runColors, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';
import { skipFlash } from '../../ui/turns.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is an attempt: played from its inputs, in the flash
const other = p => (p === 'X' ? 'O' : 'X');
let src = null, hooked = false, ptr = null, mineKey = null, outro = null;   // mineKey: the attempt this phone just made { sq, p, try }; outro: its last moment, kept while its result shows
const reps = new WeakMap(), skipped = new WeakSet();
const isOwn = (a, zoom) => !!(a && a.rh && mineKey && mineKey.sq === zoom && a.rh.by === mineKey.p && a.rh.try === mineKey.try && !a.rh.auto);
// The crossing's clock, in a strip of its own over the road (December 2026: the thin bar on the road's top edge was missed,
// and a crossing read as untimed): before Go it says how long a crossing may take, from Go its bar drains and its seconds
// count down, amber from RHC.warn and red, the road's frame pulsing with it, from RHC.low. Written by the frame loop from
// the attempt's own steps (live and in replays), so it is always the rules' time.
const RHC = { warn: 5, low: 3 };
const secsLeft = sim => Math.max(0, Math.ceil((sim.max - sim.n) / RH.hz));
const clkLow = (sim, s) => (sim.end && sim.end !== 'time' ? 0 : s <= RHC.low ? 2 : s <= RHC.warn ? 1 : 0);
const clkFill = sim => Math.max(0, 1 - sim.n / sim.max).toFixed(3);
function clock(sim, secs) {                                        // sim: the attempt on show, null at rest
  const s = sim ? secsLeft(sim) : secs;
  return `<div class="rhclk${sim ? ' on' : ''}" data-low="${sim ? clkLow(sim, s) : 0}" style="--k:${sim ? clkFill(sim) : 1}" role="timer" aria-label="${secs} seconds to get across"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.500 2h5M12 2v3"/><circle cx="12" cy="13.500" r="8"/><path d="M12 9v4.500l3 2"/></svg><b class="rhcs">${s}</b><span class="rhcb"><i></i><span class="rhct">seconds to get across</span></span></div>`;
}
function paintClock(sim) {
  const el = app && app.querySelector ? app.querySelector('.rhclk') : null; if (!el || !el.style) return;
  const s = secsLeft(sim), low = String(clkLow(sim, s)), n = el.querySelector('.rhcs');
  el.classList.add('on'); el.style.setProperty('--k', clkFill(sim));
  if (el.dataset.low !== low) el.dataset.low = low;
  if (n && n.textContent !== String(s)) n.textContent = String(s);
}
// The last seconds tick, once each, on this phone's own attempt: a step higher each of the last three (as the turn's clock).
function clockTicks(L) {
  const s = secsLeft(L.sim); if (L.sim.end || s === L.sec) return;
  L.sec = s; if (s > RHC.warn || s < 1) return;
  if (s <= RHC.low) SND.play('tickLoud', { rate: [1, 1.26, 1.12, 1][s] }); else SND.play('tickSoft');
}
// One step of an attempt shown here (this phone's own, or a replay's), noting what it did for the drawing and, with
// `loud`, sounding it (buzzing too for this phone's own).
function tick(v, d, loud, own) {
  const sim = v.sim; rhStep(sim, d);
  if (sim.last === 'hop' || sim.last === 'pick') { if (loud) SND.play(sim.last === 'pick' ? 'rhPick' : 'rhHop', sim.last === 'pick' ? { rate: 1 + 0.12 * (sim.carry - 1) } : undefined); if (own) haptic(sim.last === 'pick' ? 'medium' : 'tap'); }
  if (sim.end && v.endN == null) { v.endN = sim.n; if (loud) SND.play(sim.end === 'home' ? 'rhHome' : sim.end === 'car' ? 'rhCrash' : sim.end === 'opp' ? 'buzz' : 'thud'); if (own) haptic(sim.end === 'home' ? 'success' : 'error'); }
}
const round = makeRound('roadhop', {
  mine: () => !!src && src.mine,
  begin: (mini, p) => ({ sim: rhStart(mini, p), pairs: [], queue: [], endN: null, endAt: null, try: mini.n[p] }),
  step: (L, ms) => {
    const want = Math.floor(ms * RH.hz / 1000);
    while (L.sim.n < want && !L.sim.end) {
      let d = null;
      if (L.queue.length && L.sim.want == null && L.sim.cool <= 1) { d = L.queue.shift(); L.pairs.push([L.sim.n, d]); }   // (a hop asked for goes in as the last one is done: up to two wait)
      tick(L, d, true, true);
    }
    clockTicks(L);
    if (L.sim.end && L.endAt == null) L.endAt = ms;
    return !(L.sim.end && ms > L.endAt + (RH.end[L.sim.end] || 500));
  },
  move: L => {
    if (L.sim.n === 0) tick(L, null, false, false);              // (at least one step: an attempt of none is no attempt)
    mineKey = { sq: L.sq, p: L.p, try: L.try }; outro = { L, sq: L.sq };
    return { log: rhLog(L.pairs), steps: L.sim.n, end: L.sim.end || 'stop', got: L.sim.carry };
  },
  go: () => go(),
});
const ask = d => { const L = round.live; if (!L || L.sim.end) return; if (L.queue.length < 2) L.queue.push(d); };
// This phone's hops. The arrow buttons (the admin's Controls: pad, the default): a hop on the press itself, one a press. A
// swipe anywhere on the game's screen, whichever is chosen (ui/hopctl.js: a hop as soon as the finger has gone 13 px
// in a clear direction, another without lifting only once it is armed again); with Swipe chosen, a short tap hops
// forward. The arrow keys too. Each asks for the same hop: the attempt's log never knows which.
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  const on = e => !!round.live && state.screen === 'mini' && runInputAt(e.target);
  app.addEventListener('pointerdown', e => {
    if (!on(e)) return;
    const pad = e.target.closest ? e.target.closest('[data-hop]') : null;
    ownPress(); e.preventDefault();
    if (pad) { ask(Number(pad.dataset.hop) & 3); return; }
    ptr = Object.assign(swipeStart(e.clientX, e.clientY, e.timeStamp), { id: e.pointerId });
  }, { passive: false });
  app.addEventListener('pointermove', e => {
    if (!ptr || ptr.id !== e.pointerId || !round.live) return;
    const d = swipeMove(ptr, e.clientX, e.clientY); if (d != null) ask(d);
  });
  app.addEventListener('pointerup', e => {
    const p0 = ptr; if (!p0 || p0.id !== e.pointerId) return; ptr = null;
    if (!round.live) return;
    const d = swipeMove(p0, e.clientX, e.clientY); if (d != null) { ask(d); return; }   // (a flick whose last movement came with the lift)
    if (src && hopMode(src.mini) === 'swipe' && swipeTap(p0, e.clientX, e.clientY, e.timeStamp - p0.t0)) ask(0);   // a tap: a hop forward
  });
  app.addEventListener('pointercancel', () => { ptr = null; });
  ['touchstart', 'touchmove'].forEach(ev => app.addEventListener(ev, e => { if (round.live && runInputAt(e.target) && e.cancelable) e.preventDefault(); }, { passive: false }));
  if (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') document.addEventListener('keydown', e => { const k = { ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 }[e.key]; if (k != null && round.live) { e.preventDefault(); ask(k); } });
}
export const rhLive = () => { const L = round.live; return L ? { x: L.sim.x, y: L.sim.y, n: L.sim.n, end: L.sim.end || null, asked: L.pairs.length + L.queue.length } : null; };   // this phone's attempt as it stands (the tests and the browser checks)
export const actions = { 'rh-go': () => { ownPress(); if (!round.live) { SND.play('go'); round.start(); } } };

const HOP_NAMES = ['forward', 'right', 'back', 'left'], HOP_ARROW = ['M4 15l8-8 8 8', 'M9 4l8 8-8 8', 'M4 9l8 8 8-8', 'M15 4 7 12l8 8'];
// ---- the drawing (u: a square in pixels; row 0 is the near kerb, at the bottom) ----
// The cars' colors are the page's tokens (never a player's red or yellow), the road and the grass mixes of them.
const cars = P => [P.cabinet, P.teal, P.purple, P.paper, P.stone, P.sea];
const mixHex = (a, b, t) => { const h = v => { let x = String(v).trim().replace('#', ''); if (x.length === 3) x = x.replace(/./g, '$&$&'); const n = parseInt(x, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }; const A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
function mark(c, p, x, y, r, w, ink) {
  c.lineCap = 'round';
  for (const [col, lw] of [[ink, w * 2.1], ['#fff8e8', w]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); if (p === 'X') { c.moveTo(x - r, y - r); c.lineTo(x + r, y + r); c.moveTo(x + r, y - r); c.lineTo(x - r, y + r); } else c.arc(x, y, r * 1.1, 0, 7); c.stroke(); }
}
function disc(c, P, p, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = p === 'O' ? P.O : P.X; c.fill(); c.lineWidth = Math.max(1.5, r * 0.16); c.strokeStyle = P.ink; c.stroke(); mark(c, p, x, y, r * 0.42, Math.max(1.2, r * 0.17), P.ink); }
function burst(c, u, x, y, k, col, P, word) {
  c.save(); c.translate(x, y); c.rotate(-0.1); c.globalAlpha = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1; c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.5, u * 0.05); c.lineJoin = 'round';
  const s = 0.6 + 0.5 * Math.min(1, k * 5);
  c.beginPath(); for (let a = 0; a < 20; a++) { const rr = (a % 2 ? 0.62 : 1) * u * s, an = a * Math.PI / 10; c.lineTo(Math.cos(an) * rr * 1.35, Math.sin(an) * rr * 0.8); } c.closePath(); c.fill(); c.stroke();
  c.font = `400 ${Math.round(u * 0.42 * s)}px 'Luckiest Guy', 'Bangers', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.ink; c.fillText(word, 0, u * 0.04);
  c.restore();
}
// A road at one moment: sim (an attempt as it stands), frac (how far into its next step, for the cars' and the hop's
// glide), v its notes (endN: the step it ended on), now for the lights that breathe.
function scene(c, W, H, P, sim, frac, v, now) {
  const rows = sim.c.lanes + 2, u = W / RH.cols, Y = r => (rows - 1 - r) * u, by = sim.p, t = sim.n + (sim.end ? 0 : frac);
  c.fillStyle = mixHex(P.green, P.paper, 0.25); c.fillRect(0, 0, W, H);                                                   // the kerbs: grass, with a paved edge to the road
  c.fillStyle = mixHex(P.cabinet, P.ink, 0.6); c.fillRect(0, Y(sim.c.lanes), W, sim.c.lanes * u);                        // the road
  c.fillStyle = P.stone; c.fillRect(0, Y(0) - u * 0.1, W, u * 0.1); c.fillRect(0, Y(sim.c.lanes), W, u * 0.1);
  c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = Math.max(1.5, u * 0.05); c.setLineDash([u * 0.32, u * 0.3]);
  for (let r = 2; r <= sim.c.lanes; r++) { c.beginPath(); c.moveTo(0, Y(r - 1)); c.lineTo(W, Y(r - 1)); c.stroke(); }
  c.setLineDash([]);
  for (let x = 0; x < RH.cols; x++) { c.fillStyle = x % 2 ? (by === 'O' ? P.O : P.X) : P.paper; c.fillRect(x * u, Y(sim.c.lanes + 1), u, u * 0.16); }   // the far kerb's edge: a banner in the mover's color
  c.fillStyle = P.ink; c.fillRect(0, Y(sim.c.lanes + 1) + u * 0.16, W, Math.max(1.5, u * 0.04));
  for (const tk of sim.tok) {                                                                        // the tokens on the road
    const x = (tk[1] + 0.5) * u, y = Y(tk[0]) + u * 0.5, own = tk[2] === by;
    if (own) { c.beginPath(); c.arc(x, y, u * (0.4 + 0.03 * Math.sin(now / 220 + tk[1])), 0, 7); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = Math.max(2, u * 0.07); c.stroke(); }
    else { c.beginPath(); c.arc(x, y, u * 0.41, 0, 7); c.setLineDash([u * 0.12, u * 0.1]); c.strokeStyle = P.ink; c.lineWidth = Math.max(2, u * 0.07); c.stroke(); c.setLineDash([]); }
    disc(c, P, tk[2], x, y, u * 0.29);
  }
  const f = sim.end ? 1 : Math.max(0, Math.min(1, (t - sim.hopAt) / (RH.hop * 0.8))), e = f < 1 ? 1 - (1 - f) * (1 - f) : 1;   // the hopper: gliding from its last square, up in an arc
  const hx = (sim.px + (sim.x - sim.px) * e + 0.5) * u, hy = Y(sim.py + (sim.y - sim.py) * e) + u * 0.5, lift = f < 1 ? Math.sin(Math.PI * f) * u * 0.3 : 0, dead = sim.end === 'car';
  const drawHopper = () => {
    c.fillStyle = 'rgba(10,12,24,.3)'; c.beginPath(); c.ellipse(hx, hy + u * 0.3, u * 0.3 * (1 - lift / u * 0.6), u * 0.12, 0, 0, 7); c.fill();
    c.save(); c.translate(hx, hy - lift); if (dead) c.scale(1.3, 0.55); else c.scale(1 + lift / u * 0.25, 1 + lift / u * 0.25);
    disc(c, P, by, 0, 0, u * 0.36);
    for (let k = 0; k < sim.carry && !dead; k++) disc(c, P, by, u * (0.24 - k * 0.2), -u * (0.36 + k * 0.02), u * 0.14);   // what it carries, on its back
    c.restore();
  };
  if (!dead) drawHopper();
  sim.lanes.forEach((lane, i) => {                                                                   // the cars
    const y = Y(i + 1) + u * 0.17, h = u * 0.66;
    lane.cars.forEach((car, k) => {
      const x = rhCarX(lane, car, t, sim.phase) / RH.Q * u, w = car.len / RH.Q * u;
      if (x > W || x + w < 0) return;
      c.fillStyle = 'rgba(10,12,24,.28)'; c.beginPath(); c.roundRect(x + u * 0.05, y + u * 0.09, w, h, u * 0.16); c.fill();
      c.fillStyle = cars(P)[(i * 2 + k) % 6]; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.5, u * 0.055); c.beginPath(); c.roundRect(x, y, w, h, u * 0.16); c.fill(); c.stroke();
      const front = lane.dir > 0 ? x + w : x, sgn = lane.dir > 0 ? -1 : 1;
      c.fillStyle = P.glass; c.beginPath(); c.roundRect(front + sgn * w * 0.42 - (sgn < 0 ? 0 : 0) - (sgn > 0 ? 0 : w * 0.2), y + h * 0.16, w * 0.2, h * 0.68, u * 0.05); c.fill(); c.stroke();   // the windscreen, towards its front
      c.fillStyle = P.paper; c.beginPath(); c.arc(front + sgn * u * 0.07, y + h * 0.24, u * 0.055, 0, 7); c.arc(front + sgn * u * 0.07, y + h * 0.76, u * 0.055, 0, 7); c.fill();
    });
  });
  if (dead) drawHopper();
  if (sim.end && v && v.endN != null) {                                                              // how it ended, where it ended
    const k = Math.min(1, ((v.endAtMs != null ? now - v.endAtMs : 0)) / 650), col = sim.end === 'home' ? (by === 'O' ? P.O : P.X) : sim.end === 'car' ? P.paper : sim.end === 'opp' ? P.paper : P.stone;
    burst(c, u, Math.max(u * 1.3, Math.min(W - u * 1.3, hx)), Math.max(u * 0.9, hy - u * 0.55), REDUCED ? 0.4 : k, col, P, sim.end === 'home' ? (sim.carry ? `+${sim.carry}!` : 'ACROSS') : sim.end === 'car' ? 'SPLAT!' : sim.end === 'opp' ? 'OOPS!' : 'TIME!');
  }
}
// Someone else's attempt, ready to play from its inputs.
function repOf(f) {
  if (reps.has(f)) return reps.get(f);
  const sq = shownSq(f.square), b = f.rh; let rep = null;
  if (sq && b && !b.auto) { const raw = rhRaw(b), ms = rhMs(b); rep = { p: b.by, mini0: rhBefore(sq.mini, b), log: rhUnlog(b.log, b.steps) || [], steps: b.steps, ms, speed: ms > 0 ? raw / ms : 1, end: b.end, sim: null, k: 0, endN: null, endAtMs: null }; }
  reps.set(f, rep); return rep;
}
function repTo(rep, T, now) {                                       // the replay stepped on to T seconds into the attempt
  if (!rep.sim || rep.sim.n > T * RH.hz + 1) { rep.sim = rhStart(rep.mini0, rep.p); rep.k = 0; rep.endN = null; rep.endAtMs = null; }
  const want = Math.min(rep.steps, Math.floor(T * RH.hz + 1e-6));
  while (rep.sim.n < want && !rep.sim.end) { let d = null; if (rep.k < rep.log.length && rep.log[rep.k][0] === rep.sim.n) d = rep.log[rep.k++][1]; tick(rep, d, false, false); }
  if (rep.sim.n >= rep.steps && !rep.sim.end) { rep.sim.end = rep.end === 'stop' ? 'time' : rep.end; rep.endN = rep.sim.n; }
  if (rep.sim.end && rep.endAtMs == null) rep.endAtMs = now;
}
export function rhPre(f, zoom) { return f && f.rh && !f.rh.auto && !f.timeout && !REDUCED && !isOwn(f, zoom) ? rhMs(f.rh) + (RH.end[f.rh.end] || 0) : 0; }
const go = stage('canvas.rhcv', (c, W, H, now) => {
  round.tick(now);
  if (!src) return false;
  const P = runColors(), L = round.live && round.on(src.zoom) ? round.live : null;
  c.clearRect(0, 0, W, H);
  if (L) {                                                          // this phone's attempt
    const ms = now - L.t0; if (L.sim.end && L.endAtMs == null) L.endAtMs = now;
    scene(c, W, H, P, L.sim, ms * RH.hz / 1000 - Math.floor(ms * RH.hz / 1000), L, now);
    paintClock(L.sim);
    return true;
  }
  const a = src.a, pre = a ? rhPre(a, src.zoom) : 0, start = a ? fxAt('move', a) : null;
  if (pre && start != null) {                                       // someone else's attempt, as it played
    const rep = repOf(a);
    if (rep) { const e = Math.max(0, now - start), T = Math.min(e, rep.ms) * rep.speed / 1000; repTo(rep, T, now); scene(c, W, H, P, rep.sim, rep.sim.end ? 0 : T * RH.hz - Math.floor(T * RH.hz), rep, now); paintClock(rep.sim); return e < pre + 1200; }
  }
  const O = outro && outro.sq === src.zoom && (a ? isOwn(a, src.zoom) : mineKey && src.mini.n[mineKey.p] === mineKey.try) ? outro : null;
  if (O) { scene(c, W, H, P, O.L.sim, 0, O.L, now); paintClock(O.L.sim); return now - (O.L.endAtMs || now) < 900; }   // this phone's own, just made: its last moment while it goes in and its result shows
  scene(c, W, H, P, rhStart(src.mini, src.by), 0, null, now);        // at rest: the road of the player on the move, as their next attempt will find it
  return false;
});
function words(l) {
  if (l.auto) return 'Out of time';
  if (l.end === 'home') return l.banked ? `Banked ${l.banked}!` : 'Across with nothing';
  const drop = l.got ? `: dropped ${l.got}` : '';
  return l.end === 'car' ? `Hit by a car${drop}` : l.end === 'opp' ? `Wrong token${drop}` : `Out of time${drop}`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = rhCfg(mini), s = a && a.rh ? a.rh : null, o = { view, locked, turn }, on = round.on(state.zoom), own = !!s && isOwn(a, state.zoom), pre = s ? rhPre(a, state.zoom) : 0;
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, by = s ? s.by : turn, mine = !view && !s && !locked && !d;
  const tal = p => arcTally(p, o, pips(p, mini.bank[p], c.target, !!(s && s.banked && s.by === p), pre + 150));
  const line = s ? `<p ${lateAt('rhline ' + (s.banked ? 'ok' : 'no'), pre)} role="status">${words(s)}</p>` : `<p class="rhline${l && !on ? (l.banked ? ' ok' : ' no') : ''}">${l && !on ? words(l) : ''}</p>`;
  src = { mini, a: s ? a : null, by, mine, zoom: state.zoom };
  const pad = hopMode(mini) !== 'swipe';
  const goBtn = `<button class="big ${turn} rhbtn" data-act="rh-go"${mine && !on ? '' : ' disabled'}>${on ? 'Hop!' : 'Go'}</button>`;
  // The controls' room, the same whether an attempt is on or not (nothing moves when Go goes): with the arrow buttons,
  // Go in the top row and, once the attempt is on, the four arrows in its place (up over left, down, right).
  const btn = view ? '' : !pad ? goBtn : `<div class="rhctl${on ? ' on' : ''}">${on ? [0, 3, 2, 1].map(k => `<button class="big ${turn} rhpad rh${'urdl'[k]}" data-hop="${k}" aria-label="Hop ${HOP_NAMES[k]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HOP_ARROW[k]}"/></svg></button>`).join('') : goBtn}</div>`;
  // The clock's strip, its room always kept: this phone's attempt as it stands (or as it just ended), else a crossing's whole time.
  const shown = on ? round.live.sim : own && outro && outro.sq === state.zoom ? outro.L.sim : null, clk = view ? '' : clock(shown, c.maxSecs);
  go();
  if (own && typeof queueMicrotask === 'function' && !skipped.has(a)) queueMicrotask(() => { if (state.flash === a && fxAt('move', a) != null && !skipped.has(a)) { skipped.add(a); skipFlash(); } });   // this phone's own attempt: seen as it was played, so its result comes at once
  return `<div class="g-rh pc-${by}${on ? ' run' : ''}"><div class="ctals${c.target > 5 ? ' two' : ''}">${tal('X')}${tal('O')}</div>${clk}<div class="rhbox"><div class="rhfield${on ? ' live' : ''}" style="--rows:${mini.lanes + 2}"><canvas class="rhcv" aria-label="The road: lanes of cars, tokens to pick up, the far side"></canvas></div></div>${line}${btn}</div>`;
}
// The miniature: a strip of road with a car, a token and the hopper setting out, over each player's tokens banked as pips.
export function miniature(mini, final) {
  const c = rhCfg(mini);
  const art = '<svg class="trh" viewBox="0 0 60 44" aria-hidden="true"><rect class="trhg" x="1" y="1" width="58" height="42" rx="4"/><rect class="trhr" x="1" y="9" width="58" height="24"/><path class="trhd" d="M4 21h8M18 21h8M32 21h8M46 21h8"/><rect class="trhc" x="30" y="11.500" width="20" height="7.500" rx="2.500"/><rect class="trhc b" x="8" y="23" width="18" height="7.500" rx="2.500"/><circle class="trht" cx="16" cy="15" r="3.400"/><circle class="trhh" cx="38" cy="38" r="4.200"/><path class="trha" d="M38 32v-6m-2.600 2.600L38 26l2.600 2.600"/></svg>';
  return thumbArt(art, pipRows(mini.bank, c.target), 'trhw col', `Road Hop: X ${mini.bank.X}, O ${mini.bank.O} of ${c.target} tokens banked`);
}
export function moveText(f, who) { const s = f.rh; return !s ? `${who} tried a crossing` : s.auto ? `${who} ran out of time` : s.end === 'home' ? `${who} crossed and banked ${s.banked}` : s.end === 'car' ? `${who} was hit by a car` : s.end === 'opp' ? `${who} touched the wrong token` : `${who} ran out of time`; }
// Someone else's attempt, as it replays: each hop and pick-up at its moment (from the inputs), its end, then the
// result. This phone's own sounded as it was played.
export function sounds(f, add, won, mini, last) {
  const s = f.rh; if (!s || isOwn(f, f.square)) return;
  const pre = rhPre(f, f.square), rep = pre ? repOf(f) : null;
  if (rep) {
    const sim = rhStart(rep.mini0, rep.p), at = n => Math.round(n * 1000 / RH.hz / rep.speed); let k = 0, n = 0;
    add('go', 0);
    while (sim.n < rep.steps && !sim.end) { let d = null; if (k < rep.log.length && rep.log[k][0] === sim.n) d = rep.log[k++][1]; rhStep(sim, d); if ((sim.last === 'hop' || sim.last === 'pick') && n++ < 80) add(sim.last === 'pick' ? 'rhPick' : 'rhHop', at(sim.n)); }
    add(s.end === 'home' ? 'rhHome' : s.end === 'car' ? 'rhCrash' : s.end === 'opp' ? 'buzz' : 'thud', rep.ms);
  }
  add(s.banked ? 'ding' : 'thud', pre + 250);
}
