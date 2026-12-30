// Soccer's part of the save's validator that looks inside a match: the live one (s.match.m, the engine's own object)
// and the last one's report (s.lastGame). Every field step() and result() read is there and of the right kind, so a
// damaged save is refused when it loads and never fails in the middle of a game. season.js hands these to the shared
// validator (../season.js validSeason). Pure; nothing here throws on its own (validSeason catches what does).
import { SPORT, RULES, SIDES, SHOT_KINDS } from './rules.js';
import { TACTICS, DEFAULT_TACTICS } from './tactics.js';
import { ATTRS } from './players.js';
import { GRID } from './grid.js';
import { TEAM_KEYS } from './stats.js';

export const num = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
export const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
export const obj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const text = (v, max) => typeof v === 'string' && v.length <= max;
const list = (a, max, each) => Array.isArray(a) && a.length <= max && a.every(each);
const UINT32 = 4294967295;
const PHASES = ['kickoff', 'play', 'shootout', 'over'];
const NEXT_KINDS = ['restart', 'counter', 'corner', 'freekick', 'penalty', 'won'];
const PUT = [undefined, 'kickOff', 'throwIn', 'goalKick', 'freeKick']; // how a dead ball is put into play (attack.js openPlay)
const STOPPAGES = ['period', 'card', 'throwIn', 'goalKick', 'corner', 'goal'];
const LAST_PERIOD = RULES.periods + RULES.overtime.periods + 1; // the kicks from the mark have a period of their own
/* The longest a player can have been on: every period to its end. Overtime was ten minutes a period until 2026-12-25,
   and a playoff match saved in one of those still loads. */
const OVERTIME_SAVED = Math.max(RULES.overtime.periodSec, 10 * 60);
const MOST_SECONDS = RULES.periods * RULES.periodSec + RULES.overtime.periods * OVERTIME_SAVED;
const MOST_MINUTES = MOST_SECONDS / 60;
const MOST_EVENTS = 1200;
const MOST_KICKS = 400;
const MOST_GOALS = 99;
const PLAN_GROUPS = Object.keys(DEFAULT_TACTICS).filter(group => group !== 'tweaks');

export const attrsOk = attrs => obj(attrs) && ATTRS.every(key => num(attrs[key], 1, 99));
const tweaksOk = tweaks =>
  list(tweaks, Object.keys(TACTICS.tweaks).length, key => Object.hasOwn(TACTICS.tweaks, key)) &&
  new Set(tweaks).size === tweaks.length;
/** A plan as createMatch takes it: every group with one of the table's own names, the tweaks a list of them. */
export const planOk = plan =>
  obj(plan) &&
  PLAN_GROUPS.every(group => typeof plan[group] === 'string' && Object.hasOwn(TACTICS[group], plan[group])) &&
  tweaksOk(plan.tweaks) &&
  Object.keys(plan).every(key => key === 'tweaks' || PLAN_GROUPS.includes(key));

const side = v => SIDES.includes(v);
const both = ok => SIDES.every(ok);
const enginePlayerOk = p =>
  obj(p) &&
  (int(p.id, 0, 999) || (text(p.id, 40) && !(p.id in {}))) && // his line of the box score is kept under it
  text(p.name, 80) &&
  num(p.number, 0, 99) &&
  RULES.positions.includes(p.pos) &&
  attrsOk(p.attrs) &&
  num(p.energy, 0, 100) &&
  num(p.morale, 0, 100);
const teamOk = team =>
  obj(team) &&
  text(team.name, 100) &&
  text(team.short, 8) &&
  Array.isArray(team.players) &&
  team.players.length >= RULES.minPlayers &&
  team.players.length <= RULES.rosterMax &&
  team.players.every(enginePlayerOk) &&
  // the signature moves a team has learned (flair.js): a few of the tree's keys, or the field is not there
  (team.flair === undefined || list(team.flair, 20, key => text(key, 24)));
/* The eleven: indexes into the team's players (null: nobody), nobody twice, somebody at least; and who is off, pinned
   or waiting. How many is not asked: a side can be short by the players sent off and, until its next stoppage, by those
   cautioned with nobody to come on for them (subs.js). */
function lineupOk(lineup, size) {
  const index = i => int(i, 0, size - 1),
    indexes = a => list(a, size, index);
  if (!obj(lineup) || !Array.isArray(lineup.slots) || lineup.slots.length !== RULES.onField) return false;
  const on = lineup.slots.filter(i => i !== null);
  return (
    on.every(index) &&
    on.length > 0 &&
    new Set(on).size === on.length &&
    indexes(lineup.off) &&
    indexes(lineup.pinned) &&
    indexes(lineup.wait) &&
    int(lineup.auto, 0, MOST_EVENTS)
  );
}
/** A team's line of the box score: every figure the engine keeps (stats.js TEAM_KEYS), which the season's result, the
    press room and the pages read, and any other a number too. */
export const teamLineOk = line =>
  obj(line) &&
  Object.keys(line).length <= 40 &&
  TEAM_KEYS.every(key => Object.hasOwn(line, key)) &&
  Object.values(line).every(n => num(n, 0, 100000));
/* A player's: who he is, and counts. They are added to his season's totals, so a count is a number of nothing or
   more; only the threat of his moves can come out under nothing. */
const LINE_WORDS = ['side', 'name', 'pos'];
const LINE_SIGNED = ['threat'];
const playerLineOk = line =>
  obj(line) &&
  Object.keys(line).length <= 40 &&
  SIDES.includes(line.side) &&
  text(line.name, 80) &&
  RULES.positions.includes(line.pos) &&
  Object.entries(line).every(
    ([key, v]) => LINE_WORDS.includes(key) || num(v, LINE_SIGNED.includes(key) ? -1000 : 0, 100000),
  );
const zoneOk = z => int(z, 0, GRID.cols * GRID.rows - 1);
/* What the next phase begins with. A loose ball is nobody's yet: it says whose frame its place is in (`by`), not whose
   ball it is; every other kind is a team's (`side`), and a ball just won (`won`) is where it was won. */
const nextOk = next =>
  next === null ||
  (obj(next) && next.kind === 'loose' && side(next.by) && zoneOk(next.zone) && next.put === undefined) ||
  (obj(next) &&
    side(next.side) &&
    NEXT_KINDS.includes(next.kind) &&
    PUT.includes(next.put) &&
    (zoneOk(next.zone) || (next.zone === undefined && next.kind !== 'won')) &&
    (next.kind !== 'freekick' || (num(next.x, 0, 100) && num(next.y, 0, 100) && next.zone !== undefined)));
const stoppageOk = stop =>
  stop === null || (obj(stop) && STOPPAGES.includes(stop.kind) && (stop.side === null || side(stop.side)));
function shootoutOk(s, m) {
  if (s === null) return true;
  const sized = name => m.teams[name].players.length;
  return (
    obj(s) &&
    side(s.first) &&
    typeof s.done === 'boolean' &&
    obj(s.goals) &&
    obj(s.taken) &&
    obj(s.order) &&
    obj(s.chance) &&
    Math.abs(s.taken.home - s.taken.away) <= 1 && // the teams kick in turn
    !(s.done && s.goals.home === s.goals.away) &&
    both(
      name =>
        int(s.taken[name], 0, MOST_KICKS) &&
        int(s.goals[name], 0, s.taken[name]) &&
        Array.isArray(s.order[name]) &&
        s.order[name].length >= 1 &&
        s.order[name].length <= RULES.onField &&
        s.order[name].every(i => int(i, 0, sized(name) - 1)) &&
        Array.isArray(s.chance[name]) &&
        s.chance[name].length === s.order[name].length &&
        s.chance[name].every(p => num(p, 0, 1)),
    )
  );
}
/* A count a side: a score, or the kicks from the mark. */
const countOk = (score, most) => obj(score) && both(name => int(score[name], 0, most));
/* A line of the play-by-play: its key, and names and numbers for its words. */
const lineOk = line =>
  obj(line) &&
  typeof line.key === 'string' &&
  obj(line.params) &&
  Object.values(line.params).every(v => text(v, 100) || Number.isFinite(v));
/* A point of the ball's path. A ball over the line ends on it, and a clearance may be drawn a little past it. */
const OFF_PITCH = 50;
const pointOk = p =>
  obj(p) &&
  num(p.x, -OFF_PITCH, 100 + OFF_PITCH) &&
  num(p.y, -OFF_PITCH, 100 + OFF_PITCH) &&
  num(p.t, 0, 1000);
/* A shot's chance: its parts are read apart, so each is a number (chance.js). A part alone can be past 100 points
   either way (a centre-back's shot at a fine keeper): only what they sum to is a probability. */
const chanceOk = c =>
  obj(c) &&
  num(c.base, 0, 1) &&
  num(c.p, 0, 1) &&
  typeof c.made === 'boolean' &&
  list(c.factors, 20, f => obj(f) && typeof f.key === 'string' && Number.isFinite(f.pp));
/* An event is read again after a reload: the pitch draws its path, the shot map and the xG timeline add its shots up
   and the kicks from the mark are counted from it. Only a whistle belongs to neither side. */
const eventOk = e =>
  obj(e) &&
  int(e.n, 0, MOST_EVENTS) &&
  obj(e.clock) &&
  int(e.clock.period, 1, LAST_PERIOD) &&
  int(e.minute, 1, MOST_MINUTES) &&
  (side(e.side) || (e.side === null && e.kind === 'period')) &&
  typeof e.kind === 'string' &&
  lineOk(e.text) &&
  (e.flair === undefined || lineOk(e.flair)) &&
  Array.isArray(e.players) &&
  countOk(e.score, MOST_GOALS) &&
  num(e.wp, 0, 1) &&
  (e.path === undefined || (Array.isArray(e.path) && e.path.every(pointOk))) &&
  (e.chance === undefined || (chanceOk(e.chance) && num(e.xg, 0, 1))) &&
  (e.shootout === undefined || countOk(e.shootout, MOST_KICKS)) &&
  (e.kind !== 'pk' || (e.chance !== undefined && e.shootout !== undefined));
/** A key moment as a result keeps it (season.js finish): the event's minute, side, kind, words and score. */
export const momentOk = e =>
  obj(e) &&
  int(e.n, 0, MOST_EVENTS) &&
  int(e.minute, 1, MOST_MINUTES) &&
  (e.side === null || side(e.side)) &&
  typeof e.kind === 'string' &&
  lineOk(e.text) &&
  countOk(e.score, MOST_GOALS);

/* Where the match is, told in one voice: over in its last phase only, at the kicks only with a record of them, and a
   playoff never over without a winner (season.js finish settles it as won or lost). */
const level = m => m.score.home === m.score.away && m.shootout?.goals.home === m.shootout?.goals.away;
const stageOk = m =>
  m.over === (m.phase === 'over') &&
  (m.phase !== 'shootout' || m.shootout !== null) &&
  !(m.over && m.playoff && level(m));

/** The live match (s.match = { m, kangs, ... }): the engine's object, whole and in range, and the Kangs' side of it
    made of players the save has. */
export function validMatch(match, s) {
  const m = match.m,
    sized = name => m.teams[name].players.length,
    index = name => i => int(i, 0, sized(name) - 1);
  return (
    m.sport === SPORT &&
    int(m.seed, 0, UINT32) &&
    int(m.seedStart, 0, UINT32) &&
    ['over', 'playoff', 'golden', 'dead'].every(key => typeof m[key] === 'boolean') &&
    (m.abandoned === undefined || (m.over && side(m.abandoned))) &&
    PHASES.includes(m.phase) &&
    obj(m.clock) &&
    int(m.clock.period, 1, LAST_PERIOD) &&
    num(m.clock.sec, 0, RULES.periodSec) &&
    typeof m.lastKey === 'string' &&
    side(m.firstKick) &&
    [m.score, m.teams, m.tactics, m.ai, m.plan, m.lineup, m.strength, m.pending].every(obj) &&
    [m.yellow, m.reds, m.secs, m.threat, m.subsNow, m.stats].every(obj) &&
    both(
      name =>
        int(m.score[name], 0, MOST_GOALS) &&
        teamOk(m.teams[name]) &&
        planOk(m.tactics[name]) &&
        typeof m.ai[name] === 'boolean' &&
        obj(m.plan[name]) &&
        Object.hasOwn(TACTICS.pressing, m.plan[name].pressing) &&
        Object.hasOwn(TACTICS.tempo, m.plan[name].tempo) &&
        tweaksOk(m.plan[name].tweaks) &&
        lineupOk(m.lineup[name], sized(name)) &&
        num(m.strength[name], 0, 100) &&
        list(
          m.pending[name],
          RULES.rosterMax,
          change => Array.isArray(change) && change.length === 2 && change.every(index(name)),
        ) &&
        list(m.yellow[name], RULES.rosterMax, index(name)) &&
        int(m.reds[name], 0, RULES.onField) &&
        Array.isArray(m.secs[name]) &&
        m.secs[name].length === sized(name) &&
        m.secs[name].every(secs => num(secs, 0, MOST_SECONDS)) &&
        (m.inGoal === undefined ||
          (obj(m.inGoal) &&
            Array.isArray(m.inGoal[name]) &&
            m.inGoal[name].length === sized(name) &&
            m.inGoal[name].every(secs => num(secs, 0, MOST_SECONDS)))) &&
        list(m.threat[name], MOST_MINUTES + 1, value => num(value, 0, 1)) &&
        int(m.subsNow[name], 0, RULES.rosterMax),
    ) &&
    m.teams[match.kangs].players.every(p => s.players.some(x => x.id === p.id)) &&
    obj(m.stats.team) &&
    both(name => teamLineOk(m.stats.team[name])) &&
    obj(m.stats.players) &&
    Object.values(m.stats.players).every(playerLineOk) &&
    nextOk(m.next) &&
    stoppageOk(m.stoppage) &&
    (m.booking === null ||
      (obj(m.booking) &&
        side(m.booking.side) &&
        index(m.booking.side)(m.booking.index) &&
        typeof m.booking.red === 'boolean')) &&
    (m.forced === null ||
      (obj(m.forced) &&
        side(m.forced.side) &&
        index(m.forced.side)(m.forced.out) &&
        index(m.forced.side)(m.forced.into))) &&
    shootoutOk(m.shootout, m) &&
    stageOk(m) &&
    list(m.events, MOST_EVENTS, eventOk)
  );
}

const kicksOk = k => k === undefined || (obj(k) && int(k.us, 0, MOST_KICKS) && int(k.them, 0, MOST_KICKS));
const shotOk = shot =>
  obj(shot) &&
  int(shot.n, 0, MOST_EVENTS) &&
  int(shot.minute, 1, MOST_MINUTES) &&
  side(shot.side) &&
  num(shot.x, 0, 100) &&
  num(shot.y, 0, 100) &&
  num(shot.xg, 0, 1) &&
  SHOT_KINDS.includes(shot.kind);
const xgOk = row =>
  obj(row) &&
  int(row.minute, 1, MOST_MINUTES) &&
  side(row.side) &&
  num(row.xg, 0, 1) &&
  typeof row.goal === 'boolean' &&
  num(row.home, 0, MOST_GOALS) &&
  num(row.away, 0, MOST_GOALS);
/** The last game's report (s.lastGame): a forfeit's short record, or everything the results dialog draws. */
export const validLast = g =>
  int(g.week, 0, 40) &&
  text(g.opp, 100) &&
  typeof g.won === 'boolean' &&
  (g.forfeit !== undefined
    ? obj(g.forfeit)
    : side(g.kangs) &&
      typeof g.tied === 'boolean' &&
      !(g.tied && g.won) &&
      obj(g.score) &&
      int(g.score.us, 0, MOST_GOALS) &&
      int(g.score.them, 0, MOST_GOALS) &&
      kicksOk(g.shootout) &&
      int(g.overtime, 0, RULES.overtime.periods) &&
      obj(g.final) &&
      obj(g.final.stats) &&
      obj(g.final.stats.team) &&
      both(name => teamLineOk(g.final.stats.team[name])) &&
      obj(g.final.stats.players) &&
      Object.values(g.final.stats.players).every(playerLineOk) &&
      list(g.final.keyMoments, MOST_EVENTS, eventOk) &&
      list(g.shots, MOST_EVENTS, shotOk) &&
      list(g.xg, MOST_EVENTS, xgOk) &&
      obj(g.momentum) &&
      both(name => list(g.momentum[name], MOST_MINUTES + 1, value => num(value, 0, 1))));
