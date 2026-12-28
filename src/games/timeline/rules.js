// History Line (id `timeline`): the rules (pure: no page, no clock; the server runs the same code).
// One shared line of events in the order they happened, starting with one event. Each player holds `hand` events
// (their years not shown). A move places one of the mover's events in the line, `{ c, at }`: the event (its number in
// events.js) and the gap it goes in (0 before the first, `line.length` after the last). RIGHT (its year is no earlier
// than the event before the gap and no later than the one after; equal years fit either way): it stays, and the hand
// is one fewer. WRONG: it goes to its own place in the line and the mover draws a new event (drawn with the move's
// rng from the events not yet out, so nothing is known before it is dealt). First to empty their hand takes the
// square. Nothing is hidden in the square (the hands are on show to both; the years are in events.js).
import { needRng, randInt } from '../../core/random.js';
import { freshest } from '../../core/recentwords.js';
import { tune, tuneLive } from '../../core/tune.js';
import { EVENTS } from './events.js';

// A placement's moments, ms from the move (view.js and the stylesheet's [timeline] block mirror them): the event set
// in the gap chosen, a beat, then its year shown (right: it stays; wrong: it is gone from there and lands in its own
// place `move` later), then the new event dealt into the hand.
export const TLT = { place: 260, judge: 520, move: 460, deal: 300, hold: 420, win: 400 };
export const tlYear = id => EVENTS[id][0];
export const tlCfg = mini => { const t = tune(mini); return { hand: mini.start || Math.max(1, Math.min(7, Math.round(Number(t.hand)) || 5)), ai: { easy: t.aiErrEasy, normal: t.aiErr, hard: t.aiErrHard } }; };
const other = p => (p === 'X' ? 'O' : 'X');
// The bank by era, and how often each era comes up (out of the sum): about even over history, so the many events since
// 1960 do not crowd every line into the same few decades.
const ERA = [[-Infinity, 15], [1500, 19], [1700, 19], [1800, 18], [1850, 24], [1900, 21], [1930, 23], [1960, 18], [1980, 14], [2000, 15]];
const BANK = ERA.map(([from], k) => EVENTS.map((e, i) => i).filter(i => tlYear(i) >= from && (k === ERA.length - 1 || tlYear(i) < ERA[k + 1][0])));
// The next event for a square with `out` already in it: an era by its share, then one of that era's, never of a year the
// square has already, and none the players had lately (`seen`, the latest first: core/recentwords.js) while there are others.
export function tlDraw(rng, out, seen) {
  const years = new Set(out.map(tlYear)), left = BANK.map(ids => ids.filter(i => !years.has(tlYear(i)))), total = ERA.reduce((n, [, w], k) => n + (left[k].length ? w : 0), 0);
  if (!total) return null;
  let r = randInt(rng, total), k = 0;
  while (!left[k].length || r >= ERA[k][1]) { if (left[k].length) r -= ERA[k][1]; k++; }
  const pool = freshest(left[k], seen, i => i, 0.25);
  return pool[randInt(rng, pool.length)];
}
export function create(type, rng, opts) {
  const r = needRng(rng), n = Math.max(1, Math.min(7, Math.round(Number(tuneLive(type).hand)) || 5)), ids = [], seen = opts && opts.skip && opts.skip.e;
  while (ids.length < 1 + 2 * n) ids.push(tlDraw(r, ids, seen));
  return { type, v: 1, seed: randInt(r, 1e9), start: n, line: [ids[0]], hand: { X: ids.slice(1, 1 + n), O: ids.slice(1 + n, 1 + 2 * n) }, moves: 0, last: null };
}
// Whether an event of year y fits the gap `at` of a line.
export function tlFits(line, y, at) { return at >= 0 && at <= line.length && (at === 0 || tlYear(line[at - 1]) <= y) && (at === line.length || y <= tlYear(line[at])); }
// An event's own place in a line: the gap after every event no later than it.
export function tlPlace(line, y) { let k = 0; while (k < line.length && tlYear(line[k]) <= y) k++; return k; }
export function apply(mini, p, m, rng, idx, x, skip) {   // skip: the match's events dealt lately (core/minis.js applyMove)
  const hand = mini.hand[p];
  if (!m || typeof m !== 'object' || !Number.isInteger(m.c) || !hand.includes(m.c) || !Number.isInteger(m.at) || m.at < 0 || m.at > mini.line.length) return { ok: false, reason: 'bad' };
  const y = tlYear(m.c), ok = tlFits(mini.line, y, m.at), pos = ok ? m.at : tlPlace(mini.line, y), from = hand.length;
  hand.splice(hand.indexOf(m.c), 1);
  mini.line.splice(pos, 0, m.c);
  let drew = null;
  if (!ok) {                                                      // wrong: a new event from those not yet out
    drew = tlDraw(needRng(rng), mini.line.concat(mini.hand.X, mini.hand.O), skip && skip.e);
    if (drew != null) hand.push(drew);
  }
  mini.moves += 1;
  mini.last = { by: p, c: m.c, at: m.at, pos, ok, drew, from, to: hand.length, n: mini.moves };
  if (!hand.length) return { ok: true, outcome: 'win', note: 'out' };
  return { ok: true, outcome: 'continue', note: ok ? 'right' : 'wrong' };
}
export function timeoutClose(mini, p) { return null; }          // (a placement is one move: nothing is ever under way)
export function publicView(mini) { return JSON.parse(JSON.stringify(mini)); }   // (nothing hidden)
export function randomMove(mini, p, rng, from, empties) { const r = needRng(rng), h = mini.hand[p]; return h.length ? { c: h[randInt(r, h.length)], at: randInt(r, mini.line.length + 1) } : null; }
export function moveFlash(m, p, range, bjFrom, mini, flash) { flash.hy = JSON.parse(JSON.stringify(mini.last)); }
export const tlMs = l => TLT.place + TLT.judge + (l && !l.ok ? TLT.move + (l.drew != null ? TLT.deal : 0) : 0);   // a placement, played
export function flashMs(f, winLen, won) { return tlMs(f.hy) + TLT.hold + (won ? TLT.win : 0); }
