// The shared palette's sounds, made sample by sample in plain arithmetic (no Web Audio nodes), so they are the
// same on every phone and in Node (the tests and scripts/sound-mix.js measure them here). One key, C major
// pentatonic; one family of timbres from the art: paper, cardboard, wood, a toy marimba and xylophone, a small
// brass voice. Nothing square or sawtooth, nothing that lives under 200 Hz.
// audio/sound.js renders each once at load, like every other sound. Also here: `shape` (what the mix does to
// a sound a phone speaker cannot play, or one too bright) and `measure` (the loudness scale the mix is set on).
export const SR = 44100;

// ----- a small kit -----
let seed = 1; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };   // (seeded: the same noise every time)
const buf = secs => new Float32Array(Math.round(secs * SR));
const NOTE = { C4: 60, G4: 67, C5: 72, D5: 74, E5: 76, G5: 79, C6: 84, E6: 88, G6: 91, C7: 96 };
const hz = k => 440 * 2 ** ((NOTE[k] - 69) / 12);
function mix(out, x, at = 0, g = 1) { const o = Math.round(at * SR); for (let i = 0; i < x.length && o + i < out.length; i++) out[o + i] += x[i] * g; return out; }
function biquad(type, f, q) {                                       // (the RBJ cookbook's)
  const w = 2 * Math.PI * Math.min(f, SR * 0.45) / SR, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al; let b0, b1, b2;
  if (type === 'lp') { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = b0; } else if (type === 'hp') { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = b0; } else { b0 = al; b1 = 0; b2 = -al; }
  return [b0 / a0, b1 / a0, b2 / a0, -2 * cs / a0, (1 - al) / a0];
}
// A filter ('lp', 'hp' or 'bp'); f a frequency, or a function of the time in seconds for one that moves.
export function filt(x, type, f, q = 0.707) {
  const y = new Float32Array(x.length), mv = typeof f === 'function'; let x1 = 0, x2 = 0, y1 = 0, y2 = 0, c = biquad(type, mv ? f(0) : f, q);
  for (let i = 0; i < x.length; i++) { if (mv && i % 16 === 0) c = biquad(type, f(i / SR), q); const v = c[0] * x[i] + c[1] * x1 + c[2] * x2 - c[3] * y1 - c[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; }
  return y;
}
const noise = secs => { const x = buf(secs); for (let i = 0; i < x.length; i++) x[i] = rnd(); return x; };
// An envelope: a raised-cosine attack, an exponential decay (tau), and the last 8 ms faded to nothing.
function env(x, att, tau) { const a = Math.max(1, Math.round(att * SR)), f = Math.round(0.008 * SR); for (let i = 0; i < x.length; i++) { let g = i < a ? 0.5 - 0.5 * Math.cos(Math.PI * i / a) : Math.exp(-(i - a) / (tau * SR)); const left = x.length - i; if (left < f) g *= left / f; x[i] *= g; } return x; }
// A tone of several partials [ratio, amp, tau]; f a frequency, or a function of the time for a glide.
function tone(f, secs, parts, att = 0.004) {
  const out = buf(secs), mv = typeof f === 'function';
  for (const [ratio, amp, tau] of parts) { const x = buf(secs); let ph = 0; for (let i = 0; i < x.length; i++) { ph += 2 * Math.PI * (mv ? f(i / SR) : f) * ratio / SR; x[i] = Math.sin(ph) * amp; } mix(out, env(x, att, tau)); }
  return out;
}
// A toy marimba or xylophone bar: the bar's own overtones (4x and 10x; a xylophone's 3x and 6x) and the mallet's knock.
function mallet(f, secs, o = {}) {
  const k = o.xylo ? [3, 6] : [4, 10], tau = o.tau || secs * 0.3;
  const out = tone(f, secs, [[1, 1, tau], [k[0], o.bright == null ? 0.3 : o.bright, tau * 0.3], [k[1], 0.08, tau * 0.1]], o.att || 0.003);
  return mix(out, env(filt(noise(0.02), 'bp', Math.min(f * 3, 3200), 1.2), 0.001, 0.004), 0, 0.5);
}
// A woodblock: two close modes and the stick's knock.
function block(f, secs = 0.07) { const out = tone(f, secs, [[1, 1, secs * 0.22], [1.48, 0.45, secs * 0.14], [2.7, 0.15, secs * 0.08]], 0.001); return mix(out, env(filt(noise(0.012), 'bp', f * 1.8, 1), 0.0005, 0.003), 0, 0.6); }
// A small brass voice: harmonics falling off as 1/n under a filter that opens with the note and closes after it.
function brass(f, secs, o = {}) {
  const x = buf(secs), nh = Math.floor(6000 / f), top = o.top || 2600; let ph = 0;
  for (let i = 0; i < x.length; i++) { const t = i / SR; ph += 2 * Math.PI * f * (1 + 0.004 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t / 0.15)) / SR; let s = 0; for (let h = 1; h <= nh; h++) s += Math.sin(ph * h) / h; x[i] = s; }
  const y = filt(x, 'lp', t => 500 + (top - 500) * Math.min(1, t / 0.03) * Math.exp(-Math.max(0, t - 0.05) / (secs * 0.7)), 0.9), a = Math.round((o.att || 0.02) * SR), r = Math.round((o.rel || 0.06) * SR);
  for (let i = 0; i < y.length; i++) { let g = i < a ? i / a : 1; const left = y.length - i; if (left < r) g *= left / r; y[i] *= g; }
  return y;
}
// A slide of paper or card: a band of noise whose pitch falls, under a hump.
function slide(secs, f) { const x = filt(noise(secs), 'bp', f, 1.6), a = Math.round(0.012 * SR); for (let i = 0; i < x.length; i++) x[i] *= i < a ? i / a : Math.max(0, 1 - (i - a) / (x.length - a)) ** 1.6; return x; }
// A soft paper pop (a tap): a puff of mid noise over a tiny falling knock.
const pop = (f, n) => { const out = buf(0.06); mix(out, env(filt(noise(0.05), 'bp', n, 1.1), 0.001, 0.008)); return mix(out, tone(t => f - f * 0.39 * Math.min(1, t / 0.03), 0.05, [[1, 1, 0.012]], 0.001), 0, 0.9); };
// A wooden thump (the stamp coming down): a falling knock with its overtones and a breath of noise.
const thump = () => { const out = buf(0.16); mix(out, tone(t => 260 - 70 * Math.min(1, t / 0.05), 0.15, [[1, 1, 0.045], [2, 0.5, 0.03], [3, 0.15, 0.02]], 0.003)); return mix(out, env(filt(noise(0.06), 'bp', 500, 1.2), 0.002, 0.015), 0, 0.35); };
// A cardboard bonk (a miss).
const bonk = () => { const out = buf(0.14); mix(out, env(filt(noise(0.1), 'bp', 420, 2), 0.001, 0.022), 0, 1.2); return mix(out, tone(t => 430 - 110 * Math.min(1, t / 0.04), 0.12, [[1, 1, 0.03], [2, 0.25, 0.018]], 0.002)); };

// ----- the recipes: name -> () => its samples. A name ending _s is Speed's snappier take of the same sound. -----
const stamp = fast => { const out = buf(fast ? 0.46 : 0.62), tau = fast ? 0.08 : 0.11; mix(out, thump()); mix(out, mallet(hz('C4'), 0.5, { tau: tau + 0.02, bright: 0.2 }), 0.02, 0.6); ['C5', 'E5', 'G5'].forEach((k, i) => mix(out, mallet(hz(k), 0.5, { tau, bright: 0.2 }), 0.03 + i * (fast ? 0.014 : 0.022), 0.6)); return out; };
const won = fast => { const gap = fast ? 0.055 : 0.08, out = buf(gap * 2 + 0.36); ['C5', 'E5', 'G5'].forEach((k, i) => mix(out, mallet(hz(k), 0.3, { tau: 0.08 }), i * gap)); mix(out, mallet(hz('C7'), 0.16, { xylo: true, tau: 0.035, bright: 0.1 }), gap * 3 + 0.01, 0.3); mix(out, mallet(hz('G6'), 0.16, { xylo: true, tau: 0.035, bright: 0.1 }), gap * 3 + 0.05, 0.25); return filt(out, 'lp', 6500); };
const fanfare = fast => {
  const gap = fast ? 0.08 : 0.12, at = fast ? 0.34 : 0.5, hold = fast ? 0.65 : 0.9, out = buf(at + hold + 0.1);
  ['C5', 'E5', 'G5', 'C6'].forEach((k, i) => { mix(out, brass(hz(k), gap + 0.04, { top: 3000 }), i * gap, 0.6); mix(out, mallet(hz(k), 0.25, { tau: 0.07 }), i * gap, 0.8); });
  [['C4', 0.5], ['G4', 0.45], ['C5', 0.55], ['E5', 0.5], ['G5', 0.4]].forEach(([k, g]) => mix(out, brass(hz(k), hold, { top: 2600, att: 0.03, rel: 0.35 }), at, g * 0.6));
  mix(out, env(filt(filt(noise(hold), 'hp', 3000), 'lp', 7000), 0.03, 0.22), at, 0.25);
  return mix(out, mallet(hz('C6'), 0.5, { tau: 0.14 }), at, 0.6);
};
const RECIPES = {
  tap: () => pop(500, 1300),                                        // a button, a square opened: a soft paper pop
  ccBlip: () => pop(560, 1500),                                     // a menu panel: the same pop, a shade brighter
  ccPick() { const out = buf(0.14); mix(out, mallet(hz('G5'), 0.07, { tau: 0.018, bright: 0.2 })); return mix(out, mallet(hz('C6'), 0.09, { tau: 0.022, bright: 0.2 }), 0.045); },   // an option picked: two quick wooden notes up (G, C)
  ccBack: () => slide(0.11, t => 1500 * Math.exp(-t / 0.05) + 600),   // back: a short card slide, falling
  ccBam() { const out = buf(0.34); mix(out, env(filt(noise(0.12), 'bp', 420, 1.1), 0.001, 0.028), 0, 1.3); mix(out, tone(t => 330 - 120 * Math.min(1, t / 0.05), 0.12, [[1, 1, 0.035], [2, 0.4, 0.025]], 0.001), 0, 0.8); mix(out, brass(hz('C5'), 0.26, { top: 3000 }), 0.015, 0.55); return mix(out, brass(hz('G4'), 0.26, { top: 2400 }), 0.015, 0.35); },   // the one big action: a cardboard thump and a short brass stab on C
  error() { const b = f => tone(t => f * (1 + 0.14 * Math.exp(-t / 0.012)), 0.085, [[1, 1, 0.03], [2, 0.3, 0.02], [3, 0.1, 0.012]], 0.002), out = buf(0.2); mix(out, b(hz('E5'))); return mix(out, b(hz('C5')), 0.085); },   // refused: a rubbery bonk-bonk, falling (E, C)
  ding: () => mallet(hz('G5'), 0.3, { xylo: true, tau: 0.09, bright: 0.22, att: 0.006 }),   // good: one xylophone note (G), a soft attack
  thud: bonk,                                                       // a miss: a cardboard bonk about 400 Hz
  buzz: () => tone(t => 300 + 230 * Math.exp(-t / 0.07), 0.26, [[1, 1, 0.09], [2, 0.35, 0.06], [3, 0.12, 0.035]], 0.006),   // bad: a rubbery falling note, no buzz in it
  go() { const out = buf(0.3); mix(out, block(hz('G5'), 0.07)); mix(out, block(hz('G5'), 0.07), 0.09); return mix(out, block(hz('C6'), 0.11), 0.18, 1.15); },   // a run or round starts: tick, tick, tock
  won: () => won(false), won_s: () => won(true),                    // a mini-game won: three marimba notes up (C, E, G) and a small sparkle
  yourTurn() { const out = buf(0.36); mix(out, mallet(hz('C5'), 0.24, { tau: 0.07, att: 0.005 })); return mix(out, mallet(hz('G5'), 0.26, { tau: 0.08, att: 0.005 }), 0.1); },   // your turn: a rising fifth (C, G) on the marimba
  stamp: () => stamp(false), stamp_s: () => stamp(true),            // a square claimed: a wooden thump, then a marimba chord of C rolled upwards
  thump,                                                            // the Draw stamp: the thump alone, no chord
  winFanfare: () => fanfare(false), winFanfare_s: () => fanfare(true),   // the match won: brass and marimba up C, E, G, C, then a held chord under a brushed cymbal
  loss() { const out = buf(1.05); [['G5', 0], ['E5', 0.14], ['D5', 0.3], ['C5', 0.5]].forEach(([k, at], i) => mix(out, mallet(hz(k), 0.4, { tau: 0.09 + i * 0.02, att: 0.005 }), at, 1 - i * 0.08)); return mix(out, mallet(hz('C4'), 0.5, { tau: 0.16, bright: 0.2 }), 0.5, 0.7); },   // the match lost: four marimba notes stepping down and slowing, a low note under the last
  tickSoft: () => block(hz('C6'), 0.05),                            // the clock's last ten seconds: a woodblock
  tickLoud: () => block(hz('E6'), 0.06)                             // its last three: a higher one (the clock plays it a step higher each second: E, G, A)
};
export const SYNTH_NAMES = Object.keys(RECIPES);
// A recipe's samples (the noise seeded afresh, so a sound never depends on what was made before it).
export function synth(name) { seed = 12345; return RECIPES[name](); }

// ----- the mix's own tools -----
// What the mix does to a sound's samples before its level is set. flags: 1 a sound that lives under 180 Hz,
// which a phone speaker cannot play: a layer made from its own shape, moved up to 300-800 Hz, goes over it;
// 2 a long bright sound: rolled off above 7 kHz.
export function shape(x, flags) {
  let y = x;
  if (flags & 1) {
    const r = new Float32Array(x.length); let ex = 0, el = 0; for (let i = 0; i < x.length; i++) r[i] = Math.abs(x[i]);
    const layer = filt(filt(r, 'hp', 300), 'lp', 800); for (let i = 0; i < x.length; i++) { ex += x[i] * x[i]; el += layer[i] * layer[i]; }
    const k = 0.9 * Math.sqrt(ex / (el || 1)), z = new Float32Array(x.length); for (let i = 0; i < x.length; i++) z[i] = 0.6 * x[i] + k * layer[i];
    y = filt(z, 'hp', 90);
  }
  if (flags & 2) y = filt(y, 'lp', 7000);
  return y;
}
// A sound's loudness on the mix's scale: its loudest 46 ms, A-weighted, in dB under a full-scale 1 kHz sine
// (`la`); with its peak, its length, and how much of its energy lies under 180 Hz (`lo`) and over 5 kHz (`hi`).
const FRAME = 2048;
function fft(re, im) {
  for (let i = 1, j = 0; i < FRAME; i++) { let bit = FRAME >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= FRAME; len <<= 1) { const ang = -2 * Math.PI / len; for (let i = 0; i < FRAME; i += len) for (let k = 0; k < len / 2; k++) { const wr = Math.cos(ang * k), wi = Math.sin(ang * k), a = i + k, c = a + len / 2, xr = re[c] * wr - im[c] * wi, xi = re[c] * wi + im[c] * wr; re[c] = re[a] - xr; im[c] = im[a] - xi; re[a] += xr; im[a] += xi; } }
}
let AW = null, HANN = null, REF = 0;
function frame(x, at) { const re = new Float64Array(FRAME), im = new Float64Array(FRAME); for (let i = 0; i < FRAME; i++) re[i] = (x[at + i] || 0) * HANN[i]; fft(re, im); const P = new Float64Array(FRAME / 2); for (let k = 0; k < FRAME / 2; k++) P[k] = re[k] * re[k] + im[k] * im[k]; return P; }
export function measure(x) {
  if (!AW) {
    const aw = f => { if (f < 10) return 0; const f2 = f * f, ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)); return (ra * 1.2589) ** 2; };
    AW = Array.from({ length: FRAME / 2 }, (_, k) => aw(k * SR / FRAME)); HANN = Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (FRAME - 1)));
    const s = new Float32Array(FRAME); for (let i = 0; i < FRAME; i++) s[i] = Math.sin(2 * Math.PI * 1000 * i / SR); const P = frame(s, 0); for (let k = 0; k < FRAME / 2; k++) REF += P[k] * AW[k];
  }
  let peak = 0, last = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  if (!peak) return { la: -200, peak: 0, dur: 0, lo: 0, hi: 0 };
  for (let i = 0; i < x.length; i++) if (Math.abs(x[i]) > peak * 0.01) last = i;
  const tot = new Float64Array(FRAME / 2); let la = -200, e = 0, lo = 0, hi = 0;
  for (let at = -FRAME / 2; at < last; at += FRAME / 2) { const P = frame(x, at); let s = 0; for (let k = 0; k < FRAME / 2; k++) { tot[k] += P[k]; s += P[k] * AW[k]; } la = Math.max(la, 10 * Math.log10(s / REF + 1e-20)); }
  for (let k = 1; k < FRAME / 2; k++) { const f = k * SR / FRAME; e += tot[k]; if (f < 180) lo += tot[k]; if (f >= 5000) hi += tot[k]; }
  return { la, peak, dur: last / SR, lo: lo / e, hi: hi / e };
}
