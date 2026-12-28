// Chase Around: the screen, the miniature, a move's words and sounds.
// One drawing (an SVG about 0,0, 240 across): the track, `n` round spaces on an ink ring with chevrons showing the way
// round, both players as runners on it (a disc with their drawn mark on running legs), the deck in the middle. Beside
// it each player's five cards (X's on the left, O's on the right) with what the card does for them next and a pip a
// time played, so nothing has to be remembered. Under it the reserved result line and the pair: Draw over two empty
// slots, then two cards, each with its three values, labelled 1st, 2nd and 3rd for the play they belong to, the one it would give now lit and the ones used up struck out; the space each would land on is
// ringed in the card's color.
// A move plays from its flash alone (`flash.chs`, rules.js CHT, on the game as --go, --land, --run, --hops): a draw
// flies the two cards from the deck (ui/cardfly.js); a play lifts the card, hops its runner a space at a time, then the
// end: a star burst and the loser knocked off the track, or a cage dropped on the loser.
import { CHASE_CARDS, CHASE_DRAW, CHT, chaseCfg, chaseGap, chaseKeep, chaseLand, chaseMove, chaseNext, chaseSay, chaseShown, other } from './rules.js';
import { N, NT, isYou, mv } from '../../ui/app.js';
import { cfAnchor, cfFrom } from '../../ui/cardfly.js';
import { arcTally, lateAt } from '../../ui/progress.js';
import { markSvgG, thumbArt } from '../../ui/thumbs.js';
import { tok } from '../../ui/tok.js';
import { mySide } from '../../ui/haptics.js';

export const ownLine = true;
export const hold = f => (f.kind === 'again' ? 0 : null);   // (a pair drawn: pick at once)
export function heldSub(mini, turn, f) { return f ? '' : isYou(turn) ? `<b class="${turn}">Your</b> pick` : `<b class="${turn}">${N(turn)}</b>'s pick`; }

const R = 98, f1 = v => Number(v.toFixed(1));
const num = v => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0'), say = x => (x.win ? 'WIN' : num(x.v));
const TIMES = ['1st', '2nd', '3rd'];   // which play of the card each of its numbers is for
const aria = x => (x.win ? 'win' : x.v < 0 ? `${-x.v} back` : `${x.v}`);
// Each card's picture (24 by 24, ink on the card's color): a whistle, a slingshot, a cage, a shoe, a bolt.
const PIC = [
  '<path class="f" d="M3 9h10l7-3v4l-3 1.500a5.500 5.500 0 1 1-10.500 .5L3 12z"/><circle class="k" cx="11.500" cy="14" r="1.800"/><path d="M8 5.500V3M12 5.500l1-2.500"/>',
  '<path class="f" d="M10.300 21v-7.500L5 8.500V4h2.500v3.500l4.500 4 4.500-4V4H19v4.500l-5.300 5V21z"/><path d="M6.200 4q5.800 6 11.600 0"/>',
  '<path class="f" d="M5 10q7-9 14 0v10H5z"/><path d="M8.500 7.500V20M12 5.500V20M15.500 7.500V20M3.500 20.500h17"/><circle class="k" cx="12" cy="3.300" r="1.500"/>',
  '<path class="f" d="M3 8l4 1.500L11 7l3 5 6 2q2 1 1.500 4H3z"/><path d="M3 18.500h18.500M11.500 12.500l2-1.200M9.500 10l2-1.200"/>',
  '<path class="f" d="M13.500 2L5 13.500h5.500L9 22l9.500-12.500H13z"/>',
];
const pic = k => `<svg class="chspic" viewBox="0 0 24 24" aria-hidden="true">${PIC[k]}</svg>`;
const deg = (n, i) => 180 + i * 360 / n;
const xy = (n, i, r = R) => { const a = deg(n, i) * Math.PI / 180; return [f1(Math.cos(a) * r), f1(Math.sin(a) * r)]; };

// A runner: turned to its space about the middle, its own way up again, hopping while it runs.
function runner(p, n, from, to, s, end, idle) {
  const step = 360 / n, a1 = deg(n, from) + (to - from) * step, runs = s && s.by === p && s.v;
  const vars = `--a0:${f1(deg(n, from))}deg;--a1:${f1(a1)}deg;--b0:${f1(-deg(n, from))}deg;--b1:${f1(-a1)}deg`;
  const cls = `chsrun c-${p}${runs ? ' run' : ''}${s && s.by === p && !s.v && s.end !== 'trap' ? ' trip' : ''}${end}${idle ? ' idle' : ''}`;
  return `<g class="${cls}" style="${vars}"><g transform="translate(${R} 0)"><g class="chsup">${idle ? '<circle class="chshalo" r="16"/>' : ''}<g class="chsout"><g class="chshop">` +
    `<path class="chsleg l" d="M-4 9v8h-4"/><path class="chsleg r" d="M4 9v8h4"/><circle class="chsdisc" r="12.500"/><g class="${p}">${markSvgG(p, 5.6)}</g></g>` +
    '</g></g></g></g>';
}
function track(mini, c, s, marks, idle) {
  const n = c.n, l = s || mini.last, end = l && l.end, win = end ? (end === 'backed' ? other(l.by) : l.by) : null, lose = win && other(win);
  const pads = Array.from({ length: n }, (_, i) => { const [x, y] = xy(n, i), m = marks.filter(q => q.at === i); return `<circle class="chspad${m.length ? ` to k${m[0].k}` : ''}" cx="${x}" cy="${y}" r="${n > 20 ? 10 : 12}"/>`; }).join('');
  const chev = Array.from({ length: 6 }, (_, i) => `<path class="chsway" transform="rotate(${30 + i * 60}) translate(77 0)" d="M-4.500 -3L0 3 4.500 -3"/>`).join('');
  const [ex, ey] = win ? xy(n, mini.pos[lose]) : [0, 0], hit = end === 'catch' || end === 'backed';
  const star = Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8, r = i % 2 ? 15 : 29; return `${f1(Math.cos(a) * r)},${f1(Math.sin(a) * r)}`; }).join(' ');
  const man = p => { const mine = l && l.by === p && !l.draw && !l.none, from = mine ? l.from : mini.pos[p]; return runner(p, n, from, mine ? l.from + l.v : from, s, p === lose ? (hit ? ' knocked' : ' caged') : '', p === idle); };
  const cage = end === 'trap' ? `<g transform="translate(${ex} ${ey})"><g class="chscage"><path class="b" d="M-19 -6q19 -26 38 0v25h-38z"/><path d="M-9.500 -15v34M0 -19v38M9.500 -15v34M-22 19h44"/><circle cx="0" cy="-22" r="3.500"/></g></g>` : '';
  return `<svg class="chsring" viewBox="-120 -120 240 240" role="img" aria-label="The track, ${n} spaces: ${NT('X')} ${chaseGap(mini, 'X', n)} behind ${NT('O')}, ${NT('O')} ${chaseGap(mini, 'O', n)} behind ${NT('X')}"><circle class="chsroad" r="${R}"/><circle class="chsroad in" r="${R}"/>${pads}${chev}` +
    `${hit ? `<g transform="translate(${ex} ${ey})"><polygon class="chsstar" points="${star}"/></g>` : ''}${win ? man(lose) + man(win) : idle === 'X' ? man('O') + man('X') : man('X') + man('O')}${cage}</svg>`;
}
// A player's five cards: whose they are (a tinted panel in their color, "You" or "Them" on this phone's own match), the
// picture, what it does the next time, a pip in their color a time played, the card they played last ringed (Jared, 25 December 2026).
function book(mini, c, p, s) {
  const me = mySide(), who = me ? (p === me ? 'You' : 'Them') : '', l = mini.last && !mini.last.draw && !mini.last.none && mini.last.by === p ? mini.last.k : null;
  return `<div class="chsbook ${p}${me ? (p === me ? ' mine' : ' theirs') : ''}" aria-label="${NT(p)}'s cards"><span class="chswho">${tok(p)}${who ? `<b>${who}</b>` : ''}</span>${CHASE_CARDS.map((q, k) => {
    if (!c.odds[k]) return '';
    const cnt = mini.n[p][k], fresh = s && s.by === p && s.k === k && !s.draw, x = chaseNext(c, cnt, k), t = fresh ? CHT.go : null;
    return `<div class="chsrow k${k}${l === k ? ' last' : ''}" aria-label="${q.name}: played ${cnt}, next ${aria(x)}"><span class="chsic">${pic(k)}</span><b class="chsnx${x.win ? ' w' : ''}">${say(x)}</b><span class="chspp">${[0, 1, 2].map(i => `<i ${lateAt(i < cnt ? 'on' : '', fresh && i === cnt - 1 ? t : null, 'fillin')}></i>`).join('')}</span></div>`;
  }).join('')}</div>`;
}
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn) {
  const c = chaseCfg(mini), n = c.n, s = a && a.chs && !a.chs.none ? a.chs : null, play = s && !s.draw ? s : null, l = play || (mini.last && !mini.last.draw && !mini.last.none ? mini.last : null);
  const by = s ? s.by : view && l ? l.by : turn;
  // Each player's spaces to go, now and before the move on show.
  const go = p => {
    if (l && l.end) { const w = l.end === 'backed' ? other(l.by) : l.by, was = l.by === p ? l.gap : n - l.gap; return [l.end === 'trap' ? was : p === w ? 0 : was, was]; }
    const g = chaseGap(mini, p, n); return [g, play ? (play.by === p ? play.gap : n - play.gap) : g];
  };
  const tally = p => { const [g, was] = go(p); return arcTally(p, { view, turn: by }, `<span class="chsgo">${was !== g ? `<b class="cnt" data-from="${was}" data-delay="${CHT.go}" data-ms="${Math.max(1, Math.abs(play.v)) * CHT.hop}">${g}</b>` : `<b>${g}</b>`} to go</span>`); };
  const keep = chaseKeep(mini, c), wait = !play && !mini.offer && keep != null && !(l && l.end);   // a card handed on, waiting for whoever plays here next
  const offer = play ? play.offer : mini.offer || (wait ? [keep] : null), pick = !play && mini.offer && !view;
  const passed = i => (play ? c.pass && play.m !== i : keep != null && i === 0);   // the card handed on: the one not played, then the first of the next pair
  const cnt = k => (play && play.k === k ? play.i : Math.min(2, mini.n[by][k])), gap = chaseGap(mini, by, n);
  const marks = pick ? mini.offer.map(k => ({ k, ...chaseMove(c, gap, mini.n[by][k], k) })).filter(x => x.end !== 'trap').map(x => ({ k: x.k, at: ((mini.pos[by] + x.v) % n + n) % n })) : [];
  const card = (k, i) => {
    const q = CHASE_CARDS[k], at = cnt(k), x = chaseNext(c, at, k), mine = play ? play.m === i : false;
    const vals = [0, 1, 2].map(j => `<i class="${(j === at ? 'now' : j < at ? 'used' : '') + (chaseNext(c, j, k).win ? ' w' : '')}"><small>${TIMES[j]}</small><b>${say(chaseNext(c, j, k))}</b></i>`).join('');   // each number under the play it belongs to (Jared, 25 December 2026); the ones already used struck out
    const fly = s && s.draw && !(s.kept && i === 0) ? cfFrom('chsdeck', s.kept ? 0 : i * CHT.deal, { wait: true, d: CHT.fly }) : '';
    const tag = passed(i) ? `<em class="chstag">${play ? 'Passed on' : 'Passed'}</em>` : '';
    return `<button class="chscard k${k}${play ? (mine ? ' pick' : c.pass ? ' chson' : ' chsoff') : ''}${passed(i) ? ' chspassed' : ''}" data-act="move" ${mv(i)}${locked || view || !pick ? ' disabled' : ''}${fly} aria-label="${passed(i) ? 'Passed card. ' : ''}${q.name}: ${aria(x)} now. 1st, 2nd and 3rd time: ${[0, 1, 2].map(j => aria(chaseNext(c, j, k))).join(', ')}"><span class="chscn">${pic(k)}<b>${q.name}</b></span><span class="chsvals">${vals}</span>${tag}</button>`;
  };
  const hand = wait ? `${card(keep, 0)}<i class="chsslot"></i>${view ? '' : `<button class="primary chsdraw one" data-act="move" ${mv(CHASE_DRAW)}${locked ? ' disabled' : ''}>Draw 1</button>`}`
    : offer ? offer.map(card).join('')
    : view ? '' : `<i class="chsslot"></i><i class="chsslot"></i><button class="primary chsdraw" data-act="move" ${mv(CHASE_DRAW)}${locked ? ' disabled' : ''}>Draw 2</button>`;
  const words = !l ? '' : l.end === 'catch' ? 'Caught!' : l.end === 'trap' ? 'Trapped!' : l.end === 'backed' ? 'Backed right into them!' : l.k != null && CHASE_CARDS[l.k].id === 'trap' && c.trapWins ? `Trap ${Math.min(3, l.i + 1)} of 3 set${l.v ? ` · ${num(l.v)}` : ''}` : l.v ? `${num(l.v)}` : 'Stays put';
  const cls = 'chsline' + (l && l.end ? ' chsend' : '');
  const shuf = !play && mini.last && mini.last.draw && mini.last.shuffle && mini.offer;   // (the draw that found the deck spent: every card shuffled together again)
  const line = play ? `<p ${lateAt(cls, chaseSay(play))} role="status">${words}</p>` : `<p class="${cls}">${shuf ? 'Deck shuffled' : pick ? '' : words}</p>`;
  const left = chaseShown(mini, c) - (play && !c.pass ? 1 : 0);   // the cards in the deck as the screen stands: the ones turned up are out of it
  const vars = play ? `--go:${CHT.go}ms;--land:${chaseLand(play)}ms;--run:${Math.max(1, Math.abs(play.v)) * CHT.hop}ms;--hop:${CHT.hop}ms;--hops:${Math.max(1, Math.abs(play.v))};--stay:${CHT.stay}ms;--catch:${CHT.catch}ms;--trap:${CHT.trap}ms` : '';
  return `<div class="g-chs pc-${by}${play ? ' play' : ''}" style="${vars}"><div class="ctals">${tally('X')}${tally('O')}</div>` +
    `<div class="chsscene">${book(mini, c, 'X', s)}<div class="chsmid">${track(mini, c, play, marks, !play && !view && !locked && !(l && l.end) && (!mySide() || turn === mySide()) ? turn : null)}<span class="chsdeck"${cfAnchor('chsdeck')} aria-label="${Math.max(0, left)} cards left in the deck"><i></i><i></i><b>${Math.max(0, left)}</b></span></div>${book(mini, c, 'O', s)}</div>${line}<div class="chshand">${hand}</div></div>`;
}
// The miniature: the track with both runners on it, as big as its space allows (how far each is behind the other is
// there to see, so no bars).
export function miniature(mini) {
  const c = chaseCfg(mini), n = c.n, l = mini.last, w = l && l.end ? (l.end === 'backed' ? other(l.by) : l.by) : null;
  const pads = Array.from({ length: n }, (_, i) => { const [x, y] = xy(n, i); return `<circle class="chspad" cx="${x}" cy="${y}" r="9"/>`; }).join('');
  const man = p => { const [x, y] = xy(n, mini.pos[p], w && p !== w && mini.pos.X === mini.pos.O ? 52 : R); return `<g class="chsrun c-${p}" transform="translate(${x} ${y})"><circle class="chsdisc" r="26"/><g class="${p}">${markSvgG(p, 11.5)}</g></g>`; };
  const order = w === 'X' ? ['O', 'X'] : ['X', 'O'];
  return thumbArt(`<svg class="tchs" viewBox="-128 -128 256 256" aria-hidden="true"><circle class="chsroad" r="${R}"/><circle class="chsroad in" r="${R}"/>${pads}${order.map(man).join('')}</svg>`, '', 'tchsw', `Chase Around: X ${chaseGap(mini, 'X', n)} spaces behind O, O ${chaseGap(mini, 'O', n)} behind X`);
}
export function moveText(f, who) {
  const l = f.chs; if (!l || l.none) return `${who} ran out of time`;
  if (l.draw) return l.kept ? `${who} drew a card` : `${who} drew two cards`;
  const q = CHASE_CARDS[l.k].name;
  return l.end === 'catch' ? `${who} played ${q}: caught!` : l.end === 'trap' ? `${who} played ${q}: trapped!` : l.end === 'backed' ? `${who} played ${q} and backed into the other player` : `${who} played ${q}: ${num(l.v)}`;
}
// The deal's two slides; the card put down, a footfall a space (rising going forward, falling going back), then the
// catch, the cage's clang, or a stumble.
export function sounds(f, add) {
  const l = f.chs; if (!l || l.none) return;
  if (l.draw) { add('cardSlide', 0); if (!l.kept) add('cardSlide', CHT.deal); return; }
  add('chsPlay', 0);
  const v = Math.abs(l.v);
  for (let i = 0; i < v; i++) add('chsStep', CHT.go + (i + 0.55) * CHT.hop, l.v > 0 ? 1 + i * 0.05 : 0.9 - i * 0.06);
  if (l.end === 'trap') { add('chsCage', CHT.go + 330); } else if (l.end) add('chsCatch', chaseLand(l));
  else if (!v) add('chsTrip', CHT.go + 60);
}
