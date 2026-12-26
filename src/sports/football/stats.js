// The box score, kept as the game is played, and what is read from it at the end.
import { RULES } from './rules.js';

const teamLine = () => ({
  ...{ plays: 0, firstDowns: 0, rushAtt: 0, rushYds: 0, passAtt: 0, passCmp: 0, passYds: 0 },
  ...{ sacked: 0, sackYds: 0, interceptions: 0, fumbles: 0, turnovers: 0, punts: 0, safeties: 0 },
  ...{ thirdAtt: 0, thirdConv: 0, fourthAtt: 0, fourthConv: 0, fga: 0, fgm: 0, top: 0 },
});
export const newStats = () => ({ team: { home: teamLine(), away: teamLine() }, players: {} });

/** Adds to a player's line (created the first time he does something), e.g. credit(m, 'home', p, { rushAtt: 1 }). */
export function credit(m, side, player, changes) {
  const line = (m.stats.players[player.id] ??= {
    side,
    name: player.name,
    number: player.number,
    pos: player.pos,
  });
  for (const key in changes) line[key] = (line[key] ?? 0) + changes[key];
}
export function creditTeam(m, side, changes) {
  const line = m.stats.team[side];
  for (const key in changes) line[key] += changes[key];
}

/* Win probability (Hal Stern, 1994): the lead against how much it can still move, lead / (sigma x sqrt(share of the
   game left)), through the normal curve. Three things are added to the lead: the better team's edge for the share
   of the game still to play (`perPoint`: the points a rating point is worth over a whole game), and what the ball
   is worth where it lies (`field`: a drive from yard line y scores about base + perYard x y points; `par` is an
   average possession, so the ball at the own 30 is worth nothing extra and at the opponent's 10 about three
   points; a try is worth `try`). `sigma` is fitted to this engine's own games so that the number is honest (of
   the moments it says 75%, the team wins three in four); it is wider than the spread of final margins between
   equal teams (14.8) because a team behind hurries and throws while a team ahead runs the clock. All of it is
   checked in tests/football.realism.test.js. */
export const WP = {
  sigma: 16,
  perPoint: 0.9,
  overtimeLeft: 0.04,
  minLeft: 0.002,
  field: { base: 0.2, perYard: 0.052, par: 1.9, try: 0.95 },
};
/* What holding the ball here is worth to the home team, in points above an average possession. */
function fieldValue(m) {
  if (m.ot || !m.ball || (m.phase !== 'scrimmage' && m.phase !== 'try')) return 0;
  const { base, perYard, par } = WP.field,
    value = m.phase === 'try' ? WP.field.try : base + perYard * m.ball.yardLine - par;
  return m.ball.side === 'home' ? value : -value;
}
function phi(z) {
  // the normal distribution (Abramowitz and Stegun 26.2.17)
  const t = 1 / (1 + 0.2316419 * Math.abs(z)),
    poly = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))),
    tail = 0.3989422804 * Math.exp((-z * z) / 2) * poly;
  return z >= 0 ? 1 - tail : tail;
}
/** The home team's chance of winning from here, 0–1. */
export function winProb(m) {
  const lead = m.score.home - m.score.away;
  if (m.over) return lead > 0 ? 1 : lead < 0 ? 0 : 0.5;
  const total = RULES.periods * RULES.periodSec,
    played = Math.min(RULES.periods, m.clock.period) - 1,
    left = m.ot
      ? WP.overtimeLeft
      : Math.max(WP.minLeft, 1 - (played * RULES.periodSec + (RULES.periodSec - m.clock.sec)) / total),
    edge = (m.strength.home - m.strength.away) * WP.perPoint * left;
  return phi((lead + edge + fieldValue(m)) / (WP.sigma * Math.sqrt(left)));
}

/** The home team's chance of winning at kickoff, before a play: the two teams' strengths alone (they are fixed when
 *  the match is made), so a finished match still gives the number its first snap was played from. */
export const kickoffWinProb = m =>
  winProb({
    score: { home: 0, away: 0 },
    clock: { period: 1, sec: RULES.periodSec },
    strength: m.strength,
    phase: 'kickoff',
    ball: null,
    ot: null,
    over: false,
  });

const KEY_SWINGS = 3;
/* The key moments: every score, every turnover, and the plays that moved the win probability most. */
function keyMoments(m) {
  const picked = new Set(),
    swings = [];
  let before = m.events[0]?.wp;
  for (const e of m.events) {
    const swing = Math.abs(e.wp - before);
    before = e.wp;
    if (e.kind === 'period' || e.kind === 'timeout') continue;
    const score = e.scored && e.kind !== 'pat' && e.kind !== 'two';
    if (score || e.turnover === 'int' || e.turnover === 'fumble') picked.add(e);
    else swings.push([swing, e]);
  }
  swings.sort((a, b) => b[0] - a[0] || a[1].n - b[1].n);
  for (const [, e] of swings.slice(0, KEY_SWINGS)) picked.add(e);
  return [...picked].sort((a, b) => a.n - b.n);
}

export function result(m) {
  const { home, away } = m.score,
    team = {};
  for (const side of ['home', 'away']) team[side] = { ...m.stats.team[side], points: m.score[side] };
  const players = {};
  for (const id in m.stats.players) players[id] = { ...m.stats.players[id] };
  return {
    home,
    away,
    winner: !m.over || home === away ? null : home > away ? 'home' : 'away',
    overtime: Math.max(0, m.clock.period - RULES.periods),
    stats: { team, players },
    keyMoments: keyMoments(m),
  };
}
