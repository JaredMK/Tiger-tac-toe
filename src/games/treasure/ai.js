// No tells, memory or strategy. Each remaining key has exactly the same chance,
// so every level chooses uniformly from the same public board.
import { randomMove } from './rules.js';

export const lead = () => '';
export const needs = m => Math.max(1, (m.order.length - m.used.length + 1) / 4);
export function best(m, p, rng) {
  const move = randomMove(m, p, rng);
  return { move, q: move == null ? 0 : 1 / (m.order.length - m.used.length) };
}
