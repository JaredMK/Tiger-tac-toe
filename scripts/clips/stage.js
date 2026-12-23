// In the page: what a walkthrough's script (games*.js) plays with. Everything runs on the page's own (slowed) clock, and
// the finger's presses are the page's real pointer events, so what is filmed is the game itself.
import { makeRng } from '/src/core/random.js';
import { cpuStop, playFlash } from '/src/ui/turns.js';
import * as E from '/src/core/engine.js';
import { randomLegalMove as randomMove } from '/src/core/minis.js';
import { SCRIPTS } from './all.js';

const SQ = 4;                                                      // (Practice plays in the centre square)
const finger = document.getElementById('wfinger');
const ease = t => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const film = { cues: [], cuts: [], on: false, t0: 0 };
const clock = () => window.__clock.now();
let at = { x: 250, y: 470 }, down = null, away = 0;

const wait = ms => new Promise(ok => setTimeout(ok, ms));
const frame = () => new Promise(ok => requestAnimationFrame(ok));
async function until(f, max = 20000) {
  const t = clock();
  for (;;) { const v = f(); if (v) return v; if (clock() - t > max) throw new Error('waited too long for ' + f); await frame(); }
}
function fire(type, el) {
  const init = { bubbles: true, cancelable: true, composed: true, clientX: at.x, clientY: at.y, pointerId: 1, pointerType: 'touch', isPrimary: true, button: type === 'pointermove' ? -1 : 0, buttons: down ? 1 : 0 };
  (el || document.elementFromPoint(at.x, at.y) || document.body).dispatchEvent(new PointerEvent(type, init));
}
const spot = to => {                                              // an element, a selector or a place, as a point on the page
  if (Array.isArray(to)) return { x: to[0], y: to[1] };
  const el = typeof to === 'string' ? document.querySelector(to) : to;
  if (!el) throw new Error('nothing at ' + to);
  const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};
async function glide(to, ms = 420) {
  clearTimeout(away);
  const a = { ...at }, b = spot(to), t0 = clock();
  finger.classList.add('on');
  for (;;) {
    const k = Math.min(1, (clock() - t0) / ms), e = ease(k);
    at = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e }; fire('pointermove');
    if (k >= 1) return; await frame();
  }
}
function press() { down = document.elementFromPoint(at.x, at.y); fire('pointerdown'); }
function lift() {
  const el = document.elementFromPoint(at.x, at.y), was = down; down = null; fire('pointerup');
  if (was && el) { const b = was.closest('button,[data-act]'), c = el.closest('button,[data-act]'); if (b && b === c) el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: at.x, clientY: at.y, detail: 1 })); }
}
async function tap(to, ms) { if (to) await glide(to, ms); await wait(90); press(); await wait(110); lift(); away = setTimeout(() => finger.classList.remove('on'), 380); }
// The finger down (or up) at an exact moment: a meter stopped, a hold let go.
async function when(t, f) { finger.classList.add('on'); clearTimeout(away); await until(() => clock() >= t - 4); window.__clock.hold(t); try { f(); } finally { window.__clock.hold(null); } }
// A swipe at a steady speed `v` (px a ms) at `ang` from straight up, from `from`; `before` runs just before it is let go.
async function flick(from, ang, v, before, ms = 110) {
  await glide(from, 500); await wait(120); press(); await wait(130); if (before) before();
  const a = { ...at }, t0 = clock();
  for (;;) {
    const t = clock() - t0;
    at = { x: a.x + Math.sin(ang) * v * t, y: a.y - Math.cos(ang) * v * t }; fire('pointermove');
    if (t >= ms) break; await frame();
  }
  lift(); away = setTimeout(() => finger.classList.remove('on'), 380);
}
const moveBtn = m => [...document.querySelectorAll('main .gwrap [data-act="move"]')].find(b => b.dataset.m === JSON.stringify(m) && !b.disabled);
const mini = () => state.squares[SQ].mini;
const busy = () => !!(state.flash || state.done || state.spot);
// The next move will come out as `ok` says: the page's randomness is set to a run of it that does.
// `near`: moves a hair off it that must come out so too (a flick is measured as it is made, never exactly as planned).
function luck(by, move, ok, near = []) {
  const comes = (m, s) => {
    const st = structuredClone(state); st.turn = by; st.flash = null; st.done = null;
    const r = E.playMove(st, SQ, m, makeRng('clip' + s), { at: Date.now() });
    return r.ok && ok(st.squares[SQ].mini, r, st);
  };
  for (let s = 1; s < 6000; s++) if (comes(move, s) && near.every(m => comes(m, s))) { window.__R = makeRng('clip' + s); return; }
  throw new Error('no luck for ' + JSON.stringify(move));
}
const h = {
  wait, frame, until, when, at: () => at, glide, press, lift, spot, mini, luck, E, clock,
  q: s => document.querySelector('main .gwrap ' + s), qa: s => [...document.querySelectorAll('main .gwrap ' + s)],
  tap, flick, btn: moveBtn,
  move: async (m, ok, ms) => { const b = await until(() => moveBtn(m)); await glide(b, ms); if (ok) luck('X', m, ok); await tap(null); },
  type: async (word, ms = 170) => { for (const k of word) await tap(await until(() => h.q(`.key[data-k="${k}"]:not(:disabled)`)), ms); },
  hide: () => finger.classList.remove('on'),
  // My turn again: the move has played, and the other side's turn is passed over (or `them` plays one, below).
  mine: async () => { await until(() => !busy()); cpuStop(); if (state.turn !== 'X') { state.turn = 'X'; state.lock = null; commit(); } await frame(); },
  // The other side's move, played as the computer's is.
  them: async (m, ok) => {
    await until(() => !busy()); cpuStop(); if (state.turn !== 'O') state.turn = 'O';
    h.hide(); await wait(250); if (ok) luck('O', m, ok);
    const r = E.playMove(state, SQ, m, makeRng('them' + JSON.stringify(m)), { at: Date.now() });
    if (!r.ok) throw new Error('their move: ' + JSON.stringify([m, r]));
    playFlash(); commit(); await h.mine();
  },
  landed: ms => until(() => !busy()).then(() => wait(ms || 0)),
  // The square is won and its move has played out: the film stops there, before the end card.
  won: async () => { h.hide(); await until(() => state.winner && !state.flash || state.screen !== 'mini' || state.done || document.querySelector('.endcard'), 15000); if ((state.squares[SQ].owner || state.winner) !== 'X') throw new Error('the last scene did not win: ' + JSON.stringify(state.squares[SQ].mini.last || null).slice(0, 200)); },
  set: f => { f(mini()); cpuStop(); state.turn = 'X'; commit(); },
  // The square a move short of won: random play from here, until a move of mine wins it (`ok`: a game worth showing).
  near: (ok = () => true) => {
    for (let k = 1; k < 4000; k++) {
      const rng = makeRng('near' + k), st = structuredClone(state); st.flash = st.done = null; st.turn = 'X';
      for (let n = 0; n < 120; n++) {
        const by = st.turn, m = randomMove(st.squares[SQ].mini, by, rng), was = structuredClone(st.squares[SQ].mini), seed = 'near' + k + '.' + n;
        const r = E.playMove(st, SQ, m, makeRng(seed), { at: Date.now() }); if (!r.ok) break;
        if (st.winner) { if (by === 'X' && st.winner === 'X' && ok(was, m)) { h.set(x => { for (const f in x) delete x[f]; Object.assign(x, was); }); return m; } break; }
        st.flash = st.done = null; st.lock = null; if (!r.again) st.turn = by === 'X' ? 'O' : 'X';
      }
    }
    throw new Error('no game a move short of won');
  },
  cue: () => { film.cues.push(clock()); },
  cut: () => { if (film.on) { film.on = false; film.cuts.push([clock(), null]); } },
  roll: () => { if (!film.on) { film.on = true; const c = film.cuts[film.cuts.length - 1]; if (c) c[1] = clock(); else film.t0 = clock(); } },
};
window.__h = h;
// Plays a game's script and says where its captions and cuts fell (the page's ms).
export async function play(type, rate) {
  const s = SCRIPTS[type];
  if (s.set) h.set(s.set);
  await wait(300);
  window.__clock.rate(rate);
  await wait(60); h.roll(); film.t0 = clock();
  await s.play(h);
  h.hide(); const end = clock();
  return { t0: film.t0, end, cues: film.cues, cuts: film.cuts.filter(c => c[1]) };
}
