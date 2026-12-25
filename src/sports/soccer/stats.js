// The box score, kept as the match is played, and what is read from it: the result, the players' ratings, the key
// moments, the win probability and the momentum of each minute.
import { RULES, SIDES, other } from './rules.js';
import { kicksOdds } from './kicks.js';
import { strengthNow } from './subs.js';

/* A team's line in the box score: every key is there from the kick-off (creditTeam adds to it; the save's check asks
   for each). */
export const TEAM_KEYS = Object.freeze([
  ...['shots', 'onTarget', 'xg', 'corners', 'fouls', 'yellow', 'red', 'offsides'],
  ...['passes', 'passesMade', 'tackles', 'interceptions', 'saves', 'possession'],
]);
const teamLine = () => Object.fromEntries(TEAM_KEYS.map(key => [key, 0]));
export const newStats = () => ({ team: { home: teamLine(), away: teamLine() }, players: {} });

/** Adds to a player's line (created the first time he does something), e.g. credit(m, 'home', p, { shots: 1 }). */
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

/** The minute of the match a clock shows, from 1: 1–40, 41–80, then overtime's 81–90 (kicks from the mark, which
    no clock times, stay at 90). */
export function minuteOf(clock) {
  const { periods, periodSec, overtime } = RULES,
    regulation = periods * periodSec;
  if (clock.period > periods + overtime.periods)
    return (regulation + overtime.periods * overtime.periodSec) / 60;
  const before =
      clock.period <= periods
        ? (clock.period - 1) * periodSec
        : regulation + (clock.period - periods - 1) * overtime.periodSec,
    length = clock.period <= periods ? periodSec : overtime.periodSec;
  return Math.floor((before + Math.min(clock.sec, length - 1)) / 60) + 1;
}

/* Win probability: each team's goals in the time left are Poisson (the usual model of a football score), at
   `goals` a team over 80 minutes between equals. The better eleven scores more and concedes less (`perPoint`: the
   log of the ratio of the two rates per point of difference in the elevens' ratings as they play now, tired legs
   and spirits included, so fresh legs off the bench count), and so does a team with more men (`red`: the same per
   player sent off). A level playoff match goes to golden-goal overtime and kicks from the mark: the better team
   wins a little more than half of those, a logistic in the difference of the elevens (`extra` per point, fitted to
   6,600 overtimes of two five-minute periods, 70% of which went to kicks: 4 points apart the better team won 54% of
   them, 8 points 57%, 14 points 65%);
   once the kicks begin, their chance is worked out from each kicker against the keeper
   he faces (kicks.js). The numbers are fitted to this engine's own matches so that the number is honest
   (tests/soccer.realism.test.js: of the moments it says 70%, about 70% are won). */
export const WP = {
  goals: 1.45,
  perPoint: 0.062,
  red: 0.47,
  extra: 0.039,
  most: 12,
};
function poisson(mean) {
  const out = [Math.exp(-mean)];
  for (let k = 1; k <= WP.most; k++) out.push((out[k - 1] * mean) / k);
  return out;
}
const advantage = m =>
  WP.perPoint * (strengthNow(m, 'home') - strengthNow(m, 'away')) + WP.red * (m.reds.away - m.reds.home);
function rates(m) {
  const { periods, periodSec, overtime } = RULES,
    total = periods * periodSec,
    period = Math.min(m.clock.period, periods + overtime.periods),
    left =
      period <= periods
        ? (periods - period) * periodSec + (periodSec - m.clock.sec)
        : (periods + overtime.periods - period) * overtime.periodSec + (overtime.periodSec - m.clock.sec),
    share = Math.max(0, left) / total,
    adv = advantage(m);
  return [WP.goals * share * Math.exp(adv / 2), WP.goals * share * Math.exp(-adv / 2)];
}
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
/* Who wins a match that goes to kicks (or to overtime and then kicks): most often the better eleven. */
const decider = m => 1 / (1 + Math.exp(-WP.extra * (m.strength.home - m.strength.away)));

/** The chances of the three results from here: { home, draw, away }, summing to 1. A playoff has no draw. */
export function outcome(m) {
  const lead = m.score.home - m.score.away,
    sure = (home, draw = 0) => ({ home, draw, away: 1 - home - draw });
  if (m.over) {
    const winner = winnerOf(m);
    return sure(winner === 'home' ? 1 : 0, winner ? 0 : 1);
  }
  if (m.shootout) return sure(kicksOdds(m.shootout));
  if (lead !== 0 && (m.golden || m.clock.period > RULES.periods)) return sure(lead > 0 ? 1 : 0);
  const [forHome, forAway] = rates(m);
  if (m.clock.period > RULES.periods) {
    // golden goal: the next goal wins; none, and it is kicks
    const any = 1 - Math.exp(-(forHome + forAway)),
      first = forHome + forAway > 0 ? forHome / (forHome + forAway) : 0.5;
    return sure(any * first + (1 - any) * decider(m));
  }
  const home = poisson(forHome),
    away = poisson(forAway);
  let win = 0,
    draw = 0,
    below = 0; // the chance the away team scores fewer than lead + i
  for (let j = 0; j < lead && j <= WP.most; j++) below += away[j];
  for (let i = 0; i <= WP.most; i++) {
    const level = lead + i;
    win += home[i] * below;
    if (level >= 0 && level <= WP.most) {
      draw += home[i] * away[level];
      below += away[level];
    }
  }
  if (m.playoff) return sure(clamp(win + draw * decider(m), 0, 1));
  return sure(clamp(win, 0, 1), clamp(draw, 0, 1 - win));
}
/** The home team's chance from here, 0–1: of winning, plus half the chance of a draw (a league match can end level,
    and a draw is half a win in the table's eyes). */
export function winProb(m) {
  const o = outcome(m);
  return o.home + o.draw / 2;
}

/* Momentum: for every minute, the most dangerous thing each team did in it (the threat of where its attack got
   to, or the chance of its shot; a goal counts as `cap`), capped at `cap`. What the chart shows for a minute is
   that minute and the three before it, the latest weighted most (`weights`), as a share of the cap. */
export const MOMENTUM = { cap: 0.4, weights: [0.5, 0.25, 0.15, 0.1] };
export function noteThreat(m, side, value) {
  const minute = minuteOf(m.clock) - 1;
  for (const s of SIDES) while (m.threat[s].length <= minute) m.threat[s].push(0);
  const capped = Math.round(Math.min(MOMENTUM.cap, value) * 1000) / 1000;
  if (capped > m.threat[side][minute]) m.threat[side][minute] = capped;
}
/** Per-minute momentum so far: { home: [0–1 ...], away: [0–1 ...] }, one number for each minute played. */
export function momentum(m) {
  const out = {};
  for (const side of SIDES)
    out[side] = m.threat[side].map((_, minute, raw) => {
      let sum = 0;
      MOMENTUM.weights.forEach((weight, back) => (sum += weight * (raw[minute - back] ?? 0)));
      return Math.round(Math.min(1, sum / MOMENTUM.cap / MOMENTUM.weights[0]) * 1000) / 1000;
    });
  return out;
}

function winnerOf(m) {
  if (!m.over) return null;
  if (m.abandoned) return other(m.abandoned);
  const { home, away } = m.shootout && m.score.home === m.score.away ? m.shootout.goals : m.score;
  return home === away ? null : home > away ? 'home' : 'away';
}

/* A player's mark out of ten: six for an ordinary match, moved by what he did. What is ordinary depends on where
   he plays (a central midfielder moves the ball up the pitch all match, a centre-back hardly ever), so `par` is
   what a player of each position adds up to over a full match between equal teams (measured over 3,000 matches
   at ratings 62, 70 and 78: without it midfielders averaged 7.8, defenders 6.7 and the best mark of a match was a
   centre-back's once in 150). It is taken off in proportion to the minutes he played. */
export const RATING = {
  base: 6,
  goals: 1.1,
  assists: 0.7,
  onTarget: 0.15,
  keyPasses: 0.2,
  threat: 4,
  tackles: 0.12,
  interceptions: 0.1,
  clearances: 0.06,
  blocks: 0.1,
  saves: 0.3,
  conceded: -0.4,
  fouls: -0.08,
  yellow: -0.4,
  red: -1.5,
  won: 0.3,
  lost: -0.3,
  cleanSheet: 0.5, // a keeper or defender who played half the match or more without conceding
  par: { GK: 0.45, CB: 0.65, FB: 0.55, DM: 1.7, CM: 2, AM: 2, W: 1.4, ST: 1.9 },
};
const BACK = new Set(['GK', 'CB', 'FB']);
function ratingOf(line, won, cleanSheet) {
  let rating = RATING.base + (won === null ? 0 : won ? RATING.won : RATING.lost);
  for (const key of ['goals', 'assists', 'keyPasses', 'threat', 'tackles', 'interceptions', 'clearances'])
    rating += RATING[key] * (line[key] ?? 0);
  for (const key of ['blocks', 'saves', 'conceded', 'fouls', 'yellow', 'red'])
    rating += RATING[key] * (line[key] ?? 0);
  rating += RATING.onTarget * ((line.onTarget ?? 0) - (line.goals ?? 0));
  rating -=
    (RATING.par[line.pos] ?? 0) * Math.min(1, line.minutes / (RULES.periods * (RULES.periodSec / 60)));
  if (cleanSheet && BACK.has(line.pos) && line.minutes >= 40) rating += RATING.cleanSheet;
  return Math.round(clamp(rating, 1, 10) * 10) / 10;
}

const KEY_SWINGS = 3;
/* The key moments: every goal, red card, penalty and kick of a shootout, and the other chances that moved the
   win probability most. */
function keyMoments(m) {
  const picked = new Set(),
    swings = [];
  let before = m.events[0]?.wp;
  for (const e of m.events) {
    const swing = Math.abs(e.wp - before);
    before = e.wp;
    if (e.kind === 'goal' || e.kind === 'pk' || e.penalty || e.from === 'penalty') picked.add(e);
    else if (e.period === 'abandoned') picked.add(e);
    else if (e.kind === 'card' && e.card !== 'yellow') picked.add(e);
    else if (e.chance) swings.push([swing, e]);
  }
  swings.sort((a, b) => b[0] - a[0] || a[1].n - b[1].n);
  for (const [, e] of swings.slice(0, KEY_SWINGS)) picked.add(e);
  return [...picked].sort((a, b) => a.n - b.n);
}

/** The goals a side let in. The score says the same but for a match abandoned for a side under seven, which goes
    down as 1–0 whatever was scored before it (engine.js abandon). */
export const conceded = (m, side) =>
  m.abandoned ? m.events.filter(e => e.kind === 'goal' && e.side !== side).length : m.score[other(side)];
export function result(m) {
  const { home, away } = m.score,
    winner = winnerOf(m),
    team = {},
    players = {},
    seconds = m.stats.team.home.possession + m.stats.team.away.possession,
    homeShare = Math.round((seconds ? m.stats.team.home.possession / seconds : 0.5) * 1000) / 10,
    possession = { home: homeShare, away: Math.round((100 - homeShare) * 10) / 10 };
  for (const side of SIDES) {
    const line = m.stats.team[side];
    team[side] = {
      ...line,
      goals: m.score[side],
      xg: Math.round(line.xg * 100) / 100,
      possession: possession[side],
      seconds: line.possession,
    };
    m.teams[side].players.forEach((p, i) => {
      const secs = m.secs[side][i];
      if (!secs && !m.stats.players[p.id]) return;
      const line = {
        ...{ side, name: p.name, number: p.number, pos: p.pos },
        ...{ goals: 0, assists: 0, shots: 0, xg: 0, saves: 0, tackles: 0 },
        ...m.stats.players[p.id],
        minutes: Math.round(secs / 60),
      };
      line.xg = Math.round(line.xg * 100) / 100;
      if (line.threat !== undefined) line.threat = Math.round(line.threat * 1000) / 1000 || 0;
      line.rating = ratingOf(line, winner && winner === side, m.over && conceded(m, side) === 0);
      players[p.id] = line;
    });
  }
  return {
    home,
    away,
    winner,
    overtime: Math.max(0, Math.min(m.clock.period, RULES.periods + RULES.overtime.periods) - RULES.periods),
    ...(m.shootout && { shootout: { ...m.shootout.goals } }),
    ...(m.abandoned && { abandoned: m.abandoned }),
    stats: { team, players },
    keyMoments: keyMoments(m),
  };
}
