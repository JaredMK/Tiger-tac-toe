// The mix and the shared palette (audio/mix.js, audio/synth.js): every sound has its level in the table, the
// table's loudness keeps to its range and its order of importance, and the palette's sounds are what the table
// was made for. A sound added or changed: npm run sound-mix writes the table again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MIX } from '../../src/audio/mix.js';
import { SR, SYNTH_NAMES, measure, shape, synth } from '../../src/audio/synth.js';

const SRC = readFileSync(new URL('../../src/audio/sound.js', import.meta.url), 'utf8');
const defs = [...SRC.matchAll(/^def\('([\w-]+)',/gm)].map(m => m[1]), syns = [...SRC.matchAll(/^syn\('([\w-]+)', ([\d.]+)/gm)].map(m => [m[1], +m[2]]);
const live = new Set([...SRC.matchAll(/^def\('([\w-]+)',.*live: true/gm)].map(m => m[1]));
const names = defs.filter(n => !live.has(n)).concat(syns.map(s => s[0]));

test('every sound has its level in the mix, and the mix has no sound that is gone', () => {
  assert.ok(names.length > 400, `${names.length} sounds found`);
  const missing = names.filter(n => !MIX[n]), stale = Object.keys(MIX).filter(n => !names.includes(n));
  assert.deepEqual(missing, [], 'not in audio/mix.js: run npm run sound-mix');
  assert.deepEqual(stale, [], 'in audio/mix.js but no longer a sound: run npm run sound-mix');
});

test('the mix keeps every sound inside 13 dB, no peak over 0.9', () => {
  const la = Object.values(MIX).map(m => m[2]);
  for (const [n, m] of Object.entries(MIX)) { assert.ok(m[0] > 0 && m[0] <= 0.9, `${n}: peak ${m[0]}`); assert.ok(m[2] >= -24.5 && m[2] <= -10.5, `${n}: ${m[2]} dB`); assert.ok([0, 1, 2, 3].includes(m[1]), `${n}: flags`); }
  assert.ok(Math.max(...la) - Math.min(...la) <= 13.5, 'the quietest tap to the loudest stinger');
});

test('importance sets loudness: a tap the quietest, the match\'s win the loudest', () => {
  const l = n => MIX[n][2];
  assert.ok(l('tap') < l('thud') && l('thud') < l('ding') && l('ding') < l('won') && l('won') < l('stamp') && l('stamp') < l('winFanfare'));
  assert.equal(Math.max(...Object.values(MIX).map(m => m[2])), l('winFanfare'), 'nothing louder than the match won');
  assert.ok(l('ding') - l('thud') <= 3, 'a miss is never far under a hit');
  assert.ok(l('tickLoud') > l('tickSoft') && l('yourTurn') > l('turn'));
  for (const n of ['won', 'stamp', 'winFanfare']) assert.equal(l(n + '_s'), l(n), `${n}: Speed's take as loud`);
});

test('the palette: every syn() sound has its recipe, its length, and the loudness the mix gives it', () => {
  assert.deepEqual(syns.map(s => s[0]).sort(), [...SYNTH_NAMES].sort(), 'sound.js syn() and synth.js recipes name the same sounds');
  for (const [n, dur] of syns) {
    const x = synth(n), again = synth(n);
    assert.ok(Math.abs(x.length - dur * SR) <= 1, `${n}: ${x.length / SR} s against ${dur}`);
    assert.deepEqual(Array.from(x.slice(0, 400)), Array.from(again.slice(0, 400)), `${n}: the same samples every time`);
    const m = measure(x), la = m.la + 20 * Math.log10(MIX[n][0] / m.peak);
    assert.ok(Math.abs(la - MIX[n][2]) <= 0.2, `${n}: ${la.toFixed(1)} dB at the table's peak against ${MIX[n][2]}`);
    assert.equal(MIX[n][1], 0, `${n}: made for a phone speaker, never shaped`);
    assert.ok(m.lo < 0.1, `${n}: nothing that lives under 180 Hz (${m.lo.toFixed(2)})`);
    assert.ok(m.hi < 0.25, `${n}: not bright (${m.hi.toFixed(2)})`);
    assert.ok(Math.abs(x[x.length - 1]) < 0.02 * m.peak, `${n}: ends at rest (no click)`);
  }
});

test('shape: a sound under 180 Hz gets a layer a phone speaker can play', () => {
  const x = new Float32Array(SR * 0.2); for (let i = 0; i < x.length; i++) x[i] = Math.sin(2 * Math.PI * 90 * i / SR) * Math.exp(-i / (SR * 0.05));
  const a = measure(x), b = measure(shape(x, 1));
  assert.ok(a.lo > 0.9 && b.lo < 0.6, `${a.lo.toFixed(2)} to ${b.lo.toFixed(2)}`);
  assert.ok(b.la - 20 * Math.log10(b.peak) > a.la - 20 * Math.log10(a.peak) + 6, 'louder for the same peak');
  assert.equal(shape(x, 0), x, 'no flags: untouched');
});
