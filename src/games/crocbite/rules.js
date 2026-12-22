// Croc Bite: the rules (games/shared/eye.js holds the scoring). A croc opens its jaws for `look` ms, then snaps them
// shut; the guess is how many degrees wide they were. Which way the croc leans (`tilt`) is the puzzle's too, so the
// jaws are not read off a level line.
import { eyeRules } from '../shared/eye.js';
export const CB = { open: 220, shut: 110 };
const SPEC = {
  type: 'crocbite',
  round(t, r) { return { deg: 14 + Math.floor(r() * 113), tilt: Math.round(r() * 24 - 12), look: t.look }; },
  range: () => [1, 150], off: (q, v) => Math.abs(v - q.deg), place: (q, e) => q.deg + e,
  times: q => ({ peek: q.look + CB.open + CB.shut + 200, set: 900, show: 1700, say: 600 }),
};
export const { spec, roundOf, create, apply, timeoutClose, publicView, randomMove, moveFlash, flashMs } = eyeRules(SPEC);
