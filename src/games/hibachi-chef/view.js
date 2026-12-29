// Hibachi Chef: the screen, the miniature, the move's words and sounds.
// The scene: a row of diners behind a counter (each a button: a tap throws at that diner), the chef at the hibachi grill
// in front, wearing the mover's color. A throw (rules.js HBT): the chef's spatula flicks (HBT.flick), a shrimp arcs over
// to the diner tapped (HBT.fly) and lands. As it lands one diner opens wide (the move's `open`): the target, and they
// catch it (a chomp), smile and sit down behind the counter for good with a napkin in the thrower's color and their
// token over the seat (HBT.sit); anyone else, and the shrimp bounces off the target and away (HBT.bounce) while the
// diner who did open stays open-mouthed, ringed, until the result clears. Every moment is timed from the move's event
// (the scene's --t0/--fly/--t: the stylesheet's [hibachi-chef] block). On the player's turn a marker in
// their color bobs over every standing diner (.hbhere) and the line says to tap one. Words only in the reserved line.
// The miniature: the row of heads (a seated diner a disc in their feeder's color with the drawn mark), the chef's hat
// behind the grill, and each player's catches as pips.
import { HBT, hbCfg, hbLand, hbStanding } from './rules.js';
import { mv } from '../../ui/app.js';
import { arcTally, lateAt, pips } from '../../ui/progress.js';
import { pipRows, thumbArt, tokSvg } from '../../ui/thumbs.js';
import { tok } from '../../ui/tok.js';

export const ownLine = true;
// A diner (original drawing, 60 by 84): shoulders, a round head, one of five heads of hair, and three faces drawn one over
// the other: f0 waiting (dot eyes, a small mouth), f1 open wide, f2 fed and happy (the stylesheet shows the right one).
const HAIR = [
  '<path class="hbhair" d="M13 30c-2-16 9-23 17-23s19 7 17 23c-5-8-12-11-17-11s-12 3-17 11z"/>',
  '<path class="hbhair" d="M12 31c-3-13 6-24 18-24s21 11 18 24c-3-6-6-9-9-10-5 4-14 4-19 0-3 2-6 5-8 10z"/><circle class="hbhair" cx="30" cy="6" r="5.500"/>',
  '<path class="hbhair" d="M12 28c0-12 8-20 18-20s18 8 18 20l-5-6-5 4-4-6-4 6-5-5-5 4-3-4z"/>',
  '<path class="hbhair" d="M11 34c-4-18 7-27 19-27s23 9 19 27c-2 6-3 10-3 14h-4c2-10 0-19-4-24-6 4-14 5-20 1-3 6-4 14-3 23h-4c0-4-1-8 0-14z"/>',
  '<path class="hbhair" d="M14 26c1-11 8-17 16-17s15 6 16 17c-4-4-10-6-16-6s-12 2-16 6z"/><path class="hbhat" d="M10 26h40l-3-5H13z"/>',
];
const FACES = `<g class="hbf0"><circle class="hbeye" cx="23" cy="31" r="2.400"/><circle class="hbeye" cx="37" cy="31" r="2.400"/><path class="hbmouth" d="M25 41c3 2 7 2 10 0"/></g>
<g class="hbf1"><circle class="hbeye" cx="22.500" cy="29" r="3"/><circle class="hbeye" cx="37.500" cy="29" r="3"/><ellipse class="hbgape" cx="30" cy="41.500" rx="8" ry="7"/><path class="hbtongue" d="M24.500 44.500c3-3 8-3 11 0-2 3.200-9 3.200-11 0z"/></g>
<g class="hbf2"><path class="hbmouth" d="M19.500 31c2-3 5-3 7 0M33.500 31c2-3 5-3 7 0"/><path class="hbmouth" d="M22 39c4 6 12 6 16 0"/><circle class="hbcheek" cx="17.500" cy="38" r="3.200"/><circle class="hbcheek" cx="42.500" cy="38" r="3.200"/></g>`;
const diner = k => `<svg class="hbfig" viewBox="0 0 60 84" aria-hidden="true"><path class="hbbody" d="M6 84c0-18 8-27 24-27s24 9 24 27z"/><path class="hbbib" d="M19 58l11 15 11-15c-3-1.500-7-2-11-2s-8 .5-11 2z"/><circle class="hbhead" cx="30" cy="32" r="19"/>${HAIR[k % HAIR.length]}${FACES}</svg>`;
// The shrimp (original): a curled body with its segments and a fan of tail.
const SHRIMP = '<svg class="hbshr" viewBox="-16 -16 32 32" aria-hidden="true"><path class="hbsb" d="M-9 5c-4-9 3-17 11-15 7 2 10 9 7 15-2 4-7 5-10 3 4-1 6-4 5-7-1-4-6-5-9-2-2 2-2 5-1 8z"/><path class="hbsl" d="M-2-9l2 5M4-7l-1 5M8-2l-4 2"/><path class="hbst" d="M-9 5l-5 5 6 1-1 5 5-6z"/></svg>';
// The chef (original, 120 by 96): a tall white hat, a headband in the mover's color, a white jacket, one arm out with
// the spatula (the arm that flicks), behind a steel grill with its sizzle.
const CHEF = `<svg class="hbchefsvg" viewBox="0 0 120 96" aria-hidden="true">
<path class="hbjacket" d="M30 96c0-20 10-30 30-30s30 10 30 30z"/><path class="hbline2" d="M60 68v14M53 76h14"/>
<g class="hbarm"><path class="hbsleeve" d="M82 78c8-6 14-13 17-21l7 3c-3 10-9 19-18 26z"/><path class="hbspat" d="M99 58l8-17 9 4-8 17z"/><path class="hbsph" d="M102 59l4 2"/></g>
<circle class="hbhead" cx="60" cy="48" r="17"/><path class="hbband" d="M43.500 42c10-5 23-5 33 0l-.6 5.500c-10-4.500-21.800-4.500-31.800 0z"/>
<path class="hbtoque" d="M45 40c-9-3-10-16 0-18 1-9 12-12 16-5 5-7 16-3 15 6 9 3 8 15-1 17z"/><path class="hbline2" d="M52 30v8M60 28v10M68 30v8"/>
<circle class="hbeye" cx="54" cy="51" r="2.200"/><circle class="hbeye" cx="66" cy="51" r="2.200"/><path class="hbmouth" d="M54 58c4 3 8 3 12 0"/>
</svg>`;
const GRILL = `<svg class="hbgrillsvg" viewBox="0 0 200 40" preserveAspectRatio="none" aria-hidden="true"><rect class="hbgbase" x="2" y="12" width="196" height="26" rx="6"/><rect class="hbgtop" x="8" y="4" width="184" height="16" rx="5"/><path class="hbgshine" d="M22 9h46M84 9h14"/><path class="hbsteam" d="M52 2c-3-4 3-6 0-10M100 2c-3-4 3-6 0-10M148 2c-3-4 3-6 0-10"/></svg>`;
// The marker over each standing diner while it is this player's turn to throw (in their color): tap one of these.
const HERE = '<svg class="hbhere" viewBox="0 0 28 24" aria-hidden="true"><path d="M5 3h18a2 2 0 0 1 1.700 3L15.700 20.500a2 2 0 0 1-3.400 0L3.300 6A2 2 0 0 1 5 3z"/></svg>';
const xOf = (i, n) => ((i + 0.5) * 100 / n).toFixed(2);
export function screen(sq, f, d, mini, view, locked, a, anim, won, wk, fresh, turn, g) {
  const c = hbCfg(mini), s = a && a.hb ? a.hb : null, o = { view, locked, turn }, n = mini.seat.length, land = hbLand();
  const rest = !s && (view || d) && mini.last ? mini.last : null, l = s || rest, by = s ? s.by : turn;
  const ask = !s && !view && !locked;   // (this player's throw, nothing playing: the markers and the line say where to tap)
  const tal = p => arcTally(p, o, pips(p, mini.score[p], c.goal, !!(s && s.hit && s.by === p), land + 200));
  const one = (who, i) => {
    const sat = who != null, now = !!(s && s.hit && s.at === i), op = !!(s && !s.hit && s.open === i), dodge = !!(s && !s.hit && s.at === i);
    const cls = `hbd c${i % 5}${sat ? ` sat s${who}` : ''}${now ? ' fresh' : ''}${op ? ' op' : ''}${dodge ? ' dodge' : ''}`;
    const label = `Diner ${i + 1}, ${sat ? `seated, fed by ${who}` : op ? 'mouth open' : 'standing'}`;
    const inner = `${diner(i)}${sat ? tok(who, 'hbwho') : ''}`;
    return sat || view ? `<div class="${cls}" role="img" aria-label="${label}">${inner}</div>`
      : `<button class="${cls} ${turn}" data-act="move" ${mv(i)} aria-label="${label}: throw here"${locked ? ' disabled' : ''}>${inner}${ask ? HERE : ''}</button>`;
  };
  const food = s ? `<i class="hbfood go ${s.hit ? 'hit' : 'miss'}" style="--tx:${xOf(s.at, n)}%;--dx:${s.at < n / 2 ? 9 : -9}cqw">${SHRIMP}</i>` : '';
  const words = l ? (l.hit ? 'Caught!' : 'Miss!') : ask ? 'Tap a diner to throw' : '';
  const line = s ? `<p ${lateAt('hbline ' + (s.hit ? 'ok' : 'no'), land)} role="status">${words}</p>` : `<p class="hbline${l ? (l.hit ? ' ok' : ' no') : ''}">${words}</p>`;
  return `<div class="g-hb pc-${by}"><div class="ctals${c.goal > 5 ? ' two' : ''}">${tal('X')}${tal('O')}</div>
    <div class="hbscene${s ? ' throw' : ''}" style="--n:${n};--t0:${HBT.flick}ms;--fly:${HBT.fly}ms;--t:${land}ms;--sit:${HBT.sit}ms;--bnc:${HBT.bounce}ms"><div class="hbrow">${mini.seat.map(one).join('')}</div><div class="hbcounter"></div><div class="hbchef">${CHEF}</div><div class="hbgrill">${GRILL}</div>${food}</div>${line}</div>`;
}
// The miniature: the row of diners' heads over the counter (standing: a face; seated: lower, a disc in their feeder's
// color with the drawn mark), the chef's hat behind the grill, the catches as pips beside it.
export function miniature(mini, final) {
  const c = hbCfg(mini), n = mini.seat.length, r = Math.min(9.5, 46 / n), up = hbStanding(mini).length, f = v => v.toFixed(1);
  const head = (who, i) => { const x = (i + 0.5) * 100 / n; return who ? tokSvg(who, f(x), 21, f(r * 0.8)) : `<g transform="translate(${f(x)} 15)"><circle class="thbh" r="${f(r)}"/><circle class="thbe" cx="${f(-r * 0.36)}" cy="${f(-r * 0.08)}" r="${f(r * 0.17)}"/><circle class="thbe" cx="${f(r * 0.36)}" cy="${f(-r * 0.08)}" r="${f(r * 0.17)}"/><path class="thbm" d="M${f(-r * 0.32)} ${f(r * 0.42)}q${f(r * 0.32)} ${f(r * 0.34)} ${f(r * 0.64)} 0"/></g>`; };
  const art = `<svg class="thb" viewBox="0 0 100 50">${mini.seat.map(head).join('')}<rect class="thbc" x="1" y="26" width="98" height="6.500" rx="2"/>
    <rect class="thbg" x="24" y="42" width="52" height="7" rx="2.500"/><path class="thbt" d="M43 43c-5-1-5-8 0-9 1-5 7-6 9-2 3-4 9-1 8 3 5 2 4 8-1 8z"/></svg>`;
  return thumbArt(art, pipRows(mini.score, c.goal), 'thbw col', `Hibachi Chef: X ${mini.score.X}, O ${mini.score.O} of ${c.goal}; ${up} of ${n} diners standing`);
}
export function moveText(f, who) { const s = f.hb; return s ? (s.hit ? `${who} threw: caught` : `${who} threw: a miss`) : `${who} threw`; }
// The spatula's flick and the whoosh; at the landing a catch's chomp and the diner sitting down, or a miss's bonk.
export function sounds(f, add, won, mini, last) {
  const s = f.hb; if (!s) return;
  add('hbFlick', 0);
  if (s.hit) { add('hbCatch', hbLand()); add('hbSit', hbLand() + 200); } else add('hbBonk', hbLand());
}
