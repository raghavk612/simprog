// What the soccer tests share: the two runs they have, and the squads they play with.
//
// The everyday run (`npm test`, or `node --test tests/soccer*.test.js`) is quick and must never fail by luck. What it
// can check exactly it checks exactly; a claim about many matches it checks over as many as tell the true state from
// the fault by about four standard errors each way. What no affordable number of matches can tell apart (is a tactic
// worth 0.05 goals a match too much?) only the long run checks, with the full samples and the narrow margins:
//
//   KANGS_LONG=1 node --test tests/soccer*.test.js     (about three minutes on two cores)
//
// Run it after any change to the match engine's numbers: tactics.js, sectors.js, attack.js, shot.js, players.js.
import * as S from '../../src/sports/soccer/engine.js';

export const LONG = process.env.KANGS_LONG === '1';
/** The run's own number: how many matches, or how wide a margin. */
export const sized = (everyday, long) => (LONG ? long : everyday);
/** A test's options (`test(name, LONG_ONLY, fn)`) for what only the long run checks. */
export const LONG_ONLY = { skip: LONG ? false : 'only in the long run: KANGS_LONG=1' };

/** The two generated squads of a seed. */
export const squads = (seed, home = 70, away = 70) => ({
  home: S.makeOpponent('Lake Washington', home, seed * 2 + 1),
  away: S.makeOpponent('Juanita', away, seed * 2 + 2),
});
