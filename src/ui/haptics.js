// The haptics of play (net/platform.js haptic, Settings' Vibration): which buzz each moment gets, from the event its
// sound and animation come from, once (playFlash for a move, stampFx for a claim, toWin for the match's end, turnAlert
// for the turn; a refused move with its error sound, audio/sound.js). Only what this player did or what it cost them:
// the other side's moves (their replays, the computer's) never buzz; a square they take does, on the board.
//   a move made here: a light tap as it plays; its result landing (a die, a spin, a hit, a bump: medium) or going wrong
//   (a bust, a crash: the error pattern) at its sound's moment; the mini-game won: success (lost by the move: error).
import { haptic } from '../net/platform.js';
import { state } from './app.js';

// The sounds that stand for a result landing, and for one going wrong (the games' view.js sounds, ui/physics.js,
// ui/runner.js ...). The rest (the rolling, the ticks, the bounces on the way) are the move's motion: no buzz.
export const RESULT_SOUNDS = new Set(['kyIn', 'thunk', 'thud', 'ballDrop', 'clink', 'knock', 'boom', 'sink', 'dartHit', 'dartBull', 'strike', 'ding', 'higher', 'lower', 'point', 'bank', 'boing', 'solve', 'pair', 'sparkle', 'band', 'diceWin', 'plop', 'splash', 'appleDrop', 'snkCrunch', 'swPop', 'domClick', 'bgBall', 'poolDrop', 'golfCup', 'golfLip', 'golfBoing', 'bowlHit', 'c4drop', 'tkFlip', 'distLock', 'dukBoot', 'gbTink', 'hrCrack', 'pjLand', 'twTurn', 'mcBank', 'wlWall', 'tpHit', 'htLand', 'tlWipe', 'bdDrop', 'bdClear', 'rrLap', 'fsSlice', 'tsIn', 'tsRim', 'sbClack', 'mbDrop', 'mbStop']);
export const BAD_SOUNDS = new Set(['kyScrape', 'fsBoom', 'rtMiss', 'bust', 'crash', 'diceLose', 'buzz', 'dartMiss', 'birdChirp', 'spill', 'snkBonk', 'swBlast', 'snkGulp', 'poolScratch', 'bowlGutter', 'golfSplash', 'pgOink', 'gbSmash', 'mzBonk', 'mzTired']);
// The six games of December 2026 (and Road Race's wheel): each game's result and bad sounds on its own two lines.
for (const n of ['pnSplit', 'pnPerfect']) RESULT_SOUNDS.add(n);   // [pint] results
for (const n of ['pnMiss']) BAD_SOUNDS.add(n);   // [pint] bad
RESULT_SOUNDS.add('rlSafe');
RESULT_SOUNDS.add('moHit');
RESULT_SOUNDS.add('tkOpen');
for (const n of ['tkClunk', 'tkSad', 'tkRasp', 'tkBend']) BAD_SOUNDS.add(n);
BAD_SOUNDS.add('rlCaught');
for (const n of ['stwBest', 'stwGood']) RESULT_SOUNDS.add(n);   // [stopwatch] results
for (const n of ['stwMiss']) BAD_SOUNDS.add(n);   // [stopwatch] bad
//
for (const n of ['gsPop']) RESULT_SOUNDS.add(n);   // [gems] results
for (const n of ['bunPop']) RESULT_SOUNDS.add(n);   // [bunch] results
for (const n of []) BAD_SOUNDS.add(n);   // [gems] bad
for (const n of ['tupJoin']) RESULT_SOUNDS.add(n);   // [tripleup] results
//
for (const n of ['csBreak', 'csCrumble', 'csCrack', 'csSmash']) RESULT_SOUNDS.add(n);   // [castle] results
for (const n of ['csDud']) BAD_SOUNDS.add(n);   // [castle] bad
//
for (const n of ['lsBoom', 'lsBang', 'lsBoing', 'lsRocket', 'lsCheer']) RESULT_SOUNDS.add(n);   // [longshot] results
for (const n of ['lsSpike']) BAD_SOUNDS.add(n);   // [longshot] bad
for (const n of ['tnBoom', 'tnHit']) RESULT_SOUNDS.add(n);   // [tanks] results
for (const n of ['tnOut']) BAD_SOUNDS.add(n);   // [tanks] bad
//
for (const n of ['jgSnap']) RESULT_SOUNDS.add(n);   // [jigsaw] results
for (const n of ['jgNope', 'jgSlow']) BAD_SOUNDS.add(n);   // [jigsaw] bad
//
for (const n of ['hvWord', 'hvFull']) RESULT_SOUNDS.add(n);   // [hive] results
for (const n of ['hvNo']) BAD_SOUNDS.add(n);   // [hive] bad
//
for (const n of ['ddLand']) RESULT_SOUNDS.add(n);   // [doors] results
for (const n of ['ddBonk']) BAD_SOUNDS.add(n);   // [doors] bad
for (const n of ['hpBoom']) RESULT_SOUNDS.add(n);   // [hot-potato] results
for (const n of ['hbCatch']) RESULT_SOUNDS.add(n);   // [hibachi-chef] results
for (const n of ['brkStar']) RESULT_SOUNDS.add(n);   // Brick Break: one of the mover's own target bricks broken
for (const n of ['mlBonk']) RESULT_SOUNDS.add(n);   // [moles] results
for (const n of ['cwTake']) RESULT_SOUNDS.add(n);   // [colorwars] results
for (const n of ['r4Bump', 'iceSplash', 'iceTrap', 'tpkCrate', 'tpkBalloon', 'tpkTip', 'wwpLay', 'wwpBloom', 'sldOut', 'sldIn']) RESULT_SOUNDS.add(n);   // [rollfour] [thinice] [plank] [pipes] [ringking] [knockout] results
for (const n of ['sldOff']) BAD_SOUNDS.add(n);   // a disc of the flicker's own gone
for (const n of ['abcTurn']) RESULT_SOUNDS.add(n);   // [abctac] results (the tile's letter)
for (const n of ['skLine']) RESULT_SOUNDS.add(n);   // [strail] results
for (const n of ['bxClear']) RESULT_SOUNDS.add(n);   // [blox] results
for (const n of ['psNet']) RESULT_SOUNDS.add(n);   // [psoccer] results
for (const n of ['mpThunk']) RESULT_SOUNDS.add(n);   // [mpaint] results
for (const n of ['pbHit', 'pbSplat']) RESULT_SOUNDS.add(n);   // [paintball] results
for (const n of ['tlRight']) RESULT_SOUNDS.add(n);   // [timeline] results
for (const n of ['tlWrong']) BAD_SOUNDS.add(n);   // [timeline] bad
for (const n of ['rhHome', 'rhPick']) RESULT_SOUNDS.add(n);   // [roadhop] results
for (const n of ['rhCrash']) BAD_SOUNDS.add(n);   // [roadhop] bad
for (const n of ['crHit', 'crAll']) RESULT_SOUNDS.add(n);   // [coinrace] results
for (const n of ['eyBounce', 'eyCheer']) RESULT_SOUNDS.add(n);   // [eye] results
for (const n of ['eyThump']) BAD_SOUNDS.add(n);   // [eye] bad
for (const n of ['chsCatch', 'chsCage']) RESULT_SOUNDS.add(n);   // [chase] results (the catch, the cage down)
for (const n of ['chsTrip']) BAD_SOUNDS.add(n);   // [chase] bad (a card worth nothing)
for (const n of ['tcuCover']) RESULT_SOUNDS.add(n);   // [topcup] results (a cup covered)
for (const n of ['sqGate']) RESULT_SOUNDS.add(n);   // [squads] results (a fort locked)
for (const n of ['bmStop', 'bmShield']) RESULT_SOUNDS.add(n);   // [beams] results (the wheel's number, a ring closed)
for (const n of ['gpnDrop']) RESULT_SOUNDS.add(n);   // [geopin] results (the pin landing)
for (const n of ['gumKnock', 'gumPop']) RESULT_SOUNDS.add(n);   // [gumball] results (the gumball in the tray, the bubble's pop)
for (const n of ['mtMerge']) RESULT_SOUNDS.add(n);   // [mtiles] results
for (const n of ['pmSwirl']) RESULT_SOUNDS.add(n);   // [paintmix] results (the paints turning into the one color)
for (const n of ['fmMerge']) RESULT_SOUNDS.add(n);   // [fmerge] results
for (const n of ['hpChomp', 'hpClear']) RESULT_SOUNDS.add(n);   // [hippo] results
for (const n of ['hpYuck']) BAD_SOUNDS.add(n);   // [hippo] bad
for (const n of ['skChomp', 'skClear']) RESULT_SOUNDS.add(n);   // [shark] results
for (const n of ['skYuck']) BAD_SOUNDS.add(n);   // [shark] bad
for (const n of ['ffGrow', 'ffTop']) RESULT_SOUNDS.add(n);   // [frenzy] results
for (const n of ['ffChomp']) BAD_SOUNDS.add(n);   // [frenzy] bad
for (const n of ['pgMock']) BAD_SOUNDS.add(n);
BAD_SOUNDS.add('bnPop');   // [balloon] the burst   // Pig's pig-out
//
for (const n of []) RESULT_SOUNDS.add(n);   // [rally] results
for (const n of []) BAD_SOUNDS.add(n);   // [rally] bad
//
for (const n of ['toPerfect', 'toWin']) RESULT_SOUNDS.add(n);   // [tallorder] results
for (const n of ['toCrash']) BAD_SOUNDS.add(n);   // [tallorder] bad
for (const n of ['blCatch']) RESULT_SOUNDS.add(n);   // [barrel] results
for (const n of ['blBump']) BAD_SOUNDS.add(n);   // [barrel] bad
//
const WON_GAP_MS = 250;                                              // (a result this close to the win: the win's buzz alone)

// This phone's side: online, the player's; against the computer, the person's; on one phone shared by two (or the
// computer against itself), none: every move made here is the person holding it.
export function mySide() {
  if (state.online) return state.online.me || null;
  return typeof state.cpu === 'string' && state.cpu.length === 1 ? (state.cpu === 'X' ? 'O' : 'X') : null;
}
export function ownMove(f) {
  if (!f || f.timeout) return false;                                 // (a missed turn: nothing was done here)
  if (state.online) return !!state.online.me && f.by === state.online.me;
  if (typeof state.cpu === 'string' && state.cpu.length > 1) return false;   // (the computer against itself)
  const me = mySide();
  return !me || f.by === me;
}
// A move's buzzes from its sounds ([name, ms] from audio/sound.js moveSounds), at their moments (ms / rate): the tap at
// once, the result's at its sound (the last one that is a result: what it came to), the mini-game's end with its chime.
export function movePlan(f, sounds) {
  const out = [['tap', 0]], me = mySide();
  let res = null, bad = null, won = null;
  for (const [n, ms] of sounds) {
    if (n === 'won') won = ms;
    else if (BAD_SOUNDS.has(n)) bad = bad == null ? ms : bad;
    else if (RESULT_SOUNDS.has(n)) res = ms;
  }
  const end = bad != null ? ['error', bad] : res != null ? ['medium', res] : null;
  const winKind = !me || f.winner == null || f.winner === me ? 'success' : 'error';   // (a move that hands the square over: lost)
  if (end && !(won != null && Math.abs(won - end[1]) < WON_GAP_MS) && end[1] > 0) out.push(end);
  else if (end && end[1] === 0 && won == null) out[0] = end;          // (a result at once: its buzz instead of the tap)
  if (won != null) out.push([winKind, won]);
  return out;
}
let timers = [];
export function moveHaptics(f, sounds, rate) {
  if (!ownMove(f)) return;
  cutHaptics();
  for (const [kind, ms] of movePlan(f, sounds)) {
    const at = ms / (rate || 1);
    if (at <= 0) haptic(kind); else timers.push(setTimeout(() => haptic(kind), at));
  }
}
// A move finished early by a tap (its sounds cut): its buzzes still to come go too.
export function cutHaptics() { for (const t of timers) clearTimeout(t); timers = []; }
// A square stamped on the board: claimed (medium), or lost to the other side (the error pattern).
export function claimHaptic(owner) {
  const me = mySide();
  haptic(me && owner && owner !== me ? 'error' : 'medium');
}
