// The same timestamp log drives the player's walk and the committed replay. The online clock starts
// on the server. The client can animate footsteps immediately but only gets the real cue near wake-up.
import { underWay } from '../../ui/underway.js';
import { redCfg, redResult, redTimeline, redWaits, redWalk, RED_SHOW } from './rules.js';
import { tune } from '../../core/tune.js';
import { scene, paint, miniature as tile } from './art.js';
import { SND, ownPress } from '../../audio/sound.js';
import { redStart } from '../../net/redlight.js';
import { attemptMove } from '../../net/moves.js';
import { blocked, moveWait } from '../../net/room.js';
import { app, mv, REDUCED, state } from '../../ui/app.js';
import { clockLeft } from '../../ui/clock.js';
import { fxAt } from '../../ui/fx.js';
import { ownMove } from '../../ui/haptics.js';
import { pressTime } from '../../ui/press.js';
import { arcTally } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { runInputAt } from '../../ui/runner.js';
import { flashAnimating, skipFlash } from '../../ui/turns.js';

export const ownLine = true;
export const replay = { synth: () => [] };
let live = null, pending = null, src = null, skipped = null, hooked = false, raf = 0;
underWay(() => (live ? live.sq : null));
export const redPinned = () => !!live;
const TENSION = 460, STEP = 240, SNORE = 1280;
const clamp = n => Math.min(1, Math.max(0, n));
const percent = n => Math.floor(clamp(n) * 100) + '%';
function walking(times, t) {
  let i = 0;
  while (i < times.length && times[i] <= t) i++;
  return i % 2 === 1;
}
const distance = (c, l, t) => Math.min(c.length, l.from + redWalk(l.times || [], t) * c.speed / 1000);
const result = l => l.ans === 'tie' ? 'Dead heat!' : l.caught ? 'Caught!' : l.end < l.open || l.reached ? 'Finish!' : 'Safe!';
const walkingLabel = 'Hold to walk';

// A fake eye never completes a wake. The real cue always takes priority, including if the tail
// of a snort overlaps it. The penalty slides the runner back from the point of capture.
export function redFrame(c, pos, by, l, ms, shadow = 1, reduced = false) {
  const t = Math.max(0, ms), end = l?.end ?? Infinity, done = t >= end;
  const awake = l && end >= l.open, wake = l && (!done || awake) ? clamp((t - l.wake) / Math.max(1, l.open - l.wake)) : 0;
  const f = l && !done && t < l.wake ? l.fakes?.find(a => a.at <= t && t < a.at + a.duration) : null;
  const frame = { X: pos.X / c.length, O: pos.O / c.length, escapeX: pos.X >= c.length ? 1 : 0, escapeO: pos.O >= c.length ? 1 : 0, mover: by, t,
    walking: !!l && !done && walking(l.times || [], t), caught: !!(done && l.caught), wake,
    tension: l && (!done || awake) ? clamp((t - l.wake + TENSION) / TENSION) * clamp(shadow) : 0,
    fake: f ? (f.kind === 'peek' ? 'eye' : f.kind) : null, scare: f ? (.3 + .7 * c.scare) * Math.sin(Math.PI * (t - f.at) / f.duration) : 0 };
  if (l) {
    const back = frame.caught ? 1 - clamp((t - end - 150) / 450) : 0;
    frame[by] = (done ? l.to + (back ? (l.peak - l.to) * back : 0) : distance(c, l, t)) / c.length;
    // Every finisher escapes, including the first arrival awaiting an equal-turn
    // answer. This is presentation only: it never claims a winner or changes distance.
    frame['escape' + by] = done && !l.caught && l.to >= c.length ? reduced ? 1 : clamp((t - end) / RED_SHOW) : 0;
  }
  return frame;
}

// The press itself starts a local race. Online, keep the current finger state while waiting for
// the scheduled start, so a quick release during setup doesn't create an invisible first step.
function begin(id, at) {
  const sq = state.squares?.[state.zoom], mini = sq?.mini, by = state.turn;
  if (!src?.mine || src.mini !== mini || src.by !== by || mini?.type !== 'redlight' || redWaits(mini, by) || sq.owner || state.flash || state.done || state.winner || blocked()) return false;
  const L = live = { sq: state.zoom, game: state.online?.game, match: state.id, mini, by, sh: tune(mini).wakeShadow, from: mini.pos[by], c: redCfg(mini),
    pointer: id, start: at, times: [0], heard: -1, end: Infinity, finished: false };
  if (!state.online) Object.assign(L, redTimeline(mini, by));
  else {
    L.start = Infinity; L.wake = L.open = Infinity; L.times = []; L.fakes = [];
    redStart(L.game, L.sq, timeline => {
      if (live !== L) return;
      if (!timeline) { if (!L.finished) fail(L); return; }
      Object.assign(L, timeline);
      // Late packets must not turn a catch into a finish.
      if (L.open < L.end) L.finished = false;
    }).then(({ start, fakes, times = [], edge, expired }) => {
      if (live !== L) return;
      Object.assign(L, { start, fakes, times, edge, expired });
      // On a reconnect keep the committed prefix, and resume with the finger as it is now.
      if (!expired && (L.pointer != null) !== (times.length % 2 === 1) && times.length < 128) {
        times.push(Math.max((times.at(-1) ?? -1) + 1, Math.round(performance.now() - start)));
        edge(times);
      }
    }).catch(() => fail(L));
  }
  render();
  return true;
}
function fail(L) {
  if (live !== L) return;
  live = null;
  render();
  const button = app.querySelector('.g-redlight .rl-hold');
  if (button) button.textContent = 'Reconnect · Hold to retry';
}
function input(id, down, at) {
  const L = live;
  if (!L) return down && begin(id, at);
  if (L.finished || L.expired || (down ? L.pointer != null : L.pointer !== id)) return false;
  const t = Math.round(at - L.start);
  if (t > L.open || L.times.length >= 128) return false;
  L.pointer = down ? id : null;
  if (at < L.start) L.times = down && Number.isFinite(L.start) ? [0] : [];
  else {
    const ms = Math.max(t, (L.times.at(-1) ?? -1) + 1);
    if (ms > L.open) return false;
    L.times.push(ms);
  }
  L.edge?.(L.times);
  return true;
}
function hook() {
  if (hooked || !app?.addEventListener) return;
  hooked = true;
  app.addEventListener('pointerdown', e => {
    if (state.screen !== 'mini' || e.button !== 0 || !runInputAt(e.target) || !e.target.closest('main.mini')?.querySelector('.g-redlight') || e.target.closest('button:not(.rl-hold)')) return;
    if (input(e.pointerId, true, pressTime(e))) { e.preventDefault(); ownPress(); }
  }, { passive: false });
  const up = e => { if (live) input(e.pointerId, false, pressTime(e)); };
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  app.addEventListener('keydown', e => {
    if (e.repeat || ![' ', 'Enter'].includes(e.key) || !e.target.closest?.('.rl-hold')) return;
    e.preventDefault();
    if (input(e.key, true, pressTime(e))) ownPress();
  });
  window.addEventListener('keyup', e => { if (live) input(e.key, false, pressTime(e)); });
  const freeze = () => { if (live?.pointer != null) input(live.pointer, false, performance.now()); };
  window.addEventListener('blur', freeze);
  document.addEventListener('visibilitychange', () => { if (document.hidden) freeze(); });
}

// Each sound is emitted just once as its moment passes, even through a redraw.
function cues(l, from, to, add) {
  const cue = (n, at) => { if (from < at && at <= to) add(n, at); };
  const last = Math.min(to, l.end);
  for (let i = Math.max(0, Math.floor(from / SNORE) + 1) * SNORE; i < Math.min(l.wake - TENSION, l.end) && i <= last; i += SNORE) cue('rlSnore', i);
  for (let i = Math.max(0, Math.floor(from / STEP) + 1) * STEP; i < l.end && i <= last; i += STEP) if (walking(l.times || [], i)) cue('rlStep', i);
  for (const f of l.fakes || []) if (f.at < Math.min(l.wake, l.end)) cue('rlSnort', f.at);
  // The warning rumble goes with the wake shadow (Jared, December 2026): at 0 the eyes open with no warning at all.
  if (l.sh !== 0 && l.wake - TENSION < l.end) cue('rlRise', Math.max(0, l.wake - TENSION));
  if (l.wake < l.end) cue('rlWake', l.wake);
  if (Number.isFinite(l.end)) cue(l.caught ? 'rlCaught' : 'rlSafe', l.end);
}
export function sounds(f, add) {
  if (f.redlight && !ownMove(f)) cues(f.redlight, -1, f.redlight.end, add);
}
function tick(L, now) {
  if (state.screen !== 'mini' || state.id !== L.match || state.zoom !== L.sq || state.turn !== L.by || state.online?.game !== L.game ||
      state.winner || state.done || state.flash || state.squares[L.sq]?.mini.type !== 'redlight') { live = null; return; }
  const t = now - L.start;
  if (t < 0 || (L.expired && !Number.isFinite(L.open))) return;
  if (!L.finished && (t >= L.open || distance(L.c, L, t) >= L.c.length)) {
    // The finish can precede the server's reveal. Infinity represents the undisclosed wake.
    L.times = L.times.filter(ms => ms <= L.open);
    Object.assign(L, redResult(L.mini, L.by, L.times, L));
    L.finished = true;
  }
  cues(L, Math.max(t - 200, L.heard), t, n => SND.play(n));
  L.heard = t;
  if (L.finished && (t >= L.end + RED_SHOW || (clockLeft() ?? Infinity) <= (L.game ? 900 : 0))) {
    live = null;
    pending = L.game ? L : null;
    attemptMove({ times: L.times });
    render();
  }
}

function frame(now) {
  raf = 0;
  if (live) tick(live, now);
  const root = app.querySelector('.g-redlight'), svg = root?.querySelector('.rl-scene');
  if (!svg || !src) return;
  const { mini, c, flash, rest, by } = src;
  const l = live || flash?.redlight || rest;
  let ms = now;
  if (live) ms = live.expired && !Number.isFinite(live.open) ? -1 : now - live.start;
  else if (flash) ms = now - (fxAt('move', flash) ?? now);
  else if (rest) ms = rest.end + RED_SHOW;
  const r = redFrame(c, mini.pos, by, ms < 0 ? null : l, ms < 0 ? now : ms, tune(mini).wakeShadow / 100, REDUCED);
  paint(svg, r);
  const fig = root.querySelector('.rl-' + by);
  if (fig && fig.textContent !== percent(r[by])) fig.textContent = percent(r[by]);
  const b = root.querySelector('.rl-hold');
  if (b && l) {
    const label = ms < 0 ? 'Get ready…' : ms >= l.end ? result(l) : r.walking ? 'Release to freeze' : 'Frozen';
    if (b.textContent !== label) b.textContent = label;
    b.classList.toggle('down', r.walking);
  }
  if (!rest && !raf) raf = requestAnimationFrame(frame);
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn) {
  hook();
  const own = a?.redlight && ownMove(a), flash = a?.redlight && !own ? a : null;
  if (own && skipped !== a && flashAnimating()) {
    skipped = a;
    setTimeout(() => { if (state.flash === a) skipFlash(); }, 0);
  }
  const waits = !view && !d && !a && redWaits(mini, turn);
  // Hold the last painted position until the committed move arrives, even on a slow connection.
  if (!moveWait || pending?.game !== state.online?.game || pending?.sq !== state.zoom || a || d || view) pending = null;
  // Online presentation holds its done result alongside the active flash.
  // It must not stop the replay loop before the attempt has played.
  const rest = flash ? null : (view || d || own) && mini.last ? mini.last : pending;
  const by = live?.by || flash?.redlight.by || rest?.by || turn;
  const mine = !view && !locked && !d && !a && !waits;
  const c = redCfg(mini);
  src = { by, c, mini, flash, rest, mine };
  if (!raf && typeof requestAnimationFrame === 'function') raf = requestAnimationFrame(frame);
  const tally = p => {
    const pos = flash?.redlight.by === p ? flash.redlight.from : mini.pos[p];
    return arcTally(p, { view, turn: by }, `<span class="rl-pct rl-${p}">${percent(pos / c.length)}</span>`);
  };
  const label = rest ? result(rest) : mini.final && !a ? 'Last chance · Hold to walk' : walkingLabel;
  const btn = view ? '' : waits ? `<button class="big ${by}" data-act="move" ${mv('claim')}${locked ? ' disabled' : ''}>Take it</button>`
    : `<button class="big ${by} rl-hold" data-act="rl-hold" aria-live="polite"${mine ? '' : ' disabled'}>${label}</button>`;
  return `<div class="g-redlight${live ? ' run' : ''}"><div class="ctals">${tally('X')}${tally('O')}</div>${scene()}${btn}</div>`;
}
export function miniature(mini) {
  const c = redCfg(mini);
  return tile(mini.pos.X / c.length, mini.pos.O / c.length);
}
export function moveText(f, who) {
  const l = f.redlight;
  if (!l) return '';
  return l.caught ? `${who} got caught!` : l.end < l.open ? `${who} reached the finish!` : `${who} froze in time!`;
}
