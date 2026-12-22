// Bird Song: the drawing and its moments (the screen: ui/eye.js). Three birds on a branch: a low one at the left, a high one
// at the right, and the player's in the middle, its note on the slider; a tap on a bird hears it again. With the picture
// version on (the eye in the corner; on by itself when the game's sound is off) every note is a shade too, dark for low and
// light for high, and the middle bird is to be the shade halfway: the same puzzle, the same guess, the same scoring.
import * as R from './rules.js';
import { cloud, dot, ease, eyeDraft, eyeView, fillInk, poly, text } from '../../ui/eye.js';
import { SND, ownPress } from '../../audio/sound.js';
import { KEY } from '../../ui/config.js';
import { render } from '../../ui/render.js';
import { mixCol } from '../../ui/runner.js';
const { BS } = R, PIC = KEY + '.birdpic', NOTE = c => Math.pow(2, (c - 1000) / 1200), LOW = '#14323c', HIGH = '#e6f6f4';
let pic = null;                                                     // the player's own choice; none: with the sound off
const picture = () => { if (pic == null) { try { const v = localStorage.getItem(PIC); if (v === '1' || v === '0') pic = v === '1'; } catch (e) { /* (none) */ } } return pic == null ? SND.muted : pic; };
export const birdShade = (q, v) => mixCol(LOW, HIGH, 0.08 + 0.84 * (v - q.lo) / (q.hi - q.lo));
const song = { b: null, t0: -1e9 };                                 // the bird heard last on this phone: its beak
const sing = (b, v) => { song.b = b; song.t0 = performance.now(); SND.play('eyBird', { rate: NOTE(v) }); };
const AT = q => [[q.first, 0], [q.first === 'a' ? 'b' : 'a', BS.sing + BS.rest]];
function bird(S, x, y, r, fill, open, me, dir) {
  const { c, P } = S, b = open ? Math.sin(open * 18) * 0.6 : 0;
  poly(c, [[x - dir * r * 0.7, y], [x - dir * r * 1.9, y + r * 0.5], [x - dir * r * 1.6, y + r * 0.95], [x - dir * r * 0.5, y + r * 0.6]]); fillInk(c, fill);
  c.lineWidth = 1.2; c.beginPath(); for (const d of [-1, 1]) { c.moveTo(x + d * r * 0.3, y + r * 0.9); c.lineTo(x + d * r * 0.3, y + r * 1.35); } c.stroke(); c.lineWidth = S.lw;
  c.beginPath(); c.ellipse(x, y - b, r, r * 1.02, 0, 0, 7); fillInk(c, fill);
  const g = open ? 2.2 : 0.4, bx = x + dir * r * 0.86, by = y - r * 0.22 - b; poly(c, [[bx, by - 1.4], [bx + dir * 5, by - g], [bx, by + 0.3]]); fillInk(c, P.wood); poly(c, [[bx, by], [bx + dir * 4.4, by + g], [bx, by + 1.8]]); fillInk(c, P.wood);
  dot(c, x + dir * r * 0.4, y - r * 0.38 - b, r * 0.24, '#fff', true); dot(c, x + dir * r * 0.46, y - r * 0.38 - b, r * 0.11, P.ink, false);
  if (me) { c.save(); c.translate(x, y - r * 0.98 - b); c.beginPath(); c.arc(0, 0.6, r * 0.56, Math.PI, 0); c.closePath(); fillInk(c, S.col); c.lineWidth = 1.6; c.beginPath(); c.moveTo(-r * 0.6, 0.7); c.lineTo(dir * r * 0.95, 0.7); c.stroke(); c.restore(); } else { c.beginPath(); c.moveTo(x, y - r - b); c.quadraticCurveTo(x - dir * 2, y - r - 3.4 - b, x - dir * 4.4, y - r - 2.4 - b); c.lineWidth = 1.3; c.stroke(); c.lineWidth = S.lw; }
  if (open) { c.save(); c.globalAlpha = Math.max(0, 1 - open); text(S, '♪', x + dir * (r + 6 + open * 3), y - r - 1 - open * 5, 9); c.restore(); }
}
function draw(S) {
  const { c, P, q, ph, t, v } = S, pics = picture(), at = AT(q), say = {};
  c.fillStyle = P.glass; c.fillRect(S.x0, S.y0, S.x1 - S.x0, 70 - S.y0); c.fillStyle = '#fff'; for (const [x, y, r] of [[20, 9, 3.4], [60, 3, 3]]) { cloud(c, x, y, r); c.fill(); }
  c.lineWidth = 5.6; c.beginPath(); c.moveTo(S.x0 - 2, 53); c.quadraticCurveTo(50, 46.6, S.x1 + 2, 51); c.stroke(); c.lineWidth = 3.8; c.strokeStyle = P.wood; c.stroke(); c.strokeStyle = P.ink; c.lineWidth = S.lw;
  for (const [x, y, d] of [[8, 54, 1], [36, 52, -1], [66, 51.4, 1], [94, 52, -1]]) { c.save(); c.translate(x, y); c.rotate(d * 0.6); c.beginPath(); c.ellipse(0, 4, 2, 4.4, 0, 0, 7); fillInk(c, P.green); c.restore(); }
  const sg = (b, from) => { const u = (t - from) / BS.sing; if (u >= 0 && u < 1) say[b] = Math.max(0.001, u); };
  if (ph === 'look') for (const [b, from] of at) sg(b, from);
  if (ph === 'show') { sg('m', 0); }
  if (ph === 'set' || ph === 'idle') { const u = (S.now - song.t0) / BS.sing; if (u < 1) say[song.b] = Math.max(0.001, u); }
  const seen = ph !== 'idle' && !(ph === 'look'), hid = '#c3cdd0', sh = (b, x) => (!pics ? hid : seen || say[b] ? birdShade(q, x) : hid);
  bird(S, 20, 38, 9.4, sh('a', q.a), say.a, false, 1); bird(S, 80, 36.4, 7, sh('b', q.b), say.b, false, -1);
  const mid = (q.a + q.b) / 2, showT = ph === 'show' && t > 900;
  bird(S, 50, 36, 8.2, v == null ? (pics ? '#fff' : hid) : sh('m', v), say.m, true, 1);
  if (showT) {                                                      // the bird that had it: the true note, under the player's
    const u = (t - 900) / BS.sing, k = ease((t - 900) / 260); c.save(); c.translate(50, 13 - (1 - k) * 20); c.beginPath(); c.arc(0, 0, 6.6, 0, 7); c.restore(); bird({ ...S, col: P.green }, 50, 12 - (1 - k) * 22, 5.4, pics ? birdShade(q, mid) : P.green, u < 1 ? Math.max(0.001, u) : 0, false, 1);
  }
  if (!pics && ph !== 'idle') { text(S, 'LOW', 20, 57, 5); text(S, 'HIGH', 80, 57, 5); }
  return ph === 'show' ? t < 1700 : S.now - song.t0 < BS.sing + 50;
}
const EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12c5-8 15-8 20 0-5 8-15 8-20 0z"/><circle cx="12" cy="12" r="3.200" fill="currentColor"/></svg>';
let lastNote = 0;
const V = eyeView({
  type: 'birdsong', name: 'Bird Song', cls: 'ey-bsg', R, unit: '%', look: () => (picture() ? 'See the birds' : 'Hear the birds'), go: 'Lock it in', dial: true,
  ask: () => [picture() ? 'Find the shade halfway' : 'Find the note halfway'], start: q => Math.round((q.lo + q.hi) / 2),
  words: (l, q) => (l.off === 0 ? 'Exactly halfway!' : `${l.off}% too ${l.v < (q.a + q.b) / 2 ? (picture() ? 'dark' : 'low') : picture() ? 'light' : 'high'}`),
  moved(v) { const n = performance.now(); if (n - lastNote > 220) { lastNote = n; sing('m', v); } },
  let(v) { lastNote = performance.now(); sing('m', v); },
  tap(x, L) { if (x < 34) sing('a', L.q.a); else if (x > 66) sing('b', L.q.b); else if (L.v != null) sing('m', L.v); redraw(); },
  extra: () => `<button class="eyeye${picture() ? ' on' : ''}" data-act="ey-pic" aria-pressed="${picture()}" aria-label="Picture version, for playing without sound">${EYE}</button>`,
  actions: { 'ey-pic': () => { ownPress(); SND.play('eyTick'); pic = !picture(); try { localStorage.setItem(PIC, pic ? '1' : '0'); } catch (e) { /* (this visit's alone) */ } render(); } },
  peekSounds: q => AT(q).map(([b, at]) => ['eyBird', at, NOTE(q[b])]), showSounds: (q, l) => [['eyBird', 0, NOTE(l.v)], ['eyBird', 900, NOTE((q.a + q.b) / 2)]], draw,
  icon: '<svg viewBox="0 0 60 44"><path d="M2 38h56" stroke="var(--ink)" stroke-width="5" stroke-linecap="round"/><path d="M14 22L2 28l3 5 12-3z" fill="var(--sky)" stroke="var(--ink)" stroke-width="2.500" stroke-linejoin="round"/><circle cx="24" cy="24" r="11.500" fill="var(--sky)" stroke="var(--ink)" stroke-width="2.500"/><path d="M34 18l9-3-7 6 7 4-9-1z" fill="var(--wood)" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round"/><circle cx="28" cy="20" r="2.600" fill="#fff" stroke="var(--ink)" stroke-width="1.800"/><path d="M48 14V4l7-1v9" fill="none" stroke="var(--ink)" stroke-width="2.200"/><circle cx="46.500" cy="14" r="2.400" fill="var(--ink)"/><circle cx="53.500" cy="12" r="2.400" fill="var(--ink)"/></svg>',
});
const redraw = () => { if (eyeDraft()) render(); };
export const { ownLine, replay, screen, actions, miniature, moveText, sounds, wonAt } = V;
