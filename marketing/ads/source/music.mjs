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


// The ad's ending: one last C on the downbeat, left to ring. And bar 1's first beat dry, to match levels with the baked loop.
import fs from 'fs';
const R = 32000, spb = 60 / 116, I = make(R);
const n = s => noteOf(s);
function button() {
  const keep = new Float32Array(R * 4), beat = new Float32Array(R * 4);
  I.kick(beat, 0, .75); I.hat(beat, 0, .25 * .45);
  I.bass(keep, 0, n('C3'), 2.2 * spb, .9 * .8);
  for (const m of ['C5', 'E5', 'G5', 'C6']) I.marimba(keep, 0, n(m), .32 * .55 * 1.5);
  I.pluck(keep, 0, n('C6'), 2 * spb, .75 * .9); I.whistle(keep, 0, n('C6'), 1.6 * spb, .22);
  I.pluck(keep, 0, n('G5'), 2 * spb, .75 * .5);
  return [keep, beat];
}
function first() {   // bar 1's first beat, as renderLoop makes it (before its peak scaling)
  const keep = new Float32Array(R * 2), beat = new Float32Array(R * 2), ch = CH.C.split(' ').map(noteOf), root = ch[0] - 12, at = b => Math.round(b * spb * R);
  for (const [bb, dd, iv] of BASS) if (bb < 1) I.bass(keep, at(bb), root + iv, dd * spb, .9 * .8);
  for (const m of ch) I.marimba(keep, at(.5), m + 12, .32 * .55);
  I.kick(beat, 0, .75); I.hat(beat, at(.5), .5 * .45); I.hat(beat, 0, .25 * .45);
  for (const [bb, dd, m] of TUNE[0]) if (bb < 1) { I.pluck(keep, at(bb), m, dd * spb, .75 * .9); I.whistle(keep, at(bb), m, dd * spb, .22); }
  return [keep, beat];
}
const w = (f, [k, b]) => { const x = new Float32Array(k.length); for (let i = 0; i < x.length; i++) x[i] = k[i] + b[i]; fs.writeFileSync(f, Buffer.from(x.buffer)); };
w('button.f32', button()); w('first.f32', first());
