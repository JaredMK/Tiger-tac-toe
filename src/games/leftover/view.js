// Leftover Pizza: the drawing and its moments (the screen: ui/eye.js). A pizza box from above: its lid opens on what is
// left and shuts again. For the answer the pieces slide together from the top of the box, so the share can be read, with
// the guess as a dashed line.
import * as R from './rules.js';
import { dot, ease, eyeView, fillInk, rr, text } from '../../ui/eye.js';
const { LP } = R, CX = 50, CY = 30, RR = 23, TAU = Math.PI * 2, A = x => x / 1000 * TAU - Math.PI / 2;
function piece(S, from, to) {                                       // a piece from `from` to `to` (tenths of a percent round)
  const { c } = S, a = A(from), b = A(to), sec = r => { c.beginPath(); if (to - from < 999) c.moveTo(CX, CY); c.arc(CX, CY, r, a, b); c.closePath(); };
  sec(RR); fillInk(c, '#c98a4a'); sec(RR - 3); c.fillStyle = '#f3cf94'; c.fill(); c.save(); sec(RR - 3); c.clip();
  for (let i = 0; i < 26; i++) { const g = from + (i * 137.5 % 100) / 100 * (to - from), r = 4 + (i * 53 % 100) / 100 * 14, x = CX + r * Math.cos(A(g)), y = CY + r * Math.sin(A(g)); if (i * 40 > to - from + 120) break; if (i % 3 === 0) { dot(c, x, y, 2, '#5d9b45', false); dot(c, x, y, 1.1, '#f3cf94', false); } else if (i % 3 === 1) { dot(c, x, y, 1.5, S.P.ink, false); dot(c, x, y, 0.6, '#f3cf94', false); } else { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 2.1, Math.PI, 0); c.fill(); c.fillRect(x - 0.6, y - 0.2, 1.2, 1.9); } }
  c.restore(); sec(RR); c.stroke();
}
function draw(S) {
  const { c, P, q, ph, t } = S;
  c.fillStyle = P.feltBlue; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0); c.fillStyle = 'rgba(255,255,255,.14)'; for (let x = Math.floor(S.x0 / 10); x * 10 < S.x1; x++) for (let y = Math.floor(S.y0 / 10); y < 7; y++) if ((x + y) & 1) c.fillRect(x * 10, y * 10, 10, 10);
  const k = ph === 'look' ? (t < LP.open ? ease(t / LP.open) : 1 - ease((t - LP.open - q.look) / LP.open)) : ph === 'show' ? ease(t / LP.open) : 0;
  rr(c, 23, 3, 54, 54, 2.5); fillInk(c, '#cfa06a'); rr(c, 25.5, 5.5, 49, 49, 1.5); fillInk(c, '#f1e2c6');
  if (k > 0) {
    const m = ph === 'show' ? ease((t - 420) / 420) : 0; let at = 0;
    const parts = q.cut.map(([a, b]) => { const w = b - a, r = { a: ((a % 1000) + 1000) % 1000, w, to: at }; at += w; return r; });
    for (const p of parts) { let d = p.to - p.a; if (d > 500) d -= 1000; if (d < -500) d += 1000; const f = p.a + d * m; piece(S, f, f + p.w); }
    if (ph === 'show' && t > 800) { c.strokeStyle = P.green; c.lineWidth = 2; c.beginPath(); c.arc(CX, CY, RR + 1.6, A(0), A(q.left * 10)); c.stroke(); c.strokeStyle = '#fff'; c.lineWidth = 3.4; const g = A(S.v * 10), e = [CX + 27 * Math.cos(g), CY + 27 * Math.sin(g)]; c.beginPath(); c.moveTo(CX, CY); c.lineTo(e[0], e[1]); c.stroke(); c.strokeStyle = S.by === 'O' ? '#b8860b' : S.col; c.lineWidth = 1.8; c.setLineDash([2.4, 2.4]); c.beginPath(); c.moveTo(CX, CY); c.lineTo(e[0], e[1]); c.stroke(); c.setLineDash([]); c.strokeStyle = P.ink; c.lineWidth = S.lw; text(S, q.left + '%', CX, CY, 13, P.green); }
  }
  if (k < 1) {                                                      // the lid, swung up about the box's far edge
    c.save(); c.translate(0, 3); c.scale(1, Math.max(0.02, 1 - k)); rr(c, 22, 0, 56, 55, 2.5); fillInk(c, '#dcb17c'); c.restore();
    if (k < 0.35) { c.save(); c.globalAlpha = 1 - k / 0.35; c.beginPath(); c.arc(CX, CY, 15, 0, 7); c.stroke(); c.beginPath(); c.moveTo(CX, CY); c.lineTo(CX + 15, CY); c.moveTo(CX, CY); c.lineTo(CX + 7.5, CY - 13); c.stroke(); c.beginPath(); c.moveTo(CX, CY); c.arc(CX, CY, 15, -Math.PI / 3, 0); c.closePath(); fillInk(c, P.pink); text(S, 'PIZZA', CX, CY + 20.5, 7, P.ink, null); c.restore(); }
  }
  return ph === 'show' && t < 1000;
}
const V = eyeView({
  type: 'leftover', name: 'Leftover Pizza', cls: 'ey-lpz', R, unit: '', look: 'Open the box!', go: 'Lock it in', dial: true, num: v => v + '%',
  ask: () => ['How much is left?'], start: () => 50, words: (l, q) => `You said ${l.v}% · it was ${q.left}%`,
  peekSounds: q => [['eyCreak', 0], ['eySnap', 2 * LP.open + q.look - 60]], showSounds: () => [['eyCreak', 0], ['blWhoosh', 430]], draw,
  icon: '<svg viewBox="0 0 60 44"><path d="M30 22V3a19 19 0 1 0 19 19z" fill="#c98a4a" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><path d="M27 25V8a15 15 0 1 0 17 17z" fill="#f3cf94"/><circle cx="21" cy="17" r="2.600" fill="#5d9b45"/><circle cx="18" cy="27" r="2.400" fill="var(--ink)"/><circle cx="29" cy="33" r="2.600" fill="#5d9b45"/><circle cx="37" cy="28" r="2.200" fill="var(--ink)"/></svg>',
});
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
