// The decisions made before a snap: the tempo, the play, the defensive call, what to do on fourth down, the try,
// timeouts, kneel-downs and onside kicks. A coach's tactics (m.tactics[side]) set the plan; the situation (down,
// distance, field position, score, clock) adjusts it the same way for both teams.
import { random } from '../../engine.js';
import { RULES, other } from './rules.js';
import { TACTICS, SITUATION, DEFENSE_AUTO } from './tactics.js';
import { fgChance } from './kicks.js';

/* When the clock starts to matter (seconds left in the period). */
export const CLOCK = {
  hurryTrailing: 300, // behind in the fourth quarter
  hurryTwoScores: 480, // behind by nine or more
  hurryTied: 120,
  hurryHalf: 120, // the two-minute drill before half-time, once past the own 25
  hurryHalfFrom: 25,
  milk: 360, // ahead in the fourth quarter
  desperate: 180, // nine or more behind: throw almost every down
  twoScores: 9,
  defenseTimeout: 150, // behind on defence: stop the clock to get the ball back
  offenseTimeout: 90,
  halfTimeout: 45,
  mustGo: 150, // behind: no more punts
  lastPlay: 12, // one snap left in a half
  lastKick: 40, // tied or three behind: take the field goal while there is time
  protect: 150, // ahead on defence: give up the short gain, take away the long one
  protectHalf: 30,
  onside: 180, // two scores behind: kick it short from here on
  lastSnap: 8, // time for one more snap
  kneel: 2, // a kneel-down takes two seconds, then the play clock runs
  kneelHalf: 35, // at the end of the first half, level or ahead, a team in its own 35 or deeper takes a knee
};
/* Going for it on fourth down, by yards to go (after the fourth-down models built on NFL play-by-play, nflfastR
   and nfl4th, MIT licence): the share of the time a balanced coach goes past his own 40. School teams go more
   often where a punt gains little and the kick is out of range (NO_PUNT). */
export const GO_BY_TO_GO = { 1: 0.75, 2: 0.5, 3: 0.35, 4: 0.2, 5: 0.05, 6: 0.01, 7: 0.01 };
export const NO_PUNT = {
  from: 63,
  short: [3, 0.8],
  medium: [6, 0.5],
  long: [10, 0.25],
  any: 0.08,
  never: { from: 65, toGo: 2 }, // 4th and 2 or less inside the opponent's 35: a punt gains next to nothing
};
const MUST_SCORE_KICK = 0.35; // behind late: a field goal this likely is taken when it helps, else they go for it
const TWO_POINT_LEADS = [-2, -5, -10, 1, 5, 12]; // the lead after a touchdown that asks for two, late in the game
/* From the third overtime, go for the win. weakKick: a kicker whose PAT is under 70% is no kicker (kicking about 25,
   45 under par: the average school kicker makes 92%, the weakest school kicker the engine makes about 75%, the weakest
   man it can field 57%), and the staff go for two (TWO_POINT.base 0.42 is worth 0.84 points). */
const TWO_POINT_FROM = { period: 4, weakKick: 0.7, overtimeWin: 3 };
const GOAL = 5,
  RED_ZONE = 15,
  BACKED_UP = 5;

export function situation(m) {
  const off = m.ball.side,
    def = other(off),
    { period, sec } = m.clock;
  return { off, def, period, sec, lead: m.score[off] - m.score[def], ...m.ball, ot: !!m.ot };
}

/** The tempo the offence plays at: 'hurry', 'normal' or 'milk'. */
export function tempoOf(m) {
  const s = situation(m),
    set = m.tactics[s.off].tempo;
  if (wantsKneel(m)) return 'milk'; // taking a knee: the point is to let the clock run
  if (set !== 'auto') return set;
  if (s.ot) return 'normal';
  if (s.period === 4) {
    if (s.lead < 0 && s.sec <= CLOCK.hurryTrailing) return 'hurry';
    if (s.lead <= -CLOCK.twoScores && s.sec <= CLOCK.hurryTwoScores) return 'hurry';
    if (s.lead === 0 && s.sec <= CLOCK.hurryTied) return 'hurry';
    if (s.lead > 0 && s.sec <= CLOCK.milk) return 'milk';
  }
  if (s.period === 2 && s.sec <= CLOCK.hurryHalf && s.yardLine >= CLOCK.hurryHalfFrom) return 'hurry';
  return 'normal';
}

function pick(m, shares) {
  let total = 0;
  for (const key in shares) total += shares[key];
  let roll = random(m) * total,
    last;
  for (const key in shares) {
    if (shares[key] <= 0) continue;
    last = key;
    if ((roll -= shares[key]) < 0) return key;
  }
  return last;
}
function scale(shares, by) {
  for (const key in shares) shares[key] *= by[key];
}

/** The play family for this snap: the plan's mix, adjusted by the situation; a play the coach called goes first. */
export function offenseCall(m, tempo) {
  const s = situation(m),
    tactics = m.tactics[s.off];
  if (tactics.call) {
    const called = tactics.call;
    tactics.call = null;
    return called;
  }
  const shares = { ...TACTICS.offense[tactics.offense].mix },
    toGoal = 100 - s.yardLine;
  if (s.down >= 3 && s.toGo >= 7) scale(shares, SITUATION.long);
  if (s.down >= 3 && s.toGo <= 2) scale(shares, SITUATION.short);
  if (s.down === 2 && s.toGo >= 8) scale(shares, SITUATION.secondLong);
  if (toGoal <= GOAL) scale(shares, SITUATION.goal);
  else if (toGoal <= RED_ZONE) scale(shares, SITUATION.redZone);
  if (s.yardLine <= BACKED_UP) scale(shares, SITUATION.backedUp);
  if (tempo === 'hurry') scale(shares, SITUATION.hurry);
  if (tempo === 'milk') scale(shares, SITUATION.milk);
  if (s.period === 4 && s.lead <= -CLOCK.twoScores && s.sec <= CLOCK.desperate)
    scale(shares, SITUATION.desperate);
  return pick(m, shares);
}

/** The defensive call: the coach's, or on `auto` one read from the situation. */
export function defenseCall(m) {
  const s = situation(m),
    set = m.tactics[s.def].defense;
  if (set !== 'auto') return set;
  const shares = { ...DEFENSE_AUTO.mix },
    ahead = -s.lead;
  if (s.down >= 3 && s.toGo >= 7) scale(shares, DEFENSE_AUTO.long);
  if (s.down >= 3 && s.toGo <= 2) scale(shares, DEFENSE_AUTO.short);
  if (100 - s.yardLine <= GOAL) scale(shares, DEFENSE_AUTO.goal);
  else if (
    (s.period === 4 && ahead > 0 && s.sec <= CLOCK.protect) ||
    (s.period === 2 && s.sec <= CLOCK.protectHalf && s.yardLine < 60)
  )
    scale(shares, DEFENSE_AUTO.protect);
  return pick(m, shares);
}

/* The coach's own fourth-down calls (engine.js decideFourth), kept by side in m.decided until played. */
export const FOURTH_CALLS = Object.freeze(['go', 'punt', 'fg']);
export function withoutCall(decided, side) {
  const rest = { ...decided };
  delete rest[side];
  return rest;
}
/* A call the save holds that is not one of the three (a damaged save) is no call. */
export function decidedFourth(m, side) {
  const call = m.decided?.[side];
  return FOURTH_CALLS.includes(call) ? call : null;
}

function overtimeFourth(m, s, kick) {
  const second = m.ot.turn === 1;
  if (second && s.lead < -RULES.points.fg) return 'go'; // a field goal is not enough
  if (second && s.lead === 0) return kick >= 0.25 ? 'fg' : 'go'; // a field goal wins it
  return kick >= 0.3 || s.toGo > 3 ? 'fg' : 'go';
}
/** Fourth down: 'go', 'punt' or 'fg', by the coach's policy and the state of the game. */
export function fourthCall(m) {
  const s = situation(m),
    decided = decidedFourth(m, s.off),
    policy = TACTICS.fourth[m.tactics[s.off].fourth],
    kick = fgChance(m, s.off, s.yardLine).p,
    fgHelps = s.lead >= -RULES.points.fg;
  // the coach's own call for this fourth down (engine.js decideFourth) is played as called, and no dice are rolled
  if (decided) {
    m.decided = withoutCall(m.decided, s.off);
    return decided;
  }
  if (s.ot) return overtimeFourth(m, s, kick);
  if (s.period === 4 && s.lead < 0) {
    // behind with the clock running down: no more punts once time is short, two scores are needed, or the ball is
    // past midfield in the last five minutes (a punt from there gives the ball back for almost nothing)
    const late = s.sec <= CLOCK.hurryTrailing && (s.lead <= -CLOCK.twoScores || s.yardLine > 50);
    if (s.sec <= CLOCK.mustGo || late) return fgHelps && kick >= MUST_SCORE_KICK ? 'fg' : 'go';
  }
  if (s.period === 4 && s.lead <= 0 && fgHelps && s.sec <= CLOCK.lastKick && kick >= 0.12) return 'fg';
  if (s.period === 2 && s.sec <= CLOCK.lastPlay) return kick >= 0.2 ? 'fg' : s.yardLine >= 45 ? 'go' : 'punt';
  let go = s.yardLine >= policy.from ? (GO_BY_TO_GO[s.toGo] ?? 0) * policy.go : 0;
  if (s.yardLine >= NO_PUNT.from && kick < policy.fg) {
    const [, share] = [NO_PUNT.short, NO_PUNT.medium, NO_PUNT.long].find(([yards]) => s.toGo <= yards) ?? [
      0,
      NO_PUNT.any,
    ];
    go = Math.max(go, share * policy.noPunt);
  }
  if (random(m) < Math.min(go, 0.97)) return 'go';
  if (kick >= policy.fg) return 'fg';
  return s.yardLine >= NO_PUNT.never.from && s.toGo <= NO_PUNT.never.toGo ? 'go' : 'punt';
}

/** After a touchdown by `side`: 'kick' or 'two'. */
export function tryCall(m, side) {
  const set = m.tactics[side].try;
  if (set !== 'auto') return set;
  const lead = m.score[side] - m.score[other(side)];
  if (m.ot?.turn === 1 && (lead === -2 || (lead === -1 && m.ot.n >= TWO_POINT_FROM.overtimeWin)))
    return 'two';
  if (m.clock.period >= TWO_POINT_FROM.period && !m.ot && TWO_POINT_LEADS.includes(lead)) return 'two';
  return fgChance(m, side, RULES.tryLine).p < TWO_POINT_FROM.weakKick ? 'two' : 'kick';
}

const mayCall = (m, side) => m.timeouts[side] > 0 && m.tactics[side].timeouts === 'auto';
/** The side that stops a running clock with a timeout before this snap, or null. */
export function wantsTimeout(m) {
  if (m.ot || !m.clock.running) return null;
  const s = situation(m);
  if (s.period === 4 && s.lead > 0 && s.lead <= 16 && s.sec <= CLOCK.defenseTimeout && mayCall(m, s.def))
    return s.def;
  if (!mayCall(m, s.off)) return null;
  if (s.period === 4 && s.lead <= 0 && s.lead >= -16 && s.sec <= CLOCK.offenseTimeout) return s.off;
  if (s.period === 2 && s.sec <= CLOCK.halfTimeout && s.yardLine >= 40) return s.off;
  return null;
}

/* The offence took a knee on its last snap of this period (a timeout between kneel-downs does not count). */
function kneeling(m, s) {
  const last = m.events.findLast(e => e.kind !== 'timeout');
  return last?.kind === 'kneel' && last.side === s.off && last.clock.period === s.period;
}
/** Ahead late in the game, or level or ahead deep in the own end as the first half ends, with fewer seconds left
    than kneel-downs can burn (the other team cannot get the ball back): take a knee. Each run-off between kneels
    is budgeted at the least a kneeling offence lets run (the milk tempo's), and every timeout the defence holds
    stops one. Once a team has knelt it keeps kneeling: the plan was made with all of that counted. */
export function wantsKneel(m) {
  const s = situation(m),
    kneels = RULES.downs - s.down,
    game = s.period === 4 && s.lead > 0,
    half = s.period === 2 && s.lead >= 0 && s.yardLine <= CLOCK.kneelHalf;
  if (s.ot || !(game || half) || kneels <= 0) return false;
  if (kneeling(m, s)) return true;
  const runoffs = Math.max(0, kneels - m.timeouts[s.def]);
  return s.sec <= kneels * CLOCK.kneel + runoffs * TACTICS.tempo.milk.runoff[0];
}

/** Behind late in the fourth quarter: kick it short and try to get it back, when a deep kick would let the
    other team run the clock out, or when two scores are needed. */
export function wantsOnside(m, side) {
  const lead = m.score[side] - m.score[other(side)],
    { period, sec } = m.clock;
  if (period !== 4 || lead >= 0 || lead < -16) return false;
  const canBurn = (RULES.downs - 1 - m.timeouts[side]) * RULES.playClock + 3 * CLOCK.kneel;
  return sec <= canBurn || (lead <= -CLOCK.twoScores && sec <= CLOCK.onside);
}

/** The last seconds of a half with a field goal in reach: kick it now, whatever the down. */
export function wantsLastKick(m) {
  const s = situation(m);
  if (s.ot || s.sec > CLOCK.lastSnap) return false;
  const matters = s.period === 2 || (s.period === 4 && s.lead <= 0 && s.lead >= -RULES.points.fg);
  return matters && fgChance(m, s.off, s.yardLine).p >= 0.2;
}
