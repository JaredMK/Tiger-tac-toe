// King of the Ring: the screen, the miniature, the move's words and sounds.
// The ice is a canvas seen from above (ui/slidegame.js): a pale sheet, the ring near its far end (blue and white with
// a green middle: never a player's color), the line a stone must pass, and every stone a chunky disc in its owner's
// color with their drawn mark. Both players throw up the sheet from the near end. A throw is three taps anywhere on
// the ice (25 December 2026, Jared; rules.js RKTAP): the stone slides to and fro along the starting line and a tap
// stops it, an arrow sweeps left to right and a tap sets the aim, a meter runs up and down and a tap sets the power
// and throws. (The setting `controls` 'pull' is the first way: press near the bottom, drag back and let go.) A stone that will be
// lifted for the throw (the mover's furthest, with the most on the ice) is drawn faint. The move plays from its
// flash for everyone, the rules' own motion run again from the stones before it.
import { RK, RKT, RKTAP, rkCfg, rkCount, rkIn, rkLift, rkMs, rkOwner, rkRun, rkTapVal } from './rules.js';
import { N, state } from '../../ui/app.js';
import { lateAt } from '../../ui/progress.js';
import { slideGame } from '../../ui/slidegame.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';
import { ptsTally } from '../../ui/tok.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the taps are never sent: the throw plays from the move
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const base = s => (s.lift >= 0 ? s.was.filter((q, i) => i !== s.lift) : s.was);
const S = slideGame({
  type: 'ringking', flash: 'rk', sel: 'canvas.rkgcv', live: '.rkgfield.live', W: RK.w, H: RK.h, padX: 3, padY: 3, pre: RKT.pre,
  cfg: (mini, s) => Object.assign({}, rkCfg(mini), s && s.cfg),
  rest: mini => ({ pos: mini.st.flatMap(q => [q[0], q[1]]), own: mini.st.map(rkOwner) }),
  run(mini, s, c) { const b = base(s), r = rkRun(c, b, s.by === 'X' ? 1 : 2, s.x, s.a, s.p, true); return { frames: r.frames, ev: r.ev, own: b.map(rkOwner).concat([s.by]), idx: b.length }; },
  grab: (mini, c, by, q) => { const x = clamp(Math.round(q[0]), RK.x0, RK.x1); return { idx: -1, at: [x, RK.y0], x }; },
  okPull: (g, a) => a >= RK.a0 && a <= RK.a1,
  taps: c => (c.controls === 'pull' ? null : { per: c.tapMs, val: rkTapVal, at: x => [x, RK.y0], show: RKTAP.show, move: v => ({ x: v[0], a: v[1], p: v[2] }) }),
  toMove: (g, a, p) => ({ x: g.x, a, p }),
  msOf: rkMs, tail: () => RKT.hold, r: c => c.rs,
  alpha: (d, i) => (!d.s && d.src.mine && d.src.lift === i ? 0.4 : null),
  bg(d) {
    const { c, u, P, X, Y, W, H, cfg } = d;
    c.fillStyle = P.wall; c.fillRect(0, 0, W, H);
    const x0 = X(0), y0 = Y(RK.h), w = RK.w * u, h = RK.h * u;
    c.fillStyle = '#eef8fb'; c.fillRect(x0, y0, w, h);
    c.strokeStyle = 'rgba(88,168,207,.22)'; c.lineWidth = Math.max(1, 0.5 * u);
    for (let k = 1; k < 5; k++) { c.beginPath(); c.moveTo(x0 + w * k / 5, y0); c.lineTo(x0 + w * k / 5 - 6 * u, y0 + h); c.stroke(); }   // skate marks
    const cx = X(RK.cx), cy = Y(RK.cy), R = cfg.ringR * u;
    c.lineWidth = Math.max(1.6, 0.6 * u); c.strokeStyle = P.ink;
    for (const [k, col] of [[1, P.sea], [0.66, '#fff'], [0.3, P.green]]) { c.fillStyle = col; c.beginPath(); c.arc(cx, cy, R * k, 0, 7); c.fill(); c.stroke(); }
    c.setLineDash([2.4 * u, 2 * u]); c.strokeStyle = P.sea; c.lineWidth = Math.max(1.4, 0.7 * u); c.beginPath(); c.moveTo(x0, Y(RK.hog)); c.lineTo(x0 + w, Y(RK.hog)); c.stroke(); c.setLineDash([]);
    if (d.src.mine && !d.s) { c.fillStyle = 'rgba(22,18,16,.08)'; c.fillRect(X(RK.x0) - cfg.rs * u, Y(RK.y0) - cfg.rs * u, (RK.x1 - RK.x0 + 2 * cfg.rs) * u, 2 * cfg.rs * u); }   // where a stone may start
    c.strokeStyle = P.ink; c.lineWidth = Math.max(2, 0.9 * u); c.strokeRect(x0, y0, w, h);
  },
});
const words = l => {
  if (l.out) return 'Time: counted up';
  const me = l.by, o = me === 'X' ? 'O' : 'X', dm = l.to[me] - l.from[me], dt = l.to[o] - l.from[o];
  if (dt < 0 && dm > 0) return 'Knocked out, and in!';
  if (dt < 0) return 'Knocked out!';
  if (dm > 0) return 'In the ring!';
  if (!l.kept) return 'Off the ice';
  return dm < 0 ? 'Oops!' : 'Not in';
};
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  S.hook();
  const c = rkCfg(mini), s = a && a.rk ? a.rk : null, o = { view, locked, turn }, rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
  const by = s ? a.by : rest ? rest.by : turn, mine = !view && !locked && !s && !d, end = s ? rkMs(s) : 0, n = rkCount(c, mini.st);
  const tal = p => ptsTally(p, o, c.goal, Math.min(c.goal, n[p]), s ? Math.min(c.goal, s.from[p]) : null, end);
  const w = l ? words(l) : '', good = l && (l.to[l.by] > l.from[l.by] || l.to[l.by === 'X' ? 'O' : 'X'] < l.from[l.by === 'X' ? 'O' : 'X']), cls = l ? (good ? ' ok' : ' no') : '';
  const line = s ? `<p ${lateAt('sbline' + cls, end)} role="status">${w}</p>` : `<p class="sbline${cls}">${w}</p>`;
  S.sync({ mini, a: s ? a : null, by, mine, zoom: state.zoom, lift: mine ? rkLift(c, mini.st, by) : -1 });
  const label = `The ice: ${N('X')} has ${n.X} in the ring, ${N('O')} ${n.O}`.replace(/<[^>]*>/g, '').replace(/"/g, '&quot;');
  return `<div class="g-sld g-rkg pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div><div class="sldbox"><div class="sldfield rkgfield${mine ? ' live' : ''}"><canvas class="sldcv rkgcv" role="img" aria-label="${label}"></canvas></div></div>${line}</div>`;
}
// The miniature: the sheet with its ring and every stone as a dot, beside each player's stones in the ring as pips.
export function miniature(mini, final) {
  const c = rkCfg(mini), k = 0.4, X = x => (2 + x * k).toFixed(1), Y = y => (2 + (RK.h - y) * k).toFixed(1), n = rkCount(c, mini.st);
  const dots = mini.st.map(q => `<circle class="trkd ${rkOwner(q)}${rkIn(c, q) ? ' in' : ''}" cx="${X(q[0])}" cy="${Y(q[1])}" r="${(c.rs * k).toFixed(1)}"/>`).join('');
  const label = `King of the Ring: X ${n.X}, O ${n.O} of ${c.goal} in the ring`;
  const art = `<svg class="trks" viewBox="0 0 44 64" aria-hidden="true"><rect class="trki" x="2" y="2" width="40" height="60" rx="2"/><circle class="trkr" cx="${X(RK.cx)}" cy="${Y(RK.cy)}" r="${(c.ringR * k).toFixed(1)}"/><circle class="trkb" cx="${X(RK.cx)}" cy="${Y(RK.cy)}" r="${(c.ringR * k * 0.35).toFixed(1)}"/>${dots}</svg>`;
  return thumbArt(art, pipRows({ X: Math.min(c.goal, n.X), O: Math.min(c.goal, n.O) }, c.goal), 'trkw', label);
}
export function moveText(f, who) { const s = f.rk; return !s ? `${who} threw a stone` : `${who} threw a stone: ${words(s).toLowerCase()}`; }
// The slide as the stone leaves, each knock at its step (thinned), a stone off the ice, then the verdict as all rests.
export function sounds(f, add, won, mini, last) {
  const s = f.rk; if (!s) return;
  let run; try { run = S.runOf(mini, s, Object.assign({}, rkCfg(mini), s.cfg)); } catch (e) { return; }
  add('sldFlick', RKT.pre, 0.8 + s.p / 250);
  let n = 0, lastAt = -999;
  for (const e of run.ev) {
    const at = RKT.pre + e[0] / RK.hz * 1000;
    if (e[1] === 'o' || e[1] === 's') { add('sldOff', at); continue; }
    if (n >= 16 || e[2] < 12 || at - lastAt < 70) continue;
    lastAt = at; n++; add('sldClack', at, clamp(0.75 + e[2] / 260, 0.75, 1.5));
  }
  const o = s.by === 'X' ? 'O' : 'X';
  if (s.to[s.by] > s.from[s.by] || s.to[o] < s.from[o]) add('sldIn', rkMs(s));
}
