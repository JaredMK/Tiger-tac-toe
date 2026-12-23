// What the walkthroughs' scripts share (stage.js has the finger and the clock).
import { makeRng } from '/src/core/random.js';
import { localBest } from '/src/core/ai.js';
import { publicMini } from '/src/core/engine.js';

export const wins = (m, r, st) => !!st.squares[4].owner;                  // (a move whose luck takes the square)
// Later in the square: a stretch not worth showing is cut, the square set as `f` leaves it, and the next caption begins.
export const later = async (h, f, ms = 500) => { h.cut(); h.set(m => { m.last = null; f(m); }); await h.wait(700); h.roll(); h.cue(); await h.wait(ms); };
// The move a side would make at a level, from what it can see.
export const smart = (h, by = 'X', level = 'normal') => localBest(publicMini(h.mini(), by), by, makeRng('smart' + JSON.stringify(h.mini().last || 0)), {}, { value: 1, behind: 0, level, diff: 'hard', until: null }).move;
// The last move: the square a move of mine short of won, then won.
export const finish = async (h, ok, ms = 700, good = () => true) => {   // (`good(m)`: what the winning move's luck must also bring)
  h.cut(); const m = h.near(ok); h.set(x => { x.last = null; }); await h.wait(700); h.roll(); h.cue(); await h.wait(ms);
  await h.move(m, (x, r, st) => wins(x, r, st) && good(x)); await h.won();
};
