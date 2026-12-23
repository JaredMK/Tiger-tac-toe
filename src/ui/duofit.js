// Whether a window has room for two panels (ui/duo.js): plain arithmetic, no page.
export const DUO = { half: 320, tall: 540 };                    // CSS px: each half less its own side's safe area, and the window's height
export const GAME_SCREENS = ['board', 'mini', 'review', 'review-mini', 'hreview', 'hreview-mini'];
export const duoFits = (w, h, left = 0, right = 0) => w / 2 - Math.max(left, right) >= DUO.half && h >= DUO.tall;
