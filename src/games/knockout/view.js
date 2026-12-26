// Knockout: the screen, the miniature, the move's words and sounds.
// The table is a canvas seen from above (ui/slidegame.js): a round wooden top with no rim over a dark floor, every
// disc a chunky token in its owner's color with their drawn mark. This phone's player sits at the bottom (the table
// is turned round for O). A flick is a pull-back on one of the mover's discs: press near it, drag away from where it
// should go and let go. While a player's first flick is to come or plays, a rail stands round the edge (nothing falls
// off). The move plays from its flash for everyone, the rules' own motion run again; a disc that goes over the edge
// drops away, shrinking.
import { KO, KOT, koCfg, koCount, koMs, koRun, koShut, koSide } from './rules.js';
import { mySide } from '../../net/room.js';
import { N, state } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { slideDisc, slideGame } from '../../ui/slidegame.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the pull is never sent: the flick plays from the move
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const FALL = 380;                                                   // ms a disc takes to drop out of sight
const S = slideGame({
  type: 'knockout', flash: 'ko', sel: 'canvas.kkocv', live: '.kkofield.live', W: 2 * KO.c, H: 2 * KO.c, padX: 2, padY: 2, pre: KOT.pre,
  flip: () => mySide() === 'O',
  cfg: (mini, s) => Object.assign({}, koCfg(mini), s && s.cfg),
  rest: (mini, c) => ({ pos: mini.ds.flatMap(q => (q ? [q[0], q[1]] : [-999, -999])), own: mini.ds.map((q, i) => koSide(c, i)) }),
  run(mini, s, c) { const r = koRun(c, s.was, s.k, s.a, s.p, true); return { frames: r.frames, ev: r.ev, own: s.was.map((q, i) => koSide(c, i)), idx: s.k }; },
  grab(mini, c, by, q) {
    let k = -1, bd = Infinity;
    mini.ds.forEach((o, i) => { if (!o || koSide(c, i) !== by) return; const dd = (o[0] - q[0]) ** 2 + (o[1] - q[1]) ** 2; if (dd < bd) { bd = dd; k = i; } });
    return k < 0 ? null : { idx: k, at: mini.ds[k].slice() };
  },
  toMove: (g, a, p) => ({ k: g.idx, a, p }),
  msOf: koMs, tail: () => KOT.hold + FALL, r: c => c.rd,
  bg(d) {
    const { c, u, P, X, Y, W, H, cfg } = d, cx = X(KO.c), cy = Y(KO.c), R = cfg.R * u;
    c.fillStyle = P.teal; c.fillRect(0, 0, W, H);   // (a teal floor round the table, from the art tokens: never a black box)
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(cx + 1.2 * u, cy + 2.2 * u, R, 0, 7); c.fill();
    c.fillStyle = P.wood; c.strokeStyle = P.ink; c.lineWidth = Math.max(2, 0.9 * u); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.fill(); c.stroke();
    c.strokeStyle = P.wood2; c.lineWidth = Math.max(1, 0.5 * u); for (const k of [0.72, 0.4]) { c.beginPath(); c.arc(cx, cy, R * k, 0, 7); c.stroke(); }
    c.setLineDash([2 * u, 2 * u]); c.beginPath(); c.moveTo(cx - R, cy); c.lineTo(cx + R, cy); c.stroke(); c.setLineDash([]);
    const shut = d.s ? !!cfg.shut : !!d.src.shut;
    if (shut) { c.strokeStyle = '#fff'; c.lineWidth = Math.max(3, 1.6 * u); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke(); c.strokeStyle = P.ink; c.lineWidth = Math.max(1.2, 0.5 * u); c.setLineDash([3 * u, 3 * u]); c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke(); c.setLineDash([]); }
  },
  over(d) {                                                        // the discs going over the edge: dropping away
    if (!d.s || d.t === Infinity) return false;
    let more = false;
    for (const e of d.run.ev) {
      if (e[1] !== 'o') continue;
      const dt = d.t - (KOT.pre + e[0] / KO.hz * 1000); if (dt < 0 || dt > FALL) continue;
      const k = dt / FALL, dx = e[3] - KO.c, dy = e[4] - KO.c, len = Math.sqrt(dx * dx + dy * dy) || 1;
      slideDisc(d.c, d.u, d.P, d.X(e[3] + dx / len * 7 * k), d.Y(e[4] + dy / len * 7 * k), d.cfg.rd * d.u * (1 - 0.7 * k), d.own[e[5]], false, 1 - k);
      more = true;
    }
    return more;
  },
});
const words = l => {
  if (l.out) return 'Time: counted up';
  const me = l.by, o = me === 'X' ? 'O' : 'X', hit = l.from[o] - l.to[o], lost = l.from[me] - l.to[me];
  if (hit > 1) return `${hit} knocked off!`;
  if (hit && lost) return 'Both went over!';
  if (hit) return 'Knocked off!';
  if (lost) return 'Slid off!';
  return l.shut ? 'Rail up' : 'Still on';
};
const pips = (p, n, of) => `<span class="sbpips round" role="img" aria-label="${n} of ${of} discs left">${Array.from({ length: of }, (_, k) => `<i class="${p}${k < n ? ' on' : ''}"></i>`).join('')}</span>`;
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  S.hook();
  const c = koCfg(mini), s = a && a.ko ? a.ko : null, o = { view, locked, turn }, rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  const by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d, end = s ? koMs(s) : 0, n = koCount(c, mini.ds);
  const tal = p => arcTally(p, o, pips(p, n[p], c.discs));
  const w = l ? words(l) : '', q = l ? (l.by === 'X' ? 'O' : 'X') : null, good = l && l.to[q] < l.from[q], cls = l ? (good ? ' ok' : ' no') : '';
  const line = s ? `<p ${lateAt('sbline' + cls, end)} role="status">${w}</p>` : `<p class="sbline${cls}">${w}</p>`;
  S.sync({ mini, a: s ? a : null, by, mine, zoom: state.zoom, shut: !view && !d && koShut(mini, c, by) });
  const label = `The table: ${N('X')} has ${n.X} discs left, ${N('O')} ${n.O}`.replace(/<[^>]*>/g, '').replace(/"/g, '&quot;');
  return `<div class="g-sld g-kko pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="sldbox"><div class="sldfield kkofield${mine ? ' live' : ''}"><canvas class="sldcv kkocv" role="img" aria-label="${label}"></canvas></div></div>${line}</div>`;
}
// The miniature: the round table with the discs left as dots, beside each player's discs left as pips.
export function miniature(mini, final) {
  const c = koCfg(mini), k = 0.25, n = koCount(c, mini.ds);
  const dots = mini.ds.map((q, i) => (q ? `<circle class="tkkd ${koSide(c, i)}" cx="${(q[0] * k).toFixed(1)}" cy="${((2 * KO.c - q[1]) * k).toFixed(1)}" r="${(c.rd * k * 1.15).toFixed(1)}"/>` : '')).join('');
  const art = `<svg class="tkks" viewBox="0 0 30 30" aria-hidden="true"><circle class="tkkt" cx="15" cy="15" r="${(c.R * k).toFixed(1)}"/>${dots}</svg>`;
  return thumbArt(art, pipRows(n, c.discs), 'tkkw', `Knockout: X ${n.X}, O ${n.O} discs left`);
}
export function moveText(f, who) { const s = f.ko; return !s ? `${who} flicked a disc` : `${who} flicked a disc: ${words(s).toLowerCase()}`; }
export function sounds(f, add, won, mini, last) {
  const s = f.ko; if (!s) return;
  let run; try { run = S.runOf(mini, s, Object.assign({}, koCfg(mini), s.cfg)); } catch (e) { return; }
  add('sldFlick', KOT.pre, 0.8 + s.p / 250);
  let n = 0, lastAt = -999;
  for (const e of run.ev) {
    const at = KOT.pre + e[0] / KO.hz * 1000;
    if (e[1] === 'o') { add(koSide(koCfg(mini), e[5]) === s.by ? 'sldOff' : 'sldOut', at); continue; }
    if (n >= 16 || e[2] < 12 || at - lastAt < 70) continue;
    lastAt = at; n++; add(e[1] === 'w' ? 'sldRail' : 'sldClack', at, clamp(0.75 + e[2] / 260, 0.75, 1.5));
  }
}
