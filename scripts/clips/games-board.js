// The walkthroughs' scripts (games.js says how one is written): the shared-board games of December 2026's last batch
// (Roll Four, Thin Ice, Tippy Plank, Water Works, King of the Ring, Knockout).
import { makeRng } from '/src/core/random.js';
import { state } from '/src/ui/app.js';
import { SLIDE } from '/src/ui/slidegame.js';
import { r4Cells } from '/src/games/rollfour/rules.js';
import { KO } from '/src/games/knockout/rules.js';
import { RK } from '/src/games/ringking/rules.js';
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

export const SCRIPTS = {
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
      const thrw = (m, ms) => pull(h, 'canvas.rkgcv', [3, 3], RK.h, [m.x, RK.y0], m, ms);
      h.cue(); await h.wait(1000); await thrw(smart(h), 1000); h.cue(); await h.mine(); await h.them(smart(h, 'O')); await h.wait(300);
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
