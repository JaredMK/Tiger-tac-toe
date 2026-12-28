// No word twice in a while (core/recentwords.js): what a player was dealt lately in Hangman, Five Letters and Letter Hive is
// skipped, on this phone and online, and the list itself never reaches a phone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as E from '../../src/core/engine.js';
import { freshest, noteDealt } from '../../src/core/recentwords.js';
import { newMini } from '../../src/core/minis.js';
import { WORDS_HANG } from '../../src/games/hangman/words.js';
import { WORDS5 } from '../../src/games/wordle/words.js';
import * as hive from '../../src/games/hive/rules.js';

const only = (...types) => Object.fromEntries(E.TYPES.map(t => [t, types.includes(t)]));
const WORD_GAMES = ['hangman', 'wordle', 'hive'];

test('the lists: enough words that a repeat is rare', () => {
  assert.ok(new Set(WORDS_HANG).size >= 1000, 'Hangman'); assert.ok(new Set(WORDS5).size >= 1500, 'Five Letters'); assert.ok(hive.hiveCount() >= 200, 'Letter Hive');
  const qs = JSON.parse(readFileSync(new URL('../../trivia.json', import.meta.url), 'utf8')).questions;
  assert.ok(qs.length >= 1700, 'Trivia'); assert.ok(new Set(qs.map(q => q.id.slice(0, 6))).size === qs.length, 'each question its own key');
  for (const q of qs) assert.equal(new Set([q.a, ...q.wrong].map(a => a.toLowerCase())).size, 4, q.q);
});

test('freshest: what was seen is left out; with all of it seen, the half seen longest ago', () => {
  const l = ['A', 'B', 'C', 'D'];
  assert.equal(freshest(l, []), l); assert.equal(freshest(l, null), l);
  assert.deepEqual(freshest(l, ['B', 'C']), ['A', 'D']);
  assert.deepEqual(freshest(l, ['D', 'C', 'B', 'A']).sort(), ['A', 'B'], 'the latest first in a list, so A and B are the oldest');
});

test('kept and read back; anything out of shape is left out; two players share a cut evenly', () => {
  const s = { h: ['WINTER', 'COUNTRY'], w: ['OCEAN'], v: [12, 40], p: [7, 3], t: ['12fd1a'], e: [5, 188], s: ['00ab12'], c: ['ffaa00'] };
  assert.deepEqual(E.readWords(E.packWords(s)), s);
  assert.deepEqual(E.readWords({ h: 'WINTER <b> winter', w: 'OCEAN TOOLONG', v: '3 x -1', p: '9 9 y', t: '12fd1a q7', e: '4 -2', s: 'zz', c: '' }), { h: ['WINTER'], w: ['OCEAN'], v: [3], p: [9], t: ['12fd1a'], e: [4], s: [], c: [] });
  for (const junk of [null, 5, 'x', [], { h: 4 }]) assert.equal(E.anyWords(E.readWords(junk)), false);
  assert.deepEqual(E.mergeWords({ h: ['A1', 'A2'] }, { h: ['B1'] }).h, ['A1', 'B1', 'A2']);
  assert.equal(E.addWords({ h: Array.from({ length: 900 }, (_, i) => 'W' + i) }, { h: ['NEW'] }).h.length, E.WORD_KEEP.h);
});

test('a deal draws nothing a player had lately, Shared and Race; with no list the seeded draw is as it was', () => {
  for (const mode of ['shared', 'race']) {
    E.setTune('hangman', { mode }); E.setTune('wordle', { mode });
    try {
      for (const type of ['hangman', 'wordle']) {
        const skip = E.readWords(null), k = type === 'hangman' ? 'h' : 'w', seen = new Set(), rng = E.makeRng('deal' + mode + type);
        for (let i = 0; i < 100; i++) {
          const m = newMini(type, rng, { skip }), got = m.tg ? [m.tg.X, m.tg.O] : [m.word];
          for (const w of got) { assert.ok(!seen.has(w.toUpperCase()), `${type} ${mode}: ${w} again after ${seen.size} words`); seen.add(w.toUpperCase()); }
          assert.deepEqual(new Set(skip[k]), seen, 'and joins the list');
        }
        assert.deepEqual(newMini(type, E.makeRng('s'), { skip: E.readWords(null) }), newMini(type, E.makeRng('s')), 'an empty list changes nothing');
      }
    } finally { E.setTune('hangman', null); E.setTune('wordle', null); }
  }
});

test('Letter Hive: Go! draws letters not had lately, and they join the list', () => {
  const skip = { h: [], w: [], v: Array.from({ length: hive.hiveCount() - 3 }, (_, i) => i) }, last = new Set(), n = hive.hiveCount();
  for (let i = 0; i < 40; i++) { const m = newMini('hive', E.makeRng('hv' + i)); assert.ok(E.applyMove(m, 'X', 'go', E.makeRng('g' + i), skip).ok); last.add(m.pz); assert.ok(m.pz >= n - 3); }
  assert.equal(last.size, 3);
  const m = newMini('hive', E.makeRng('a')), s = E.readWords(null); E.applyMove(m, 'X', 'go', E.makeRng('b'), s); noteDealt(s, m); assert.deepEqual([s.v, s.fresh.v], [[m.pz], [m.pz]]);
});

test('online: both players\' words are skipped, the match remembers its own, and no phone is ever sent the list', () => {
  const had = { X: { h: WORDS_HANG.slice(0, 400).map(w => w.toUpperCase()), w: WORDS5.slice(0, 400).map(w => w.toUpperCase()), v: [1, 2, 3] },
    O: { h: WORDS_HANG.slice(400, 800).map(w => w.toUpperCase()), w: WORDS5.slice(400, 800).map(w => w.toUpperCase()), v: [4, 5, 6] } };
  for (let g = 0; g < 12; g++) {
    const rng = E.makeRng('on' + g), rec = E.newOnlineMatch({ names: { X: 'A', O: 'B' }, games: only(...WORD_GAMES), timer: 30 }, rng, 'm' + g, 0, E.mergeWords(had.X, had.O));
    const { skip } = rec.secrets, dealt = (skip.fresh.h || []).concat(skip.fresh.w || []);
    assert.ok(dealt.length >= 3); for (const k of ['h', 'w']) assert.equal(new Set(skip.fresh[k]).size, (skip.fresh[k] || []).length, 'none twice in the match');
    for (const k of ['h', 'w']) for (const w of skip.fresh[k] || []) assert.ok(!had.X[k].includes(w) && !had.O[k].includes(w), `${k} ${w}`);
    assert.ok(skip.h.length <= E.MATCH_KEEP.h && skip.w.length <= E.MATCH_KEEP.w, 'cut to what a match carries');
    for (const w of dealt) assert.ok(skip.h.includes(w) || skip.w.includes(w));
    const open = JSON.stringify({ ...rec, secrets: null });
    assert.ok(!/"skip"|"fresh"/.test(open)); for (const w of dealt) assert.ok(!open.includes(`"${w}"`), 'a word in play stays the server\'s');
    // the record read back and written again keeps the list, without what the last change dealt
    const st = E.fullState(JSON.parse(JSON.stringify(rec)));
    assert.deepEqual(st.skip.h, skip.h); assert.equal(st.skip.fresh, undefined);
  }
});

test('Trivia: no question a player had lately, Shared and Race, until every other has come; the match carries only its own games\' lists', () => {
  const bank = { questions: Array.from({ length: 120 }, (_, i) => ({ id: (i + 4096).toString(16).padStart(6, '0') + 'aaaa', cat: 'C' + (i % 3), diff: i % 2 ? 'easy' : 'medium', q: `Q${i}?`, a: 'R' + i, wrong: ['A' + i, 'B' + i, 'C' + i] })) };
  E.setTriviaBank(bank);
  try {
    for (const mode of ['shared', 'race']) {
      E.setTune('trivia', { mode });
      const skip = E.readWords(null), rng = E.makeRng('tq' + mode), seen = new Set();
      for (let k = 0; k < 12; k++) {
        const st = { squares: [{ mini: newMini('trivia', rng, { skip }) }], skip }; E.triviaDeal(st, st.squares[0], rng);
        const ids = E.wordsOf(st.squares[0].mini).t; assert.equal(ids.length, mode === 'race' ? 2 : 1);
        for (const q of ids) { assert.ok(!seen.has(q), `${mode}: again after ${seen.size}`); seen.add(q); assert.ok(skip.t.includes(q) && skip.fresh.t.includes(q)); }
      }
    }
    E.setTune('trivia', null);
    const had = { ...E.readWords(null), t: bank.questions.slice(0, 60).map(q => q.id.slice(0, 6)), p: [1, 2, 3], h: ['OCEAN'] };
    const rec = E.newOnlineMatch({ names: { X: 'A', O: 'B' }, games: only('trivia', 'timeline', 'patterns', 'palette'), timer: 30 }, E.makeRng('tm'), 'tm', 0, had), { skip } = rec.secrets;
    assert.ok(skip.t.length > 60 && skip.e.length > 10 && skip.s.length && skip.c.length); assert.deepEqual([skip.p, skip.h], [[], []], 'no list of a game the match cannot deal');
    const lately = bank.questions.slice(0, 60).map(q => q.id.slice(0, 6)); for (const q of skip.fresh.t) assert.ok(!lately.includes(q));
    const open = JSON.stringify({ ...rec, secrets: null }); assert.ok(!/"skip"|"fresh"/.test(open));
  } finally { E.setTune('trivia', null); E.setTriviaBank(null); }
});

test('Palette Duel: another color each time', () => {
  const skip = E.readWords(null), seen = new Set(), rng = E.makeRng('pal');
  for (let k = 0; k < 60; k++) { const m = newMini('palette', rng, { skip }), c = m.t.join(); assert.ok(!seen.has(c)); seen.add(c); }
});

test('a match without a list carries none', () => {
  const rec = E.newOnlineMatch({ names: { X: 'A', O: 'B' }, games: only(...WORD_GAMES), timer: 30 }, E.makeRng('q'), 'q', 0);
  assert.equal(rec.secrets.skip, undefined);
});
