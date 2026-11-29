// Brick Break: the computer's play. Its go is an autopilot on the paddle (rules.js brkAi): Normal's hand reacts a
// little late and aims a little off, Hard's faster and truer, tilting the paddle to send the ball at the column where
// its own target bricks are nearest the open; Easy's slower and wider. The go is worked out here, from the square as
// the computer sees it (everything in it is public), so the same move comes out of the page's worker and the
// server's bots alike.
import { brkAi, brkHand, brkLeft, brkShared } from './rules.js';

export const BRK_GAIN = { shared: 1.3, separate: 1, old: 7 };   // its own target bricks the computer breaks in a go, about (Normal: tests/sim/bricks.sim.js); old: a square from before, every brick a target
export function needs(pm, p) {
  return Math.max(1, brkLeft(pm, p) / (!pm.tg ? BRK_GAIN.old : brkShared(pm) ? BRK_GAIN.shared : BRK_GAIN.separate));
}
export function best(pm, me, rng, style, ctx) {
  const level = ctx && ctx.level === 'hard' ? 'hard' : ctx && ctx.level === 'easy' ? 'easy' : 'normal';
  const n = needs(pm, me), r = brkAi(pm, me, rng, brkHand(pm, level));
  return { move: r.move, q: r.move.end === 'clear' ? 1 : n <= 1 ? 0.6 : 0.35 / n };
}
