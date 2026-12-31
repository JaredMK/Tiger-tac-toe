// A run or a round under way is finished where it is: no Board button, no Go home; a page put away or reloaded sends it in
// as it stands (the turn is spent), never a fresh try.
import test from 'node:test';
import assert from 'node:assert/strict';
import { chromium, serve, openMatch } from './held-match.mjs';

const ROUNDS = { dash: 'run-go', lane: 'run-go', flap: 'run-go', chopper: 'run-go', stopwatch: 'stw-go', pageturn: 'pt-open', tallorder: 'tall-go', homer: 'hr-go', pizza: 'pizza-go', moles: 'ml-go', slice: 'fs-go', rhythm: 'rt-go', rally: 'rr-go', roadhop: 'rh-go', hippo: 'hgb-go', shark: 'shk-go', frenzy: 'ff-go', snake: 'snk-start', bricks: 'brk-start', swarm: 'swarm-start', muncher: 'mun-start', marchband: 'ey-look', pusher: null };
test('a run or a round under way is never dropped for a fresh one', { skip: !chromium && !process.env.CI && 'Playwright is not installed' }, async t => {
  const srv = await serve(), base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch();
  try {
    for (const [type, act] of Object.entries(ROUNDS)) await t.test(type, async () => {
      const { p, errors } = await openMatch(browser, base, type);
      await p.tap('[data-act="zoom"][data-i="0"]'); await p.waitForTimeout(700);
      await p.tap(act ? `main.mini [data-act="${act}"]` : 'main.mini canvas');
      await p.waitForTimeout(act === 'run-go' ? 3300 : 400);       // (a runner counts down first)
      const moves = await p.evaluate(() => window.state.moves);
      const on = await p.evaluate(async () => (await import('/src/ui/underway.js')).attemptIn(0));
      if (!on) { assert.equal(await p.evaluate(() => !!window.state.flash), true, 'over already: its result on show'); await p.context().close(); return; }
      await p.evaluate(() => { const b = document.querySelector('main.mini [data-act="back"]'); b.disabled = false; b.click(); });
      assert.equal(await p.evaluate(() => window.state.screen), 'mini', 'no way back to the board');
      await p.evaluate(() => document.querySelector('[data-act="pause"]').click()); await p.evaluate(() => { const b = document.querySelector('[data-act="pause-games"]'); if (b) b.click(); });
      assert.equal(await p.evaluate(() => window.state.screen), 'mini', 'nor home');
      if (!await p.evaluate(async () => (await import('/src/ui/underway.js')).attemptIn(0))) { await p.context().close(); return; }
      await p.reload({ waitUntil: 'load' }); await p.waitForSelector('[data-act="games"]');
      const after = await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('tiger-tac-toe.v4')); return (m.state || m).moves; });
      assert.ok(after > moves, `the turn is spent (${moves}, then ${after})`);
      assert.deepEqual(errors, []); await p.context().close();
    });
  } finally { await browser.close(); srv.close(); }
});
