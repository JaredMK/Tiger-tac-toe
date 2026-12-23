// Safety Net: the drawing and its moments (the screen: ui/eye.js). A cannon at the left, a bank of cloud over the rest of
// the field, the net where the player drags it. The part of the flight that was on show stays as puffs of smoke; then the
// daredevil drops out of the cloud: into the net (anywhere that scores) or onto the grass.
import * as R from './rules.js';
import { cloud, dot, ease, eyeView, face, fillInk, poly, rr, text, SKIN } from '../../ui/eye.js';
const { SN, snAt } = R, G = 45, X = x => x / 10, Y = up => G - up * 0.085, WAIT = 350;
function man(S, x, y, rot, mood) {
  const { c, P, col } = S; c.save(); c.translate(x, y); c.rotate(rot);
  poly(c, [[-1, -1.5], [-8, -3.5], [-7, 0], [-8.5, 3], [-1, 1.5]]); fillInk(c, P.purple);      // the cape
  rr(c, -4.5, -1.9, 7, 3.8, 1.8); fillInk(c, col);
  c.beginPath(); c.moveTo(1, -1); c.lineTo(6, -3.4); c.moveTo(1, 1); c.lineTo(6, 2.6); c.stroke();
  c.save(); c.translate(3.6, 0); c.rotate(-rot); face(c, 0, 0, 2.7, SKIN[0], P.ink, mood); c.beginPath(); c.arc(0, -0.5, 2.8, Math.PI, 0); c.closePath(); fillInk(c, '#fff'); c.restore();
  c.restore();
}
function net(S, x, sag, half) {
  const { c, P, col } = S, a = x - half, b = x + half;
  c.beginPath(); c.moveTo(a, G); c.lineTo(a - 1.5, 57); c.moveTo(b, G); c.lineTo(b + 1.5, 57); c.lineWidth = 1.6; c.stroke(); c.lineWidth = S.lw;
  c.save(); c.beginPath(); c.moveTo(a, G); c.quadraticCurveTo(x, G + sag, b, G); c.lineTo(b - 1, G + 5); c.quadraticCurveTo(x, G + 7 + sag, a + 1, G + 5); c.closePath(); c.fillStyle = 'rgba(255,255,255,.85)'; c.fill(); c.stroke(); c.clip();
  c.lineWidth = 0.4; c.beginPath(); for (let i = -half - 14; i < half + 14; i += 2.4) { c.moveTo(x + i, G - 2); c.lineTo(x + i + 14, G + 14); c.moveTo(x + i, G - 2); c.lineTo(x + i - 14, G + 14); } c.stroke(); c.restore();
  c.lineWidth = 1.8; c.strokeStyle = col; c.beginPath(); c.moveTo(a, G); c.quadraticCurveTo(x, G + sag * 2, b, G); c.stroke(); c.strokeStyle = P.ink; c.lineWidth = S.lw;
  for (const p of [a, b]) dot(c, p, G, 1.3, col, true);
}
function draw(S) {
  const { c, P, q, ph, t, v } = S, half = S.b[2], L = X(q.land), hx = X(snAt(q, q.seen)[0]);
  c.fillStyle = P.glass; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0);
  c.fillStyle = '#b7dcc0'; c.beginPath(); c.moveTo(S.x0, 50); for (let x = S.x0; x <= S.x1 + 4; x += 4) c.lineTo(x, 43 + 3 * Math.sin(x / 9) + 2 * Math.sin(x / 4 + 1)); c.lineTo(S.x1, 60); c.lineTo(S.x0, 60); c.fill();
  c.fillStyle = '#7cc466'; c.fillRect(S.x0, 51, S.x1 - S.x0, 12); c.beginPath(); c.moveTo(S.x0, 51); c.lineTo(S.x1, 51); c.stroke();
  const shown = ph === 'look' ? Math.min(q.seen, Math.max(0, t - WAIT) / SN.fly) : ph === 'idle' ? 0 : q.seen, flown = ph === 'show' ? Math.min(1, q.seen + t / SN.fly) : shown;
  for (let u = 0.03; u < shown; u += 0.045) { const [x, up] = snAt(q, u); dot(c, X(x), Y(up), 0.9, '#fff', false); c.lineWidth = 0.35; c.beginPath(); c.arc(X(x), Y(up), 0.9, 0, 7); c.stroke(); c.lineWidth = S.lw; }
  const caught = S.l && S.l.band < 3, after = ph === 'show' ? t - (1 - q.seen) * SN.fly : -1, air = (ph === 'look' && t > WAIT || ph === 'show') && flown < 1;
  const nx = v == null ? 72 : X(v), sag = caught && after >= 0 ? 3 + 7 * Math.exp(-after / 260) * Math.cos(after / 75) : 2;
  if (air) { const [x, up] = snAt(q, flown), slope = Math.atan2(-(4 * q.top * (1 - 2 * flown)) * 0.085, (q.land - SN.x0) / 10); man(S, X(x), Y(up), slope, 'wow'); }
  // the cloud: one bank from where the daredevil is lost to the scene's far side
  c.fillStyle = '#fff'; const x0 = hx - 1, w = S.x1 - x0 + 14;
  c.beginPath(); c.rect(x0 + 5, 8, w, 25); for (let i = 0; i * 9 < w + 9; i++) { c.moveTo(x0 + 6 + i * 9, 30); c.arc(x0 + 6 + i * 9, 30, 6.3 - (i % 2), 0, 7); c.moveTo(x0 + 8 + i * 9, 9); c.arc(x0 + 8 + i * 9, 9, 6.5 + (i % 3), 0, 7); } for (const [y, r] of [[15, 6], [23, 7]]) { c.moveTo(x0 + 5, y); c.arc(x0 + 5, y, r, 0, 7); }
  c.save(); c.lineWidth = S.lw * 2; c.stroke(); c.fill(); c.restore();
  c.strokeStyle = 'rgba(22,18,16,.18)'; c.beginPath(); for (let i = 0; i * 17 < w; i++) { c.moveTo(x0 + 17 + i * 17, 17 + (i % 2) * 6); c.arc(x0 + 14 + i * 17, 17 + (i % 2) * 6, 3, 0, 2.4); } c.stroke(); c.strokeStyle = P.ink;
  if (ph !== 'idle' && ph !== 'look') { c.save(); if (v == null) c.globalAlpha = 0.55; net(S, nx, sag, half); c.restore(); }
  // the cannon
  const kick = ph === 'look' && t > WAIT ? 3 * Math.exp(-(t - WAIT) / 120) : 0, ang = -Math.atan2(4 * q.top * 0.085, (q.land - SN.x0) / 10);
  c.save(); c.translate(6 - kick * 0.7, 46); c.rotate(ph === 'idle' ? -0.9 : ang); rr(c, -6, -4, 15, 8, 2.5); fillInk(c, P.cabinet); rr(c, 7, -4.8, 3, 9.6, 1); fillInk(c, P.stone); c.restore();
  dot(c, 5 - kick, 50, 4, P.wood, true); dot(c, 5 - kick, 50, 1.2, P.ink, false);
  if (ph === 'look' && t > WAIT && t < WAIT + 260) { c.save(); c.globalAlpha = 1 - (t - WAIT) / 260; cloud(c, X(SN.x0) + 3, 42, 3 + (t - WAIT) / 70); c.fillStyle = '#fff'; c.fill(); c.restore(); }
  if (ph === 'show' && flown >= 1) {
    if (caught) { const hop = Math.abs(Math.sin(after / 190)) * 9 * Math.exp(-after / 420); stand(S, L, G + sag * 0.6 - hop, true); }
    else { const k = Math.min(1, after / 260); c.save(); c.globalAlpha = 1 - k * 0.6; for (const d of [-1, 1]) { cloud(c, L + d * (3 + 5 * k), 53, 1.4 + k); c.fillStyle = P.stone; c.fill(); } c.restore(); sit(S, L, 52); for (let i = 0; i < 3; i++) text(S, '★', L + 5 * Math.cos(after / 240 + i * 2.1), 41 + 1.5 * Math.sin(after / 240 + i * 2.1), 3.2, P.purple); }
    if (after > 60) { c.save(); c.setLineDash([1.5, 1.5]); c.strokeStyle = P.green; c.lineWidth = 1; c.beginPath(); c.moveTo(L, G + 1); c.lineTo(L, 58); c.stroke(); c.restore(); poly(c, [[L, 54.5], [L - 2.4, 59], [L + 2.4, 59]]); fillInk(c, P.green); }
  }
  return ph === 'show' && after < 1500;
}
function stand(S, x, y, up) {
  const { c, P, col } = S; poly(c, [[x - 1.5, y - 7], [x - 6, y - 1.5], [x - 1, y - 2]]); fillInk(c, P.purple);
  c.beginPath(); c.moveTo(x - 1, y - 3); c.lineTo(x - 2, y); c.moveTo(x + 1, y - 3); c.lineTo(x + 2, y); c.lineWidth = 1.2; c.stroke(); if (up) { c.beginPath(); c.moveTo(x - 1.6, y - 7); c.lineTo(x - 5, y - 11); c.moveTo(x + 1.6, y - 7); c.lineTo(x + 5, y - 11); c.stroke(); } c.lineWidth = S.lw;
  rr(c, x - 2, y - 8, 4, 5.6, 1.6); fillInk(c, col); face(c, x, y - 10.4, 2.8, SKIN[0], P.ink); c.beginPath(); c.arc(x, y - 11, 2.9, Math.PI, 0); c.closePath(); fillInk(c, '#fff');
}
function sit(S, x, y) {
  const { c, P, col } = S; c.lineWidth = 1.3; c.beginPath(); c.moveTo(x, y - 1); c.lineTo(x + 5, y - 0.6); c.stroke(); c.lineWidth = S.lw; rr(c, x - 2, y - 6, 4, 5.8, 1.6); fillInk(c, col); face(c, x, y - 8.2, 2.8, SKIN[0], P.ink, 'sad'); c.beginPath(); c.arc(x, y - 8.8, 2.9, Math.PI, 0); c.closePath(); fillInk(c, '#fff');
}
const V = eyeView({
  type: 'safetynet', name: 'Safety Net', cls: 'ey-snet', R, unit: '%', look: 'Fire!', go: 'Set the net',
  ask: () => ['Where does the net go?'], start: () => 720, at: x => x * 10,
  words: (l, q) => (l.band === 0 ? 'Dead center!' : `${l.band < 3 ? 'Caught!' : 'Missed!'} ${l.off}% too ${l.v < q.land ? 'short' : 'far'}`),   // (which way to move the net next time)
  peekSounds: () => [['eyBoom', WAIT]], showSounds: (q, l) => [['blWhoosh', Math.max(0, (1 - q.seen) * SN.fly - 420)], [l.band < 3 ? 'eyBounce' : 'eyThump', (1 - q.seen) * SN.fly]], draw,
  icon: '<svg viewBox="0 0 60 44"><path d="M8 34C16 4 32 2 46 24" fill="none" stroke="var(--ink)" stroke-width="2.500" stroke-dasharray="3 5" stroke-linecap="round"/><path d="M30 30h28l-3 8H33z" fill="var(--paper)" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><path d="M36 30l6 8M44 30l-6 8M44 30l6 8M52 30l-6 8" stroke="var(--ink)" stroke-width="1.500"/><g transform="rotate(-52 8 34)"><rect x="1" y="29" width="18" height="10" rx="3" fill="var(--cabinet)" stroke="var(--ink)" stroke-width="2.500"/></g><circle cx="7" cy="38" r="4.500" fill="var(--wood)" stroke="var(--ink)" stroke-width="2.500"/></svg>',
});
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
