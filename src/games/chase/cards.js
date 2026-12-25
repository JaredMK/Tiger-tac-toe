// Chase Around: the cards (on their own, importing nothing: rules.js and meta.js both read them as they load).
// The cards, by number: id (its settings are <id>1..<id>3 and <id>Odds), name, the values by default and how many of it
// are in the deck (`odds`: the setting's old name, kept so stored settings still read).
// ONE deck for both players (25 December 2026, Jared: "make it a single deck of cards"): 20 cards, four of each kind; a
// card played is used up, so the two players compete for the same cards (two Traps played by one leave the other
// unable to trap before the shuffle). The table (measured in tests/sim/chase.sim.js): running forward is attack and
// defence at once, so two players who only run never meet. So:
// - Slingshot's 3rd play (9), Warm-up's (4) and Jog's (4) reach a good way round a track of 14, so a catch is always
//   near, and each is paid for first (a step back twice; a turn standing still; two small steps);
// - Trap costs two steps back the first time, towards the player chasing you, so it is a risk, never a free card;
// - Sprint is the escape or the pounce (5, then 1, then spent).
// Squares end five ways: at Normal by Sprint 37%, the 3rd Trap 23%, Jog 14%, Slingshot 13%, Warm-up 11%.
export const CHASE_CARDS = [
  { id: 'warm', name: 'Warm-up', vals: [0, 2, 4], odds: 4 },
  { id: 'sling', name: 'Slingshot', vals: [-1, -1, 9], odds: 4 },
  { id: 'trap', name: 'Trap', vals: [-2, 0, 0], odds: 4 },
  { id: 'jog', name: 'Jog', vals: [1, 1, 4], odds: 4 },
  { id: 'sprint', name: 'Sprint', vals: [5, 1, 0], odds: 4 },
];
// The first table (December 2026, on 18 spaces with the Trap at two thirds the others' odds), kept for the tests and the simulation.
export const CHASE_FIRST = { spaces: 18, warm1: 1, warm2: 2, warm3: 3, sling1: -1, sling2: -1, sling3: 6, trap1: 0, trap2: 0, trap3: 0, jog1: 2, jog2: 2, jog3: 2, sprint1: 3, sprint2: 0, sprint3: 1, warmOdds: 3, slingOdds: 3, trapOdds: 2, jogOdds: 3, sprintOdds: 3 };
