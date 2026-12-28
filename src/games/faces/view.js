// Mystery Face: the screen, the miniature, the move's words and sounds.
// The board is a grid of cartoon faces (original drawings: a round head in one of four colors, a hat, eyes, a mouth
// and a collar, each in up to four kinds), each a button. A guessed face keeps its clue under it: a tick or a cross on
// each feature's little icon, or the one feature it shares, or how many match (the square's clue kind). Over the grid,
// what the clues have pinned down so far: each feature's kind once known. A guess: the face pops (FACES.flip), its
// marks land one after another (FACES.mark), the words say the clue; the mystery face found bursts gold.
// With a mystery face each, the clues on show are the mover's own; with one for both, everyone's.
import { FACES, FACE_ASK, FACE_TRAITS, faceAskTimes, faceBoard, faceClues, faceKnown, faceLeft, faceQuestions } from './rules.js';
import { N, REDUCED, mv, state } from '../../ui/app.js';
import { CROSS, TICK, toon } from '../../ui/art.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { render } from '../../ui/render.js';
import { attemptMove } from '../../net/moves.js';
import { SND, ownPress } from '../../audio/sound.js';

export const ownLine = true;
export const hold = f => (REDUCED && f.fc?.v === 2 ? 2600 : null);   // (reduced motion shows the question, its answer and the fallen faces at once: time to read them)
const SKIN = ['#8fd3f4', '#b9e769', '#ffb3c6', '#ffc46b'], INK = '#161210';
// A face's parts by feature (60 by 60): 0 hat, 1 eyes, 2 mouth, 3 color (the head), 4 collar.
const HAT = [
  '<path d="M19 17c3-5 19-5 22 0" fill="none" stroke="#161210" stroke-width="2" stroke-linecap="round"/><path d="M27 12c1-3 5-3 6 0" fill="none" stroke="#161210" stroke-width="2" stroke-linecap="round"/>',
  '<path d="M13 21c0-12 34-12 34 0z" fill="#3f9a95" style="fill:var(--felt-teal)" stroke="#161210" stroke-width="2.2" stroke-linejoin="round"/><path d="M40 21h12" stroke="#161210" stroke-width="3" stroke-linecap="round"/>',
  '<rect x="19" y="2" width="22" height="17" rx="2" fill="#2b2b3a" stroke="#161210" stroke-width="2.2"/><path d="M11 19.500h38" stroke="#161210" stroke-width="4" stroke-linecap="round"/><path d="M19 14h22" stroke="#d9c7a6" style="stroke:var(--stone)" stroke-width="3"/>',
  '<path d="M13 22c1-13 33-13 34 0z" fill="#7b5ea7" stroke="#161210" stroke-width="2.2" stroke-linejoin="round"/><path d="M13 21.500h34" stroke="#f7f0e0" stroke-width="4" stroke-linecap="round"/><circle cx="30" cy="8" r="4.200" fill="#f7f0e0" stroke="#161210" stroke-width="2"/>',
];
const EYES = [
  '<circle cx="23" cy="32" r="2.600" fill="#161210"/><circle cx="37" cy="32" r="2.600" fill="#161210"/>',
  '<circle cx="22.500" cy="32" r="5.600" fill="#fff" stroke="#161210" stroke-width="2"/><circle cx="37.500" cy="32" r="5.600" fill="#fff" stroke="#161210" stroke-width="2"/><path d="M28.100 32h3.800" stroke="#161210" stroke-width="2"/><circle cx="22.500" cy="32" r="1.800" fill="#161210"/><circle cx="37.500" cy="32" r="1.800" fill="#161210"/>',
  '<path d="M14 29h32v4.500c0 3-3 5-6 5h-4c-3 0-4.500-2-6-4-1.500 2-3 4-6 4h-4c-3 0-6-2-6-5z" fill="#161210"/><path d="M18 31.500l4-1" stroke="#fff" stroke-width="1.600" stroke-linecap="round"/>',
  '<path d="M19 33c2-3 6-3 8 0M33 33c2-3 6-3 8 0" fill="none" stroke="#161210" stroke-width="2.400" stroke-linecap="round"/>',
];
const MOUTH = [
  '<path d="M22 42c4 5 12 5 16 0" fill="none" stroke="#161210" stroke-width="2.400" stroke-linecap="round"/>',
  '<path d="M22 46c4-5 12-5 16 0" fill="none" stroke="#161210" stroke-width="2.400" stroke-linecap="round"/>',
  '<ellipse cx="30" cy="44" rx="4" ry="5" fill="#7a1f1f" stroke="#161210" stroke-width="2"/>',
  '<path d="M30 41c-3-3-9-2-11 3 4 1 8 0 11-2 3 2 7 3 11 2-2-5-8-6-11-3z" fill="#5b3a1e" stroke="#161210" stroke-width="1.600" stroke-linejoin="round"/>',
];
const COLLAR = [
  '',
  '<path d="M30 55l-9-5v10zM30 55l9-5v10z" fill="#4a9259" style="fill:var(--felt-green)" stroke="#161210" stroke-width="1.800" stroke-linejoin="round"/><circle cx="30" cy="55" r="2.400" fill="#fff8e8" style="fill:var(--paper)" stroke="#161210" stroke-width="1.400"/>',
  '<path d="M14 50c8 6 24 6 32 0v7c-8 5-24 5-32 0z" fill="#3fa7d6" stroke="#161210" stroke-width="2" stroke-linejoin="round"/><path d="M22 53.500v6M30 54.500v6M38 53.500v6" stroke="#fff" stroke-width="2"/>',
  '<path d="M16 51c7 7 21 7 28 0" fill="none" stroke="#161210" stroke-width="1.400"/><circle cx="20" cy="54" r="2.300" fill="#fff8e8" style="fill:var(--paper)" stroke="#161210" stroke-width="1.200"/><circle cx="26" cy="56.500" r="2.300" fill="#fff8e8" style="fill:var(--paper)" stroke="#161210" stroke-width="1.200"/><circle cx="34" cy="56.500" r="2.300" fill="#fff8e8" style="fill:var(--paper)" stroke="#161210" stroke-width="1.200"/><circle cx="40" cy="54" r="2.300" fill="#fff8e8" style="fill:var(--paper)" stroke="#161210" stroke-width="1.200"/>',
];
const PARTS = [HAT, EYES, MOUTH, null, COLLAR];
// A face from its features' kinds (only: one feature alone on a plain head, for the "known so far" strip; -1: unknown).
export function faceSvg(kinds, only) {
  const on = j => only == null || only === j, k = j => (j < kinds.length ? kinds[j] : 0);
  const head = `<circle cx="30" cy="34" r="19.500" fill="${on(3) && kinds.length > 3 ? SKIN[k(3) % 4] : only == null ? SKIN[0] : '#e9e2d0'}" stroke="${INK}" stroke-width="2.400"/>`;
  const ears = `<circle cx="10.500" cy="34" r="3.400" fill="${on(3) && kinds.length > 3 ? SKIN[k(3) % 4] : only == null ? SKIN[0] : '#e9e2d0'}" stroke="${INK}" stroke-width="2"/><circle cx="49.500" cy="34" r="3.400" fill="${on(3) && kinds.length > 3 ? SKIN[k(3) % 4] : only == null ? SKIN[0] : '#e9e2d0'}" stroke="${INK}" stroke-width="2"/>`;
  const part = j => (on(j) && j < kinds.length ? PARTS[j][k(j) % 4] : '');
  return `<svg class="fcface" viewBox="0 0 60 62" aria-hidden="true">${part(4)}${ears}${head}${on(1) ? part(1) : ''}${on(2) ? part(2) : ''}${part(0)}${only != null && only !== 1 && only !== 2 ? '' : ''}</svg>`;
}
// A feature's little icon (for a clue's marks).
const ICON = [
  '<path d="M3 11c0-8 14-8 14 0zM1 11.500h18" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round"/>',
  '<circle cx="5.500" cy="9" r="3.300" fill="none" stroke="currentColor" stroke-width="2.200"/><circle cx="14.500" cy="9" r="3.300" fill="none" stroke="currentColor" stroke-width="2.200"/>',
  '<path d="M3 7c3 6 11 6 14 0" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>',
  '<path d="M10 2c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z" fill="currentColor"/>',
  '<path d="M10 10 3 5v10zM10 10l7-5v10z" fill="currentColor"/>',
];
const icon = j => `<svg viewBox="0 0 20 18" aria-hidden="true">${ICON[j]}</svg>`;
const NAME = FACES.names;
function clueWords(kind, c, T) {
  if (c.hit) return 'Found it!';
  if (kind === 'count') return `${c.n} of ${T} match`;
  if (kind === 'one') return c.j < 0 ? 'Nothing in common' : `Same ${NAME[c.j]}!`;
  const n = c.m.reduce((x, v) => x + v, 0); return `${n} of ${T} match`;
}
function legacyScreen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const T = mini.faces[0].length, n = mini.faces.length, s = a && a.fc ? a.fc : null, o = { view, locked, turn };
  const who = s ? a.by : (view || d) && mini.last ? mini.last.by : turn, kind = mini.clue || 'which';
  const clues = faceClues(mini, who), byFace = new Map(), owner = new Map();
  if (mini.sep) clues.forEach(c => byFace.set(c.f, c)); else for (const p of ['X', 'O']) mini.g[p].forEach(c => { byFace.set(c.f, c); owner.set(c.f, p); });
  const tal = p => arcTally(p, o, `<small class="fccount">${mini.g[p].length} ${mini.g[p].length === 1 ? 'guess' : 'guesses'}</small>`);
  const cols = n <= 9 ? 3 : n <= 16 ? 4 : 5, rows = Math.ceil(n / cols), T0 = FACES.flip;
  const tg = view && mini.tg != null ? (typeof mini.tg === 'object' ? [mini.tg.X, mini.tg.O] : [mini.tg]) : [];
  const marks = (c, late) => {
    const at = j => (late ? lateAt('', T0 + j * FACES.mark).replace('class=""', '').replace('class=" appear"', 'class="appear"') : '');
    if (c.hit) return `<span class="fcm hit"${late ? ` style="--t:${T0}ms"` : ''}><i class="ok${late ? ' appear' : ''}"${late ? ` style="--t:${T0}ms"` : ''}>${TICK}</i></span>`;
    if (kind === 'count') return `<span class="fcm"><b class="fcn${late ? ' appear' : ''}"${late ? ` style="--t:${T0}ms"` : ''}>${c.n}</b></span>`;
    if (kind === 'one') return `<span class="fcm"><i class="${c.j < 0 ? 'no' : 'ok'}${late ? ' appear' : ''}"${late ? ` style="--t:${T0}ms"` : ''}>${c.j < 0 ? CROSS : icon(c.j)}</i></span>`;
    return `<span class="fcm">${c.m.map((v, j) => `<i class="${v ? 'ok' : 'no'}${late ? ' appear' : ''}"${late ? ` style="--t:${T0 + j * FACES.mark}ms"` : ''} ${at(j) ? '' : ''}>${icon(j)}</i>`).join('')}</span>`;
  };
  const card = i => {
    const c = byFace.get(i), fresh1 = s && s.f === i, by = mini.sep ? who : owner.get(i), lab = `Face ${i + 1}`;
    const cls = `fccard${c ? ' done' : ''}${fresh1 ? ' pop' : ''}${c && c.hit ? ' hit' : ''}${tg.includes(i) ? ' tg' : ''}${c && !mini.sep ? ' by' + by : ''}`;
    const inner = `${faceSvg(mini.faces[i])}${c ? marks(c, !!fresh1) : '<span class="fcm"></span>'}`;
    return c || view || locked ? `<div class="${cls}" role="img" aria-label="${lab}${c ? ': guessed' : ''}">${inner}</div>` : `<button class="${cls} ${turn}" data-act="move" ${mv(i)} aria-label="${lab}">${inner}</button>`;
  };
  const known = kind === 'count' ? null : faceKnown(mini, who);
  const strip = known ? `<div class="fcknown" role="img" aria-label="Known so far: ${known.map((v, j) => (v < 0 ? '' : NAME[j])).filter(Boolean).join(', ') || 'nothing'}">${known.map((v, j) => `<span class="${v < 0 ? 'q' : 'k'}">${v < 0 ? `<i>${icon(j)}</i><b>?</b>` : faceSvg(mini.faces[0].map((x, i) => (i === j ? v : 0)), j)}</span>`).join('')}</div>` : '<div class="fcknown none"></div>';
  const end = s ? FACES.flip + (kind === 'which' && !s.hit ? T : 1) * FACES.mark : 0, l = s || ((view || d) && mini.last ? mini.last : null);
  const line = l ? `<p ${s ? lateAt('fcline ' + (l.hit ? 'ok' : 'cl'), end) : `class="fcline ${l.hit ? 'ok' : 'cl'}"`} role="status">${clueWords(kind, l, T)}</p>` : '<p class="fcline"></p>';
  return `<div class="g-fc pc-${who}"><div class="ctals">${tal('X')}${tal('O')}</div>${strip}<div class="fcgrid" style="--cols:${cols};--rows:${rows}">${mini.faces.map((x, i) => card(i)).join('')}</div>${line}</div>`;
}
export function heldSub(mini, turn, f, a) { return `<b class="${turn}">${N(turn)}</b>`; }
// The miniature: four of the board's faces, and each player's guesses so far as dots under their mark.
function legacyMiniature(mini, final) {
  const pick = [0, 1, 2, 3].map(k => mini.faces[k % mini.faces.length]);
  const dots = p => `<div class="tfcr ${p}"><b class="${p}">${p}</b>${Array.from({ length: Math.min(6, mini.g[p].length) }, () => '<i></i>').join('')}</div>`;
  return `<div class="tfc" aria-label="Mystery Face: X ${mini.g.X.length} guesses, O ${mini.g.O.length} guesses"><div class="tfcf" aria-hidden="true">${pick.map(k => faceSvg(k)).join('')}</div>${dots('X')}${dots('O')}</div>`;
}
function legacyMoveText(f, who) { const c = f.fc; return !c ? `${who} guessed` : c.hit ? `${who} found the mystery face` : `${who} guessed a face`; }
// The face popping, a tick for each mark as it lands (higher for a match), then a chime for the mystery face found.
function legacySounds(f, add, won, mini, last) {
  const c = f.fc; if (!c) return;
  add('pop', 0);
  if (c.hit) { add('ding', FACES.flip); add('sparkle', FACES.flip + 130); return; }
  if (c.clue === 'which') c.m.forEach((v, j) => add(v ? 'fcYes' : 'fcNo', FACES.flip + j * FACES.mark));
  else add((c.clue === 'one' ? c.j >= 0 : c.n > 0) ? 'fcYes' : 'fcNo', FACES.flip);
}

// New boards use real feature questions. Draft choices stay on this device and
// are discarded when the board, player or committed history changes.
// Four cartoon colors, far apart at a glance (pink, blue, green, yellow); the shirt is plain so only the face carries one.
const FACE_SKIN = ['#ff9ec9', '#6cb6f5', '#7ccb5c', '#ffe566'];
const FRAME = ['#161210', '#161210', '#397cbd', '#805aa3'];
const QUESTIONS = ['Hat', 'Glasses', 'Glasses color', 'Skin color', 'Hair', 'Mouth'];
let draft, active;
function keyOf(m, p) {
  return [state.online?.game || state.id || '', state.zoom, p, faceBoard(m, p).map(x => x.join('')).join('-'), m.g[p].length].join('|');
}
function choices(m, p) {
  const key = keyOf(m, p);
  if (!draft || draft.key !== key) draft = { key, mode: 'ask', trait: null, value: null, guess: null };
  if (!faceQuestions(m, p).length) draft.mode = 'guess';
  return draft;
}
function ready() {
  const m = state.squares?.[state.zoom]?.mini;
  return m?.type === 'faces' && m.v >= 2 && active?.key === keyOf(m, state.turn) && active.allowed && !state.flash && !state.done && !state.winner ? m : null;
}
export const replay = { synth: () => [] };
export const actions = {
  'fc-mode': el => {
    const m = ready(); if (!m) return;
    const d = choices(m, state.turn), mode = el.dataset.mode;
    if (mode !== 'ask' && mode !== 'guess') return;
    if (mode === 'ask' && !faceQuestions(m, state.turn).length) return;
    d.mode = mode; d.guess = null; ownPress(); SND.play('pop'); render();
  },
  'fc-trait': el => {
    const m = ready(); if (!m) return;
    const d = choices(m, state.turn), j = Number(el.dataset.trait);
    if (j !== -1 && !faceQuestions(m, state.turn).some(q => q.trait === j)) return;
    d.trait = j === -1 ? null : j; d.value = null;
    ownPress(); SND.play(j === -1 ? 'back' : 'pop'); render();
  },
  'fc-value': el => {
    const m = ready(); if (!m) return;
    const d = choices(m, state.turn), value = Number(el.dataset.value);
    if (!faceQuestions(m, state.turn).some(q => q.trait === d.trait && q.value === value)) return;
    d.value = value; ownPress(); SND.play('pop'); render();
  },
  'fc-choose': el => {
    const m = ready(); if (!m) return;
    const d = choices(m, state.turn), i = Number(el.dataset.i);
    if (d.mode !== 'guess' || !faceLeft(m, state.turn).includes(i)) return;
    d.guess = i; ownPress(); SND.play('pop'); render();
  },
  'fc-send': () => {
    const m = ready(); if (!m) return;
    const d = choices(m, state.turn);
    const move = d.mode === 'guess' && faceLeft(m, state.turn).includes(d.guess) ? { guess: d.guess }
      : d.mode === 'ask' && faceQuestions(m, state.turn).some(q => q.trait === d.trait && q.value === d.value) ? { ask: { trait: d.trait, value: d.value } } : null;
    if (move) { ownPress(); attemptMove(move); }
  }
};
// Original artwork for the question boards. The glasses color always belongs
// to a visible frame. A person without glasses has no hidden frame color.
function questionFaceParts(k, neutralTone) {
  const [hat, glasses, color, skin, hair, mouth] = k, tone = neutralTone || FACE_SKIN[skin % 4], frame = FRAME[color % 4];
  const outline = 'stroke="#161210" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
  const heads = `<ellipse cx="10" cy="34" rx="4" ry="5" fill="${tone}" ${outline}/><ellipse cx="50" cy="34" rx="4" ry="5" fill="${tone}" ${outline}/><path d="M11 30C11 7 49 7 49 30v7c0 24-38 24-38 0z" fill="${tone}" ${outline}/>`;
  const hairs = [
    `<path d="M11 28c-1-16 13-21 21-17 10-2 20 5 17 17l-6-7-7 1-6-7-8 8-7 1z" fill="#49342b" ${outline}/>`,
    `<path d="M10 48C3 17 13 10 29 11c19-3 28 9 22 38l-5-4 1-19-8-4-9-7-7 8-10 3 1 21z" fill="#49342b" ${outline}/>`,
    `<path d="M10 31c-7-4-5-11 0-12-4-8 4-13 10-9 1-8 12-9 15-2 7-6 16-1 14 6 9 2 10 10 3 13l-5 5-2-8-7 1-7-7-8 7-9-1z" fill="#49342b" ${outline}/>`,
    ''
  ];
  const eyes = '<circle cx="22" cy="33" r="2.3" fill="#161210"/><circle cx="38" cy="33" r="2.3" fill="#161210"/>';
  const spectacles = glasses === 1 ? `<g fill="#fff" fill-opacity=".7" stroke="${frame}" stroke-width="2.8"><circle cx="21" cy="33" r="7"/><circle cx="39" cy="33" r="7"/><path d="M28 32h4M14 31l-4-2M46 31l4-2" fill="none"/></g>`
    : glasses === 2 ? `<g fill="#fff" fill-opacity=".7" stroke="${frame}" stroke-width="2.8"><rect x="14" y="27" width="14" height="12" rx="2"/><rect x="32" y="27" width="14" height="12" rx="2"/><path d="M28 31h4M14 29l-4-1M46 29l4-1" fill="none"/></g>`
    : glasses === 3 ? `<path d="M12 27h36l-3 11H34l-4-6-4 6H15z" fill="#33343d" stroke="${frame}" stroke-width="3" stroke-linejoin="round"/><path d="M17 29l5-1M36 29l5-1" stroke="#fff" stroke-width="1.8"/>` : '';
  const mouths = [
    '<path d="M23 44q7 8 14 0" fill="none" stroke="#161210" stroke-width="2.5" stroke-linecap="round"/>',
    '<path d="M23 46h14" stroke="#161210" stroke-width="2.5" stroke-linecap="round"/>',
    '<ellipse cx="30" cy="45" rx="4" ry="5" fill="#514039" stroke="#161210" stroke-width="2"/>',
    '<path d="M23 48q7-8 14 0" fill="none" stroke="#161210" stroke-width="2.5" stroke-linecap="round"/>'
  ];
  return { outline, heads, hair: hairs[hair % 4], spectacles, eyes: glasses === 3 ? '' : eyes, mouth: mouths[mouth % 4], hat: hat ? HAT[hat % 4] : '' };
}
export function questionFaceSvg(k) {
  const p = questionFaceParts(k);
  return `<svg class="fcface fcqportrait" viewBox="0 0 60 62" aria-hidden="true"><path d="M17 61v-8q13 8 26 0v8" fill="#f1ebdf" ${p.outline}/>${p.heads}${p.hair}${p.spectacles}${p.eyes}${p.mouth}${p.hat}</svg>`;
}
// The choice uses the exact portrait part. Other attributes stay out of the
// illustration so choosing a hat, for example, never asks about a whole face.
export function questionTraitSvg(trait, value) {
  if (!FACE_TRAITS[trait]?.values[value]) return '';
  const face = [0, 0, 0, 0, 3, 1];
  face[trait] = value;
  if (trait === 2) face[1] = value ? 1 : 0;
  const p = questionFaceParts(face, trait === 3 ? null : '#e9dfcf');
  const box = ['4 0 52 53', '4 19 52 28', '4 19 52 28', '4 7 52 53', '2 1 56 54', '17 36 26 22'][trait];
  const detail = trait === 0 ? p.hat : trait === 1 || trait === 2 ? p.spectacles : trait === 4 ? p.hair : trait === 5 ? p.mouth : '';
  return `<svg class="fcqtraitart" viewBox="${box}" aria-hidden="true" data-trait-art="${trait}" data-value-art="${value}">${p.heads}${trait === 5 ? '' : p.eyes}${detail}</svg>`;
}
const traitLabel = j => FACE_TRAITS[j]?.label || FACE_TRAITS[j]?.name || QUESTIONS[j];
const valueLabel = (j, v) => FACE_TRAITS[j]?.values?.[v] || String(v);
// Everyone on the boards has a name (at most five letters, so it fits its card). They are worked out from the two public
// boards alone, so both phones and every replay agree, and nobody shares a name with anyone else in the square.
export const FACE_NAMES = ['Alice', 'Ben', 'Chloe', 'Dan', 'Ella', 'Finn', 'Grace', 'Hugo', 'Ivy', 'Jack', 'Kate', 'Leo', 'Maya', 'Noah', 'Olive', 'Pete', 'Quinn', 'Rosa', 'Sam', 'Tess',
  'Uma', 'Vic', 'Wendy', 'Xena', 'Yuri', 'Zoe', 'Amir', 'Bella', 'Carl', 'Daisy', 'Eli', 'Fay', 'Gus', 'Hana', 'Igor', 'June', 'Kofi', 'Lucy', 'Milo', 'Nina', 'Oscar', 'Pearl', 'Ravi', 'Sofia', 'Theo', 'Vera', 'Walt', 'Yara'];
export function faceNames(m, p) {
  let h = 2166136261;
  for (const v of m.boards.X.concat(m.boards.O).flat()) h = Math.imul(h ^ (v + 1), 16777619) >>> 0;
  const names = FACE_NAMES.slice();
  for (let i = names.length - 1; i > 0; i--) {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    const j = Math.floor(h / 4294967296 * (i + 1));
    [names[i], names[j]] = [names[j], names[i]];
  }
  const from = p === 'O' ? m.boards.X.length : 0;
  return m.boards[p].map((_, i) => names[from + i]);
}
function questionWords(l, names) {
  if (l.kind === 'ask') return `${traitLabel(l.trait)} · ${valueLabel(l.trait, l.value)}? ${l.answer ? 'Yes!' : 'No!'}`;
  return l.hit ? `It's ${names[l.f]}!` : `Not ${names[l.f]}`;
}
// The question as it is asked aloud, by feature and kind.
const ASKED = [
  ['Are they hatless?', 'Do they wear a cap?', 'Do they wear a top hat?', 'Do they wear a beanie?'],
  ['Are they without glasses?', 'Are their glasses round?', 'Are their glasses square?', 'Do they wear sunglasses?'],
  ['Are they without glasses?', 'Are their glasses black?', 'Are their glasses blue?', 'Are their glasses purple?'],
  ['Are they pink?', 'Are they blue?', 'Are they green?', 'Are they yellow?'],
  ['Do they have short hair?', 'Do they have long hair?', 'Do they have curly hair?', 'Are they bald?'],
  ['Are they smiling?', 'Is their mouth straight?', 'Is their mouth open?', 'Are they frowning?']
];
// The moment of a question or a guess, in the controls' room: the asker says it in a bubble, the mystery card thinks it
// over, and the answer lands on the card.
function questionStage(l, board, names) {
  const T = faceAskTimes(l), yes = l.kind === 'ask' ? l.answer : l.hit;
  const art = l.kind === 'ask' ? questionTraitSvg(l.trait, l.value) : questionFaceSvg(board[l.f]);
  const said = l.kind === 'ask' ? ASKED[l.trait][l.value] : `Is it ${names[l.f]}?`;
  return `<div class="fcqstage ${yes ? 'yes' : 'no'}" style="--think:${T.think}ms;--ans:${T.answer}ms"><span class="fcqwho">${toon(l.by)}</span><div class="fcqsay"><b>${said}</b>${art}</div>` +
    `<div class="fcqmys"><span class="fcqmcard">${l.hit ? `<i class="fcqmface">${questionFaceSvg(board[l.f])}</i>` : ''}<i class="fcqq">?</i></span><span class="fcqdots"><i></i><i></i><i></i></span><strong class="fcqans">${yes ? 'YES!' : 'NO!'}</strong></div></div>`;
}
const downWords = (l, left, names) => (l.kind === 'ask' ? `${l.removed.length} ${l.removed.length === 1 ? 'face goes' : 'faces go'} down · ${left} left` : `${questionWords(l, names)}${l.hit ? '' : ` · ${left} left`}`);
function questionControls(m, p, d, allowed, names) {
  const all = faceQuestions(m, p), disabled = !allowed ? ' disabled' : '';
  const mode = `<div class="fcqmodes" role="group" aria-label="Choose your move"><button class="${d.mode === 'ask' ? 'on' : ''}" data-act="fc-mode" data-mode="ask" aria-pressed="${d.mode === 'ask'}"${!allowed || !all.length ? ' disabled' : ''}>Ask a question</button><button class="${d.mode === 'guess' ? 'on' : ''}" data-act="fc-mode" data-mode="guess" aria-pressed="${d.mode === 'guess'}"${disabled}>Guess a face</button></div>`;
  let options;
  if (d.mode === 'guess') options = '<p class="fcqprompt">Tap a standing face, then confirm your guess.</p>';
  else if (d.trait == null) options = FACE_TRAITS.map((x, j) => `<button data-act="fc-trait" data-trait="${j}"${!allowed || !all.some(q => q.trait === j) ? ' disabled' : ''}>${traitLabel(j)}</button>`).join('');
  else options = `<button class="fcqback" data-act="fc-trait" data-trait="-1"${disabled}>‹ Categories</button>` +
    FACE_TRAITS[d.trait].values.map((name, value) => `<button class="fcqvalue${d.value === value ? ' on' : ''}" data-act="fc-value" data-value="${value}" aria-label="${traitLabel(d.trait)}: ${name}" title="${traitLabel(d.trait)}: ${name}" aria-pressed="${d.value === value}"${!allowed || !all.some(q => q.trait === d.trait && q.value === value) ? ' disabled' : ''}>${questionTraitSvg(d.trait, value)}</button>`).join('');
  const canSend = d.mode === 'guess' ? faceLeft(m, p).includes(d.guess) : all.some(q => q.trait === d.trait && q.value === d.value);
  const label = d.mode === 'guess' ? d.guess == null ? 'Choose a face' : `Guess ${names[d.guess]}` : d.value == null ? 'Choose a feature' : 'Ask this question';
  return `${mode}<div class="fcqoptions" role="group" aria-label="${d.mode === 'guess' ? 'Choose a face from the board' : d.trait == null ? 'Question categories' : traitLabel(d.trait)}">${options}</div><button class="fcqsend" data-act="fc-send"${!allowed || !canSend ? ' disabled' : ''}>${label}</button>`;
}
function questionScreen(sq, f, d, m, view, locked, a, anim, won, wk, fresh, turn) {
  const event = a?.fc?.kind ? a.fc : null, last = event || ((view || d) && m.last ? m.last : null);
  const who = event?.by || a?.by || ((view || d) && m.last ? m.last.by : turn), board = faceBoard(m, who), names = faceNames(m, who);
  const left = new Set(faceLeft(m, who)), removed = new Set(event?.removed || []), draft = choices(m, who);
  const allowed = !view && !locked && !a && !d, T = event ? faceAskTimes(event) : null;
  active = { key: keyOf(m, turn), allowed };
  const cols = board.length <= 9 ? 3 : board.length <= 16 ? 4 : 5, rows = Math.ceil(board.length / cols);
  const card = (face, i) => {
    const down = !left.has(i), folding = down && removed.has(i), guess = draft.mode === 'guess' && draft.guess === i;
    const fresh = last?.kind === 'guess' && last.f === i;
    const description = down ? ', eliminated' : ', ' + FACE_TRAITS.map((t,j) => t.label + ' ' + t.values[face[j]]).join(', ');
    const cls = `fcqcard${down ? ' down' : ''}${folding ? ' folding' : ''}${guess ? ' selected' : ''}${fresh && last.hit ? ' found' + (event ? ' late' : '') : ''}`;
    const delay = folding ? T.down(event.removed.indexOf(i)) : 0;
    const inside = `<span class="fcqfront"${folding ? ` style="--t:${delay}ms"` : ''}>${questionFaceSvg(face)}</span><span class="fcqname">${names[i]}</span>${folding ? `<span class="fcqx" style="--t:${FACE_ASK.answer + 350}ms">${CROSS}</span>` : ''}`;
    return `<button class="${cls}"${folding ? ` style="--at:${delay}ms"` : event && fresh && last.hit ? ` style="--at:${T.answer}ms"` : ''} data-act="fc-choose" data-i="${i}" aria-label="${names[i]}${description}" aria-pressed="${guess}"${!allowed || down || draft.mode !== 'guess' ? ' disabled' : ''}>${inside}</button>`;
  };
  const before = p => faceLeft(m, p).length + (event && who === p ? event.removed.length : 0);
  const count = p => event && who === p ? `<b class="fcqbefore" style="--t:${T.end}ms">${before(p)}</b><b ${lateAt('fcqafter', T.end)}>${faceLeft(m, p).length}</b>` : `<b>${faceLeft(m, p).length}</b>`;
  const tal = p => arcTally(p, { view, locked, turn }, `<span class="fcqcount">${count(p)}<small>standing</small></span>`);
  const question = draft.mode === 'ask' && draft.trait != null && draft.value != null ? `${traitLabel(draft.trait)} · ${valueLabel(draft.trait, draft.value)}?` : '';
  const said = !event && !last && draft.mode === 'ask' && m.g[who].filter(c => c.kind === 'ask').pop();
  const line = event ? downWords(event, left.size, names) : last ? questionWords(last, names) : question || (draft.mode === 'guess' ? 'Choose the face you think it is' : said ? `Last answer: ${questionWords(said)}` : 'Choose an attribute to ask about');
  return `<div class="g-fc fcq" style="--cols:${cols};--rows:${rows}"><div class="ctals">${tal('X')}${tal('O')}</div><div class="fcqboard" aria-label="${who}'s face board">${board.map(card).join('')}</div><p class="fcqline" role="status">${event ? `<span ${lateAt('', event.hit ? T.answer + 300 : FACE_ASK.sort)}>${line}</span>` : line}</p>${event ? questionStage(event, board, names) : `<div class="fcqcontrols">${questionControls(m, who, draft, allowed, names)}</div>`}</div>`;
}
export function screen(...args) { return args[3].v >= 2 ? questionScreen(...args) : legacyScreen(...args); }
export function miniature(m, final) {
  if (!(m.v >= 2)) return legacyMiniature(m, final);
  const cells = p => {
    const left = new Set(faceLeft(m, p));
    const board = faceBoard(m, p), up = board.map((face, i) => i).filter(i => left.has(i)).slice(0, 4);   // (the faces still standing first: four gray tiles beside "1" said nothing)
    return `<div class="tfcqrow ${p}"><b class="${p}">${p}</b><span class="tfcqfaces">${Array.from({ length: 4 }, (_, k) => (k < up.length ? `<i>${questionFaceSvg(board[up[k]])}</i>` : '<i class="down"></i>')).join('')}</span><small>${left.size}</small></div>`;
  };
  return `<div class="tfc tfcq" aria-label="Mystery Face: X ${faceLeft(m, 'X').length}, O ${faceLeft(m, 'O').length} standing">${cells('X')}${cells('O')}</div>`;
}
export function moveText(f, who) { return f.fc?.kind ? `${who} ${f.fc.kind === 'ask' ? 'asked a feature question' : f.fc.hit ? 'found the mystery face' : 'guessed a face'}` : legacyMoveText(f, who); }
export function sounds(f, add, ...args) {
  const l = f.fc;
  if (!l?.kind) return legacySounds(f, add, ...args);
  const T = faceAskTimes(l), yes = l.kind === 'ask' ? l.answer : l.hit;
  add('pop', 0); add('shTense', T.think);
  add(yes ? 'ding' : 'fcNo', T.answer);
  if (l.hit) add('sparkle', T.answer + 260);
  (l.removed || []).forEach((i, n) => add('flipDown', T.down(n)));
}
