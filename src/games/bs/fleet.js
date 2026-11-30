// Sea Battle's shared grid (the admin's "Board mode": 'grid'): one sea for both, each side's fleet auto-placed on it
// at the deal with no two ships touching the same cell (`ships`: the admin's list of sizes, the same fleet for both).
// Both fire at the one sea in turn; a cell holding one of your own ships can't be fired at; every shot and its
// result is open to both; a ship goes public once sunk; the first to sink every ship of the other side's takes the
// square. Pure: no page, no clock; the server runs the same code.
//
// The state: { fleet: true, n, sizes, ships: { X: [[cells]...], O: [...] } (the server's alone: rules.js secret/hide;
// each side's own fleet on its own channel, sidePart/sideMerge), revealed[cell] (who fired there, else null),
// hits (the cells hit: a hit is always on the other side's ship), sunk: { X: [[cells]], O: [...] } (each side's ships
// sunk so far, public), last }.
import { randInt } from '../../core/random.js';

export const FLEET = { maxShips: 5, maxLen: 5, tries: 400 };
// The admin's list ("3,2,2") as sizes, each 1 to the sea's width, at most FLEET.maxShips; nothing usable: one ship of 3.
export function fleetSizes(v, N) {
  const a = String(v == null ? '' : v).split(/[\s,;]+/).map(Number).filter(n => Number.isInteger(n) && n >= 1 && n <= Math.min(N, FLEET.maxLen)).slice(0, FLEET.maxShips);
  return a.length ? a : [Math.min(3, N)];
}
// Every way a ship of `len` lies on an N x N sea.
export function fleetPlacements(len, N) {
  const out = [];
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (c + len <= N) out.push(Array.from({ length: len }, (_, k) => r * N + c + k));
    if (len > 1 && r + len <= N) out.push(Array.from({ length: len }, (_, k) => (r + k) * N + c));
  }
  return out;
}
// Both fleets on one sea, no cell shared: the biggest ships first, each at random among the places still free; a dead
// end starts again. Too many ships for the sea: the sizes that do not fit are left out (the fleets stay equal).
export function fleetDeal(rng, N, sizes) {
  const order = sizes.slice().sort((a, b) => b - a);
  for (let drop = 0; drop < order.length; drop++) {
    const use = order.slice(0, order.length - drop);
    for (let t = 0; t < FLEET.tries; t++) {
      const used = new Set(), ships = { X: [], O: [] };
      let ok = true;
      for (const len of use) for (const p of ['X', 'O']) {
        if (!ok) break;
        const free = fleetPlacements(len, N).filter(c => !c.some(k => used.has(k)));
        if (!free.length) { ok = false; break; }
        const pick = free[randInt(rng, free.length)];
        pick.forEach(k => used.add(k)); ships[p].push(pick);
      }
      if (ok) return { sizes: use, ships };
    }
  }
  return { sizes: [1], ships: { X: [[0]], O: [[N * N - 1]] } };
}
export const fleetOther = p => (p === 'X' ? 'O' : 'X');
export const fleetCells = list => (list || []).reduce((a, s) => a.concat(s), []);
export const fleetTotal = sizes => sizes.reduce((a, b) => a + b, 0);
// p's hits so far (the cells p fired at that were hits: all on the other side's ships).
export const fleetHitsBy = (mini, p) => (mini.hits || []).filter(k => mini.revealed[k] === p);
export function fleetCreate(type, rng, N, sizes) {
  const d = fleetDeal(rng, N, sizes);
  return { type, fleet: true, n: N, len: d.sizes[0], sizes: d.sizes, ships: d.ships, revealed: new Array(N * N).fill(null), hits: [], sunk: { X: [], O: [] }, last: null };
}
// One shot. A cell already fired at, or one of the mover's own ships: refused. A hit fires again with "Go again".
export function fleetApply(mini, p, m, idx, again) {
  const N = mini.n, ships = mini.ships || {}, mine = ships[p], theirs = ships[fleetOther(p)];
  if (!Array.isArray(mine) || !Array.isArray(theirs)) return { ok: false, reason: 'bad' };
  if (!idx(N * N)) return { ok: false, reason: 'bad' };
  if (!Array.isArray(mini.revealed) || mini.revealed.length !== N * N) mini.revealed = Array.from({ length: N * N }, (_, k) => (mini.revealed && mini.revealed[k]) || null);
  if (!Array.isArray(mini.hits)) mini.hits = [];
  mini.sunk = { X: (mini.sunk && mini.sunk.X) || [], O: (mini.sunk && mini.sunk.O) || [] };
  if (mini.revealed[m]) return { ok: false, reason: 'taken' };
  if (fleetCells(mine).includes(m)) return { ok: false, reason: 'own' };
  mini.revealed[m] = p; mini.last = m;
  const ship = theirs.find(s => s.includes(m));
  if (!ship) return { ok: true, outcome: 'continue', note: 'miss' };
  mini.hits.push(m);
  const o = fleetOther(p);
  let sunk = null;
  if (ship.every(k => mini.hits.includes(k))) { sunk = ship.slice(); mini.sunk[o].push(sunk); }
  if (fleetCells(theirs).every(k => mini.hits.includes(k))) return { ok: true, outcome: 'win', cells: fleetCells(theirs), note: 'sunk', sank: sunk };
  return { ok: true, outcome: 'continue', note: sunk ? 'sank' : 'hit', sank: sunk, again: !!again };
}
// What a side sees: the sea, the shots, the sunk ships; its own fleet only for its own side (the computer's view).
export function fleetView(mini, forSide) {
  const v = { type: 'bs', fleet: true, n: mini.n, len: mini.len, sizes: (mini.sizes || []).slice(), revealed: (mini.revealed || []).slice(), hits: (mini.hits || []).slice(), sunk: JSON.parse(JSON.stringify(mini.sunk || { X: [], O: [] })), last: Number.isInteger(mini.last) ? mini.last : null };
  if (forSide && mini.ships && Array.isArray(mini.ships[forSide])) v.mine = JSON.parse(JSON.stringify(mini.ships[forSide]));
  return v;
}
// The other side's ships still afloat, by size (the sunk ones taken off the fleet).
export function fleetAfloat(sizes, sunk) {
  const left = sizes.slice();
  for (const s of sunk || []) { const k = left.indexOf(s.length); if (k >= 0) left.splice(k, 1); }
  return left;
}
// The computer's (and its estimate's) read of the sea for side p: where the other side's ships may still lie.
// Each size still afloat, every placement clear of a miss, of p's own ships and of the sunk ships; a placement
// through the hits not yet part of a sunk ship counts many times over (the hunt round a hit).
export function fleetHeat(pm, p, mine) {
  const N = pm.n, o = fleetOther(p), own = new Set(fleetCells(mine)), sunkCells = new Set(fleetCells((pm.sunk || {})[o]));
  const hits = new Set((pm.hits || []).filter(k => pm.revealed[k] === p)), loose = [...hits].filter(k => !sunkCells.has(k));
  const blocked = k => own.has(k) || sunkCells.has(k) || (pm.revealed[k] && !hits.has(k));
  const heat = new Array(N * N).fill(0);
  for (const len of fleetAfloat(pm.sizes || [], (pm.sunk || {})[o])) {
    for (const c of fleetPlacements(len, N)) {
      if (c.some(blocked)) continue;
      const through = c.filter(k => loose.includes(k)).length;
      const w = through ? Math.pow(40, through) : 1;
      for (const k of c) if (!pm.revealed[k]) heat[k] += w;
    }
  }
  return { heat, loose, own };
}
