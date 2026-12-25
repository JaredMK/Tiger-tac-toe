// Squad Up's counting (Beam Down shared it until December 2026). It is played on spots that each count for the one, two or three
// areas they touch (`spots[i].r`), a placement putting some number of the mover's troops on a free spot; an area is held
// by whoever has more troops counting there. A square's record: `own` a character a spot ('.', 'X' or 'O'), `num` the troops
// on each, `total` the placements the square lasts.
import { other } from '../../core/util.js';

// Every area: the troops counting there, its leader, and whether it is locked: `future` is the most each placement still
// to come could put down, and nobody has to take turns in a square (a player may be busy elsewhere on the board), so an area is
// safe only once the other side could not draw level there with every placement left, on the free spots that touch it.
export function troopTally(areas, spots, own, num, future) {
  const t = Array.from({ length: areas }, () => ({ X: 0, O: 0, free: 0 }));
  spots.forEach((s, i) => { for (const g of s.r) { if (own[i] === '.') t[g].free++; else t[g][own[i]] += num[i]; } });
  const big = future.slice().sort((a, b) => b - a);
  for (const a of t) {
    let can = 0; for (let j = 0; j < Math.min(a.free, big.length); j++) can += big[j];
    a.can = can; a.lead = a.X === a.O ? null : a.X > a.O ? 'X' : 'O';
    a.lock = a.lead && Math.abs(a.X - a.O) > can ? a.lead : null;
  }
  return t;
}
// Locked areas to take the square at once: more than half.
export const troopNeed = areas => Math.floor(areas / 2) + 1;
// How a square stands: more than half the areas locked takes it at once ('locked'); with nothing left to place, whoever
// holds more areas ('most'), and level on areas whoever has more troops counting, all the areas together ('more'); level there too,
// a draw ('tie'). (Without the count of troops a third of the squares between good players ended level.)
export function troopResult(tal, left) {
  const need = troopNeed(tal.length), locks = { X: 0, O: 0 }, held = { X: 0, O: 0 };
  for (const a of tal) { if (a.lock) locks[a.lock]++; if (a.lead) held[a.lead]++; }
  for (const p of ['X', 'O']) if (locks[p] >= need) return { win: p, note: 'locked', locks, held };
  if (left > 0) return { win: null, note: null, locks, held };
  if (held.X !== held.O) return { win: held.X > held.O ? 'X' : 'O', note: 'most', locks, held };
  const d = tal.reduce((n, a) => n + a.X - a.O, 0);
  return d ? { win: d > 0 ? 'X' : 'O', note: 'more', locks, held } : { win: null, note: 'tie', locks, held };
}
export const troopsDown = own => own.length - [...own].filter(c => c === '.').length;
export const troopPut = (st, i, p, n) => ({ ...st, own: st.own.slice(0, i) + p + st.own.slice(i + 1), num: st.num.map((v, j) => (j === i ? n : v)) });

// The computer's view of a square: each side's chance of holding each area, from its lead against what may still land
// there (`avg`: the troops each placement to come puts down on average), then p's chance of holding more areas than the
// other side, less the other side's: -1 to 1.
export function troopEval(areas, spots, own, num, avg, future, p) {
  const tal = troopTally(areas, spots, own, num, future), q = other(p), res = troopResult(tal, avg.length);
  if (res.win) return res.win === p ? 1 : -1;
  if (res.note === 'tie') return 0;
  const free = Math.max(1, [...own].filter(c => c === '.').length), m2 = avg.reduce((s, v) => s + v * v, 0) / free;   // a free spot's share of what is to come, squared
  let d = new Map([[0, 1]]);
  for (const a of tal) {
    const spread = Math.sqrt(a.free * m2) || 1e-6, w = a.lock ? (a.lock === p ? 1 : 0) : 1 / (1 + Math.exp(-1.6 * (a[p] - a[q]) / spread)), nx = new Map();
    for (const [k, v] of d) { nx.set(k + 1, (nx.get(k + 1) || 0) + v * w); nx.set(k - 1, (nx.get(k - 1) || 0) + v * (1 - w)); }
    d = nx;
  }
  let s = 0; for (const [k, v] of d) s += k > 0 ? v : k < 0 ? -v : 0;
  return s;
}
