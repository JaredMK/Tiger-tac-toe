// Croc Bite: the drawing and its moments (the screen: ui/eye.js). A croc's head at the water's edge: the jaws open for a
// moment about their hinge, snap shut, and open again for the answer with the angle drawn in them and the guess over it.
import * as R from './rules.js';
import { dot, ease, eyeView, fillInk, poly, text } from '../../ui/eye.js';
const { CB } = R, HX = 42, HY = 39, L = 33, RAD = Math.PI / 180, GRN = '#6fae4f', DK = '#4f8a3a';
function jaw(S, a, up) {                                            // one jaw, its biting edge along the angle a (degrees up from level)
  const { c } = S, s = up ? -1 : 1; c.save(); c.translate(HX, HY); c.rotate(-a * RAD);
  c.fillStyle = '#fff'; for (let i = 0; i < 6; i++) { const x = 8 + i * 4.2; poly(c, [[x, 0], [x + 3.4, 0], [x + 1.7, -s * (i % 2 ? 2.4 : 3.4)]]); fillInk(c, '#fff'); }
  c.beginPath(); c.moveTo(-3, 0); c.lineTo(L, 0); c.quadraticCurveTo(L + 3, s * 1.5, L, s * (up ? 6 : 4)); c.quadraticCurveTo(L - 6, s * (up ? 6.5 : 4.6), 14, s * (up ? 6.5 : 6)); c.quadraticCurveTo(6, s * (up ? 13 : 8), -5, s * (up ? 10 : 8)); c.closePath(); fillInk(c, up ? GRN : DK);
  if (up) { dot(c, L - 2, -4.6, 1, S.P.ink, false); dot(c, 6, -9.5, 4.4, GRN, true); dot(c, 6.6, -9.8, 2.8, '#fff', true); dot(c, 7.4, -9.6, 1.3, S.P.ink, false); for (let i = 0; i < 3; i++) dot(c, 16 + i * 4.5, -4.8, 0.7, DK, false); }
  c.restore();
}
const wedge = (c, r, lo, hi) => { c.beginPath(); c.moveTo(HX, HY); c.arc(HX, HY, r, -hi * RAD, -lo * RAD); c.closePath(); };
function draw(S) {
  const { c, P, q, ph, t } = S;
  c.fillStyle = '#cfe8c9'; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0);
  c.strokeStyle = DK; c.lineWidth = 1.4; for (let i = 0; i < 26; i++) { const x = S.x0 + (i * 37 % 101) / 101 * (S.x1 - S.x0), h = 9 + i * 13 % 14; c.beginPath(); c.moveTo(x, 47); c.quadraticCurveTo(x, 47 - h * 0.6, x + (i % 2 ? 2 : -2), 47 - h); c.stroke(); }
  c.fillStyle = P.sky; c.fillRect(S.x0, 46, S.x1 - S.x0, 20); c.strokeStyle = P.ink; c.lineWidth = S.lw; c.beginPath(); c.moveTo(S.x0, 46); c.lineTo(S.x1, 46); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.8)'; c.beginPath(); for (let i = 0; i < 7; i++) { const x = S.x0 + (i + 0.4) / 7 * (S.x1 - S.x0), y = 51 + (i % 3) * 3; c.moveTo(x, y); c.lineTo(x + 6, y); } c.stroke(); c.strokeStyle = P.ink;
  let k = 0;
  if (ph === 'look') k = t < CB.open ? ease(t / CB.open) : t < CB.open + q.look ? 1 : 1 - ease((t - CB.open - q.look) / CB.shut);
  if (ph === 'show') k = ease(t / 520);
  const a = q.deg * k, hi = a, lo = 0;                                 // (the lower jaw level with the ground, the upper one opening from it)
  // the body: a neck running off to the left, half in the water
  c.beginPath(); c.moveTo(S.x0 - 2, HY - 5); c.quadraticCurveTo(HX - 16, HY - 14, HX - 1, HY - 11); c.quadraticCurveTo(HX + 6, HY, HX - 1, HY + 9); c.quadraticCurveTo(HX - 20, HY + 15, S.x0 - 2, HY + 16); c.closePath(); fillInk(c, GRN);
  for (let x = HX - 9; x > S.x0 - 6; x -= 7) { poly(c, [[x - 3, HY - 10.6], [x, HY - 16.5], [x + 3, HY - 11.4]]); fillInk(c, DK); }
  if (a > 1) { wedge(c, 17, lo, hi); fillInk(c, P.pink); }
  jaw(S, lo, false); jaw(S, hi, true);
  c.fillStyle = GRN; c.beginPath(); c.arc(HX - 2, HY, 6.4, 0, 7); c.fill(); c.beginPath(); c.arc(HX - 1, HY, 2.2, 0, 7); c.stroke();
  if (ph === 'look' && t > CB.open + q.look + CB.shut) { c.beginPath(); for (const d of [-26, 0, 26]) { const x = Math.cos((d - 4) * RAD), y = Math.sin((d - 4) * RAD); c.moveTo(HX + x * 39, HY + y * 39); c.lineTo(HX + x * 44, HY + y * 44); } c.stroke(); }
  if (ph === 'show' && t > 420) {
    const g = S.v; c.save(); c.globalAlpha = 0.45; wedge(c, 28, 0, g); c.fillStyle = S.col; c.fill(); c.restore();
    c.lineWidth = 1.4; c.strokeStyle = S.P.ink; c.setLineDash([2, 2.4]); wedge(c, 28, 0, g); c.stroke(); c.setLineDash([]);
    c.strokeStyle = P.green; c.lineWidth = 2; c.beginPath(); c.arc(HX, HY, 36.5, -hi * RAD, -lo * RAD); c.stroke(); c.strokeStyle = P.ink; c.lineWidth = S.lw;
    text(S, q.deg + '°', HX + 47 * Math.cos(Math.min(45, a / 2) * RAD), HY - 47 * Math.sin(Math.min(45, a / 2) * RAD), 11, P.green);
  }
  return ph === 'show' && t < 700;
}
const V = eyeView({
  type: 'crocbite', name: 'Croc Bite', cls: 'ey-croc', R, unit: '°', look: 'Open wide!', go: 'Lock it in', dial: true, num: v => v + '°',
  ask: () => ['How wide?'], start: () => 75, words: (l, q) => (l.off === 0 ? `Exactly ${q.deg}°!` : `You said ${l.v}° · it was ${q.deg}°`),
  peekSounds: q => [['eyCreak', 0], ['eySnap', CB.open + q.look + CB.shut - 30]], showSounds: () => [['eyCreak', 60]], draw,
  icon: '<svg viewBox="0 0 60 44"><path d="M14 24L52 6c4 0 5 4 2 7L22 26z" fill="#6fae4f" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><path d="M14 25l38 11c4 2 2 6-2 6L10 38z" fill="#4f8a3a" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><path d="M28 23l2 4 2-6 2 4 3-6 2 4 3-6M28 29l3-2 2 4 3-2 2 4 3-2" fill="#fff" stroke="var(--ink)" stroke-width="1.500" stroke-linejoin="round"/><circle cx="20" cy="16" r="5.500" fill="#fff" stroke="var(--ink)" stroke-width="2.500"/><circle cx="21.500" cy="16" r="2" fill="var(--ink)"/><path d="M2 22c6-6 12-6 14-3l-2 18C8 40 2 38 2 38z" fill="#6fae4f" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/></svg>',
});
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
