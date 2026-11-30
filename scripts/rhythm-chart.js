#!/usr/bin/env node
'use strict';
// Rhythm Tap's track charts (November 2026). Drop licensed audio tracks into assets/rhythm/ (MP3 is best: it plays in
// every browser and the app; WAV and M4A/AAC and OGG also work, WAV even without ffmpeg) with, optionally, their
// credits in assets/rhythm/tracks.json ({ "<file name>": { "title": "...", "artist": "...", "licence": "..." } }).
// Then run:
//   node scripts/rhythm-chart.js            (every track in assets/rhythm/)
//   node scripts/rhythm-chart.js --dry      (report what it finds, write nothing)
// For each track it decodes the audio (ffmpeg, or a WAV directly), finds its onsets (spectral flux in three bands, peak
// picked against a running average), its tempo (the onset envelope's autocorrelation, 70 to 180 beats a minute), snaps
// the onsets to the half-beat grid where they are near it, keeps them playable (at least `MIN_GAP` ms apart), gives
// each note a lane by the band it was loudest in (low, middle, high) and a pitch by its brightness, and writes every
// track's chart to src/games/rhythm/tracks.js (which the page and the server both read: the server scores a round by
// its chart). A game picks one of the tracks at random when its square is dealt; each round plays a stretch of it.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const DIR = path.join(__dirname, '..', 'assets', 'rhythm'), OUT = path.join(__dirname, '..', 'src', 'games', 'rhythm', 'tracks.js');
const SR = 22050, FRAME = 1024, HOP = 256, MIN_GAP = 220, SNAP = 70;
const AUDIO = /\.(mp3|wav|m4a|aac|ogg|oga|flac)$/i;

// The audio as mono samples at SR: a 16-bit, 24-bit or float WAV read here; anything else (or another rate) by ffmpeg.
function decode(file) {
  if (/\.wav$/i.test(file)) { const w = readWav(fs.readFileSync(file)); if (w) return w.rate === SR ? w.data : resample(w.data, w.rate, SR); }
  let raw;
  try { raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 30 }); }
  catch (e) { throw new Error(`${path.basename(file)}: could not decode it (${e.code === 'ENOENT' ? 'ffmpeg is not installed: install it, or use a WAV' : e.message.split('\n')[0]})`); }
  return new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 4));
}
function readWav(b) {
  if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WAVE') return null;
  let p = 12, fmt = null;
  while (p + 8 <= b.length) {
    const id = b.toString('ascii', p, p + 4), len = b.readUInt32LE(p + 4), at = p + 8;
    if (id === 'fmt ') fmt = { code: b.readUInt16LE(at), ch: b.readUInt16LE(at + 2), rate: b.readUInt32LE(at + 4), bits: b.readUInt16LE(at + 14) };
    if (id === 'data' && fmt) {
      const bps = fmt.bits / 8, n = Math.floor(len / (bps * fmt.ch)), out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let s = 0;
        for (let c = 0; c < fmt.ch; c++) {
          const o = at + (i * fmt.ch + c) * bps;
          s += fmt.code === 3 ? b.readFloatLE(o) : fmt.bits === 16 ? b.readInt16LE(o) / 32768 : fmt.bits === 24 ? b.readIntLE(o, 3) / 8388608 : fmt.bits === 32 ? b.readInt32LE(o) / 2147483648 : (b[o] - 128) / 128;
        }
        out[i] = s / fmt.ch;
      }
      return { rate: fmt.rate, data: out };
    }
    p = at + len + (len % 2);
  }
  return null;
}
function resample(x, from, to) { const n = Math.floor(x.length * to / from), out = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i * from / to, k = Math.floor(t), f = t - k; out[i] = (x[k] || 0) * (1 - f) + (x[k + 1] || 0) * f; } return out; }
// A radix-2 FFT's magnitudes (in place on re, im).
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
// Onsets and tempo from the samples: { notes: [[t, lane, tone]], bpm }.
function analyse(x) {
  const frames = Math.max(0, Math.floor((x.length - FRAME) / HOP)), win = Float32Array.from({ length: FRAME }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / FRAME));
  const hz = k => k * SR / FRAME, edges = [0, 250, 2000, SR / 2], prev = new Float32Array(FRAME / 2), flux = new Float32Array(frames), band = [], bright = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const re = new Float64Array(FRAME), im = new Float64Array(FRAME);
    for (let i = 0; i < FRAME; i++) re[i] = x[f * HOP + i] * win[i];
    fft(re, im);
    const b = [0, 0, 0]; let tot = 0, sc = 0, sm = 0;
    for (let k = 1; k < FRAME / 2; k++) {
      const m = Math.log1p(10 * Math.hypot(re[k], im[k])), d = Math.max(0, m - prev[k]); prev[k] = m;
      const j = hz(k) < edges[1] ? 0 : hz(k) < edges[2] ? 1 : 2; b[j] += d; tot += d; sc += m * hz(k); sm += m;
    }
    flux[f] = tot; band.push(b); bright[f] = sm ? sc / sm : 0;
  }
  // each band's flux against its own average (the high band has the most bins: unweighted, cymbals would drown the kick)
  const bm = [0, 1, 2].map(j => band.reduce((a, b) => a + b[j], 0) / Math.max(1, frames) || 1);
  for (let f = 0; f < frames; f++) { band[f] = band[f].map((v, j) => v / bm[j]); flux[f] = band[f][0] + band[f][1] + band[f][2]; }
  // tempo: the onset envelope's autocorrelation over 70-180 beats a minute (an octave error folded into that range)
  const fps = SR / HOP, mean = flux.reduce((a, v) => a + v, 0) / Math.max(1, frames), env = flux.map(v => Math.max(0, v - mean));
  const ac = lag => { let v = 0; for (let i = lag; i < frames; i++) v += env[i] * env[i - lag]; return v / Math.max(1, frames - lag); };
  let bestLag = 0, bestV = -Infinity;
  for (let lag = Math.round(fps * 60 / 180); lag <= Math.round(fps * 60 / 70); lag++) { const v = ac(lag) + 0.5 * ac(2 * lag) + 0.25 * ac(Math.round(lag / 2)); if (v > bestV) { bestV = v; bestLag = lag; } }   // (a beat's period, its double and its half all agreeing)
  const bpm = bestLag ? Math.round(600 * fps / bestLag) / 10 : 100, beat = 60000 / bpm;
  // the beat's phase: the offset of the half-beat grid that the strong onsets sit nearest
  const peaks = [], W = Math.round(fps * 0.25);
  for (let f = 1; f < frames - 1; f++) {
    let avg = 0, n = 0; for (let k = Math.max(0, f - W); k <= Math.min(frames - 1, f + W); k++) { avg += flux[k]; n++; } avg /= n;
    if (flux[f] > flux[f - 1] && flux[f] >= flux[f + 1] && flux[f] > avg * 1.5 && flux[f] > mean * 1.6) peaks.push({ t: f * HOP / SR * 1000 + FRAME * 0.2 / SR * 1000, v: flux[f], f });   // (the onset a little after the frame starts: measured on clicks)
  }
  let phase = 0, bestP = -Infinity; const half = beat / 2;
  for (let ph = 0; ph < half; ph += 5) { let v = 0; for (const p of peaks) { const d = ((p.t - ph) % half + half) % half; v += p.v * Math.cos(2 * Math.PI * d / half); } if (v > bestP) { bestP = v; phase = ph; } }
  // the notes: snapped to the grid near it, the stronger kept where two crowd each other, a lane and a pitch each
  const loud = peaks.slice().sort((a, b) => b.v - a.v), kept = [];
  for (const p of loud) {
    const g = Math.round((p.t - phase) / half) * half + phase, t = Math.abs(g - p.t) <= SNAP ? g : p.t;
    if (kept.some(q => Math.abs(q.t - t) < MIN_GAP)) continue;
    const b = band[p.f], lane = b[0] >= b[1] && b[0] >= b[2] ? 0 : b[1] >= b[2] ? 1 : 2;
    kept.push({ t: Math.round(t), lane, br: bright[p.f] });
  }
  kept.sort((a, b) => a.t - b.t);
  const brs = kept.map(n => n.br).sort((a, b) => a - b), q = v => { let k = 0; while (k < brs.length && brs[k] < v) k++; return brs.length ? Math.min(6, Math.floor(7 * k / brs.length)) : 3; };
  return { bpm, notes: kept.map(n => [n.t, n.lane, q(n.br)]) };
}
function main() {
  const dry = process.argv.includes('--dry');
  const credits = fs.existsSync(path.join(DIR, 'tracks.json')) ? JSON.parse(fs.readFileSync(path.join(DIR, 'tracks.json'), 'utf8')) : {};
  const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => AUDIO.test(f)).sort() : [];
  const tracks = [];
  for (const file of files) {
    const x = decode(path.join(DIR, file)), ms = Math.round(x.length / SR * 1000), a = analyse(x), id = file.replace(AUDIO, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'track';
    const cr = credits[file] || {};
    tracks.push({ id, file, title: String(cr.title || file.replace(AUDIO, '')), artist: String(cr.artist || ''), licence: String(cr.licence || ''), bpm: a.bpm, ms, notes: a.notes });
    console.log(`${file}: ${(ms / 1000).toFixed(1)} s, ${a.bpm} beats a minute, ${a.notes.length} notes (${(a.notes.length / (ms / 1000)).toFixed(2)} a second); lanes ${[0, 1, 2].map(l => a.notes.filter(n => n[1] === l).length).join('/')}${cr.title ? '' : '  (no credits in tracks.json)'}`);
  }
  if (!files.length) console.log(`No audio in ${path.relative(process.cwd(), DIR)}/ : Rhythm Tap keeps its synthesised beat.`);
  if (dry) return;
  const head = fs.readFileSync(OUT, 'utf8').split('\n').filter(l => l.startsWith('//')).join('\n');
  fs.writeFileSync(OUT, `${head}\nexport const TRACKS = ${JSON.stringify(tracks)};\n`);
  console.log(`wrote ${path.relative(process.cwd(), OUT)} (${tracks.length} track${tracks.length === 1 ? '' : 's'})`);
}
if (require.main === module) main();
module.exports = { analyse, readWav, decode, SR };
