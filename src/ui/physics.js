// The physics helpers on screen (Mini Golf, Pool, Bowling): Matter.js loaded on demand, the drag-back
// aim, the recording replayed, the tables.
import { other } from '../core/util.js';
import { PHYSICS, PHYS_TYPES, physShot, physicsReady, setPhysics } from '../games/shared/physics.js';
import { bowlTarget } from '../games/bowling/rules.js';
import { bowlEventSounds, bowlNote, drawBowl } from '../games/bowling/view.js';
import { POOLG, poolIds, poolLeft, poolMine } from '../games/pool/rules.js';
import { INFO, viewOf } from '../games/index.js';
import { moveRate } from '../core/timer.js';
import { SND, moveSounds, ownPress } from '../audio/sound.js';
import { attemptMove } from '../net/moves.js';
import { haptic } from '../net/platform.js';
import { blocked, presentingSeq } from '../net/room.js';
import { matchLog } from '../net/tracking.js';
import { N, REDUCED, app, state, waitLine } from './app.js';
import { ICONS } from './art.js';
import { animMs, fx, fxAt, momentPower, shake } from './fx.js';
import { movePlan } from './haptics.js';
import { playFlash } from './turns.js';
import { scShown } from './chaos.js';
import { arcTally, lateAt, pips } from './progress.js';
import { render } from './render.js';
import { repNote, repOn } from './replay.js';
import { runCanvas, runColors } from './runner.js';

// Mini Golf, Pool and Bowling: the physics games. The table is drawn on a canvas. In Golf a shot
// is a drag back from anywhere on the table (a slingshot: pull away from where the ball should go, further
// for more power; the aim line and the power meter show it), let go to shoot. In Pool it is two
// drags (December 2026): the cue is turned round the white from anywhere on the table, then the power bar beside it is
// dragged up or down and let go to shoot. In Bowling it is a flick up
// the lane (bowling/view.js: its angle the aim, its speed the power; the lane drawn in perspective by
// its own drawBowl). The shot plays out in physics.js
// (Matter.js) wherever the move is made (this phone in a local match, the server in Find Match); the
// recording (every ball, 30 times a second) comes with the result, and this phone replays it from the
// move's event (fxAt), so both phones see the same shot. Matter.js comes from cdnjs as the page starts
// (a copy beside the page as the fallback); until it and physics.js are in, the three are not dealt
// (engine.js: dealable) and the checklist says so.
const MATTER_URLS = ['matter.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/matter-js/0.20.0/matter.min.js'];   // the site's own copy first (build-site.js stages it); the CDN only should it fail to load
let physLoading;
export function loadPhysics() {
  if (physicsReady()) return;
  if (physLoading) return physLoading;
  const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = () => ok(); s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.appendChild(s); });
  const matter = window.Matter ? Promise.resolve() : load(MATTER_URLS[0]).catch(() => load(MATTER_URLS[1]));
  physLoading = matter.then(() => (window.PHYS ? Promise.resolve() : import('../games/shared/physics-sim.js').then(m => { window.PHYS = m.makePhysics(window.Matter); }))).then(() => {
    setPhysics(window.PHYS);
    // Redraw only what waited on it (the checklist's Loading badge, a table or a miniature of one of the
    // three), and never while a result plays or a square stamps in: the next render will do.
    const shown = state.screen === 'setup' || (['board', 'mini', 'review', 'review-mini'].includes(state.screen) && (state.squares || []).some(sq => sq && sq.mini && (PHYS_TYPES.includes(sq.mini.type) || sq.mini.type === 'pinball')));
    if (shown && !state.flash && !state.spot && state.stamp == null && presentingSeq == null) render();
  }).catch(() => {}).finally(() => { physLoading = null; });   // offline with no copy kept: leave the games out until a read succeeds
  return physLoading;
}
const PHYS_S = t => PHYSICS.lib[t === 'golf' ? 'GOLF' : t === 'pool' ? 'POOL' : 'BOWL'];
const PHYS_PULL = 0.42;                                        // a full-power pull: this much of the table's height on the screen
// The drag under way on this phone: the square, the player, the pointer, where it went down and where it is.
export let physDraft = null, physRaf = 0;
export const physRepOn = () => physRep;   // (the browser tests look)
let physRep = null;                                            // someone else's shot being lined up in a replay: { sq, p, shot: { aim, power } } (ui/replay.js)
// What a shot did, in words, for the result line (and the board's label for a move seen from the other side).
export function physResult(f, long) {
  const ph = f.phys, by = f.by, o = other(by), who = `<b class="${by}">${N(by)}</b>`, them = `<b class="${o}">${N(o)}</b>`;
  if (!ph) return { text: long ? `${who} shot` : 'Shot', ok: false };
  if (f.type === 'golf' && ph.locked) return { text: long ? `${who} locked in a shot` : 'Shot locked in', ok: false };   // Super Chaos: it plays when the round ends
  if (f.type === 'golf' && ph.both) {                                     // Super Chaos: the round's shots, played together
    const sank = ['X', 'O'].filter(p => ph.holed && ph.holed[p]), nm = p => `<b class="${p}">${N(p)}</b>`;
    if (sank.length === 2) return { text: 'Both in the cup!', ok: false };
    if (sank.length === 1) return { text: `${nm(sank[0])} sank it!`, ok: true };
    return { text: ph.lip ? 'Lipped out!' : 'Not yet', ok: false };
  }
  if (f.type === 'golf') {
    if (ph.first === by) return { text: long ? `${who} sank it!` : 'In the cup!', ok: true };
    if (ph.first) return { text: long ? `${who} knocked ${them}'s ball in!` : 'Knocked in!', ok: false };
    if (ph.water && ph.water[by]) return { text: long ? `${who} found the water` : 'In the water!', ok: false };   // (Mini Golf's terrain: back where the shot began, the penalty on the count)
    if (ph.lip) return { text: long ? `${who} lipped out` : 'Lipped out!', ok: false };
    return { text: long ? `${who} putted` : 'Not yet', ok: false };
  }
  if (f.type === 'pool') {
    if (ph.black) return { text: long ? `${who} sank the black!` : 'The black!', ok: false };
    if (ph.leftNow && ph.leftNow[by] === 0) return { text: long ? `${who} sank them all!` : 'All down!', ok: true };
    if (ph.leftNow && ph.leftNow[o] === 0) return { text: long ? `${who} sank ${them}'s last ball` : `${them}'s last ball`, ok: false };
    if (ph.scratch) return { text: ph.back ? (long ? `${who} scratched: ${ph.added ? 'a new ball' : 'a ball back'} on the table` : ph.added ? 'Scratch! A new ball' : 'Scratch! A ball comes back') : (long ? `${who} scratched` : 'Scratch!'), ok: false };
    if (ph.own && !ph.theirs) return f.kind === 'again' ? { text: long ? `${who} sank a ball — and shoots again` : 'Sank one — shoot again!', ok: true } : { text: long ? `${who} sank a ball` : 'Sank one!', ok: true };   // (shoots again only with "Go again on success" on)
    if (ph.own) return { text: long ? `${who} sank a ball, and ${them}'s` : `Sank one, and ${them}'s`, ok: false };
    if (ph.theirs) return { text: long ? `${who} sank ${them}'s ball` : `Sank ${them}'s ball`, ok: false };
    return { text: long ? `${who} shot` : 'Nothing down', ok: false };
  }
  if (ph.strike) return { text: long ? `${who} bowled a strike!` : 'STRIKE!', ok: true };
  if (ph.gutter) return { text: long ? `${who} rolled a gutter ball` : 'Gutter ball', ok: false };
  const n = `${ph.knocked} pin${ph.knocked === 1 ? '' : 's'}`;
  return { text: long ? `${who} knocked ${n}` : n, ok: ph.knocked >= 6 };
}
export function physTable(mini, a, o) {
  const type = mini.type, turn = o.turn;
  if (!physicsReady()) return `<div class="g-arc"><div class="phys"><div class="pscene ${type} wait"><p class="arcnote">Loading the table…</p></div></div></div>`;
  const ph = a && a.phys ? a.phys : null, l = mini.last, mover = ph ? a.by : turn;
  const fresh = p => !!(ph && a.by === p);
  const tal = type === 'golf' ? p => { const n = mini.shots[p]; return arcTally(p, o, `<b class="dbig gshots" aria-label="${n} shot${n === 1 ? '' : 's'}${mini.holed[p] ? ', in the cup' : ''}"><span>${n}</span><small>${n === 1 ? 'shot' : 'shots'}</small></b>`); }   // the strokes so far, big
    : type === 'pool' ? p => { const n = poolLeft(p, mini); return arcTally(p, o, `<b class="dbig" aria-label="${n} ball${n === 1 ? '' : 's'} left on the table"><span>${n}</span><small>left</small></b>`); }
    : p => arcTally(p, o, `<small>${fresh(p) && ph.knocked ? `<i class="pins" style="--t:${ph.rec && !REDUCED ? ph.ms : 0}ms"><b class="was">${mini.pins[p] - ph.knocked}</b><b class="now">${mini.pins[p]}</b></i>` : mini.pins[p]} / ${bowlTarget(mini)} pins</small>`);   // the total before the roll, then the new one as the pins settle
  const pend = !ph && physPendAt(o.zoom);                         // an online shot of this phone's, playing here while the server plays it (physLaunch)
  const mine = !o.view && !ph && !o.locked && !pend;
  const t = ph ? (ph.rec && !REDUCED ? ph.ms : 0) : null;
  const res = ph ? (r => `<p ${lateAt('arcres ' + (r.ok ? 'ok' : 'no'), t)} role="status">${r.text}</p>`)(physResult(a))
    : o.view ? `<p class="arcnote">${l ? physResult({ type, by: l.by, phys: l }, true).text : ''}</p>`
    : state.sc && mini.aim && mini.aim[turn] ? '<p class="arcnote">Shot locked in</p>'
    : `<p class="arcnote">${mine || pend ? (mine && type === 'bowling' ? bowlNote(mini, turn) : '') : waitLine(turn)}</p>`;   // (this phone's own shot on its way: nothing to wait for, Classic never waits on its own move; Bowling: a finished game waiting on this roll says so)
  const strike = ph && type === 'bowling' && ph.strike ? `<div ${lateAt('pstrike', t)} aria-hidden="true">STRIKE!</div>` : '';
  const label = type === 'golf' ? `Mini golf hole: ${PHYSICS.lib.HOLES[mini.hole].name}` : type === 'pool' ? 'The pool table' : 'The bowling lane';
  const scene = `<div class="pscene ${type}" data-phys="scene"${mine ? ' data-live="1"' : ''} aria-label="${label}"><canvas data-phys="cv"></canvas>${strike}</div>`;
  return `<div class="g-arc"><div class="ctals">${tal('X')}${tal('O')}</div><div class="phys${type === 'bowling' && mine ? ' bowllive' : ''}">${scene}${res}</div></div>`;   // (Bowling: the whole area under the tallies takes the flick, bowling/view.js)
}
// The move's recording at this moment: every body's place, and whether the recording has ended.
function physFrame(ph, now, at) {
  const rec = ph && ph.rec;
  if (!rec || !rec.frames || !rec.frames.length) return null;
  const n = rec.frames.length, f = REDUCED ? n - 1 : Math.max(0, Math.min(n - 1, (now - at) / 1000 * rec.fps)), k = Math.floor(f), u = f - k;
  const fr = rec.frames[k], nx = rec.frames[Math.min(n - 1, k + 1)], pos = {};
  rec.ids.forEach((id, i) => { const x = fr[2 * i], y = fr[2 * i + 1], x2 = nx[2 * i], y2 = nx[2 * i + 1]; pos[id] = x == null ? null : x2 == null ? [x, y] : [x + (x2 - x) * u, y + (y2 - y) * u]; });   // (between two frames: part way from one to the next, so the balls glide at any screen rate)
  return { pos, done: k >= n - 1 };
}
// Where everything is when nothing is playing: the square as it stands (a bowling square shows the last
// roll's rack while its result is on show, else a fresh rack).
export function physStill(mini, showLast) {
  const L = PHYSICS.lib, out = {};
  if (mini.type === 'golf') for (const p of ['X', 'O']) out[p] = mini.holed[p] ? null : mini.balls[p];
  else if (mini.type === 'pool') for (const id of poolIds(mini)) out[id] = mini.down[id] ? null : mini.balls[id];
  else {
    const l = showLast && mini.last ? mini.last : null;
    out.ball = l ? null : L.BOWL.start;
    L.BOWL.pins.forEach((pt, k) => { out['p' + k] = l && l.down[k] ? null : pt; });
  }
  return out;
}
// After every render (and every frame while a shot plays or a drag is on): the table as it is now.
export function physPaint() {
  if (physRaf) { cancelAnimationFrame(physRaf); physRaf = 0; }
  const cv = app.querySelector('canvas[data-phys="cv"]');
  if (!cv) { physDraft = null; return; }
  if (physDrawNow(cv, performance.now())) physRaf = requestAnimationFrame(physLoop);
}
function physLoop(now) {
  physRaf = 0;
  const cv = app.querySelector('canvas[data-phys="cv"]');
  if (cv && physDrawNow(cv, now)) physRaf = requestAnimationFrame(physLoop);
}
// One drawing of the zoomed square's table; true when another frame is wanted (a replay or a drag under way).
function physDrawNow(cv, now) {
  const sq = state.squares && (scShown(state.zoom) || state.squares[state.zoom]);   // (Super Chaos's recap: the square before its claim or reset)
  if (!sq || !PHYS_TYPES.includes(sq.mini.type) || !physicsReady()) return false;
  const mini = sq.mini, f = state.flash, d = state.done;
  physJoined(f);                                                    // (an online shot's sounds and buzzes: cut with the move by a tap)
  const fph = f && f.square === state.zoom && f.phys ? f.phys : null;
  const pd = !fph ? physPendAt(state.zoom) : null;                // an online shot played here before the server's record of it: its motion alone
  const ph = fph || (pd ? pd.ph : null);
  const at = fph ? fxAt('move', f) : pd ? now - (now - pd.at) * pd.rate : null;   // (the shot here: from its moment, at the move's rate as playFlash keeps it)
  const fr = ph && at != null ? physFrame(ph, now, at) : null;
  const pos = fr ? fr.pos : physStill(mini, !!(ph || d || sq.owner || state.winner));
  if (physRep && (ph || !repOn(state.zoom))) physRep = null;   // the shot has played, or the replay is over
  const dr = physDraft && physDraft.sq === state.zoom && !ph ? physDraft : physRep && physRep.sq === state.zoom && !ph ? physRep : null;
  const { c, W, H } = runCanvas(cv);
  if (W < 2 || H < 2) return false;
  const S = PHYS_S(mini.type), M = mini.type === 'pool' ? viewOf('pool').POOL_RAIL : mini.type === 'golf' ? viewOf('golf').GOLF_KERB : 0, strip = mini.type === 'pool' ? viewOf('pool').POOL_STRIP : 0, k = Math.min((W - strip) / (S.w + 2 * M), H / (S.h + 2 * M)), ox = (W - strip - S.w * k) / 2, oy = (H - S.h * k) / 2;   // the pool table keeps a rail of one width all round, the golf course its kerb; Pool's power bar has a strip of its own beside the table
  const g = { c, W, H, k, M, X: x => ox + x * k, Y: y => oy + y * k, bar: ox + (S.w + M) * k + strip / 2 };
  const el = ph && at != null ? (now - at) / 1000 : null;
  const pop = mini.type === 'pool' && fph && ph.back && fr && fr.done ? poolPop(ph, el) : null;   // a scratch: the white back and a ball for the shooter popping onto the table once the shot is over
  if (pop) { if (ph.cue) pos.cue = ph.cue; pos[ph.back] = pop.s > 0 ? ph.at : null; }
  let poolBusy = false;                                            // (Pool: a ball still dropping into its pocket, the cue's stroke: frames wanted past the recording's last)
  let bowlMore = false;                                            // (Bowling: its sweep after the roll, a replayed flick's streak)
  let golfBusy = false;                                            // (Mini Golf: a holed ball's drop and its sparks, a post's pop, the putter's stroke: frames wanted past the recording's last)
  if (mini.type === 'golf') golfBusy = viewOf('golf').drawGolf(g, mini, pos, ph && el != null ? { ph, el } : null, { ring: !ph && !dr && !f && !d && !sq.owner && !state.winner && !(state.sc && mini.aim) ? state.turn : null }); else if (mini.type === 'pool') poolBusy = viewOf('pool').drawPool(g, mini, pos, pop ? { id: ph.back, s: pop.s, cue: !!ph.scratch } : null, ph && el != null ? { ph, el } : null); else bowlMore = drawBowl(g, mini, pos, { ph: fr ? ph : null, el: fr ? el : null, flash: !!fph, settled: !fph || !!(fr && fr.done), by: ph ? (fph ? f.by : pd.p) : state.turn, now });   // (Bowling: its lane in perspective, the roll's box filled in once the pins have settled; true while its sweep or a replayed flick's streak still moves)
  if (pop && pop.label > 0) poolPopLabel(g, ph, pop.label);
  const cue = mini.type === 'pool' && !ph && !f && !d && !repOn(state.zoom) && pos.cue && cv.parentNode.dataset.live ? poolAimOf(mini) : null;   // (Pool: this phone's shot to line up, the cue lying where it was last turned to)
  if (cue) {
    const r = cv.getBoundingClientRect(), bar = viewOf('pool').poolBar(g);
    poolAt = { ball: [r.left + g.X(pos.cue[0]), r.top + g.Y(pos.cue[1])], k, edge: r.left + g.X(S.w + M), power: y => bar.power(y - r.top), grip: v => [r.left + g.bar, r.top + bar.at(v)] };
    viewOf('pool').drawPoolAim(g, mini, pos, { aim: cue.aim, power: dr && dr.bar ? dr.power : 0, bar: cue.set, turn: !cue.set && !dr }, state.turn);
  } else if (dr) drawAim(g, mini, pos, dr);
  else if (mini.type === 'golf' && mini.aim && state.sc && !ph) for (const p of Object.keys(mini.aim)) if (pos[p]) drawLocked(g, pos[p], mini.aim[p]);   // Super Chaos: a shot locked in, waiting for the round's end
  return !!(dr || bowlMore || (fr && !fr.done) || (pop && !pop.done) || poolBusy || golfBusy);
}
// A scratch's ball (one of the shooter's own back, or a new one) popping onto its spot after the shot, with a short
// "+1 ball": el, the move's seconds so far (its rate already in them: ui/turns.js playFlash). s: the ball's scale (0
// before, a touch past 1, then 1); label: its opacity. Within POOLG.pop of the shot's end (pool/rules.js flashMs).
const POP_IN = 0.28;
function poolPop(ph, el) {
  const t = Math.max(0, el - ph.ms / 1000), T = POOLG.pop / 1000;
  if (REDUCED) return { s: 1, label: t < T ? 1 : 0, done: true };
  const k = Math.min(1, t / POP_IN), s = k <= 0 ? 0 : k < 0.7 ? (k / 0.7) * 1.25 : 1.25 - 0.25 * ((k - 0.7) / 0.3);
  const label = t < 0.05 ? 0 : t < T * 0.7 ? 1 : Math.max(0, 1 - (t - T * 0.7) / (T * 0.3));
  return { s, label, done: t >= T };
}
function poolPopLabel(g, ph, a) {
  const c = g.c, P = runColors(), S = PHYSICS.lib.POOL, [x, y] = ph.at, size = Math.max(12, S.ballR * g.k * 1.3);
  const up = y < S.h * 0.18, ty = g.Y(y) + (up ? 1 : -1) * (S.ballR * g.k + size * 0.9);   // above the ball (below it at the top rail)
  c.save(); c.globalAlpha = a; c.font = `${Math.max(14, size).toFixed(0)}px 'Luckiest Guy', 'Arial Black', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineWidth = Math.max(3, size / 5); c.strokeStyle = P.ink; c.lineJoin = 'round'; c.strokeText('+1 ball', g.X(x), ty);
  c.fillStyle = ph.back[0] === 'x' ? P.X : P.O; c.fillText('+1 ball', g.X(x), ty);
  c.restore();
}
// Super Chaos: a golf shot locked in, as a still arrow from the ball (its length the power).
function drawLocked(g, from, shot) {
  const c = g.c, P = runColors(), S = PHYS_S('golf'), X = g.X(from[0]), Y = g.Y(from[1]), len = (0.12 + 0.3 * shot.power) * S.h * g.k;
  const hx = X + Math.sin(shot.aim) * len, hy = Y - Math.cos(shot.aim) * len;
  c.save(); c.lineCap = 'round'; c.lineJoin = 'round';              // paper over ink, as every guide is
  c.lineWidth = 6; c.strokeStyle = P.ink; c.beginPath(); c.moveTo(X, Y); c.lineTo(hx, hy); c.stroke();
  c.lineWidth = 3; c.strokeStyle = P.paper;
  c.beginPath(); c.moveTo(X, Y); c.lineTo(hx, hy); c.stroke();
  c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.sin(shot.aim + 2.6) * 10, hy - Math.cos(shot.aim + 2.6) * 10); c.lineTo(hx + Math.sin(shot.aim - 2.6) * 10, hy - Math.cos(shot.aim - 2.6) * 10); c.closePath(); c.fillStyle = P.paper; c.fill(); c.lineWidth = 2; c.strokeStyle = P.ink; c.stroke();
  c.restore();
}
// ---- the drawing: bold ink outlines and flat colors, like the rest of the game ----
export function physBall(g, x, y, r, fill, label, ink) {
  const c = g.c, X = g.X(x), Y = g.Y(y), R = r * g.k;
  c.beginPath(); c.arc(X, Y, R, 0, Math.PI * 2); c.fillStyle = fill; c.fill(); c.lineWidth = Math.max(1.5, R * 0.2); c.strokeStyle = ink; c.stroke();
  if (label) { c.fillStyle = ink; c.font = `800 ${Math.max(7, Math.round(R * 1.15))}px 'Comic Neue', 'Patrick Hand', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, X, Y + R * 0.1); }
}
export function physSkull(g, x, y, r) {                                 // the black ball's mark: a little skull
  const c = g.c, X = g.X(x), Y = g.Y(y), R = r * g.k;
  c.fillStyle = runColors().paper; c.beginPath(); c.arc(X, Y - R * 0.12, R * 0.42, 0, Math.PI * 2); c.fill();
  c.fillRect(X - R * 0.26, Y + R * 0.1, R * 0.52, R * 0.3);
  c.fillStyle = runColors().ink; c.beginPath(); c.arc(X - R * 0.16, Y - R * 0.16, R * 0.11, 0, Math.PI * 2); c.arc(X + R * 0.16, Y - R * 0.16, R * 0.11, 0, Math.PI * 2); c.fill();
}
// The shot being lined up (Pool's cue or Mini Golf's putter drawn back with the pull, the sight line the other way,
// the power meter at the side: each game's own drawing), or the ring that says letting go here plays nothing.
function drawAim(g, mini, pos, dr) {
  const c = g.c, from = physFrom(mini, dr.p, pos);
  if (!from) return;
  const shot = dr.shot ? Object.assign({ px: dr.shot.power * PHYS_PULL * g.H }, mini.type === 'pool' || mini.type === 'golf' ? physRepNow(dr) : dr.shot) : physPull(dr);   // (a replay: the shot as the other side had it lined up; Pool's and Mini Golf's glides from each reading to the next)
  const X = g.X(from[0]), Y = g.Y(from[1]);
  if (dr.scene) { const r = c.canvas.getBoundingClientRect(); dr.ball = [r.left + X, r.top + Y]; }   // (where the ball is on the screen: a pull back to it is no shot)
  if (dr.scene && physCancel(dr, shot)) {                          // back at the ball, or hardly pulled: let go here and nothing is played (a ring says so)
    const P = runColors();
    c.save(); c.beginPath(); c.arc(X, Y, PHYS_CANCEL_PX, 0, Math.PI * 2);
    c.lineWidth = 5; c.strokeStyle = P.ink; c.stroke();              // (paper dashes on an ink ring: it reads on any cloth)
    c.setLineDash([4, 4]); c.lineWidth = 2.5; c.strokeStyle = P.paper; c.stroke(); c.restore();
    return;
  }
  if (mini.type === 'pool') { viewOf('pool').drawPoolAim(g, mini, pos, shot, dr.p); return; }   // Pool: the cue, the guides (where the balls will go), the power bar (games/pool/view.js); here someone else's, in a replay
  viewOf('golf').drawGolfAim(g, mini, pos, shot, dr.p);                           // Mini Golf: the putter, a short aim arrow, the power bar (games/golf/view.js)
}
// A pull let go back at the ball (within PHYS_CANCEL_PX of it on the screen) or hardly pulled at all: no shot.
const PHYS_CANCEL_PX = 30, PHYS_CANCEL_POWER = 0.05;
function physCancel(dr, shot) {
  return shot.power < PHYS_CANCEL_POWER || (!!dr.ball && Math.hypot(dr.x - dr.ball[0], dr.y - dr.ball[1]) < PHYS_CANCEL_PX);
}
// Pool's shot being lined up on this phone: the way the cue points and whether it has been turned yet (set: the power bar
// is out), kept through a visit to the board until the shot is played. It starts pointing up the table, or at its middle
// from the far half. poolAt: where the white, the strip beside the table and the bar are on the screen, as last drawn.
let poolCue = null, poolAt = null;
export const poolLook = () => ({ cue: poolCue, at: poolAt });   // (the walkthrough's film and the browser checks look)
const POOL_TAP_PX = 6;                                         // a press on the power bar that goes no further than this is a tap, never a shot
function poolAimOf(mini) {
  const key = [state.zoom, state.turn, mini.balls.cue, POOLG.order.map(id => mini.balls[id])].join('|');
  if (!poolCue || poolCue.key !== key) {
    const S = PHYS_S('pool'), [x, y] = mini.balls.cue;
    poolCue = { key, aim: y > S.h * 0.6 ? 0 : Math.atan2(S.w / 2 - x, y - S.h / 2) || 0, set: false };
  }
  return poolCue;
}
// The finger moved: on the bar, the power it stands at; anywhere else, the cue turned about the white by as much as the
// finger has gone round it (so it follows from wherever it was taken, and never jumps; too near the ball it waits).
export function poolDrag(dr, x, y, at = poolAt, cue = poolCue) {
  dr.x = x; dr.y = y; dr.far = Math.max(dr.far || 0, Math.hypot(x - dr.x0, y - dr.y0));
  if (dr.bar) { dr.power = dr.far > POOL_TAP_PX ? at.power(y) : 0; return; }
  const dx = x - at.ball[0], dy = y - at.ball[1];
  if (Math.hypot(dx, dy) < 14) { dr.ang = null; return; }
  const a = Math.atan2(dy, dx);
  if (dr.ang != null) { let da = a - dr.ang; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI; cue.aim = Math.atan2(Math.sin(cue.aim + da), Math.cos(cue.aim + da)); }
  dr.ang = a;
}
function physFrom(mini, p, pos) { return mini.type === 'golf' ? pos[p] : mini.type === 'pool' ? pos.cue : pos.ball || PHYSICS.lib.BOWL.start; }
// The pull as a shot: the aim away from the finger (0 straight up the table), the power from the length.
export function physPull(dr) {
  const dx = dr.x0 - dr.x, dy = dr.y0 - dr.y, px = Math.hypot(dx, dy), box = dr.scene.getBoundingClientRect();
  return { aim: px < 1 ? 0 : Math.atan2(dx, -dy), power: Math.min(1, px / (PHYS_PULL * box.height)), px };
}
// The miniature: the table as it stands (both balls and the cup; the balls left and the pockets; the
// rack, with each player's pins so far as a bar).
export function physThumb(mini) {
  const L = PHYSICS.lib;
  if (!L) return `<div class="tphys wait" aria-label="${INFO[mini.type].name}">${ICONS[mini.type]}</div>`;
  const ball = (x, y, r, cls, label) => `<circle cx="${x}" cy="${y}" r="${r}" class="${cls}"/>${label ? `<text x="${x}" y="${y + r * 0.45}" font-size="${r * 1.3}" class="${cls}">${label}</text>` : ''}`;
  if (mini.type === 'golf') {
    const S = L.GOLF, h = L.HOLES[mini.hole];
    return `<svg class="tphys" viewBox="0 0 ${S.w} ${S.h}" aria-label="Mini golf: ${h.name}${['X', 'O'].map(p => mini.holed[p] ? `, ${p} in the cup` : '').join('')}">
      <rect x="0" y="0" width="${S.w}" height="${S.h}" class="grass"/>
      ${h.walls.map(([x, y, w, hh, a]) => `<rect x="${x - w / 2}" y="${y - hh / 2}" width="${w}" height="${hh}" rx="2" transform="rotate(${((a || 0) * 180 / Math.PI).toFixed(1)} ${x} ${y})" class="wall"/>`).join('')}
      ${h.bumpers.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" class="bump"/>`).join('')}
      <circle cx="${h.cup[0]}" cy="${h.cup[1]}" r="${S.cupR}" class="cup"/>
      ${['X', 'O'].map(p => (mini.holed[p] ? '' : ball(mini.balls[p][0], mini.balls[p][1], S.ballR * 1.5, p, p))).join('')}</svg>`;
  }
  if (mini.type === 'pool') {
    const S = L.POOL;
    return `<svg class="tphys" viewBox="-4 -4 ${S.w + 8} ${S.h + 36}" aria-label="Pool: X has ${poolLeft('X', mini)} balls left, O has ${poolLeft('O', mini)}">
      <rect x="-4" y="-4" width="${S.w + 8}" height="${S.h + 8}" rx="4" class="rail"/><rect x="0" y="0" width="${S.w}" height="${S.h}" class="cloth"/>
      ${S.pockets.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" class="pocket"/>`).join('')}
      ${poolIds(mini).map(id => (mini.down[id] ? '' : ball(mini.balls[id][0], mini.balls[id][1], S.ballR * 1.5, id === 'cue' ? 'cue' : id === 'black' ? 'black' : id[0].toUpperCase(), id === 'cue' || id === 'black' ? '' : id[0].toUpperCase()))).join('')}
      <circle cx="22" cy="${S.h + 20}" r="8" class="X"/><text x="22" y="${S.h + 25}" font-size="14">${poolLeft('X', mini)}</text><circle cx="${S.w - 22}" cy="${S.h + 20}" r="8" class="O"/><text x="${S.w - 22}" y="${S.h + 25}" font-size="14">${poolLeft('O', mini)}</text></svg>`;
  }
  const S = L.BOWL, l = mini.last, goal = bowlTarget(mini);
  return `<div class="tbowl" aria-label="Bowling: X has ${mini.pins.X} pins, O has ${mini.pins.O} of ${goal}"><svg viewBox="30 6 40 52">
    ${S.pins.map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${S.pinR * 1.6}" class="pin${l && l.down[k] ? ' down' : ''}"/>`).join('')}</svg>
    <div class="trun bscore">${['X', 'O'].map(p => `<div class="tr ${p}"><b class="${p}">${p}</b><i style="--w:${(100 * Math.min(1, mini.pins[p] / goal)).toFixed(1)}%"></i><span>${Math.min(goal, mini.pins[p])}<small>/${goal}</small></span></div>`).join('')}</div></div>`;   // (a line each: the player's mark, their pins as a bar, and the count)
}
// Someone else's shot replayed (ui/replay.js): their pull shown as it grew (the drag's readings logged on
// their phone, or a few made up for the computer), then the shot.
function physReplayInput(act, val, r) {
  const m = /^a=(-?[\d.]+),p=([\d.]+)$/.exec(val || '');
  if ((act !== 'drag' && act !== 'aim') || !m) return false;
  const was = physRep && physRep.sq === r.sq && physRep.p === r.by ? physRepNow(physRep) : null;   // (Pool: the cue glides on from where it is shown)
  physRep = { sq: r.sq, p: r.by, shot: { aim: Number(m[1]), power: Number(m[2]) }, from: was || { aim: Number(m[1]), power: 0 }, t0: performance.now() };
  physPaint();
  return true;
}
// A replayed pull between two of its readings (they come every 150 ms or so): eased from the one shown to the next in
// PHYS_REP_EASE ms, the aim the short way round, so the cue swings and draws back smoothly (Pool: drawAim).
const PHYS_REP_EASE = 170;
function physRepNow(dr) {
  if (!dr.from || REDUCED) return dr.shot;
  const u = Math.max(0, Math.min(1, (performance.now() - dr.t0) / PHYS_REP_EASE)), e = u * u * (3 - 2 * u);
  let da = dr.shot.aim - dr.from.aim; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  return { aim: dr.from.aim + da * e, power: dr.from.power + (dr.shot.power - dr.from.power) * e };
}
const physReplaySynth = m => (m && typeof m === 'object' && Number.isFinite(m.aim) ? [0.2, 0.5, 0.8].map((k, i) => [i * 280, 'drag', `a=${m.aim},p=${(m.power * k).toFixed(3)}`]).concat([[900, 'aim', `a=${m.aim},p=${m.power}`]]) : null);
export const physReplay = { input: physReplayInput, synth: physReplaySynth };
const poolReplaySynth = m => (m && typeof m === 'object' && Number.isFinite(m.aim) ? [[0, 'drag', `a=${(m.aim - 0.3).toFixed(3)},p=0`], [230, 'drag', `a=${m.aim},p=0`], [480, 'drag', `a=${m.aim},p=${(m.power * 0.5).toFixed(3)}`], [690, 'drag', `a=${m.aim},p=${m.power}`], [900, 'aim', `a=${m.aim},p=${m.power}`]] : null);   // Pool: the cue turned, then the power
export const poolReplay = { input: physReplayInput, synth: poolReplaySynth };
// The recording's own sounds (the balls meeting, a cushion, a bumper, a pin, a pocket...), at their moments.
export function physEventSounds(ph, add, type) {
  if (!ph || !ph.rec || REDUCED) return;
  if (type === 'bowling') { bowlEventSounds(ph, add); return; }   // (Bowling's own: the rumble, the crash, the pit; bowling/view.js)
  if (type === 'golf') { viewOf('golf').golfEventSounds(ph, add); return; }      // (Mini Golf's own: the putter, the knocks, the posts, the cup; golf/view.js)
  if (Array.isArray(ph.pocketed)) { poolEventSounds(ph, add); return; }   // Pool: its own (below)
  for (const e of ph.events || []) { const t = e.t * 1000; if (e.k === 'balls') add('clack', t); else if (e.k === 'wall') add('cushion', t); else if (e.k === 'bump') add('bumper', t); else if (e.k === 'pin') add('pinHit', t); else if (e.k === 'hole') add('plop', t); else if (e.k === 'pocket') add(e.id === 'cue' ? 'thud' : 'plop', t); else if (e.k === 'lip') add('clink', t); else if (e.k === 'gutter') add('thud', t); else if (e.k === 'pit' || e.k === 'end') add('thud', t); }
}
// Pool's sounds, each from its event in the recording, once: the cue on the white as the shot starts (harder with the
// power), two balls meeting (a tick, a clack or a crack by how fast they met: e.v, an eighth of the units a second), a
// cushion (soft or full), a ball dropping into a pocket, the white going down.
function poolEventSounds(ph, add) {
  add(ph.power < 0.34 ? 'poolCueSoft' : 'poolCue', 0);
  for (const e of ph.events || []) {
    const t = e.t * 1000;
    if (e.k === 'balls') add(e.v <= 2 ? 'poolTick' : e.v <= 9 ? 'poolClack' : 'poolCrack', t);
    else if (e.k === 'wall') add(e.v <= 2 ? 'poolRailSoft' : 'poolRail', t);
    else if (e.k === 'pocket') add(e.id === 'cue' ? 'poolScratch' : 'poolDrop', t);
  }
}
export function physicsSounds(f, add, won, mini, last) {   // the recording's events, as they come round in the replay; then the result
  const ph = f.phys; if (!ph) return;
  if (ph.locked) { add('clack', 0); return; }                              // Super Chaos: the putt locked in (it plays at the round's end)
  const live = ph.rec && !REDUCED, end = live ? ph.ms : 0;
  physEventSounds(ph, add, f.type);
  if (f.type === 'bowling') { add('bowlSweep', end + 60); if (ph.strike) add('bowlStrike', end); }   // (the sweep as the pins settle; a strike's fanfare. The buzz is the crash's, at its moment: bowlHit)
  else if (f.type === 'pool') {                                            // the result: the black (a buzz as the shot ends), one's own ball down and nothing else (a chime just after it drops); a scratch has had its own sound, and nothing down has none
    const mine = by => (ph.events || []).filter(e => e.k === 'pocket' && e.id !== 'cue' && e.id !== 'black' && e.id[0] === (by === 'X' ? 'x' : 'o')).pop();
    const drop = live ? mine(ph.by) : null;
    if (ph.black) add('buzz', end); else if (ph.own && !ph.theirs && !ph.scratch) add('ding', drop ? Math.min(end, drop.t * 1000 + 150) : end);
    if (ph.back) add('pop', end + 120);                               // (a scratch: the ball popping back on)
  }
  else if (ph.both) { if (!(ph.holed && (ph.holed.X || ph.holed.O))) add(ph.lip ? 'thud' : 'ding', end); }
  else if (!ph.first && !live) add(ph.lip ? 'thud' : 'ding', end);   // (Mini Golf: the cup's rattle, the lip's and the knocks are the recording's own, golfEventSounds; a putt that rolls to a stop has no sound of its own. Reduced motion, nothing played: the result's alone)
  return;
}

// ---- an online shot, played at once (Mini Golf, Pool, Bowling) ----
// Online the server plays every shot (the move function): the shooter's phone used to wait for its record (the round
// trip, and a cold start's seconds at worst) before anything moved. Now the phone also runs the shot, with the same
// simulation on the same square as the server has it (net/moves.js shotPredict), the moment it is let go, and plays
// its motion and its sounds (the balls, the cushions, the pins: no result) while the server works. The server's record
// then takes the move over where the motion has got to (physJoin, from net/room.js presentEntry): its recording the
// same (the same code on the same numbers: as it should always be), nothing changes; a different one (a device's maths
// a hair off, a square that had moved on), the motion shown here plays to its end and then eases in PHYS_SETTLE_MS to
// where the server left everything (physSettle). The result, the score, a claim and the turn are always the server's,
// shown from its record alone. Refused, or no answer: the shot is taken back and the table is as it was (physDrop).
export const PHYS_SETTLE_MS = 320;
let physPend = null;                                            // { sq, p, type, moves, at, rate, ph, tag, sounds }: the shot playing here, the server's record still to come
let joined = null;                                              // { f, tag, end, timers, moment }: the server's record took the shot over; its sounds and buzzes still to come
export const physPendOn = () => physPend;
function physPendAt(i) {                                       // the shot playing on square i, if any
  if (physPend && physPend.moves !== state.moves) physDrop(true);  // (the record moved on without it: it is not this table's any more)
  return physPend && physPend.sq === i ? physPend : null;
}
// The shot let go here (i: its square, p: the shooter, ph: the move's recording as the server will make it): its
// motion from now, and the recording's own sounds; true when it plays.
export function physLaunch(i, p, ph) {
  const sq = state.squares && state.squares[i];
  if (!sq || !PHYS_TYPES.includes(sq.mini.type) || !ph || !ph.rec || !Array.isArray(ph.rec.frames) || !ph.rec.frames.length) return false;
  physDrop(true);
  const rate = moveRate(sq.mini.type, 1), tag = { shot: i }, sounds = [];   // (rate: the mover's own move's, as playFlash will play it)
  physEventSounds(ph, (n, ms, pitch) => sounds.push([n, ms, pitch]), sq.mini.type);
  const was = SND.scope; SND.scope = tag;
  try { for (const [n, ms, pitch] of sounds) SND.play(n, { at: ms / 1000 / rate, rate: pitch }); } finally { SND.scope = was; }
  haptic('tap');                                                // (the shot made: its tap now; the result's buzz comes with the server's result)
  physPend = { sq: i, p, type: sq.mini.type, moves: state.moves, at: performance.now(), rate, ph, tag, sounds };
  physPaint();
  return true;
}
// The shot taken back (the server refused it, or could not be reached): its sounds stop and the table is as it was.
export function physDrop(quiet) {
  const pd = physPend;
  if (!pd) return false;
  physPend = null;
  SND.cut(pd.tag);
  if (!quiet) physPaint();
  return true;
}
// The same recording on both sides (the usual case: nothing to settle).
export function physSame(a, b) {
  return !!(a && b && a.rec && b.rec) && a.rec.fps === b.rec.fps && JSON.stringify(a.rec.ids) === JSON.stringify(b.rec.ids) && JSON.stringify(a.rec.frames) === JSON.stringify(b.rec.frames);
}
// The server's move with the motion this phone has shown: local's frames (and the events its sounds came from), then,
// where the two end apart, PHYS_SETTLE_MS of frames easing every ball (or pin) from local's last place to the server's,
// ending exactly on the server's last frame. A ball the server has gone (pocketed, holed, in the pit) and local has not
// goes halfway through; one local had gone and the server has not comes back there. Everything else (the result, the
// pins counted, a scratch's ball back) is the server's. Pure: the tests call it.
export function physSettle(local, server, ms = PHYS_SETTLE_MS) {
  const out = JSON.parse(JSON.stringify(server)), L = local.rec, S = server.rec, fps = L.fps || S.fps;
  const ids = S.ids.slice(); for (const id of L.ids) if (!ids.includes(id)) ids.push(id);
  const at = (rec, fr, id) => { const k = rec.ids.indexOf(id); return k < 0 || !fr || fr[2 * k] == null ? null : [fr[2 * k], fr[2 * k + 1]]; };
  const lf = L.frames[L.frames.length - 1], sf = S.frames[S.frames.length - 1];
  const frames = L.frames.map(fr => ids.flatMap(id => at(L, fr, id) || [null, null]));
  const apart = ids.some(id => JSON.stringify(at(L, lf, id)) !== JSON.stringify(at(S, sf, id)));
  const n = apart ? Math.max(1, Math.round(ms / 1000 * fps)) : 0;
  const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  for (let j = 1; j <= n; j++) {
    const u = j / n, e = ease(u);
    frames.push(ids.flatMap(id => {
      const a = at(L, lf, id), b = at(S, sf, id);
      if (j === n) return b || [null, null];                      // (the last frame: the server's, exactly)
      if (a && b) return [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      if (b) return u >= 0.5 ? b : [null, null];
      if (a) return u < 0.5 ? a : [null, null];
      return [null, null];
    }));
  }
  out.rec = { fps, ids, frames };
  out.events = JSON.parse(JSON.stringify(local.events || []));
  out.ms = Math.round(frames.length / fps * 1000);
  if (n) out.settle = Math.round(n / fps * 1000);
  return out;
}
// The server's record of this phone's shot, presented (net/room.js presentEntry, with the flash just set): the move
// plays on from where the motion here has got to, its remaining sounds (the result's) and buzzes with it. False when
// there is no shot of this phone's under way for it (the move then plays from its start, as ever).
export function physJoin(f) {
  const pd = physPend;
  if (!pd) return false;
  physPend = null;
  if (!f || !f.phys || !f.phys.rec || f.square !== pd.sq || f.by !== pd.p || f.type !== pd.type) { SND.cut(pd.tag); return false; }
  const now = performance.now(), lag = Math.round(now - pd.at), same = physSame(pd.ph, f.phys);
  if (!same) f.phys = physSettle(pd.ph, f.phys);
  const el = Math.max(1, Math.min((now - pd.at) * pd.rate, pd.ph.ms)), sp = pd.rate;   // the move's time gone here (once the motion is over: its end, so the settling and the result play in full)
  const quiet = SND.muted || !SND.loaded || !SND.ensure(false);
  playFlash(false, undefined, undefined, undefined, el);
  if (fx.move && fx.move.key === f) fx.move.quiet = quiet;        // (joined part way, but heard: the way back to the board sounds as ever)
  const all = moveSounds(f), left = pd.sounds.slice(), rest = [];
  for (const s of all) {                                          // the sounds not played here already (the recording's played from the launch), still to come
    const k = left.findIndex(x => x[0] === s[0] && Math.abs(x[1] - s[1]) < 1);
    if (k >= 0) { left.splice(k, 1); continue; }
    if (s[1] >= el - 60) rest.push(s);
  }
  if (!quiet) { const was = SND.scope; SND.scope = f; try { for (const [n, ms, rate] of rest) SND.play(n, { at: Math.max(0, ms - el) / 1000 / sp, rate }); } finally { SND.scope = was; } }
  const timers = movePlan(f, all).filter(([, ms]) => ms > el).map(([kind, ms]) => setTimeout(() => { if (state.flash === f) haptic(kind); }, (ms - el) / sp));
  const pw = momentPower(f), moment = pw ? () => { clearTimeout(mt); if (state.flash === f) shake(pw); } : null;
  const mt = pw ? setTimeout(moment, Math.max(0, (animMs(f) - el) / sp - 40)) : null;   // (Speed: the big moment as the result lands)
  joined = { f, tag: pd.tag, end: fx.move && fx.move.key === f ? fx.move.end : 0, timers, moment };
  matchLog({ k: 'note', what: 'shot', q: f.square, lag, diff: !same });   // (the match log: how long the server took, and whether the two agreed)
  return true;
}
// A tap that finished the move (ui/turns.js skipFlash: its end brought forward): the shot's sounds and buzzes from the
// launch go with it, and its big moment lands now. Gone with the move.
function physJoined(f) {
  const j = joined;
  if (!j) return;
  if (f !== j.f || !fx.move || fx.move.key !== f) { joined = null; return; }
  if (fx.move.end < j.end - 1) { joined = null; SND.cut(j.tag); j.timers.forEach(clearTimeout); if (j.moment) j.moment(); }
}

// Pool's finger let go: off the table, the cue stays as it was turned and the power bar comes out; off the bar, the shot,
// or none when it was slid back to nothing.
function poolUp(dr, e) {
  poolDrag(dr, e.clientX, e.clientY);
  physDraft = null;
  try { dr.scene.releasePointerCapture(e.pointerId); } catch (err) { /* released already */ }
  const cue = poolCue;
  if (!cue || dr.sq !== state.zoom) { physPaint(); return; }
  if (!dr.bar) { cue.set = true; physPaint(); return; }
  if (dr.power < viewOf('pool').POOL_MIN || blocked() || state.flash || state.done) { physPaint(); return; }
  const m = physShot({ aim: cue.aim, power: dr.power });
  repNote('aim', `a=${m.aim},p=${m.power}`);
  attemptMove(m);
}

let swallowAt = -1e9;
// Its listeners: main.js calls this once, in the page's original order of listeners.
export function init() {
  document.addEventListener('click', e => { if (performance.now() - swallowAt < 400) { swallowAt = -1e9; e.stopPropagation(); e.preventDefault(); } }, true);
  app.addEventListener('pointerdown', e => {
    const scene = e.target.closest && e.target.closest('[data-phys="scene"]');
    if (!scene || !scene.dataset.live || scene.classList.contains('bowling') || physDraft || blocked() || state.flash || state.done || physPend) return;
    e.preventDefault(); ownPress();
    physDraft = { sq: state.zoom, p: state.turn, pointer: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, scene };
    if (scene.classList.contains('pool')) { if (!poolCue || !poolAt) { physDraft = null; return; } physDraft.bar = poolCue.set && e.clientX > poolAt.edge; poolDrag(physDraft, e.clientX, e.clientY); }   // (Pool: the strip beside the table is the power once the cue has been turned)
    try { scene.setPointerCapture(e.pointerId); } catch (err) { /* no capture: the move and up still reach the page */ }
    physPaint();
  });
  app.addEventListener('pointermove', e => {
    const dr = physDraft;
    if (!dr || dr.pointer !== e.pointerId) return;
    if (dr.scene.classList.contains('pool')) { poolDrag(dr, e.clientX, e.clientY); return; }   // (a replay of it is made from the move: poolReplay)
    dr.x = e.clientX; dr.y = e.clientY;
    if (!dr.noted || performance.now() - dr.noted > 150) { const s = physPull(dr); dr.noted = performance.now(); repNote('drag', `a=${s.aim.toFixed(3)},p=${s.power.toFixed(3)}`); }   // the pull as it grows, for the other side's replay
  });
  app.addEventListener('pointerup', e => {
    const dr = physDraft;
    if (!dr || dr.pointer !== e.pointerId) return;
    if (dr.scene.classList.contains('pool')) { poolUp(dr, e); return; }
    dr.x = e.clientX; dr.y = e.clientY;
    const shot = physPull(dr);
    physDraft = null;
    try { dr.scene.releasePointerCapture(e.pointerId); } catch (err) { /* released already */ }
    const at = document.elementFromPoint(e.clientX, e.clientY), back = at && at.closest && at.closest('[data-act="back"]');
    if (back) { physPaint(); if (!back.disabled) { back.click(); swallowAt = performance.now(); } return; }   // let go on the Board button: no shot, and back to the board (the finger's own click after it lands on nothing)
    if (physCancel(dr, shot) || dr.sq !== state.zoom) { physPaint(); repNote('drag', 'a=0,p=0'); return; }   // a tap, a pull too short, or pulled back to the ball: nothing
    const m = physShot({ aim: shot.aim, power: shot.power });
    repNote('aim', `a=${m.aim},p=${m.power}`);
    attemptMove(m);
  });
  app.addEventListener('pointercancel', e => { if (physDraft && physDraft.pointer === e.pointerId) { physDraft = null; physPaint(); } });
}
