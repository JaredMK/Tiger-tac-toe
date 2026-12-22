// Lumberjack: the drawing and its moments (the screen: ui/eye.js). A log on two trestles, a lumberjack behind it with the
// saw where the player drags it; then the saw goes through, the log comes apart, and a green flag stands at the place asked for.
import * as R from './rules.js';
import { dot, ease, eyeView, face, fillInk, poly, rr, text, SKIN } from '../../ui/eye.js';
const { LJ } = R, Y0 = 34, Y1 = 46, BARK = '#a8703f', CUT = '#eccb9a';
function bit(S, a, b, endL, endR) {                                 // a length of log from a to b
  const { c } = S; if (b - a < 0.4) return;
  c.beginPath(); c.moveTo(a, Y0); c.lineTo(b, Y0); c.ellipse(b, (Y0 + Y1) / 2, 2.2, (Y1 - Y0) / 2, 0, -Math.PI / 2, Math.PI / 2); c.lineTo(a, Y1); c.ellipse(a, (Y0 + Y1) / 2, 2.2, (Y1 - Y0) / 2, 0, Math.PI / 2, Math.PI * 1.5); c.closePath(); fillInk(c, BARK);
  c.save(); c.clip(); c.strokeStyle = 'rgba(22,18,16,.35)'; c.lineWidth = 0.7; c.beginPath(); for (let i = 0; i * 9 < b - a + 9; i++) for (const [d, y] of [[0, 3], [4, 6.2], [1, 9]]) { c.moveTo(a + i * 9 + d, Y0 + y); c.lineTo(a + i * 9 + d + 4, Y0 + y); } c.stroke(); c.restore();
  const face2 = x => { c.beginPath(); c.ellipse(x, (Y0 + Y1) / 2, 2.2, (Y1 - Y0) / 2, 0, 0, 7); fillInk(c, CUT); c.save(); c.lineWidth = 0.5; c.beginPath(); c.ellipse(x, (Y0 + Y1) / 2, 1.1, 3, 0, 0, 7); c.stroke(); c.restore(); };
  if (endR) face2(b); if (endL) face2(a);
}
function draw(S) {
  const { c, P, q, ph, t, v, l } = S, a = q.x / 10, w = q.len / 10, X = f => a + f / 1000 * w;
  c.fillStyle = '#cfe6d2'; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0);
  for (let i = 0; i < 13; i++) { const x = S.x0 + (i + 0.5) / 13 * (S.x1 - S.x0), h = 20 + i * 11 % 15; c.fillStyle = i % 2 ? '#8dbb93' : '#a4cba8'; poly(c, [[x, 50 - h - 6], [x - 7, 51], [x + 7, 51]]); c.fill(); }
  c.fillStyle = '#7cc466'; c.fillRect(S.x0, 50, S.x1 - S.x0, 14); c.beginPath(); c.moveTo(S.x0, 50); c.lineTo(S.x1, 50); c.stroke();
  const show = ph === 'show', sawing = show && t < LJ.saw, done = show && t >= LJ.saw, x = v == null ? a + w + 0 : X(v), px = v == null ? Math.min(92, a + w * 0.5) : Math.max(8, Math.min(92, x)), dy = sawing ? 3.2 * Math.sin(t / 46) : 0, deep = show ? ease(t / LJ.saw) : 0;
  // the lumberjack, behind the log
  c.lineWidth = S.lw; rr(c, px - 7, 21, 14, 20, 4); fillInk(c, P.green); c.save(); c.clip(); c.fillStyle = 'rgba(22,18,16,.28)'; for (let i = 0; i < 3; i++) { c.fillRect(px - 6 + i * 5, 20, 1.7, 22); c.fillRect(px - 8, 24 + i * 5, 16, 1.7); } c.restore();
  face(c, px, 15, 5, SKIN[0], P.ink, done && l.band === 3 ? 'sad' : 'ok'); c.beginPath(); c.arc(px, 16.4, 5, 0.1, Math.PI - 0.1); c.quadraticCurveTo(px, 15.8, px + 5, 16.8); c.closePath(); fillInk(c, P.wood2); c.beginPath(); c.arc(px, 18.2, 1.3, 0.2, Math.PI - 0.2); c.strokeStyle = '#fff'; c.stroke(); c.strokeStyle = P.ink;
  c.beginPath(); c.arc(px, 12.6, 5.2, Math.PI, 0); c.closePath(); fillInk(c, S.col); rr(c, px - 5.8, 11.4, 11.6, 2.6, 1.2); fillInk(c, '#fff'); dot(c, px, 7, 1.5, '#fff', true);
  for (const tx of [a + w * 0.14, a + w * 0.86]) { c.lineWidth = 2; c.beginPath(); c.moveTo(tx - 4, 57); c.lineTo(tx + 3.4, 43); c.moveTo(tx + 4, 57); c.lineTo(tx - 3.4, 43); c.stroke(); c.lineWidth = S.lw; }
  if (done) {                                                       // the two lengths come apart
    const k = ease((t - LJ.saw) / LJ.fall), left = v < 500; for (const side of [0, 1]) { const small = (side === 0) === left; c.save(); c.translate((side ? 1 : -1) * k * 1.6, 0); if (small) { const pv = side ? a + w * 0.86 : a + w * 0.14; c.translate(pv, Y1); c.rotate((side ? -1 : 1) * k * 0.13); c.translate(-pv, -Y1); } if (side) bit(S, x, a + w, true, true); else bit(S, a, x, false, true); c.restore(); }
  } else bit(S, a, a + w, false, true);
  // the saw: a blade down through the log at the cut, held at its top
  if (!done) {
    c.save(); if (v == null) { c.globalAlpha = 1; } const sx = v == null ? px : x, top = v == null ? 21 : 25 + dy + deep * 4; c.translate(sx, top);
    c.beginPath(); c.moveTo(-1.8, 0); c.lineTo(1.8, 0); c.lineTo(1.8, v == null ? 9 : 25); for (let i = v == null ? 3 : 9; i >= 0; i--) { c.lineTo(-1.8, i * 2.7 + 1.3); c.lineTo(-0.6, i * 2.7); } c.closePath(); fillInk(c, '#e3e8ee'); rr(c, -3.4, -5, 6.8, 6, 2); fillInk(c, P.wood); c.restore();
    if (v != null && !sawing) { c.save(); c.strokeStyle = S.col; c.lineWidth = 1.1; c.beginPath(); c.moveTo(x, Y0 - 1.5); c.lineTo(x, Y1 + 1.5); c.stroke(); c.restore(); }
  }
  if (sawing) for (let i = 0; i < 9; i++) { const u = (t / 340 + i / 9) % 1, d = (i * 7 % 9 - 4) * u * 1.5; dot(c, x + d, Y1 - 3 + u * 13, 0.7, CUT, false); }
  if (show && t > LJ.saw + LJ.fall * 0.6) { const m = X(q.at), k = ease((t - LJ.saw - LJ.fall * 0.6) / 200); c.save(); c.globalAlpha = k; c.strokeStyle = P.green; c.lineWidth = 1.5; c.beginPath(); c.moveTo(m, Y0 - 2); c.lineTo(m, 51); c.stroke(); c.restore(); text(S, q.ask, m, 55, 8, P.green); }
  return show ? t < LJ.saw + LJ.fall + 300 : false;
}
const V = eyeView({
  type: 'lumberjack', name: 'Lumberjack', cls: 'ey-ljk', R, unit: '%', go: 'Saw!',
  ask: q => ['Cut from the left at', q.ask], start: () => 500, at: (x, y, q) => (x * 10 - q.x) / q.len * 1000,
  words: (l, q) => (l.off === 0 ? 'Right on the line!' : `Cut at ${(l.v / 10).toFixed(1)}%` + (q.ask.includes('/') ? ` · ${q.ask} is ${(q.at / 10).toFixed(1)}%` : ` · ${l.off}% off`)),
  showSounds: () => [['eySaw', 0], ['eySnap', LJ.saw]], draw,
  icon: '<svg viewBox="0 0 60 44"><path d="M8 20h44c5 0 5 16 0 16H8z" fill="#a8703f" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><ellipse cx="9" cy="28" rx="4.500" ry="8" fill="#eccb9a" stroke="var(--ink)" stroke-width="2.500"/><path d="M34 9h7v30l-7-3 3-3-3-3 3-3-3-3 3-3-3-3z" fill="#e3e8ee" stroke="var(--ink)" stroke-width="2.200" stroke-linejoin="round"/><rect x="31" y="2" width="13" height="9" rx="3" fill="var(--wood-2)" stroke="var(--ink)" stroke-width="2.500"/></svg>',
});
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
