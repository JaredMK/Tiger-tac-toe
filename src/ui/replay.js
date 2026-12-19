// Opponent replays, one system for every game (CLAUDE.md): a move the other side made (the computer's, the
// other phone's) is shown as it was committed. The square as they found it; the move's inputs pressed in, from
// the move itself (a view's replay.synth: the word, the pegs, the cards, the tiles) or the one control that made
// it (WHAT A REPLAY SHOWS, below); then the move itself, with its usual animation and result. A run,
// an attempt, a reveal or a round is in the move already (its log or recording): those views play the
// mover's screen from the flash themselves (OWN), so here only the control is pressed, if that. A Skip
// button comes up two seconds into any replay and jumps to the result. The same module logs this phone's
// inputs for the move it is about to send (repNote: the page's click handler, the views' own presses), so
// the other phone can replay them.
// A game's view may add `replay` hooks: `input(act, val, rep)` applies one logged input to its draft (a
// letter typed, a peg placed, a card picked) and returns true when it took it; `synth(move, mini)` gives
// the computer's inputs for a move when a press on the move's control is not the whole story.
import { REP, repNorm, repOf } from '../core/replay.js';
import { ATT_TYPES } from '../games/shared/attention.js';
import { FINGER_TYPES } from '../games/shared/finger.js';
import { RUN_TYPES } from '../games/shared/runner.js';
import { viewOf } from '../games/index.js';
import { SND } from '../audio/sound.js';
import { app, state } from './app.js';
import { fx, fxAt } from './fx.js';
import { render } from './render.js';
import { skipFlash } from './turns.js';
import { isRace } from '../core/race.js';

const OWN = new Set([...RUN_TYPES, ...FINGER_TYPES, ...ATT_TYPES, 'echo', 'oddone', 'trivia', 'bullseye', 'pong', 'muncher', 'redlight', 'minusone']);   // their views play the mover's screen from the flash (the run, the attempt, the reveal, the taps, the throw; Muncher's run from the move's inputs: its Start is never pressed here)
// WHAT A REPLAY SHOWS (December 2026): the committed result of the other side's turn and what this phone needs to know of
// it, never their drafting: a draft game's inputs are pressed in from the move itself (its view's replay.synth: the
// word that was played, the cards thrown, the pegs placed, the tiles laid; none picked up and put back, no letter typed
// and deleted), else the one control that made the move. Only where the logged inputs are the attempt itself are they
// played as they were: Bowling's three meter stops in time, Snake's run in chunks (and the runs, attempts, shots and
// throws in OWN, which play from the move).
const KEEP_LOG = new Set(['bowling', 'snake']);
const PRESS_SOUND = { key: 'key', bksp: 'key', enter: 'key', mmcol: 'peg', mmslot: 'peg', rlnum: 'peg', rlgrp: 'peg', rlzero: 'peg', 'hc-key': 'key', 'snap-cell': 'mark', bowl: 'mark', hpsel: 'tap' };   // a logged input's own sound as it is pressed here (a move's sounds come with the move)
export let rep = null;     // the opponent's move playing here: { sq, by, type, list, k, at, speed, lead, stage: 'inputs' | 'move', onMove, f, timer, pressed, cpu }
let note = null;           // this phone's inputs for the move it is making: { sq, p, moves, list }

// ---- recording: this phone's inputs, for the move they lead to ----
export function repNote(act, val) {
  if (state.screen !== 'mini' || state.zoom == null || rep) return;
  if (!note || note.sq !== state.zoom || note.p !== state.turn || note.moves !== state.moves) note = { sq: state.zoom, p: state.turn, moves: state.moves, list: [] };
  note.list.push([Math.round(performance.now()), act, val == null ? null : String(val).slice(0, 60)]);
  if (note.list.length > REP.max) note.list.shift();
}
// A control's value as the log writes it: the first of its data-m, -k, -c, -n, -g, -i, -v.
export function repVal(el) { for (const k of ['m', 'k', 'c', 'n', 'g', 'i', 'v']) if (el && el.dataset && el.dataset[k] != null) return `${k}=${el.dataset[k]}`; return null; }
// The log for the move going in now (the inputs since the square opened, or since the last move), and a fresh start.
export function repTake() {
  const n = note; note = null;
  if (!n || !n.list.length || n.sq !== state.zoom) return null;
  const t0 = n.list[0][0];
  return repNorm(n.list.map(([t, a, v]) => [t - t0, a, v]));
}

// ---- playback: someone else's move ----
export const repActive = () => !!rep && rep.stage === 'inputs';                      // their inputs are playing: nothing else moves
export const repOn = sq => !!rep && (sq == null || rep.sq === sq);                 // a replay of any kind is on (its Skip button shows)
// The inputs to play before a move: the mover's log, the computer's synthetic one, or one press on the move's control.
function repList(o) {
  if (o.timeout || OWN.has(o.type)) return [];
  const sq = state.squares && state.squares[o.sq];
  if (sq && isRace(sq.mini) && (sq.mini.rv !== 2 || !((viewOf(o.type) || {}).replay || {}).race)) return [];   // a race square: the move lands on the mover's own (smaller) board, from its flash; a view may opt in to its inputs there (replay.race)
  const hooks = (viewOf(o.type) || {}).replay || {};
  if (KEEP_LOG.has(o.type) && o.list && o.list.length) return o.list;   // (the inputs are the attempt itself: the meters' stops in time, the run's chunks)
  if (o.move === undefined) return [];
  if (hooks.synth) { const l = hooks.synth(o.move, o.mini, o); if (l) return l; }   // the committed move, pressed in cleanly (the word played, the cards thrown, the pegs placed)
  if (o.list && o.list.length) { const e = o.list[o.list.length - 1]; return [[0].concat(e.slice(1))]; }   // the control that made the move, alone
  return [[0, 'move', repOf(o.move)]];
}
// Start: o = { sq, by, type, mini (as the mover found it), move, list, timeout, cpu, speed, lead, gap, onMove }.
// onMove makes the move (the computer's playMove, the record's square and flash) and starts its flash.
// gap: the longest pause between two inputs as the replay shows it (ms on screen; Super Chaos trims the
// mover's thinking to 0.3 s): a longer one is cut down to it.
export function repStart(o) {
  repStop();
  const list = repTimed(o);
  rep = { sq: o.sq, by: o.by, type: o.type, list, k: 0, at: performance.now() - Math.max(0, o.elapsed || 0), speed: o.speed || 1, lead: o.lead || 0, stage: 'inputs', onMove: o.onMove, f: null, timer: null, pressed: null, cpu: !!o.cpu, start0: null };   // (elapsed: joined this far in: the inputs due by now press straight away)
  SND.scope = rep;                                                // (its sounds kept apart, for Skip: audio/sound.js SND.cut)
  if (!rep.list.length) { repMove(); return; }
  render();
  repArm();
}
// The inputs as the replay shows them: the log's times, the long pauses cut to the gap.
function repTimed(o) {
  let list = repList(o);
  if (o.gap && list.length) {
    const sp = o.speed || 1, cap = o.gap * sp;                      // (the log's own ms: shown at the replay's speed)
    let t = 0, prev = list[0][0];
    list = list.map((e, k) => { if (k) t += Math.min(cap, Math.max(0, e[0] - prev)); prev = e[0]; return [t].concat(e.slice(1)); });
  }
  return list;
}
// How long the inputs take on screen before the move (ms), for a sequence timed ahead: none, the move at once.
export function repDuration(o) {
  const list = repTimed(o), sp = o.speed || 1;
  if (!list.length) return 0;
  return (o.lead || 0) + (list[list.length - 1][0] + REP.press) / sp;
}
// When an input of the replay is due on screen (performance.now()'s clock): a view timing its own drawing to it (Bowling's arrow and meter) reads it here.
export const repDue = (r, e) => r.at + (r.lead || 0) + e[0] / (r.speed || 1);
function repArm() {
  const r = rep;
  if (!r || r.stage !== 'inputs') return;
  const n = r.list[r.k], last = r.list[r.list.length - 1];
  const due = n ? repDue(r, n) : r.at + r.lead + (last[0] + REP.press) / r.speed;   // the next input at its time; after the last, the move once its press has shown
  clearTimeout(r.timer);
  r.timer = setTimeout(repTick, Math.max(0, due - performance.now()));
}
function repTick() {
  const r = rep;
  if (!r || r.stage !== 'inputs') return;
  r.timer = null;
  const n = r.list[r.k];
  if (n) { r.k++; repApply(r, n[1], n[2] == null ? null : n[2]); repArm(); return; }
  repMove();
}
function repApply(r, act, val) {
  const hooks = (viewOf(r.type) || {}).replay || {};
  r.pressed = { act, val, at: performance.now() };
  let took = false;
  if (hooks.input) took = hooks.input(act, val, r) === true;
  if (!took && PRESS_SOUND[act]) SND.play(PRESS_SOUND[act]);
  render();
}
function repMove() {
  const r = rep;
  if (!r) return;
  r.stage = 'move'; r.pressed = null;
  const fn = r.onMove; r.onMove = null;
  if (fn) fn();
  if (rep !== r) return;                                                          // (the move ended the replay: a refused move, a reset)
  r.f = state.flash || null;
  if (!r.f) { repStop(); return; }
  if (app.querySelector('.rskip:not(.until)')) render();        // (Skip drawn again, now timed to go as the move's animation ends)
}
// Skip: the inputs still to play are dropped and the move made; a move playing out jumps to its result.
export function repSkip() {
  const r = rep;
  if (!r) return;
  if (r.stage === 'inputs') { clearTimeout(r.timer); r.timer = null; repMove(); }
  if (rep && rep.stage === 'move' && state.flash && state.flash === rep.f) skipFlash();
  SND.cut(r);                                                     // every sound of it stops now, the ones still to come too (the move's own, made just now, among them)
}
export function repStop() {
  if (!rep) return;
  clearTimeout(rep.timer);
  if (SND.scope === rep) SND.scope = null;
  rep = null;
}
// After every render: the control just pressed in the replay shows its press (for the press's moment; a
// redraw inside it shows it again), the Skip button comes up two seconds into the replay.
let pressTimer = null;
export function repMark() {
  clearTimeout(pressTimer); pressTimer = null;
  const r = rep, p = r && r.pressed;
  if (!p) return;
  const left = REP.press / r.speed - (performance.now() - p.at);
  if (left <= 0) return;
  const el = [...app.querySelectorAll(`[data-act="${p.act}"]`)].find(e => p.val == null || repVal(e) === p.val);
  if (!el) return;
  const by = r.by === 'X' || r.by === 'O' ? 'rp' + r.by : 'rpX';   // (in the mover's colour)
  el.classList.add('rpress', by);
  pressTimer = setTimeout(() => el.classList.remove('rpress', by), left);
}
export function repSkipBtn() {
  if (!rep || rep.sq !== state.zoom) return '';
  const at = rep.stage === 'move' && rep.f ? fxAt('move', rep.f) : rep.at;
  const end = rep.stage === 'move' && rep.f && at != null && fx.move && fx.move.key === rep.f ? fx.move.end : null;   // (when the move's animation is over: ui/turns.js playFlash, at the move's rate)
  if (end != null && performance.now() >= end) return '';   // the result is up: nothing left to skip
  const until = end != null ? Math.max(0, Math.round(end - rep.at)) : null;   // (gone the moment the move's animation ends: the result's line is never under it)
  return `<button class="rskip${until != null ? ' until' : ''}${rep.cpu ? ' cpu' : ''}" data-act="rep-skip" data-fx="${rep.at}" data-fxk="rt"${until != null ? ` style="--u:${until}ms"` : ''} aria-label="Skip the replay">Skip</button>`;
}
