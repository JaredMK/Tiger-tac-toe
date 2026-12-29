// Drop a Pin: the screen, the miniature, the move's words and sounds, and this phone's hand on the map.
// The photo at the top (a tap opens it over the whole game, where a drag looks along it; a tap closes it), the world
// map under it on a canvas (ui/stage.js), the reserved result line, and Guess. The map: a drag moves it once it is
// zoomed, two fingers (or +, − and the wheel) zoom about where they are, a tap stands this phone's draft pin there and
// a drag that starts on that pin moves it. Only Guess sends it. 
// A guess plays from its flash for everyone (rules.js GPT): the pin falls, its miles pop out, then a line runs to the
// flag where the photo was taken, with the place's name. The map eases back to the whole world for someone else's pin and
// for the flag. No word of the place is on the page before that. Then the next photo comes up on a clean map: every guess
// has its own. The photo on show is noted on this phone as seen (ui/words.js), whoever's turn it is, and the next one is
// fetched while the guess before it plays; one that would not load says so, and a tap asks again.
import { LICENCES, PHOTO_BY, photoLink } from './credits.js';
import { MINI_LAND, mapRings } from './map.js';
import { EARTH, GPT, PINS, gpLeft, gpPlace, gpRadius, gpUsed } from './rules.js';
import { SND, ownPress } from '../../audio/sound.js';
import { durRate } from '../../core/timer.js';
import { tune } from '../../core/tune.js';
import { attemptMove } from '../../net/moves.js';
import { LIVE_BUILD, NATIVE, haptic, siteUrl } from '../../net/platform.js';
import { blocked } from '../../net/room.js';
import { NT, REDUCED, app, state } from '../../ui/app.js';
import { fxAt } from '../../ui/fx.js';
import { ownMove } from '../../ui/haptics.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { runColors } from '../../ui/runner.js';
import { render } from '../../ui/render.js';
import { stage } from '../../ui/stage.js';
import { markSvgG, thumbArt } from '../../ui/thumbs.js';
import { barRows, ptsTally } from '../../ui/tok.js';
import { PHOTO_APP } from './photos.js';
import { notePhoto } from '../../ui/words.js';

export const ownLine = true;
export const replay = { synth: () => [] };                         // the move is its pin: drawn from the flash, never pressed in
export const GPNV = { zoom: 12, tap: 8, grab: 26, ease: 420, step: 2 };   // the closest zoom; a press that moves less than `tap` px is a tap; how near the draft pin a drag takes it; the map's own moves (ms); a press on +
// (the App Store's app has the first PHOTO_APP inside it, so it plays with no connection; the rest are the site's, and all of
// them in a live update, which leaves the photos out to stay small: scripts/build-live.js)
export const photoFile = i => `${NATIVE && (LIVE_BUILD || i >= PHOTO_APP) ? siteUrl() : ''}assets/geopin/${String(i + 1).padStart(3, '0')}.webp`;

// ---- the projection (Miller's, 360 wide; the top edge at 78 north, the bottom at 57 south) ----
const rad = Math.PI / 180, TOP = 78, FOOT = -57, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const raw = la => -1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * clamp(la, FOOT, TOP) * rad)) / rad, Y0 = raw(TOP);
export const mapY = la => raw(la) - Y0;
export const MAPH = mapY(FOOT);
export const mapLat = y => clamp((Math.atan(Math.exp(-(y + Y0) * rad / 1.25)) - Math.PI / 4) / 0.4 / rad, FOOT, TOP);

// ---- the words ----
export const milesText = mi => (mi >= 1000 ? `${Number((mi / 1000).toFixed(1))}k` : String(mi));
const words = l => (l.hit ? 'Found it!' : l.pts != null ? `+${l.pts} · ${milesText(l.mi)} miles away` : `${milesText(l.mi)} miles away`);

// ---- this phone's hand: the map's camera, the draft pin, the photo opened ----
let cam = { k: 1, x: 180, y: MAPH / 2 }, move = null, src = null, draft = null, big = null, hooked = false, looked = false;   // move: the camera on its way { from, to, t0 }; looked: the last press on the open photo was a drag along it, so its click does not close it
const held = new Map(); let hand = null;                          // the fingers down on the map; what they are doing
const keyOf = (mini, turn) => [state.zoom, state.stats && state.stats.id, state.online && state.online.game, state.moves, turn, mini.ph].join(':');
const live = () => !!(src && src.mine && state.screen === 'mini' && !state.flash && !state.done && !blocked());
const mapEl = () => (app && app.querySelector ? app.querySelector('canvas.gpncv') : null);
const base = (W, H) => Math.min(W / 360, H / MAPH);
function fit(q, W, H) {                                           // the camera kept on the map
  const k = clamp(q.k, 1, GPNV.zoom), s = base(W, H) * k, hw = W / 2 / s, hh = H / 2 / s;
  return { k, x: hw * 2 >= 360 ? 180 : clamp(q.x, hw, 360 - hw), y: hh * 2 >= MAPH ? MAPH / 2 : clamp(q.y, hh, MAPH - hh) };
}
const box = () => { const cv = mapEl(), r = cv && cv.getBoundingClientRect(); return r && r.width > 1 ? r : null; };
const toMap = (r, px, py) => { const s = base(r.width, r.height) * cam.k; return [cam.x + (px - r.width / 2) / s, cam.y + (py - r.height / 2) / s]; };
function glide(to, r) {
  r = r || box(); if (!r) return;
  to = fit(to, r.width, r.height);
  if (REDUCED) { cam = to; move = null; } else move = { from: { ...cam }, to, t0: performance.now() };
  go();
}
function zoomAt(k, r, px, py) {                                  // zoomed to k with the point under (px, py) kept there
  const [mx, my] = toMap(r, px, py), k2 = clamp(k, 1, GPNV.zoom), s = base(r.width, r.height) * k2;
  return fit({ k: k2, x: mx - (px - r.width / 2) / s, y: my - (py - r.height / 2) / s }, r.width, r.height);
}
function place(r, px, py) {
  const [mx, my] = toMap(r, px, py);
  draft = { key: src.key, lat: Math.round(mapLat(clamp(my, 0, MAPH)) * 10) / 10, lon: Math.round(clamp(mx - 180, -180, 180) * 10) / 10 };
  const b = app.querySelector('.gpngo'); if (b) b.disabled = false;
  go();
}
const zoomed = () => { const b = app && app.querySelector ? app.querySelector('.gpnz.out') : null; if (b) b.disabled = cam.k <= 1.01; };
function hook() {
  if (hooked || !app || typeof app.addEventListener !== 'function') return;
  hooked = true;
  const at = (e, r) => [e.clientX - r.left, e.clientY - r.top];
  app.addEventListener('pointerdown', e => {
    if (state.screen !== 'mini' || !e.target.closest) return;
    const ph = e.target.closest('.gpnbig .gpnpan');
    if (ph) { hand = { pan: ph, x: e.clientX, from: big ? big.at : 50, far: 0 }; try { app.setPointerCapture(e.pointerId); } catch (err) { /* (the window still hears it) */ } return; }
    if (!e.target.closest('canvas.gpncv')) return;
    const r = box(); if (!r) return;
    e.preventDefault(); ownPress(); move = null;
    held.set(e.pointerId, at(e, r));
    try { app.setPointerCapture(e.pointerId); } catch (err) { /* (the window still hears it) */ }
    if (held.size === 2) { const [a, b] = [...held.values()]; hand = { two: true, d: Math.max(20, Math.hypot(a[0] - b[0], a[1] - b[1])), k: cam.k, m: toMap(r, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) }; return; }
    if (held.size > 2) return;
    const [px, py] = at(e, r), s = base(r.width, r.height) * cam.k;
    const near = draft && live() && Math.hypot((draft.lon + 180 - cam.x) * s + r.width / 2 - px, (mapY(draft.lat) - cam.y) * s + r.height / 2 - 14 - py) < GPNV.grab;
    hand = { x: px, y: py, cx: cam.x, cy: cam.y, far: 0, pin: near ? [(draft.lon + 180 - cam.x) * s + r.width / 2 - px, (mapY(draft.lat) - cam.y) * s + r.height / 2 - py] : null };
  }, { passive: false });
  window.addEventListener('pointermove', e => {
    if (hand && hand.pan) { hand.far = Math.max(hand.far, Math.abs(e.clientX - hand.x)); if (big) { big.at = clamp(hand.from - (e.clientX - hand.x) / 3, 0, 100); hand.pan.style.setProperty('--at', big.at + '%'); } return; }
    if (!held.has(e.pointerId) || !hand) return;
    const r = box(); if (!r) return;
    const q = at(e, r); held.set(e.pointerId, q);
    const s0 = base(r.width, r.height);
    if (hand.two) {
      if (held.size < 2) return;
      const [a, b] = [...held.values()], k = clamp(hand.k * Math.hypot(a[0] - b[0], a[1] - b[1]) / hand.d, 1, GPNV.zoom), s = s0 * k;
      cam = fit({ k, x: hand.m[0] - ((a[0] + b[0]) / 2 - r.width / 2) / s, y: hand.m[1] - ((a[1] + b[1]) / 2 - r.height / 2) / s }, r.width, r.height); zoomed(); go(); return;
    }
    hand.far = Math.max(hand.far, Math.hypot(q[0] - hand.x, q[1] - hand.y));
    if (hand.far < GPNV.tap) return;
    if (hand.pin) { if (live()) place(r, q[0] + hand.pin[0], q[1] + hand.pin[1]); return; }
    cam = fit({ k: cam.k, x: hand.cx - (q[0] - hand.x) / (s0 * cam.k), y: hand.cy - (q[1] - hand.y) / (s0 * cam.k) }, r.width, r.height); go();
  });
  const up = (e, off) => {
    if (hand && hand.pan) { looked = hand.far >= GPNV.tap; hand = null; return; }
    if (!held.has(e.pointerId)) return;
    const q = held.get(e.pointerId), h = hand; held.delete(e.pointerId);
    if (held.size) { hand = { spent: true, far: 99, x: 0, y: 0, cx: cam.x, cy: cam.y }; if (held.size === 1) { const [l] = held.values(); hand.x = l[0]; hand.y = l[1]; } return; }   // (one finger of a pinch still down: it goes on moving the map, never a tap)
    hand = null;
    const r = box(); if (!r || off || !h || h.two || h.far >= GPNV.tap || h.pin || !live()) return;
    place(r, q[0], q[1]); SND.play('gpnPin'); haptic('tap');
  };
  window.addEventListener('pointerup', e => up(e, false));
  window.addEventListener('pointercancel', e => up(e, true));
  app.addEventListener('error', e => {                           // (an image's error does not bubble: heard on the way down)
    if (!src || !e.target.closest || !e.target.closest('.gpnphoto') || lost === src.photo) return;
    lost = src.photo; render();
  }, true);
  app.addEventListener('wheel', e => {
    if (state.screen !== 'mini' || !(e.target.closest && e.target.closest('canvas.gpncv'))) return;
    const r = box(); if (!r) return;
    e.preventDefault(); move = null; cam = zoomAt(cam.k * Math.exp(-e.deltaY / 300), r, ...at(e, r)); zoomed(); go();
  }, { passive: false });
}
// The next photo, fetched while the guess before it is still on show; and one that would not load.
let next = null, lost = null, tries = 0;
function ahead(ph) { if (next === ph || typeof Image !== 'function') return; next = ph; new Image().src = photoFile(ph); }
function shut() { big = null; const el = app.querySelector('.gpnbig'); if (el) el.hidden = true; }
export const actions = {
  'gpn-photo'() { if (src && lost === src.photo) { lost = null; tries++; render(); return; } big = { key: src && src.photo, at: 50 }; const el = app.querySelector('.gpnbig'); if (el) { el.querySelector('.gpnpan').style.setProperty('--at', '50%'); el.hidden = false; SND.play('open'); } },
  'gpn-shut'(el) { if (looked && el && el.classList && el.classList.contains('gpnpan')) { looked = false; return; } shut(); SND.play('close'); },
  'gpn-in'() { const r = box(); if (r) { const q = draft && src && draft.key === src.key ? { x: draft.lon + 180, y: mapY(draft.lat) } : (move ? move.to : cam); glide({ k: (move ? move.to.k : cam.k) * GPNV.step, x: q.x, y: q.y }, r); } },
  'gpn-out'() { const q = move ? move.to : cam; glide({ k: q.k / GPNV.step, x: q.x, y: q.y }); },
  'gpn-go'() { if (!draft || !live() || draft.key !== src.key) return; const m = { lat: draft.lat, lon: draft.lon }; attemptMove(m); },
};

// ---- the drawing ----
let land = null;
function landPath() {
  if (land) return land;
  land = new Path2D();
  for (const r of mapRings()) { r.forEach(([lo, la], i) => { if (i) land.lineTo(lo + 180, mapY(la)); else land.moveTo(lo + 180, mapY(la)); }); land.closePath(); }
  return land;
}
const back = u => { const k = clamp(u, 0, 1) - 1; return 1 + 2.4 * k * k * k + 1.4 * k * k; }, out = u => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
function pin(c, x, y, r, p, P, o = {}) {                           // its tip at (x, y), r the head's radius, up `lift` px, squashed `sq`
  const hy = -r * 1.9;
  c.save(); c.translate(x, y);
  c.fillStyle = 'rgba(22,18,16,.3)'; c.beginPath(); c.ellipse(0, 0, r * 0.6, r * 0.25, 0, 0, 7); c.fill();
  c.translate(0, -(o.lift || 0)); if (o.sq) c.scale(1 + o.sq * 0.25, 1 - o.sq * 0.3);
  c.lineWidth = Math.max(1.8, r * 0.22); c.lineJoin = 'round'; c.strokeStyle = P.ink; c.fillStyle = p === 'O' ? P.O : P.X;
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-r * 0.35, hy * 0.45, -r * 0.88, hy + r * 0.48); c.arc(0, hy, r, Math.PI - 0.5, 0.5); c.quadraticCurveTo(r * 0.35, hy * 0.45, 0, 0); c.closePath(); c.fill(); c.stroke();
  c.lineCap = 'round'; c.strokeStyle = P.ink; c.lineWidth = r * 0.3; const h = r * 0.42; c.beginPath();
  if (p === 'O') c.arc(0, hy, h, 0, 7); else { c.moveTo(-h, hy - h); c.lineTo(h, hy + h); c.moveTo(h, hy - h); c.lineTo(-h, hy + h); }
  c.stroke(); c.restore();
}
function flag(c, x, y, u, P, dir) {                                // (dir: the way it flies, away from a pin beside it)
  if (u <= 0) return;
  c.save(); c.translate(x, y); c.scale(u * dir, u); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = P.ink; c.lineWidth = 3;
  c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -30); c.stroke();
  c.lineWidth = 2; c.fillStyle = P.green; c.beginPath(); c.moveTo(0, -30); c.lineTo(20, -24); c.lineTo(0, -16); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = P.paper; c.beginPath(); c.arc(0, 0, 3.6, 0, 7); c.fill(); c.stroke(); c.restore();
}
const FONT = "700 15px 'Comic Neue', 'Patrick Hand', sans-serif";
function label(c, text, x, y, u, P, fill, taken, W, H, must) {    // a small sign beside a point: the first of its places that is free and inside
  c.font = FONT; const w = Math.min(W - 6, c.measureText(text).width + 12), h = 21;
  let at = null;
  for (const [dx, dy] of [[14, -28], [-14 - w, -28], [-w / 2, 5], [-w / 2, -58], [14, -8], [-14 - w, -8]]) {
    const q = [clamp(x + dx, 3, W - w - 3), clamp(y + dy, 3, H - h - 3), w, h];
    const free = !taken.some(t => q[0] < t[0] + t[2] && t[0] < q[0] + w && q[1] < t[1] + t[3] && t[1] < q[1] + h);
    if (free) { at = q; break; } if (!at && must) at = q;
  }
  if (!at) return;
  taken.push(at); if (u <= 0) return;
  c.save(); c.translate(at[0] + w / 2, at[1] + h / 2); c.scale(u, u); c.fillStyle = fill; c.strokeStyle = P.ink; c.lineWidth = 2;
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 6); c.fill(); c.stroke(); c.fillStyle = fill === P.green ? '#fff' : P.ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, 1, w - 8); c.restore();
}
const go = stage('canvas.gpncv', (c, W, H, now) => {
  if (!src) return false;
  const P = runColors(), { mini, l, a } = src, at = a ? fxAt('move', a) : null, t = !a || at == null || REDUCED ? Infinity : (now - at) * durRate('move', 'geopin');
  let more = !!a && t < GPT.flag + 700;
  if (a && src.home !== a && (!src.own || t >= GPT.say)) { src.home = a; move = REDUCED ? null : { from: { ...cam }, to: { k: 1, x: 180, y: MAPH / 2 }, t0: now }; if (REDUCED) cam = { k: 1, x: 180, y: MAPH / 2 }; }
  if (move) { const u = out((now - move.t0) / GPNV.ease), f = move.from, g = move.to; cam = { k: f.k * Math.pow(g.k / f.k, u), x: f.x + (g.x - f.x) * u, y: f.y + (g.y - f.y) * u }; if (u >= 1) move = null; else more = true; zoomed(); }
  cam = fit(cam, W, H);
  const s = base(W, H) * cam.k, X = lo => (lo + 180 - cam.x) * s + W / 2, Y = la => (mapY(la) - cam.y) * s + H / 2;
  c.fillStyle = P.sky; c.fillRect(0, 0, W, H);
  c.save(); c.translate(W / 2 - cam.x * s, H / 2 - cam.y * s); c.scale(s, s);
  c.strokeStyle = 'rgba(255,248,232,.28)'; c.lineWidth = 1 / s; c.beginPath();
  for (let lo = 0; lo <= 360; lo += 30) { c.moveTo(lo, 0); c.lineTo(lo, MAPH); } for (const la of [60, 30, 0, -30]) { c.moveTo(0, mapY(la)); c.lineTo(360, mapY(la)); }
  c.stroke();
  const path = landPath(); c.lineJoin = 'round'; c.fillStyle = P.paper; c.strokeStyle = P.ink; c.lineWidth = Math.min(2.2, 1 + cam.k * 0.12) / s; c.stroke(path); c.fill(path, 'evenodd'); c.globalAlpha = 0.4; c.lineWidth = 0.8 / s; c.stroke(path);
  c.restore();
  const taken = [[0, H - 44, 86, 44]], place = src.shown ? gpPlace(src.ph) : null, all = l ? [l] : [], n = all.length - 1;   // (taken: where no sign goes: the zoom buttons, the pins, the signs before)
  if (place && t >= GPT.flag - 200) {
    const u = out((t - GPT.flag + 200) / 500), fx = X(place.lon), fy = Y(place.lat);
    if (gpRadius(mini)) {                                          // the ring that wins, as it lies on this map
      const d = tune(mini).radius / EARTH * u, la0 = place.lat * rad; c.save(); c.strokeStyle = P.green; c.fillStyle = P.green; c.lineWidth = 2.5; c.beginPath();
      for (let k = 0; k <= 48; k++) { const b = k * Math.PI / 24, la = Math.asin(Math.sin(la0) * Math.cos(d) + Math.cos(la0) * Math.sin(d) * Math.cos(b)), lo = place.lon + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la0), Math.cos(d) - Math.sin(la0) * Math.sin(la)) / rad; c.lineTo(X(lo), Y(la / rad)); }
      c.closePath(); c.globalAlpha = 0.25; c.fill(); c.globalAlpha = 1; c.stroke(); c.restore();
    }
    if (l) { const x0 = X(l.lon), y0 = Y(l.lat); c.save(); c.strokeStyle = P.ink; c.lineWidth = 2.5; c.lineCap = 'round'; c.setLineDash([1, 6]); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x0 + (fx - x0) * u, y0 + (fy - y0) * u); c.stroke(); c.restore(); }
  }
  all.forEach((g, i) => {
    const fresh = i === n && !!l, u = fresh ? clamp(t / GPT.drop, 0, 1) : 1, r = fresh ? 10.5 : 8.5;
    if (fresh && a && t >= GPT.drop && t < GPT.drop + 450) { const k = (t - GPT.drop) / 450; c.save(); c.globalAlpha = 1 - k; c.strokeStyle = P.ink; c.lineWidth = 2; c.beginPath(); c.ellipse(X(g.lon), Y(g.lat), 5 + 22 * k, 2.5 + 11 * k, 0, 0, 7); c.stroke(); c.restore(); }
    pin(c, X(g.lon), Y(g.lat), r, g.by, P, fresh ? { lift: (1 - u * u) * 110, sq: t >= GPT.drop && t < GPT.drop + 200 ? Math.sin((t - GPT.drop) / 200 * Math.PI) : 0 } : {});
    taken.push([X(g.lon) - r, Y(g.lat) - r * 3, 2 * r, r * 3]);
  });
  if (place) { const x = X(place.lon), y = Y(place.lat); flag(c, x, y, back((t - GPT.flag) / 320) * (t > GPT.flag ? 1 : 0), P, l && Math.abs(X(l.lon) - x) < 24 && X(l.lon) >= x ? -1 : 1); label(c, place.name, x, y, out((t - GPT.flag - 120) / 250), P, P.green, taken, W, H, true); }
  if (l) label(c, milesText(l.mi), X(l.lon), Y(l.lat), back((t - GPT.say) / 260) * (t > GPT.say ? 1 : 0), P, P.paper, taken, W, H, true);
  if (draft && src.mine && draft.key === src.key) { pin(c, X(draft.lon), Y(draft.lat), 12, src.turn, P); }
  return more;
});

// ---- the view's hooks ----
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  hook();
  const c = tune(mini), s = a && a.gp ? a.gp : null, l = s || ((view || d) && mini.last ? mini.last : null), by = l ? l.by : turn, o = { view, locked, turn }, radius = gpRadius(mini);
  const mine = !view && !locked && !s && !d, ph = l ? l.ph : mini.ph, key = keyOf(mini, turn), shown = !!l, old = src;
  if (draft && draft.key !== key) draft = null;
  if (big && big.key !== ph) big = null;
  const spot = [state.zoom, state.stats && state.stats.id, state.online && state.online.game, mini.used[mini.used.length - 1]].join(':');
  if (!old || old.spot !== spot) { cam = { k: 1, x: 180, y: MAPH / 2 }; move = null; held.clear(); hand = null; }   // another square: the whole world again
  src = { mini, l, a: s ? a : null, own: !!s && ownMove(a), shown, ph, photo: ph, mine, turn, key, spot, home: old && s ? old.home : null };
  if (!view && !d) { if (!l) notePhoto(ph); else if (s && !l.hit) ahead(mini.ph); }
  go();
  const tally = p => {
    if (!radius) return ptsTally(p, o, c.target, mini.score[p], s && a.by === p ? s.from : null, GPT.say);
    const n = gpLeft(mini, p), used = gpUsed(mini, p);
    return arcTally(p, o, `<span class="gpnleft"><b>${n === Infinity ? used : n}</b> ${n === Infinity ? (used === 1 ? 'guess' : 'guesses') : 'left'}</span>`);
  };
  const cls = `gpnline ${l && (l.hit || (l.pts != null && l.mi <= 1000)) ? 'ok' : 'no'}`, text = l ? words(l) : '';
  const line = l ? `<p ${s ? lateAt(cls, GPT.say) : `class="${cls}"`} role="status">${text}${s && a.note === 'out' ? '<small>No guesses left</small>' : ''}</p>` : '<p class="gpnline"></p>';
  const who = PHOTO_BY[ph], file = photoFile(ph) + (tries ? '?r=' + tries : '');
  return `<div class="g-gpn pc-${by}"><div class="ctals">${tally('X')}${tally('O')}</div>
    <button class="gpnphoto" data-act="gpn-photo" aria-label="${lost === ph ? 'The photo did not load: try again' : 'The photo: see it bigger'}"><img src="${file}" alt="A street photo from somewhere in the world" draggable="false">${lost === ph ? '<b class="gpnlost">The photo didn\'t load.<br>Tap to try again.</b>' : ''}<i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg></i></button>
    <div class="gpnmap"><canvas class="gpncv" role="img" aria-label="The world map.${shown ? ` The place: ${gpPlace(ph).name.replace(/"/g, '')}.` : ''}"></canvas><span class="gpnzs"><button class="gpnz in" data-act="gpn-in" aria-label="Zoom the map in">+</button><button class="gpnz out" data-act="gpn-out" aria-label="Zoom the map out"${cam.k <= 1.01 ? ' disabled' : ''}>−</button></span></div>${line}
    ${view ? '' : `<button class="primary gpngo" data-act="gpn-go"${mine && draft ? '' : ' disabled'}>Guess</button>`}
    <div class="gpnbig"${big ? '' : ' hidden'}><div class="gpnpan" data-act="gpn-shut" style="--at:${big ? big.at : 50}%;background-image:url(${file})" role="img" aria-label="The photo, large"></div><button class="gpnx" data-act="gpn-shut" aria-label="Close the photo">×</button><p>Photo: <a href="${photoLink(ph)}" target="_blank" rel="noopener noreferrer">${who[0].replace(/[<>&"]/g, '')}</a>, Panoramax · <a href="${LICENCES[who[1]][1]}" target="_blank" rel="noopener noreferrer">${LICENCES[who[1]][0]}</a></p></div></div>`;
}
// The miniature: the world with everyone's pins on it, over how near each player has come (or their points).
export function miniature(mini) {
  const radius = gpRadius(mini), c = tune(mini), pins = mini.guesses.slice(-PINS);
  const near = p => { const q = mini.guesses.filter(g => g.by === p).map(g => g.mi); return q.length ? Math.max(4, 100 - Math.min(...q) / 80) : 0; };
  const art = `<svg class="tgpn" viewBox="0 0 360 ${MAPH.toFixed(0)}" aria-hidden="true"><rect class="tgsea" width="360" height="${MAPH.toFixed(0)}" rx="14"/><path class="tgland" d="${MINI_LAND}"/>${pins.slice(-8).map(g => `<g class="tgpin ${g.by}" transform="translate(${clamp(g.lon + 180, 24, 336).toFixed(0)} ${clamp(mapY(g.lat), 24, MAPH - 24).toFixed(0)})"><circle r="21"/>${markSvgG(g.by, 9.5)}</g>`).join('')}</svg>`;
  return thumbArt(art, radius ? barRows({ X: near('X'), O: near('O') }, 100) : barRows(mini.score, c.target), 'tgpnw col', radius ? `Drop a Pin: ${gpUsed(mini, 'X') + gpUsed(mini, 'O')} guesses so far` : `Drop a Pin: X ${mini.score.X}, O ${mini.score.O} of ${c.target} points`);
}
export function moveText(f, who) { const l = f.gp; return !l ? `${who} dropped a pin` : l.hit ? `${who} found it: ${gpPlace(l.ph).name}` : `${who} guessed: ${milesText(l.mi)} miles away${l.pts != null ? `, +${l.pts}` : ''}`; }
// The pin's knock, then how it did: the nearer, the higher the note; a ding for a good score, a find's sparkle.
export function sounds(f, add) {
  const l = f.gp; if (!l) return;
  add('gpnDrop', GPT.drop);
  if (l.hit) { add('ding', GPT.say); add('sparkle', GPT.flag); return; }
  if (l.pts != null) { add(l.mi <= 600 ? 'ding' : 'gpnFar', GPT.say, l.mi <= 600 ? 1 : 1.35 - Math.min(0.6, l.mi / 12000)); add('gpnPin', GPT.flag); return; }
  add('gpnFar', GPT.say, 1.4 - Math.min(0.7, l.mi / 10000)); add('gpnPin', GPT.flag);
}
