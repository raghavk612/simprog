// What the results dialog and the live page's Stats panel read from a soccer match: the two teams head to head, the
// players' marks, the goals, and the whole report a finished match leaves. All from the one event record and the
// engine's own result. Pure.
//
//   boxScore(stats)          per side: the team's figures for the comparison rows, and its players by their marks
//   goalsOf(events, names)   the goals in order: minute, side, scorer, who set it up, how
//   resultsReport(m, side)   everything the results dialog shows, as plain data
import { RULES, result, momentum } from '../engine.js';
import { shotsOf, xgTimeline } from '../report.js';
import { kicksModel, possessionShares } from './model.js';
import { REGULATION_MIN, OVERTIME_MIN } from '../rules.js';

const SIDES = ['home', 'away'];
const num = n => n ?? 0;

/** The comparison's rows, in the dialog's order (`cards` is the cautions and the players sent off together). */
export const TEAM_ROWS = Object.freeze([
  'shots',
  'onTarget',
  'xg',
  'possession',
  'passing',
  'corners',
  'fouls',
  'offsides',
  'cards',
]);

/* A team's figures for the comparison rows. `possession` is its share in whole percent (boxScore: the two sum to
   100). */
function teamRow(line, share) {
  return {
    goals: num(line.goals),
    shots: line.shots,
    onTarget: line.onTarget,
    xg: Math.round(line.xg * 100) / 100,
    possession: share,
    passing: { made: line.passesMade, att: line.passes },
    corners: line.corners,
    fouls: line.fouls,
    offsides: line.offsides,
    cards: { yellow: line.yellow, red: line.red },
    saves: line.saves,
  };
}
const who = p => ({ name: p.name, number: p.number, pos: p.pos });
/* A team's players who got on the pitch, the best mark first (level: more goals, then by name, so it is stable). */
function ratingsOf(players, side) {
  return Object.entries(players)
    .filter(([, line]) => line.side === side && line.minutes > 0)
    .map(([id, line]) => ({
      id,
      ...who(line),
      minutes: line.minutes,
      goals: num(line.goals),
      assists: num(line.assists),
      shots: num(line.shots),
      saves: num(line.saves),
      yellow: num(line.yellow),
      red: num(line.red),
      rating: line.rating,
    }))
    .sort((a, b) => b.rating - a.rating || b.goals - a.goals || String(a.name).localeCompare(String(b.name)));
}

/** The box score from the engine's result(m).stats ({ team, players }): { home, away }, each { team, players }.
    Possession is in whole percent: the home share (one decimal in the result) rounded once and the away share the
    rest, so a 42.5–57.5 match reads 43–57, as the bug does, not 43–58. */
export function boxScore(stats) {
  const shares = possessionShares(stats.team.home.possession);
  return Object.fromEntries(
    SIDES.map(side => [
      side,
      {
        team: teamRow(stats.team[side], shares[side]),
        players: ratingsOf(stats.players, side),
      },
    ]),
  );
}

const GOAL_HOW = { penalty: 'penalty', freekick: 'freekick', corner: 'corner', counter: 'counter' };
/** The goals of the match in order: [{ n, minute, side, scorer, assist, how }]; names from the events' own words
    (`how`: 'penalty', 'freekick', 'corner', 'counter', 'header' or 'open'). */
export function goalsOf(events) {
  return events
    .filter(e => e.kind === 'goal')
    .map(e => ({
      n: e.n,
      minute: e.minute,
      side: e.side,
      scorer: e.text.params.name,
      assist: e.players.length > 1 ? (e.text.params.from ?? null) : null,
      how: GOAL_HOW[e.from] ?? (e.header ? 'header' : 'open'),
    }));
}

/** Everything the dialog shows, from a finished match: plain data, small enough to keep in the save. `abandoned` is
    { side, minute } for a match stopped with a side cut under seven (its score is then the forfeit's), else null. */
export function resultsReport(m, side) {
  const r = result(m),
    whistle = r.abandoned ? m.events.findLast(e => e.kind === 'period' && e.period === 'abandoned') : null,
    name = team => ({ name: team.name, short: team.short }),
    names = Object.fromEntries(
      SIDES.flatMap(s => m.teams[s].players.map(p => [p.id, { name: p.name, number: p.number }])),
    ),
    kicks = m.shootout ? kicksModel(m.events) : null;
  return {
    side,
    playoff: m.playoff,
    teams: { home: name(m.teams.home), away: name(m.teams.away) },
    score: { home: r.home, away: r.away },
    winner: r.winner,
    abandoned: whistle ? { side: r.abandoned, minute: whistle.minute } : null,
    overtime: r.overtime,
    shootout: kicks && {
      home: kicks.home,
      away: kicks.away,
      kicks: kicks.kicks.map(k => ({ ...k, name: names[k.id]?.name ?? '' })),
    },
    minutes: Math.max(
      REGULATION_MIN + (r.overtime ? OVERTIME_MIN : 0),
      r.overtime ? (m.events.at(-1)?.minute ?? 0) : 0,
    ),
    half: REGULATION_MIN / RULES.periods,
    regulation: REGULATION_MIN,
    box: boxScore(r.stats),
    goals: goalsOf(m.events),
    xg: xgTimeline(m.events),
    shots: shotsOf(m.events).map(shot => ({ ...shot, name: names[shot.id]?.name ?? '' })),
    momentum: momentum(m),
  };
}
