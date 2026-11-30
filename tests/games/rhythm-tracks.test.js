'use strict';
// Rhythm Tap's music tracks (November 2026): scripts/rhythm-chart.js finds a track's tempo and onsets; a square with a
// track plays a stretch of it a round, its notes the track's own (npm test).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path');
const E = require('../engine.js');
const R = require('../../src/games/rhythm/rules.js');
const { TRACKS } = require('../../src/games/rhythm/tracks.js');
const S = require('../../scripts/rhythm-chart.js');

// A test track: a kick on every beat at 120 beats a minute, a high tick on every other off-beat, 20 s, as a 16-bit WAV.
function clickWav() {
  const SR = 22050, n = SR * 20, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { const t = i / SR, beat = t % 0.5, off = (t + 0.25) % 0.5; let v = 0; if (beat < 0.06) v += Math.sin(2 * Math.PI * 80 * t) * Math.exp(-beat * 50); if (off < 0.03 && Math.floor((t + 0.25) / 0.5) % 2) v += 0.5 * Math.sin(2 * Math.PI * 5000 * t) * Math.exp(-off * 120); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v * 0.8)) * 32000), 44 + i * 2); }
  const f = path.join(os.tmpdir(), `rt-click-${process.pid}.wav`); fs.writeFileSync(f, b); return f;
}
test('rhythm tracks: none shipped, so the synthesised beat and seeded charts play as before', () => {
  assert.deepEqual(TRACKS, []);
  const m = E.newMini('rhythm', E.makeRng('a')); assert.equal(m.track, undefined); assert.equal(R.rhythmCfg(m).track, null);
  assert.ok(R.rhythmChart(m, 'X').length > 5);
});
test('rhythm tracks: the chart script finds the beat (120 a minute), puts the kicks on the low lane and the ticks on the high one, on time', () => {
  const f = clickWav(); const a = S.analyse(S.decode(f)); fs.rmSync(f);
  assert.ok(Math.abs(a.bpm - 120) < 1.5, `tempo ${a.bpm}`);
  const kicks = a.notes.filter(n => n[1] === 0), ticks = a.notes.filter(n => n[1] === 2);
  assert.ok(kicks.length >= 30, `kicks ${kicks.length}`); assert.ok(ticks.length >= 15, `ticks ${ticks.length}`);
  for (const k of kicks.slice(1)) assert.ok(Math.abs(((k[0] % 500) + 500) % 500 - (k[0] % 500 > 250 ? 500 : 0)) <= 30, `a kick on a beat (${k[0]})`);
  for (let i = 1; i < a.notes.length; i++) assert.ok(a.notes[i][0] - a.notes[i - 1][0] >= 220, 'playable: notes at least 220 ms apart');
  for (const n of a.notes) assert.ok(n[2] >= 0 && n[2] <= 6);
});
test('rhythm tracks: a square with a track: drawn at random when dealt; each round a stretch on a beat, the same on the phone and the server; its notes the track\'s own', () => {
  const notes = []; for (let t = 0; t < 60000; t += 300) notes.push([t, (t / 300) % 3, (t / 300) % 7]);
  TRACKS.push({ id: 'a', file: 'a.mp3', title: 'A', artist: '', licence: '', bpm: 100, ms: 60000, notes }, { id: 'b', file: 'b.mp3', title: 'B', artist: '', licence: '', bpm: 100, ms: 60000, notes });
  try {
    const ids = new Set(); for (let s = 0; s < 40; s++) ids.add(E.newMini('rhythm', E.makeRng('t' + s)).track); assert.deepEqual([...ids].sort(), ['a', 'b']);
    E.setTune('rhythm', { music: 'synth' }); assert.equal(E.newMini('rhythm', E.makeRng('s')).track, undefined, 'music: synth keeps the beat'); E.setTune('rhythm', null);
    const m = E.newMini('rhythm', E.makeRng('t1')), c = R.rhythmCfg(m), at = R.rhythmStretch(m, 'X', c.track), ch = R.rhythmChart(m, 'X');
    assert.equal(c.beat, 600); assert.equal(at % 600, 0, 'on a beat'); assert.ok(at + c.secs * 1000 <= 60000);
    assert.deepEqual(R.rhythmChart(JSON.parse(JSON.stringify(m)), 'X'), ch);
    for (const n of ch) { assert.ok(n.t >= 2 * 600 && n.t <= c.secs * 1000 - R.RHYTHM.tail); assert.ok(notes.some(q => q[0] === n.t + at && q[1] === n.lane)); }
    m.n.X = 1; assert.notEqual(R.rhythmStretch(m, 'X', c.track) + ':' + JSON.stringify(R.rhythmChart(m, 'X')), at + ':' + JSON.stringify(ch), 'the next round, another stretch');
    const r = E.applyMove(m, 'X', { d: R.rhythmChart(m, 'X').map(() => 0) }, E.makeRng('x')); assert.equal(r.ok, true); assert.equal(m.last.perf, m.last.of);
  } finally { TRACKS.length = 0; }
});
