// Leftover Pizza: the computer's play (games/shared/eye.js): a guess off by its level's typical error, never the answer itself.
import { eyeAi } from '../shared/eye.js';
import * as R from './rules.js';
export const { needs, best } = eyeAi(R);
