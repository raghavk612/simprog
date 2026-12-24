// Every choice a coach has, each with the numbers it changes. Nothing else in the engine holds a tactic's numbers,
// so the interface can show exactly what a choice does. Chances are probabilities (0.04 = 4 percentage points);
// multipliers are plain factors.
//
// The shape of the numbers starts from the 2024 NFL season (57% of plays are dropbacks, 4.6 yards a carry, 65%
// completions, 2.2% of passes intercepted, 6.9% of dropbacks sacked) and is moved to the high-school game: about
// three runs in five, more rushing than passing touchdowns, half the passes complete at 6.3-6.8 yards an attempt,
// more interceptions and fumbles, and much weaker kicking. tests/football.realism.test.js holds it there.

/* A target of a pass: [offensive slot, share of the throws, the defensive slot that covers him]. Slots are the
   positions in players.js OFFENSE (1 RB, 2–4 WR, 5 TE) and DEFENSE (4–6 LB, 7–8 CB, 9–10 S). */
const SHORT = [
  [2, 0.26, 7],
  [3, 0.24, 8],
  [4, 0.18, 9],
  [5, 0.2, 4],
  [1, 0.12, 5],
];
const DEEP = [
  [2, 0.42, 7],
  [3, 0.33, 8],
  [4, 0.17, 9],
  [5, 0.08, 10],
];
const PLAY_ACTION = [
  [2, 0.32, 7],
  [3, 0.26, 8],
  [4, 0.14, 9],
  [5, 0.28, 10],
];
const SCREEN = [
  [1, 0.7, 5],
  [4, 0.3, 9],
];

export const TACTICS = {
  /* The game plan: the share of snaps each play family gets before the down, distance, field position, score and
     clock adjust it (SITUATION below). */
  offense: {
    balanced: {
      mix: {
        runInside: 0.41,
        runOutside: 0.27,
        shortPass: 0.14,
        deepPass: 0.05,
        playAction: 0.08,
        screen: 0.05,
      },
    },
    ground: {
      mix: {
        runInside: 0.47,
        runOutside: 0.29,
        shortPass: 0.09,
        deepPass: 0.04,
        playAction: 0.08,
        screen: 0.03,
      },
    },
    air: {
      mix: {
        runInside: 0.25,
        runOutside: 0.15,
        shortPass: 0.29,
        deepPass: 0.12,
        playAction: 0.09,
        screen: 0.1,
      },
    },
    vertical: {
      mix: {
        runInside: 0.31,
        runOutside: 0.19,
        shortPass: 0.13,
        deepPass: 0.18,
        playAction: 0.14,
        screen: 0.05,
      },
    },
  },
  /* The play families. A run: `base` is the chance it breaks the line (3 yards or more, then `mean` more on
     average); `big` the chance a broken run goes long; `stuff` shifts a stopped run. A pass: `base` is the
     completion chance, `air` the yards the ball travels, `yac` the average after the catch, `sack` and `int` the
     chance of each (int: of an incompletion). `oob` is the chance the play ends out of bounds (the clock stops). */
  plays: {
    runInside: { type: 'run', base: 0.61, mean: 4.4, big: 0.08, stuff: 0, fumble: 0.011, oob: 0.03 },
    runOutside: { type: 'run', base: 0.55, mean: 5.2, big: 0.135, stuff: -1, fumble: 0.012, oob: 0.2 },
    shortPass: {
      type: 'pass',
      base: 0.6,
      air: [2, 8],
      yac: 4.5,
      big: 0.06,
      sack: 0.055,
      int: 0.07,
      fumble: 0.007,
      oob: 0.16,
      targets: SHORT,
    },
    deepPass: {
      type: 'pass',
      base: 0.3,
      air: [16, 34],
      yac: 6,
      big: 0.12,
      sack: 0.085,
      int: 0.11,
      fumble: 0.005,
      oob: 0.14,
      targets: DEEP,
    },
    playAction: {
      type: 'pass',
      base: 0.48,
      air: [8, 18],
      yac: 5,
      big: 0.09,
      sack: 0.075,
      int: 0.085,
      fumble: 0.006,
      oob: 0.12,
      targets: PLAY_ACTION,
    },
    screen: {
      type: 'pass',
      base: 0.7,
      air: [-4, 1],
      yac: 7,
      big: 0.09,
      sack: 0.025,
      int: 0.04,
      fumble: 0.008,
      oob: 0.1,
      targets: SCREEN,
    },
  },
  /* The defensive call. `sack` is added to the chance of a sack, `runBreak` to the chance a run breaks the line,
     `comp` to the completion chance of each kind of pass; `bigPlay` multiplies the chance of a long gain, `yac` the
     yards after a catch and `int` the chance an incompletion is intercepted. `auto` lets the defence read the
     situation (calls.js) and is what an opponent uses. */
  defense: {
    auto: {},
    base: {
      sack: 0,
      runBreak: 0,
      comp: { shortPass: 0, deepPass: 0, playAction: 0, screen: 0 },
      bigPlay: 1,
      yac: 1,
      int: 1,
    },
    blitz: {
      sack: 0.045,
      runBreak: -0.04,
      comp: { shortPass: -0.04, deepPass: -0.03, playAction: -0.04, screen: 0.07 },
      bigPlay: 1.8,
      yac: 1.15,
      int: 1,
    },
    zone: {
      sack: -0.015,
      runBreak: 0.035,
      comp: { shortPass: 0.06, deepPass: -0.06, playAction: -0.02, screen: -0.02 },
      bigPlay: 0.75,
      yac: 0.92,
      int: 1.15,
    },
    prevent: {
      sack: -0.03,
      runBreak: 0.1,
      comp: { shortPass: 0.12, deepPass: -0.15, playAction: -0.04, screen: 0.06 },
      bigPlay: 0.35,
      yac: 1.2,
      int: 1.1,
    },
  },
  /* Fourth down. `go` scales the chance of going for it (GO_BY_TO_GO in calls.js), `from` is the yard line (from
     the team's own goal) past which it is considered at all, `fg` the make chance a field goal needs to be tried
     (professional coaches want about 0.70; a school team that waited for that would hardly ever kick),
     and `noPunt` scales how readily the team goes for it where a punt gains little and a kick is too long. */
  fourth: {
    conservative: { go: 0.4, from: 45, fg: 0.42, noPunt: 0.6 },
    balanced: { go: 1, from: 40, fg: 0.5, noPunt: 1 },
    aggressive: { go: 1.9, from: 30, fg: 0.6, noPunt: 1.3 },
  },
  /* Tempo: the seconds that run off between plays while the clock runs (the play clock allows 40, NFHS 3-6-1),
     and what the hurry costs in energy. `auto` hurries when trailing late or before the half and slows down to
     protect a late lead. A hurrying offence also `hustle`s when the clock is about to run out: it needs `least`
     seconds to line up and snaps with `spare` seconds left, so a team that wants one more play gets it whenever
     there is the time to line up for it. */
  tempo: {
    auto: {},
    hurry: { runoff: [9, 14], hustle: { least: 5, spare: 2 }, drain: 1.3, oob: 2 },
    normal: { runoff: [24, 34], drain: 1, oob: 1 },
    milk: { runoff: [34, 38], drain: 1, oob: 0.4 },
  },
  /* After a touchdown: kick for 1, or run or pass from the 3 for 2. `auto` kicks unless the score late in the game
     asks for two, or the team has no kicker worth the name. */
  try: { auto: {}, kick: {}, two: {} },
  /* Who calls the team's timeouts: `auto` lets the staff use them to save time when trailing late. */
  timeouts: { auto: {}, manual: {} },
};

/* What the situation does to the plan: each family's share is multiplied by every row that applies. */
export const SITUATION = {
  long: { runInside: 0.15, runOutside: 0.15, shortPass: 1.3, deepPass: 1.4, playAction: 0.6, screen: 1.3 }, // 3rd or 4th and 7+
  short: { runInside: 2.2, runOutside: 1.2, shortPass: 0.8, deepPass: 0.4, playAction: 1.2, screen: 0.5 }, // 3rd or 4th and 1–2
  secondLong: { runInside: 0.8, runOutside: 0.8, shortPass: 1.2, deepPass: 1.2, playAction: 1, screen: 1.2 }, // 2nd and 8+
  goal: { runInside: 1.8, runOutside: 1, shortPass: 1, deepPass: 0, playAction: 1.2, screen: 0.5 }, // 5 yards or fewer to score
  redZone: { runInside: 1, runOutside: 1, shortPass: 1, deepPass: 0.3, playAction: 1, screen: 1 }, // inside the 15
  backedUp: { runInside: 1.5, runOutside: 1, shortPass: 1, deepPass: 0.6, playAction: 0.8, screen: 0.5 }, // inside the own 5
  hurry: { runInside: 0.25, runOutside: 0.35, shortPass: 1.4, deepPass: 1.5, playAction: 0.5, screen: 0.8 },
  desperate: { runInside: 0.03, runOutside: 0.03, shortPass: 1, deepPass: 1.3, playAction: 0.3, screen: 0.6 }, // 9+ down, 3:00 or less
  milk: { runInside: 3, runOutside: 2, shortPass: 0.4, deepPass: 0.15, playAction: 0.5, screen: 0.5 },
};
/* The same for a defence on `auto`: the shares of each call, and what the situation does to them. */
export const DEFENSE_AUTO = {
  mix: { base: 0.5, blitz: 0.18, zone: 0.3, prevent: 0.02 },
  long: { base: 0.6, blitz: 1.6, zone: 1.8, prevent: 1 },
  short: { base: 1.6, blitz: 1.4, zone: 0.5, prevent: 0 },
  goal: { base: 1.5, blitz: 1.3, zone: 0.7, prevent: 0 },
  protect: { base: 0.3, blitz: 0.2, zone: 1.2, prevent: 60 }, // a late lead, or the last seconds of the half
};

/* Near the goal line the defence has less field to cover: inside the 10 every chance is a little lower. */
export const GOAL_LINE = { within: 10, run: -0.06, pass: -0.09 };

export const DEFAULT_TACTICS = {
  offense: 'balanced',
  defense: 'base',
  fourth: 'balanced',
  tempo: 'auto',
  try: 'auto',
  timeouts: 'auto',
  call: null,
};
