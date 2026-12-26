// The coach's decisions during a live football game: when one is asked for, what each choice is worth, and making it.
// Pure: no DOM, no clock of the machine, and asking changes nothing in the match.
//
//   decisionAt(m, side)            the decision the coach of `side` has before the next snap, or null:
//                                  { kind: 'fourth' | 'try' | 'defense', key } (key tells one asking from the next)
//   fourthOptions(m, side)         Go / Punt / Field goal: each one's win probability, the go boost, the recommendation
//   tryOptions(m, side)            Kick / Go for two after a touchdown, the same way
//   defenseOptions(m, side)        the defensive calls, each with the numbers it changes (the engine's TACTICS)
//   applyChoice(m, side, d, id)    makes the choice in the match; returns what to call after the next snap
//
// Win probability is the engine's own (stats.js winProb: the lead, the time left and the ball's place through the
// normal curve), never a second model. A fourth-down choice is weighed the way nfl4th weighs one: the snap is played
// SAMPLES times from a copy of the match with seeds of its own, and the choice is worth the average win probability
// those snaps leave (once settled: see settle). The "go boost" is going for it minus the better kick, in percentage
// points. A try takes no time and has two outcomes, so it is weighed exactly: p x WP(made) + (1 - p) x WP(missed),
// with the kicker's own chance (kicks.js fgChance) and the two-point play's (the average chance the engine rolls
// against); a try that is the game's last play is worth its result, and one in the first overtime series what the
// other team's series makes of it (afterTry).
import {
  step,
  winProb,
  setTactic,
  decideFourth,
  decidedFourth,
  FOURTH_CALLS,
  RULES,
  TACTICS,
} from '../engine.js';
import { fgChance } from '../kicks.js';
import { fgBase, fgDistance, other } from '../rules.js';
import { scramble } from '../seed.js';

export const SAMPLES = 200; // snaps played per fourth-down choice
export const TRY_SAMPLES = 48; // two-point plays looked at for their chance (a run or a pass, to one of five men)
export const SERIES_SAMPLES = 100; // the other team's overtime series, played out after a first-series try
export const STAFF = 'staff'; // "let the staff decide": the team's own policy
export const FG_RANGE = 0.05; // a field goal made less often than this, by an average kicker or this one, is not offered
export const TOSS_UP = 0.01; // going for it (or for two) within a point of win probability of the kick is a toss-up
// ...but only while the better call leaves either side a fair share of the game: a point of 95% is a fifth of the
// chance of losing, so the gap allowed is never more than this share of what the better call still leaves open
export const TOSS_UP_SHARE = 0.1;
// Events stepped to reach the snap: before it may come one timeout (it stops the clock, so no second one follows) or
// the end of a quarter (a new quarter starts with the clock stopped), never both; the rest is a margin.
const MAX_LOOKAHEAD = 4;
const SEED_STEP = 0x9e3779b9;
const TRY_CALLS = ['kick', 'two'];
const DEFENSE_EFFECTS = [
  ['sack', fx => ({ pp: fx.sack * 100 })],
  ['runBreak', fx => ({ pp: fx.runBreak * 100 })],
  ['shortPass', fx => ({ pp: fx.comp.shortPass * 100 })],
  ['deepPass', fx => ({ pp: fx.comp.deepPass * 100 })],
  ['bigPlay', fx => ({ times: fx.bigPlay })],
];

const tenth = n => Math.round(n * 10) / 10;
/** The home team's win probability as `side` sees it. */
export const forSide = (wpHome, side) => (side === 'home' ? wpHome : 1 - wpHome);
const scrimmagePlays = (m, drive) => m.events.some(e => e.drive === drive && e.down > 0);
const HALF = RULES.periods / 2;
// The clock has run out at the end of the half or of regulation: the whistle comes before any snap (engine.js step),
// so a call made now would never be played. (At 0:00 of the first or third quarter the snap comes after the break.)
const noSnapLeft = m =>
  !m.ot && m.clock.sec <= 0 && (m.clock.period === HALF || m.clock.period >= RULES.periods);

/** The decision `side`'s coach has before the next snap, or null. */
export function decisionAt(m, side) {
  if (m.over || !m.ball) return null;
  if (m.phase === 'try')
    return m.ball.side === side ? { kind: 'try', key: `try:${m.drive}:${m.events.length}` } : null;
  if (m.phase !== 'scrimmage' || noSnapLeft(m)) return null;
  const d = scrimmageDecision(m, side);
  return d && !runsOut(m) ? d : null;
}
function scrimmageDecision(m, side) {
  if (m.ball.side === side)
    return m.ball.down === RULES.downs
      ? { kind: 'fourth', key: `fourth:${m.drive}:${m.stats.team[side].plays}` }
      : null;
  // the opponent's ball: a call for the drive, asked before its first snap
  return m.ball.down > 1 || scrimmagePlays(m, m.drive)
    ? null
    : { kind: 'defense', key: `defense:${m.drive}`, drive: m.drive };
}

// A copy of the match to play ahead in: without its events (a snap reads none of them), with a seed of its own.
const withoutEvents = m => ({ ...m, events: [], lastKey: '' });
// The end of a quarter is a break, and the same drive snaps after it; the end of the half, of regulation or of the
// game means the snap never comes.
const ends = event => event.kind === 'period' && event.period !== 'quarter';
// The most seconds the run-off before a snap takes (the slowest tempo's).
const MOST_RUNOFF = Math.max(...Object.values(TACTICS.tempo).map(t => t.runoff?.[1] ?? 0));
// The clock runs and the run-off before the snap ends the half or regulation, so a call made now would never be
// played. The next event is the engine's own: it is stepped on a copy (the same seed draws the same run-off, and a
// timeout either side's staff would call first is in it), only when a run-off could reach 0:00.
function runsOut(m) {
  const { period, sec, running } = m.clock;
  if (m.ot || !running || sec > MOST_RUNOFF || (period !== HALF && period < RULES.periods)) return false;
  return ends(step(structuredClone(withoutEvents(m))));
}
const snapped = event => event.down > 0 || event.kind === 'pat' || event.kind === 'two';
function playAhead(base, seed, prepare) {
  const c = structuredClone(base);
  c.seed = seed;
  prepare(c);
  let event = null;
  for (let i = 0; i < MAX_LOOKAHEAD && !c.over; i++) {
    event = step(c);
    if (snapped(event) || ends(event)) break;
  }
  return { after: c, event };
}
const seedOf = (m, i) => scramble((m.seed + (i + 1) * SEED_STEP) >>> 0);
// After the snap, the match is brought to a state its win probability can be read at. The whistles that follow with no
// snap between are blown (the end of the half or of regulation: the ball's place is then worth nothing, and a game
// decided is 1 or 0). An overtime period is played out to its end: there the engine's win probability does not read
// the ball's place (stats.js fieldValue), and the second series ends the game. So are the last PLAY_OUT seconds of
// the half or of regulation, when the decision is asked in them: the engine values the ball's place as a whole
// possession, and a team pinned deep with twenty seconds left has no possession to make of it.
const MAX_SETTLE = 200; // an overtime period is two series of a few dozen events at most
export const PLAY_OUT = 120;
const late = m =>
  !m.ot && (m.clock.period === HALF || m.clock.period === RULES.periods) && m.clock.sec <= PLAY_OUT;
function settle(c, toWhistle = false) {
  const period = c.clock.period;
  toWhistle ||= !!c.ot;
  for (let i = 0; i < MAX_SETTLE && !c.over; i++) {
    const more = toWhistle ? c.clock.period === period : noSnapLeft(c) && c.phase !== 'try';
    if (!more) return;
    step(c);
  }
}

// One fourth-down choice played SAMPLES times: the average win probability it leaves, and how often it worked.
function weighFourth(m, side, id) {
  const base = withoutEvents(m),
    toWhistle = late(m);
  let wp = 0,
    worked = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const { after, event } = playAhead(base, seedOf(m, i), c => decideFourth(c, side, id));
    if (event && snapped(event)) settle(after, toWhistle);
    wp += forSide(winProb(after), side);
    if (event?.down === RULES.downs && event.firstDown) worked++; // the line to gain, or the goal line
  }
  return { wp: wp / SAMPLES, rate: worked / SAMPLES };
}

/**
 * Fourth down for `side`: { now, options: [{ id, available, reason?, wp?, rate?, p?, yards? }], goBoost, recommend,
 * tossUp, samples }. `now` is the win probability before the snap; `rate` (go) is how often the sampled snaps made
 * the line; `p` and `yards` (fg) are the kicker's chance and the kick's length; `reason` says why a choice is not
 * offered ('range', 'overtime'). `goBoost` is in percentage points of win probability, null with no kick to compare.
 */
export function fourthOptions(m, side) {
  const { yardLine } = m.ball,
    kick = fgChance(m, side, yardLine).p,
    // out of range by the kick's length (an average kicker's chance), whatever the kicker's own bonus adds to it
    long = fgBase(fgDistance(yardLine)) < FG_RANGE,
    refused = { punt: m.ot ? 'overtime' : null, fg: long || kick < FG_RANGE ? 'range' : null },
    options = FOURTH_CALLS.map(id => {
      const extra = id === 'fg' ? { p: kick, yards: fgDistance(yardLine) } : {};
      if (refused[id]) return { id, available: false, reason: refused[id], ...extra };
      const { wp, rate } = weighFourth(m, side, id);
      return { id, available: true, wp, ...(id === 'go' ? { rate } : {}), ...extra };
    });
  return { now: forSide(winProb(m), side), ...rank(options, 'go'), samples: SAMPLES };
}

/** The largest gap in win probability between two calls that is still a toss-up when the better one leaves `wp`: a
 *  point (TOSS_UP), or less near a sure result, a tenth (TOSS_UP_SHARE) of the chance it leaves to lose, or to win. */
export const tossUpGap = wp => Math.min(TOSS_UP, TOSS_UP_SHARE * Math.min(wp, 1 - wp));
// The recommendation among the choices on offer, and what the first one (`lead`) adds over the best of the others:
// the boost. A toss-up is a boost within tossUpGap either way, so it says the same as the boost it is read beside
// (two kicks within a point of each other, with going for it well behind, are not one).
function rank(options, lead) {
  const open = options.filter(o => o.available),
    best = open.reduce((a, o) => (o.wp > a.wp ? o : a)),
    first = open.find(o => o.id === lead),
    rest = open.filter(o => o.id !== lead),
    boost = first && rest.length ? first.wp - Math.max(...rest.map(o => o.wp)) : null;
  return {
    options,
    goBoost: boost === null ? null : boost * 100,
    recommend: best.id,
    tossUp: boost !== null && Math.abs(boost) < tossUpGap(best.wp),
  };
}

// The two-point play's chance: the average of what the engine rolls against over TRY_SAMPLES plays of it.
function twoPointChance(m, side) {
  const base = withoutEvents(m);
  let total = 0,
    n = 0;
  for (let i = 0; i < TRY_SAMPLES; i++) {
    const { event } = playAhead(base, seedOf(m, i), c => setTactic(c, side, 'try.two'));
    if (event?.kind !== 'two') continue;
    total += event.chance.p;
    n++;
  }
  return n ? total / n : 0;
}

// The win probability after a try worth `pts`. No snap follows the try in the second overtime series or at the end of
// regulation, so there it decides the game: won, lost, or level and on to another overtime period. After the first
// overtime series the other team's series is still to come, which the engine's win probability does not count: the
// period is played out (afterFirstSeries).
function afterTry(m, side, pts) {
  const score = { ...m.score, [side]: m.score[side] + pts },
    lead = score[side] - score[other(side)],
    last = m.ot ? m.ot.turn === 1 : m.clock.period >= RULES.periods && m.clock.sec <= 0;
  if (m.ot && !last) return afterFirstSeries(m, side, score);
  if (last && lead !== 0) return lead > 0 ? 1 : 0;
  const next = last ? { ot: { ...m.ot, turn: 0, done: false } } : {}; // a new overtime period, from its first series
  return forSide(winProb({ ...m, phase: 'kickoff', score, ...next }), side);
}
// The try that ends the first overtime series, with `score` after it: the try is played on a seeded copy (the series
// ends and the other team's starts whatever it gives), the score is set to `score`, and the period is played to its
// end. The same seeds for every score, so two of them differ by the score alone.
function afterFirstSeries(m, side, score) {
  const base = withoutEvents(m);
  let wp = 0;
  for (let i = 0; i < SERIES_SAMPLES; i++) {
    const c = structuredClone(base);
    c.seed = seedOf(m, i);
    step(c);
    c.score = { ...score };
    settle(c, true);
    wp += forSide(winProb(c), side);
  }
  return wp / SERIES_SAMPLES;
}

/** The try after `side`'s touchdown: { now, options: [{ id, available, wp, p, points }], goBoost, recommend, tossUp }.
 *  `goBoost` is going for two minus the kick, in percentage points of win probability. */
export function tryOptions(m, side) {
  const after = pts => afterTry(m, side, pts),
    chance = { kick: fgChance(m, side, RULES.tryLine).p, two: twoPointChance(m, side) },
    points = { kick: RULES.points.pat, two: RULES.points.two },
    missed = after(0),
    options = TRY_CALLS.map(id => ({
      id,
      available: true,
      p: chance[id],
      points: points[id],
      wp: chance[id] * after(points[id]) + (1 - chance[id]) * missed,
    }));
  return { now: forSide(winProb(m), side), ...rank(options, 'two') };
}

/** The defensive calls for the opponent's drive: { current, options: [{ id, effects: [{ id, pp } | { id, times }] }] }.
 *  An effect is what the engine's table says the call changes; a call that changes nothing has none. */
export function defenseOptions(m, side) {
  const ids = [...Object.keys(TACTICS.defense).filter(id => id !== 'auto'), 'auto'];
  return {
    current: m.tactics[side].defense,
    options: ids.map(id => ({ id, effects: id === 'auto' ? [] : defenseEffects(TACTICS.defense[id]) })),
  };
}
function defenseEffects(fx) {
  return DEFENSE_EFFECTS.map(([id, read]) => ({ id, ...read(fx) }))
    .map(e => ('pp' in e ? { ...e, pp: tenth(e.pp) } : e))
    .filter(e => ('pp' in e ? e.pp !== 0 : e.times !== 1));
}

const NOTHING = () => {};
/**
 * Makes the coach's choice in the match. Returns a function to call once the next snap has been played: it puts back
 * what the choice set for that snap only (the standing try). STAFF leaves the decision to the team's own policy.
 */
export function applyChoice(m, side, decision, choice) {
  if (decision.kind === 'fourth') {
    if (choice !== STAFF && !FOURTH_CALLS.includes(choice))
      throw new Error(`football: unknown call "${choice}"`);
    decideFourth(m, side, choice === STAFF ? null : choice);
    return NOTHING;
  }
  if (decision.kind === 'try') {
    if (choice === STAFF) return NOTHING;
    if (!TRY_CALLS.includes(choice)) throw new Error(`football: unknown call "${choice}"`);
    const standing = m.tactics[side].try;
    setTactic(m, side, `try.${choice}`);
    return () => setTactic(m, side, `try.${standing}`);
  }
  if (decision.kind === 'defense') {
    if (choice !== STAFF) setTactic(m, side, `defense.${choice}`); // throws for a call the engine does not have
    return NOTHING;
  }
  throw new Error(`football: unknown decision "${decision.kind}"`);
}

/** A fourth-down call that was never played (the half ended first) must not wait for the next fourth down. */
export function clearStaleCall(m, side) {
  const waiting = m.phase === 'scrimmage' && m.ball?.side === side && m.ball.down === RULES.downs;
  if (!waiting && decidedFourth(m, side)) decideFourth(m, side, null);
}
export { other };
