// A long session must release each completed effect's graph and replay reference.
import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub(), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'localStorage', 'sessionStorage', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
}
const { SND } = await import('../../src/audio/sound.js');
const gains = [], sources = [];
const param = () => ({ value: 1, setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
const ctx = {
  currentTime: 10, state: 'running',
  createGain() { const n = { gain: param(), connect() {}, disconnect() { this.disconnected = true; } }; gains.push(n); return n; },
  createBufferSource() { const n = { playbackRate: param(), connect() {}, disconnect() { this.disconnected = true; }, start() {}, stop() { this.stopped = true; } }; sources.push(n); return n; },
};
SND.ctx = ctx; SND.out = {}; SND.muted = false; SND.ensure = () => true;
SND.bufs.tap = SND.bufs.rotor = { duration: 0.1 };

test('completed effects release source, gain and replay entry throughout a long session', () => {
  for (let i = 0; i < 500; i++) {
    const tag = {}; SND.scope = tag;
    SND.play('tap');
    assert.equal(SND.heldCount(tag), 1);
    const src = sources.at(-1), g = gains.at(-1);
    src.onended();
    assert.equal(src.disconnected, true);
    assert.equal(g.disconnected, true);
    assert.equal(src.onended, null);
    assert.equal(SND.heldCount(tag), 0);
  }
  assert.equal(SND.heldCount(), 0);
  assert.ok(sources.every(s => s.disconnected));
  assert.ok(gains.every(g => g.disconnected));
});

test('interface effects and released loops also disconnect when their source ends', () => {
  SND.scope = null; SND.play('tap', { ui: true });
  sources.at(-1).onended();
  assert.equal(gains.at(-1).disconnected, true);
  const tag = {}; SND.scope = tag;
  const loop = SND.loop('rotor'), src = sources.at(-1), g = gains.at(-1);
  loop.stop();
  assert.equal(src.stopped, true);
  src.onended();
  assert.equal(src.disconnected, true);
  assert.equal(g.disconnected, true);
  assert.equal(SND.heldCount(tag), 0);
  SND.scope = null;
});
