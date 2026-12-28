// An attempt this phone has started and not finished: a run, a round, a sweep, a hold. Each view that keeps one tells
// which square it is in (`underWay(fn, end)`: fn() the square's number, null with none), so the player stays there until it
// is over (net/room.js pinned: no Board button, no other square; ui/input.js: no Go home), and nobody drops a bad one for a
// fresh try. `end()`, where given, lets it go in as it stands: called as the page is hidden (put away, closed or reloaded).
// It imports nothing, so any module may register while the page loads.
const checks = new Map();
let watching = false;
export const underWay = (fn, end) => {
  checks.set(fn, end || null);
  if (!end || watching || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  watching = true;
  document.addEventListener('visibilitychange', () => { if (document.hidden === true) endAttempts(); });
};
export const attemptIn = sq => sq != null && [...checks.keys()].some(fn => fn() === sq);
export function endAttempts() { for (const [fn, end] of checks) if (end && fn() != null) end(); }
