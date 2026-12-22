// Full House: the drawing and its moments (the screen: ui/eye.js). The house seen from the stage: rows of seats, a crowd
// in some of them, a curtain across it all. For the answer the curtain opens again and the crowd puts its hands up one by
// one as they are counted.
import * as R from './rules.js';
import { dot, ease, eyeView, fillInk, rr, text, SKIN } from '../../ui/eye.js';
const { FH } = R, CW = 96 / FH.cols, RH = 5.9, HAIR = ['#3a2a22', '#8f5f36', '#161210', '#6b6b78', '#c98a4a'], COUNT = [280, 960];
function fan(S, i, up) {
  const { c, P } = S, row = Math.floor(i / FH.cols), x = 2 + (i % FH.cols + 0.5) * CW, y = 12.5 + row * RH, z = (i * 7 + row * 3) % 11, cl = [P.sea, P.green, P.purple, P.pink, P.teal, P.cabinet][z % 6];
  c.lineWidth = S.lw * 0.7;
  c.beginPath(); c.arc(x, y + 4.4, 2.9, Math.PI, 0); c.closePath(); fillInk(c, cl);
  if (up) { c.beginPath(); c.moveTo(x - 2.4, y + 3); c.lineTo(x - 3, y - 1.4); c.moveTo(x + 2.4, y + 3); c.lineTo(x + 3, y - 1.4); c.lineWidth = 1.1; c.stroke(); c.lineWidth = S.lw * 0.7; }
  dot(c, x, y, 1.95, SKIN[(i * 5 + row) % 4], true); c.beginPath(); c.arc(x, y - 0.3, 2, Math.PI * 1.02, Math.PI * 1.98); c.closePath(); c.fillStyle = HAIR[z % 5]; c.fill(); c.stroke();
}
function draw(S) {
  const { c, P, q, ph, t } = S;
  c.fillStyle = '#3b3357'; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0);
  const k = ph === 'look' ? (t < FH.open ? ease(t / FH.open) : 1 - ease((t - FH.open - q.look) / FH.open)) : ph === 'show' ? ease(t / FH.open) : 0;
  const n = ph === 'show' ? Math.round(q.n * Math.max(0, Math.min(1, (t - COUNT[0]) / COUNT[1]))) : 0;
  if (k > 0) {
    for (let r = 0; r < FH.rows; r++) { c.fillStyle = r % 2 ? '#4a4170' : '#443b67'; c.fillRect(S.x0, 9.5 + r * RH, S.x1 - S.x0, RH); }
    const on = new Set(q.seats), upTo = new Set(q.seats.slice().sort((a, b) => a - b).slice(0, n));
    for (let i = 0; i < FH.rows * FH.cols; i++) { const x = 2 + (i % FH.cols + 0.5) * CW, y = 12.5 + Math.floor(i / FH.cols) * RH; c.lineWidth = S.lw * 0.6; rr(c, x - 2.9, y - 0.6, 5.8, 5, 1.6); fillInk(c, '#6d5fa0'); if (on.has(i)) fan(S, i, upTo.has(i)); }
    c.lineWidth = S.lw;
  }
  // the curtain, in two halves
  const w = (S.x1 - S.x0) / 2, open = k * 49.4;                   // (right off the seats: nobody is behind it)
  for (const d of [-1, 1]) {
    const x = d < 0 ? S.x0 - open : 50 + open; c.beginPath(); c.rect(x, S.y0, w, 62 - S.y0); fillInk(c, P.teal);
    c.save(); c.clip(); c.fillStyle = 'rgba(22,18,16,.16)'; for (let i = 0; i < 9; i++) c.fillRect(x + i * w / 9 + w / 18, S.y0, w / 24, 70 - S.y0); c.restore();
    c.fillStyle = P.stone; c.beginPath(); c.rect(x, 56.5, w, 2); c.fill(); c.stroke();
  }
  // the valance over it
  c.beginPath(); c.moveTo(S.x0, S.y0); c.lineTo(S.x0, 6); const m = 8, sw = (S.x1 - S.x0) / m; for (let i = 0; i < m; i++) c.quadraticCurveTo(S.x0 + (i + 0.5) * sw, 11, S.x0 + (i + 1) * sw, 6); c.lineTo(S.x1, S.y0); c.closePath(); fillInk(c, P.purple);
  if (ph === 'show' && t > COUNT[0] - 80) { rr(c, 39, 1, 22, 13, 3); fillInk(c, '#fff'); text(S, String(n), 50, 8, 10, n === q.n ? P.green : P.ink, null); }
  return ph === 'show' && t < COUNT[0] + COUNT[1] + 200;
}
const V = eyeView({
  type: 'fullhouse', name: 'Full House', cls: 'ey-fhs', R, unit: '%', look: 'Curtain up!', go: 'Lock it in', dial: true, num: v => String(v),
  ask: () => ['How many people?'], start: () => 45, words: (l, q) => `You said ${l.v} · there were ${q.n}`,
  peekSounds: q => [['eyCreak', 0], ['blWhoosh', FH.open + q.look]], showSounds: () => [['eyCreak', 0], ...[0, 1, 2, 3, 4, 5].map(i => ['eyTick', COUNT[0] + i * 150, 1 + i * 0.08]), ['eyCheer', COUNT[0] + COUNT[1]]], draw,
  icon: '<svg viewBox="0 0 60 44"><rect x="2" y="2" width="56" height="40" rx="3" fill="#3b3357" stroke="var(--ink)" stroke-width="2.500"/><g stroke="var(--ink)" stroke-width="1.800"><path d="M17 26a5 5 0 0 1 10 0zM33 26a5 5 0 0 1 10 0z" fill="var(--sea)"/><circle cx="22" cy="17" r="3.600" fill="#f2c9a0"/><circle cx="38" cy="17" r="3.600" fill="#9a6440"/><path d="M25 40a5 5 0 0 1 10 0z" fill="var(--purple)"/><circle cx="30" cy="31" r="3.600" fill="#d79b6c"/></g><path d="M2 3h14c0 14-3 26-6 38H2zM58 3H44c0 14 3 26 6 38h8z" fill="var(--felt-teal)" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/></svg>',
});
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
