// Circle Chase: the cards (on their own, importing nothing: rules.js and meta.js both read them as they load).
// The cards, by number: id (its settings are <id>1..<id>3 and <id>Odds), name, the values by default and its share of the deck.
export const CHASE_CARDS = [
  { id: 'warm', name: 'Warm-up', vals: [1, 2, 3], odds: 3 },
  { id: 'sling', name: 'Slingshot', vals: [-1, -1, 6], odds: 3 },
  { id: 'trap', name: 'Trap', vals: [0, 0, 0], odds: 2 },
  { id: 'jog', name: 'Jog', vals: [2, 2, 2], odds: 3 },
  { id: 'sprint', name: 'Sprint', vals: [3, 0, 1], odds: 3 },
];
