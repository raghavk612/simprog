// Football's season: the fictional roster per level, the Kangs as an engine team built from the save, and the match
// adapters the live game page drives (docs/multisport/season-api.md). The season itself (the week, settling a game,
// the playoffs, the report card) is the shared layer's (../season.js); this file is what it needs to know about
// football. No DOM.
import * as E from '../../engine.js';
import { YOU } from '../../league.js';
import * as S from '../season.js';
import { skillBoost, flairOf } from '../skills.js';
import { SKILLS } from './skills.js';
import * as FB from './engine.js';
import { RULES, other } from './rules.js';
import { ATTRS, ROLE_WEIGHTS, OFFENSE, DEFENSE, buildLineup, rated, roleRating } from './players.js';
import { TACTICS } from './tactics.js';

/* The roster a level starts with, as its starters' rating. The schools it plays are rated about 72 (engine.js
   opponentRating), and practice lifts a roster to about 90 by the playoffs, the way basketball's does: the C Team
   starts level with its opponents, the Varsity well under, so the level sets how hard the regular season is. Over 300
   seeded seasons a coach who practises sensibly (tests/footballSeason.test.js `prepare`) reaches the playoffs in
   72 / 69 / 54 % of them (C Team / JV / Varsity) and wins the title in 15 / 20 / 14 %: four playoff games in a row
   against the schedule's strongest schools, each rated by its real result (../season.js playoffGames), are hard to
   win in football at any level. */
export const LEVEL = {
  c: { rating: 72, years: ['Freshman', 'Sophomore'] },
  jv: { rating: 62, years: ['Sophomore', 'Junior'] },
  varsity: { rating: 50, years: ['Junior', 'Senior'] },
};
const TRYOUT_EDGE = 5; // tryout prospects are rated this far over the roster: worth their price
const TRYOUT_POSITIONS = ['QB', 'RB', 'WR', 'OL', 'LB', 'CB'];
/* A listed height by position, in inches (a lineman is taller than a back), two either way by the player's name. */
const HEIGHT = { QB: 73, RB: 69, WR: 71, TE: 75, OL: 74, DL: 74, LB: 72, CB: 70, S: 71, K: 70, P: 71 };
/* The coach's standing game plan: what every game starts on (the live page changes it during a game with setTactic). */
export const STANDING_PLAN = {
  offense: 'balanced',
  defense: 'auto',
  fourth: 'balanced',
  tempo: 'auto',
  try: 'auto',
  timeouts: 'auto',
};
/* A player's season totals: what the engine credits in a box score (stats.js credit). */
export const STAT_KEYS = [
  ...['att', 'cmp', 'passYds', 'passTd', 'int', 'rushAtt', 'rushYds', 'rushTd'],
  ...['tgt', 'rec', 'recYds', 'recTd', 'tackles', 'sacks', 'defInt', 'defTd', 'fumRec', 'fumbles'],
  ...['retTd', 'punts', 'puntYds', 'fga', 'fgm', 'pata', 'patm', 'twoPt'],
];
/* In a match a one-way starter's energy falls by about this over a whole game (players.js FATIGUE): the share of it a
   player lost is the share of a game he played. Anyone who got on the field counts for a quarter of one at least. */
const FULL_GAME_DRAIN = 10;
const LEAST_LOAD = 0.25;
/* Team chemistry on the field: it moves the morale a player takes into the game, a fifth of a point for each point of
   chemistry over or under the season's starting 58. */
const CHEMISTRY = { par: S.START.chemistry, perPoint: 0.2 };
const KEY_MOMENTS = 24;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const round1 = n => Math.round(n * 10) / 10;

/* ---- the fictional roster ---- */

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
/** The level's fictional roster: two elevens, a kicker and depth (opponent.js), the same for the same seed. */
export function roster(level, seed) {
  const { rating, years } = LEVEL[level] ?? LEVEL.varsity;
  return FB.makeOpponent(YOU, rating, seed).players.map(p => generated(p, years));
}
/** Six tryout prospects, one at each of six positions, the cheapest first: nobody shares a name or a number with the
    roster. */
export function prospects(level, seed, team) {
  const { rating } = LEVEL[level] ?? LEVEL.varsity,
    names = new Set(team.map(p => p.name)),
    numbers = new Set(team.map(p => p.number)),
    camp = FB.makeOpponent(`${YOU} tryouts`, rating + TRYOUT_EDGE, seed).players.filter(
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

/* A player as the engine takes him: practice (and gear) since he joined moves every attribute by what his skill has
   gained, and his morale carries the team's chemistry. */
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
    energy: E.effectiveStat(s, p, 'energy'),
    morale: E.cap(E.effectiveStat(s, p, 'morale') + (s.chemistry - CHEMISTRY.par) * CHEMISTRY.perPoint),
  };
}
const canField = players => players.length >= RULES.onField;
/* The two elevens' average rating in their roles: the number the engine's win probability reads as a team's strength. */
function strength(players, lineup) {
  const sum = (slots, roles) => slots.reduce((total, i, slot) => total + rated(players[i], roles[slot]), 0);
  return round1((sum(lineup.off, OFFENSE) + sum(lineup.def, DEFENSE)) / (2 * RULES.onField));
}
/** The Kangs as the engine plays them: everyone who may play this week (engine.js eligible), with the team's rating
    (null when fewer than eleven can dress). */
export function kangsTeam(s, side = 'home') {
  const players = s.players.filter(p => p.attrs && E.eligible(p)).map(p => enginePlayer(s, p)),
    flair = flairOf(SKILLS, s);
  return {
    name: YOU,
    short: 'LW',
    side,
    rating: canField(players) ? strength(players, buildLineup(players)) : null,
    players,
    // the signature moves learned on the skill tree, for the engine (./flair.js): the field is left out with none
    ...(flair.length && { flair }),
  };
}
/** The depth chart from who may play now: the starters' ids by slot ({ off, def, k, p, kr }, players.js OFFENSE and
    DEFENSE name the slots), or null when fewer than eleven can dress. */
export function depthChart(s) {
  const { players } = kangsTeam(s);
  if (!canField(players)) return null;
  const lineup = buildLineup(players),
    id = i => players[i].id;
  return {
    off: lineup.off.map(id),
    def: lineup.def.map(id),
    k: id(lineup.k),
    p: id(lineup.p),
    kr: id(lineup.kr),
  };
}
/* A player the shared coaching layer added (an inbox walk-on: engine.js addWalkOn) has no football position: he gets
   one by his name, with the attributes it is played with at his skill and the rest well under, like any other, and
   a height for it (as does a prospect signed in a save from before prospects kept theirs). */
const WALK_ON_OTHER = 45;
function adopt(s) {
  for (const p of s.players) {
    if (!(p.pos && p.attrs)) {
      const pos = TRYOUT_POSITIONS[E.hashStr(p.name) % TRYOUT_POSITIONS.length],
        at = clamp(Math.round(p.skill), 1, 99);
      Object.assign(p, {
        pos,
        position: pos,
        attrs: Object.fromEntries(
          ATTRS.map(key => [key, ROLE_WEIGHTS[pos][key] ? at : Math.min(at, WALK_ON_OTHER)]),
        ),
        stats: p.stats ?? {},
      });
    }
    if (!S.hasHeight(p.height)) p.height = heightOf(p.name, p.pos);
  }
}
/* The save's derived fields: the depth chart and each player's `starter` (in one of the elevens, or the kicker or
   punter). */
function refresh(s) {
  adopt(s);
  s.depth = depthChart(s);
  const first = new Set(s.depth ? [...s.depth.off, ...s.depth.def, s.depth.k, s.depth.p] : []);
  for (const p of s.players) p.starter = first.has(p.id);
}

/* ---- reading a finished match ---- */

const pointsOf = line =>
  RULES.points.td * ((line.rushTd || 0) + (line.recTd || 0) + (line.retTd || 0) + (line.defTd || 0)) +
  RULES.points.fg * (line.fgm || 0) +
  RULES.points.pat * (line.patm || 0) +
  RULES.points.two * (line.twoPt || 0);
const statsOf = line => Object.fromEntries(STAT_KEYS.filter(key => line[key]).map(key => [key, line[key]]));
/* Who got on the field, and for how much of the game: anyone with a line in the box score, and anyone whose energy
   fell (a lineman has no line). */
function playedBy(s, match) {
  const lines = match.m.stats.players,
    played = {};
  for (const after of match.m.teams[match.kangs].players) {
    const p = s.players.find(x => x.id === after.id);
    if (!p) continue;
    const drain = E.effectiveStat(s, p, 'energy') - after.energy,
      line = lines[p.id];
    if (!line && drain <= 0) continue;
    played[p.id] = {
      load: clamp(drain / FULL_GAME_DRAIN, LEAST_LOAD, 1),
      points: line ? pointsOf(line) : 0,
      stats: line ? statsOf(line) : {},
    };
  }
  return played;
}
/* A line's worth, for the player of the game: yards, scores and the plays a defender makes. */
const lineScore = line =>
  ((line.passYds || 0) + (line.puntYds || 0) * 0.1) / 25 +
  ((line.rushYds || 0) + (line.recYds || 0)) / 10 +
  4 * (line.passTd || 0) +
  6 * ((line.rushTd || 0) + (line.recTd || 0) + (line.retTd || 0) + (line.defTd || 0)) +
  (line.tackles || 0) +
  2 * (line.sacks || 0) +
  4 * ((line.defInt || 0) + (line.fumRec || 0)) +
  3 * (line.fgm || 0) +
  (line.patm || 0) -
  2 * ((line.int || 0) + (line.fumbles || 0));
function playerOfGame(played) {
  let best = null;
  for (const [id, line] of Object.entries(played)) {
    const score = lineScore(line.stats);
    if (!best || score > best.score) best = { id: +id, score, line };
  }
  return best && { id: best.id, pts: best.line.points, stats: best.line.stats };
}
/* The most the Kangs trailed by: every event's score, the tries' too (the key moments leave the tries out, and a
   touchdown's score is before its try). The press room's comeback (press.js) reads it. */
const deficitOf = (events, us) =>
  events.reduce((most, e) => Math.max(most, e.score[other(us)] - e.score[us]), 0);
/* The game's drives from its events: who had the ball, from where, for how many plays and yards, and how it ended
   ('td', 'fg', 'missedFg', 'punt', 'int', 'fumble', 'downs', 'safety', or 'time' when a half ran out). A kickoff is
   no part of the drive it starts, unless it is returned for a touchdown: then it is the receiving side's whole drive,
   from no snap (from: null). */
function drivesOf(events) {
  const drives = [];
  for (const e of events) {
    const returned = e.kind === 'kickoff' && !!e.scored;
    if (!e.drive || ['period', 'timeout'].includes(e.kind) || (e.kind === 'kickoff' && !returned)) continue;
    let d = drives.at(-1);
    if (d?.n !== e.drive)
      drives.push(
        (d = returned
          ? { n: e.drive, side: e.scored.side, from: null, plays: 0, yards: 0, pts: 0, end: 'td' }
          : { n: e.drive, side: e.side, from: e.yardLine, plays: 0, yards: 0, pts: 0, end: 'time' }),
      );
    if (e.scored?.side === d.side) d.pts += e.scored.pts;
    if (e.side !== d.side || !e.down) continue;
    d.plays++;
    if (e.kind === 'punt') d.end = 'punt';
    else if (e.kind === 'fg') d.end = e.scored ? 'fg' : 'missedFg';
    else {
      d.yards += e.gain || 0;
      if (e.turnover) d.end = e.turnover;
      else if (e.scored) d.end = e.scored.side === d.side ? 'td' : 'safety';
    }
  }
  return drives;
}
/* What the results dialog shows (season-api.md): the final score, the engine's result (team and player stats, key
   moments), the drives, and the Kangs' win probability after every event. */
function lastGameOf(match, final, result) {
  const us = match.kangs,
    kangsWp = wp => (us === 'home' ? wp : Math.round((1 - wp) * 1000) / 1000);
  return {
    week: result.week,
    opp: match.opp,
    home: match.home,
    kangs: us,
    won: result.won,
    score: { us: final[us], them: final[other(us)] },
    overtime: final.overtime,
    final,
    drives: drivesOf(match.m.events),
    wp: match.m.events.map(e => ({ n: e.n, period: e.clock.period, sec: e.clock.sec, wp: kangsWp(e.wp) })),
    pog: result.pog ?? null,
    budget: result.budget,
  };
}

/* ---- the match adapters (the seam) ---- */

/**
 * Kicks off the next scheduled game: s.match = { m, game, opp, home, kangs, rating }. Refused while the season is
 * over, a game is on or the inbox waits (thrown, as engine.js startMatch). With fewer than eleven who may play the
 * game is forfeited instead: the forfeit's result is returned, s.match stays null and s.lastGame says so.
 */
function start(s) {
  refresh(s); // the depth chart as the roster stands at kickoff
  const go = S.beginGame(s, SPEC);
  if (go.forfeit) {
    s.lastGame = { week: go.forfeit.week, opp: go.forfeit.opponent, forfeit: go.forfeit.forfeit, won: false };
    return go.forfeit;
  }
  const kangs = kangsTeam(s, go.kangs),
    opponent = { ...FB.makeOpponent(go.opp, go.rating, s.seed0), side: other(go.kangs) },
    teams = go.kangs === 'home' ? { home: kangs, away: opponent } : { home: opponent, away: kangs },
    m = FB.createMatch({ ...teams, seed: go.seed, tactics: { [go.kangs]: s.tactics }, playoff: go.playoff });
  s.match = { m, game: go.game, opp: go.opp, home: go.home, kangs: go.kangs, rating: go.rating };
}
/** Settles the finished game (../season.js settleGame), sets s.lastGame for the results dialog and returns it. */
function finish(s) {
  const match = s.match;
  if (!match) throw Error('football: no game is being played');
  if (!FB.isOver(match.m)) throw Error('football: the game is not over yet');
  const final = FB.result(match.m),
    us = match.kangs,
    them = other(us),
    played = playedBy(s, match),
    result = S.settleGame(s, SPEC, {
      us: final[us],
      them: final[them],
      played,
      pog: playerOfGame(played),
      extra: {
        kangs: us,
        overtime: final.overtime,
        stats: { home: final.stats.team[us], away: final.stats.team[them] },
        keyMoments: final.keyMoments
          .slice(0, KEY_MOMENTS)
          .map(e => ({ n: e.n, clock: e.clock, side: e.side, kind: e.kind, text: e.text, score: e.score })),
        deficit: deficitOf(match.m.events, us),
      },
    });
  s.lastGame = lastGameOf(match, final, result);
  return s.lastGame;
}

/* ---- the save's validator: football's part ---- */

const num = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
const obj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const text = (v, max) => typeof v === 'string' && v.length <= max;
const SIDES = ['home', 'away'];
const PHASES = ['kickoff', 'scrimmage', 'try', 'over'];
const MOST_EVENTS = 1000;

const attrsOk = attrs => obj(attrs) && ATTRS.every(key => num(attrs[key], 1, 99));
/* A walk-on the inbox has just added has neither yet (adopt gives him both at the next kickoff). */
const validPlayer = p =>
  (p.pos === undefined && p.attrs === undefined) || (RULES.positions.includes(p.pos) && attrsOk(p.attrs));
const planOk = (plan, groups) =>
  obj(plan) &&
  groups.every(g => Object.hasOwn(TACTICS[g], plan[g])) &&
  Object.keys(plan).every(k => groups.includes(k) || k === 'call');
const PLAN_GROUPS = Object.keys(STANDING_PLAN);
/* The depth chart is derived (refresh: at kickoff and after every result), so between the two it may name a player the
   coach has since released: only its shape is checked. depthChart(s) draws it fresh. */
const playerId = id => int(id, 0, 999);
const depthOk = depth =>
  depth === null ||
  (obj(depth) &&
    ['off', 'def'].every(
      k => Array.isArray(depth[k]) && depth[k].length === RULES.onField && depth[k].every(playerId),
    ) &&
    ['k', 'p', 'kr'].every(k => playerId(depth[k])));
const validExtras = s => planOk(s.tactics, PLAN_GROUPS) && depthOk(s.depth);
const figure = n => num(n, -1000, 100000); // a count or a yardage in a box score (yards can be lost)
const teamLineOk = line => obj(line) && Object.keys(line).length <= 40 && Object.values(line).every(figure);
const validResult = r =>
  SIDES.includes(r.kangs) &&
  int(r.overtime, 0, 50) &&
  obj(r.stats) &&
  SIDES.every(side => teamLineOk(r.stats[side])) &&
  Array.isArray(r.keyMoments) &&
  r.keyMoments.length <= KEY_MOMENTS &&
  r.keyMoments.every(obj) &&
  (r.deficit === undefined || int(r.deficit, 0, 300));

const enginePlayerOk = p =>
  obj(p) &&
  (int(p.id, 0, 999) || text(p.id, 40)) &&
  text(p.name, 80) &&
  num(p.number, 0, 99) &&
  RULES.positions.includes(p.pos) &&
  attrsOk(p.attrs) &&
  num(p.energy, 0, 100) &&
  num(p.morale, 0, 100);
const lineupOk = (lineup, size) =>
  obj(lineup) &&
  ['off', 'def'].every(
    k =>
      Array.isArray(lineup[k]) &&
      lineup[k].length === RULES.onField &&
      lineup[k].every(i => int(i, 0, size - 1)),
  ) &&
  ['k', 'p', 'kr'].every(k => int(lineup[k], 0, size - 1)) &&
  Array.isArray(lineup.pinned) &&
  lineup.pinned.every(i => int(i, 0, size - 1));
const ballOk = b =>
  b === null ||
  (obj(b) &&
    SIDES.includes(b.side) &&
    num(b.yardLine, 0, 100) &&
    int(b.down, 0, RULES.downs) &&
    num(b.toGo, 0, 100) &&
    num(b.y, 0, RULES.fieldWidth));
const kickOk = k => k === null || (obj(k) && SIDES.includes(k.side) && num(k.from, 0, 100));
const overtimeOk = ot =>
  ot === null ||
  (obj(ot) &&
    int(ot.n, 1, 50) &&
    Array.isArray(ot.order) &&
    ot.order.length === 2 &&
    ot.order.every(x => SIDES.includes(x)) &&
    [0, 1].includes(ot.turn) &&
    num(ot.line, 1, 99) &&
    typeof ot.done === 'boolean');
// every play is a team's (Game day draws it by its side); a quarter's start or end is of none
const eventOk = e =>
  obj(e) &&
  int(e.n, 0, MOST_EVENTS) &&
  obj(e.clock) &&
  typeof e.kind === 'string' &&
  (SIDES.includes(e.side) || (e.side === null && e.kind === 'period')) &&
  obj(e.text) &&
  typeof e.text.key === 'string' &&
  (e.flair === undefined || (obj(e.flair) && typeof e.flair.key === 'string' && obj(e.flair.params))) &&
  obj(e.score) &&
  num(e.wp, 0, 1) &&
  (e.path === undefined || Array.isArray(e.path));
/* The live match: every field step() reads is there and of the right kind, so a damaged save is refused when it
   loads and never fails in the middle of a game. */
function validMatch(match, s) {
  const m = match.m;
  return (
    m.sport === FB.SPORT &&
    int(m.seed, 0, 4294967295) &&
    int(m.seedStart, 0, 4294967295) &&
    typeof m.over === 'boolean' &&
    typeof m.playoff === 'boolean' &&
    PHASES.includes(m.phase) &&
    obj(m.clock) &&
    int(m.clock.period, 1, 60) &&
    num(m.clock.sec, 0, RULES.periodSec) &&
    obj(m.score) &&
    obj(m.teams) &&
    obj(m.lineup) &&
    obj(m.tactics) &&
    obj(m.timeouts) &&
    obj(m.strength) &&
    SIDES.every(
      side =>
        num(m.score[side], 0, 300) &&
        obj(m.teams[side]) &&
        text(m.teams[side].name, 100) &&
        text(m.teams[side].short, 8) &&
        Array.isArray(m.teams[side].players) &&
        m.teams[side].players.length >= RULES.onField &&
        m.teams[side].players.length <= RULES.rosterMax &&
        m.teams[side].players.every(enginePlayerOk) &&
        (m.teams[side].flair === undefined ||
          (Array.isArray(m.teams[side].flair) &&
            m.teams[side].flair.every(key => typeof key === 'string'))) &&
        lineupOk(m.lineup[side], m.teams[side].players.length) &&
        planOk(m.tactics[side], PLAN_GROUPS) &&
        (m.tactics[side].call == null || Object.hasOwn(TACTICS.plays, m.tactics[side].call)) &&
        int(m.timeouts[side], 0, RULES.timeouts) &&
        num(m.strength[side], 0, 100),
    ) &&
    m.teams[match.kangs].players.every(p => s.players.some(x => x.id === p.id)) &&
    Array.isArray(m.events) &&
    m.events.length <= MOST_EVENTS &&
    m.events.every(eventOk) &&
    obj(m.stats) &&
    obj(m.stats.players) &&
    obj(m.stats.team) &&
    SIDES.every(side => teamLineOk(m.stats.team[side])) &&
    Object.values(m.stats.players).every(obj) &&
    ballOk(m.ball) &&
    kickOk(m.kick) &&
    overtimeOk(m.ot) &&
    int(m.drive, 0, MOST_EVENTS) &&
    num(m.rested, 0, MOST_EVENTS) &&
    typeof m.lastKey === 'string' &&
    SIDES.includes(m.firstKick)
  );
}
/* The results dialog's report kept with the last game (ui/views/results.js resultsReport), checked as far as the
   dialog reads it, so opening it again never throws on a damaged save, nor draws "undefined". */
const MOST_SECONDS = 100_000;
const MOST_OVERTIMES = 20;
const MOST_LEADERS = 5; // a group's leaders in the box score (ui/summary.js LEADERS: three at most)
/* A side's team row (ui/summary.js teamRow) as views/panels.js teamStatsHtml reads it: a number, or an object of
   these numbers. */
const REPORT_TEAM = {
  firstDowns: [],
  totalYards: [],
  rushing: ['att', 'yds'],
  passing: ['cmp', 'att', 'yds'],
  turnovers: [],
  thirdDown: ['made', 'att'],
  fourthDown: ['made', 'att'],
  sacked: [],
  punts: [],
  possession: [],
};
/* A leader's line (ui/summary.js leadersOf) as views/panels.js leadersHtml reads it: a name and these numbers. */
const REPORT_LEADERS = {
  passing: ['cmp', 'att', 'yds', 'td', 'int'],
  rushing: ['att', 'yds', 'td'],
  receiving: ['rec', 'yds', 'td'],
  defense: ['tackles', 'sacks', 'takeaways'],
};
const scoreOk = o => obj(o) && SIDES.every(side => num(o[side], 0, 300));
const pointOk = p => obj(p) && num(p.x, 0, MOST_SECONDS) && num(p.wp, 0, 1);
const teamRowOk = (value, keys) =>
  keys.length ? obj(value) && keys.every(k => figure(value[k])) : figure(value);
const leaderOk = keys => p => obj(p) && text(p.name, 80) && keys.every(k => figure(p[k]));
const boxSideOk = b =>
  obj(b) &&
  obj(b.team) &&
  Object.entries(REPORT_TEAM).every(([row, keys]) => teamRowOk(b.team[row], keys)) &&
  obj(b.leaders) &&
  Object.entries(REPORT_LEADERS).every(
    ([group, keys]) =>
      Array.isArray(b.leaders[group]) &&
      b.leaders[group].length <= MOST_LEADERS &&
      b.leaders[group].every(leaderOk(keys)),
  );
/* A drive's row (ui/summary.js driveSummary) as views/results.js driveRow reads it. */
const driveOk = d =>
  obj(d) &&
  SIDES.includes(d.side) &&
  int(d.period, 1, RULES.periods + MOST_OVERTIMES) &&
  num(d.sec, 0, MOST_SECONDS) &&
  (d.from === null || num(d.from, 0, 100)) &&
  int(d.plays, 0, MOST_EVENTS) &&
  figure(d.yards) &&
  num(d.time, 0, MOST_SECONDS) &&
  text(d.result, 20) &&
  scoreOk(d.score);
const reportOk = r =>
  obj(r) &&
  SIDES.includes(r.side) &&
  obj(r.teams) &&
  SIDES.every(side => obj(r.teams[side]) && text(r.teams[side].name, 100) && text(r.teams[side].short, 8)) &&
  scoreOk(r.score) &&
  (r.winner === null || SIDES.includes(r.winner)) &&
  int(r.overtime, 0, MOST_OVERTIMES) &&
  obj(r.box) &&
  SIDES.every(side => boxSideOk(r.box[side])) &&
  Array.isArray(r.drives) &&
  r.drives.length <= MOST_EVENTS &&
  r.drives.every(driveOk) &&
  obj(r.wp) &&
  Array.isArray(r.wp.points) &&
  r.wp.points.length <= MOST_EVENTS + 1 &&
  r.wp.points.every(pointOk) &&
  Array.isArray(r.wp.marks) &&
  r.wp.marks.length <= MOST_EVENTS &&
  r.wp.marks.every(k => pointOk(k) && SIDES.includes(k.side)) &&
  num(r.wp.total, 1, MOST_SECONDS) &&
  typeof r.wp.overtime === 'boolean';
const validLast = g =>
  (g.report === undefined || reportOk(g.report)) &&
  int(g.week, 0, 40) &&
  text(g.opp, 100) &&
  typeof g.won === 'boolean' &&
  (g.forfeit !== undefined
    ? obj(g.forfeit)
    : SIDES.includes(g.kangs) &&
      obj(g.score) &&
      num(g.score.us, 0, 300) &&
      num(g.score.them, 0, 300) &&
      obj(g.final) &&
      obj(g.final.stats) &&
      Array.isArray(g.final.keyMoments) &&
      Array.isArray(g.drives) &&
      g.drives.length <= MOST_EVENTS &&
      Array.isArray(g.wp) &&
      g.wp.length <= MOST_EVENTS &&
      g.wp.every(x => obj(x) && num(x.wp, 0, 1)));

/* ---- what the shared layer and the registry take ---- */

export const SPEC = {
  id: FB.SPORT,
  minPlayers: RULES.onField, // NFHS Rule 1-1: a team needs eleven to start
  rosterMax: RULES.rosterMax,
  /* NFHS football records a forfeit 1–0 (from memory of the rule book, not read in the current edition: check before
     relying on the number). */
  forfeitScore: { us: 0, them: 1 },
  blowout: 21, // three scores
  gameEnergy: 8, // what a whole game costs, as basketball's does
  /* About one player in two games is hurt and misses the next one: a football squad plays some 25 a game, so the
     chance each carries is under basketball's (0.025, engine.js finish) for a like share of the roster. */
  injury: { base: 0.01, tired: 0.04, weeks: 2 },
  statKeys: STAT_KEYS,
  skills: SKILLS, // the skill tree a save's `skills` are checked against (../skills.js validLearned)
  roster,
  prospects,
  extras: () => ({ tactics: { ...STANDING_PLAN }, depth: null }),
  refresh,
  adopt, // a player the shared layer added gets his position and attributes (the inbox, at once)
  validPlayer,
  validExtras,
  validMatch,
  validResult,
  validLast,
};
/* The shared roster actions (engine.js recruit, addWalkOn, release, the inbox's walk-ons) keep football's limits. */
E.setSportRoster(SPEC.id, SPEC);

export const createGame = (data, name, difficulty, seed) =>
  S.createSeason(SPEC, data, name, difficulty, seed);
export const validSave = s => S.validSeason(s, SPEC);
export const match = { start, finish, team: s => kangsTeam(s) };
export const positions = RULES.positions;
/* A player's season totals (STAT_KEYS, on p.stats) and the team's line in a result (result.stats.home is the Kangs'). */
export const stats = { player: STAT_KEYS, pointsOf };
export const bracket = S.bracket;
export const reportCard = S.reportCard;
