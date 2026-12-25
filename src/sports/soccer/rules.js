// High-school soccer as the Kangs play it: NFHS rules, with the adaptations of the WIAA (Washington Interscholastic
// Activities Association). Two sources were read for these numbers:
//   - the NFHS "Soccer Rules Comparison" guide, 2024-25
//     (https://assets.nfhs.org/umbraco/media/7213076/2024-25-soccer-guide-final.pdf): two 40-minute halves; fewer
//     than seven players is a forfeit; the clock stops for a goal, a penalty kick and a yellow or red card; a
//     cautioned player must leave and may be replaced, and a second caution ejects him; substitutions at the end of
//     a period, after a goal, at a goal kick and after a caution;
//   - the WIAA 2026 spring soccer postseason procedures: two 40-minute halves; two five-minute golden-goal
//     overtime periods; five kickers from the mark, and only players on the field when overtime ends.
// Everything else is from memory of the NFHS Soccer Rules Book, not re-read in the current edition, and so is every
// rule NUMBER beside a line (3-1-1, 7-4, 12-8, 1-1 ...) and the dimensions of the field and the goal: check before
// relying on one. The WIAA's postseason procedures name FIFA's Laws of the Game, with NFHS uniform rules and WIAA
// modifications, as the official rules, and say time is kept on the field: this engine follows the NFHS book, as
// its contract asks (docs/multisport/engine-contract.md), not Washington's own practice.
export const SPORT = 'soccer';

export const RULES = {
  periods: 2,
  periodSec: 40 * 60, // NFHS 7-1-1: two 40-minute halves
  /* NFHS 7-4: the timekeeper stops the clock for a goal, a penalty kick, a caution or disqualification and an
     injury, so the clock on the board is the official time and no stoppage time is added: a half ends at 40:00. */
  stoppageTime: false,
  onField: 11, // NFHS 3-1-1: eleven a side, one of them the goalkeeper
  /* NFHS 3-1-1: a team may start and go on with fewer than eleven, but not fewer than seven (with fewer the match
     is forfeited: confirmed in the NFHS comparison guide). */
  minPlayers: 7,
  /* A team cut under seven in a match (a red card, or a caution with nobody to come on) loses it there as a forfeit:
     recorded 1–0, or as the score stands when the other team already leads (NFHS; from memory of the rule book, not
     read in the current edition: check before relying on the number). The season's forfeitScore is the same. */
  forfeitGoals: 1,
  rosterMin: 14,
  rosterMax: 24,
  positions: ['GK', 'CB', 'FB', 'DM', 'CM', 'AM', 'W', 'ST'],
  /* NFHS 3-3: substitution is unlimited and a player may come back on, but only at a stoppage: a goal kick, a
     throw-in, a corner kick, after a goal, between periods, for an injury or when a player is cautioned; at a
     throw-in or a corner kick only the team in possession, and its opponent only if it does (the throw-in and
     the corner kick are from memory, not re-read). NFHS 3-3-1:
     a cautioned player must leave the field; he may be replaced (or his team plays short), and he may come back at
     his team's next substitution opportunity. */
  substitutions: { unlimited: true, reentry: true, cautionedLeaves: true },
  /* NFHS 12-8: a caution is a yellow card; a second caution in the match, or serious foul play, is a
     disqualification (red). A disqualified player may not be replaced: his team plays short (playing short
     after a second caution is from memory, not re-read: the guide's table could not be read there). */
  cards: { yellowsForRed: 2 },
  /* A level playoff match (NFHS 7-3 leaves the procedure to the state association): two five-minute golden-goal
     periods, the first goal ending the match, then kicks from the mark (WIAA 2026 spring postseason procedures). */
  overtime: { periods: 2, periodSec: 5 * 60, golden: true },
  /* Kicks from the penalty mark: five each, taken in turn; still level, one each until one scores and the other
     does not. Only the players on the field at the end of the second overtime may kick, and a team with more of
     them than its opponent leaves out as many as it must to have the same number (the tie-breaker procedure,
     NFHS 7-3, as IFAB Law 10): no substitute comes on for the kicks, and nobody sent off kicks. The WIAA has each
     coach name five kickers and, still level, five different ones; this engine goes through a team's whole order
     (shootout.js), one pair of kicks at a time after the first five. */
  shootout: { kicks: 5 },
  /* The pitch, in metres (NFHS 1-1 allows 100–120 yards by 55–80; this one is 115 by 74 yards, 105 by 68 m, the
     size the 2D view draws). The goal is 8 yards wide and 8 feet high (NFHS 1-4), the penalty area 18 yards deep
     and 44 wide (1-5) and the penalty mark 12 yards out (1-5). */
  pitch: { length: 105, width: 68, goal: 7.32, box: 16.5, boxWidth: 40.3, spot: 11 },
};

export const other = side => (side === 'home' ? 'away' : 'home');
export const SIDES = ['home', 'away'];
/** The kinds of event that are a shot in play, the result of the strike (a kick of the shootout is a 'pk'). */
export const SHOT_KINDS = Object.freeze(['goal', 'save', 'miss', 'block']);
/** Regulation and the overtime that may follow it, in minutes. */
export const REGULATION_MIN = (RULES.periods * RULES.periodSec) / 60;
export const OVERTIME_MIN = (RULES.overtime.periods * RULES.overtime.periodSec) / 60;
