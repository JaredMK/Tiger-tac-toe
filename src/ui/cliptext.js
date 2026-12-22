// The walkthroughs' captions (ui/clips.js): what each part of a game's clip shows, one short line a part, in the order of
// its script's cues (scripts/clips/games.js; when each begins is src/ui/clipcues.js, written as the clip is filmed: as
// many lines as cues, tests/ui/clips.test.mjs). No figure an admin's setting can change belongs here: Play and Win under
// the clip carry those.
export const CLIP_TEXT = {
  apple: ['Tap Spin. Picked apples drop into your bucket.', 'The bird takes some back.', 'Fill your bucket first to win.'],
  bingo: ['Tap Pick numbers and the balls roll out.', 'Tap one to call it. It marks both cards if it\'s on them.', 'Complete a line on your card first.'],
  bj: ['Tap Deal.', 'Hit for another card, or Stand. Don\'t go over 21.', 'Beat the dealer to score a win.'],
  bowling: ['Tap to stop the aim.', 'Tap again to set the curve.', 'Tap once more for the power.', 'Every pin is a point. Reach the target to win.'],
  bricks: ['Drag to slide the paddle under the ball.', 'Break the bricks with your mark on them.', 'Miss the ball and your go ends. Broken bricks stay broken.', 'Break all of yours first to win.'],
  bs: ['Tap the sea to fire at their hidden ship.', 'A hit! Try the squares next to it.', 'Hit every part to sink it and win.'],
  bullseye: ['Tap to stop the line going across.', 'Tap again to stop the one going up and down.', 'Tap once more while the circle is small.', 'The closer to the middle, the more points.'],
  bus: ['First: red or black?', 'Then: higher or lower than that card?', 'Then: inside or outside those two cards?', 'Last: which suit? Get through all four to win.'],
  c4: ['Tap a column to drop your piece in.', 'Get four in a row in any direction.'],
  candy: ['Tap Spin. You jump to the next space of that colour.', 'Reach the finish first to win.'],
  castle: ['Drag back anywhere to aim your catapult. Further is stronger.', 'Let go to fling a boulder at the other castle.', 'Smash the crystal inside to win.'],
  coinrace: ['Tap Flip to toss all your coins.', 'Coins that land right side up stay.', 'Get every coin right side up first.'],
  coins: ['Tap Flip. Coins that show your side stay put.', 'Get every coin on your side to win.'],
  gems: ['Tap a gem, then the one next to it, to swap them.', 'Line up three or more and they burst. Each is a point.', 'Reach the target first to win.'],
  hangman: ['Tap a letter. You both fill in the same word.', 'Reveal the last letter to win.'],
  hex: ['Tap a hex, then Confirm. Red joins left to right.', 'Complete your path across to win.'],
  hilo: ['Tap a number to guess the hidden one.', 'Higher or lower? Every guess narrows it for both of you.', 'Guess it first to win.'],
  hunt: ['Tap a square to dig.', 'The colour tells you how close the treasure is.', 'Dig it up first to win.'],
  pig: ['Tap Roll to add points to your pot.', 'Tap Bank to keep them.', 'Roll a number twice in one turn and you lose the pot.', 'Bank enough to reach the target and win.'],
  pint: ['Press and hold to drink.', 'Let go when the drink is level with your mark.', 'Closer is better. Reach the target first to win.'],
  plinko: ['Tap an open slot to drop your chip.', 'Hit the gold peg for bonus points.', 'Reach the target score first to win.'],
  psoccer: ['Pull back on one of your discs, like a slingshot.', 'Let go to flick it at the ball.', 'Knock the ball into the goal at the top to win.'],
  shut: ['Tap Roll.', 'Tap open tiles that add up to your roll.', 'Shut all your tiles first to win.'],
  snakes: ['Tap Roll to move up.', 'Ladders lift you up. Snakes slide you down.', 'Reach the top first to win.'],
  split: ['Drag one straight line across the shape.', 'The closer to two equal halves, the more points.', 'Reach the target first to win.'],
  takeover: ['Tap an empty square. You take it and the ones around it.', 'You can take your opponent\'s squares too.', 'Own the most when the board is full.'],
  wheels: ['Spin the safe wheel or the risky one to build points.', 'Tap Bank to keep them.', 'Land on a skull and you lose what you didn\'t bank.'],
  wordle: ['Type a five-letter word, then tap Enter.', 'Green is the right spot. Blue is in the word, wrong spot.', 'You both share the clues. Get the word first to win.'],
};
