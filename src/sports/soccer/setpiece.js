// Dead balls: the corner, the free kick and the penalty, each one phase of play that ends in a shot (shot.js), a
// clearance, or the attack going on.
import { random } from '../../engine.js';
import { RULES } from './rules.js';
import { zoneAt, mirror } from './grid.js';
import { xg, shotGeometry } from './xg.js';
import { edge } from './sectors.js';
import { levels } from './players.js';
import { WEIGHTS, pickSomeone, pickRole, playerAt, keeperOf, point } from './cast.js';
import { credit, creditTeam } from './stats.js';
import { shoot } from './shot.js';
import { PLAY, openPlay, looseAt } from './attack.js';

/* `win`: how often the attacking team gets to a ball swung into the area first, and what a whole edge of its
   central attack over the central defence adds; `header`: the share of those met with the head, and by whom (`target`). What becomes of
   the others (`else`), and how often a clearance goes behind for another corner. A free kick within `range`
   metres and worth a shot (`worth`) is struck at goal; one from past `deliverFrom` is swung in like a corner; any
   other is played short and the attack goes on. */
export const SET = {
  win: 0.27,
  edge: 0.2,
  header: 0.65,
  else: { clear: 0.56, claim: 0.24, out: 0.2 },
  clearBehind: 0.16,
  range: 27,
  worth: 0.022,
  deliverFrom: 62,
  flight: 1.9,
  /* Who a ball swung in falls to, by role: for a set piece the centre-backs come up with the strikers to head it
     (in the professional game defenders score most of their goals so), a full-back stays back, and what drops in
     the area falls to a forward or a midfielder more often than to a defender. */
  target: {
    head: { GK: 0, CB: 1, FB: 0.12, DM: 0.35, CM: 0.4, AM: 0.4, W: 0.3, ST: 1 },
    foot: { GK: 0, CB: 0.35, FB: 0.1, DM: 0.3, CM: 0.5, AM: 0.6, W: 0.5, ST: 1 },
  },
};
const TAKER = { GK: 0, CB: 0.05, FB: 0.6, DM: 0.4, CM: 0.8, AM: 1, W: 1, ST: 0.2 };
const SPOT_X = 100 - (RULES.pitch.spot / RULES.pitch.length) * 100;
const ids = (...players) => players.filter(Boolean).map(p => p.id);

/* A ball swung into the area from (x, y): a header or a shot for the attacking team, or the defence deals with it. */
function delivery(m, c, from, x, y, action) {
  const { att, def } = c,
    taker = pickSomeone(m, att, 72, y, TAKER),
    dest = { x: Math.round((88 + 8 * random(m)) * 10) / 10, y: Math.round((38 + 24 * random(m)) * 10) / 10 },
    path = [point(x, y, 0, action), point(dest.x, dest.y, SET.flight, 'pass')],
    won = random(m) < SET.win + SET.edge * edge(att.sectors.att[1], def.sectors.def[1]),
    a = { spot: dest, zone: zoneAt(dest.x, dest.y), t: SET.flight, path, prev: taker, from };
  if (won) {
    const header = random(m) < SET.header;
    a.holder = pickRole(m, att, header ? SET.target.head : SET.target.foot, taker);
    if (a.holder >= 0) return shoot(m, c, { ...a, header });
  }
  const roll = random(m),
    how = roll < SET.else.clear ? 'clear' : roll < SET.else.clear + SET.else.claim ? 'claim' : 'out',
    kicker = playerAt(att, taker),
    o = { side: att.side, from, path, zone: a.zone, threat: 0, peak: 0 };
  if (how === 'out') {
    path[1] = point(100, dest.y < 50 ? 30 : 70, SET.flight, 'out');
    return {
      ...o,
      kind: 'out',
      stem: 'out',
      params: { name: kicker.name },
      players: ids(kicker),
      dead: true,
      stop: 'goalKick',
      next: { side: def.side, kind: 'restart', put: 'goalKick', zone: 1 * 8 + 4 },
    };
  }
  if (how === 'claim') {
    const keeper = keeperOf(def);
    path[1].a = 'claim';
    return {
      ...o,
      kind: 'claim',
      stem: 'claim',
      params: { name: keeper.name },
      players: ids(keeper, kicker),
      next: { side: def.side, kind: 'restart', zone: mirror(a.zone) }, // the keeper has it
    };
  }
  const who = playerAt(def, pickSomeone(m, def, dest.x, dest.y, WEIGHTS.head, true)),
    behind = random(m) < SET.clearBehind;
  path[1].a = 'clear';
  path.push(
    behind
      ? point(100, dest.y < 50 ? 12 : 88, SET.flight + 1.2, 'out')
      : point(dest.x - PLAY.clearance, dest.y + (dest.y < 50 ? 12 : -12), SET.flight + 1.8, 'loose'),
  );
  credit(m, def.side, who, { clearances: 1 });
  if (behind) creditTeam(m, att.side, { corners: 1 });
  return {
    ...o,
    kind: 'clear',
    stem: behind ? 'clear.behind' : 'clear.away',
    params: { name: who.name },
    players: ids(who, kicker),
    dead: behind,
    ...(behind && { stop: 'corner' }),
    next: behind ? { side: att.side, kind: 'corner' } : looseAt(att.side, path.at(-1).x, path.at(-1).y),
  };
}

export const corner = (m, c) => {
  const y = random(m) < 0.5 ? 0.5 : 99.5;
  return delivery(m, c, 'corner', 99.5, y, 'corner');
};

export function freeKick(m, c, { zone, x, y }) {
  const { att } = c;
  if (shotGeometry(x, y).distance <= SET.range && xg(x, y) >= SET.worth) {
    // struck at goal by the team's best striker of a ball
    let holder = -1,
      best = -Infinity;
    att.slots.forEach((i, s) => {
      if (i === null || s === 0) return;
      const skill = levels(att.players[i], att.shape[s].role, 'shot')[3];
      if (skill > best) [holder, best] = [s, skill];
    });
    if (holder < 0) holder = 0; // nobody but the keeper is left
    return shoot(m, c, {
      spot: { x, y },
      zone,
      t: 0,
      path: [point(x, y, 0, 'shot')],
      prev: -1,
      holder,
      from: 'freekick',
      direct: true, // struck at goal: a ball swung in (below) is a cross like a corner's
    });
  }
  if (x >= SET.deliverFrom) return delivery(m, c, 'freekick', x, y, 'cross');
  return openPlay(m, c, { zone, put: 'freeKick' });
}

/** The penalty kick: the team's best outfield player from the mark against the keeper. Its own keeper takes it
    only when nobody else is on the pitch: he stays in his goal (and, hardly running, he would otherwise be the
    freshest legs of a tired team late in a match and be sent up for it). */
export function penalty(m, c) {
  const { att } = c;
  let holder = -1,
    best = -Infinity;
  att.slots.forEach((i, s) => {
    if (i === null || s === 0) return;
    const skill = levels(att.players[i], att.shape[s].role, 'penalty')[3];
    if (skill > best) [holder, best] = [s, skill];
  });
  if (holder < 0) holder = 0;
  return shoot(m, c, {
    spot: { x: SPOT_X, y: 50 },
    zone: zoneAt(SPOT_X, 50),
    t: 0,
    path: [point(SPOT_X, 50, 0, 'shot')],
    prev: -1,
    holder,
    from: 'penalty',
  });
}
