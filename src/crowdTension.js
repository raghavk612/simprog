// How loud the gym is: one number from 0 (a quiet gym) to 1 (everyone on their feet), read from the game as it is drawn
// (pure, no DOM), so the ambience (audio.js crowdGain), the fans' bounce (crowd.js bounceScale) and the play call's crowd
// lines all hear the same game. Like the score bug (gameClock.js drawnState), nothing here runs ahead of the play in the
// gym: `shown` is the possession being drawn ({ event, index, resolved, ftAhead }), and a basket that has not been drawn
// yet makes no noise, starts no run and is in no margin. Without `shown`, the match as it stands between possessions.
//
//   margin   a close game is louder, a 15-point game or more has nothing to shout about
//   time     the later, the louder, and the 4th quarter climbs fastest (overtime is all of it)
//   run      one side has scored 6 or more and the other none over the last 4 possessions (CROWD.window): the noise
//            jumps. A possession here is the engine's: one trip for each side (engine.js possession), so four is up to
//            eight plays.
//   stakes   the night's tags (src/stakes.js gameStakes): an elimination game or Juanita fill the gym before tip-off.
//            null (an old save, a replay) adds nothing.
import * as E from './engine.js';
import { drawnState, restState } from './gameClock.js';
import { fieldGoal } from './basketball.js';

export const CROWD = {
  base: 0.15, // the gym at tip-off of an ordinary night
  tension: 0.6, // a tied game at the final horn adds this
  closeSpan: 15, // a margin of this many points or more is no longer close
  run: 0.15, // a scoring run
  runMin: 6, // points unanswered...
  window: 4, // ...over this many possessions
  stakesMax: 0.2,
  stakes: { run: 0.12, rivalry: 0.08, clinch: 0.06, senior: 0.05, finale: 0.04, opener: 0.03 },
  finalMinute: 60, // seconds: the commentary's "final minute" (under 1:00 on the clock, not at it)
  closeFinish: 5, // points: a close game's final minute (two possessions at most)
};

const own = c => c?.source ?? c; // the play itself, not the gym's copy (basketball.js presentClip)
const clamp01 = x => Math.max(0, Math.min(1, x));

/* The plays drawn so far, oldest first: [{ n, team, points }]. Possessions before `shown.event` whole, then the plays
   of that one already resolved; a resolved play whose free throws are still to come counts its shot alone. */
export function drawnPlays(m, shown = {}) {
  const e = shown.event,
    upto = e ? e.number : Infinity,
    out = [];
  for (const ev of m?.events || []) {
    if (!(ev?.number <= upto)) continue;
    const plays = (ev.plays || []).map(own);
    let done = plays.length;
    if (e && ev.number === e.number)
      done = Math.min(2, Math.max(0, shown.index ?? 0) + (shown.resolved ? 1 : 0));
    plays.slice(0, done).forEach((p, i) => {
      const held = e && ev.number === e.number && shown.ftAhead && i === (shown.index ?? 0);
      out.push({
        n: ev.number,
        team: p?.team ?? (i === 0 ? 'home' : 'away'),
        points: held ? fieldGoal(p) : p?.points || 0,
      });
    });
  }
  return out;
}

/* The score as drawn: { home, away }. */
export function drawnScore(m, shown = {}) {
  const e = shown.event;
  if (!e) return { home: m?.home || 0, away: m?.away || 0 };
  // the score before possession e (its own stored score less its plays), then its plays as drawn
  const plays = (e.plays || []).map(own),
    score = {
      home: (e.home ?? 0) - (plays[0]?.points || 0),
      away: (e.visitor ?? 0) - (plays[1]?.points || 0),
    };
  for (const p of drawnPlays(m, shown)) if (p.n === e.number) score[p.team] += p.points;
  return score;
}

/* A scoring run as drawn: { team, points } when one side has CROWD.runMin or more and the other none over the last
   CROWD.window possessions, else null. `points` is the whole unanswered stretch, which may have started earlier
   (the commentary's "an 11–0 run"). */
export function scoringRun(m, shown = {}) {
  const plays = drawnPlays(m, shown);
  if (!plays.length) return null;
  const last = shown.event ? shown.event.number : (m?.possession ?? plays.at(-1).n),
    recent = plays.filter(p => p.n > last - CROWD.window),
    sum = { home: 0, away: 0 };
  for (const p of recent) sum[p.team] += p.points;
  const team =
    sum.home >= CROWD.runMin && !sum.away ? 'home' : sum.away >= CROWD.runMin && !sum.home ? 'away' : null;
  if (!team) return null;
  let points = 0;
  for (let i = plays.length - 1; i >= 0; i--) {
    if (plays[i].team !== team && plays[i].points) break;
    if (plays[i].team === team) points += plays[i].points;
  }
  return { team, points };
}

/* The clock as drawn: { period, sec }. */
export const drawnClock = (m, shown = {}) =>
  shown.event ? drawnState(m, shown.event, shown.index ?? 0, !!shown.resolved).clock : restState(m).clock;

/* How far the game is, as the crowd feels it: 0 at tip-off, 0.4 when the 4th quarter starts, 1 at its horn; overtime 1. */
export function lateness({ period, sec }) {
  const Q = E.RULES.quarter,
    left = Math.max(0, Math.min(Q, sec));
  if (period >= 5) return 1;
  if (period === 4) return 0.4 + 0.6 * (1 - left / Q);
  return (0.4 * ((Math.max(1, period) - 1) * Q + (Q - left))) / (3 * Q);
}

/* What the night adds before a ball is thrown (0..CROWD.stakesMax). */
export const stakesBoost = stakes =>
  Math.min(
    CROWD.stakesMax,
    (stakes?.tags || []).reduce((a, tag) => a + (CROWD.stakes[tag] || 0), 0),
  );

/* The crowd's level, 0..1. A blowout keeps the night's own buzz and a run's cheer small; a close finish fills it. */
export function crowdLevel(m, stakes, shown = {}) {
  if (!m) return CROWD.base;
  const { home, away } = drawnScore(m, shown),
    close = clamp01(1 - Math.abs(home - away) / CROWD.closeSpan),
    late = lateness(drawnClock(m, shown)),
    run = scoringRun(m, shown) ? 1 : 0;
  return clamp01(
    CROWD.base +
      stakesBoost(stakes) * (0.4 + 0.6 * close) +
      CROWD.tension * close * late +
      CROWD.run * run * (0.3 + 0.7 * close),
  );
}

/* What the play call adds about the crowd's game when the play just drawn makes it so: a list of { key, params }, the
   run first.
     run    the play extended a run to CROWD.runMin or more ("That's an 8–0 run for the Kangs.")
     final  the play took the clock of a close 4th quarter or overtime into its last minute
   Only for a resolved play (the basket is in the gym before it is talked about). `opp` names the visitors. */
export function crowdNotes(m, shown, opp = '') {
  const e = shown?.event,
    out = [];
  if (!m || !e || !shown.resolved) return out;
  const index = shown.index ?? 0,
    before = drawnState(m, e, index, false).clock,
    after = drawnState(m, e, index, true).clock,
    score = drawnScore(m, shown),
    margin = Math.abs(score.home - score.away);
  const run = scoringRun(m, shown),
    scored = drawnPlays(m, shown).at(-1);
  if (run && scored?.n === e.number && scored.team === run.team && scored.points > 0)
    out.push({
      key: `crowd.run${run.team === 'home' ? 'Us' : 'Them'}${an(run.points) ? 'An' : ''}`,
      params: { n: run.points, opp },
    });
  if (
    after.period >= 4 &&
    before.period === after.period &&
    before.sec >= CROWD.finalMinute &&
    after.sec < CROWD.finalMinute &&
    margin <= CROWD.closeFinish
  )
    out.push(
      margin
        ? { key: 'crowd.finalMinute', params: { n: margin } }
        : { key: 'crowd.finalMinuteTied', params: {} },
    );
  return out;
}
// English says "an 8–0 run", "an 11–0 run"; the other languages give both keys the same words.
const an = n => /^(8|11|18)$/.test(String(n)) || (n >= 80 && n < 90);
