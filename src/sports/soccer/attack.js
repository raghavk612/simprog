// One attack in open play: the ball moves from zone to zone of the threat grid until a shot, a foul or the
// defence ends it. Each move is a contest between the two teams' sectors (the midfields up to the last third, then
// the attack of a lane against the defence of that lane), and everything that happens is returned as one outcome
// for engine.js to write down. Positions are in the attacking team's frame (grid.js).
import { random } from '../../engine.js';
import { RULES } from './rules.js';
import { GRID, LANES, colOf, rowOf, zoneOf, zoneAt, centerOf, laneOf, mirror } from './grid.js';
import { MOVE, moveSuccess, moveLength, shootShare } from './grid.js';
import { XT } from './xt.js';
import { xg } from './xg.js';
import { WEIGHTS, pickSlot, pickSomeone, playerAt, point } from './cast.js';
import { credit, creditTeam } from './stats.js';
import { edge } from './sectors.js';
import { shoot } from './shot.js';
import { FLAIR, carryMove, flairLine } from './flair.js';

/* The numbers of open play that are not a tactic's (those are in tactics.js). */
export const PLAY = {
  maxMoves: 8,
  /* Sectors against each other (sectors.js `edge`: between −1 and 1, 0.2 for 80 against 70): what a whole edge
     adds to the chance a move arrives, before and inside the last third. `final` was 0.125 while a ball won low
     was anybody's at a random place: now the winner plays on from where he won it, the weaker team from deep in
     its own half, so a better team's edge is felt phase after phase; left at 0.125 fifteen points worse won 9.5%
     of 2,000 matches, at 0.06 about 12% (README.md, Measured). */
  edge: { mid: 0.08, final: 0.06 },
  finalFrom: 8, // the first column of the last third
  /* Where an attack starts when the ball was won in midfield: a column of the team's own half. */
  start: [2, 4],
  /* The lanes: their shares before tactics and strength, how tightly an attack keeps to its lane (the spread of a
     bell, in rows) from `from` on, the row each lane runs along, and the pull to the middle in the penalty area. */
  lanes: { share: { left: 0.3, center: 0.4, right: 0.3 }, power: 2, from: 5, spread: 1.5, box: 2.2 },
  laneRow: { left: 0.7, center: 3.5, right: 6.3 },
  cross: 2.6, // how much likelier a ball from the wing goes into the middle of the area
  crossHeader: 0.6, // the share of shots straight from a cross that are headers
  dribble: 0.3, // the share of short moves that are carried, not passed
  /* Seconds of a move on the screen: a base and more per zone travelled. */
  pace: { base: 1.1, perZone: 0.55 },
  /* A foul on the player with the ball, per move (about ten fouls a team; the first move of a ball put into play has
     none: openPlay); rarer in the penalty area (`box`), where it is a penalty. The
     share of fouls that bring a caution, and a straight red (three times that for a foul in the area). `attacker`
     is the share of lost duels in which the foul is the attacker's. */
  foul: {
    perMove: 0.058,
    box: 0.9,
    attacker: 0.08,
    yellow: 0.13,
    red: 0.002,
    redInBox: 3,
    attackerCard: 0.5,
  },
  /* How a move that does not arrive ends, by the kind of move (shares; `offside` is multiplied by the defending
     line's number), and how often a clearance goes behind for a corner. */
  lost: {
    pass: { intercept: 0.5, tackle: 0.32, out: 0.18 },
    carry: { tackle: 0.82, out: 0.18 },
    long: { intercept: 0.6, out: 0.28, offside: 0.12 },
    through: { intercept: 0.5, clear: 0.3, offside: 0.2 },
    cross: { clear: 0.55, claim: 0.2, out: 0.25 },
  },
  clearBehind: 0.36,
  /* How far up the pitch a clearance that stays in play drops (pitch units): the ball is loose there, and the next
     phase starts there for whoever gets to it (shot.js SHOT.rebound is the same for a blocked shot). */
  clearance: 38,
  /* A ball won at or before this column of the attack (so in the winner's attacking half) is a counter at once. */
  counterUpTo: 5,
  counterForward: 0.5,
};
const BOX = {
  x: 100 - (RULES.pitch.box / RULES.pitch.length) * 100,
  half: (RULES.pitch.boxWidth / RULES.pitch.width) * 50,
};
export const inBox = (x, y) => x >= BOX.x && Math.abs(y - 50) <= BOX.half;
const COL = 100 / GRID.cols,
  ROW = 100 / GRID.rows;
const wing = row => row <= 1 || row >= GRID.rows - 2;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** A place inside a zone. */
export const within = (m, zone) => ({
  x: Math.round((colOf(zone) + 0.15 + 0.7 * random(m)) * COL * 10) / 10,
  y: Math.round((rowOf(zone) + 0.15 + 0.7 * random(m)) * ROW * 10) / 10,
});
function pick(m, shares) {
  let total = 0;
  for (const key in shares) total += shares[key];
  let roll = random(m) * total,
    last;
  for (const key in shares) {
    if (shares[key] <= 0) continue;
    last = key;
    if ((roll -= shares[key]) < 0) return key;
  }
  return last;
}

/** The lane an attack goes down: the shares, the team's width and tweaks, and where its attack has most over the
    defence in front of it (a team goes where it is strong and the opponent thin). */
export function pickLane(m, { att, def }) {
  const shares = {};
  LANES.forEach((lane, i) => {
    shares[lane] =
      PLAY.lanes.share[lane] *
      att.fx.lanes[lane] *
      (att.sectors.att[i] / def.sectors.def[2 - i]) ** PLAY.lanes.power;
  });
  return pick(m, shares);
}

/* A row's weight around a middle row: the move model's own bell across the pitch, narrowed by the pull to the
   attack's lane (or to the middle of the penalty area). */
const bell = (off, spread) => Math.exp(-(off * off) / (2 * spread * spread));
function rowWeights(row, middle, pull, cross) {
  const out = [];
  for (let r = 0; r < GRID.rows; r++)
    out.push(
      bell(r - row, MOVE.rows) * (pull ? bell(r - middle, pull) : 1) * (cross && !wing(r) ? PLAY.cross : 1),
    );
  return out;
}
const sumOf = list => list.reduce((sum, value) => sum + value, 0);
/* Those weights depend only on the row the ball is in and on the part of the pitch it goes to, never on the teams:
   every list is worked out once, here, with its sum (`total`). ROWS.free[row]: up to midfield, where the ball may
   go anywhere; ROWS.lane[lane][row]: from midfield on, kept to the attack's lane; ROWS.box[row] and
   ROWS.cross[row]: the last two columns, drawn to the middle, the second for a ball from the wing.
   ROWS.noLane: a team with nothing in attack at all (cut down to its keeper by red cards) has no lane to pick
   (pickLane returns undefined), so its weights from midfield on are not numbers; pickTarget then sends the ball to
   the near corner of the first column it may go to. That is how such a team has always played: kept as it is. */
const rowLists = (middle, pull, cross) =>
  Array.from({ length: GRID.rows }, (_, row) => {
    const list = rowWeights(row, middle, pull, cross);
    list.total = sumOf(list);
    return list;
  });
const ROWS = {
  free: rowLists(0, 0, false),
  lane: Object.fromEntries(LANES.map(lane => [lane, rowLists(PLAY.laneRow[lane], PLAY.lanes.spread, false)])),
  box: rowLists(PLAY.laneRow.center, PLAY.lanes.box, false),
  cross: rowLists(PLAY.laneRow.center, PLAY.lanes.box, true),
  noLane: rowLists(undefined, PLAY.lanes.spread, false),
};
/* The bell up the pitch: the weight of going `ahead` columns forward (from MOVE.back back to MOVE.ahead on), as a
   list that starts at MOVE.back columns back. It depends on how far forward the team looks (its tempo, a counter):
   a handful of numbers in all, so each one's list is kept. */
const AHEAD = new Map();
function aheadWeights(forward) {
  let list = AHEAD.get(forward);
  if (!list) {
    list = [];
    for (let ahead = -MOVE.back; ahead <= MOVE.ahead; ahead++)
      list.push(bell(ahead - MOVE.forward - forward, MOVE.cols));
    AHEAD.set(forward, list);
  }
  return list;
}
/* Where the ball goes next: the move model (grid.js `moveWeight`: a bell up the pitch times a bell across it),
   kept to the attack's lane from midfield on and drawn to the middle in the penalty area, where a ball from the
   wing is a cross. */
function pickTarget(m, from, lane, forward) {
  const col = colOf(from),
    row = rowOf(from),
    fromWing = wing(row) && col >= PLAY.finalFrom,
    lo = Math.max(0, col - MOVE.back),
    hi = Math.min(GRID.cols - 1, col + MOVE.ahead),
    ahead = aheadWeights(forward),
    rowsAt = c =>
      c >= GRID.cols - 2
        ? (fromWing ? ROWS.cross : ROWS.box)[row]
        : c >= PLAY.lanes.from
          ? (ROWS.lane[lane] ?? ROWS.noLane)[row]
          : ROWS.free[row],
    weights = [];
  let total = 0;
  for (let c = lo; c <= hi; c++) {
    // the zone the ball is in is no move: its weight comes off its column
    const list = rowsAt(c),
      weight = ahead[c - col + MOVE.back] * (list.total - (c === col ? list[row] : 0));
    weights.push(weight);
    total += weight;
  }
  let roll = random(m) * total;
  for (let c = lo; c <= hi; c++) {
    const weight = weights[c - lo];
    if ((roll -= weight) >= 0) continue;
    const list = rowsAt(c);
    roll = (roll + weight) / ahead[c - col + MOVE.back];
    for (let r = 0; r < GRID.rows; r++) {
      if (c === col && r === row) continue;
      if ((roll -= list[r]) < 0) return zoneOf(c, r);
    }
    return zoneOf(c, c === col && row === GRID.rows - 1 ? row - 1 : GRID.rows - 1);
  }
  return zoneOf(Math.min(GRID.cols - 1, col + 1), row);
}

/* The kind of move: a cross from the wing into the middle of the area, a ball in behind through the middle, a long
   ball, a carry, or a pass. */
function classify(m, from, to) {
  const dc = colOf(to) - colOf(from),
    central = !wing(rowOf(to));
  if (wing(rowOf(from)) && colOf(from) >= PLAY.finalFrom && colOf(to) >= GRID.cols - 2 && central)
    return 'cross';
  if (!wing(rowOf(from)) && central && dc >= 1 && colOf(to) >= GRID.cols - 3) return 'through';
  if (dc >= 3) return 'long';
  return moveLength(from, to) < 1.5 && random(m) < PLAY.dribble ? 'carry' : 'pass';
}

/** The chance a move arrives: the move model for average teams, moved by the two teams and their tactics. The
    teams do not change during an attack, and an edge (a power of each side) is the slowest sum of a move: `edges`
    ({ mid, lanes: [left, centre, right] }) keeps each one from the first move that needs it for the later ones. */
export function arrive({ att, def }, from, to, edges = { lanes: [] }) {
  const lane = LANES.indexOf(laneOf(centerOf(to).y)),
    final = colOf(to) >= PLAY.finalFrom;
  let p = moveSuccess(from, to) + att.fx.tempo.pass + def.fx.win;
  p += colOf(from) <= PLAY.counterUpTo ? def.fx.pressing.ownHalf : def.fx.pressing.behind;
  if (colOf(to) >= GRID.cols - 2) p += def.fx.line.box;
  if (final) {
    edges.lanes[lane] ??= edge(att.sectors.att[lane], def.sectors.def[2 - lane]);
    p += PLAY.edge.final * edges.lanes[lane];
  } else {
    edges.mid ??= edge(att.sectors.mid, def.sectors.mid);
    p += PLAY.edge.mid * edges.mid;
  }
  return clamp(p, 0.05, 0.98);
}

const ids = (...players) => players.filter(Boolean).map(p => p.id);
/** A ball that is anybody's where it dropped, (x, y) in the frame of `by`: the midfields decide who gets to it
    (engine.js), and the next phase starts there. */
export const looseAt = (by, x, y) => ({ kind: 'loose', by, zone: zoneAt(x, y) });

/* The defender fouls the player with the ball: a free kick where it happened, or a penalty in the area. */
function fouled(m, c, a) {
  const { att, def } = c,
    box = inBox(a.spot.x, a.spot.y),
    slot = pickSomeone(m, def, a.spot.x, a.spot.y, WEIGHTS.defend, true),
    fouler = playerAt(def, slot),
    victim = playerAt(att, a.holder),
    red = PLAY.foul.red * def.fx.card * (box ? PLAY.foul.redInBox : 1),
    roll = random(m),
    booking = roll < red ? 'red' : roll < red + PLAY.foul.yellow * def.fx.card ? 'yellow' : null;
  a.path.at(-1).a = 'foul';
  creditTeam(m, def.side, { fouls: 1 });
  credit(m, def.side, fouler, { fouls: 1 });
  return {
    kind: 'foul',
    side: att.side,
    foulBy: def.side,
    stem: box ? 'foul.penalty' : 'foul.freekick',
    params: { name: fouler.name, on: victim.name },
    players: ids(fouler, victim),
    path: a.path,
    zone: a.zone,
    threat: a.gained,
    peak: a.peak,
    lane: a.lane,
    penalty: box,
    booking: booking && { side: def.side, index: def.slots[slot], red: booking === 'red' },
    next: box
      ? { side: att.side, kind: 'penalty' }
      : { side: att.side, kind: 'freekick', zone: a.zone, x: a.spot.x, y: a.spot.y },
  };
}

/* A move that did not arrive: who has it now, and where. `onside`: nobody can be offside from this ball. */
function lost(m, c, a, type, to, dest, onside = false) {
  const { att, def } = c,
    shares = { ...PLAY.lost[type] };
  if (shares.offside) shares.offside *= onside ? 0 : def.fx.line.offside;
  const how = pick(m, shares),
    passer = playerAt(att, a.holder),
    t = a.t + PLAY.pace.base + PLAY.pace.perZone * moveLength(a.zone, to),
    o = { side: att.side, path: a.path, zone: a.zone, threat: a.gained, peak: a.peak, lane: a.lane },
    end = (x, y, action) => a.path.push(point(clamp(x, 0, 100), clamp(y, 0, 100), t, action)),
    defender = (x, y) => playerAt(def, pickSomeone(m, def, x, y, WEIGHTS.defend, true));
  a.path.at(-1).a = type;
  if (how === 'out') {
    const over = type === 'cross' || (type !== 'carry' && colOf(to) >= GRID.cols - 2 && random(m) < 0.5),
      x = over ? 100 : dest.x,
      y = over ? dest.y : dest.y < 50 ? 0 : 100;
    end(x, y, 'out');
    return {
      ...o,
      kind: 'out',
      stem: 'out',
      params: { name: passer.name },
      players: ids(passer),
      dead: true,
      stop: over ? 'goalKick' : 'throwIn',
      next: {
        side: def.side,
        kind: 'restart',
        put: over ? 'goalKick' : 'throwIn',
        zone: over ? zoneOf(1, 4) : mirror(zoneAt(x, y)),
      },
    };
  }
  if (how === 'offside') {
    const runner = playerAt(att, pickSlot(m, att, dest.x, dest.y, WEIGHTS.shoot, false, a.holder)) ?? passer;
    end(dest.x, dest.y, 'offside');
    creditTeam(m, att.side, { offsides: 1 });
    return {
      ...o,
      kind: 'offside',
      stem: 'offside',
      params: { name: runner.name },
      players: ids(runner, passer),
      next: { side: def.side, kind: 'restart', put: 'freeKick', zone: mirror(to) },
    };
  }
  if (how === 'claim') {
    const keeper = playerAt(def, 0);
    end(dest.x, dest.y, 'claim');
    return {
      ...o,
      kind: 'claim',
      stem: 'claim',
      params: { name: keeper.name },
      players: ids(keeper, passer),
      next: { side: def.side, kind: 'restart', zone: mirror(zoneAt(dest.x, dest.y)) }, // the keeper has it
    };
  }
  if (how === 'clear') {
    const who = defender(dest.x, dest.y),
      behind = random(m) < PLAY.clearBehind;
    end(dest.x, dest.y, 'clear');
    if (behind) end(100, dest.y < 50 ? 12 : 88, 'out');
    else end(dest.x - PLAY.clearance, dest.y + (dest.y < 50 ? 14 : -14), 'loose');
    const drop = a.path.at(-1);
    credit(m, def.side, who, { clearances: 1 });
    if (behind) creditTeam(m, att.side, { corners: 1 });
    return {
      ...o,
      kind: 'clear',
      stem: behind ? 'clear.behind' : 'clear.away',
      params: { name: who.name },
      players: ids(who, passer),
      dead: behind,
      ...(behind && { stop: 'corner' }),
      next: behind ? { side: att.side, kind: 'corner' } : looseAt(att.side, drop.x, drop.y),
    };
  }
  // a tackle (on the carrier, or on the man the pass was for) or an interception on the way
  const share = how === 'intercept' ? 0.6 : type === 'carry' ? 0.5 : 1,
    x = a.spot.x + (dest.x - a.spot.x) * share,
    y = a.spot.y + (dest.y - a.spot.y) * share,
    who = defender(x, y),
    won = zoneAt(x, y),
    counter = colOf(won) <= PLAY.counterUpTo,
    receiver =
      how === 'tackle' && type !== 'carry'
        ? pickSlot(m, att, dest.x, dest.y, WEIGHTS.touch, false, a.holder)
        : -1,
    slot = receiver >= 0 ? receiver : a.holder, // the man who lost it: the one the pass was for, or the passer
    loser = playerAt(att, slot);
  if (how === 'tackle' && random(m) < PLAY.foul.attacker) {
    // the attacker fouls in the challenge: a free kick the other way
    const booking = random(m) < PLAY.foul.yellow * PLAY.foul.attackerCard ? 'yellow' : null;
    end(x, y, 'foul');
    creditTeam(m, att.side, { fouls: 1 });
    credit(m, att.side, loser, { fouls: 1 });
    return {
      ...o,
      kind: 'foul',
      foulBy: att.side,
      stem: 'foul.attacker',
      params: { name: loser.name, on: who.name },
      players: ids(loser, who),
      booking: booking && { side: att.side, index: att.slots[slot], red: false },
      next: { side: def.side, kind: 'restart', zone: mirror(won) },
    };
  }
  end(x, y, how);
  credit(m, def.side, who, how === 'tackle' ? { tackles: 1 } : { interceptions: 1 });
  creditTeam(m, def.side, how === 'tackle' ? { tackles: 1 } : { interceptions: 1 });
  return {
    ...o,
    kind: how,
    stem: how,
    params: { name: who.name, on: loser.name },
    players: ids(who, loser),
    wonHigh: counter,
    next: { side: def.side, kind: counter ? 'counter' : 'won', zone: mirror(won) },
  };
}

/**
 * Plays an attack from `zone` to its end and returns the outcome, with `moves`: how many of its moves arrived (the
 * longer a team keeps the ball, the longer the phase lasts: engine.js). `counter` says the ball was just won high
 * up the pitch (the attack is more direct, and a shot at its end finds the defence out of shape). `put` says the ball
 * was dead and how it is put into play ('kickOff', 'throwIn', 'goalKick' or 'freeKick'): nobody can foul its taker
 * before he has played it, and nobody is offside from it but from a free kick (Law 11; at a kick-off everybody is in
 * his own half). `midEdge` is the edge of the attack's midfield over the other's when the caller has worked it out.
 */
export function openPlay(m, c, { zone, counter = false, put = null, midEdge }) {
  const { att, def } = c,
    lane = colOf(zone) >= PLAY.lanes.from ? laneOf(centerOf(zone).y) : pickLane(m, c),
    forward = att.fx.forward + (counter ? PLAY.counterForward : 0),
    spot = within(m, zone),
    a = { zone, spot, lane, t: 0, gained: 0, peak: XT[zone], prev: -1, via: null, counter },
    edges = { mid: midEdge, lanes: [] },
    touch = (x, y, skip) => pickSomeone(m, att, x, y, WEIGHTS.touch, false, skip),
    // the outcome with the number of moves that arrived (written into it: an outcome is a new object every time)
    after = (outcome, moves) => {
      outcome.moves = moves;
      if (a.flair) outcome.flair ??= a.flair; // a signature move on the way (flair.js): the shot's own comes first
      return outcome;
    };
  a.holder = touch(spot.x, spot.y, -1);
  a.path = [point(spot.x, spot.y, 0, 'pass')];
  for (let move = 0; move < PLAY.maxMoves; move++) {
    const chance = xg(a.spot.x, a.spot.y),
      box = inBox(a.spot.x, a.spot.y),
      sight = !box && chance >= 0.015 ? att.fx.shoot : 0;
    // (the keeper may be on the ball up here once in some hundred matches: he plays it on, he does not shoot)
    if (random(m) < shootShare(chance) + sight && a.holder !== 0) {
      const header = a.via === 'cross' && random(m) < PLAY.crossHeader;
      return after(shoot(m, c, { ...a, header, from: counter ? 'counter' : 'open' }), move);
    }
    const taking = put && move === 0;
    if (random(m) < PLAY.foul.perMove * def.fx.foul * (box ? PLAY.foul.box : 1) && !taking)
      return after(fouled(m, c, a), move);
    const to = pickTarget(m, a.zone, lane, forward),
      type = classify(m, a.zone, to),
      dest = within(m, to);
    creditTeam(m, att.side, { passes: 1 });
    // a carry with a signature move its man has learned arrives a little more often (flair.js): the same roll
    const mover = playerAt(att, a.holder),
      trick = type === 'carry' ? carryMove(att, mover, a.zone, to) : null,
      arrives = arrive(c, a.zone, to, edges) + (trick?.pp ?? 0),
      roll = random(m);
    if (roll >= arrives) return after(lost(m, c, a, type, to, dest, taking && put !== 'freeKick'), move);
    if (trick && roll >= arrives - FLAIR.show) a.flair = flairLine(trick.key, mover);
    const gain = XT[to] - XT[a.zone];
    creditTeam(m, att.side, { passesMade: 1 });
    credit(m, att.side, mover, { threat: gain });
    a.path.at(-1).a = type;
    a.t += PLAY.pace.base + PLAY.pace.perZone * moveLength(a.zone, to);
    a.path.push(point(dest.x, dest.y, a.t, 'pass'));
    if (type !== 'carry') {
      const receiver = touch(dest.x, dest.y, a.holder);
      a.prev = a.holder;
      a.holder = receiver;
    }
    a.zone = to;
    a.spot = dest;
    a.via = type;
    a.gained += gain;
    a.peak = Math.max(a.peak, XT[to]);
  }
  // nothing came of it: the move breaks down where it stands
  return after(lost(m, c, a, 'carry', a.zone, a.spot), PLAY.maxMoves);
}
