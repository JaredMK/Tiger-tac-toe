// The background music (audio/musicloop.js, audio/music.js): the loop renders whole and loops on the beat, sits under
// a tap's loudness, and its board / square mix is what the player hears (the beat out and the rest quieter inside).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MUSIC_BARS, MUSIC_BPM, MUSIC_GAIN, MUSIC_INSIDE, MUSIC_OUTSIDE, MUSIC_QUIET, renderLoop } from '../../src/audio/musicloop.js';
import { SR, measure } from '../../src/audio/synth.js';
import { MIX } from '../../src/audio/mix.js';

const done = g => { let r; while (!(r = g.next()).done); return r.value; };
const { keep, beat } = done(renderLoop(SR));

test('the loop is 16 bars at 116 bpm, peaks at 1, and is the same every time', () => {
  assert.equal(keep.length, Math.round(MUSIC_BARS * 4 * 60 / MUSIC_BPM * SR));
  let peak = 0; for (let i = 0; i < keep.length; i++) peak = Math.max(peak, Math.abs(keep[i] + beat[i]));
  assert.ok(Math.abs(peak - 1) < 1e-4, `peak ${peak}`);
  const again = done(renderLoop(SR));
  assert.deepEqual([keep[12345], beat[54321]], [again.keep[12345], again.beat[54321]]);
});

test('the music sits under the quietest sound of the game, a tap', () => {
  const mix = new Float32Array(keep.length); for (let i = 0; i < mix.length; i++) mix[i] = (keep[i] + beat[i]) * MUSIC_GAIN;
  const m = measure(mix);
  assert.ok(m.la < MIX.tap[2] - 2, `music ${m.la.toFixed(1)} dB against a tap ${MIX.tap[2]}`);
  assert.ok(m.la > MIX.tap[2] - 8, 'still heard');
  assert.ok(m.hi < 0.02, 'no hiss on top');
});

test('inside a square the beat goes and the rest is muffled; Rhythm Tap and Echo get silence', () => {
  assert.equal(MUSIC_INSIDE.beat, 0); assert.ok(MUSIC_INSIDE.keep < MUSIC_OUTSIDE.keep && MUSIC_INSIDE.lp < 1500);
  assert.ok(MUSIC_QUIET.has('rhythm') && MUSIC_QUIET.has('echo'));
});

test('Settings has a Music switch kept on the account', () => {
  const set = readFileSync(new URL('../../src/ui/settings.js', import.meta.url), 'utf8');
  assert.match(set, /row\('Music'/); assert.match(set, /savePref\('music'/);
  const rules = JSON.parse(readFileSync(new URL('../../database.rules.json', import.meta.url), 'utf8'));
  assert.ok(rules.rules.prefs.$uid.music, 'prefs/{uid}/music has a rule');
  const render = readFileSync(new URL('../../src/ui/render.js', import.meta.url), 'utf8');
  assert.match(render, /musicSync\(\)/);
});
