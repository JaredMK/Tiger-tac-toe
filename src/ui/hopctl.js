// Road Hop's controls (December 2026): the player's own choice, kept on this device (KEY + '.hopctl'): 'pad', the
// on-screen arrow buttons under the road (the default), or 'swipe' (Settings' Road Hop row: ui/settings.js). And the
// swipe itself, pure, so it can be tested: swipeDir (which way a movement points, once it is far enough and clear
// enough), swipeStart/swipeMove (one finger's drag, hop by hop) and swipeTap (a press that never moved).
import { KEY } from './config.js';

const HOP_KEY = KEY + '.hopctl';
export const HOP_CTLS = ['pad', 'swipe'];
export let hopCtl = (() => { try { return localStorage.getItem(HOP_KEY) === 'swipe' ? 'swipe' : 'pad'; } catch (e) { return 'pad'; } })();
export function setHopCtl(v) { hopCtl = v === 'swipe' ? 'swipe' : 'pad'; try { localStorage.setItem(HOP_KEY, hopCtl); } catch (e) { /* no storage: this visit */ } return hopCtl; }

// min: px a finger moves before a swipe counts (16 before); ratio: how far the longer axis must lead the shorter while
// the movement is still short; sure: past this length the longer axis decides, whatever the ratio; again: px further
// the same way, finger still down, for another hop (16 before: a long swipe hopped twice by accident); drift: the
// share of a swipe's length its sideways wander may take without counting as a turn; tap, tapMs: a press that moved
// no further and lasted no longer is a tap.
export const SWIPE = { min: 13, ratio: 1.2, sure: 26, again: 30, drift: 0.6, tap: 9, tapMs: 400 };
// Which way (0 up, 1 right, 2 down, 3 left) the movement (dx, dy) points, or null while it is too short or too
// diagonal to say. `min` is the length it needs.
export function swipeDir(dx, dy, min = SWIPE.min) {
  const ax = Math.abs(dx), ay = Math.abs(dy), long = Math.max(ax, ay), short = Math.min(ax, ay);
  if (!(long >= min)) return null;
  if (long < short * SWIPE.ratio && long < Math.max(SWIPE.sure, min)) return null;
  return ax > ay ? (dx > 0 ? 1 : 3) : (dy < 0 ? 0 : 2);
}
const VEC = [[0, -1], [1, 0], [0, 1], [-1, 0]];
// One finger's drag: swipeStart where it went down, swipeMove at every movement: the hop it asks for now, or null.
// The first hop comes as soon as the finger has gone SWIPE.min in a clear direction (while it is still down: a quick
// flick is never lost). After it, the drag is armed again from where it fired: the same way again takes SWIPE.again
// more; any other way (back, or a turn) takes SWIPE.min from the furthest the finger got, and the sideways wander of
// a long swipe is forgiven (it never counts towards a turn).
export function swipeStart(x, y, t = 0) { return { x, y, x0: x, y0: y, t0: t, dir: null, run: 0, hops: 0 }; }
export function swipeMove(s, x, y) {
  const fire = d => { s.dir = d; s.x = x; s.y = y; s.run = 0; s.hops++; return d; };
  if (s.dir == null) { const d = swipeDir(x - s.x, y - s.y); return d == null ? null : fire(d); }
  const v = VEC[s.dir], on = (x - s.x) * v[0] + (y - s.y) * v[1];
  if (on > 0) {                                                     // further the same way: the anchor follows it, and takes up the wander
    s.run += on;
    if (v[0]) { s.x = x; s.y += Math.max(-on * SWIPE.drift, Math.min(on * SWIPE.drift, y - s.y)); } else { s.y = y; s.x += Math.max(-on * SWIPE.drift, Math.min(on * SWIPE.drift, x - s.x)); }
    if (s.run >= SWIPE.again) return fire(s.dir);
  }
  const d = swipeDir(x - s.x, y - s.y);
  return d == null || d === s.dir ? null : fire(d);
}
// A press let go at (x, y) after `ms`: a tap, if it never hopped, hardly moved and was short.
export function swipeTap(s, x, y, ms) { return !!s && !s.hops && Math.hypot(x - s.x0, y - s.y0) <= SWIPE.tap && ms <= SWIPE.tapMs; }
