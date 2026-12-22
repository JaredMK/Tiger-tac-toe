// Patio Job: the drawing and its moments (the screen: ui/eye.js). A garden from above: the patio to be laid and one tile
// beside it at the same scale. For the answer the tiles go down row by row with the count running.
import * as R from './rules.js';
import { ease, eyeView, fillInk, rr, text } from '../../ui/eye.js';
const { PJ } = R, U = 3.05, OX = 100 - PJ.w * U - 1.5, OY = 7, LAY = [200, 1250];
function draw(S) {
  const { c, P, q, ph, t } = S, on = (x, y) => x >= 0 && y >= 0 && x < PJ.w && y < PJ.h && q.m[y * PJ.w + x], X = x => OX + x * U, Y = y => OY + y * U;
  c.fillStyle = '#7cc466'; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0); c.strokeStyle = '#5fa84c'; c.lineWidth = 0.9; c.beginPath(); for (let i = 0; i < 90; i++) { const x = S.x0 + (i * 61 % 97) / 97 * (S.x1 - S.x0), y = S.y0 + (i * 37 % 89) / 89 * (60 - S.y0); c.moveTo(x - 0.9, y - 1.6); c.lineTo(x, y); c.lineTo(x + 0.9, y - 1.6); } c.stroke(); c.strokeStyle = P.ink;
  c.fillStyle = '#e9d3a4'; for (let y = 0; y < PJ.h; y++) for (let x = 0; x < PJ.w; x++) if (on(x, y)) c.fillRect(X(x) - 0.05, Y(y) - 0.05, U + 0.1, U + 0.1);
  const k = ph === 'show' ? Math.max(0, Math.min(1, (t - LAY[0]) / LAY[1])) : 0, cells = q.n * 4, upTo = Math.round(k * cells);
  if (k > 0) { let n = 0; c.lineWidth = 0.6; for (let ty = 0; ty < PJ.h; ty += 2) for (let tx = 0; tx < PJ.w; tx += 2) for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (on(tx + a, ty + b) && n++ < upTo) { c.fillStyle = ((tx + ty) / 2) & 1 ? '#8fb9cc' : '#a9cddc'; c.fillRect(X(tx + a) - 0.05, Y(ty + b) - 0.05, U + 0.1, U + 0.1); c.beginPath(); if (!a) { c.moveTo(X(tx), Y(ty + b)); c.lineTo(X(tx), Y(ty + b + 1)); } if (!b) { c.moveTo(X(tx + a), Y(ty)); c.lineTo(X(tx + a + 1), Y(ty)); } c.stroke(); } }
  c.lineWidth = 1.5; c.beginPath(); for (let y = 0; y < PJ.h; y++) for (let x = 0; x < PJ.w; x++) if (on(x, y)) { if (!on(x - 1, y)) { c.moveTo(X(x), Y(y)); c.lineTo(X(x), Y(y + 1)); } if (!on(x + 1, y)) { c.moveTo(X(x + 1), Y(y)); c.lineTo(X(x + 1), Y(y + 1)); } if (!on(x, y - 1)) { c.moveTo(X(x), Y(y)); c.lineTo(X(x + 1), Y(y)); } if (!on(x, y + 1)) { c.moveTo(X(x), Y(y + 1)); c.lineTo(X(x + 1), Y(y + 1)); } } c.stroke(); c.lineWidth = S.lw;
  // the one tile
  const tx = Math.max(S.x0 + 2.5, OX - 14), ty = 24; c.fillStyle = 'rgba(22,18,16,.3)'; c.fillRect(tx + 1, ty + 1.2, 2 * U, 2 * U); c.beginPath(); c.rect(tx, ty, 2 * U, 2 * U); fillInk(c, '#a9cddc'); text(S, '1 tile', tx + U + 1, ty + 2 * U + 5, 5.2);
  if (k > 0) { const z = k === 1 ? 1 + 0.25 * Math.exp(-(t - LAY[0] - LAY[1]) / 120) : 1; rr(c, 42, 0.5, 26, 13, 3); fillInk(c, '#fff'); text(S, String(Math.round(upTo / 4)), 55, 7.4, 10 * z, k === 1 ? P.green : P.ink, null); }
  return ph === 'show' && t < LAY[0] + LAY[1] + 500;
}
const V = eyeView({
  type: 'patiojob', name: 'Patio Job', cls: 'ey-pjb', R, unit: '%', go: 'Lock it in', dial: true, num: v => String(v),
  ask: () => ['How many tiles?'], start: () => 40, words: (l, q) => `You said ${l.v} · it took ${q.n}`,
  showSounds: () => Array.from({ length: 10 }, (_, i) => ['eyTile', LAY[0] + i * LAY[1] / 10, 0.9 + i * 0.03]), draw,
  icon: '<svg viewBox="0 0 60 44"><rect width="60" height="44" rx="4" fill="#7cc466"/><path d="M6 6h30v12h18v20H24V28H6z" fill="#e9d3a4" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><path d="M6 6h20v11H6z" fill="#a9cddc" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><path d="M16 6v11" stroke="var(--ink)" stroke-width="2"/></svg>',
});
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
