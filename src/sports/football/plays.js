// One play from scrimmage: a run, a pass, a kneel-down or a two-point try, decided by the players in it. Each
// function returns the outcome (yards, where the ball ended, who was involved, the chance it was decided by, the
// ball's path, the line to say); engine.js moves the game on from it.
import { random } from '../../engine.js';
import { RULES, other } from './rules.js';
import { unit, OFFENSE, DEFENSE, SLOT, DSLOT } from './players.js';
import { GOAL_LINE } from './tactics.js';
import { factors } from './chance.js';
import { credit, creditTeam } from './stats.js';
import { FLAIR, runMove, passMove, stiffArm, flairLine } from './flair.js';

/* What a rating point is worth: the change in a chance (0.001 = 0.1 percentage points) for each point one side
   of a matchup is better than the other, after the mismatch curve of chance.js, and what it does to the yards.
   Set so that a team ten points better wins about seven games in ten (tests/football.realism.test.js). */
export const EDGE = {
  runBlock: 0.0009, // blockers against the defensive front, on a run
  runner: 0.0005, // the back against the linebackers
  protect: 0.00045, // the line against the pass rush, on the chance of a sack
  passing: 0.00065, // the quarterback against the secondary
  hands: 0.00065, // the receiver against the man covering him
  pocket: 0.0003, // the line against the rush, on the throw itself
  yards: 0.0032, // the share of extra yards per point
  speed: 0.0045, // the share of extra long gains per point
  int: 0.0045, // the share of extra interceptions per point the coverage is better than the quarterback
};
const STUFFED = [-2, -1, -1, 0, 0, 1, 1, 1, 2, 2, 2, 2]; // where a run that does not break the line ends
const BROKEN = 3; // a run that breaks the line gains at least this
const LONG = { min: 8, mean: 16 }; // the extra yards of a long gain
const SACK = { loss: [3, 9], fumble: 0.03, blitzLinebacker: 0.45, linebacker: 0.2 };
/* An interception return: `mean` yards on average, and now and then (`broken`) the defender breaks clear for at
   least `min` more (a further `long` on average), the way a kick returner does (kicks.js KICK.broken). School
   tacklers miss more than professionals, so a pick is returned for a touchdown more often than the NFL's 1 in 15. */
const INT_RETURN = { mean: 12, broken: 0.12, min: 20, long: 25 };
const DEFENDED = 0.35; // the share of incompletions a defender breaks up
const PLAY_ACTION = { minRuns: 6, par: 4, perYard: 0.012, lo: -0.04, hi: 0.05 }; // it works when the run does
const TWO_POINT = { base: 0.42, run: 0.5 }; // schools convert about two tries in five
const TACKLERS = { run: [0.3, 0.5, 0.05, 0.15], pass: [0.05, 0.3, 0.35, 0.3] }; // DL, LB, CB, S
const DEEP_AIR = 15;
const SAFETY = 0.35; // a man stopped behind his own goal line is a safety this often; otherwise he fights back to the 1

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const expo = (m, mean) => -mean * Math.log(1 - random(m));
const whole = (m, lo, hi) => lo + Math.floor(random(m) * (hi - lo + 1));
export const point = (x, y, t, a) => ({
  x: clamp(Math.round(x), 0, 100),
  y: Math.round(clamp(y, 0, RULES.fieldWidth) * 10) / 10,
  t: Math.round(t * 10) / 10,
  a,
});

const pairs = (players, slots, roles) => slots.map(s => [players[s], roles[s]]);
const blockers = c => unit(pairs(c.O, [...SLOT.OL, SLOT.TE], OFFENSE));
const line = c => unit(pairs(c.O, SLOT.OL, OFFENSE));
const front = c => unit(pairs(c.D, [...DSLOT.DL, ...DSLOT.LB], DEFENSE));
const rush = c => unit(pairs(c.D, DSLOT.DL, DEFENSE));
const backers = c => unit(pairs(c.D, DSLOT.LB, DEFENSE));
const secondary = c => unit(pairs(c.D, [...DSLOT.CB, ...DSLOT.S], DEFENSE));
const one = (players, slot, roles) => unit([[players[slot], roles[slot]]]);

function pickDefender(m, c, shares) {
  const groups = [DSLOT.DL, DSLOT.LB, DSLOT.CB, DSLOT.S];
  let roll = random(m),
    g = 0;
  while (g < 3 && roll >= shares[g]) roll -= shares[g++];
  return c.D[groups[g][Math.floor(random(m) * groups[g].length)]];
}
const nearGoal = c => 100 - c.yl <= GOAL_LINE.within;
const sideline = (m, y) => (y < RULES.fieldWidth / 2 ? 0 : RULES.fieldWidth);

/* Where the man with the ball is stopped. The goal lines turn the gain into a touchdown or a safety; otherwise he
   may lose the ball or step out of bounds (which stops the clock). `o.gain` comes in as the yards he would make
   on an endless field. */
function finish(m, c, o, carrier, tacklers, yEnd, t) {
  const tackler = pickDefender(m, c, tacklers);
  let end = c.yl + o.gain;
  if (end <= 0 && random(m) >= SAFETY) [end, o.gain] = [1, 1 - c.yl];
  o.def = tackler;
  if (end >= 100) {
    Object.assign(o, { gain: 100 - c.yl, endLine: 100, td: c.off, stop: true });
    o.path.push(point(100, yEnd, t, 'td'));
    return o;
  }
  o.players.push(tackler.id);
  credit(m, c.def, tackler, { tackles: 1 });
  if (end <= 0) {
    Object.assign(o, { gain: -c.yl, endLine: 0, safety: true, stop: true });
    o.path.push(point(0, yEnd, t, 'safety'));
    return o;
  }
  o.endLine = end;
  if (random(m) < c.P.fumble) {
    Object.assign(o, { turnover: 'fumble', stop: true });
    credit(m, c.def, tackler, { fumRec: 1 });
    credit(m, c.off, carrier, { fumbles: 1 });
    creditTeam(m, c.off, { fumbles: 1, turnovers: 1 });
    o.path.push(point(end, yEnd, t, 'fumble'));
  } else if (random(m) < c.P.oob * c.tempo.oob) {
    o.stop = true;
    o.path.push(point(end, sideline(m, yEnd), t, 'oob'));
  } else o.path.push(point(end, yEnd, t, 'tackle'));
  return o;
}

export function runPlay(m, c) {
  const { P, fx } = c,
    back = c.O[SLOT.RB],
    f = factors();
  f.match('blocking', EDGE.runBlock, blockers(c), front(c));
  const edge = f.match('runner', EDGE.runner, one(c.O, SLOT.RB, OFFENSE), backers(c));
  if (fx.runBreak) f.add(c.defCall, fx.runBreak);
  if (nearGoal(c)) f.add('goalLine', GOAL_LINE.run);
  // a signature move the team has learned (flair.js): points on the same roll, yards on a run that broke the line
  const move = runMove(c, nearGoal(c));
  if (move) f.add('flair', move.pp);
  const chance = f.chance(P.base),
    roll = random(m);
  chance.made = roll < chance.p;
  let gain = STUFFED[Math.floor(random(m) * STUFFED.length)] + P.stuff,
    told = move && chance.made && roll >= chance.p - FLAIR.show ? move.key : null;
  if (chance.made) {
    gain = BROKEN + Math.floor(expo(m, P.mean * clamp(1 + EDGE.yards * edge, 0.6, 1.5)));
    if (random(m) < P.big * fx.bigPlay * clamp(1 + EDGE.speed * edge, 0.4, 2)) {
      gain += LONG.min + Math.floor(expo(m, LONG.mean)) + stiffArm(c); // in the open field: the stiff arm's yards
      if (stiffArm(c)) told = 'stiffarm';
    }
  }
  const inside = c.family === 'runInside',
    yEnd = inside ? c.y + (random(m) - 0.5) * 8 : random(m) < 0.5 ? whole(m, 4, 13) : whole(m, 40, 49),
    o = {
      kind: 'run',
      gain,
      players: [back.id],
      chance,
      sec: 4 + whole(m, 0, 2) + Math.floor(Math.max(0, gain) / 10),
    };
  if (told) o.flair = flairLine(told, back);
  o.path = [point(c.yl, c.y, 0, 'snap'), point(c.yl - 4, c.y, 1, 'handoff')];
  finish(m, c, o, back, TACKLERS.run, yEnd, o.sec);
  credit(m, c.off, back, { rushAtt: 1, rushYds: o.gain, ...(o.td && { rushTd: 1 }) });
  creditTeam(m, c.off, { plays: 1, rushAtt: 1, rushYds: o.gain });
  return describeCarry(o, back, inside ? 'run.inside' : 'run.outside', 'run', {});
}

/* The line for a play that ended with a man carrying the ball: a touchdown, a safety, a fumble, or the gain. */
function describeCarry(o, carrier, gained, kind, params) {
  const all = { ...params, name: carrier.name, yards: Math.abs(o.gain), def: o.def.name };
  if (o.td) return Object.assign(o, { kind: 'td', via: kind, text: [`td.${kind}`, all] });
  if (o.safety) return Object.assign(o, { kind: 'safety', via: kind, text: ['safety', all] });
  if (o.turnover) return Object.assign(o, { kind: 'fumble', via: kind, text: ['fumble', all] });
  o.text = [o.gain > 0 ? gained : o.gain < 0 ? `${kind}.loss` : `${kind}.none`, all];
  return o;
}

function sack(m, c, chance) {
  const qb = c.O[SLOT.QB],
    share = c.defCall === 'blitz' ? SACK.blitzLinebacker : SACK.linebacker,
    group = random(m) < share ? DSLOT.LB : DSLOT.DL,
    sacker = c.D[group[Math.floor(random(m) * group.length)]],
    deep = whole(m, ...SACK.loss),
    // stopped short of the goal line he keeps the ball out at the 1; a sack always loses a yard, so at the 1 the
    // quarterback is down in his own end zone (a safety), never "a loss of 0"
    loss = deep >= c.yl && random(m) >= SAFETY ? Math.max(1, c.yl - 1) : deep,
    end = c.yl - loss,
    o = {
      kind: 'sack',
      gain: -loss,
      endLine: end,
      players: [qb.id, sacker.id],
      chance,
      sec: 5 + whole(m, 0, 2),
    };
  o.path = [point(c.yl, c.y, 0, 'snap'), point(Math.max(0, end), c.y + (random(m) - 0.5) * 6, 3, 'sack')];
  o.text = ['sack', { name: sacker.name, qb: qb.name, yards: loss }];
  credit(m, c.def, sacker, { sacks: 1, tackles: 1 });
  if (end <= 0) {
    Object.assign(o, { kind: 'safety', via: 'sack', gain: -c.yl, endLine: 0, safety: true, stop: true });
    o.text = ['safety', { name: qb.name, def: sacker.name }];
  } else if (random(m) < SACK.fumble) {
    Object.assign(o, { kind: 'fumble', via: 'sack', turnover: 'fumble', stop: true });
    o.text = ['fumble', { name: qb.name, def: sacker.name }];
    credit(m, c.def, sacker, { fumRec: 1 });
    credit(m, c.off, qb, { fumbles: 1 });
    creditTeam(m, c.off, { fumbles: 1, turnovers: 1 });
  }
  creditTeam(m, c.off, { plays: 1, sacked: 1, sackYds: -o.gain });
  return o;
}

function pickTarget(m, targets) {
  let roll = random(m),
    i = 0;
  while (i < targets.length - 1 && roll >= targets[i][1]) roll -= targets[i++][1];
  return targets[i];
}
function playActionEdge(m, side) {
  const t = m.stats.team[side];
  if (t.rushAtt < PLAY_ACTION.minRuns) return 0;
  return clamp(
    (t.rushYds / t.rushAtt - PLAY_ACTION.par) * PLAY_ACTION.perYard,
    PLAY_ACTION.lo,
    PLAY_ACTION.hi,
  );
}

function returnYards(m) {
  const yards = Math.floor(expo(m, INT_RETURN.mean));
  if (random(m) >= INT_RETURN.broken) return yards;
  return yards + INT_RETURN.min + Math.floor(expo(m, INT_RETURN.long));
}
function interception(m, c, o, qb, defender, at) {
  const caught = o.path.at(-1),
    y = caught.y;
  Object.assign(caught, { x: Math.min(at, 100), a: 'int' });
  Object.assign(o, { kind: 'int', turnover: 'int', stop: true, players: [qb.id, defender.id, o.players[1]] });
  o.text = ['int', { name: defender.name, qb: qb.name }];
  credit(m, c.off, qb, { int: 1 });
  credit(m, c.def, defender, { defInt: 1 });
  creditTeam(m, c.off, { interceptions: 1, turnovers: 1 });
  if (at >= 100) return Object.assign(o, { endLine: 100, touchback: true }); // caught in the end zone and downed
  const spot = at - (m.ot ? 0 : returnYards(m)); // in overtime the ball is dead when the defence has it
  if (spot <= 0) {
    o.path.push(point(0, y, o.sec, 'td'));
    o.text = ['int.td', { name: defender.name, qb: qb.name }];
    credit(m, c.def, defender, { defTd: 1 });
    return Object.assign(o, { endLine: 0, td: c.def });
  }
  if (spot !== at) o.path.push(point(spot, y, o.sec, 'tackle'));
  return Object.assign(o, { endLine: spot });
}

/* A throw that is not caught: intercepted (more often by good coverage against a weak passer), or incomplete. */
function incompletion(m, c, o, t, passing, air) {
  o.stop = true;
  if (random(m) < c.P.int * c.fx.int * clamp(1 - EDGE.int * passing, 0.4, 2.2))
    return interception(m, c, o, t.qb, t.defender, c.yl + Math.max(air, 1));
  o.path.at(-1).a = 'incomplete';
  const defended = random(m) < DEFENDED,
    params = { qb: t.qb.name, name: t.target.name, def: t.defender.name };
  if (defended) o.players.push(t.defender.id);
  o.text = [defended ? 'incomplete.defended' : 'incomplete.miss', params];
  return o;
}

/* A catch: the yards in the air, then what the receiver adds against the man on him. */
function completion(m, c, o, t, edge, air, yCatch) {
  const { P, fx } = c;
  let yac = Math.floor(expo(m, P.yac * fx.yac * clamp(1 + EDGE.yards * edge, 0.6, 1.5)));
  if (random(m) < P.big * fx.bigPlay * clamp(1 + EDGE.speed * edge, 0.4, 2))
    yac += LONG.min + Math.floor(expo(m, LONG.mean));
  Object.assign(o, { kind: 'pass', gain: air + yac, air });
  o.sec += Math.floor(Math.max(0, o.gain) / 12);
  finish(m, c, o, t.target, TACKLERS.pass, yCatch + (random(m) - 0.5) * 10, o.sec);
  credit(m, c.off, t.qb, { cmp: 1, passYds: o.gain, ...(o.td && { passTd: 1 }) });
  credit(m, c.off, t.target, { rec: 1, recYds: o.gain, ...(o.td && { recTd: 1 }) });
  creditTeam(m, c.off, { passCmp: 1, passYds: o.gain });
  const gained = c.family === 'screen' ? 'pass.screen' : air >= DEEP_AIR ? 'pass.deep' : 'pass.short';
  return describeCarry(o, t.target, gained, 'pass', { qb: t.qb.name });
}

/* A pass: first the protection (a sack ends it there), then the throw: the quarterback against the secondary,
   the receiver against his man, the pocket, the defensive call and the room there is. */
export function passPlay(m, c) {
  const { P, fx } = c,
    block = line(c),
    rushers = rush(c),
    hold = factors();
  hold.match('protection', EDGE.protect, block, rushers);
  if (fx.sack) hold.add(c.defCall, -fx.sack);
  const protection = hold.chance(1 - P.sack, 0.5, 0.995);
  if (random(m) >= protection.p) return sack(m, c, protection);

  const [slot, , coverSlot] = pickTarget(m, P.targets),
    t = { qb: c.O[SLOT.QB], target: c.O[slot], defender: c.D[coverSlot] },
    f = factors(),
    passing = f.match('passing', EDGE.passing, one(c.O, SLOT.QB, OFFENSE), secondary(c)),
    edge = f.match('hands', EDGE.hands, one(c.O, slot, OFFENSE), one(c.D, coverSlot, DEFENSE));
  f.match('protection', EDGE.pocket, block, rushers);
  if (fx.comp[c.family]) f.add(c.defCall, fx.comp[c.family]);
  if (c.family === 'playAction') f.add('runGame', playActionEdge(m, c.off));
  if (nearGoal(c)) f.add('goalLine', GOAL_LINE.pass);
  const move = passMove(c, nearGoal(c)); // a signature move the team has learned (flair.js): the same roll
  if (move) f.add('flair', move.pp);
  const chance = f.chance(P.base),
    roll = random(m);
  chance.made = roll < chance.p;

  const air = Math.min(whole(m, ...P.air), 100 - c.yl),
    yCatch = whole(m, 6, 47),
    o = { kind: 'incomplete', gain: 0, endLine: c.yl, players: [t.qb.id, t.target.id], chance };
  o.sec = 5 + whole(m, 0, 2);
  o.path = [
    point(c.yl, c.y, 0, 'snap'),
    point(c.yl - 5, c.y, 2, 'throw'),
    point(c.yl + air, yCatch, 3.5, 'catch'),
  ];
  if (move && chance.made && roll >= chance.p - FLAIR.show) o.flair = flairLine(move.key, t[move.by]);
  credit(m, c.off, t.qb, { att: 1 });
  credit(m, c.off, t.target, { tgt: 1 });
  creditTeam(m, c.off, { plays: 1, passAtt: 1 });
  return chance.made ? completion(m, c, o, t, edge, air, yCatch) : incompletion(m, c, o, t, passing, air);
}

/* Taking a knee to run the clock out: a yard lost, and the clock keeps running. */
export function kneel(m, c) {
  const qb = c.O[SLOT.QB],
    gain = c.yl > 2 ? -1 : 0,
    o = { kind: 'kneel', gain, endLine: c.yl + gain, players: [qb.id], sec: 2 };
  o.path = [point(c.yl, c.y, 0, 'snap'), point(o.endLine, c.y, 2, 'kneel')];
  o.text = ['kneel', { name: qb.name }];
  credit(m, c.off, qb, { rushAtt: 1, rushYds: gain });
  creditTeam(m, c.off, { plays: 1, rushAtt: 1, rushYds: gain });
  return o;
}

/* The two-point try: one play from the 3 (NFHS 8-3-1), run or pass. */
export function twoPoint(m, c) {
  const run = random(m) < TWO_POINT.run,
    f = factors();
  let scorer = c.O[SLOT.RB];
  if (run) {
    f.match('blocking', EDGE.runBlock, blockers(c), front(c));
    f.match('runner', EDGE.runner, one(c.O, SLOT.RB, OFFENSE), backers(c));
  } else {
    const [slot, , coverSlot] = pickTarget(m, c.P.targets);
    scorer = c.O[slot];
    f.match('passing', EDGE.passing, one(c.O, SLOT.QB, OFFENSE), secondary(c));
    f.match('hands', EDGE.hands, one(c.O, slot, OFFENSE), one(c.D, coverSlot, DEFENSE));
  }
  const chance = f.chance(TWO_POINT.base);
  chance.made = random(m) < chance.p;
  const end = chance.made ? 100 : c.yl + whole(m, 0, 2),
    o = {
      kind: 'two',
      gain: end - c.yl,
      endLine: end,
      players: [scorer.id],
      chance,
      sec: 0,
      tried: chance.made ? 2 : 0,
    };
  o.path = [
    point(c.yl, c.y, 0, 'snap'),
    point(end, c.y + (random(m) - 0.5) * 14, 3, chance.made ? 'good' : 'tackle'),
  ];
  o.text = [chance.made ? 'two.good' : 'two.fail', { name: scorer.name }];
  if (chance.made) credit(m, c.off, scorer, { twoPt: 1 });
  return o;
}

/** The 22 on the field for a play by `off`, and the numbers of the play and the defensive call. */
export function cast(m, off) {
  const def = other(off),
    mine = m.teams[off].players,
    theirs = m.teams[def].players;
  return {
    off,
    def,
    O: m.lineup[off].off.map(i => mine[i]),
    D: m.lineup[def].def.map(i => theirs[i]),
    flair: m.teams[off].flair, // the signature moves the offense has learned (flair.js): none for most
  };
}
