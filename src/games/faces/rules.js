// Mystery Face uses separate question boards in v2. Each player asks one feature or guesses.
// Only the server holds target indices. Saved v1 squares retain their original clue-based rules.
// The legacy rules below describe the v1 board. All rules are pure and run on the server.
// A board of faces (`faces[i]`: the kind of each of its features, e.g. [hat, eyes, mouth, colour, collar]), no two the
// same. Separate (the default): each player has a mystery face of their own among them (`tg.X`, `tg.O`: never the same
// face; hidden, the server's alone online: `secret`/`hide`); a move guesses one face (its number) and the clue comes
// back: for each feature, whether the mystery face has the same kind (`g[p]`: [{ f, m: [0/1 a feature] }]). The clues
// are open (they say nothing of the other player's face). A player who guesses their own mystery face takes the
// square. Shared (`boards`): one mystery face, every clue on show for both, the first to guess it wins.
// The deal draws faces so that every feature's kinds are spread evenly (no kind much rarer than another).
import { needRng, randInt, shuffle } from '../../core/random.js';
import { tuneLive } from '../../core/tune.js';

export const FACES = { names: ['hat', 'eyes', 'mouth', 'colour', 'collar'], flip: 240, mark: 170, hold: 520 };   // ms: the guessed face popping, each feature's mark after it, the clue on show
export const FACE_TRAITS = [
  { key: 'hat', label: 'Hat', values: ['No hat', 'Cap', 'Top hat', 'Beanie'] },
  { key: 'glasses', label: 'Glasses', values: ['No glasses', 'Round', 'Square', 'Sunglasses'] },
  { key: 'glassesColor', label: 'Glasses colour', values: ['No glasses', 'Black', 'Blue', 'Purple'] },
  { key: 'skin', label: 'Skin colour', values: ['Pink', 'Blue', 'Green', 'Yellow'] },
  { key: 'hair', label: 'Hair', values: ['Short', 'Long', 'Curly', 'Bald'] },
  { key: 'mouth', label: 'Mouth', values: ['Smile', 'Straight', 'Open', 'Frown'] }
].map(t => ({ ...t, name: t.label }));
// A question or a guess played out (ms from the move): the question pops up, the mystery card thinks, the answer lands on
// it, then the faces it rules out go down one after another, and the count is left on show.
export const FACE_ASK = { think: 1000, answer: 1900, sort: 2700, gap: 110, span: 900, fold: 300, hold: 1100, won: 700 };
export function faceAskTimes(l) {
  const n = l.removed?.length || 0, gap = n > 1 ? Math.min(FACE_ASK.gap, FACE_ASK.span / (n - 1)) : 0, down = k => Math.round(FACE_ASK.sort + k * gap);
  const end = n ? down(n - 1) + FACE_ASK.fold : FACE_ASK.sort;
  return { think: FACE_ASK.think, answer: FACE_ASK.answer, down, end, ms: end + FACE_ASK.hold };
}
const modern = m => m.v >= 2 && !!m.boards;
let facePool;
function pool() {
  if (facePool) return facePool;
  facePool = [];
  for (let hat = 0; hat < 4; hat++) for (let glasses = 0; glasses < 4; glasses++)
    for (const colour of glasses ? [1, 2, 3] : [0])
      for (let skin = 0; skin < 4; skin++) for (let hair = 0; hair < 4; hair++) for (let mouth = 0; mouth < 4; mouth++)
        facePool.push([hat, glasses, colour, skin, hair, mouth]);
  return facePool;
}
export function create(type, rng) {
  const r = needRng(rng), n = tuneLive(type).faces;
  const X = shuffle(pool().slice(), r).slice(0, n).map(f => f.slice());
  // Excluding one X face guarantees genuinely different boards, even for a constant test RNG.
  const skip = X[0].join(',');
  const O = shuffle(pool().filter(f => f.join(',') !== skip), r).slice(0, n).map(f => f.slice());
  return { type, v: 2, sep: true, boards: { X, O }, tg: { X: randInt(r, n), O: randInt(r, n) }, g: { X: [], O: [] }, last: null };
}
export const faceBoard = (m, p) => modern(m) ? m.boards[p] : m.faces;
export const faceAsked = (m, p, trait, value) => modern(m) && m.g[p].some(c => c.kind === 'ask' && c.trait === trait && c.value === value);
export function faceQuestions(m, p) {
  if (!modern(m)) return [];
  const left = faceLeft(m, p), board = faceBoard(m, p), count = left.length, out = [];
  FACE_TRAITS.forEach((t, trait) => t.values.forEach((_, value) => {
    if (faceAsked(m, p, trait, value)) return;
    const yes = left.filter(i => board[i][trait] === value).length;
    if (yes && yes < count) out.push({ trait, value, yes, count, left: left.slice() });
  }));
  return out;
}
export function createLegacy(type, rng) {
  const t = tuneLive(type), r = needRng(rng), T = t.traits, V = t.vals, n = Math.min(t.faces, V ** T), seen = new Set(), faces = [];
  // each face: its features drawn from decks that hold every kind as often (so the kinds stay even), no face twice
  const decks = Array.from({ length: T }, () => shuffle(Array.from({ length: Math.ceil(n / V) * V }, (_, k) => k % V), r));
  for (let i = 0; i < n; i++) {
    let f = decks.map(d => d[i]);
    for (let k = 0; k < 200 && seen.has(f.join('')); k++) f = f.map((v, j) => (randInt(r, T) === j || k > 40 ? randInt(r, V) : v));
    seen.add(f.join('')); faces.push(f);
  }
  const sep = t.boards !== 'shared', a = randInt(r, n); let b = randInt(r, n - 1); if (b >= a) b++;
  return { type, v: 1, sep, clue: ['one', 'count', 'which'].includes(t.clue) ? t.clue : 'which', faces, tg: sep ? { X: a, O: b } : a, g: { X: [], O: [] }, last: null };
}
export const faceClue = (faces, guess, target) => faces[guess].map((v, j) => (v === faces[target][j] ? 1 : 0));
// The clues p goes by: their own (a mystery face each), or everyone's (one for both).
export const faceClues = (mini, p) => (modern(mini) || mini.sep ? mini.g[p] : mini.g.X.concat(mini.g.O));
// The faces still possible for p: every clue so far says of them what it said. A clue is one of three kinds
// (`mini.clue`): 'which' (the default): a tick or a cross on every feature (`m`); 'one': one feature the guess shares with the mystery face (`j`; -1: none in common; of
// several, one the player has not been shown yet); 'count': how many features match (`n`); 'which': a tick or a cross
// on every feature (`m`).
const sum = m => m.reduce((x, v) => x + v, 0);
export function faceFits(mini, i, c) {
  if (c.f === i) return false;
  const m = mini.faces[c.f].map((v, j) => (v === mini.faces[i][j] ? 1 : 0));
  if (mini.clue === 'count') return sum(m) === c.n;
  if (mini.clue === 'which') return m.every((v, j) => v === c.m[j]);
  return c.j < 0 ? sum(m) === 0 : m[c.j] === 1;
}
// What p knows of their mystery face for sure: for each feature, its kind (-1 not known yet).
export function faceKnown(mini, p) {
  if (modern(mini)) {
    const board = faceBoard(mini, p), left = faceLeft(mini, p);
    return FACE_TRAITS.map((_, j) => left.length && left.every(i => board[i][j] === board[left[0]][j]) ? board[left[0]][j] : -1);
  }
  const k = mini.faces[0].map(() => -1);
  for (const c of faceClues(mini, p)) { if (mini.clue === 'one' && c.j >= 0) k[c.j] = mini.faces[c.f][c.j]; if (mini.clue === 'which') c.m.forEach((v, j) => { if (v) k[j] = mini.faces[c.f][j]; }); }
  return k;
}
export function faceLeft(mini, p) {
  if (modern(mini)) {
    const removed = new Set(mini.g[p].flatMap(c => c.removed || []));
    return faceBoard(mini, p).map((_, i) => i).filter(i => !removed.has(i));
  }
  const cl = faceClues(mini, p);
  return mini.faces.map((f, i) => i).filter(i => cl.every(c => faceFits(mini, i, c)));
}
export function apply(mini, p, m, rng, idx) {
  if (modern(mini)) return askOrGuess(mini, p, m);
  if (!idx(mini.faces.length)) return { ok: false, reason: 'bad' };
  if (faceClues(mini, p).some(c => c.f === m)) return { ok: false, reason: 'guessed' };
  const tg = mini.sep ? mini.tg && mini.tg[p] : mini.tg;
  if (!Number.isInteger(tg)) return { ok: false, reason: 'secret' };
  const cl = faceClue(mini.faces, m, tg), hit = m === tg;
  const n = cl.reduce((x, v) => x + v, 0);
  let clue;
  if (mini.clue === 'count') clue = { f: m, n };
  else if (mini.clue === 'which') clue = { f: m, m: cl };
  else {                                                          // one feature in common: one not shown yet when there is one
    const known = faceKnown(mini, p), all = cl.map((v, j) => (v ? j : -1)).filter(j => j >= 0), fresh = all.filter(j => known[j] < 0), from = fresh.length ? fresh : all;
    clue = { f: m, j: hit || !from.length ? -1 : from[randInt(needRng(rng), from.length)] };
  }
  mini.g[p].push(clue);
  mini.last = Object.assign({ by: p, hit }, clue);
  return hit ? { ok: true, outcome: 'win', note: 'found' } : { ok: true, outcome: 'continue', note: 'clue' };
}
function askOrGuess(mini, p, move) {
  const bad = { ok: false, reason: 'bad' };
  if (!['X', 'O'].includes(p) || !move || typeof move !== 'object' || Array.isArray(move) || Object.keys(move).length !== 1) return bad;
  const target = mini.tg?.[p], board = faceBoard(mini, p), left = faceLeft(mini, p);
  if (!Number.isInteger(target) || !board[target]) return { ok: false, reason: 'secret' };
  let event;
  if (Object.hasOwn(move, 'ask')) {
    const q = move.ask;
    if (!q || typeof q !== 'object' || Array.isArray(q) || Object.keys(q).length !== 2 ||
        !Number.isInteger(q.trait) || !Number.isInteger(q.value) || !FACE_TRAITS[q.trait]?.values[q.value]) return bad;
    if (faceAsked(mini, p, q.trait, q.value)) return { ok: false, reason: 'asked' };
    if (!faceQuestions(mini, p).some(x => x.trait === q.trait && x.value === q.value)) return { ok: false, reason: 'known' };
    const answer = board[target][q.trait] === q.value;
    const removed = left.filter(i => (board[i][q.trait] === q.value) !== answer);
    event = { by: p, kind: 'ask', trait: q.trait, value: q.value, answer, removed, left: left.filter(i => !removed.includes(i)) };
  } else if (Object.hasOwn(move, 'guess')) {
    const f = move.guess;
    if (!Number.isInteger(f) || !board[f] || !left.includes(f)) return { ok: false, reason: 'guessed' };
    const hit = f === target, removed = hit ? [] : [f];
    event = { by: p, kind: 'guess', f, hit, removed, left: hit ? left.slice() : left.filter(i => i !== f) };
  } else return bad;
  mini.g[p].push(event);
  mini.last = event;
  // Claimed squares are published whole by the generic record. Keep the solved
  // face in last.f and discard both private target indices before that copy.
  if (event.hit) delete mini.tg;
  return event.hit ? { ok: true, outcome: 'win', note: 'found' } : { ok: true, outcome: 'continue', note: event.kind === 'ask' ? 'answer' : 'miss' };
}
export function timeoutClose(mini, p) { return null; }
const cpc = c => Object.assign({}, c, c.m ? { m: c.m.slice() } : null), cpg = g => ({ X: g.X.map(cpc), O: g.O.map(cpc) });
export function publicView(mini) {
  if (modern(mini)) return { type: mini.type, v: mini.v, sep: true,
    boards: { X: mini.boards.X.map(f => f.slice()), O: mini.boards.O.map(f => f.slice()) },
    g: JSON.parse(JSON.stringify(mini.g)), last: mini.last ? JSON.parse(JSON.stringify(mini.last)) : null };
                                // never a mystery face
  return { type: 'faces', v: mini.v, sep: !!mini.sep, clue: mini.clue, faces: mini.faces.map(f => f.slice()), g: cpg(mini.g), last: mini.last ? cpc(mini.last) : null };
}
export function secret(mini) { return mini.tg == null ? null : { tg: typeof mini.tg === 'object' ? { X: mini.tg.X, O: mini.tg.O } : mini.tg }; }
export function hide(m, k, st) { delete m.tg; }
export function randomMove(mini, p, rng, from, empties) {
  if (!modern(mini)) return from(faceLeft(mini, p));
  const left = faceLeft(mini, p), questions = faceQuestions(mini, p);
  return left.length <= 1 || !questions.length ? { guess: from(left) } : { ask: (({ trait, value }) => ({ trait, value }))(from(questions)) };
}   // (the tests' stand-in: a face still possible)
export function moveFlash(m, p, range, bjFrom, mini, flash) {
  const l = mini.last;
  if (modern(mini)) { flash.fc = JSON.parse(JSON.stringify(l)); flash.fc.v = 2; return; }
 flash.fc = Object.assign({}, l, l.m ? { m: l.m.slice() } : null, { k: mini.faces[0].length, clue: mini.clue }); delete flash.fc.by; }
export const facesMs = (kind, n) => FACES.flip + (kind === 'which' ? n : 1) * FACES.mark;
export function flashMs(f, winLen, won) {
  if (f.fc?.v === 2) return faceAskTimes(f.fc).ms + (won ? FACE_ASK.won : 0);
  return facesMs(f.fc ? f.fc.clue : 'one', f.fc ? f.fc.k : 5) + FACES.hold + (won ? 400 : 0); }
