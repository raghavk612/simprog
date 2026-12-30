// Soccer's season: the fictional squad per level, the starting eleven by formation, the Kangs as an engine team built
// from the save, and the match adapters the live game page drives (docs/multisport/season-api.md). The season itself
// (the week, settling a game, the playoffs, the report card) is the shared layer's (../season.js); this file is what
// it needs to know about soccer, as ../football/season.js is for football. No DOM.
//
// What soccer does differently: a league match that ends level is a draw and stands (W-L-T); a level playoff match
// goes to golden-goal overtime and then to kicks from the mark, so it always has a winner (settleGame's `won` and
// `shootout`); a team may start with seven (NFHS 3-1-1), though a coach keeps eleven on the roster.
import * as E from '../../engine.js';
import { YOU } from '../../league.js';
import * as S from '../season.js';
import { skillBoost, flairOf } from '../skills.js';
import { SKILLS } from './skills.js';
import * as SC from './engine.js';
import { RULES, SIDES, other } from './rules.js';
import { TACTICS, DEFAULT_TACTICS } from './tactics.js';
import { ATTRS, ROLE_WEIGHTS, buildLineup, rated, roleRating } from './players.js';
import { shotsOf, xgTimeline } from './report.js';
import { validMatch, validLast, attrsOk, planOk, teamLineOk, momentOk, obj, int, num } from './saveCheck.js';

/* What a goal of a published result's margin is worth in a school's rating, and the most it moves it (engine.js
   setSportRating, below): the real results spread the schools from about 66 to 78. */
const RESULT_SCALE = { perPoint: 1, cap: 6 };
/* The squad a level starts with, as its starters' rating. The schools it plays are rated about 72 (engine.js
   opponentRating) and the four of its playoffs 73 to 78; practice lifts any squad to 92 to 95 by the playoffs, the way
   basketball's does. So by then the levels are alike, and a level is hard by its league: how many weeks it plays under
   its opponents before practice tells. A place in the playoffs takes wins in 46 % of the league matches (engine.js
   seasonPlan) and a draw is no win, while about a match in five is drawn. The C Team starts well over its opponents,
   the JV under them, the Varsity far under. Over 600 seeded seasons a level, a coach who practises sensibly
   (tests/soccerSeason.test.js `prepare`) reaches the playoffs in 89 / 66 / 48 % of them (C Team / JV / Varsity) and
   wins the title in 28 / 21 / 15 % (basketball's: 36 / 20 / 15); one who also hires, buys, studies film and uses the
   press room and the inbox wins it in 53 / 46 / 42 %, and one who does nothing in 3 / 0 / 0 %. A title rate over 600
   seasons is good to about 2 points either way, and any change to the match engine, its tactics or the schools' ratings
   moves these. One playoff match in five goes to overtime.
   A higher start is no cure for a hard final: at 87 the C Team's titles rose to 35 %, but a coach who did nothing then
   reached 78 % of the playoffs (66 at 84). Bigger steps between the levels break the ladder: at 1, 4 and 6 points of
   `film` the coach who does everything won more titles at the Varsity than at the C Team.
   `film` is what a week's film study takes off the opponent (SPEC.scoutEdge), in rating points. It is paid for with a
   day of practice, which is worth more the further a squad has to go: at one point a match, as in football, a Varsity
   coach who studied film every week gave up most of his titles (18 % to 5). Titles over 300 seasons without film, with
   it every week, and with it for the stronger opponents and the playoffs only: 34 / 44 / 44 % (C Team, whose squad has
   little left to learn), 29 / 32 / 35 % (JV) and 17 / 11 / 31 % (Varsity; 16 % on Prep's suggested plan, which has film
   in it every week); these were measured before the schools were rated by their goals. */
export const LEVEL = {
  c: { rating: 84, film: 2, years: ['Freshman', 'Sophomore'] },
  jv: { rating: 65, film: 3, years: ['Sophomore', 'Junior'] },
  varsity: { rating: 55, film: 4, years: ['Junior', 'Senior'] },
};
/* The most players a season starts with: two under the roster's limit, so the first thing a coach is asked to do, sign
   players at the tryouts, can be done. */
export const SQUAD_MOST = RULES.rosterMax - 2;
const TRYOUT_EDGE = 5; // tryout prospects are rated this far over the squad: worth their price
const TRYOUT_POSITIONS = ['GK', 'CB', 'FB', 'CM', 'W', 'ST'];
const WALK_ON_POSITIONS = ['CB', 'FB', 'DM', 'CM', 'W', 'ST']; // nobody walks on as a keeper
/* A listed height by position, in inches (a keeper and a centre-back are the tall ones), two either way by name. */
const HEIGHT = { GK: 74, CB: 73, FB: 70, DM: 71, CM: 70, AM: 69, W: 68, ST: 71 };
/* The coach's standing game plan: what every match starts on (the live page changes it during a match with
   setTactic). Sideline tweaks are shouted during a match: a plan starts with none. */
export const STANDING_PLAN = Object.freeze({ ...DEFAULT_TACTICS, tweaks: Object.freeze([]) });
/* A player's season totals: what the engine credits in a box score (stats.js), his minutes, `rating`, the sum of
   his marks out of ten (divide by his games for the season's average), and `cleanSheets`, which the season counts
   itself (CLEAN_SHEET): no box score has a line for it. */
export const STAT_KEYS = [
  ...['minutes', 'goals', 'assists', 'shots', 'onTarget', 'xg', 'keyPasses'],
  ...['tackles', 'interceptions', 'clearances', 'blocks', 'saves', 'conceded'],
  ...['fouls', 'yellow', 'red', 'rating', 'cleanSheets'],
];
/* A clean sheet is the keeper's who kept goal for half the match or more of one the opponent never scored in (the
   rule the engine marks a keeper by: stats.js RATING.cleanSheet): by his time in goal (m.inGoal), so a second keeper
   who played outfield has none. Kicks from the mark are no goals of the match. */
const CLEAN_SHEET = { pos: 'GK', secs: RULES.periodSec };
const FULL_MATCH = RULES.periods * RULES.periodSec;
const LEAST_LOAD = 0.25; // anyone who got on the pitch counts for a quarter of a match at least
/* Team chemistry on the pitch: it moves the morale a player takes into the match, a fifth of a point for each point
   of chemistry over or under the season's starting 58. */
const CHEMISTRY = { par: S.START.chemistry, perPoint: 0.2 };
/* The save's energy is the week's: a whole match costs eight points of it and a hard practice more, so a team in
   mid-season kicks off at 60 or 70. The engine's is the tank a player runs one match on: 80 minutes empty about 60
   points of it, and a spent player plays at 60 % of himself (players.js FATIGUE, CONDITION). A player rests before a
   match, so he kicks off with a full tank less this share of what the week has taken out of him: 88, a new season's
   energy, is 95 on the pitch (a generated opponent's eleven averages 96), and 50 is 80. */
const MATCH_FITNESS = { full: 100, carried: 0.4 };
const KEY_MOMENTS = 24;
const WALK_ON = { other: 45, keeping: 15 };

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const round1 = n => Math.round(n * 10) / 10;

/* ---- the fictional squad ---- */

const heightOf = (name, pos) => {
  const inches = HEIGHT[pos] - 2 + (E.hashStr(`${name}|height`) % 5);
  return `${Math.floor(inches / 12)}' ${inches % 12}"`;
};
const generated = (p, years) => ({
  name: p.name,
  number: p.number,
  position: p.pos,
  pos: p.pos,
  year: years[E.hashStr(`${p.name}|year`) % years.length],
  height: heightOf(p.name, p.pos),
  attrs: { ...p.attrs },
  skill: p.ovr,
});
/** The level's fictional squad: an eleven, a second keeper and cover for every line (opponent.js), 18 to 22 players,
    the same for the same seed. The generator lists the deepest cover last, so a bigger squad loses only that. */
export function roster(level, seed) {
  const { rating, years } = LEVEL[level] ?? LEVEL.varsity;
  return SC.makeOpponent(YOU, rating, seed)
    .players.slice(0, SQUAD_MOST)
    .map(p => generated(p, years));
}
/** Six tryout prospects, one at each of six positions, the cheapest first: nobody shares a name or a number with the
    squad. */
export function prospects(level, seed, team) {
  const { rating } = LEVEL[level] ?? LEVEL.varsity,
    names = new Set(team.map(p => p.name)),
    numbers = new Set(team.map(p => p.number)),
    camp = SC.makeOpponent(`${YOU} tryouts`, rating + TRYOUT_EDGE, seed).players.filter(
      p => !names.has(p.name),
    );
  return TRYOUT_POSITIONS.map(pos => camp.find(p => p.pos === pos))
    .filter(Boolean)
    .sort((a, b) => a.ovr - b.ovr || (a.name < b.name ? -1 : 1))
    .map(p => {
      let number = p.number;
      while (numbers.has(number)) number = (number % 99) + 1;
      numbers.add(number);
      return generated({ ...p, number }, ['Fictional prospect']);
    });
}

/* ---- the Kangs as an engine team ---- */

/** The standing plan as the engine takes it: the save's `tactics`, with the default for whatever it leaves out. */
export function planOf(s) {
  const plan = {};
  for (const group of Object.keys(DEFAULT_TACTICS)) {
    if (group === 'tweaks') continue;
    const set = s?.tactics?.[group];
    plan[group] = Object.hasOwn(TACTICS[group], set ?? '') ? set : DEFAULT_TACTICS[group];
  }
  const tweaks = Array.isArray(s?.tactics?.tweaks) ? s.tactics.tweaks : [];
  return { ...plan, tweaks: Object.keys(TACTICS.tweaks).filter(key => tweaks.includes(key)) };
}
/** The energy a player kicks off with (the engine's, 0–100), from his week's energy with gear (MATCH_FITNESS). */
export const matchFitness = energy =>
  round1(MATCH_FITNESS.full - (MATCH_FITNESS.full - clamp(energy, 0, 100)) * MATCH_FITNESS.carried);
/** What a player takes into a match, as the engine reads it: the tank he kicks off with (his week's energy, with
    gear, rested) and his morale carrying the team's chemistry. { energy, morale }, each 0 to 100. */
export const kickoffOf = (s, p) => ({
  energy: matchFitness(E.effectiveStat(s, p, 'energy')),
  morale: E.cap(
    E.effectiveStat(s, p, 'morale') + ((s.chemistry ?? CHEMISTRY.par) - CHEMISTRY.par) * CHEMISTRY.perPoint,
  ),
});
/* A player as the engine takes him: practice (and gear) since he joined moves every attribute by what his skill has
   gained, his week's energy is the tank he kicks off with, and his morale carries the team's chemistry. */
function enginePlayer(s, p) {
  const gain = E.effectiveStat(s, p, 'skill') - (p.skill0 ?? p.skill),
    attrs = Object.fromEntries(
      ATTRS.map(key => [
        key,
        // a learned skill adds its points to its attribute for his position (./skills.js): 0 with none learned
        clamp(Math.round(p.attrs[key] + gain + skillBoost(SKILLS, s, p.pos, key)), 1, 99),
      ]),
    );
  return {
    id: p.id,
    name: p.name,
    number: p.number,
    pos: p.pos,
    ovr: Math.round(roleRating({ attrs }, p.pos)),
    attrs,
    ...kickoffOf(s, p),
  };
}
const canStart = players => players.length >= RULES.minPlayers;
/* The eleven's average rating in its slots (attributes and fit): the number the engine reads as a team's strength. */
function strength(players, slots, formation) {
  const shape = TACTICS.formation[formation].slots,
    on = slots.flatMap((i, slot) => (i === null ? [] : [rated(players[i], shape[slot].role)]));
  return round1(on.reduce((sum, rating) => sum + rating, 0) / on.length);
}
/** The Kangs as the engine plays them: everyone who may play this week (engine.js eligible), with the rating of the
    eleven the standing formation picks (null when fewer than seven can dress). */
export function kangsTeam(s, side = 'home') {
  const players = s.players.filter(p => p.attrs && E.eligible(p)).map(p => enginePlayer(s, p)),
    { formation } = planOf(s),
    flair = flairOf(SKILLS, s);
  return {
    name: YOU,
    short: 'LW',
    side,
    rating: canStart(players) ? strength(players, buildLineup(players, formation), formation) : null,
    players,
    // the signature moves learned on the skill tree, for the engine (./flair.js): the field is left out with none
    ...(flair.length && { flair }),
  };
}
/** The starting eleven from who may play now: { formation, slots, bench }. `slots` are the players' ids in the
    formation's slot order (tactics.js: the keeper first; null for a slot nobody fills, with fewer than eleven) and
    `bench` the rest, the best first. null when fewer than seven can dress. */
export function depthChart(s) {
  const { players } = kangsTeam(s);
  if (!canStart(players)) return null;
  const { formation } = planOf(s),
    eleven = buildLineup(players, formation),
    on = new Set(eleven);
  return {
    formation,
    slots: eleven.map(i => (i === null ? null : players[i].id)),
    bench: players
      .filter((_, i) => !on.has(i))
      .sort((a, b) => b.ovr - a.ovr || a.id - b.id)
      .map(p => p.id),
  };
}
/* A player the shared coaching layer added (an inbox walk-on: engine.js addWalkOn) has no soccer position: he gets
   an outfield one by his name, with the attributes it is played with at his skill and the rest well under, and a
   height for it (as does a prospect signed in a save from before prospects kept theirs). */
function adopt(s) {
  for (const p of s.players) {
    if (!(p.pos && p.attrs)) {
      const pos = WALK_ON_POSITIONS[E.hashStr(p.name) % WALK_ON_POSITIONS.length],
        at = clamp(Math.round(p.skill), 1, 99),
        attrs = Object.fromEntries(
          ATTRS.map(key => [key, ROLE_WEIGHTS[pos][key] ? at : Math.min(at, WALK_ON.other)]),
        );
      Object.assign(p, {
        pos,
        position: pos,
        attrs: { ...attrs, goalkeeping: Math.min(at, WALK_ON.keeping) },
        stats: p.stats ?? {},
      });
    }
    if (!S.hasHeight(p.height)) p.height = heightOf(p.name, p.pos);
  }
}
/* The save's derived fields: the starting eleven and each player's `starter`. */
function refresh(s) {
  adopt(s);
  s.depth = depthChart(s);
  const first = new Set(s.depth?.slots ?? []);
  for (const p of s.players) p.starter = first.has(p.id);
}

/* ---- reading a finished match ---- */

const pointsOf = line => line.goals || 0;
const statsOf = line => Object.fromEntries(STAT_KEYS.filter(key => line[key]).map(key => [key, line[key]]));
/* The seconds a player kept goal; a match saved before the engine counted them (no m.inGoal) takes a keeper's whole
   time on the pitch. */
const inGoalOf = (m, side, i, line) =>
  m.inGoal ? m.inGoal[side][i] : line.pos === CLEAN_SHEET.pos ? m.secs[side][i] : 0;
/* Who got on the pitch, and for how much of the match: by the seconds he played. */
function playedBy(match, final) {
  const { m, kangs } = match,
    shutOut = SC.conceded(m, kangs) === 0,
    played = {};
  m.teams[kangs].players.forEach((p, i) => {
    const secs = m.secs[kangs][i],
      line = final.stats.players[p.id];
    if (!secs || !line) return;
    const kept = shutOut && inGoalOf(m, kangs, i, line) >= CLEAN_SHEET.secs;
    played[p.id] = {
      load: clamp(secs / FULL_MATCH, LEAST_LOAD, 1),
      points: pointsOf(line),
      stats: { ...statsOf(line), ...(kept && { cleanSheets: 1 }) },
      rating: line.rating,
    };
  });
  return played;
}
/* The player of the game: the best mark out of ten (stats.js ratingOf); level, the one with more goals, then the
   lower id, so it is the same every time. */
function playerOfGame(played) {
  let best = null;
  for (const [id, line] of Object.entries(played)) {
    const better =
      !best ||
      line.rating > best.line.rating ||
      (line.rating === best.line.rating && line.points > best.line.points);
    if (better) best = { id: +id, line };
  }
  return best && { id: best.id, pts: best.line.points, rating: best.line.rating, stats: best.line.stats };
}
const kicksOf = (final, us) =>
  final.shootout ? { us: final.shootout[us], them: final.shootout[other(us)] } : undefined;
/* What the results dialog shows (season-api.md): the final score, the engine's result (team and player stats,
   ratings, key moments), the xG timeline, the shot map and the momentum of every minute (engine sides throughout). */
function lastGameOf(match, final, result) {
  const us = match.kangs,
    shootout = kicksOf(final, us);
  return {
    week: result.week,
    opp: match.opp,
    home: match.home,
    kangs: us,
    won: result.won,
    tied: !!result.tied,
    score: { us: final[us], them: final[other(us)] },
    ...(shootout && { shootout }),
    overtime: final.overtime,
    final,
    xg: xgTimeline(match.m.events),
    shots: shotsOf(match.m.events),
    momentum: SC.momentum(match.m),
    pog: result.pog ?? null,
    budget: result.budget,
  };
}

/* ---- the match adapters (the seam) ---- */

/** A school's letters for its crest: its initials, or its first three letters ("Lincoln (Seattle)" is LS). */
export function shortName(name) {
  const words = String(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  return (words.length > 1 ? words.map(w => w[0]).join('') : (words[0] ?? '?').slice(0, 3))
    .toUpperCase()
    .slice(0, 4);
}
/** A knockout match: a playoff round, or one of the real schedule's own Postseason matches (the Varsity's district
    games), which the shared layer counts in the league's stretch before its generated rounds. A level knockout goes
    to golden-goal overtime and kicks from the mark, never a draw. */
export const knockout = g => !!g && (g.type === 'Postseason' || !!g.round);
/**
 * Kicks off the next scheduled match: s.match = { m, game, opp, home, kangs, rating }. Refused while the season is
 * over, a game is on or the inbox waits (thrown, as engine.js startMatch). With fewer than seven who may play the
 * match is forfeited instead: the forfeit's result is returned, s.match stays null and s.lastGame says so.
 */
function start(s) {
  refresh(s); // the eleven as the squad stands at kickoff
  const go = S.beginGame(s, SPEC);
  if (go.forfeit) {
    s.lastGame = { week: go.forfeit.week, opp: go.forfeit.opponent, forfeit: go.forfeit.forfeit, won: false };
    return go.forfeit;
  }
  refresh(s); // and again: the one-game edges just applied can have tired a player under the line
  const kangs = kangsTeam(s, go.kangs),
    made = SC.makeOpponent(go.opp, go.rating, s.seed0),
    opponent = { ...made, short: shortName(go.opp), side: other(go.kangs) },
    teams = go.kangs === 'home' ? { home: kangs, away: opponent } : { home: opponent, away: kangs },
    playoff = go.playoff || knockout(s.schedule[go.game]),
    m = SC.createMatch({ ...teams, seed: go.seed, tactics: { [go.kangs]: planOf(s) }, playoff });
  s.match = { m, game: go.game, opp: go.opp, home: go.home, kangs: go.kangs, rating: go.rating };
}
/** Settles the finished match (../season.js settleGame), sets s.lastGame for the results dialog and returns it. A
    level league match is a draw; a level playoff match was decided on kicks from the mark. */
function finish(s) {
  const match = s.match;
  if (!match) throw Error('soccer: no game is being played');
  if (!SC.isOver(match.m)) throw Error('soccer: the game is not over yet');
  const final = SC.result(match.m),
    us = match.kangs,
    them = other(us),
    played = playedBy(match, final),
    shootout = kicksOf(final, us),
    result = S.settleGame(s, SPEC, {
      us: final[us],
      them: final[them],
      ...(final.winner === null && { tied: true }),
      ...(shootout && { won: final.winner === us, shootout }),
      played,
      pog: playerOfGame(played),
      extra: {
        kangs: us,
        overtime: final.overtime,
        stats: { home: final.stats.team[us], away: final.stats.team[them] },
        keyMoments: final.keyMoments
          .slice(0, KEY_MOMENTS)
          .map(e => ({ n: e.n, minute: e.minute, side: e.side, kind: e.kind, text: e.text, score: e.score })),
      },
    });
  s.lastGame = lastGameOf(match, final, result);
  return s.lastGame;
}

/* ---- the save's validator: soccer's part (the live match and the last game: saveCheck.js) ---- */

/* A walk-on the inbox has just added has no position and no attributes yet (adopt gives him both at the next kickoff):
   the shared layer's word for one is on him, never a name every object inherits. Everyone else's position is `pos`. */
const validPlayer = p =>
  p.pos === undefined && p.attrs === undefined
    ? !(p.position in {})
    : RULES.positions.includes(p.pos) && p.position === p.pos && attrsOk(p.attrs);
/* The eleven is derived (refresh: at kickoff and after every result), so between the two it may name a player the
   coach has since released: only its shape is checked. depthChart(s) draws it fresh. */
const playerId = id => int(id, 0, 999);
const depthOk = depth =>
  depth === null ||
  (obj(depth) &&
    Object.hasOwn(TACTICS.formation, depth.formation) &&
    Array.isArray(depth.slots) &&
    depth.slots.length === RULES.onField &&
    depth.slots.every(id => id === null || playerId(id)) &&
    Array.isArray(depth.bench) &&
    depth.bench.length <= RULES.rosterMax &&
    depth.bench.every(playerId));
/* The league table has a row of its own, under its own name, for the Kangs and for every school on the schedule: a
   result is written into both schools' rows (../season.js recordStandings). A name every object inherits
   ('__proto__', 'constructor') is no school's: the row found under it would be Object.prototype's. */
const tableOk = s =>
  !s.schedule.some(g => g.opponent === YOU) &&
  [YOU, ...s.schedule.map(g => g.opponent)].every(
    school => !(school in {}) && Object.hasOwn(s.standings, school) && s.standings[school].name === school,
  );
/* A season still being played has a match left to play (../season.js nextOpponent reads its row). */
const hasNext = s => s.finished || s.week < s.schedule.length;
const validExtras = s =>
  planOk(s.tactics) &&
  depthOk(s.depth) &&
  tableOk(s) &&
  hasNext(s) &&
  (s.leagueDraws === undefined || s.leagueDraws === true);
/* The player of the match keeps his line of it (playerOfGame), read on his card in the Journal. */
const pogOk = pog =>
  pog === undefined || (obj(pog.stats) && Object.values(pog.stats).every(n => num(n, 0, 100000)));
const validResult = r =>
  SIDES.includes(r.kangs) &&
  int(r.overtime, 0, RULES.overtime.periods) &&
  obj(r.stats) &&
  SIDES.every(side => teamLineOk(r.stats[side])) &&
  Array.isArray(r.keyMoments) &&
  r.keyMoments.length <= KEY_MOMENTS &&
  r.keyMoments.every(momentOk) &&
  pogOk(r.pog);

/* ---- what the shared layer and the registry take ---- */

export const SPEC = {
  id: SC.SPORT,
  minPlayers: RULES.minPlayers, // NFHS 3-1-1: a team may start with seven
  rosterMax: RULES.rosterMax,
  /* A forfeited soccer match is recorded 1–0, as one abandoned for a team cut under seven (rules.js forfeitGoals). */
  forfeitScore: { us: 0, them: RULES.forfeitGoals },
  blowout: 4, // four goals
  gameEnergy: 8, // what a whole match costs, as basketball's does
  /* Some fifteen play, so the chance each carries is under basketball's (0.025, engine.js finish) for a like share of
     the squad. With rested legs about one match in four hurts a player, who misses the next. The eleven is picked on
     ability, so week after week its legs go under 45 and the chance is `tired`: over a season a coach who rests the
     squad by its average alone has one hurt every other match. */
  injury: { base: 0.015, tired: 0.05, weeks: 2 },
  scoutEdge: s => (LEVEL[s.level] ?? LEVEL.varsity).film,
  statKeys: STAT_KEYS,
  skills: SKILLS, // the skill tree a save's `skills` are checked against (../skills.js validLearned)
  roster,
  prospects,
  /* the league's other schools draw each other too (league.js leagueRound): a save from before has no `leagueDraws`
     and keeps the rounds it was made with */
  extras: () => ({ tactics: { ...STANDING_PLAN, tweaks: [] }, depth: null, leagueDraws: true }),
  refresh,
  adopt, // a player the shared layer added gets his position and attributes (the inbox, at once)
  validPlayer,
  validExtras,
  validMatch,
  validResult,
  validLast,
};
S.setScoutEdge(SPEC.id, SPEC.scoutEdge);
/* The shared roster actions (engine.js recruit, addWalkOn, release, the inbox's walk-ons) keep soccer's limits: 24
   at most, and a coach keeps a full eleven, though seven may start a match. */
E.setSportRoster(SPEC.id, {
  rosterMax: RULES.rosterMax,
  minPlayers: RULES.onField,
  startMin: RULES.minPlayers,
});
/* A published result rates a school on soccer's own scale (engine.js opponentRating): a goal of margin is worth a
   rating point, up to basketball's cap of six (a six-goal margin; a real 8–0 was worth 2.4 at basketball's 0.3 a
   point), so the real results spread the league as widely as a name alone does. A school with a published result is
   rated by it, not by its name. */
E.setSportRating(SPEC.id, RESULT_SCALE);

export const createGame = (data, name, difficulty, seed) =>
  S.createSeason(SPEC, data, name, difficulty, seed);
export const validSave = s => S.validSeason(s, SPEC);
export const match = { start, finish, team: s => kangsTeam(s) };
export const positions = RULES.positions;
/* A player's season totals (STAT_KEYS, on p.stats) and the team's line in a result (result.stats.home is the Kangs').
   `averaged` names the totals that are sums of a per-match mark: divide by the player's games. */
export const stats = { player: STAT_KEYS, pointsOf, averaged: ['rating'] };
export const bracket = S.bracket;
export const reportCard = S.reportCard;
