// Drafting a throw stays on this phone. Public replay records contain only the
// completed decisions that both players may see. Never reach into a private pick.
import { minusCfg, weak } from './rules.js';
import { glove } from './art.js';
import { toon } from '../../ui/art.js';
import { mv, state } from '../../ui/app.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { pipRows, thumbArt } from '../../ui/thumbs.js';
import { render } from '../../ui/render.js';
import { fxAttr } from '../../ui/fx.js';
import { SND, ownPress } from '../../audio/sound.js';
import { dur } from '../../core/timer.js';

const sides = ['X', 'O'];
const names = { r: 'Rock', p: 'Paper', s: 'Scissors' };
const other = p => p === 'X' ? 'O' : 'X';
const slots = n => n === 2 ? ['Left', 'Right'] : ['Left', 'Middle', 'Right'];
const current = () => state.squares?.[state.zoom]?.mini;
let draft, replaying;
const picked = (m, turn) => draft?.mini === m && draft.turn === turn && draft.move === state.moves ? draft.hands : [];
export const replay = { synth: () => [] };

export const actions = {
  'mo-pick': el => {
    const mini = current(), turn = state.turn, k = el.dataset.k;
    if (mini?.type !== 'minusone' || mini.phase !== 'throw' || mini.ready[turn]) return;
    const hands = picked(mini, turn).slice(), c = minusCfg(mini);
    if (k === 'undo') hands.pop();
    else if (Object.hasOwn(names, k) && hands.length < c.hands && (c.identical || !hands.includes(k))) hands.push(k);
    else return;
    draft = { mini, turn, hands, move: state.moves };
    ownPress(); SND.play(k === 'undo' ? 'back' : 'pop');
    render();
  },
  'mo-replay': () => {
    const m = current(), l = m?.revealed;
    if (m?.type !== 'minusone' || !l || state.flash || replaying) return;
    ownPress();
    const key = replaying = { mini: m, at: performance.now(), last: l };
    const active = () => replaying === key && current() === m && state.screen === 'mini' && !state.flash;
    sounds({ minusone: l }, (sound, at) => setTimeout(() => { if (active()) SND.play(sound); }, dur(at)));
    setTimeout(() => { const refresh = active(); if (replaying === key) replaying = null; if (refresh) render(); }, dur(l.ms));
    render();
  }
};

function tally(m, c, p, view, turn, event) {
  const n = m.score[p], gain = event?.winner === p ? event.points : 0;
  const dots = Array.from({ length: c.goal }, (_, i) => {
    const at = i < n && i >= n - gain ? event.t.hit : null;
    return `<i ${lateAt(i < n ? 'on' : '', at, 'fillin')}></i>`;
  }).join('');
  return arcTally(p, { view, turn }, `<span class="pips" aria-label="${n} of ${c.goal} points">${dots}</span>`, toon(p));
}

function arena(m, c, turn, hands, event, animate) {
  const show = event?.hands || m.hands, keep = event?.keep, time = event?.t;
  const human = event?.by || m.owner || turn, house = p => m.mode === 'computer' && p !== human;
  const slot = (p, label, i) => {
    const mark = show?.[p][i] || (p === turn && hands[i]);
    const kept = keep && keep[p] === i;
    const cls = keep ? (kept ? 'kept' : 'gone') : mark ? 'shown' : 'mystery';
    const pos = (c.hands - 1) / 2 - i;
    return `<div class="moslot ${cls}" style="--shift:${pos * 100}%">
      <div class="moarm"><i></i>${glove(mark, house(p) ? 'computer' : p)}</div>
      <span class="sr">${house(p) ? 'Computer' : p} ${label} ${mark ? names[mark] : 'hidden'}</span></div>`;
  };
  const row = p => `<div class="moside ${p}${event?.winner === p || (house(p) && event?.winner === 'computer') ? ' victor' : ''}"${house(p) ? ' style="--sleeve:var(--muted)"' : ''}>${slots(c.hands).map((label, i) => slot(p, label, i)).join('')}</div>`;
  const timing = time ? ` style="--show:${time.show}ms;--pull:${time.pull}ms;--hit:${time.hit}ms;--sweep:${Math.max(1, time.hit - time.pull)}ms"` : '';
  return `<div class="moarena${animate ? ' motion' : ''}${keep ? ' showdown' : ''} n${c.hands}"${timing}>
    ${row('X')}<i class="mobang" aria-hidden="true"></i>${row('O')}</div>`;
}

function controls(c, m, turn, hands, disabled) {
  const keep = m.phase === 'keep', ready = hands.length === c.hands;
  const button = (mark, label, attr, off, bonus = false) => `<button class="mochoice" ${attr} aria-label="${keep ? label + ' ' : ''}${names[mark]}${bonus ? ', bonus' : ''}"${disabled || off ? ' disabled' : ''}>
    ${glove(mark, turn)}<span>${label}${bonus ? ' +1' : ''}</span></button>`;
  const buttons = keep ? m.hands[turn].map((k, i) => button(k, slots(c.hands)[i],
    `data-act="move" ${mv({ keep: i })}`, false, c.bonus && weak(m.hands[turn], m.hands[other(turn)], i)))
    : Object.keys(names).map(k => button(k, names[k], `data-act="mo-pick" data-k="${k}"`, ready || (!c.identical && hands.includes(k))));
  const commit = keep ? '' : `<div class="molock"><button class="btn" data-act="mo-pick" data-k="undo"${disabled || !hands.length ? ' disabled' : ''}>Undo</button>
    <button class="btn go" data-act="move" ${mv({ hands })}${disabled || !ready ? ' disabled' : ''}>Lock in</button></div>`;
  return `<div class="mopicks">${buttons.join('')}</div>${commit}`;
}
const verdict = event => event.winner === 'computer' ? 'Computer wins this round' : event.winner ? `${event.winner} +${event.points}` : event.replay ? 'Tie! Keep again' : 'Tie!';
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn) {
  const c = minusCfg(mini), replay = !f && !d && replaying?.mini === mini ? replaying : null;
  const event = a?.minusone || replay?.last || (d || view ? mini.last : null);
  const animate = !!(a || replay), can = !locked && !event && !mini.ready[turn] && !view;
  const hands = can && mini.phase === 'throw' ? picked(mini, turn) : [];
  const action = event?.kind === 'showdown' ? verdict(event)
    : event?.kind === 'reveal' ? (mini.mode === 'computer' ? 'Computer revealed!' : 'Hands revealed!')
    : event?.kind === 'commit' ? 'Locked in!'
    : mini.ready[turn] || (state.online && state.online.me !== turn) ? 'Waiting for opponent'
    : mini.phase === 'keep' ? (mini.mode === 'computer' ? 'Keep one · vs Computer' : 'Keep one') : hands.length === c.hands ? 'Ready?' : `${slots(c.hands)[hands.length]} hand${mini.mode === 'computer' ? ' · vs Computer' : ''}`;
  const resultTime = animate && event?.kind === 'showdown' ? event.t.hit : null;
  const replayBtn = mini.revealed && !f && !d && !replay ? '<button class="moplay" data-act="mo-replay">Replay</button>' : '';
  return `<div class="g-minusone"${replay ? fxAttr(replay.at) : ''}>
    <div class="ctals">${sides.map(p => tally(mini, c, p, view, turn, a?.minusone)).join('')}</div>
    ${arena(mini, c, turn, hands, event, animate)}
    <div class="mostatus" role="status"><b ${lateAt('', resultTime)}>${action}</b>${replayBtn}</div>
    <div class="mocontrols">${can ? controls(c, mini, turn, hands, false) : ''}</div>
  </div>`;
}
export function miniature(mini) {
  const goal = minusCfg(mini).goal, l = mini.revealed;
  const mark = p => l?.keep ? l.hands[p][l.keep[p]] : l?.hands?.[p][0];
  const art = `<div class="tmohands">${glove(mark('X') || 'r', 'X')}${glove(mark('O') || 's', 'O')}</div>`;
  return thumbArt(art, pipRows(mini.score, goal), 'tmo', `Minus One: X ${mini.score.X}, O ${mini.score.O} of ${goal} points`);
}
export function moveText(f, who) {
  const l = f.minusone;
  if (l?.kind === 'showdown') return l.winner === 'computer' ? 'Computer wins this round' : l.winner ? `${l.winner} scored ${l.points}` : l.replay ? 'Tie! Keep again' : 'Tie!';
  return l?.kind === 'reveal' ? 'Hands revealed!' : `${who} locked in`;
}
export function sounds(f, add) {
  const l = f.minusone;
  if (!l) return;
  if (l.kind === 'commit') { add('mark', 0); return; }
  if (l.kind === 'reveal') add('moThrow', l.t.show);
  if (l.kind === 'showdown') {
    add('moWhoosh', l.t.pull);
    add(l.winner ? 'moHit' : 'moTie', l.t.hit);
  }
}

export const heldSub = (m, turn, f) => m.mode === 'computer' ? (f ? '' : 'Choose one hand to keep') : undefined;
