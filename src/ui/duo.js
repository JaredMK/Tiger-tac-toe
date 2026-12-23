// The two-panel layout (December 2026, Jared's ask): the main board on one half of the screen and the open mini-game on the
// other, both in view all the time. For an iPad, an unfolded phone, any window wide enough. It is chosen from the room the
// page really has, never from the device, its orientation or its name: each half must hold what a phone's whole screen
// holds (DUO.half wide, the narrowest the mini-games are checked at; DUO.tall tall). Measured again whenever the window
// changes (a fold opened, an iPad turned, a split dragged): the match itself knows nothing of it, so nothing is lost.
//
// The halves are the screen's own halves (styles.css "Two panels"), so on a folding screen the crease falls between them.
// The left half is the board's screen as a phone has it, header, board and foot; the right is the square's screen, or a
// quiet panel while none is open. One screen at a time stays the layout for Practice (one square, no board to see), the
// admin's test play and Super Chaos (its replays are laid over the board).
import { N, app, isYou, sbx, state, viewer } from './app.js';
import { hashSvg } from './hash.js';
import { GAME_SCREENS, duoFits } from './duofit.js';
import { render } from './render.js';

let wide = false;
export const duoOn = () => wide && GAME_SCREENS.includes(state.screen) && !state.practice && !state.sc && !sbx.on;

function measure() {
  const cs = getComputedStyle(app);                             // (the page's padding is the safe areas: a status bar down one side, a camera)
  return duoFits(window.innerWidth, window.innerHeight, parseFloat(cs.paddingLeft) || 0, parseFloat(cs.paddingRight) || 0);
}
export function init() {
  wide = measure();
  let redraw = 0;
  window.addEventListener('resize', () => {
    const was = duoOn();
    wide = measure();
    if (duoOn() !== was) { clearTimeout(redraw); render(); return; }   // (the layout itself changes: at once)
    if (!duoOn()) return;
    clearTimeout(redraw); redraw = setTimeout(render, 120);     // (the same two panels at another size: what is sized as it is drawn, drawn again once the window settles)
  });
}

const HASH = hashSvg('duohash', 7);
// The right half while no square is open.
export function restPanel(review) {
  const t = state.turn, mine = viewer();
  const say = review || state.winner ? 'Tap a square to see how it ended'
    : mine && t !== mine ? `${N(t)}'s move`
      : isYou(t) || mine === t ? 'Pick a square' : `${N(t)}, pick a square`;
  return `<section class="duorest"><div class="duobox">${HASH}<p role="status">${say}</p></div></section>`;
}
