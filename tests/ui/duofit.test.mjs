// Whether a window has room for two panels (ui/duofit.js): by its own size and safe areas, never by a device.
import test from 'node:test';
import assert from 'node:assert/strict';
import { duoFits } from '../../src/ui/duofit.js';

test('two panels: every phone one, an unfolded phone and an iPad two, a narrow iPad window one', () => {
  for (const [w, h] of [[320, 568], [390, 844], [440, 956], [466, 678], [382, 580], [507, 1024]]) assert.equal(duoFits(w, h), false, `${w}x${h}`);
  assert.equal(duoFits(844, 390), false, 'a phone on its side: too short');
  for (const [w, h] of [[669, 867], [951, 585], [744, 1133], [820, 1180], [1180, 820], [1024, 1366], [678, 1032]]) assert.equal(duoFits(w, h), true, `${w}x${h}`);
});
test('a safe area down one side is taken off that half', () => {
  assert.equal(duoFits(951, 669, 0, 60), true);
  assert.equal(duoFits(660, 900, 0, 0), true);
  assert.equal(duoFits(660, 900, 0, 20), false, 'the half beside the camera would be too narrow');
});
