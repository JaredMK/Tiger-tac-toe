// Marching Band: the drawing and its moments (the screen and the taps: ui/eye.js, `beat`). A band marches on the spot: a
// step a beat while the drummer plays, then a step a tap once the sticks are on the ground. The answer: the drummer's beats
// and the player's side by side on two staves.
import * as R from './rules.js';
import { cloud, dot, ease, eyeView, face, fillInk, rr, text, SKIN } from '../../ui/eye.js';
const HATS = 4;
function player(S, x, i, step, since, by) {                         // one of the band: 0 the drummer; since: ms from the last step
  const { c, P } = S, k = Math.exp(-since / 130), y = 47 - 2.6 * k, up = step % 2 ? 1 : -1, coat = i === 0 ? S.col : [P.sea, P.teal, P.purple][i - 1];
  c.lineWidth = 2.6; for (const s of [-1, 1]) { const lift = s === up ? 3.6 * k + 0.8 : 0; c.beginPath(); c.moveTo(x + s * 1.9, y - 9); c.lineTo(x + s * 1.9 + lift * 0.7, y - 4.6 - lift * 0.4); c.lineTo(x + s * 1.9, 50 - lift); c.stroke(); } c.lineWidth = S.lw;
  rr(c, x - 4.4, y - 21, 8.8, 13, 2.4); fillInk(c, coat); c.beginPath(); c.moveTo(x, y - 20); c.lineTo(x, y - 9); c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.stroke(); c.strokeStyle = P.ink; c.lineWidth = S.lw;
  face(c, x, y - 25, 4, SKIN[i % 4], P.ink, i === 0 && by === 'drop' ? 'wow' : 'ok'); rr(c, x - 3.8, y - 36, 7.6, 9, 1.4); fillInk(c, coat); c.beginPath(); c.moveTo(x - 4.6, y - 27.4); c.lineTo(x + 4.6, y - 27.4); c.lineWidth = 1.6; c.stroke(); c.lineWidth = S.lw; c.beginPath(); c.ellipse(x, y - 38.5, 1.7, 3.6, 0, 0, 7); fillInk(c, '#fff');
  if (i === 0) {
    rr(c, x - 6.4, y - 14, 12.8, 7.4, 1.4); fillInk(c, '#fff'); c.beginPath(); c.moveTo(x - 6, y - 8); for (let j = 0; j < 6; j++) c.lineTo(x - 6 + (j + 1) * 2, y - (j % 2 ? 8 : 12.6)); c.stroke(); c.beginPath(); c.ellipse(x, y - 14, 6.4, 1.8, 0, 0, 7); fillInk(c, P.stone);
    if (by !== 'drop') { const h = 6 * (1 - k); c.lineWidth = 1.3; c.beginPath(); c.moveTo(x - 7, y - 19 - h * 0.4); c.lineTo(x - 1.5, y - 14.5 - h * (up > 0 ? 1 : 0.4)); c.moveTo(x + 7, y - 19 - h * 0.4); c.lineTo(x + 1.5, y - 14.5 - h * (up < 0 ? 1 : 0.4)); c.stroke(); c.lineWidth = S.lw; }
  } else { c.save(); c.translate(x + 2, y - 22); c.rotate(-0.1 - 0.16 * k); c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(9, 0); c.stroke(); c.lineWidth = S.lw; c.beginPath(); c.moveTo(7, -0.8); c.lineTo(12, -3.4); c.lineTo(12, 3.4); c.lineTo(7, 0.8); c.closePath(); fillInk(c, P.stone); c.restore(); if (by === 'note' && k > 0.2) text(S, '♪', x + 15, y - 27 - 6 * (1 - k), 6, P.ink); }
}
function draw(S) {
  const { c, P, q, ph, t, l } = S;
  c.fillStyle = P.glass; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0); c.fillStyle = '#fff'; for (const [x, y, r] of [[12, 6, 3], [70, 2, 3.4]]) { cloud(c, x, y, r); c.fill(); }
  c.fillStyle = '#c9b7dd'; for (let i = 0; i < 9; i++) { const w = (S.x1 - S.x0) / 9, h = 17 + i * 5 % 11; c.fillRect(S.x0 + i * w, 49 - h, w - 1, h); }
  c.fillStyle = P.stone; c.fillRect(S.x0, 49, S.x1 - S.x0, 14); c.beginPath(); c.moveTo(S.x0, 49); c.lineTo(S.x1, 49); c.stroke();
  const drop = (q.lead - 0.45) * q.beat, taps = S.taps || [], T = ph === 'play' ? t : ph === 'show' ? 1e6 : -1;
  let step = 0, since = 1e6, by = null;
  if (ph === 'play') { const n = Math.min(q.lead, Math.floor(t / q.beat) + 1); step = n; since = t - (n - 1) * q.beat; if (t > drop) by = 'drop'; const made = taps.filter(x => x <= t); if (made.length) { step = q.lead + made.length; since = t - made[made.length - 1]; } }
  if (ph === 'show') by = 'drop';
  for (let i = 0; i < HATS; i++) player(S, 15 + i * 23, i, step, since, i === 0 ? by : ph === 'play' && taps.length ? 'note' : null);
  if (T > drop) { const k = Math.min(1, (T - drop) / 260); c.lineWidth = 1.4; for (const d of [-1, 1]) { c.save(); c.translate(15 + d * (6 + 2 * k), 28 + 26 * k * k); c.rotate(d * (0.5 + 2.4 * k)); c.beginPath(); c.moveTo(-3.6, 0); c.lineTo(3.6, 0); c.stroke(); c.restore(); } c.lineWidth = S.lw; }
  // the taps as they are made
  const n = q.taps, gap = Math.min(7, 80 / n), px = 50 - (n - 1) * gap / 2;
  if (ph !== 'show') { const made = taps.filter(x => x <= T).length; for (let i = 0; i < n; i++) dot(c, px + i * gap, 56.2, 2, i < made ? S.col : '#fff', true); }
  else if (l) {                                                     // two staves: the drummer's beat over the player's
    const mine = l.t || [], span = Math.max((n - 1) * q.beat, mine.length ? mine[mine.length - 1] - mine[0] : 0) || 1, k = ease(t / 350), X = ms => 15 + ms / span * 78 * k;
    c.save(); c.translate(0, Math.max(S.y0, -16)); rr(c, 2, 2, 96, 23, 3); fillInk(c, '#fff');
    c.lineWidth = 0.8; for (const y of [8.6, 18.4]) { c.beginPath(); c.moveTo(13, y); c.lineTo(95, y); c.stroke(); } c.lineWidth = S.lw;
    rr(c, 3.6, 6.6, 6.8, 5, 0.8); fillInk(c, '#fff'); c.beginPath(); c.ellipse(7, 6.8, 3.4, 1.2, 0, 0, 7); fillInk(c, P.stone); dot(c, 7, 18.4, 2.6, S.col, true);
    for (let i = 0; i < n; i++) dot(c, X(i * q.beat), 8.6, 2.1, P.green, true);
    mine.forEach(x => dot(c, X(x - mine[0]), 18.4, 2.1, S.col, true)); c.restore();
  }
  return ph === 'show' && t < 500;
}
const V = eyeView({
  type: 'marchband', name: 'Marching Band', cls: 'ey-mbd', R, unit: '%', beat: true, look: 'Start the band', go: 'Tap!',
  ask: q => ['Keep the beat going'], start: q => q.beat * 10,
  words: (l, q) => (l.off === 0 ? 'In perfect step!' : `${l.off}% too ${l.v < q.beat * 10 ? 'fast' : 'slow'}`),
  setSounds: (q, l) => [...Array.from({ length: q.lead }, (_, i) => ['eyDrum', i * q.beat]), ['eyDrop', (q.lead - 0.4) * q.beat], ...(l.t || []).map((x, i) => ['eyHorn', x, [1, 1.122, 1.26, 1.335, 1.498][(i + 1) % 5]])],
  showSounds: () => [], draw,
  icon: '<svg viewBox="0 0 60 44"><path d="M10 18v16c0 8 40 8 40 0V18z" fill="#fff" stroke="var(--ink)" stroke-width="2.500"/><path d="M11 34l8-13 8 17 8-17 8 17 6-14" fill="none" stroke="var(--ink)" stroke-width="2"/><ellipse cx="30" cy="18" rx="20" ry="6.500" fill="var(--stone)" stroke="var(--ink)" stroke-width="2.500"/><path d="M10 3l18 14M50 3L32 17" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/><path d="M10 3l18 14M50 3L32 17" stroke="var(--wood)" stroke-width="2.200" stroke-linecap="round"/></svg>',
});
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
