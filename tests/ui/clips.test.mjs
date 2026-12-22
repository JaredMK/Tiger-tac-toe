// The "?" cards' walkthroughs (ui/clips.js): every film has its first picture, its captions and a caption for each part;
// every game meant to have one has it; the site, the app and the site's policy let it play.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { CLIP_CUES } from '../../src/ui/clipcues.js';
import { CLIP_TEXT } from '../../src/ui/cliptext.js';

const root = new URL('../../', import.meta.url), at = p => new URL(p, root), read = p => readFileSync(at(p), 'utf8');
const GAMES = 'apple bingo bj bowling bricks bs bullseye bus c4 candy castle coinrace coins gems hangman hex hilo hunt pig pint plinko psoccer shut snakes split takeover wheels wordle'.split(' ');

test('every walkthrough has its film, its first picture, and a caption for each of its parts', () => {
  assert.deepEqual(Object.keys(CLIP_CUES).sort(), GAMES);
  assert.deepEqual(Object.keys(CLIP_TEXT).sort(), GAMES);
  for (const t of GAMES) {
    const c = CLIP_CUES[t], words = CLIP_TEXT[t];
    assert.ok(existsSync(at(`src/games/${t}/meta.js`)), t);
    assert.equal(words.length, c.at.length, `${t}: a caption for each cue`);
    assert.equal(c.at[0], 0, `${t}: the first caption is there from the start`);
    c.at.forEach((v, i) => assert.ok(v < c.ms - 800 && (!i || v - c.at[i - 1] >= 550), `${t}: caption ${i + 1} has time to be read`));
    for (const s of words) assert.ok(s.length <= 64 && !/[<>{}]/.test(s) && /[.?]$/.test(s), `${t}: ${s}`);
    const film = readFileSync(at(`assets/clips/${t}.mp4`)), head = film.indexOf('moov'), body = film.indexOf('mdat');
    assert.equal(film.toString('latin1', 4, 8), 'ftyp', t);
    assert.ok(head > 0 && head < body, `${t}: ready to play from its start`);
    assert.ok(film.length < 450e3 && statSync(at(`assets/clips/${t}.jpg`)).size < 90e3, `${t}: small enough for a phone`);
  }
  assert.equal(readdirSync(at('assets/clips/')).length, 2 * GAMES.length, 'no film left over');
});

test('each game with a walkthrough has its script', () => {
  const src = read('scripts/clips/games.js');
  assert.deepEqual([...src.matchAll(/^  (\w+): \{$/gm)].map(m => m[1]).sort(), GAMES);
});

test('the site serves the films and its policy lets them play from memory', () => {
  assert.match(read('scripts/build-site.js'), /'assets', 'clips'/);
  assert.match(read('firebase.json'), /media-src 'self' blob:;/);
});
