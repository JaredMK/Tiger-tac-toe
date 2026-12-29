// The walkthroughs' scripts (games.js says how one is written): the games played one tap at a time (a button, a cell,
// a card).
import { tune } from '/src/core/tune.js';
import { wins, later, smart, finish } from './play.js';

export const SCRIPTS = {
  ttt: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move(4); await h.them(0); await h.move(2); await h.them(6);
      h.cue(); await h.wait(500); await h.move(3); await h.them(8); await h.move(5); await h.won();
    },
  },
  memory: {
    async play(h) {
      const c = h.mini().cards, same = (a, b) => c[a].s === c[b].s && c[a].c === c[b].c; let pair; c.forEach((_, a) => c.forEach((_, b) => { if (a < b && same(a, b)) pair = [a, b]; }));
      const card = i => h.q(`[data-act="pick"][data-i="${i}"]`), rest = c.map((_, i) => i).filter(i => !pair.includes(i));
      h.cue(); await h.wait(900); await h.tap(card(rest[0])); await h.wait(500); await h.tap(card(pair[0])); await h.wait(300); h.cue(); await h.mine(); await h.wait(300);
      h.cue(); await h.tap(card(pair[1])); await h.wait(500); await h.tap(card(pair[0])); await h.won();
    },
  },
  bump: {
    async play(h) {
      h.cue(); await h.wait(1000); await h.move('spin', m => m.last.spin === 3); await h.mine();
      await later(h, m => { m.pos.X = 3; m.pos.O = 5; }); await h.move('spin', m => m.last.spin === 2); await h.mine();
      await later(h, m => { m.pos.X = 8; m.pos.O = 6; }); await h.move('spin', wins); await h.won();
    },
  },
  mastermind: {
    set: m => { m.code = [4, 1, 3, 5]; },
    async play(h) {
      const guess = async g => { for (const c of g) { await h.tap(h.q(`[data-act="mmcol"][data-c="${c}"]`), 330); await h.wait(120); } await h.tap(await h.until(() => h.q('[data-act="move"]:not(:disabled)'))); };
      h.cue(); await h.wait(900); await guess([4, 3, 1, 0]); await h.until(() => state.flash); h.cue(); await h.mine(); await h.wait(1300);
      h.cue(); await guess([4, 1, 3, 5]); await h.won();
    },
  },
  rl: {
    async play(h) {
      const spin = async ok => { await h.wait(300); const b = await h.until(() => h.q('[data-act="move"]:not(:disabled)')); await h.glide(b); h.luck('X', JSON.parse(b.dataset.m), ok); await h.tap(null); };
      h.cue(); await h.wait(900); await h.tap(h.q('[data-act="rlgrp"][data-g="g2"]')); h.cue(); await spin(m => m.last.hit && m.last.n === 12); await h.mine();
      await later(h, m => { m.hits.X = 1; m.hits.O = 1; }); for (const n of [2, 5, 9, 12, 15, 18, 20, 23]) await h.tap(h.q(`[data-act="rlnum"][data-n="${n}"]`), 170); await spin(wins); await h.won();
    },
  },
  echo: {
    tall: true,
    async play(h) {
      const go = async (n, tap) => {
        await h.tap(await h.until(() => h.q(`[data-act="echo-bet"][data-n="${n}"]`)), 500); await h.tap(h.q('[data-act="echo-go"]'), 600);
        const seq = (await h.until(() => h.mini().bet)).seq;
        await h.wait(n * (tune(h.mini()).step || 450) + 250); if (tap) h.cue();
        for (const k of seq) await h.tap(await h.until(() => h.q(`.epad.live[data-k="${k}"]:not(:disabled)`)), 260);
      };
      h.cue(); await h.wait(900); await go(5, true); h.cue(); await h.mine();
      h.cut(); h.set(m => { m.pts.X = 19; }); await h.wait(600); h.roll(); await h.wait(500); await go(6, false); await h.mine(); await h.wait(900);
    },
  },
  craps: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move('roll', m => m.last.result === 'win' && m.last.point == null); await h.mine();
      await later(h, () => {}); await h.move('roll', m => m.last.result === 'win' && m.last.point != null && m.last.rolls.length === 3); await h.mine();
      await later(h, () => {}); await h.move('roll', m => m.last.result === 'lose' && m.last.point != null && m.last.rolls.length === 2); await h.mine();
      await later(h, m => { m.wins.X = 2; m.wins.O = 1; }); await h.move('roll', (m, r, st) => wins(m, r, st) && m.last.point == null); await h.won();
    },
  },
  war: {
    async play(h) {
      const deal = (m, ...c) => { m.deck.X = [...m.deck.X, ...c.reverse()]; };   // (the player's card, then the dealer's)
      h.set(m => deal(m, 'KH', '9S')); h.cue(); await h.wait(900); await h.move('flip'); await h.mine();
      await later(h, m => deal(m, '8D', '8C', '2S', '3S', '4S', '5S', '6S', '7S', 'QS', 'TD')); await h.move('flip'); await h.mine();
      if (!h.mini().wins || h.mini().wins.X < 3) { h.cue(); await h.wait(400); await h.move('flip', wins); } await h.won();
    }
  },
  rps: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move('p', m => m.last.res === 'win' || m.score.X === 1); await h.mine();
      h.cue(); await h.wait(300); await h.move('r', m => !!m.tie); await h.mine(); await h.move('s', m => m.score.X === 2); await h.mine();
      await later(h, m => { m.score.X = 2; m.score.O = 1; }); await h.move('r', wins); await h.won();
    },
  },
  heads: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move('h', m => m.last.right); h.cue(); await h.mine();
      await later(h, m => { m.n.X = 2; m.n.O = 1; }); await h.move('t', wins); await h.won();
    },
  },
  proll: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move(6, m => m.last.hit && m.last.nr === 3); h.cue(); await h.mine();
      await later(h, () => { }); await h.move(4, m => !m.last.hit && m.last.nr === 2); await h.mine();
      await later(h, m => { m.score.X = 6; m.score.O = 5; }); await h.move(8, (m, r, st) => wins(m, r, st) && m.last.nr <= 2); await h.won();
    },
  },
  gumball: {
    async play(h) {
      h.cue(); await h.wait(1000); const top = () => { const n = {}; for (const b of h.mini().balls) n[b] = (n[b] || 0) + 1; return +Object.keys(n).sort((a, b) => n[b] - n[a])[0]; }, rare = () => { const n = {}; for (const b of h.mini().balls) n[b] = (n[b] || 0) + 1; return +Object.keys(n).sort((a, b) => n[a] - n[b])[0]; };
      await h.move(top(), m => m.last.hit); h.cue(); await h.mine();
      await later(h, m => { m.got.X = 1; m.got.O = 2; }); await h.move(rare(), wins); await h.won();
    },
  },
  piggy: {
    async play(h) {
      const roll = async n => { await h.move('roll', m => m.turn && m.turn.roll === n); await h.landed(350); };
      h.cue(); await h.wait(800); await roll(5); await roll(4); h.cue(); await h.wait(300); await h.move('bank'); await h.mine(); await h.wait(200);
      await later(h, m => { m.bank.X = 14; m.bank.O = 11; }); await roll(6); await h.move('roll', m => m.last && m.last.kind === 'bust'); await h.mine();
      await later(h, m => { m.bank.X = 14; m.bank.O = 16; }); await roll(6); await roll(5); await h.move('bank'); await h.won();
    },
  },
  balloon: {
    async play(h) {
      const pump = async () => { await h.move('pump', m => m.last && m.last.kind === 'pump'); await h.wait(250); };
      h.cue(); await h.wait(800); await pump(); await pump(); h.cue(); await h.wait(300); await pump(); await pump(); await pump();
      h.cue(); await h.wait(500); await h.move('go'); await h.mine(); await h.wait(200);
      await later(h, m => { m.bank.X = 9; m.bank.O = 6; });
      await pump(); await pump(); await pump(); await pump(); await pump(); await h.move('pump', m => m.last && m.last.kind === 'pop'); await h.mine();
    },
  },
  bridge: {
    async play(h) {
      // (one bridge for both, or a bridge each: the settings decide)
      const mine = m => (m.sep ? m.bad.X : m.bad), safe = mine(h.mini()).map((b, r) => h.mini().n[r] && [...Array(h.mini().n[r]).keys()].find(i => !b.includes(i)));
      h.cue(); await h.wait(800); await h.move(safe[0]); await h.landed(200); await h.move(safe[1]); await h.landed(200);
      h.cue(); await h.wait(300); await h.move(mine(h.mini())[2][0]); await h.mine();
      await later(h, m => { m.at.X = 3; m.at.O = 2; const seen = m.sep ? m.seen.X : m.seen; for (let r = 0; r < 4; r++) seen[r][safe[r]] = 1; }); await h.move(safe[4]); await h.landed(200); await h.move(safe[5]); await h.won();
    },
  },
  reels: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move('spin', m => m.last.pts === 3 && m.last.wins.length === 1); await h.mine(); await h.wait(300);
      await later(h, m => { m.score.X = 6; m.score.O = 7; }); await h.move('spin', (m, r, st) => wins(m, r, st) && !!m.last.stars); await h.won();
    },
  },
  duck: {
    async play(h) {
      const worth = v => h.mini().vals.findIndex((x, i) => x === v && h.btn(i));
      h.cue(); await h.wait(900); await h.move(worth(4)); await h.mine(); await h.wait(200);
      h.cue(); await h.wait(300); await h.move(worth(0)); await h.mine();
      await later(h, m => { m.score.X = 9; m.score.O = 8; }); await h.move(worth(5)); await h.won();
    },
  },
  doors: {
    async play(h) {
      const good = h.mini().good.slice(), close = async () => { h.cut(); await h.wait(1600); h.roll(); };
      await close(); h.cue(); await h.wait(600); await h.move(good[0] === 1 ? 0 : 1); await h.mine(); await close();
      h.cue(); await h.wait(300); await h.move(good[0]); await h.mine();
      h.cut(); await h.set(m => { m.at.X = 2; m.at.O = 1; }); await h.wait(1600); h.roll();
      h.cue(); await h.wait(500); await h.move(good[2]); await h.won();
    },
  },
  'hot-potato': {
    async play(h) {
      h.cue(); await h.wait(900); await h.move('toss', (m, r, st) => !wins(m, r, st)); await h.mine(); await h.wait(300);
      h.cue(); await h.them('toss', (m, r, st) => !wins(m, r, st)); await h.wait(500);
      h.cue(); await h.wait(300); await h.move('toss', wins); await h.wait(1500);
    },
  },
  'hibachi-chef': {
    async play(h) {
      h.cue(); await h.wait(900); await h.move(3, m => m.last.hit); await h.mine(); await h.wait(200);
      h.cue(); await h.wait(300); await h.move(1, m => !m.last.hit); await h.mine();
      await later(h, m => { m.score.X = 2; m.score.O = 1; m.seat[0] = 'O'; m.seat[1] = 'X'; }); await h.move(4, wins); await h.won();
    },
  },
  treasure: {
    async play(h) {
      const ids = h.mini().order.filter(k => k !== h.mini().answer);
      h.cue(); await h.wait(900); await h.move(ids[1]); await h.mine(); await h.wait(300);
      h.cue(); await h.them(ids[5]); await h.wait(300);
      h.cue(); await h.wait(300); await h.move(h.mini().answer); await h.won();
    },
  },
  chase: {
    async play(h) {
      const draw = async (a, b) => { await h.move('draw', m => m.offer.includes(a) && m.offer.includes(b)); await h.landed(700); }, play = k => h.move(h.mini().offer.indexOf(k));
      h.cue(); await h.wait(800); await draw(4, 0); await h.wait(300); await play(4); h.cue(); await h.mine(); await h.wait(300);
      await later(h, m => { m.pos.X = 5; m.pos.O = 11; m.n.X = [0, 2, 0, 1, 1]; m.keep = 0; m.offer = null; }); await h.wait(500); await draw(1, 0); h.cue(); await h.wait(300); await play(1); await h.won();
    },
  },
  mancala: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move(3); await h.mine(); await h.wait(200);
      await later(h, m => { m.pits.X = [1, 1, 4, 0, 3, 2]; m.pits.O = [2, 3, 3, 4, 3, 2]; m.bank.X = 3; m.bank.O = 3; }); await h.move(2); await h.landed(300);
      h.cue(); await h.wait(300); await h.move(1); await h.mine();
      await later(h, m => { m.pits.X = [2, 1, 0, 3, 2, 1]; m.pits.O = [2, 0, 3, 1, 2, 0]; m.bank.X = 9; m.bank.O = 7; }); await h.move(3); await h.won();
    },
  },
  reversi: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move(1); h.cue(); await h.mine(); await h.them(smart(h, 'O')); await h.move(smart(h)); await h.mine();
      await later(h, m => { m.cells = [...'XOO.XXOOOXOXXOOO'].map(c => (c === '.' ? null : c)); }); await h.move(3); await h.won();
    },
  },
  colorwars: {
    set: m => { m.own.fill(null); m.dots.fill(0); for (const [k, p, n] of [[6, 'X', 2], [15, 'X', 3], [21, 'X', 3], [3, 'O', 3], [9, 'O', 3], [18, 'O', 3]]) { m.own[k] = p; m.dots[k] = n; } },
    async play(h) {
      h.cue(); await h.wait(900); await h.move(6); await h.mine(); await h.them(18); h.cue(); await h.wait(300); await h.move(6); await h.mine(); await h.wait(300);
      await finish(h);
    },
  },
  mtiles: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move(smart(h)); h.cue(); await h.mine(); await h.them(smart(h, 'O')); await h.move(smart(h)); await h.mine();
      await finish(h);
    },
  },
  maze: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move(smart(h)); await h.landed(200);
      if (h.mini().en && h.mini().en.X) { await h.move(smart(h)); await h.landed(200); }
      await later(h, () => {}); await h.move(smart(h)); await h.mine();
      await finish(h);
    },
  },
  sniff: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move('S'); await h.mine(); await h.wait(300);
      h.cue(); await h.wait(300); await h.move(smart(h, 'X', 'hard')); await h.mine(); await h.wait(300);
      await finish(h);
    },
  },
  squads: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move(0); await h.mine(); await h.wait(200); h.cue(); await h.them(smart(h, 'O')); await h.move(smart(h)); await h.mine(); await h.wait(200);
      await finish(h);
    },
  },
  beams: {
    async play(h) {
      h.cue(); await h.wait(700); await h.move(h.mini().c.findIndex(c => c.r.length === 1), m => m.last.n === 2); await h.mine(); await h.wait(200);
      h.cue(); await h.move(0, m => m.last.n === 3); await h.mine(); await h.wait(200);
      await finish(h);
    },
  },
};
