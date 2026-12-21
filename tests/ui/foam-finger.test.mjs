import test from 'node:test';
import assert from 'node:assert/strict';
import { gearSvg } from '../../src/ui/gear.js';

const ID = [1, 0, 0, 1, 0, 0];
const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
function transform(s) {
  let m = ID;
  for (const [, name, args] of s.matchAll(/(translate|rotate|scale)\(([^)]*)\)/g)) {
    const n = args.trim().split(/[ ,]+/).map(Number);
    if (name === 'translate') m = mul(m, [1, 0, 0, 1, n[0], n[1] || 0]);
    if (name === 'scale') m = mul(m, [n[0], 0, 0, n[1] ?? n[0], 0, 0]);
    if (name === 'rotate') { const r = n[0] * Math.PI / 180; m = mul(m, [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]); }
  }
  return m;
}
function paths(svg) {
  const stack = [ID], out = [];
  for (const [tag] of svg.matchAll(/<\/?g\b[^>]*>|<path\b[^>]*>/g)) {
    if (tag.startsWith('</g')) stack.pop();
    else if (tag.startsWith('<g')) stack.push(mul(stack.at(-1), transform(tag.match(/transform="([^"]*)"/)?.[1] || '')));
    else out.push({ d: tag.match(/\bd="([^"]*)"/)?.[1], m: stack.at(-1) });
  }
  return out;
}
const det = m => m[0] * m[3] - m[1] * m[2];
const palmCentre = m => [-4.5 * m[0] + m[4], -4.5 * m[1] + m[5]];

test('foam-finger numbers read forwards on both X and O hands while their gloves remain mirrored', () => {
  for (const side of ['X', 'O']) {
    const drawn = paths(gearSvg(side, { hands: 'foam' }));
    const palms = drawn.filter(p => p.d.startsWith('M-14.5 8'));
    const numbers = drawn.filter(p => p.d.startsWith('M-8.5 -7.5'));
    assert.equal(palms.length, 2, `${side} has two gloves`);
    assert.equal(numbers.length, 2, `${side} has two printed ones`);
    assert.ok(det(palms[0].m) > 0 && det(palms[1].m) < 0, `${side} opposite gloves face opposite directions`);
    for (let i = 0; i < 2; i++) {
      assert.ok(det(numbers[i].m) > 0, `${side} glove ${i}: its printed 1 must not be mirrored`);
      const expected = palmCentre(palms[i].m), actual = palmCentre(numbers[i].m);
      assert.ok(actual.every((v, n) => Math.abs(v - expected[n]) < 1e-9), `${side} glove ${i}: the 1 stays centred on its palm`);
    }
  }
});
