// The sound manager (SND): one AudioContext, sounds synthesised on demand, the mute switch, the tap
// sounds of the controls, and each move's sounds (each game's view.js: sounds).
import { ANIM, playMs } from '../core/timer.js';
import { viewOf } from '../games/index.js';
import { search } from '../net/matchmaking.js';
import { haptic } from '../net/platform.js';
import { state } from '../ui/app.js';
import { KEY } from '../ui/config.js';
import { shownSq } from '../ui/chaos.js';
import { hexLen } from '../ui/fx.js';
import { mySide } from '../ui/haptics.js';
import { isRace, raceFlashHide, raceView } from '../core/race.js';
import { endKind } from '../ui/screens/win.js';
import { MIX } from './mix.js';
import { shape, synth } from './synth.js';

/* ===================== sound =====================
 * One sound manager for every effect. Nothing is an audio file: each sound is synthesised here with the
 * Web Audio API (oscillators and filtered noise), so no audio is downloaded and no licence is involved
 * (SOUNDS.md lists them all). Common taps are prepared up front, other sounds once at first use.
 * The first tap unlocks audio (iPhone needs a gesture). On iPhone the audio session is 'ambient': the
 * silent switch mutes the game, and music the player already has playing carries on.
 * Keeping it alive: iPhone takes a page's audio away (the page backgrounded, the phone locked, a call or a
 * notification's sound, Bluetooth headphones connecting) and leaves the context 'interrupted' or
 * 'suspended', or, worse, 'running' with its clock stopped, and a resume() often never brings it back. So
 * the context is checked before every sound (SND.ensure), and any tap anywhere brings it back silently: the
 * tap's press resumes it, and if it is still down by the tap's end (or its clock has stopped, or it is
 * closed) a new one is made inside the same tap (iPhone starts one only inside a gesture); once, too, when
 * the page comes back. Only if a tap could not bring it back does a small "Tap to restore sound" chip show,
 * and it stays until sound is actually running again. Every change
 * of state, and every failure, goes to the device's log and the match's (SND.report: net/tracking.js).
 * Echo's pads are played live, by oscillators (`live`), not from a rendered buffer.
 * Sounds start from the events they belong to (playFlash, stampFx, backSounds, showRemoteMove, ...),
 * never from drawing the screen, and each event starts its sounds once.
 */
export const SFX = {};                                             // name -> { dur, level, vary, make(c, out, t) }
export const SND = { ctx: null, out: null, vol: null, bufs: {}, muted: false, volume: 1, loaded: false, log: [], down: false, ever: false, made: 0, events: [], report: null };
// One tone: a sine, triangle or square, optionally gliding from f to o.to over its length.
function sfxTone(c, d, t, f, dur, o = {}) {
  const n = c.createOscillator(), g = c.createGain(), v = o.vol == null ? 0.5 : o.vol;
  n.type = o.type || 'sine';
  n.frequency.setValueAtTime(f, t);
  if (o.to) n.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + (o.att || 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(g); g.connect(d); n.start(t); n.stop(t + dur + 0.05);
}
// Filtered noise (the same noise every time: seeded): whooshes, clacks, splashes, thuds.
function sfxNoise(c, d, t, dur, o = {}) {
  const len = Math.max(1, Math.ceil(c.sampleRate * dur)), b = c.createBuffer(1, len, c.sampleRate), x = b.getChannelData(0);
  let s = 12345;
  for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; x[i] = s / 1073741823 - 1; }
  const src = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain(), v = o.vol == null ? 0.5 : o.vol;
  src.buffer = b; flt.type = o.filter || 'bandpass'; flt.Q.value = o.q == null ? 1 : o.q;
  flt.frequency.setValueAtTime(o.f || 1500, t);
  if (o.to) flt.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + (o.att || 0.003));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(flt); flt.connect(g); g.connect(d); src.start(t); src.stop(t + dur + 0.05);
}
// name, length in seconds, loudness (the peak it is normalised to), and whether its pitch varies a little
// each time (for the sounds that repeat: taps, hops, ticks), so they do not feel mechanical.
// live: made by oscillators each time it plays (make(c, out, t, rate)), never rendered.
const def = (name, dur, make, o = {}) => { SFX[name] = { dur, level: o.level == null ? 0.6 : o.level, vary: !!o.vary, live: !!o.live, make }; };
// A sound of the shared palette: made sample by sample in audio/synth.js (its recipe there, under the same name),
// in one key and one family of timbres. Only a sound with no pitch of its own (a tap) may vary.
const syn = (name, dur, o = {}) => { SFX[name] = { dur, level: 0.4, vary: !!o.vary, live: false, synth: true }; };
// ---- interface
syn('tap', 0.06, { vary: true });
def('key', 0.06, (c, d, t) => sfxTone(c, d, t, 1400, .04, { to: 1100, vol: .5, type: 'triangle' }), { level: .3, vary: true });
// Comic Chaos's interface sounds (comic.css): punchy blips. A panel pressed is a blip with a click; an option picked
// (a side, a level, the mini-games line) a quick rising pip-pip; going back a falling zip; the one big action (Start,
// Rematch, Find Match again, Practice again, Play again) the bam: a snare-like burst, a low punch and a bright stab.
syn('ccBlip', 0.06, { vary: true });
syn('ccPick', 0.14);
syn('ccBack', 0.11);
syn('ccBam', 0.34);
def('toggle', 0.16, (c, d, t) => { sfxTone(c, d, t, 660, .07, { vol: .5, type: 'triangle' }); sfxTone(c, d, t + .06, 880, .09, { vol: .5, type: 'triangle' }); }, { level: .45 });
def('pop', 0.14, (c, d, t) => { sfxTone(c, d, t, 620, .13, { to: 980, vol: .4, att: .006 }); sfxTone(c, d, t + .03, 1240, .06, { vol: .12 }); }, { level: .4, vary: true });   // a reaction, sent or received
def('select', 0.26, (c, d, t) => [523, 659, 784].forEach((f, i) => sfxTone(c, d, t + i * .06, f, .14, { vol: .4, type: 'triangle' })), { level: .45 });
def('deselect', 0.26, (c, d, t) => [784, 659, 523].forEach((f, i) => sfxTone(c, d, t + i * .06, f, .14, { vol: .4, type: 'triangle' })), { level: .45 });
def('back', 0.22, (c, d, t) => { sfxTone(c, d, t, 620, .18, { to: 330, vol: .4 }); sfxNoise(c, d, t, .16, { f: 900, to: 500, filter: 'lowpass', vol: .2 }); }, { level: .45 });
def('open', 0.22, (c, d, t) => sfxTone(c, d, t, 330, .18, { to: 660, vol: .4 }), { level: .45 });
def('close', 0.2, (c, d, t) => sfxTone(c, d, t, 660, .16, { to: 330, vol: .4 }), { level: .45 });
syn('error', 0.2);
def('copy', 0.2, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 3000, vol: .6 }); sfxTone(c, d, t + .01, 1500, .07, { vol: .4, type: 'triangle' }); sfxTone(c, d, t + .08, 1900, .08, { vol: .4, type: 'triangle' }); }, { level: .5 });
def('join', 0.36, (c, d, t) => { sfxTone(c, d, t, 523, .15, { vol: .4, type: 'triangle' }); sfxTone(c, d, t + .1, 784, .24, { vol: .45, type: 'triangle' }); }, { level: .55 });
def('found', 0.55, (c, d, t) => [523, 659, 784, 1046].forEach((f, i) => sfxTone(c, d, t + i * .07, f, .22, { vol: .35, type: 'triangle' })), { level: .6 });
// ---- the board
def('spot', 0.4, (c, d, t) => { sfxTone(c, d, t, 880, .36, { vol: .25, att: .12 }); sfxTone(c, d, t, 1320, .28, { vol: .1, att: .12 }); }, { level: .4 });
syn('yourTurn', 0.36);
def('turn', 0.42, (c, d, t) => { sfxTone(c, d, t, 260, .24, { to: 620, vol: .5, att: .01 }); sfxTone(c, d, t + .18, 900, .2, { vol: .2, type: 'triangle' }); }, { level: .5 });
syn('stamp', 0.62);
syn('thump', 0.16);
def('reset', 0.6, (c, d, t) => { sfxTone(c, d, t, 520, .42, { to: 240, vol: .5, type: 'triangle' }); sfxNoise(c, d, t + .1, .2, { f: 600, to: 300, filter: 'lowpass', vol: .2 }); }, { level: .5 });
def('swish', 0.42, (c, d, t) => { sfxNoise(c, d, t, .35, { f: 600, to: 3200, q: 1.5, vol: .5 }); sfxTone(c, d, t + .1, 700, .2, { to: 1400, vol: .15, type: 'triangle' }); }, { level: .55 });
syn('won', 0.52);
syn('winFanfare', 1.5);
syn('loss', 1.05);
def('tie', 0.9, (c, d, t) => [392, 494, 587].forEach(f => sfxTone(c, d, t, f, .8, { vol: .2, att: .02 })), { level: .5 });
// ---- Speed (the player's Animation setting): the board's sounds, snappier (SND.play takes name_s when there is one)
def('swish_s', 0.28, (c, d, t) => { sfxNoise(c, d, t, .22, { f: 700, to: 3600, q: 1.5, vol: .5 }); sfxTone(c, d, t + .06, 760, .14, { to: 1500, vol: .15, type: 'triangle' }); }, { level: .55 });
def('reset_s', 0.4, (c, d, t) => { sfxTone(c, d, t, 560, .28, { to: 240, vol: .5, type: 'triangle' }); sfxNoise(c, d, t + .06, .16, { f: 600, to: 300, filter: 'lowpass', vol: .2 }); }, { level: .5 });
syn('won_s', 0.47);
syn('winFanfare_s', 1.09);
syn('stamp_s', 0.46);
// ---- the clock
syn('tickSoft', 0.05);
syn('tickLoud', 0.06);
syn('buzz', 0.26);
def('randomMove', 0.36, (c, d, t) => [0, .1, .2].forEach(o => sfxTone(c, d, t + o, 900, .05, { vol: .4, type: 'triangle' })), { level: .45 });
// ---- the mini-games
def('mark', 0.14, (c, d, t) => { sfxNoise(c, d, t, .12, { f: 2600, q: 3, vol: .55 }); sfxTone(c, d, t, 320, .1, { to: 260, vol: .2, type: 'triangle' }); }, { level: .5, vary: true });
def('whoosh', 0.34, (c, d, t) => sfxNoise(c, d, t, .3, { f: 3000, to: 500, q: .8, vol: .4 }), { level: .45 });
def('pongThrow', 0.24, (c, d, t) => { sfxNoise(c, d, t, .22, { f: 1100, to: 2800, q: .9, vol: .3, att: .02 }); sfxTone(c, d, t, 260, .12, { to: 420, type: 'triangle', vol: .06 }); }, { level: .4, vary: true });   // Cup Pong: the flick, a soft rising whoosh of air
def('pongRoll', 0.34, (c, d, t) => { sfxNoise(c, d, t, .32, { f: 900, to: 500, filter: 'lowpass', vol: .18, att: .02 }); for (let k = 0; k < 5; k++) sfxTone(c, d, t + 0.02 + k * 0.06, 1900 - k * 140, .025, { type: 'triangle', vol: .07 }); }, { level: .35 });   // Cup Pong: the ball rolling to the table's edge, a light rattle
def('c4drop', 0.16, (c, d, t) => { sfxTone(c, d, t, 300, .12, { to: 200, vol: .45, type: 'triangle', att: .004 }); sfxTone(c, d, t, 620, .05, { vol: .1, att: .002 }); sfxNoise(c, d, t, .05, { f: 900, filter: 'lowpass', vol: .25, att: .002 }); }, { level: .45, vary: true });   // Four in a Row: a soft wooden thunk as the piece lands
def('clack', 0.1, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 1800, q: 5, vol: .7, att: .001 }); sfxTone(c, d, t, 800, .05, { vol: .4, type: 'triangle' }); }, { level: .6 });
def('fire', 0.2, (c, d, t) => { sfxTone(c, d, t, 900, .16, { to: 300, vol: .4, type: 'triangle' }); sfxNoise(c, d, t, .16, { f: 2000, to: 600, vol: .25 }); }, { level: .5 });
def('splash', 0.6, (c, d, t) => { sfxNoise(c, d, t, .4, { f: 1800, to: 400, q: .6, filter: 'lowpass', vol: .6 }); sfxTone(c, d, t + .15, 700, .06, { to: 1200, vol: .2 }); sfxTone(c, d, t + .25, 900, .05, { to: 1500, vol: .15 }); }, { level: .55 });
def('boom', 0.5, (c, d, t) => { sfxNoise(c, d, t, .4, { f: 1000, to: 200, q: .7, filter: 'lowpass', vol: .8 }); sfxTone(c, d, t, 160, .4, { to: 50, vol: .7 }); }, { level: .8 });
def('sink', 1.2, (c, d, t) => { sfxNoise(c, d, t, 1.1, { f: 300, to: 80, q: .5, filter: 'lowpass', vol: .8, att: .05 }); sfxTone(c, d, t, 110, 1, { to: 40, vol: .4 }); }, { level: .7 });
def('tileG', 0.18, (c, d, t) => { sfxTone(c, d, t, 660, .14, { vol: .5, type: 'triangle' }); sfxTone(c, d, t, 990, .1, { vol: .2, type: 'triangle' }); }, { level: .5 });
def('tileY', 0.16, (c, d, t) => sfxTone(c, d, t, 520, .14, { vol: .5, type: 'triangle' }), { level: .5 });
def('tileX', 0.12, (c, d, t) => sfxTone(c, d, t, 330, .1, { to: 280, vol: .4, type: 'triangle' }), { level: .45 });
def('solve', 0.6, (c, d, t) => [784, 988, 1175].forEach((f, i) => sfxTone(c, d, t + i * .09, f, .3, { vol: .35, type: 'triangle' })), { level: .6 });
syn('ding', 0.3);
def('shipBell', 0.42, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 3200, q: 2, vol: .3, att: .001 }); sfxTone(c, d, t, 880, .4, { vol: .34, att: .002 }); sfxTone(c, d, t, 2428, .22, { vol: .13, att: .002 }); sfxTone(c, d, t, 1765, .3, { vol: .09, type: 'triangle', att: .002 }); }, { level: .45 });   // Ship, Captain & Crew: a die set aside reaches its place on the deck (a small brass bell: a struck click and its ring; played higher for the captain, higher again for the crew)
def('diceWin', 0.9, (c, d, t) => { [523, 659, 784, 1047].forEach((f, i) => sfxTone(c, d, t + i * .1, f, .22, { vol: .4, type: 'triangle' })); [2093, 2637, 3136].forEach((f, i) => sfxTone(c, d, t + .45 + i * .08, f, .12, { vol: .18 })); }, { level: .6 });   // Craps: the point made (a hop-and-spin arpeggio, then sparkles)
def('diceLose', 0.9, (c, d, t) => { sfxTone(c, d, t, 392, .7, { to: 130, vol: .45, type: 'sawtooth' }); sfxNoise(c, d, t + .55, .3, { f: 500, to: 150, filter: 'lowpass', vol: .3 }); }, { level: .5 });   // Craps: a crap-out (a deflating slide down, a sigh)
syn('thud', 0.14);
// Pool (November 2026): the cue on the white (a chalky tock, soft or full), two balls meeting (a tick, a clack, the crack of a hard hit), a cushion (soft or full), a ball dropping into a pocket (a thunk and its rattle in the bag), the white going down (the thunk and a falling tone)
def('poolCue', 0.12, (c, d, t) => { sfxNoise(c, d, t, .028, { f: 2600, q: 3, vol: .6, att: .001 }); sfxTone(c, d, t, 340, .08, { to: 190, vol: .5, type: 'triangle', att: .002 }); }, { level: .55, vary: true });
def('poolCueSoft', 0.1, (c, d, t) => { sfxNoise(c, d, t, .022, { f: 2200, q: 3, vol: .45, att: .001 }); sfxTone(c, d, t, 300, .06, { to: 200, vol: .4, type: 'triangle', att: .002 }); }, { level: .3, vary: true });
def('poolTick', 0.05, (c, d, t) => { sfxNoise(c, d, t, .018, { f: 3200, q: 6, vol: .6, att: .001 }); sfxTone(c, d, t, 1700, .022, { vol: .3, type: 'triangle', att: .001 }); }, { level: .22, vary: true });
def('poolClack', 0.08, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 2500, q: 6, vol: .7, att: .001 }); sfxTone(c, d, t, 1150, .04, { vol: .4, type: 'triangle', att: .001 }); }, { level: .48, vary: true });
def('poolCrack', 0.13, (c, d, t) => { sfxNoise(c, d, t, .045, { f: 2000, q: 4, vol: .8, att: .001 }); sfxTone(c, d, t, 950, .05, { vol: .45, type: 'triangle', att: .001 }); sfxTone(c, d, t, 190, .1, { to: 120, vol: .3, att: .002 }); }, { level: .72, vary: true });
def('poolRail', 0.14, (c, d, t) => { sfxTone(c, d, t, 210, .11, { to: 130, vol: .5, type: 'triangle', att: .003 }); sfxNoise(c, d, t, .05, { f: 650, filter: 'lowpass', vol: .3, att: .002 }); }, { level: .4, vary: true });
def('poolRailSoft', 0.1, (c, d, t) => { sfxTone(c, d, t, 190, .08, { to: 140, vol: .5, type: 'triangle', att: .004 }); sfxNoise(c, d, t, .04, { f: 500, filter: 'lowpass', vol: .25, att: .003 }); }, { level: .2, vary: true });
def('poolDrop', 0.3, (c, d, t) => { sfxTone(c, d, t, 170, .13, { to: 95, vol: .6, att: .003 }); sfxNoise(c, d, t, .05, { f: 480, filter: 'lowpass', vol: .4, att: .002 }); sfxNoise(c, d, t + .1, .03, { f: 1500, q: 4, vol: .28, att: .001 }); sfxNoise(c, d, t + .17, .025, { f: 1300, q: 4, vol: .18, att: .001 }); sfxNoise(c, d, t + .225, .02, { f: 1200, q: 4, vol: .1, att: .001 }); }, { level: .55, vary: true });
def('poolScratch', 0.42, (c, d, t) => { sfxTone(c, d, t, 160, .12, { to: 90, vol: .6, att: .003 }); sfxNoise(c, d, t, .05, { f: 450, filter: 'lowpass', vol: .4, att: .002 }); sfxTone(c, d, t + .09, 330, .3, { to: 150, vol: .4, type: 'triangle', att: .02 }); }, { level: .5 });
def('cushion', 0.16, (c, d, t) => { sfxTone(c, d, t, 220, .12, { to: 140, vol: .5, type: 'triangle' }); sfxNoise(c, d, t, .08, { f: 700, filter: 'lowpass', vol: .3 }); }, { level: .45, vary: true });
// Mini Golf (November 2026, the polish sweep): the putter on the ball (a crisp tock, soft or full), the ball on a wall or the kerb (a wooden knock, soft or full), a post kicking it off (a rubbery boing), the lip's rattle, the ball dropping into the cup (a hollow thunk and its rattle in the cup)
def('golfPutt', 0.1, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 3000, q: 3, vol: .5, att: .001 }); sfxTone(c, d, t, 620, .06, { to: 420, vol: .5, type: 'triangle', att: .002 }); sfxTone(c, d, t, 1250, .03, { vol: .2, att: .001 }); }, { level: .5, vary: true });
def('golfPuttSoft', 0.08, (c, d, t) => { sfxNoise(c, d, t, .016, { f: 2600, q: 3, vol: .4, att: .001 }); sfxTone(c, d, t, 560, .05, { to: 420, vol: .45, type: 'triangle', att: .002 }); }, { level: .28, vary: true });
def('golfKnock', 0.11, (c, d, t) => { sfxTone(c, d, t, 330, .08, { to: 210, vol: .55, type: 'triangle', att: .002 }); sfxNoise(c, d, t, .03, { f: 1100, filter: 'lowpass', vol: .4, att: .001 }); }, { level: .42, vary: true });
def('golfKnockSoft', 0.09, (c, d, t) => { sfxTone(c, d, t, 300, .06, { to: 220, vol: .5, type: 'triangle', att: .003 }); sfxNoise(c, d, t, .025, { f: 800, filter: 'lowpass', vol: .3, att: .002 }); }, { level: .2, vary: true });
def('golfBoing', 0.26, (c, d, t) => { sfxNoise(c, d, t, .018, { f: 1400, q: 2, vol: .35, att: .001 }); sfxTone(c, d, t, 250, .09, { to: 620, vol: .5, att: .003 }); sfxTone(c, d, t + .05, 620, .18, { to: 400, vol: .32, type: 'triangle', att: .01 }); }, { level: .5, vary: true });
def('golfLip', 0.22, (c, d, t) => [0, .07, .13].forEach((dt, i) => { sfxNoise(c, d, t + dt, .025, { f: 1800, q: 5, vol: .5 - i * .14, att: .001 }); sfxTone(c, d, t + dt, 880, .05, { to: 700, vol: .35 - i * .1, type: 'triangle', att: .002 }); }), { level: .4 });
def('golfCup', 0.42, (c, d, t) => { sfxTone(c, d, t, 300, .12, { to: 150, vol: .55, att: .003 }); sfxNoise(c, d, t, .05, { f: 700, filter: 'lowpass', vol: .4, att: .002 }); [.1, .16, .21].forEach((dt, i) => sfxNoise(c, d, t + dt, .028, { f: 2000 - i * 150, q: 5, vol: .32 - i * .09, att: .001 })); sfxTone(c, d, t + .24, 190, .1, { to: 150, vol: .22, att: .004 }); }, { level: .55 });
def('golfSplash', 0.5, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 900, filter: 'lowpass', vol: .5, att: .002 }); sfxTone(c, d, t, 420, .14, { to: 160, vol: .3, att: .003 }); [.08, .15, .23, .3].forEach((dt, i) => sfxNoise(c, d, t + dt, .03, { f: 2400 - i * 250, q: 4, vol: .26 - i * .05, att: .001 })); }, { level: .5 });   // Mini Golf: a ball into the water (a plunge, then the drops falling back)
def('golfSand', 0.2, (c, d, t) => { sfxNoise(c, d, t, .16, { f: 3200, q: 1.2, vol: .3, att: .02 }); sfxNoise(c, d, t + .02, .1, { f: 1400, filter: 'lowpass', vol: .18, att: .01 }); }, { level: .3 });   // Mini Golf: a ball running into sand (a soft hiss)
def('pinHit', 0.14, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 1500, q: 2.5, vol: .6, att: .001 }); sfxTone(c, d, t, 520, .08, { to: 380, vol: .35, type: 'triangle' }); }, { level: .5, vary: true });
def('strike', 0.9, (c, d, t) => { [659, 784, 988, 1319].forEach((f, i) => sfxTone(c, d, t + i * .09, f, .3, { vol: .35, type: 'triangle' })); sfxNoise(c, d, t, .5, { f: 2500, to: 600, q: .8, vol: .25 }); }, { level: .65 });
// Bowling (November 2026): the ball's rumble down the lane (played faster for a faster ball), its crash into the rack, a
// full rack going over, what drops into the pit, a ball into the gutter, the sweep, and a strike's fanfare.
def('bowlRoll', 1.15, (c, d, t) => { sfxNoise(c, d, t, 1.1, { f: 150, to: 240, filter: 'lowpass', q: .7, vol: .6, att: .05 }); sfxTone(c, d, t, 60, 1.05, { to: 82, vol: .2, att: .06 }); for (let k = 0; k < 9; k++) sfxNoise(c, d, t + .07 + k * .115, .03, { f: 430, q: 1.4, vol: .09 }); }, { level: .5 });
def('bowlHit', 0.2, (c, d, t) => { sfxNoise(c, d, t, .11, { f: 1250, q: 1.6, vol: .7, att: .001 }); sfxTone(c, d, t, 310, .12, { to: 190, vol: .4, type: 'triangle' }); sfxTone(c, d, t, 115, .18, { to: 70, vol: .45 }); }, { level: .62 });
def('bowlCrash', 0.5, (c, d, t) => { [0, .035, .08, .13, .19, .26, .34].forEach((dt, i) => { sfxNoise(c, d, t + dt, .07, { f: 2100 - i * 170, q: 2.2, vol: .5 - i * .05, att: .001 }); sfxTone(c, d, t + dt, 560 - i * 30, .06, { to: 400 - i * 20, vol: .22, type: 'triangle' }); }); sfxNoise(c, d, t, .4, { f: 900, to: 350, filter: 'lowpass', vol: .25 }); }, { level: .6 });
def('bowlPit', 0.2, (c, d, t) => { sfxTone(c, d, t, 96, .17, { to: 56, vol: .55 }); sfxNoise(c, d, t, .09, { f: 320, filter: 'lowpass', vol: .35 }); }, { level: .42, vary: true });
def('bowlGutter', 0.45, (c, d, t) => { sfxTone(c, d, t, 170, .16, { to: 95, vol: .5, type: 'triangle' }); sfxNoise(c, d, t, .1, { f: 520, filter: 'lowpass', vol: .4 }); sfxNoise(c, d, t + .08, .34, { f: 260, to: 160, filter: 'lowpass', vol: .3, att: .03 }); }, { level: .5 });
def('bowlSweep', 0.42, (c, d, t) => { sfxNoise(c, d, t, .34, { f: 620, to: 300, filter: 'lowpass', vol: .3, att: .06 }); sfxTone(c, d, t + .3, 135, .1, { to: 95, vol: .3, type: 'triangle' }); }, { level: .3 });
def('bowlStrike', 0.9, (c, d, t) => { [659, 784, 988, 1319].forEach((f, i) => sfxTone(c, d, t + i * .09, f, .3, { vol: .35, type: 'triangle' })); sfxNoise(c, d, t, .5, { f: 2500, to: 600, q: .8, vol: .25 }); }, { level: .65 });
def('hexPlace', 0.08, (c, d, t) => { sfxTone(c, d, t, 500, .06, { vol: .5, type: 'triangle' }); sfxNoise(c, d, t, .05, { f: 1200, q: 4, vol: .4 }); }, { level: .5, vary: true });
def('pathNote', 0.3, (c, d, t) => sfxTone(c, d, t, 523, .25, { vol: .4, type: 'triangle' }), { level: .5 });
def('distLock', 0.26, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 3400, q: 2, vol: .6, att: .001 }); sfxTone(c, d, t + .015, 210, .13, { to: 120, vol: .6, type: 'triangle', att: .002 }); sfxNoise(c, d, t + .07, .025, { f: 2400, q: 3, vol: .4, att: .001 }); sfxTone(c, d, t + .075, 1245, .16, { vol: .16 }); }, { level: .55 });   // Districts: a region locks: a padlock snapping shut (the shackle's click, the body's clunk, its catch and a faint ring)
def('tkFlip', 0.1, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 2100, q: 3, vol: .45, att: .001 }); sfxTone(c, d, t + .012, 587, .08, { to: 660, vol: .4, type: 'triangle', att: .003 }); }, { level: .4 });   // Takeover: a cell turning over to the mover's color, a snap and a short bright tone (played a tone higher for each cell of the ripple)
def('hiloBlip', 0.1, (c, d, t) => sfxTone(c, d, t, 880, .08, { vol: .4 }), { level: .4, vary: true });
def('higher', 0.34, (c, d, t) => sfxTone(c, d, t, 500, .3, { to: 900, vol: .4, type: 'triangle' }), { level: .5 });
def('lower', 0.34, (c, d, t) => sfxTone(c, d, t, 900, .3, { to: 500, vol: .4, type: 'triangle' }), { level: .5 });
def('diceTap', 0.07, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 2600, q: 4, vol: .6, att: .001 }); sfxTone(c, d, t, 1100, .035, { to: 800, vol: .25, type: 'triangle', att: .001 }); }, { level: .32, vary: true });   // a thrown die's first touch of the table, before it lands (the thunk): a light, bright click
def('rattle', 0.5, (c, d, t) => { for (let k = 0; k < 9; k++) sfxNoise(c, d, t + k * .05, .04, { f: 2500, q: 2, vol: .5 }); }, { level: .5 });
def('thunk', 0.2, (c, d, t) => { sfxTone(c, d, t, 220, .15, { to: 110, vol: .6, type: 'triangle' }); sfxNoise(c, d, t, .06, { f: 700, filter: 'lowpass', vol: .5 }); }, { level: .6 });
def('hop', 0.1, (c, d, t) => sfxTone(c, d, t, 520, .07, { to: 760, vol: .35, type: 'triangle' }), { level: .35, vary: true });
def('climb', 0.8, (c, d, t) => [0, 1, 2, 3, 4].forEach(i => sfxTone(c, d, t + i * .13, 420 + i * 110, .14, { vol: .3, type: 'triangle' })), { level: .5 });
def('slide', 0.8, (c, d, t) => { sfxTone(c, d, t, 1000, .72, { to: 260, vol: .4 }); sfxNoise(c, d, t, .7, { f: 2200, to: 700, vol: .12 }); }, { level: .5 });
def('flipUp', 0.16, (c, d, t) => { sfxNoise(c, d, t, .12, { f: 1200, to: 2400, q: 1.2, vol: .4 }); sfxTone(c, d, t + .1, 1400, .04, { vol: .2 }); }, { level: .45 });
def('flipDown', 0.16, (c, d, t) => sfxNoise(c, d, t, .12, { f: 2400, to: 1000, q: 1.2, vol: .35 }), { level: .45 });
def('pair', 0.55, (c, d, t) => [880, 1175, 1568].forEach((f, i) => sfxTone(c, d, t + i * .07, f, .3, { vol: .35, type: 'triangle' })), { level: .6 });
def('nopair', 0.36, (c, d, t) => { sfxTone(c, d, t, 260, .2, { to: 200, vol: .3, type: 'triangle' }); sfxTone(c, d, t + .12, 220, .2, { vol: .3, type: 'triangle' }); }, { level: .45 });
def('wheelTick', 0.04, (c, d, t) => sfxTone(c, d, t, 2200, .025, { vol: .4 }), { level: .3, vary: true });
def('spin', 0.8, (c, d, t) => sfxNoise(c, d, t, .7, { f: 2500, to: 1200, q: 2, vol: .25 }), { level: .45 });
def('clink', 0.24, (c, d, t) => { sfxTone(c, d, t, 2400, .2, { vol: .4 }); sfxTone(c, d, t, 3600, .12, { vol: .2 }); }, { level: .45, vary: true });
def('coinFlick', 0.2, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 4200, q: 2, vol: .35, att: .001 }); sfxTone(c, d, t, 3100, .18, { vol: .28 }); sfxTone(c, d, t, 4650, .1, { vol: .12 }); }, { level: .4, vary: true });   // Coin Flip: the thumb's flick as the coins go up
def('coinSpin', 1.0, (c, d, t) => { sfxTone(c, d, t, 1200, .9, { to: 2000, vol: .25 }); sfxTone(c, d, t, 2400, .8, { to: 3200, vol: .1 }); }, { level: .45 });
def('point', 0.14, (c, d, t) => sfxTone(c, d, t, 700, .08, { to: 1000, vol: .35, type: 'triangle' }), { level: .4, vary: true });
def('bank', 0.45, (c, d, t) => [1500, 1900, 2400, 1900].forEach((f, i) => sfxTone(c, d, t + i * .06, f, .1, { vol: .3, type: 'triangle' })), { level: .55 });
def('bust', 0.75, (c, d, t) => { sfxNoise(c, d, t, .3, { f: 1500, to: 200, q: .5, filter: 'lowpass', vol: .9 }); sfxTone(c, d, t, 400, .6, { to: 60, vol: .5, type: 'sawtooth' }); }, { level: .7 });
def('dig', 0.32, (c, d, t) => { sfxNoise(c, d, t, .25, { f: 900, to: 300, q: .8, filter: 'lowpass', vol: .6 }); sfxTone(c, d, t + .2, 120, .1, { to: 80, vol: .4 }); }, { level: .55 });
def('sniffSnf', 0.2, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 1700, to: 2600, q: 1.6, vol: .5, att: .012 }); sfxNoise(c, d, t + .1, .07, { f: 1900, to: 2900, q: 1.6, vol: .45, att: .012 }); }, { level: .28, vary: true });   // Sniff: the dog's nose down as it arrives: two short breaths in (soft: under its word's sound)
def('band', 0.28, (c, d, t) => sfxTone(c, d, t, 880, .25, { vol: .35, type: 'triangle' }), { level: .5 });
def('sparkle', 0.55, (c, d, t) => [1319, 1760, 2093, 2637].forEach((f, i) => sfxTone(c, d, t + i * .07, f, .25, { vol: .25 })), { level: .55 });
def('pieceSlide', 0.24, (c, d, t) => sfxNoise(c, d, t, .2, { f: 1200, to: 600, q: .8, filter: 'lowpass', vol: .35 }), { level: .45 });
def('knock', 0.32, (c, d, t) => { sfxTone(c, d, t, 260, .12, { to: 220, vol: .6, type: 'triangle' }); sfxTone(c, d, t + .12, 240, .12, { vol: .5, type: 'triangle' }); }, { level: .6 });
def('peg', 0.07, (c, d, t) => sfxTone(c, d, t, 900, .05, { vol: .5, type: 'triangle' }), { level: .4, vary: true });
def('marker', 0.06, (c, d, t) => sfxTone(c, d, t, 1500, .04, { vol: .4 }), { level: .3, vary: true });
def('reveal', 0.65, (c, d, t) => { sfxTone(c, d, t, 300, .5, { to: 900, vol: .4, type: 'triangle' }); [1046, 1318].forEach((f, i) => sfxTone(c, d, t + .45 + i * .08, f, .25, { vol: .35 })); }, { level: .6 });
def('boing', 0.6, (c, d, t) => { sfxTone(c, d, t, 200, .5, { to: 700, vol: .5 }); sfxTone(c, d, t, 700, .4, { to: 350, vol: .2 }); }, { level: .6 });
// ---- the card games and the wheel
def('cardSlide', 0.14, (c, d, t) => sfxNoise(c, d, t, .12, { f: 2600, to: 1100, q: .9, vol: .4 }), { level: .4, vary: true });
def('cardFlip', 0.07, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 3400, q: 1.6, vol: .6, att: .001 }); sfxTone(c, d, t, 1700, .03, { vol: .15, type: 'triangle' }); }, { level: .4, vary: true });
def('chips', 0.42, (c, d, t) => [0, .07, .16].forEach((dt, i) => { sfxTone(c, d, t + dt, 2500 + i * 320, .12, { vol: .3 }); sfxNoise(c, d, t + dt, .03, { f: 5200, q: 2, vol: .3, att: .001 }); }), { level: .5 });
def('push', 0.32, (c, d, t) => { sfxTone(c, d, t, 523, .12, { vol: .3, type: 'triangle' }); sfxTone(c, d, t + .13, 523, .15, { vol: .3, type: 'triangle' }); }, { level: .4 });
def('rlSpin', 1.3, (c, d, t) => { sfxNoise(c, d, t, 1.25, { f: 1100, to: 300, q: .6, filter: 'lowpass', vol: .3, att: .12 }); sfxTone(c, d, t, 90, 1.2, { to: 55, vol: .12, att: .15 }); }, { level: .35 });   // (fades as the wheel slows; the ball's clicks carry on to the drop)
def('ballTick', 0.04, (c, d, t) => sfxTone(c, d, t, 3100, .025, { vol: .35, type: 'triangle' }), { level: .28, vary: true });
// ---- the arcade games
def('tone', 0.3, (c, d, t, rate) => sfxTone(c, d, t, 392 * (rate || 1), .28, { vol: .5, type: 'triangle', att: .01 }), { level: .5, live: true });   // an Echo pad, live (its rate sets the pad's note: G, C, E, G)
def('dartHit', 0.22, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 900, q: 1.2, vol: .5 }); sfxTone(c, d, t, 180, .18, { to: 120, vol: .5, type: 'triangle' }); }, { level: .6 });   // a dart in the board: a thunk
def('dartMiss', 0.2, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 520, filter: 'lowpass', vol: .5 }); sfxTone(c, d, t, 140, .12, { to: 95, vol: .35, type: 'triangle' }); sfxNoise(c, d, t, .03, { f: 2600, q: 1.5, vol: .14 }); }, { level: .5 });   // off the board: a dull knock into the wall
def('dartThrow', 0.2, (c, d, t) => { sfxNoise(c, d, t, .17, { f: 1500, to: 4200, q: 1, vol: .32, att: .012 }); sfxTone(c, d, t, 340, .08, { to: 560, type: 'triangle', vol: .05 }); }, { level: .4, vary: true });   // Bullseye: the flick, a quick thin whoosh
def('dartBull', 0.42, (c, d, t) => { sfxNoise(c, d, t, .06, { f: 800, q: 1.1, vol: .55 }); sfxTone(c, d, t, 150, .24, { to: 90, vol: .6, type: 'triangle' }); sfxTone(c, d, t + .03, 1320, .3, { vol: .22 }); sfxTone(c, d, t + .03, 1980, .22, { vol: .12 }); }, { level: .65 });   // a dart in the bullseye: a deeper thunk and a bright ring
def('dartQuiver', 0.24, (c, d, t) => { for (let k = 0; k < 4; k++) sfxTone(c, d, t + k * .045, 420 - k * 30, .05, { to: 330 - k * 30, type: 'triangle', vol: .16 * Math.pow(.62, k) }); }, { level: .3 });   // the dart quivers where it stuck: a short fading twang
def('beep', 0.12, (c, d, t) => sfxTone(c, d, t, 880, .1, { vol: .35, type: 'square', att: .003 }), { level: .45 });   // the runners' countdown: 3, 2, 1
syn('go', 0.3);
def('jump', 0.16, (c, d, t) => sfxTone(c, d, t, 420, .14, { to: 900, vol: .4, type: 'triangle' }), { level: .4 });   // Dash: a spring up
def('crash', 0.5, (c, d, t) => { sfxNoise(c, d, t, .3, { f: 900, to: 150, q: 1, vol: .6 }); sfxTone(c, d, t, 160, .35, { to: 50, vol: .6 }); }, { level: .6 });   // a tumble or a spin-out
def('skid', 0.3, (c, d, t) => sfxNoise(c, d, t, .28, { f: 2200, to: 900, q: 2, vol: .45 }), { level: .4 });   // Lane Rush: tyres on a lane change
def('flap', 0.12, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 1500, to: 600, q: 1.2, vol: .5 }); sfxTone(c, d, t, 300, .06, { to: 420, vol: .15, type: 'triangle' }); }, { level: .4, vary: true });   // Flap: a wing beat
def('rotor', 0.3, (c, d, t) => { for (let k = 0; k < 4; k++) sfxNoise(c, d, t + k * .065, .045, { f: 420, q: 1.5, filter: 'lowpass', vol: .7 }); }, { level: .45 });   // Chopper: the rotor biting as it climbs
def('runLand', 0.12, (c, d, t) => { sfxTone(c, d, t, 170, .09, { to: 95, vol: .5, att: .003 }); sfxNoise(c, d, t, .05, { f: 700, filter: 'lowpass', vol: .3, att: .002 }); }, { level: .3, vary: true });   // Dash: the feet back on the track after a jump (a soft low pat)
def('runPass', 0.13, (c, d, t) => { sfxTone(c, d, t, 990, .05, { vol: .4, type: 'triangle', att: .003 }); sfxTone(c, d, t + .045, 1320, .08, { vol: .35, type: 'triangle', att: .003 }); }, { level: .28 });   // Flap: through a post's gap (two quick rising pips)
def('runWhoosh', 0.2, (c, d, t) => sfxNoise(c, d, t, .18, { f: 2400, to: 600, q: .8, vol: .4, att: .03 }), { level: .22, vary: true });   // Lane Rush, Chopper: traffic or a block going by (a short falling rush of air)
def('plop', 0.16, (c, d, t) => sfxTone(c, d, t, 520, .14, { to: 260, vol: .5, type: 'sine' }), { level: .5 });   // the chip drops into its bin
def('spring', 0.14, (c, d, t) => { sfxTone(c, d, t, 330, .12, { to: 760, vol: .4 }); sfxTone(c, d, t + .02, 660, .07, { to: 1100, vol: .12, type: 'triangle' }); }, { level: .35, vary: true });   // Sky Hop: a bounce off a platform
def('crumble', 0.22, (c, d, t) => { for (let k = 0; k < 3; k++) sfxNoise(c, d, t + k * .05, .06, { f: 900 - k * 200, q: 1.2, filter: 'lowpass', vol: .55 }); }, { level: .45 });   // Sky Hop: a biscuit platform breaking
def('scoop', 0.16, (c, d, t) => { sfxTone(c, d, t, 420, .13, { to: 230, vol: .45 }); sfxNoise(c, d, t, .06, { f: 900, filter: 'lowpass', vol: .25 }); }, { level: .45, vary: true });   // Scoop Stack: a scoop lands on the stack
def('flipper', 0.08, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 2600, q: 3, vol: .6, att: .001 }); sfxTone(c, d, t, 190, .06, { to: 120, vol: .45, type: 'triangle' }); }, { level: .5, vary: true });   // Pinball: a flipper going up
def('plunger', 0.3, (c, d, t) => { sfxNoise(c, d, t, .22, { f: 600, to: 2600, q: 1.5, vol: .4 }); sfxTone(c, d, t, 180, .2, { to: 520, vol: .35, type: 'triangle' }); }, { level: .5 });   // Pinball: the launch
def('bumper', 0.12, (c, d, t) => { sfxTone(c, d, t, 1100, .07, { to: 700, vol: .4, type: 'square', att: .002 }); sfxTone(c, d, t, 1650, .05, { vol: .15 }); }, { level: .45, vary: true });   // Pinball: a pop bumper
def('pinSling', 0.12, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 1900, q: 1.4, vol: .6, att: .001 }); sfxTone(c, d, t, 520, .09, { to: 260, vol: .45, type: 'square', att: .002 }); }, { level: .42, vary: true });   // Pinball: a slingshot's kick (a snap)
def('pinKnock', 0.1, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 900, filter: 'lowpass', vol: .7, att: .001 }); sfxTone(c, d, t, 230, .08, { to: 130, vol: .6, type: 'triangle', att: .002 }); }, { level: .5, vary: true });   // Pinball: a flipper striking the ball (a solid knock)
def('pinWall', 0.07, (c, d, t) => { sfxTone(c, d, t, 170, .055, { to: 110, vol: .5, type: 'triangle', att: .002 }); sfxNoise(c, d, t, .02, { f: 500, filter: 'lowpass', vol: .3 }); }, { level: .22, vary: true });   // Pinball: the ball off a rail (a soft rubber thud)
def('pinRoll', 0.3, (c, d, t) => { sfxTone(c, d, t, 1318, .12, { vol: .4, type: 'triangle', att: .004 }); sfxTone(c, d, t + .07, 1760, .22, { vol: .4, type: 'triangle', att: .004 }); sfxTone(c, d, t + .07, 3520, .1, { vol: .08 }); }, { level: .5 });   // Pinball: a rollover lit (two rising chimes)
def('pinTarget', 0.34, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 3200, q: 2, vol: .5, att: .001 }); sfxTone(c, d, t, 1568, .3, { vol: .45, att: .003 }); sfxTone(c, d, t, 2349, .2, { vol: .18, att: .003 }); }, { level: .52 });   // Pinball: a standup target lit (a tick and a bell)
def('pinSave', 0.34, (c, d, t) => [784, 988, 1175].forEach((f, i) => sfxTone(c, d, t + i * .08, f, .14, { vol: .35, type: 'square', att: .003 })), { level: .42 });   // Pinball: ball saved (three rising beeps)
def('pinDrain', 0.6, (c, d, t) => { sfxTone(c, d, t, 392, .55, { to: 98, vol: .45, type: 'triangle', att: .01 }); sfxNoise(c, d, t, .4, { f: 1400, to: 300, q: .8, vol: .22 }); }, { level: .5 });   // Pinball: the ball lost down the drain (a falling tone)
def('ballDrop', 0.3, (c, d, t) => { sfxTone(c, d, t, 1900, .05, { vol: .45, type: 'triangle' }); sfxTone(c, d, t + .1, 1650, .05, { vol: .3, type: 'triangle' }); sfxNoise(c, d, t + .18, .07, { f: 2600, q: 1.5, vol: .35 }); }, { level: .5 });
// ---- Apple Pick
def('appleDrop', 0.18, (c, d, t) => { sfxTone(c, d, t, 420, .14, { to: 240, vol: .45, type: 'sine', att: .004 }); sfxTone(c, d, t, 840, .05, { vol: .12, type: 'triangle', att: .002 }); sfxNoise(c, d, t, .04, { f: 700, filter: 'lowpass', vol: .2, att: .002 }); }, { level: .5, vary: true });   // an apple plops into the bucket (a round soft plop, a touch of wicker)
def('birdSwoop', 0.55, (c, d, t) => sfxNoise(c, d, t, .5, { f: 900, to: 2600, q: .9, vol: .35, att: .08 }), { level: .4 });   // the bird swoops in: a rising whoosh of wings
def('birdChirp', 0.46, (c, d, t) => { [0, .2].forEach((o, i) => { sfxTone(c, d, t + o, 760 - i * 60, .16, { to: 470 - i * 40, vol: .3, type: 'sawtooth', att: .012 }); sfxTone(c, d, t + o, 1140 - i * 90, .14, { to: 720 - i * 60, vol: .14, type: 'square', att: .012 }); sfxNoise(c, d, t + o, .15, { f: 1700, to: 1000, q: 2.2, vol: .28, att: .01 }); }); }, { level: .45 });   // ...and caws as it snatches the apples (two rasping caws, the second lower: a falling sawtooth with a square a fifth over it and a breath of bandpass noise)
def('appleLift', 0.3, (c, d, t) => sfxTone(c, d, t, 300, .28, { to: 720, vol: .3, type: 'triangle', att: .01 }), { level: .4 });   // the apples lifted away, up toward the tree
def('spill', 0.7, (c, d, t) => { sfxNoise(c, d, t, .3, { f: 600, to: 250, q: .7, filter: 'lowpass', vol: .5, att: .01 }); [0.18, 0.3, 0.42].forEach((o, i) => sfxTone(c, d, t + o, 240 - i * 30, .1, { to: 150, vol: .35, type: 'triangle', att: .003 })); }, { level: .55 });   // the bucket tips over: a wooden tumble and a few hollow knocks
def('appleRoll', 0.14, (c, d, t) => { sfxTone(c, d, t, 520, .1, { to: 380, vol: .3, type: 'triangle', att: .003 }); sfxNoise(c, d, t, .05, { f: 1200, q: 1.5, vol: .2, att: .002 }); }, { level: .4, vary: true });   // an apple rolls out and up the tree
def('snkGulp', 0.26, (c, d, t) => { sfxTone(c, d, t, 420, .1, { to: 190, vol: .4, type: 'sine', att: .004 }); sfxTone(c, d, t + .09, 260, .14, { to: 110, vol: .32, type: 'triangle', att: .004 }); sfxNoise(c, d, t + .02, .08, { f: 500, to: 220, filter: 'lowpass', q: .7, vol: .3 }); }, { level: .5, vary: true });   // Snake: the other color's food swallowed (a low, sinking gulp: a point for the other player)
def('bgCage', 0.95, (c, d, t) => { sfxNoise(c, d, t, .9, { f: 2600, to: 1400, q: 1.4, vol: .16, att: .08 }); [0, .07, .15, .21, .3, .36, .45, .52, .6, .68, .77].forEach((o, i) => sfxTone(c, d, t + o, 1700 + ((i * 7) % 5) * 260, .035, { vol: .22 - i * .012, type: 'triangle', att: .002 })); sfxTone(c, d, t, 140, .85, { to: 90, vol: .08, type: 'triangle', att: .06 }); }, { level: .4 });   // Bingo: the cage turned, balls rattling round the wire drum (soft bandpass hiss under quick plastic clicks, slowing out)
def('bgBall', 0.18, (c, d, t) => { sfxTone(c, d, t, 880, .07, { to: 1320, vol: .35, type: 'triangle', att: .002 }); sfxNoise(c, d, t, .03, { f: 3400, q: 2, vol: .3, att: .001 }); sfxTone(c, d, t + .09, 640, .07, { to: 520, vol: .25, type: 'triangle', att: .002 }); }, { level: .45, vary: true });   // Bingo: a ball pops out of the cage's spout and clacks down into its place in the tray
def('domClick', 0.16, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 3200, q: 1.3, vol: .7, att: .001 }); sfxTone(c, d, t, 1900, .05, { to: 1300, vol: .3, type: 'triangle', att: .001 }); sfxTone(c, d, t + .01, 420, .12, { to: 260, vol: .35, type: 'triangle', att: .003 }); }, { level: .5, vary: true });   // Dominoes: a tile clicked down on the table (a hard little click over a short wooden knock)
def('tileBag', 0.3, (c, d, t) => { [0, .045, .1, .15, .22].forEach((dt, i) => { sfxNoise(c, d, t + dt, .03, { f: 2400 + (i % 3) * 500, q: 1.4, vol: .5 - i * .05, att: .001 }); sfxTone(c, d, t + dt, 1500 - (i % 2) * 300, .035, { to: 1000, vol: .16, type: 'triangle', att: .001 }); }); }, { level: .4, vary: true });   // Word Tiles: the tiles swapped rattle in the bag (five small clicks, dying away)
def('scratch', 0.2, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 2600, to: 1800, q: 2.2, vol: .5, att: .004 }); sfxNoise(c, d, t + .09, .08, { f: 1900, to: 3000, q: 2.2, vol: .45, att: .004 }); }, { level: .45, vary: true });   // Scratch & Match: the frost rasped off a panel, two quick rubs of bandpass noise (varied; three a scratch)
def('warDrum', 0.5, (c, d, t) => [0, .08, .16, .24, .32].forEach((dt, i) => { sfxNoise(c, d, t + dt, .07, { f: 420, q: .8, filter: 'lowpass', vol: .45 + i * .08, att: .002 }); sfxTone(c, d, t + dt, 130, .08, { to: 70, vol: .35, att: .002 }); }), { level: .5 });   // War: a quick drum roll as the two cards tie (the war's cards go down to it)
def('swPew', 0.12, (c, d, t) => sfxTone(c, d, t, 1500, .09, { to: 480, vol: .22, type: 'square', att: .002 }), { level: .26, vary: true });   // Star Swarm: the ship's shot, a short laser blip (three a second for a whole run: the quietest voice of the game, played as two notes in turn and left out right after a burst, swarm/view.js swVoice)
def('swPop', 0.26, (c, d, t) => { sfxNoise(c, d, t, .18, { f: 2200, to: 400, q: .9, vol: .45, att: .002 }); sfxTone(c, d, t, 420, .14, { to: 90, vol: .35, type: 'triangle', att: .003 }); }, { level: .5, vary: true });   // Star Swarm: an enemy bursts
def('swBlast', 0.6, (c, d, t) => { sfxNoise(c, d, t, .5, { f: 1400, to: 120, q: .8, filter: 'lowpass', vol: .8, att: .004 }); sfxTone(c, d, t, 200, .45, { to: 40, vol: .6, type: 'sawtooth' }); }, { level: .7 });   // Star Swarm: the ship blown up, the end of the run
def('snkCrunch', 0.18, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 2400, to: 700, q: 1.4, vol: .55, att: .002 }); sfxTone(c, d, t + .01, 520, .12, { to: 330, vol: .3, type: 'triangle', att: .004 }); sfxNoise(c, d, t + .05, .05, { f: 1400, to: 500, q: 1.2, vol: .3 }); }, { level: .5, vary: true });   // Snake: an apple bitten (a crisp crunch)
def('snkTurn', 0.05, (c, d, t) => sfxTone(c, d, t, 980, .04, { to: 760, vol: .3, type: 'triangle', att: .002 }), { level: .25, vary: true });   // Snake: a turn (a soft tick)
def('snkBonk', 0.38, (c, d, t) => { sfxTone(c, d, t, 300, .3, { to: 80, vol: .55, type: 'sine', att: .003 }); sfxNoise(c, d, t, .09, { f: 800, to: 250, filter: 'lowpass', q: .8, vol: .45 }); sfxTone(c, d, t + .02, 150, .18, { to: 60, vol: .25, type: 'triangle' }); }, { level: .6 });   // Snake: the nose into the wall (or its own tail): a bonk
def('munChomp', 0.1, (c, d, t) => { sfxTone(c, d, t, 560, .05, { to: 330, vol: .4, type: 'triangle', att: .003 }); sfxTone(c, d, t + .045, 330, .05, { to: 520, vol: .3, type: 'triangle', att: .003 }); }, { level: .4, vary: true });   // Muncher: a dot eaten, a quick down-up chomp
def('munPellet', 0.42, (c, d, t) => { sfxTone(c, d, t, 220, .14, { to: 660, vol: .4, type: 'square', att: .004 }); sfxTone(c, d, t + .12, 660, .3, { to: 330, vol: .32, type: 'triangle', att: .004 }); sfxNoise(c, d, t, .12, { f: 1200, to: 2600, vol: .2 }); }, { level: .5 });   // Muncher: a power pellet eaten (a square sweep up, then a triangle wobble down: the spooks turn blue)
def('munGhost', 0.36, (c, d, t) => { [520, 780, 1170, 1560].forEach((f, i) => sfxTone(c, d, t + i * .07, f, .12, { vol: .35, type: 'square', att: .003 })); sfxTone(c, d, t + .22, 1560, .14, { to: 2200, vol: .25, att: .003 }); }, { level: .55 });   // Muncher: a frightened spook eaten (four square steps up and a chirp: it goes home as eyes)
def('munDeath', 0.7, (c, d, t) => { for (let i = 0; i < 6; i++) sfxTone(c, d, t + i * .09, 520 - i * 60, .1, { to: 420 - i * 60, vol: .4, type: 'triangle', att: .004 }); sfxNoise(c, d, t + .52, .16, { f: 400, to: 120, filter: 'lowpass', q: .8, vol: .45 }); }, { level: .6 });   // Muncher: a spook catches the muncher (a warble winding down, then a soft pop)
// ---- Brick Break
def('brkPaddle', 0.12, (c, d, t) => { sfxTone(c, d, t, 520, .09, { to: 700, vol: .45, type: 'triangle', att: .003 }); sfxNoise(c, d, t, .03, { f: 1800, q: 2, vol: .25, att: .001 }); }, { level: .5, vary: true });   // the ball off the paddle: a short rising boop with a tap of felt
def('brkBrick', 0.16, (c, d, t) => { sfxNoise(c, d, t, .06, { f: 2600, q: 1.4, vol: .6, att: .001 }); sfxTone(c, d, t, 880, .1, { to: 440, vol: .4, type: 'square', att: .002 }); sfxTone(c, d, t + .02, 1320, .06, { vol: .18, type: 'triangle' }); }, { level: .5, vary: true });   // a brick breaks: a crack of noise over a falling square note
def('brkStar', 0.34, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 3200, q: 1.2, vol: .5, att: .001 }); sfxTone(c, d, t, 784, .09, { type: 'triangle', vol: .42, att: .003 }); sfxTone(c, d, t + .08, 1175, .1, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .16, 1568, .16, { type: 'triangle', vol: .34, att: .004 }); }, { level: .55 });   // one of the mover's own target bricks breaks: a crack and three notes climbing
def('brkOops', 0.3, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 1400, q: 1.2, vol: .4, att: .001 }); sfxTone(c, d, t, 330, .12, { to: 220, type: 'square', vol: .3, att: .003 }); sfxTone(c, d, t + .12, 196, .15, { to: 150, type: 'triangle', vol: .36, att: .004 }); }, { level: .45 });   // the other player's target broken by this ball (a shared wall where any ball breaks any brick): a crack and two notes falling
def('brkWall', 0.06, (c, d, t) => sfxTone(c, d, t, 1100, .045, { to: 900, vol: .3, type: 'triangle', att: .002 }), { level: .3, vary: true });   // the ball off a side or the top: a soft tick
// Claw Machine (November 2026, the polish sweep): the claw's motor as it lowers and lifts (a soft servo whirr, played lower going down and higher coming up), its pincers snapping shut (two metal clicks), a prize won rattling down the chute (four knocks, each lower), a slipped prize whistling down
def('clawMotor', 0.46, (c, d, t) => { sfxTone(c, d, t, 150, .44, { to: 190, vol: .3, type: 'sawtooth', att: .04 }); sfxTone(c, d, t, 302, .44, { to: 384, vol: .1, type: 'triangle', att: .04 }); sfxNoise(c, d, t, .44, { f: 1700, q: 2.5, vol: .1, att: .04 }); }, { level: .26 });
def('clawSnap', 0.12, (c, d, t) => { sfxNoise(c, d, t, .025, { f: 3400, q: 3, vol: .6, att: .001 }); sfxTone(c, d, t, 1500, .03, { to: 1100, vol: .3, type: 'triangle', att: .001 }); sfxNoise(c, d, t + .05, .03, { f: 2700, q: 3, vol: .5, att: .001 }); sfxTone(c, d, t + .05, 1150, .04, { to: 820, vol: .3, type: 'triangle', att: .001 }); }, { level: .38 });
def('clawChute', 0.44, (c, d, t) => { for (let k = 0; k < 4; k++) { sfxTone(c, d, t + k * .095, 330 - k * 45, .07, { to: 210 - k * 30, vol: .5 * Math.pow(.86, k), type: 'triangle', att: .002 }); sfxNoise(c, d, t + k * .095, .03, { f: 800, filter: 'lowpass', vol: .3, att: .002 }); } }, { level: .45 });
def('clawSlip', 0.34, (c, d, t) => { sfxTone(c, d, t, 880, .32, { to: 300, vol: .4, att: .01 }); sfxTone(c, d, t, 1320, .2, { to: 600, vol: .08, att: .01 }); }, { level: .4 });
// Hook-a-Duck (November 2026, the polish sweep): a rubber duck's squeak as it is hooked out of the water (two quick chirps, the second higher), the line's reel (a short run of ticks), a boot's hollow rubber flop
def('dukSqueak', 0.22, (c, d, t) => { sfxTone(c, d, t, 1250, .08, { to: 1700, vol: .4, type: 'square', att: .006 }); sfxTone(c, d, t + .09, 1500, .11, { to: 2100, vol: .4, type: 'square', att: .006 }); }, { level: .3, vary: true });
// Pig: the oink on a bust (two short nasal grunts, the second lower).
def('pgOink', 0.34, (c, d, t) => { sfxTone(c, d, t, 310, .13, { to: 230, type: 'sawtooth', vol: .3, att: .015 }); sfxNoise(c, d, t, .12, { f: 900, to: 600, q: 3, vol: .22, att: .01 }); sfxTone(c, d, t + .16, 250, .16, { to: 170, type: 'sawtooth', vol: .32, att: .015 }); sfxNoise(c, d, t + .16, .15, { f: 760, to: 480, q: 3, vol: .22, att: .01 }); }, { level: .42 });
def('pgMock', 0.9, (c, d, t) => { [0, .19, .32].forEach((dt, k) => { const f = [330, 400, 440][k]; sfxTone(c, d, t + dt, f, .11, { to: f * .72, type: 'sawtooth', vol: .3, att: .012 }); sfxNoise(c, d, t + dt, .09, { f: 950, to: 620, q: 3, vol: .2, att: .01 }); }); [.52, .6, .68, .76].forEach((dt, k) => { sfxTone(c, d, t + dt, 300 - k * 22, .06, { to: 230 - k * 18, type: 'sawtooth', vol: .26 - k * .03, att: .008 }); sfxNoise(c, d, t + dt, .05, { f: 1200, q: 2, vol: .2, att: .005 }); }); }, { level: .5 });   // Pig's pig-out: a mocking oink, oink-OINK, then a snorting laugh falling away
// Glass Bridge: the jump (a short rising whoosh), glass that holds (a bright tink), a crack (dry ticks), the smash (a
// burst of high noise over falling chimes).
def('gbJump', 0.2, (c, d, t) => { sfxNoise(c, d, t, .16, { f: 600, to: 2000, q: .9, vol: .26, att: .02 }); sfxTone(c, d, t, 260, .14, { to: 480, type: 'triangle', vol: .2, att: .01 }); }, { level: .36, vary: true });
def('gbTink', 0.3, (c, d, t) => { sfxTone(c, d, t, 2100, .22, { to: 1900, vol: .4 }); sfxTone(c, d, t, 3150, .14, { vol: .16 }); sfxNoise(c, d, t, .015, { f: 5000, q: 2, vol: .25 }); }, { level: .4, vary: true });
def('gbCrack', 0.26, (c, d, t) => { for (let k = 0; k < 5; k++) sfxNoise(c, d, t + k * .045 + (k % 2) * .012, .02, { f: 3600 + k * 500, q: 3, vol: .34 + k * .05, att: .001 }); }, { level: .42 });
def('gbSmash', 0.5, (c, d, t) => { sfxNoise(c, d, t, .32, { f: 5200, to: 2400, q: .8, vol: .5, att: .002 }); for (let k = 0; k < 5; k++) sfxTone(c, d, t + .03 + k * .05, 2900 - k * 330, .16, { to: 2300 - k * 300, vol: .16 }); }, { level: .46 });
// The winner's finish: landing on the far bank (a soft thump on solid ground), each hop of the victory dance (a springy
// rising pip), its twirl (a quick whistle whirling up over a shimmer); the square's won chime rings with its pose.
def('gbLand', 0.2, (c, d, t) => { sfxTone(c, d, t, 190, .14, { to: 105, type: 'triangle', vol: .5, att: .003 }); sfxNoise(c, d, t, .06, { f: 520, filter: 'lowpass', vol: .32, att: .002 }); }, { level: .4 });
def('gbHop', 0.16, (c, d, t) => { sfxTone(c, d, t, 430, .12, { to: 960, type: 'triangle', vol: .4, att: .006 }); sfxTone(c, d, t + .01, 860, .08, { to: 1700, vol: .1, att: .006 }); }, { level: .34, vary: true });
def('gbTwirl', 0.32, (c, d, t) => { sfxTone(c, d, t, 620, .28, { to: 1980, vol: .26, att: .03 }); sfxTone(c, d, t + .04, 1240, .22, { to: 3200, vol: .08, att: .03 }); sfxNoise(c, d, t, .26, { f: 2200, to: 6000, q: 1.4, vol: .12, att: .04 }); }, { level: .36 });
// Fruit Reels: the reels' whirr (quick soft ticks, slowing) and a reel stopping (a clack).
def('frSpin', 1.1, (c, d, t) => { let at = 0; for (let k = 0; k < 22; k++) { sfxNoise(c, d, t + at, .018, { f: 1500 + (k % 3) * 300, q: 2, vol: .22, att: .001 }); at += .03 + k * .0028; } }, { level: .32 });
def('frStop', 0.14, (c, d, t) => { sfxTone(c, d, t, 190, .1, { to: 120, type: 'triangle', vol: .5 }); sfxNoise(c, d, t, .03, { f: 2400, q: 1.4, vol: .35, att: .001 }); }, { level: .42 });
// Home Run Heroes: the pitch leaving the hand (a soft whip), the swing (a whoosh), bat on ball (a woody crack), the
// crowd for a home run (a swell of noise with two rising notes) and a ball into the mitt (a dull pop).
def('hrPitch', 0.16, (c, d, t) => sfxNoise(c, d, t, .13, { f: 900, to: 2600, q: 1.2, vol: .22, att: .03 }), { level: .3 });
def('hrSwing', 0.18, (c, d, t) => sfxNoise(c, d, t, .15, { f: 500, to: 1900, q: .8, vol: .34, att: .02 }), { level: .36, vary: true });
def('hrCrack', 0.2, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 2600, q: 1.1, vol: .6, att: .001 }); sfxTone(c, d, t, 880, .09, { to: 520, type: 'triangle', vol: .5, att: .001 }); sfxTone(c, d, t, 300, .12, { to: 190, type: 'triangle', vol: .3 }); }, { level: .5 });
def('hrCheer', 0.9, (c, d, t) => { sfxNoise(c, d, t, .85, { f: 900, to: 1700, q: .5, vol: .3, att: .25 }); sfxTone(c, d, t + .05, 660, .2, { vol: .22, type: 'triangle' }); sfxTone(c, d, t + .24, 990, .32, { vol: .24, type: 'triangle' }); }, { level: .42 });
def('hrMitt', 0.14, (c, d, t) => { sfxTone(c, d, t, 170, .1, { to: 90, type: 'triangle', vol: .5 }); sfxNoise(c, d, t, .04, { f: 600, filter: 'lowpass', vol: .4 }); }, { level: .4 });
// Maze Runner: a running step (a soft tap) and the bump of a dead end (a dull knock and a wobble down).
def('mzStep', 0.06, (c, d, t) => { sfxTone(c, d, t, 520, .04, { to: 380, type: 'triangle', vol: .28 }); sfxNoise(c, d, t, .012, { f: 2200, q: 1.5, vol: .12 }); }, { level: .3 });
def('mzBonk', 0.34, (c, d, t) => { sfxTone(c, d, t, 200, .12, { to: 110, type: 'triangle', vol: .55 }); sfxNoise(c, d, t, .04, { f: 700, filter: 'lowpass', vol: .4 }); sfxTone(c, d, t + .1, 330, .2, { to: 180, type: 'sine', vol: .25 }); }, { level: .44 });
// Maze Runner's win: the fog lifting off the whole maze (an airy sweep rising under a run of soft chimes), each hop of
// the victory dance (a springy pip) and its spin (a quick whirl up).
def('mzReveal', 0.9, (c, d, t) => { sfxNoise(c, d, t, .8, { f: 900, to: 5200, q: 1.2, vol: .16, att: .25 }); [784, 988, 1175, 1568].forEach((f, k) => sfxTone(c, d, t + .1 + k * .16, f, .3, { vol: .14, att: .01 })); }, { level: .36 });
def('mzHop', 0.16, (c, d, t) => { sfxTone(c, d, t, 470, .12, { to: 1040, type: 'triangle', vol: .4, att: .006 }); sfxTone(c, d, t + .01, 940, .08, { to: 1800, vol: .1, att: .006 }); }, { level: .34, vary: true });
def('mzSpin', 0.3, (c, d, t) => { sfxTone(c, d, t, 560, .26, { to: 1900, vol: .24, att: .03 }); sfxNoise(c, d, t, .24, { f: 2000, to: 5600, q: 1.4, vol: .12, att: .04 }); }, { level: .36 });
// Maze Runner out of energy: a tired sigh (a breathy puff of noise falling away under a sagging two-note slide down).
def('mzTired', 0.5, (c, d, t) => { sfxNoise(c, d, t, .32, { f: 1500, to: 500, q: .9, vol: .2, att: .03 }); sfxTone(c, d, t, 392, .16, { to: 330, type: 'triangle', vol: .32 }); sfxTone(c, d, t + .16, 311, .3, { to: 196, type: 'triangle', vol: .32 }); }, { level: .4 });
// Shape Split: the blade across the shape (a quick bright slice).
def('spSlice', 0.22, (c, d, t) => { sfxNoise(c, d, t, .18, { f: 2200, to: 6200, q: 1.6, vol: .36, att: .01 }); sfxTone(c, d, t + .02, 1500, .12, { to: 2600, vol: .12 }); }, { level: .38 });
// Mystery Face: a feature that matches (a bright blip) and one that does not (a dull one).
def('fcYes', 0.12, (c, d, t) => { sfxTone(c, d, t, 880, .09, { to: 1180, type: 'triangle', vol: .4 }); }, { level: .36 });
def('fcNo', 0.1, (c, d, t) => { sfxTone(c, d, t, 240, .08, { to: 190, type: 'triangle', vol: .36 }); }, { level: .3 });
// Mahjong: a tile picked (a light click), two tiles clacking together, and the pair swept off.
def('mjTap', 0.07, (c, d, t) => { sfxTone(c, d, t, 1300, .04, { to: 900, type: 'triangle', vol: .34 }); sfxNoise(c, d, t, .012, { f: 3800, q: 2, vol: .2 }); }, { level: .34, vary: true });
def('mjClack', 0.14, (c, d, t) => { for (const k of [0, .055]) { sfxTone(c, d, t + k, 1500, .035, { to: 900, type: 'triangle', vol: .4 }); sfxNoise(c, d, t + k, .014, { f: 4200, q: 2, vol: .3, att: .001 }); } }, { level: .4 });
def('mjOff', 0.2, (c, d, t) => sfxNoise(c, d, t, .17, { f: 900, to: 3000, q: 1, vol: .26, att: .02 }), { level: .32 });
// Peg Jump Race: a peg picked (a wooden tick), a jump's spring, a peg landing in its hole (a woody knock).
def('pjPick', 0.07, (c, d, t) => { sfxTone(c, d, t, 760, .05, { to: 560, type: 'triangle', vol: .36 }); }, { level: .34, vary: true });
def('pjHop', 0.2, (c, d, t) => { sfxTone(c, d, t, 280, .17, { to: 620, type: 'triangle', vol: .32, att: .01 }); }, { level: .36 });
def('pjLand', 0.12, (c, d, t) => { sfxTone(c, d, t, 420, .08, { to: 250, type: 'triangle', vol: .5 }); sfxNoise(c, d, t, .02, { f: 1800, q: 1.4, vol: .25, att: .001 }); }, { level: .42, vary: true });
// Twist Four: a piece clacking into its hole, and a quarter of the board turning (a short ratchet).
def('twPlace', 0.1, (c, d, t) => { sfxTone(c, d, t, 520, .07, { to: 300, type: 'triangle', vol: .5 }); sfxNoise(c, d, t, .016, { f: 2400, q: 1.4, vol: .28, att: .001 }); }, { level: .42, vary: true });
def('twTurn', 0.46, (c, d, t) => { for (let k = 0; k < 7; k++) sfxNoise(c, d, t + k * .055, .022, { f: 1300 + k * 110, q: 2.5, vol: .3, att: .001 }); sfxTone(c, d, t, 150, .4, { to: 210, type: 'triangle', vol: .16, att: .05 }); }, { level: .4 });
// Mancala Race: seeds scooped out of a pit (a soft rattle), a seed dropped into a pit (a small wooden tock) and into a
// bank (a brighter one).
def('mcScoop', 0.18, (c, d, t) => { for (let k = 0; k < 4; k++) sfxNoise(c, d, t + k * .035, .02, { f: 2000 + k * 300, q: 2, vol: .24, att: .001 }); }, { level: .34 });
def('mcClick', 0.09, (c, d, t) => { sfxTone(c, d, t, 2350, .025, { to: 2100, type: 'sine', vol: .34, att: .0005 }); sfxTone(c, d, t + .004, 3720, .018, { type: 'sine', vol: .18, att: .0005 }); sfxNoise(c, d, t, .008, { f: 5200, q: 3, vol: .2, att: .0005 }); sfxTone(c, d, t + .045, 2600, .016, { type: 'sine', vol: .12, att: .0005 }); }, { level: .38 });   // Mancala Race (December 2026): a marble clicking on the others, a glass tick with a little rebound
def('mcDrop', 0.08, (c, d, t) => { sfxTone(c, d, t, 620, .05, { to: 380, type: 'triangle', vol: .42 }); }, { level: .36 });
def('mcBank', 0.12, (c, d, t) => { sfxTone(c, d, t, 980, .09, { to: 760, type: 'triangle', vol: .44 }); sfxTone(c, d, t, 1960, .05, { vol: .12 }); }, { level: .4 });
// Wall Race: a pawn's step (a soft tap) and a wall dropping in (a wooden block).
def('wlStep', 0.09, (c, d, t) => { sfxTone(c, d, t, 480, .06, { to: 320, type: 'triangle', vol: .44 }); sfxNoise(c, d, t, .014, { f: 2000, q: 1.5, vol: .2, att: .001 }); }, { level: .38, vary: true });
def('wlWall', 0.2, (c, d, t) => { sfxTone(c, d, t, 210, .15, { to: 120, type: 'triangle', vol: .55 }); sfxNoise(c, d, t, .05, { f: 900, filter: 'lowpass', vol: .4 }); sfxTone(c, d, t, 640, .04, { to: 420, type: 'triangle', vol: .2 }); }, { level: .46 });
// Target Practice: a slider or the circle stopped (a crisp tick), the dart thrown (a short whoosh), and a target hit (a
// woody crack).
def('mbFlick', 0.12, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 1800, to: 3600, q: 1.2, vol: .3, att: .004 }); sfxTone(c, d, t, 420, .05, { to: 640, type: 'triangle', vol: .25 }); }, { level: .36 });
def('mbRoll', 0.6, (c, d, t) => sfxNoise(c, d, t, .55, { f: 520, to: 260, q: 1.6, vol: .28, att: .03 }), { level: .3 });
def('mbDrop', 0.22, (c, d, t) => { sfxTone(c, d, t, 520, .16, { to: 150, type: 'sine', vol: .5 }); sfxNoise(c, d, t + .1, .04, { f: 900, q: 1, vol: .3, att: .001 }); }, { level: .45 });
def('mbStop', 0.1, (c, d, t) => { sfxTone(c, d, t, 300, .06, { to: 220, type: 'triangle', vol: .3 }); sfxNoise(c, d, t, .02, { f: 1500, q: 1, vol: .15 }); }, { level: .3 });
def('sbSlide', 0.9, (c, d, t) => sfxNoise(c, d, t, .85, { f: 1400, to: 500, q: .9, vol: .22, att: .04 }), { level: .28 });
def('sbClack', 0.12, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 3000, q: 1.4, vol: .5, att: .001 }); sfxTone(c, d, t, 760, .07, { to: 520, type: 'triangle', vol: .45 }); }, { level: .46 });
def('tsIn', 0.26, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 3200, to: 1500, q: .8, vol: .3, att: .004 }); sfxTone(c, d, t + .07, 150, .16, { to: 90, vol: .55 }); }, { level: .46 });
def('tsRim', 0.16, (c, d, t) => { sfxTone(c, d, t, 880, .1, { to: 700, type: 'triangle', vol: .4 }); sfxTone(c, d, t, 1320, .07, { vol: .15 }); sfxNoise(c, d, t, .02, { f: 2600, q: 1.2, vol: .3, att: .001 }); }, { level: .42 });
def('fsSlice', 0.16, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 5200, to: 1800, q: .9, vol: .34, att: .002 }); sfxTone(c, d, t + .03, 300, .09, { to: 170, type: 'sine', vol: .32 }); }, { level: .4 });
def('fsBoom', 0.6, (c, d, t) => { sfxNoise(c, d, t, .5, { f: 900, to: 120, q: .6, vol: .7, att: .002 }); sfxTone(c, d, t, 110, .45, { to: 45, vol: .7 }); }, { level: .55 });
def('fsGo', 0.2, (c, d, t) => { sfxTone(c, d, t, 520, .08, { type: 'triangle', vol: .35 }); sfxTone(c, d, t + .08, 780, .11, { type: 'triangle', vol: .35 }); }, { level: .38 });
def('rtKick', 0.2, (c, d, t) => { sfxTone(c, d, t, 150, .16, { to: 48, vol: .75 }); sfxNoise(c, d, t, .012, { f: 1800, q: 1, vol: .2, att: .001 }); }, { level: .5 });
def('rtHat', 0.06, (c, d, t) => sfxNoise(c, d, t, .035, { f: 7800, q: 1.4, vol: .22, att: .001 }), { level: .26 });
def('rtNote', 0.32, (c, d, t) => { sfxTone(c, d, t, 392, .28, { type: 'triangle', vol: .5, att: .004 }); sfxTone(c, d, t, 784, .16, { vol: .14 }); }, { level: .46 });
def('rtMiss', 0.18, (c, d, t) => sfxTone(c, d, t, 140, .15, { to: 95, type: 'sawtooth', vol: .28 }), { level: .34 });
def('rtTick', 0.05, (c, d, t) => sfxNoise(c, d, t, .025, { f: 2200, q: 2, vol: .2, att: .001 }), { level: .24 });
def('rrPurr', 0.22, (c, d, t) => { sfxTone(c, d, t, 92, .2, { to: 104, type: 'sawtooth', vol: .16, att: .02 }); sfxTone(c, d, t, 184, .16, { type: 'triangle', vol: .08, att: .02 }); }, { level: .3 });
def('rrLap', 0.6, (c, d, t) => [523, 659, 784, 1047].forEach((f, i) => sfxTone(c, d, t + i * .1, f, i === 3 ? .3 : .12, { type: 'triangle', vol: .4 })), { level: .44 });
def('bdDrop', 0.14, (c, d, t) => { sfxTone(c, d, t, 170, .11, { to: 90, vol: .6 }); sfxNoise(c, d, t, .03, { f: 1100, q: 1, vol: .3, att: .001 }); }, { level: .46 });
def('bdClear', 0.3, (c, d, t) => { sfxTone(c, d, t, 440, .26, { to: 1180, type: 'triangle', vol: .38, att: .005 }); sfxNoise(c, d, t, .2, { f: 2400, to: 6000, q: 1, vol: .14, att: .02 }); }, { level: .42 });
def('bdTurn', 0.08, (c, d, t) => sfxTone(c, d, t, 520, .06, { to: 700, type: 'square', vol: .2 }), { level: .3 });
def('tlStep', 0.09, (c, d, t) => { sfxTone(c, d, t, 360, .07, { to: 470, type: 'triangle', vol: .42 }); sfxNoise(c, d, t, .015, { f: 2600, q: 1.5, vol: .16, att: .001 }); }, { level: .4 });
def('tlWipe', 0.45, (c, d, t) => { sfxNoise(c, d, t, .4, { f: 3200, to: 500, q: .8, vol: .3, att: .01 }); sfxTone(c, d, t, 520, .36, { to: 170, type: 'triangle', vol: .24 }); }, { level: .4 });
def('htLand', 0.3, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 3600, q: 2, vol: .4, att: .001 }); sfxTone(c, d, t, 2350, .26, { vol: .22 }); sfxTone(c, d, t + .09, 2350, .16, { vol: .1 }); sfxTone(c, d, t, 3520, .18, { vol: .1 }); }, { level: .4 });
def('kyTick', 0.05, (c, d, t) => { sfxNoise(c, d, t, .012, { f: 3100, q: 3, vol: .32, att: .001 }); sfxTone(c, d, t, 620, .03, { to: 480, type: 'square', vol: .12 }); }, { level: .26 });   // Key Drop (December 2026): the carriage's ratchet as the key slides; its clunk as a slide stops; the push; the lock's click as the key goes in; a scrape along a keyhole's edge
def('kyStop', 0.12, (c, d, t) => { sfxTone(c, d, t, 210, .09, { to: 130, type: 'triangle', vol: .55, att: .001 }); sfxNoise(c, d, t, .03, { f: 1500, q: 1, vol: .3, att: .001 }); }, { level: .4 });
def('kyPush', 0.2, (c, d, t) => sfxNoise(c, d, t, .17, { f: 500, to: 1900, q: 1.2, vol: .3, att: .03 }), { level: .3 });
def('kyIn', 0.22, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 3600, q: 2, vol: .5, att: .001 }); sfxTone(c, d, t + .02, 1320, .07, { type: 'triangle', vol: .4, att: .001 }); sfxTone(c, d, t + .09, 1760, .1, { type: 'triangle', vol: .35, att: .001 }); }, { level: .46 });
def('kyScrape', 0.26, (c, d, t) => { sfxNoise(c, d, t, .2, { f: 5200, to: 2600, q: 5, vol: .45, att: .005 }); sfxTone(c, d, t, 2900, .16, { to: 1900, type: 'sawtooth', vol: .1 }); sfxTone(c, d, t + .14, 140, .1, { to: 90, vol: .4 }); }, { level: .42 });
def('tpTick', 0.06, (c, d, t) => { sfxTone(c, d, t, 1150, .035, { to: 900, type: 'square', vol: .22 }); sfxNoise(c, d, t, .01, { f: 4200, q: 2, vol: .2 }); }, { level: .34 });
def('tpThrow', 0.22, (c, d, t) => sfxNoise(c, d, t, .19, { f: 700, to: 2600, q: 1, vol: .3, att: .02 }), { level: .34 });
def('tpHit', 0.2, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 2400, q: 1.2, vol: .55, att: .001 }); sfxTone(c, d, t, 520, .11, { to: 260, type: 'triangle', vol: .5 }); }, { level: .48 });
// Shell Game (December 2026): the cup lifting off the ball (a soft rising pop), coming down over it (a hollow knock),
// each swap's whoosh (played faster as the shuffle's tempo rises: the view gives the rate), the cups settling (two soft
// knocks), and the roll under a picked cup before it lifts.
def('shLift', 0.2, (c, d, t) => { sfxTone(c, d, t, 300, .17, { to: 560, type: 'triangle', vol: .32, att: .012 }); sfxNoise(c, d, t, .09, { f: 1800, to: 3200, q: 1, vol: .12, att: .01 }); }, { level: .4 });
def('shDown', 0.18, (c, d, t) => { sfxTone(c, d, t, 210, .13, { to: 140, type: 'triangle', vol: .5 }); sfxNoise(c, d, t, .05, { f: 700, filter: 'lowpass', vol: .3 }); }, { level: .45 });
def('shSlide', 0.24, (c, d, t) => { sfxNoise(c, d, t, .22, { f: 700, to: 2300, q: .9, vol: .34, att: .03 }); sfxNoise(c, d, t + .1, .12, { f: 2300, to: 900, q: .9, vol: .16, att: .02 }); }, { level: .34 });
def('shSet', 0.22, (c, d, t) => { sfxTone(c, d, t, 230, .08, { to: 180, type: 'triangle', vol: .45 }); sfxTone(c, d, t + .09, 200, .1, { to: 150, type: 'triangle', vol: .38 }); }, { level: .42 });
def('shTense', 0.7, (c, d, t) => { for (let k = 0; k < 16; k++) sfxNoise(c, d, t + k * .042, .028, { f: 240 + k * 14, filter: 'lowpass', q: 1, vol: .16 + k * .022, att: .002 }); }, { level: .4 });
def('dukReel', 0.3, (c, d, t) => { for (let k = 0; k < 7; k++) sfxNoise(c, d, t + k * .04, .014, { f: 2900 + k * 110, q: 4, vol: .5, att: .001 }); }, { level: .26 });
def('dukBoot', 0.4, (c, d, t) => { sfxTone(c, d, t, 260, .16, { to: 120, vol: .5, type: 'triangle', att: .004 }); sfxNoise(c, d, t, .08, { f: 500, filter: 'lowpass', vol: .35, att: .002 }); sfxTone(c, d, t + .17, 190, .2, { to: 95, vol: .35, type: 'triangle', att: .004 }); }, { level: .5 });
// Coin Pusher (November 2026, the polish sweep): a coin landing flat on the shelf (a short metal tick with a low tap), a coin tipping over the front edge into the tray (a bright clink and its ring settling), a star coin into the tray (the clink under three rising chimes), a coin sliding off a side (a dull falling tock)
def('pshDrop', 0.12, (c, d, t) => { sfxTone(c, d, t, 2100, .09, { vol: .35, att: .002 }); sfxTone(c, d, t, 3150, .05, { vol: .15, att: .002 }); sfxTone(c, d, t, 240, .05, { to: 160, vol: .3, type: 'triangle', att: .002 }); }, { level: .36, vary: true });
def('pshTray', 0.34, (c, d, t) => { sfxTone(c, d, t, 2600, .16, { vol: .4, att: .002 }); sfxTone(c, d, t, 3900, .1, { vol: .16, att: .002 }); for (let k = 1; k < 4; k++) sfxTone(c, d, t + .05 + k * .055, 2350, .05, { vol: .22 * Math.pow(.6, k), att: .002 }); sfxNoise(c, d, t, .03, { f: 1400, filter: 'lowpass', vol: .2, att: .002 }); }, { level: .45, vary: true });
def('pshStar', 0.5, (c, d, t) => { sfxTone(c, d, t, 2600, .14, { vol: .35, att: .002 }); [1568, 2093, 2637].forEach((f, i) => sfxTone(c, d, t + .04 + i * .07, f, .26, { vol: .28 })); }, { level: .5 });
def('pshGone', 0.2, (c, d, t) => { sfxTone(c, d, t, 420, .17, { to: 150, vol: .45, type: 'triangle', att: .004 }); sfxNoise(c, d, t, .05, { f: 600, filter: 'lowpass', vol: .25, att: .002 }); }, { level: .4 });

// Render once per effect and share the work between simultaneous requests.
// The mix (audio/mix.js, written by scripts/sound-mix.js: never by hand): each sound's peak is set so that its
// loudness, not its peak, sits where its importance puts it (a tap the quietest, the match's win the loudest),
// and a sound a phone speaker cannot play, or one too bright, is shaped first (synth.js `shape`). A sound the
// table lacks keeps its own `level` (tests/ui/sound-mix.test.mjs fails until the script has been run for it).
// window.TTC_SOUND_RAW: the sounds as they are before the mix (the script measures those).
function mixed(name, x) {
  const s = SFX[name], m = typeof window !== 'undefined' && window.TTC_SOUND_RAW ? null : MIX[name];
  if (m && m[1]) x.set(shape(x, m[1]));
  let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  const to = m ? m[0] : s.level;
  if (peak > 0) for (let i = 0; i < x.length; i++) x[i] *= to / peak;
}
const making = new Map();
function prepare(name) {
  if (SND.bufs[name]) return Promise.resolve(SND.bufs[name]);
  if (making.has(name)) return making.get(name);
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const s = SFX[name];
  if (!OC || !s || s.live) return Promise.resolve(null);
  const make = async () => {
    const oc = new OC(1, Math.ceil(s.dur * 44100), 44100);
    let buf;
    if (s.synth) {
      const x = synth(name);
      buf = oc.createBuffer(1, x.length, 44100);
      mixed(name, x); buf.getChannelData(0).set(x);
    } else {
      s.make(oc, oc.destination, 0);
      buf = await oc.startRendering();
      mixed(name, buf.getChannelData(0));
    }
    SND.bufs[name] = buf;
    return buf;
  };
  const job = make().finally(() => making.delete(name));
  making.set(name, job);
  return job;
}
const common = ['tap', 'ccBlip', 'ccPick', 'ccBack', 'ccBam', 'toggle'];
SND.load = async function () {
  const raw = window.TTC_SOUND_RAW === true;
  // Only the mix tool needs a complete bank. In play, even a muted cold start can unlock
  // on the first gesture and play an effect immediately after the player turns sound on.
  if (!raw) SND.loaded = true;
  for (const name of raw ? Object.keys(SFX) : common) {
    if (!raw && SND.muted) break;
    try { await prepare(name); }
    catch (e) { if (raw) throw e; say(`render failed (${name}): ${errText(e)}`); }
  }
  SND.loaded = true;
};
// ----- keeping audio alive (see the top) -----
const AUDIO_CHECK_MS = 1500;                                       // while the page shows: is audio still up?
let probe = null, madeTap = false, ran = false, triedAway = false, lastSaid = '', resumedAt = -1e9, failCheck = 0, failed = false;
const TAP_FAIL_MS = 1600;                                           // a tap's attempt not up by then: it failed (the chip)
const nowMs = () => performance.now();
const hidden = () => document.visibilityState === 'hidden';
function say(msg) {                                                // a line for the logs (the same line twice in a row: once)
  SND.events.push({ t: Date.now(), msg }); if (SND.events.length > 60) SND.events.splice(0, 30);
  if (msg === lastSaid) return;
  lastSaid = msg;
  try { if (SND.report) SND.report(msg); } catch (e) { /* the log is never worth an error */ }
}
const errText = e => String((e && (e.name || e.message)) || e).slice(0, 60);
// Its clock stopped while it says 'running' (iPhone after an interruption): the audio clock has not moved
// in half a second and more of the page's.
function stalled(c) {
  const w = nowMs();
  if (!probe || probe.c !== c) { probe = { c, w, ct: c.currentTime, st: false }; return false; }
  if (w - probe.w < 500) return probe.st;
  const st = c.currentTime - probe.ct < 0.05;
  probe = { c, w, ct: c.currentTime, st };
  return st;
}
// Up: running with its clock moving, or made inside a tap a moment ago and not yet started (iPhone starts
// it a beat later; what is scheduled now plays then).
function up() {
  const c = SND.ctx;
  if (!c) return false;
  if (c.state === 'running') return !stalled(c);
  return c.state === 'suspended' && madeTap && !ran && nowMs() - SND.made < 1500;
}
function makeCtx(why, tap) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  let c;
  try { c = new AC(); } catch (e) { say(`create failed (${why}): ${errText(e)}`); return false; }
  const old = SND.ctx;
  if (old) { old.onstatechange = null; try { old.close().catch(() => {}); } catch (e) { /* gone already */ } }
  SND.ctx = c; SND.made = nowMs(); madeTap = !!tap; ran = c.state === 'running'; probe = null;
  // Every sound goes into SND.out; from there a gentle high-pass (the rumble under 110 Hz, which no phone speaker
  // plays and which only eats headroom), a limiter just under full scale (so nothing clips, however many sounds
  // land together), then the player's volume (Settings).
  SND.out = c.createGain(); SND.vol = c.createGain(); SND.vol.gain.value = 0.9 * SND.volume; SND.vol.connect(c.destination);
  let tail = SND.out;
  try {
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 110; hp.Q.value = 0.707; tail.connect(hp); tail = hp;
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -1.5; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12; tail.connect(lim);
    const trim = c.createGain(); trim.gain.value = 0.906; lim.connect(trim); tail = trim;   // (the node adds its own make-up gain, 0.86 dB at these settings: taken back off, so one sound alone plays at the mix's level)
  } catch (e) { tail = SND.out; try { SND.out.disconnect(); } catch (e2) { /* nothing connected yet */ } }   // (a browser without them: straight through)
  tail.connect(SND.vol);
  let started = false;
  c.onstatechange = () => {
    if (SND.ctx !== c) return;
    const first = c.state === 'running' && !started;
    if (c.state === 'running') { ran = true; started = true; }
    if (!(first && !SND.down)) say(`state ${c.state}${hidden() ? ' (hidden)' : ''}`);   // (a context starting as it should is not news)
    refresh();
  };
  if (old) say(`new context (${why}): ${c.state}`);
  return true;
}
function kick(c) {
  try { const r = c.resume(); if (r && r.catch) r.catch(e => say('resume failed: ' + errText(e))); } catch (e) { say('resume failed: ' + errText(e)); }
  try {                                                            // a silent sound inside the gesture: the rest of iPhone's unlock
    const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource();
    s.buffer = b; s.connect(c.destination); s.start(0);
  } catch (e) { say('unlock failed: ' + errText(e)); }
}
// Is audio up? If not, a new context: always on a tap (gesture: true), once when the page is back.
// Checked before every sound. Returns whether sounds can play now.
SND.ensure = function (gesture) {
  if (!SND.ctx) {
    if (!gesture) return false;                                    // (before the first tap: nothing yet, and nothing down)
    if (!makeCtx('first tap', true)) return false;
    kick(SND.ctx);
  } else if (!up() && !hidden()) {
    const c = SND.ctx, was = `${c.state}${c.state === 'running' ? ', clock stopped' : ''}`;
    if (gesture) {                                                   // a tap: resume first; still down by the tap's next event (or past resuming), a new one
      if (c.state === 'running' || c.state === 'closed' || nowMs() - resumedAt < 1000) { if (makeCtx(`tap, was ${was}`, true)) kick(SND.ctx); }
      else { resumedAt = nowMs(); say(`resume (tap, was ${was})`); kick(c); }
      clearTimeout(failCheck);
      failCheck = setTimeout(() => { if (!up() && !hidden() && !SND.muted && SND.ever) { failed = true; say('a tap did not restore it'); refresh(false); } }, TAP_FAIL_MS);
    } else if (!triedAway) { triedAway = true; if (makeCtx(`check, was ${was}`)) kick(SND.ctx); }
  }
  const ok = up();
  if (ok) { triedAway = false; failed = false; if (!SND.ever) SND.ever = true; }
  refresh(ok);
  return ok;
};
// The first tap (or key) unlocks audio, and every tap after it brings it back if it is down.
SND.unlock = function () { SND.ensure(true); };
// The "Tap to restore sound" chip: shown only once a tap has failed to bring audio back (after it has once
// been up, sound on, the page showing), until it is running again. Fixed over the page: nothing moves when it
// comes and goes. Its tap is another gesture to try with.
let chip = null, chipOff = 0;
function refresh(ok) {
  if (ok === undefined) ok = up();
  if (ok) failed = false;
  const down = failed && !ok && SND.ever && !SND.muted && !hidden();
  if (down !== SND.down) { SND.down = down; say(down ? `down (${SND.ctx ? SND.ctx.state : 'none'})` : 'restored'); }
  if (!chip) return;
  clearTimeout(chipOff);
  if (down) chip.hidden = false;
  else if (!chip.hidden) chipOff = setTimeout(() => { chip.hidden = true; }, 450);   // (gone once the tap that brought sound back has ended: its click lands on the chip, not on what is under it)
}
// A sound played over and over until stopped (the chopper's rotor while the press is held): { stop() }.
// A replay's sounds (an opponent's or the computer's move as it plays back): every sound started while a
// replay is the scope (SND.scope, set by ui/replay.js and the Super Chaos recap) is kept with its tag, the
// ones scheduled ahead on the audio clock too, so Skip can silence them all at once (SND.cut). Interface
// sounds (o.ui: the taps of the controls) are never a replay's.
SND.scope = null;
let held = [];                                                     // { tag, g, src, end } (end: the audio clock's time it is over by)
function keep(tag, g, src, end) {
  const c = SND.ctx, now = c ? c.currentTime : 0;
  held = held.filter(h => h.end > now);
  const h = { tag, g, src, end };
  held.push(h);
  return h;
}
// Finished sources no longer need their connection to the master or their replay entry.
// Release both explicitly so a long session does not rely on Web Audio graph collection.
function releaseOnEnd(src, g, entry) {
  src.onended = () => {
    try { src.disconnect(); } catch (e) { /* already released */ }
    try { g.disconnect(); } catch (e) { /* already released */ }
    if (entry) held = held.filter(h => h !== entry);
    src.onended = null;
  };
}
// A first play may still be rendering when its replay is skipped, its loop released, or
// the page muted. Keep the original scope and context, never the ones current at completion.
const pending = new Set();
function onceReady(name, tag, c, play) {
  const ticket = { tag };
  pending.add(ticket);
  prepare(name).then(buf => {
    if (pending.has(ticket) && buf && !SND.muted && SND.ctx === c && !hidden()) play(buf);
  }).catch(e => say(`play failed (${name}): ${errText(e)}`)).finally(() => pending.delete(ticket));
  return () => pending.delete(ticket);
}
// Silences every sound of a replay: `tag` its scope (none: every replay's), playing or still to come.
SND.cut = function (tag) {
  for (const ticket of pending) if (tag !== undefined ? ticket.tag === tag : ticket.tag != null) pending.delete(ticket);
  const c = SND.ctx, now = c ? c.currentTime : 0;
  held = held.filter(h => {
    if (tag !== undefined ? h.tag !== tag : h.tag == null) return h.end > now;
    try { h.g.gain.cancelScheduledValues(now); h.g.gain.setValueAtTime(h.g.gain.value, now); h.g.gain.linearRampToValueAtTime(0, now + 0.015); } catch (e) { /* gone already */ }
    try { if (h.src) h.src.stop(now + 0.02); } catch (e) { /* not started, or stopped already */ }
    try { setTimeout(() => { try { h.g.disconnect(); } catch (e) { /* gone */ } }, 40); } catch (e) { /* gone */ }
    return false;
  });
};
SND.heldCount = (tag) => held.filter(h => (tag !== undefined ? h.tag === tag : h.tag != null)).length;   // (the tests)
SND.loop = function (name) {
  const none = { stop() {} };
  if (SND.muted || !SFX[name] || !SND.ensure(false)) return none;
  const c = SND.ctx, tag = SND.scope;
  let stop = none.stop;
  const start = b => {
    const src = c.createBufferSource(), g = c.createGain();
    src.buffer = b; src.loop = true; g.gain.value = 1;
    src.connect(g); g.connect(SND.out); src.start();
    const h = tag != null ? keep(tag, g, src, Infinity) : null;
    releaseOnEnd(src, g, h);
    stop = () => { if (h) h.end = 0; try { const t = c.currentTime; g.gain.setTargetAtTime(0, t, 0.02); src.stop(t + 0.1); } catch (e) { /* already stopped */ } };
    SND.log.push(name);
  };
  try {
    if (SND.bufs[name]) start(SND.bufs[name]);
    else stop = onceReady(name, tag, c, start);
    return { stop() { stop(); } };
  } catch (e) { say(`play failed (${name}): ${errText(e)}`); return none; }
};
// Starts a sound now (or `o.at` seconds later). Nothing plays while muted, or before audio is unlocked.
SND.play = function (name, o = {}) {
  if (name === 'error') haptic('error');                           // (a refused move: the error buzz with its sound, the sound on or off)
  if (ANIM.mode === 'speed' && SFX[name + '_s']) name += '_s';     // (Speed: its snappier take)
  const s = SFX[name], b = SND.bufs[name];
  if (!s || SND.muted || !SND.ensure(false)) return;
  const c = SND.ctx, at = c.currentTime + (o.at || 0), tag = o.ui ? null : SND.scope;
  const start = buf => {
    const g = c.createGain();
    g.gain.value = o.vol == null ? 1 : o.vol;
    g.connect(SND.out);
    if (s.live) {
      s.make(c, g, at, o.rate || 1);                              // (Echo's pads: oscillators, made now)
      if (tag != null) keep(tag, g, null, at + s.dur + 0.1);
      setTimeout(() => { try { g.disconnect(); } catch (e) { /* gone */ } }, Math.ceil((at - c.currentTime + s.dur + 0.3) * 1000));   // (its oscillators end with it: let go of the gain too)
    } else {
      const src = c.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = o.rate || (s.vary ? 0.94 + Math.random() * 0.12 : 1);
      const when = Math.max(at, c.currentTime);                    // keep the original audio deadline across synthesis
      src.connect(g); src.start(when);
      const entry = tag != null ? keep(tag, g, src, when + buf.duration / src.playbackRate.value + 0.05) : null;
      releaseOnEnd(src, g, entry);
    }
    SND.log.push(name); if (SND.log.length > 400) SND.log.splice(0, 200);
  };
  try {
    if (b || s.live) start(b);
    else onceReady(name, tag, c, start);
  } catch (e) { say(`play failed (${name}): ${errText(e)}`); }
};
SND.setMuted = function (m) {
  SND.muted = !!m;
  if (SND.muted) pending.clear();
  else SND.load();
  refresh();
  try { localStorage.setItem(KEY + '.sound', SND.muted ? 'off' : 'on'); } catch (e) { /* no storage: the choice lasts this visit */ }
};
try { SND.muted = localStorage.getItem(KEY + '.sound') === 'off'; } catch (e) { /* no storage: sound on */ }
// The volume (Settings: 0 to 100, kept on the device as KEY + '.vol'): the one gain every sound goes through.
SND.setVolume = function (pct) {
  const v = Math.max(0, Math.min(100, Math.round(Number(pct))));
  if (!Number.isFinite(v)) return;
  SND.volume = v / 100;
  try { if (SND.vol && SND.ctx) SND.vol.gain.setTargetAtTime(0.9 * SND.volume, SND.ctx.currentTime, 0.02); } catch (e) { /* (no context yet: the next one starts at it) */ }
  try { localStorage.setItem(KEY + '.vol', String(v)); } catch (e) { /* no storage: this visit */ }
};
try { const v = Number(localStorage.getItem(KEY + '.vol')); if (localStorage.getItem(KEY + '.vol') != null && Number.isFinite(v)) SND.volume = Math.max(0, Math.min(100, v)) / 100; } catch (e) { /* no storage: full volume */ }
try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) { /* not here: the silent switch is the phone's own */ }
// ----- The six games of December 2026 (and Road Race's wheel): each game's own sounds between its two marks (one block a game, so they merge cleanly). -----
// [balloon] Balloon Launch: its sounds (names start `bn`): the pump's stroke, the rubber's creak as it stretches (played higher the fuller it is), the bang, and the air sputtering out as it flies (played slower for a longer flight)
def('bnPump', 0.22, (c, d, t) => { sfxNoise(c, d, t, .16, { f: 900, to: 2600, q: .9, vol: .4, att: .02 }); sfxTone(c, d, t + .13, 260, .05, { to: 190, vol: .22, att: .003 }); }, { level: .36, vary: true });
def('bnCreak', 0.3, (c, d, t) => { sfxTone(c, d, t, 520, .12, { to: 700, type: 'triangle', vol: .34, att: .02 }); sfxTone(c, d, t + .11, 690, .16, { to: 880, type: 'triangle', vol: .3, att: .02 }); sfxNoise(c, d, t, .26, { f: 2100, q: 6, vol: .1, att: .03 }); }, { level: .34 });
def('bnPop', 0.34, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 3200, q: .5, vol: .8, att: .001 }); sfxNoise(c, d, t + .02, .22, { f: 1100, to: 380, q: .7, vol: .4, att: .004 }); sfxTone(c, d, t, 420, .09, { to: 210, type: 'triangle', vol: .5, att: .001 }); }, { level: .6 });
def('bnFly', 1.0, (c, d, t) => { for (let i = 0; i < 16; i++) { const k = i / 16, at = t + k * k * .5 + k * .46; sfxTone(c, d, at, 340 + 520 * k + (i % 2) * 60, .05 - .02 * k, { to: 300 + 480 * k, type: 'triangle', vol: .36 * (1 - .6 * k), att: .004 }); sfxNoise(c, d, at, .04, { f: 1500 + 2200 * k, q: 1.6, vol: .14 * (1 - .5 * k), att: .003 }); } }, { level: .44 });
// [pint] Split It: its sounds (names start `pn`)
def('pnGulp', 0.1, (c, d, t) => { sfxTone(c, d, t, 210, .08, { to: 120, vol: .5, att: .004 }); sfxNoise(c, d, t, .03, { f: 700, q: 1.2, vol: .14, att: .002 }); }, { level: .36, vary: true });   // Split It (December 2026): a gulp as the drink goes down; the gasp as the glass comes away; the drink sloshing to rest; a split's chime, a perfect one's run, a miss's low note; the fresh pint sliding up into the hand
def('pnStop', 0.2, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 2400, q: 1.5, vol: .3, att: .001 }); sfxNoise(c, d, t + .03, .15, { f: 1500, to: 700, q: .8, vol: .26, att: .03 }); }, { level: .32 });
def('pnSlosh', 0.5, (c, d, t) => { sfxNoise(c, d, t, .2, { f: 500, to: 1300, q: 1.4, vol: .3, att: .05 }); sfxNoise(c, d, t + .2, .16, { f: 1100, to: 600, q: 1.4, vol: .2, att: .04 }); sfxNoise(c, d, t + .36, .12, { f: 700, to: 900, q: 1.4, vol: .1, att: .03 }); }, { level: .3 });
def('pnSplit', 0.36, (c, d, t) => { sfxTone(c, d, t, 880, .3, { type: 'triangle', vol: .45, att: .003 }); sfxTone(c, d, t + .07, 1320, .26, { type: 'triangle', vol: .32, att: .003 }); }, { level: .46 });
def('pnPerfect', 0.7, (c, d, t) => { [784, 988, 1319, 1568].forEach((f, i) => sfxTone(c, d, t + i * .085, f, i === 3 ? .4 : .14, { type: 'triangle', vol: .42, att: .003 })); sfxTone(c, d, t + .26, 3136, .36, { vol: .12 }); sfxNoise(c, d, t + .26, .3, { f: 6500, q: 2, vol: .08, att: .02 }); }, { level: .5 });
def('pnMiss', 0.3, (c, d, t) => { sfxTone(c, d, t, 233, .26, { to: 150, type: 'triangle', vol: .5, att: .006 }); sfxTone(c, d, t, 117, .22, { to: 80, vol: .3 }); }, { level: .4 });
def('pnSlide', 0.3, (c, d, t) => { sfxNoise(c, d, t, .2, { f: 900, to: 2400, q: 1, vol: .22, att: .05 }); sfxTone(c, d, t + .2, 1850, .08, { type: 'triangle', vol: .3, att: .001 }); sfxNoise(c, d, t + .2, .02, { f: 3800, q: 2, vol: .3, att: .001 }); }, { level: .34 });
// [/pint]
//
// [stopwatch] Stop Watch: its sounds (names start `stw`)
// The watch's button: a crisp mechanical click (played higher for the stop, lower when it stops by itself). The face
// dissolving: a soft airy sweep down. The reveal: a bright chime climbing four notes (the best band), two notes (the
// middle and outer bands, the outer a little lower), or a low flat bump (nothing).
def('stwClick', 0.12, (c, d, t) => { sfxNoise(c, d, t, .012, { f: 3200, q: 2.2, vol: .45, att: .0005 }); sfxTone(c, d, t, 1800, .04, { to: 1200, type: 'triangle', vol: .3, att: .001 }); sfxNoise(c, d, t + .035, .01, { f: 2400, q: 2, vol: .22, att: .0005 }); }, { level: .34 });
def('stwFade', 0.6, (c, d, t) => { sfxNoise(c, d, t, .55, { f: 2600, to: 500, q: .7, vol: .18, att: .12 }); sfxTone(c, d, t, 1046, .45, { to: 523, vol: .08, att: .1 }); }, { level: .3 });
def('stwBest', 0.75, (c, d, t) => { [784, 988, 1175, 1568].forEach((f, i) => sfxTone(c, d, t + i * .08, f, i === 3 ? .42 : .14, { type: 'triangle', vol: .42, att: .003 })); sfxTone(c, d, t + .24, 3136, .34, { vol: .1 }); }, { level: .46 });
def('stwGood', 0.36, (c, d, t) => { sfxTone(c, d, t, 784, .28, { type: 'triangle', vol: .45, att: .003 }); sfxTone(c, d, t + .08, 1175, .26, { type: 'triangle', vol: .32, att: .003 }); }, { level: .44 });
def('stwMiss', 0.3, (c, d, t) => { sfxTone(c, d, t, 262, .24, { to: 175, type: 'triangle', vol: .5, att: .006 }); sfxTone(c, d, t, 131, .2, { to: 90, vol: .28 }); }, { level: .4 });
// [/stopwatch]
// [pizza] Pizza Chef: a cut right across (the wheel's roll, a crackle through the crust at each side), and the slices pulled apart.
def('pzCut', 0.4, (c, d, t) => { sfxNoise(c, d, t, .06, { f: 2600, q: 1.1, vol: .55, att: .001 }); sfxNoise(c, d, t + .04, .26, { f: 900, to: 1700, q: 1.4, vol: .34, att: .02 }); sfxTone(c, d, t + .02, 320, .26, { to: 620, type: 'triangle', vol: .2, att: .01 }); sfxNoise(c, d, t + .29, .07, { f: 2300, q: 1.1, vol: .5, att: .001 }); }, { level: .5 });
def('pzPart', 0.22, (c, d, t) => { [0, .035, .07, .1].forEach((o, i) => sfxNoise(c, d, t + o, .03, { f: 1500 + i * 420, q: 1.6, vol: .42, att: .001 })); sfxTone(c, d, t, 440, .12, { to: 700, type: 'triangle', vol: .28, att: .003 }); }, { level: .4 });
// [/pizza]
//
// [pageturn] Page Turner: its sounds (names start `pt`; the reveal borrows Stop Watch's chimes)
// A leaf turning: a short papery flick (band-passed noise sweeping up, played faster as the flipping speeds up). The
// book opening: a soft board thump under a breath of air. Stopping on a spread: the pages settling, a low papery pat.
def('ptFlip', 0.09, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 1800, to: 4200, q: 1.4, vol: .32, att: .004 }); sfxNoise(c, d, t + .05, .03, { f: 900, q: 1, vol: .14, att: .002 }); }, { level: .3, vary: true });
def('ptOpen', 0.5, (c, d, t) => { sfxTone(c, d, t + .28, 150, .16, { to: 90, vol: .45, att: .004 }); sfxNoise(c, d, t, .32, { f: 700, to: 2200, q: .8, vol: .16, att: .1 }); sfxNoise(c, d, t + .28, .05, { f: 500, q: 1, vol: .3, att: .002 }); }, { level: .36 });
def('ptStop', 0.2, (c, d, t) => { sfxNoise(c, d, t, .12, { f: 1200, to: 500, q: .9, vol: .3, att: .003 }); sfxTone(c, d, t, 220, .1, { to: 160, type: 'triangle', vol: .22, att: .004 }); }, { level: .32 });
// [/pageturn]

// [redlight] Breathing, a startled snort, soft footfalls and the wake cue.
function snore(c, d, t, rise) {
  const dur = rise ? .26 : .72;
  sfxNoise(c, d, t, dur, { f: 410, to: rise ? 1640 : 680, q: 2, vol: .31, att: dur * .32 });
  sfxTone(c, d, t, 205, dur, { type: 'triangle', to: rise ? 545 : 243, vol: .22, att: dur * .3 });
}
def('rlSnore', .75, (c, d, t) => snore(c, d, t, false), { level: .24 });
def('rlRise', .29, (c, d, t) => snore(c, d, t, true), { level: .42 });
def('rlSnort', .23, (c, d, t) => {
  sfxNoise(c, d, t, .16, { f: 1350, to: 380, q: 2, vol: .38, att: .01 });
  sfxTone(c, d, t, 340, .18, { type: 'triangle', to: 195, vol: .23, att: .014 });
}, { level: .32, vary: true });
def('rlStep', .1, (c, d, t) => {
  sfxNoise(c, d, t, .063, { f: 970, to: 420, q: .7, vol: .22, att: .002 });
  sfxTone(c, d, t, 370, .07, { to: 235, vol: .16, att: .001 });
}, { level: .19, vary: true });
def('rlWake', .2, (c, d, t) => {
  sfxTone(c, d, t, 390, .14, { to: 1190, type: 'triangle', vol: .32, att: .002 });
  sfxNoise(c, d, t, .062, { f: 2700, q: 1.8, vol: .25, att: .002 });
}, { level: .37 });
def('rlCaught', .46, (c, d, t) => [480, 310].forEach((hz, i) =>
  sfxTone(c, d, t + i * .12, hz, .29, { to: hz * .65, type: 'triangle', vol: .4, att: .008 })), { level: .43 });
def('rlSafe', .42, (c, d, t) => [659, 988].forEach((hz, i) =>
  sfxTone(c, d, t + i * .095, hz, .29, { type: 'triangle', vol: .35, att: .004 })), { level: .43 });
// [/redlight]

// [minusone] A soft landing, the pull back and a comic hit or tied pair.
def('moThrow', .17, (c, d, t) => {
  sfxNoise(c, d, t, .09, { f: 1100, to: 510, q: .85, vol: .32, att: .018 });
  sfxTone(c, d, t + .04, 410, .105, { to: 242, vol: .3, att: .002 });
}, { level: .32, vary: true });
def('moWhoosh', .32, (c, d, t) => {
  sfxNoise(c, d, t, .3, { f: 2800, to: 390, q: 1.5, vol: .43, att: .045 });
}, { level: .36 });
def('moHit', .36, (c, d, t) => {
  sfxNoise(c, d, t, .095, { f: 2200, to: 620, q: .72, vol: .46, att: .001 });
  sfxTone(c, d, t, 570, .21, { to: 205, type: 'triangle', vol: .44, att: .001 });
  sfxTone(c, d, t + .065, 988, .26, { vol: .17, att: .003 });
}, { level: .46 });
def('moTie', .31, (c, d, t) => [0, .12].forEach(dt =>
  sfxTone(c, d, t + dt, 440, .15, { to: 392, type: 'triangle', vol: .34, att: .003 })), { level: .34 });
// [/minusone]

// [treasure] Wind-up, a heartbeat under the turn, four ways to jam and the reward.
def('tkSlide', .56, (c, d, t) => {
  sfxNoise(c, d, t, .48, { f: 680, to: 3200, q: 2.1, att: .15, vol: .24 });
  sfxTone(c, d, t + .36, 1100, .16, { to: 1550, att: .055, vol: .12 });
}, { level: .26 });
def('tkBeat', .24, (c, d, t) => {
  for (const dt of [0, .115]) {
    sfxTone(c, d, t + dt, dt ? 272 : 324, .1, { to: 182, att: .003, vol: dt ? .22 : .35 });
    sfxNoise(c, d, t + dt, .06, { f: 560, q: 1, att: .004, vol: .15 });
  }
}, { level: .3 });
def('tkTurn', .22, (c, d, t) => {
  for (const dt of [0, .056, .14]) {
    sfxNoise(c, d, t + dt, .036, { f: 2300, q: 2, att: .001, vol: .25 });
    sfxTone(c, d, t + dt, 1300 - dt * 4200, .065, { type: 'triangle', att: .001, vol: .24 });
  }
}, { level: .36 });
def('tkClunk', .3, (c, d, t) => {
  sfxNoise(c, d, t, .14, { f: 1200, to: 420, att: .001, q: 1, vol: .48 });
  sfxTone(c, d, t, 460, .24, { type: 'triangle', to: 172, att: .001, vol: .45 });
}, { level: .42 });
def('tkSad', .92, (c, d, t) => [392, 370, 330, 294].forEach((f, i) => {
  for (const h of [1, 2, 3]) sfxTone(c, d, t + i * .155, f * h, i === 3 ? .42 : .15,
    { type: 'triangle', to: f * h * (i === 3 ? .77 : .98), att: .018, vol: .33 / h });
}), { level: .4 });
def('tkRasp', .58, (c, d, t) => {
  for (let i = 0; i < 10; i++) {
    sfxTone(c, d, t + i * .05, 406 - i * 14, .085, { type: 'triangle', to: 220, att: .007, vol: .31 });
    sfxNoise(c, d, t + i * .05, .05, { f: 1150, q: .9, att: .007, vol: .19 });
  }
}, { level: .38 });
def('tkBend', .52, (c, d, t) => [1, 2.8].forEach(h => {
  sfxTone(c, d, t, 442 * h, .19, { to: 831 * h, att: .01, vol: .31 / h });
  sfxTone(c, d, t + .17, 831 * h, .32, { to: 235 * h, att: .007, vol: .27 / h });
}), { level: .39 });
def('tkOpen', .94, (c, d, t) => {
  sfxNoise(c, d, t, .41, { f: 640, to: 4600, q: .83, att: .015, vol: .3 });
  [523, 659, 784, 1047].forEach((f, i) => sfxTone(c, d, t + i * .08, f, .64, { type: 'triangle', att: .018, vol: .3 }));
}, { level: .47 });
def('tkCoins', .82, (c, d, t) => [1568, 1976, 2093, 1319, 1568, 2637, 2093].forEach((f, i) =>
  sfxTone(c, d, t + i * .088, f, .26, { att: .001, vol: .18 })), { level: .31 });
def('tkRare', 1.32, (c, d, t) => [659, 784, 988, 1047, 1319, 1568, 2093].forEach((f, i) =>
  sfxTone(c, d, t + i * .103, f, .68, { type: 'triangle', att: .012, vol: .24 })), { level: .46 });
// [/treasure]
//
// [gems] Gem Swap: its sounds (names start `gs`)
// A gem picked up: a glassy tick. The swap: two gems sliding past each other. A burst: a bright chime with a crack of
// glass (played a note higher with each step of a cascade). The landing: a soft clack of stones. A swap that makes
// no line: a low, soft double "uh-uh". A shuffle: a rattle of stones in a tray.
def('gsPick', 0.1, (c, d, t) => { sfxTone(c, d, t, 1480, .08, { to: 1900, vol: .4, type: 'triangle' }); sfxNoise(c, d, t, .015, { f: 5200, q: 2, vol: .15 }); }, { level: .36, vary: true });
def('gsSwap', 0.2, (c, d, t) => { sfxNoise(c, d, t, .16, { f: 1400, to: 3200, q: 1.4, vol: .3, att: .02 }); sfxTone(c, d, t, 520, .12, { to: 780, vol: .22, type: 'sine' }); sfxTone(c, d, t + .05, 780, .1, { to: 520, vol: .16, type: 'sine' }); }, { level: .42 });
def('gsPop', 0.26, (c, d, t) => { sfxTone(c, d, t, 1046, .2, { to: 1568, vol: .5, type: 'triangle' }); sfxTone(c, d, t + .03, 2093, .14, { vol: .22, type: 'sine' }); sfxNoise(c, d, t, .05, { f: 6000, q: .8, vol: .3, filter: 'highpass' }); }, { level: .5 });
def('gsLand', 0.09, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 1100, q: 1.2, vol: .5 }); sfxTone(c, d, t, 300, .06, { to: 180, vol: .3, type: 'triangle' }); }, { level: .34, vary: true });
def('gsNo', 0.24, (c, d, t) => { sfxTone(c, d, t, 300, .09, { to: 250, vol: .4, type: 'triangle' }); sfxTone(c, d, t + .11, 240, .11, { to: 190, vol: .4, type: 'triangle' }); }, { level: .4 });
def('gsShuffle', 0.6, (c, d, t) => { for (let k = 0; k < 9; k++) sfxNoise(c, d, t + k * .06, .03, { f: 900 + (k * 370) % 1500, q: 1.5, vol: .4 }); sfxNoise(c, d, t, .55, { f: 700, to: 2400, q: .7, vol: .16, att: .1 }); }, { level: .42 });
// [/gems]
// [bunch] Bunch Pop: its sounds (names start `bun`)
// A bunch popping: a soft cork pop (played lower for a bigger bunch). The blocks landing: a wooden clack. A tap on a
// block with no bunch: a low, soft "uh-uh". A fresh board: a quick run of clacks going up.
def('bunPop', 0.2, (c, d, t) => { sfxTone(c, d, t, 520, .1, { to: 940, vol: .5, type: 'triangle' }); sfxNoise(c, d, t, .05, { f: 2600, q: 1, vol: .28 }); }, { level: .5, vary: true });
def('bunLand', 0.1, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 1000, q: 1.2, vol: .5 }); sfxTone(c, d, t, 280, .06, { to: 180, vol: .3, type: 'triangle' }); }, { level: .36, vary: true });
def('bunNo', 0.14, (c, d, t) => { sfxTone(c, d, t, 280, .1, { to: 210, vol: .4, type: 'triangle' }); }, { level: .38 });
def('bunWipe', 0.5, (c, d, t) => { for (let k = 0; k < 6; k++) { sfxNoise(c, d, t + k * .06, .03, { f: 900 + k * 260, q: 1.5, vol: .4 }); sfxTone(c, d, t + k * .06, 420 + k * 80, .05, { vol: .2, type: 'triangle' }); } }, { level: .42 });
// [/bunch]
//
// [tripleup] Triple Up: its sounds (names start `tup`)
// A tile tapped up one: a short wooden tick with a rising note. Tiles combining: a bright two-note click (played a note
// higher with each step of a chain). Tiles landing: a soft clack.
def('tupTap', 0.1, (c, d, t) => { sfxTone(c, d, t, 660, .08, { to: 880, vol: .4, type: 'triangle' }); sfxNoise(c, d, t, .02, { f: 2600, q: 1.6, vol: .22 }); }, { level: .38, vary: true });
def('tupJoin', 0.24, (c, d, t) => { sfxTone(c, d, t, 784, .12, { to: 988, vol: .45, type: 'triangle' }); sfxTone(c, d, t + .07, 1175, .14, { vol: .32, type: 'sine' }); sfxNoise(c, d, t, .03, { f: 3400, q: 1.2, vol: .2 }); }, { level: .48 });
def('tupLand', 0.09, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 1000, q: 1.2, vol: .5 }); sfxTone(c, d, t, 280, .06, { to: 190, vol: .3, type: 'triangle' }); }, { level: .34, vary: true });
// [/tripleup]
//
// [castle] Castle Smash: its sounds (names start `cs`)
def('csPull', 0.3, (c, d, t) => { sfxTone(c, d, t, 92, .26, { to: 132, type: 'sawtooth', vol: .2, att: .03 }); sfxNoise(c, d, t + .02, .24, { f: 700, to: 1300, q: 5, vol: .22, att: .04 }); }, { level: .3 });
def('csFling', 0.3, (c, d, t) => { sfxTone(c, d, t, 210, .07, { to: 120, type: 'triangle', vol: .6 }); sfxNoise(c, d, t, .03, { f: 1800, q: 1, vol: .35, att: .001 }); sfxNoise(c, d, t + .03, .24, { f: 500, to: 2200, q: 1.2, vol: .3, att: .05 }); }, { level: .5 });
def('csWhoosh', 0.5, (c, d, t) => { sfxNoise(c, d, t, .46, { f: 1500, to: 520, q: 1.4, vol: .28, att: .14 }); }, { level: .22 });
def('csKnock', 0.14, (c, d, t) => { sfxTone(c, d, t, 170, .1, { to: 95, vol: .6 }); sfxNoise(c, d, t, .035, { f: 900, q: .9, vol: .45, att: .001 }); }, { level: .5, vary: true });
def('csWood', 0.13, (c, d, t) => { sfxTone(c, d, t, 330, .09, { to: 210, type: 'triangle', vol: .55 }); sfxNoise(c, d, t, .025, { f: 1700, q: 1.2, vol: .3, att: .001 }); }, { level: .44, vary: true });
def('csThump', 0.2, (c, d, t) => { sfxTone(c, d, t, 105, .18, { to: 58, vol: .65 }); sfxNoise(c, d, t, .08, { f: 320, filter: 'lowpass', vol: .4 }); }, { level: .5, vary: true });
def('csCrack', 0.2, (c, d, t) => { for (let k = 0; k < 3; k++) sfxNoise(c, d, t + k * .045, .03, { f: 3200 - k * 600, q: 3, vol: .5, att: .001 }); sfxTone(c, d, t, 140, .12, { to: 90, vol: .35 }); }, { level: .5 });
def('csBreak', 0.3, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 2400, q: 1, vol: .6, att: .001 }); sfxTone(c, d, t, 420, .08, { to: 180, type: 'square', vol: .22 }); sfxTone(c, d, t + .06, 300, .1, { to: 140, type: 'triangle', vol: .35 }); sfxNoise(c, d, t + .08, .18, { f: 1200, to: 500, q: .8, vol: .25 }); }, { level: .55 });
def('csCrumble', 0.5, (c, d, t) => { sfxNoise(c, d, t, .42, { f: 520, to: 180, filter: 'lowpass', vol: .6, att: .01 }); for (let k = 0; k < 4; k++) sfxTone(c, d, t + .05 + k * .08, 150 - k * 14, .07, { to: 80, vol: .35 }); }, { level: .55 });
def('csOff', 0.18, (c, d, t) => { sfxNoise(c, d, t, .15, { f: 900, to: 2400, q: 1.5, vol: .3, att: .03 }); sfxTone(c, d, t + .06, 260, .09, { to: 380, type: 'triangle', vol: .25 }); }, { level: .32 });
def('csSmash', 0.75, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 5200, q: .7, vol: .6, att: .001 }); sfxTone(c, d, t, 90, .3, { to: 50, vol: .55 }); [1976, 1568, 2349, 1319, 1760, 2637].forEach((f, k) => sfxTone(c, d, t + .03 + k * .055, f, .32, { to: f * .82, type: 'triangle', vol: .3 - k * .03 })); sfxNoise(c, d, t + .1, .5, { f: 6500, to: 3000, q: 4, vol: .2, att: .02 }); }, { level: .62 });
def('csDud', 0.3, (c, d, t) => { sfxTone(c, d, t, 95, .22, { to: 52, vol: .6 }); sfxNoise(c, d, t, .1, { f: 260, filter: 'lowpass', vol: .45 }); sfxTone(c, d, t + .1, 180, .16, { to: 120, type: 'triangle', vol: .18 }); }, { level: .48 });
// [/castle]
//
// [longshot] Long Shot: its sounds (names start `ls`)
def('lsTick', 0.05, (c, d, t) => { sfxTone(c, d, t, 860, .035, { to: 700, type: 'triangle', vol: .4, att: .001 }); sfxNoise(c, d, t, .012, { f: 3000, q: 2, vol: .2, att: .001 }); }, { level: .28, vary: true });   // the barrel's ratchet as the aim changes; the fuse; the cannon; a bounce; a trampoline; a powder keg; a sky bomb; a rocket; spikes; the gnome coming to rest; over the finish line
def('lsFuse', 0.4, (c, d, t) => { sfxNoise(c, d, t, .38, { f: 5200, to: 7400, q: 3, vol: .3, att: .03 }); sfxNoise(c, d, t + .05, .3, { f: 2600, q: 6, vol: .12, att: .02 }); }, { level: .26 });
def('lsFire', 0.4, (c, d, t) => { sfxNoise(c, d, t, .08, { f: 1900, to: 420, q: .6, vol: .75, att: .001 }); sfxTone(c, d, t, 190, .3, { to: 52, vol: .9, att: .002 }); sfxNoise(c, d, t + .02, .32, { f: 480, to: 120, q: .7, filter: 'lowpass', vol: .5, att: .004 }); sfxTone(c, d, t + .05, 420, .3, { to: 980, type: 'triangle', vol: .16, att: .03 }); }, { level: .62 });
def('lsBounce', 0.16, (c, d, t) => { sfxTone(c, d, t, 210, .12, { to: 110, type: 'triangle', vol: .6, att: .002 }); sfxNoise(c, d, t, .05, { f: 700, q: 1, filter: 'lowpass', vol: .4, att: .001 }); }, { level: .36, vary: true });
def('lsBoing', 0.36, (c, d, t) => { sfxTone(c, d, t, 180, .12, { to: 420, type: 'triangle', vol: .55, att: .004 }); sfxTone(c, d, t + .1, 420, .24, { to: 300, type: 'triangle', vol: .4, att: .01 }); sfxTone(c, d, t + .1, 843, .2, { to: 610, vol: .14, att: .01 }); }, { level: .46 });
def('lsBoom', 0.6, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 1700, to: 300, q: .5, vol: .8, att: .001 }); sfxTone(c, d, t, 130, .42, { to: 36, vol: .95, att: .003 }); sfxNoise(c, d, t + .02, .52, { f: 520, to: 80, q: .6, filter: 'lowpass', vol: .7, att: .006 }); sfxNoise(c, d, t + .14, .3, { f: 2400, to: 900, q: 1.5, vol: .1, att: .05 }); }, { level: .7 });
def('lsBang', 0.42, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 4200, q: 1, vol: .6, att: .001 }); sfxTone(c, d, t, 260, .3, { to: 70, vol: .8, att: .002 }); sfxNoise(c, d, t + .01, .36, { f: 900, to: 200, q: .7, filter: 'lowpass', vol: .55, att: .004 }); }, { level: .62 });
def('lsRocket', 0.62, (c, d, t) => { sfxNoise(c, d, t, .6, { f: 700, to: 2600, q: 1.2, vol: .5, att: .05 }); sfxTone(c, d, t, 240, .56, { to: 760, type: 'triangle', vol: .22, att: .04 }); }, { level: .46 });
def('lsSpike', 0.34, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 3600, q: 2, vol: .55, att: .001 }); sfxTone(c, d, t, 330, .1, { to: 300, type: 'triangle', vol: .45, att: .001 }); sfxTone(c, d, t + .08, 300, .24, { to: 150, type: 'triangle', vol: .4, att: .01 }); }, { level: .5 });
def('lsStop', 0.2, (c, d, t) => { sfxNoise(c, d, t, .16, { f: 520, to: 260, q: .9, filter: 'lowpass', vol: .5, att: .01 }); sfxTone(c, d, t + .04, 150, .12, { to: 100, type: 'triangle', vol: .3, att: .005 }); }, { level: .32 });
def('lsCheer', 0.7, (c, d, t) => { [523, 659, 784, 1047].forEach((f, k) => sfxTone(c, d, t + k * .09, f, .3, { to: f * 1.01, type: 'triangle', vol: .4 - k * .04, att: .005 })); sfxNoise(c, d, t + .3, .36, { f: 6000, to: 3200, q: 4, vol: .12, att: .03 }); }, { level: .56 });
def('lsMeow', 0.5, (c, d, t) => { sfxTone(c, d, t, 520, .16, { to: 900, type: 'triangle', vol: .5, att: .02 }); sfxTone(c, d, t + .15, 900, .32, { to: 430, type: 'triangle', vol: .5, att: .005 }); sfxTone(c, d, t, 1050, .16, { to: 1810, type: 'triangle', vol: .16, att: .02 }); sfxTone(c, d, t + .15, 1810, .3, { to: 870, type: 'triangle', vol: .16, att: .005 }); }, { level: .4 });   // the cat's yowl as it leaves the barrel
// [/longshot]
//
// [tanks] Tank Duel: its sounds (names start `tn`)
def('tnTick', 0.05, (c, d, t) => { sfxTone(c, d, t, 980, .035, { to: 760, type: 'triangle', vol: .4, att: .001 }); sfxNoise(c, d, t, .012, { f: 3400, q: 2, vol: .2, att: .001 }); }, { level: .28, vary: true });   // the barrel's ratchet as the aim changes; the tracks' rumble a column driven; the breech shutting as Fire is pressed; the gun; the shell's whistle coming down; the blast; a clang on a direct hit; a shell gone off the field
def('tnTrack', 0.15, (c, d, t) => { sfxNoise(c, d, t, .13, { f: 190, to: 120, q: .8, filter: 'lowpass', vol: .7, att: .012 }); sfxTone(c, d, t, 74, .12, { to: 58, type: 'square', vol: .16, att: .01 }); sfxNoise(c, d, t + .03, .025, { f: 1700, q: 3, vol: .1, att: .002 }); sfxNoise(c, d, t + .09, .025, { f: 1500, q: 3, vol: .09, att: .002 }); }, { level: .42, vary: true });
def('tnLoad', 0.14, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 2400, q: 3, vol: .4, att: .001 }); sfxTone(c, d, t, 330, .05, { to: 220, type: 'square', vol: .16, att: .001 }); sfxNoise(c, d, t + .07, .03, { f: 1300, q: 2, vol: .45, att: .001 }); sfxTone(c, d, t + .07, 190, .06, { to: 120, type: 'triangle', vol: .4, att: .001 }); }, { level: .36 });
def('tnFire', 0.34, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 2200, to: 500, q: .6, vol: .7, att: .001 }); sfxTone(c, d, t, 170, .26, { to: 46, vol: .9, att: .002 }); sfxNoise(c, d, t + .02, .28, { f: 420, to: 110, q: .7, filter: 'lowpass', vol: .5, att: .004 }); }, { level: .62 });
def('tnWhistle', 0.52, (c, d, t) => { sfxTone(c, d, t, 1750, .5, { to: 620, vol: .32, att: .09 }); sfxTone(c, d, t, 1765, .5, { to: 640, type: 'triangle', vol: .12, att: .09 }); }, { level: .26 });
def('tnBoom', 0.62, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 1800, to: 300, q: .5, vol: .8, att: .001 }); sfxTone(c, d, t, 120, .45, { to: 34, vol: .95, att: .003 }); sfxNoise(c, d, t + .02, .56, { f: 520, to: 70, q: .6, filter: 'lowpass', vol: .7, att: .006 }); sfxNoise(c, d, t + .16, .3, { f: 2600, to: 900, q: 1.5, vol: .08, att: .05 }); }, { level: .7 });
def('tnHit', 0.4, (c, d, t) => { sfxTone(c, d, t, 520, .32, { to: 492, type: 'triangle', vol: .5, att: .001 }); sfxTone(c, d, t, 1245, .2, { to: 1190, type: 'triangle', vol: .26, att: .001 }); sfxTone(c, d, t, 1870, .12, { vol: .12, att: .001 }); sfxNoise(c, d, t, .03, { f: 3800, q: 1.5, vol: .5, att: .001 }); }, { level: .5 });
def('tnOut', 0.42, (c, d, t) => { sfxNoise(c, d, t, .4, { f: 1500, to: 320, q: 1.4, vol: .4, att: .05 }); sfxTone(c, d, t, 620, .34, { to: 210, vol: .12, att: .04 }); }, { level: .26 });
// [/tanks]
//
// [jigsaw] Puzzle Build: its sounds (names start `jg`)
// A piece scraping out of the pile; pressed flat on the tray (and each piece dropping in at the end); lifted for a drag;
// sliding over the board; the click as it locks in and the little chime after it; the double knock of a piece that does
// not fit; the timer's last three seconds ticking (this phone's own piece alone); the two falling notes of the timer run
// out; the shimmer as the picture comes whole; the click of a quarter turn (Rotate, or someone else's piece turning).
def('jgDraw', 0.24, (c, d, t) => { sfxNoise(c, d, t, .2, { f: 900, to: 2600, q: 1.1, vol: .34, att: .02 }); sfxTone(c, d, t + .12, 420, .09, { to: 620, type: 'triangle', vol: .22 }); }, { level: .34 });
def('jgSet', 0.09, (c, d, t) => { sfxTone(c, d, t, 300, .06, { to: 180, type: 'triangle', vol: .5, att: .001 }); sfxNoise(c, d, t, .02, { f: 1500, q: 1.2, vol: .3, att: .001 }); }, { level: .36, vary: true });
def('jgLift', 0.08, (c, d, t) => { sfxTone(c, d, t, 520, .06, { to: 760, type: 'triangle', vol: .32 }); }, { level: .28 });
def('jgSlide', 0.26, (c, d, t) => sfxNoise(c, d, t, .22, { f: 700, to: 1700, q: .9, vol: .3, att: .05 }), { level: .24 });
def('jgSnap', 0.12, (c, d, t) => { sfxNoise(c, d, t, .018, { f: 3200, q: 2.2, vol: .55, att: .001 }); sfxTone(c, d, t, 230, .09, { to: 150, type: 'triangle', vol: .6, att: .001 }); sfxNoise(c, d, t + .03, .03, { f: 900, q: 1, vol: .22, att: .002 }); }, { level: .5 });
def('jgShine', 0.3, (c, d, t) => { sfxTone(c, d, t, 1320, .12, { type: 'triangle', vol: .32, att: .003 }); sfxTone(c, d, t + .08, 1760, .2, { type: 'sine', vol: .3, att: .003 }); }, { level: .34 });
def('jgNope', 0.24, (c, d, t) => { for (const k of [0, .11]) { sfxTone(c, d, t + k, 190, .08, { to: 130, type: 'triangle', vol: .55, att: .001 }); sfxNoise(c, d, t + k, .025, { f: 700, q: 1, vol: .3, att: .001 }); } }, { level: .42 });
def('jgSlow', 0.4, (c, d, t) => { sfxTone(c, d, t, 440, .16, { to: 392, type: 'triangle', vol: .42 }); sfxTone(c, d, t + .18, 330, .2, { to: 262, type: 'triangle', vol: .42 }); }, { level: .38 });
def('jgTick', 0.06, (c, d, t) => { sfxTone(c, d, t, 880, .04, { type: 'square', vol: .16, att: .001 }); sfxNoise(c, d, t, .012, { f: 2800, q: 3, vol: .3, att: .001 }); }, { level: .28 });
def('jgWhole', 0.7, (c, d, t) => { [523, 659, 784, 1047].forEach((f, k) => sfxTone(c, d, t + k * .07, f, .42 - k * .05, { type: 'triangle', vol: .3, att: .004 })); sfxNoise(c, d, t + .1, .5, { f: 5200, to: 7800, q: 3, vol: .12, att: .1 }); }, { level: .42 });
def('jgTurn', 0.08, (c, d, t) => { sfxNoise(c, d, t, .014, { f: 2600, q: 2.4, vol: .5, att: .001 }); sfxTone(c, d, t, 660, .045, { to: 520, type: 'triangle', vol: .32, att: .001 }); sfxNoise(c, d, t + .028, .012, { f: 1800, q: 2, vol: .28, att: .001 }); }, { level: .3, vary: true });
// [/jigsaw]
//
// [hive] Letter Hive: its sounds (names start `hv`)
// (Go!, a rising pair; a letter dealt into the hive, a light high tick (one a cell, each a little higher); a letter's cell pressed, a soft wooden tock played higher as the word grows; a letter taken back; the outer letters shuffled, a quick rustle; a word accepted, a rising chime; a full-hive word, a climbing flourish with a sparkle; a word refused, a soft low buzz; the time up, a falling pair; a word landing in someone else's list, a pop)
def('hvGo', 0.24, (c, d, t) => { sfxTone(c, d, t, 587, .08, { type: 'triangle', vol: .36 }); sfxTone(c, d, t + .09, 880, .13, { type: 'triangle', vol: .36 }); }, { level: .4 });
def('hvDeal', 0.06, (c, d, t) => { sfxNoise(c, d, t, .01, { f: 3400, q: 2, vol: .14, att: .001 }); sfxTone(c, d, t, 700, .04, { to: 560, type: 'triangle', vol: .3, att: .001 }); }, { level: .28 });
def('hvKey', 0.07, (c, d, t) => { sfxNoise(c, d, t, .012, { f: 2400, q: 2, vol: .22, att: .001 }); sfxTone(c, d, t, 430, .055, { to: 330, type: 'triangle', vol: .42, att: .001 }); }, { level: .36 });
def('hvDel', 0.07, (c, d, t) => sfxTone(c, d, t, 250, .055, { to: 180, type: 'triangle', vol: .38, att: .001 }), { level: .3 });
def('hvShuf', 0.2, (c, d, t) => { [0, .045, .09].forEach((o, i) => sfxNoise(c, d, t + o, .05, { f: 1500 + i * 500, q: 1.4, vol: .28, att: .003 })); }, { level: .34 });
def('hvWord', 0.34, (c, d, t) => { sfxTone(c, d, t, 784, .09, { type: 'triangle', vol: .4, att: .002 }); sfxTone(c, d, t + .07, 1175, .22, { type: 'triangle', vol: .4, att: .002 }); sfxTone(c, d, t + .07, 2350, .12, { vol: .1 }); }, { level: .46 });
def('hvFull', 0.8, (c, d, t) => { [659, 784, 988, 1319].forEach((f, i) => sfxTone(c, d, t + i * .075, f, i === 3 ? .34 : .11, { type: 'triangle', vol: .4, att: .002 })); [2093, 2637, 3136].forEach((f, i) => sfxTone(c, d, t + .34 + i * .07, f, .14, { vol: .16 })); }, { level: .52 });
def('hvNo', 0.16, (c, d, t) => { sfxTone(c, d, t, 170, .13, { to: 120, type: 'sawtooth', vol: .2, att: .004 }); sfxTone(c, d, t, 85, .13, { vol: .3, att: .004 }); }, { level: .32 });
def('hvEnd', 0.34, (c, d, t) => { sfxTone(c, d, t, 660, .11, { type: 'triangle', vol: .36 }); sfxTone(c, d, t + .12, 440, .2, { type: 'triangle', vol: .36 }); }, { level: .4 });
def('hvLand', 0.12, (c, d, t) => { sfxTone(c, d, t, 620, .09, { to: 880, type: 'sine', vol: .42, att: .002 }); sfxNoise(c, d, t, .012, { f: 3000, q: 2, vol: .14, att: .001 }); }, { level: .38 });
// [/hive]
//
// [doors] Door Drop: its sounds (names start `dd`)
// Footsteps on boards to the door; the door's creak (a rising squeal over a wooden knock); a low rumble while the
// runner is in the dark. A dead end: the linked door banging open (a wooden slam with a rattle), the tumble's whistle
// (up and over), the bonk as the runner lands (a comic bump), a nail driven home for each plank. The way down: a
// bright chord as the doorway lights, the trapdoor's clunk as it gives way, the falling whistle, the landing's thump
// a floor below and a rising run after it; the winner's hop on the ground floor.
def('ddStep', 0.08, (c, d, t) => { sfxNoise(c, d, t, .04, { f: 700, q: 1.4, vol: .4, att: .002 }); sfxTone(c, d, t, 160, .05, { to: 110, type: 'triangle', vol: .25 }); }, { level: .3, vary: true });
def('ddCreak', 0.36, (c, d, t) => { sfxTone(c, d, t, 380, .3, { to: 620, type: 'sawtooth', vol: .12, att: .04 }); sfxNoise(c, d, t, .3, { f: 1500, to: 2300, q: 9, vol: .2, att: .05 }); sfxTone(c, d, t, 140, .05, { to: 90, type: 'triangle', vol: .3 }); }, { level: .34 });
def('ddDark', 0.4, (c, d, t) => { sfxNoise(c, d, t, .38, { f: 260, to: 140, filter: 'lowpass', vol: .5, att: .06 }); sfxTone(c, d, t + .05, 70, .3, { to: 55, vol: .3, att: .05 }); }, { level: .32 });
def('ddBang', 0.26, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 900, q: .8, vol: .6, att: .001 }); sfxTone(c, d, t, 210, .16, { to: 80, type: 'triangle', vol: .6, att: .002 }); sfxNoise(c, d, t + .07, .12, { f: 2400, q: 4, vol: .16, att: .01 }); }, { level: .48 });
def('ddTumble', 0.36, (c, d, t) => { sfxTone(c, d, t, 520, .17, { to: 1250, vol: .26, att: .02 }); sfxTone(c, d, t + .17, 1250, .17, { to: 420, vol: .26, att: .01 }); sfxNoise(c, d, t, .3, { f: 1600, to: 3400, q: 1.2, vol: .08, att: .05 }); }, { level: .34 });
def('ddBonk', 0.3, (c, d, t) => { sfxTone(c, d, t, 520, .22, { to: 170, type: 'triangle', vol: .55, att: .002 }); sfxNoise(c, d, t, .04, { f: 1200, q: 1, vol: .35, att: .001 }); }, { level: .46 });
def('ddNail', 0.1, (c, d, t) => { sfxNoise(c, d, t, .025, { f: 3000, q: 1.6, vol: .5, att: .001 }); sfxTone(c, d, t, 330, .07, { to: 210, type: 'square', vol: .22, att: .001 }); sfxTone(c, d, t, 1900, .03, { type: 'triangle', vol: .2, att: .001 }); }, { level: .4, vary: true });
def('ddAha', 0.42, (c, d, t) => { [523, 659, 784].forEach((f, i) => sfxTone(c, d, t + i * .03, f, .34, { type: 'triangle', vol: .3, att: .004 })); sfxTone(c, d, t + .09, 1568, .26, { vol: .16, att: .004 }); sfxNoise(c, d, t, .05, { f: 5200, q: 1.5, vol: .14, att: .002 }); }, { level: .46 });
def('ddHatch', 0.2, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 500, filter: 'lowpass', vol: .6, att: .001 }); sfxTone(c, d, t, 150, .13, { to: 70, type: 'triangle', vol: .55, att: .002 }); sfxTone(c, d, t + .03, 900, .05, { to: 500, type: 'square', vol: .1, att: .002 }); }, { level: .44 });
def('ddFall', 0.55, (c, d, t) => { sfxTone(c, d, t, 1400, .5, { to: 380, vol: .3, att: .03 }); sfxNoise(c, d, t, .45, { f: 1800, to: 600, q: 1.2, vol: .12, att: .1 }); }, { level: .36 });
def('ddLand', 0.22, (c, d, t) => { sfxTone(c, d, t, 120, .2, { to: 60, vol: .7 }); sfxNoise(c, d, t, .08, { f: 400, filter: 'lowpass', vol: .5, att: .002 }); }, { level: .5 });
def('ddRise', 0.44, (c, d, t) => { [392, 523, 659, 784, 1047].forEach((f, i) => sfxTone(c, d, t + i * .055, f, i === 4 ? .2 : .09, { type: 'triangle', vol: .34, att: .003 })); sfxTone(c, d, t + .22, 2093, .2, { vol: .12, att: .004 }); }, { level: .44 });
def('ddHop', 0.16, (c, d, t) => { sfxTone(c, d, t, 430, .12, { to: 960, type: 'triangle', vol: .4, att: .006 }); sfxTone(c, d, t + .01, 860, .08, { to: 1700, vol: .1, att: .006 }); }, { level: .34, vary: true });
// [/doors]
// [hot-potato] Hot Potato: its sounds (names start `hp`)
// The toss: a whoosh over and a soft catch. Each tick on the board: a clock's tick and the fuse's fizz. The explosion:
// a deep boom (a falling thud under a burst of noise) and a rattle of debris after it.
def('hpToss', 0.4, (c, d, t) => { sfxNoise(c, d, t, .26, { f: 900, to: 2600, q: 1.1, vol: .26, att: .04 }); sfxTone(c, d, t + .3, 220, .08, { to: 150, type: 'triangle', vol: .32, att: .002 }); }, { level: .36 });
def('hpTick', 0.28, (c, d, t) => { sfxTone(c, d, t, 1900, .03, { type: 'square', vol: .18, att: .001 }); sfxTone(c, d, t + .13, 1500, .03, { type: 'square', vol: .16, att: .001 }); sfxNoise(c, d, t, .26, { f: 5200, q: 2.2, vol: .08, att: .02 }); }, { level: .3 });
def('hpBoom', 0.9, (c, d, t) => { sfxNoise(c, d, t, .7, { f: 900, to: 120, filter: 'lowpass', vol: .9, att: .003 }); sfxTone(c, d, t, 110, .6, { to: 38, vol: .8, att: .004 }); sfxNoise(c, d, t + .18, .5, { f: 2600, to: 900, q: .9, vol: .18, att: .02 }); }, { level: .62 });
// [/hot-potato]
//
// [hibachi-chef] Hibachi Chef: its sounds (names start `hb`)
// The flick: the spatula's clink on the steel and the bite's whoosh up. A catch: a chomp (a soft pop, then a pleased
// two-note hum). The diner sitting down: a soft seat thump. A miss: a wooden bonk and the bite ticking away.
def('hbFlick', 0.42, (c, d, t) => { sfxTone(c, d, t, 2300, .05, { type: 'square', vol: .16, att: .001 }); sfxTone(c, d, t + .02, 3100, .07, { type: 'triangle', vol: .14, att: .001 }); sfxNoise(c, d, t + .06, .32, { f: 1100, to: 3000, q: 1.2, vol: .22, att: .05 }); }, { level: .34 });
def('hbCatch', 0.42, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 900, filter: 'lowpass', vol: .5, att: .002 }); sfxTone(c, d, t, 260, .07, { to: 150, vol: .45, att: .002 }); sfxTone(c, d, t + .12, 523, .1, { type: 'triangle', vol: .3, att: .01 }); sfxTone(c, d, t + .22, 784, .16, { type: 'triangle', vol: .3, att: .01 }); }, { level: .4 });
def('hbSit', 0.24, (c, d, t) => { sfxTone(c, d, t, 150, .14, { to: 80, vol: .5, att: .004 }); sfxNoise(c, d, t, .1, { f: 500, filter: 'lowpass', vol: .25, att: .004 }); }, { level: .34 });
def('hbBonk', 0.4, (c, d, t) => { sfxTone(c, d, t, 420, .09, { to: 250, type: 'triangle', vol: .5, att: .002 }); sfxNoise(c, d, t, .04, { f: 1600, q: 1.5, vol: .3, att: .001 }); sfxTone(c, d, t + .24, 1300, .03, { type: 'square', vol: .1, att: .001 }); }, { level: .36 });
// [moles] Mole Bonk
def('mlPop', 0.12, (c, d, t) => { sfxTone(c, d, t, 300, .09, { to: 620, type: 'triangle', vol: .34, att: .004 }); sfxNoise(c, d, t, .025, { f: 900, q: 1.2, vol: .14, att: .001 }); }, { level: .32, vary: true });   // a mole pops up: a short rising blip out of the earth
def('mlBonk', 0.3, (c, d, t) => { sfxNoise(c, d, t, .045, { f: 700, filter: 'lowpass', vol: .7, att: .001 }); sfxTone(c, d, t, 210, .08, { to: 110, vol: .6, att: .002 }); sfxTone(c, d, t + .05, 660, .07, { to: 990, type: 'triangle', vol: .3, att: .004 }); sfxTone(c, d, t + .12, 880, .12, { to: 1320, type: 'triangle', vol: .24, att: .004 }); }, { level: .6 });   // one of your own bonked: the mallet's thwack and a springy boing up
def('mlOops', 0.34, (c, d, t) => { sfxNoise(c, d, t, .045, { f: 700, filter: 'lowpass', vol: .6, att: .001 }); sfxTone(c, d, t, 210, .08, { to: 110, vol: .5, att: .002 }); sfxTone(c, d, t + .06, 392, .12, { to: 277, type: 'square', vol: .2, att: .004 }); sfxTone(c, d, t + .18, 277, .14, { to: 185, type: 'square', vol: .2, att: .004 }); }, { level: .5 });   // the other player's bonked: the thwack, then two notes sagging
def('mlWhiff', 0.16, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 1500, q: .8, vol: .22, att: .02 }); sfxTone(c, d, t + .05, 130, .07, { to: 80, vol: .4, att: .003 }); }, { level: .34, vary: true });   // a miss: the swish of the mallet and its thud on the grass
// [reversi] Reversi
def('rvPlace', 0.14, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 1200, filter: 'lowpass', vol: .5, att: .001 }); sfxTone(c, d, t, 240, .09, { to: 150, vol: .5, att: .002 }); }, { level: .5, vary: true });   // a disc set down on the felt: a soft knock
def('rvFlip', 0.1, (c, d, t) => { sfxTone(c, d, t, 720, .05, { to: 980, type: 'triangle', vol: .4, att: .002 }); sfxNoise(c, d, t, .02, { f: 3000, q: 1.5, vol: .16, att: .001 }); }, { level: .4 });   // a disc turning over: a short rising click (played higher down a run)
// [colorwars] Color Wars
def('cwDot', 0.1, (c, d, t) => { sfxTone(c, d, t, 520, .06, { to: 780, type: 'triangle', vol: .42, att: .002 }); sfxNoise(c, d, t, .02, { f: 2400, q: 1.2, vol: .14, att: .001 }); }, { level: .42, vary: true });   // a dot added to a circle: a short rising blip
def('cwBurst', 0.16, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 900, filter: 'lowpass', vol: .6, att: .001 }); sfxTone(c, d, t, 300, .1, { to: 620, type: 'triangle', vol: .45, att: .002 }); }, { level: .5 });   // a circle bursts: a soft pop and a rising note (played higher wave by wave down a chain)
def('cwTake', 0.1, (c, d, t) => { sfxTone(c, d, t, 880, .05, { to: 1320, type: 'triangle', vol: .36, att: .002 }); sfxTone(c, d, t + .04, 1320, .05, { type: 'triangle', vol: .26, att: .002 }); }, { level: .42 });   // a circle taken as the dots land: two bright ticks
// [strail] Stack Trail
def('skPlace', 0.1, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 2200, q: 1.2, vol: .3, att: .001 }); sfxTone(c, d, t, 430, .07, { to: 310, type: 'triangle', vol: .46, att: .001 }); }, { level: .44 });   // a chip set on a stack: a small clack
def('skLift', 0.12, (c, d, t) => { sfxNoise(c, d, t, .06, { f: 1200, to: 2600, q: .9, vol: .2, att: .01 }); sfxTone(c, d, t, 300, .09, { to: 520, type: 'triangle', vol: .3, att: .004 }); }, { level: .36 });   // the stack lifted: a soft rising slide
def('skDrop', 0.09, (c, d, t) => { sfxNoise(c, d, t, .015, { f: 2800, q: 1.3, vol: .3, att: .001 }); sfxTone(c, d, t, 560, .06, { to: 420, type: 'triangle', vol: .44, att: .001 }); }, { level: .42, vary: true });   // a chip left on a spot: a tick (played higher chip by chip down a walk)
def('skLine', 0.36, (c, d, t) => { [660, 880, 1320].forEach((f, i) => sfxTone(c, d, t + i * .08, f, .16, { type: 'triangle', vol: .4, att: .004 })); }, { level: .5 });   // the tops line up: three rising notes
// [psoccer] Pool Soccer
def('psFlick', 0.12, (c, d, t) => { sfxNoise(c, d, t, .04, { f: 1500, to: 3200, q: 1.1, vol: .32, att: .003 }); sfxTone(c, d, t, 260, .07, { to: 420, type: 'triangle', vol: .34, att: .002 }); }, { level: .42 });   // a disc flicked: a short snap and a rising knock (higher for more power)
def('psKick', 0.14, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 700, filter: 'lowpass', vol: .6, att: .001 }); sfxTone(c, d, t, 210, .1, { to: 110, vol: .6, att: .002 }); }, { level: .52, vary: true });   // a disc meets the ball: a leathery thump (higher for a harder one)
def('psClack', 0.1, (c, d, t) => { sfxNoise(c, d, t, .018, { f: 2600, q: 1.3, vol: .5, att: .001 }); sfxTone(c, d, t, 640, .06, { to: 460, type: 'triangle', vol: .45, att: .001 }); }, { level: .46, vary: true });   // two discs meet: a hard plastic clack
def('psWall', 0.1, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 500, filter: 'lowpass', vol: .5, att: .001 }); sfxTone(c, d, t, 150, .07, { to: 100, vol: .42, att: .002 }); }, { level: .4, vary: true });   // off a wall: a dull knock
def('psPost', 0.22, (c, d, t) => { sfxTone(c, d, t, 1180, .2, { type: 'triangle', vol: .4, att: .001 }); sfxTone(c, d, t, 1770, .12, { type: 'sine', vol: .2, att: .001 }); }, { level: .42 });   // the ball off a goalpost: a ringing ping
def('psNet', 0.3, (c, d, t) => { sfxNoise(c, d, t, .26, { f: 1600, to: 500, q: .7, vol: .5, att: .01 }); sfxTone(c, d, t, 180, .12, { to: 90, vol: .3, att: .004 }); }, { level: .5 });   // the ball into the net: a soft swish
def('psWhistle', 0.6, (c, d, t) => { for (const [dt, len] of [[0, .16], [.22, .34]]) { sfxTone(c, d, t + dt, 2350, len, { type: 'square', vol: .16, att: .008 }); sfxTone(c, d, t + dt, 2420, len, { type: 'sine', vol: .22, att: .008 }); sfxNoise(c, d, t + dt, len, { f: 2400, q: 6, vol: .2, att: .01 }); } }, { level: .4 });   // the referee's whistle: a short blast and a long one
// [blox] Blocks
def('bxPlace', 0.14, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 900, filter: 'lowpass', vol: .55, att: .001 }); sfxTone(c, d, t, 200, .09, { to: 120, vol: .55, att: .002 }); sfxTone(c, d, t + .02, 520, .04, { type: 'triangle', vol: .18, att: .002 }); }, { level: .5, vary: true });   // a shape set down on the board: a short wooden clack
def('bxClear', 0.3, (c, d, t) => { sfxNoise(c, d, t, .2, { f: 2400, q: 1.2, vol: .22, att: .03 }); sfxTone(c, d, t, 440, .2, { to: 1100, type: 'triangle', vol: .36, att: .01 }); sfxTone(c, d, t + .12, 1320, .12, { type: 'triangle', vol: .22, att: .004 }); }, { level: .5 });   // a full line swept away: a rising sweep with a bright note at its end (higher for each more)
// [mpaint] Maze Paint
def('mpRoll', 0.3, (c, d, t) => { sfxNoise(c, d, t, .28, { f: 240, to: 520, filter: 'lowpass', q: .8, vol: .5, att: .03 }); sfxTone(c, d, t, 90, .26, { to: 140, type: 'triangle', vol: .22, att: .03 }); }, { level: .4, vary: true });   // the paint ball rolling: a low soft rumble, rising (played faster for a short roll)
def('mpTick', 0.07, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 1900, q: 1.4, vol: .3, att: .002 }); sfxTone(c, d, t, 620, .06, { to: 760, type: 'triangle', vol: .34, att: .003 }); }, { level: .38, vary: true });   // a cell taking paint: a small wet tick (higher for each more in the roll)
def('mpThunk', 0.16, (c, d, t) => { sfxNoise(c, d, t, .04, { f: 700, filter: 'lowpass', vol: .5, att: .001 }); sfxTone(c, d, t, 170, .13, { to: 80, vol: .6, att: .002 }); }, { level: .5, vary: true });   // the ball stopped by a wall: a soft rubbery thunk
def('mpBonk', 0.1, (c, d, t) => { sfxTone(c, d, t, 210, .08, { to: 150, type: 'triangle', vol: .4, att: .002 }); sfxNoise(c, d, t, .02, { f: 500, filter: 'lowpass', vol: .25, att: .001 }); }, { level: .34 });   // a roll straight into a wall: a dull knock, no move
// [paintball] Paintball
def('pbShot', 0.14, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 1800, q: .9, vol: .5, att: .001 }); sfxTone(c, d, t, 520, .08, { to: 180, vol: .45, att: .002 }); }, { level: .5, vary: true });   // the marker fires: a hollow pop of air
def('pbSplat', 0.2, (c, d, t) => { sfxNoise(c, d, t, .11, { f: 650, filter: 'lowpass', vol: .7, att: .002 }); sfxTone(c, d, t, 170, .09, { to: 90, vol: .4, att: .002 }); }, { level: .5, vary: true });   // paint on wood: a wet slap
def('pbHit', 0.36, (c, d, t) => { sfxTone(c, d, t, 660, .09, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .09, 880, .09, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .18, 1320, .16, { type: 'triangle', vol: .34, att: .004 }); }, { level: .5 });   // a hit: three notes up
def('pbMiss', 0.2, (c, d, t) => { sfxTone(c, d, t, 300, .1, { to: 210, type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .1, 210, .09, { to: 160, type: 'triangle', vol: .3, att: .004 }); }, { level: .4 });   // a miss: two notes sagging
def('pbFall', 0.3, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 900, q: 1.2, vol: .5, att: .001 }); sfxTone(c, d, t, 210, .07, { to: 120, type: 'triangle', vol: .45, att: .002 }); sfxNoise(c, d, t + .11, .06, { f: 600, q: 1, vol: .45, att: .001 }); sfxTone(c, d, t + .11, 150, .09, { to: 80, type: 'triangle', vol: .4, att: .002 }); }, { level: .5, vary: true });   // a cover knocked down: its planks clatter over, two knocks
def('pbUp', 0.26, (c, d, t) => { for (let k = 0; k < 3; k++) { sfxNoise(c, d, t + k * .07, .03, { f: 1100 + k * 250, q: 1.4, vol: .4, att: .001 }); sfxTone(c, d, t + k * .07, 240 + k * 70, .05, { type: 'triangle', vol: .34, att: .002 }); } }, { level: .45 });   // a hit player's covers go back up: three quick knocks, rising
// [timeline] History Line
def('tlRight', 0.3, (c, d, t) => { sfxTone(c, d, t, 784, .1, { type: 'triangle', vol: .42, att: .004 }); sfxTone(c, d, t + .1, 1175, .18, { type: 'triangle', vol: .4, att: .004 }); }, { level: .5 });   // an event in its right place: two notes up
def('tlWrong', 0.3, (c, d, t) => { sfxTone(c, d, t, 233, .13, { to: 196, type: 'square', vol: .24, att: .004 }); sfxTone(c, d, t + .13, 175, .15, { to: 147, type: 'square', vol: .24, att: .004 }); }, { level: .42 });   // an event in the wrong place: two low notes down
// [roadhop] Road Hop
def('rhHop', 0.09, (c, d, t) => sfxTone(c, d, t, 430, .06, { to: 640, type: 'triangle', vol: .36, att: .003 }), { level: .36, vary: true });   // a hop: a short rising blip
def('rhPick', 0.22, (c, d, t) => { sfxTone(c, d, t, 880, .07, { type: 'triangle', vol: .4, att: .003 }); sfxTone(c, d, t + .07, 1320, .12, { type: 'triangle', vol: .36, att: .003 }); }, { level: .5 });   // one of your tokens picked up: two bright notes (higher for each one carried)
def('rhCrash', 0.34, (c, d, t) => { sfxNoise(c, d, t, .16, { f: 500, filter: 'lowpass', vol: .8, att: .001 }); sfxTone(c, d, t, 160, .14, { to: 60, vol: .6, att: .002 }); sfxTone(c, d, t + .05, 620, .1, { to: 420, type: 'square', vol: .16, att: .004 }); }, { level: .6 });   // under a car: a thump, a crunch and a short horn
def('rhHome', 0.4, (c, d, t) => { sfxTone(c, d, t, 660, .09, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .09, 880, .09, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .18, 1320, .18, { type: 'triangle', vol: .36, att: .004 }); }, { level: .55 });   // the far kerb: three notes up
// [eye] The judge-by-eye games (ui/eye.js; the answers borrow Stop Watch's chimes)
def('eyTick', 0.05, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 2100, q: 2, vol: .4, att: .001 }); sfxTone(c, d, t, 720, .03, { type: 'triangle', vol: .25, att: .001 }); }, { level: .26 });   // the guess moved a notch
def('eyBoom', 0.4, (c, d, t) => { sfxNoise(c, d, t, .22, { f: 900, to: 260, q: .6, vol: .8, att: .001 }); sfxTone(c, d, t, 240, .2, { to: 90, vol: .6, att: .002 }); sfxTone(c, d, t + .05, 620, .26, { to: 1300, type: 'triangle', vol: .14 }); }, { level: .55 });   // the cannon
def('eyBounce', 0.45, (c, d, t) => { [330, 440, 590].forEach((f, i) => sfxTone(c, d, t + i * .1, f, .16, { to: f * 1.5, type: 'triangle', vol: .42 - i * .08, att: .004 })); }, { level: .45 });   // into the net
def('eyThump', 0.3, (c, d, t) => { sfxNoise(c, d, t, .12, { f: 700, to: 300, q: .7, vol: .7, att: .001 }); sfxTone(c, d, t, 260, .18, { to: 120, type: 'triangle', vol: .5, att: .002 }); }, { level: .45 });   // down on the ground, off the tray
def('eyCreak', 0.3, (c, d, t) => { sfxTone(c, d, t, 300, .26, { to: 520, type: 'triangle', vol: .34, att: .03 }); sfxNoise(c, d, t, .22, { f: 900, to: 1700, q: 3, vol: .18, att: .04 }); }, { level: .32 });   // jaws, a box or a curtain opening
def('eySnap', 0.22, (c, d, t) => { sfxNoise(c, d, t, .04, { f: 1700, q: 1, vol: .8, att: .0005 }); sfxTone(c, d, t, 420, .1, { to: 210, type: 'triangle', vol: .5, att: .001 }); }, { level: .5 });   // shut again
def('eyCheer', 0.9, (c, d, t) => { sfxNoise(c, d, t, .85, { f: 1500, to: 1100, q: .5, vol: .3, att: .12 }); [523, 659, 784].forEach((f, i) => sfxTone(c, d, t + i * .09, f, .3, { type: 'triangle', vol: .2 })); }, { level: .4 });   // the crowd
def('eyRoll', 0.6, (c, d, t) => { sfxNoise(c, d, t, .56, { f: 600, to: 1500, q: .9, vol: .4, att: .06 }); for (let i = 0; i < 7; i++) sfxNoise(c, d, t + i * .075, .015, { f: 2200, q: 2, vol: .3, att: .001 }); }, { level: .36 });   // wheels up the ramp
def('eySaw', 0.9, (c, d, t) => { for (let i = 0; i < 6; i++) sfxNoise(c, d, t + i * .145, .12, { f: i % 2 ? 1300 : 1900, to: i % 2 ? 1900 : 1200, q: 1.6, vol: .5, att: .02 }); }, { level: .4 });   // back and forth through the log
def('eyTile', 0.08, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 1500, q: 1.2, vol: .5, att: .0005 }); sfxTone(c, d, t, 560, .05, { to: 420, type: 'triangle', vol: .34, att: .001 }); }, { level: .3 });   // a tile laid
def('eyDrum', 0.24, (c, d, t) => { sfxNoise(c, d, t, .13, { f: 1800, q: .6, vol: .55, att: .0008 }); sfxTone(c, d, t, 230, .12, { to: 160, type: 'triangle', vol: .6, att: .001 }); }, { level: .5 });   // the snare
def('eyDrop', 0.4, (c, d, t) => { [0, .09, .16, .21].forEach((x, i) => { sfxTone(c, d, t + x, 900 + i * 130, .06, { to: 700, type: 'triangle', vol: .4 - i * .08, att: .001 }); }); }, { level: .36 });   // two sticks on the ground
def('eyHorn', 0.26, (c, d, t) => { sfxTone(c, d, t, 392, .22, { type: 'triangle', vol: .5, att: .012 }); sfxTone(c, d, t, 784, .18, { type: 'triangle', vol: .2, att: .012 }); sfxNoise(c, d, t, .04, { f: 1300, q: .8, vol: .3, att: .001 }); }, { level: .42 });   // the band's horn, a note a tap
def('eyBird', 0.62, (c, d, t) => { sfxTone(c, d, t, 523, .58, { type: 'triangle', vol: .5, att: .02 }); sfxTone(c, d, t, 1046, .5, { vol: .14, att: .02 }); }, { level: .45 });   // a bird's note, a plain held one so its pitch is easy to hear (the view's rate sets it: the C at 1)
// [/eye]
// [chase] Chase Around: the card put down, a footfall, a stumble, the catch and the cage.
def('chsPlay', 0.12, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 1900, to: 900, q: .8, vol: .5, att: .001 }); sfxTone(c, d, t + .02, 330, .06, { type: 'triangle', to: 250, vol: .3 }); }, { level: .4, vary: true });
def('chsStep', 0.09, (c, d, t) => { sfxTone(c, d, t, 440, .07, { type: 'triangle', to: 620, vol: .4, att: .002 }); sfxNoise(c, d, t, .025, { f: 1500, q: .8, vol: .25, att: .001 }); }, { level: .35 });
def('chsTrip', 0.36, (c, d, t) => { sfxTone(c, d, t, 520, .12, { type: 'triangle', to: 380, vol: .35 }); sfxTone(c, d, t + .15, 400, .18, { type: 'triangle', to: 270, vol: .35 }); }, { level: .4 });
def('chsCatch', 0.5, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 1300, to: 500, q: .6, vol: .7, att: .001 }); sfxTone(c, d, t, 300, .12, { type: 'triangle', to: 190, vol: .5, att: .001 }); [660, 880, 1320].forEach((f, i) => sfxTone(c, d, t + .1 + i * .08, f, .16, { type: 'triangle', vol: .34 })); }, { level: .6 });
def('chsCage', 0.55, (c, d, t) => { sfxNoise(c, d, t, .06, { f: 2200, q: 1.2, vol: .6, att: .001 }); [310, 742, 1187, 1730].forEach((f, i) => sfxTone(c, d, t, f, .45 - i * .07, { type: 'triangle', vol: .32 - i * .05, att: .001 })); }, { level: .6 });
// [rollfour] Roll Four: a piece set on its number, a piece bumping another off.
def('r4Put', 0.11, (c, d, t) => { sfxTone(c, d, t, 420, .08, { to: 260, type: 'triangle', vol: .5, att: .001 }); sfxNoise(c, d, t, .02, { f: 1700, q: 1.2, vol: .28, att: .001 }); }, { level: .42, vary: true });
def('r4Bump', 0.26, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 2300, q: 1.2, vol: .5, att: .001 }); sfxTone(c, d, t, 520, .08, { to: 300, type: 'triangle', vol: .5, att: .001 }); sfxTone(c, d, t + .08, 700, .14, { to: 1100, type: 'triangle', vol: .3, att: .004 }); }, { level: .5 });
// [thinice] Thin Ice: a tile picked to step to, a tile marked, the penguin's slide, a tile cracking, sinking, a penguin trapped.
def('iceStep', 0.07, (c, d, t) => { sfxTone(c, d, t, 760, .05, { to: 980, type: 'triangle', vol: .34 }); }, { level: .34, vary: true });
def('iceMark', 0.08, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 3200, q: 2, vol: .4, att: .001 }); sfxTone(c, d, t, 1300, .04, { to: 900, type: 'triangle', vol: .22 }); }, { level: .34, vary: true });
def('iceSlide', 0.24, (c, d, t) => { sfxNoise(c, d, t, .22, { f: 2600, to: 1200, q: .8, vol: .34, att: .03 }); }, { level: .36 });
def('iceCrack', 0.2, (c, d, t) => { for (let i = 0; i < 3; i++) sfxNoise(c, d, t + i * .045, .03, { f: 3400 - i * 500, q: 2.2, vol: .5, att: .001 }); sfxTone(c, d, t, 1500, .06, { to: 700, type: 'triangle', vol: .2 }); }, { level: .46 });
def('iceSplash', 0.4, (c, d, t) => { sfxNoise(c, d, t, .32, { f: 1700, to: 420, q: .6, filter: 'lowpass', vol: .5, att: .01 }); sfxTone(c, d, t, 300, .14, { to: 160, type: 'triangle', vol: .26 }); }, { level: .46 });
def('iceTrap', 0.45, (c, d, t) => { [392, 494, 587, 784].forEach((f, i) => sfxTone(c, d, t + i * .07, f, .18, { type: 'triangle', vol: .34 })); }, { level: .56 });
// [plank] Tippy Plank: a thing picked, a crate landing, a balloon tied on, the plank's creak, the tip-over.
def('tpkPick', 0.07, (c, d, t) => { sfxTone(c, d, t, 640, .05, { to: 860, type: 'triangle', vol: .34 }); }, { level: .34, vary: true });
def('tpkCrate', 0.16, (c, d, t) => { sfxTone(c, d, t, 260, .12, { to: 150, type: 'triangle', vol: .55, att: .001 }); sfxNoise(c, d, t, .03, { f: 1100, q: 1, vol: .34, att: .001 }); }, { level: .46, vary: true });
def('tpkBalloon', 0.2, (c, d, t) => { sfxTone(c, d, t, 520, .16, { to: 900, type: 'sine', vol: .3, att: .01 }); sfxNoise(c, d, t + .02, .05, { f: 2800, q: 3, vol: .16, att: .01 }); }, { level: .4, vary: true });
def('tpkCreak', 0.34, (c, d, t) => { sfxTone(c, d, t, 330, .3, { to: 250, type: 'triangle', vol: .26, att: .03 }); sfxNoise(c, d, t, .26, { f: 900, to: 600, q: 6, vol: .2, att: .03 }); }, { level: .36 });
def('tpkTip', 0.5, (c, d, t) => { sfxTone(c, d, t, 300, .2, { to: 120, type: 'triangle', vol: .55, att: .002 }); sfxNoise(c, d, t + .16, .12, { f: 700, q: .8, vol: .5, att: .001 }); [523, 659, 784].forEach((f, i) => sfxTone(c, d, t + .22 + i * .07, f, .16, { type: 'triangle', vol: .3 })); }, { level: .58 });
// [pipes] Water Works: the pipe turned in hand, a pipe laid, water running on a cell, a garden in flower.
def('wwpTurn', 0.07, (c, d, t) => { sfxNoise(c, d, t, .025, { f: 2400, q: 2.4, vol: .4, att: .001 }); sfxTone(c, d, t, 900, .04, { to: 700, type: 'triangle', vol: .2 }); }, { level: .34, vary: true });
def('wwpLay', 0.14, (c, d, t) => { sfxTone(c, d, t, 480, .1, { to: 300, type: 'triangle', vol: .5, att: .001 }); sfxNoise(c, d, t, .03, { f: 2000, q: 1.6, vol: .34, att: .001 }); sfxTone(c, d, t + .01, 1900, .05, { type: 'sine', vol: .14 }); }, { level: .44, vary: true });
def('wwpFlow', 0.16, (c, d, t) => { sfxTone(c, d, t, 420, .07, { to: 640, type: 'sine', vol: .3, att: .01 }); sfxTone(c, d, t + .06, 560, .08, { to: 820, type: 'sine', vol: .26, att: .01 }); sfxNoise(c, d, t, .12, { f: 1400, q: 1.2, vol: .12, att: .02 }); }, { level: .36 });
def('wwpBloom', 0.5, (c, d, t) => { [659, 784, 988, 1319].forEach((f, i) => sfxTone(c, d, t + i * .08, f, .2, { type: 'triangle', vol: .32 })); }, { level: .56 });
// [ringking] [knockout] the sliding-disc tables: a disc flicked, two discs meeting, a disc off the edge (the flicker's own; the other player's), a disc off the rail, a stone counted in the ring.
def('sldFlick', 0.14, (c, d, t) => { sfxNoise(c, d, t, .11, { f: 1300, to: 2800, q: 1, vol: .32, att: .004 }); sfxTone(c, d, t, 240, .07, { to: 380, type: 'triangle', vol: .3, att: .002 }); }, { level: .42 });
def('sldClack', 0.1, (c, d, t) => { sfxNoise(c, d, t, .018, { f: 2300, q: 1.3, vol: .5, att: .001 }); sfxTone(c, d, t, 560, .07, { to: 400, type: 'triangle', vol: .46, att: .001 }); }, { level: .46, vary: true });
def('sldRail', 0.1, (c, d, t) => { sfxTone(c, d, t, 340, .08, { to: 240, type: 'triangle', vol: .44, att: .001 }); sfxNoise(c, d, t, .02, { f: 1200, q: 1, vol: .24, att: .001 }); }, { level: .4, vary: true });
def('sldOff', 0.3, (c, d, t) => { sfxTone(c, d, t, 520, .26, { to: 170, type: 'triangle', vol: .4, att: .004 }); }, { level: .44 });
def('sldOut', 0.36, (c, d, t) => { sfxTone(c, d, t, 620, .14, { to: 300, type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .12, 784, .12, { type: 'triangle', vol: .32 }); sfxTone(c, d, t + .2, 1047, .14, { type: 'triangle', vol: .3 }); }, { level: .54 });
def('sldIn', 0.3, (c, d, t) => { sfxTone(c, d, t, 784, .12, { type: 'triangle', vol: .36 }); sfxTone(c, d, t + .09, 1047, .18, { type: 'triangle', vol: .34 }); }, { level: .52 });
// [abctac] ABC Tac Toe: the bag shaken, a tile out of it, the tile turned over to its letter.
def('abcShake', 0.34, (c, d, t) => { for (let i = 0; i < 6; i++) { sfxNoise(c, d, t + i * .052, .03, { f: 1500 + (i % 2) * 600, q: 1.6, vol: .42, att: .001 }); sfxTone(c, d, t + i * .052, 520 + (i % 3) * 90, .03, { to: 420, type: 'triangle', vol: .22, att: .001 }); } }, { level: .36 });
def('abcOut', 0.16, (c, d, t) => { sfxNoise(c, d, t, .13, { f: 900, to: 1900, q: 1, vol: .3, att: .03 }); }, { level: .3 });
def('abcTurn', 0.24, (c, d, t) => { sfxNoise(c, d, t, .02, { f: 1900, q: 1.3, vol: .4, att: .001 }); sfxTone(c, d, t, 523, .09, { type: 'triangle', vol: .42, att: .002 }); sfxTone(c, d, t + .07, 784, .15, { type: 'triangle', vol: .38, att: .003 }); }, { level: .46 });
// [topcup] Top Cup: a cup picked up, a cup set down on the tray, a cup coming down over another, a cup lifted off its spot.
def('tcuPick', 0.07, (c, d, t) => { sfxTone(c, d, t, 700, .05, { to: 900, type: 'triangle', vol: .34 }); }, { level: .34, vary: true });
def('tcuPut', 0.12, (c, d, t) => { sfxTone(c, d, t, 360, .09, { to: 210, type: 'triangle', vol: .5 }); sfxNoise(c, d, t, .02, { f: 1500, q: 1.2, vol: .26, att: .001 }); }, { level: .42, vary: true });
def('tcuCover', 0.2, (c, d, t) => { sfxTone(c, d, t, 520, .06, { to: 330, type: 'triangle', vol: .46 }); sfxTone(c, d, t + .05, 250, .13, { to: 190, type: 'sine', vol: .4, att: .004 }); sfxNoise(c, d, t, .024, { f: 2100, q: 1.3, vol: .3, att: .001 }); }, { level: .46 });
def('tcuLift', 0.14, (c, d, t) => { sfxNoise(c, d, t, .11, { f: 1300, q: .9, vol: .22, att: .03 }); sfxTone(c, d, t, 300, .1, { to: 480, type: 'triangle', vol: .2, att: .02 }); }, { level: .3 });
// [squads] Squad Up: the call to march, a soldier's boots, a fort's count turning over, its gate dropping.
def('sqHorn', 0.3, (c, d, t) => { sfxTone(c, d, t, 392, .09, { type: 'triangle', vol: .4, att: .01 }); sfxTone(c, d, t + .1, 523, .17, { type: 'triangle', vol: .42, att: .01 }); }, { level: .4 });
def('sqStep', 0.1, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 800, q: .9, vol: .5, att: .001 }); sfxTone(c, d, t, 260, .06, { to: 170, type: 'triangle', vol: .45, att: .002 }); }, { level: .4, vary: true });
def('sqCount', 0.12, (c, d, t) => { sfxNoise(c, d, t, .015, { f: 2600, q: 1.5, vol: .3, att: .001 }); sfxTone(c, d, t, 587, .1, { type: 'triangle', vol: .42, att: .002 }); }, { level: .4 });
def('sqGate', 0.42, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 900, q: .8, vol: .6, att: .001 }); sfxTone(c, d, t, 294, .12, { to: 196, type: 'triangle', vol: .55, att: .002 }); [784, 1175].forEach((f, i) => sfxTone(c, d, t + .12 + i * .08, f, .16, { type: 'triangle', vol: .32, att: .003 })); }, { level: .6 });
// [beams] Beam Down: the saucer's hum, the wheel's tick and stop, the beam, an alien landing, a dot filling in, a planet won.
def('bmHover', 0.5, (c, d, t) => { sfxTone(c, d, t, 330, .24, { to: 440, vol: .3, att: .06 }); sfxTone(c, d, t + .22, 440, .26, { to: 350, vol: .3, att: .04 }); }, { level: .3 });
def('bmTick', 0.05, (c, d, t) => { sfxTone(c, d, t, 1050, .035, { to: 820, type: 'triangle', vol: .36, att: .001 }); }, { level: .3 });
def('bmStop', 0.24, (c, d, t) => { sfxTone(c, d, t, 659, .1, { type: 'triangle', vol: .42, att: .002 }); sfxTone(c, d, t + .07, 988, .15, { type: 'triangle', vol: .36, att: .003 }); }, { level: .5 });
def('bmBeam', 0.4, (c, d, t) => { sfxTone(c, d, t, 1320, .36, { to: 440, vol: .3, att: .04 }); sfxTone(c, d, t, 1330, .36, { to: 452, type: 'triangle', vol: .2, att: .04 }); }, { level: .36 });
def('bmPlop', 0.13, (c, d, t) => { sfxTone(c, d, t, 240, .09, { to: 560, vol: .5, att: .003 }); sfxNoise(c, d, t, .02, { f: 900, vol: .25, att: .001 }); }, { level: .42 });
def('bmBlip', 0.12, (c, d, t) => { sfxTone(c, d, t, 784, .1, { vol: .4, att: .002 }); }, { level: .36 });
def('bmShield', 0.5, (c, d, t) => { sfxTone(c, d, t, 294, .3, { to: 880, type: 'triangle', vol: .42, att: .02 }); [880, 1320].forEach((f, i) => sfxTone(c, d, t + .24 + i * .06, f, .2, { type: 'triangle', vol: .3, att: .004 })); }, { level: .6 });
// [geopin] Drop a Pin: the draft pin stood on the map, a pin landing, and a guess that was off (played higher the nearer it was).
def('gpnPin', 0.1, (c, d, t) => { sfxTone(c, d, t, 620, .06, { type: 'triangle', to: 880, vol: .4, att: .002 }); sfxNoise(c, d, t, .02, { f: 2600, q: 1, vol: .3, att: .001 }); }, { level: .35 });
def('gpnDrop', 0.18, (c, d, t) => { sfxNoise(c, d, t, .04, { f: 900, q: .8, vol: .7, att: .001 }); sfxTone(c, d, t, 340, .13, { type: 'triangle', to: 210, vol: .5, att: .001 }); }, { level: .5 });
def('gpnFar', 0.34, (c, d, t) => { sfxTone(c, d, t, 494, .13, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .13, 392, .2, { type: 'triangle', to: 370, vol: .4, att: .004 }); }, { level: .45 });
// [gumball] Gumball Guess
def('gumCoin', 0.2, (c, d, t) => { sfxNoise(c, d, t, .012, { f: 6000, q: 2, vol: .3, att: .001 }); sfxTone(c, d, t, 3100, .1, { vol: .32 }); sfxTone(c, d, t + .07, 2350, .12, { vol: .26 }); sfxNoise(c, d, t + .09, .04, { f: 900, filter: 'lowpass', vol: .3, att: .002 }); }, { level: .42, vary: true });   // the quarter into the slot: a clink, then it drops inside
def('gumCrank', 0.58, (c, d, t) => { for (let i = 0; i < 9; i++) { sfxNoise(c, d, t + i * .062, .028, { f: 1900 + (i % 2) * 500, q: 3, vol: .42, att: .001 }); sfxTone(c, d, t + i * .062, 240 + i * 9, .03, { type: 'square', vol: .08, att: .001 }); } }, { level: .4 });   // the crank: a ratchet's clicks through one turn
def('gumRoll', 0.52, (c, d, t) => { sfxNoise(c, d, t, .5, { f: 420, to: 900, q: 2.2, vol: .34, att: .04 }); for (let i = 0; i < 5; i++) sfxTone(c, d, t + .05 + i * .09, 300 + i * 30, .04, { type: 'triangle', vol: .12, att: .004 }); }, { level: .36 });   // the gumball rolling down the chute: a hollow rumble, rising
def('gumKnock', 0.12, (c, d, t) => { sfxTone(c, d, t, 520, .09, { to: 360, type: 'triangle', vol: .4, att: .002 }); sfxNoise(c, d, t, .03, { f: 2400, q: 1.5, vol: .2, att: .001 }); }, { level: .4, vary: true });   // it stops against the tray's lip
def('gumCheer', 0.34, (c, d, t) => { sfxTone(c, d, t, 660, .09, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .08, 880, .09, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .16, 1320, .17, { type: 'triangle', vol: .38, att: .004 }); }, { level: .52 });   // a right guess: three quick notes up (the kid's cheer)
def('gumChew', 0.6, (c, d, t) => { for (let i = 0; i < 3; i++) { sfxNoise(c, d, t + i * .2, .09, { f: 700, to: 380, filter: 'lowpass', vol: .36, att: .015 }); sfxTone(c, d, t + i * .2, 210, .08, { to: 150, vol: .16, att: .01 }); } }, { level: .3 });   // chewing: three soft squashes
def('gumBlow', 0.72, (c, d, t) => { sfxTone(c, d, t, 260, .7, { to: 620, vol: .3, att: .08 }); sfxNoise(c, d, t, .7, { f: 800, to: 1800, q: .8, vol: .1, att: .1 }); }, { level: .3 });   // the bubble swelling: a slow rising hum with breath in it
def('gumPop', 0.14, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 2600, q: .7, vol: .6, att: .001 }); sfxTone(c, d, t, 880, .1, { to: 300, vol: .34, att: .001 }); }, { level: .55 });   // the bubble's pop
def('gumShrug', 0.32, (c, d, t) => { sfxTone(c, d, t, 392, .14, { type: 'triangle', vol: .36, att: .006 }); sfxTone(c, d, t + .13, 311, .19, { type: 'triangle', vol: .34, att: .006 }); }, { level: .38 });   // a wrong guess: two notes down, mild
// [paintmix] Paint Mix
def('pmSquirt', 0.12, (c, d, t) => { sfxNoise(c, d, t, .07, { f: 900, to: 2400, q: 1.4, vol: .34, att: .004 }); sfxTone(c, d, t + .01, 300, .08, { to: 170, vol: .3, att: .004 }); }, { level: .4, vary: true });   // a squirt of paint into the bowl: a short wet squelch (played higher down a recipe)
def('pmSwirl', 0.76, (c, d, t) => { for (let i = 0; i < 4; i++) sfxNoise(c, d, t + i * .18, .2, { f: 500 + i * 160, to: 1500 + i * 220, q: 1.1, vol: .22 + i * .03, att: .05 }); sfxTone(c, d, t + .5, 520, .24, { to: 880, type: 'triangle', vol: .16, att: .03 }); }, { level: .4 });   // the paints stirred into one color: four turns of a wet swish, a soft note rising as the color comes
// [hippo] Hippo Gobble
def('hpChomp', 0.24, (c, d, t) => { sfxNoise(c, d, t, .04, { f: 800, filter: 'lowpass', vol: .55, att: .002 }); sfxTone(c, d, t, 300, .07, { to: 140, vol: .55, att: .002 }); sfxTone(c, d, t + .08, 520, .06, { to: 760, type: 'triangle', vol: .3, att: .004 }); sfxNoise(c, d, t + .09, .1, { f: 2600, q: .9, vol: .16, att: .01 }); }, { level: .5 });   // a ball eaten: the jaws' clop, a gulp up and the splash (higher for each one eaten in the round)
def('hpYuck', 0.42, (c, d, t) => { sfxTone(c, d, t, 330, .14, { to: 190, type: 'sawtooth', vol: .34, att: .005 }); sfxTone(c, d, t + .15, 220, .22, { to: 110, type: 'sawtooth', vol: .34, att: .005 }); sfxNoise(c, d, t, .06, { f: 600, filter: 'lowpass', vol: .4, att: .002 }); }, { level: .5 });   // the other color bitten: a sour two-note "bleh" down
def('hpSpit', 0.2, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 1400, to: 3200, q: 1.1, vol: .4, att: .004 }); sfxTone(c, d, t + .03, 480, .12, { to: 880, type: 'triangle', vol: .3, att: .004 }); }, { level: .42 });   // a ball spat back into the pond: a "ptoo" and a plip
def('hpClear', 0.6, (c, d, t) => { [523, 659, 784, 1047].forEach((f, i) => sfxTone(c, d, t + i * .085, f, .12, { type: 'triangle', vol: .36, att: .004 })); sfxTone(c, d, t + .38, 150, .2, { to: 90, vol: .4, att: .01 }); }, { level: .55 });   // every ball eaten: four notes up and a contented low burp
def('hpLunge', 0.16, (c, d, t) => { sfxNoise(c, d, t, .12, { f: 500, to: 2400, q: .8, vol: .34, att: .004 }); sfxTone(c, d, t, 170, .1, { to: 320, type: 'triangle', vol: .22, att: .004 }); }, { level: .4 });   // the lunge: the head shooting out, a rising whoosh
def('hpSnap', 0.14, (c, d, t) => { sfxNoise(c, d, t, .035, { f: 900, filter: 'lowpass', vol: .5, att: .002 }); sfxTone(c, d, t, 240, .06, { to: 120, vol: .4, att: .002 }); }, { level: .42 });   // the jaws shut on nothing: a hollow clop
// [shark] Shark Snack
def('skChomp', 0.24, (c, d, t) => { sfxNoise(c, d, t, .04, { f: 800, filter: 'lowpass', vol: .55, att: .002 }); sfxTone(c, d, t, 300, .07, { to: 140, vol: .55, att: .002 }); sfxTone(c, d, t + .08, 520, .06, { to: 760, type: 'triangle', vol: .3, att: .004 }); sfxNoise(c, d, t + .09, .1, { f: 2600, q: .9, vol: .16, att: .01 }); }, { level: .5 });   // a fish eaten: the jaws' clop, a gulp up and the splash (higher for each one eaten in the round)
def('skYuck', 0.42, (c, d, t) => { sfxTone(c, d, t, 330, .14, { to: 190, type: 'sawtooth', vol: .34, att: .005 }); sfxTone(c, d, t + .15, 220, .22, { to: 110, type: 'sawtooth', vol: .34, att: .005 }); sfxNoise(c, d, t, .06, { f: 600, filter: 'lowpass', vol: .4, att: .002 }); }, { level: .5 });   // the other color bitten: a sour two-note "bleh" down
def('skSpit', 0.2, (c, d, t) => { sfxNoise(c, d, t, .09, { f: 1400, to: 3200, q: 1.1, vol: .4, att: .004 }); sfxTone(c, d, t + .03, 480, .12, { to: 880, type: 'triangle', vol: .3, att: .004 }); }, { level: .42 });   // a fish coughed back into the sea: a "ptoo" and a plip
def('skClear', 0.6, (c, d, t) => { [523, 659, 784, 1047].forEach((f, i) => sfxTone(c, d, t + i * .085, f, .12, { type: 'triangle', vol: .36, att: .004 })); sfxTone(c, d, t + .38, 150, .2, { to: 90, vol: .4, att: .01 }); }, { level: .55 });   // every fish eaten: four notes up and a contented low burp
// [frenzy] Fish Frenzy
def('ffGulp', 0.17, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 900, filter: 'lowpass', vol: .4, att: .002 }); sfxTone(c, d, t, 330, .06, { to: 170, vol: .5, att: .002 }); sfxTone(c, d, t + .06, 480, .08, { to: 820, type: 'triangle', vol: .3, att: .004 }); }, { level: .45 });   // a smaller fish eaten: a quick gulp down and a bubble up (higher for each one eaten in the round)
def('ffGrow', 0.36, (c, d, t) => { [523, 698, 932].forEach((f, i) => sfxTone(c, d, t + i * .07, f, .13, { to: f * 1.06, type: 'triangle', vol: .34, att: .004 })); sfxNoise(c, d, t + .05, .18, { f: 1800, to: 4200, q: 1, vol: .12, att: .03 }); }, { level: .5 });   // grown past a size of fish (it is food now): three notes swelling up
def('ffChomp', 0.42, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 700, filter: 'lowpass', vol: .8, att: .001 }); sfxTone(c, d, t, 210, .1, { to: 70, vol: .65, att: .002 }); sfxNoise(c, d, t + .11, .05, { f: 500, filter: 'lowpass', vol: .6, att: .001 }); sfxTone(c, d, t + .11, 150, .22, { to: 50, type: 'sawtooth', vol: .34, att: .004 }); }, { level: .6 });   // eaten by a bigger fish: two snaps of the jaws and a low gulp
def('ffTop', 0.56, (c, d, t) => { [587, 740, 880, 1175].forEach((f, i) => sfxTone(c, d, t + i * .08, f, .12, { type: 'triangle', vol: .36, att: .004 })); sfxTone(c, d, t + .36, 1568, .18, { type: 'triangle', vol: .26, att: .004 }); }, { level: .55 });   // the target reached: five notes up
// [coinrace] Coin Flip Race
def('crHit', 0.26, (c, d, t) => { sfxNoise(c, d, t, .015, { f: 5200, q: 2, vol: .3, att: .001 }); sfxTone(c, d, t, 2640, .22, { vol: .36 }); sfxTone(c, d, t, 3960, .14, { vol: .16 }); }, { level: .45, vary: true });   // a coin landing right side up: a bright ringing clink (played higher down a run)
def('crMiss', 0.1, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 1500, filter: 'lowpass', vol: .4, att: .001 }); sfxTone(c, d, t, 520, .07, { to: 380, vol: .26, att: .002 }); }, { level: .36, vary: true });   // a coin landing wrong side up: a dull flat tick
def('crTense', 1.0, (c, d, t) => { for (let i = 0; i < 9; i++) sfxTone(c, d, t + i * .105, 330 + i * 34, .05, { type: 'triangle', vol: .12 + i * .022, att: .003 }); }, { level: .4 });   // the last coin in the air: a roll of soft ticks, climbing
def('crAll', 0.5, (c, d, t) => { sfxTone(c, d, t, 784, .09, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .09, 988, .09, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .18, 1175, .09, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .27, 1568, .2, { type: 'triangle', vol: .36, att: .004 }); }, { level: .55 });   // every coin right side up: four notes up
// [mtiles] Merge Tiles
def('mtSlide', 0.14, (c, d, t) => { sfxNoise(c, d, t, .11, { f: 900, filter: 'lowpass', vol: .34, att: .012 }); sfxTone(c, d, t + .09, 190, .05, { to: 130, vol: .3, att: .002 }); }, { level: .42, vary: true });   // the tiles sliding to the wall: a soft swish and a knock
def('mtMerge', 0.2, (c, d, t) => { sfxTone(c, d, t, 520, .06, { to: 780, type: 'triangle', vol: .42, att: .003 }); sfxTone(c, d, t + .05, 1040, .13, { type: 'triangle', vol: .3, att: .003 }); }, { level: .5 });   // two tiles becoming one: a rising pop and a bright note (played higher for a bigger tile)
def('mtNew', 0.07, (c, d, t) => sfxTone(c, d, t, 660, .05, { to: 880, type: 'sine', vol: .26, att: .003 }), { level: .34, vary: true });   // the next tile appearing: a small blip
def('mtWipe', 0.4, (c, d, t) => { sfxNoise(c, d, t, .3, { f: 1400, filter: 'bandpass', q: .8, vol: .4, att: .05 }); sfxTone(c, d, t + .2, 330, .16, { to: 494, type: 'triangle', vol: .3, att: .004 }); }, { level: .45 });   // a board with no swipe left swept clean and dealt afresh
// [fmerge] Fruit Merge
def('fmDrop', 0.14, (c, d, t) => { sfxTone(c, d, t, 760, .12, { to: 330, type: 'sine', vol: .34, att: .004 }); sfxNoise(c, d, t, .05, { f: 2400, q: 1, vol: .12, att: .004 }); }, { level: .36 });   // the fruit let go: a soft falling whistle
def('fmLand', 0.14, (c, d, t) => { sfxTone(c, d, t, 210, .11, { to: 120, type: 'sine', vol: .5, att: .002 }); sfxNoise(c, d, t, .04, { f: 700, filter: 'lowpass', vol: .3, att: .001 }); }, { level: .42, vary: true });   // it lands on the pile: a soft plump knock (lower for a bigger fruit)
def('fmMerge', 0.24, (c, d, t) => { sfxNoise(c, d, t, .03, { f: 1900, q: 1.4, vol: .34, att: .001 }); sfxTone(c, d, t, 420, .1, { to: 880, type: 'sine', vol: .5, att: .003 }); sfxTone(c, d, t + .06, 1320, .14, { type: 'triangle', vol: .2, att: .004 }); }, { level: .5 });   // two fruit merge: a juicy pop with a bright ring (played higher for each merge of a chain)
// [/hibachi-chef]
//
// [rally] Road Race: its sounds (names start `rr`)
def('rrSqueal', 0.3, (c, d, t) => { sfxNoise(c, d, t, .26, { f: 2300, to: 1700, q: 9, vol: .5, att: .02 }); sfxTone(c, d, t, 1480, .24, { to: 1260, type: 'sawtooth', vol: .1, att: .03 }); }, { level: .3 });   // tyres at a hard lock: a narrow band of noise sliding down, a thin whine under it
// [/rally]
//
// [barrel] Barrel Launch: its sounds (names start `bl`)
// The launch: a boom with a puff of air and its tail. The flight: a rising whoosh. A catch: a woody clunk as the
// player drops into the barrel above and the barrel's spring under it; then a pop as the player peeks out. A shot that
// clips the barrel on its way past: a knock. A miss: a falling slide whistle from the top of its flight; then the bump
// back into the barrel it came from. The top: a rising trill with a shimmer.
def('blFire', 0.3, (c, d, t) => { sfxTone(c, d, t, 170, .22, { to: 52, vol: .85, att: .002 }); sfxNoise(c, d, t, .16, { f: 1100, to: 260, q: .7, vol: .5, att: .002 }); sfxTone(c, d, t, 520, .06, { to: 240, type: 'triangle', vol: .3, att: .001 }); sfxNoise(c, d, t + .05, .2, { f: 500, to: 180, filter: 'lowpass', vol: .22, att: .03 }); }, { level: .52, vary: true });
def('blWhoosh', 0.4, (c, d, t) => { sfxNoise(c, d, t, .36, { f: 600, to: 3000, q: 1.4, vol: .28, att: .08 }); sfxTone(c, d, t + .02, 420, .3, { to: 980, type: 'sine', vol: .08, att: .05 }); }, { level: .24 });
def('blCatch', 0.34, (c, d, t) => { sfxTone(c, d, t, 210, .14, { to: 120, type: 'triangle', vol: .7, att: .001 }); sfxNoise(c, d, t, .05, { f: 1200, q: 1.1, vol: .45, att: .001 }); sfxTone(c, d, t + .05, 300, .24, { to: 520, type: 'sine', vol: .26, att: .01 }); sfxTone(c, d, t + .11, 440, .18, { to: 340, type: 'sine', vol: .16, att: .01 }); }, { level: .5, vary: true });
def('blPeek', 0.14, (c, d, t) => { sfxTone(c, d, t, 620, .1, { to: 1180, type: 'triangle', vol: .42, att: .002 }); sfxNoise(c, d, t, .02, { f: 3000, q: 1.2, vol: .18, att: .001 }); }, { level: .34, vary: true });
def('blClonk', 0.16, (c, d, t) => { sfxTone(c, d, t, 330, .09, { to: 210, type: 'triangle', vol: .6, att: .001 }); sfxNoise(c, d, t, .03, { f: 1700, q: 1.4, vol: .4, att: .001 }); }, { level: .44, vary: true });
def('blMiss', 0.7, (c, d, t) => sfxTone(c, d, t, 1500, .66, { to: 330, type: 'sine', vol: .3, att: .03 }), { level: .3 });
def('blBump', 0.24, (c, d, t) => { sfxTone(c, d, t, 130, .18, { to: 62, vol: .7, att: .001 }); sfxNoise(c, d, t, .06, { f: 480, filter: 'lowpass', vol: .5, att: .001 }); sfxTone(c, d, t + .09, 190, .1, { to: 150, type: 'triangle', vol: .2, att: .002 }); }, { level: .46 });
def('blTop', 0.7, (c, d, t) => { [659, 880, 1109, 1319, 1760].forEach((f, i) => sfxTone(c, d, t + i * .07, f, i === 4 ? .34 : .1, { type: 'triangle', vol: .36, att: .002 })); sfxNoise(c, d, t + .28, .3, { f: 5200, q: 2, vol: .12, att: .02 }); }, { level: .46 });
// [/barrel]
//
// A press a game takes itself, on pointerdown (Echo's pads, Bullseye, Bowling, the drags and the runs): the
// click that ends it plays no tap, whatever is under the finger by then (the result coming up, say).
let ownDown = false, ownUp = -1e9;
export function ownPress() { ownDown = true; }
// Every control plays its tap sound when pressed (whether or not the game takes the press). The moves
// and card turns play their own sounds, from their events. A press on a disabled control is an error.
// [tallorder] Tall Order: its sounds (names start `to`)
// Start: a crane's two-note hoot. A block let go: a short falling whoosh. It lands: a blocky thunk (higher up a run).
// A perfect drop: a bright two-note ring. A cut piece: a small snap. A miss: a falling whistle; the floors it knocks
// off: a rumble of knocks; the new deck: a plank's clap. The winning floor: a rising run of four notes.
def('toGo', 0.26, (c, d, t) => { sfxTone(c, d, t, 392, .1, { type: 'triangle', vol: .4, att: .004 }); sfxTone(c, d, t + .11, 523, .14, { type: 'triangle', vol: .42, att: .004 }); }, { level: .4 });
def('toDrop', 0.14, (c, d, t) => sfxNoise(c, d, t, .12, { f: 1900, to: 600, q: 1.1, vol: .3, att: .01 }), { level: .3 });
def('toLand', 0.2, (c, d, t) => { sfxTone(c, d, t, 300, .13, { to: 170, type: 'triangle', vol: .7, att: .001 }); sfxNoise(c, d, t, .05, { f: 900, filter: 'lowpass', vol: .4, att: .001 }); }, { level: .46 });
def('toPerfect', 0.36, (c, d, t) => { sfxTone(c, d, t, 784, .16, { type: 'sine', vol: .4, att: .003 }); sfxTone(c, d, t + .08, 1047, .26, { type: 'sine', vol: .4, att: .003 }); sfxTone(c, d, t + .08, 2094, .16, { type: 'sine', vol: .1, att: .003 }); }, { level: .44 });
def('toChip', 0.1, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 2400, q: 1.6, vol: .4, att: .001 }); sfxTone(c, d, t, 620, .06, { to: 380, type: 'triangle', vol: .25, att: .001 }); }, { level: .32, vary: true });
def('toMiss', 0.5, (c, d, t) => sfxTone(c, d, t, 900, .46, { to: 240, type: 'sine', vol: .4, att: .02 }), { level: .38 });
def('toCrash', 0.5, (c, d, t) => { for (let k = 0; k < 4; k++) { sfxTone(c, d, t + k * .09, 240 - k * 28, .12, { to: 110, type: 'triangle', vol: .55, att: .001 }); sfxNoise(c, d, t + k * .09, .07, { f: 700, filter: 'lowpass', vol: .4, att: .001 }); } }, { level: .46 });
def('toDeck', 0.16, (c, d, t) => { sfxNoise(c, d, t, .05, { f: 1500, q: .9, vol: .45, att: .001 }); sfxTone(c, d, t, 260, .12, { to: 200, type: 'triangle', vol: .4, att: .001 }); }, { level: .36 });
def('toWin', 0.62, (c, d, t) => { [523, 659, 784, 1047].forEach((f, k) => sfxTone(c, d, t + k * .1, f, k === 3 ? .3 : .12, { type: 'triangle', vol: .45, att: .004 })); }, { level: .5 });
// [/tallorder]
const GAME_ACT = /^(pal|longshot|tup|bunch|ice|tpk|wwp|tall|pint|gems|castle|tanks|jig|hive|stw|pt|ey|rl|mo|tk|wl|gpn|pizza|tcu|strail)-/;   // a control of one of these games (its data-act starts with the game's prefix) plays the game's own sound, never the interface's tap
const TAP_SOUND = { 'golf-key': 'open', 'ky-hold': null, 'mj-pick': null, 'pj-pick': null, 'tw-place': null, wtzoom: null, wtpan: null, 'tw-q': null, 'tw-dir': null, 'tp-stop': null, 'tl-go': null, 'tl-undo': null, 'tl-done': null, 'ns-d': null, 'ns-s': null, 'ns-clr': null, 'bd-col': null, 'bd-turn': null, 'bd-drop': null, 'rr-go': null, 'rt-go': null, 'fs-go': null, 'ck-stop': null, 'hr-go': null, explain: 'open', 'explain-close': 'close', pause: 'open', 'pause-resume': 'close', zoom: null, move: null, pick: null,
  'echo-tap': null, 'echo-play': null, 'echo-bet': null, 'echo-go': null, bulls: null, bowl: null, 'run-go': null, 'fing-start': null, 'odd-reveal': null, 'trivia-reveal': null, 'att-start': null, 'hc-key': null, 'snap-cell': null, 'snap-submit': null, pokmark: null, domtile: null, hpsel: 'select',   // a game's own inputs: each plays its own sound (from its handler or its move), never the click as well
  mmcol: 'peg', mmslot: 'peg', rlnum: 'peg', rlgrp: 'peg', rlzero: 'peg', key: 'key', bksp: 'key', enter: 'key', side: 'toggle', kind: 'toggle', 'anim-set': 'toggle', lside: 'toggle', timer: 'toggle', adv: 'toggle',
  'set-sound': 'toggle', 'set-vib': 'toggle', settings: 'open', 'settings-back': 'close', 'pause-settings': 'open', 'games-all': 'select', 'games-none': 'deselect', share: 'copy', back: 'tap' };   // (back: the Board button in a square, a plain tap)
TAP_SOUND['brl-fire'] = null;
TAP_SOUND['perks-close'] = 'ccBack';   // the Premium page's Back (ui/perks.js): the going-back sound, though it lies over the screen's main
TAP_SOUND['new-close'] = null;   // Game in progress closed: its own going-back sound (ui/input.js closeNewAsk)
TAP_SOUND['lu-flip'] = null;   // a Game lineup card turning over: its own flip (ui/lineup.js flipCard), never the click as well   // [barrel] Barrel Launch's Fire: the shot's own thump, from its press
TAP_SOUND['mp-go'] = null;   // [mpaint] Maze Paint's arrows: the roll's own sounds
TAP_SOUND['hgb-go'] = null;   // [hippo] Hippo Gobble's Go and, in a round, Chomp!: the round's own sounds (go, the lunge)
TAP_SOUND['ff-go'] = null;   // [frenzy] Fish Frenzy's Go: the round's own start sound
TAP_SOUND['bg-warn'] = null;   // [bingo] a number only on the other card: the warning's own sound, or the call's
TAP_SOUND['bx-pick'] = null; TAP_SOUND['bx-at'] = null; TAP_SOUND['bx-go'] = null;   // [blox] Blocks: picking a shape, moving its ghost and Place play their own sounds
// A press on a Comic Chaos screen (main.cc): the bam for the one big action, the zip going back, the pip-pip for an
// option picked, the blip for every other panel.
const CC_GO = ['start', 'rematch', 'find-again', 'practice', 'test-again'];
export function comicSound(el, act) {
  if (CC_GO.includes(act)) return 'ccBam';
  if (el.classList.contains('back') || act === 'menu' || act === 'leave' || act === 'practice-back' || act === 'test-back' || act === 'settings-back') return 'ccBack';
  if (el.classList.contains('opt') || act === 'adv' || act === 'games-all' || act === 'games-none') return 'ccPick';
  return 'ccBlip';
}
// The sound switch: a speaker with waves when sound is on, crossed out when it is off. Its label says which.
// The sounds of one move, from its result: [name, ms after the move starts, playback rate], in order.
// Each is timed to the animation it stands for (the same timings the animation uses).
export function moveSounds(f) {
  const out = [], add = (n, ms, rate) => out.push([n, ms, rate]);
  const won = f.kind === 'claim' || f.kind === 'match', total = playMs(f, hexLen(f));
  const sq0 = shownSq(f.square), race = sq0 && isRace(sq0.mini) && f.by !== mySide();   // (a race square, another side's move: the sounds of its shape change alone)
  if (race) f = raceFlashHide(f, sq0.mini);
  const sq = sq0 ? (race ? { mini: raceView(sq0.mini, mySide()) } : sq0) : null, mini = sq ? sq.mini : {}, last = mini.guesses ? mini.guesses[mini.guesses.length - 1] : null;
  if (f.timeout) { add('buzz', 0); add('randomMove', 380); }
  const game = viewOf(f.type);
  if (game.sounds) game.sounds(f, add, won, mini, last);
  const CASINO = ['shell', 'wtiles', 'claw', 'duck', 'pusher', 'poker', 't31', 'rummy', 'rps', 'shut', 'combo', 'bglite', 'scc', 'bj', 'bus', 'rl', 'bullseye', 'echo', 'plinko', 'pong', 'trivia', 'oddone', 'dash', 'lane', 'golf', 'pool', 'bowling', 'craps', 'takeover', 'flood', 'seating', 'districts', 'shelves', 'roads', 'flap', 'chopper', 'patterns', 'wheels', 'sniff', 'clash', 'headcount', 'flash', 'snapshot', 'skyhop', 'scoop', 'pinball', 'apple', 'muncher', 'swarm', 'bricks', 'snake', 'dominoes', 'war', 'scratch', 'bingo', 'snakes', 'candy', 'bump'];   // (the race tracks: as the piece jumps on its last space)
  const lastAt = out.reduce((m, x) => Math.max(m, x[1] || 0), 0);   // the move's own last sound (its result): the won chime never comes before it (a replayed run, throw or aim plays its lead-in before its result: Dash's computer once chimed as its run began)
  if (won && (CASINO.includes(f.type) || game.ownLine)) add('won', Math.max(lastAt, game.wonAt ? game.wonAt(f, total) : total - 600));   // the card games and the wheel: the chime once the result shows (a view's own `wonAt`: Trivia and Odd One Out, whose mover's phone skips the reveal and the pause the others see)
  else if (won && f.type !== 'ttt' && f.type !== 'wordle' && f.type !== 'hangman') add('won', Math.max(Math.min(lastAt, total), Math.round(total * .5)));   // the game is won: a chime (the square's stamp, and a match's end, follow on the board)
  if (f.kind === 'draw') add('reset', game.drawAt ? game.drawAt(f, total) : 420);   // the square resets with a new mini-game (a view's own `drawAt`: Mancala Race's level sweep, said once the banks have counted)
  return out;
}
// The end of the match, as this phone sees it: a win fanfare, a loss sting, or the tie chord.
export function matchEndSound() { const k = endKind().list; return k === 'win' ? 'winFanfare' : k === 'loss' ? 'loss' : 'tie'; }
// The board comes back after a move: the turn passed to the other player (no whoosh out of the square).
export function backSounds(from) {
  if (!state.winner && state.turn !== from.turn && !(mySide() && state.turn === mySide())) SND.play('turn');   // (the turn come to this player: their own chime instead, ui/turns.js turnAlert)
}

// Its listeners: main.js calls this once, in the page's original order of listeners.
export function init() {
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, SND.unlock, { capture: true, passive: true }));
  chip = document.createElement('button');
  chip.className = 'snd-chip'; chip.type = 'button'; chip.hidden = true; chip.textContent = 'Tap to restore sound';
  chip.addEventListener('click', e => { e.stopPropagation(); if (SND.ensure(true)) SND.play('toggle'); });   // (its pointerdown already made the new context)
  document.body.appendChild(chip);
  const back = () => {                                             // back on the page: checked afresh; still down a moment later, a new context
    if (hidden()) { refresh(); return; }
    probe = null; triedAway = false;
    if (SND.ctx && !up()) { kick(SND.ctx); setTimeout(() => SND.ensure(false), 700); }   // (the old one's own resume first: it may come back by itself)
    else SND.ensure(false);
  };
  document.addEventListener('visibilitychange', () => { if (SND.ctx) say(`page ${document.visibilityState}, ${SND.ctx.state}`); back(); });
  window.addEventListener('pageshow', back);
  window.addEventListener('focus', back);
  setInterval(() => { if (SND.ctx && !hidden()) SND.ensure(false); }, AUDIO_CHECK_MS);
  document.addEventListener('pointerup', () => { if (ownDown) { ownDown = false; ownUp = performance.now(); } }, true);
  document.addEventListener('pointercancel', () => { ownDown = false; }, true);
  document.addEventListener('click', e => {
    if (search.on) return;                                           // the searching screen is silent (even its Cancel)
    if (performance.now() - ownUp < 350) return;                     // the click that ends a press a game took itself (its own sound came with it), wherever it lands
    const el = e.target.closest && e.target.closest('[data-act], label.chk');
    if (!el || el.classList.contains('chk')) return;                 // (a box: its change plays the toggle)
    const act = el.dataset.act;
    let name = act && act in TAP_SOUND ? TAP_SOUND[act] : act && GAME_ACT.test(act) ? null : (el.classList.contains('back') ? 'back' : 'tap');   // (GAME_ACT: the December 2026 games' own controls, by their prefix: a game input, its own sound)
    if (el.closest('main.cc') && name !== null) name = comicSound(el, act);   // a Comic Chaos screen: its own family
    if (name) SND.play(name, { ui: true });
  }, true);
  document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('button:disabled, input:disabled')) SND.play('error', { ui: true }); }, true);
  document.addEventListener('change', e => { if (e.target.type === 'checkbox') SND.play(e.target.closest('main.cc') ? 'ccPick' : 'toggle', { ui: true }); }, true);
}
