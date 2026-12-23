// An attempt this phone has started and not finished: a run, a round, a sweep, a hold. Each view that keeps one tells
// which square it is in (`underWay(fn)`: fn() the square's number, null with none), so the two-panel layout (ui/duo.js)
// never lets a stray tap on the board beside the game end it. It imports nothing, so any module may register while the
// page loads.
const checks = new Set();
export const underWay = fn => { checks.add(fn); };
export const attemptIn = sq => [...checks].some(fn => fn() === sq);
