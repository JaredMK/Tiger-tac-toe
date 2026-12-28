// The wobble (styles.css .wob: the title's boiling lines). The lines boil because the noise the page's two filters
// displace them by (index.html #tboil, #tboilt) is drawn again 8 times a second, round four seeds. Until December 2026
// an SVG <animate> in the page did that, and its clock ran on every screen of the game, the title on show or not: the
// browser made a frame 60 times a second for it all match long. Now a timer, kept only while something that wobbles is
// on the page, the page is in front and motion is wanted (Reduce Motion: styles.css takes the filter off as well).
const EVERY_MS = 120, SEEDS = 4;
let timer = null, k = 0, noise = null, calm = null;
const still = () => { if (calm == null && typeof window !== 'undefined' && window.matchMedia) { calm = window.matchMedia('(prefers-reduced-motion: reduce)'); calm.addEventListener?.('change', () => wobbleSync()); } return !!(calm && calm.matches); };
function step() {
  k = (k + 1) % SEEDS;
  for (const n of noise) n.setAttribute('seed', String(k + 1));
}
// After every render (ui/render.js), and as the page goes behind or comes back (below).
export function wobbleSync() {
  if (typeof document === 'undefined' || !document.querySelector) return;
  const on = !document.hidden && !still() && !!document.querySelector('#app .wob');
  if (on && timer == null) {
    if (!noise) noise = [...document.querySelectorAll('#tboil feTurbulence, #tboilt feTurbulence')];
    if (noise.length) timer = setInterval(step, EVERY_MS);
  } else if (!on && timer != null) { clearInterval(timer); timer = null; }
}
export const wobbling = () => timer != null;                        // (the tests)
if (typeof document !== 'undefined' && document.addEventListener) document.addEventListener('visibilitychange', () => wobbleSync());
