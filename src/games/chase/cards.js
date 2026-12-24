// Chase Around: the cards (on their own, importing nothing: rules.js and meta.js both read them as they load).
// The cards, by number: id (its settings are <id>1..<id>3 and <id>Odds), name, the values by default and its share of the deck.
// The table (24 December 2026, Jared: "better weighting of cards and moves"; searched against the solved game, ai.js
// solve, and measured in tests/sim/chase.sim.js). Running forward is attack and defence at once, so two players who
// only run never meet: the first table ended two squares in three by the 3rd Trap, a median of 7 turns each. Now:
// - Slingshot's 3rd play (9) and Warm-up's (5) reach most of the way round a track of 14, so a catch is always near,
//   and each is paid for first (a step back twice; a turn standing still);
// - Trap costs two steps back the first time, towards the player chasing you, so it is a risk and no longer the card
//   to take every time; it has the biggest share of the deck, so the square still always ends;
// - Sprint is the escape (5, then 1, then spent) and Jog the small safe step.
// Every card is the better of its pair about half the time at perfect play (37 to 65%).
export const CHASE_CARDS = [
  { id: 'warm', name: 'Warm-up', vals: [0, 2, 5], odds: 2 },
  { id: 'sling', name: 'Slingshot', vals: [-1, -1, 9], odds: 4 },
  { id: 'trap', name: 'Trap', vals: [-2, 0, 0], odds: 4 },
  { id: 'jog', name: 'Jog', vals: [1, 1, 1], odds: 2 },
  { id: 'sprint', name: 'Sprint', vals: [5, 1, 0], odds: 3 },
];
// The first table (December 2026, on 18 spaces with the Trap at two thirds the others' odds), kept for the tests and the simulation.
export const CHASE_FIRST = { spaces: 18, warm1: 1, warm2: 2, warm3: 3, sling1: -1, sling2: -1, sling3: 6, trap1: 0, trap2: 0, trap3: 0, jog1: 2, jog2: 2, jog3: 2, sprint1: 3, sprint2: 0, sprint3: 1, warmOdds: 3, slingOdds: 3, trapOdds: 2, jogOdds: 3, sprintOdds: 3 };
