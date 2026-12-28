// Echo: the screen, the miniature, the move's words and sounds, and the inputs.
import { ECHO, echoAim, echoBet, echoCfg, echoPts } from './rules.js';
import { tune } from '../../core/tune.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { N, REDUCED, app, cpuPlays, state } from '../../ui/app.js';
import { fxAttr, startFx } from '../../ui/fx.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';

export let echoDraft = null;
let betPick = 0, wantPlay = false;   // this phone's bet being chosen (a draft: only the button sends it), and a bet sent whose pattern plays as soon as it lands
// Echo (v 2, the bet): a turn is the bet (how many steps, chosen on a grid of numbers over the console; the button
// sends it) and then the attempt: the pattern of that many steps plays once, from the moment the bet lands (a Play
// pattern button stands in after a reload), and from then the player stays in the square until the attempt goes in.
// Each tap lights its pad and sounds; the taps go in as one move when complete or at the first slip. Someone else's
// attempt (the computer's, the other phone's) plays as their screen did: the pattern, a beat, their taps, the result.
const ECHO_RATES = [1, 1.26, 1.5, 2];   // each pad's note (a pad's tone lasts up to 0.3 s: the result's run of notes starts as the last tap's dies away, ECHO_FX.wave)
// The pads' shapes (original, drawn here): a diamond, a disc, a triangle, a square; each pad has its own color, shape,
// corner of the console and note, so none is told from another by color alone.
const ECHO_SHAPES = ['<path d="M12 2.4L21.6 12 12 21.6 2.4 12z"/>', '<circle cx="12" cy="12" r="8.8"/>', '<path d="M12 3L21.8 20.2H2.2z"/>', '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="2.8"/>'];
const shape = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ECHO_SHAPES[k]}</svg>`;
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="l" d="M2.2 12c2.6-4.3 5.9-6.4 9.8-6.4s7.2 2.1 9.8 6.4c-2.6 4.3-5.9 6.4-9.8 6.4S4.8 16.3 2.2 12z"/><circle class="p" cx="12" cy="12" r="3.3"/></svg>';
const HAND = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.2 12.6V4.7a1.7 1.7 0 0 1 3.4 0v5.5l5 1.1c1.200.3 2 1.300 2 2.500v1.700c0 3-2.400 5.400-5.400 5.400h-1.900c-1.600 0-3.100-.8-4-2.100l-3.300-4.600c-.5-.7-.4-1.700.3-2.300.7-.6 1.700-.5 2.300.1z"/></svg>';   // the mover's go: a finger on the hub, in their color
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.8l4.600 4.600L19.200 7"/></svg>', CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
// The moments of an attempt's result on the screen (ms from the move; pre: someone else's attempt played first, else 0).
// A pattern beaten: the pads light in a rising run (wave + j x step, a note each), the ding, the level's pip and the words at `ding`.
// A slip: the wrong pad shakes and buzzes at `slip` (the tap itself), the right pad shows, with its note, at `hint`.
export const ECHO_FX = { wave: 260, step: 80, lit: 240, ding: 320, hint: 380 };
export function echoFx(e, pre) {
  const A = pre ? echoAim(e) : null, w0 = pre || ECHO_FX.wave, slip = pre && e.failAt >= 0 && e.failAt < e.taps.length ? A.tap(e.failAt) : pre;
  return { wave: w0, ding: w0 + ECHO_FX.ding, slip, hint: slip + ECHO_FX.hint };
}
const ECHO_KEY = 'ttt-echo-played';                             // the attempt whose pattern has played: a reload does not play it again
const echoId = (sq, p, seq) => `${state.online ? state.online.matchId || state.online.code || 'on' : 'local'}:${state.moves}:${sq}:${p}:${seq.join('')}`;
export function echoPre(f) { return f && f.type === 'echo' && f.echo && !f.echo.bet && !f.timeout && !REDUCED && (state.online ? f.by !== state.online.me : cpuPlays(f.by)) ? echoAim(f.echo).end : 0; }   // someone else's attempt: it plays first
export const echoPinned = () => !!(echoDraft && echoDraft.at != null && state.screen === 'mini' && state.zoom === echoDraft.sq && !state.flash);
// The screen: the tallies (each player's points of the target), the console (four chunky pads round a hub on a dark
// plate), the step pips under it and the result line. What state it is in shows without a word:
//   the bet: a grid of numbers over the console, the one chosen in ink, and the button that bets it;
//   watching (the pattern playing): the hub is an eye, the plate plain, a step pip fills in ink as each step lights;
//   your go (the pads alive): the hub is a finger on the mover's color, the plate ringed in it, the pips empty again,
//     the next one ringed, each filling in the mover's color as its pad is tapped;
//   the result: a tick or a cross on the hub; a pattern made lights the pads in a rising run; a slip shakes the wrong
//     pad under a cross and shows the right one in a green ring.
function echoTable(mini, a, o) {
  const fb = a && a.echo && a.echo.bet ? a.echo : null;          // a bet just made (its own short flash)
  const e = a && a.echo && !a.echo.bet ? a.echo : null, l = mini.last, turn = o.turn, mover = e || fb ? a.by : turn, S = tune(mini).step || ECHO.step;   // (the admin's settings: the pattern's pace)
  const C = echoCfg(tune(mini)), pts = echoPts(mini), bet = echoBet(mini, mover);
  const pre = e ? echoPre(a) : 0, A = pre ? echoAim(e) : null, F = e ? echoFx(e, pre) : null, won = !!e && (a.kind === 'claim' || a.kind === 'match');
  const tal = p => ptsTally(p, o, C.target, pts[p], e && a.by === p ? e.from : pts[p], e && e.pass && a.by === p ? F.ding : null);
  const seq = e && e.seq && e.seq.length ? e.seq : bet ? bet.seq : [];
  const mine = !o.view && !e && !fb && !o.locked;               // this phone's turn here
  const picking = mine && !bet, trying = mine && !!bet;
  if (!trying) echoDraft = null;
  else {
    const id = echoId(o.zoom, mover, seq);
    if (!echoDraft || echoDraft.id !== id) {                     // a fresh attempt: its pattern plays as the bet lands (or, after a reload mid-attempt, straight to the pads)
      let played = false; try { played = localStorage.getItem(ECHO_KEY) === id; } catch (err) { /* no storage */ }
      echoDraft = { id, sq: o.zoom, taps: [], at: played ? -1 : null };
      if (!played && wantPlay) setTimeout(() => echoPlayAct(), 0);
    }
    wantPlay = false;
  }
  if (picking) betPick = Math.max(C.lo, Math.min(C.hi, betPick || Math.min(C.hi, C.lo + 2)));
  const started = trying && echoDraft.at != null, fresh = started && echoDraft.at >= 0, playEnd = seq.length * S;
  const bad = e && !e.pass && e.failAt >= 0 ? e.taps[e.failAt] : -1, right = e && !e.pass && e.failAt >= 0 ? seq[e.failAt] : -1;   // a slip: the pad tapped, the pad it should have been
  const anims = k => {                                           // each pad's flashes, timed from the pattern's start (or from the move)
    const out = [];
    if (fresh || pre) seq.forEach((x, i) => { if (x === k) out.push(`padlit ${ECHO.flash}ms ${i * S}ms`); });   // (shorter than a step: the same pad twice in a row flashes twice, dark between)
    if (pre) e.taps.forEach((x, i) => { if (x === k && !(i === e.failAt && !e.pass)) out.push(`padlit .3s ${A.tap(i)}ms`); });
    if (e && e.pass) out.push(`padlit ${ECHO_FX.lit}ms ${F.wave + k * ECHO_FX.step}ms`);   // a pattern made: the pads light in a rising run (no fill: an animation held early would cover the flashes listed before it)
    if (e && e.pass && won) out.push(`padlit 200ms ${F.ding + 80}ms`, `padlit 280ms ${F.ding + 340}ms`);   // the winning pattern: all four together, twice (the game's own winning moment)
    if (bad === k) out.push(`cardshake .45s ${F.slip}ms`, `padbad 1ms ${F.slip}ms forwards`);
    else if (right === k) out.push(`padhint .7s ${F.hint}ms`);
    return out.join(', ');
  };
  const live = started;
  const pad = k => {
    const an = anims(k);
    const cls = 'epad k' + k + (an ? ' play' : '') + (live ? ' live' : '');
    return `<button class="${cls}"${an ? ` style="--lit:${an}"` : ''} data-act="echo-tap" data-k="${k}" aria-label="Pad ${k + 1}"${live ? '' : ' disabled'}>${shape(k)}${bad === k ? `<i class="ebad tf" style="--f:${F.slip}ms">${CROSS}</i>` : ''}</button>`;
  };
  // the hub and the plate's ring: an eye while the pattern plays (until `u`), then a finger on the mover's color (from it)
  const u = fresh ? playEnd : pre ? A.play : null, go = started || !!e;
  const hub = `<div class="ehub" aria-hidden="true">${go && u == null ? '' : `<span class="ehw${u != null ? ' tu' : ''}"${u != null ? ` style="--u:${u}ms"` : ''}>${EYE}</span>`}${go ? `<span class="ehg ${mover}${u != null ? ' tf' : ''}"${u != null ? ` style="--f:${u}ms"` : ''}>${HAND}</span>` : ''}${e && e.pass ? `<span class="ehr tf" style="--f:${F.ding}ms">${TICK}</span>` : ''}</div>`;
  const ring = go ? `<i class="ering ${mover}${u != null ? ' tf' : ''}"${u != null ? ` style="--f:${u}ms"` : ''}></i>` : '';
  const lock = fresh ? `<div class="elock tu" style="--u:${playEnd}ms" aria-hidden="true"></div>` : '';
  // the bet: every number from the smallest to the biggest, over the console
  const nums = []; for (let n = C.lo; n <= C.hi; n++) nums.push(n);
  const pick = picking ? `<div class="ebets ${mover}" role="radiogroup" aria-label="How many steps">${nums.map(n => `<button class="ebet${n === betPick ? ' on' : ''}" role="radio" aria-checked="${n === betPick}" data-act="echo-bet" data-n="${n}">${n}</button>`).join('')}</div>` : '';
  const pads = `<div class="epads${mine && !started ? ' idle' : ''}">${ring}${[0, 1, 2, 3].map(pad).join('')}${hub}${lock}${pick}</div>`;
  // the step pips: each fills in ink as its step of the pattern lights (and all clear as the pattern ends), then in
  // the mover's color as its pad is tapped back, the next one ringed
  const taps = started ? echoDraft.taps : [];
  const seen = i => `eseen ${(u - i * S).toFixed(0)}ms ${(i * S).toFixed(0)}ms`;
  const sc = `esteps ${mover}${seq.length > 10 ? ' many' : ''}`;
  const steps = trying ? `<div class="${sc}" aria-label="${taps.length} of ${seq.length} tapped">${seq.map((_, i) => `<i class="${i < taps.length ? 'on' : started && i === taps.length ? 'nx' + (fresh ? ' late' : '') : ''}"${fresh ? ` style="--f:${playEnd}ms;--an:${seen(i)}"` : ''}></i>`).join('')}</div>`
    : pre ? `<div class="${sc}">${seq.map((_, i) => { const hit = i < e.taps.length && (e.pass || i < e.failAt); return `<i style="--an:${seen(i)}${hit ? `, etap 1ms ${A.tap(i)}ms forwards` : i === e.failAt && !e.pass && i < e.taps.length ? `, eslip 1ms ${A.tap(i)}ms forwards` : ''}"></i>`; }).join('')}</div>`
    : e ? `<div class="${sc}">${seq.map((_, i) => `<i class="${i < e.taps.length && (e.pass || i < e.failAt) ? 'on' : i === e.failAt && !e.pass && i < e.taps.length ? 'no' : ''}"></i>`).join('')}</div>` : '<div class="esteps"></div>';
  const who = p => `<b class="${p}">${N(p)}</b>`;
  const note = picking ? '<p class="arcnote">How many steps?</p>'
    : trying ? `<p class="arcnote">Picked: ${seq.length} steps</p>`
    : pre ? `<p class="arcnote">${who(mover)} picked ${e.len}</p>`
    : fb ? `<p class="arcnote">${who(mover)} picked ${fb.bet}</p>`
    : e ? '<p class="arcnote"></p>' : bet ? `<p class="arcnote">${who(mover)} bet ${bet.n}</p>` : o.view ? '<p class="arcnote"></p>' : `<p class="arcnote">${who(turn)} is choosing a bet</p>`;
  const res = e ? `<p ${lateAt('arcres ' + (e.pass ? 'ok' : 'no'), e.pass ? F.ding : pre)} role="status">${e.pass ? (pre ? `${who(mover)} made ${e.len} · +${e.len}` : `Made ${e.len}! +${e.len}`) : `${pre ? who(mover) + ' slipped' : 'Slipped'} at step ${e.failAt + 1} of ${e.len} · 0`}</p>`
    : l && l.len && !mine ? `<p class="arcres ${l.pass ? 'ok' : 'no'}">${l.pass ? `${who(l.by)} made ${l.len} · +${l.len}` : `${who(l.by)} slipped at step ${l.failAt + 1} of ${l.len}`}</p>` : '<p class="arcres"></p>';
  const goBtn = trying && !started;
  const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>';
  const play = o.view ? '' : picking ? `<div class="cbtns one"><button class="big eplay ${mover}" data-act="echo-go">${PLAY}Pick ${betPick} · Play</button></div>`
    : `<div class="cbtns one${goBtn ? '' : ' hold'}"><button class="big eplay ${mover}" data-act="echo-play"${goBtn ? '' : ' disabled tabindex="-1" aria-hidden="true"'}>${PLAY}Play pattern</button></div>`;   // the row stays (hidden) so the pads never move
  return `<div class="g-arc g-echo"><div class="ctals">${tal('X')}${tal('O')}</div><div class="echo"${fxAttr(fresh ? echoDraft.at : null, 'rt')}>${note}${pads}${steps}${res}</div>${play}</div>`;
}
// Echo: a pad tapped back (from the press itself: no waiting for the click). It lights and sounds; the
// attempt goes in when it is complete, or at the first slip.
function echoTap(el) {
  if (!echoDraft || echoDraft.at == null || echoDraft.sq !== state.zoom || state.flash || state.done || blocked()) return;
  const mini0 = state.squares[state.zoom].mini, k = Number(el.dataset.k), bt = echoBet(mini0, state.turn), seq = bt ? bt.seq : [];
  if (!seq.length) return;
  if (echoDraft.at >= 0 && performance.now() - echoDraft.at < seq.length * (tune(mini0).step || ECHO.step)) return;   // the pattern is still playing: a tap counts for nothing yet (it could be followed light by light)
  SND.play('tone', { rate: ECHO_RATES[k] }); haptic('tap');
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  clearTimeout(el.offTimer); el.offTimer = setTimeout(() => el.classList.remove('on'), 220);
  echoDraft.taps.push(k);
  const n = echoDraft.taps.length;
  if (seq[n - 1] !== k || n === seq.length) {
    const taps = echoDraft.taps.slice(); echoDraft = null;
    try { localStorage.removeItem(ECHO_KEY); } catch (err) { /* no storage */ }
    attemptMove(taps); return;
  }
  const dots = app.querySelectorAll('.esteps i');   // (in place: the pads keep their place and their animations)
  if (dots[n - 1]) { dots[n - 1].classList.remove('nx', 'late'); dots[n - 1].classList.add('on'); }
  if (dots[n]) dots[n].classList.add('nx');
}
const ECHO_MINI = `<div class="tepads">${[0, 1, 2, 3].map(k => `<i class="k${k}">${shape(k)}</i>`).join('')}</div>`;   // the console, small: the four pads on their plate
export function miniature(mini, final) {   // the pads, and each player's points as a bar
  const pts = echoPts(mini), goal = echoCfg(tune(mini)).target;
  return thumbArt(ECHO_MINI, barRows(pts, goal), 'techow', `Echo: X ${pts.X}, O ${pts.O} of ${goal} points`);
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  g = echoTable(mini, a, { view, locked, turn, zoom: state.zoom }); return g;
}
export function moveText(f, who) {
  return f.echo ? (f.echo.bet ? `${who} picked ${f.echo.bet}` : f.echo.pass ? `${who} made ${f.echo.len}` : `${who} slipped at step ${f.echo.failAt + 1}`) : `${who} tried`;
}
export const hold = f => (f.echo && f.echo.bet ? 0 : null);     // a bet: straight on to its pattern
export function heldSub(mini, turn, f, a) { const b = echoBet(mini, turn); return f || !b ? '' : `<b class="${turn}">${N(turn)}</b> picked ${b.n}`; }
// Someone else's attempt: their pattern's notes, then their taps'. The result: a pattern beaten runs up the four pads' notes
// and dings; a slip buzzes with the wrong tap (a missed turn has the page's own buzz) and the right pad's note follows.
export function sounds(f, add, won, mini, last) {
  const e = f.echo; if (!e) return;
  if (e.bet) { add('ccPick', 0); return; }
  const pre = echoPre(f), F = echoFx(e, pre);
  if (pre) { const A = echoAim(e); e.seq.forEach((k, i) => add('tone', i * (e.step || ECHO.step), ECHO_RATES[k])); e.taps.forEach((k, i) => add('tone', A.tap(i), ECHO_RATES[k])); }
  if (e.pass) { ECHO_RATES.forEach((r, k) => add('tone', F.wave + k * ECHO_FX.step, r)); add('ding', F.ding); return; }
  if (!f.timeout) add('buzz', F.slip);
  if (e.failAt >= 0 && e.seq && e.seq[e.failAt] != null) add('tone', F.hint, ECHO_RATES[e.seq[e.failAt]]);
}
// Echo: the taps come from the press itself (pointerdown, echoTap); the click after it does nothing
export function echoTapAct(el, e, act) {
  return;
}
// Echo: the pattern plays, once; from now the player stays in the square until the attempt goes in
export function echoPlayAct(el, e, act) {
  if (!echoDraft || echoDraft.at != null || echoDraft.sq !== state.zoom || state.screen !== 'mini' || state.flash || state.done || blocked()) return;
  const mini = state.squares[state.zoom].mini, bt = echoBet(mini, state.turn); if (!bt) return;
  const seq = bt.seq, S = tune(mini).step || ECHO.step, at = performance.now();
  echoDraft.at = at; startFx('echo', echoDraft.id, at);
  seq.forEach((k, i) => SND.play('tone', { at: i * S / 1000, rate: ECHO_RATES[k] }));
  try { localStorage.setItem(ECHO_KEY, echoDraft.id); } catch (err) { /* no storage */ }
  render();
}
// The bet: a number picked (a draft), and the button that bets it; its pattern plays as soon as the bet has landed.
export function echoBetAct(el) {
  const n = Number(el.dataset.n); if (!Number.isInteger(n) || n === betPick) return;
  betPick = n; SND.play('ccPick'); render();
}
export function echoGoAct() {
  if (state.flash || state.done || blocked() || !betPick) return;
  wantPlay = true; attemptMove({ bet: betPick });
}
// Its own controls (data-act): the page's click handler hands them here.
export const actions = { 'echo-tap': echoTapAct, 'echo-play': echoPlayAct, 'echo-bet': echoBetAct, 'echo-go': echoGoAct };

// Its listeners: main.js calls this once, in the page's original order of listeners.
export function init() {
  app.addEventListener('pointerdown', e => {
    const pad = e.target.closest && e.target.closest('.epad.live:not(:disabled)');
    if (!pad || state.screen !== 'mini') return;
    e.preventDefault(); ownPress();
    echoTap(pad);
  });
}
