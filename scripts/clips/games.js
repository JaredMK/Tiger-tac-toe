// The walkthroughs' scripts: what the finger does in each game, and where each caption (src/ui/cliptext.js, in order)
// begins (h.cue). `h` is stage.js's: tap, glide, press, lift, move (a move's own button, its luck chosen where the
// outcome matters), mine (my turn again), them (a move of the other side's), cut and roll (what is not worth showing).
import { castleCands } from '/src/games/castle/ai.js';
import { castleCfg, castleLib, castleShot } from '/src/games/castle/rules.js';
import { CSV } from '/src/games/castle/view.js';
import { bullsRing, bullsWave } from '/src/games/bullseye/rules.js';
import { bowlPick } from '/src/games/bowling/ai.js';
import { bowlMeterU, bowlPeriods, bowlWave } from '/src/games/bowling/rules.js';
import * as brick from '/src/games/bricks/view.js';
import { BRK, brkAimCol, brkLanding } from '/src/games/bricks/rules.js';
import { gemsArr, gemsMoves } from '/src/games/gems/rules.js';
import { bunchAll, bunchArr } from '/src/games/bunch/rules.js';
import { pintCfg, pintTime } from '/src/games/pint/rules.js';
import { psCands, psWorth } from '/src/games/psoccer/ai.js';
import { PS, psCfg, psCfgFor, psIndex, psRun } from '/src/games/psoccer/rules.js';
import { PSV } from '/src/games/psoccer/view.js';
import { splitAim, splitCfg, splitShape } from '/src/games/split/rules.js';
import { tune } from '/src/core/tune.js';
import { makeRng } from '/src/core/random.js';

// ---- pulling back the catapult: the finger's way for a shot, and the throw it makes ----
const R = Math.round;
const wins = (m, r, st) => !!st.squares[4].owner;                  // (a move whose luck takes the square)
async function pull(h, s, from, ms = 1100) {
  const f = h.q('.csfield').getBoundingClientRect(), full = Math.max(70, Math.min(f.width, f.height) * CSV.pull), len = CSV.least + s.power * (full - CSV.least);
  await h.glide(from, 600); await h.wait(150); h.press(); await h.wait(150);
  await h.glide([from[0] - Math.cos(s.aim) * len, from[1] + Math.sin(s.aim) * len], ms); await h.wait(450); h.lift(); h.hide();
}

// The next moment from `t` on that a meter (`f`: its place at a moment) stands at `want`.
function meets(f, t, want, near) { for (let k = 0; k < 6000; k++) if (Math.abs(f(t + k) - want) <= near) return t + k; throw new Error('the meter never gets to ' + want); }
// A stop: the finger taps where it stands at that moment.
async function stop(h, t) { await h.when(t, h.press); await h.wait(110); h.lift(); }

export const SCRIPTS = {
  castle: {
    async play(h) {
      const m = h.mini(), c = castleCfg(m), M = castleLib(), all = castleCands(m.c.O, c);
      h.cue(); await h.wait(1500);
      const first = all.map(s => [s, castleShot(M, m.c.O, s, c)]).filter(x => !x[1].core && x[1].kind === 'hit').sort((a, b) => (b[1].broke + b[1].off + b[1].cracked) - (a[1].broke + a[1].off + a[1].cracked))[0][0];
      await pull(h, first, [150, 250]); h.cue();
      await h.mine(); h.cut();
      const now = h.mini().c.O; let win = null;
      for (let a = 0.3; a < 1.35 && !win; a += 0.05) for (let p = 0.4; p <= 1 && !win; p += 0.04) { const s = { aim: R(a * 1000) / 1000, power: R(p * 1000) / 1000 }; if (castleShot(M, now, s, c).core) win = s; }
      if (!win) throw new Error('no winning shot');
      await h.wait(1600); h.roll();
      await pull(h, win, [150, 250], 900); h.cue(); await h.won();
    },
  },
  apple: {
    async play(h) {
      h.cue(); await h.wait(1100);
      await h.move('spin', m => m.last.kind === 'pick' && m.last.n === 4); await h.mine(); h.cue();
      await h.move('spin', m => m.last.kind === 'bird'); await h.mine(); h.cut();
      h.set(m => { m.bucket.X = 7; m.bucket.O = 5; }); await h.wait(700); h.roll(); h.cue();
      await h.move('spin', wins); await h.won();
    },
  },
  bingo: {
    tall: true,                                                    // (filmed on a taller screen: its cards' names whole)
    set: m => { m.cards.X = [3, 11, 17, 6, 9, 14, 1, 12, 20]; m.cards.O = [5, 9, 18, 2, 13, 16, 7, 10, 19]; },
    async play(h) {
      h.cue(); await h.wait(1000);
      await h.move('draw', m => m.offer.join() === '4,9,15' || m.offer.includes(9) && m.offer.filter(n => m.cards.X.includes(n)).length === 1); h.cue();
      await h.wait(500); await h.until(() => h.mini().offer.length && h.btn(h.mini().offer.indexOf(9))); await h.wait(500);
      await h.move(h.mini().offer.indexOf(9)); await h.mine(); h.cut();
      h.set(m => { m.called = [9, 2, 3, 19, 6]; m.callBy = ['X', 'O', 'X', 'O', 'X']; m.offer = []; m.last = null; m.calls = { X: 3, O: 2 }; }); await h.wait(700); h.roll(); h.cue();
      await h.move('draw', m => m.offer.includes(20) && !m.offer.includes(14) && !m.offer.includes(1)); await h.wait(500);
      await h.until(() => h.mini().offer.length && h.btn(h.mini().offer.indexOf(20))); await h.wait(400);
      await h.move(h.mini().offer.indexOf(20)); await h.won();
    },
  },
  bullseye: {
    set: m => { m.pts = { X: 6, O: 5 }; },
    async play(h) {
      const peek = window.__peek.bullseye;
      h.cue(); await h.glide('main .gwrap button[data-act="bulls"]', 600); await h.until(() => peek().aim);
      const { aim, src } = peek(); await stop(h, meets(t => bullsWave(t - aim.t0, src.per), h.clock() + 900, 0.5, 0.004)); h.cue();
      await stop(h, meets(t => bullsWave(t - peek().aim.t1, src.perY), h.clock() + 900, 0.452, 0.004)); h.cue();
      await stop(h, meets(t => bullsRing(src.circ, t - peek().aim.t2), h.clock() + 1100, src.circ.rmin, 0.25)); h.hide(); await h.wait(500); h.cue();
      await h.won();
    },
  },
  bowling: {
    set: m => { m.pins = { X: 21, O: 17 }; },
    async play(h) {
      h.cue(); const m = h.mini(), per = bowlPeriods(tune(m)), pick = bowlPick(m, 'X', makeRng('clip'), 'hard').c, v = [pick.aim, pick.curve, pick.power], f = h.q('.phys').getBoundingClientRect();
      await h.glide([f.left + f.width / 2, f.bottom - 40], 600);
      for (let k = 0; k < 3; k++) {
        if (k) h.cue();
        await stop(h, meets(t => bowlWave(t - window.__peek.bowling().live.t0, per[k], k), h.clock() + 900, bowlMeterU(k, v[k]), 0.004));
      }
      h.hide(); await h.wait(600); h.cue(); await h.won();
    },
  },
  bricks: {
    tall: true,
    set: m => { for (let c = 0; c < 8; c++) for (let k = 56 + c; k >= 0 && !m.tg.X.includes(k) && !m.tg.O.includes(k); k -= 8) if (m.tg.X.some(x => x % 8 === c)) m.wall.S[k] = 0; },   // (part way through: the way up to the player's own bricks open)
    async play(h) {
      // A go: the paddle under the ball by the finger, sent back towards the player's own bricks, until `enough`; then it is let by.
      const go = async enough => {
        await h.tap(await h.until(() => h.q('[data-act="brk-start"]'))); await h.until(() => brick.draft);
        const s = h.q('[data-brk="scene"]').getBoundingClientRect(); await h.glide([s.left + s.width / 2, s.bottom - 26], 250); h.press();
        let last = h.clock(), miss = false;
        for (let d; (d = brick.draft) && d.phase === 'play';) {
          const sim = d.sim, land = brkLanding(sim), dt = Math.min(60, h.clock() - last); last = h.clock();
          if (!miss && enough && enough(sim)) miss = true;
          let want = land ? land.x : sim.x;
          if (land && miss) want = land.x > BRK.w / 2 ? 1 : BRK.w - 1;
          else if (land) want -= Math.max(-0.8, Math.min(0.8, Math.atan2(brkAimCol(sim, land.x) - land.x, BRK.top - BRK.padY) / (BRK.maxAng * Math.PI / 180))) * (sim.half + BRK.r);
          const px = (Math.max(sim.half, Math.min(BRK.w - sim.half, want)) - d.tx) * d.kpx, most = dt * 0.45, a = h.at();
          await h.glide([a.x + Math.max(-most, Math.min(most, px * 0.35)), a.y], 1);
        }
        h.lift(); h.hide();
      };
      h.cue(); await h.wait(700); let t0 = 0;
      await go(sim => { if (!t0 && sim.got.X >= 1) { t0 = 1; h.cue(); } if (sim.t > 4.5 && t0 < 2) { t0 = 2; h.cue(); } return t0 === 2; });
      await h.mine(); h.cut();
      h.set(m => { const own = m.tg.X, keep = own[own.length - 1]; for (const k of own) if (k !== keep) m.wall.S[k] = 0; for (const k of m.tg.O.slice(3)) m.wall.S[k] = 0; for (let k = keep % 8; k < 64; k += 8) if (k !== keep && !m.tg.O.includes(k)) m.wall.S[k] = 0; m.last = null; });
      await h.wait(700); h.roll(); h.cue(); await go(null); await h.won();
    },
  },
  bunch: {
    async play(h) {
      // the biggest bunch of at least `lo` blocks that is not over `hi`, tapped at one of its blocks
      const pop = async (lo, hi, ok) => {
        const m = h.mini(), all = bunchAll(bunchArr(m.b), m.n, 2).map(q => q.cells).filter(q => q.length >= lo && q.length <= hi).sort((a, b) => b.length - a.length);
        for (const q of all) {
          const i = q[Math.floor(q.length / 2)];
          try { h.luck('X', i, ok || (() => true)); } catch (e) { continue; }
          await h.tap(h.q(`[data-act="bunch-cell"][data-i="${i}"]`), 600); return;
        }
        throw new Error('no such bunch');
      };
      h.cue(); await h.wait(900); await pop(3, 5); await h.mine(); await h.wait(300); h.cue(); await pop(4, 9); await h.mine(); h.cut();
      h.set(m => { m.pts = { X: 31, O: 26 }; m.turns = { X: 3, O: 4 }; m.run = null; m.final = null; m.last = null; }); await h.wait(700); h.roll(); h.cue();
      await pop(4, 12, wins); await h.won();
    },
  },
  gems: {
    async play(h) {
      const swap = async (want, ok) => {
        const m = h.mini(), g = gemsArr(m.b), list = gemsMoves(g, m.n).map(q => { let a = q; try { h.luck('X', { a: q[0], b: q[1] }, ok); } catch (e) { a = null; } return a; }).filter(Boolean);
        if (!list.length) throw new Error('no such swap'); const mid = q => Math.abs(Math.floor(q[0] / m.n) - 3) + Math.abs(q[0] % m.n - 3), [a, b] = list.sort((x, y) => mid(x) - mid(y))[0];
        const cell = i => h.q(`[data-act="gems-cell"][data-i="${i}"]`);
        const was = m.last; await h.tap(cell(a), 600); await h.wait(260); h.luck('X', { a, b }, ok); await h.tap(cell(b), 260);
        await h.until(() => h.mini().last !== was, 3000);   // (the move is made as the two gems finish changing places)
      };
      // (one whole turn of three swaps, to the other player's turn; then a last one that wins)
      h.cue(); await h.wait(900); await swap(1, m => m.last.n === 3); await h.mine(); await h.wait(300);
      h.cue(); await swap(1, m => m.last.n >= 6 && m.last.n <= 8 && m.last.steps.length === 2); await h.mine(); await h.wait(300);
      h.cue(); await swap(1, m => m.last.n === 3); await h.wait(1500); h.cut(); await h.mine();
      h.set(m => { const near = m.tune.target - 6; m.pts = { X: near, O: near - 9 }; m.last = null; m.go = 'X'; m.left = 1; }); await h.wait(700); h.roll(); h.cue();
      await swap(1, (m, r, st) => wins(m, r, st) && m.last.steps.length <= 2); await h.won();
    },
  },
  pint: {
    set: m => { m.mark = { X: 0.56, O: 0.5 }; },
    async play(h) {
      const drink = async off => {
        await h.glide('main .gwrap .pntbtn', 600); await h.wait(200); const m = h.mini(), t0 = h.clock() + 60; await h.when(t0, h.press);
        await h.when(t0 + pintTime(pintCfg(m), m.mark.X + off), h.lift); h.hide();
      };
      h.cue(); await h.wait(900); await drink(0.022); h.cue(); await h.mine(); h.cut();
      h.set(m => { m.pts = { X: 1, O: 2 }; m.mark.X = 0.42; m.last = null; }); await h.wait(700); h.roll(); h.cue(); await h.wait(500); await drink(0.002); await h.won();
    },
  },
  psoccer: {
    async play(h) {
      const cv = () => h.q('canvas.psccv').getBoundingClientRect(), put = q => { const r = cv(), u = r.width / (PS.w + 2 * PSV.padX); return [r.left + (q[0] + PSV.padX) * u, r.top + (PS.h + PSV.padY - q[1]) * u]; };
      const run = (m, s) => psRun(psCfgFor(m, 'X'), m.pcs, m.ball, psIndex(psCfg(m), 'X', s.k), s.a, s.p, false);
      const flick = async (s, ms) => {
        const from = h.mini().pcs[psIndex(psCfg(h.mini()), 'X', s.k)], w = s.a / 1800 * Math.PI, len = s.p / 100 * PSV.reach;
        await h.glide(put(from), 600); await h.wait(150); h.press(); await h.wait(150);
        await h.glide(put([from[0] - Math.cos(w) * len, from[1] - Math.sin(w) * len]), ms); await h.wait(450); h.lift(); h.hide();
      };
      h.cue(); await h.wait(1100); const m = h.mini();
      const first = psCands(psCfg(m), m.pcs, m.ball, 'X', [55, 70], false).filter(s => s.k === 4).map(s => [s, run(m, s)]).filter(x => !x[1].goal).sort((a, b) => psWorth(psCfg(m), b[1], 'X') - psWorth(psCfg(m), a[1], 'X'))[0][0];
      await flick(first, 1000); h.cue(); await h.mine(); h.cut();
      h.set(q => { q.pcs = [[50, 7], [44, 40], [24, 52], [70, 60], [56, 74], [38, 131], [66, 116], [30, 100], [80, 92], [46, 60]]; q.ball = [60, 96]; q.last = null; });
      const now = h.mini(), sure = s => [[0, 0], [4, 0], [-4, 0], [0, 2], [0, -2]].every(([a, p]) => run(now, { k: s.k, a: s.a + a, p: s.p + p }).goal === 'X');
      const win = psCands(psCfg(now), now.pcs, now.ball, 'X', [60, 75, 90], false).filter(s => s.a >= 5 && s.a < 1795 && sure(s))[0]; if (!win) throw new Error('no shot at goal');
      await h.wait(700); h.roll(); h.cue(); await h.wait(500); await flick(win, 900); await h.won();
    },
  },
  split: {
    async play(h) {
      const cut = async (angle, share) => {
        const l = splitAim(splitShape(h.mini(), 'X'), angle, share), r = h.q('[data-sp="pad"]').getBoundingClientRect(), d = [l.b[0] - l.a[0], l.b[1] - l.a[1]];
        const inside = []; for (let k = 0; k <= 400; k++) { const q = [l.a[0] + d[0] * k / 400, l.a[1] + d[1] * k / 400]; if (q.every(v => v >= 4 && v <= 96)) inside.push([r.left + q[0] / 100 * r.width, r.top + q[1] / 100 * r.height]); }
        await h.glide(inside[0], 600); await h.wait(150); h.press(); await h.wait(150); await h.glide(inside[inside.length - 1], 1100); await h.wait(250); h.lift(); h.hide();
      };
      h.cue(); await h.wait(1000); await cut(0.5, 0.45); h.cue(); await h.mine(); await h.wait(200); await cut(1.2, 0.5); await h.mine(); h.cut();
      h.set(m => { const need = splitCfg(m).target - 5; m.score = { X: need, O: need + 1 }; m.last = null; }); await h.wait(700); h.roll(); h.cue(); await cut(0.2, 0.503); await h.won();   // (a perfect cut scores 5)
    },
  },
  bj: {
    async play(h) {
      const next = (st, m) => { st.flash = st.done = null; return h.E.playMove(st, 4, m, () => 0.5, { at: Date.now() }); };
      const nice = (lo, hi, gain) => (m, r, st) => {
        const t = c => h.E.bjTotal(c).total; if (!m.hand || t(m.hand.cards) < lo || t(m.hand.cards) > hi || m.hand.cards.some(c => c[0] === 'A')) return false;
        next(st, 'hit'); const a = st.squares[4].mini; if (!a.hand || t(a.hand.cards) < 19) return false;
        next(st, 'stand'); const l = st.squares[4].mini.last; return l && l.res === 'win' && l.dealer.length < 4;
      };
      h.cue(); await h.wait(1000);
      await h.move('deal', nice(10, 14)); h.cue(); await h.until(() => h.btn('hit')); await h.wait(700);
      await h.move('hit'); await h.until(() => h.btn('stand')); await h.wait(500); await h.move('stand'); h.cue(); await h.mine(); h.cut();
      h.set(m => { m.wins.X = 2; m.wins.O = 1; m.last = null; m.pushed = null; }); await h.wait(700); h.roll();
      await h.move('deal', (m, r, st) => { if (!m.hand || h.E.bjTotal(m.hand.cards).total !== 20) return false; next(st, 'stand'); const l = st.squares[4].mini.last; return l && l.res === 'win' && l.dealer.length === 2; });
      await h.until(() => h.btn('stand')); await h.wait(400); await h.move('stand'); await h.won();
    },
  },
  bs: {
    set: m => { m.ships.X = [[15, 16, 17]]; m.ships.O = [[3, 8, 13]]; },
    async play(h) {
      h.cue(); await h.wait(1300); await h.move(6); await h.mine();
      await h.move(8); await h.mine(); h.cue(); await h.wait(300); await h.move(3); await h.mine(); h.cue(); await h.wait(300);
      await h.move(13); await h.won();
    },
  },
  bus: {
    async play(h) {
      const v = c => 'A23456789TJQK'.indexOf(c[0]), last = m => m.prog.X[m.prog.X.length - 1];
      h.cue(); await h.wait(1000); await h.move('red', m => m.last.right && v(m.last.card) === 3); await h.mine();
      h.cue(); await h.wait(300); await h.move('higher', m => m.last.right && v(last(m)) === 10); await h.mine();
      h.cue(); await h.wait(300); await h.move('inside', m => m.last.right && v(last(m)) === 6); await h.mine();
      h.cue(); await h.wait(300); await h.move('S', m => m.last.right); await h.won();
    },
  },
  c4: {
    async play(h) {
      h.cue(); await h.wait(1000); await h.move(3); await h.them(2); await h.move(4); await h.mine(); h.cut();
      h.set(m => { const put = (r, c, p) => { m.cells[r * 7 + c] = p; }; put(5, 3, 'X'); put(5, 4, 'X'); put(5, 2, 'O'); put(4, 3, 'O'); put(4, 4, 'O'); put(3, 4, 'X'); put(4, 2, 'X'); put(3, 3, 'O'); put(5, 1, 'O'); put(3, 2, 'X'); put(5, 5, 'X'); put(2, 4, 'O'); m.last = null; });
      await h.wait(700); h.roll(); h.cue(); await h.wait(900); await h.move(6); await h.won();
    },
  },
  candy: {
    async play(h) {
      h.cue(); await h.wait(1000); await h.move(1, m => m.last.to === 3 || m.last.to === 2); await h.mine(); await h.move(1, m => m.last.to >= 5 && m.last.to <= 8); await h.mine(); h.cut();
      h.set(m => { m.pos.X = 9; m.pos.O = 7; m.last = null; }); await h.wait(700); h.roll(); h.cue(); await h.wait(500);
      await h.move(1, wins); await h.won();
    },
  },
  coins: {
    async play(h) {
      const mine = m => m.coins.filter(c => c === 'X').length;
      h.cue(); await h.wait(1000); await h.move('flip', m => mine(m) === 2); await h.mine(); h.cue();
      await h.wait(300); await h.move('flip', m => mine(m) >= 4 && mine(m) < 5); await h.mine(); await h.move('flip', wins); await h.won();
    },
  },
  coinrace: {
    async play(h) {
      h.cue(); await h.wait(1000); await h.move('flip', m => m.last.to === 6); await h.mine(); h.cue();
      await h.wait(300); await h.move('flip', m => m.last.to === 10); await h.mine(); h.cue(); await h.wait(300); await h.move('flip', wins); await h.won();
    },
  },
  hangman: {
    set: m => { m.word = 'ROCKET'; },
    async play(h) {
      h.cue(); await h.wait(1000); await h.move('E'); await h.mine(); await h.move('S'); await h.mine(); h.cut();
      h.set(m => { m.letters = [['E', 'X'], ['S', 'X'], ['A', 'O'], ['T', 'O'], ['O', 'X'], ['R', 'X'], ['I', 'O']].map(([l, by]) => ({ l, by, hit: 'ROCKET'.includes(l) })); });
      await h.wait(700); h.roll(); h.cue(); await h.wait(700); await h.move('C'); await h.mine(); await h.move('K'); await h.won();
    },
  },
  hex: {
    async play(h) {
      const pick = async c => { await h.tap(await h.until(() => h.q(`[data-act="hx-pick"][data-c="${c}"]`))); await h.wait(250); await h.move(c); };
      h.cue(); await h.wait(1100); await pick(12); await h.them(7); h.cut();
      h.set(m => { m.cells = new Array(25).fill(null); for (const c of [12, 16, 15, 13]) m.cells[c] = 'X'; for (const c of [7, 11, 17, 8]) m.cells[c] = 'O'; m.last = null; });
      await h.wait(700); h.roll(); h.cue(); await h.wait(900); await pick(14); await h.won();
    },
  },
  hilo: {
    set: m => { m.target = 34; },
    async play(h) {
      h.cue(); await h.wait(1000); await h.move(25); h.cue(); await h.them(41); await h.wait(300); await h.move(34); h.cue(); await h.won();
    },
  },
  hunt: {
    set: m => { m.treasure = 45; },
    async play(h) {
      h.cue(); await h.wait(1000); await h.move(18); await h.mine(); h.cue(); await h.wait(500); await h.move(44); await h.mine(); await h.wait(300); h.cue(); await h.move(45); await h.won();
    },
  },
  pig: {
    async play(h) {
      const roll = (n, ms) => h.move('roll', m => m.last.roll === n, ms);
      h.cue(); await h.wait(1000); await roll(6); await h.mine(); await roll(8); await h.mine(); h.cue(); await h.wait(300); await h.move('bank'); await h.mine(); h.cut();
      h.set(m => { m.last = null; }); await h.wait(500); h.roll(); h.cue(); await roll(5); await h.mine(); await roll(5); await h.mine(); await h.wait(300); h.cut();
      h.set(m => { m.bank = { X: 35, O: 28 }; m.last = { by: 'X', kind: 'roll', roll: 7, rolls: [7], pot: 7 }; m.turn = { by: 'X', rolls: [7], pot: 7 }; }); await h.wait(700); h.roll(); h.cue(); await h.wait(500); await h.move('bank'); await h.won();
    },
  },
  plinko: {
    async play(h) {
      h.cue(); await h.wait(1000); await h.move(2, m => !m.last.hit && m.last.pts >= 2); await h.mine(); h.cue();
      await h.wait(300); await h.move(4, m => m.last.hit); await h.mine(); h.cut();
      h.set(m => { m.pts = { X: 9, O: 7 }; m.used = [false, true, true, false, true, true, false]; m.last = null; }); await h.wait(700); h.roll(); h.cue(); await h.move(3, wins); await h.won();
    },
  },
  shut: {
    async play(h) {
      const tile = async n => h.tap(await h.until(() => h.q(`[data-act="shtile"][data-v="${n}"]`)), 330);
      const flip = async list => { await h.until(() => !state.flash && h.q('[data-act="shtile"]')); await h.wait(300); for (const n of list) { await tile(n); await h.wait(150); } };
      h.cue(); await h.wait(900); await h.move('roll', m => m.last.d.join() === '5,3'); h.cue(); await flip([2, 6]); await h.mine(); h.cut();
      h.set(m => { m.up.X = [true, false, true, false, false, false, false]; m.up.O = [true, true, false, true, false, false, true]; m.roll = null; m.last = null; }); await h.wait(700); h.roll(); h.cue(); await h.wait(2000);   // (tiles 1 and 3 left: one die; the 3 is the sixth shut, the lid closes over the 1)
      await h.move('roll', m => m.last.d.join() === '3'); h.cue(); await flip([3]); await h.won();
    },
  },
  snakes: {
    set: m => { m.ladders = [[3, 12], [8, 16]]; m.snakes = [[17, 9], [14, 4]]; },
    async play(h) {
      h.cue(); await h.wait(1000); await h.move('roll', m => m.last.roll === 3); await h.mine(); h.cue(); await h.wait(200); await h.move('roll', m => m.last.roll === 5); await h.mine(); h.cut();
      h.set(m => { m.pos = { X: 16, O: 13 }; m.last = null; }); await h.wait(700); h.roll(); h.cue(); await h.wait(300); await h.move('roll', m => m.last.roll === 4); await h.won();
    },
  },
  takeover: {
    async play(h) {
      h.cue(); await h.wait(1100); await h.move(12); await h.them(18); h.cue(); await h.wait(200); await h.move(22); await h.mine(); h.cut();
      h.set(m => { m.cells = [...'OOOOXXOXXXXXXOXOXOOOOO.OO'].map(c => (c === '.' ? null : c)); m.last = null; });
      await h.wait(700); h.roll(); h.cue(); await h.wait(600); await h.move(22); await h.won();
    },
  },
  wheels: {
    async play(h) {
      h.cue(); await h.wait(1100); await h.move('low', m => m.last.v >= 3); await h.mine(); await h.move('high', m => m.last.v >= 7); await h.mine(); h.cue(); await h.wait(200); await h.move('bank'); await h.mine(); h.cut();
      h.set(m => { m.last = null; }); await h.wait(500); h.roll(); h.cue(); await h.move('high', m => m.last.kind === 'bust'); await h.mine(); await h.wait(300);
    },
  },
  wordle: {
    set: m => { m.word = 'TRAIN'; },
    async play(h) {
      const enter = () => h.tap(h.q('[data-act="enter"]'), 250);
      h.cue(); await h.wait(900); await h.type('CRANE'); await enter(); h.cue(); await h.mine(); await h.wait(900); h.cue(); await h.type('TRAIN'); await enter(); await h.won();
    },
  },
};
