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
const { noteDealt } = require('../../src/core/recentwords.js');
const { mapRings } = require('../../src/games/geopin/map.js');
const ROOT = path.join(__dirname, '..', '..');
const clone = v => JSON.parse(JSON.stringify(v));
const deal = (tune, seed = 'gpn') => { E.setTune('geopin', tune || null); try { return E.newMini('geopin', E.makeRng(seed)); } finally { E.setTune('geopin', null); } };
const at = (m, p, dLat = 0) => { const q = R.gpPlace(m.ph); return { lat: q.lat + (q.lat > 0 ? -dLat : dLat), lon: q.lon }; };
const R0 = E.makeRng('moves');                                   // (each guess's next photo)
const go = (m, p, dLat, skip) => R.apply(m, p, at(m, p, dLat), R0, null, undefined, skip);

test('geopin: Admin only, radius by default with 500 miles and no limit of guesses; never the well-known game\'s name', () => {
  assert.deepEqual([M.release, M.placeholder, M.superChaos, M.format], ['admin', false, false, 'shared']);
  assert.ok(E.cmpVersion(M.minVersion, '1.68.0') >= 0 && E.cmpVersion(E.CLIENT_VERSION, M.minVersion) >= 0); assert.ok(E.TYPES.includes('geopin') && E.TEST_TYPES.includes('geopin') && !E.FIND_MATCH_HOLD.includes('geopin'));
  const m = deal(); assert.equal(m.mode, 'radius'); assert.deepEqual([m.v, m.guesses, m.used], [2, [], [m.ph]]); assert.ok(m.ph >= 0 && m.ph < PHOTOS.length);
  assert.deepEqual([E.tuneDefaults('geopin').radius, E.tuneDefaults('geopin').guesses, E.tuneDefaults('geopin').target], [500, 0, 2000]);
  assert.doesNotMatch(JSON.stringify([M.info, M.explainer, M.lineupBlurb]), /guessr|street view|google/i);
});
test('geopin: every photo has its picture, its place and its credit, and the credits page names them all', () => {
  assert.equal(PHOTO_BY.length, PHOTOS.length); const page = fs.readFileSync(path.join(ROOT, 'photo-credits.html'), 'utf8');
  assert.equal(page, require('../../scripts/photo-credits.js').page(), 'node scripts/photo-credits.js');
  const names = new Map(), ids = new Set(); assert.ok(PHOTOS.length >= 600, 'a big library');
  PHOTOS.forEach(([lat, lon, name], i) => {
    assert.ok(Math.abs(lat) <= 78 && Math.abs(lon) <= 180 && name.length <= 30 && !/["<>]/.test(name), name); names.set(name, (names.get(name) || 0) + 1); assert.ok(names.get(name) <= 3, name);
    const f = path.join(ROOT, 'assets', 'geopin', `${String(i + 1).padStart(3, '0')}.webp`); assert.ok(fs.statSync(f).size > 5000 && fs.statSync(f).size < 200000, f);
    const [who, lic, id] = PHOTO_BY[i]; assert.ok(who && !who.includes('@') && LICENCES[lic] && /^[0-9a-f-]{36}$/.test(id), String(who)); assert.ok(!ids.has(id), `the same picture twice: ${name}`); ids.add(id); assert.ok(page.includes(photoLink(i).replace('&', '&amp;')));
    assert.ok([...LAND, ...SPECKS].some(([la, lo]) => R.gpMiles(la, lo, lat, lon) < 400), `the computer can reach ${name}`);
  });
  assert.equal(fs.readdirSync(path.join(ROOT, 'assets', 'geopin')).length, PHOTOS.length);
});
test('geopin: the miles, and how they are told', () => {
  assert.ok(Math.abs(R.gpMiles(40.7, -74, 51.5, -0.1) - 3460) < 15, 'New York to London'); assert.equal(R.gpMiles(10, 20, 10, 20), 0); assert.ok(R.gpMiles(0, 179, 0, -179) < 140, 'across the date line');
  assert.deepEqual([6240, 3100, 2949, 1420, 980, 960, 374, 3].map(R.gpRound), [6000, 3000, 2900, 1400, 1000, 950, 350, 50]);
});
test('geopin radius: a new photo for every guess, whoever makes it; inside the radius takes the square', () => {
  const m = deal(), first = m.ph; let r = go(m, 'X', 30); assert.deepEqual([r.ok, r.outcome, r.note], [true, 'continue', 'far']);
  assert.deepEqual([m.last.ph, m.last.mi, m.guesses.map(g => [g.by, g.mi])], [first, 2100, [['X', 2100]]]); assert.notEqual(m.ph, first); assert.deepEqual(m.used, [m.ph, first]);
  r = go(m, 'O', 7.5); assert.equal(r.outcome, 'continue', '518 miles: just outside'); r = go(m, 'O', 7); assert.deepEqual([r.outcome, r.note, m.last.hit], ['win', 'found', 1]);
  const solo = deal(); for (let i = 0; i < 30; i++) go(solo, 'X', 40); assert.equal(new Set(solo.used).size, 31, 'none twice'); assert.equal(solo.guesses.length, R.PINS); assert.equal(go(solo, 'X', 0).outcome, 'win', 'one player alone can win it');
});
test('geopin radius: with a limit, the last guess gone, that player is out and the other plays on; both out is a draw', () => {
  const m = deal({ guesses: 2 }); go(m, 'X', 20); assert.equal(go(m, 'X', 20).note, 'out');
  assert.equal(R.canMove(m, 'X'), false); assert.equal(R.canMove(m, 'O'), true); assert.deepEqual(go(m, 'X', 0), { ok: false, reason: 'out' });
  go(m, 'O', 20); const r = go(m, 'O', 20); assert.deepEqual([r.outcome, r.note], ['draw', 'tie']);
  const z = deal(); for (let i = 0; i < 20; i++) assert.equal(go(z, 'X', 20).note, 'far'); assert.equal(R.canMove(z, 'X'), true);
});
test('geopin points: a new photo every guess; up to 1,000 by distance; the first to the target', () => {
  const m = deal({ mode: 'points' }), first = m.ph; assert.equal(m.mode, 'points');
  const c = { maxPts: 1000, half: 1200 }; assert.deepEqual([R.gpPoints(c, 0), R.gpPoints(c, 1225), R.gpPoints(c, 2425)], [1000, 500, 250]); assert.ok(R.gpPoints(c, 12000) <= 10);
  let r = go(m, 'X', 0); assert.deepEqual([r.outcome, m.score.X, m.last.pts, m.n.X], ['continue', 1000, 1000, 1]); assert.notEqual(m.ph, first);
  r = go(m, 'X', 0); assert.deepEqual([r.outcome, m.score.X], ['win', 2000]);
});
test('geopin: no photo a player has had comes back, over many squares, until they have had every one; then the oldest first', () => {
  const skip = E.readWords(null), seen = new Set(), n = PHOTOS.length; let last = null;
  const note = m => { assert.ok(!seen.has(m.ph), `photo ${m.ph} again after ${seen.size}`); seen.add(m.ph); };
  while (seen.size < n) {
    const m = E.newMini('geopin', R0, { skip }); note(m);
    for (let k = 0; k < 6 && seen.size < n; k++) { R.apply(m, k % 2 ? 'O' : 'X', { lat: -50, lon: k }, R0, null, undefined, skip); if (m.last.hit) break; const s = { squares: [], skip }; noteDealt(s.skip, m); note(m); }
    last = m;
  }
  assert.equal(skip.p.length, n); assert.deepEqual(E.readWords(E.packWords(skip)).p, skip.p, 'and the whole list is kept');
  const old = new Set(skip.p.slice(-Math.ceil(n * 0.1))); for (let k = 0; k < 40; k++) assert.ok(old.has(R.gpDraw(R0, skip.p)), 'one of those seen longest ago'); assert.ok(last);
});
test('geopin: a match notes every photo it shows, on one phone and online, where no phone is sent the list', () => {
  const st = E.newMatch(E.makeRng('gp-m'), { games: ['geopin'], vs: 'cpu' }); assert.equal(st.squares.length, 9);
  const rec = E.newOnlineMatch({ names: { X: 'A', O: 'B' }, games: Object.fromEntries(E.TYPES.map(t => [t, t === 'geopin'])), timer: 30 }, E.makeRng('gp-o'), 'gp', 0, { h: [], w: [], v: [], p: [1, 2, 3] });
  const ph = rec.state.squares.map(q => q.mini.ph); assert.equal(new Set(ph).size, 9, 'nine squares, nine photos'); for (const k of ph) assert.ok(![1, 2, 3].includes(k));
  assert.deepEqual(new Set(rec.secrets.skip.fresh.p), new Set(ph)); delete rec.secrets.skip.fresh;
  const p = rec.state.turn, r = E.applyOnlineMove(rec, p, 0, { lat: -50, lon: 0 }, E.makeRng('mv'), {}); assert.ok(r.ok, r.reason);
  const now = r.rec.state.squares[0].mini.ph; assert.ok(!ph.includes(now) && r.rec.secrets.skip.fresh.p.includes(now)); assert.ok(!JSON.stringify(r.rec.state).includes('"skip"'));
});
test('geopin: a move that is not a place on Earth is refused and changes nothing', () => {
  const m = deal(), was = clone(m);
  for (const bad of [null, 'auto', 5, [], {}, { lat: 1 }, { lat: 91, lon: 0 }, { lat: 0, lon: 181 }, { lat: NaN, lon: 0 }, { lat: '1', lon: 0 }]) { assert.equal(R.apply(m, 'X', bad, null).ok, false); assert.deepEqual(m, was); }
  R.apply(m, 'X', { lat: -48.234, lon: -100.678 }, R0); assert.deepEqual([m.guesses[0].lat, m.guesses[0].lon], [-48.2, -100.7]);
});
test('geopin: a square from before (one photo, or a pile by its seed) plays on with a new photo every guess', () => {
  const a = { type: 'geopin', mode: 'radius', ph: 7, guesses: [{ by: 'X', lat: 0, lon: 0, mi: 3000 }], last: { by: 'X', ph: 7, lat: 0, lon: 0, mi: 3000 } }, b = { type: 'geopin', mode: 'points', seed: 987654321, score: { X: 500, O: 0 }, n: { X: 1, O: 0 }, last: null };
  for (const m of [a, b]) { E.upgradeMini(m); assert.deepEqual([m.v, m.used, m.guesses, m.n.X, m.seed], [2, [m.ph], [], 1, undefined]); const was = m.ph; assert.ok(R.apply(m, 'O', { lat: -50, lon: 0 }, R0).ok); assert.notEqual(m.ph, was); }
  assert.equal(b.score.X, 500);
});
test('geopin: the computer\'s moves are always legal and its squares end', () => {
  for (const tune of [null, { mode: 'points' }, { guesses: 5 }]) for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < 12; s++) {
    const q = deal(tune, `ai${s}`), rng = E.makeRng(`r${s}`); let p = 'X', k = 0;
    for (; k < 300; k++) { const b = E.localBest(E.publicMini(q, p), p, rng, {}, { level, until: null }), r = E.applyMove(q, p, b.move, rng); assert.ok(r.ok, JSON.stringify(b.move)); if (r.outcome !== 'continue') break; p = E.canMove(q, p === 'X' ? 'O' : 'X') ? (p === 'X' ? 'O' : 'X') : p; }
    assert.ok(k < 300, `${level} ends`);
  }
});
test('geopin: every pin the computer drops is on land the map draws, in both modes and at every level', () => {
  const inside = (lat, lon) => { let n = false; for (const r of mapRings()) for (let k = 0, j = r.length - 1; k < r.length; j = k++) { const [x, y] = r[k], [u, v] = r[j]; if ((y > lat) !== (v > lat) && lon < (u - x) * (lat - y) / (v - y) + x) n = !n; } return n; };
  assert.ok(!inside(0, -30) && !inside(30, -150) && inside(48.9, 2.3) && inside(-21.1, 55.5), 'the seas, Paris, Réunion');
  assert.ok(LAND.length > 2000); const keys = L => new Set(L.map(([la, lo]) => { assert.ok(inside(la, lo), `${la}, ${lo}`); return `${la},${lo}`; })), land = keys(LAND); keys(SPECKS);
  for (const tune of [null, { mode: 'points' }]) for (const level of ['easy', 'normal', 'hard']) for (let s = 0; s < 40; s++) {
    const m = deal(tune, `land${s}`), rng = E.makeRng(`l${s}`);
    for (let k = 0; k < 6; k++) { const p = k % 2 ? 'O' : 'X', { move } = E.localBest(E.publicMini(m, p), p, rng, {}, { level, until: null }); assert.ok(land.has(`${move.lat},${move.lon}`), JSON.stringify(move)); if (R.apply(m, p, move, rng).outcome !== 'continue') break; }
  }
});
test('geopin: the explainer says the mode it is dealt in', () => {
  const d = E.tuneDefaults('geopin'); assert.match(M.explainVars(d).winText, /500 miles/); assert.match(M.explainVars(d).playText, /new photo/); assert.doesNotMatch(M.explainVars(d).playText, /guesses/); assert.match(M.explainVars({ ...d, guesses: 5 }).playText, /5 guesses/); assert.match(M.explainVars({ ...d, mode: 'points' }).winText, /2,000 points/);
});
