'use strict';
// Drop a Pin: its rules, its photos and its AI, test by test (npm test). The engine is the one the page and the server run.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), path = require('path');
const E = require('../engine.js');
const R = require('../../src/games/geopin/rules.js');
const M = require('../../src/games/geopin/meta.js');
const { PHOTOS } = require('../../src/games/geopin/photos.js');
const { LICENCES, PHOTO_BY, photoLink } = require('../../src/games/geopin/credits.js');
const { LAND, SPECKS } = require('../../src/games/geopin/land.js');
const { mapRings } = require('../../src/games/geopin/map.js');
const ROOT = path.join(__dirname, '..', '..');
const clone = v => JSON.parse(JSON.stringify(v));
const deal = (tune, seed = 'gpn') => { E.setTune('geopin', tune || null); try { return E.newMini('geopin', E.makeRng(seed)); } finally { E.setTune('geopin', null); } };
const at = (m, p, dLat = 0) => { const q = R.gpPlace(R.gpPhoto(m, p)); return { lat: q.lat + (q.lat > 0 ? -dLat : dLat), lon: q.lon }; };

test('geopin: Admin only, 1.56.0, radius by default with 500 miles and 5 guesses; never the well-known game\'s name', () => {
  assert.deepEqual([M.release, M.minVersion, M.placeholder, M.superChaos, M.format], ['admin', '1.56.0', false, false, 'shared']);
  assert.ok(E.cmpVersion(E.CLIENT_VERSION, '1.56.0') >= 0); assert.ok(E.TYPES.includes('geopin') && E.TEST_TYPES.includes('geopin') && !E.FIND_MATCH_HOLD.includes('geopin'));
  const m = deal(); assert.equal(m.mode, 'radius'); assert.deepEqual(m.guesses, []); assert.ok(m.ph >= 0 && m.ph < PHOTOS.length);
  assert.deepEqual([E.tuneDefaults('geopin').radius, E.tuneDefaults('geopin').guesses, E.tuneDefaults('geopin').target], [500, 5, 2000]);
  assert.doesNotMatch(JSON.stringify([M.info, M.explainer, M.lineupBlurb]), /guessr|street view|google/i);
});
test('geopin: every photo has its picture, its place and its credit, and the credits page names them all', () => {
  assert.equal(PHOTO_BY.length, PHOTOS.length); const page = fs.readFileSync(path.join(ROOT, 'photo-credits.html'), 'utf8');
  assert.equal(page, require('../../scripts/photo-credits.js').page(), 'node scripts/photo-credits.js');
  const names = new Set();
  PHOTOS.forEach(([lat, lon, name], i) => {
    assert.ok(Math.abs(lat) <= 78 && Math.abs(lon) <= 180 && name.length <= 30 && !/["<>]/.test(name), name); assert.ok(!names.has(name), name); names.add(name);
    const f = path.join(ROOT, 'assets', 'geopin', `${String(i + 1).padStart(3, '0')}.webp`); assert.ok(fs.statSync(f).size > 5000 && fs.statSync(f).size < 200000, f);
    const [who, lic, id] = PHOTO_BY[i]; assert.ok(who && !who.includes('@') && LICENCES[lic] && /^[0-9a-f-]{36}$/.test(id), String(who)); assert.ok(page.includes(photoLink(i).replace('&', '&amp;')));
    assert.ok([...LAND, ...SPECKS].some(([la, lo]) => R.gpMiles(la, lo, lat, lon) < 400), `the computer can reach ${name}`);
  });
  assert.equal(fs.readdirSync(path.join(ROOT, 'assets', 'geopin')).length, PHOTOS.length);
});
test('geopin: the miles, and how they are told', () => {
  assert.ok(Math.abs(R.gpMiles(40.7, -74, 51.5, -0.1) - 3460) < 15, 'New York to London'); assert.equal(R.gpMiles(10, 20, 10, 20), 0); assert.ok(R.gpMiles(0, 179, 0, -179) < 140, 'across the date line');
  assert.deepEqual([6240, 3100, 2949, 1420, 980, 960, 374, 3].map(R.gpRound), [6000, 3000, 2900, 1400, 1000, 950, 350, 50]);
});
test('geopin radius: a pin off keeps its rounded miles for both, a pin inside the radius takes the square, whoever drops it', () => {
  const m = deal(); let r = R.apply(m, 'X', at(m, 'X', 30)); assert.deepEqual([r.ok, r.outcome, r.note], [true, 'continue', 'far']);
  assert.deepEqual(m.guesses.map(g => [g.by, g.mi]), [['X', 2100]]); assert.deepEqual(R.publicView(m).guesses, m.guesses);
  r = R.apply(m, 'O', at(m, 'O', 7.5)); assert.equal(r.outcome, 'continue', '518 miles: just outside'); r = R.apply(m, 'O', at(m, 'O', 7)); assert.deepEqual([r.outcome, r.note], ['win', 'found']);
  const solo = deal(); for (let i = 0; i < 3; i++) R.apply(solo, 'X', at(solo, 'X', 40)); assert.equal(R.apply(solo, 'X', at(solo, 'X')).outcome, 'win', 'one player alone can win it');
});
test('geopin radius: the last guess gone, that player is out and the other plays on; both out is a draw; 0 is no limit', () => {
  const m = deal({ guesses: 2 }); R.apply(m, 'X', at(m, 'X', 20)); assert.equal(R.apply(m, 'X', at(m, 'X', 20)).note, 'out');
  assert.equal(R.canMove(m, 'X'), false); assert.equal(R.canMove(m, 'O'), true); assert.deepEqual(R.apply(m, 'X', at(m, 'X')), { ok: false, reason: 'out' });
  R.apply(m, 'O', at(m, 'O', 20)); const r = R.apply(m, 'O', at(m, 'O', 20)); assert.deepEqual([r.outcome, r.note], ['draw', 'tie']);
  const z = deal({ guesses: 0 }); for (let i = 0; i < 20; i++) assert.equal(R.apply(z, 'X', at(z, 'X', 20)).note, 'far'); assert.equal(R.canMove(z, 'X'), true);
});
test('geopin points: each player their own photos, never one twice; up to 1,000 by distance; the first to the target', () => {
  const m = deal({ mode: 'points' }), seen = new Set(); assert.equal(m.mode, 'points'); assert.equal(m.ph, undefined);
  for (const p of ['X', 'O']) for (let n = 0; n < 40; n++) { const k = R.gpPhoto(m, p, n); assert.ok(!seen.has(k)); seen.add(k); }
  const c = { maxPts: 1000, half: 1200 }; assert.deepEqual([R.gpPoints(c, 0), R.gpPoints(c, 1225), R.gpPoints(c, 2425)], [1000, 500, 250]); assert.ok(R.gpPoints(c, 12000) <= 10);
  let r = R.apply(m, 'X', at(m, 'X')); assert.deepEqual([r.outcome, m.score.X, m.last.pts, m.n.X], ['continue', 1000, 1000, 1]); assert.ok(R.gpShown(m.last));
  r = R.apply(m, 'X', at(m, 'X')); assert.deepEqual([r.outcome, m.score.X], ['win', 2000]);
});
test('geopin: a move that is not a place on Earth is refused and changes nothing; the same move is the same under any rng', () => {
  const m = deal(), was = clone(m);
  for (const bad of [null, 'auto', 5, [], {}, { lat: 1 }, { lat: 91, lon: 0 }, { lat: 0, lon: 181 }, { lat: NaN, lon: 0 }, { lat: '1', lon: 0 }]) { assert.equal(R.apply(m, 'X', bad, null).ok, false); assert.deepEqual(m, was); }
  const a = clone(m), b = clone(m); R.apply(a, 'X', { lat: 1.234, lon: 5.678 }, () => 0); R.apply(b, 'X', { lat: 1.234, lon: 5.678 }, () => 0.9); assert.deepEqual(a, b); assert.deepEqual([a.guesses[0].lat, a.guesses[0].lon], [1.2, 5.7]);
});
test('geopin: the place rides a move only once it is decided; the computer\'s moves are always legal and close in', () => {
  const m = deal(); R.apply(m, 'X', at(m, 'X', 30)); const f = {}; R.moveFlash(null, 'X', null, null, m, f); assert.equal(R.gpShown(f.gp), false); assert.doesNotMatch(JSON.stringify(m), new RegExp(R.gpPlace(m.ph).name));
  for (const tune of [null, { mode: 'points' }, { guesses: 0 }]) for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < 12; s++) {
    const q = deal(tune, `ai${s}`), rng = E.makeRng(`r${s}`); let p = 'X', k = 0;
    for (; k < 80; k++) { const b = E.localBest(E.publicMini(q, p), p, rng, {}, { level, until: null }), r = E.applyMove(q, p, b.move, rng); assert.ok(r.ok, JSON.stringify(b.move)); if (r.outcome !== 'continue') break; p = E.canMove(q, p === 'X' ? 'O' : 'X') ? (p === 'X' ? 'O' : 'X') : p; }
    assert.ok(k < 80, `${level} ends`);
  }
});
test('geopin: every pin the computer drops is on land the map draws, in both modes and at every level', () => {
  const inside = (lat, lon) => { let n = false; for (const r of mapRings()) for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const [x, y] = r[k], [u, v] = r[j]; if ((y > lat) !== (v > lat) && lon < (u - x) * (lat - y) / (v - y) + x) n = !n; } return n; };
  assert.ok(!inside(0, -30) && !inside(30, -150) && inside(48.9, 2.3) && inside(-21.1, 55.5), 'the seas, Paris, Réunion');
  assert.ok(LAND.length > 2000); const keys = L => new Set(L.map(([la, lo]) => { assert.ok(inside(la, lo), `${la}, ${lo}`); return `${la},${lo}`; })), land = keys(LAND), specks = keys(SPECKS);
  for (const tune of [null, { mode: 'points' }]) for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < 40; s++) {
    const m = deal(tune, `land${s}`), rng = E.makeRng(`l${s}`);
    let near = false; for (let k = 0; k < 6; k++) { const p = k % 2 ? 'O' : 'X', { move } = E.localBest(E.publicMini(m, p), p, rng, {}, { level, until: null }); const at = `${move.lat},${move.lon}`; assert.ok(land.has(at) || (specks.has(at) && !tune && near), JSON.stringify(move)); if (R.apply(m, p, move).outcome !== 'continue') break; near = near || m.last.mi <= 1500; }
  }
});
test('geopin: the explainer says the mode it is dealt in', () => {
  const d = E.tuneDefaults('geopin'); assert.match(M.explainVars(d).winText, /500 miles/); assert.match(M.explainVars(d).playText, /5 guesses/); assert.match(M.explainVars({ ...d, mode: 'points' }).winText, /2,000 points/);
});
