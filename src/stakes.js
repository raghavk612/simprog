// Game nights: what a game on the schedule means before it is played, read from the save and nothing else (pure, no
// DOM), so Game day's stakes line, the score bug's theme, the ticker and later the crowd, the assistant's advice, the
// athletic director's goals and the gym's banners all read one answer.
//
//   opener   the first game of the schedule
//   rivalry  the opponent is Juanita, the other Kirkland high school, tied for the Kangs' most frequent league opponent. The
//            rivalry is the game's own choice (the credits say so), not a claim about the real schools.
//   senior   Senior Night: the last game in the Kangs' own gym before the elimination run (engine.js lastHomeGame,
//            the game that unlocks the Senior Night jersey; a neutral floor listed as a home game is not one)
//   run      an elimination game: the last four games of the schedule (engine.js seasonPlan cut)
//   finale   the last regular-season game, the one before the run
//   clinch   one more win reaches the qualifying gate (seasonPlan need): before this game the Kangs have need − 1 wins
//            in the regular season, so this game decides it. Not shown once the gate is reached (no win is needed) or
//            when it can no longer be reached (then the wins are below need − 1 with too few games left, or the gate
//            already failed), and not for a game whose earlier results are not all known yet.
//
// `line` is the one sentence a screen shows, picked from the tags by LINE_PRIORITY: an elimination game says "Win or
// go home" even against Juanita. `tags` lists every tag that applies, in that same order.
import { seasonPlan, lastHomeGame, RIVAL } from './engine.js';

export { RIVAL };
export const STAKES_TAGS = ['run', 'clinch', 'rivalry', 'senior', 'finale', 'opener'];
export const LINE_PRIORITY = STAKES_TAGS;
// The score bug's themes: gold for the run, a second accent stripe for the rivalry, white for Senior Night. They
// combine (an elimination game against Juanita is gold with the rival's stripe); the other tags keep the usual bug.
export const BUG_THEMES = ['run', 'rivalry', 'senior'];

// No night: a fresh answer each time, so a caller may change its tags like any other answer's.
const none = () => ({ tags: [], line: null });

/* Wins in the regular season before game `i`, or null when a result before it is missing (a game still to come). */
function winsBefore(s, i, cut) {
  const results = Array.isArray(s.results) ? s.results : [];
  if (results.length < i) return null;
  let wins = 0;
  for (let k = 0; k < Math.min(i, cut); k++) if (results[k]?.won) wins++;
  return wins;
}

function lineFor(tag, s, game) {
  switch (tag) {
    case 'run':
      return { key: 'stakes.run', params: {} };
    case 'clinch':
      return {
        key: (s.level ?? 'varsity') === 'varsity' ? 'stakes.clinchState' : 'stakes.clinchTitle',
        params: {},
      };
    case 'rivalry':
      return { key: 'stakes.rivalry', params: { opp: game.opponent } };
    default:
      return { key: `stakes.${tag}`, params: {} };
  }
}

/* What game `weekIndex` of the schedule means: { tags, line: { key, params } | null }. A save without a schedule, an
   index off the schedule or an old save without results gives no tags (never a throw). */
export function gameStakes(s, weekIndex) {
  const schedule = s?.schedule;
  if (!Array.isArray(schedule) || !Number.isInteger(weekIndex)) return none();
  const game = schedule[weekIndex];
  if (weekIndex < 0 || !game) return none();
  const P = seasonPlan(s),
    found = new Set();
  if (weekIndex >= P.cut) found.add('run');
  else {
    const wins = winsBefore(s, weekIndex, P.cut);
    if (wins !== null && wins === P.need - 1) found.add('clinch');
    if (weekIndex === P.cut - 1) found.add('finale');
    if (weekIndex === lastHomeGame(s)) found.add('senior');
  }
  if (game.opponent === RIVAL) found.add('rivalry');
  if (weekIndex === 0) found.add('opener');
  const tags = STAKES_TAGS.filter(tag => found.has(tag)),
    first = LINE_PRIORITY.find(tag => found.has(tag));
  return { tags, line: first ? lineFor(first, s, game) : null };
}

/* The score bug's themes for these stakes, from BUG_THEMES ([] for an ordinary night). */
export const bugThemes = stakes => BUG_THEMES.filter(tag => stakes?.tags?.includes(tag));
