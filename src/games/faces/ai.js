// Mystery Face uses only the visible board and answers. New boards ask useful
// questions, with Hard choosing the most balanced split. A weaker question still
// narrows the board. Older saved squares keep their feature-clue guessing strategy.
import { faceClues, faceLeft, faceQuestions } from './rules.js';

const clueKey = (pm, g, t) => { const m = pm.faces[g].map((v, j) => (v === pm.faces[t][j] ? 1 : 0)); return pm.clue === 'count' ? String(m.reduce((x, v) => x + v, 0)) : pm.clue === 'which' ? m.join('') : m.join('').replace(/1/g, 'x').length ? String(m.indexOf(1)) : ''; };

export function needs(pm, p) {
  const n = faceLeft(pm, p).length;
  if (pm.v >= 2) return n <= 1 ? 1 : n === 2 ? 1.5 : 1 + Math.log2(n);
  return n <= 1 ? 1 : 1 + Math.log(n) / Math.log(3.2);
}
const questionCost = q => (q.yes * q.yes + (q.count - q.yes) ** 2) / q.count;
const questionMove = q => ({ ask: { trait: q.trait, value: q.value } });
function questionBest(pm, me, rng, level, weak = false) {
  const left = faceLeft(pm, me), pick = a => a[Math.floor(rng() * a.length)];
  if (!left.length) return { move: null, q: 0 };
  const questions = faceQuestions(pm, me);
  // A guess can win immediately. At two candidates, another question always
  // requires a later guess, while even a missed guess leaves the answer certain.
  if (left.length <= 2 || !questions.length) return { move: { guess: pick(left) }, q: 1 / left.length };
  const scores = questions.map(q => ({ q, cost: questionCost(q) }));
  let choices;
  if (weak) {
    const worst = Math.max(...scores.map(s => s.cost));
    choices = scores.filter(s => s.cost >= worst - 1e-9);
  } else if (level === 'easy') choices = scores;
  else {
    const best = Math.min(...scores.map(s => s.cost));
    const margin = level === 'hard' ? 1e-9 : Math.max(0.3, left.length * 0.08);
    choices = scores.filter(s => s.cost <= best + margin);
  }
  return { move: questionMove(pick(choices).q), q: 0 };
}
export function best(pm, me, rng, style, ctx) {
  if (pm.v >= 2) return questionBest(pm, me, rng, ctx?.level || 'normal');
  const level = (ctx && ctx.level) || 'normal', left = faceLeft(pm, me), q = 1 / Math.max(1, left.length);
  const pick = a => a[Math.floor(rng() * a.length)];
  if (!left.length) { const done = new Set(faceClues(pm, me).map(c => c.f)); return { move: pick(pm.faces.map((f, i) => i).filter(i => !done.has(i))), q: 0 }; }
  if (level !== 'hard' || left.length <= 2) return { move: pick(left), q };
  let bestV = Infinity, bestI = [];
  for (const g of left) {
    const groups = new Map();                                     // the clue each possible mystery face would give this guess
    for (const t of left) { const k = clueKey(pm, g, t); groups.set(k, (groups.get(k) || 0) + 1); }
    let v = 0; for (const n of groups.values()) v += n * n;
    v = (v - 1) / left.length;                                    // the faces left on average (its own face: none)
    if (v < bestV - 1e-9) { bestV = v; bestI = [g]; } else if (Math.abs(v - bestV) <= 1e-9) bestI.push(g);
  }
  return { move: pick(bestI), q };
}
// A slip: a face not yet guessed that its clues have already ruled out (else any not yet guessed).
export function worse(pm, me, rng) {
  if (pm.v >= 2) return questionBest(pm, me, rng, 'easy', true).move;
  const done = new Set(faceClues(pm, me).map(c => c.f)), left = new Set(faceLeft(pm, me)), any = pm.faces.map((f, i) => i).filter(i => !done.has(i));
  const out = any.filter(i => !left.has(i)), from = out.length ? out : any;
  return from.length ? from[Math.floor(rng() * from.length)] : null;
}
