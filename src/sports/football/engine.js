// American football for KANGS: the match engine. Pure and seeded: no DOM, no clock of the machine, randomness
// only through random(m). One call to step(m) is one event (a snap, a kick, a timeout or the end of a period),
// and the play-by-play line, the ball's path, the box score and the "Why" all come from that one record.
// docs/multisport/engine-contract.md is the contract; rules.js has the rules of the game with their sources.
//
// Besides the contract's n, clock, side, kind, text, players, score, chance and path, an event carries:
//   down, toGo, yardLine    the situation at the snap (yardLine: 0–100 from the acting side's own goal)
//   call { off, def }       the play family (or 'punt', 'fieldGoal', 'kneel') and the defensive call
//   gain, endLine           the yards gained and where the ball was dead (100 is the opponent's goal line)
//   via                     on a 'td', 'safety' or 'fumble': the play it came from ('run', 'pass' or 'sack')
//   next { side, yardLine } the next snap. The path's last point is there: where the rules place the ball (after
//                           a score, a touchback or an incompletion) the path ends with an `a: 'spot'` point. The
//                           last play of a half or of the game has neither: no snap follows it
//   possChange              the other team snaps next (with no next snap: the play itself gave the ball away)
//   turnover                'int', 'fumble' or 'downs'
//   scored { side, pts }    the points this event put on the board
//   firstDown, touchback, onside   flags
//   drive                   the number of the possession (a kickoff carries the number of the drive it starts; one
//                           returned for a touchdown is a possession of its own, and its try carries that number)
//   wp                      the home team's win probability after the event
// A 'period' event has period: 'quarter' | 'half' | 'final' | 'overtime', and newBall when what follows is a
// fresh start (the second-half kickoff, an overtime series) rather than the next snap of the same drive.
import { random } from '../../engine.js';
import { SPORT, RULES, other } from './rules.js';
import { TACTICS, DEFAULT_TACTICS } from './tactics.js';
import { makeOpponent } from './opponent.js';
import { scramble } from './seed.js';
import { ATTRS, buildLineup, rotate, rated, FATIGUE, OFFENSE, DEFENSE, SLOT } from './players.js';
import { cast, runPlay, passPlay, kneel, twoPoint, point } from './plays.js';
import { kickoff, punt, placeKick } from './kicks.js';
import * as calls from './calls.js';
import { say } from './text.js';
import { newStats, creditTeam, result, winProb, kickoffWinProb } from './stats.js';

export { SPORT, RULES, TACTICS, makeOpponent, result, winProb, kickoffWinProb };

const SIDES = ['home', 'away'];
const MIDDLE = RULES.fieldWidth / 2;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/* ---- setting up ---- */

function copyTeam(team, side) {
  if (!team || !Array.isArray(team.players) || team.players.length < RULES.onField)
    throw new Error(`football: the ${side} team needs at least ${RULES.onField} players`);
  const players = team.players.map(p => {
    if (!p.attrs || ATTRS.some(key => !Number.isFinite(p.attrs[key])))
      throw new Error(`football: ${p.name ?? p.id} needs a number for every attribute (${ATTRS.join(', ')})`);
    if (!RULES.positions.includes(p.pos))
      throw new Error(`football: ${p.name ?? p.id} has no valid position (${p.pos})`);
    return { ...p, attrs: { ...p.attrs }, energy: p.energy ?? 100, morale: p.morale ?? 60 };
  });
  return { ...team, side, players };
}
/* A tactic is one of the table's own names: never one inherited from Object.prototype ('toString', 'constructor'). */
const isTactic = (group, name) => Object.hasOwn(TACTICS, group) && Object.hasOwn(TACTICS[group], name);
function validTactics(given = {}, base) {
  const tactics = { ...base, ...given, call: null };
  for (const group of Object.keys(given))
    if (!Object.hasOwn(DEFAULT_TACTICS, group)) throw new Error(`football: unknown tactic group "${group}"`);
  for (const group of Object.keys(DEFAULT_TACTICS)) {
    if (group === 'call') continue;
    if (!isTactic(group, tactics[group]))
      throw new Error(`football: unknown ${group} tactic "${tactics[group]}"`);
  }
  return tactics;
}
/* The plan a team without a coach plays: to its strength. */
function planFor(players, lineup) {
  const at = (slot, role) => rated(players[lineup.off[slot]], role),
    pass = (at(SLOT.QB, 'QB') * 2 + at(SLOT.WR1, 'WR') + at(SLOT.WR2, 'WR')) / 4,
    run = (at(SLOT.RB, 'RB') * 2 + SLOT.OL.reduce((sum, s) => sum + at(s, 'OL'), 0) / 5) / 3;
  return pass - run > 2.5 ? 'air' : run - pass > 2.5 ? 'ground' : 'balanced';
}
function strengthOf(players, lineup) {
  const off = lineup.off.reduce((sum, i, s) => sum + rated(players[i], OFFENSE[s]), 0),
    def = lineup.def.reduce((sum, i, s) => sum + rated(players[i], DEFENSE[s]), 0);
  return (off + def) / (2 * RULES.onField);
}

/**
 * A new match. `tactics.home` / `tactics.away` are the coach's choices (any of offense, defense, fourth, tempo,
 * try, timeouts); a side left out is run by the AI: its defence reads the situation and its plan suits its roster.
 * The teams passed in are copied, never changed. `playoff` is kept for the season layer: a football game is
 * never left tied, so overtime is played either way.
 */
export function createMatch({ home, away, seed, tactics = {}, playoff = false }) {
  if (!Number.isInteger(seed)) throw new Error('football: createMatch needs an integer seed');
  const teams = { home: copyTeam(home, 'home'), away: copyTeam(away, 'away') },
    ids = [...teams.home.players, ...teams.away.players].map(p => p.id);
  if (new Set(ids).size !== ids.length)
    throw new Error('football: every player id must be unique across both teams');
  const m = {
    sport: SPORT,
    seed: scramble(seed), // the random state: neighbouring seeds start far apart (seed.js)
    seedStart: seed >>> 0,
    playoff,
    teams,
    clock: { period: 1, sec: RULES.periodSec, running: false },
    score: { home: 0, away: 0 },
    events: [],
    tactics: {},
    timeouts: { home: RULES.timeouts, away: RULES.timeouts },
    lineup: {},
    strength: {},
    stats: newStats(),
    phase: 'kickoff',
    ball: null,
    kick: null,
    ot: null,
    drive: 0,
    rested: 0,
    lastKey: '',
    over: false,
  };
  for (const side of SIDES) {
    const { players } = teams[side];
    m.lineup[side] = { ...buildLineup(players), pinned: [] };
    m.strength[side] = strengthOf(players, m.lineup[side]);
    m.tactics[side] = tactics[side]
      ? validTactics(tactics[side], DEFAULT_TACTICS)
      : validTactics({ defense: 'auto', offense: planFor(players, m.lineup[side]) }, DEFAULT_TACTICS);
  }
  const first = random(m) < 0.5 ? 'home' : 'away'; // the toss
  m.kick = { side: first, from: RULES.kickoffLine };
  m.firstKick = first;
  return m;
}

/* ---- the coach's hands on the game ---- */

/** Sets one tactic at once: 'group.key', e.g. 'defense.blitz', 'fourth.aggressive', 'offense.air',
    'tempo.hurry', 'try.two', 'timeouts.manual'; 'call.deepPass' calls a play family for the next snap only. */
export function setTactic(m, side, key) {
  if (!SIDES.includes(side)) throw new Error(`football: no side "${side}" (use home or away)`);
  const [group, name] = String(key).split('.'),
    known = group === 'call' ? isTactic('plays', name) : group !== 'plays' && isTactic(group, name);
  if (!known) throw new Error(`football: unknown tactic "${key}" (use group.key, e.g. defense.blitz)`);
  m.tactics[side][group] = name;
}

/** The coach's own call for the next fourth down of `side`: 'go', 'punt' or 'fg'. It is played as called, once
    (calls.js fourthCall), in place of the team's fourth-down policy; `null` takes a call back. A team that never
    calls one plays exactly as before. The call waits in `m.decided`, not in `m.tactics`: the season layer's save
    check allows only the plan's own keys there. */
export const { FOURTH_CALLS } = calls;
export function decideFourth(m, side, choice) {
  if (!SIDES.includes(side)) throw new Error(`football: no side "${side}" (use home or away)`);
  if (choice !== null && !FOURTH_CALLS.includes(choice))
    throw new Error(`football: unknown fourth-down call "${choice}" (use go, punt or fg)`);
  const rest = calls.withoutCall(m.decided, side);
  m.decided = choice === null ? rest : { ...rest, [side]: choice };
}
/** The fourth-down call `side`'s coach has made and the engine has not played yet, or null. */
export const decidedFourth = (m, side) => calls.decidedFourth(m, side);

/** Swaps two players in the depth chart: `inId` takes every slot `outId` holds (and the reverse if he starts
    elsewhere). They stay where the coach put them: the automatic rotation leaves both alone. */
export function substitute(m, side, outId, inId) {
  const players = m.teams[side].players,
    out = players.findIndex(p => p.id === outId),
    into = players.findIndex(p => p.id === inId);
  if (out < 0 || into < 0)
    throw new Error(`football: no player ${out < 0 ? outId : inId} on the ${side} team`);
  const lineup = m.lineup[side],
    swap = i => (i === out ? into : i === into ? out : i);
  lineup.off = lineup.off.map(swap);
  lineup.def = lineup.def.map(swap);
  for (const slot of ['k', 'p', 'kr']) lineup[slot] = swap(lineup[slot]);
  lineup.pinned = [...new Set([...lineup.pinned, out, into])];
}

/** A charged timeout: the clock stops, and no time runs off before the next snap. Refused when none is left, and
    once the clock has run out (the period is over; step() blows the whistle next). */
export function callTimeout(m, side) {
  if (m.over || !(m.timeouts[side] > 0) || (!m.ot && m.clock.sec <= 0)) return;
  m.timeouts[side]--;
  m.clock.running = false;
  push(m, {
    side,
    kind: 'timeout',
    text: say(m, 'timeout', { team: m.teams[side].short, left: m.timeouts[side] }),
  });
}

/** Puts the ball down for a scrimmage snap (drills, set situations, tests). */
export function placeBall(m, { side, yardLine, down = 1, toGo, period, sec }) {
  if (period) m.clock.period = period;
  if (sec !== undefined) m.clock.sec = sec;
  Object.assign(m.clock, { running: false, newSeries: false });
  startSeries(m, side, yardLine);
  Object.assign(m.ball, { down, toGo: toGo ?? Math.min(RULES.toGain, 100 - m.ball.yardLine) });
}

/* ---- events ---- */

function push(m, fields) {
  const e = { n: m.events.length, clock: { period: m.clock.period, sec: m.clock.sec }, ...fields };
  e.score = { ...m.score };
  e.wp = Math.round(winProb(m) * 1000) / 1000;
  m.events.push(e);
  return e;
}
function spend(m, seconds, side) {
  if (m.ot) return false;
  const used = Math.min(seconds, m.clock.sec);
  m.clock.sec -= used;
  m.stats.team[side].top += used;
  return m.clock.sec <= 0;
}
function addPoints(m, e, side, pts) {
  m.score[side] += pts;
  e.scored = { side, pts };
}

/* ---- where the ball goes next ---- */

function restAll(m) {
  const back = (m.stats.team.home.plays + m.stats.team.away.plays - m.rested) * FATIGUE.rest;
  m.rested = m.stats.team.home.plays + m.stats.team.away.plays;
  for (const side of SIDES) {
    for (const p of m.teams[side].players) p.energy = Math.min(100, p.energy + back);
    rotate(m.teams[side].players, m.lineup[side]);
  }
}
function startSeries(m, side, yardLine) {
  const line = clamp(yardLine, 1, 99);
  m.ball = {
    side,
    yardLine: line,
    down: 1,
    toGo: Math.min(RULES.toGain, 100 - line),
    y: m.ball?.y ?? MIDDLE,
  };
  m.phase = 'scrimmage';
  m.clock.running = false;
  m.drive++;
  restAll(m);
  return { side, yardLine: line };
}
function startKickoff(m, side, from = RULES.kickoffLine) {
  m.phase = 'kickoff';
  m.kick = { side, from };
  m.clock.running = false;
  return { side, yardLine: from };
}
/* Overtime: the end of a team's series. The second team's series ends the period. */
function endSeries(m) {
  const ot = m.ot;
  m.clock.running = false;
  if (ot.turn === 1) {
    ot.done = true;
    return null;
  }
  ot.turn = 1;
  return startSeries(m, ot.order[1], 100 - ot.line);
}
const afterScore = (m, kicking, from) => (m.ot ? endSeries(m) : startKickoff(m, kicking, from));
const changeOver = (m, side, yardLine) => (m.ot ? endSeries(m) : startSeries(m, side, yardLine));

/* The try is not played when it cannot change who wins: in the second overtime series once the scoring team is
   ahead, or after time has run out with the game no longer within two points (NFHS 8-3-1). */
function tryMatters(m, side) {
  const lead = m.score[side] - m.score[other(side)];
  if (m.ot) return !(m.ot.turn === 1 && lead > 0);
  if (m.clock.period === RULES.periods && m.clock.sec <= 0) return lead <= 0 && lead >= -RULES.points.two;
  return true;
}
function touchdown(m, e, side) {
  addPoints(m, e, side, RULES.points.td);
  if (!tryMatters(m, side)) return m.ot ? endSeries(m) : null; // in regulation only the final whistle is left
  m.phase = 'try';
  m.ball = { side, yardLine: RULES.tryLine, down: 0, toGo: 100 - RULES.tryLine, y: MIDDLE };
  m.clock.running = false;
  return { side, yardLine: RULES.tryLine };
}

/* The box score of a down: a first down is the line to gain reached, or a touchdown, with the ball kept; third
   and fourth downs count as tried whenever the offence ran a play (not a kick or a kneel-down). */
function creditDown(m, e, o) {
  const off = e.side,
    made = !o.turnover && !o.safety && (o.td === off || o.gain >= e.toGo);
  if (e.down === 3) creditTeam(m, off, { thirdAtt: 1, thirdConv: made ? 1 : 0 });
  if (e.down === RULES.downs) creditTeam(m, off, { fourthAtt: 1, fourthConv: made ? 1 : 0 });
  if (!made) return;
  e.firstDown = true;
  creditTeam(m, off, { firstDowns: 1 });
}

/* A scrimmage down that ended with the offence still holding the ball: a first down, the next down, or the ball
   goes over on downs. */
function advance(m, e, o) {
  const b = m.ball,
    off = e.side;
  if (e.firstDown) {
    Object.assign(b, { yardLine: o.endLine, down: 1, toGo: Math.min(RULES.toGain, 100 - o.endLine) });
  } else if (b.down === RULES.downs) {
    e.turnover = 'downs';
    return changeOver(m, other(off), 100 - o.endLine);
  } else Object.assign(b, { yardLine: o.endLine, down: b.down + 1, toGo: b.toGo - o.gain });
  m.clock.running = !o.stop;
  return { side: off, yardLine: b.yardLine };
}

/* Moves the game on from an outcome and returns where the next snap is ({ side, yardLine }), or null when the
   period or the game ends first. */
function settle(m, e, o) {
  const off = e.side,
    def = other(off);
  if (e.down && !['punt', 'fg', 'kneel'].includes(o.kind)) creditDown(m, e, o);
  if (o.td) return touchdown(m, e, o.td);
  if (o.safety) {
    addPoints(m, e, def, RULES.points.safety);
    creditTeam(m, def, { safeties: 1 });
    return afterScore(m, off, RULES.safetyKickLine);
  }
  if (o.tried !== undefined) {
    if (o.tried) addPoints(m, e, off, o.tried);
    return afterScore(m, off);
  }
  if (o.kind === 'fg') {
    if (o.good) addPoints(m, e, off, RULES.points.fg);
    return o.good ? afterScore(m, off) : changeOver(m, def, RULES.touchback);
  }
  if (o.touchback) return changeOver(m, def, RULES.touchback);
  if (o.kind === 'kickoff') return startSeries(m, o.ball, o.ball === off ? o.endLine : 100 - o.endLine);
  if (o.kind === 'punt' || o.turnover) return changeOver(m, def, 100 - o.endLine);
  return advance(m, e, o);
}

/* ---- one event ---- */

const mercy = m =>
  m.clock.period >= RULES.mercy.fromPeriod && Math.abs(m.score.home - m.score.away) >= RULES.mercy.margin;

/* Resolves one play, records it as an event and moves the game on. */
function play(m, side, start, resolve) {
  const clock = { period: m.clock.period, sec: m.clock.sec },
    o = resolve(),
    e = { n: m.events.length, clock, side, kind: o.kind, text: say(m, ...o.text), players: o.players };
  if (o.via) e.via = o.via;
  if (o.flair) e.flair = o.flair; // a signature move a player made in it (flair.js): its line, told before the play's
  Object.assign(e, start, { gain: o.gain, endLine: o.endLine });
  if (o.chance) e.chance = o.chance;
  if (o.turnover) e.turnover = o.turnover;
  if (o.touchback) e.touchback = true;
  if (o.onside) e.onside = true;
  spend(m, o.sec, side);
  e.drive = o.kind === 'kickoff' ? m.drive + 1 : m.drive; // a kickoff belongs to the drive it starts
  if (o.kind === 'kickoff' && o.td) m.drive = e.drive; // returned all the way: that is the drive, and its try's
  const next = settle(m, e, o);
  e.path = o.path;
  if (next) {
    const x = next.side === side ? next.yardLine : 100 - next.yardLine,
      last = e.path.at(-1);
    if (last.x !== x) e.path.push(point(x, MIDDLE, last.t + 1, 'spot')); // the ball is placed there by rule
    e.next = next;
  }
  e.possChange = next ? next.side !== side : !!o.turnover || o.kind === 'punt' || o.kind === 'kickoff';
  if (m.phase === 'scrimmage') {
    const y = e.path.findLast(pt => pt.a !== 'spot').y;
    m.ball.y = clamp(y, ...RULES.hash); // the next snap is between the hash marks
    if (mercy(m) && !e.scored) m.clock.running = true;
  }
  // a first down stops the clock until the ready signal (RULES.readyClock), except under the mercy rule's clock
  m.clock.newSeries = m.clock.running && !!e.firstDown && !mercy(m);
  e.score = { ...m.score };
  e.wp = Math.round(winProb(m) * 1000) / 1000;
  m.events.push(e);
  return e;
}

function tire(m, c, drain) {
  const cost = (FATIGUE.snap + FATIGUE.rest) * drain;
  for (const p of c.O) p.energy = Math.max(0, p.energy - cost);
  for (const p of c.D) p.energy = Math.max(0, p.energy - cost);
}

function snap(m) {
  const b = m.ball,
    off = b.side,
    tempo = calls.tempoOf(m),
    start = { down: b.down, toGo: b.toGo, yardLine: b.yardLine },
    c = { ...cast(m, off), yl: b.yardLine, y: b.y, tempo: TACTICS.tempo[tempo], down: b.down, toGo: b.toGo };
  // the seconds left of a half, for a Hail Mary (flair.js): only the second and the last quarter end one
  if (!m.ot && m.clock.period % 2 === 0) c.halfSec = m.clock.sec;
  c.defCall = calls.defenseCall(m);
  c.fx = TACTICS.defense[c.defCall];
  let family = null,
    resolve;
  if (calls.wantsKneel(m)) [family, resolve] = ['kneel', () => kneel(m, c)];
  else if (b.down === RULES.downs || calls.wantsLastKick(m)) {
    const choice = b.down === RULES.downs ? calls.fourthCall(m) : 'fg';
    if (choice === 'punt') [family, resolve] = ['punt', () => punt(m, c)];
    if (choice === 'fg') [family, resolve] = ['fieldGoal', () => placeKick(m, c, false)];
  }
  if (!family) {
    family = calls.offenseCall(m, tempo);
    c.family = family;
    c.P = TACTICS.plays[family];
    resolve = () => (c.P.type === 'run' ? runPlay(m, c) : passPlay(m, c));
  }
  start.call = { off: family, def: c.defCall };
  const e = play(m, off, start, resolve);
  if (e.kind !== 'punt' && e.kind !== 'fg') tire(m, c, c.tempo.drain);
  return e;
}

function tryAfterTouchdown(m) {
  const side = m.ball.side,
    c = { ...cast(m, side), yl: RULES.tryLine, y: MIDDLE, P: TACTICS.plays.shortPass },
    two = calls.tryCall(m, side) === 'two';
  return play(m, side, { yardLine: RULES.tryLine }, () => (two ? twoPoint(m, c) : placeKick(m, c, true)));
}

/* The seconds that run off a running clock before the snap: after a first down only those from the ready signal.
   A hurrying offence that would see the clock run out hustles to get the snap off with a second or two to spare,
   if it has the time to line up. */
function runoff(m) {
  const {
    runoff: [lo, hi],
    hustle,
  } = TACTICS.tempo[calls.tempoOf(m)];
  let seconds = lo + Math.floor(random(m) * (hi - lo + 1));
  if (m.clock.newSeries) seconds = Math.min(seconds, RULES.readyClock); // the clock waited for the chains
  if (hustle) seconds = Math.min(seconds, Math.max(hustle.least, m.clock.sec - hustle.spare));
  m.clock.running = false;
  return spend(m, seconds, m.ball.side);
}

function startOvertime(m, n) {
  const first = n === 1 ? (random(m) < 0.5 ? 'home' : 'away') : m.ot.order[1], // the toss, then turn about
    lines = RULES.overtime.lines,
    line = lines[Math.min(n, lines.length) - 1];
  m.ot = { n, order: [first, other(first)], turn: 0, line, done: false };
  m.clock.period = RULES.periods + n;
  m.clock.sec = 0;
  m.timeouts = { home: RULES.overtime.timeouts, away: RULES.overtime.timeouts };
  startSeries(m, first, 100 - line);
}
/* The half, regulation or the game ends before another snap, so the last play's `next` and the ball placed for it
   name a snap that will not come: they go. (The clock can run out between plays, so this is known only now.) */
function noSnapAfter(m) {
  const e = m.events.findLast(x => x.path || x.kind === 'period');
  if (!e?.next) return;
  delete e.next;
  if (e.path.at(-1).a === 'spot') e.path.pop();
  e.possChange = !!e.turnover || e.kind === 'punt' || e.kind === 'kickoff';
}
/* The whistle at the end of a period: the next quarter, half-time, overtime or the end of the game. */
function endPeriod(m) {
  const { period } = m.clock,
    whistle = (kind, params, extra, stem = kind) =>
      push(m, { side: null, kind: 'period', period: kind, text: say(m, `period.${stem}`, params), ...extra }),
    level = m.score.home === m.score.away;
  m.clock.running = false;
  if (period >= RULES.periods || period === 2) noSnapAfter(m);
  if (period >= RULES.periods && !level) {
    m.over = true;
    m.phase = 'over';
    return whistle('final', { home: m.score.home, away: m.score.away });
  }
  if (period >= RULES.periods) {
    const n = period - RULES.periods + 1,
      e = whistle('overtime', { n }, { newBall: true }, n === 1 ? 'overtime' : 'overtimeAgain');
    startOvertime(m, n);
    return e;
  }
  const e = whistle(period === 2 ? 'half' : 'quarter', { n: period }, period === 2 ? { newBall: true } : {});
  m.clock.period = period + 1;
  m.clock.sec = RULES.periodSec;
  if (period === 2) {
    m.timeouts = { home: RULES.timeouts, away: RULES.timeouts };
    for (const side of SIDES)
      for (const p of m.teams[side].players) p.energy = Math.min(100, p.energy + FATIGUE.halftime);
    startKickoff(m, other(m.firstKick)); // the team that received the opening kickoff kicks off the second half
  }
  return e;
}

/** Advances the match by one event and returns it (null once the match is over). */
export function step(m) {
  if (m.over) return null;
  if (m.ot?.done) return endPeriod(m);
  if (m.phase === 'try') return tryAfterTouchdown(m);
  if (!m.ot && m.clock.sec <= 0) return endPeriod(m);
  if (m.phase === 'kickoff') {
    const side = m.kick.side;
    return play(m, side, { yardLine: m.kick.from }, () => kickoff(m, side, calls.wantsOnside(m, side)));
  }
  const caller = calls.wantsTimeout(m);
  if (caller) {
    callTimeout(m, caller);
    return m.events.at(-1);
  }
  if (m.clock.running && runoff(m)) return endPeriod(m);
  return snap(m);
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
