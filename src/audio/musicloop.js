// The background music's loop, "Chaos Bounce" (December 2026): pure, no page (audio/music.js plays it). An original
// tune in C major at 116 bpm, 16 bars, synthesised sample by sample in plain arithmetic with a seeded rng, rendered a
// bar at a time into two buffers: `keep` (bass, marimba, the plucked and whistled tune) and `beat` (kick, snare, hats,
// woodblocks), so the beat can fade out inside a square while the rest plays on. tests/ui/music.test.mjs.
export const MUSIC_BPM = 116;
export const MUSIC_BARS = 16;
export const MUSIC_RATE = 32000;                 // (the buffers' own rate: the browser resamples; hats are kept under 9 kHz anyway)
export const MUSIC_GAIN = 0.12;                  // the loop's level under the effects (`tests/ui/music.test.mjs` holds its loudness under a tap's)
export const MUSIC_FADE = 0.6;                   // s: board <-> square
export const MUSIC_QUIET = new Set(['rhythm', 'echo']);
export const MUSIC_INSIDE = { lp: 700, keep: 0.45, beat: 0 }, MUSIC_OUTSIDE = { lp: 18000, keep: 1, beat: 1 };

// ---------- the score ----------
const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const noteOf = s => { let b = NOTE[s[0]], i = 1; if (s[1] === '#') { b++; i = 2; } else if (s[1] === 'b') { b--; i = 2; } return 12 * (+s.slice(i) + 1) + b; };
const mf = m => 440 * 2 ** ((m - 69) / 12);
const CH = { C: 'C4 E4 G4', Am: 'A3 C4 E4', F: 'F3 A3 C4', G: 'G3 B3 D4', Em: 'E3 G3 B3', G7: 'G3 B3 F4' };
const PROG = ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G', 'F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'G7'];
const A = ['E5@0~.5 G5@.5~.5 A5@1~.5 G5@1.5~.5 E5@2~1 C5@3~.5 D5@3.5~.5',
  'E5@0~1.5 D5@1.5~.5 C5@2~.5 A4@2.5~1.5',
  'C5@0~.5 C5@.5~.5 D5@1~.5 E5@1.5~.5 F5@2~.5 E5@2.5~.5 D5@3~1',
  'B4@0~.5 D5@.5~.5 G5@1~1 G5@2.5~.5 A5@3~.5 B5@3.5~.5'];
const B = ['A5@0~1.5 G5@1.5~.5 F5@2~1 E5@3~1', 'D5@0~1.5 E5@1.5~.5 G5@2~2',
  'B4@0~.5 E5@.5~.5 G5@1~1 B5@2~1 A5@3~1', 'G5@0~1 E5@1~1 C5@2~2',
  'A5@0~.5 A5@.5~.5 G5@1~.5 A5@1.5~.5 C6@2~1 A5@3~1', 'G5@0~1.5 D5@1.5~.5 G5@2~1 B5@3~1',
  'C6@0~.5 G5@.5~.5 E5@1~.5 G5@1.5~.5 C6@2~1', 'B5@0~.5 G5@.5~.5 F5@1~.5 D5@1.5~.5 B4@2~.5 D5@2.5~.5 G5@3~1'];
const TUNE = [...A, ...A, ...B].map(bar => bar.split(' ').map(t => { const [nm, r] = t.split('@'), [b, d] = r.split('~'); return [+b, +d, noteOf(nm)]; }));
const BASS = [[0, .4, 0], [.75, .2, 0], [1.5, .4, 12], [2, .4, 7], [2.75, .2, 7], [3, .3, 12], [3.5, .4, 7]];

// ---------- the instruments: each adds a note into a Float32Array at a sample ----------
const TAU = 2 * Math.PI;
function adsr(t, len, a, d, s, r, hold) {
  if (hold == null) hold = len - r;
  let e = t < a ? t / a : s + (1 - s) * Math.exp(-(t - a) / d);
  if (t > hold) e *= Math.max(0, 1 - (t - hold) / r);
  return e;
}
function make(R) {
  let seed = 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; };
  const put = (buf, at, len, fn) => { const len0 = buf.length, L = Math.floor(len * R); for (let i = 0; i < L; i++) buf[(at + i) % len0] += fn(i / R, i); };
  return {
    marimba(buf, at, m, v) { const f = mf(m); put(buf, at, 1.0, (t, i) => v * (i < 60 ? i / 60 : 1) * (Math.sin(TAU * f * t) * Math.exp(-t * 6) + .35 * Math.sin(TAU * f * 4 * t) * Math.exp(-t * 30) + .12 * Math.sin(TAU * f * 10 * t) * Math.exp(-t * 80))); },
    pluck(buf, at, m, dur, v) {
      const f = mf(m), amps = [1, .44, .28, .176, .112, .064];
      put(buf, at, dur + .5, (t, i) => { let s = 0; for (let k = 1; k <= 6; k++) s += amps[k - 1] * Math.sin(TAU * f * k * t) * Math.exp(-t * (3 + 3 * k)); return v * s * (i < 40 ? i / 40 : 1); });
    },
    whistle(buf, at, m, dur, v) {
      const f = mf(m), len = dur + .05; let ph = 0;
      put(buf, at, len, t => { ph += TAU * f * (1 + .007 * Math.sin(TAU * 5.2 * t) * Math.min(1, Math.max(0, (t - .1) * 4))) / R; return v * (Math.sin(ph) + .06 * Math.sin(2 * ph)) * adsr(t, len, .03, .2, .85, .06); });
    },
    bass(buf, at, m, dur, v) { const f = mf(m), len = dur + .05; put(buf, at, len, t => v * (Math.sin(TAU * f * t) + .25 * Math.sin(TAU * 2 * f * t) + .025 * Math.sin(TAU * 3 * f * t)) * adsr(t, len, .004, .25, .7, .05)); },
    kick(buf, at, v) { let ph = 0; put(buf, at, .35, t => { ph += TAU * (45 + 110 * Math.exp(-t * 30)) / R; return v * Math.sin(ph) * Math.exp(-t * 9); }); },
    snare(buf, at, v) { let p = 0; put(buf, at, .22, t => { const x = rnd(), d = x - p; p = x; return v * (.6 * .6 * d * Math.exp(-t * 20) + .4 * Math.sin(TAU * 190 * t) * Math.exp(-t * 25)); }); },
    hat(buf, at, v) { let p1 = 0, p2 = 0, lp = 0; put(buf, at, .06, t => { const x = rnd(), d1 = x - p1, d2 = d1 - p2; p1 = x; p2 = d1; lp += .7 * (d2 * .35 - lp); return v * lp * Math.exp(-t * 70); }); },
    wood(buf, at, m, v) { const f = mf(m); put(buf, at, .12, t => v * (Math.sin(TAU * f * t) * Math.exp(-t * 45) + .3 * Math.sin(TAU * f * 2.7 * t) * Math.exp(-t * 70))); },
  };
}

// The loop, rendered a bar at a time (a generator: four steps a bar, so the page never stalls). Done: { keep, beat }, each
// a Float32Array of the whole loop at `R`, scaled together so their sum peaks at 1.
export function* renderLoop(R = MUSIC_RATE) {
  const spb = 60 / MUSIC_BPM, len = Math.round(MUSIC_BARS * 4 * spb * R);
  const keep = new Float32Array(len), beat = new Float32Array(len), I = make(R);
  const at = beats => Math.round(beats * spb * R);
  for (let i = 0; i < MUSIC_BARS; i++) {
    const c = PROG[i], ch = CH[c].split(' ').map(noteOf), b = i * 4, root = ch[0] - 12;
    for (const [bb, dd, iv] of BASS) I.bass(keep, at(b + bb), root + (c === 'G7' && bb === 3.5 ? 10 : iv), dd * spb, .9 * .8);
    yield i;
    for (const off of [.5, 1.5, 2.5, 3.5]) for (const m of ch) I.marimba(keep, at(b + off), m + 12, .32 * .55);
    yield i;
    for (let q = 0; q < 4; q++) {
      if (q % 2 === 0) I.kick(beat, at(b + q), .75); else I.snare(beat, at(b + q), .55 * .75);
      I.hat(beat, at(b + q + .5), .5 * .45); I.hat(beat, at(b + q), .25 * .45);
    }
    if (i % 4 === 3) { I.wood(beat, at(b + 3.5), noteOf('C6'), .3 * .75); I.wood(beat, at(b + 3.75), noteOf('E6'), .35 * .75); }
    yield i;
    for (const [bb, dd, m] of TUNE[i]) { I.pluck(keep, at(b + bb), m, dd * spb, .75 * .9); I.whistle(keep, at(b + bb), m, dd * spb, .22); }
    yield i;
  }
  let peak = 0;
  for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(keep[i] + beat[i]));
  for (let i = 0; i < len; i++) { keep[i] /= peak; beat[i] /= peak; }
  return { keep, beat };
}

