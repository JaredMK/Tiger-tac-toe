// Fruit Merge: the screen, the miniature, the move's words and sounds, and this phone's drop.
// One canvas (ui/stage.js): the glass jar with its fruit, the mover's fruit held over it and the next one in a bubble.
// A press anywhere on the game slides the held fruit along the top under the finger; letting go drops it (the move).
// A drop plays from its move alone: the view runs the rules' own simulation again from the jar before it (rules.js
// fmReplay: the same frames and merges as the server's) and shows them at the move's time: the fall, the landing's
// squash, every merge as a pop with a burst and a "+N" in the mover's colour rising off it. Nothing here is read by
// the rules. The fruit are original drawings (blueberry, cherry, grape, lime, orange, coconut, peach, melon).
import { FM, fmCfg, fmDrops, fmKind, fmLeft, fmReplay } from './rules.js';
import { ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { N, app, state } from '../../ui/app.js';
import { fxAt } from '../../ui/fx.js';
import { lateAt, arcTally } from '../../ui/progress.js';
import { runColours, runInputAt } from '../../ui/runner.js';
import { stage } from '../../ui/stage.js';
import { thumbArt, tokSvg } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is the drop: played from the flash
// The fruit's colours (body, shade, detail), smallest first: none of them a player's red or yellow.
export const FRUIT = [['#5b7be6', '#3f58bd', '#27367d'], ['#d9296b', '#a81750', '#5c8a2a'], ['#9a5ad6', '#7038ad', '#c9a2f2'], ['#a6d93a', '#7cab1f', '#e6f7a8'], ['#f7912a', '#cf6c0e', '#4f9a35'], ['#9a6a45', '#70482b', '#3d2515'], ['#ffb394', '#ee8b74', '#5c9a3a'], ['#3fae63', '#237a41', '#1c5c31']];
const TOP = 27, WALL = 4, BASE = 5;                                // the room over the rim (the held fruit), the glass's thickness, the jar's foot (jar units)
export const fmGeom = w => ({ vw: w + 2 * WALL, vh: TOP + FM.h + BASE, x0: WALL, y0: TOP });
const HZ = FM.hz, stepMs = 1000 / HZ;
const REP = new WeakMap();
const replayOf = g => { let r = REP.get(g); if (!r) { r = fmReplay(g); r.dropId = g.from.length; for (const e of r.events) e.t = e.s * stepMs; REP.set(g, r); } return r; };
let src = null, aim = 500, drag = null, pend = null, hooked = false;

// One fruit, drawn about (x, y) px with radius r px, turned by `rot` (it rolls as it moves), squashed by sy (1: round).
function fruit(c, k, x, y, r, rot, sy, P, alpha) {
  const [body, shade, det] = FRUIT[k] || FRUIT[0], lw = Math.max(1.6, r * 0.13);
  c.save(); c.translate(x, y); if (alpha != null) c.globalAlpha = alpha;
  if (sy && sy !== 1) c.scale(1 + (1 - sy) * 0.6, sy);
  c.fillStyle = body; c.strokeStyle = P.ink; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip();
  c.fillStyle = shade; c.beginPath(); c.arc(r * 0.28, r * 0.34, r * 1.02, 0.1, 2.3); c.arc(r * 0.02, r * 0.02, r * 0.98, 2.2, 0.2, true); c.fill();   // a crescent of shade, lower right
  c.rotate(rot || 0);
  c.strokeStyle = det; c.fillStyle = det; c.lineCap = 'round'; c.lineJoin = 'round';
  if (k === 0) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? 0.16 : 0.4) * r; c.lineTo(Math.cos(a) * q, -r * 0.42 + Math.sin(a) * q); } c.closePath(); c.fill(); }   // blueberry: its little crown
  else if (k === 2) { c.globalAlpha *= 0.55; for (const [dx, dy] of [[-0.36, -0.1], [0.3, -0.3], [0.08, 0.4]]) { c.beginPath(); c.arc(dx * r, dy * r, r * 0.3, 0, 7); c.fill(); } }   // grape: its bloom
  else if (k === 3) { c.globalAlpha *= 0.8; c.lineWidth = Math.max(1, r * 0.07); c.beginPath(); c.arc(0, 0, r * 0.7, 0, 7); c.stroke(); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7); c.lineTo(-Math.cos(a) * r * 0.7, -Math.sin(a) * r * 0.7); c.stroke(); } }   // lime: cut, its segments
  else if (k === 4) { c.globalAlpha *= 0.45; c.fillStyle = shade; for (const [dx, dy] of [[-0.45, 0.1], [-0.1, 0.5], [0.4, 0.15], [0.1, -0.15], [-0.3, -0.45], [0.5, -0.4], [0.55, 0.55]]) { c.beginPath(); c.arc(dx * r, dy * r, r * 0.055, 0, 7); c.fill(); } }   // orange: its pores
  else if (k === 5) { for (const [dx, dy] of [[-0.24, -0.34], [0.24, -0.34], [0, 0.02]]) { c.beginPath(); c.arc(dx * r, dy * r, r * 0.13, 0, 7); c.fill(); } c.globalAlpha *= 0.5; c.lineWidth = Math.max(1, r * 0.06); for (const dx of [-0.6, 0.6]) { c.beginPath(); c.moveTo(dx * r, r * 0.2); c.quadraticCurveTo(dx * r * 0.8, r * 0.6, dx * r * 0.4, r * 0.85); c.stroke(); } }   // coconut: its three eyes, its fibres
  else if (k === 6) { c.strokeStyle = shade; c.lineWidth = Math.max(1.2, r * 0.09); c.beginPath(); c.moveTo(0, -r); c.quadraticCurveTo(r * 0.34, -r * 0.2, r * 0.02, r * 0.5); c.stroke(); }   // peach: its cleft
  else if (k === 7) { c.lineWidth = r * 0.17; c.globalAlpha *= 0.85; for (const dx of [-0.62, -0.2, 0.22, 0.64]) { c.beginPath(); c.moveTo(dx * r * 0.9, -r); c.quadraticCurveTo(dx * r * 1.7, 0, dx * r * 0.9, r); c.stroke(); } }   // melon: its stripes
  c.restore();
  c.save(); c.rotate(rot || 0);
  if (k === 1) { c.strokeStyle = det; c.lineWidth = Math.max(1.4, r * 0.16); c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -r * 0.8); c.quadraticCurveTo(r * 0.1, -r * 1.5, r * 0.7, -r * 1.55); c.stroke(); }   // cherry: its stalk
  if (k === 4 || k === 6) { c.fillStyle = det; c.strokeStyle = P.ink; c.lineWidth = Math.max(1, lw * 0.6); c.beginPath(); c.moveTo(0, -r * 0.92); c.quadraticCurveTo(r * 0.5, -r * 1.5, r * 0.75, -r * 1.02); c.quadraticCurveTo(r * 0.3, -r * 0.8, 0, -r * 0.92); c.fill(); c.stroke(); }   // orange, peach: a leaf
  c.restore();
  c.strokeStyle = P.ink; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke();
  c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.ellipse(-r * 0.4, -r * 0.44, r * 0.2, r * 0.12, -0.7, 0, 7); c.fill();
  c.restore();
}
const text = (c, s, x, y, px, fill, P) => { c.font = `400 ${Math.round(px)}px Bangers, "Arial Black", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = Math.max(3, px * 0.24); c.strokeStyle = P.ink; c.strokeText(s, x, y); c.fillStyle = fill; c.fillText(s, x, y); };

const go = stage('canvas.fmcv', (c, W, H, now) => {
  if (!src) return false;
  const { mini, a, cfg } = src, P = runColours(), G = fmGeom(cfg.w), u = W / G.vw, X = x => (G.x0 + x) * u, Y = y => (G.y0 + y) * u, col = src.by === 'O' ? P.O : P.X;
  c.clearRect(0, 0, W, H);
  // the jar: its glass, its rim's lip and its foot
  const jx = X(0), jy = Y(0), jw = cfg.w * u, jh = FM.h * u, lw = Math.max(3, 1.1 * u);
  c.fillStyle = 'rgba(22,18,16,.16)'; c.beginPath(); c.ellipse(W / 2, Y(FM.h) + BASE * 0.55 * u, jw * 0.56, BASE * 0.5 * u, 0, 0, 7); c.fill();
  c.fillStyle = P.glass; c.beginPath(); c.rect(jx, jy - 4 * u, jw, jh + 4 * u); c.fill();   // (flat: the glass token, no sheen)
  // the fruit: the drop's frame at this moment, else the jar as it stands
  const g = a ? a.fm : null, rp = g ? replayOf(g) : null, at = g ? fxAt('move', a) : null, t = g ? (at == null ? Infinity : Math.max(0, now - at)) : 0;
  let list, more = false;
  if (rp) { const i = Math.min(rp.frames.length - 1, Math.floor(t / stepMs)); list = rp.frames[Math.max(0, i)]; more = t < g.ms + 900; }
  else list = mini.jar.map((q, i) => [q[0] / FM.Q, q[1] / FM.Q, q[2], FM.R[q[2]], i]);
  const born = {}, landed = rp ? rp.events.find(e => e.kind === 'land') : null;
  if (rp) for (const e of rp.events) if (e.kind === 'merge') born[e.id] = e.t;
  c.save(); c.beginPath(); c.rect(jx, 0, jw, jy + jh); c.clip();
  for (const q of list) {
    const b = born[q[4]], pop = b != null && t - b < 260 ? 1 + 0.2 * Math.sin(Math.PI * Math.max(0, t - b) / 260) : 1;
    const sq = landed && rp && q[4] === rp.dropId && t >= landed.t && t - landed.t < 170 ? 1 - 0.16 * Math.sin(Math.PI * (t - landed.t) / 170) : 1;
    fruit(c, q[2], X(q[0]), Y(q[1]) + (1 - sq) * q[3] * u, q[3] * u * pop, q[0] / q[3], sq, P);
  }
  c.restore();
  // the glass over the fruit: the walls, the rim
  c.strokeStyle = P.ink; c.lineWidth = lw; c.lineJoin = 'round'; c.lineCap = 'round';
  c.beginPath(); c.moveTo(jx - lw / 2 - 2.2 * u, jy - 5.5 * u); c.lineTo(jx - lw / 2, jy - 2.5 * u); c.lineTo(jx - lw / 2, jy + jh + lw / 2); c.lineTo(jx + jw + lw / 2, jy + jh + lw / 2); c.lineTo(jx + jw + lw / 2, jy - 2.5 * u); c.lineTo(jx + jw + lw / 2 + 2.2 * u, jy - 5.5 * u); c.stroke();
  c.strokeStyle = 'rgba(22,18,16,.3)'; c.lineWidth = Math.max(1, 0.5 * u); c.setLineDash([2.4 * u, 2.4 * u]); c.beginPath(); c.moveTo(jx + 2 * u, jy); c.lineTo(jx + jw - 2 * u, jy); c.stroke(); c.setLineDash([]);
  // the merges: a burst and the points rising off each, in the mover's colour
  if (rp) for (const e of rp.events) {
    if (e.kind !== 'merge') continue;
    const d = t - e.t; if (d < 0 || d > 900) continue;
    const ex = X(e.x), ey = Y(e.y), r = FM.R[e.k] * u;
    if (d < 380) { const q = d / 380; c.save(); c.globalAlpha = 1 - q; c.strokeStyle = '#fff'; c.lineWidth = Math.max(2, 1.2 * u) * (1 - q * 0.6); c.beginPath(); c.arc(ex, ey, r * (1 + q * 0.9), 0, 7); c.stroke(); c.strokeStyle = FRUIT[e.k][0]; c.lineWidth = Math.max(2, 0.9 * u); for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4 + e.n; c.beginPath(); c.moveTo(ex + Math.cos(an) * r * (1.1 + q * 0.7), ey + Math.sin(an) * r * (1.1 + q * 0.7)); c.lineTo(ex + Math.cos(an) * r * (1.35 + q * 1.1), ey + Math.sin(an) * r * (1.35 + q * 1.1)); c.stroke(); } c.restore(); }
    if (e.pts > 0) { const q = Math.min(1, d / 260); c.save(); c.globalAlpha = d > 650 ? Math.max(0, 1 - (d - 650) / 250) : 1; text(c, '+' + e.pts, Math.max(jx + 9 * u, Math.min(jx + jw - 9 * u, ex)), ey - r - (4 + q * 7) * u, Math.max(22, (10 + Math.min(4, e.n)) * u) * (0.7 + 0.3 * q), col, P); c.restore(); }
  }
  // the held fruit (the mover's, over the jar) and the one after it
  const hy = Y(-TOP * 0.5);
  if (src.held != null && !rp) {
    const r = FM.R[src.held], hx = X(r + (cfg.w - 2 * r) * (pend ? pend.x : src.mine ? aim : 500) / 1000);
    if (src.mine || pend) { c.strokeStyle = col; c.globalAlpha = 0.75; c.lineWidth = Math.max(2, 0.8 * u); c.setLineDash([2 * u, 2.6 * u]); c.beginPath(); c.moveTo(hx, hy + r * u); c.lineTo(hx, jy + jh - 2 * u); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    fruit(c, src.held, hx, hy, r * u, 0, 1, P, src.mine || pend ? 1 : 0.55);
    if (pend) more = more || now - pend.t0 < 6000;
  }
  if (src.next != null) {
    const bx = W - 10.5 * u, by = 9 * u, r = 4.4 * u;
    c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = Math.max(1.6, 0.6 * u); c.beginPath(); c.arc(bx, by + 2.5 * u, 8.6 * u, 0, 7); c.fill(); c.stroke();
    fruit(c, src.next, bx, by + 5.1 * u, r, 0, 1, P);
    c.font = `400 ${Math.max(14, Math.round(4.6 * u))}px Bangers, "Luckiest Guy", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = P.ink; c.fillText('NEXT', bx, by - 3.3 * u);
  }
  return more || !!drag;
});
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  const live = () => { const sq = state.squares && state.squares[state.zoom], mini = sq && sq.mini; return state.screen === 'mini' && mini && mini.type === 'fmerge' && src && src.mine && !pend && !state.flash && !state.done && !blocked() ? mini : null; };
  const xOf = e => {
    const cv = app.querySelector('canvas.fmcv'); if (!cv || !src) return aim;
    const b = cv.getBoundingClientRect(), G = fmGeom(src.cfg.w), r = FM.R[src.held] || FM.R[0], jx = (e.clientX - b.left) / Math.max(1, b.width) * G.vw - G.x0;
    return Math.max(0, Math.min(1000, Math.round((jx - r) / (src.cfg.w - 2 * r) * 1000)));
  };
  app.addEventListener('pointerdown', e => {
    if (!live() || !runInputAt(e.target) || !e.target.closest || e.target.closest('button')) return;
    drag = { id: e.pointerId }; aim = xOf(e); e.preventDefault(); go();
  }, { passive: false });
  app.addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id) return; if (!live()) { drag = null; return; } aim = xOf(e); go(); });
  app.addEventListener('pointerup', e => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    if (!live()) return;
    aim = xOf(e); pend = { sq: state.zoom, x: aim, t0: performance.now() };
    ownPress(); haptic('tap'); attemptMove({ x: aim }); go();
  });
  app.addEventListener('pointercancel', e => { if (drag && e.pointerId === drag.id) drag = null; });
}
const words = l => (l.pts > 0 ? `+${l.pts}${l.n > 1 ? ` · chain of ${l.n}` : ''}` : 'No merge');
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const cfg = fmCfg(mini), s = a && a.fm ? a.fm : null, o = { view, locked, turn }, rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  const by = s ? a.by : rest ? rest.by : turn, left = p => fmLeft(mini, p), mine = !view && !locked && !s && !d && left(turn) > 0, over = !!(sq && sq.owner) || (left('X') === 0 && left('O') === 0);
  if (pend && (s || pend.sq !== state.zoom || state.screen !== 'mini')) pend = null;
  const rp = s ? replayOf(s) : null, first = rp ? rp.events.find(e => e.kind === 'merge') : null, t1 = s ? (first ? first.t : s.ms) : null, nth = fmDrops(mini);
  const tal = p => {
    const n = left(p), was = s && a.by === p && s.before !== s.after ? s.before : null;
    const dots = `<span class="pips fmdrops${cfg.turns > 5 ? ' many' : ''}" aria-label="${n} drop${n === 1 ? '' : 's'} left">${Array.from({ length: cfg.turns }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</span>`;
    return arcTally(p, o, `<span class="wtal fmtal">${dots}<span class="npts" aria-label="${mini.score[p]} points">${was != null ? `<b class="cnt" data-from="${was}" data-delay="${Math.round(t1)}">${mini.score[p]}</b>` : `<b>${mini.score[p]}</b>`}</span></span>`);
  };
  const out = !l && !over && !view && !locked && left(turn) === 0;
  const line = s ? `<p ${lateAt(`fmline ${s.pts > 0 ? 'ok ' + a.by : 'no'}`, t1)} role="status">${words(s)}</p>` : `<p class="fmline${l ? (l.pts > 0 ? ' ok ' + l.by : ' no') : out ? ' no' : ''}">${l ? words(l) : out ? 'No drops left' : ''}</p>`;
  src = { mini, a: s ? a : null, by, mine, cfg, zoom: state.zoom, held: s || d || over || left(turn) === 0 ? null : fmKind(mini, nth, cfg.kinds), next: over ? null : fmKind(mini, s || d ? nth : nth + 1, cfg.kinds) };
  go();
  const G = fmGeom(cfg.w);
  return `<div class="g-fm pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="fmbox"><div class="fmfield${mine ? ' live' : ''}" style="aspect-ratio:${G.vw}/${G.vh};width:min(100cqw,${(100 * G.vw / G.vh).toFixed(2)}cqh)"><canvas class="fmcv" aria-label="The jar: ${mini.jar.length} fruit"></canvas></div></div>${line}</div>`;
}
// The miniature: the jar beside each player's points and drops, a filled fruit for each drop left.
export function miniature(mini, final) {
  const { w, turns } = fmCfg(mini);
  const art = `<svg class="tfm" viewBox="-5 ${FM.h - 76} ${w + 10} 81"><rect class="tfmj" x="0" y="${FM.h - 74}" width="${w}" height="74"/>${mini.jar.map(q => `<circle class="tfk k${q[2]}" cx="${(q[0] / FM.Q).toFixed(1)}" cy="${(q[1] / FM.Q).toFixed(1)}" r="${(FM.R[q[2]] - 0.8).toFixed(1)}"/>`).join('')}<path class="tfmg" d="M-3 ${FM.h - 76}L0 ${FM.h - 72}V${FM.h}H${w}V${FM.h - 72}L${w + 3} ${FM.h - 76}"/></svg>`;
  const tally = p => {
    const left = fmLeft(mini, p);
    const slots = Array.from({ length: turns }, (_, i) => `<g transform="translate(${5 + 10 * i} 8)"><circle r="3.9" fill="${i < left ? '#ff9742' : 'var(--paper)'}"/><path d="M0 -4Q0 -7 3 -7" fill="none" stroke-linecap="round"/></g>`).join('');
    return `<div class="tfmline"><svg viewBox="0 0 24 24" aria-hidden="true">${tokSvg(p, 12, 12, 11)}</svg>${mini.score[p]}</div>
      <svg class="tfmslots" viewBox="0 0 ${turns * 10} 13" stroke="var(--ink)" stroke-width="1.35" aria-hidden="true">${slots}</svg>`;
  };
  return thumbArt(art, tally('X') + tally('O'), 'tfmw', `Fruit Merge: X ${mini.score.X}, O ${mini.score.O} points; drops left: X ${fmLeft(mini, 'X')}, O ${fmLeft(mini, 'O')}`);
}
export function moveText(f, who) { const s = f.fm; return !s ? `${who} dropped a fruit` : s.pts > 0 ? `${who} scored ${s.pts}` : `${who} dropped a fruit: no merge`; }
// The fruit let go, its landing, then every merge of the drop as a pop, each higher than the one before.
export function sounds(f, add, won, mini, last) {
  const s = f.fm; if (!s) return;
  const rp = replayOf(s);
  add('fmDrop', 0);
  let pops = 0;
  for (const e of rp.events) {
    if (e.kind === 'land') add('fmLand', e.t, 1.25 - s.k * 0.08);
    else if (e.kind === 'merge' && pops++ < 10) add('fmMerge', e.t, Math.min(2, 0.84 + 0.13 * e.n));
  }
  if (s.n > 1) add('sparkle', s.ms - 120);
}
export function wonAt(f, total) { return f && f.fm ? f.fm.ms + 150 : total; }
