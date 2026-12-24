// High-school football as the Kangs play it: NFHS rules, with the adaptations of the WIAA (Washington
// Interscholastic Activities Association). Every number here comes from a rule; the rule is named beside it.
export const SPORT = 'football';

export const RULES = {
  periods: 4,
  periodSec: 12 * 60, // NFHS 3-1-1: four 12-minute periods
  onField: 11, // NFHS Rule 1-1: two teams of 11
  rosterMin: 22, // an offence and a defence; smaller squads play both ways
  rosterMax: 40,
  positions: ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K', 'P'],
  downs: 4, // NFHS 5-1-1: a series of four downs...
  toGain: 10, // ...to reach the line to gain, 10 yards ahead (NFHS 5-3-1)
  timeouts: 3, // NFHS 3-5-1: three charged time-outs per half
  kickoffLine: 40, // NFHS 6-1-1: the kickoff is from the kicking team's 40
  safetyKickLine: 20, // NFHS 6-1-1: the free kick after a safety is from the 20
  touchback: 20, // NFHS 8-5: after a touchback the ball is snapped at the 20
  tryLine: 97, // NFHS 8-3-1: the try is snapped at the 3-yard line (97 yards from the scoring team's own goal)
  points: { td: 6, fg: 3, safety: 2, pat: 1, two: 2 }, // NFHS Rule 8: the scoring values
  playClock: 40, // NFHS 3-6-1: 40 seconds from the end of the last play (25 after a stoppage)
  /* A new series: the game clock stops while the chains move and starts again on the ready-for-play signal (NFHS
     3-4-2), so no more than the 25 seconds counted from a ready signal (NFHS 3-6-1) run on it before the snap. (From
     memory of the NFHS book, not read in the current edition: check before relying on the number.) */
  readyClock: 25,
  fieldWidth: 53.3, // yards across (160 ft)
  hash: [17.8, 35.5], // the hash marks, 53 ft 4 in from each sideline: the ball is snapped between them
  fgSnapDepth: 7, // the holder kneels 7 yards behind the snap...
  endZone: 10, // ...and the posts stand on the end line, so a kick travels the yards to goal + 17
  /* A tie after four periods (NFHS "Resolving tied games", which 3-1-1 lets a state adopt): each team has a series
     from the same yard line, untimed, with one time-out per overtime period; a series ends on a score, a failed
     fourth down or the moment the defence gains the ball (it cannot return it). The NFHS procedure starts every
     series at the 10. The WIAA Handbook's football rules use "a variation of the Kansas Tie-Breaker": both teams
     start at the 25 (a first down can be earned); still tied, a second series each from the 25; after that each
     series starts at the 10. (Wording as published in the 2021-22 handbook; check it against the current one.) */
  overtime: { lines: [25, 25, 10], timeouts: 1 },
  /* NFHS 3-1-2 lets a state adopt a running clock by point differential. In Washington it runs at 40 points or
     more in the second half: the clock then stops only for a score, a time-out or the end of a period. (From
     memory of the WIAA football rules, not read in the current handbook: check before relying on the number.) */
  mercy: { margin: 40, fromPeriod: 3 },
};

/* The chance an average high-school kicker (kicking 70) makes a field goal from `distance` yards: high inside 25,
   falling away quickly past 35 and rare past 45. Professional kickers make 94% from 30–39 and 77% from 40–49
   (2024 NFL); school kickers are far weaker, so the curve drops much sooner. Linear between the points. */
const FG_CURVE = [
  [18, 0.93],
  [22, 0.91],
  [25, 0.88],
  [30, 0.78],
  [35, 0.63],
  [40, 0.43],
  [45, 0.23],
  [50, 0.1],
  [55, 0.03],
  [65, 0.01],
];
export function fgBase(distance) {
  if (distance <= FG_CURVE[0][0]) return FG_CURVE[0][1];
  for (let i = 1; i < FG_CURVE.length; i++) {
    const [d1, p1] = FG_CURVE[i],
      [d0, p0] = FG_CURVE[i - 1];
    if (distance <= d1) return p0 + ((p1 - p0) * (distance - d0)) / (d1 - d0);
  }
  return FG_CURVE.at(-1)[1];
}
/** How far a field goal travels from a line of scrimmage `yardLine` (0–100 from the kicking team's own goal). */
export const fgDistance = yardLine => 100 - yardLine + RULES.fgSnapDepth + RULES.endZone;
export const other = side => (side === 'home' ? 'away' : 'home');
