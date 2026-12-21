import test from 'node:test';
import assert from 'node:assert/strict';

const stub = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'length' ? 0 : stub()), apply: () => stub(), construct: () => stub(), set: () => true });
for (const k of ['document', 'window', 'navigator', 'location', 'history', 'matchMedia', 'requestAnimationFrame', 'cancelAnimationFrame', 'Element', 'HTMLElement', 'CSS', 'AudioContext', 'Image', 'getComputedStyle']) {
  Object.defineProperty(globalThis, k, { value: stub(), configurable: true, writable: true });
}
globalThis.localStorage = globalThis.sessionStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const E = await import('../../src/core/engine.js');
const { state } = await import('../../src/ui/app.js');
const R = await import('../../src/games/redlight/rules.js');
const V = await import('../../src/games/redlight/view.js');
const mini = E.newMini('redlight', E.makeRng('red-test'));
const c = R.redCfg(mini);
const tl = { wake: 3000, open: 3300, fakes: [{ kind: 'peek', at: 700, duration: 400 }, { kind: 'snort', at: 2900, duration: 420 }] };

test('wake shadow strength scales only the visual cue, including off and saved settings', async () => {
  const { setTune, tune } = await import('../../src/core/tune.js');
  const { paint } = await import('../../src/games/redlight/art.js');
  const make = value => {
    setTune('redlight', { wakeShadow: value });
    return E.newMini('redlight', E.makeRng('shadow-settings'));
  };
  try {
    const off = make(0), quarter = make(25), full = make(100);
    setTune('redlight', { wakeShadow: 50 });
    const l = R.redResult(full, 'X', [0, 3200], tl);
    const at = (m, ms) => V.redFrame(R.redCfg(m), m.pos, 'X', l, ms, tune(m).wakeShadow / 100);
    for (const ms of [2700, 3000, 3150, 3300, 3900]) {
      const normal = V.redFrame(c, full.pos, 'X', l, ms);
      const expected = at(full, ms);
      assert.deepEqual(expected, normal, '100% preserves the existing cue');
      assert.equal(at(off, ms).tension, 0, '0% disables the shadow');
      assert.equal(at(quarter, ms).tension, expected.tension / 4, 'strength scales the shadow');
      for (const m of [off, quarter]) {
        const { tension, ...visual } = at(m, ms), { tension: oldTension, ...oldVisual } = normal;
        assert.deepEqual(visual, oldVisual, 'walk, eyes, fakes and result stay identical');
      }
    }
    assert.deepEqual([tune(off).wakeShadow, tune(quarter).wakeShadow, tune(full).wakeShadow], [0, 25, 100], 'existing squares keep their settings after an admin change');
    const shadeOpacity = m => {
      let opacity;
      const names = ['X', 'O', 'stepX', 'stepO', 'body', 'belly', 'nose', 'snort', 'sleep', 'alert', 'shade', 'lid-1', 'lid1', 'eye-1', 'eye1', 'z0', 'z1', 'z2'];
      const svg = { querySelectorAll: () => names.map(rl => ({ dataset: { rl }, getAttribute: () => null, setAttribute: (name, value) => { if (rl === 'shade' && name === 'opacity') opacity = value; } })) };
      paint(svg, at(m, 3150));
      return Number(opacity);
    };
    assert.equal(shadeOpacity(off), 0);
    assert.equal(shadeOpacity(quarter), .06);
    assert.equal(shadeOpacity(full), .24);
  } finally { setTune('redlight', null); }
});

test('the same walk powers live and replay, with a harmless half-peek, real warning and two positions', () => {
  const l = R.redResult(mini, 'X', [0, 400, 1400, 3200], tl);
  const frame = t => V.redFrame(c, { X: l.to, O: c.length / 2 }, 'X', l, t);
  assert.equal(frame(120).walking, true);
  assert.equal(frame(900).walking, false);
  assert.equal(frame(900).fake, 'eye');
  assert.equal(frame(900).wake, 0);
  assert.equal(frame(900).X, frame(1300).X);
  assert.equal(frame(1600).walking, true);
  assert.ok(frame(2900).tension > 0);
  assert.equal(frame(3150).fake, null);
  assert.equal(frame(3150).wake, .5);
  assert.equal(frame(3300).wake, 1);
  assert.equal(frame(3300).caught, false);
  assert.equal(frame(3300).X, l.to / c.length);
  assert.equal(frame(3300).O, .5);
});

test('caught runners slide back to the penalty position while their opponent stays still', () => {
  const l = R.redResult(mini, 'O', [0], tl);
  const frame = t => V.redFrame(c, { X: c.length / 4, O: l.to }, 'O', l, t);
  assert.equal(frame(3200).caught, false);
  assert.equal(frame(3300).caught, true);
  assert.ok(frame(3600).O < frame(3300).O);
  assert.equal(frame(3900).O, l.to / c.length);
  assert.equal(frame(3900).X, .25);
});

test('a finisher escapes during the existing result tail, stays escaped on later turns and replays from before the finish', () => {
  const near = { ...mini, pos: { X: c.length - 1, O: c.length / 3 } };
  const l = R.redResult(near, 'X', [0], tl);
  const committed = { X: c.length, O: near.pos.O };
  const frame = (t, reduced = false) => V.redFrame(c, committed, 'X', l, t, 1, reduced);
  assert.equal(frame(l.end - 1).escapeX, 0, 'a committed result never hides the replay before crossing');
  assert.equal(frame(l.end).escapeX, 0, 'the run starts continuously at the finish line');
  assert.equal(frame(l.end + R.RED_SHOW / 2).escapeX, .5);
  assert.equal(frame(l.end + R.RED_SHOW).escapeX, 1);
  assert.equal(frame(l.end + 1, true).escapeX, 1, 'reduced motion goes straight to the escaped pose');
  for (const t of [l.end, l.end + R.RED_SHOW / 2, l.end + R.RED_SHOW]) {
    assert.equal(frame(t).X, 1, 'cosmetic escape never changes race distance');
    assert.equal(frame(t).O, near.pos.O / c.length);
  }
  assert.equal(V.redFrame(c, committed, 'O', null, 0).escapeX, 1, 'the previous finisher stays escaped on the next turn');
  assert.equal(V.redFrame(c, committed, 'O', null, 0).escapeO, 0);
  assert.equal(V.redFrame(c, committed, 'X', { ...l, reached: true }, l.end + R.RED_SHOW).escapeX, 1, 'equal-turn first arrival may escape without declaring a win');
  assert.equal(V.redFrame(c, committed, 'X', { ...l, ans: 'tie' }, l.end + R.RED_SHOW).escapeX, 1, 'a tying finisher also escapes');
  const safe = R.redResult(mini, 'X', [0, 400], tl), caught = R.redResult(mini, 'X', [0], tl);
  for (const attempt of [safe, caught]) assert.equal(V.redFrame(c, mini.pos, 'X', attempt, attempt.end + R.RED_SHOW).escapeX, 0, 'safe unfinished and caught runners do not escape');
});

test('escape reuses the runner and its accessories, moves behind the monster and resets correctly for a replay', async () => {
  const A = await import('../../src/games/redlight/art.js');
  const html = A.scene();
  assert.ok(html.indexOf('data-rl="behind"') < html.indexOf('data-rl="body"'));
  assert.ok(html.indexOf('data-rl="body"') < html.indexOf('data-rl="runners"'));
  const nodes = Object.fromEntries([...html.matchAll(/data-rl="([^"]+)"/g)].map(([, key]) => {
    const attrs = new Map();
    return [key, { dataset: { rl: key }, attrs, getAttribute: name => attrs.get(name), setAttribute: (name, value) => attrs.set(name, String(value)), appendChild(child) { child.parentNode = this; } }];
  }));
  const runner = nodes.X, gear = runner.accessories = {};
  const svg = { querySelectorAll: () => Object.values(nodes) };
  const frame = escapeX => ({ X: 1, O: .3, escapeX, escapeO: 0, mover: 'X', walking: false, t: 700 });
  A.paint(svg, frame(0));
  assert.equal(runner.parentNode, nodes.runners);
  const finishTransform = runner.attrs.get('transform');
  A.paint(svg, frame(.6));
  assert.equal(runner.parentNode, nodes.behind, 'the real character is occluded by the monster layer');
  assert.notEqual(runner.attrs.get('transform'), finishTransform);
  assert.equal(runner.attrs.get('opacity'), '1', 'passing behind is not merely an opacity fade');
  assert.equal(runner.accessories, gear, 'the existing accessorized character is moved, not replaced');
  A.paint(svg, frame(1));
  assert.equal(runner.parentNode, nodes.behind);
  assert.equal(runner.attrs.get('opacity'), '0');
  A.paint(svg, frame(0));
  assert.equal(runner.parentNode, nodes.runners, 'replaying the same scene brings the runner back in front');
  assert.equal(runner.attrs.get('opacity'), '1');
  assert.equal(runner.attrs.get('transform'), finishTransform);
});

test('finish before wake plays no wake cue and own sounds never repeat', () => {
  const l = R.redResult({ ...mini, pos: { X: c.length - 1, O: 0 } }, 'X', [0], tl);
  const sounds = [], f = { by: 'X', redlight: l };
  state.cpu = 'O';
  V.sounds(f, n => sounds.push(n));
  assert.deepEqual(sounds, []);
  state.cpu = 'X';
  V.sounds(f, n => sounds.push(n));
  assert.equal(sounds.includes('rlWake'), false);
  assert.equal(sounds.filter(n => n === 'rlSafe').length, 1);
  state.cpu = null;
});

test('the warning rumble before the eyes open goes with the wake shadow: silent at 0', () => {
  const l = R.redResult(mini, 'X', [0], tl), heard = sh => {
    const out = [];
    state.cpu = 'X';
    V.sounds({ by: 'X', redlight: { ...l, sh } }, n => out.push(n));
    state.cpu = null;
    return out;
  };
  assert.ok(l.wake < l.end, 'the eyes open during this run');
  assert.equal(heard(100).includes('rlRise'), true);
  assert.equal(heard(undefined).includes('rlRise'), true, 'a flash from before keeps the warning');
  assert.equal(heard(0).includes('rlRise'), false);
  assert.equal(heard(0).includes('rlWake'), true, 'the eyes opening still sounds');
});
test('the track, both players and a hold button are replaced by a claim only when an answer was skipped', () => {
  const html = m => V.screen({ mini: m }, null, null, m, false, false, null, null, null, null, false, 'X');
  const h = html(mini);
  assert.match(h, /class="rl-scene"/);
  for (const p of ['X', 'O']) assert.ok(h.includes(`data-rl="${p}"`));
  assert.match(h, /Hold to walk/);
  assert.match(html({ ...mini, final: { by: 'X' } }), /Take it/);
  assert.match(html({ ...mini, final: { by: 'O' } }), /Last chance/);
  assert.match(V.miniature({ ...mini, pos: { X: c.length / 2, O: c.length / 4 } }), /X 50%, O 25%/);
});
