// Stop Watch: the screen, the miniature, the move's words and sounds, and this phone's attempt.
// The screen: the two tallies, the target on a card, a big stopwatch with its readout, the reserved result line and the
// button. This phone's attempt: Start sets the watch going (its hand sweeping, the readout counting in hundredths, real
// time whatever the Animation setting); after `fade` ms the face dissolves (the readout and the hand fade and blur away,
// a faint "?" left), and a tap anywhere on the game (or Stop) stops it, on the press itself (ui/press.js): the time it
// stopped at is on show in that same frame, and the button on top of the watch goes in and springs back (it does at
// Start too). A beat later (STW.beat) comes the verdict: the band's color, the words in the line ("0.04s early · +3"),
// the points filling in; the attempt goes in once the result has been on show (STW.show). No tap: the
// watch stops by itself STW.late past the target. Someone else's attempt plays from the move: the watch counting from
// Start to their tap, fading at the same moment, the time as it stops, the beat and the verdict.
import { underWay } from '../../ui/underway.js';
import { STW, stwBand, stwCfg, stwOff, stwPerfect, stwPts, stwRunMs, stwTarget, stwWaits } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { attemptMove } from '../../net/moves.js';
import { haptic } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { N, NT, app, mv, state } from '../../ui/app.js';
import { clockLeft } from '../../ui/clock.js';
import { fxAt } from '../../ui/fx.js';
import { ownMove } from '../../ui/haptics.js';
import { pressTaken, pressTime, pressTook } from '../../ui/press.js';
import { lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { runInputAt } from '../../ui/runner.js';
import { thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';
import { flashAnimating, skipFlash } from '../../ui/turns.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is the moment of a tap: played from the flash, never pressed in
export const STWV = { fog: 600, down: 90, up: 170, pop: 180 };     // ms: the face dissolving; the watch's button held in, then springing back; the stopped time's bump
// The watch's own button, t ms after it was pressed: 1 right in, 0 out. The stopped time's size, t ms after the stop.
// Both are worked out from the attempt's clock, never a CSS animation: a redraw can't play them again.
export const stwPress = t => (t < 0 || t >= STWV.down + STWV.up ? 0 : t < STWV.down ? 1 : (1 - (t - STWV.down) / STWV.up) ** 2);
export const stwPop = t => (t < 0 || t >= STWV.pop ? 1 : 1 + 0.16 * (1 - t / STWV.pop) ** 2);
const BAND = ['best', 'good', 'ok', 'miss'];
let live = null;                                                   // this phone's attempt: { sq, p, mini, c, target, t0, stop (ms or null), at (when it stopped, ms from t0), shown }
underWay(() => (live ? live.sq : null), () => finish());   // (the page hidden: it goes in as it stands)
let src = null, skipped = null, hooked = false, raf = 0;

export const stwFmt = ms => (Math.round(Math.max(0, ms) / 10) / 100).toFixed(2);
// The words of an attempt: how far off and which way, and the points.
const ANS = { passed: ' · takes it!', held: ' · not enough', tie: ' · dead level!' };
export function stwWords(l) {
  if (!l) return '';
  const a = l.ans ? ANS[l.ans] : '';
  if (l.ms == null) return 'No tap · +0' + a;
  if (l.perfect) return 'Spot on! · Square won!';
  const d = Math.round(l.ms / 10) - l.target * 100, s = !d ? 'Spot on!' : `${(Math.abs(d) / 100).toFixed(2)}s ${d < 0 ? 'early' : 'late'}`;
  return `${s} · +${l.pts}${a}`;
}
// The scoring key under the button: a perfect time (when it wins), then each band and its points; the one an attempt
// earned lights in the tapper's color as the result comes back (lit: 'x' the perfect time, 0-2 a band, else none).
function key(c, lit, at) {
  const chip = (k, html) => `<span ${k === lit ? (at != null ? lateAt('stwk', at, 'hit late') : 'class="stwk hit"') : 'class="stwk"'}>${html}</span>`;
  return `<div class="stwkey" aria-label="Scoring">${c.perfect ? chip('x', '<b>Exact</b> = win') : ''}${c.b.map((b, i) => (c.p[i] > 0 ? chip(i, `<b>±${b}%</b> = ${c.p[i]}`) : '')).join('')}</div>`;
}
const litOf = (c, l) => (!l || l.ms == null ? null : c.perfect && stwPerfect(l.target, l.ms) ? 'x' : stwBand(c, stwOff(l.target, l.ms)) < 3 ? stwBand(c, stwOff(l.target, l.ms)) : null);
// What the watch shows at t ms from Start: { read: the time shown, hide: dissolved (never once stopped), stop: stopped, reveal: the verdict in, band, press: its button, pop: the time's size }.
export function face(c, target, ms, t) {
  const run = ms == null ? target * 1000 + STW.late : ms, stopped = t >= run, reveal = t >= run + STW.beat;
  const band = stwBand(c, stwOff(target, ms));
  return { read: Math.min(t, run), hide: t >= c.fade && !stopped, stop: stopped, reveal, band, run, press: stopped ? stwPress(t - run) : stwPress(t), pop: stopped ? stwPop(t - run) : 1 };
}
function paint(f, target) {
  const root = app && app.querySelector ? app.querySelector('.g-stw') : null; if (!root) return;
  const rd = root.querySelector('.stwread'), w = root.querySelector('.stwface');
  if (rd) rd.textContent = stwFmt(f.read);
  if (w) {
    w.classList.toggle('stwgone', f.hide); w.classList.toggle('stwhalt', f.stop); w.classList.toggle('stwrev', f.reveal);
    for (const b of BAND) w.classList.toggle('b-' + b, f.reveal && BAND[f.band] === b);
    w.style.setProperty('--press', f.press.toFixed(2)); w.style.setProperty('--pop', f.pop.toFixed(3));
    w.style.setProperty('--sec', ((f.read / 1000) % 60 * 6).toFixed(1) + 'deg');
  }
}
function loop(now) {
  raf = 0;
  now = now == null ? performance.now() : now;
  let more = false;
  if (live) { tick(now); if (live) { paint(face(live.c, live.target, live.stop, now - live.t0), live.target); more = true; } }
  else if (src && src.a) {
    const at = fxAt('move', src.a), l = src.a.stw;
    if (at != null) { const t = now - at; paint(face(l.fade == null ? src.c : { ...src.c, fade: l.fade }, l.target, l.ms, t), l.target); more = t < stwRunMs(l) + STW.beat + 100; }
  }
  if (more && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(loop);
}
function go() { if (typeof requestAnimationFrame !== 'function') return; if (raf) cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); }

// ---- this phone's attempt ----
function start() {
  const sq = state.squares && state.squares[state.zoom];
  if (live || !sq || sq.mini.type !== 'stopwatch' || stwWaits(sq.mini, state.turn) || sq.owner || state.flash || state.done || state.winner || blocked() || !src || !src.mine) return false;
  const mini = sq.mini, p = state.turn;
  live = { sq: state.zoom, p, mini, c: stwCfg(mini), target: stwTarget(mini, p), t0: performance.now(), stop: undefined, at: null, faded: false, shown: false };
  SND.play('stwClick'); haptic('tap');
  render(); go();
  return true;
}
function stop(at = performance.now()) {
  const L = live; if (!L || L.stop !== undefined) return false;
  const t = Math.round(at - L.t0); if (t < 0) return false;
  L.stop = Math.min(t, L.target * 1000 + STW.late); L.at = L.stop;
  // the stopped watch goes straight onto the page: nothing is redrawn between the tap and the time showing (the verdict's redraw comes a beat later)
  paint(face(L.c, L.target, L.stop, L.stop), L.target);
  const btn = app.querySelector('.g-stw .stwbtn'); if (btn) btn.classList.add('stwdown');
  SND.play('stwClick', { rate: 1.2 }); haptic('tap');
  return true;
}
function tick(now) {
  const L = live; if (!L) return;
  if (state.screen !== 'mini' || state.zoom !== L.sq || state.winner) { finish(); return; }
  const left = clockLeft(); if (left != null && left <= (state.online ? 900 : 0) && L.stop === undefined) { L.stop = null; L.at = now - L.t0; finish(); return; }
  const t = now - L.t0;
  if (!L.faded && t >= L.c.fade && L.stop === undefined) { L.faded = true; if (L.c.fade > 0) SND.play('stwFade'); }
  if (L.stop === undefined && t >= L.target * 1000 + STW.late) { L.stop = null; L.at = t; SND.play('stwClick', { rate: 0.8 }); render(); }
  if (L.stop === undefined) return;
  if (!L.shown && t >= L.at + STW.beat) {
    L.shown = true; const band = stwBand(L.c, stwOff(L.target, L.stop));
    revealSound(band, (n, at, r) => (at ? setTimeout(() => SND.play(n, r ? { rate: r } : undefined), at) : SND.play(n, r ? { rate: r } : undefined)), 0, L.c.perfect && stwPerfect(L.target, L.stop)); haptic(band === 0 ? 'success' : band < 3 ? 'medium' : 'error');
    render();
  }
  if (L.shown && t >= L.at + STW.beat + STW.show) finish();
}
function finish() {
  const L = live; if (!L) return;
  live = null;
  attemptMove({ ms: L.stop === undefined ? null : L.stop });
  render();
}
function revealSound(band, add, at, perfect) { if (perfect) add('sparkle', (at || 0) + 200); if (band === 0) add('stwBest', at); else if (band < 3) add('stwGood', at, band === 2 ? 0.85 : 1); else add('stwMiss', at); }
function hook() {                                                  // a tap anywhere on the game stops the watch (once, the first time it is drawn)
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (!live || live.stop !== undefined || state.screen !== 'mini' || !runInputAt(e.target)) return;
    if (e.target.closest && e.target.closest('button:not(.stwbtn)')) return;
    if (e.target.closest && e.target.closest('.stwbtn')) pressTook('stw-go');
    if (stop(pressTime(e))) { e.preventDefault(); ownPress(); }
  }, { passive: false });
  app.addEventListener('keydown', e => { if (live && live.stop === undefined && (e.key === ' ' || e.key === 'Enter') && !e.repeat && e.target.closest && e.target.closest('.stwbtn')) { e.preventDefault(); pressTook('stw-go'); if (stop(pressTime(e))) ownPress(); } });
}
export const actions = { 'stw-go': (el, e) => { if (pressTaken('stw-go')) return; ownPress(); if (live) stop(pressTime(e)); else start(); } };

// ---- the view's hooks ----
const WATCH = '<svg class="stwsvg" viewBox="0 0 100 112" aria-hidden="true"><rect class="stwcrown" x="42" y="2" width="16" height="9" rx="3"/><rect class="stwstem" x="46" y="10" width="8" height="8"/><path class="stwlug" d="M80 20l7-7 6 6-7 7z"/><circle class="stwcase" cx="50" cy="64" r="44"/><circle class="stwdial" cx="50" cy="64" r="36"/><g class="stwticks">' +
  Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, r1 = i % 3 ? 31 : 28; return `<line x1="${(50 + Math.sin(a) * r1).toFixed(1)}" y1="${(64 - Math.cos(a) * r1).toFixed(1)}" x2="${(50 + Math.sin(a) * 34).toFixed(1)}" y2="${(64 - Math.cos(a) * 34).toFixed(1)}"/>`; }).join('') +
  '</g><g class="stwhand"><line x1="50" y1="70" x2="50" y2="34"/></g><circle class="stwhub" cx="50" cy="64" r="3.2"/></svg>';
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = stwCfg(mini), s = a && a.stw ? a.stw : null, own = !!s && ownMove(a), on = !!live && live.sq === state.zoom;
  if (s && own && skipped !== a && flashAnimating()) { skipped = a; setTimeout(() => { if (state.flash === a) skipFlash(); }, 0); }
  const mine = !view && !s && !locked && !d && !on, other = s && !own ? s : null, waits = !view && !d && !on && !other && stwWaits(mini, turn);
  const by = on ? live.p : other ? other.by : (view || d) && mini.last ? mini.last.by : turn;
  // the target on show: this attempt's, someone else's attempt's, the last one's when looking back, else the next of whoever is on the move
  const rest = !on && !other ? ((view || d || (s && own)) && mini.last ? mini.last : null) : null;
  const target = on ? live.target : other ? other.target : rest ? rest.target : stwTarget(mini, by);
  const reveal = other ? stwRunMs(other) + STW.beat : null;
  const tal = p => {
    if (on && live.p === p) { const add = live.shown ? stwPts(live.c, stwBand(live.c, stwOff(live.target, live.stop))) : 0; return ptsTally(p, { view, turn }, c.goal, mini.pts[p] + add, add ? mini.pts[p] : null, 0); }   // (the true total, past the goal too: an answer has to beat it; the bar stops at the goal)
    if (other && other.by === p) return ptsTally(p, { view, turn }, c.goal, other.to, other.from, reveal);
    return ptsTally(p, { view, turn }, c.goal, mini.pts[p]);
  };
  // the watch's look now (the live loop and someone else's replay repaint it frame by frame)
  let fc = '', read = 0, vars = '';
  if (on) { const ff = face(live.c, live.target, live.stop, performance.now() - live.t0); read = ff.read; vars = `;--press:${ff.press.toFixed(2)};--pop:${ff.pop.toFixed(3)}`; fc = `${ff.hide ? ' stwgone' : ''}${ff.stop ? ' stwhalt' : ''}${ff.reveal ? ' stwrev b-' + BAND[ff.band] : ''}`; }
  else if (other) { read = 0; }
  else if (rest) { read = rest.ms == null ? rest.target * 1000 + STW.late : rest.ms; fc = ` stwhalt stwrev b-${BAND[rest.band]}`; }
  const lineL = on ? (live.shown ? { ...live, ms: live.stop, pts: stwPts(live.c, stwBand(live.c, stwOff(live.target, live.stop))) } : null) : rest;
  const note = !lineL && !view && !d && mini.final ? (waits ? 'No answer came: the square is yours' : `${NT(mini.final.by)} is there: one go to answer`) : '';
  const line = other ? `<p ${lateAt('stwline b-' + BAND[other.band], reveal)} role="status">${stwWords(other)}</p>` : `<p class="stwline${lineL ? ' b-' + BAND[stwBand(c, stwOff(lineL.target, lineL.ms))] : note ? ' note' : ''}" role="status">${lineL ? stwWords(lineL) : note}</p>`;
  src = { mini, c, a: other ? a : null, mine };
  const down = on && live.stop !== undefined, label = on ? 'Stop!' : 'Start';   // stopped: the button stays pressed in, the face as it was
  const btn = view ? '' : waits ? `<button class="big ${by} stwbtn" data-act="move" ${mv('claim')}${mine ? '' : ' disabled'}>Take it</button>`
    : `<button class="big ${by} stwbtn${down ? ' stwdown' : ''}" data-act="stw-go"${(mine || (on && !down)) ? '' : ' disabled'}>${label}</button>`;
  const kl = other ? litOf(c, other) : lineL ? litOf(c, lineL) : null;
  go();
  return `<div class="g-stw pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div>` +
    `<div class="stwtgt"><span>Target</span><b>${target}.00</b><small>sec</small></div>` +
    `<div class="stwbox${on ? ' live' : ''}"><div class="stwface${fc}" style="--sec:${((read / 1000) % 60 * 6).toFixed(1)}deg${vars}">${WATCH}<b class="stwread">${stwFmt(read)}</b><i class="stwq" aria-hidden="true">?</i></div></div>` +
    `${line}${btn}${key(c, kl, other ? reveal : null)}</div>`;
}
// The miniature: a little stopwatch beside each player's points as bars.
export function miniature(mini, final) {
  const c = stwCfg(mini);
  const art = '<svg class="tstw" viewBox="0 0 60 64"><rect class="tstwc" x="25" y="1" width="10" height="6" rx="2"/><circle class="tstwk" cx="30" cy="36" r="24"/><circle class="tstwd" cx="30" cy="36" r="19"/><line class="tstwh" x1="30" y1="36" x2="40" y2="23"/><circle class="tstwc" cx="30" cy="36" r="2.4"/></svg>';
  return thumbArt(art, barRows(mini.pts, c.goal), 'tstww col', `Stop Watch: X ${mini.pts.X}, O ${mini.pts.O} of ${c.goal} points`);
}
export function moveText(f, who) { const l = f.stw; return !l ? '' : l.ms == null ? `${who} didn't stop the watch` : `${who} stopped at ${stwFmt(l.ms)} for ${l.target}.00: +${l.pts}`; }
// Someone else's attempt: the start's click, the fade, the stop's click, the reveal. An attempt made here had its sounds live.
export function sounds(f, add, won, mini, last) {
  const l = f.stw; if (!l || ownMove(f)) return;
  const run = stwRunMs(l), fade = l.fade == null ? 2000 : l.fade;
  add('stwClick', 0); if (fade > 0 && fade < run) add('stwFade', fade);
  add('stwClick', run, l.ms == null ? 0.8 : 1.2);
  revealSound(l.band, add, run + STW.beat, !!l.perfect);
}
