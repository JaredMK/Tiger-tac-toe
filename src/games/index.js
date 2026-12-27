// Every mini-game, one line each: its rules, its AI and its meta (the page adds its view.js). The order is
// the menus' order and the random deal's; the retired games come last (older matches still play them).
// Adding a game: its folder (rules.js, ai.js, meta.js, view.js) and its line here.

export const GAMES = Object.create(null);   // type -> { type, rules, ai, meta, view }
const NONE = Object.freeze({});
export const rulesOf = t => (GAMES[t] ? GAMES[t].rules : NONE);
export const aiOf = t => (GAMES[t] ? GAMES[t].ai : NONE);
export const viewOf = t => (GAMES[t] && GAMES[t].view) || NONE;
export const metaOf = t => (GAMES[t] ? GAMES[t].meta : NONE);
import { levelTune, registerTunes } from '../core/tune.js';
const add = (type, rules, ai, meta) => { GAMES[type] = { type, rules, ai, meta, view: null }; };
import * as tttR from './ttt/rules.js'; import * as tttA from './ttt/ai.js'; import * as tttM from './ttt/meta.js'; add('ttt', tttR, tttA, tttM);
import * as c4R from './c4/rules.js'; import * as c4A from './c4/ai.js'; import * as c4M from './c4/meta.js'; add('c4', c4R, c4A, c4M);
import * as bsR from './bs/rules.js'; import * as bsA from './bs/ai.js'; import * as bsM from './bs/meta.js'; add('bs', bsR, bsA, bsM);
import * as wordleR from './wordle/rules.js'; import * as wordleA from './wordle/ai.js'; import * as wordleM from './wordle/meta.js'; add('wordle', wordleR, wordleA, wordleM);
import * as hangmanR from './hangman/rules.js'; import * as hangmanA from './hangman/ai.js'; import * as hangmanM from './hangman/meta.js'; add('hangman', hangmanR, hangmanA, hangmanM);
import * as hexR from './hex/rules.js'; import * as hexA from './hex/ai.js'; import * as hexM from './hex/meta.js'; add('hex', hexR, hexA, hexM);
import * as hiloR from './hilo/rules.js'; import * as hiloA from './hilo/ai.js'; import * as hiloM from './hilo/meta.js'; add('hilo', hiloR, hiloA, hiloM);
import * as snakesR from './snakes/rules.js'; import * as snakesA from './snakes/ai.js'; import * as snakesM from './snakes/meta.js'; add('snakes', snakesR, snakesA, snakesM);
import * as memoryR from './memory/rules.js'; import * as memoryA from './memory/ai.js'; import * as memoryM from './memory/meta.js'; add('memory', memoryR, memoryA, memoryM);
import * as candyR from './candy/rules.js'; import * as candyA from './candy/ai.js'; import * as candyM from './candy/meta.js'; add('candy', candyR, candyA, candyM);
import * as bumpR from './bump/rules.js'; import * as bumpA from './bump/ai.js'; import * as bumpM from './bump/meta.js'; add('bump', bumpR, bumpA, bumpM);
import * as coinsR from './coins/rules.js'; import * as coinsA from './coins/ai.js'; import * as coinsM from './coins/meta.js'; add('coins', coinsR, coinsA, coinsM);
import * as pigR from './pig/rules.js'; import * as pigA from './pig/ai.js'; import * as pigM from './pig/meta.js'; add('pig', pigR, pigA, pigM);
import * as huntR from './hunt/rules.js'; import * as huntA from './hunt/ai.js'; import * as huntM from './hunt/meta.js'; add('hunt', huntR, huntA, huntM);
import * as mastermindR from './mastermind/rules.js'; import * as mastermindA from './mastermind/ai.js'; import * as mastermindM from './mastermind/meta.js'; add('mastermind', mastermindR, mastermindA, mastermindM);
import * as bjR from './bj/rules.js'; import * as bjA from './bj/ai.js'; import * as bjM from './bj/meta.js'; add('bj', bjR, bjA, bjM);
import * as busR from './bus/rules.js'; import * as busA from './bus/ai.js'; import * as busM from './bus/meta.js'; add('bus', busR, busA, busM);
import * as rlR from './rl/rules.js'; import * as rlA from './rl/ai.js'; import * as rlM from './rl/meta.js'; add('rl', rlR, rlA, rlM);
import * as bullseyeR from './bullseye/rules.js'; import * as bullseyeA from './bullseye/ai.js'; import * as bullseyeM from './bullseye/meta.js'; add('bullseye', bullseyeR, bullseyeA, bullseyeM);
import * as echoR from './echo/rules.js'; import * as echoA from './echo/ai.js'; import * as echoM from './echo/meta.js'; add('echo', echoR, echoA, echoM);
import * as plinkoR from './plinko/rules.js'; import * as plinkoA from './plinko/ai.js'; import * as plinkoM from './plinko/meta.js'; add('plinko', plinkoR, plinkoA, plinkoM);
import * as pongR from './pong/rules.js'; import * as pongA from './pong/ai.js'; import * as pongM from './pong/meta.js'; add('pong', pongR, pongA, pongM);
import * as triviaR from './trivia/rules.js'; import * as triviaA from './trivia/ai.js'; import * as triviaM from './trivia/meta.js'; add('trivia', triviaR, triviaA, triviaM);
import * as oddoneR from './oddone/rules.js'; import * as oddoneA from './oddone/ai.js'; import * as oddoneM from './oddone/meta.js'; add('oddone', oddoneR, oddoneA, oddoneM);
import * as dashR from './dash/rules.js'; import * as dashA from './dash/ai.js'; import * as dashM from './dash/meta.js'; add('dash', dashR, dashA, dashM);
import * as laneR from './lane/rules.js'; import * as laneA from './lane/ai.js'; import * as laneM from './lane/meta.js'; add('lane', laneR, laneA, laneM);
import * as golfR from './golf/rules.js'; import * as golfA from './golf/ai.js'; import * as golfM from './golf/meta.js'; add('golf', golfR, golfA, golfM);
import * as poolR from './pool/rules.js'; import * as poolA from './pool/ai.js'; import * as poolM from './pool/meta.js'; add('pool', poolR, poolA, poolM);
import * as bowlingR from './bowling/rules.js'; import * as bowlingA from './bowling/ai.js'; import * as bowlingM from './bowling/meta.js'; add('bowling', bowlingR, bowlingA, bowlingM);
import * as crapsR from './craps/rules.js'; import * as crapsA from './craps/ai.js'; import * as crapsM from './craps/meta.js'; add('craps', crapsR, crapsA, crapsM);
import * as takeoverR from './takeover/rules.js'; import * as takeoverA from './takeover/ai.js'; import * as takeoverM from './takeover/meta.js'; add('takeover', takeoverR, takeoverA, takeoverM);
import * as floodR from './flood/rules.js'; import * as floodA from './flood/ai.js'; import * as floodM from './flood/meta.js'; add('flood', floodR, floodA, floodM);
import * as seatingR from './seating/rules.js'; import * as seatingA from './seating/ai.js'; import * as seatingM from './seating/meta.js'; add('seating', seatingR, seatingA, seatingM);
import * as districtsR from './districts/rules.js'; import * as districtsA from './districts/ai.js'; import * as districtsM from './districts/meta.js'; add('districts', districtsR, districtsA, districtsM);
import * as shelvesR from './shelves/rules.js'; import * as shelvesA from './shelves/ai.js'; import * as shelvesM from './shelves/meta.js'; add('shelves', shelvesR, shelvesA, shelvesM);
import * as roadsR from './roads/rules.js'; import * as roadsA from './roads/ai.js'; import * as roadsM from './roads/meta.js'; add('roads', roadsR, roadsA, roadsM);
import * as flapR from './flap/rules.js'; import * as flapA from './flap/ai.js'; import * as flapM from './flap/meta.js'; add('flap', flapR, flapA, flapM);
import * as chopperR from './chopper/rules.js'; import * as chopperA from './chopper/ai.js'; import * as chopperM from './chopper/meta.js'; add('chopper', chopperR, chopperA, chopperM);
import * as patternsR from './patterns/rules.js'; import * as patternsA from './patterns/ai.js'; import * as patternsM from './patterns/meta.js'; add('patterns', patternsR, patternsA, patternsM);
import * as wheelsR from './wheels/rules.js'; import * as wheelsA from './wheels/ai.js'; import * as wheelsM from './wheels/meta.js'; add('wheels', wheelsR, wheelsA, wheelsM);
import * as appleR from './apple/rules.js'; import * as appleA from './apple/ai.js'; import * as appleM from './apple/meta.js'; add('apple', appleR, appleA, appleM);
import * as dominoesR from './dominoes/rules.js'; import * as dominoesA from './dominoes/ai.js'; import * as dominoesM from './dominoes/meta.js'; add('dominoes', dominoesR, dominoesA, dominoesM);
import * as scratchR from './scratch/rules.js'; import * as scratchA from './scratch/ai.js'; import * as scratchM from './scratch/meta.js'; add('scratch', scratchR, scratchA, scratchM);
import * as bingoR from './bingo/rules.js'; import * as bingoA from './bingo/ai.js'; import * as bingoM from './bingo/meta.js'; add('bingo', bingoR, bingoA, bingoM);
import * as warR from './war/rules.js'; import * as warA from './war/ai.js'; import * as warM from './war/meta.js'; add('war', warR, warA, warM);
import * as shutR from './shut/rules.js'; import * as shutA from './shut/ai.js'; import * as shutM from './shut/meta.js'; add('shut', shutR, shutA, shutM);
import * as comboR from './combo/rules.js'; import * as comboA from './combo/ai.js'; import * as comboM from './combo/meta.js'; add('combo', comboR, comboA, comboM);
import * as bgliteR from './bglite/rules.js'; import * as bgliteA from './bglite/ai.js'; import * as bgliteM from './bglite/meta.js'; add('bglite', bgliteR, bgliteA, bgliteM);
import * as sccR from './scc/rules.js'; import * as sccA from './scc/ai.js'; import * as sccM from './scc/meta.js'; add('scc', sccR, sccA, sccM);
import * as rpsR from './rps/rules.js'; import * as rpsA from './rps/ai.js'; import * as rpsM from './rps/meta.js'; add('rps', rpsR, rpsA, rpsM);
import * as pokerR from './poker/rules.js'; import * as pokerA from './poker/ai.js'; import * as pokerM from './poker/meta.js'; add('poker', pokerR, pokerA, pokerM);
import * as t31R from './t31/rules.js'; import * as t31A from './t31/ai.js'; import * as t31M from './t31/meta.js'; add('t31', t31R, t31A, t31M);
import * as rummyR from './rummy/rules.js'; import * as rummyA from './rummy/ai.js'; import * as rummyM from './rummy/meta.js'; add('rummy', rummyR, rummyA, rummyM);
import * as clawR from './claw/rules.js'; import * as clawA from './claw/ai.js'; import * as clawM from './claw/meta.js'; add('claw', clawR, clawA, clawM);
import * as duckR from './duck/rules.js'; import * as duckA from './duck/ai.js'; import * as duckM from './duck/meta.js'; add('duck', duckR, duckA, duckM);
import * as pusherR from './pusher/rules.js'; import * as pusherA from './pusher/ai.js'; import * as pusherM from './pusher/meta.js'; add('pusher', pusherR, pusherA, pusherM);
import * as wtilesR from './wtiles/rules.js'; import * as wtilesA from './wtiles/ai.js'; import * as wtilesM from './wtiles/meta.js'; add('wtiles', wtilesR, wtilesA, wtilesM);
import * as snakeR from './snake/rules.js'; import * as snakeA from './snake/ai.js'; import * as snakeM from './snake/meta.js'; add('snake', snakeR, snakeA, snakeM);
import * as swarmR from './swarm/rules.js'; import * as swarmA from './swarm/ai.js'; import * as swarmM from './swarm/meta.js'; add('swarm', swarmR, swarmA, swarmM);
import * as bricksR from './bricks/rules.js'; import * as bricksA from './bricks/ai.js'; import * as bricksM from './bricks/meta.js'; add('bricks', bricksR, bricksA, bricksM);
import * as muncherR from './muncher/rules.js'; import * as muncherA from './muncher/ai.js'; import * as muncherM from './muncher/meta.js'; add('muncher', muncherR, muncherA, muncherM);
import * as sniffR from './sniff/rules.js'; import * as sniffA from './sniff/ai.js'; import * as sniffM from './sniff/meta.js'; add('sniff', sniffR, sniffA, sniffM);
import * as headcountR from './headcount/rules.js'; import * as headcountA from './headcount/ai.js'; import * as headcountM from './headcount/meta.js'; add('headcount', headcountR, headcountA, headcountM);
import * as flashR from './flash/rules.js'; import * as flashA from './flash/ai.js'; import * as flashM from './flash/meta.js'; add('flash', flashR, flashA, flashM);
import * as snapshotR from './snapshot/rules.js'; import * as snapshotA from './snapshot/ai.js'; import * as snapshotM from './snapshot/meta.js'; add('snapshot', snapshotR, snapshotA, snapshotM);
import * as shellR from './shell/rules.js'; import * as shellA from './shell/ai.js'; import * as shellM from './shell/meta.js'; add('shell', shellR, shellA, shellM);
import * as skyhopR from './skyhop/rules.js'; import * as skyhopA from './skyhop/ai.js'; import * as skyhopM from './skyhop/meta.js'; add('skyhop', skyhopR, skyhopA, skyhopM);
import * as scoopR from './scoop/rules.js'; import * as scoopA from './scoop/ai.js'; import * as scoopM from './scoop/meta.js'; add('scoop', scoopR, scoopA, scoopM);
import * as pinballR from './pinball/rules.js'; import * as pinballA from './pinball/ai.js'; import * as pinballM from './pinball/meta.js'; add('pinball', pinballR, pinballA, pinballM);
import * as piggyR from './piggy/rules.js'; import * as piggyA from './piggy/ai.js'; import * as piggyM from './piggy/meta.js'; add('piggy', piggyR, piggyA, piggyM);
import * as bridgeR from './bridge/rules.js'; import * as bridgeA from './bridge/ai.js'; import * as bridgeM from './bridge/meta.js'; add('bridge', bridgeR, bridgeA, bridgeM);
import * as reelsR from './reels/rules.js'; import * as reelsA from './reels/ai.js'; import * as reelsM from './reels/meta.js'; add('reels', reelsR, reelsA, reelsM);
import * as homerR from './homer/rules.js'; import * as homerA from './homer/ai.js'; import * as homerM from './homer/meta.js'; add('homer', homerR, homerA, homerM);
import * as mazeR from './maze/rules.js'; import * as mazeA from './maze/ai.js'; import * as mazeM from './maze/meta.js'; add('maze', mazeR, mazeA, mazeM);
import * as splitR from './split/rules.js'; import * as splitA from './split/ai.js'; import * as splitM from './split/meta.js'; add('split', splitR, splitA, splitM);
import * as facesR from './faces/rules.js'; import * as facesA from './faces/ai.js'; import * as facesM from './faces/meta.js'; add('faces', facesR, facesA, facesM);
import * as mahjongR from './mahjong/rules.js'; import * as mahjongA from './mahjong/ai.js'; import * as mahjongM from './mahjong/meta.js'; add('mahjong', mahjongR, mahjongA, mahjongM);
import * as pegsR from './pegs/rules.js'; import * as pegsA from './pegs/ai.js'; import * as pegsM from './pegs/meta.js'; add('pegs', pegsR, pegsA, pegsM);
import * as twistR from './twist/rules.js'; import * as twistA from './twist/ai.js'; import * as twistM from './twist/meta.js'; add('twist', twistR, twistA, twistM);
import * as mancalaR from './mancala/rules.js'; import * as mancalaA from './mancala/ai.js'; import * as mancalaM from './mancala/meta.js'; add('mancala', mancalaR, mancalaA, mancalaM);
import * as wallsR from './walls/rules.js'; import * as wallsA from './walls/ai.js'; import * as wallsM from './walls/meta.js'; add('walls', wallsR, wallsA, wallsM);
import * as targetR from './target/rules.js'; import * as targetA from './target/ai.js'; import * as targetM from './target/meta.js'; add('target', targetR, targetA, targetM);
import * as headsR from './heads/rules.js'; import * as headsA from './heads/ai.js'; import * as headsM from './heads/meta.js'; add('heads', headsR, headsA, headsM);
import * as prollR from './proll/rules.js'; import * as prollA from './proll/ai.js'; import * as prollM from './proll/meta.js'; add('proll', prollR, prollA, prollM);
import * as marbleR from './marble/rules.js'; import * as marbleA from './marble/ai.js'; import * as marbleM from './marble/meta.js'; add('marble', marbleR, marbleA, marbleM);
import * as shuffleR from './shuffle/rules.js'; import * as shuffleA from './shuffle/ai.js'; import * as shuffleM from './shuffle/meta.js'; add('shuffle', shuffleR, shuffleA, shuffleM);
import * as tossR from './toss/rules.js'; import * as tossA from './toss/ai.js'; import * as tossM from './toss/meta.js'; add('toss', tossR, tossA, tossM);
import * as cricketR from './cricket/rules.js'; import * as cricketA from './cricket/ai.js'; import * as cricketM from './cricket/meta.js'; add('cricket', cricketR, cricketA, cricketM);
import * as sliceR from './slice/rules.js'; import * as sliceA from './slice/ai.js'; import * as sliceM from './slice/meta.js'; add('slice', sliceR, sliceA, sliceM);
import * as rhythmR from './rhythm/rules.js'; import * as rhythmA from './rhythm/ai.js'; import * as rhythmM from './rhythm/meta.js'; add('rhythm', rhythmR, rhythmA, rhythmM);
import * as rallyR from './rally/rules.js'; import * as rallyA from './rally/ai.js'; import * as rallyM from './rally/meta.js'; add('rally', rallyR, rallyA, rallyM);
import * as blocksR from './blocks/rules.js'; import * as blocksA from './blocks/ai.js'; import * as blocksM from './blocks/meta.js'; add('blocks', blocksR, blocksA, blocksM);
import * as numbersR from './numbers/rules.js'; import * as numbersA from './numbers/ai.js'; import * as numbersM from './numbers/meta.js'; add('numbers', numbersR, numbersA, numbersM);
import * as trailR from './trail/rules.js'; import * as trailA from './trail/ai.js'; import * as trailM from './trail/meta.js'; add('trail', trailR, trailA, trailM);
import * as keydropR from './keydrop/rules.js'; import * as keydropA from './keydrop/ai.js'; import * as keydropM from './keydrop/meta.js'; add('keydrop', keydropR, keydropA, keydropM);
import * as pintR from './pint/rules.js'; import * as pintA from './pint/ai.js'; import * as pintM from './pint/meta.js'; add('pint', pintR, pintA, pintM);
import * as gemsR from './gems/rules.js'; import * as gemsA from './gems/ai.js'; import * as gemsM from './gems/meta.js'; add('gems', gemsR, gemsA, gemsM);
import * as paletteR from './palette/rules.js'; import * as paletteA from './palette/ai.js'; import * as paletteM from './palette/meta.js'; add('palette', paletteR, paletteA, paletteM);
import * as bunchR from './bunch/rules.js'; import * as bunchA from './bunch/ai.js'; import * as bunchM from './bunch/meta.js'; add('bunch', bunchR, bunchA, bunchM);
import * as castleR from './castle/rules.js'; import * as castleA from './castle/ai.js'; import * as castleM from './castle/meta.js'; add('castle', castleR, castleA, castleM);
import * as tanksR from './tanks/rules.js'; import * as tanksA from './tanks/ai.js'; import * as tanksM from './tanks/meta.js'; add('tanks', tanksR, tanksA, tanksM);
import * as longshotR from './longshot/rules.js'; import * as longshotA from './longshot/ai.js'; import * as longshotM from './longshot/meta.js'; add('longshot', longshotR, longshotA, longshotM);
import * as jigsawR from './jigsaw/rules.js'; import * as jigsawA from './jigsaw/ai.js'; import * as jigsawM from './jigsaw/meta.js'; add('jigsaw', jigsawR, jigsawA, jigsawM);
import * as hiveR from './hive/rules.js'; import * as hiveA from './hive/ai.js'; import * as hiveM from './hive/meta.js'; add('hive', hiveR, hiveA, hiveM);
import * as barrelR from './barrel/rules.js'; import * as barrelA from './barrel/ai.js'; import * as barrelM from './barrel/meta.js'; add('barrel', barrelR, barrelA, barrelM);
import * as doorsR from './doors/rules.js'; import * as doorsA from './doors/ai.js'; import * as doorsM from './doors/meta.js'; add('doors', doorsR, doorsA, doorsM);
import * as hotR from './hot-potato/rules.js'; import * as hotA from './hot-potato/ai.js'; import * as hotM from './hot-potato/meta.js'; add('hot-potato', hotR, hotA, hotM);
import * as hibR from './hibachi-chef/rules.js'; import * as hibA from './hibachi-chef/ai.js'; import * as hibM from './hibachi-chef/meta.js'; add('hibachi-chef', hibR, hibA, hibM);
import * as molesR from './moles/rules.js'; import * as molesA from './moles/ai.js'; import * as molesM from './moles/meta.js'; add('moles', molesR, molesA, molesM);
import * as revR from './reversi/rules.js'; import * as revA from './reversi/ai.js'; import * as revM from './reversi/meta.js'; add('reversi', revR, revA, revM);
import * as psocR from './psoccer/rules.js'; import * as psocA from './psoccer/ai.js'; import * as psocM from './psoccer/meta.js'; add('psoccer', psocR, psocA, psocM);
import * as bloxR from './blox/rules.js'; import * as bloxA from './blox/ai.js'; import * as bloxM from './blox/meta.js'; add('blox', bloxR, bloxA, bloxM);
import * as pbR from './paintball/rules.js'; import * as pbA from './paintball/ai.js'; import * as pbM from './paintball/meta.js'; add('paintball', pbR, pbA, pbM);
import * as tlR from './timeline/rules.js'; import * as tlA from './timeline/ai.js'; import * as tlM from './timeline/meta.js'; add('timeline', tlR, tlA, tlM);
import * as rhR from './roadhop/rules.js'; import * as rhA from './roadhop/ai.js'; import * as rhM from './roadhop/meta.js'; add('roadhop', rhR, rhA, rhM);
import * as crR from './coinrace/rules.js'; import * as crA from './coinrace/ai.js'; import * as crM from './coinrace/meta.js'; add('coinrace', crR, crA, crM);
import * as hippoR from './hippo/rules.js'; import * as hippoA from './hippo/ai.js'; import * as hippoM from './hippo/meta.js'; add('hippo', hippoR, hippoA, hippoM);
import * as sharkR from './shark/rules.js'; import * as sharkA from './shark/ai.js'; import * as sharkM from './shark/meta.js'; add('shark', sharkR, sharkA, sharkM);
import * as colorwarsR from './colorwars/rules.js'; import * as colorwarsA from './colorwars/ai.js'; import * as colorwarsM from './colorwars/meta.js'; add('colorwars', colorwarsR, colorwarsA, colorwarsM);
import * as gumR from './gumball/rules.js'; import * as gumA from './gumball/ai.js'; import * as gumM from './gumball/meta.js'; add('gumball', gumR, gumA, gumM);
import * as mtR from './mtiles/rules.js'; import * as mtA from './mtiles/ai.js'; import * as mtM from './mtiles/meta.js'; add('mtiles', mtR, mtA, mtM);
import * as pmxR from './paintmix/rules.js'; import * as pmxA from './paintmix/ai.js'; import * as pmxM from './paintmix/meta.js'; add('paintmix', pmxR, pmxA, pmxM);
import * as fmR from './fmerge/rules.js'; import * as fmA from './fmerge/ai.js'; import * as fmM from './fmerge/meta.js'; add('fmerge', fmR, fmA, fmM);
import * as mpaintR from './mpaint/rules.js'; import * as mpaintA from './mpaint/ai.js'; import * as mpaintM from './mpaint/meta.js'; add('mpaint', mpaintR, mpaintA, mpaintM);
import * as frenzyR from './frenzy/rules.js'; import * as frenzyA from './frenzy/ai.js'; import * as frenzyM from './frenzy/meta.js'; add('frenzy', frenzyR, frenzyA, frenzyM);
import * as stwR from './stopwatch/rules.js'; import * as stwA from './stopwatch/ai.js'; import * as stwM from './stopwatch/meta.js'; add('stopwatch', stwR, stwA, stwM);
import * as ptR from './pageturn/rules.js'; import * as ptA from './pageturn/ai.js'; import * as ptM from './pageturn/meta.js'; add('pageturn', ptR, ptA, ptM);
import * as rlgR from './redlight/rules.js'; import * as rlgA from './redlight/ai.js'; import * as rlgM from './redlight/meta.js'; add('redlight', rlgR, rlgA, rlgM);
import * as mnoR from './minusone/rules.js'; import * as mnoA from './minusone/ai.js'; import * as mnoM from './minusone/meta.js'; add('minusone', mnoR, mnoA, mnoM);
import * as tkeyR from './treasure/rules.js'; import * as tkeyA from './treasure/ai.js'; import * as tkeyM from './treasure/meta.js'; add('treasure', tkeyR, tkeyA, tkeyM);
import * as chsR from './chase/rules.js'; import * as chsA from './chase/ai.js'; import * as chsM from './chase/meta.js'; add('chase', chsR, chsA, chsM);
import * as pzR from './pizza/rules.js'; import * as pzA from './pizza/ai.js'; import * as pzM from './pizza/meta.js'; add('pizza', pzR, pzA, pzM);
import * as sqdR from './squads/rules.js'; import * as sqdA from './squads/ai.js'; import * as sqdM from './squads/meta.js'; add('squads', sqdR, sqdA, sqdM);
import * as bmdR from './beams/rules.js'; import * as bmdA from './beams/ai.js'; import * as bmdM from './beams/meta.js'; add('beams', bmdR, bmdA, bmdM);
import * as gpnR from './geopin/rules.js'; import * as gpnA from './geopin/ai.js'; import * as gpnM from './geopin/meta.js'; add('geopin', gpnR, gpnA, gpnM);
import * as snetR from './safetynet/rules.js'; import * as snetA from './safetynet/ai.js'; import * as snetM from './safetynet/meta.js'; add('safetynet', snetR, snetA, snetM);
import * as crocR from './crocbite/rules.js'; import * as crocA from './crocbite/ai.js'; import * as crocM from './crocbite/meta.js'; add('crocbite', crocR, crocA, crocM);
import * as fhsR from './fullhouse/rules.js'; import * as fhsA from './fullhouse/ai.js'; import * as fhsM from './fullhouse/meta.js'; add('fullhouse', fhsR, fhsA, fhsM);
import * as ttrR from './tippytray/rules.js'; import * as ttrA from './tippytray/ai.js'; import * as ttrM from './tippytray/meta.js'; add('tippytray', ttrR, ttrA, ttrM);
import * as rmpR from './rampup/rules.js'; import * as rmpA from './rampup/ai.js'; import * as rmpM from './rampup/meta.js'; add('rampup', rmpR, rmpA, rmpM);
import * as ljkR from './lumberjack/rules.js'; import * as ljkA from './lumberjack/ai.js'; import * as ljkM from './lumberjack/meta.js'; add('lumberjack', ljkR, ljkA, ljkM);
import * as lpzR from './leftover/rules.js'; import * as lpzA from './leftover/ai.js'; import * as lpzM from './leftover/meta.js'; add('leftover', lpzR, lpzA, lpzM);
import * as pjbR from './patiojob/rules.js'; import * as pjbA from './patiojob/ai.js'; import * as pjbM from './patiojob/meta.js'; add('patiojob', pjbR, pjbA, pjbM);
import * as mbdR from './marchband/rules.js'; import * as mbdA from './marchband/ai.js'; import * as mbdM from './marchband/meta.js'; add('marchband', mbdR, mbdA, mbdM);
import * as bsgR from './birdsong/rules.js'; import * as bsgA from './birdsong/ai.js'; import * as bsgM from './birdsong/meta.js'; add('birdsong', bsgR, bsgA, bsgM);
import * as tcuR from './topcup/rules.js'; import * as tcuA from './topcup/ai.js'; import * as tcuM from './topcup/meta.js'; add('topcup', tcuR, tcuA, tcuM);
import * as strailR from './strail/rules.js'; import * as strailA from './strail/ai.js'; import * as strailM from './strail/meta.js'; add('strail', strailR, strailA, strailM);
import * as abcR from './abctac/rules.js'; import * as abcA from './abctac/ai.js'; import * as abcM from './abctac/meta.js'; add('abctac', abcR, abcA, abcM);
import * as balloonR from './balloon/rules.js'; import * as balloonA from './balloon/ai.js'; import * as balloonM from './balloon/meta.js'; add('balloon', balloonR, balloonA, balloonM);
import * as tallR from './tallorder/rules.js'; import * as tallA from './tallorder/ai.js'; import * as tallM from './tallorder/meta.js'; add('tallorder', tallR, tallA, tallM);
import * as rf4R from './rollfour/rules.js'; import * as rf4A from './rollfour/ai.js'; import * as rf4M from './rollfour/meta.js'; add('rollfour', rf4R, rf4A, rf4M);
import * as iceR from './thinice/rules.js'; import * as iceA from './thinice/ai.js'; import * as iceM from './thinice/meta.js'; add('thinice', iceR, iceA, iceM);
import * as plkR from './plank/rules.js'; import * as plkA from './plank/ai.js'; import * as plkM from './plank/meta.js'; add('plank', plkR, plkA, plkM);
import * as rkgR from './ringking/rules.js'; import * as rkgA from './ringking/ai.js'; import * as rkgM from './ringking/meta.js'; add('ringking', rkgR, rkgA, rkgM);
import * as pipR from './pipes/rules.js'; import * as pipA from './pipes/ai.js'; import * as pipM from './pipes/meta.js'; add('pipes', pipR, pipA, pipM);
import * as koR from './knockout/rules.js'; import * as koA from './knockout/ai.js'; import * as koM from './knockout/meta.js'; add('knockout', koR, koA, koM);
import * as tupR from './tripleup/rules.js'; import * as tupA from './tripleup/ai.js'; import * as tupM from './tripleup/meta.js'; add('tripleup', tupR, tupA, tupM);
import * as clashR from './clash/rules.js'; import * as clashA from './clash/ai.js'; import * as clashM from './clash/meta.js'; add('clash', clashR, clashA, clashM);
import * as diceR from './dice/rules.js'; import * as diceA from './dice/ai.js'; import * as diceM from './dice/meta.js'; add('dice', diceR, diceA, diceM);
import * as hexapawnR from './hexapawn/rules.js'; import * as hexapawnA from './hexapawn/ai.js'; import * as hexapawnM from './hexapawn/meta.js'; add('hexapawn', hexapawnR, hexapawnA, hexapawnM);
/* ===================== Game logic (pure, no DOM) =====================
 * Everything about a match lives in one plain object (see newMatch); the UI
 * only ever calls playMove / endFlash and re-renders from that object.
 */
export const TYPES = Object.keys(GAMES).filter(t => !GAMES[t].meta.retired);
// Release control: every mini-game is Released or Admin only. A game in TEST_TYPES is admin only until the
// admin's dashboard releases it (releases/{type} true in the database; false puts one back to admin only);
// everything else is released unless the database says otherwise. Admin-only games exist only for the
// admin: in their local matches and in friend games they host (their guest plays them in that match
// only); never in Find Match, nor anywhere for anyone else.
export const TEST_TYPES = TYPES.filter(t => GAMES[t].meta.release === 'admin');
// The placeholder board a new state holds before any match is dealt (core/match.js newState; never played or shown): the
// games from before the December 2026 batch. A game that says `placeholder = false` in its meta.js stays off it, so the
// seeded deals that follow (every seeded test) are the same whatever games are added after.
export const PLACE_TYPES = TYPES.filter(t => GAMES[t].meta.placeholder !== false);
// No longer dealt, still played to the end in older matches and shown in their history: the Dice race
// (Snakes and Ladders replaced it) and Hexapawn (taken out: with nobody obliged to move in a square,
// the best play was often not to move at all).
// Super Chaos only (meta.scOnly): a game made for simultaneous rounds (Standoff Grid's collisions), never dealt in a normal match.
export const SC_ONLY = TYPES.filter(t => GAMES[t].meta.scOnly);
export const NO_SAME_PHONE = TYPES.filter(t => GAMES[t].meta.samePhone === false);   // never dealt to two people on one phone (Dominoes: each hand would be on show to the other)
export const OLD_TYPES = Object.keys(GAMES).filter(t => GAMES[t].meta.retired);
export const INFO = Object.fromEntries(Object.keys(GAMES).map(t => [t, GAMES[t].meta.info]));
// The computer's weaker move in a game (core/ai.js localBest, its mistake rate): 'own' (its ai.js `worse(pm, side, rng,
// ctx)`), 'random' (any legal move, rules.js randomMove) or null (none: a game whose move is a run, an attempt or a
// timed round, meta.realTime, without a `worse` of its own; a game that opts out, meta.js AI_LEVELS.miss false).
export function slipMode(t) {
  const g = GAMES[t];
  if (!g || g.meta.retired || g.meta.AI_LEVELS === false || (g.meta.AI_LEVELS && g.meta.AI_LEVELS.miss === false)) return null;
  if (typeof g.ai.worse === 'function') return 'own';
  return !g.meta.realTime && typeof g.rules.randomMove === 'function' ? 'random' : null;
}
// Each game's settings (meta.js TUNE; core/tune.js), with its per-level ones (levelTune: the mistake rate where it can
// slip, and the thinking time) added; none for a retired game.
registerTunes(Object.fromEntries(Object.keys(GAMES).map(t => [t, GAMES[t].meta.retired ? GAMES[t].meta.TUNE : levelTune(GAMES[t].meta.TUNE, Object.assign({}, GAMES[t].meta.AI_LEVELS === false ? null : GAMES[t].meta.AI_LEVELS, { slip: !!slipMode(t) }, GAMES[t].meta.AI_LEVELS === false ? { miss: false, think: false } : null))])));
