// Tall Order: the screen, the miniature, the move's words and sounds, and this phone's run.
// The site is a canvas: a sky with clouds and a far skyline, the tower's floors as storeys in their builders' colors
// (windows, an inked outline), a deck as a thin slab on brackets, and a crane rail across the top whose trolley
// carries the sliding block on a cable. A run plays on one timeline (rules.js tallPlan): each block slides from its
// start (s), is let go at its tap (d) and is done at e: it drops onto the tower, the part hanging off tumbling away,
// or falls past it and knocks the top floors off, a fresh deck sliding on after. This phone's run is live from Start
// (a tap anywhere on the site, taken on the press itself; real time whatever the Animation setting) and goes in once
// a block has missed or the square is won; anyone else's plays from the move itself, the same blocks let go at the
// same moments.
import { underWay } from '../../ui/underway.js';
import { TALL, tallCfg, tallFloors, tallCount, tallTop, tallX, tallDrop, tallMiss, tallPlan } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { app, state } from '../../ui/app.js';
import { clockLeft } from '../../ui/clock.js';
import { fxAt } from '../../ui/fx.js';
import { pressTaken, pressTime, pressTook } from '../../ui/press.js';
import { ownMove } from '../../ui/haptics.js';
import { arcTally, gaugeBar, lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { runColors, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt } from '../../ui/thumbs.js';
import { flashAnimating, skipFlash } from '../../ui/turns.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is its taps: played from the flash, never pressed in
export const TALLV = { fh: 7, deck: 2.4, hang: 5, topAt: 36, ground: 7, drop: 0.5, chip: 520, ease: 0.14, pips: 12 };   // site units: a storey's height, a deck's, the gap a sliding block hangs over the tower, how far down the canvas the tower's top is held, the ground strip; the share of a landing spent falling; ms a cut-off piece tumbles; the camera's ease a frame
let live = null;                                                   // this phone's run under way: { sq, p, c, was, fl, n0, t: [], drops: [], at: [], t0, over }
underWay(() => (live ? live.sq : null), () => finish());   // (the page hidden: it goes in as it stands)
let src = null;                                                    // what the canvas shows now (set by screen)
let skipped = null, hooked = false, cam = null, camKey = null;

// ---- this phone's run ----
function start() {
  const sq = state.squares && state.squares[state.zoom];
  if (live || !sq || sq.mini.type !== 'tallorder' || sq.owner || state.flash || state.done || state.winner || blocked() || !src || !src.mine) return false;
  const mini = sq.mini, fl = tallFloors(mini).map(f => f.slice());
  live = { sq: state.zoom, p: state.turn, c: tallCfg(mini), was: fl.map(f => f.slice()), fl, n0: mini.n || 0, t: [], drops: [], at: [{ s: 0 }], t0: performance.now() + 250, over: null };
  SND.play('toGo'); render(); go();
  return true;
}
// The block is let go at `at` (the press's own moment: ui/press.js pressTime).
function drop(at = performance.now(), auto) {
  const L = live; if (!L || L.over != null) return false;
  const i = L.drops.length, q = L.at[i], T = at - L.t0; if (!q || T < q.s) return false;
  const t = auto ? TALL.maxMs : Math.max(0, Math.min(TALL.maxMs, Math.round(T - q.s))), top = tallTop(L.c, L.fl), d = tallDrop(L.c, L.fl, i, L.n0 + i, t);
  const o = { t, x: d.x, kind: d.kind, a: d.a, w: d.w, r: i, k: L.n0 + i, on: [top.a, top.w] };
  L.t.push(t); L.drops.push(o); q.d = q.s + t; q.e = q.d + (o.kind === 'miss' ? TALL.fall + TALL.crash : TALL.land);
  dropSounds(o, (n, ms, rate) => SND.play(n, { at: ms / 1000, ...(rate ? { rate } : {}) }), 0);
  if (o.kind === 'miss') { o.gone = tallMiss(L.c, L.fl); L.over = q.e; haptic('error'); }
  else {
    L.fl.push([o.a, o.w, L.p]); haptic(o.kind === 'perfect' ? 'medium' : 'tap');
    if (tallCount(L.fl, L.p) >= L.c.goal) { L.over = q.e + 200; SND.play('toWin', { at: TALL.land * TALLV.drop / 1000 + 0.1 }); } else L.at.push({ s: q.e + TALL.gap });
    setTimeout(() => { if (live === L) render(); }, TALL.land * TALLV.drop);   // (the tally's pip as the floor lands)
  }
  return true;
}
function tick(now) {
  const L = live; if (!L) return;
  const T = now - L.t0, q = L.at[L.drops.length];
  if (L.over != null) { if (T >= L.over) finish(); return; }
  if (state.screen !== 'mini' || state.zoom !== L.sq || state.winner) { finish(); return; }
  const left = clockLeft(); if (left != null && left <= (state.online ? 900 : 0)) { finish(); return; }
  if (q && T - q.s >= TALL.maxMs) drop(now, true);                 // (a block left sliding drops by itself)
}
function finish() {
  const L = live; if (!L) return;
  live = null;
  attemptMove({ t: L.t });
  render();
}
function hook() {                                                  // a tap anywhere on the site drops the block (hooked once)
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (!live || state.screen !== 'mini' || !runInputAt(e.target)) return;
    if (e.target.closest && e.target.closest('button:not(.tobtn)')) return;
    if (e.target.closest('.tobtn')) pressTook('tall-go');          // (the button's press is its tap, taken or not: its click does nothing)
    if (drop(pressTime(e))) { e.preventDefault(); ownPress(); }
  }, { passive: false });
  app.addEventListener('keydown', e => { if (live && (e.key === ' ' || e.key === 'Enter') && !e.repeat && e.target.closest && e.target.closest('.tobtn')) { e.preventDefault(); pressTook('tall-go'); if (drop(pressTime(e))) ownPress(); } });
}
export const actions = { 'tall-go': (el, e) => { if (pressTaken('tall-go')) return; ownPress(); if (live) drop(pressTime(e)); else start(); } };

// A drop's sounds, each at its moment (ms after `base`): the release, then the landing (a perfect one rings), the cut
// piece, or the miss's whistle and the crash of the floors it knocks off and the new deck.
function dropSounds(o, add, base) {
  const land = base + TALL.land * TALLV.drop;
  add('toDrop', base);
  if (o.kind === 'miss') { add('toMiss', base + 60); add('toCrash', base + TALL.fall * 0.55); add('toDeck', base + TALL.fall + TALL.crash * 0.6); return; }
  add('toLand', land, 0.85 + Math.min(0.5, o.r * 0.06));
  if (o.kind === 'perfect') add('toPerfect', land + 40, 1 + Math.min(0.5, o.r * 0.05)); else add('toChip', land + 30);
}

// ---- the drawing ----
const lerp = (a, b, u) => a + (b - a) * u, clamp01 = u => Math.max(0, Math.min(1, u));
const mixHex = (a, b, t) => { const h = v => { let x = String(v).trim().replace('#', ''); if (x.length === 3) x = x.replace(/./g, '$&$&'); const n = parseInt(x, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }; const A = h(a), B = h(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const hOf = f => (f[2] === 'N' ? TALLV.deck : TALLV.fh), heightOf = fl => fl.reduce((s, f) => s + hOf(f), 0);
// The run at time T (ms on its timeline; null: at rest): the floors standing, the block in the air and whatever is
// falling. Pure: the tests hold it to the rules' own numbers.
export function tallScene(S, T) {
  const c = S.c, fl = S.was.map(f => f.slice()), out = { fl, block: null, parts: [], perfect: null, landing: null, deckIn: null };
  if (T == null) return out;
  for (let i = 0; i < S.at.length; i++) {
    const q = S.at[i], o = S.drops[i], top = tallTop(c, fl);
    if (T < q.s) break;
    if (!o || q.d == null || T < q.d) { out.block = { x: tallX(c, i, top.w, S.n0 + i, Math.min(TALL.maxMs, T - q.s)), w: top.w, fall: 0, spin: 0 }; break; }
    const since = T - q.d, fallMs = TALL.land * TALLV.drop;
    if (o.kind === 'miss') {
      const dir = o.x < top.a ? 1 : -1, hitAt = TALL.fall * 0.5;   // (the floors fly off away from the side the block fell on)
      if (since < TALL.fall) out.block = { x: o.x, w: o.w, fall: since / TALL.fall, spin: -dir * since / TALL.fall, miss: true };
      if (since < hitAt) continue;
      const pre = fl.map(f => f.slice()); tallMiss(c, fl);
      const decked = fl.length > 0 && fl[fl.length - 1][2] === 'N', kept = fl.length - (decked ? 1 : 0), k = (since - hitAt) / (TALL.fall - hitAt + TALL.crash * 0.5);
      let y = heightOf(pre.slice(0, kept));
      pre.slice(kept).forEach((f, j, all) => { out.parts.push({ a: f[0], w: f[1], by: f[2], y, k: clamp01(k - (all.length - 1 - j) * 0.1), dir, tumble: true }); y += hOf(f); });
      if (decked) { const dk = clamp01((since - TALL.fall - TALL.crash * 0.35) / (TALL.crash * 0.5)); out.deckIn = { k: dk, dir }; if (dk <= 0) fl.pop(); }
      continue;
    }
    const u = clamp01(since / fallMs);
    if (u < 1) { out.landing = { a: o.x, w: o.on[1], u, by: S.by }; continue; }   // (still falling: the whole block, uncut)
    fl.push([o.a, o.w, S.by]);
    const after = since - fallMs;
    if (o.kind === 'perfect') { if (after < 520) out.perfect = { a: o.a, w: o.w, k: after / 520 }; }
    else if (after < TALLV.chip) { const left = o.x < o.on[0]; out.parts.push({ a: left ? o.x : o.a + o.w, w: o.on[1] - o.w, by: S.by, y: heightOf(fl) - TALLV.fh, k: after / TALLV.chip, dir: left ? -1 : 1 }); }
    if (after < 160) out.squash = 1 - after / 160;
  }
  return out;
}
function storey(c, P, u, x, y, w, h, by, rot) {                    // a floor: its builder's color, inked, with windows where it is wide enough
  c.save(); c.translate(x + w / 2, y + h / 2); if (rot) c.rotate(rot);
  c.fillStyle = by === 'O' ? P.O : by === 'X' ? P.X : P.stone; c.strokeStyle = P.ink; c.lineWidth = 0.7 * u; c.lineJoin = 'round';
  c.beginPath(); c.rect(-w / 2, -h / 2, w, h); c.fill(); c.stroke();
  if (by !== 'N') {
    c.fillStyle = P.paper; c.lineWidth = 0.35 * u;
    const ww = 2.4 * u, gap = 4.6 * u, n = Math.floor((w - 2.2 * u) / gap), x0 = -(n - 1) * gap / 2 - ww / 2;
    for (let k = 0; k < n; k++) { c.beginPath(); c.rect(x0 + k * gap, -h * 0.24, ww, h * 0.48); c.fill(); c.stroke(); }
  }
  c.restore();
}
function cloud(c, P, u, x, y, s) { c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = 0.45 * u; c.beginPath(); c.arc(x, y, 3.4 * s * u, Math.PI, 0); c.arc(x + 4.6 * s * u, y - 1.2 * s * u, 4.2 * s * u, Math.PI * 1.1, 0); c.arc(x + 9.4 * s * u, y, 3 * s * u, Math.PI, 0); c.closePath(); c.fill(); c.stroke(); }
function draw(c, W, H, S, T, idle) {
  const P = runColors(), u = W / TALL.W, V = TALLV, sc = tallScene(S, T), fl = sc.fl;
  const top = heightOf(fl), Hu = H / u, want = Math.max(Hu - V.ground, Math.max(24, Math.min(V.topAt, Hu * 0.42)) + top);   // the ground's line down the canvas (site units): at the foot, or pushed down as the tower climbs
  if (cam == null || camKey !== S.key) { cam = want; camKey = S.key; } else cam += (want - cam) * V.ease;
  const base = cam, moving = Math.abs(want - cam) > 0.05, Y = h => (base - h) * u;
  c.clearRect(0, 0, W, H); c.lineJoin = 'round'; c.lineCap = 'round';
  // the sky, its clouds drifting down as the tower climbs, the far skyline and the ground
  c.fillStyle = P.glass; c.fillRect(0, 0, W, H);
  const par = (base - (Hu - V.ground)) * 0.35;
  [[8, 20, 1], [58, 44, 1.25], [30, 70, 0.9], [70, 96, 1.1], [14, 124, 1.2], [52, 150, 1], [80, 182, 1.15], [24, 214, 1]].forEach(([x, y, s]) => { const yy = (Hu - 30 - y + par * 2.2); if (yy > -12 && yy < Hu + 8) cloud(c, P, u, x * u, yy * u, s); });
  const gy = Y(0);
  if (gy < H + 30 * u) {
    c.fillStyle = mixHex(P.wall, P.glass, 0.62); c.strokeStyle = mixHex(P.wall, P.glass, 0.35); c.lineWidth = 0.4 * u;
    [[0, 13, 17], [13, 9, 26], [22, 12, 13], [66, 10, 22], [76, 13, 15], [89, 11, 28]].forEach(([x, w, h]) => { const yy = gy + par * 0.5 * u; c.beginPath(); c.rect(x * u, yy - h * u, w * u, h * u + 4 * u); c.fill(); c.stroke(); });
    c.fillStyle = mixHex(P.green, P.paper, 0.25); c.fillRect(0, gy, W, H - gy + 2); c.fillStyle = P.ink; c.fillRect(0, gy - 0.4 * u, W, 0.8 * u);
    const g0 = tallTop(S.c, []);                                   // the ground slab the first block lands on
    c.fillStyle = P.stone; c.strokeStyle = P.ink; c.lineWidth = 0.7 * u; c.beginPath(); c.rect(g0.a * u - 1.5 * u, gy - 0.4 * u, g0.w * u + 3 * u, 3 * u); c.fill(); c.stroke();
  }
  // the tower
  let h = 0;
  fl.forEach((f, j) => {
    const fh = hOf(f), y = Y(h + fh), lastOne = j === fl.length - 1;
    if (f[2] === 'N') {
      const k = sc.deckIn && lastOne ? sc.deckIn.k : 1, dx = (1 - k) * (sc.deckIn ? -sc.deckIn.dir : 0) * 70 * u, below = fl[j - 1];
      if (below && k >= 1) { c.strokeStyle = P.ink; c.lineWidth = 0.6 * u; const bx = below[0] * u, bw = below[1] * u; c.beginPath(); c.moveTo(bx, y + fh * u + 3.2 * u); c.lineTo(f[0] * u + 1.2 * u, y + fh * u); c.moveTo(bx + bw, y + fh * u + 3.2 * u); c.lineTo((f[0] + f[1]) * u - 1.2 * u, y + fh * u); c.stroke(); }
      storey(c, P, u, f[0] * u + dx, y, f[1] * u, fh * u, 'N');
    } else {
      const sq = lastOne && sc.squash ? sc.squash : 0;
      storey(c, P, u, f[0] * u - sq * 0.6 * u, y + sq * 0.9 * u, f[1] * u + sq * 1.2 * u, fh * u - sq * 0.9 * u, f[2]);
    }
    h += fh;
  });
  // the crane: a rail across the top, its trolley over the block, the cable down to it
  const railY = 4.2 * u, slideH = h + V.hang, restY = Y(slideH + V.fh);
  c.fillStyle = P.cabinet; c.strokeStyle = P.ink; c.lineWidth = 0.6 * u; c.beginPath(); c.rect(-2, railY - 1.3 * u, W + 4, 2.6 * u); c.fill(); c.stroke();
  c.lineWidth = 0.35 * u; c.beginPath(); for (let x = 2; x < 100; x += 6) { c.moveTo(x * u, railY + 1.3 * u); c.lineTo((x + 3) * u, railY - 1.3 * u); } c.stroke();
  const b = sc.block || (sc.landing ? { x: sc.landing.a, w: sc.landing.w, land: sc.landing.u } : null) || (idle ? { x: tallX(S.c, 0, tallTop(S.c, fl).w, S.n0, 0), w: tallTop(S.c, fl).w, fall: 0, spin: 0, idle: true } : null);
  const by = S.by;
  if (b) {
    let y = restY, rot = 0, held = !b.miss && b.land == null;
    if (b.land != null) y = lerp(restY, Y(h + V.fh), b.land * b.land);
    if (b.miss) { y = restY + b.fall * b.fall * (H - restY + 12 * u); rot = b.spin * 1.4; }
    const cx = (b.x + b.w / 2) * u;
    c.fillStyle = P.wood2; c.strokeStyle = P.ink; c.lineWidth = 0.6 * u; c.beginPath(); c.rect(cx - 3.4 * u, railY - 2.3 * u, 6.8 * u, 4.6 * u); c.fill(); c.stroke();
    if (held) { c.lineWidth = 0.5 * u; c.beginPath(); c.moveTo(cx, railY + 2.3 * u); c.lineTo(cx, y - 1.6 * u); c.moveTo(cx, y - 1.6 * u); c.lineTo((b.x + 1.2) * u, y); c.moveTo(cx, y - 1.6 * u); c.lineTo((b.x + b.w - 1.2) * u, y); c.stroke(); }
    c.save(); if (b.idle) c.globalAlpha = 0.85;
    storey(c, P, u, b.x * u, y, b.w * u, V.fh * u, by, rot);
    c.restore();
  }
  // what is falling: a cut-off piece, the floors a miss knocked off
  sc.parts.forEach(p => {
    if (p.w <= 0 || p.k >= 1 || p.k < 0) return;
    const k = p.k, x = p.a * u + p.dir * k * (p.tumble ? 26 : 9) * u, y = Y(p.y + hOf([0, 0, p.by])) + k * k * (p.tumble ? 60 : 46) * u - (p.tumble ? Math.sin(k * Math.PI) * 5 * u : 0);
    c.save(); c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; storey(c, P, u, x, y, p.w * u, hOf([0, 0, p.by]) * u, p.by, p.dir * k * (p.tumble ? 2.6 : 1.7)); c.restore();
  });
  if (sc.perfect) {                                                // a perfect drop: a ring of sparks off the floor's ends and its word
    const p = sc.perfect, k = p.k, y = Y(h) + V.fh * u / 2;
    c.save(); c.globalAlpha = 1 - k; c.strokeStyle = P.paper; c.lineWidth = 0.9 * u;
    for (const sx of [p.a, p.a + p.w]) for (let a = 0; a < 5; a++) { const an = (sx === p.a ? Math.PI : 0) + (a - 2) * 0.42, r0 = (2 + k * 5) * u, r1 = (4 + k * 9) * u; c.beginPath(); c.moveTo(sx * u + Math.cos(an) * r0, y + Math.sin(an) * r0); c.lineTo(sx * u + Math.cos(an) * r1, y + Math.sin(an) * r1); c.stroke(); }
    c.font = `400 ${Math.round(6.4 * u)}px 'Bangers', 'Luckiest Guy', sans-serif`; c.textAlign = 'center'; c.lineWidth = 1.6 * u; c.strokeStyle = P.ink; c.fillStyle = P.paper;
    const tx = Math.max(16 * u, Math.min(W - 16 * u, (p.a + p.w / 2) * u)), ty = y - (9 + k * 4) * u; c.strokeText('PERFECT!', tx, ty); c.fillText('PERFECT!', tx, ty);
    c.restore();
  }
  return moving;
}
const go = stage('canvas.tocv', (c, W, H, now) => {
  if (live) tick(now);
  if (!src) return false;
  if (live && src.zoom === live.sq) { draw(c, W, H, { key: 'L' + live.t0, c: live.c, by: live.p, n0: live.n0, was: live.was, drops: live.drops, at: live.at }, now - live.t0); return true; }
  const a = src.a;
  if (a) {                                                        // someone else's run, from the move
    const at = fxAt('move', a), f = a.tall, plan = tallPlan(f.drops), t = at == null ? Infinity : now - at - TALL.pre;
    const more = draw(c, W, H, { key: 'R' + f.n0 + ':' + f.by, c: { ...src.c, ...(f.cfg || {}) }, by: f.by, n0: f.n0, was: f.was, drops: f.drops, at: plan.at }, Math.min(Math.max(0, t), plan.end + 60));
    return more || t < plan.end + 400;
  }
  return draw(c, W, H, { key: 'I' + src.zoom + ':' + src.n0, c: src.c, by: src.by, n0: src.n0, was: src.fl, drops: [], at: [] }, null, src.mine);
});

// ---- the view's hooks ----
const placed = l => (l ? l.drops.filter(o => o.kind !== 'miss').length : 0);
export function tallWords(l) { const n = placed(l); return !l ? '' : l.end === 'win' ? 'Tower won!' : n ? `+${n} floor${n === 1 ? '' : 's'}` : 'Missed!'; }
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = tallCfg(mini), s = a && a.tall ? a.tall : null, own = !!s && ownMove(a), o = { view, locked, turn };
  // A run made here has been watched already, live: its flash goes straight to its result, once.
  if (s && own && skipped !== a && flashAnimating()) { skipped = a; setTimeout(() => { if (state.flash === a) skipFlash(); }, 0); }
  const end = s ? TALL.pre + tallPlan(s.drops).end : 0, mine = !view && !s && !locked && !d, on = !!live && live.sq === state.zoom;
  const fl = tallFloors(mini), cnt = p => (on ? tallCount(live.fl, p) : tallCount(fl, p));
  // (someone else's run: each new floor's pip as that floor lands, never the result ahead of the tower)
  const lands = s && !own ? (() => { const plan = tallPlan(s.drops), out = {}; let k = s.from[a.by]; s.drops.forEach((q, i) => { if (q.kind !== 'miss') out[k++] = TALL.pre + plan.at[i].d + TALL.land * TALLV.drop; }); return out; })() : null;
  // Up to TALLV.pips floors to win, a pip a floor; a taller target, a gauge with its count (thirty pips are specks on a phone).
  const tal = p => {
    const n = Math.min(c.goal, cnt(p));
    if (c.goal <= TALLV.pips) return arcTally(p, o, `<span class="pips" aria-label="${n} of ${c.goal}">${Array.from({ length: c.goal }, (_, k) => `<i ${lateAt(k < n ? 'on' : '', lands && a.by === p && lands[k] != null ? lands[k] : null, 'fillin')}></i>`).join('')}</span>`);
    const ts = lands && a.by === p ? Object.values(lands) : [], was = ts.length ? Math.min(c.goal, s.from[p]) : n, t0 = ts.length ? Math.min(...ts) : 0, t1 = ts.length ? Math.max(...ts) : 0;
    return arcTally(p, o, `<span class="wtal">${gaugeBar({ goal: c.goal, now: n, was, at: t0, ms: Math.max(300, t1 - t0) })}<span class="npts" aria-label="${n} of ${c.goal}">${was !== n ? `<b class="cnt" data-from="${was}" data-delay="${Math.round(t0)}">${n}</b>` : `<b>${n}</b>`}<small>/${c.goal}</small></span></span>`);
  };
  const l = s || ((view || d) && mini.last ? mini.last : null), n = placed(l);
  const cls = l ? (n ? ' ok' : ' no') : '';
  const line = s && !own ? `<p ${lateAt('toline' + cls, end)} role="status">${tallWords(l)}</p>` : `<p class="toline${cls}">${on ? '' : tallWords(l)}</p>`;
  src = { mini, c, a: s && !own ? a : null, by: s ? a.by : (view || d) && mini.last ? mini.last.by : turn, fl: fl.map(x => x.slice()), n0: mini.n || 0, mine, zoom: state.zoom };
  const btn = view ? '' : `<button class="big ${turn} tobtn" data-act="tall-go"${mine || on ? '' : ' disabled'}>${on ? 'Drop!' : 'Start'}</button>`;
  go();
  return `<div class="g-to pc-${src.by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="tofield${on ? ' live' : ''}"><canvas class="tocv" aria-label="The tower"></canvas></div>${line}${btn}</div>`;
}
// The miniature: the top of the tower, each floor in its builder's color, over each player's floors as a bar with its count.
// The picture follows the tower (it can lean a long way off the middle) and widens to hold a wide one, so nothing is cut.
export function miniature(mini, final) {
  const c = tallCfg(mini), fl = tallFloors(mini), X = tallCount(fl, 'X'), O = tallCount(fl, 'O');
  const bx = 50 - c.width / 2 - 1.5, bw = c.width + 3;
  // (a tower grown narrow is shown closer: fewer floors, each bigger, never fewer than three)
  const fit = k => { const show = fl.slice(-k), base = fl.length <= k, lo = Math.min(...show.map(f => f[0]), base ? bx : 100), hi = Math.max(...show.map(f => f[0] + Math.max(1.5, f[1])), base ? bx + bw : 0), w = Math.max(16, hi - lo + 6); return { show, base, lo, hi, w, h: w * 54 / 32 }; };
  let v = fit(6); if (v.h < 48) v = fit(Math.max(3, Math.min(6, Math.floor((v.h - 5) / 7))));
  const { show, base, lo, hi } = v, w = Math.max(v.w, 32 * (show.reduce((t, f) => t + (f[2] === 'N' ? 2.4 : 7), 0) + 6) / 54), h = w * 54 / 32, x0 = (lo + hi) / 2 - w / 2;
  let y = 55, art = `<svg class="tto" viewBox="${x0.toFixed(1)} ${(59 - h).toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}">${base ? `<path class="ttog" d="M${(x0 + 1).toFixed(1)} 57h${(w - 2).toFixed(1)}"/><rect class="ttof N" x="${bx}" y="55" width="${bw}" height="3" rx=".8"/>` : ''}`;
  show.forEach(f => { const fh = f[2] === 'N' ? 2.4 : 7, fw = Math.max(1.5, f[1]); y -= fh; art += `<rect class="ttof ${f[2]}" x="${f[0].toFixed(1)}" y="${y.toFixed(1)}" width="${fw.toFixed(1)}" height="${fh}" rx=".6"/>`; });
  // (nothing built yet: the crane's rail with the first block hanging over the deck, so a fresh square is a picture too)
  if (!fl.length) { const top = 59 - h + 3, bw0 = Math.min(c.width, w - 8), by = top + (55 - top) * 0.42; art += `<path class="ttog" d="M${(x0 + 1).toFixed(1)} ${top.toFixed(1)}h${(w - 2).toFixed(1)}"/><path class="ttoc" d="M50 ${top.toFixed(1)}V${by.toFixed(1)}"/><rect class="ttof N ttoh" x="${(50 - bw0 / 2).toFixed(1)}" y="${by.toFixed(1)}" width="${bw0.toFixed(1)}" height="7" rx=".6"/>`; }
  art += '</svg>';
  const n = { X: Math.min(c.goal, X), O: Math.min(c.goal, O) };
  const rows = ['X', 'O'].map(p => `<div class="tr nbar ${p}"><b class="${p}">${p}</b><i class="nb" style="--w:${(100 * n[p] / Math.max(1, c.goal)).toFixed(1)}%"></i><span class="ttn">${n[p]}</span></div>`).join('');
  return thumbArt(art, rows, 'ttow col', `Tall Order: X ${X} floors, O ${O}, first to ${c.goal}`);
}
export function moveText(f, who) { const s = f.tall, n = placed(s); return n ? `${who} added ${n} floor${n === 1 ? '' : 's'}` : `${who} missed`; }
// Someone else's run, each drop at its moment. A run played here had its sounds live.
export function sounds(f, add, won, mini, last) {
  const s = f.tall; if (!s || ownMove(f)) return;
  const plan = tallPlan(s.drops);
  s.drops.forEach((o, i) => dropSounds(o, add, TALL.pre + plan.at[i].d));
  if (s.end === 'win') add('toWin', TALL.pre + plan.end - TALL.land * (1 - TALLV.drop) + 100);
}
