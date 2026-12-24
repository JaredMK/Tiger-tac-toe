// Fish Frenzy: the screen, the miniature, the move's words and sounds, and this phone's round.
// The field is a canvas: a comic sea seen from the side (light from above, a sandy floor with weed and rocks,
// bubbles). The player's fish is an original drawing in their own color with a pale halo round it; the other fish
// are never a player's color and say at a glance what they are to the player's fish AS IT IS NOW: a fish it can eat
// is green with a round eye and a smile; one that would eat it is purple, with a spiked fin, a frown and teeth. A
// fish that turns from purple to green as the player grows is the cue that it is food now. A bigger fish on its way
// in shows as a "!" at the edge before it appears. A meal is a gulp, bubbles and its points rising; growing past a
// size of fish is a ring and a rising chime; being eaten is a CHOMP!.
// This phone's round is live from Go (ui/round.js), stepped with the engine's own simulation (rules.js: fixed steps,
// the finger's place logged at its step), so it goes in as its inputs and the server plays them through again: drag
// the joystick under the sea (its direction steers, how far it is pushed sets the speed: the view turns it into a
// place just ahead of the fish, so the inputs and the server's check are as before) or drag on the sea itself, and
// the fish swims there (under a finger, to just above it, so it stays in sight). The joystick's knob is Go before the
// round: pressing it starts the round and already holds the stick.
// Someone else's round plays here from its inputs, step for step and half as fast again, then its result; the round
// this phone just played is not replayed to it.
import { FF, frenzyBefore, frenzyCell, frenzyCfg, frenzyLog, frenzyMs, frenzyNow, frenzyRaw, frenzySize, frenzyStart, frenzyStep, frenzyTarget, frenzyUnlog } from './rules.js';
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
export const FFV = { gulp: 240, pop: 650, ring: 520, lift: 7, dead: 0.14, reach: 1.25 };    // ms: the gulp, a meal's points rising, the growth ring; lift: under a finger the fish swims to this far above it (units); dead: the joystick's dead zone (share of its throw); reach: at full throw the place steered for is this many times the fish's own way in one reading ahead of it
let src = null, hooked = false, ptr = null, stickPtr = null, stick = null, mineKey = null, outro = null;   // mineKey: the round this phone just played { sq, p, try }; outro: its last moment, kept while its result shows
const reps = new WeakMap(), skipped = new WeakSet();
const isOwn = (a, zoom) => !!(a && a.ff && mineKey && mineKey.sq === zoom && a.ff.by === mineKey.p && a.ff.try === mineKey.try && !a.ff.auto);
const notes = () => ({ fx: [], endN: null, endAtMs: null, face: 1, gulpN: -999 });
// One step of a round shown here (this phone's own, or a replay's), noting what it did for the drawing and, with
// `loud`, sounding it (buzzing too for this phone's own).
function tick(v, d, loud, own) {
  const sim = v.sim; frenzyStep(sim, d);
  if (Math.abs(sim.x - sim.px) > 8) v.face = sim.x > sim.px ? 1 : -1;
  for (const e of sim.ev) {
    v.fx.push({ kind: e[0], x: e[2], y: e[3], n: sim.n, w: e[4] || 0 });
    if (e[0] === 'eat') { v.gulpN = sim.n; if (loud) SND.play('ffGulp', { rate: 0.85 + Math.min(24, sim.ate) * 0.03 }); if (own) haptic('tap'); }
    else if (e[0] === 'grow') { if (loud) SND.play('ffGrow'); if (own) haptic('medium'); }
    else if (e[0] === 'eaten') { if (loud) SND.play('ffChomp'); if (own) haptic('error'); }
  }
  if (v.fx.length > 30) v.fx.splice(0, v.fx.length - 30);
  if (sim.end && v.endN == null) { v.endN = sim.n; if (sim.end === 'top') { if (loud) SND.play('ffTop'); if (own) haptic('success'); } else if (sim.end === 'time' && loud) SND.play('thud'); }
}
const round = makeRound('frenzy', {
  mine: () => !!src && src.mine,
  begin: (mini, p) => Object.assign(notes(), { sim: frenzyStart(mini, p), pairs: [], pend: null, cur: null, endAt: null, try: mini.tries[p] }),
  step: (L, ms) => {
    const want = Math.floor(ms * FF.hz / 1000);
    while (L.sim.n < want && !L.sim.end) {
      let d = null;
      if (stick && L.sim.n % FF.every === 0) L.pend = stickCell(L.sim, stick);
      if (L.pend != null && L.pend !== L.cur && L.sim.n % FF.every === 0) { d = L.cur = L.pend; L.pairs.push([L.sim.n, d]); }   // (the finger's place, as it changes: at most every FF.every steps)
      tick(L, d, true, true);
    }
    if (L.sim.end && L.endAt == null) L.endAt = ms;
    return !(L.sim.end && ms > L.endAt + (FF.end[L.sim.end] || 500));
  },
  move: L => {
    if (L.sim.n === 0) tick(L, null, false, false);                // (at least one step: a round of none is no round)
    mineKey = { sq: L.sq, p: L.p, try: L.try }; outro = { L, sq: L.sq };
    return { log: frenzyLog(L.pairs), steps: L.sim.n, end: L.sim.end || 'stop', n: L.sim.got };
  },
  go: () => go(),
});
function place(e) {                                                 // the finger's place in the sea
  const L = round.live, cv = app && app.querySelector ? app.querySelector('canvas.ffcv') : null;
  if (!L || !cv) return;
  const b = cv.getBoundingClientRect(); if (b.width < 2) return;
  L.pend = frenzyCell((e.clientX - b.left) / b.width * FF.W, (e.clientY - b.top) / b.height * FF.H - (e.pointerType === 'touch' ? FFV.lift : 0));
}
// The joystick: the press's place against the pad's middle, as a share of its throw (the knob's reach), with a dead
// zone; null at rest. stickCell: the place it steers for, just ahead of the fish (sea units, whole), near enough that
// a part push swims slower.
export function stickOf(dx, dy, throwPx) {
  const d = Math.hypot(dx, dy), f = throwPx > 0 ? Math.min(1, d / throwPx) : 0;
  if (f < FFV.dead || !d) return { x: 0, y: 0, f: 0 };
  return { x: dx / d, y: dy / d, f: (f - FFV.dead) / (1 - FFV.dead) };
}
export function stickCell(sim, s) {
  const Q = FF.Q, a = s.f * FFV.reach * sim.hv * FF.every / Q;
  return frenzyCell(sim.x / Q + s.x * a, sim.y / Q + s.y * a);
}
function padEl() { return app && app.querySelector ? app.querySelector('.ffpad') : null; }
function stickAt(e) {
  const pad = padEl(); if (!pad) return;
  const b = pad.getBoundingClientRect(), r = b.width / 2, t = r * 0.62;
  stick = stickOf(e.clientX - (b.left + r), e.clientY - (b.top + b.height / 2), t);
  knob(stick, t);
}
function knob(s, t) {
  const k = app && app.querySelector ? app.querySelector('.ffpad .ffknob') : null; if (!k) return;
  const pad = padEl(), th = t != null ? t : pad ? pad.getBoundingClientRect().width / 2 * 0.62 : 0;
  const f = s && s.f ? Math.min(1, FFV.dead + s.f * (1 - FFV.dead)) : 0;
  k.style.transform = f ? `translate(${(s.x * f * th).toFixed(1)}px, ${(s.y * f * th).toFixed(1)}px)` : '';
  if (pad) pad.classList.toggle('held', !!s);
}
function stickUp() {
  stickPtr = null; stick = null; knob(null);
  const L = round.live; if (L) L.pend = frenzyCell(L.sim.x / FF.Q, L.sim.y / FF.Q);   // let go: the fish stops where it is
}
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  const on = e => !!round.live && state.screen === 'mini' && runInputAt(e.target) && e.target.closest && !!e.target.closest('.g-ff');
  app.addEventListener('pointerdown', e => {
    const pad = state.screen === 'mini' && e.target && e.target.closest ? e.target.closest('.g-ff .ffpad') : null;
    if (pad) {                                                      // the joystick (its knob is Go before the round)
      if (!round.live) { const go = pad.querySelector('[data-act="ff-go"]'); if (!go || go.disabled) return; actions['ff-go'](); if (!round.live) return; }
      else ownPress();
      stickPtr = e.pointerId; stickAt(e); e.preventDefault(); return;
    }
    if (!on(e)) return; ownPress(); ptr = e.pointerId; place(e); e.preventDefault();
  }, { passive: false });
  app.addEventListener('pointermove', e => { if (stickPtr === e.pointerId && round.live) stickAt(e); else if (ptr === e.pointerId && round.live) place(e); });
  const up = e => { if (ptr === e.pointerId) ptr = null; if (stickPtr === e.pointerId) stickUp(); };
  app.addEventListener('pointerup', up); app.addEventListener('pointercancel', up);
  ['touchstart', 'touchmove'].forEach(ev => app.addEventListener(ev, e => { if (round.live && runInputAt(e.target) && e.target.closest && e.target.closest('.g-ff') && e.cancelable) e.preventDefault(); }, { passive: false }));
}
export const frenzyLive = () => round.live;                         // the round under way on this phone, if any (the browser checks steer by it)
export const actions = { 'ff-go': () => { ownPress(); if (!round.live) { SND.play('go'); round.start(); } } };

// ---- the drawing (u: a unit of the sea in pixels) ----
const FOOD = ['#8fe8b0', '#74dc9f', '#5fd092', '#4cc286', '#3fb57b'], FOE = ['#b9a0ea', '#a98be0', '#9676d6', '#8463ca', '#7453bd'];   // by size: food green, a bigger fish purple (never a player's red or yellow)
function burst(c, u, x, y, k, col, P, word) {
  c.save(); c.translate(x, y); c.rotate(-0.1); c.globalAlpha = k > 0.75 ? Math.max(0, 1 - (k - 0.75) / 0.25) : 1; c.fillStyle = col; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.5, u * 0.6); c.lineJoin = 'round';
  const s = 0.6 + 0.5 * Math.min(1, k * 5), len = Math.max(1, word.length / 5);
  c.beginPath(); for (let a = 0; a < 20; a++) { const rr = (a % 2 ? 7.4 : 12) * u * s, an = a * Math.PI / 10; c.lineTo(Math.cos(an) * rr * 1.3 * len, Math.sin(an) * rr * 0.8); } c.closePath(); c.fill(); c.stroke();
  c.font = `400 ${Math.round(7.6 * u * s)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.ink; c.fillText(word, 0, u * 0.5);
  c.restore();
}
// A fish at (0, 0) facing +x, r its body's half height (px). o: { col, fin (its fins' color), kind: 'me' | 'food' |
// 'foe', wag (its tail's swing, -1..1), open (the mouth, 0..1), puff (a gulp, 0..1), ink }.
function fish(c, r, o) {
  const L = FF.long * r, lw = Math.max(1.5, r * 0.15), foe = o.kind === 'foe', me = o.kind === 'me';
  c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = o.ink; c.lineWidth = lw;
  const wag = o.wag * 0.28 * r;
  c.fillStyle = o.fin;                                              // the tail: a forked fan that swings
  c.beginPath(); c.moveTo(-L * 0.78, 0); c.lineTo(-L * 1.5, -r * 0.82 + wag); c.quadraticCurveTo(-L * 1.2, wag, -L * 1.5, r * 0.82 + wag); c.closePath(); c.fill(); c.stroke();
  c.beginPath();                                                   // the back fin: a soft curve, or a foe's spikes
  if (foe) { c.moveTo(-L * 0.55, -r * 0.7); c.lineTo(-L * 0.42, -r * 1.5); c.lineTo(-L * 0.16, -r * 0.95); c.lineTo(L * 0.02, -r * 1.62); c.lineTo(L * 0.24, -r * 0.94); c.lineTo(L * 0.42, -r * 1.38); c.lineTo(L * 0.52, -r * 0.6); }
  else { c.moveTo(-L * 0.5, -r * 0.72); c.quadraticCurveTo(-L * 0.2, -r * 1.75, L * 0.36, -r * 0.82); }
  c.closePath(); c.fill(); c.stroke();
  c.beginPath(); c.moveTo(-L * 0.1, r * 0.78); c.quadraticCurveTo(-L * 0.3, r * 1.45, -L * 0.52, r * 0.7); c.closePath(); c.fill(); c.stroke();   // the belly fin
  const ry = r * (1 + 0.14 * Math.sin(Math.PI * (o.puff || 0)));
  c.fillStyle = o.col; c.beginPath(); c.ellipse(0, 0, L, ry, 0, 0, 7); c.fill();   // the body
  c.save(); c.beginPath(); c.ellipse(0, 0, L, ry, 0, 0, 7); c.clip();
  c.fillStyle = 'rgba(255,255,255,.42)'; c.beginPath(); c.ellipse(L * 0.1, ry * 0.95, L * 1.05, ry * 0.62, 0, 0, 7); c.fill();   // a pale belly
  if (me) { c.fillStyle = 'rgba(255,255,255,.55)'; for (const sx of [-0.5, -0.2]) { c.beginPath(); c.ellipse(L * sx, 0, L * 0.07, ry * 1.2, 0.2, 0, 7); c.fill(); } }   // the player's own: two pale stripes
  else if (foe) { c.fillStyle = 'rgba(22,18,16,.16)'; c.beginPath(); c.ellipse(-L * 0.1, -ry * 0.95, L * 1.05, ry * 0.5, 0, 0, 7); c.fill(); }   // a dark back
  c.restore();
  c.beginPath(); c.ellipse(0, 0, L, ry, 0, 0, 7); c.stroke();
  c.fillStyle = o.fin; c.beginPath(); c.moveTo(-L * 0.08, r * 0.1); c.quadraticCurveTo(-L * 0.5, r * 0.2 + wag * 0.4, -L * 0.3, r * 0.62); c.quadraticCurveTo(-L * 0.12, r * 0.5, -L * 0.08, r * 0.1); c.fill(); c.lineWidth = lw * 0.8; c.stroke(); c.lineWidth = lw;   // the side fin
  const ex = L * 0.52, ey = -r * 0.22, er = r * (foe ? 0.27 : 0.34);   // the eye
  c.fillStyle = '#fff'; c.beginPath(); c.arc(ex, ey, er, 0, 7); c.fill(); c.lineWidth = lw * 0.75; c.stroke();
  c.fillStyle = o.ink; c.beginPath(); c.arc(ex + er * 0.28, ey + (foe ? er * 0.1 : 0), er * 0.5, 0, 7); c.fill();
  if (!foe) { c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + er * 0.1, ey - er * 0.22, er * 0.17, 0, 7); c.fill(); }
  c.lineWidth = lw;
  if (foe) {                                                       // a frown, and a mouthful of teeth
    c.beginPath(); c.moveTo(ex - er * 1.35, ey - er * 1.55); c.lineTo(ex + er * 1.15, ey - er * 0.55); c.stroke();
    const mx = L * 0.98, my = r * 0.3;
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(mx, my - r * 0.06); c.lineTo(L * 0.38, my - r * 0.12);
    for (let k = 0; k < 4; k++) { const x0 = L * 0.38 + (mx - L * 0.38) * k / 4, x1 = L * 0.38 + (mx - L * 0.38) * (k + 0.5) / 4; c.lineTo(x1, my + r * 0.3); c.lineTo(x0 + (mx - L * 0.38) / 4, my - r * 0.02); }
    c.closePath(); c.fill(); c.lineWidth = lw * 0.7; c.stroke(); c.lineWidth = lw;
  } else if (o.open > 0.08) { c.fillStyle = '#7a1f2b'; c.beginPath(); c.ellipse(L * 0.88, r * 0.26, L * 0.16, r * 0.34 * o.open, 0, 0, 7); c.fill(); c.lineWidth = lw * 0.75; c.stroke(); c.lineWidth = lw; }
  else { c.lineWidth = lw * 0.85; c.beginPath(); c.moveTo(L * 0.94, r * 0.2); c.quadraticCurveTo(L * 0.76, r * 0.5, L * 0.58, r * 0.3); c.stroke(); c.lineWidth = lw; }   // a smile
}
const WEED = [[9, 15, 0], [17, 10, 1.3], [78, 13, 2.2], [88, 18, 0.6], [94, 9, 3]];   // seaweed: [x, height, phase]
function sea(c, W, H, u, P, now) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.sky); g.addColorStop(1, P.sea);   // (two stops, the sea's tokens)
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,.12)';                            // light from above
  for (const [x, w, d] of [[14, 12, 22], [44, 9, 16], [70, 15, 26]]) { c.beginPath(); c.moveTo(x * u, 0); c.lineTo((x + w) * u, 0); c.lineTo((x + w + d) * u, H * 0.8); c.lineTo((x + d - 3) * u, H * 0.8); c.closePath(); c.fill(); }
  const T = REDUCED ? 0 : now;
  for (let k = 0; k < 12; k++) {                                    // bubbles, rising
    const sp = 9 + (k * 7) % 8, y = H - (((T / 1000) * sp + k * 31) % (FF.H + 12)) * u, x = ((k * 37 + 9) % 94 + 3 + Math.sin(T / 700 + k) * 1.2) * u, r = (0.7 + (k % 3) * 0.45) * u;
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = 'rgba(255,255,255,.2)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = Math.max(1, 0.28 * u); c.stroke();
  }
  c.lineJoin = 'round'; c.lineCap = 'round';
  for (const [x, h, ph] of WEED) {                                  // weed, swaying
    const s = Math.sin(T / 800 + ph) * 2.4 * u, bx = x * u, by = H - 3 * u;
    c.beginPath(); c.moveTo(bx - 1.6 * u, by); c.quadraticCurveTo(bx - 3 * u + s * 0.4, by - h * u * 0.5, bx + s, by - h * u); c.quadraticCurveTo(bx + 2.6 * u + s * 0.4, by - h * u * 0.5, bx + 1.6 * u, by); c.closePath();
    c.fillStyle = ph > 1.5 ? '#2f9a6b' : '#3fae78'; c.fill(); c.strokeStyle = P.ink; c.lineWidth = Math.max(1.3, 0.45 * u); c.stroke();
  }
  c.fillStyle = '#f3dfa6'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.5, 0.5 * u);   // the sandy floor
  c.beginPath(); c.moveTo(-2 * u, H + 2 * u); c.lineTo(-2 * u, H - 5 * u); c.quadraticCurveTo(22 * u, H - 9.5 * u, 46 * u, H - 5.5 * u); c.quadraticCurveTo(72 * u, H - 1.5 * u, W + 2 * u, H - 7 * u); c.lineTo(W + 2 * u, H + 2 * u); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = 'rgba(22,18,16,.16)'; for (const [x, y] of [[12, 3.2], [30, 4.4], [52, 2.4], [66, 1.6], [84, 3]]) { c.beginPath(); c.arc(x * u, H - y * u, 0.5 * u, 0, 7); c.fill(); }
  for (const [x, y, rx, ry, col] of [[60, 5.2, 6.5, 4.2, '#8d95a8'], [67, 4, 4, 2.8, '#a5acbd']]) { c.fillStyle = col; c.beginPath(); c.ellipse(x * u, H - y * u, rx * u, ry * u, 0, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); }   // two rocks
}
// A sea at one moment: sim (a round as it stands), frac (how far into its next step), v its notes (the effects, the
// way the fish faces), now for what breathes; rest: nothing is under way (the fish idles).
function scene(c, W, H, P, sim, frac, v, now, rest) {
  const u = W / FF.W, k = u / FF.Q, by = sim.p, mine = by === 'O' ? P.O : P.X, st = v || notes(), f1 = sim.end ? 1 : frac;
  sea(c, W, H, u, P, now);
  const T = sim.end && v && v.endAtMs != null ? sim.n + (now - v.endAtMs) * FF.hz / 1000 : sim.n + (sim.end ? 0 : frac), ms = n => (T - n) * 1000 / FF.hz;   // the round's clock, in steps, running on past its end for the last effects
  const R = frenzySize(sim), hx = (sim.px + (sim.x - sim.px) * f1) * k, hy = (sim.py + (sim.y - sim.py) * f1) * k;
  let near = Infinity;
  const order = sim.fish.slice().sort((a, b) => a.r - b.r);
  for (const o of order) {                                          // the other fish, the small ones under the big
    const x = (o.x - o.dir * o.f.v * (1 - f1)) * k, y = o.y * k, r = o.r * k, food = o.r < R, wag = REDUCED ? 0 : Math.sin(now / (70 + o.t * 22) + o.id);
    if (food) near = Math.min(near, Math.hypot(x - hx, y - hy) - r);
    if (x < -r * 2.2 || x > W + r * 2.2) {                           // still on its way in: a bigger one is flagged at the edge
      if (!food) { const ex = o.dir > 0 ? 3.6 * u : W - 3.6 * u, a = 0.55 + 0.45 * Math.sin(now / 90); c.globalAlpha = REDUCED ? 1 : a; c.fillStyle = '#fff'; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.3, 0.45 * u); c.beginPath(); c.arc(ex, y, 2.6 * u, 0, 7); c.fill(); c.stroke(); c.fillStyle = FOE[4]; c.font = `400 ${Math.round(4.6 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('!', ex, y + 0.3 * u); c.globalAlpha = 1; }
      continue;
    }
    c.save(); c.translate(x, y); c.scale(o.dir, 1);
    fish(c, r, { kind: food ? 'food' : 'foe', col: (food ? FOOD : FOE)[o.t], fin: food ? '#2f9a6b' : '#5a3fa0', wag, ink: P.ink });
    c.restore();
  }
  const gone = sim.end === 'eaten';
  if (!gone) {                                                      // the player's own fish: a pale halo, then the fish
    const r = R * k, gulp = ms(st.gulpN) < FFV.gulp ? Math.max(0, ms(st.gulpN)) / FFV.gulp : 0, open = sim.end === 'top' ? 0.6 + 0.3 * Math.sin(now / 120) : gulp ? 0 : near < 9 * u ? Math.max(0, Math.min(1, 1 - near / (9 * u))) : 0;
    c.beginPath(); c.ellipse(hx, hy, r * 2.1, r * 1.75, 0, 0, 7); c.fillStyle = 'rgba(255,255,255,.2)'; c.fill(); c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = Math.max(1.2, 0.4 * u); c.setLineDash([1.6 * u, 1.4 * u]); c.lineDashOffset = -now / 60; c.stroke(); c.setLineDash([]);
    c.save(); c.translate(hx, hy); c.scale(st.face, 1);
    fish(c, r, { kind: 'me', col: mine, fin: by === 'O' ? '#d99a00' : '#b52a17', wag: REDUCED ? 0 : Math.sin(now / (rest ? 260 : 70)), open, puff: gulp, ink: P.ink });
    c.restore();
  }
  for (const f of st.fx) {                                           // what has just happened
    const t = ms(f.n); if (t < 0 || t > FFV.pop) continue;
    const x = f.x * k, y = f.y * k, e = t / FFV.pop;
    if (f.kind === 'eat') {
      c.fillStyle = `rgba(255,255,255,${(0.85 * (1 - e)).toFixed(2)})`; for (let s = 0; s < 5; s++) { const an = s * 1.26 + f.n; c.beginPath(); c.arc(x + Math.cos(an) * (2 + e * 6) * u, y + Math.sin(an) * (2 + e * 4) * u - e * 5 * u, (1 - e * 0.5) * u, 0, 7); c.fill(); }
      c.font = `400 ${Math.round((5.2 + Math.min(4, f.w) * 0.5) * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.4 * u; c.strokeStyle = P.ink; c.fillStyle = mine; c.globalAlpha = Math.max(0, 1 - e * e);
      c.strokeText('+' + f.w, x, y - (5 + e * 8) * u); c.fillText('+' + f.w, x, y - (5 + e * 8) * u); c.globalAlpha = 1;
    } else if (f.kind === 'grow' && t < FFV.ring && !gone) { const g = t / FFV.ring; c.strokeStyle = `rgba(255,255,255,${(0.95 * (1 - g)).toFixed(2)})`; c.lineWidth = Math.max(2, 1.1 * u * (1 - g)); c.beginPath(); c.arc(hx, hy, R * k * (1.4 + g * 2.2), 0, 7); c.stroke(); }
  }
  if (sim.end && v && v.endN != null && sim.end !== 'stop') {        // how it ended
    const e = Math.min(1, (v.endAtMs != null ? now - v.endAtMs : 0) / 650);
    burst(c, u, Math.max(22 * u, Math.min(W - 22 * u, hx)), Math.max(14 * u, Math.min(H - 14 * u, hy - (gone ? 0 : 15 * u))), REDUCED ? 0.4 : e * 0.74, sim.end === 'top' ? mine : '#fff', P, sim.end === 'top' ? 'FEAST!' : gone ? 'CHOMP!' : 'TIME!');
  }
  if (!rest) {                                                      // the round's count: its points, or the fish's size
    const txt = sim.c.win === 'size' ? `SIZE ${frenzyNow(sim)}` : `+${sim.got}`;
    c.font = `400 ${Math.round(7.4 * u)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 1.6 * u; c.strokeStyle = P.ink; c.fillStyle = mine;
    c.strokeText(txt, 3.4 * u, 9.6 * u); c.fillText(txt, 3.4 * u, 9.6 * u);
  }
}
// Someone else's round, ready to play from its inputs.
function repOf(f) {
  if (reps.has(f)) return reps.get(f);
  const sq = shownSq(f.square), was = f.drawn || (sq && sq.mini), b = f.ff; let rep = null;   // (a level answer has reset the square by now: the round was played in the flash's)
  if (was && was.type === 'frenzy' && b && !b.auto && b.steps > 0) { const raw = frenzyRaw(b), ms = frenzyMs(b); rep = Object.assign(notes(), { p: b.by, mini0: frenzyBefore(was, b), log: frenzyUnlog(b.log, b.steps) || [], steps: b.steps, ms, speed: ms > 0 ? raw / ms : 1, end: b.end, sim: null, k: 0 }); }
  reps.set(f, rep); return rep;
}
function repTo(rep, T, now) {                                       // the replay stepped on to T seconds into the round
  if (!rep.sim || rep.sim.n > T * FF.hz + 1) { Object.assign(rep, notes(), { sim: frenzyStart(rep.mini0, rep.p), k: 0 }); }
  const want = Math.min(rep.steps, Math.floor(T * FF.hz + 1e-6));
  while (rep.sim.n < want && !rep.sim.end) { let d = null; if (rep.k < rep.log.length && rep.log[rep.k][0] === rep.sim.n) d = rep.log[rep.k++][1]; tick(rep, d, false, false); }
  if (rep.sim.n >= rep.steps && !rep.sim.end) { rep.sim.end = rep.end === 'stop' ? 'time' : rep.end; rep.endN = rep.sim.n; }
  if (rep.sim.end && rep.endAtMs == null) rep.endAtMs = now;
}
export function frenzyPre(f, zoom) { return f && f.ff && !f.ff.auto && f.ff.steps > 0 && !f.timeout && !REDUCED && !isOwn(f, zoom) ? FF.pre + frenzyMs(f.ff) + (FF.end[f.ff.end] || 0) : 0; }
const go = stage('canvas.ffcv', (c, W, H, now) => {
  round.tick(now);
  if (!src) return false;
  const P = runColors(), L = round.live && round.on(src.zoom) ? round.live : null;
  c.clearRect(0, 0, W, H);
  if (L) {                                                          // this phone's round
    const ms = now - L.t0; if (L.sim.end && L.endAtMs == null) L.endAtMs = now;
    scene(c, W, H, P, L.sim, ms * FF.hz / 1000 - Math.floor(ms * FF.hz / 1000), L, now);
    drawTimeBar(c, W, H, 1 - L.sim.n / L.sim.max, P);
    return true;
  }
  const a = src.a, pre = a ? frenzyPre(a, src.zoom) : 0, start = a ? fxAt('move', a) : null;
  if (pre && start != null) {                                       // someone else's round, as it played
    const rep = repOf(a);
    if (rep) { const e = Math.max(0, now - start - FF.pre), T = Math.min(e, rep.ms) * rep.speed / 1000; repTo(rep, T, now); scene(c, W, H, P, rep.sim, rep.sim.end ? 0 : T * FF.hz - Math.floor(T * FF.hz), rep, now); drawTimeBar(c, W, H, 1 - rep.sim.n / rep.sim.max, P); return e < pre + 1200; }
  }
  const O = outro && outro.sq === src.zoom && (a ? isOwn(a, src.zoom) : mineKey && src.mini.tries[mineKey.p] === mineKey.try) ? outro : null;
  if (O) { scene(c, W, H, P, O.L.sim, 0, O.L, now); return now - (O.L.endAtMs || now) < 900; }   // this phone's own, just played: its last moment while it goes in and its result shows
  scene(c, W, H, P, frenzyStart(src.mini, src.by), 0, null, now, true);   // at rest: the sea of the player on the move, their fish idling in it
  return false;
});
function words(l) {
  if (l.auto) return 'Out of time';
  const got = l.win === 'size' ? (l.n ? `Grew ${l.n}` : 'No growth') : (l.n ? `+${l.n}` : 'Nothing eaten');
  return l.end === 'top' ? `${got} · Feast!` : l.end === 'eaten' ? `${got} · Eaten!${l.lost ? ` −${l.lost}` : ''}` : got;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = frenzyCfg(mini), tg = frenzyTarget(mini, c), s = a && a.ff ? a.ff : null, o = { view, locked, turn }, on = round.on(state.zoom), own = !!s && isOwn(a, state.zoom), pre = s ? frenzyPre(a, state.zoom) : 0;
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, by = s ? s.by : turn, mine = !view && !s && !locked && !d;
  const tal = p => ptsTally(p, o, tg, mini.total[p], s && s.by === p ? s.from : null, pre + 150);
  const ok = l && !l.auto && l.to > l.from;
  const wait = !l && mini.final && !on ? `<b class="${mini.final.by}">${mini.final.by}</b> has ${mini.final.total} · one round to answer` : '';
  const line = s ? `<p ${lateAt('ffline ' + (ok ? 'ok' : 'no'), pre)} role="status">${words(s)}</p>` : `<p class="ffline${l && !on ? (ok ? ' ok' : ' no') : ''}">${l && !on ? words(l) : wait}</p>`;
  src = { mini, a: s ? a : null, by, mine, zoom: state.zoom };
  if (!on && stick) { stick = null; stickPtr = null; }
  const btn = view ? '' : `<div class="ffctl"><div class="ffpad ${turn}${on ? ' live' : ''}${mine || on ? '' : ' off'}" aria-label="Joystick: push it the way your fish should swim"><span class="ffring" aria-hidden="true"><i class="u"></i><i class="r"></i><i class="d"></i><i class="l"></i></span>${on ? `<span class="ffknob ${turn}" aria-hidden="true"></span>` : `<button class="ffknob ${turn}" data-act="ff-go"${mine ? '' : ' disabled'}>Go</button>`}</div></div>`;
  go();
  if (own && typeof queueMicrotask === 'function' && !skipped.has(a)) queueMicrotask(() => { if (state.flash === a && fxAt('move', a) != null && !skipped.has(a)) { skipped.add(a); skipFlash(); } });   // this phone's own round: seen as it was played, so its result comes at once
  return `<div class="g-ff pc-${by}${on ? ' run' : ''}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="ffbox"><div class="fffield${on ? ' live' : ''}"><canvas class="ffcv" aria-label="The sea: your fish, the smaller fish to eat and the bigger fish to keep away from"></canvas></div></div>${line}${btn}</div>`;
}
// The miniature: the sea with both players' fish, each as big as its share of the way to the target, over each
// player's total as a bar.
const miniFish = (p, x, y, s, dir) => `<g class="tffp ${p}" transform="translate(${x} ${y}) scale(${(dir * s).toFixed(2)} ${s.toFixed(2)})"><path class="tfft" d="M-6 0l-6-5q2 5 0 10z"/><ellipse class="tffb" rx="8" ry="5.200"/><circle class="tffe" cx="4" cy="-1.200" r="1.700"/><circle class="tffi" cx="4.500" cy="-1.200" r=".8"/></g>`;
export function miniature(mini, final) {
  const c = frenzyCfg(mini), tg = frenzyTarget(mini, c), sh = p => Math.max(0, Math.min(1, mini.total[p] / Math.max(1, tg))), sc = p => 0.6 + 0.5 * sh(p);
  const art = `<svg class="tff" viewBox="0 0 60 44" aria-hidden="true"><rect class="tffw" x="1" y="1" width="58" height="42" rx="7"/><path class="tffs" d="M1 38q14-5 29-1t29-2v4q0 4-4 4H5q-4 0-4-4z"/><circle class="tffu" cx="30" cy="9" r="1.500"/><circle class="tffu" cx="33.500" cy="15" r="1"/><g class="tffg"><path d="M31.500 31.500l-2.600-1.800v3.600z"/><ellipse cx="34" cy="31.500" rx="3" ry="1.900"/></g>${miniFish('X', 19, 14, sc('X'), 1)}${miniFish('O', 42, 25, sc('O'), -1)}</svg>`;
  return thumbArt(art, barRows(mini.total, tg), 'tffw2 col', `Fish Frenzy: X has ${mini.total.X}, O ${mini.total.O} of ${tg}${c.win === 'size' ? ' in size' : ' points'}`);
}
export function moveText(f, who) { const s = f.ff; return !s ? `${who} played a round` : s.auto ? `${who} ran out of time` : s.end === 'top' ? `${who} ate their way to the target` : `${who} ate ${s.ate} fish for ${s.n}${s.end === 'eaten' ? ', then was eaten' : ''}`; }
// Someone else's round, as it replays: each meal, each size grown past and its end at its moment (from the inputs),
// then the result. This phone's own sounded as it was played.
export function sounds(f, add, won, mini, last) {
  const s = f.ff; if (!s || isOwn(f, f.square)) return;
  const pre = frenzyPre(f, f.square), rep = pre ? repOf(f) : null;
  if (rep) {
    const sim = frenzyStart(rep.mini0, rep.p), at = n => FF.pre + Math.round(n * 1000 / FF.hz / rep.speed); let k = 0, n = 0;
    add('go', 0);
    while (sim.n < rep.steps && !sim.end) {
      let d = null; if (k < rep.log.length && rep.log[k][0] === sim.n) d = rep.log[k++][1];
      frenzyStep(sim, d);
      for (const e of sim.ev) { if (n++ > 70) break; if (e[0] === 'eat') add('ffGulp', at(sim.n), 0.85 + Math.min(24, sim.ate) * 0.03); else add(e[0] === 'grow' ? 'ffGrow' : 'ffChomp', at(sim.n)); }
    }
    if (s.end === 'top') add('ffTop', FF.pre + rep.ms);
  }
  add(!s.auto && s.to > s.from ? 'ding' : 'thud', pre + 250);
}
