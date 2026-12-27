// Every choice a coach has, each with the numbers it changes. Nothing else in the engine holds a tactic's numbers,
// so the interface can show exactly what a choice does. A number named `…: 1.1` multiplies, one named with a sign
// (`+0.03`) is added to a probability (0.03 = 3 percentage points), and a `shot` number is a share of a shot's
// base chance added to it ("Why that shot?" shows it as the tactics factor).

/* A slot: the role it is played in and where it stands in the team's own half-to-half frame (x: 0 the own goal
   line, 100 the opponent's; y: 0 the left touchline, 100 the right). Slots are listed from the back: a team down
   to ten men leaves the last one empty. */
const slot = (role, x, y) => ({ role, x, y });
const GK = slot('GK', 4, 50);
const BACK_FOUR = [slot('FB', 22, 12), slot('CB', 18, 36), slot('CB', 18, 64), slot('FB', 22, 88)];
/* A back three stands wider in front of wing-backs who are wingers (3-5-2: 24 and 76) than between two full-backs
   (5-3-2: 29 and 71). At 26 and 74 for both, 3-5-2 was the best shape against every other and 5-3-2 the worst
   (1.45 and 1.30 points a match over 30,000 matches of random setups on both sides). */
const backThree = y => [slot('CB', 18, y), slot('CB', 16, 50), slot('CB', 18, 100 - y)];
const TWO_UP = [slot('ST', 72, 38), slot('ST', 72, 62)];

export const TACTICS = {
  /* The shape. What a formation is strong at follows from its slots alone (sectors.js: every slot adds its
     player to the midfield, to the attack and to the defence of its own lane), so no formation has numbers of its
     own: 4-4-2 puts two forwards against the centre-backs, 4-3-3 and 3-5-2 win the midfield (3-5-2 with wingers
     for wing-backs, so it is thin behind them), 5-3-2 packs the defence, and 4-2-3-1 screens it with two holders. */
  formation: {
    f442: {
      label: '4-4-2',
      slots: [
        GK,
        ...BACK_FOUR,
        slot('CM', 44, 38),
        slot('CM', 44, 62),
        slot('W', 52, 12),
        slot('W', 52, 88),
        ...TWO_UP,
      ],
    },
    f433: {
      label: '4-3-3',
      slots: [
        ...[GK, ...BACK_FOUR, slot('DM', 36, 50), slot('CM', 48, 32), slot('CM', 48, 68)],
        ...[slot('W', 68, 12), slot('W', 68, 88), slot('ST', 76, 50)],
      ],
    },
    f352: {
      label: '3-5-2',
      slots: [
        ...[GK, ...backThree(24), slot('DM', 36, 50), slot('CM', 48, 34), slot('CM', 48, 66)],
        ...[slot('W', 46, 8), slot('W', 46, 92), ...TWO_UP],
      ],
    },
    f4231: {
      label: '4-2-3-1',
      slots: [
        ...[GK, ...BACK_FOUR, slot('DM', 34, 38), slot('DM', 34, 62)],
        ...[slot('AM', 58, 50), slot('W', 60, 12), slot('W', 60, 88), slot('ST', 76, 50)],
      ],
    },
    f532: {
      label: '5-3-2',
      slots: [
        ...[GK, ...backThree(29), slot('FB', 26, 8), slot('FB', 26, 92)],
        ...[slot('CM', 42, 50), slot('CM', 46, 28), slot('CM', 46, 72), ...TWO_UP],
      ],
    },
  },
  /* Pressing: how hard the team chases the ball in the opponent's half. `ownHalf` is added to the success of every
     move the opponent makes in its own half (so a high press wins the ball there, a pass away from goal), `behind`
     to its moves once it is past halfway (the space a press leaves), `shot` to its shots, and `drain` multiplies
     how fast the pressing team tires.
     Measured against the AI over 3,000 matches a setting, equal teams, in goals the shots were worth a match:
     with the numbers before (high −0.06, 0.05, 0.12, 1.2; low 0.03, −0.03, −0.05, 0.9) pressing less was simply
     better (low +0.13 on the default, high −0.06). Now a high press makes both teams score a quarter of a goal
     more. From the 55th minute that is worth 0.04 points a match to a team behind and nothing to one ahead; from
     the kick-off it empties the legs (energy 43 at the end for 63) and costs 0.08 a match, 0.02 a squad with 20
     more stamina and 0.14 one with 20 less. A low press makes both score 0.13 less and saves the legs (70): +0.02. */
  pressing: {
    low: { ownHalf: 0.035, behind: -0.027, shot: -0.04, drain: 0.9 },
    mid: { ownHalf: 0, behind: 0, shot: 0, drain: 1 },
    high: { ownHalf: -0.07, behind: 0.05, shot: 0.085, drain: 1.35 },
  },
  /* The defensive line. `mid` multiplies the team's own midfield (a high line squeezes the pitch), `att` its attack
     (a deep block has fewer men forward when it wins the ball, so sitting in costs goals as well as saving them),
     `box` is added to the opponent's moves into the last sixth of the pitch, `offside` multiplies the share of its
     failed balls over the top that are flagged, `behind` is the shot bonus when one gets through, and `shot` goes
     on every other shot the opponent takes (a deep line puts bodies in the way). (High was offside 1.8, behind
     0.24: it lost 0.04 points a match to a normal line in every situation measured; now both ends are within
     0.03 of it.) */
  line: {
    low: { mid: 0.95, att: 0.92, box: -0.04, offside: 0.5, behind: 0.04, shot: -0.08 },
    mid: { mid: 1, att: 1, box: 0, offside: 1, behind: 0.1, shot: 0 },
    high: { mid: 1.05, att: 1, box: 0.015, offside: 2, behind: 0.22, shot: 0 },
  },
  /* Tempo: the seconds one of the team's attacks takes (so how many attacks a match has), how far forward each
     pass looks (`forward`, in zones), what the hurry does to a pass (`pass`) and to the legs (`drain`).
     `pass` was +0.03 slow and −0.025 fast: against the AI both beat a normal tempo, fast by 0.27 goals of
     difference a match (the best single choice there was) and slow by 0.20. At +0.015 and −0.048 each is within
     0.03 of normal over 3,000 matches: fast makes both teams score a fifth of a goal more (for a team that needs
     one), slow a fifth less (for a team that is ahead, or the weaker one: 10 points worse, slow is worth +0.03
     points a match and 10 points better it costs 0.13). */
  tempo: {
    slow: { seconds: [38, 58], forward: -0.15, pass: 0.015, drain: 0.94 },
    normal: { seconds: [29, 47], forward: 0, pass: 0, drain: 1 },
    fast: { seconds: [22, 38], forward: 0.4, pass: -0.048, drain: 1.1 },
  },
  /* Width: which lane the attacks go down (`lanes` multiplies each lane's share), what it does to the defence it
     attacks in open play (`stretch` multiplies the middle of that defence: spread wide, the attack pulls it apart;
     narrow, it lets the defence pack the middle, cast.js castOf), and what the shape gives up at the back when the
     ball is lost (`defWing`, `defCenter` multiply those sectors). A wing attack makes fewer shots than one through
     the middle, so without the stretch wide would only lose and narrow only win. */
  width: {
    narrow: { lanes: { left: 0.65, center: 1.5, right: 0.65 }, defWing: 0.94, defCenter: 1.01, stretch: 1.1 },
    balanced: { lanes: { left: 1, center: 1, right: 1 }, defWing: 1, defCenter: 1, stretch: 1 },
    wide: { lanes: { left: 1.4, center: 0.55, right: 1.4 }, defWing: 1.03, defCenter: 0.99, stretch: 0.9 },
  },
  /* Sideline tweaks: shouted from the touchline, any number at once, on top of everything above. `att`, `mid` and
     `def` multiply the team's sectors; `lanes`, `forward`, `drain` and `stretch` as above; `shoot` is added to the
     chance of shooting from outside the box; `seconds` multiplies the time the team's attacks take; `win` is added
     to the opponent's moves (negative: more tackles won), `foul` and `card` multiply the fouls the team gives away
     and the cards they bring. (Sit deeper gave up 0.9 of the attack: it cost 0.05 goals of difference more than
     it saved; at 0.93 it is 0.04. Hard tackling won 0.015: worth 0.07 goals a match for nothing but cards that
     cost little inside one match; at 0.012 it is worth 0.02, for nine more fouls and two more cards a match.
     Wings stretched 0.9, the same as playing wide on top of it.) */
  tweaks: {
    pushForward: { att: 1.1, def: 0.9, drain: 1.04 },
    sitDeeper: { att: 0.93, mid: 0.97, def: 1.1 },
    wings: { lanes: { left: 1.7, center: 0.4, right: 1.7 }, stretch: 0.93 },
    shootOnSight: { shoot: 0.12 },
    timeWasting: { seconds: 1.3 },
    hardTackling: { win: -0.012, foul: 2, card: 1.4 },
  },
  /* Who makes the substitutions: `auto` lets the staff bring on fresh legs for tired ones at stoppages. */
  subs: { auto: {}, manual: {} },
};

export const DEFAULT_TACTICS = {
  formation: 'f442',
  pressing: 'mid',
  line: 'mid',
  tempo: 'normal',
  width: 'balanced',
  subs: 'auto',
  tweaks: [],
};

/* What a team without a coach does as the match goes on (ai.js): the first row that applies. `from` is the match
   minute it starts at, `lead` the goals the team is ahead by ([least, most]). */
export const AI_PLAN = [
  { from: 70, lead: [-9, -1], pressing: 'high', tempo: 'fast', tweaks: ['pushForward'] }, // chasing the game
  { from: 55, lead: [-9, -2], pressing: 'high', tempo: 'fast', tweaks: ['pushForward'] }, // two down: earlier
  { from: 68, lead: [1, 1], pressing: 'mid', tempo: 'slow', tweaks: ['sitDeeper', 'timeWasting'] }, // seeing it out
  { from: 60, lead: [2, 9], pressing: 'low', tempo: 'slow', tweaks: ['sitDeeper'] }, // comfortable
];
