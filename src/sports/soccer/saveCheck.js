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
const NEXT_KINDS = ['restart', 'counter', 'corner', 'freekick', 'penalty'];
const STOPPAGES = ['period', 'card', 'throwIn', 'goalKick', 'corner', 'goal'];
const LAST_PERIOD = RULES.periods + RULES.overtime.periods + 1; // the kicks from the mark have a period of their own
const MOST_SECONDS = RULES.periods * RULES.periodSec + RULES.overtime.periods * RULES.overtime.periodSec;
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
  (int(p.id, 0, 999) || text(p.id, 40)) &&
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
  team.players.every(enginePlayerOk);
/* The eleven: indexes into the team's players (null: nobody), nobody twice; and who is off, pinned or waiting. */
function lineupOk(lineup, size) {
  const index = i => int(i, 0, size - 1),
    indexes = a => list(a, size, index);
  if (!obj(lineup) || !Array.isArray(lineup.slots) || lineup.slots.length !== RULES.onField) return false;
  const on = lineup.slots.filter(i => i !== null);
  return (
    on.every(index) &&
    new Set(on).size === on.length &&
    indexes(lineup.off) &&
    indexes(lineup.pinned) &&
    indexes(lineup.wait) &&
    int(lineup.auto, 0, MOST_EVENTS)
  );
}
/** A team's line of a box score: every key the engine keeps (stats.js TEAM_KEYS) and nothing but numbers. */
export const teamLineOk = line =>
  obj(line) &&
  Object.keys(line).length <= 40 &&
  Object.values(line).every(n => num(n, 0, 100000)) &&
  TEAM_KEYS.every(key => Object.hasOwn(line, key));
const playerLineOk = line =>
  obj(line) &&
  Object.keys(line).length <= 40 &&
  Object.values(line).every(v => text(v, 80) || num(v, -1000, 100000));
const nextOk = next =>
  next === null ||
  (obj(next) &&
    side(next.side) &&
    NEXT_KINDS.includes(next.kind) &&
    (next.zone === undefined || int(next.zone, 0, GRID.cols * GRID.rows - 1)) &&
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
    both(
      name =>
        int(s.goals[name], 0, MOST_KICKS) &&
        int(s.taken[name], 0, MOST_KICKS) &&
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
const textOk = t => obj(t) && typeof t.key === 'string' && obj(t.params);
const scoreOk = score => obj(score) && both(name => int(score[name], 0, MOST_GOALS));
/** A key moment as a result keeps it (season.js finish): the Journal reads each of these. */
export const keyMomentOk = e =>
  obj(e) &&
  int(e.n, 0, MOST_EVENTS) &&
  int(e.minute, 1, MOST_MINUTES) &&
  (e.side === null || side(e.side)) &&
  typeof e.kind === 'string' &&
  textOk(e.text) &&
  (e.score === undefined || scoreOk(e.score));
const eventOk = e =>
  obj(e) &&
  int(e.n, 0, MOST_EVENTS) &&
  obj(e.clock) &&
  int(e.clock.period, 1, LAST_PERIOD) &&
  int(e.minute, 1, MOST_MINUTES) &&
  (side(e.side) || (e.side === null && e.kind === 'period')) && // a shot or a card is a side's (ui/model.js tallyOf)
  typeof e.kind === 'string' &&
  textOk(e.text) &&
  Array.isArray(e.players) &&
  obj(e.score) &&
  num(e.wp, 0, 1) &&
  (e.path === undefined || Array.isArray(e.path)) &&
  (e.chance === undefined || (obj(e.chance) && num(e.chance.p, 0, 1) && Array.isArray(e.chance.factors)));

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
