// Tippy Tray: the drawing and its moments (the screen: ui/eye.js). A lopsided pudding on a tray across two stools, a
// waiter's finger under it where the player drags it. Then the stools go: the tray stands on the finger, leans, or tips
// its pudding off on the heavy side; a green wedge shows where it would have balanced.
import * as R from './rules.js';
import { dot, ease, eyeView, fillInk, poly, rr } from '../../ui/eye.js';
const { TT } = R, X0 = 11, W = 78, TY = 36, H = 0.27, X = v => X0 + v / 1000 * W;
function draw(S) {
  const { c, P, q, ph, t, v, l } = S;
  c.fillStyle = '#f7e6cf'; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0); c.fillStyle = '#efd8b8'; for (let i = 0; i * 12 < S.x1 - S.x0; i += 2) c.fillRect(S.x0 + i * 12, S.y0, 12, 70 - S.y0);
  c.fillStyle = P.wood; c.fillRect(S.x0, 55, S.x1 - S.x0, 8); c.beginPath(); c.moveTo(S.x0, 55); c.lineTo(S.x1, 55); c.stroke();
  const show = ph === 'show', gone = show ? ease(t / 260) : 0, T = show ? Math.max(0, t - 260) : 0, fx = v == null ? 50 : X(v), dir = l && v < q.mid ? 1 : -1;
  const max = !l ? 0 : l.band === 0 ? 0 : l.band === 1 ? 4 : l.band === 2 ? 9 : 34, lean = show ? (l.band === 0 ? 3 * Math.sin(T / 90) * Math.exp(-T / 260) : dir * max * (l.band < 3 ? 1 - Math.exp(-T / 220) * Math.cos(T / 120) : ease(T / 420))) : 0;
  const slide = show && l.band === 3 ? Math.max(0, T - 330) : 0, off = slide > 0;
  if (gone < 1) for (const x of [X0 + 3, X0 + W - 3]) { c.save(); c.translate((x < 50 ? -1 : 1) * gone * 45, 0); c.lineWidth = 2; c.beginPath(); c.moveTo(x - 2, TY + 4); c.lineTo(x - 4, 55); c.moveTo(x + 2, TY + 4); c.lineTo(x + 4, 55); c.stroke(); c.lineWidth = S.lw; rr(c, x - 4.5, TY + 2, 9, 2.6, 1); fillInk(c, P.wood2); c.restore(); }
  // the hand: a sleeve in the player's colour, a glove, one finger up
  c.save(); if (v == null) c.globalAlpha = 0.6;
  rr(c, fx - 4.2, 52, 8.4, 14, 1); fillInk(c, S.col); rr(c, fx - 4.8, 50.5, 9.6, 3.6, 1.2); fillInk(c, '#fff'); rr(c, fx - 1.5, TY + 2.4, 3, 11, 1.5); fillInk(c, '#fff'); rr(c, fx - 4.2, 44.5, 8.4, 7, 2.8); fillInk(c, '#fff');
  c.beginPath(); c.moveTo(fx - 1.4, 47.5); c.lineTo(fx - 1.4, 50); c.moveTo(fx + 1.4, 47.5); c.lineTo(fx + 1.4, 50); c.stroke(); c.restore();
  const pud = () => {
    const p = q.h.map((h, i) => [X0 + i / (TT.k - 1) * W, TY - h * H]);
    poly(c, [[X0, TY], ...p, [X0 + W, TY]]); fillInk(c, P.pink);
    c.save(); poly(c, [[X0, TY], ...p, [X0 + W, TY]]); c.clip(); c.fillStyle = '#fff'; c.globalAlpha = 0.8; c.beginPath(); p.forEach((a, i) => (i ? c.lineTo(a[0], a[1]) : c.moveTo(a[0], a[1]))); for (let i = p.length - 1; i >= 0; i--) c.lineTo(p[i][0], p[i][1] + 2.4 + (i % 2)); c.closePath(); c.fill(); c.restore();
    let top = 0; q.h.forEach((h, i) => { if (h > q.h[top]) top = i; }); const [cx, cy] = p[top]; dot(c, cx, cy - 1.6, 1.9, P.purple, true); c.beginPath(); c.moveTo(cx, cy - 3.4); c.quadraticCurveTo(cx + 0.6, cy - 6, cx + 2.6, cy - 6.2); c.stroke();
  };
  c.save(); c.translate(fx, TY + 2); c.rotate(lean * Math.PI / 180); c.translate(-fx, -TY - 2);
  if (!off) pud();
  rr(c, X0 - 3, TY, W + 6, 2.4, 1.2); fillInk(c, P.stone);
  if (show && t > 900) { const m = X(q.mid); if (!off) { c.save(); c.strokeStyle = P.green; c.lineWidth = 1.3; c.setLineDash([2, 2.2]); c.beginPath(); c.moveTo(m, TY - 1); c.lineTo(m, TY - 27); c.stroke(); c.restore(); } poly(c, [[m, TY + 2.6], [m - 2.6, TY + 7], [m + 2.6, TY + 7]]); fillInk(c, P.green); }
  c.restore();
  if (off) { c.save(); const k = slide / 620, y = Math.min(k * k * 60, 60); c.translate(dir * k * 26, y); c.translate(50, TY); c.rotate(dir * (0.6 + k * 0.5)); c.translate(-50, -TY); pud(); c.restore(); }
  if (off && slide > 420) { const k = Math.min(1, (slide - 420) / 200), x = 50 + dir * 34; c.save(); c.scale(1, 1); c.beginPath(); for (let i = 0; i <= 12; i++) { const a = Math.PI + i / 12 * Math.PI, r = (i % 2 ? 1 : 0.7) * 13 * k; c.lineTo(x + Math.cos(a) * r * 1.3, 56 + Math.sin(a) * r * 0.55); } c.closePath(); fillInk(c, P.pink); c.restore(); }
  return show && t < 1900;
}
const V = eyeView({
  type: 'tippytray', name: 'Tippy Tray', cls: 'ey-ttr', R, unit: '%', go: 'Let go!',
  ask: () => ['Where does it balance?'], start: () => 500, at: x => (x - X0) / W * 1000,
  words: (l, q) => (l.band === 0 ? 'Perfect balance!' : `${l.band < 3 ? 'It holds!' : 'Splat!'} ${l.off >= 10 ? Math.round(l.off) : l.off}% too far ${l.v < q.mid ? 'left' : 'right'}`),
  showSounds: (q, l) => [['blWhoosh', 0], ...(l.band < 3 ? [['eyCreak', 330]] : [['eyCreak', 300], ['eyThump', 1010]])], draw,
  icon: '<svg viewBox="0 0 60 44"><path d="M8 24C9 14 18 17 22 9s12 2 16 5 12 1 14 10z" fill="var(--felt-pink)" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><rect x="3" y="24" width="54" height="4" rx="2" fill="var(--stone)" stroke="var(--ink)" stroke-width="2.500"/><path d="M27 43v-7c-3 0-3-3 0-3v-5h4v5h4v10z" fill="#fff" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/></svg>',
});
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
