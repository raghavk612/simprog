// What the results dialog and the live page's box score read from a football match: the drive summary, the
// win-probability line and the box score. All from the one event record and the engine's own stats. Pure.
//
//   driveSummary(events)        a row per drive: who, when, from where, plays, yards, time, how it ended, the score
//   wpSeries(m, side)           the game's win probability as `side` sees it, for the graph, with a mark per score
//   boxScore(stats)             per side: the passing, rushing, receiving and defensive leaders, and the team rows
import { segmentDrives } from '../../../ui/field2d/driveChart.js';
import { onField } from '../../../ui/field2d/path.js';
import { RULES } from '../rules.js';
import { kickoffWinProb } from '../stats.js';
import { toFieldEvents } from './fieldEvent.js';
import { forSide } from './decisions.js';

export const REGULATION = RULES.periods * RULES.periodSec;
export const OVERTIME_SPAN = REGULATION / 8; // the room overtime gets on the graph, however many periods it took
const SIDES = ['home', 'away'];
const LEADERS = { rushing: 2, receiving: 2, defense: 3 };
const NO_SCORE = Object.freeze({ home: 0, away: 0 });

/** Seconds of regulation played when the clock read `clock` (overtime is untimed: it stays at the end). */
export const elapsedOf = clock =>
  clock.period > RULES.periods
    ? REGULATION
    : (clock.period - 1) * RULES.periodSec + (RULES.periodSec - clock.sec);

// How a drive with no result of its own ended: the half, or the game.
function whistleAfter(events, n) {
  const next = events.find(e => e.n > n && e.kind === 'period' && e.period !== 'quarter');
  return next?.period === 'half' ? 'half' : 'end';
}

/**
 * The drives of a game, in order: [{ side, period, sec, from, plays, yards, time, result, points, score }]. `from` is
 * the yard line of the first snap from the side's own goal (null for a drive that never snapped: a kick returned all
 * the way); `time` is the game clock it used, in seconds; `result` is driveChart.js's ('td', 'fg', 'missed-fg',
 * 'punt', 'turnover', 'downs', 'safety', 'return-td') or 'half' / 'end' when the clock ended it; `points` is what
 * the drive's side scored on it and `score` the score after it. A kickoff the clock ended at once is left out.
 */
export function driveSummary(events) {
  const byN = new Map(events.map(e => [e.n, e])),
    drives = segmentDrives(toFieldEvents(events.filter(onField))),
    last = events.at(-1);
  let before = NO_SCORE;
  return drives.flatMap((drive, i) => {
    const plays = drive.bars.map(bar => byN.get(bar.n)),
      first = plays[0],
      end = plays.at(-1),
      nextStart = drives[i + 1] ? byN.get(drives[i + 1].bars[0].n).clock : last.clock,
      snap = plays.find(e => e.down > 0),
      score = end.score,
      row = {
        side: drive.side,
        period: first.clock.period,
        sec: first.clock.sec,
        from: snap ? snap.yardLine : null,
        plays: drive.plays,
        yards: drive.yards,
        time: Math.max(0, elapsedOf(nextStart) - elapsedOf(first.clock)),
        result: drive.result ?? whistleAfter(events, end.n),
        points: score[drive.side] - before[drive.side],
        score: { ...score },
      };
    before = score;
    return drive.plays || drive.result ? [row] : [];
  });
}

/**
 * The win probability through match `m` as `side` sees it: { points: [{ x, wp }], marks: [{ x, wp, side, pts }],
 * total, overtime }. x is in seconds of game played, 0 to `total` (regulation, plus OVERTIME_SPAN when the game went
 * to overtime, its untimed plays spread evenly across that); the first point is the chance at kickoff (the two teams'
 * strengths), and every other one is where the game stood once its play was over.
 */
export function wpSeries(m, side) {
  const { events } = m,
    extra = events.filter(e => e.clock.period > RULES.periods),
    overtime = extra.length > 0,
    total = REGULATION + (overtime ? OVERTIME_SPAN : 0),
    step = overtime ? OVERTIME_SPAN / extra.length : 0;
  let inOvertime = 0;
  const xAfter = (event, i) => {
    if (event.clock.period > RULES.periods) return REGULATION + ++inOvertime * step;
    const next = events[i + 1];
    return next ? elapsedOf(next.clock) : total;
  };
  const points = [{ x: 0, wp: forSide(kickoffWinProb(m), side) }],
    marks = [];
  events.forEach((event, i) => {
    const x = Math.max(points.at(-1).x, xAfter(event, i)),
      wp = forSide(event.wp, side);
    points.push({ x, wp });
    if (event.scored) marks.push({ x, wp, side: event.scored.side, pts: event.scored.pts });
  });
  return { points, marks, total, overtime };
}

// The first `count` of the lines that did the thing at all, the most of it first (a tie goes by name, so it is stable).
const top = (lines, did, most, count) =>
  lines
    .filter(line => did(line) > 0)
    .sort((a, b) => most(b) - most(a) || String(a.name).localeCompare(String(b.name)))
    .slice(0, count);
const num = n => n ?? 0;
const takeaways = p => num(p.defInt) + num(p.fumRec);
function leadersOf(lines) {
  return {
    passing: top(
      lines,
      p => num(p.att),
      p => num(p.att),
      1,
    ).map(p => ({
      ...who(p),
      cmp: num(p.cmp),
      att: num(p.att),
      yds: num(p.passYds),
      td: num(p.passTd),
      int: num(p.int),
    })),
    // the leading rusher whatever he gained, and others only for yards made (not a quarterback's kneel-downs)
    rushing: top(
      lines,
      p => num(p.rushAtt),
      p => num(p.rushYds),
      LEADERS.rushing,
    )
      .filter((p, i) => i === 0 || num(p.rushYds) > 0)
      .map(p => ({
        ...who(p),
        att: num(p.rushAtt),
        yds: num(p.rushYds),
        td: num(p.rushTd),
      })),
    receiving: top(
      lines,
      p => num(p.rec),
      p => num(p.recYds),
      LEADERS.receiving,
    ).map(p => ({
      ...who(p),
      rec: num(p.rec),
      yds: num(p.recYds),
      td: num(p.recTd),
    })),
    defense: top(
      lines,
      p => num(p.tackles) + takeaways(p),
      p => num(p.tackles) + 2 * num(p.sacks) + 3 * takeaways(p),
      LEADERS.defense,
    ).map(p => ({ ...who(p), tackles: num(p.tackles), sacks: num(p.sacks), takeaways: takeaways(p) })),
  };
}
const who = p => ({ name: p.name, number: p.number, pos: p.pos });

/** A team's figures for the comparison rows; yards are net of sacks, as a box score counts them. */
function teamRow(t) {
  return {
    points: num(t.points),
    firstDowns: t.firstDowns,
    totalYards: t.rushYds + t.passYds - t.sackYds,
    rushing: { att: t.rushAtt, yds: t.rushYds },
    passing: { cmp: t.passCmp, att: t.passAtt, yds: t.passYds },
    turnovers: t.turnovers,
    thirdDown: { made: t.thirdConv, att: t.thirdAtt },
    fourthDown: { made: t.fourthConv, att: t.fourthAtt },
    sacked: t.sacked,
    punts: t.punts,
    possession: t.top,
  };
}
export const TEAM_ROWS = Object.freeze([
  'firstDowns',
  'totalYards',
  'rushing',
  'passing',
  'turnovers',
  'thirdDown',
  'fourthDown',
  'sacked',
  'punts',
  'possession',
]);

/** The box score from the engine's stats ({ team, players }, live or from result(m)): { home, away }, each
 *  { team, leaders: { passing, rushing, receiving, defense } }. */
export function boxScore(stats) {
  const lines = Object.values(stats.players);
  return Object.fromEntries(
    SIDES.map(side => [
      side,
      { team: teamRow(stats.team[side]), leaders: leadersOf(lines.filter(line => line.side === side)) },
    ]),
  );
}
