// The walkthroughs' scripts (games.js says how one is written): the shared-board games of December 2026's last batch
// (Roll Four, Thin Ice, Tippy Plank, Water Works, King of the Ring, Knockout).
import { makeRng } from '/src/core/random.js';
import { state } from '/src/ui/app.js';
import { SLIDE } from '/src/ui/slidegame.js';
import { r4Cells } from '/src/games/rollfour/rules.js';
import { KO } from '/src/games/knockout/rules.js';
import { RK, rkCfg, rkTapVal, rkWave } from '/src/games/ringking/rules.js';
import { smart } from './play.js';

// Would this move of mine take the square as it lies in `was`?
const takes = (h, was, m) => { const st = structuredClone(state); st.squares[4].mini = structuredClone(was); st.flash = st.done = null; st.lock = null; st.turn = 'X'; const r = h.E.playMove(st, 4, m, makeRng('sure'), { at: Date.now() }); return !!r.ok && (st.winner === 'X' || st.squares[4].owner === 'X'); };
// A pull is measured as it is made: the flick is a winner only if the flicks a hair off it are too.
const sure = h => (was, m) => [[0, 0], [3, 0], [-3, 0], [0, 1], [0, -1], [3, 1], [-3, -1]].every(([a, p]) => takes(h, was, { ...m, a: m.a + a, p: m.p + p }));
// The last scene: the square a move of mine short of won.
const last = async (h, ok, ms = 500) => { h.cut(); const m = h.near(ok); h.set(x => { x.last = null; }); await h.wait(700); h.roll(); h.cue(); await h.wait(ms); return m; };
// A pull back on a sliding game's table: the finger down at table point `from`, drawn back against the way the piece will go.
async function pull(h, sel, pad, H, from, m, ms = 900) {
  const put = q => { const r = h.q(sel).getBoundingClientRect(), u = r.width / (r.width / r.height * (H + 2 * pad[1])); return [r.left + (q[0] + pad[0]) * u, r.top + (H + pad[1] - q[1]) * u]; };
  const w = m.a / 1800 * Math.PI, len = m.p / 100 * SLIDE.reach;
  await h.glide(put(from), 600); await h.wait(150); h.press(); await h.wait(150);
  await h.glide(put([from[0] - Math.cos(w) * len, from[1] - Math.sin(w) * len]), ms); await h.wait(450); h.lift(); h.hide();
}

// King of the Ring's three taps: each sweep stopped as it stands on the throw's own place, aim and power.
function meets(f, t, want, near) { for (let k = 0; k < 9000; k++) if (Math.abs(f(t + k) - want) <= near) return t + k; throw new Error('the sweep never gets to ' + want); }
async function stop(h, t) { await h.when(t, h.press); await h.wait(110); h.lift(); }
async function taps(h, m, cue) {
  const per = rkCfg(h.mini()).tapMs, want = [m.x, m.a, m.p], near = [0.5, 1, 0.5], f = h.q('canvas.rkgcv').getBoundingClientRect();
  await h.glide([f.left + f.width / 2, f.bottom - f.height * 0.3], 600);
  for (let k = 0; k < 3; k++) { await stop(h, meets(t => rkTapVal(k, rkWave(t - window.__peek.ringking().tap.t0, per[k])), h.clock() + 500, want[k], near[k])); if (cue && k < 2) await h.wait(250); }
  h.hide();
}

export const SCRIPTS = {
  tripleup: {
    async play(h) {
      // A tap whose outcome fits `ok`, nearest the middle of the tray; the new tiles are chosen with it.
      const tap = async (ok, ms = 600) => {
        const m = h.mini(), n = m.n, list = [];
        for (let i = 0; i < n * n; i++) { try { h.luck('X', i, ok); list.push(i); } catch (e) { /* (not this tile) */ } }
        if (!list.length) throw new Error('no such tap'); const mid = i => Math.abs(Math.floor(i / n) - 2) + Math.abs(i % n - 2), c = list.sort((a, b) => mid(a) - mid(b))[0];
        h.luck('X', c, ok); await h.tap(h.q(`[data-act="tup-cell"][data-i="${c}"]`), ms); await h.until(() => !state.flash && !!h.q('[data-act="tup-cell"]')); await h.wait(350);
      };
      h.cue(); await h.wait(900); await tap(m => m.last.n === 0, 700);
      h.cue(); await h.wait(300); await tap(m => m.last.n === 3 && m.last.steps.length === 1); await h.wait(300);
      h.cut(); h.set(m => { m.pts = { X: 46, O: 38 }; m.turns = { X: 0, O: 1 }; m.run = null; m.last = null; }); await h.wait(700); h.roll(); h.cue(); await h.wait(500);
      const c = (() => { const m = h.mini(); for (let i = 0; i < m.n * m.n; i++) { try { h.luck('X', i, (x, r, st) => !!st.squares[4].owner); return i; } catch (e) { /* (not this tile) */ } } throw new Error('no winning tap'); })();
      h.luck('X', c, (x, r, st) => !!st.squares[4].owner); await h.tap(h.q(`[data-act="tup-cell"][data-i="${c}"]`), 600); await h.won();
    },
  },
  rollfour: {
    async play(h) {
      const roll = (ok) => h.move('roll', ok || (m => !!m.dice)), cover = async () => { await h.until(() => h.qa('.rf4c.way').length); await h.wait(500); await h.move(smart(h)); await h.mine(); };
      h.cue(); await h.wait(800); await roll(); h.cue(); await cover(); if (h.mini().dice) await cover();
      await h.them('roll', m => !!m.dice); await h.them(smart(h, 'O')); if (h.mini().dice) await h.them(smart(h, 'O')); await h.wait(300);
      let win; await last(h, (was, m) => { win = m; return Number.isInteger(m) && !!was.dice; });
      await h.until(() => h.btn(win)); await h.wait(500); await h.move(win); await h.won();
    },
  },
  thinice: {
    async play(h) {
      const go = async m => { await h.tap(`[data-act="ice-cell"][data-c="${m.s}"]`); await h.wait(450); if (m.b >= 0) { await h.tap(`[data-act="ice-cell"][data-c="${m.b}"]`); await h.wait(450); } await h.tap('[data-act="ice-go"]'); };
      h.cue(); await h.wait(900); const a = smart(h); await h.tap(`[data-act="ice-cell"][data-c="${a.s}"]`); await h.wait(600);
      h.cue(); await h.wait(300); if (a.b >= 0) { await h.tap(`[data-act="ice-cell"][data-c="${a.b}"]`); await h.wait(450); } await h.tap('[data-act="ice-go"]'); await h.mine();
      await h.them(smart(h, 'O')); await h.wait(300);
      const win = await last(h, (was, m) => m.b >= 0); await go(win); await h.won();
    },
  },
  plank: {
    async play(h) {
      const go = async m => { await h.tap(`[data-act="tpk-pick"][data-k="${m.k}"]`); await h.wait(500); await h.move(m); };
      h.cue(); await h.wait(900); const a = smart(h); await h.tap(`[data-act="tpk-pick"][data-k="${a.k}"]`); await h.wait(700);
      h.cue(); await h.wait(300); await h.move(a); await h.mine(); await h.them(smart(h, 'O')); await h.wait(300);
      const win = await last(h); await go(win); await h.won();
    },
  },
  pipes: {
    async play(h) {
      const cell = c => h.tap(`[data-act="wwp-cell"][data-c="${c}"]`);
      const lay = async (m, slow) => {
        for (let k = 0; k < 6; k++) { await cell(m.c); await h.wait(slow ? 550 : 380); if (h.q(`.wwpc.pend[data-c="${m.c}"]`) && h.E.publicMini(h.mini()) && drafted(m)) break; }
        await h.tap('[data-act="wwp-go"]');
      };
      // (the draft is the view's own: the pipe on show in the cell is read back from its picture's arms)
      const drafted = m => { const p = h.q(`.wwpc.pend[data-c="${m.c}"] svg path.o`), d = p ? p.getAttribute('d') : ''; const bits = (d.includes('V0') ? 1 : 0) | (d.includes('H40') ? 2 : 0) | (d.includes('V40') ? 4 : 0) | (d.includes('H0') ? 8 : 0); return bits === m.m; };
      const mine = () => { const m = smart(h); return m === 'pass' ? null : m; };
      h.cue(); await h.wait(900); let a = mine(); if (!a) throw new Error('no pipe to lay at the start');
      await cell(a.c); await h.wait(700); h.cue(); await h.wait(200); await lay(a, true); await h.mine(); await h.them(smart(h, 'O')); await h.wait(300);
      const win = await last(h, (was, m) => m !== 'pass'); await lay(win); await h.won();
    },
  },
  ringking: {
    tall: true,
    async play(h) {
      const thrw = m => taps(h, m);
      h.cue(); await h.wait(1000); await thrw(smart(h)); h.cue(); await h.mine(); await h.them(smart(h, 'O')); await h.wait(300);
      const win = await last(h, sure(h)); await thrw(win); await h.won();
    },
  },
  knockout: {
    async play(h) {
      const flick = (m, ms) => pull(h, 'canvas.kkocv', [2, 2], 2 * KO.c, h.mini().ds[m.k], m, ms);
      h.cue(); await h.wait(1000); await flick(smart(h), 1000); h.cue(); await h.mine(); await h.them(smart(h, 'O')); await h.wait(300);
      const win = await last(h, sure(h)); await flick(win); await h.won();
    },
  },
};
