// Soccer for KANGS: the match engine. Pure and seeded: no DOM, no clock of the machine, randomness only through
// random(m). One call to step(m) is one event (a phase of play, a set piece, a card, a substitution, a change of
// tactics by the other bench, or a whistle), and the play-by-play line, the ball's path, the box score and "Why
// that shot?" all come from that one record. docs/multisport/engine-contract.md is the contract; rules.js has the
// rules of the game with their sources.
//
// Besides the contract's n, clock (seconds played in the period), side (the team with the ball, or the team a
// card, a change or a kick belongs to; null for a whistle, except the last one of a shootout: its winner, and an
// abandoned match's: the team that could not go on), kind,
// text, players, score, chance and path, an event carries:
//   from       how the phase began: 'open', 'counter', 'corner', 'freekick', 'penalty' or 'shootout'
//   xg, zone   a shot's chance by place alone (the chance's base), and the zone of the threat grid the phase ended
//              in (0–95: column × 8 + row, in the acting team's frame: column 11 is the opponent's goal line)
//   threat     the expected threat the attack's moves added; lane: 'left' | 'center' | 'right' (the team's own)
//   header, distance (metres), penalty (the foul gave one), foulBy (the side that fouled), card ('yellow',
//   'second' or 'red'), period ('half', 'full', 'overtime', 'overtimeBreak', 'shootout', 'final', 'abandoned':
//   a team was cut under seven, and the event's side is that team), shootout
//   ({ home, away } after a kick from the mark), tactic (what the other bench changed), wonHigh (the ball was won
//   in the winner's attacking half: a counter follows)
//   stoppage   on a phase that ends with the ball dead: { kind: 'throwIn' | 'goalKick' | 'corner' | 'goal', side }
//              (side: the team that restarts play). Who may change at it depends on the kind (subs.js)
//   forced     on a 'sub': the change a caution forced (NFHS 3-3-1: the cautioned player leaves the field). A 'sub'
//              with one player and the line 'sub.back' is a player back on for a team that was a man short for one
//   minute     the minute of the match, from 1
//   wp         the home team's win probability after the event (stats.js winProb)
//   flair      a signature move a player made in it (flair.js): its own line { key, params }, told before the play's
// Kinds: kickoff, goal, save, miss, block, tackle, intercept, out, offside, clear, claim, foul, card, sub, tactic,
// period, pk. A path is in pitch units, home attacking left to right; a point's action is how the ball leaves it
// (pass, carry, through, long, cross, corner, shot) or how the phase ended there (goal, save, miss, block, out,
// offside, foul, tackle, intercept, clear, claim, loose).
import { random } from '../../engine.js';
import { SPORT, RULES, SIDES, other } from './rules.js';
import { TACTICS, DEFAULT_TACTICS } from './tactics.js';
import { makeOpponent } from './opponent.js';
import { scramble } from './seed.js';
import { ATTRS, FATIGUE, assign, buildLineup, drainOf, ratingsInMatch } from './players.js';
import { GRID, zoneOf, mirror } from './grid.js';
import { edge } from './sectors.js';
import { teamsOf, castOf } from './cast.js';
import { PLAY, openPlay } from './attack.js';
import { corner, freeKick, penalty } from './setpiece.js';
import { startShootout, shootoutKick } from './shootout.js';
import { substitute as coachSub, nextSub, makeSub, cautionChange, backForKicks, strengthOf } from './subs.js';
import { aiPlan, aiChange } from './ai.js';
import { say } from './text.js';
import {
  conceded,
  newStats,
  creditTeam,
  credit,
  result,
  winProb,
  outcome,
  momentum,
  minuteOf,
  noteThreat,
  MOMENTUM,
} from './stats.js';

export { SPORT, RULES, TACTICS, makeOpponent, result, winProb, outcome, momentum, conceded };

/* The numbers of the match that belong to no tactic and no single kind of play: the power of the two midfields'
   contest for the next attack (sectors.js `edge`), the seconds a set piece takes off the clock, how much quicker
   a counter is, and how long a team keeps the ball in open play: a spell lasts the tempo's seconds times `hold`
   (`base` and `perMove` for each of its moves that arrived: 1 for an average spell), times 1 + `control` × the
   edge of its midfield over the other's, so the side that controls the middle has more of the ball. */
export const MATCH = {
  possession: 1.3,
  setPiece: [16, 30],
  penalty: [4, 8],
  counter: 0.6,
  /* 0.45 and 0.24 while a ball won low was anybody's: a team that keeps what it wins gets more out of each phase,
     so spells are a sixth longer and there are fewer of them (132 phases a match for 146), for the same 11 to 12
     shots a team. */
  hold: { base: 0.53, perMove: 0.28 },
  control: 1,
  /* A ball won in the winner's own half stays his team's this often (`base`), more or less by a whole edge of its
     midfield over the other's (`edge`); otherwise it is lost straight back where it stands. */
  keep: { base: 0.85, edge: 0.1 },
};
const CENTRE = zoneOf(GRID.cols / 2 - 1, GRID.rows / 2);
const LAST = RULES.periods + RULES.overtime.periods;
const periodLength = m => (m.clock.period <= RULES.periods ? RULES.periodSec : RULES.overtime.periodSec);

/* ---- setting up ---- */

/* Energy and morale (0–100): left out (or null, as a save writes them), a fresh player in ordinary spirits; given,
   a number, held to the scale. */
const CONDITION_START = { energy: 100, morale: 60 };
function condition(p, key) {
  const value = p[key] ?? CONDITION_START[key];
  if (!Number.isFinite(value))
    throw new Error(`soccer: ${p.name ?? p.id} needs a number for ${key} (${value})`);
  return Math.max(0, Math.min(100, value));
}
function copyTeam(team, side) {
  if (!team || !Array.isArray(team.players) || team.players.length < RULES.minPlayers)
    throw new Error(`soccer: the ${side} team needs at least ${RULES.minPlayers} players`);
  const players = team.players.map(p => {
    if (!p.attrs || ATTRS.some(key => !Number.isFinite(p.attrs[key])))
      throw new Error(`soccer: ${p.name ?? p.id} needs a number for every attribute (${ATTRS.join(', ')})`);
    if (!RULES.positions.includes(p.pos))
      throw new Error(`soccer: ${p.name ?? p.id} has no valid position (${p.pos})`);
    return { ...p, attrs: { ...p.attrs }, energy: condition(p, 'energy'), morale: condition(p, 'morale') };
  });
  return { ...team, side, players };
}
/* A tactic is one of the table's own names: never one inherited from Object.prototype ('toString', 'constructor'). */
const isTactic = (group, name) =>
  typeof name === 'string' && Object.hasOwn(TACTICS, group) && Object.hasOwn(TACTICS[group], name);
const tweakList = names => Object.keys(TACTICS.tweaks).filter(key => names.includes(key));
function validTactics(given, base) {
  for (const group of Object.keys(given))
    if (!Object.hasOwn(DEFAULT_TACTICS, group)) throw new Error(`soccer: unknown tactic group "${group}"`);
  const tactics = { ...base, ...given };
  for (const group of Object.keys(DEFAULT_TACTICS)) {
    if (group === 'tweaks') continue;
    if (!isTactic(group, tactics[group]))
      throw new Error(`soccer: unknown ${group} tactic "${tactics[group]}"`);
  }
  if (!Array.isArray(tactics.tweaks)) throw new Error('soccer: tweaks is a list of sideline tweaks');
  for (const name of tactics.tweaks)
    if (!isTactic('tweaks', name)) throw new Error(`soccer: unknown tweaks tactic "${name}"`);
  return { ...tactics, tweaks: tweakList(tactics.tweaks) };
}

/**
 * A new match. `tactics.home` / `tactics.away` are the coach's choices (any of formation, pressing, line, tempo,
 * width, subs, and tweaks: a list); a side left out is run by the AI, which sets it up to suit its squad and
 * changes it with the score and the clock. The teams passed in are copied, never changed. In a `playoff` a level
 * match goes to golden-goal overtime and then kicks from the mark; otherwise it ends a draw.
 */
export function createMatch({ home, away, seed, tactics = {}, playoff = false }) {
  if (!Number.isInteger(seed)) throw new Error('soccer: createMatch needs an integer seed');
  const teams = { home: copyTeam(home, 'home'), away: copyTeam(away, 'away') },
    ids = [...teams.home.players, ...teams.away.players].map(p => p.id);
  // an id is a key of the box score, where 7 and '7' are one key: unique as text
  if (new Set(ids.map(String)).size !== ids.length)
    throw new Error('soccer: every player id must be unique across both teams');
  const m = {
    sport: SPORT,
    seed: scramble(seed), // the random state: neighbouring seeds start far apart (seed.js)
    seedStart: seed >>> 0,
    playoff: !!playoff,
    teams,
    clock: { period: 1, sec: 0 },
    score: { home: 0, away: 0 },
    events: [],
    tactics: {},
    ai: {},
    plan: {},
    lineup: {},
    strength: {},
    pending: { home: [], away: [] },
    yellow: { home: [], away: [] },
    reds: { home: 0, away: 0 },
    secs: {},
    inGoal: {},
    threat: { home: [], away: [] },
    stats: newStats(),
    phase: 'kickoff',
    next: null,
    booking: null,
    forced: null,
    dead: true,
    stoppage: { kind: 'period', side: null },
    subsNow: { home: 0, away: 0 },
    golden: false,
    shootout: null,
    lastKey: '',
    over: false,
  };
  for (const side of SIDES) {
    const { players } = teams[side];
    const plan = tactics[side] ? null : aiPlan(players, ratingsInMatch(players));
    m.ai[side] = !!plan;
    m.tactics[side] = validTactics(tactics[side] ?? plan.tactics, DEFAULT_TACTICS);
    const { formation, pressing, tempo, tweaks } = m.tactics[side];
    m.plan[side] = { pressing, tempo, tweaks: [...tweaks] };
    m.lineup[side] = {
      slots: plan?.slots ?? buildLineup(players, formation, ratingsInMatch(players)),
      ...{ off: [], pinned: [], wait: [], auto: 0 },
    };
    m.strength[side] = strengthOf(m, side);
    m.secs[side] = players.map(() => 0);
    m.inGoal[side] = players.map(() => 0); // the seconds each kept goal (slot 0): a clean sheet is his
  }
  m.firstKick = random(m) < 0.5 ? 'home' : 'away'; // the toss
  return m;
}

/* ---- the coach's hands on the match ---- */

function reshape(m, side) {
  const lineup = m.lineup[side];
  const { players } = m.teams[side];
  lineup.slots = assign(
    players,
    m.tactics[side].formation,
    lineup.slots.filter(i => i !== null),
    ratingsInMatch(players),
  );
  m.strength[side] = strengthOf(m, side);
}
/** Sets one tactic at once: 'group.key', e.g. 'pressing.high', 'formation.f433', 'tempo.fast', 'subs.manual'. A
    sideline tweak is switched with 'tweaks.<key>.on' or 'tweaks.<key>.off' ('tweaks.<key>' switches it on). A side
    the AI was running is the coach's from then on: the AI no longer changes it back. */
export function setTactic(m, side, key) {
  if (!SIDES.includes(side)) throw new Error(`soccer: no side "${side}" (use home or away)`);
  const parts = String(key).split('.'),
    [group, name, state = 'on'] = parts,
    tactics = m.tactics[side];
  // 'group.key', and for a tweak at most one more part, 'on' or 'off': nothing else is a tactic
  if (!isTactic(group, name) || parts.length > (group === 'tweaks' ? 3 : 2) || !['on', 'off'].includes(state))
    throw new Error(`soccer: unknown tactic "${key}" (use group.key, e.g. pressing.high)`);
  if (group === 'tweaks')
    tactics.tweaks = tweakList(
      state === 'on' ? [...tactics.tweaks, name] : tactics.tweaks.filter(k => k !== name),
    );
  else {
    if (group === 'formation' && m.phase === 'shootout')
      throw new Error('soccer: the shape cannot change during kicks from the mark');
    tactics[group] = name;
  }
  m.ai[side] = false;
  if (group === 'formation') reshape(m, side);
}
/** The coach's substitution (subs.js): made at the next stoppage; two players on the pitch swap places at once. */
export const substitute = (m, side, outId, inId) => coachSub(m, side, outId, inId);

/* ---- events ---- */

const turn = (side, path) =>
  path.map(({ x, y, t, a }) => {
    const [px, py] = side === 'home' ? [x, y] : [100 - x, 100 - y];
    return { x: Math.round(px * 10) / 10, y: Math.round(py * 10) / 10, t, a };
  });
function push(m, side, kind, stem, params, extra = {}) {
  const e = {
    n: m.events.length,
    clock: { period: m.clock.period, sec: m.clock.sec },
    minute: minuteOf(m.clock),
    side,
    kind,
    text: null,
    players: [],
    ...extra,
  };
  e.text = say(m, stem, { ...params, min: e.minute });
  e.score = { ...m.score };
  e.wp = Math.round(winProb(m) * 1000) / 1000;
  m.events.push(e);
  return e;
}

/* Time goes by: the clock, the legs of everyone on the pitch, the rest of everyone off it. */
function spend(m, teams, seconds, side) {
  // (never less than none: a match saved past the end of a period that was longer then)
  const used = Math.max(0, Math.min(seconds, periodLength(m) - m.clock.sec));
  m.clock.sec += used;
  m.stats.team[side].possession += used;
  for (const s of SIDES) {
    const { players } = m.teams[s],
      { slots, off } = m.lineup[s],
      drain = teams[s].fx.drain * used,
      secs = m.secs[s],
      kept = m.inGoal?.[s], // none in a match saved before it was kept
      // the slot each player stands in (-1: not on the pitch), listed once instead of searched for player by player
      slotOf = players.map(() => -1);
    for (let slot = slots.length - 1; slot >= 0; slot--) if (slots[slot] !== null) slotOf[slots[slot]] = slot;
    for (let i = 0; i < players.length; i++) {
      const p = players[i],
        slot = slotOf[i];
      if (slot < 0) {
        if (!off.includes(i)) p.energy = Math.min(100, p.energy + FATIGUE.bench * used);
        continue;
      }
      p.energy = Math.max(0, p.energy - drainOf(p) * drain * (slot === 0 ? FATIGUE.keeper : 1));
      secs[i] += used;
      if (slot === 0 && kept) kept[i] += used;
    }
  }
}

/* The ball is in play again: the stoppage is over, and a player cautioned at it may come back at the next. */
function inPlay(m) {
  m.dead = false;
  m.stoppage = null;
  m.subsNow = { home: 0, away: 0 };
  for (const side of SIDES) m.lineup[side].wait = [];
}

function kickoff(m) {
  const side = m.clock.period % 2 ? m.firstKick : other(m.firstKick);
  m.phase = 'play';
  inPlay(m);
  m.next = { side, kind: 'restart', put: 'kickOff', zone: CENTRE };
  return push(
    m,
    side,
    'kickoff',
    'kickoff',
    { team: m.teams[side].short },
    {
      path: turn(side, [
        { x: 50, y: 50, t: 0, a: 'pass' },
        { x: 42, y: 44, t: 1, a: 'pass' },
      ]),
    },
  );
}

/* The card for the foul just given: a caution, or off (a second caution, or a straight red). A team a man short
   closes up: the ten take the formation's first ten slots. The booking names the player, not his slot: between the
   foul and the card the coach may reshape the team or swap two players. */
function showCard(m) {
  const { side, index, red } = m.booking,
    lineup = m.lineup[side],
    slot = lineup.slots.indexOf(index),
    player = m.teams[side].players[index],
    second = !red && m.yellow[side].includes(index),
    card = red ? 'red' : second ? 'second' : 'yellow';
  m.booking = null;
  m.dead = true; // NFHS 3-3: a caution is a stoppage at which either team may substitute
  m.stoppage = { kind: 'card', side };
  if (card === 'yellow') {
    if (!m.yellow[side].includes(index)) m.yellow[side] = [...m.yellow[side], index];
    if (slot >= 0) leave(m, side, index, slot);
  } else {
    if (slot >= 0) lineup.slots[slot] = null;
    lineup.off = [...lineup.off, index];
    m.reds[side]++;
    m.pending[side] = m.pending[side].filter(([out, into]) => out !== index && into !== index);
    reshape(m, side);
  }
  creditTeam(m, side, card === 'yellow' ? { yellow: 1 } : { red: 1 });
  credit(m, side, player, card === 'yellow' ? { yellow: 1 } : { red: 1 });
  return push(
    m,
    side,
    'card',
    `card.${card}`,
    { name: player.name, team: m.teams[side].short },
    {
      card,
      players: [player.id],
    },
  );
}

/* NFHS 3-3-1: a cautioned player leaves the field. Whoever comes on for him is the next event (m.forced); with
   nobody to come on, the team plays a man short until its next stoppage. He may not come back at this one. */
function leave(m, side, index, slot) {
  const lineup = m.lineup[side],
    change = cautionChange(m, side, index);
  lineup.wait = [...lineup.wait, index];
  m.forced = change;
  if (m.forced) return;
  lineup.slots[slot] = null;
  reshape(m, side);
}

/* A change: the coach's, the staff's, the one a caution forced, or a player back on for a team a man short. */
function subEvent(m, sub) {
  const [on, off] = makeSub(m, sub),
    team = m.teams[sub.side].short;
  if (sub.reshape) reshape(m, sub.side); // the reserve keeper is on: the ten outfield places are shared out again
  if (sub.back) {
    reshape(m, sub.side);
    return push(m, sub.side, 'sub', 'sub.back', { name: on.name, team }, { players: [on.id] });
  }
  return push(
    m,
    sub.side,
    'sub',
    'sub',
    { name: on.name, off: off.name, team },
    { players: [on.id, off.id], ...(sub.forced && { forced: true }) },
  );
}

/* NFHS 3-1-1: a match does not go on with a side that cannot field seven: eleven less the players sent off, or all
   who are left if they are fewer. It loses the match there as a forfeit: 1–0 (RULES.forfeitGoals), or the score as it
   stands when the other team already leads. The whistle is the match's last event. (A cautioned player is off only
   until his team's next stoppage, so a side of seven with nobody to send on plays that minute with six. A red card
   once time is up and nothing is left to play changes no result: `step` blows for full time.) */
const fields = (m, side) =>
  Math.min(RULES.onField - m.reds[side], m.teams[side].players.length - m.lineup[side].off.length);
const shortSide = m => SIDES.find(side => fields(m, side) < RULES.minPlayers) ?? null;
function abandon(m, side) {
  const winner = other(side);
  if (m.score[winner] <= m.score[side])
    m.score = Object.fromEntries(SIDES.map(s => [s, s === winner ? RULES.forfeitGoals : 0]));
  Object.assign(m, { over: true, phase: 'over', abandoned: side, next: null, dead: true, golden: false });
  return push(
    m,
    side,
    'period',
    'period.abandoned',
    { team: m.teams[side].short, home: m.score.home, away: m.score.away },
    { period: 'abandoned' },
  );
}

/* Whether the whistle that ends this period ends the match: the second half's or overtime's, unless a playoff is level. */
const lastWhistle = m => m.clock.period >= RULES.periods && !(m.playoff && m.score.home === m.score.away);
function endPeriod(m) {
  const { period } = m.clock,
    whistle = kind =>
      push(m, null, 'period', `period.${kind}`, { home: m.score.home, away: m.score.away }, { period: kind }),
    restart = () => {
      Object.assign(m.clock, { period: period + 1, sec: 0 });
      Object.assign(m, {
        ...{ phase: 'kickoff', next: null, dead: true, subsNow: { home: 0, away: 0 } },
        stoppage: { kind: 'period', side: null },
      });
      for (const side of SIDES) m.lineup[side].wait = []; // the break is the next chance to come back
    };
  if (period < RULES.periods) {
    const e = whistle('half');
    restart();
    for (const side of SIDES)
      for (const p of m.teams[side].players) p.energy = Math.min(100, p.energy + FATIGUE.halftime);
    return e;
  }
  if (lastWhistle(m)) {
    m.over = true;
    m.phase = 'over';
    return whistle('full');
  }
  if (period < LAST) {
    const e = whistle(period === RULES.periods ? 'overtime' : 'overtimeBreak');
    restart();
    return e;
  }
  const back = backForKicks(m);
  if (back) return subEvent(m, back);
  startShootout(m, teamsOf(m)); // before the whistle: its win probability is the kicks' own
  const e = whistle('shootout');
  Object.assign(m.clock, { period: LAST + 1, sec: 0 });
  Object.assign(m, { phase: 'shootout', next: null, dead: true });
  return e;
}

function shootoutStep(m) {
  const s = m.shootout;
  if (s.done) {
    const winner = s.goals.home > s.goals.away ? 'home' : 'away';
    m.over = true;
    m.phase = 'over';
    return push(
      m,
      winner,
      'period',
      'period.final',
      { team: m.teams[winner].short, won: s.goals[winner], lost: s.goals[other(winner)] },
      { period: 'final', shootout: { ...s.goals } },
    );
  }
  const o = shootoutKick(m, teamsOf(m));
  return push(m, o.side, 'pk', o.stem, o.params, {
    players: o.players,
    from: o.from,
    chance: o.chance,
    xg: o.xg,
    path: turn(o.side, o.path),
    shootout: o.shootout,
    ...(o.flair && { flair: o.flair }),
  });
}

/* Who has the ball for the next phase, and where. The last phase may have left it with a team (`next.side`): at a
   restart, a set piece, a counter or in the keeper's hands that team has it. A ball won in the winner's own half
   (`won`) it keeps `MATCH.keep` of the time, more for the better midfield, and otherwise loses straight back where
   it stands. A loose ball (`loose`, a clearance upfield or a blocked shot) and the first ball of all are a
   contest the midfields decide. `zone` is in the frame of the team that has it. */
function holder(m, teams, next) {
  const contest = () => {
    const home = 0.5 + 0.5 * edge(teams.home.sectors.mid, teams.away.sectors.mid, MATCH.possession);
    return random(m) < home ? 'home' : 'away';
  };
  if (!next) return { side: contest() };
  if (next.kind === 'loose') {
    const side = contest();
    return { side, zone: side === next.by ? next.zone : mirror(next.zone) };
  }
  if (next.kind === 'won') {
    const rival = other(next.side),
      keep = MATCH.keep.base + MATCH.keep.edge * edge(teams[next.side].sectors.mid, teams[rival].sectors.mid);
    return random(m) < keep ? { side: next.side, zone: next.zone } : { side: rival, zone: mirror(next.zone) };
  }
  return { side: next.side, zone: next.zone };
}

/* One phase of play: who has it (the midfields decide, unless the last phase left the ball with someone), what
   they do with it, and the record of it. */
function phase(m) {
  const teams = teamsOf(m),
    next = m.next,
    { side, zone: from } = holder(m, teams, next),
    set = ['corner', 'freekick', 'penalty'].includes(next?.kind),
    c = castOf(teams, side, !set),
    [lo, hi] = next?.kind === 'penalty' ? MATCH.penalty : set ? MATCH.setPiece : c.att.fx.tempo.seconds,
    span =
      (lo + random(m) * (hi - lo)) *
      (set ? 1 : c.att.fx.seconds * (next?.kind === 'counter' ? MATCH.counter : 1)),
    // the attack's midfield over the other's: the same for every move of the phase, so worked out once
    control = set ? 0 : edge(c.att.sectors.mid, c.def.sectors.mid);
  m.next = null;
  inPlay(m);
  let o;
  if (next?.kind === 'penalty') o = penalty(m, c);
  else if (next?.kind === 'corner') o = corner(m, c);
  else if (next?.kind === 'freekick') o = freeKick(m, c, next);
  else {
    const zone =
      from ??
      zoneOf(
        PLAY.start[0] + Math.floor(random(m) * (PLAY.start[1] - PLAY.start[0] + 1)),
        Math.floor(random(m) * GRID.rows),
      );
    o = openPlay(m, c, { zone, counter: next?.kind === 'counter', put: next?.put, midEdge: control });
  }
  // a spell of open play lasts as long as the team keeps the ball: by the moves of it that arrived
  const hold =
    set || o.moves === undefined
      ? 1
      : (MATCH.hold.base + MATCH.hold.perMove * o.moves) * (1 + MATCH.control * control);
  spend(m, teams, Math.round(span * hold), side);
  if (o.goal) {
    m.score[side]++;
    if (m.clock.period > RULES.periods) m.golden = RULES.overtime.golden;
  }
  noteThreat(m, side, o.goal ? MOMENTUM.cap : (o.peak ?? 0));
  m.next = o.next ?? null;
  m.dead = !!o.dead;
  m.stoppage = o.dead ? { kind: o.stop, side: m.next?.side ?? null } : null;
  m.booking = o.booking ?? null;
  const extra = {
    players: o.players,
    from: o.from ?? next?.kind ?? 'open',
    path: turn(side, o.path),
    zone: o.zone,
  };
  if (['restart', 'won', 'loose'].includes(extra.from)) extra.from = 'open';
  if (o.chance) Object.assign(extra, { chance: o.chance, xg: o.xg, header: o.header, distance: o.distance });
  extra.threat = Math.round((o.threat ?? 0) * 10000) / 10000 || 0; // never -0: a saved match must resume exactly
  if (o.lane) extra.lane = o.lane;
  if (m.stoppage) extra.stoppage = { ...m.stoppage };
  for (const key of ['penalty', 'foulBy', 'wonHigh', 'flair']) if (o[key]) extra[key] = o[key];
  return push(m, side, o.kind, o.stem, o.params, extra);
}

/** Advances the match by one event and returns it (null once the match is over). */
export function step(m) {
  if (m.over) return null;
  if (m.phase === 'shootout') return shootoutStep(m);
  if (m.booking) return showCard(m);
  if (m.forced) {
    const sub = m.forced;
    m.forced = null;
    return subEvent(m, sub); // the cautioned player's replacement, straight after his card
  }
  // time is up: only a penalty already given is still taken (NFHS 7-1-3 extends a period for one)
  const timeUp = m.golden || (m.clock.sec >= periodLength(m) && m.next?.kind !== 'penalty'),
    short = timeUp && lastWhistle(m) ? null : shortSide(m);
  if (short) return abandon(m, short);
  if (timeUp) return endPeriod(m);
  // the ball is dead before every kick-off too: changes between periods are made in the break (NFHS 3-3)
  if (m.dead) {
    const sub = nextSub(m);
    if (sub) return subEvent(m, sub);
  }
  if (m.phase === 'kickoff') return kickoff(m);
  const change = aiChange(m);
  if (change) {
    const { pressing, tempo, tweaks } = m.tactics[change.side];
    return push(
      m,
      change.side,
      'tactic',
      change.stem,
      { team: m.teams[change.side].short },
      {
        tactic: { pressing, tempo, tweaks: [...tweaks] },
      },
    );
  }
  return phase(m);
}

export const isOver = m => m.over;

/** Steps until `stop(m, event)` is true or the match is over; returns the events played. */
export function simTo(m, stop) {
  const events = [];
  while (!m.over) {
    const e = step(m);
    events.push(e);
    if (stop(m, e)) break;
  }
  return events;
}
export const simToEnd = m => simTo(m, () => false);
