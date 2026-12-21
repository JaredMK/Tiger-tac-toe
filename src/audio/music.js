// Background music (December 2026, Jared's pick: "Chaos Bounce"). One loop plays all the time, menus and matches alike,
// and never restarts between screens. Inside a mini-game square it is muffled, not changed: the drums fade out and the
// rest goes through a low-pass and drops in level, so the game's own sounds read clearly; back on the board it opens up
// again (MUSIC_FADE). In the games whose sounds ARE the game (Rhythm Tap's beat, Echo's pattern: MUSIC_QUIET) it is
// silent while their square is open.
//
// No audio file: like every sound here the loop is synthesised (plain arithmetic, a seeded rng), rendered once into two
// buffers a bar at a time in the background after the first tap (`renderLoop`): `keep` (bass, marimba, the plucked and
// whistled tune) and `beat` (kick, snare, hats, woodblocks). Both loop sample-exact as AudioBufferSources, through one
// shared reverb, the master gain and SND.out (so the limiter and the player's volume apply). It plays only while Sound is
// on, Music is on (Settings: KEY + '.music', and prefs/{uid}/music on the account) and the page is showing.
import { SND } from './sound.js';
import { state } from '../ui/app.js';
import { KEY } from '../ui/config.js';

import { MUSIC_FADE, MUSIC_GAIN, MUSIC_INSIDE as INSIDE, MUSIC_OUTSIDE as OUTSIDE, MUSIC_QUIET, MUSIC_RATE, renderLoop } from './musicloop.js';
export { MUSIC_QUIET } from './musicloop.js';

// ---------- the player ----------
export let musicOn = true;
try { musicOn = localStorage.getItem(KEY + '.music') !== 'off'; } catch (e) { /* no storage: on */ }
let loop = null, rendering = false, live = null;             // live: { ctx, srcs, master, keepG, beatG, lp, mode }
export function setMusicOn(on) {
  musicOn = !!on;
  try { localStorage.setItem(KEY + '.music', musicOn ? 'on' : 'off'); } catch (e) { /* this visit */ }
  musicSync();
}
// Where the music stands now: 'off', 'board' or 'square' ('quiet' for a game that wants silence).
export function musicMode() {
  if (!musicOn || SND.muted || typeof document !== 'undefined' && document.hidden) return 'off';
  const inSq = (state.screen === 'mini' || state.screen === 'review-mini') && state.zoom != null;
  if (!inSq) return 'board';
  const sq = state.squares && state.squares[state.zoom];
  return sq && MUSIC_QUIET.has(sq.type) ? 'quiet' : 'square';
}
function startRender() {
  if (loop || rendering) return;
  rendering = true;
  const g = renderLoop();
  const step = () => { const r = g.next(); if (r.done) { loop = r.value; rendering = false; musicSync(); } else setTimeout(step, 0); };
  setTimeout(step, 0);
}
function irOf(c) {
  const L = Math.floor(1.6 * c.sampleRate), b = c.createBuffer(2, L, c.sampleRate);
  let seed = 3, e = 0;
  const ch = [b.getChannelData(0), b.getChannelData(1)];
  for (const d of ch) for (let i = 0; i < L; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = (seed / 4294967296 * 2 - 1) * Math.exp(-3.5 * i / c.sampleRate); e += d[i] * d[i]; }
  const k = 1 / Math.sqrt(e / 2);
  for (const d of ch) for (let i = 0; i < L; i++) d[i] *= k;
  return b;
}
function build(c) {
  const buf = x => { const b = c.createBuffer(1, x.length, MUSIC_RATE); b.copyToChannel ? b.copyToChannel(x, 0) : b.getChannelData(0).set(x); return b; };
  const master = c.createGain(), keepG = c.createGain(), beatG = c.createGain(), lp = c.createBiquadFilter(), verb = c.createConvolver(), wet = c.createGain(), bw = c.createGain();
  master.gain.value = 0; lp.type = 'lowpass'; lp.Q.value = 0.707; lp.frequency.value = OUTSIDE.lp;
  verb.normalize = false; verb.buffer = irOf(c); wet.gain.value = .3; bw.gain.value = .08;
  const sk = c.createBufferSource(), sb = c.createBufferSource();
  sk.buffer = buf(loop.keep); sb.buffer = buf(loop.beat); sk.loop = sb.loop = true;
  sk.connect(keepG); sb.connect(beatG);
  keepG.connect(lp); beatG.connect(lp); keepG.connect(wet); beatG.connect(bw); wet.connect(verb); bw.connect(verb); verb.connect(lp);
  lp.connect(master); master.connect(SND.out);
  const t = c.currentTime + .05; sk.start(t); sb.start(t);
  return { ctx: c, srcs: [sk, sb], master, keepG, beatG, lp, mode: null };
}
function stop() {
  if (!live) return;
  const l = live; live = null;
  try { const t = l.ctx.currentTime; l.master.gain.cancelScheduledValues(t); l.master.gain.setTargetAtTime(0, t, .08); l.srcs.forEach(s => s.stop(t + .5)); } catch (e) { /* the context is gone */ }
  setTimeout(() => { try { l.master.disconnect(); } catch (e) { /* gone */ } }, 700);
}
// Brings the music in line with the screen: called after every render (ui/render.js), on visibility changes and on the
// settings. Cheap when nothing changed.
export function musicSync() {
  const mode = musicMode();
  if (mode === 'off') { stop(); return; }
  const c = SND.ctx;
  if (!c || c.state !== 'running' || !SND.out) return;       // (before the first tap: the next sync starts it)
  if (!loop) { startRender(); return; }
  if (live && live.ctx !== c) { live = null; }               // (a new context after iPhone took the old one away)
  const first = !live;
  if (first) live = build(c);
  if (live.mode === mode) return;
  live.mode = mode;
  const t = c.currentTime, to = mode === 'board' ? OUTSIDE : INSIDE, tc = first ? .5 : MUSIC_FADE / 3;
  const ramp = (p, v) => { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, tc); };
  ramp(live.master.gain, mode === 'quiet' ? 0 : MUSIC_GAIN);
  ramp(live.keepG.gain, to.keep); ramp(live.beatG.gain, to.beat); ramp(live.lp.frequency, to.lp);
}
export function init() {
  if (typeof document === 'undefined') return;
  document.addEventListener('visibilitychange', () => setTimeout(musicSync, 50));
  ['pointerup', 'keyup'].forEach(ev => document.addEventListener(ev, () => setTimeout(musicSync, 0), { capture: true, passive: true }));   // (the first tap unlocks audio: start then)
  setInterval(musicSync, 2000);
}
