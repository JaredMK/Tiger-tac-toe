// The walkthroughs' scripts (games.js says how one is written): the games played by boards, cards and drafts (pick, then place).
import { domTile } from '/src/games/dominoes/rules.js';
import { wtCfg } from '/src/games/wtiles/rules.js';
import { wins, later, smart, finish } from './play.js';

export const SCRIPTS = {
  flood: {
    async play(h) {
      h.cue(); await h.wait(1000); await h.move(smart(h)); await h.them(smart(h, 'O')); h.cue(); await h.wait(300); await h.move(smart(h)); await h.mine(); await h.wait(300);
      await finish(h);
    },
  },
  seating: {
    async play(h) {
      const m = h.mini(), seat = m.color.findIndex((c, k) => c === m.next && m.color[k ^ 1] !== m.next) ^ 1;
      h.cue(); await h.wait(1400); await h.move(seat, x => h.E.publicMini(x).score.X === 1); h.cue(); await h.mine(); await h.wait(500);
      let had; await finish(h, was => { had = h.E.publicMini(was).score.X; return true; }, 700, m => h.E.publicMini(m).score.X > had);
    },
  },
  districts: {
    async play(h) {
      h.cue(); await h.wait(1000); await h.move(smart(h)); h.cue(); await h.mine(); await h.them(smart(h, 'O')); await h.wait(300);
      await finish(h);
    },
  },
  shelves: {
    tall: true,
    async play(h) {
      h.cue(); await h.wait(1000); await h.move(smart(h)); h.cue(); await h.mine(); await h.them(smart(h, 'O')); await h.wait(300);
      await finish(h);
    },
  },
  roads: {
    async play(h) {
      h.cue(); await h.wait(1000); await h.move(smart(h)); await h.mine(); await h.move(smart(h)); h.cue(); await h.mine(); await h.wait(500);
      await finish(h);
    },
  },
  patterns: {
    set: m => { m.puz = { fam: 'num', seq: [2, 4, 6, 8, null].map(n => n && { n }), opts: [9, 12, 10, 16].map(n => ({ n })) }; m.answer = 2; m.rule = 'add'; },
    async play(h) {
      h.cue(); await h.wait(2200); await h.move(h.mini().answer); await h.mine(); await h.wait(300);
      await later(h, m => { m.right.X = 2; m.right.O = 1; }, 2000); await h.move(h.mini().answer, wins); await h.won();
    },
  },
  trivia: {
    set: m => { Object.assign(m.ask, { cat: 'Science', q: 'Which is the largest planet in the Solar System?', opts: ['Mars', 'Jupiter', 'Venus', 'Earth'] }); m.answer = 1; },
    async play(h) {
      h.cue(); await h.wait(700); await h.tap(h.q('[data-act="trivia-reveal"]')); await h.wait(2600); h.cue(); await h.move(1); await h.mine(); await h.wait(300);
      await later(h, m => { m.right.X = 2; m.right.O = 1; Object.assign(m.ask, { cat: 'Animals', q: 'How many legs does a spider have?', opts: ['Four', 'Six', 'Eight', 'Ten'] }); m.answer = 2; m.crossed = []; });
      await h.tap(h.q('[data-act="trivia-reveal"]')); await h.wait(1800); await h.move(2, wins); await h.won();
    },
  },
  oddone: {
    async play(h) {
      h.cue(); await h.wait(800); await h.tap(h.q('[data-act="odd-reveal"]')); await h.wait(500); h.cue(); await h.wait(900); await h.move(h.mini().pos.X); await h.mine();
      await later(h, m => { m.finds.X = 2; m.finds.O = 1; }); await h.tap(h.q('[data-act="odd-reveal"]')); await h.wait(1300); await h.move(h.mini().pos.X, wins); await h.won();
    },
  },
  dominoes: {
    async play(h) {
      const ids = m => [...m.hands.X, ...m.hands.O, ...m.pile], ends = m => [m.line[0][0], m.line[m.line.length - 1][1]], fits = (m, k) => domTile(m, k).some(v => ends(m).includes(v));
      // My hand as wanted (`fit`: how many of its tiles go on the line), the rest shuffled back.
      const hand = (m, n, fit) => { const all = ids(m), good = all.filter(k => fits(m, k) && !(domTile(m, k)[0] === domTile(m, k)[1])), bad = all.filter(k => !fits(m, k)), o = m.hands.O.length; m.hands.X = [...good.slice(0, fit), ...bad.slice(0, n - fit)]; const rest = all.filter(k => !m.hands.X.includes(k)); m.hands.O = rest.splice(3, o); m.pile = rest; };
      const place = async () => {
        const m = h.mini(), k = m.hands.X.find(t => fits(m, t)); await h.tap(h.q(`[data-act="domtile"][data-i="${k}"]`)); await h.wait(500);
        const end = h.q('[data-act="move"][data-e]:not(:disabled)'); if (end) await h.tap(end);     // (a tile with one place to go lays itself)
      };
      h.set(m => hand(m, 3, 1)); h.cue(); await h.wait(1000); await place(); await h.mine(); await h.wait(300);
      await later(h, m => { hand(m, 2, 0); const good = m.pile.filter(k => fits(m, k)), bad = m.pile.filter(k => !fits(m, k)); m.pile = [...good.slice(2), ...bad, ...good.slice(0, 2)]; }); await h.move('draw'); await h.mine(); await h.wait(400);
      await later(h, m => hand(m, 1, 1)); await place(); await h.won();
    },
  },
  scratch: {
    async play(h) {
      const c = h.mini().cards.X, n = 3, L = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]].find(l => c[l[0]] === c[l[1]] && c[l[1]] === c[l[2]]), other = c.map((_, i) => i).filter(i => !L.includes(i));
      h.cue(); await h.wait(900); await h.move(other[0]); await h.mine(); await h.move(L[0]); await h.mine(); await h.wait(200);
      await later(h, m => { [other[0], other[1], L[0], L[1]].forEach(i => { m.open.X[i] = c[i]; }); [0, 4, 5].slice(0, n).forEach(i => { m.open.O[i] = m.cards.O[i]; }); }); await h.move(L[2]); await h.won();
    },
  },
  combo: {
    async play(h) {
      const count = d => Object.values(d.reduce((o, v) => ({ ...o, [v]: (o[v] || 0) + 1 }), {})).sort().join('');
      const hold = async v => { for (const i of h.mini().cur.dice.map((d, k) => (d === v ? k : -1)).filter(k => k >= 0)) await h.tap(h.q(`[data-act="cmbhold"][data-k="${i}"]`), 260); };
      const roll = async (ok) => { const b = await h.until(() => h.qa('[data-act="move"]').find(x => /^Roll/.test(x.textContent) && !x.disabled)); await h.glide(b); h.luck('X', JSON.parse(b.dataset.m), ok); await h.tap(null); await h.landed(200); };
      h.cue(); await h.wait(900); await roll(m => count(m.cur.dice) === '113' && m.cur.dice.filter(v => v === 5).length === 3);
      h.cue(); await h.wait(300); await hold(5); await roll(m => m.cur && count(m.cur.dice) === '23' && m.cur.dice.filter(v => v === 5).length === 3);
      h.cue(); await h.wait(500); await h.tap(await h.until(() => h.q('[data-act="move"][data-m^="\\"c:f"]'))); await h.mine();
      h.cut(); h.set(m => { m.last = null; m.claimed.X.push('3k'); }); await h.wait(600); h.roll(); h.cue(); await h.wait(400);
      await roll(m => [...new Set(m.cur.dice)].length === 5 && m.cur.dice[4] - m.cur.dice[0] === 4); await h.tap(await h.until(() => h.q('[data-act="move"][data-m^="\\"c:l"]') || h.q('[data-act="move"][data-m^="\\"c:"]'))); await h.won();
    },
  },
  bglite: {
    async play(h) {
      const roll = async (a, b) => { await h.move('roll', m => m.dice && m.dice.v[0] === a && m.dice.v[1] === b); await h.landed(300); };
      // A piece (the top one of its place) with one die. A step that is the only one left plays itself, so a missing target is let be.
      const ring = d => h.qa('[data-act="bglto"]').find(b => b.dataset.n.startsWith(d + '.'));
      const step = async (k, d) => {
        const p = h.q(`[data-act="bglpk"][data-k="${k}"]`);
        if (p) { await h.tap(p); await h.wait(250); }
        if (ring(d)) await h.tap(ring(d));
        await h.wait(500);
      };
      // The same by hand: the piece dragged onto its space.
      const drag = async (k, d) => {
        const p = await h.until(() => h.q(`[data-act="bglpk"][data-k="${k}"]`));
        await h.glide(p); h.press(); await h.wait(150);
        const { x, y } = h.at(); await h.glide([x + 12, y - 6], 90);
        await h.glide(await h.until(() => ring(d)), 650); await h.wait(150); h.lift(); await h.wait(500);
      };
      const sent = async () => { await h.until(() => !h.mini().dice); await h.mine(); };   // (the turn goes in a beat after its last step)
      h.cue(); await h.wait(900); await roll(2, 4); h.cue(); await step(2, 0); await step(1, 1); await sent(); await h.wait(200);
      await later(h, m => { m.pos.X = [4, 4, 6]; m.pos.O = [2, 3, 3]; }); await roll(3, 1); await drag(2, 0); await step(1, 1); await sent(); await h.wait(300);
      await later(h, m => { m.pos.X = [11, 11, 8]; m.pos.O = [9, 8, 8]; }); await roll(5, 2); if (h.q('[data-act="bglto"]')) await step(2, 0); await h.won();
    },
  },
  scc: {
    async play(h) {
      h.cue(); await h.wait(900); await h.move('roll', m => m.turn && m.turn.lv === 2); await h.landed(700);
      h.cue(); await h.wait(300); await h.move('roll', m => m.turn && m.turn.lv === 3 && m.turn.cargo[0] + m.turn.cargo[1] === 9); await h.landed(700);
      h.cue(); await h.wait(300); await h.move('keep'); await h.mine(); await h.wait(300);
      await later(h, m => { m.score.X = 14; m.score.O = 9; }, 300); await h.move('roll', m => m.turn && m.turn.lv === 3 && m.turn.cargo[0] + m.turn.cargo[1] > 8); await h.landed(500); await h.move('keep'); await h.won();
    },
  },
  poker: {
    async play(h) {
      const ranks = c => c.map(x => x[0]), same = c => Object.values(ranks(c).reduce((o, v) => ({ ...o, [v]: (o[v] || 0) + 1 }), {})).sort().join('');
      h.cue(); await h.wait(700); await h.move('deal', m => same(m.cur.hand) === '1112'); await h.landed(500); h.cue(); await h.wait(300);
      const r = ranks(h.mini().cur.hand); let mask = ''; for (let k = 0; k < 5; k++) { const out = r.filter(v => v === r[k]).length === 1; mask += out ? 1 : 0; if (out) await h.tap(h.q(`[data-act="pokmark"][data-k="${k}"]`), 280); }
      await h.wait(200); await h.move('draw:' + mask, m => same(m.last.hand) === '113'); await h.mine(); await h.wait(400);
      await later(h, m => { m.score.X = 4; m.score.O = 3; }, 300); await h.move('deal', m => new Set(m.cur.hand.map(c => c[1])).size === 1); await h.landed(500); await h.move('draw:00000', wins); await h.won();
    },
  },
  t31: {
    set: m => { const all = [...m.hand.X, ...m.hand.O, ...m.pile, ...m.deck], mine = ['KH', '8S', '9H'], theirs = ['7C', 'JD', '8D'], rest = all.filter(c => ![...mine, ...theirs, 'QH', 'AH', '7D'].includes(c)); m.hand = { X: mine, O: theirs }; m.pile = ['QH']; m.deck = [...rest, 'AH', '7D', ]; },
    async play(h) {
      h.cue(); await h.wait(1300); await h.move('pile'); await h.landed(400); h.cue(); await h.move('d1'); await h.mine(); await h.wait(300);
      await h.them('deck'); await h.landed(200); await h.them('d3'); await h.mine(); await h.wait(200);
      h.cue(); await h.move('deck'); await h.landed(500); await h.move('d' + h.mini().hand.X.indexOf('9H')); await h.won();
    },
  },
  rummy: {
    set: m => { const all = [...m.hand.X, ...m.hand.O, ...m.pile, ...m.deck], mine = ['3H', '4H', '8S', '6C', '6D', '2S'], keep = ['5H', '6S', '8D'], rest = all.filter(c => ![...mine, ...keep].includes(c)); m.hand.X = mine; m.hand.O = rest.splice(0, 6); m.pile = ['5H']; m.deck = [...rest, '6S', '8D']; },
    async play(h) {
      h.cue(); await h.wait(1300); await h.move('pile'); await h.landed(500); h.cue(); await h.move({ d: '2S' }); await h.mine(); await h.wait(300);
      await h.them('deck'); await h.landed(200); await h.them({ d: '8D' }); await h.mine(); await h.wait(200);
      h.cue(); await h.move('deck'); await h.landed(500); await h.move({ d: '8S' }); await h.won();
    },
  },
  mahjong: {
    set: m => {
      const all = [...m.hand.X, ...m.hand.O, ...m.pile.S, ...m.wall.S], take = t => all.splice(all.indexOf(t), 1)[0];
      const mine = ['d1', 'd2', 'd3', 'b4', 'b4', 's2', 'b1'].map(take), theirs = ['s4', 'd5', 'd5', 'b2', 'b3', 's1', 's5'].map(take), top = ['s3', 'b5'].map(take);
      m.hand.X = mine; m.hand.O = theirs; m.pile.S = []; m.wall.S = [...all, top[1], top[0]];
    },
    async play(h) {
      h.cue(); await h.wait(1300); await h.move('wall'); await h.landed(500); h.cue(); await h.move({ d: 'b1' }); await h.mine(); await h.wait(300);
      await h.them('wall'); await h.landed(200); await h.them({ d: 's4' }); await h.mine(); await h.wait(300);
      h.cue(); await h.wait(300); await h.move('pile'); await h.won();
    },
  },
  wtiles: {
    set: m => { m.rack.X = ['A', 'E', 'G', 'M', 'R', 'T', 'O']; },
    async play(h) {
      const lay = async (word, cells) => { for (let i = 0; i < word.length; i++) { const k = h.mini().rack.X.indexOf(word[i]); await h.tap(h.q(`[data-act="wtr"][data-v="${k}"]`), 280); await h.wait(100); await h.tap(h.q(`[data-act="wtc"][data-v="${cells[i]}"]`), 320); await h.wait(120); } };
      const send = async () => h.tap(await h.until(() => h.qa('[data-act="move"]').find(b => b.dataset.m && b.dataset.m[0] === '[' && !b.disabled)));
      h.cue(); await h.wait(900); await lay('GAME', [59, 60, 61, 62]); await h.wait(200); await send(); await h.mine(); await h.wait(400);
      await later(h, m => { const goal = wtCfg(m).target; m.score.X = goal - 3; m.score.O = Math.round(goal * 0.71); m.rack.X = ['T', 'N', 'A', 'R', 'S', 'O', 'I']; }, 700); await lay('TN', [51, 73]); await h.wait(200); await send(); await h.won();
    },
  },
  pegs: {
    async play(h) {
      const go = async m => { if (h.q(`[data-act="pj-pick"][data-k="${m.k}"]`)) { await h.tap(`[data-act="pj-pick"][data-k="${m.k}"]`); await h.wait(250); } await h.move(m); };
      h.cue(); await h.wait(900); await go({ k: 1, to: [2, 2] }); await h.mine(); await h.wait(200);
      await later(h, m => { m.pegs.X = [[3, 1], [2, 2], [3, 3]]; m.pegs.O = [[0, 1], [1, 2], [1, 4]]; }); await go({ k: 1, to: [0, 2] }); await h.mine(); await h.wait(200);
      await later(h, m => { m.home.X = 2; m.pegs.X = [null, null, [1, 3]]; m.home.O = 1; m.pegs.O = [[2, 1], [3, 4], null]; }); await go({ k: 2, to: [0, 3] }); await h.won();
    },
  },
  twist: {
    async play(h) {
      const place = c => h.tap(`[data-act="tw-place"][data-c="${c}"]`), turn = async (q, d) => { await h.tap(`[data-act="tw-q"][data-q="${q}"]`); await h.wait(250); await h.tap(`[data-act="tw-dir"][data-d="${d}"]`); await h.wait(450); };
      h.cue(); await h.wait(900); await place(14); await h.wait(500);
      h.cue(); await h.wait(300); await turn(1, 1); await h.move({ c: 14, q: 1, d: 1 }); await h.mine(); await h.wait(200);
      await later(h, m => { m.cells = Array(36).fill(null); for (const k of [13, 14, 3]) m.cells[k] = 'X'; for (const k of [22, 28, 7]) m.cells[k] = 'O'; m.moves = 6; });
      await place(12); await h.wait(500); await turn(1, -1); await h.move({ c: 12, q: 1, d: -1 }); await h.won();
    },
  },
  walls: {
    async play(h) {
      const step = async (r, c) => { await h.tap(`[data-act="wl-step"][data-r="${r}"][data-c="${c}"]`); await h.wait(400); await h.tap('[data-act="wl-place"]'); };
      h.cue(); await h.wait(900); await step(3, 2); await h.mine(); await h.them({ s: [1, 2] });
      h.cue(); await h.wait(400); await h.tap('[data-act="wl-gap"][data-o="h"][data-r="1"][data-c="2"]'); await h.wait(600); await h.tap('[data-act="wl-place"]'); await h.mine(); await h.wait(300);
      await later(h, m => { m.at.X = [1, 1]; m.at.O = [3, 3]; }); await step(0, 1); await h.won();
    },
  },
  numbers: {
    async play(h) {
      const guess = async o => { for (const v of o) { await h.tap(`[data-act="ns-d"][data-v="${v}"]`, 260); await h.wait(60); } await h.wait(250); await h.move({ o }); };
      const [a, b, c, d, e] = h.mini().d.slice().sort((x, y) => x - y);
      h.cue(); await h.wait(700); await guess([c, b, e, a, d]); h.cue(); await h.mine(); await h.wait(500);
      await later(h, m => { m.tg.X = [b, d, a, e, c]; }); await guess([b, d, a, e, c]); await h.won();
    },
  },
  trail: {
    async play(h) {
      const draw = async s => { for (const w of s) { await h.tap(`[data-act="tl-go"][data-w="${w}"]`); await h.wait(250); } await h.tap('[data-act="tl-done"]'); await h.mine(); };
      h.cue(); await h.wait(900); await draw('nn'); h.cue(); await h.them(smart(h, 'O')); await draw(smart(h)); await h.wait(200);
      await h.cut(); await h.near(() => true); await h.wait(700); await h.roll(); h.cue(); await h.wait(500); await draw(smart(h)); await h.won();
    },
  },
  faces: {
    async play(h) {
      h.cue(); await h.wait(900); await h.tap('[data-act="fc-trait"][data-trait="0"]'); await h.wait(300); await h.tap('[data-act="fc-value"][data-value="3"]'); await h.wait(300); await h.tap('[data-act="fc-send"]');
      h.cue(); await h.mine(); await h.wait(300);
      const id = m => m.tg.X;
      await later(h, m => { const t = m.boards.X[m.tg.X]; let left = m.boards.X.map((_, i) => i);
        for (const trait of [0, 3, 4]) { const value = t[trait], out = left.filter(i => m.boards.X[i][trait] !== value); left = left.filter(i => !out.includes(i)); m.g.X.push({ by: 'X', kind: 'ask', trait, value, answer: true, removed: out, left: left.slice() }); } });
      await h.tap('[data-act="fc-mode"][data-mode="guess"]'); await h.wait(300); await h.tap(`[data-act="fc-choose"][data-i="${id(h.mini())}"]`); await h.wait(300); await h.tap('[data-act="fc-send"]'); await h.won();
    },
  },
  blox: {
    async play(h) {
      const put = async m => { await h.tap(`[data-act="bx-pick"][data-k="${m.k}"]`); await h.wait(250); const n = h.mini().n || 9; await h.tap(`[data-act="bx-at"][data-i="${m.r * n + m.c}"]`); await h.wait(400); };
      h.cue(); await h.wait(900); let m = smart(h); await put(m); h.cue(); await h.wait(300); await h.tap('[data-act="bx-go"]'); await h.mine(); await h.wait(200);
      await h.cut(); await h.near(() => true); await h.wait(700); await h.roll(); h.cue(); await h.wait(500); m = smart(h); await put(m); await h.tap('[data-act="bx-go"]'); await h.won();
    },
  },
  paintball: {
    async play(h) {
      const shoot = async (s, w, ok) => { if (h.q(`[data-act="pb-hide"][data-w="${w}"]`)) await h.tap(`[data-act="pb-hide"][data-w="${w}"]`); await h.wait(500); await h.move(h.btn({ s, h: w }) ? { s, h: w } : { s }, ok); };
      h.cue(); await h.wait(900); await h.tap('[data-act="pb-hide"][data-w="2"]'); await h.wait(500);
      h.cue(); await h.wait(300); await h.move({ s: 0, h: 2 }, m => !m.last.hit); await h.mine(); await h.wait(200);
      await later(h, m => { m.hits.X = 1; m.up.O = [0, 1, 0, 1]; m.spot.O = 3; }); await shoot(3, 1, wins); await h.won();
    },
  },
  timeline: {
    tall: true,
    set: m => { m.line = [77]; m.hand.X = [25, 138, 149, 151, 12]; },
    async play(h) {
      const put = async (c, at) => { await h.tap(`[data-act="hy-card"][data-c="${c}"]`); await h.wait(350); await h.tap(`[data-act="hy-gap"][data-g="${at}"]`); await h.wait(400); await h.tap(await h.until(() => h.q('.hybtn:not(:disabled)'))); };
      h.cue(); await h.wait(1200); await put(25, 0); await h.mine(); await h.wait(300);
      h.cue(); await h.wait(500); await put(138, 1); await h.mine(); await h.wait(300);
      await later(h, m => { m.line = [25, 77]; m.hand.X = [151]; m.hand.O = m.hand.O.slice(0, 2); }, 900); await put(151, 2); await h.won();
    },
  },
  minusone: {
    async play(h) {
      const pick = async k => { await h.tap(`[data-act="mo-pick"][data-k="${k}"]`); await h.wait(250); };
      h.cue(); await h.wait(800); await pick('r'); await pick('p'); await h.move({ hands: ['r', 'p'] }, m => m.phase === 'keep' && m.hands.O[m.houseKeep] === 'r'); await h.wait(1500);
      h.cue(); await h.wait(700); await h.move({ keep: 1 }, m => m.score.X === 1); await h.mine(); await h.wait(300);
      await later(h, m => { m.score.X = 2; m.score.O = 1; }); await pick('s'); await pick('p'); await h.move({ hands: ['s', 'p'] }, m => m.phase === 'keep' && m.hands.O[m.houseKeep] === 'p'); await h.wait(1300); await h.move({ keep: 0 }, wins); await h.won();
    },
  },
  mpaint: {
    async play(h) {
      const roll = d => h.tap(`[data-act="mp-go"][data-d="${d}"]`);
      h.cue(); await h.wait(900); await roll('n'); await h.landed(200); h.cue(); await h.wait(200); await roll(smart(h)); await h.mine(); await h.wait(200);
      await h.cut(); await h.near(() => true); await h.wait(700); await h.roll(); h.cue(); await h.wait(500); await roll(smart(h, 'X', 'hard')); await h.won();
    },
  },
  jigsaw: {
    async play(h) {
      const draw = async () => { await h.tap('[data-act="jig-draw"]'); await h.until(() => h.mini().offer != null); await h.wait(900); }, put = c => h.tap(`[data-act="jig-cell"][data-c="${c}"]`);
      h.cue(); await h.wait(700); await draw(); h.cue(); await h.wait(500); await put(h.mini().offer); await h.mine(); await h.wait(300);
      await later(h, m => { m.placed = 'XOX.XO.XO'; m.got.X = 4; m.got.O = 3; m.k = 7; m.offer = null; }); await draw(); await put(h.mini().offer); await h.won();
    },
  },
  abctac: {
    async play(h) {
      const draw = async c => { await h.move('draw', m => m.offer === c); await h.until(() => h.btn(c) || h.btn(c + 3) || h.btn(c + 6)); await h.wait(500); };
      h.cue(); await h.wait(700); await draw(1); h.cue(); await h.wait(400); await h.move(4); await h.mine();
      await h.them('draw'); await h.them(h.mini().offer); await h.wait(300);
      await later(h, m => { m.cells = ['O', null, 'X', null, 'X', 'O', null, null, null]; m.offer = null; m.last = 5; });
      await draw(0); await h.wait(300); await h.move(6); await h.won();
    },
  },
  topcup: {
    async play(h) {
      const put = async (s, to) => { await h.tap(`[data-act="tcu-pick"][data-s="${s}"]`); await h.wait(350); await h.move({ s, to }); };
      h.cue(); await h.wait(700); await put(2, 4); await h.mine(); await h.them({ s: 1, to: 0 }); await h.wait(300);
      h.cue(); await h.wait(300); await put(3, 0); await h.mine(); await h.them({ s: 2, to: 8 }); await h.wait(300);
      h.cue(); await h.wait(400); await put(3, 8); await h.won();
    },
  },
  strail: {
    async play(h) {
      const pick = c => h.tap(`[data-act="strail-pick"][data-k="${c}"]`), walk = async m => { for (const k of m.path) { await h.tap(`[data-act="strail-go"][data-k="${k}"]`); await h.wait(250); } await h.move(m); };
      const m = smart(h);
      h.cue(); await h.wait(800); await pick(m.c); await h.wait(900); h.cue(); await h.wait(300); await walk(m); await h.mine(); await h.them(smart(h, 'O')); await h.wait(300);
      await later(h, x => { x.st = ['NO', '', 'N', '', 'NX', 'OX', 'X', '', '', '', 'O', '', 'NO', '', '', 'NNO']; x.moves += 8; x.left = { X: 5, O: 5 }; });
      await pick(2); await h.wait(500); await walk({ c: 2, path: [3, 7] }); await h.won();
    },
  },
};
