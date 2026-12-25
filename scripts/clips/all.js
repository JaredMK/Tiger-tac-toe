// Every walkthrough's script, from the files that hold them (lib.js scriptText reads the same files).
import { SCRIPTS as A } from './games.js';
import { SCRIPTS as B } from './games-tap.js';
import { SCRIPTS as C } from './games-table.js';
import { SCRIPTS as D } from './games-aim.js';
import { SCRIPTS as F } from './games-live.js';
import { SCRIPTS as G } from './games-round.js';
import { SCRIPTS as H } from './games-board.js';
export const SCRIPTS = { ...A, ...B, ...C, ...D, ...F, ...G, ...H };
