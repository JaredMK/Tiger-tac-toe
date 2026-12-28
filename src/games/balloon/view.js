// Balloon Launch: the screen, the miniature, the move's words and sounds.
// One canvas (ui/stage.js), everything on it a picture of the move's own clock: the pump's stroke, the balloon
// swelling (it changes as it fills: limp, a tall teardrop, round, then wide, pale and taut, its face going from
// sleepy to cheerful to worried to gritted teeth, trembling as the next pump gets riskier), the burst, and the
// flight: let go, it shoots up a wobbling way into the sky, the picture climbing with it past the clouds (higher
// the more air it had), shrinking as its air sputters out behind it; its points show only now, counting up beside
// it as it climbs; then it falls back as a limp scrap while the points count on. Nothing says what the air in a
// balloon is worth while it is being pumped (25 December 2026, Jared).
import { BAL, balloonCfg, balloonFly, balloonPop, balloonPts, balloonTop } from './rules.js';
import { N, REDUCED, isYou, mv } from '../../ui/app.js';
import { fxAt } from '../../ui/fx.js';
import { arcTally, gaugeBar, lateAt } from '../../ui/progress.js';
import { mixCol, rr, runColors } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { barRows } from '../../ui/tok.js';
import { thumbArt } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // one tap a move: played from the flash
export const hold = f => (f.note === 'pump' ? 0 : null);           // a pump that holds: pump again the moment it has swelled

// The picture's own numbers (scene units: the canvas is 100 across, as tall as its box).
export const BLV = { ground: 8, pumpX: 19, nozX: 50, nozH: 7, top: 9, alt0: 42, alt1: 560, eye: 0.6, r0: 4.6, r1: 21, scrap: 3.2, curve: 0.6, shreds: 11, puff: 48, puffLife: 520 };
const COLORS = ['sea', 'purple', 'teal', 'pink', 'green'];          // never red or yellow: the players' alone
const FONT = "'Luckiest Guy', 'Arial Black', sans-serif";
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
const easeOut = k => 1 - (1 - k) * (1 - k), easeIn = k => k * k;
const back = k => { const s = 2.2, q = k - 1; return 1 + q * q * ((s + 1) * q + s); };   // a swell that overshoots and settles

// A balloon's size and shape for `air` pumps (may be between two while it swells): pure, the tests hold it to growing.
export function balloonShape(c, air) {
  const f = clamp(air / c.max, 0, 1), r = BLV.r0 + (BLV.r1 - BLV.r0) * Math.pow(f, 0.72), asp = 1.3 - 0.44 * f;
  return { f, rx: r / Math.sqrt(asp), ry: r * Math.sqrt(asp), taper: 0.18 + 0.6 * f, pale: 0.5 * f, limp: clamp(1 - air, 0, 1) };
}
// Its face: 0 asleep (no air), 1 cheerful, 2 uneasy, 3 worried, 4 teeth gritted: by the risk of the next pump.
export function balloonMood(c, n) { if (n < 1) return 0; const r = n >= c.max ? 100 : balloonPop(c, n + 1); return r <= 0 ? 1 : r < 22 ? 2 : r < 42 ? 3 : 4; }
// How far up (0 to 1, of the highest flight) a balloon worth `pts` gets.
export const balloonRise = (c, pts) => Math.pow(clamp(pts / Math.max(1, balloonTop(c)), 0, 1), BLV.curve);
// The flight's way: k 0 to 1 → how far up it has got (fast off the pump, slowing to its top) and how far to the side.
export function balloonWay(n, k) { const e = 1 - Math.pow(1 - k, 2.4); return { up: e, side: Math.sin(k * Math.PI * (2.5 + 0.35 * n)) * (3 + 7 * k) * (1 - 0.35 * k) + 6 * k }; }

let src = null;
const hex = (P, k) => P[COLORS[((k % COLORS.length) + COLORS.length) % COLORS.length]];
const ink = (c, P, w) => { c.lineWidth = w; c.strokeStyle = P.ink; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); };

function body(c, sh) {                                             // the balloon's outline about its middle (its neck at the bottom)
  const { rx, ry, taper } = sh, tx = rx * taper;
  c.beginPath(); c.moveTo(0, ry);
  c.bezierCurveTo(tx, ry, rx, ry * 0.5, rx, -ry * 0.12); c.bezierCurveTo(rx, -ry * 0.72, rx * 0.6, -ry, 0, -ry);
  c.bezierCurveTo(-rx * 0.6, -ry, -rx, -ry * 0.72, -rx, -ry * 0.12); c.bezierCurveTo(-rx, ry * 0.5, -tx, ry, 0, ry); c.closePath();
}
function face(c, P, sh, mood, now, lw) {
  const s = Math.min(sh.rx, sh.ry) / 10, ey = -sh.ry * 0.16, ex = sh.rx * 0.36;
  c.save(); c.translate(0, sh.ry * 0.02);
  c.fillStyle = P.ink; c.strokeStyle = P.ink; c.lineWidth = Math.max(lw * 0.7, 1.4 * s * 0.5); c.lineCap = 'round';
  const blink = !REDUCED && mood > 0 && mood < 4 && (now % 3600) < 130;
  for (const d of [-1, 1]) {
    if (mood === 0 || blink) { c.beginPath(); c.moveTo(d * ex - 1.3 * s, ey); c.quadraticCurveTo(d * ex, ey + (mood ? 0 : 1.1) * s, d * ex + 1.3 * s, ey); c.stroke(); continue; }
    const big = mood === 4 ? 1.75 : mood === 3 ? 1.35 : 1.05;
    if (mood >= 3) { c.fillStyle = P.paper; c.beginPath(); c.ellipse(d * ex, ey, 1.25 * s * big, 1.5 * s * big, 0, 0, 7); c.fill(); c.stroke(); c.fillStyle = P.ink; }
    c.beginPath(); c.ellipse(d * ex, ey + (mood >= 3 ? 0.2 * s : 0), 0.85 * s, (mood >= 3 ? 0.85 : 1.15) * s, 0, 0, 7); c.fill();
    if (mood >= 2) { const up = mood >= 3 ? 1.5 : 0.7; c.beginPath(); c.moveTo(d * (ex - 1.6 * s), ey - (2.3 + up * 0.3) * s * big); c.lineTo(d * (ex + 1.4 * s), ey - (2.3 + up) * s * big + up * 1.1 * s); c.stroke(); }
  }
  const my = sh.ry * 0.2, mw = sh.rx * 0.3;
  c.beginPath();
  if (mood === 0) { c.ellipse(0, my, 0.8 * s, 0.6 * s, 0, 0, 7); c.stroke(); }
  else if (mood === 1) { c.moveTo(-mw, my - 0.6 * s); c.quadraticCurveTo(0, my + 2.6 * s, mw, my - 0.6 * s); c.stroke(); }
  else if (mood === 2) { c.moveTo(-mw * 0.7, my + 0.4 * s); c.lineTo(mw * 0.7, my + 0.1 * s); c.stroke(); }
  else if (mood === 3) { c.moveTo(-mw, my + 0.9 * s); c.quadraticCurveTo(-mw * 0.5, my - 0.9 * s, 0, my + 0.3 * s); c.quadraticCurveTo(mw * 0.5, my + 1.4 * s, mw, my - 0.3 * s); c.stroke(); }
  else {                                                            // teeth gritted
    const w = mw * 1.25, h = 2.5 * s; rr(c, -w, my - h / 2, w * 2, h, h * 0.4); c.fillStyle = P.paper; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-w, my); c.lineTo(w, my); for (const q of [-0.5, 0, 0.5]) { c.moveTo(w * q, my - h / 2); c.lineTo(w * q, my + h / 2); } c.stroke();
  }
  if (mood >= 3) {                                                  // a drop of sweat, running down and starting over
    const k = REDUCED ? 0.3 : (now % 1100) / 1100, dx = sh.rx * 0.74, dy = -sh.ry * 0.5 + k * sh.ry * 0.35, q = 1.15 * s;
    c.globalAlpha = 1 - k * 0.7; c.fillStyle = P.glass; c.beginPath(); c.moveTo(dx, dy - 1.9 * q); c.quadraticCurveTo(dx + 1.5 * q, dy + 0.5 * q, dx, dy + q); c.quadraticCurveTo(dx - 1.5 * q, dy + 0.5 * q, dx, dy - 1.9 * q); c.fill(); c.lineWidth = lw * 0.55; c.stroke(); c.globalAlpha = 1;
  }
  c.restore();
}
// A balloon at (x, y: its neck's end), `air` pumps in it, turned by `rot`: its body, knot, shine, stretch marks and face.
function balloon(c, P, cfg, o) {
  const sh = balloonShape(cfg, o.air), col = mixCol(hex(P, o.k), P.paper, sh.pale), lw = o.lw, neck = 1.6 + sh.f * 1.2;
  c.save(); c.translate(o.x, o.y); c.rotate(o.rot || 0); c.scale(o.sx || 1, o.sy || 1);
  c.fillStyle = hex(P, o.k); c.beginPath(); c.moveTo(-1.1, 0); c.lineTo(1.1, 0); c.lineTo(0.75, -neck - 0.6); c.lineTo(-0.75, -neck - 0.6); c.closePath(); c.fill(); ink(c, P, lw);
  c.translate(0, -neck - sh.ry);
  body(c, sh); c.fillStyle = col; c.fill(); ink(c, P, lw);
  c.save(); body(c, sh); c.clip();
  c.fillStyle = mixCol(hex(P, o.k), P.ink, 0.16); c.globalAlpha = 0.5 * (1 - sh.f * 0.5);          // a flat shade down its right side
  c.beginPath(); c.ellipse(sh.rx * 0.95, sh.ry * 0.35, sh.rx * 0.7, sh.ry * 1.1, 0.3, 0, 7); c.fill();
  c.globalAlpha = 0.85; c.fillStyle = P.paper;                                                     // the shine, bigger as it fills
  c.beginPath(); c.ellipse(-sh.rx * 0.5, -sh.ry * 0.52, sh.rx * (0.13 + 0.07 * sh.f), sh.ry * (0.2 + 0.1 * sh.f), 0.55, 0, 7); c.fill();
  c.beginPath(); c.ellipse(-sh.rx * 0.68, -sh.ry * 0.16, sh.rx * 0.045, sh.ry * 0.07, 0.3, 0, 7); c.fill();
  c.globalAlpha = 1; c.restore();
  if (sh.limp > 0.02 && !o.fly) {                                    // no air yet: creases
    c.globalAlpha = sh.limp * 0.7; c.beginPath(); c.moveTo(-sh.rx * 0.35, sh.ry * 0.5); c.lineTo(-sh.rx * 0.1, -sh.ry * 0.3); c.moveTo(sh.rx * 0.3, sh.ry * 0.45); c.lineTo(sh.rx * 0.12, -sh.ry * 0.1); ink(c, P, lw * 0.6); c.globalAlpha = 1;
  }
  if (sh.f > 0.42 && !o.fly) {                                       // stretched thin: marks at its sides, more as it fills
    const m = Math.min(3, Math.floor((sh.f - 0.42) / 0.17) + 1); c.globalAlpha = 0.4;
    for (const d of [-1, 1]) for (let i = 0; i < m; i++) { const yy = sh.ry * (-0.42 + i * 0.22), xx = d * sh.rx * (0.9 - 0.02 * i); c.beginPath(); c.moveTo(xx, yy); c.quadraticCurveTo(xx - d * sh.rx * 0.13, yy + sh.ry * 0.07, xx - d * sh.rx * 0.02, yy + sh.ry * 0.15); ink(c, P, lw * 0.55); }
    c.globalAlpha = 1;
  }
  if (o.mood != null) face(c, P, sh, o.mood, o.now, lw);
  c.restore();
  return sh;
}
function scrap(c, P, k, x, y, rot, lw) {                             // what is left of one: a limp scrap of rubber
  c.save(); c.translate(x, y); c.rotate(rot); c.beginPath(); c.moveTo(-BLV.scrap, 0); c.quadraticCurveTo(-1, -2.2, 1.4, -0.7); c.quadraticCurveTo(BLV.scrap, -1.6, BLV.scrap + 0.6, 0.5); c.quadraticCurveTo(1, 1.5, -BLV.scrap, 0); c.closePath();
  c.fillStyle = hex(P, k); c.fill(); ink(c, P, lw); c.restore();
}
function cloud(c, P, x, y, s) { c.fillStyle = P.paper; c.beginPath(); c.ellipse(x, y, 7 * s, 2.6 * s, 0, 0, 7); c.ellipse(x - 2.5 * s, y - 1.8 * s, 3.2 * s, 2.4 * s, 0, 0, 7); c.ellipse(x + 2.2 * s, y - 1.3 * s, 2.6 * s, 2 * s, 0, 0, 7); c.fill(); }
function star(c, x, y, r1, r2, n, rot) { c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, r = i % 2 ? r2 : r1; c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); }

const go = stage('canvas.blcv', (c, W, H, now) => {
  if (!src) return false;
  const { mini, a, by, rest } = src, cfg = balloonCfg(mini), P = runColors(), u = W / 100, Hs = H / u, lw = 3 / u;
  const s = a ? a.bl : null, at = s ? fxAt('move', a) : null, t = s ? (at == null || REDUCED ? Infinity : now - at) : 0;
  const G = Hs - BLV.ground, nozY = G - BLV.nozH, y0 = nozY - 1, yTop = BLV.top, col = by === 'O' ? P.O : P.X;
  const alt = pts => BLV.alt0 + BLV.alt1 * balloonRise(cfg, pts);   // how far above the nozzle a flight ends (scene units)
  let moving = false;
  c.save(); c.clearRect(0, 0, W, H); c.scale(u, u);
  // what the move is doing: the air in the balloon, the pump's handle, and what has become of it
  let air = 0, k = mini.k || 0, on = true, push = 0, mood = null, fly = null, burst = null, peak = null;
  if (!s) { const n = mini.turn ? mini.turn.n : 0; air = n; mood = balloonMood(cfg, n); }
  else if (s.kind === 'pump') {
    const q = clamp((t - BAL.down * 0.5) / (BAL.swell - BAL.down * 0.5), 0, 1); air = s.n - 1 + back(q); k = s.k;
    push = t < BAL.down ? easeOut(t / BAL.down) : clamp(1 - (t - BAL.down) / (BAL.pump - BAL.down - 60), 0, 1);
    mood = balloonMood(cfg, q > 0.6 ? s.n : s.n - 1); moving = t < BAL.pump;
  } else if (s.kind === 'pop') {
    const T0 = BAL.down + BAL.snap, q = clamp((t - BAL.down * 0.5) / (T0 - BAL.down * 0.5), 0, 1); k = s.k;
    push = t < BAL.down ? easeOut(t / BAL.down) : clamp(1 - (t - BAL.down) / 320, 0, 1);
    if (t < T0) { air = s.n - 1 + q * 1.25; mood = 4; } else { on = false; burst = t - T0; }
    moving = t < T0 + BAL.pop;
  } else {                                                          // let go
    const F = balloonFly(s.pts), q = clamp((t - BAL.off) / F, 0, 1); k = s.k; on = false;
    fly = { q, F, t: t - BAL.off, after: t - BAL.off - F }; moving = t < BAL.off + F + BAL.hang + BAL.count + BAL.hold;
    const A = alt(s.pts), n = s.n, landX = BLV.nozX + 17, landY = G + 2.6;
    fly.at = kk => { const w = balloonWay(n, kk); return { x: clamp(BLV.nozX + w.side, 12, 88), y: nozY - A * w.up, up: w.up }; };
    fly.end = fly.at(1);
    if (q >= 1) {                                                   // out of air: it hangs a moment, then flutters all the way down
      const fall = clamp((fly.after - BAL.hang) / (BAL.count + BAL.hold - 80), 0, 1), fe = easeIn(fall);
      fly.fall = fall; fly.pos = { x: lerp(fly.end.x, landX, fe) + Math.sin(fall * Math.PI * 3) * 5 * (1 - fall), y: lerp(fly.end.y, landY, fe) };
      peak = { pts: s.pts, by: a.by, k: clamp(fly.after / 180, 0, 1) };
    } else fly.pos = t < BAL.off ? { x: BLV.nozX, y: nozY, up: 0 } : fly.at(q);
  }
  if (!s && air >= 1) moving = true;      // a balloon with air in it is alive: it blinks, sweats and trembles
  // The picture climbs with a balloon in flight (and comes back down with what is left of it): everything below is
  // drawn `cam` lower. The sky is one flat color that deepens with the height; clouds lie up to about two thirds of
  // the highest flight, stars above them.
  const cam = fly ? Math.max(0, Hs * BLV.eye - fly.pos.y) : 0, hi = clamp(cam / BLV.alt1, 0, 1);
  c.fillStyle = mixCol(mixCol(P.sky, P.paper, 0.5), mixCol(P.sea, P.ink, 0.45), Math.pow(hi, 0.8)); c.fillRect(0, 0, 100, Hs);
  if (hi > 0.45) { c.fillStyle = P.paper; for (let i = 0; i < 26; i++) { const sx = (i * 37.3) % 100, sy = (((i * 53.7) % 140) + cam * 0.12) % (Hs + 10) - 5; c.globalAlpha = clamp((hi - 0.45) / 0.25, 0, 1) * (0.5 + 0.5 * ((i * 7) % 3) / 2); c.beginPath(); c.arc(sx, sy, 0.35 + ((i * 3) % 4) * 0.13, 0, 7); c.fill(); } c.globalAlpha = 1; }
  c.translate(0, cam);
  if (cam < 12) { c.fillStyle = mixCol(P.sky, P.paper, 0.25); c.globalAlpha = 1 - cam / 12; c.fillRect(0, -cam, 100, Math.max(0, yTop + 5)); c.globalAlpha = 1; }
  const drift = REDUCED ? 0 : (now / 1000) * 0.5;
  cloud(c, P, ((18 + drift) % 130) - 15, Hs * 0.2, 1); cloud(c, P, ((70 + drift * 0.6) % 130) - 15, Hs * 0.36, 0.75); cloud(c, P, ((44 + drift * 0.8) % 130) - 15, Hs * 0.58, 0.6);
  if (cam > 0) for (let i = 1; i * 29 < BLV.alt1 * 0.66; i++) { const wy = -i * 29 + ((i * 13) % 9), fade = clamp((BLV.alt1 * 0.66 + wy) / 90, 0.25, 1); if (wy + cam < -12 || wy + cam > Hs + 12) continue; c.globalAlpha = fade; cloud(c, P, ((i * 47.7 + drift * (0.5 + (i % 3) * 0.25)) % 130) - 15, wy, 0.55 + ((i * 7) % 5) / 7); c.globalAlpha = 1; }
  c.fillStyle = mixCol(P.feltGreen, P.paper, 0.45); c.beginPath(); c.ellipse(22, G + 3, 34, 10, 0, 0, 7); c.ellipse(80, G + 4, 30, 9, 0, 0, 7); c.fill();
  c.fillStyle = P.feltGreen; c.fillRect(0, G, 100, BLV.ground + 1 + cam); c.fillStyle = P.ink; c.fillRect(0, G - lw / 2, 100, lw);
  // the pump: its foot, barrel and handle (down with a stroke), the hose along the grass to the nozzle
  const PX = BLV.pumpX, bh = 17, hy = G - bh - 9 + push * 6.5;
  c.beginPath(); c.moveTo(PX + 2, G - 1.4); c.bezierCurveTo(PX + 12, G + 2.4, BLV.nozX - 12, G + 2.6, BLV.nozX, G - 0.6); c.lineTo(BLV.nozX, nozY + 1); ink(c, P, lw * 2.6); c.strokeStyle = mixCol(P.ink, P.paper, 0.35); c.lineWidth = lw * 1.1; c.stroke();
  c.fillStyle = P.stone; c.fillRect(PX - 0.7, hy, 1.4, G - bh - hy + 1); c.beginPath(); c.rect(PX - 0.7, hy, 1.4, G - bh - hy + 1); ink(c, P, lw);
  rr(c, PX - 5.5, hy - 2.2, 11, 2.8, 1.3); c.fillStyle = col; c.fill(); ink(c, P, lw);
  rr(c, PX - 3, G - bh, 6, bh - 1, 1.2); c.fillStyle = P.cabinet; c.fill(); ink(c, P, lw);
  c.fillStyle = mixCol(P.cabinet, P.paper, 0.45); c.fillRect(PX - 1.9, G - bh + 1.6, 1.1, bh - 5);
  rr(c, PX - 6.5, G - 1.8, 13, 2.6, 1); c.fillStyle = P.wood2; c.fill(); ink(c, P, lw);
  rr(c, BLV.nozX - 3.4, G - 1.6, 6.8, 2.4, 1); c.fillStyle = P.wood2; c.fill(); ink(c, P, lw);
  rr(c, BLV.nozX - 1.5, nozY, 3, 2.2, 0.6); c.fillStyle = P.stone; c.fill(); ink(c, P, lw);
  // what the last balloon left behind
  if (!s && rest && rest.kind === 'go') scrap(c, P, rest.k, BLV.nozX + 17, G + 2.6, 0.15, lw);
  if (!s && rest && rest.kind === 'pop') for (let i = 0; i < 4; i++) scrap(c, P, rest.k, BLV.nozX - 14 + i * 9.5 + (i % 2) * 3, G + 2.2 + (i % 2) * 1.6, i * 1.3, lw * 0.9);
  if (on) {
    const sh0 = balloonShape(cfg, Math.max(0, air)), risk = air >= 1 ? balloonPop(cfg, Math.min(cfg.max, Math.round(air) + 1)) : 0;
    const tr = REDUCED || s ? 0 : risk / 100, jx = Math.sin(now / 38) * tr * 0.9, breathe = REDUCED ? 0 : Math.sin(now / 520) * 0.012 * (air >= 1 ? 1 : 0.4);
    const flop = sh0.limp * 1.75, sw = s && s.kind === 'pop' ? 1 + clamp((t - BAL.down) / BAL.snap, 0, 1) * 0.08 : 1;
    balloon(c, P, cfg, { air, k, x: BLV.nozX + jx, y: nozY, rot: flop + (REDUCED ? 0 : Math.sin(now / 700) * 0.03 * (1 - sh0.limp)) + jx * 0.012, sx: (1 + breathe) * sw, sy: (1 - breathe) * sw, mood, now, lw });
  }
  if (fly) {                                                        // the flight: up its way, shrinking, its air puffing out behind
    const { q, F } = fly, n = s.n, startSh = balloonShape(cfg, n), at2 = fly.at, pc = a.by === 'O' ? P.O : P.X;
    const tag = (x, y, label, z) => {                               // its points on a flag in the mover's color
      c.save(); c.translate(x, y); c.scale(z, z); c.font = `${Math.max(20 / u, 5.4)}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      const wd = c.measureText(label).width + 4.4; rr(c, -wd / 2, -4, wd, 8, 1.8); c.fillStyle = pc; c.fill(); ink(c, P, lw);
      c.fillStyle = P.ink; c.fillText(label, 0, 0.5); c.restore();
    };
    const side = x => (x > 62 ? -1 : 1);
    if (t < BAL.off) {                                              // the instant it is let go: it squashes down on the nozzle
      const z = t / BAL.off; balloon(c, P, cfg, { air: n, k, x: BLV.nozX, y: nozY, sx: 1 + 0.14 * z, sy: 1 - 0.16 * z, mood: 4, now, lw });
    } else if (q < 1) {
      const pos = fly.pos, pre = at2(Math.max(0, q - 0.02)), ang = Math.atan2(pos.x - pre.x, -(pos.y - pre.y) || -0.001), left = n * (1 - easeIn(q)) + 0.25;
      const life = BLV.puffLife, tt = fly.t;
      for (let i = Math.max(0, Math.ceil((tt - life) / BLV.puff)); i * BLV.puff <= tt; i++) {
        const age = tt - i * BLV.puff, pk = clamp(i * BLV.puff / F, 0, 1), pp = at2(pk), g = age / life, r = (0.9 + 2.6 * g) * (0.55 + 0.45 * startSh.f) * (1 - pk * 0.5);
        c.globalAlpha = (1 - g) * 0.85; c.fillStyle = P.paper; c.beginPath(); c.arc(pp.x + Math.sin(i * 2.4) * 1.2 * g, pp.y + 1 + g * 3, r, 0, 7); c.fill(); c.globalAlpha = (1 - g) * 0.5; ink(c, P, lw * 0.5);
      }
      c.globalAlpha = 1;
      const wob = Math.sin(tt / 34) * 0.1;
      balloon(c, P, cfg, { air: left, k, x: pos.x, y: pos.y, rot: ang * 0.9 + wob, sx: 1 - 0.06 + wob * 0.3, sy: 1.08, mood: q < 0.75 ? 4 : 3, now, lw, fly: true });
      c.globalAlpha = 0.5; for (const d of [-1.6, 0, 1.6]) { c.beginPath(); c.moveTo(pos.x + d - Math.sin(ang) * 1.5, pos.y + 2.2); c.lineTo(pos.x + d - Math.sin(ang) * 4, pos.y + 5.6 + Math.abs(d)); ink(c, P, lw * 0.6); } c.globalAlpha = 1;
      const cnt = Math.floor(s.pts * pos.up + 0.001);              // the points so far, counting up with the climb
      if (cnt >= 1) tag(clamp(pos.x + side(pos.x) * 19, 11, 89), pos.y - 6, '+' + cnt, 0.85);
    } else {
      const fall = fly.fall;
      if (peak) { const e = fly.end; c.setLineDash([1.4, 1.4]); c.beginPath(); c.moveTo(4, e.y); c.lineTo(96, e.y); c.globalAlpha = 0.5 * peak.k; ink(c, P, lw * 0.8); c.setLineDash([]); c.globalAlpha = 1; tag(clamp(e.x + side(e.x) * 19, 12, 88), e.y - 6, '+' + peak.pts, 0.85 + 0.35 * back(peak.k)); }
      scrap(c, P, k, fly.pos.x, fly.pos.y, 0.15 + (1 - fall) * Math.sin(fall * 16) * 0.9, lw);
    }
  }
  if (burst != null && burst < BAL.pop) {                           // the burst: a star, the word, the rubber flying
    const sh = balloonShape(cfg, s.n), cx = BLV.nozX, cy = nozY - 2.5 - sh.ry, g = burst / BAL.pop, R = Math.max(sh.rx, sh.ry) * 1.25;
    for (let i = 0; i < BLV.shreds; i++) {
      const a0 = i * 2.39996 + (s.n || 0), sp = 0.035 + 0.02 * ((i * 7) % 5) / 4, tt = burst, x = cx + Math.cos(a0) * sp * tt * (1 - g * 0.35) * sh.rx / 8, y = cy + Math.sin(a0) * sp * tt * sh.ry / 9 + 0.00006 * tt * tt;
      if (y < G + 3) { c.globalAlpha = 1 - g * g; scrap(c, P, s.k, x, Math.min(y, G + 2.6), a0 + tt / 90, lw * 0.9); }
    }
    c.globalAlpha = 1;
    if (burst < 520) {
      const z = burst < 110 ? back(burst / 110) : 1, fade = clamp(1 - (burst - 340) / 180, 0, 1);
      c.globalAlpha = fade; star(c, cx, cy, R * z, R * 0.62 * z, 11, -0.3); c.fillStyle = P.paper; c.fill(); ink(c, P, lw * 1.2);
      star(c, cx, cy, R * 0.7 * z, R * 0.42 * z, 11, 0.1); c.fillStyle = mixCol(hex(P, s.k), P.paper, 0.35); c.fill();
      c.font = `${Math.max(22 / u, Math.min(11, R * 0.62))}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(cx, cy + 0.6); c.rotate(-0.12); c.scale(z, z);
      c.lineWidth = lw * 2.2; c.strokeStyle = P.paper; c.strokeText('POP!', 0, 0); c.fillStyle = P.ink; c.fillText('POP!', 0, 0); c.restore(); c.globalAlpha = 1;
    }
    scrap(c, P, s.k, BLV.nozX + 0.6, nozY - 0.4, 1.2, lw * 0.9);     // its knot, still on the nozzle
  }
  c.restore();
  return moving && !REDUCED;
});

const riskText = r => (r <= 0 ? 'safe' : `${Math.round(r)}% burst risk`);
const swap = (was, now, at) => (was === now || at == null ? now : `<span class="tu" style="--u:${at}ms">${was}</span><span class="tf" style="--f:${at}ms">${now}</span>`);

export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const c = balloonCfg(mini), goal = c.target, s = a && a.bl ? a.bl : null, o = { view, locked, turn }, t = mini.turn;
  const rest = !s && !t && mini.last && mini.last.kind !== 'pump' ? mini.last : null;
  const by = s ? a.by : t ? t.by : turn, n = s ? (s.kind === 'pump' ? s.n : 0) : t ? t.n : 0, n0 = s && s.kind !== 'go' ? s.n - 1 : s ? s.n : n;   // n0: the air before this move
  const F = s && s.kind === 'go' ? BAL.off + balloonFly(s.pts) + BAL.hang : 0, P0 = BAL.down + BAL.snap;
  const tal = p => {
    const bank = mini.bank[p], mine = by === p; let bar, num = `<b>${bank}</b>`;
    if (s && mine && s.kind === 'go') { const was = bank - s.pts; bar = gaugeBar({ goal, now: bank, was, at: F, ms: BAL.count, pend: s.pts, pendFrom: was, pendAt: F, pendMs: BAL.count, fate: 'bank' }); num = `<b class="cnt" data-from="${was}" data-delay="${F}" data-ms="${BAL.count}">${bank}</b>`; }
    else bar = gaugeBar({ goal, now: bank });                     // nothing of the air's worth while it is pumped
    return arcTally(p, o, `<span class="wtal">${bar}<span class="npts" aria-label="${bank} of ${goal} points">${num}<small>/${goal}</small></span></span>`);
  };
  const say = !s ? (rest && (view || d) ? (rest.kind === 'go' ? [`Up it goes! +${rest.pts}`, 'ok'] : ['Pop! Nothing this turn', 'no']) : null)
    : s.kind === 'go' ? [`Up it goes! +${s.pts}`, 'ok', F] : s.kind === 'pop' ? ['Pop! Nothing this turn', 'no', P0] : null;
  const line = say ? `<p ${lateAt('blline ' + say[1], say[2])} role="status">${say[0]}</p>` : '<p class="blline"></p>';
  // The buttons say what they said until the pump's air is in (nothing of a move shows before its moment).
  const over = !!s && s.kind !== 'pump', T = s && s.kind === 'pump' ? BAL.swell : null;
  const full = k => k >= c.max, enough = k => k > 0 && mini.bank[by] + balloonPts(c, k) >= goal;
  const pumpSub = k => (full(k) ? 'full!' : enough(k) ? 'enough to win' : riskText(balloonPop(c, k + 1)));
  const goSub = k => (k ? 'watch it fly' : '');                  // never its points: those show only as it flies
  const kNow = over ? n0 : n, stuck = !over && (full(n) || enough(n));
  const pump = `<button class="big ${by} blb" data-act="move" ${mv('pump')}${locked || over || stuck ? ' disabled' : ''}>Pump<small>${over ? pumpSub(n0) : swap(pumpSub(n0), pumpSub(n), T)}</small></button>`;
  const letgo = `<button class="big bank blb" data-act="move" ${mv('go')}${locked || over || !kNow ? ' disabled' : ''}>Let go<small>${over ? goSub(s.kind === 'go' ? s.n : n0) : swap(goSub(n0), goSub(n), T)}</small></button>`;
  src = { mini, a: s ? a : null, by, rest };
  go();
  const label = s && s.kind === 'go' ? `The balloon flew to ${s.pts}` : s && s.kind === 'pop' ? 'The balloon burst' : n ? `A balloon with ${n} pump${n === 1 ? '' : 's'} of air` : 'An empty balloon on the pump';
  return `<div class="g-bl pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="blbox"><div class="blfield"><canvas class="blcv" role="img" aria-label="${label}"></canvas></div></div>${line}<div class="blbtns">${pump}${letgo}</div></div>`;
}

// The miniature: the balloon as it stands on the pump (bigger and paler the more air it holds), beside each player's bar.
const MINI = ['var(--sea)', 'var(--purple)', 'var(--felt-teal)', 'var(--felt-pink)', 'var(--green)'];
export function miniature(mini, final) {
  const c = balloonCfg(mini), n = mini.turn ? mini.turn.n : 0, sh = balloonShape(c, Math.max(n, 0.45)), k = 17 / BLV.r1, rx = (sh.rx * k).toFixed(1), ry = (sh.ry * k).toFixed(1), cy = (40 - sh.ry * k).toFixed(1);
  const col = MINI[(mini.k || 0) % MINI.length], fill = `color-mix(in srgb, ${col}, var(--paper) ${Math.round(sh.pale * 100)}%)`;
  const art = `<svg viewBox="0 0 44 48"><path d="M3 46h38" stroke="var(--ink)" stroke-width="2.4" stroke-linecap="round"/><path d="M8 33V24.500M4.300 24.500h7.400" fill="none" stroke="var(--ink)" stroke-width="2.200" stroke-linecap="round"/><rect x="4.500" y="33" width="7" height="13" rx="1.500" fill="var(--felt-teal)" stroke="var(--ink)" stroke-width="1.800"/><path d="M11.500 43.500h9" fill="none" stroke="var(--ink)" stroke-width="1.800" stroke-linecap="round"/><path d="M20.5 46v-4.5h3V46z" fill="var(--stone)" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="22" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="var(--ink)" stroke-width="2.2"/><ellipse cx="${(22 - sh.rx * k * 0.45).toFixed(1)}" cy="${(40 - sh.ry * k * 1.45).toFixed(1)}" rx="${(sh.rx * k * 0.16).toFixed(1)}" ry="${(sh.ry * k * 0.22).toFixed(1)}" fill="var(--paper)" opacity=".85"/><path d="M20.6 42.3 22 39.800l1.400 2.500z" fill="${col}" stroke="var(--ink)" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
  return thumbArt(art, barRows(mini.bank, c.target), 'tblw', `Balloon Launch: X ${mini.bank.X}, O ${mini.bank.O} of ${c.target} points${n ? `, a balloon with ${n} pump${n === 1 ? '' : 's'} of air` : ''}`);
}
// The line under the game's name while a balloon is on the pump.
export function heldSub(mini, turn, f, a) { return isYou(turn) ? `<b class="${turn}">Your</b> balloon` : `<b class="${turn}">${N(turn)}</b>'s balloon`; }
export function moveText(f, who) {
  const s = f.bl || {};
  return f.note === 'pop' ? `${who}'s balloon burst` : f.note === 'go' ? `${who} let go: +${s.pts}` : `${who} pumped`;
}
// A pump: the stroke's hiss and the rubber's creak, higher the fuller it is; a burst: the bang; let go: the air
// sputtering out all the way up (a long flight sputters twice), then its points counted on.
export function sounds(f, add, won, mini, last) {
  const s = f.bl || {};
  if (f.note === 'go') { const F = balloonFly(s.pts || 0); add('bnFly', BAL.off, clamp(1.25 - F / 2400, 0.7, 1.2)); if (F > 1500) add('bnFly', BAL.off + F - 1050, 1.15); add('bank', BAL.off + balloonFly(s.pts || 0) + BAL.hang); return; }
  add('bnPump', 0);
  if (f.note === 'pop') { add('bnPop', BAL.down + BAL.snap); return; }
  add('bnCreak', BAL.down, clamp(0.8 + 0.09 * (s.n || 1), 0.8, 1.9));
}
