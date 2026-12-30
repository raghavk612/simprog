// The season layer the new sports share (football, soccer): a new season from the sport's data file, the week's
// kickoff, settling a finished game, the forfeit, the bracket and the report card. No DOM. docs/multisport/foundation.md
// says how a sport plugs in; docs/multisport/season-api.md is the seam with the live game page.
//
// The save is shaped like basketball's (engine.js createGame) wherever the meaning is shared, and the shared coaching
// rules are basketball's own functions, called and never copied: practice, staff, upgrades, gear, the breaks, the press
// room and the inbox work on the same fields; the week closes with engine.js closeWeek (the qualifying gate, the
// elimination run, the title) and the league's other games with updateStandings; the bracket is runBracket and the
// report card seasonReport. A result is told from the Kangs' side, as basketball's is: `home` is the Kangs' score and
// `away` the opponent's, wherever the game was played.
//
// A sport hands this module its `spec` (src/sports/football/season.js SPEC is the worked example):
//
//   id            'football'
//   minPlayers    who must be able to play to start a game (fewer: a forfeit)
//   rosterMax     the most players a roster carries
//   forfeitScore  { us, them }: what a forfeit is recorded as
//   blowout       a loss by this many costs the captain morale
//   gameEnergy    the energy a whole game costs a player
//   injury        { base, tired, weeks }: the chance a player who played is hurt (tired: energy under 45)
//   roster(level, seed)     the fictional roster: [{ name, number, position, year, height, skill, ...the sport's own }]
//   prospects(level, seed, roster)   the tryout pool, the same shape, cheapest first
//   extras(s)     the sport's own save fields for a new season ({ tactics, depth })
//   refresh(s)    after anything that changes who can play: the sport's derived fields (the depth chart, `starter`)
//   skills        its skill tree, if it has one (./skills.js): the save's `skills` are its keys
//   validPlayer(p), validExtras(s), validMatch(match, s), validResult(r), validLast(lastGame)   the sport's part of validSave
import * as E from '../engine.js';
import { YOU, leagueRound } from '../league.js';
import { validGear } from '../gear.js';
import { validSkills } from '../skills.js';
import { validLearned } from './skills.js';
import { pickGoals, validGoals } from '../goals.js';

export const SAVE_VERSION = 1;
/* A new season starts where basketball's does (engine.js createGame). */
export const START = { tokens: 1000, fans: 120, chemistry: 58, energy: 88, morale: 70, gpa: 2.8 };
export const POOL = { size: 6, firstId: 100, cost: 150, costStep: 45, energy: 90, gpa: 3 };
/* The playoffs are the schedule's last four games, because the shared season plan (engine.js seasonPlan) makes the last
   four the elimination run: four rounds are a 16-team bracket, the size of a WIAA state bracket. They are generated
   (`generated: true`): the opponents are schools already on the real schedule, a week apart after its last game. */
export const ROUND_IDS = ['round16', 'quarter', 'semi', 'final'];
const PLAYOFF_FIELD = 6; // the bracket's opponents are drawn from this many of the schedule's strongest schools
const WEEK_DAYS = 7;
/* What the week's off-field choices are worth on the field, in rating points on the opponent: film study (s.scouted),
   and the press room's and the inbox's one-game edges (nextMods offense and defense, each worth half a point a step).
   A sport where film study is worth something else says how much for a save as its season loads (setScoutEdge:
   soccer's SPEC.scoutEdge, a number a level); every reader asks scoutEdge(s). */
export const SCOUT_EDGE = 1;
const SCOUT_EDGES = new Map();
export const setScoutEdge = (sport, edgeOf) => void SCOUT_EDGES.set(sport, edgeOf);
/** The rating points a week's film study takes off the opponent, for a save of any sport on this layer. */
export const scoutEdge = s => SCOUT_EDGES.get(s?.sport)?.(s) ?? SCOUT_EDGE;
export const MOD_EDGE = 0.5;
const TIE_FANS = 20;
const BENCH_MORALE = -2; // a player who did not get on the field minds (basketball's bench does too)
const TIRED = 45; // under this energy a player is hurt far more easily (engine.js finish)
/* A week's ripples (a result's): practice, the press room and the inbox keep the last 12. The season's: the team
   conversation (engine.js talk) adds one without trimming, so a season can hold one more a week on top (basketball's
   validator sets no cap). */
const RIPPLES = 12;
const MOST_WEEKS = 41;
const SEASON_RIPPLES = RIPPLES + MOST_WEEKS;

const cap = E.cap;
const round1 = n => Math.round(n * 10) / 10;

/* ---- a new season ---- */

const levelOf = difficulty => E.DIFFICULTIES[difficulty]?.level ?? 'varsity';
/* The level's team in the data file; a sport without that level gets its top one. */
function teamOf(sportId, data, level) {
  const team = data?.levels?.[level] ?? data?.levels?.varsity;
  if (!Array.isArray(team?.games) || !team.games.length)
    throw Error(`${sportId}: the data file has no schedule`);
  return team;
}
/* How strong a school is before the season: engine.js opponentRating of its best game on the real schedule (the
   published result against it, or a standing fixed by its name), at week 0, so never with the run's edge. A sport
   that rates results on its own scale (engine.js setSportRating: soccer's) reads a school by its published results
   where it has any, and by its name only where it has none. */
const published = g => Number.isInteger(g.points) && Number.isInteger(g.against);
function standingOf(games, name, sport = null) {
  const rows = games.filter(g => g.opponent === name),
    s = { schedule: games, ...(sport && { sport }) },
    known = E.ownResultScale(s) ? rows.filter(published) : [];
  return Math.max(...(known.length ? known : rows).map(g => E.opponentRating(s, g, 0)));
}
function addDays(date, days) {
  const [month, day, year] = date.split('/').map(Number),
    d = new Date(Date.UTC(year, month - 1, day + days));
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}/${d.getUTCFullYear()}`;
}
/** The four playoff games that follow the real schedule: drawn by the seed from its strongest schools, easiest first.
    Each row keeps the `standing` it was drawn by: the rating it plays at (ratingOf), since it has no real result.
    `sport` is the save's, for a sport that rates results on its own scale. */
export function playoffGames(games, seed, sport = null) {
  const standing = name => standingOf(games, name, sport),
    names = [...new Set(games.map(g => g.opponent))].sort(
      (a, b) => standing(b) - standing(a) || (a < b ? -1 : 1),
    ),
    field = names
      .slice(0, PLAYOFF_FIELD)
      .sort((a, b) => E.hashStr(`${seed}|playoff|${a}`) - E.hashStr(`${seed}|playoff|${b}`)),
    drawn = ROUND_IDS.map((_, i) => field[i % field.length]).sort(
      (a, b) => standing(a) - standing(b) || (a < b ? -1 : 1),
    ),
    last = games.at(-1),
    homeVenue = games.find(g => g.home !== false)?.venue ?? YOU;
  return ROUND_IDS.map((round, i) => {
    const opponent = drawn[i],
      home = E.hashStr(`${seed}|host|${round}`) % 2 === 0;
    return {
      date: addDays(last.date, WEEK_DAYS * (i + 1)),
      opponent,
      points: null,
      against: null,
      venue: home
        ? homeVenue
        : (games.find(g => g.opponent === opponent && g.home === false)?.venue ?? opponent),
      time: last.time ?? '',
      type: 'Postseason',
      home,
      generated: true,
      round,
      standing: standing(opponent),
    };
  });
}

const savePlayer = (p, id) => ({
  ...p,
  id,
  originalName: p.name,
  skill0: p.skill,
  energy: START.energy,
  morale: START.morale,
  gpa: START.gpa + (id % 4) * 0.2,
  injury: 0,
  starter: false,
  minutes: 0, // basketball's playing time: the shared pages read it, a new sport leaves it at 0
  points: 0,
  games: 0,
  stats: {},
});
/** Whether `height` is one ("6' 1\""): the shared layer writes "Tryout" for a player whose height it does not know
    (engine.js addWalkOn), and a sport gives such a player one (its adopt). */
export const hasHeight = height => /\d/.test(height ?? '');
const poolPlayer = (p, i) => ({
  ...savePlayer(p, POOL.firstId + i),
  year: 'Fictional prospect',
  height: hasHeight(p.height) ? p.height : 'Tryout', // the height the sport gave the prospect, kept when he signs
  energy: POOL.energy,
  gpa: POOL.gpa,
  cost: POOL.cost + i * POOL.costStep,
});
/* The athletic director's three goals (goals.js), with the regular-season wins asked for set from this schedule: two
   more than the qualifying gate, since basketball's targets are counted on its own, longer season. */
function goalsFor(s) {
  const { need, cut } = E.seasonPlan(s);
  return pickGoals(s).map(g => (g.id === 'wins' ? { ...g, target: Math.min(cut, need + 2) } : g));
}

/** A new season of `spec`'s sport from its data file: the level's real schedule and opponents, a fictional roster. */
export function createSeason(spec, data, name, difficulty = 'standard', seed = Date.now() >>> 0) {
  const level = levelOf(difficulty),
    team = teamOf(spec.id, data, level),
    games = structuredClone(team.games),
    schedule = [...games, ...playoffGames(games, seed, spec.id)],
    roster = spec.roster(level, seed);
  const s = {
    version: SAVE_VERSION,
    sport: spec.id,
    coach:
      String(name ?? '')
        .trim()
        .slice(0, 32) || 'Coach',
    difficulty,
    seed,
    seed0: seed,
    week: 0,
    tokens: START.tokens,
    fans: START.fans,
    chemistry: START.chemistry,
    actions: E.PREP_SLOTS,
    wins: 0,
    losses: 0,
    ties: 0,
    assistant: null,
    kit: 'home',
    trim: '#e9b858',
    finished: false,
    champion: false,
    scouted: false,
    conversation: false,
    results: [],
    level,
    standings: Object.fromEntries(
      [YOU, ...new Set(schedule.map(g => g.opponent))].map(school => [school, { name: school, w: 0, l: 0 }]),
    ),
    log: [],
    ripples: [],
    match: null,
    lastGame: null,
    players: roster.map(savePlayer),
    pool: spec.prospects(level, seed, roster).slice(0, POOL.size).map(poolPlayer),
    schedule,
    opponents: structuredClone(team.opponents ?? {}),
    sourceChecked: data.checkedAt,
    refPpg: Number.isFinite(team.refPointsPerGame) ? team.refPointsPerGame : null,
  };
  Object.assign(s, spec.extras(s));
  s.goals = goalsFor(s);
  spec.refresh(s);
  return s;
}

/* ---- the week's game ---- */

/** Fewer than the sport's minimum may play: { eligible, need, gpa, injured, tired } (engine.js shortRoster), else null. */
export function shortRoster(s, spec) {
  const out = s.players.filter(p => !E.eligible(p)),
    n = s.players.length - out.length;
  if (n >= spec.minPlayers) return null;
  const gpa = out.filter(p => p.gpa < E.GPA_LINE).length,
    injured = out.filter(p => p.gpa >= E.GPA_LINE && p.injury > 0).length;
  return { eligible: n, need: spec.minPlayers, gpa, injured, tired: out.length - gpa - injured };
}
/* The rating a schedule row plays at: engine.js opponentRating, but a generated playoff row is rated by the standing
   it was drawn by (playoffGames), with the run's edge on top as opponentRating adds it. */
function ratingOf(s, g, week) {
  if (!Number.isFinite(g.standing)) return E.opponentRating(s, g, week);
  return round1(g.standing + (week >= E.seasonPlan(s).cut ? E.TUNING.runEdge : 0));
}
/** The next game's opponent: the schedule's row with its rating (as the shared pages show it, engine.js
    opponentRating, for a real game; by its standing for a playoff game). */
export function nextOpponent(s) {
  const g = s.schedule[s.week];
  return g ? { ...g, rating: ratingOf(s, g, s.week) } : null;
}
/** The rating the opponent plays at this week: film study and the one-game edges (nextMods) come off it. */
export function matchRating(s, mods = s.nextMods) {
  const m = mods ?? {};
  return round1(
    nextOpponent(s).rating +
      (m.oppRating || 0) -
      ((m.offense || 0) + (m.defense || 0)) * MOD_EDGE -
      (s.scouted ? scoutEdge(s) : 0),
  );
}
const moraleMark = s => {
  s.moraleHistory = [...(s.moraleHistory || []), Math.round(E.mean(s.players, 'morale'))].slice(
    -E.MORALE_HISTORY,
  );
};

/**
 * Opens the week's game, as engine.js startMatch does: refused while the season is over, a game is on or the inbox
 * waits; the open break ends, a press room left pending costs its fans, the one-game modifiers are applied. Returns
 * what the sport needs to build its match ({ game, opp, home, kangs, rating, seed, playoff }), or { forfeit: result }
 * when too few may play, before the modifiers or once they are applied (the game is then already settled as a
 * forfeit), so the sport's match always has the sport's minimum.
 */
export function beginGame(s, spec) {
  if (s.finished) throw Error('This season is complete. Start a new season to play again.');
  if (s.match) throw Error('Finish the current game first.');
  if (s.pendingEvent) throw Error('Answer the coach’s inbox first.');
  const short = shortRoster(s, spec);
  E.endBreak(s);
  const mods = short ? null : s.nextMods;
  if (E.pressPending(s)) {
    s.fans = Math.max(E.FANS.floor, s.fans - E.PRESS_SKIP_FANS);
    E.log(s, 'Skipped the press conference. Fans −10.', 'pressSkip');
  }
  if (s.press) s.press.done = true;
  if (short) return { forfeit: forfeitGame(s, spec, short) };
  const rating = matchRating(s, mods);
  if (mods) {
    s.chemistry = cap(s.chemistry + (mods.chem || 0));
    for (const p of s.players) {
      p.morale = cap(p.morale + (mods.morale || 0));
      p.energy = cap(p.energy + (mods.energy || 0));
    }
    s.fans = Math.max(E.FANS.floor, s.fans + (mods.fans || 0));
  }
  s.nextMods = null;
  // the one-game edges can tire the team under the line (a press answer's energy): then too few may play after all
  const tired = shortRoster(s, spec);
  if (tired) return { forfeit: forfeitGame(s, spec, tired) };
  const g = s.schedule[s.week];
  E.random(s); // the game's own seed: the season's random state, moved on once
  E.log(s, `Kickoff vs ${g.opponent}.`, 'kickoff', { opp: g.opponent });
  return {
    game: s.week,
    opp: g.opponent,
    home: E.venueSide(s) === 'home',
    kangs: g.home === false ? 'away' : 'home',
    rating,
    seed: s.seed,
    playoff: s.week >= E.seasonPlan(s).cut,
  };
}

/* The league's games of the week (engine.js updateStandings). A tie is taken back out of the won and lost columns and
   counted in `t` for both schools. A league whose other games can be drawn too (`leagueDraws`) plays its own round. */
function recordStandings(s, opponent, won, tied) {
  if (s.leagueDraws) return recordDrawingRound(s, opponent, won, tied);
  E.updateStandings(s, opponent, won);
  if (!tied) return;
  s.standings[opponent].w--;
  s.standings[YOU].l--;
  for (const school of [opponent, YOU]) s.standings[school].t = (s.standings[school].t || 0) + 1;
}

/* The round of a league with draws (league.js leagueRound): a drawn game, the Kangs' or another, is in `t` for both. */
function recordDrawingRound(s, opponent, won, tied) {
  for (const [a, b, level] of leagueRound(Object.keys(s.standings), s.week, opponent, won, true)) {
    if (level || (tied && (a === YOU || b === YOU)))
      for (const school of [a, b]) s.standings[school].t = (s.standings[school].t || 0) + 1;
    else {
      s.standings[a].w++;
      s.standings[b].l++;
    }
  }
}

/**
 * Settles a finished game, as engine.js finish does. `game` is the sport's reading of it:
 *   us, them    the final score, the Kangs' first
 *   tied        true when nobody won (never in a playoff)
 *   won         optional: whether the Kangs won, when the score does not say (a level playoff game decided on penalty
 *               kicks); without it the higher score wins. Never with `tied`.
 *   shootout    optional: the penalty kicks that decided it, { us, them }, kept on the result
 *   played      { [player id]: { load: 0–1 share of a whole game, points, stats: { key: n } } } for who got on the field
 *   pog         the player of the game ({ id, ... }), if the sport names one
 *   extra       the sport's own fields of the result (its team stats, key moments...)
 * Returns the result (already in s.results); the week is closed and the next one's preparation open.
 */
export function settleGame(s, spec, game) {
  if (game.won !== undefined && typeof game.won !== 'boolean')
    throw Error(`${spec.id}: won is true or false`);
  if (game.tied && game.won !== undefined) throw Error(`${spec.id}: a game is either tied or won`);
  const { us, them, played } = game,
    tied = !!game.tied,
    won = game.won ?? (!tied && us > them),
    opp = nextOpponent(s),
    why = {
      chem: Math.round(s.chemistry),
      energy: Math.round(E.mean(s.players, 'energy')),
      scouted: !!s.scouted,
    },
    result = {
      ...opp,
      home: us,
      away: them,
      won,
      ...(tied && { tied }),
      ...(game.shootout && { shootout: { us: game.shootout.us, them: game.shootout.them } }),
      box: Object.fromEntries(Object.entries(played).map(([id, line]) => [id, line.points || 0])),
      line: {},
      events: [],
      ripples: s.ripples.filter(r => r.week === s.week),
      reason: `${why.scouted ? 'Scouting prepared your defensive reads. ' : ''}Team chemistry ${why.chem}; average energy ${why.energy}.`,
      why,
      week: s.week,
      ...game.extra,
    };
  if (game.pog) result.pog = game.pog;
  const bud = E.gameIncome(s, won, s.schedule[s.week]);
  result.budget = { income: bud.income, upkeep: bud.upkeep, travel: bud.travel, net: bud.net };
  s.results.push(result);
  if (tied) s.ties = (s.ties || 0) + 1;
  else won ? s.wins++ : s.losses++;
  recordStandings(s, opp.opponent, won, tied);
  s.tokens = Math.max(0, s.tokens + bud.net);
  s.fans = Math.max(E.FANS.floor, s.fans + (tied ? TIE_FANS : won ? E.FANS.win : E.FANS.loss));
  const regular = s.week < E.seasonPlan(s).cut,
    careful = s.assistant === 'recovery' ? 0.5 : 1;
  for (const p of s.players) {
    const line = played[p.id];
    if (line) {
      p.games++;
      p.points += line.points || 0;
      p.stats ??= {};
      for (const [key, n] of Object.entries(line.stats ?? {})) p.stats[key] = (p.stats[key] || 0) + n;
      p.energy = cap(p.energy - spec.gameEnergy * cap(line.load ?? 1, 0, 1));
      p.gpa = cap(p.gpa - E.gameGpaCost(s), 0, 4);
      if (E.random(s) < (p.energy < TIRED ? spec.injury.tired : spec.injury.base) * careful) {
        p.injury = spec.injury.weeks;
        if (regular) {
          s.tally ??= { injuries: 0, perfects: 0, full: 0 };
          s.tally.injuries = (s.tally.injuries || 0) + 1;
        }
        E.log(s, `${p.name}: simulated ankle strain. Recovery or rest required.`, 'injury', { name: p.name });
      }
    } else {
      p.energy = cap(p.energy + E.BENCH_REST);
      p.morale = cap(p.morale + BENCH_MORALE);
    }
    p.morale = cap(p.morale + (tied ? 0 : won ? E.WIN_MORALE : E.LOSS_MORALE));
    p.injury = Math.max(0, p.injury - 1);
    if (E.hasUpgrade(s, 'nutrition')) p.energy = cap(p.energy + E.UPG.nutrition);
    E.weekMarks(p);
  }
  const captain = s.captain == null ? null : s.players.find(p => p.id === s.captain);
  if (captain) {
    if (E.eligible(captain) && captain.morale >= 60) s.chemistry = cap(s.chemistry + 2);
    if (them - us >= spec.blowout) captain.morale = cap(captain.morale - 3);
  }
  moraleMark(s);
  if (tied)
    E.log(s, `DRAW ${us}–${them} vs ${opp.opponent}. ${result.reason}`, 'resultTie', {
      home: us,
      away: them,
      opp: opp.opponent,
    });
  else
    E.log(s, `${won ? 'WIN' : 'LOSS'} ${us}–${them} vs ${opp.opponent}. ${result.reason}`, 'result', {
      won,
      home: us,
      away: them,
      opp: opp.opponent,
      ...why,
    });
  E.log(
    s,
    `Budget: +${bud.income} income, −${bud.upkeep} assistant, −${bud.travel} travel (net ${bud.net}).`,
    'budget',
    { inc: bud.income, upkeep: bud.upkeep, travel: bud.travel, net: bud.net },
  );
  E.closeWeek(s, result, won);
  spec.refresh(s);
  return result;
}

/**
 * A game the Kangs cannot start (shortRoster): a loss by the sport's forfeit score, with its reason and no plays. As
 * engine.js forfeit: nobody played, so the week is a rest and costs no GPA; the locker room and the crowd take it as a
 * loss, and there is no gate. Uses no dice.
 */
export function forfeitGame(s, spec, short) {
  const opp = nextOpponent(s),
    { us, them } = spec.forfeitScore,
    result = {
      ...opp,
      home: us,
      away: them,
      won: false,
      forfeit: {
        eligible: short.eligible,
        gpa: short.gpa,
        injured: short.injured,
        tired: short.tired,
        need: short.need, // the sport's minimum, for the reason's words (narrative.js reasonText)
      },
      box: {},
      line: {},
      events: [],
      ripples: s.ripples.filter(r => r.week === s.week),
      reason: `Only ${short.eligible} of ${s.players.length} players could play; a team needs ${short.need} to start.`,
      week: s.week,
    };
  s.results.push(result);
  s.losses++;
  recordStandings(s, opp.opponent, false, false);
  s.fans = Math.max(E.FANS.floor, s.fans + E.FANS.loss);
  for (const p of s.players) {
    p.energy = cap(p.energy + E.BENCH_REST + (E.hasUpgrade(s, 'nutrition') ? E.UPG.nutrition : 0));
    p.morale = cap(p.morale + E.LOSS_MORALE);
    p.injury = Math.max(0, p.injury - 1);
    E.weekMarks(p);
  }
  moraleMark(s);
  E.log(s, `FORFEIT ${us}–${them} vs ${opp.opponent}. ${result.reason}`, 'forfeit', {
    opp: opp.opponent,
    n: short.eligible,
    need: short.need,
    gpa: short.gpa,
    home: us,
    away: them,
  });
  E.closeWeek(s, result, false);
  spec.refresh(s);
  return result;
}

/* ---- the bracket and the report card ---- */

/** The playoffs as basketball's bracket (engine.js runBracket), each round with its id (ROUND_IDS) and its name's
    locale key. */
export function bracket(s) {
  const b = E.runBracket(s);
  return {
    ...b,
    rounds: b.rounds.map((r, i) => {
      const id = s.schedule[b.cut + i].round ?? ROUND_IDS[i] ?? 'final';
      return { ...r, id, nameKey: `sportSeason.round.${id}`, generated: !!s.schedule[b.cut + i].generated };
    }),
  };
}
/* A draw in the coach grade's win rate (engine.js coachGrade): half a win, as a tie counts in a winning percentage. */
const DRAW_WIN_SHARE = 0.5;
/** The season's report card (engine.js seasonReport: record, coach grade, best win...), with the ties and the bracket.
    A draw is no loss: the toughest loss is basketball's rule on the games not drawn, and the grade counts it as half a
    win. */
export function reportCard(s) {
  const ties = s.ties || 0;
  return {
    ...E.seasonReport(s),
    ties,
    toughestLoss: E.seasonReport({ ...s, results: s.results.filter(r => !r.tied) }).toughestLoss,
    grade: E.coachGrade({ ...s, wins: s.wins + ties * DRAW_WIN_SHARE }),
    bracket: bracket(s),
  };
}

/* ---- the save's validator ---- */

const num = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const text = (v, max = 200) => typeof v === 'string' && v.length <= max;
const obj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const list = (a, max, each) => Array.isArray(a) && a.length <= max && a.every(each);
const opt = (v, ok) => v === undefined || ok(v);
const maybe = (v, ok) => v == null || ok(v);
const UINT32 = 4294967295;
const DATE = /^\d{1,2}\/\d{1,2}\/\d{4}$/;
const ID = /^[a-z0-9]{1,24}$/;
const MOD_KEYS = ['chem', 'morale', 'energy', 'fans', 'offense', 'defense', 'oppRating'];
const MOD_MOST = 40;
// A short key with a few scalar parameters (a log line's, a ripple's): nothing in a save can become markup.
const scalar = v => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v)) || text(v, 100);
const small = o => obj(o) && Object.keys(o).length <= 8 && Object.values(o).every(scalar);
const meta = o => opt(o.k, k => typeof k === 'string' && /^[a-zA-Z]{1,24}$/.test(k)) && opt(o.p, small);
const series = (a, lo, hi) => opt(a, v => list(v, 40, n => num(n, lo, hi)));
const asked = q =>
  obj(q) &&
  ID.test(q.id) &&
  opt(q.params, small) &&
  maybe(q.answer, a => typeof a === 'string' && ID.test(a));
const pressOk = (p, most) =>
  obj(p) && int(p.week, 0, 41) && typeof p.done === 'boolean' && list(p.questions, most, asked);

const gameOk = g =>
  obj(g) &&
  text(g.opponent, 100) &&
  typeof g.date === 'string' &&
  DATE.test(g.date) &&
  text(g.venue, 200) &&
  opt(g.time, v => text(v, 20)) &&
  opt(g.type, v => text(v, 40)) &&
  opt(g.home, v => typeof v === 'boolean') &&
  opt(g.neutral, v => typeof v === 'boolean') &&
  opt(g.generated, v => typeof v === 'boolean') &&
  opt(g.round, v => ROUND_IDS.includes(v)) &&
  opt(g.standing, v => num(v, 0, 100)) &&
  ((g.points === null && g.against === null) || (int(g.points, 0, 300) && int(g.against, 0, 300)));
const playerOk = (p, spec) =>
  obj(p) &&
  int(p.id, 0, 999) &&
  num(p.number, 0, 99) &&
  text(p.name, 36) &&
  text(p.originalName, 80) &&
  text(p.position, 40) &&
  text(p.year, 40) &&
  text(p.height, 40) &&
  ['skill', 'energy', 'morale'].every(k => num(p[k], 0, 100)) &&
  opt(p.skill0, v => num(v, 0, 100)) &&
  num(p.gpa, 0, 4) &&
  int(p.injury, 0, 10) &&
  typeof p.starter === 'boolean' &&
  int(p.minutes, 0, 200) &&
  num(p.points, 0, 100000) &&
  int(p.games, 0, 40) &&
  opt(
    p.stats, // a player the shared layer added (engine.js addWalkOn) has none until his first game
    line =>
      obj(line) && Object.keys(line).every(k => spec.statKeys.includes(k) && num(line[k], -100000, 100000)),
  ) &&
  series(p.hist, 0, 100) &&
  series(p.form, 0, 100) &&
  series(p.grades, 0, 4) &&
  opt(p.ceil, v => num(v, 35, 100)) &&
  opt(p.work, v => int(v, 1, 5)) &&
  spec.validPlayer(p);
const resultOk = (r, spec) =>
  obj(r) &&
  text(r.opponent, 100) &&
  text(r.date, 20) &&
  num(r.home, 0, 300) &&
  num(r.away, 0, 300) &&
  typeof r.won === 'boolean' &&
  opt(r.tied, v => typeof v === 'boolean') &&
  opt(r.shootout, k => obj(k) && int(k.us, 0, 100) && int(k.them, 0, 100)) &&
  int(r.week, 0, 40) &&
  text(r.reason, 500) &&
  list(r.events, 0, () => false) &&
  list(r.ripples, RIPPLES, x => obj(x) && text(x.detail, 500) && meta(x)) &&
  obj(r.box) &&
  Object.values(r.box).every(n => num(n, 0, 300)) &&
  obj(r.line) &&
  opt(r.why, w => obj(w) && num(w.chem, 0, 100) && num(w.energy, 0, 100) && typeof w.scouted === 'boolean') &&
  opt(r.kits, k => list(k, 8, v => text(v, 24))) &&
  opt(r.pog, p => obj(p) && int(p.id, 0, 999)) &&
  opt(r.budget, b => obj(b) && Object.values(b).every(n => num(n, -1000, 1000))) &&
  opt(
    r.forfeit,
    f =>
      obj(f) &&
      Object.keys(f).every(k => ['eligible', 'gpa', 'injured', 'tired', 'need'].includes(k)) &&
      ['eligible', 'gpa', 'injured', 'tired'].every(k => int(f[k], 0, spec.rosterMax)) &&
      opt(f.need, n => int(n, 1, spec.rosterMax)),
  ) &&
  (r.forfeit !== undefined || spec.validResult(r));
/* The coaching fields the shared pages write (engine.js, events.js, press.js), each optional. */
const sharedOk = (s, spec) =>
  maybe(s.captain, id => s.players.some(p => p.id === id)) &&
  maybe(
    s.nextMods,
    m => obj(m) && Object.keys(m).every(k => MOD_KEYS.includes(k) && num(m[k], -MOD_MOST, MOD_MOST)),
  ) &&
  maybe(s.pendingEvent, e => obj(e) && typeof e.id === 'string' && ID.test(e.id) && opt(e.params, small)) &&
  opt(s.eventLog, a =>
    list(
      a,
      60,
      e => obj(e) && int(e.week, 0, 41) && [e.id, e.choice].every(v => typeof v === 'string' && ID.test(v)),
    ),
  ) &&
  opt(
    s.upgrades,
    a => list(a, E.UPGRADES.length, k => E.UPGRADES.some(u => u.key === k)) && new Set(a).size === a.length,
  ) &&
  maybe(s.press, p => pressOk(p, 5)) &&
  maybe(s.pregame, p => pressOk(p, 3)) &&
  opt(s.breaksDone, a => list(a, E.BREAK_IDS.length, k => E.BREAK_IDS.includes(k))) &&
  opt(s.deferPre, v => typeof v === 'boolean') &&
  opt(s.goals, validGoals) &&
  opt(s.tally, o => obj(o) && Object.keys(o).length <= 6 && Object.values(o).every(n => int(n, 0, 1000))) &&
  opt(s.seenAch, a => list(a, 30, v => typeof v === 'string' && /^[a-zA-Z0-9]{1,24}$/.test(v))) &&
  opt(
    s.scoutedProspects,
    o => obj(o) && Object.entries(o).every(([k, v]) => /^\d{1,4}$/.test(k) && v === true),
  ) &&
  opt(s.unlockedKits, a => list(a, 8, v => text(v, 24))) &&
  opt(s.moraleHistory, a => list(a, E.MORALE_HISTORY, n => num(n, 0, 100))) &&
  validGear(s) &&
  // a sport with its own skill tree keeps its skills in the field basketball's moves are in
  (spec.skills ? validLearned(spec.skills, s) : validSkills(s));

/** A saved season of `spec`'s sport: never another sport's (a basketball save has no `sport` at all), every field of
    the right kind and in range, and the sport's own parts as it checks them. Never throws. */
export function validSeason(s, spec) {
  try {
    return !!(
      obj(s) &&
      s.sport === spec.id &&
      s.version === SAVE_VERSION &&
      text(s.coach, 32) &&
      Object.hasOwn(E.DIFFICULTIES, s.difficulty) &&
      ['varsity', 'jv', 'c'].includes(s.level) &&
      int(s.seed, 0, UINT32) &&
      int(s.seed0, 0, UINT32) &&
      ['finished', 'champion', 'scouted', 'conversation'].every(k => typeof s[k] === 'boolean') &&
      text(s.kit, 24) &&
      typeof s.trim === 'string' &&
      /^#[0-9a-f]{6}$/i.test(s.trim) &&
      num(s.tokens, 0, 100000) &&
      num(s.fans, 0, 1000000) &&
      num(s.chemistry, 0, 100) &&
      int(s.actions, 0, E.PREP_SLOTS) &&
      ['wins', 'losses', 'ties'].every(k => int(s[k], 0, 40)) &&
      [null, ...E.staff.map(a => a.key)].includes(s.assistant) &&
      list(s.schedule, 40, gameOk) &&
      s.schedule.length > ROUND_IDS.length &&
      int(s.week, 0, s.schedule.length) &&
      list(s.results, 40, r => resultOk(r, spec)) &&
      s.results.length === s.week &&
      obj(s.standings) &&
      Object.keys(s.standings).length <= 60 &&
      // a game settles into the rows of the Kangs and its opponent without a guard (recordStandings)
      [YOU, ...s.schedule.map(g => g.opponent)].every(school => Object.hasOwn(s.standings, school)) &&
      Object.values(s.standings).every(
        row =>
          obj(row) &&
          text(row.name, 100) &&
          int(row.w, 0, 40) &&
          int(row.l, 0, 40) &&
          opt(row.t, n => int(n, 0, 40)),
      ) &&
      list(s.players, spec.rosterMax, p => playerOk(p, spec)) &&
      s.players.length > 0 &&
      new Set(s.players.map(p => p.id)).size === s.players.length &&
      list(s.pool, POOL.size, p => playerOk(p, spec) && num(p.cost, 0, 1000)) &&
      obj(s.opponents) &&
      Object.values(s.opponents).every(
        o => obj(o) && list(o.players, 60, x => obj(x) && text(x.name, 80) && num(x.number, 0, 99)),
      ) &&
      opt(s.sourceChecked, v => text(v, 60)) &&
      maybe(s.refPpg, v => num(v, 0, 300)) &&
      list(s.log, E.LOG_MAX, l => obj(l) && text(l.text, 500) && int(l.week, 0, 41) && meta(l)) &&
      list(
        s.ripples,
        SEASON_RIPPLES,
        r => obj(r) && text(r.label, 100) && text(r.detail, 500) && int(r.week, 0, 40) && meta(r),
      ) &&
      sharedOk(s, spec) &&
      spec.validExtras(s) &&
      (s.match === null ||
        (obj(s.match) &&
          !s.finished &&
          s.match.game === s.week &&
          s.match.opp === s.schedule[s.week]?.opponent &&
          typeof s.match.home === 'boolean' &&
          ['home', 'away'].includes(s.match.kangs) &&
          num(s.match.rating, 0, 100) &&
          obj(s.match.m) &&
          spec.validMatch(s.match, s))) &&
      maybe(s.lastGame, g => obj(g) && spec.validLast(g))
    );
  } catch {
    return false;
  }
}
