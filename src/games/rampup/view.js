// Ramp Up: the drawing and its moments (the screen: ui/eye.js). A skate ramp hinged at its foot, tilted by a drag; then the
// skater rolls in, goes up it and flies: landed (anywhere that scores) or a tumble. The angle asked for is drawn in green.
import * as R from './rules.js';
import { cloud, dot, ease, eyeView, face, fillInk, poly, rr, text, SKIN } from '../../ui/eye.js';
const { RU } = R, PX = 27, PY = 50, L = 36, RAD = Math.PI / 180;
const tip = a => [PX + L * Math.cos(a), PY - L * Math.sin(a)];
function skater(S, x, y, rot, mood) {
  const { c, P, col } = S; c.save(); c.translate(x, y); c.rotate(rot);
  dot(c, -3, -0.9, 1, '#fff', true); dot(c, 3, -0.9, 1, '#fff', true); c.lineWidth = 1.5; c.beginPath(); c.moveTo(-5.6, -3); c.quadraticCurveTo(-4.6, -2, -3.6, -2); c.lineTo(3.6, -2); c.quadraticCurveTo(4.6, -2, 5.6, -3); c.stroke();
  c.beginPath(); c.moveTo(-2.4, -2.4); c.lineTo(-1.6, -5.6); c.lineTo(0, -7); c.moveTo(2.4, -2.4); c.lineTo(2.4, -5.4); c.lineTo(0, -7); c.stroke();
  c.beginPath(); c.moveTo(0, -10); c.lineTo(-5, -11.5); c.moveTo(0, -10); c.lineTo(5, -12.5); c.stroke(); c.lineWidth = S.lw;
  rr(c, -1.9, -11.6, 3.8, 5.4, 1.5); fillInk(c, P.teal); face(c, 0.6, -13.8, 2.7, SKIN[2], P.ink, mood); c.beginPath(); c.arc(0.6, -14.4, 2.9, Math.PI, 0); c.closePath(); fillInk(c, col); c.restore();
}
function plank(S, a) {
  const { c, P } = S, [tx, ty] = tip(a);
  if (a > 0.03) { poly(c, [[PX, PY], [tx, ty], [tx, PY]]); fillInk(c, P.wood); c.save(); c.clip(); c.strokeStyle = 'rgba(22,18,16,.35)'; c.lineWidth = 0.8; c.beginPath(); for (let x = PX + 6; x < tx; x += 6) { c.moveTo(x, PY); c.lineTo(x, PY - (x - PX) * Math.tan(a)); } c.stroke(); c.restore(); }
  c.lineWidth = 3.4; c.beginPath(); c.moveTo(PX, PY); c.lineTo(tx, ty); c.stroke(); c.lineWidth = 1.7; c.strokeStyle = P.stone; c.beginPath(); c.moveTo(PX, PY); c.lineTo(tx, ty); c.stroke(); c.strokeStyle = P.ink; c.lineWidth = S.lw; dot(c, PX, PY, 1.6, P.cabinet, true);
}
function draw(S) {
  const { c, P, q, ph, t, v, l } = S;
  c.fillStyle = P.glass; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0); c.fillStyle = '#fff'; for (const [x, y, r] of [[14, 9, 3], [82, 14, 3.6], [52, -8, 4]]) { cloud(c, x, y, r); c.fill(); }
  c.fillStyle = '#b9cfd8'; for (let i = 0; i < 12; i++) { const x = S.x0 + i / 12 * (S.x1 - S.x0), h = 8 + i * 7 % 12; c.fillRect(x, 51 - h, (S.x1 - S.x0) / 12 - 1.4, h); }
  c.fillStyle = P.stone; c.fillRect(S.x0, 51, S.x1 - S.x0, 12); c.beginPath(); c.moveTo(S.x0, 51); c.lineTo(S.x1, 51); c.stroke();
  const a = (v == null ? 0 : v / 10) * RAD, [tx, ty] = tip(a);
  plank(S, a);
  if (ph !== 'show') { skater(S, 9, 51, 0, 'ok'); if (S.mine && v == null) { const k = 0.5 + 0.5 * Math.sin(S.now / 260); c.save(); c.globalAlpha = 0.4 + 0.5 * k; c.lineWidth = 1.6; c.beginPath(); c.arc(PX, PY, L + 6, -0.5, -0.06); c.stroke(); const e = [PX + (L + 6) * Math.cos(0.5), PY - (L + 6) * Math.sin(0.5)]; poly(c, [[e[0] - 3.4, e[1] - 3], [e[0] + 3.6, e[1] - 0.4], [e[0] - 1.6, e[1] + 2.4]]); c.fillStyle = P.ink; c.fill(); c.restore(); return true; } return false; }
  const ok = l.band < 3, up = Math.min(1, t / RU.roll), air = Math.max(0, Math.min(1, (t - RU.roll) / RU.air)), after = t - RU.roll - RU.air;
  if (t > RU.roll) {                                                // the angle asked for
    const w = q.deg * RAD, e = tip(w), k = ease((t - RU.roll) / 300); c.save(); c.globalAlpha = k; c.strokeStyle = P.green; c.lineWidth = 1.8; c.setLineDash([2.4, 2.8]); c.beginPath(); c.moveTo(PX, PY); c.lineTo(e[0] + 5 * Math.cos(w), e[1] - 5 * Math.sin(w)); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(PX, PY, 13, -w, 0); c.stroke(); c.restore();
    if (k > 0.5) text(S, q.deg + '°', PX + 21 * Math.cos(w / 2), PY - 1 - 21 * Math.sin(w / 2), 8.5, P.green);
  }
  if (up < 1) { const s = up * up * (L + 18) - 18; if (s < 0) skater(S, PX + s, 50, 0, 'ok'); else skater(S, PX + s * Math.cos(a), PY - 1.6 - s * Math.sin(a), -a, 'ok'); }
  else if (air < 1) { const d = 17, x1 = tx + d * Math.cos(a), y1 = ty - d * Math.sin(a) - 4, k = air, m = 1 - k, x = m * m * tx + 2 * m * k * x1 + k * k * 86, y = m * m * (ty - 1.6) + 2 * m * k * y1 + k * k * 51; skater(S, x, y, ok ? -a * m : -a + k * 5, ok ? 'ok' : 'wow'); }
  else if (ok) { skater(S, 86 + Math.min(4, after / 90), 51 - Math.abs(Math.sin(after / 170)) * 3 * Math.exp(-after / 300), 0, 'ok'); }
  else { const k = Math.min(1, after / 240); c.save(); c.globalAlpha = 1 - 0.6 * k; for (const d of [-1, 1]) { cloud(c, 86 + d * (4 + 4 * k), 50, 1.6 + k); c.fillStyle = '#fff'; c.fill(); } c.restore(); face(c, 84, 48, 2.8, SKIN[2], P.ink, 'sad'); c.beginPath(); c.arc(84, 47.4, 3, Math.PI, 0); c.closePath(); fillInk(c, S.col); rr(c, 86, 46.6, 6, 4, 1.6); fillInk(c, P.teal); c.save(); c.translate(74, 49.6); c.rotate(0.2); c.lineWidth = 1.5; c.beginPath(); c.moveTo(-5, 0); c.lineTo(5, 0); c.stroke(); c.restore(); for (let i = 0; i < 3; i++) text(S, '★', 84 + 5 * Math.cos(after / 240 + i * 2.1), 41 + 1.4 * Math.sin(after / 240 + i * 2.1), 3.2, P.purple); }
  return after < 900;
}
const V = eyeView({
  type: 'rampup', name: 'Ramp Up', cls: 'ey-rmp', R, unit: '°', go: 'Send it!',
  ask: q => ['Set the ramp to', q.deg + '°'], start: () => 0, at: (x, y) => Math.atan2(PY - y, Math.max(0.001, x - PX)) / RAD * 10,
  words: (l, q) => (l.band === 0 ? 'Nailed it!' : l.band < 3 ? 'Landed!' : 'Wipeout!') + (l.off >= 0.5 ? ` ${Math.round(l.off)}° too ${l.v > q.deg * 10 ? 'steep' : 'flat'}` : ` Yours was ${(l.v / 10).toFixed(0)}°`),
  showSounds: (q, l) => [['eyRoll', 0], ['blWhoosh', RU.roll], [l.band < 3 ? 'eyBounce' : 'eyThump', RU.roll + RU.air]], draw,
  icon: '<svg viewBox="0 0 60 44"><path d="M6 39h42V13z" fill="var(--wood)" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><path d="M16 39v-6M26 39V27M36 39V21" stroke="var(--ink)" stroke-width="1.500"/><g transform="rotate(-32 26 20)"><path d="M14 19c1 2 3 2 4 2h16c1 0 3 0 4-2" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round"/><circle cx="20" cy="24" r="2" fill="#fff" stroke="var(--ink)" stroke-width="1.500"/><circle cx="32" cy="24" r="2" fill="#fff" stroke="var(--ink)" stroke-width="1.500"/></g></svg>',
});
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
