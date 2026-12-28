// The judge-by-eye games' screen (Safety Net, Croc Bite, Full House, Tippy Tray, Ramp Up, Lumberjack, Leftover Pizza,
// Patio Job, Marching Band, Bird Song; their rules: games/shared/eye.js): `eyeView(spec)` gives a game's view.js its
// screen, miniature, words, sounds and controls; the game brings its drawing.
// The screen: the two tallies, a card with what is asked (and the guess, where it is a number), the scene (a canvas), the
// reserved result line, a slider with a step either side (the games answered with a number), the button and the scoring
// key. This phone's attempt: where the puzzle is only shown for a moment, the button opens it (`look`), once: that it has
// been seen is kept on the device, so a reload or another visit to the square comes back to the guess, never to a second
// look. Then the guess is moved about, by a drag on the scene or on the slider, straight onto the page; the button sends
// it. The answer plays from the move for everyone; someone else's attempt first shows the look and their guess being made
// (rules.js times: `peek`, `set`), which this phone's own skips (ui/fx.js animMs).
// spec: { type, R (its rules), cls, ask(q) -> [words, big] (the card), num(v) -> text (the games answered with a number;
// none: the guess is a place on the scene), start(q) -> v (where the guess stands untouched), at(x, y, q) -> v (a drag on
// the scene, in its units), look: the button that opens it (none: nothing is hidden), go: the button that sends, unit:
// the key's, words(l, q) -> the result, draw(S) (below), peekSounds(q) / showSounds(q, l) -> [[name, ms, rate]], moved(v,
// q) (this phone's guess moved: a sound of its own), icon: the miniature's picture, extra(S) (html beside the line) }.
// draw(S): S = { c (the canvas, in the scene's units: 0-100 across, 0-60 down, more room round it as the box has:
// x0, x1, y0, y1), P (the colors), q, ph ('idle' | 'look' | 'set' | 'show'), t (ms into it), v (the guess, null when
// none), l (the attempt, in 'show'), by, col (the player's color), mine, now }; true while something moves by itself.
import { underWay } from './underway.js';
import { eyeBand, eyeCfg, eyePre, eyeWaits } from '../games/shared/eye.js';
import { SND, ownPress } from '../audio/sound.js';
import { attemptMove } from '../net/moves.js';
import { haptic } from '../net/platform.js';
import { blocked } from '../net/room.js';
import { NT, REDUCED, app, mv, state } from './app.js';
import { KEY } from './config.js';
import { clockLeft } from './clock.js';
import { fxAt } from './fx.js';
import { ownMove } from './haptics.js';
import { pressTaken, pressTime, pressTook } from './press.js';
import { lateAt } from './progress.js';
import { render } from './render.js';
import { runColors, runInputAt } from './runner.js';
import { stage } from './stage.js';
import { thumbArt } from './thumbs.js';
import { barRows, ptsTally } from './tok.js';

const BAND = ['best', 'good', 'ok', 'miss'];
const HORN = [1, 1.122, 1.26, 1.335, 1.498];                         // the band's tune as it is tapped
const ANS = { passed: ' · takes it!', held: ' · not enough', tie: ' · dead level!' };
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const ease = u => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };
export const SW = 100, SH = 60;                                    // the scene's units

// ---- what has been seen on this device: { id: the guess so far or null } (the last few) ----
const SEEN = KEY + '.eye';
const readSeen = () => { try { const o = JSON.parse(localStorage.getItem(SEEN) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } };
function keepSeen(id, v) {
  try { const o = readSeen(); delete o[id]; o[id] = v; const k = Object.keys(o); while (k.length > 24) delete o[k.shift()]; localStorage.setItem(SEEN, JSON.stringify(o)); } catch (e) { /* (no storage: this visit's alone) */ }
}

let dr = null, src = null, grab = null, hooked = false;            // dr: this phone's attempt { id, sq, spec, q, ph: 'idle' | 'look' | 'set', t0, v }
underWay(() => (dr && (dr.ph === 'look' || dr.ph === 'play') ? dr.sq : null), () => { if (dr.ph !== 'play') return; const L = dr; dr = null; attemptMove({ t: L.taps }); render(); });   // (a beat being kept: the taps made go in; a look is remembered as had)
export const eyeDraft = () => dr;

// One set of controls for every game here: the page keeps one handler a name, so each goes to the game on screen (src).
const ACTIONS = {
  'ey-look': () => { if (pressTaken('ey-look') || !src) return; ownPress(); src.look(); }, 'ey-go': () => { ownPress(); if (src) src.send(); },
  'ey-dn': () => { ownPress(); if (src) src.step(-1); }, 'ey-up': () => { ownPress(); if (src) src.step(1); },
};

export function eyeView(spec) {
  const { type, R } = spec, idOf = (mini, p) => `${type}:${mini.seed}:${p}:${mini.n[p]}`;
  const sqMini = () => { const sq = state.squares && state.squares[state.zoom]; return sq && sq.mini.type === type && !sq.owner ? sq.mini : null; };
  const live = () => (dr && dr.spec === spec && src && src.spec === spec && src.mine && dr.id === src.id && !state.flash && !state.done && !state.winner && !blocked() && sqMini() ? dr : null);

  function frame(now) {                                             // what the scene shows at this moment
    if (!src || src.spec !== spec) return null;
    const { s, rest, own } = src;
    if (s) {
      const at = fxAt('move', src.a), pre = eyePre(s), t = at == null || REDUCED ? 1e6 : now - at + (own ? pre : 0), pk = s.tm.peek || 0, v0 = spec.start(src.q);
      if (t < pk) return { ph: 'look', t, v: null };
      if (t < pre) return { ph: spec.beat ? 'play' : 'set', t: t - pk, taps: s.t, v: spec.beat ? s.v : Math.round(v0 + (s.v - v0) * ease((t - pk) / Math.max(1, (s.tm.set || 1) - 250))), l: s };
      return { ph: 'show', t: t - pre, v: s.v, l: s };
    }
    if (rest) return { ph: 'show', t: 1e6, v: rest.v, l: rest };
    if (dr && dr.spec === spec && dr.id === src.id && (src.mine || dr.ph === 'play')) {
      if (dr.ph === 'play') { beatTick(now); return dr ? { ph: 'play', t: now - dr.t0, v: null, taps: dr.taps } : null; }
      if (dr.ph === 'look') {
        const t = now - dr.t0, pk = spec.R.spec.times(dr.q, {}).peek;
        if (t < pk) return { ph: 'look', t, v: null };
        dr.ph = 'set'; dr.t0 = now; setTimeout(render, 0);
      }
      return { ph: spec.look && dr.ph === 'idle' ? 'idle' : 'set', t: now - (dr.t0 || now), v: dr.v };
    }
    return { ph: spec.look ? 'idle' : 'set', t: 0, v: null };
  }
  const go = stage('canvas.eycv.' + spec.cls, (c, W, H, now) => {
    const f = frame(now); if (!f) return false;
    const P = runColors(), k = Math.min(W / SW, H / SH), ox = (W - SW * k) / 2, oy = H - SH * k;
    c.save(); c.clearRect(0, 0, W, H); c.translate(ox, oy); c.scale(k, k);
    c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = Math.max(0.7, 2 / k); c.strokeStyle = P.ink;
    const S = { c, P, k, q: src.q, by: src.by, col: src.by === 'O' ? P.O : P.X, mine: src.mine, now, x0: -ox / k, x1: (W - ox) / k, y0: -oy / k, y1: SH, lw: c.lineWidth, reduced: REDUCED, b: eyeCfg(src.mini).b, ...f };
    const more = spec.draw(S);
    c.restore();
    paint(f);
    return !!more || f.ph === 'look' || f.ph === 'play' || (!!src.s && (f.ph === 'set' || f.t < src.s.tm.show + 400));
  });
  // The number on the card and the slider's knob, as they stand.
  function paint(f) {
    const root = app && app.querySelector ? app.querySelector('.g-eye.' + spec.cls) : null; if (!root || !src) return;
    const n = root.querySelector('.eynum'), k = root.querySelector('.eyknob'), [lo, hi] = R.spec.range(src.q);
    if (n && spec.num) n.textContent = f.v == null || f.ph === 'look' ? '?' : spec.num(f.v);
    if (k) k.style.left = (100 * ((f.v == null ? spec.start(src.q) : f.v) - lo) / (hi - lo)).toFixed(2) + '%';
  }

  // ---- this phone's attempt ----
  function look() {
    const L = live(); if (!L || L.ph !== 'idle') return;
    if (spec.beat) {                                                // the beats begin; from here every tap is one of the player's
      L.ph = 'play'; L.t0 = performance.now(); L.taps = []; haptic('tap');
      for (let i = 0; i < L.q.lead; i++) SND.play('eyDrum', { at: i * L.q.beat / 1000 });
      SND.play('eyDrop', { at: (L.q.lead - 0.4) * L.q.beat / 1000 });
      render(); return;
    }
    L.ph = 'look'; L.t0 = performance.now(); keepSeen(L.id, null); haptic('tap');
    for (const [n, at, r] of spec.peekSounds ? spec.peekSounds(L.q) : []) SND.play(n, { at: at / 1000, rate: r });
    render();
  }
  function set(v) {
    const L = live(); if (!L || L.ph !== 'set') return false;
    const [lo, hi] = R.spec.range(L.q), n = clamp(Math.round(v), lo, hi), first = L.v == null;
    if (n === L.v) return false;
    L.v = n;
    if (spec.moved) spec.moved(n, L.q); else { const now = performance.now(); if (now - (L.tick || 0) > 60) { L.tick = now; SND.play('eyTick'); } }
    if (first) { const b = app.querySelector('.g-eye .eygo'); if (b) b.disabled = false; }
    go();
    return true;
  }
  function send() {
    const L = live(); if (!L || L.ph !== 'set' || L.v == null) return;
    haptic('tap'); const v = L.v; dr = null; grab = null;
    if (!attemptMove({ v })) dr = L;
  }
  // A game of beats (Marching Band): the taps, each at the moment of its press; it goes in once they are all made, once
  // the player has stopped tapping, or as it stands when the square or the turn is left.
  function beat(at) {
    const L = dr; if (!L || L.ph !== 'play') return false;
    const t = Math.round(at - L.t0), last = L.taps.length ? L.taps[L.taps.length - 1] : -1e9;
    if (t < (L.q.lead - 0.5) * L.q.beat || t < last + 120 || L.taps.length >= L.q.taps) return false;
    L.taps.push(t); SND.play('eyHorn', { rate: HORN[L.taps.length % HORN.length] }); haptic('tap');
    return true;
  }
  function beatTick(now) {
    const L = dr, q = L.q, last = L.taps.length ? L.taps[L.taps.length - 1] : q.lead * q.beat, left = clockLeft();
    if (L.taps.length >= q.taps ? now - L.t0 > last + 350 : now - L.t0 > last + 2600 || state.screen !== 'mini' || state.zoom !== L.sq || state.winner || (left != null && left <= (state.online ? 900 : 0))) { dr = null; attemptMove({ t: L.taps }); render(); }
  }
  function hook() {
    if (hooked || !app || typeof app.addEventListener !== 'function') return;
    hooked = true;
    const val = e => {
      const v = src && src.spec; if (!v || !grab) return null;
      const r = grab.el.getBoundingClientRect(); if (!(r.width > 2)) return null;
      const [lo, hi] = v.R.spec.range(src.q);
      if (grab.kind === 'dial') return lo + (hi - lo) * clamp((e.clientX - r.left) / r.width, 0, 1);
      const k = Math.min(r.width / SW, r.height / SH), ox = (r.width - SW * k) / 2, oy = r.height - SH * k;
      return v.at((e.clientX - r.left - ox) / k, (e.clientY - r.top - oy) / k, src.q);
    };
    app.addEventListener('pointerdown', e => {
      if (dr && dr.ph === 'play' && state.screen === 'mini' && src && src.beat && runInputAt(e.target)) { if (e.target.closest && e.target.closest('.eygo')) pressTook('ey-look'); if (src.beat(pressTime(e))) ownPress(); e.preventDefault(); return; }
      if (state.screen !== 'mini' || !src || !dr || dr.ph !== 'set' || !e.target.closest || !runInputAt(e.target)) return;
      if (src.spec.tap && !e.target.closest('button') && e.target.closest('.eyfield')) { const r = e.target.closest('.eyfield').getBoundingClientRect(), k = Math.min(r.width / SW, r.height / SH); src.spec.tap((e.clientX - r.left - (r.width - SW * k) / 2) / k, dr); ownPress(); return; }
      const el = e.target.closest('.eytrack.live') || (src.spec.at ? e.target.closest('.eyfield.live') : null); if (!el) return;
      grab = { id: e.pointerId, kind: el.classList.contains('eytrack') ? 'dial' : 'scene', el: el.classList.contains('eytrack') ? el.querySelector('.eyrail') : el.querySelector('canvas') };
      const v = val(e); if (v != null) { e.preventDefault(); ownPress(); src.set(v); }
    }, { passive: false });
    app.addEventListener('pointermove', e => { if (grab && e.pointerId === grab.id && src) { const v = val(e); if (v != null) src.set(v); } });
    const up = e => { if (grab && (!e || e.pointerId == null || e.pointerId === grab.id)) { grab = null; if (dr && dr.v != null) { keepSeen(dr.id, dr.v); if (src && src.spec.let) src.spec.let(dr.v, dr.q); } } };
    if (typeof window !== 'undefined' && window.addEventListener) ['pointerup', 'pointercancel', 'blur'].forEach(ev => window.addEventListener(ev, up));
    app.addEventListener('keydown', e => {
      if (dr && dr.ph === 'play' && src && src.beat && (e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); pressTook('ey-look'); if (src.beat(pressTime(e))) ownPress(); return; }
      if (!src || !dr || dr.ph !== 'set' || state.screen !== 'mini' || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault(); src.step(e.key === 'ArrowLeft' ? -1 : 1);
    });
  }
  const step = d => { const L = live(); if (!L || L.ph !== 'set') return; const [lo, hi] = R.spec.range(L.q), by = spec.num ? 1 : Math.max(1, Math.round((hi - lo) / 200)); if (set((L.v == null ? spec.start(L.q) : L.v) + d * by)) { keepSeen(L.id, L.v); if (spec.let) spec.let(L.v, L.q); } };

  const words = (l, q) => (l.v == null ? 'Too few taps · +0' : `${spec.words(l, q)} · +${l.pts}`) + (l.ans ? ANS[l.ans] : '');
  const litOf = l => (!l ? null : l.top != null ? 't' + l.top : l.band < 3 ? l.band : null);
  function key(c, lit, at) {
    const chip = (i, words, pts) => `<span ${i === lit ? (at != null ? lateAt('eyk', at, 'hit late') : 'class="eyk hit"') : 'class="eyk"'}><b>${words}</b> = ${pts}</span>`;
    const top = (c.top || []).map(([w, pts], i) => (pts > c.p[0] ? chip('t' + i, i ? `±${w}${spec.unit}` : 'Exact', pts) : '')).join('');
    return `<div class="eykey${top ? ' more' : ''}" aria-label="Scoring">${top}${c.b.map((b, i) => (c.p[i] > 0 ? chip(i, `±${b}${spec.unit}`, c.p[i]) : '')).join('')}</div>`;
  }

  function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn) {
    hook();
    const c = eyeCfg(mini), s = a && a.eye ? a.eye : null, own = !!s && ownMove(a), rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest;
    const mine = !view && !s && !locked && !d, waits = !view && !d && !s && eyeWaits(mini, turn), by = l ? l.by : turn, q = R.roundOf(mini, by, l ? l.n : undefined), id = idOf(mini, by);
    if (mine && !waits && !(dr && dr.id === id)) { const o = readSeen(), was = !spec.beat && id in o; if (!(dr && dr.ph === 'play')) dr = { id, sq: state.zoom, spec, q, ph: spec.look && !was ? 'idle' : 'set', t0: 0, v: was && Number.isInteger(o[id]) ? o[id] : null }; grab = null; }
    src = { spec, mini, a: s ? a : null, s, own, rest, q, by, mine: mine && !waits, id, set, step, look, send, beat: spec.beat ? beat : null };
    const pre = s && !own ? eyePre(s) : 0, say = s ? pre + s.tm.say : null, o = { view, turn };
    const tal = p => ptsTally(p, o, c.goal, Math.min(c.goal, s && s.by === p ? s.to : mini.pts[p]), s && s.by === p ? Math.min(c.goal, s.from) : null, say || 0);
    const D = (mine && !waits) || (dr && dr.ph === 'play' && dr.id === id) ? dr : null, ph = D ? D.ph : null;
    const note = !l && !view && !d && mini.final ? (waits ? 'No answer came: the square is yours' : `${NT(mini.final.by)} is there: one go to answer`) : '';
    const ans = l && l.ans ? ' ans' : '';                           // (an answering go's verdict rides the line: set smaller, so it is never cut)
    const line = s ? `<p ${lateAt('eyline b-' + BAND[s.band] + ans, say)} role="status">${words(s, q)}</p>` : `<p class="eyline${rest ? ' b-' + BAND[rest.band] + ans : note ? ' note' : ''}" role="status">${rest ? words(rest, q) : note}</p>`;
    const [w, big] = spec.ask(q), card = `<div class="eytgt"><span>${w}</span>${spec.num ? `<b class="eynum">${l ? spec.num(l.v) : D && D.v != null ? spec.num(D.v) : '?'}</b>` : big ? `<b>${big}</b>` : ''}</div>`;
    const can = ph === 'set', dial = spec.dial ? `<div class="eydial"><button class="eystep" data-act="ey-dn" aria-label="Less"${can ? '' : ' disabled'}>−</button><div class="eytrack${can ? ' live' : ''}"><div class="eyrail"><i class="eyknob"></i></div></div><button class="eystep" data-act="ey-up" aria-label="More"${can ? '' : ' disabled'}>+</button></div>` : '';
    const opening = spec.look && (!D || ph === 'idle' || ph === 'look' || ph === 'play');
    const btn = view ? '' : waits ? `<button class="big ${by} eygo" data-act="move" ${mv('claim')}${mine ? '' : ' disabled'}>Take it</button>`
      : opening && !s && !rest ? `<button class="big ${by} eygo" data-act="ey-look"${ph === 'idle' || ph === 'play' ? '' : ' disabled'}>${ph === 'play' ? spec.go : typeof spec.look === 'function' ? spec.look() : spec.look}</button>`
        : `<button class="big ${by} eygo" data-act="ey-go"${can && D.v != null ? '' : ' disabled'}>${spec.go}</button>`;
    go();
    return `<div class="g-eye ${spec.cls} pc-${by}"><div class="ctals two">${tal('X')}${tal('O')}</div>${card}` +
      `<div class="eyfield${can ? ' live' : ''}"><canvas class="eycv ${spec.cls}" role="img" aria-label="${spec.name}"></canvas>${spec.extra ? spec.extra({ can, view }) : ''}</div>` +
      `${line}${dial}${btn}${key(eyeCfg(mini), litOf(l), say)}</div>`;
  }
  return {
    ownLine: true, replay: { synth: () => [] }, screen,             // (a guess is never pressed in: its move plays from the flash)
    actions: { ...ACTIONS, ...(spec.actions || {}) },
    miniature: mini => { const g = eyeCfg(mini).goal; return thumbArt(spec.icon, barRows(mini.pts, g), 'teyw col', `${spec.name}: X ${mini.pts.X}, O ${mini.pts.O} of ${g} points`); },
    moveText: (f, who) => (f.eye ? `${who} guessed: +${f.eye.pts}` : ''),
    // The look and the guess are heard only of someone else's attempt; this phone's own were heard live.
    sounds(f, add) {
      const l = f.eye; if (!l) return;
      const mini = src && src.a === f ? src.mini : (state.squares[f.square] || {}).mini, own = ownMove(f), pre = own ? 0 : eyePre(l);
      const q = mini && mini.type === type ? R.roundOf(mini, l.by, l.n) : null; if (!q) return;
      if (!own && spec.peekSounds && l.tm.peek) for (const [n, at, r] of spec.peekSounds(q)) add(n, at, r);
      if (!own && spec.setSounds) for (const [n, at, r] of spec.setSounds(q, l)) add(n, at, r);
      for (const [n, at, r] of spec.showSounds(q, l)) add(n, pre + at, r);
      const at = pre + l.tm.say + 80;
      if (l.band === 0) add('stwBest', at); else if (l.band < 3) add('stwGood', at, l.band === 2 ? 0.85 : 1); else add('stwMiss', at);
    },
    wonAt: (f, total) => total - 500,
  };
}

// ---- drawing the scenes share (in the scene's units) ----
export function poly(c, pts, close = true) { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); if (close) c.closePath(); }
export function fillInk(c, fill) { c.fillStyle = fill; c.fill(); c.stroke(); }
export function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
export function dot(c, x, y, r, fill, ink) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = fill; c.fill(); if (ink) c.stroke(); }
export function text(S, s, x, y, size, fill = S.P.ink, back = '#fff') {   // the scene's words, in the game's face, edged so they read on anything
  const { c } = S; c.save(); c.font = `400 ${size}px Bangers, "Comic Neue", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  if (back) { c.lineWidth = size * 0.28; c.strokeStyle = back; c.strokeText(s, x, y); } c.fillStyle = fill; c.fillText(s, x, y); c.restore();
}
export function burst(S, x, y, r, fill) { const { c } = S; c.beginPath(); for (let k = 0; k < 20; k++) { const a = k * Math.PI / 10, z = k % 2 ? r * 0.66 : r; c.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); } c.closePath(); fillInk(c, fill); }
export function cloud(c, x, y, r) { c.beginPath(); for (const [a, b, z] of [[-1.5, .15, .75], [-.6, -.35, 1], [.6, -.25, .9], [1.5, .2, .7]]) { c.moveTo(x + a * r + z * r, y + b * r); c.arc(x + a * r, y + b * r, z * r, 0, 7); } }
// A person's head: the hair or hat is the caller's. mood 'ok' | 'wow' | 'sad'.
export function face(c, x, y, r, skin, ink, mood = 'ok') {
  dot(c, x, y, r, skin, true);
  c.fillStyle = ink; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * r * 0.36, y - r * 0.08, r * 0.13, 0, 7); c.fill(); }
  const w = c.lineWidth; c.lineWidth = Math.max(w * 0.7, r * 0.12); c.beginPath();
  if (mood === 'wow') { c.arc(x, y + r * 0.45, r * 0.2, 0, 7); c.fill(); } else if (mood === 'sad') { c.arc(x, y + r * 0.75, r * 0.34, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); } else { c.arc(x, y + r * 0.2, r * 0.38, Math.PI * 0.15, Math.PI * 0.85); c.stroke(); }
  c.lineWidth = w;
}
export const SKIN = ['#f2c9a0', '#d79b6c', '#9a6440', '#f7dcc0'];
