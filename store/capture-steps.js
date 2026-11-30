'use strict';
// The states captured (store/capture.js runs this).
module.exports = async ({ page, shot, want, board, openMini, BOARD }) => {
  if (want('board')) {
    const { ctx, p } = await page();
    console.log(await p.evaluate(board, BOARD));
    await shot(p, 'board', 900); await ctx.close();
  }
  // Mini-games in action: a square of the board opened, a few real moves played into it.
  for (const [name, i, plays] of [['candy', 0, 7], ['bullseye', 1, 6], ['plinko', 3, 5], ['claw', 4, 4], ['bs', 5, 6], ['snakes', 6, 7], ['rl', 7, 4], ['c4', 2, 16]]) {
    if (!want(name) && !want('minis')) continue;
    const { ctx, p } = await page();
    const B = [BOARD[0], {}, BOARD[0].map((t, k) => (k === i ? plays : 0)), 'store-' + name];
    await p.evaluate(board, B); await p.evaluate(openMini, [i]);
    if (name === 'bullseye') {   // a throw landing in the bullseye (the aiming lines fade as the dart flies): no sweep line across the board
      await p.waitForTimeout(800);
      await p.evaluate(() => attemptMove({ x: 0.5, y: 0.452 }));
      for (const ms of [700, 1000, 1300]) { await p.waitForTimeout(ms === 700 ? 700 : 300); await p.screenshot({ path: require('node:path').join(__dirname, 'raw', `mini-bullseye-${ms}.png`) }); }
    }
    await shot(p, 'mini-' + name, 1500); await ctx.close();
  }
  if (want('win')) {
    const { ctx, p } = await page();
    await p.evaluate(board, [BOARD[0], { 0: 'X', 4: 'X', 8: 'X', 2: 'O', 7: 'O', 3: 'O' }, [0, 3, 0, 0, 0, 5, 6, 0, 0], 'store']);
    await p.evaluate(() => { state.winner = 'X'; state.winLine = [0, 4, 8]; state.winReason = 'line'; state.counts = { X: 3, O: 3 }; state.endPick = null; state.screen = 'win'; state.zoom = null; state.stamp = null; render(); });
    await shot(p, 'win', 3200); await ctx.close();
  }
  if (want('room')) {
    const { ctx, p } = await page();
    await p.evaluate(async () => {
      state.online = { role: 'host', code: 'PLAYR', me: 'X', joined: true, shownSeq: null, matchId: null, chaos: false }; state.sc = null;
      state.setup.mode = 'online'; state.screen = 'setup'; state.setup.clock = 'm5+5'; state.setup.names = { X: 'You', O: 'Sam' };
      net.status = 'connected'; net.msg = ''; (await import('/src/net/connect.js')).setConnected(true);
      render();
    });
    await shot(p, 'room', 1500); await ctx.close();
  }
  if (want('lineup')) {
    const { ctx, p } = await page();
    await p.evaluate(async () => { const G = await import('/src/games/index.js'); for (let k = 0; k < 150 && !G.VIEWS.ready; k++) await new Promise(r => setTimeout(r, 100)); render(); });
    await shot(p, 'menu', 1500);
    await p.click('[data-act="lineup"]');
    await shot(p, 'lineup', 2500);
    const c = await p.$('[data-act="lu-flip"][data-lu*="claw"]') || (await p.$$('[data-act="lu-flip"]'))[1];
    if (c) { await c.click(); await shot(p, 'lineup-flip', 1200); }
    await ctx.close();
  }
};
